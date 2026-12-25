"""Bake photo scans into assets/js/photo-textures.js.

Usage: bake-photo-textures.py <scans> <painted> <out.js>

scans:   <slug>_diff.jpg and <slug>_disp.jpg from polyhaven.com (CC0)
painted: raw RGBA dumps of the textures the game paints itself, <name>_<w>x<h>.raw

The broad colours and heights come from the painted textures, because the
shaders place moss, scree and patches by them; every finer structure comes
from the scan. That also flattens the scan, so its tiling hardly shows.
Needs numpy, scipy and Pillow.
"""
import base64, glob, io, sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

SIZE = 1024
SCANS = {  # name: (scan, sharpness of its colours, quality)
    "meadow": ("sparse_grass", 0.9, 70), "litter": ("forest_leaves_03", 1.0, 70),
    "sand": ("coast_sand_01", 0.8, 70), "gravel": ("ganges_river_pebbles", 1.0, 72),
    "surface": ("rock_face_03", 1.0, 72), "bark": ("bark_willow_02", 1.0, 72)}


def linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def blur(a, sigma):
    return np.stack([gaussian_filter(a[..., k], sigma, mode="wrap") for k in range(a.shape[-1])], -1)


def painted(folder, name):
    path = glob.glob(f"{folder}/{name}_*.raw")[0]
    w, h = map(int, path.rsplit("_", 1)[1][:-4].split("x"))
    a = np.fromfile(path, np.uint8).reshape(h, w, 4)
    return np.stack([np.asarray(Image.fromarray(a[..., k]).resize((SIZE, SIZE), Image.BICUBIC)) for k in range(4)], -1) / 255.0


def webp(a, quality):
    out = io.BytesIO()
    a = (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(a).save(out, "WEBP", quality=quality, method=6)
    return "data:image/webp;base64," + base64.b64encode(out.getvalue()).decode()


def main(scans, folder, target):
    lines = []
    for name, (slug, sharp, quality) in SCANS.items():
        own, rock = painted(folder, name), name == "surface"
        photo = linear(np.asarray(Image.open(f"{scans}/{slug}_diff.jpg").convert("RGB").resize((SIZE, SIZE))) / 255.0)
        height = np.asarray(Image.open(f"{scans}/{slug}_disp.jpg").convert("L").resize((SIZE, SIZE))) / 255.0
        own_height = painted(folder, "bump")[..., 0] if name == "bark" else own[..., 3]
        broad = SIZE / 9
        # Colour: the scan's ratio to its own surroundings, on the painted broad tone.
        base = own[..., :3] if rock else linear(own[..., :3])
        ratio = (photo + 0.004) / (blur(photo, broad) + 0.004)
        colour = blur(base, broad) * ratio ** sharp
        colour *= base.mean((0, 1)) / colour.mean((0, 1))
        # Height: the same, with as much relief as the painted one had.
        fine = height - gaussian_filter(height, broad, mode="wrap")
        own_broad = gaussian_filter(own_height, broad, mode="wrap")
        height = own_broad + fine * (own_height - own_broad).std() / fine.std()
        if rock:
            mask = painted(folder, "mask")
            relief = np.stack([mask[..., 0], mask[..., 1], height], -1)
        else:
            relief = height
        pair = [webp(colour if rock else srgb(colour), quality), webp(relief, 70)]
        print(name, slug, [len(p) // 1024 for p in pair], "KB")
        lines.append(f'  {"rock" if rock else name}: ["{pair[0]}",\n    "{pair[1]}"]')
    with open(target, "w") as f:
        f.write("/* Photo scans from polyhaven.com (CC0: " + ", ".join(v[0] for v in SCANS.values()) +
                ").\n   Written by tools/bake-photo-textures.py - do not edit. */\n"
                "(window.InselAdventure = window.InselAdventure || {}).PhotoTextureData = {\n" + ",\n".join(lines) + "\n};\n")


if __name__ == "__main__":
    main(*sys.argv[1:])
