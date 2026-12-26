"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pack, unpack } = require("../assets/js/model-packing.js");
const { MODELS, SCENES } = require("../tools/models/pack.js");

const WIDTH = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }, ITEMS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/** The document of a .glb file and the numbers of its accessors. */
function open(file) {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength), length = view.getUint32(12, true);
  assert.equal(view.getUint32(8, true), file.byteLength);
  const json = JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + length)));
  const numbers = json.accessors.map((a) => {
    const from = json.bufferViews[a.bufferView], items = ITEMS[a.type], width = WIDTH[a.componentType], stride = from.byteStride || items * width;
    return Array.from({ length: a.count * items }, (_, n) => {
      const at = 28 + length + (from.byteOffset || 0) + (a.byteOffset || 0) + Math.floor(n / items) * stride + n % items * width;
      return width === 4 && a.componentType === 5126 ? view.getFloat32(at, true) : width === 2 ? view.getUint16(at, true) : width === 1 ? view.getUint8(at) : view.getUint32(at, true);
    });
  });
  return { json, numbers };
}
const furthest = (a, b) => a.reduce((most, v, i) => Math.max(most, Math.abs(v - b[i])), 0);

for (const set of [MODELS, SCENES]) for (const file of fs.readdirSync(set.dir).filter((f) => f.endsWith(".glb"))) {
  test(file + " comes out of the packing as it went in", () => {
    const bytes = fs.readFileSync(path.join(set.dir, file)), packed = pack(bytes);
    assert.equal(typeof packed, "object");
    const was = open(bytes), is = open(new Uint8Array(unpack(packed)));
    assert.equal(is.json.nodes.length, was.json.nodes.length);
    was.json.nodes.forEach((node, i) => {
      const now = is.json.nodes[i];
      assert.deepEqual([now.name, now.mesh, now.children], [node.name, node.mesh, node.children]);
      assert.deepEqual(Object.keys(now.extras || {}), Object.keys(node.extras || {}));
      for (const key of ["translation", "rotation", "scale"]) if (node[key]) assert.ok(furthest(node[key], now[key]) < 0.0005, node.name + " " + key);
    });
    was.json.meshes.forEach((mesh, m) => mesh.primitives.forEach((p, k) => {
      const now = is.json.meshes[m].primitives[k];
      assert.deepEqual(now, p);
      assert.deepEqual(is.numbers[p.indices], was.numbers[p.indices]);
      for (const [name, at] of Object.entries(p.attributes)) {
        assert.equal(is.numbers[at].length, was.numbers[at].length);
        assert.ok(furthest(was.numbers[at], is.numbers[at]) < (name === "NORMAL" ? 0.005 : 0.0005), name + " is off by " + furthest(was.numbers[at], is.numbers[at]));
      }
    }));
  });
}

test("a file with more than plain shapes is packed whole", () => {
  const file = path.join(MODELS.dir, "bed.glb"), bytes = fs.readFileSync(file), length = bytes.readUInt32LE(12);
  const json = Buffer.from(bytes);
  /* The same length with a picture in it. */
  const text = json.subarray(20, 20 + length).toString().trimEnd().replace(/"generator":"[^"]*"/, "").replace(",}", "}").replace(/}$/, ',"images":[]}');
  assert.ok(text.length <= length && JSON.parse(text).images);
  json.fill(32, 20, 20 + length);
  json.write(text, 20);
  const packed = pack(json);
  assert.equal(typeof packed, "string");
  assert.deepEqual(Buffer.from(unpack(packed)), json);
});
