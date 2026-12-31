"""Bake the worn paper and leather of the dialogs into assets/ui/*.webp.

Usage: bake-paper.py <scans> <out dir> [name ...]

scans: fabric_leather_02.jpg and dark_wooden_planks.jpg from polyhaven.com (CC0).

Every sheet comes as two pictures: the sheet itself, and what the wear rubs
off ("-wear"): the same paper, visible only along folds, scuffs and torn edges,
which the page lays over the writing. "note", "sheet" and the pictures of "hud" are
cut into nine by CSS (border-image), so their folds must run through the edge strips only.
All sizes are CSS pixels. Needs numpy, scipy and Pillow.
"""
import os, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image
from scipy import ndimage as nd

SCANS, OUT = sys.argv[1:3]
K = 1.5          # picture pixels per CSS pixel while baking
FAR = 1e3


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(h, w, scale, rng, octaves=5, gain=.5, stretch=1):
    out, amp, total = np.zeros((h, w)), 1, 0
    for i in range(octaves):
        s = max(scale / 2 ** i, 1.5)
        grid = rng.standard_normal((int(h / s) + 4, int(w / s / stretch) + 4))
        z = nd.zoom(grid, (s, s * stretch), order=3 if s > 3 else 1)[:h, :w]
        if z.shape != (h, w):
            z = np.pad(z, ((0, max(0, h - z.shape[0])), (0, max(0, w - z.shape[1]))), mode="reflect")[:h, :w]
        out += z / z.std() * amp
        total += amp * amp
        amp *= gain
    return out / total ** .5


def paper(W, H, seed, folds_x=(), folds_y=(), bites=(), stains=(), rings=(), pad=14,
          tone=(196, 178, 136), soot=1., left=True, right=True, rag=1.):
    """Colours, mask and wear of a torn sheet. bites: (x, y, rx, ry) torn out,
    stains: (x, y, radius, strength) of sea water, rings: (x, y, radius) of cups."""
    rng = np.random.default_rng(seed)
    w, h = int(W * K), int(H * K)
    Y, X = np.mgrid[0:h, 0:w] / K
    broad, mid = noise(h, w, 260, rng, 6, .55), noise(h, w, 60, rng, 5, .6)
    fine, fibre = noise(h, w, 7, rng, 3, .7), noise(h, w, 5, rng, 2, .6, stretch=5)
    edge = np.minimum(np.minimum(Y, H - Y), np.minimum(X if left else FAR, (W - X) if right else FAR)) - pad
    for bx, by, rx, ry in bites:
        edge = np.minimum(edge, (np.hypot((X - bx) / rx, (Y - by) / ry) - 1) * min(rx, ry))
    broad = broad - (broad.mean() if rag < 1 else 0)
    edge = edge + (mid * 3.6 + broad * 3.2 + fine * .9) * rag
    # Folds, with rips running in from the edge.
    crease, rip = np.zeros((h, w)), np.full((h, w), FAR)
    for at, upright in [(f, 1) for f in folds_x] + [(f, 0) for f in folds_y]:
        c = (X if upright else Y) - at - broad * 1.6 - mid * .7
        along, length = (Y, H) if upright else (X, W)
        crease += np.exp(-(c / 1.1) ** 2) + np.exp(-(c / 7) ** 2) * .33
        for reach, way in ((24 + rng.random() * 50, along), (20 + rng.random() * 46, length - along)):
            rip = np.minimum(rip, np.where(way < reach + pad, abs(c) - (1 - way / (reach + pad)) * 5, FAR))
    for x in folds_x:
        for y in folds_y:
            rip = np.minimum(rip, np.hypot(X - x, (Y - y) * 1.2) - 4 - mid * 3 - fine)
    mask = smooth(-.4, .7, np.minimum(edge, rip))
    col = np.array(tone)[None, None] * (1 + .055 * broad + .035 * mid + .03 * fine + .02 * fibre)[..., None]

    def tint(amount, colour):
        nonlocal col
        amount = np.clip(amount, 0, 1)[..., None]
        col = col * (1 - amount + amount * np.array(colour) / 255)

    inside = np.clip(edge, 0, None)
    tint((np.exp(-inside / (26 + 9 * broad.clip(-1.5, 2))) * .62 + np.exp(-inside / 90) * .3) * soot, (108, 78, 44))
    tint(smooth(.7, 2.2, broad) * .35, (150, 116, 74))
    for sx, sy, r, k in stains:
        q = np.hypot(X - sx, (Y - sy) * 1.15) / r + broad * .13 + mid * .05
        tint(smooth(1.02, .9, q) * .16 * k, (140, 112, 74))
        for at, much in ((1, 1), (.86, .45), (.7, .25)):
            tint((np.exp(-((q - at) / .012) ** 2) * .55 + np.exp(-np.clip(at - q, 0, None) / .05) * (q < at) * .3) * much * k, (112, 78, 42))
    for sx, sy, r in rings:
        q = np.hypot(X - sx, Y - sy) + broad * 1.2
        tint((np.exp(-((q - r) / 2.2) ** 2) * .7 + np.exp(-((q - r + 4) / 4) ** 2) * .25) * smooth(-1.1, .6, broad + mid * .5 + .5), (94, 56, 24))
    tint(smooth(2.1, 2.9, noise(h, w, 16, rng, 2)) * .55, (126, 82, 40))
    tint(smooth(3.0, 3.5, noise(h, w, 5, rng, 1)) * .75, (70, 48, 28))
    lit = nd.gaussian_filter(mid * 1.1 + broad * 5 + crease * 6, 1.3)
    gy, gx = np.gradient(lit)
    col *= (1 + np.clip((gx + gy) * .2, -.09, .09))[..., None]
    tint(np.clip(crease * .42, 0, .5), (120, 90, 54))
    rim = np.clip(smooth(5.5, .8, np.minimum(edge, rip * 1.6)) * (.55 + .25 * fine), 0, .85)[..., None]
    col = col * (1 - rim) + np.array((214, 198, 160)) * rim
    col *= 1 - smooth(1.4, 0, np.minimum(edge, rip))[..., None] * .45
    wear = np.clip(crease * (.75 + .4 * mid), 0, 1) * .95 + smooth(1.25, 2.4, mid * .8 + fine * .55 + .15 * broad) * .5 + smooth(12, 2, edge) * .7
    return np.clip(col, 0, 255), mask, np.clip(wear, 0, .96) * mask


