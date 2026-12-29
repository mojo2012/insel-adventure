"use strict";
/* The island as the rules calculate it from its plan. Goes together with that code, see TODO.md. */
const test = require("node:test");
const assert = require("node:assert");
require("./island.js");
const { GameConfig, TerrainModel, TerrainErosion, GameData } = /** @type {any} */ (globalThis).InselAdventure;

/* Without its pictures the island is calculated. */
GameData.maps = undefined;

test("the same island is built every time", () => {
    const terrain = new TerrainModel(new GameConfig("normal")), again = new TerrainModel(new GameConfig("normal"));
    assert.deepStrictEqual(again.heights, terrain.heights);
    assert.ok(terrain.heights.every(Number.isFinite));
});

test("erosion leaves no hollows and keeps the base level", () => {
    const n = 24, heights = new Float32Array(n * n), fixed = new Uint8Array(n * n);
    for (let c = 0; c < n * n; c++) {
        const x = c % n, z = Math.floor(c / n);
        if (x === 0 || z === 0 || x === n - 1 || z === n - 1) {
            fixed[c] = 1;
        } else {
            heights[c] = 30 + 8 * Math.sin(x * 1.7) * Math.cos(z * 2.3);
        }
    }
    TerrainErosion.erode(heights, fixed, n, { rounds: 20, cutting: 0.05, creep: 0 });
    for (let c = 0; c < n * n; c++) {
        if (fixed[c]) {
            assert.strictEqual(heights[c], 0); continue;
        }
        const around = [1, -1, n, -n, n + 1, n - 1, 1 - n, -n - 1].map((s) => heights[c + s] ?? 0);
        assert.ok(Math.min(...around) < (heights[c] ?? 0), "hollow at " + c);
    }
});

test("flattening the foot of the cliff wall touches nothing but that strip", () => {
    const model = new TerrainModel(new GameConfig("normal")), before = Float32Array.from(model.heights);
    const changed = model.settleCliffFoot(), row = model.terrainSegments + 1;
    assert.ok(changed.length > 10, "spikes were there");
    const touched = new Set(changed);
    before.forEach((h, i) => {
        if (!touched.has(i)) {
            assert.equal(model.heights[i], h);
        }
    });
    changed.forEach((/** @type {number} */ i) => {
        const x = -model.terrainSize / 2 + (i % row) * model.terrainStep, z = -model.terrainSize / 2 + Math.floor(i / row) * model.terrainStep;
        assert.ok(model.places.cliffFoot(x, z));
        assert.ok(model.heights[i] <= (before[i] ?? 0) + 0.01, "only ever lower");
    });
});

test("no single point of a river bed is left far below its surroundings", () => {
    const model = new TerrainModel(new GameConfig("normal")), before = Float32Array.from(model.heights), changed = model.fillRiverPits();
    assert.ok(changed.length > 0 && changed.length < 40, "changed " + changed.length);
    const touched = new Set(changed);
    before.forEach((h, i) => {
        if (touched.has(i)) {
            assert.ok(model.heights[i] > h + 5);
        } else {
            assert.equal(model.heights[i], h);
        }
    });
    assert.equal(model.fillRiverPits().length, 0);
});

test("no sea shows through the banks of a river, on an island of any size", () => {
    for (const size of ["small", "normal", "large"]) {
        const land = new TerrainModel(new GameConfig(size)), row = land.terrainSegments + 1, step = land.terrainStep, half = land.terrainSize / 2;
        land.fillRiverPits();
        const before = Float32Array.from(land.heights), changed = new Set(land.mendRiverShores()), h = land.heights;
        assert.ok(changed.size > 50 && changed.size < 3000, size + ": " + changed.size);
        for (let i = 0; i < h.length; i++) {
            if (!changed.has(i)) {
                assert.equal(h[i], before[i]); continue;
            }
            assert.ok(h[i] > (before[i] ?? 0) && h[i] < 4, "only raised, and never high");
        }
        for (let i = row; i < h.length - row; i++) {
            if (h[i] >= 0) {
                continue;
            }
            const x = i % row * step - half, z = Math.floor(i / row) * step - half, river = land.riverInfo(x, z);
            if (!river || river.dry || river.bed < 0.3 || river.bed > 1.5 || land.inLake(x, z, 20)) {
                continue;
            }
            const out = river.dist - land.riverChannelHalfWidth(river);
            assert.ok(out < 0 || out > step * 1.5, `${size}: hole ${h[i].toFixed(1)} beside the river at ${x | 0},${z | 0}`);
        }
    }
});
