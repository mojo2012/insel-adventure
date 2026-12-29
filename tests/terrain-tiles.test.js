"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/terrain-tiles.js");
const { TerrainTiles } = globalThis.InselAdventure;
const ROW = 17, tile = { x: 0, z: 0, size: 8 }, next = { x: 8, z: 0, size: 8 };

test("every level covers the whole tile once and faces up", () => {
    for (const stride of [1, 2, 4]) {
        const list = TerrainTiles.indices(tile, ROW, stride);
        let area = 0;
        for (let i = 0; i < list.length; i += 3) {
            const [a, b, c] = [0, 1, 2].map((k) => ({ x: list[i + k] % ROW, z: Math.floor(list[i + k] / ROW) }));
            const up = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
            assert.ok(up > 0, "stride " + stride);
            area += up / 2;
        }
        assert.equal(area, 64);
    }
    assert.ok(TerrainTiles.indices(tile, ROW, 4).length < TerrainTiles.indices(tile, ROW, 1).length / 2);
});

test("neighbours of different levels share every point of their border", () => {
    const border = (t, stride) => [...new Set(TerrainTiles.indices(t, ROW, stride).filter((i) => i % ROW === 8))].sort((a, b) => a - b).join();
    const fine = border(tile, 1);
    for (const stride of [2, 4]) {
        assert.equal(border(tile, stride), fine); assert.equal(border(next, stride), fine);
    }
});

test("rough ground stays fine for longer than flat ground", () => {
    const flat = new Float32Array(ROW * ROW).map((_, i) => i % ROW * 0.5), rough = flat.map((h, i) => h + (i * 7919 % 5));
    assert.ok(TerrainTiles.error(tile, ROW, 4, flat) < 1e-6);
    const from = TerrainTiles.reach(TerrainTiles.error(tile, ROW, 4, rough));
    assert.ok(from > 400);
    const levels = [{ from: 0 }, { from: 200 }, { from }];
    assert.deepEqual([10, 250, from + 1].map((d) => TerrainTiles.pick(levels, d)), [0, 1, 2]);
});
