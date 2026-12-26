"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
require("../assets/js/terrain-erosion.js");
require("../assets/js/terrain-places.js");
const { GameConfig, TerrainModel } = require("../assets/js/terrain-model.js");
const { RelicLog } = require("../assets/js/relics.js");
const IA = globalThis.InselAdventure;
IA.SiteModels = {};
require("../assets/js/balloon.js");
const { Balloon } = IA;

const terrain = new TerrainModel(new GameConfig(GameConfig.ISLAND));
const [place] = terrain.places.find("balloon");
const world = (x, z) => ({ x: place.x + x * place.uz + z * place.ux, z: place.z - x * place.ux + z * place.uz });

test("the balloon hangs in a forest, away from other places and on level ground", () => {
  assert.ok(terrain.forestMaskAt(place.x, place.z) > 0.3);
  const heights = [];
  for (const [x, z] of [[0, 0], [5, 0], [-5, 0], [0, 6], [0, 11], [-4, 8], [5, 8]]) {
    const p = world(x, z);
    assert.equal(terrain.waterDepthAt(p.x, p.z), 0);
    heights.push(terrain.groundHeightAt(p.x, p.z));
  }
  assert.ok(Math.max(...heights) - Math.min(...heights) < 1.6);
  for (const q of terrain.places.list) if (q !== place) assert.ok(Math.hypot(q.x - place.x, q.z - place.z) > 120, q.id);
});

test("the envelope is torn but holds together and stays clear of heads", () => {
  let holes = 0, all = 0;
  for (let s = 0.01; s <= 1; s += 0.02) for (let a = 0; a < 6.28; a += 0.1) {
    const p = Balloon.envelopePoint(s, a);
    assert.ok(p.every(Number.isFinite) && p[1] > 7.5 && p[1] < 25 && Math.hypot(p[0], p[2]) < 12);
    all++; if (Balloon.torn(s, a)) holes++;
  }
  assert.ok(holes / all > 0.01 && holes / all < 0.15, "share of holes " + holes / all);
  assert.ok(Balloon.FLOOR > 2.2, "one can walk below the basket");
});

test("finds of the balloon lie on ground kept free", () => {
  const all = RelicLog.all().filter(f => f.place === "balloon");
  assert.ok(all.some(f => f.loot) && all.some(f => !f.loot));
  for (const f of all) { const p = world(f.at[0], f.at[f.at.length - 1]); assert.ok(terrain.places.late(p.x, p.z, 0), f.id); }
});
