"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
/** @param {string} file @returns {any} */
const asset = (file) => require(path.join(__dirname, "..", "assets", file));
const loaded = asset("three.min.js");
const THREE = loaded.Color ? loaded : globalThis.THREE;
/** @type {any} */ (globalThis).self = globalThis;
["gltf-loader.min.js", "js/core.js", "js/mesh-tools.js"].forEach(asset);
const { load } = asset("js/model-store.js");
const { read, MODELS } = require("../tools/models/pack.js");
const { CROWNS, place, withFar } = require("../tools/models/far.js");
const { takeKey, reached, frameOf, standIn, sitting } = asset("js/crown-levels.js");
const source = (/** @type {string} */ name) => fs.readFileSync(path.join(__dirname, "../assets/js", name + ".js"), "utf8");

/** @type {any} */
let models = null;
test.before(async () => {
    globalThis.InselAdventure.ModelData = read(MODELS);
    models = await load(THREE);
});
const crown = (/** @type {string} */ name) => takeKey(THREE, models.shape(name));

test("a crown further away is the same crown with fewer leaves", () => {
    for (const name of Object.keys(CROWNS)) {
        const near = crown(name), mid = reached(THREE, near), a = frameOf(near), b = frameOf(mid), tall = a.high - a.low;
        assert.ok(mid.index.count < near.index.count * 0.65, name + " is simpler: " + mid.index.count / near.index.count);
        assert.ok(b.wide < a.wide * 1.04 && b.wide > a.wide * 0.93, name + " is as wide: " + b.wide / a.wide);
        assert.ok(Math.abs(b.high - a.high) < tall * 0.08 && Math.abs(b.low - a.low) < tall * 0.08, name + " is as tall");
        assert.ok(Math.max(...mid.index.array) < mid.attributes.position.count);
        assert.ok(mid.attributes.position.array.every(Number.isFinite));
    }
});
test("what the crown leaves out on reaching its key had no size any more, so nobody sees the change", () => {
    for (const name of Object.keys(CROWNS)) {
        const near = crown(name), mid = reached(THREE, near), far = near.attributes.aFar;
        const area = (/** @type {any} */ g, /** @type {boolean} */ moved) => {
            const at = (/** @type {number} */ i) => {
                const p = new THREE.Vector3().fromBufferAttribute(g.attributes.position, i);
                return moved ? p.add(new THREE.Vector3(far.getX(i), far.getY(i), far.getZ(i))) : p;
            };
            let sum = 0;
            for (let i = 0; i < g.index.count; i += 3) {
                const a = at(g.index.getX(i));
                sum += at(g.index.getX(i + 1)).sub(a).cross(at(g.index.getX(i + 2)).sub(a)).length() / 2;
            }
            return sum;
        };
        const before = area(near, true);
        assert.ok(Math.abs(area(mid, false) - before) < before * 0.001, name);
    }
});
test("writing the shape key again changes nothing", () => {
    for (const [name, how] of Object.entries(CROWNS)) {
        const file = fs.readFileSync(place(name));
        assert.ok(withFar(file, how).equals(file), name);
    }
});
test("the flat crown shows on each plane the photograph from that side", () => {
    const near = reached(THREE, crown("nature/pine-crown")), flat = standIn(THREE, near, 0.32, false), sit = sitting(THREE, near, new THREE.MeshBasicMaterial());
    const frame = frameOf(near), p = flat.attributes.position, uv = flat.attributes.uv;
    assert.equal(flat.index.count, 24);
    sit.scene.updateMatrixWorld(true);
    sit.camera.updateMatrixWorld(true);
    /* A point of the plane has to be on the photograph where the plane shows it. */
    sit.scene.children.forEach((/** @type {any} */ place, /** @type {number} */ view) => {
        for (let i = view * 4; i < view * 4 + 4; i++) {
            const at = new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(place.children[0].matrixWorld).project(sit.camera);
            assert.ok(Math.abs(at.x / 2 + 0.5 - uv.getX(i)) < 1e-6, "view " + view + " across");
            assert.ok(Math.abs(at.y / 2 + 0.5 - uv.getY(i)) < (view === 3 ? 0.5 * 0.02 + 1e-6 : 1e-6), "view " + view + " up: " + (at.y / 2 + 0.5) + " " + uv.getY(i));
        }
    });
    assert.ok(frame.high > frame.low);
});
test("large trees change further away, for the shaders and the graphics card alike", () => {
    const largest = (/** @type {string} */ name) => source(name).match(/const LARGEST = ([\d.]+);/)?.[1];
    assert.ok(largest("instancing"));
    assert.equal(largest("instancing"), largest("webgpu-culling"));
    assert.match(source("tree-fading"), /lodDist \/= clamp\(length\(instanceMatrix\[0\]\.xyz\)/);
    assert.match(source("forest-streaming"), /TREE_LOD\.far\.value\.y \* LARGEST/);
});
