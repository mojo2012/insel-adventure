"""Bake photo scans into assets/js/photo-textures.js.

Usage: bake-photo-textures.py <scans> <painted> <plants> <out.js>

scans:   <slug>_diff.jpg and <slug>_disp.jpg from polyhaven.com (CC0), 1k
plants:  <slug>_diff.jpg and <slug>_alpha.jpg of the plant models there (CC0)
painted: raw RGBA dumps of the textures the game paints itself, <name>_<w>x<h>.raw

The broad colours and heights come from the painted textures, because the
shaders place moss, scree and patches by them; every finer structure comes
from the scan. That also flattens the scan, so its tiling hardly shows.
Needs numpy, scipy and Pillow.
"""
import base64, glob, io, sys
from multiprocessing import Pool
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
    ("grass_medium_02", (370, 238, 417, 743), 0, (768, 640, 64, 384)),
    ("grass_medium_02", (461, 58, 627, 781), 0, (832, 640, 64, 384)),
    ("grass_medium_02", (289, 943, 794, 990), 1, (896, 640, 64, 384)),
    ("dandelion_01", (507, 681, 985, 867), 3, (0, 1152, 128, 256)),
    ("flower_gazania", (287, 535, 763, 720), 3, (256, 1152, 128, 256)),
    ("dandelion_01", (201, 189, 411, 816), 2, (128, 1152, 128, 256)),
    ("periwinkle_plant", (325, 819, 624, 992), 3, (512, 1152, 128, 256)),
    ("shrub_sorrel_01", (5, 19, 398, 369), 0, (640, 1152, 128, 128)),
    ("celandine_01", (775, 130, 985, 370), 0, (640, 1280, 128, 128)),
]
SHEET = (1024, 1408)
PLAIN = (960, 640, 64, 384)   # nothing but the mean, for stems and buds

# Blossoms from above: (scan, box, place, tint of the petals or None, middle).
# Petals keep only their light and shade when tinted. The middle is a tint and
# its radius, both as a share of the blossom.
BLOSSOMS = [
    ("flower_ursinia", (485, 233, 796, 497), (0, 1024, 128, 128), (0.95, 0.94, 0.90), ((0.93, 0.66, 0.10), 0.27)),      # daisy
    ("periwinkle_plant", (296, 252, 538, 499), (128, 1024, 128, 128), (0.86, 0.13, 0.06), ((0.09, 0.05, 0.08), 0.24)),  # poppy
    ("dandelion_01", (825, 20, 1012, 249), (256, 1024, 128, 128), (0.24, 0.32, 0.86), ((0.35, 0.18, 0.62), 0.30)),      # cornflower
    ("periwinkle_plant", (816, 613, 989, 790), (384, 1024, 128, 128), (0.98, 0.80, 0.08), ((0.80, 0.62, 0.10), 0.26)),  # buttercup
    ("celandine_01", (291, 759, 417, 892), (512, 1024, 128, 128), None, None),
    ("dandelion_01", (593, 22, 805, 261), (640, 1024, 128, 128), (0.86, 0.52, 0.72), ((0.72, 0.36, 0.58), 0.30)),       # clover
    ("periwinkle_plant", (296, 252, 538, 499), (768, 1024, 128, 128), (0.56, 0.42, 0.86), ((0.40, 0.26, 0.66), 0.20)),  # lavender, heather
    ("dandelion_01", (593, 22, 805, 261), (896, 1024, 128, 128), None, None),
]

# Things made or found, half as large: (scan, quarter turns, mean colour in the
# game, sharpness, darkest and brightest ratio, share of its broad patches, quality)
SMALL = 512
SURFACES = {
    "wood": ("rough_wood", 1, (0.68, 0.62, 0.54), 0.9, (0.35, 1.5), 0.5, 66),
    "palm": ("palm_tree_bark", 0, (0.60, 0.56, 0.50), 0.8, (0.50, 1.4), 0.4, 66),
    "pineBark": ("pine_bark", 0, (0.56, 0.50, 0.45), 1.0, (0.3, 1.8), 0.6, 68),
    "clay": ("clay_plaster", 0, (0.90, 0.88, 0.86), 2.2, (0.6, 1.25), 1.0, 60),
    "thatch": ("reed_roof_04", 0, (0.58, 0.50, 0.37), 1.0, (0.3, 1.7), 0.4, 66),
    "soil": ("farm_soil", 0, (0.58, 0.56, 0.54), 1.1, (0.3, 1.7), 0.6, 64),
    "iron": ("rust_coarse_01", 0, (0.62, 0.58, 0.55), 1.6, (0.4, 1.6), 1.0, 60),
    "cloth": ("hessian_230", 0, (0.72, 0.70, 0.66), 1.0, (0.4, 1.4), 0.6, 60),
}
# Light and height only, coloured by the ground's own shader.
GROUND = {"mud": ("brown_mud_03", 1.1, (0.3, 1.9))}