def leather(W, H, seed, radius=16, tone=(.36, .30, .30), hole=0):
    rng = np.random.default_rng(seed)
    w, h = int(W * K), int(H * K)
    Y, X = np.mgrid[0:h, 0:w] / K
    scan = Image.open(os.path.join(SCANS, "fabric_leather_02.jpg")).convert("RGB").crop((440, 0, 1024, 1024))
    im = np.asarray(scan.resize((int(584 * 1.35), int(1024 * 1.35))), float)
    t = np.concatenate([im, im[:, ::-1]], 1)
    t = np.tile(np.concatenate([t, t[::-1]], 0), (1, 2, 1))[:h, :w]
    broad, mid, fine = noise(h, w, 150, rng), noise(h, w, 40, rng, 5, .6), noise(h, w, 6, rng, 2)
    qx, qy = np.abs(X - W / 2) - (W / 2 - radius - 3), np.abs(Y - H / 2) - (H / 2 - radius - 3)
    edge = radius - np.hypot(qx.clip(0), qy.clip(0)) - np.minimum(np.maximum(qx, qy), 0) + mid * 1.3 + broad
    if hole:
        edge = np.minimum(edge, np.hypot(X - W / 2, Y - H / 2) - hole)
    t = t * .45 + t.mean(2, keepdims=True) * .55 * np.array((1.15, .98, .8))
    col = t * np.array(tone) * (1 + .16 * broad + .1 * mid)[..., None] * 1.25
    rub = np.clip(smooth(9, 1.5, edge + mid * 2.6) * (.62 + .3 * fine), 0, .8)[..., None]
    col = col * (1 - rub) + np.array((150, 112, 72)) * rub
    scratch = np.zeros((h, w))
    for _ in range(46):
        x0, y0, a, reach = rng.random() * W, rng.random() * H, rng.normal(.5, .7), rng.random() ** 2 * 110 + 12
        u = (X - x0) * np.cos(a) + (Y - y0) * np.sin(a)
        v = -(X - x0) * np.sin(a) + (Y - y0) * np.cos(a) + broad * 1.3
        scratch = np.maximum(scratch, np.exp(-(v / .6) ** 2) * smooth(reach, reach * .6, abs(u)) * rng.random())
    col = col * (1 - .55 * scratch[..., None]) + np.array((158, 122, 82)) * .55 * scratch[..., None]
    col *= (1 - .45 * smooth(4, 0, edge))[..., None]
    return np.clip(col, 0, 255), smooth(-.4, .8, edge)


