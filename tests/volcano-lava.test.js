"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
require("../assets/js/terrain-erosion.js");
require("../assets/js/terrain-places.js");
const { GameConfig, TerrainModel } = require("../assets/js/terrain-model.js");
const { LavaPlan } = require("../assets/js/volcano-lava.js");

const terrain = new TerrainModel(new GameConfig(GameConfig.ISLAND)), volcano = terrain.volcano;
const ground = (x, z) => terrain.groundHeightAt(x, z);
const plan = new LavaPlan(ground, volcano);

test("the lake lies in the crater and its edge is always inside the ground", () => {
  assert.ok(plan.cells.size > 200);
  const lake = plan.lake(), edges = new Map();
  for (let i = 0; i < lake.index.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = lake.index[i + k], b = lake.index[i + (k + 1) % 3], name = Math.min(a, b) + "," + Math.max(a, b);
    edges.set(name, (edges.get(name) || 0) + 1);
  }
  for (const [name, count] of edges) {
    if (count > 1) continue;
    for (const n of name.split(",")) {
      const x = lake.position[n * 3], z = lake.position[n * 3 + 2];
      assert.ok(ground(x, z) >= plan.level, "edge hangs free at " + x + "/" + z);
      assert.ok(Math.hypot(x - volcano.x, z - volcano.z) < volcano.crater * 1.2);
    }
  }
  assert.ok(plan.depthAt(plan.low.x, plan.low.z) > 5);
  assert.equal(plan.depthAt(volcano.x + 300, volcano.z), 0);
});

test("the stream leaves the lake and runs down the mountain", () => {
  const way = plan.way, first = way[0], last = way[way.length - 1];
  assert.ok(ground(first.x, first.z) < plan.level + 0.2);
  assert.ok(ground(last.x, last.z) < plan.level - 80);
  let highest = Infinity;
  for (const p of way.slice(9)) {
    const h = ground(p.x, p.z);
    assert.ok(h < highest + 3, "runs uphill at " + p.x + "/" + p.z);
    highest = Math.min(highest, h);
  }
});

test("the stream lies on the ground: middle above it, edges below it", () => {
  const stream = plan.stream(), wide = 15, rows = stream.position.length / 3 / wide;
  for (let r = 24; r < rows - 14; r++) {
    for (const c of [0, 7, 14]) {
      const n = (r * wide + c) * 3, over = stream.position[n + 1] - ground(stream.position[n], stream.position[n + 2]);
      if (c === 7) assert.ok(over > 0.3 && over < 1); else assert.ok(over < 0 && over > -1);
    }
  }
});
