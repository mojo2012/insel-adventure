"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pack, unpack } = require("../assets/js/model-packing.js");
const { names, MODELS, SCENES } = require("../tools/models/pack.js");

const WIDTH = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }, ITEMS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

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
/** How wide a shape is; a whole island is not kept to the millimetre. @param {number[]} a */
const span = (a) => a.reduce((most, v) => v > most ? v : most, -Infinity) - a.reduce((least, v) => v < least ? v : least, Infinity);
const furthest = (a, b) => a.reduce((most, v, i) => Math.max(most, Math.abs(v - b[i])), 0);

for (const set of [MODELS, SCENES]) {
    for (const file of names(set).map((name) => name + ".glb")) {
        test(file + " comes out of the packing as it went in", () => {
            const bytes = fs.readFileSync(path.join(set.dir, file)), packed = pack(bytes);
            if (open(bytes).json.images) {
                /* A file with pictures of its own stays as it is, down to the last byte. */
                assert.ok(Buffer.from(unpack(packed)).equals(bytes));
                return;
            }
            assert.equal(typeof packed, "object");
            const was = open(bytes), is = open(new Uint8Array(unpack(packed)));
            assert.equal(is.json.nodes.length, was.json.nodes.length);
            const shapes = new Map(), wide = { NORMAL: 0.005, COLOR_0: 0.0021, WEIGHTS_0: 0.0021, REST: 0 };
            const same = (from, to, name) => {
                const a = was.numbers[from], b = is.numbers[to], most = name in wide ? wide[name] : name.startsWith("_COLOR_") ? wide.COLOR_0 : name === "POSITION" ? Math.max(0.001, span(a) / 100000) : 0.0005;
                assert.equal(b.length, a.length);
                assert.ok(furthest(a, b) <= most, name + " is off by " + furthest(a, b));
            };
            (was.json.skins || []).forEach((skin, i) => {
                assert.deepEqual(is.json.skins[i].joints, skin.joints);
                same(skin.inverseBindMatrices, is.json.skins[i].inverseBindMatrices, "REST");
            });
            was.json.nodes.forEach((node, i) => {
                const now = is.json.nodes[i];
                assert.deepEqual([now.name, now.children], [node.name, node.children]);
                /* What stands for a model has its mesh only for the editor. */
                assert.equal(now.mesh == null, node.mesh == null || !!(node.extras && node.extras.model), node.name);
                if (now.mesh != null) {
                    shapes.set(node.mesh, now.mesh);
                }
                assert.deepEqual(Object.keys(now.extras || {}), Object.keys(node.extras || {}));
                for (const key of ["translation", "rotation", "scale"]) {
                    if (node[key]) {
                        assert.ok(furthest(node[key], now[key]) < Math.max(0.0005, 1e-5 * Math.max(...node[key].map(Math.abs))), node.name + " " + key);
                    }
                }
            });
            assert.equal(is.json.meshes.length, shapes.size, "nothing is left that no object needs");
            for (const [from, to] of shapes) {
                was.json.meshes[from].primitives.forEach((p, k) => {
                    const now = is.json.meshes[to].primitives[k];
                    assert.equal(is.json.materials[now.material].name, was.json.materials[p.material].name);
                    assert.deepEqual(is.numbers[now.indices], was.numbers[p.indices]);
                    assert.deepEqual(Object.keys(now.attributes), Object.keys(p.attributes));
                    for (const [name, at] of Object.entries(p.attributes)) {
                        same(at, now.attributes[name], name);
                    }
                    (p.targets || []).forEach((target, m) => same(target.POSITION, now.targets[m].POSITION, "POSITION"));
                });
            }
        });
    }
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