def cut_out(plants, slug, box):
    """Colour and alpha of the biggest piece in a box, without crumbs of its neighbours."""
    x0, y0, x1, y1 = box
    colour = np.asarray(Image.open(f"{plants}/{slug}_diff.jpg").convert("RGB"))[y0:y1, x0:x1] / 255.0
    try:
        alpha = np.asarray(Image.open(f"{plants}/{slug}_alpha.jpg").convert("L"))[y0:y1, x0:x1] / 255.0
    except FileNotFoundError:   # stands on black
        alpha = np.clip(colour.max(-1) * 6 - 0.4, 0, 1)
    parts, _ = label(alpha > 0.15)
    return colour, alpha * (parts == np.bincount(parts.ravel())[1:].argmax() + 1)


def place_blossom(sheet, plants, slug, box, place, tint, middle):
    colour, alpha = cut_out(plants, slug, box)
    rows, cols = np.where(alpha > 0.5)
    colour, alpha = (a[rows.min():rows.max() + 1, cols.min():cols.max() + 1] for a in (colour, alpha))
    solid = (alpha > 0.7).astype(float)
    light = colour.max(-1)
    if tint:
        yy, xx = np.mgrid[0:alpha.shape[0], 0:alpha.shape[1]]
        r = np.hypot((xx / alpha.shape[1] - 0.5) * 2, (yy / alpha.shape[0] - 0.5) * 2)
        inner = np.clip((middle[1] - r) / 0.05 + 0.5, 0, 1)[..., None]
        outer = (r > middle[1] * 1.1) * solid
        petal = np.clip(light / ((light * outer).sum() / outer.sum()), 0.45, 1.25)[..., None] * tint
        core = np.clip(light / ((light * (r < middle[1])).sum() / (r < middle[1]).sum()), 0.45, 1.6)[..., None] * middle[0]
        colour = petal * (1 - inner) + core * inner
    soft = np.stack([gaussian_filter(colour[..., k] * solid, 5) for k in range(3)], -1)
    around = gaussian_filter(solid, 5)[..., None]
    mean = (colour * solid[..., None]).sum((0, 1)) / solid.sum()
    colour = np.where(solid[..., None] > 0, colour, np.where(around > 0.01, soft / np.maximum(around, 0.01), mean))
    im = Image.fromarray((np.clip(np.dstack([colour, alpha]), 0, 1) * 255 + 0.5).astype(np.uint8))
    x, y, w, h = place
    sheet[y:y + h, x:x + w, :3] = (np.clip(mean, 0, 1) * 255).astype(np.uint8)
    sheet[y + 2:y + h - 2, x + 2:x + w - 2] = np.asarray(im.resize((w - 4, h - 4), Image.LANCZOS))


def detail(folder, slug, turns, sharp, limits, patches):
    """A small scan as the ratio to its own mean, and its height around 0.5."""
    def picture(kind, mode):
        im = Image.open(f"{folder}/{slug}_{kind}.jpg").convert(mode)
        if slug == "reed_roof_04":   # its top is the ridge of the roof
            im = im.crop((0, 90, 1024, 1024))
        return np.rot90(np.asarray(im.resize((SMALL, SMALL), Image.LANCZOS)) / 255.0, turns)
    photo, height = linear(picture("diff", "RGB")), picture("disp", "L")
    if slug == "reed_roof_04":   # and no longer tiles: fade its end into its start
        photo, height = seamless(photo), seamless(height[..., None])[..., 0]
    broad = SMALL / 9
    wide = blur(photo, broad)
    ratio = np.clip((photo + 0.004) / (wide + 0.004), *limits) * (wide / wide.mean((0, 1))) ** patches
    ratio = ratio ** sharp
    if slug in ("rust_coarse_01", "pine_bark"):   # the game has blank and dark iron and greyer pines, too
        ratio = ratio.mean(-1, keepdims=True) * 0.7 + ratio * 0.3
    if slug == "rough_wood":   # its height holds one deep notch and nothing of the grain
        height = ratio.mean(-1)
    fine = height - gaussian_filter(height, broad, mode="wrap")
    fine = np.clip(fine / fine.std(), -3, 3)
    return ratio / ratio.mean((0, 1)), 0.5 + fine * 0.16