class Canvas:
    """Layers with drop shadows, saved as webp."""
    def __init__(self, W, H):
        self.h, self.w = int(H * K), int(W * K)
        self.c, self.a = np.zeros((self.h, self.w, 3)), np.zeros((self.h, self.w))

    def put(self, rgb, mask, x, y, turn=0, shadow=(7, 9, .6)):
        if turn:
            im = Image.fromarray(np.dstack([rgb, mask * 255]).astype("uint8"), "RGBA").rotate(turn, Image.BICUBIC, expand=True)
            q = np.asarray(im, float)
            x -= (q.shape[1] - rgb.shape[1]) / 2 / K
            y -= (q.shape[0] - rgb.shape[0]) / 2 / K
            rgb, mask = q[..., :3], q[..., 3] / 255
        layer, colour = np.zeros((self.h, self.w)), np.zeros((self.h, self.w, 3))
        x, y, (h, w) = int(x * K), int(y * K), mask.shape
        x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + w, self.w), min(y + h, self.h)
        layer[y0:y1, x0:x1] = mask[y0 - y:y1 - y, x0 - x:x1 - x]
        colour[y0:y1, x0:x1] = rgb[y0 - y:y1 - y, x0 - x:x1 - x]
        dx, blur, dark = shadow
        fall = nd.shift(nd.gaussian_filter(layer, blur * K), (dx * K, dx * .4 * K), order=1) * dark
        fall = np.maximum(fall, nd.gaussian_filter(layer, 2 * K) * dark * .8)
        if self.h > 300:  # the shadow ends before the picture does
            yy, xx = np.mgrid[0:self.h, 0:self.w] / K
            fall *= smooth(0, 22, np.minimum(np.minimum(xx, self.w / K - xx), np.minimum(yy, self.h / K - yy)))
        self.blend(np.array((8, 5, 2)), fall)
        self.blend(colour, layer)
        return self

    def blend(self, colour, alpha):
        both = alpha + self.a * (1 - alpha)
        mix = (colour * alpha[..., None] + self.c * (self.a * (1 - alpha))[..., None]) / np.maximum(both, 1e-4)[..., None]
        self.c, self.a = np.where(both[..., None] > 1e-4, mix, 0), both

    def save(self, name, scale=1.25, quality=70):
        write(self.c, self.a, name, scale, quality)


def write(rgb, alpha, name, scale, quality):
    im = Image.fromarray(np.dstack([rgb, alpha * 255]).clip(0, 255).astype("uint8"), "RGBA")
    im = im.resize((round(im.width / K * scale), round(im.height / K * scale)), Image.LANCZOS)
    im.save(os.path.join(OUT, name + ".webp"), quality=quality, alpha_quality=quality, method=6)


class Wear:
    """The rubbed places of all sheets of one picture, in its coordinates."""
    def __init__(self, W, H):
        self.c, self.a = np.zeros((int(H * K), int(W * K), 3)), np.zeros((int(H * K), int(W * K)))

    def put(self, rgb, wear, x, y, much=.6):
        x, y, (h, w) = int(x * K), int(y * K), wear.shape
        self.c[y:y + h, x:x + w] = np.clip(rgb * 1.03, 0, 255)
        self.a[y:y + h, x:x + w] = wear * much
        return self

    def save(self, name):
        a = np.where(self.a < .05, 0, self.a)
        write(self.c, a, name + "-wear", 1, 45)


