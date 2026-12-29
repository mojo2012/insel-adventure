"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
/** @param {string} file @returns {any} */
const asset = (file) => require(path.join(__dirname, "..", "assets", file));
const loaded = asset("three.min.js"), THREE = loaded.Color ? loaded : globalThis.THREE;
/** @type {any} */ (globalThis).self = globalThis;
["gltf-loader.min.js", "js/core.js", "js/mesh-tools.js", "js/terrain-erosion.js", "js/terrain-places.js"].forEach(asset);
const { TerrainModel } = asset("js/terrain-model.js"), { RockArch, RockArchField, CELL } = asset("js/rock-arches.js"), { MeshSolid } = asset("js/mesh-solid.js");
const { load } = asset("js/model-store.js"), { read, MODELS } = require("../tools/models/pack.js");
const PLACES = globalThis.InselAdventure.GameData.world.arches;

/** @type {{ terrain: any, ground: (x: number, z: number) => number, arches: any[], field: any }} */
let island;
test.before(async () => {
    const wanted = PLACES.map((/** @type {any} */ place) => place.model);
    globalThis.InselAdventure.ModelData = Object.fromEntries(Object.entries(read(MODELS)).filter(([name]) => wanted.includes(name)));
    const models = await load(THREE), terrain = new TerrainModel(new globalThis.InselAdventure.GameConfig("normal"));
    const ground = (/** @type {number} */ x, /** @type {number} */ z) => terrain.groundHeightAt(x, z);
    const arches = PLACES.map((/** @type {any} */ place) => {
        const shape = models.shape(place.model);
        return new RockArch({ ...place, y: ground(place.x, place.z), solid: new MeshSolid(shape.attributes.position.array, shape.index.array, CELL) });
    });
    island = { terrain, ground, arches, field: new RockArchField(arches, ground) };
});
/** Where the foot on one side stands: metres along the span. @param {any} a @param {number} side */
function foot(a, side) {
    const inside = [];
    for (let u = 2; u < a.reach; u += 0.2) {
        const x = a.x + a.c * u * side, z = a.z + a.s * u * side;
        if (a.field(x, island.ground(x, z) + 0.8, z) < 0) {
            inside.push(u);
        }
    }
    assert.ok(inside.length > 8, a.x + ": a foot on side " + side);
    return ((inside[0] ?? 0) + (inside[inside.length - 1] ?? 0)) / 2 * side;
}

test("a cube is as far away as it looks, inside and outside", () => {
    const box = new THREE.BoxGeometry(2, 2, 2).translate(0.3, 1, 0), solid = new MeshSolid(box.attributes.position.array, box.index.array, 0.25);
    /** @type {[number, number, number, number][]} */
    const points = [[0.3, 1, 0, -1], [0.3, 2.4, 0, 0.4], [1.8, 1, 0, 0.5], [0.3, 0.2, 0, -0.2], [0.3, -0.3, 0, 0.3], [6.3, 1, 0, 5]];
    points.forEach(([x, y, z, d]) => assert.ok(Math.abs(solid.distance(x, y, z) - d) < 0.08, [x, y, z, solid.distance(x, y, z)].join()));
});
test("bodies may lie in one another and be open below", () => {
    const a = new THREE.BoxGeometry(2, 2, 2).toNonIndexed(), b = new THREE.BoxGeometry(2, 2, 2).translate(1, 0, 0).toNonIndexed(), corners = [...a.attributes.position.array, ...b.attributes.position.array];
    /** Without the sides that face down. */
    const open = corners.filter((_, i) => {
        const t = Math.floor(i / 9) * 9; return ![1, 4, 7].every((k) => corners[t + k] === -1);
    });
    const solid = new MeshSolid(open, null, 0.25);
    assert.ok(solid.distance(0.5, 0, 0) < 0 && solid.distance(-0.7, -0.6, 0) < 0 && solid.distance(1.8, 0.7, 0) < 0);
    assert.ok(solid.distance(2.4, 0, 0) > 0.3 && solid.distance(0.5, 1.4, 0) > 0.3);
});

/** Walk through along the middle; returns how far the walker was pushed aside. */
function walk(field, ground, a, from, to) {
    let u = 0, most = 0, x = a.x - a.s * from, z = a.z + a.c * from;
    for (let v = from; v <= to; v += 0.18) {
        const at = field.resolve(x - a.s * 0.18, z + a.c * 0.18, ground(x, z), 0.42, 1.7);
        x = at.x; z = at.z;
        u = (x - a.x) * a.c + (z - a.z) * a.s; most = Math.max(most, Math.abs(u));
    }
    return { most, v: (z - a.z) * a.c - (x - a.x) * a.s };
}

test("several arches stand in the mountains, far from each other", () => {
    const { arches, terrain } = island;
    assert.ok(arches.length >= 4, "found " + arches.length);
    arches.forEach((a, i) => {
        assert.ok(terrain.peaks.some((p) => Math.hypot(p.x - a.x, p.z - a.z) < p.s));
        let rock = 0;
        for (let k = 0; k < 60; k++) {
            if (terrain.slopeAt(a.x + Math.cos(k) * (8 + k * 0.4), a.z + Math.sin(k) * (8 + k * 0.4)) > 0.9) {
                rock++;
            }
        }
        assert.ok(rock >= 14, "among cliffs, not in a meadow: " + rock);
        arches.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 250));
    });
});

test("one can walk through every arch, but not through its feet", () => {
    const { arches, ground, field } = island;
    for (const a of arches) {
        const through = walk(field, ground, a, -9, 9);
        assert.ok(through.v > 8.5 && through.most < 1.5, a.x + ": " + JSON.stringify(through));
        for (const side of [-1, 1]) {
            const u = foot(a, side), x = a.x + a.c * u, z = a.z + a.s * u;
            assert.ok(field.near(x, z, 0), "rock at the foot");
            const out = field.resolve(x + a.c * 0.9 * side * -1, z + a.s * 0.9 * side * -1, ground(x, z), 0.42, 1.7);
            assert.ok(Math.hypot(out.x - x, out.z - z) > 0.9);
        }
        assert.ok(a.y + a.low < Math.min(...[a.u0, a.u1].map((u) => ground(a.x + a.c * u * 0.8, a.z + a.s * u * 0.8))) + 0.3, "the feet reach into the ground");
        assert.equal(field.near(a.x, a.z, 0.5), false, "the way is free");
        assert.equal(field.floorAt(a.x, a.z, ground(a.x, a.z)), null, "nobody below is lifted onto the bow");
        const top = a.heightAt(a.x, a.z);
        assert.ok(top > ground(a.x, a.z) + 6);
        assert.ok(Math.abs(field.floorAt(a.x, a.z, top + 0.1) - top) < 0.05, "but one can stand on top");
    }
});

test("the camera sees through the opening and not through the rock", () => {
    const { arches, ground, field } = island, a = arches[0], y = ground(a.x, a.z) + 1.6;
    assert.equal(field.sight(a.x, y, a.z, -a.s, 0, a.c, 6), 6);
    assert.ok(field.sight(a.x, y, a.z, 0, 1, 0, 20) < 12);
    assert.ok(field.sight(a.x, y, a.z, a.c, 0, a.s, 12) < 8);
});

test("an arch makes way for something built earlier", () => {
    const { arches, ground } = island, field = new RockArchField(arches.slice(), ground), a = arches[1];
    field.giveWay([{ x: a.x, z: a.z }], 1);
    assert.equal(field.arches.length, arches.length - 1);
});
