"""Make assets/models/nature/birch.glb from the "Five Birch Trees Pack" of LOLIPOP (CC BY 4.0).

Usage: python3 -I tools/models/birch.py <five_birch_trees_pack_lowpoly_lods.glb>

https://sketchfab.com/3d-models/five-birch-trees-pack-lowpoly-lods-08fe5117138e4fdaa7ca440ef1201e07

Two of its trees, each one unit high and standing at the origin, as trunk, limbs and leaves:
the game fells and climbs the trunk alone. What the pack keeps in one picture is sorted by
use: the dark foot of the trunk becomes a picture of its own, laid like the bark above it,
so that no seam shows. Leaves get the light of a whole crown: normals pointing outward, and
paint that is darker inside. The simpler level of the pack has lost half of the leaves, so that
of the crown is made here. The property "line" of a trunk says where its middle is and how
thick it is: height, x, z, radius, one after the other. A bough is what lies there when one is cut up. Needs numpy, scipy and Pillow.
"""
import io, json, os, struct, sys
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

TREES = ["Birch", "Birch_2"]          # one trunk each, and the fewest triangles
LEVELS = [("", "_LOD1"), ("-less", "_LOD2")]
ATLAS = (0.003, 0.509)                # where the foot lies in the picture of the leaves, both ways
AROUND = 11                           # corners of a ring of the trunk
FAR_AROUND, FAR_ROWS = 5, 7           # the trunk for further away
BOUGHS = [("Birch", 2.3), ("Birch_2", 1.5)]   # which limb lies on the ground where one was cut up: the one about this long
TWIGS = [((0.910, 0.008), (0.660, 0.455), (0.515, 0.0, 0.967, 0.485)), ((0.428, 0.515), (0.155, 0.95), (0.015, 0.513, 0.432, 0.985))]   # sprays in the picture: where the stem begins and ends, and their edges
LYING = [(0.16, 1.1, 0.62, 0.15), (0.24, -1.0, 0.68, 0.45), (0.36, 0.9, 0.66, 0.60), (0.46, -0.8, 0.64, 0.10), (0.56, 0.6, 0.62, 0.35), (0.66, -0.6, 0.58, 0.65),
         (0.76, 0.5, 0.54, 0.12), (0.84, -0.35, 0.52, 0.40), (0.94, 0.0, 0.50, 0.25)]   # sprays of a bough: how far along it, radians aside, length, radians upwards
SPRAY = (2, 2)                        # squares of a spray of leaves further away, across and along
DEEP = 1.0                            # metres the foot goes on below the ground
BARK, FOOT, LEAF = 1024, 512, 2048    # pixels
TARGET = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "assets", "models", "nature", "birch.glb")