def shade_spine(rgb, at, width):
    rgb *= (1 - np.exp(-np.abs(np.arange(rgb.shape[1]) / K - at) / width) * .6)[None, :, None]


def planks():
    im = Image.open(os.path.join(SCANS, "dark_wooden_planks.jpg")).convert("RGB").resize((1600, 1600), Image.LANCZOS).crop((0, 170, 1600, 1070))
    Image.fromarray((np.asarray(im, float) * .62).astype("uint8")).save(os.path.join(OUT, "planks.webp"), quality=62, method=6)


def map_sheet():
    p, m, w = paper(1264, 706, 61, folds_x=(318, 634, 950), folds_y=(354,), pad=12, rings=((1120, 520, 45),),
                    bites=((1262, 706, 70, 46), (0, 0, 54, 40), (0, 430, 20, 46), (820, 0, 46, 11)), stains=((190, 560, 170, .8), (1130, 200, 130, .7)))
    Canvas(1280, 720).put(p, m, 7, 6, shadow=(5, 7, .6)).save("map")
    Wear(1280, 720).put(p, w, 7, 6, .4).save("map")


def book():
    c, wear = Canvas(1180, 690), Wear(1180, 690)
    c.put(*leather(1150, 650, 9), 15, 24, shadow=(13, 15, .75))
    for seed, x, turn in ((31, 30, .9), (32, 588, -.8)):
        p, m, _ = paper(560, 612, seed, pad=8)
        c.put(p * .88, m, x, 42, turn, shadow=(2, 3, .5))
    p, m, w = paper(556, 612, 33, bites=((0, 612, 78, 58), (0, 250, 15, 40), (330, 0, 50, 12)), stains=((90, 480, 170, .9), (430, 60, 120, .5)), pad=9, right=False)
    shade_spine(p, 556, 34)
    c.put(p, m, 34, 42, shadow=(2, 4, .55)); wear.put(p, w, 34, 42)
    p, m, w = paper(556, 612, 34, folds_y=(249,), bites=((556, 0, 58, 66), (556, 420, 18, 44), (240, 612, 60, 15)), stains=((470, 470, 150, .8),), rings=((330, 430, 46),), pad=9, left=False)
    shade_spine(p, 0, 34)
    c.put(p, m, 590, 42, shadow=(2, 4, .55)); wear.put(p, w, 590, 42)
    c.save("book"); wear.save("book")


def note():
    c = Canvas(560, 720).put(*leather(500, 672, 5), 30, 24, shadow=(12, 14, .7))
    for seed, x, y, turn in ((21, 66, 40, 1.6), (22, 62, 44, -1.1)):
        p, m, _ = paper(440, 630, seed, pad=9, stains=((300, 560, 150, .8),))
        c.put(p * .9, m, x, y, turn, shadow=(2, 3, .5))
    p, m, w = paper(444, 632, 23, bites=((444, 0, 62, 46), (446, 430, 17, 36), (150, 632, 44, 14)), stains=((400, 560, 170, .9), (60, 90, 110, .5)), rings=((345, 508, 44),), pad=9)
    shade_spine(p, 6, 26)
    c.put(p, m, 56, 42, shadow=(2, 4, .55)).save("note")
    Wear(560, 720).put(p, w, 56, 42).save("note")


def sheet():
    p, m, w = paper(700, 560, 71, bites=((700, 0, 56, 40), (0, 560, 48, 52), (0, 210, 14, 34), (430, 560, 46, 11)), stains=((610, 470, 130, .9), (90, 80, 100, .5)), pad=9)
    Canvas(728, 588).put(p, m, 12, 8, shadow=(6, 8, .65)).save("sheet")
    Wear(728, 588).put(p, w, 12, 8).save("sheet")


