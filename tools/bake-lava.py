"""Bake the crust of the lava into assets/js/lava-textures.js.

Usage: bake-lava.py <scans> <out.js> [folder for previews]

scans: rock_boulder_dry_disp.jpg from polyhaven.com (CC0), 1k

Two grey pictures that tile. "plates" says how deep inside a plate of crust a
spot lies: 0 in the wide cracks between the plates, from SECOND on in those that
only open where it is hotter, from THIRD on in hairlines. The shader lets it glow
up to a depth that grows with the heat, so plates break into smaller ones where it
is hot. "crust" is the height of the skin: folds like rope, pushed up by the flow
and different on every plate, with the grain of the scanned rock.
Needs numpy, scipy and Pillow.
"""
import base64, io, os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.spatial import cKDTree

SIZE = 1024
PLATES, PIECES, SPLINTERS = 30, 170, 900     # how many of each size on one tile
SECOND, THIRD = 0.30, 0.55
rng = np.random.default_rng(1883)


def noise(wide):
    """Tiling noise with mean 0 and spread 1."""
    n = gaussian_filter(rng.standard_normal((SIZE, SIZE)), wide, mode="wrap")
    return (n - n.mean()) / n.std()


def layers(wide, steps=4, fall=0.5):
    n = sum(noise(wide / 2 ** i) * fall ** i for i in range(steps))
    return n / n.std()


def broken(count, bend):
    """Cells with bent, ragged borders: number of the cell, pixels to its border."""
    seeds = rng.random((count, 2)) * SIZE
    y, x = np.mgrid[0:SIZE, 0:SIZE].astype(float)
    at = np.stack([y + layers(70) * bend + layers(9) * bend * 0.12, x + layers(70) * bend + layers(9) * bend * 0.12], -1) % SIZE
    cell = cKDTree(seeds, boxsize=SIZE).query(at, workers=-1)[1]
    edge = (cell != np.roll(cell, 1, 0)) | (cell != np.roll(cell, 1, 1))
    away = distance_transform_edt(~np.pad(edge, SIZE // 4, mode="wrap"))
    return cell, away[SIZE // 4:-SIZE // 4, SIZE // 4:-SIZE // 4]


def ropes(cell, count):
    """Folds across the way each plate was pushed, bent into arcs."""
    y, x = np.mgrid[0:SIZE, 0:SIZE] / SIZE * 2 * np.pi
    bend, fold = layers(55, 3) * 1.5, np.zeros((SIZE, SIZE))
    # Whole numbers of waves, so the folds go on over the edge of the tile.
    waves = [(9, 22), (22, 9), (-14, 20), (20, -14), (3, 25), (25, 4), (-22, 9)]
    for i in range(count):
        a, b = waves[i % len(waves)]
        fold += (cell == i) * np.sin(a * x + b * y + bend * 3 + rng.random() * 6.28)
    return 1 - np.abs(fold)          # round backs, sharp furrows


def main(scans, target, preview=None):
    plate, wide = broken(PLATES, 26)
    _, middle = broken(PIECES, 11)
    _, fine = broken(SPLINTERS, 5)
    ragged = 1 + 0.35 * layers(14)
    depth = np.minimum(wide / 62 * ragged, np.minimum(SECOND + middle / 48 * ragged, THIRD + fine / 34))
    depth = gaussian_filter(np.clip(depth, 0, 1), 0.7, mode="wrap")

    scan = np.asarray(Image.open(f"{scans}/rock_boulder_dry_disp.jpg").convert("L").resize((SIZE, SIZE), Image.LANCZOS)) / 255.0
    grain = scan - gaussian_filter(scan, 24, mode="wrap")
    grain = np.clip(grain / grain.std(), -3, 3)
    where = np.clip(0.55 + 0.45 * layers(80, 2), 0, 1)          # folds only in places
    height = 0.42 + 0.20 * ropes(plate, PLATES) * where + 0.075 * grain + 0.05 * layers(30) + 0.03 * layers(5, 2)
    # Plates bulge: their borders bend down into the cracks, or stand up as a rim.
    height += 0.16 * (1 - np.exp(-wide / 14)) - 0.16 + 0.07 * np.exp(-((wide - 16) / 7) ** 2)
    height -= 0.10 * np.exp(-middle / 3) + 0.05 * np.exp(-fine / 2)

    lines = []
    for name, a, quality in (("plates", depth, 80), ("crust", np.clip(height, 0, 1), 72)):
        picture = Image.fromarray((a * 255 + 0.5).astype(np.uint8))
        out = io.BytesIO()
        picture.convert("RGB").save(out, "WEBP", quality=quality, method=6)
        print(name, len(out.getvalue()) // 1024, "KB")
        lines.append(f'    {name}: "data:image/webp;base64,{base64.b64encode(out.getvalue()).decode()}"')
        if preview:
            picture.save(os.path.join(preview, name + ".png"))
    with open(target, "w") as f:
        f.write("/* The crust of the lava, made of cracks and the rock scan rock_boulder_dry from polyhaven.com (CC0).\n"
                "   Written by tools/bake-lava.py - do not edit. */\n"
                "(window.InselAdventure = window.InselAdventure || {}).LavaTextureData = {\n" + ",\n".join(lines) + "\n};\n")


if __name__ == "__main__":
    main(*sys.argv[1:])
