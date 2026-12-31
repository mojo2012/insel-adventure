"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const path = require("node:path");
/** @param {string} file @returns {any} */
const asset = (file) => require(path.join(__dirname, "..", "assets", file));
const loaded = asset("three.min.js");
const THREE = loaded.Color ? loaded : globalThis.THREE;
/** @type {any} */ (globalThis).self = globalThis;
asset("gltf-loader.min.js");
["core", "far-shapes", "felling-litter", "mesh-tools", "felled-trees"].forEach((name) => asset("js/" + name + ".js"));
const { load } = asset("js/model-store.js");
const { read, MODELS } = require("../tools/models/pack.js");

test("where bark was taken from a birch the bare wood of the file shows", async () => {
    const game = /** @type {any} */ (globalThis).InselAdventure;
    game.ModelData = read(MODELS);
    game.Deadwood = { create: () => ({}) };
    const models = await load(THREE), scene = new THREE.Scene();
    /* All else the game brings along does not matter here. */
    const tree = { id: 1, entries: [{ part: "birchTrunk0", x: 3, y: 5, z: 4, q: new THREE.Quaternion(), sx: 1, sy: 1, sz: 1 }] };
    /* A trunk that leans and tapers. */
    const trunk = { high: 10, radius: (/** @type {number} */ f) => 0.3 - f * 0.2, axis: (/** @type {number} */ f) => new THREE.Vector3(3 + f * 2, 5 + f * 10, 4) };
    /** @type {any} */
    const given = { placedTrunk: () => trunk, models, scene, nature: new Proxy({}, { get: () => () => new THREE.Material() }), absHours: () => 10, groundH: () => 5, treeRegistry: [], PARTS: new Proxy({}, { get: () => ({ geo: new THREE.BufferGeometry(), material: new THREE.Material() }) }) };
    const felling = game.FelledTrees.create(THREE, new Proxy(given, { get: (/** @type {any} */ all, /** @type {string} */ name) => name in all ? all[name] : () => null }));
    const had = scene.children.length;
    felling.barkCuts.r1 = { x: 3, z: 4, r: 0.4, angle: 0.5, cuts: [9, 9] };
    felling.refreshBarkPatch("r1");
    assert.equal(scene.children[scene.children.length - 1].children.length, 0, "no tree yet, no patch");
    given.treeRegistry[1] = tree;
    felling.refreshBarkPatch("r1");
    const patch = /** @type {any} */ (scene.children[scene.children.length - 1]);
    assert.equal(patch.children.length, 2, "one patch for every strip");
    for (const mesh of patch.children) {
        const at = mesh.geometry.attributes.position;
        for (let i = 0; i < at.count; i++) {
            const f = (at.getY(i) - 5) / 10, mid = trunk.axis(f), off = Math.hypot(at.getX(i) - mid.x, at.getZ(i) - mid.z) - trunk.radius(f);
            assert.ok(f > 0 && f < 0.3 && Math.abs(off) < 0.04, "close to the bark all over: " + off);
        }
    }
    felling.barkCuts.r1.cuts = [];
    felling.refreshBarkPatch("r1");
    assert.equal(scene.children.length, had, "gone once the bark has grown again");
});