def seamless(a, band=64):
    fade = np.linspace(0, 1, band)[:, None, None]
    a = a.copy()
    a[:band] = a[:band] * fade + a[-band:] * (1 - fade)
    a = a[:-band]
    return np.stack([np.asarray(Image.fromarray(a[..., k].astype(np.float32)).resize((SMALL, SMALL), Image.BICUBIC)) for k in range(a.shape[-1])], -1)


def leaf_sheet(plants):
    """Leaves with their own colour taken out: 0.6 is the mean of each scan."""
    sheet = np.zeros((SHEET[1], SHEET[0], 4), np.uint8)
    x, y, w, h = PLAIN
    sheet[y:y + h, x:x + w] = (153, 153, 153, 255)
    for slug, (x0, y0, x1, y1), turns, (x, y, w, h) in LEAVES:
        colour, alpha = cut_out(plants, slug, (x0, y0, x1, y1))
        weight = (alpha > 0.7)[..., None]
        mean = (colour * weight).sum((0, 1)) / weight.sum()
        # Bleed the colour outwards, so no edge shows the background.
        soft = np.stack([gaussian_filter(colour[..., k] * weight[..., 0], 6) for k in range(3)], -1)
        around = gaussian_filter(weight[..., 0].astype(float), 6)[..., None]
        colour = np.where(weight, colour, np.where(around > 0.01, soft / np.maximum(around, 0.01), mean))
        a = np.concatenate([np.clip(colour / mean * 0.6, 0, 1), alpha[..., None]], -1)
        im = Image.fromarray((a * 255 + 0.5).astype(np.uint8)).rotate(-90 * turns, expand=True)
        scale = min((w - 6) / im.width, (h - 4) / im.height)
        if slug == "grass_medium_02":   # narrower than their place: broader, not longer
            im = im.resize((w - 6, h - 4), Image.LANCZOS)
        else:
            im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
        left, top = x + (w - im.width) // 2, y + h - im.height   # stalk below, tip on top
        sheet[y:y + h, x:x + w, :3] = 153
        sheet[top:y + h, left:left + im.width] = np.asarray(im)
    for blossom in BLOSSOMS:
        place_blossom(sheet, plants, *blossom)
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


def big(job):
    """One large scan on the broad colours of the painted texture."""
    scans, folder, name = job
    slug, sharp, quality = SCANS[name]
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
    return (f'    {"rock" if rock else name}: ["{pair[0]}",\n        "{pair[1]}"]')


def small(job):
    """One small scan with the mean colour the game had there."""
    scans, _, name = job
    if name in GROUND:
        slug, sharp, limits = GROUND[name]
        ratio, height = detail(scans, slug, 0, sharp, limits, 0.3)
        pair = [webp(ratio.mean(-1) * 0.5, 66), webp(height, 66)]
    else:
        slug, turns, mean, sharp, limits, patches, quality = SURFACES[name]
        ratio, height = detail(scans, slug, turns, sharp, limits, patches)
        pair = [webp(srgb(ratio * linear(np.array(mean))), quality), webp(height, 64)]
    print(name, slug, [len(p) // 1024 for p in pair], "KB")
    return f'    {name}: ["{pair[0]}",\n        "{pair[1]}"]'


def main(scans, folder, plants, target):
    with Pool() as pool:
        lines = pool.map(big, [(scans, folder, name) for name in SCANS], 1) + \
            pool.map(small, [(scans, folder, name) for name in list(SURFACES) + list(GROUND)], 1)
    sheet = leaf_sheet(plants)
    print("leaves", len(sheet) // 1024, "KB")
    lines.append(f'    leaves: ["{sheet}"]')
    with open(target, "w") as f:
        f.write("/* Photo scans from polyhaven.com (CC0: " + ",\n   ".join([", ".join(v[0] for v in SCANS.values()), ", ".join(v[0] for d in (SURFACES, GROUND) for v in d.values()),
                                                                              ", ".join(sorted({v[0] for v in LEAVES + BLOSSOMS}))]) +
                ").\n   Written by tools/bake-photo-textures.py - do not edit. */\n"
                "(window.InselAdventure = window.InselAdventure || {}).PhotoTextureData = {\n" + ",\n".join(lines) + "\n};\n")


if __name__ == "__main__":
    main(*sys.argv[1:])
