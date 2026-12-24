"use strict";
const test = require("node:test");
const assert = require("node:assert");
require("../assets/js/core.js");
const { TerrainErosion } = require("../assets/js/terrain-erosion.js");
require("../assets/js/terrain-places.js");
const { GameConfig, TerrainModel } = require("../assets/js/terrain-model.js");

const terrain = new TerrainModel(new GameConfig("normal"));

function alongTrail(trail, visit) {
  for (let i = 0; i < trail.length - 1; i++) {
    const [ax, az] = trail[i], [bx, bz] = trail[i + 1], length = Math.hypot(bx - ax, bz - az);
    for (let s = 0; s < length; s += 2) visit(ax + (bx - ax) * s / length, az + (bz - az) * s / length, (bx - ax) / length, (bz - az) / length);
  }
}

test("the same island is built every time", () => {
  const again = new TerrainModel(new GameConfig("normal"));
  assert.deepStrictEqual(again.heights, terrain.heights);
  assert.ok(terrain.heights.every(Number.isFinite));
});

test("the player starts on dry, gentle ground by the sea", () => {
  const { x, z } = terrain.spawn, h = terrain.groundHeightAt(x, z);
  assert.ok(h > 0.8 && h < 5, "height " + h);
  assert.ok(terrain.slopeAt(x, z) < 0.3);
});

test("every trail can be walked without climbing or swimming", () => {
  terrain.trails.forEach((trail, index) => alongTrail(trail, (x, z, ux, uz) => {
    const grade = Math.abs(terrain.groundHeightAt(x + ux, z + uz) - terrain.groundHeightAt(x, z));
    assert.ok(grade < 1.55, `trail ${index} grade ${grade} at ${x},${z}`);
    assert.ok(terrain.waterDepthAt(x, z) < 1.3, `trail ${index} under water at ${x},${z}`);
  }));
});

test("streams do not run above the lake they flow into", () => {
  terrain.rivers.forEach((river) => river.path.forEach((p) => terrain.lakes.forEach((lake) => {
    if (Math.hypot(p.x - lake.x, p.z - lake.z) < lake.r * 0.95) assert.ok(p.bed < lake.level, river.name);
  })));
});

test("erosion leaves no hollows and keeps the base level", () => {
  const n = 24, heights = new Float32Array(n * n), fixed = new Uint8Array(n * n);
  for (let c = 0; c < n * n; c++) {
    const x = c % n, z = Math.floor(c / n);
    if (x === 0 || z === 0 || x === n - 1 || z === n - 1) fixed[c] = 1;
    else heights[c] = 30 + 8 * Math.sin(x * 1.7) * Math.cos(z * 2.3);
  }
  TerrainErosion.erode(heights, fixed, n, { rounds: 20, cutting: 0.05, creep: 0 });
  for (let c = 0; c < n * n; c++) {
    if (fixed[c]) { assert.strictEqual(heights[c], 0); continue; }
    const around = [1, -1, n, -n, n + 1, n - 1, 1 - n, -n - 1].map((s) => heights[c + s]);
    assert.ok(Math.min(...around) < heights[c], "hollow at " + c);
  }
});