class Pack:
    def __init__(self, path):
        raw = open(path, "rb").read()
        size = struct.unpack("<I", raw[12:16])[0]
        self.json, self.body = json.loads(raw[20:20 + size]), raw[28 + size:]
        self.parent = {c: i for i, n in enumerate(self.json["nodes"]) for c in n.get("children", [])}

    def view(self, number):
        v = self.json["bufferViews"][number]
        start = v.get("byteOffset", 0)
        return self.body[start:start + v["byteLength"]], v.get("byteStride")

    def image(self, number):
        return Image.open(io.BytesIO(self.view(self.json["images"][number]["bufferView"])[0]))

    def numbers(self, number):
        a = self.json["accessors"][number]
        wide = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}[a["type"]]
        kind = np.dtype({5126: "<f4", 5125: "<u4", 5123: "<u2"}[a["componentType"]])
        data, stride = self.view(a["bufferView"])
        size, start = kind.itemsize * wide, a.get("byteOffset", 0)
        step = stride or size
        rows = [data[start + i * step:start + i * step + size] for i in range(a["count"])]
        return np.frombuffer(b"".join(rows), kind).reshape(-1, wide)

    def matrix(self, number):
        whole = np.eye(4)
        while number is not None:
            n = self.json["nodes"][number]
            if "matrix" in n:
                own = np.array(n["matrix"], float).reshape(4, 4).T
            else:
                x, y, z, w = n.get("rotation", [0, 0, 0, 1])
                own = np.eye(4)
                own[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                                        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                                        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(n.get("scale", [1, 1, 1]))
                own[:3, 3] = n.get("translation", [0, 0, 0])
            whole, number = own @ whole, self.parent.get(number)
        return whole

    def trees(self):
        """{ name: { "bark" | "leaf": shape } }, a shape is { p, n, uv, tri }."""
        found = {}
        for i, node in enumerate(self.json["nodes"]):
            if "mesh" not in node:
                continue
            name, turn = node["name"], self.matrix(i)
            shape = self.json["meshes"][node["mesh"]]["primitives"][0]
            a = shape["attributes"]
            normal = self.numbers(a["NORMAL"]) @ np.linalg.inv(turn[:3, :3])
            made = {"p": self.numbers(a["POSITION"]) @ turn[:3, :3].T + turn[:3, 3], "n": unit(normal),
                    "uv": self.numbers(a["TEXCOORD_0"]).astype(float), "tri": self.numbers(shape["indices"]).reshape(-1, 3).astype(int)}
            tree = name.split("_Birch_")[0] if name.count("Birch") > 1 else name
            found.setdefault(tree, {})["leaf" if "Atlas" in name else "bark"] = made
        return found


def unit(v):
    return v / (np.linalg.norm(v, axis=1, keepdims=True) + 1e-9)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def pieces(shape):
    """Number of the piece every corner belongs to; corners in the same place hang together."""
    known, root = {}, []
    place = [known.setdefault(tuple(p), len(known)) for p in np.round(shape["p"], 3).tolist()]
    root = list(range(len(known)))

    def find(a):
        while root[a] != a:
            root[a] = root[root[a]]
            a = root[a]
        return a
    for a, b, c in shape["tri"]:
        root[find(place[b])] = find(place[a])
        root[find(place[c])] = find(place[a])
    return np.array([find(i) for i in place])


def take(shape, corners):
    """The triangles between the corners marked."""
    tri = shape["tri"][corners[shape["tri"]].all(axis=1)]
    used, back = np.unique(tri, return_inverse=True)
    return dict({k: v[used] for k, v in shape.items() if k != "tri"}, tri=back.reshape(-1, 3))


def join(shapes):
    tri, start = [], 0
    for s in shapes:
        tri.append(s["tri"] + start)
        start += len(s["p"])
    return dict({k: np.vstack([s[k] for s in shapes]) for k in shapes[0] if k != "tri"}, tri=np.vstack(tri))


def rings(shape):
    """Rings of the trunk from the bottom up: [height, x, z, radius, v]."""
    out, uv, at = [], shape["uv"], 0
    while at + AROUND <= len(uv):
        u = uv[at:at + AROUND]
        if np.allclose(np.diff(u[:, 0]), 1 / (AROUND - 1), atol=0.01) and np.ptp(u[:, 1]) < 0.01 and np.linalg.norm(shape["p"][at] - shape["p"][at + AROUND - 1]) < 1e-3:
            p = shape["p"][at:at + AROUND - 1]
            mid = p.mean(0)
            out.append([mid[1], mid[0], mid[2], np.linalg.norm(p - mid, axis=1).mean(), u[0, 1]])
            at += AROUND
        else:
            at += 1
    return np.array(sorted(out))


def line_of(foot, trunk):
    """The rings that follow each other; those of twigs that leave the trunk are thinner and beside it."""
    all_rings = np.vstack([rings(foot), rings(trunk)])
    all_rings = all_rings[np.argsort(all_rings[:, 0])]
    line = [all_rings[0]]
    for r in all_rings[1:]:
        last = line[-1]
        high = r[0] - last[0]
        if high > 0.05 and np.hypot(*(r[1:3] - last[1:3])) < 0.12 + high * 0.75 and r[3] > last[3] * 0.5:
            line.append(r)
    tip = trunk["p"][np.argmax(trunk["p"][:, 1])]
    return np.array(line + [np.array([tip[1], tip[0], tip[2], 0.004, 0])])


def far_trunk(line, top):
    """A plain tube along the line; v is -1 to 0 on the foot, more on the bark above. Where they meet it has two rings."""
    rows = [(-DEEP, -0.98), (0, -1), (top, -1e-4)] + [(y, (y - top) / top) for y in np.linspace(top, line[-1, 0], FAR_ROWS)]
    p, n, uv, tri = [], [], [], []
    for j, (y, v) in enumerate(rows):
        x, z, r = (np.interp(y, line[:, 0], line[:, k]) for k in (1, 2, 3))
        for i in range(FAR_AROUND + 1):
            a = i / FAR_AROUND * 2 * np.pi
            p.append([x + np.cos(a) * r, y, z + np.sin(a) * r])
            n.append([np.cos(a), 0, np.sin(a)])
            uv.append([i / FAR_AROUND, v])
            if i and j and rows[j - 1][0] < y:
                b = j * (FAR_AROUND + 1) + i
                c = b - FAR_AROUND - 1
                tri += [[c - 1, b - 1, c], [c, b - 1, b]]
    return {"p": np.array(p), "n": np.array(n), "uv": np.array(uv), "tri": np.array(tri)}


def rooted(foot):
    """The foot goes on below the ground: its lowest ring once more, further down."""
    low = foot["p"][:, 1] < foot["p"][:, 1].min() + 0.06
    edge = {}
    for t in foot["tri"]:
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            if low[a] and low[b]:
                edge[(a, b)] = 1
    corners = np.where(low)[0]
    now = {c: len(foot["p"]) + i for i, c in enumerate(corners)}
    p = foot["p"][corners] - [0, DEEP, 0]
    uv = foot["uv"][corners] + [0, 0.1]
    tri = [t for a, b in edge if (b, a) not in edge for t in ([b, a, now[a]], [b, now[a], now[b]])]
    return {"p": np.vstack([foot["p"], p]), "n": np.vstack([foot["n"], foot["n"][corners]]), "uv": np.vstack([foot["uv"], uv]), "tri": np.vstack([foot["tri"], tri])}


def crown_light(leaves):
    p = leaves["p"]
    mid, half = (p.min(0) + p.max(0)) / 2, (p.max(0) - p.min(0)) / 2
    out = (p - mid) / half
    leaves["n"] = unit(unit(out) + 0.35 * leaves["n"] * np.sign((leaves["n"] * out).sum(1, keepdims=True)) + [0, 0.25, 0])
    leaves["color"] = np.repeat(0.52 + 0.48 * smooth(0.15, 0.85, np.linalg.norm(out, axis=1))[:, None], 3, 1)
    return leaves


def plain_sprays(leaves):
    """Every spray of leaves, a bent sheet, as a sheet of few corners bent the same way: seen from afar it is the same crown."""
    of, out = pieces(leaves), []
    for one in np.unique(of):
        here = of == one
        uv, p = leaves["uv"][here], leaves["p"][here]
        low, high = uv.min(0), uv.max(0)

        def terms(q):
            a, b = ((q - low) / (high - low)).T
            return np.stack([np.ones_like(a), a, b, a * b, a * a, b * b], 1)
        at = np.array([[u, v] for v in np.linspace(low[1], high[1], SPRAY[1] + 1) for u in np.linspace(low[0], high[0], SPRAY[0] + 1)])
        wide, tri = SPRAY[0] + 1, []
        for i in range(SPRAY[0]):
            for j in range(SPRAY[1]):
                a = j * wide + i
                tri += [[a, a + 1, a + wide], [a + 1, a + wide + 1, a + wide]]
        made = {"uv": at, "tri": np.array(tri)}
        for name in ("p", "n", "color"):
            made[name] = terms(at) @ np.linalg.lstsq(terms(uv), leaves[name][here], rcond=None)[0]
        made["n"], made["color"] = unit(made["n"]), np.clip(made["color"], 0.4, 1)
        out.append(made)
    return join(out)


def limb_paint(limbs, trunk_line):
    """White where they leave the trunk, red-brown twigs at the end."""
    part, color = pieces(limbs), np.ones_like(limbs["p"])
    for one in np.unique(part):
        here = part == one
        p = limbs["p"][here]
        x, z = (np.interp(p[:, 1], trunk_line[:, 0], trunk_line[:, k]) for k in (1, 2))
        start = p[np.argmin(np.hypot(p[:, 0] - x, p[:, 2] - z))]
        along = np.linalg.norm(p - start, axis=1)
        brown = smooth(0.35, 1.0, along / max(along.max(), 1.5))[:, None]
        color[here] = 1 + (np.array([0.46, 0.33, 0.27]) - 1) * brown
    limbs["color"] = color
    return limbs


def bough(tree, long, turned):
    """A limb of the tree with its sprays as it lies on the ground: along z, one unit long, upwards is y."""
    limbs, of = tree["limbs"], pieces(tree["limbs"])
    found = []
    for one in np.unique(of):
        p = limbs["p"][of == one]
        x, z = (np.interp(p[:, 1], tree["line"][:, 0], tree["line"][:, k]) for k in (1, 2))
        start = p[np.argmin(np.hypot(p[:, 0] - x, p[:, 2] - z))]
        far = np.linalg.norm(p - start, axis=1)
        found.append((abs(far.max() - long), one, start, p[far.argmax()], far.max()))
    _, one, start, end, size = min(found, key=lambda f: f[0])
    limb = take(limbs, of == one)
    p = (limb["p"] - start) / size
    ahead = (end - start) / size
    off = p - np.outer(p @ ahead, ahead)
    side = np.linalg.svd(off, full_matrices=False)[2][0]      # its widest side lies flat
    side = unit((side - ahead * (side @ ahead))[None])[0]
    turn = np.stack([side, np.cross(ahead, side), ahead])
    limb["p"], limb["n"] = p @ turn.T * [1, 0.4, 1], unit(limb["n"] @ turn.T)
    limb["p"][:, 1] -= limb["p"][:, 1].min()
    sprays = []
    for i, (along, aside, size, lift) in enumerate(LYING):
        (u0, v0), (u1, v1), (left, low, right, high) = TWIGS[(i + turned) % 2]
        flip = -1 if turned else 1
        near = limb["p"][np.argmin(np.abs(limb["p"][:, 2] - along))]
        stem = np.array([u1 - u0, v1 - v0])
        k = size / np.linalg.norm(stem)
        stem = stem / np.linalg.norm(stem)
        uv = np.array([[u, v] for v in np.linspace(low, high, SPRAY[1] + 2) for u in np.linspace(left, right, SPRAY[0] + 2)])
        away = (uv - [u0, v0]) * k
        on, by = away @ stem, away @ np.array([-stem[1], stem[0]]) * flip
        c, s = np.cos(aside * flip), np.sin(aside * flip)
        arch = np.sin(np.clip(on / size, 0, 1.2) * 2.2) * size * np.tan(lift) * 0.8   # up, and down again at the tip
        rise = near[1] * np.clip(1 - on * 2, 0.3, 1) + arch + 0.25 * by * np.sin(i * 2.4) + 0.035 * np.sin(on * 9 + i) * np.cos(by * 8 + i * 2) + 0.02
        at = np.stack([near[0] + on * s + by * c, np.maximum(rise, 0.01), near[2] + on * c - by * s], 1)
        wide = SPRAY[0] + 2
        tri = [t for j in range(SPRAY[1] + 1) for i2 in range(SPRAY[0] + 1) for a in [j * wide + i2] for t in ([a, a + 1, a + wide], [a + 1, a + wide + 1, a + wide])]
        up = np.stack([0.5 * np.cos(on * 9 + i), np.ones_like(on) * 1.4, 0.5 * np.sin(by * 8 + i)], 1)
        sprays.append({"p": at, "n": unit(up), "uv": uv, "color": np.full((len(uv), 3), 0.9), "tri": np.array(tri)})
    return limb, join(sprays)


def parts(tree):
    bark, leaf = tree["bark"], tree["leaf"]
    of_leaf, of_bark = pieces(leaf), pieces(bark)
    foot_at = of_leaf == of_leaf[np.argmin(leaf["p"][:, 1])]
    ground = rings(take(leaf, foot_at) | {"uv": (leaf["uv"][np.unique(leaf["tri"][foot_at[leaf["tri"]].all(axis=1)])] - ATLAS[0]) / (ATLAS[1] - ATLAS[0])})[0]
    for one in (bark, leaf):   # in the pack they stand side by side
        one["p"] = one["p"] - [ground[1], ground[0], ground[2]]
    top = leaf["p"][foot_at][:, 1].max()
    trunk_at = of_bark == of_bark[np.argmin(np.linalg.norm(bark["p"] - leaf["p"][foot_at][np.argmax(leaf["p"][foot_at][:, 1])], axis=1))]
    foot, trunk = take(leaf, foot_at), take(bark, trunk_at)
    foot["uv"] = (foot["uv"] - ATLAS[0]) / (ATLAS[1] - ATLAS[0])
    line = line_of(foot, trunk)
    return {"foot": foot, "trunk": trunk, "limbs": limb_paint(take(bark, ~trunk_at), line), "leaves": crown_light(take(leaf, ~foot_at)), "line": line, "top": top}


def bled(image):
    """Colours of the leaves carried on into the air around them."""
    a = np.asarray(image.convert("RGBA")).copy()
    solid = a[:, :, 3] > 200
    near = distance_transform_edt(~solid, return_distances=False, return_indices=True)
    a[:, :, :3] = a[near[0], near[1], :3]
    return Image.fromarray(a, "RGBA")


def coded(image, quality):
    out = io.BytesIO()
    image.save(out, "WEBP", quality=quality, method=6, alpha_quality=80, exact=True)
    return out.getvalue()


class File:
    def __init__(self):
        self.body = b""
        self.json = {"asset": {"version": "2.0", "generator": "tools/models/birch.py", "copyright": "LOLIPOP (sketchfab.com/lolipop_1707), CC BY 4.0"},
                     "extensionsUsed": ["EXT_texture_webp"], "scene": 0, "scenes": [{"nodes": []}], "nodes": [], "meshes": [], "accessors": [], "bufferViews": [],
                     "images": [], "textures": [], "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}], "materials": []}

    def add(self, name, item):
        self.json[name].append(item)
        return len(self.json[name]) - 1

    def view(self, data, target=None):
        start = len(self.body)
        self.body += data + b"\0" * (-len(data) % 4)
        return self.add("bufferViews", dict({"buffer": 0, "byteOffset": start, "byteLength": len(data)}, **({"target": target} if target else {})))

    def material(self, name, image, **more):
        source = self.add("images", {"name": name, "mimeType": "image/webp", "bufferView": self.view(image)})
        number = self.add("textures", {"sampler": 0, "extensions": {"EXT_texture_webp": {"source": source}}})
        return self.add("materials", dict({"name": name, "pbrMetallicRoughness": {"baseColorTexture": {"index": number}, "metallicFactor": 0, "roughnessFactor": 0.9}}, **more))

    def shape(self, name, shape, material, extras=None):
        def numbers(values, kind, **more):
            data = values.astype(kind).tobytes()
            return self.add("accessors", dict({"bufferView": self.view(data, 34962), "componentType": 5126, "count": len(values), "type": "VEC%d" % values.shape[1]}, **more))
        p = shape["p"].astype("<f4")
        a = {"POSITION": numbers(p, "<f4", min=p.min(0).tolist(), max=p.max(0).tolist()), "NORMAL": numbers(shape["n"], "<f4"), "TEXCOORD_0": numbers(shape["uv"], "<f4")}
        if "color" in shape:
            a["COLOR_0"] = numbers(shape["color"], "<f4")
        tri = shape["tri"].astype("<u2").ravel()
        index = self.add("accessors", {"bufferView": self.view(tri.tobytes(), 34963), "componentType": 5123, "count": len(tri), "type": "SCALAR"})
        mesh = self.add("meshes", {"name": name, "primitives": [{"attributes": a, "indices": index, "material": material}]})
        self.json["scenes"][0]["nodes"].append(self.add("nodes", dict({"name": name, "mesh": mesh}, **({"extras": extras} if extras else {}))))
        print(name, len(tri) // 3, "triangles")

    def save(self, path):
        self.json["buffers"] = [{"byteLength": len(self.body)}]
        text = json.dumps(self.json, separators=(",", ":")).encode()
        text += b" " * (-len(text) % 4)
        whole = struct.pack("<III", 0x46546C67, 2, 28 + len(text) + len(self.body)) + struct.pack("<II", len(text), 0x4E4F534A) + text + struct.pack("<II", len(self.body), 0x004E4942) + self.body
        open(path, "wb").write(whole)
        print(os.path.normpath(path), len(whole), "bytes")


def main(source):
    pack, out = Pack(source), File()
    leaf = pack.image(2)
    wide = leaf.size[0]
    foot = leaf.convert("RGB").crop([round(ATLAS[0] * wide), round(ATLAS[0] * wide), round(ATLAS[1] * wide), round(ATLAS[1] * wide)])
    bark = out.material("birch bark", coded(pack.image(0).convert("RGB").resize((BARK, BARK), Image.LANCZOS), 82))
    ground = out.material("birch foot", coded(foot.resize((FOOT, FOOT), Image.LANCZOS), 82))
    leaves = out.material("birch leaves", coded(bled(leaf.resize((LEAF, LEAF), Image.LANCZOS)), 80), alphaMode="MASK", alphaCutoff=0.42, doubleSided=True)
    trees = pack.trees()
    for number, name in enumerate(TREES, 1):
        high = 0
        for end, level in LEVELS:
            made = parts(trees[name + level])
            high = high or max(made[k]["p"][:, 1].max() for k in ("trunk", "limbs", "leaves"))
            line = made["line"]

            def unit_high(shape):
                return dict(shape, p=shape["p"] / high)
            if not end:
                numbers = (line[:, :4] / high).round(5)
                out.shape("trunk-%d" % number, unit_high(made["trunk"]), bark, {"line": numbers.ravel().tolist()})
                out.shape("foot-%d" % number, unit_high(rooted(made["foot"])), ground)
                out.shape("trunk-%d-less" % number, unit_high(far_trunk(line, made["top"])), bark)
                print(len(line), "rings, from", numbers[0].tolist(), "to", numbers[-1].tolist())
            out.shape("limbs-%d%s" % (number, end), unit_high(made["limbs"]), bark)
            if not end:
                out.shape("leaves-%d" % number, unit_high(made["leaves"]), leaves)
                out.shape("leaves-%d-less" % number, unit_high(plain_sprays(made["leaves"])), leaves)
    trees = pack.trees()
    for number, (name, long) in enumerate(BOUGHS, 1):
        limb, lying = bough(parts(trees[name + LEVELS[0][1]]), long, number - 1)
        out.shape("bough-%d" % number, limb, bark)
        out.shape("twigs-%d" % number, lying, leaves)
    out.save(TARGET)


if __name__ == "__main__":
    main(sys.argv[1])
