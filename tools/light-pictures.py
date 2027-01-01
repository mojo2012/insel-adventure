#!/usr/bin/env python3
"""The pictures of the light edition for phones (assets/js/light-edition.js), made from the whole ones.

    python3 tools/light-pictures.py      (needs Pillow)

Writes assets/js/photo-textures-light.js and, for every picture inside a .glb file below
assets/models, a smaller one in tools/models/light-pictures/. Those are named after the
contents of the whole picture, tools/models/light.js finds them by that name. Run it after a picture
has changed, then node tools/models/pack.js.
"""
import base64
import hashlib
import io
import json
import re
import struct
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PHOTOS = ROOT / "assets/js/photo-textures.js"
SMALL = ROOT / "tools/models/light-pictures"
PHOTO_EDGE, MODEL_EDGE = 256, 512   # pixels, see light in assets/js/data/memory.js
QUALITY = 82
KINDS = {"image/png": "PNG", "image/jpeg": "JPEG", "image/webp": "WEBP"}


def smaller(data, edge, kind):
    """The same picture with at most so many pixels along its longer edge."""
    picture = Image.open(io.BytesIO(data))
    share = min(1, edge / max(picture.size))
    picture = picture.resize([max(1, round(side * share)) for side in picture.size], Image.LANCZOS)
    out = io.BytesIO()
    picture.save(out, kind, **({"optimize": True} if kind == "PNG" else {"quality": QUALITY}))
    return out.getvalue()


def photos():
    def entry(line):
        if line.lstrip().startswith("leaves:"):   # a sheet, its places are counted in pixels
            return line
        return re.sub(r"(data:image/webp;base64,)([A-Za-z0-9+/=]+)", lambda found: found[1] + base64.b64encode(
            smaller(base64.b64decode(found[2]), PHOTO_EDGE, "WEBP")).decode(), line)

    lines = [entry(line) for line in PHOTOS.read_text(encoding="utf-8").split("\n")]
    text = "\n".join(lines).replace("tools/bake-photo-textures.py", "tools/light-pictures.py from photo-textures.js")
    PHOTOS.with_name("photo-textures-light.js").write_text(text, encoding="utf-8")


def models():
    SMALL.mkdir(exist_ok=True)
    wanted = set()
    for file in sorted((ROOT / "assets/models").rglob("*.glb")):
        data = file.read_bytes()
        length = struct.unpack_from("<I", data, 12)[0]
        head, body = json.loads(data[20:20 + length]), data[28 + length:]
        for image in head.get("images", []):
            view = head["bufferViews"][image["bufferView"]]
            start = view.get("byteOffset", 0)
            whole = body[start:start + view["byteLength"]]
            name = hashlib.sha1(whole).hexdigest()[:16] + "." + image["mimeType"].split("/")[1]
            small = smaller(whole, MODEL_EDGE, KINDS[image["mimeType"]])
            (SMALL / name).write_bytes(min(small, whole, key=len))
            wanted.add(name)
            print(file.stem, image.get("name", ""), len(whole), "->", len(small))
    for old in SMALL.iterdir():
        if old.name not in wanted:
            old.unlink()


if __name__ == "__main__":
    photos()
    models()
