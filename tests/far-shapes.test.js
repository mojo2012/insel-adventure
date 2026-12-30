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
const { load, loadScenes } = asset("js/model-store.js");
const { read: files, names, MODELS, SCENES } = require("../tools/models/pack.js");
const { written, place, withSimpler } = require("../tools/models/far.js");
const { GlbFile } = require("../tools/models/glb-file.js");
const { simplify } = require("../tools/models/simplify.js");
const FarShapes = asset("js/far-shapes.js"), PlaceScenes = asset("js/place-scenes.js");

/** @type {any} */
let models = null;
/** @type {Record<string, any>} */
let scenes = {};
test.before(async () => {
    globalThis.InselAdventure.ModelData = files(MODELS);
    globalThis.InselAdventure.SceneData = files(SCENES);
    models = await load(THREE);
    scenes = await loadScenes();
});
/** @param {any} group */
function triangles(group) {
    let sum = 0;
    group.traverse((/** @type {any} */ o) => {
        if (o.isMesh) {
            sum += o.geometry.index.count / 3;
        }
    });
    return sum;
}
/** Corners and triangles of a box whose sides are cut into squares. @param {number} cuts */
function cube(cuts) {
    const g = new THREE.BoxGeometry(2, 2, 2, cuts, cuts, cuts), p = g.attributes.position;
    return { position: Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i)]), corners: /** @type {number[]} */ (Array.from(g.index.array)) };
}

test("a cube of many squares needs only twelve triangles", () => {
    const { position, corners } = cube(6), { moves, left } = simplify(position, corners, { error: 0.001 });
    assert.equal(left, 12);
    position.forEach((p, i) => p.forEach((v, k) => assert.ok(Math.abs(v + (moves[i * 3 + k] ?? 0)) < 1.0001)));
});
test("small loose pieces vanish, and a corner of another colour stays", () => {
    const { position, corners } = cube(4);
    assert.equal(simplify(position, corners, { error: 0.001, tiny: 5 }).left, 0);
    const paint = position.map((p) => p[0] === 0 && p[1] === 0 && p[2] === 1 ? [1, 1, 1] : [0, 0, 0]);
    assert.ok(simplify(position, corners, { error: 0.01, paint, keep: 1 }).left > 12);
});

test("every file has the key that tools/models/far.js writes, and writing it again changes nothing", () => {
    for (const name of [...names(MODELS), ...names(SCENES).map((/** @type {string} */ scene) => "scenes/" + scene)]) {
        const file = written(name);
        if (file) {
            assert.ok(file.equals(fs.readFileSync(place(name))), name + ": run node tools/models/far.js " + name);
        }
    }
});
test("a key can be taken away again, the rest of the file stays", () => {
    const file = fs.readFileSync(place("props/barrel")), bare = new GlbFile(withSimpler(file, { error: 0 }));
    assert.ok(bare.json.meshes.every((/** @type {any} */ mesh) => !mesh.weights && mesh.primitives.every((/** @type {any} */ shape) => !shape.targets)));
    assert.ok(withSimpler(bare.pack(), { error: 0.12, tiny: 0.2 }).equals(file));
});

test("a corner at the seam of a picture stays, for beyond it the picture shows something else", () => {
    const /** @type {number[][]} */ position = [], /** @type {number[][]} */ picture = [], /** @type {number[]} */ corners = [];
    /* Two flat halves of a strip, each from another part of the picture; they meet at x = 2. */
    for (const half of [0, 1]) {
        for (let x = 0; x < 2; x++) {
            const first = position.length;
            for (const [i, k] of /** @type {[number, number][]} */ ([[0, 0], [1, 0], [1, 1], [0, 1]])) {
                position.push([half * 2 + x + i, k, 0]); picture.push([half * 0.5 + (x + i) * 0.1, k * 0.1]);
            }
            corners.push(first, first + 1, first + 2, first, first + 2, first + 3);
        }
    }
    const moved = (/** @type {{ picture?: number[][] }} */ how) => {
        const { moves } = simplify(position, corners, { error: 0.01, ...how });
        return position.some((p, i) => p[0] === 2 && Math.abs(moves[i * 3] ?? 0) > 0.1);
    };
    assert.ok(moved({}));
    assert.ok(!moved({ picture }));
});

test("animals and the figure have a simpler skin over the same bones", () => {
    for (const name of ["animals/deer", "animals/boar", "animals/monkey", "animals/iguana", "animals/horse", "figure/figure"]) {
        let before = 0, after = 0;
        models.file(name).traverse((/** @type {any} */ o) => {
            if (!o.isSkinnedMesh) {
                if (o.isMesh) {
                    assert.ok(!o.geometry.morphAttributes.position, name + ": " + o.name);
                } return;
            }
            const near = o.geometry, far = FarShapes.of(THREE, near), bones = far.attributes.skinIndex, weights = far.attributes.skinWeight;
            assert.deepEqual(near.morphAttributes, {}, "Three.js would work the key into every picture");
            assert.deepEqual(Object.keys(far.attributes).sort(), Object.keys(near.attributes).sort());
            for (let i = 0; i < bones.count; i++) {
                assert.ok(Math.abs(weights.getX(i) + weights.getY(i) + weights.getZ(i) + weights.getW(i) - 1) < 0.02);
            }
            const a = new THREE.Box3().setFromBufferAttribute(near.attributes.position), b = new THREE.Box3().setFromBufferAttribute(far.attributes.position);
            assert.ok(a.min.distanceTo(b.min) < 0.03 && a.max.distanceTo(b.max) < 0.03, name + " is as large");
            before += near.index.count; after += far.index.count;
        });
        assert.ok(after < before * 0.65, name + ": " + after / before);
    }
});
test("a place is the same further away, with far fewer triangles in as few pieces", () => {
    const surfaces = ["stone", "rock", "carved", "wood", "iron", "cloth", "clay", "leather", "gold", "sand", "basalt", "mossy", "thatch", "silk", "ember"];
    const mats = Object.fromEntries(surfaces.map((name) => [name, new THREE.MeshStandardMaterial({ name })]));
    for (const [name, share] of Object.entries({ settlement: 0.5, village: 0.52, temple: 0.4, firesite: 0.4, fortress: 0.4, ship: 0.6, wreck1: 0.6 })) {
        const { group, far } = PlaceScenes.read(THREE, scenes[name], mats, models, null, true), a = new THREE.Box3().setFromObject(group), b = new THREE.Box3().setFromObject(far);
        assert.ok(triangles(far) < triangles(group) * share, name + ": " + triangles(far) / triangles(group));
        assert.ok(far.children.length <= group.children.length, name);
        assert.ok(a.min.distanceTo(b.min) < 0.35 && a.max.distanceTo(b.max) < 0.35, name + " is as large");
        far.traverse((/** @type {any} */ o) => {
            if (o.isMesh) {
                for (const v of o.geometry.attributes.position.array) {
                    assert.ok(Number.isFinite(v));
                }
            }
        });
    }
    assert.equal(PlaceScenes.read(THREE, scenes.cave1, mats, models).far, null, "nobody sees an interior from afar");
});