def scraps():
    p, m, _ = paper(220, 220, 62, pad=7, rag=.5, soot=.9, bites=((220, 0, 26, 20),), stains=((60, 170, 60, .6),))
    Canvas(230, 230).put(p, m, 4, 3, shadow=(3, 5, .6)).save("scrap", 1.5)
    for i, tone in enumerate([(196, 178, 136), (104, 132, 126), (190, 146, 78), (150, 74, 54)]):
        p, m, _ = paper(128, 76, 50 + i, tone=tone, pad=5, soot=.9, rag=.4)
        Canvas(140, 84).put(p, m, 5, 3, shadow=(2, 3, .4)).save("tab%d" % i, 1.5)
    p, m, _ = paper(462, 68, 77, tone=(150, 44, 32), pad=5, soot=.75, rag=.4, bites=((462, 60, 16, 14),))
    Canvas(470, 76).put(p, m, 3, 3, shadow=(2, 3, .35)).save("strip", 1.5)


def hud():
    """Slips of three sizes, belt and patch of the display during the game, cut into nine as well."""
    p, m, _ = paper(256, 120, 91, pad=5, rag=.42, soot=.6, bites=((256, 0, 13, 10),))
    Canvas(264, 128).put(p, m, 3, 3, shadow=(2, 4, .55)).save("slip", 1.5)
    p, m, _ = paper(232, 40, 95, pad=3, rag=.24, soot=.4)
    Canvas(240, 48).put(p, m, 3, 3, shadow=(2, 3, .55)).save("label", 1.5)
    p, m, _ = paper(48, 48, 98, pad=3, rag=.24, soot=.4)
    Canvas(56, 56).put(p, m, 3, 3, shadow=(2, 3, .55)).save("chip", 1.5)
    c, m = leather(720, 72, 17, radius=11, tone=(.42, .33, .30))
    Canvas(728, 80).put(c, m, 3, 2, shadow=(2, 5, .6)).save("belt", 1.25)
    c, m = leather(76, 76, 23, radius=13, tone=(.42, .33, .30))
    Canvas(84, 84).put(c, m, 3, 2, shadow=(2, 4, .55)).save("patch", 1.5)


def ring():
    """The leather ring around the small map: two seams and a brass stud between every two directions."""
    size, outer, inner = 248, 121, 93
    c, m = leather(size, size, 29, radius=outer, tone=(.42, .33, .30), hole=inner)
    Y, X = np.mgrid[0:c.shape[0], 0:c.shape[1]] / K - size / 2
    r, turn = np.hypot(X, Y), np.arctan2(Y, X) / (2 * np.pi) % 1
    for at, count in ((outer - 6, 66), (inner + 5, 56)):
        along = abs((turn * count) % 1 - .5) * 2 * np.pi * at / count
        thread = smooth(1.35, .55, abs(r - at)) * smooth(3.6, 2.8, along)
        c *= (1 - .55 * smooth(3, .5, abs(r - at)))[..., None]
        c = c * (1 - thread[..., None]) + np.array((214, 184, 132)) * thread[..., None]
    for k in range(4):
        a = np.pi / 4 + k * np.pi / 2
        x, y = X - np.cos(a) * (outer + inner) / 2, Y - np.sin(a) * (outer + inner) / 2
        d = np.hypot(x, y)
        c *= (1 - .6 * smooth(7, 4.5, d))[..., None]
        light = np.clip(.62 - (x + y) * .11, .3, 1.15)[..., None]
        stud = smooth(5, 4.2, d)[..., None]
        c = c * (1 - stud) + np.array((226, 178, 96)) * light * stud
    Canvas(256, 256).put(np.clip(c, 0, 255), m, 4, 3, shadow=(1, 4, .6)).save("ring", 1.5)


