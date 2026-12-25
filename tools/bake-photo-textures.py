"""Bake photo scans into assets/js/photo-textures.js.

Usage: bake-photo-textures.py <scans> <painted> <plants> <out.js>

scans:   <slug>_diff.jpg and <slug>_disp.jpg from polyhaven.com (CC0)
plants:  <slug>_diff.jpg and <slug>_alpha.jpg of the plant models there (CC0)
painted: raw RGBA dumps of the textures the game paints itself, <name>_<w>x<h>.raw

The broad colours and heights come from the painted textures, because the
shaders place moss, scree and patches by them; every finer structure comes
from the scan. That also flattens the scan, so its tiling hardly shows.
Needs numpy, scipy and Pillow.
"""
import base64, glob, io, sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, label

SIZE = 1024
SCANS = {  # name: (scan, sharpness of its colours, quality)
    "meadow": ("sparse_grass", 0.9, 70), "litter": ("forest_leaves_03", 1.0, 70),
    "sand": ("coast_sand_01", 0.8, 70), "gravel": ("ganges_river_pebbles", 1.0, 72),
    "surface": ("rock_face_03", 1.0, 72), "bark": ("bark_willow_02", 1.0, 72)}

# Cut-out leaves: (scan, box in it, quarter turns that put the tip on top,
# place on the sheet). Places are known to photo-scans.js, too.
LEAVES = [
    ("fern_02", (91, 114, 241, 971), 0, (0, 0, 128, 640)),
    ("fern_02", (321, 25, 466, 782), 0, (128, 0, 128, 640)),
    ("fern_02", (731, 112, 857, 917), 0, (256, 0, 128, 640)),
    ("fir_tree_01_twig", (194, 48, 439, 319), 0, (384, 0, 320, 320)),
    ("fir_tree_01_twig", (669, 53, 960, 378), 0, (704, 0, 320, 320)),
    ("fir_tree_01_twig", (313, 409, 660, 794), 0, (384, 320, 320, 320)),
    ("fir_tree_01_twig", (650, 463, 976, 850), 0, (704, 320, 320, 320)),
    ("island_tree_01_leaves", (169, 21, 345, 401), 0, (0, 640, 96, 192)),
    ("island_tree_01_leaves", (530, 51, 664, 371), 0, (96, 640, 96, 192)),
    ("island_tree_01_leaves", (711, 21, 835, 423), 0, (192, 640, 96, 192)),
    ("island_tree_01_leaves", (222, 591, 363, 1000), 0, (288, 640, 96, 192)),
    ("shrub_01", (728, 404, 949, 787), 0, (0, 832, 128, 192)),
    ("shrub_01", (206, 420, 484, 824), 0, (128, 832, 128, 192)),
    ("shrub_01", (450, 18, 701, 412), 0, (256, 832, 128, 192)),
    ("shrub_02", (533, 325, 632, 868), 0, (384, 640, 64, 384)),
    ("shrub_02", (180, 300, 312, 880), 0, (448, 640, 64, 384)),
    ("weed_plant_02", (271, 313, 660, 460), 1, (512, 640, 128, 384)),
    ("weed_plant_02", (349, 781, 1024, 1020), 1, (640, 640, 128, 384)),
]


def leaf_sheet(plants):
    """Leaves with their own colour taken out: 0.6 is the mean of each scan."""
    sheet = np.zeros((1024, 1024, 4), np.uint8)
    for slug, (x0, y0, x1, y1), turns, (x, y, w, h) in LEAVES:
        colour = np.asarray(Image.open(f"{plants}/{slug}_diff.jpg").convert("RGB"))[y0:y1, x0:x1] / 255.0
        alpha = np.asarray(Image.open(f"{plants}/{slug}_alpha.jpg").convert("L"))[y0:y1, x0:x1] / 255.0
        parts, _ = label(alpha > 0.15)   # only the biggest piece, no crumbs of its neighbours
        alpha = alpha * (parts == np.bincount(parts.ravel())[1:].argmax() + 1)
        weight = (alpha > 0.7)[..., None]
        mean = (colour * weight).sum((0, 1)) / weight.sum()
        # Bleed the colour outwards, so no edge shows the background.
        soft = np.stack([gaussian_filter(colour[..., k] * weight[..., 0], 6) for k in range(3)], -1)
        around = gaussian_filter(weight[..., 0].astype(float), 6)[..., None]
        colour = np.where(weight, colour, np.where(around > 0.01, soft / np.maximum(around, 0.01), mean))
        a = np.concatenate([np.clip(colour / mean * 0.6, 0, 1), alpha[..., None]], -1)
        im = Image.fromarray((a * 255 + 0.5).astype(np.uint8)).rotate(-90 * turns, expand=True)
        scale = min((w - 6) / im.width, (h - 4) / im.height)
        im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
        left, top = x + (w - im.width) // 2, y + h - im.height   # stalk below, tip on top
        sheet[y:y + h, x:x + w, :3] = 153
        sheet[top:y + h, left:left + im.width] = np.asarray(im)
    out = io.BytesIO()
    Image.fromarray(sheet).save(out, "WEBP", quality=78, method=6, exact=True)
    return "data:image/webp;base64," + base64.b64encode(out.getvalue()).decode()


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


def main(scans, folder, plants, target):
    lines = []
    for name, (slug, sharp, quality) in SCANS.items():
        own, rock = painted(folder, name), name == "surface"
        photo = linear(np.asarray(Image.open(f"{scans}/{slug}_diff.jpg").convert("RGB").resize((SIZE, SIZE))) / 255.0)
        height = np.asarray(Image.open(f"{scans}/{slug}_disp.jpg").convert("L").resize((SIZE, SIZE))) / 255.0
        own_height = painted(folder, "bump")[..., 0] if name == "bark" else own[..., 3]
        broad = SIZE / 9
        # Colour: the scan's ratio to its own surroundings, on the painted broad tone.
        base = own[..., :3] if rock else linear(own[..., :3])
        if name == "bark":   # weathered bark is far greyer than fresh wood
            base = base * 0.20 + 0.80 * (base @ [0.2126, 0.7152, 0.0722])[..., None] * [1.10, 0.98, 0.86]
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
    sheet = leaf_sheet(plants)
    print("leaves", len(sheet) // 1024, "KB")
    lines.append(f'  leaves: ["{sheet}"]')
    with open(target, "w") as f:
        f.write("/* Photo scans from polyhaven.com (CC0: " + ",\n   ".join([", ".join(v[0] for v in SCANS.values()), ", ".join(sorted({v[0] for v in LEAVES}))]) +
                ").\n   Written by tools/bake-photo-textures.py - do not edit. */\n"
                "(window.InselAdventure = window.InselAdventure || {}).PhotoTextureData = {\n" + ",\n".join(lines) + "\n};\n")


if __name__ == "__main__":
    main(*sys.argv[1:])
