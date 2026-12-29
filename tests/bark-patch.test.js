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
["core", "far-shapes", "felling-litter", "felled-trees"].forEach((name) => asset("js/" + name + ".js"));
const { load } = asset("js/model-store.js");
const { read, MODELS } = require("../tools/models/pack.js");

test("where bark was taken from a birch the bare wood of the file shows", async () => {
    const game = /** @type {any} */ (globalThis).InselAdventure;
    game.ModelData = read(MODELS);
    game.Deadwood = { create: () => ({}) };
    const models = await load(THREE), scene = new THREE.Scene();
    /* All else the game brings along does not matter here. */
    /** @type {any} */
    const given = { models, scene, nature: new Proxy({}, { get: () => () => new THREE.Material() }), absHours: () => 10, groundH: () => 5, treeRegistry: [], PARTS: new Proxy({}, { get: () => ({ geo: new THREE.BufferGeometry(), material: new THREE.Material() }) }) };
    const felling = game.FelledTrees.create(THREE, new Proxy(given, { get: (/** @type {any} */ all, /** @type {string} */ name) => name in all ? all[name] : () => null }));
    const had = scene.children.length;
    felling.barkCuts.r1 = { x: 3, z: 4, r: 0.4, angle: 0.5, cuts: [9, 9] };
    felling.refreshBarkPatch("r1");
    const patch = /** @type {any} */ (scene.children[scene.children.length - 1]);
    assert.equal(patch.children.length, 2, "one patch for every strip");
    const bare = models.shapes("parts/cuts").bare.attributes.position.array;
    for (const mesh of patch.children) {
        assert.deepEqual(mesh.geometry.attributes.position?.array, bare);
    }
    felling.barkCuts.r1.cuts = [];
    felling.refreshBarkPatch("r1");
    assert.equal(scene.children.length, had, "gone once the bark has grown again");
});