def button():
    """A round leather button like the ring: made of the leather of the finished belt.webp, one seam, no scan needed."""
    size, outer, scale = 72, 33, 3
    belt = Image.open(os.path.join(OUT, "belt.webp")).convert("RGB")
    side = int(60 * 1.25)
    piece = belt.crop((360, (belt.height - side) // 2, 360 + side, (belt.height + side) // 2)).resize((size * scale, size * scale), Image.BICUBIC)
    c = np.asarray(piece, float)
    rng = np.random.default_rng(37)
    h = size * scale
    Y, X = np.mgrid[0:h, 0:h] / scale - size / 2
    broad, fine = noise(h, h, 60, rng), noise(h, h, 5, rng, 2)
    r, turn = np.hypot(X, Y), np.arctan2(Y, X) / (2 * np.pi) % 1
    edge = outer - r + broad * .7
    c *= (1 + .07 * fine)[..., None]
    # A cushion: light from the top left, dark towards the edge.
    c *= np.clip(1.22 - (X + Y) * .008 - .5 * smooth(outer * .55, outer, r), .4, 1.4)[..., None]
    rub = np.clip(smooth(3.2, .6, edge) * (.6 + .25 * fine), 0, .8)[..., None]
    c = c * (1 - rub) + np.array((150, 112, 72)) * rub
    at, count = outer - 4, 34
    along = abs((turn * count) % 1 - .5) * 2 * np.pi * at / count
    thread = smooth(.95, .4, abs(r - at)) * smooth(2, 1.4, along)
    c *= (1 - .6 * smooth(2.4, .4, abs(r - at)))[..., None]
    c = c * (1 - thread[..., None]) + np.array((214, 184, 132)) * thread[..., None]
    mask = smooth(-.3, .5, edge)
    fall = np.clip(nd.shift(nd.gaussian_filter(mask, 1.6 * scale), (scale, scale * .5), order=1) * .6, 0, 1)
    a = mask + fall * (1 - mask)
    c = np.clip(c, 0, 255) * (mask / np.maximum(a, 1e-3))[..., None]
    Image.fromarray(np.dstack([c, a * 255]).astype("uint8"), "RGBA").save(os.path.join(OUT, "button.webp"), quality=88, method=6)


def hide():
    """The leather of the one dialog: a piece that repeats without a seam, coloured like the finished button.webp, no scan needed."""
    from scipy.spatial import cKDTree
    size = 768
    done = np.asarray(Image.open(os.path.join(OUT, "button.webp")).convert("RGB"), float)
    near, far = int(done.shape[0] * .35), int(done.shape[0] * .65)
    tone = done[near:far, near:far].mean((0, 1)) * 1.12
    rng = np.random.default_rng(4)
    # The grain: little cushions, lit from the top left.
    dots = rng.random((11000, 2)) * size
    around = np.concatenate([dots + (dx * size, dy * size) for dx in (-1, 0, 1) for dy in (-1, 0, 1)])
    Y, X = np.mgrid[:size, :size]
    gap = cKDTree(around).query(np.stack([Y.ravel(), X.ravel()], 1), k=2)[0]
    grain = nd.gaussian_filter(np.clip(gap[:, 1] - gap[:, 0], 0, 3.5).reshape(size, size), .8, mode="wrap")
    light = np.roll(grain, 1, 0) - np.roll(grain, -1, 0) + np.roll(grain, 1, 1) - np.roll(grain, -1, 1)

    def cloud(width):
        a = nd.gaussian_filter(rng.standard_normal((size, size)), width, mode="wrap")
        return a / a.std()
    shade = 1 + .075 * light + .05 * (grain - grain.mean()) + .09 * cloud(60) + .05 * cloud(14) + .025 * cloud(1)
    scratch = np.zeros((size, size))
    for _ in range(26):
        turn, (x, y) = rng.random() * 2 * np.pi, rng.random(2) * size
        for along in np.linspace(0, rng.integers(30, 150), 300):
            scratch[int(y + np.sin(turn + along * .002) * along) % size, int(x + np.cos(turn) * along) % size] = 1
    shade += .55 * nd.gaussian_filter(scratch, .6, mode="wrap")
    Image.fromarray(np.clip(shade[..., None] * tone, 0, 255).astype("uint8")).save(os.path.join(OUT, "leather.webp"), quality=80, method=6)


def run(name):
    ALL[name]()


ALL = {"planks": planks, "map": map_sheet, "book": book, "note": note, "sheet": sheet, "scraps": scraps, "hud": hud, "ring": ring, "button": button, "leather": hide}
if __name__ == "__main__":
    with Pool() as pool:
        pool.map(run, sys.argv[3:] or list(ALL), 1)
