"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
require("../assets/js/terrain-erosion.js");
require("../assets/js/terrain-places.js");
const { GameConfig, TerrainModel } = require("../assets/js/terrain-model.js");
const { RelicLog } = require("../assets/js/relics.js");

const { finds } = require("./scene-file.js");
const terrain = new TerrainModel(new GameConfig(GameConfig.ISLAND));
const [ship] = terrain.places.find("capsized"), ashore = terrain.places.find("flotsam");
const out = (x, z) => Math.hypot(x, z) - terrain.coastRadius(Math.atan2(z, x));
const world = (p, x, z) => ({ x: p.x + x * p.uz + z * p.ux, z: p.z - x * p.ux + z * p.uz });

test("the ship lies far out in deep water, in sight of the start", () => {
  assert.ok(out(ship.x, ship.z) > 250);
  assert.ok(Math.hypot(ship.x - terrain.spawn.x, ship.z - terrain.spawn.z) < 700);
  for (const x of [-34, 0, 34]) { const p = world(ship, x, 0); assert.ok(terrain.groundHeightAt(p.x, p.z) < -3); }
});

test("its bow touches the lonely rock", () => {
  /* The same spot as the stack in sea-rocks.js: 0.17 before the start, 330 m out, 14 m thick. */
  const a = Math.atan2(terrain.spawn.z, terrain.spawn.x) - 0.17, r = terrain.coastRadius(a) + 330;
  const bow = world(ship, 35, 0), d = Math.hypot(bow.x - Math.cos(a) * r, bow.z - Math.sin(a) * r);
  assert.ok(d > 5 && d < 14, "bow is " + d.toFixed(1) + " m from the middle of the rock");
});

test("the remains lie on dry sand near the start", () => {
  assert.equal(ashore.length, 3);
  assert.ok(ashore.some(p => Math.hypot(p.x - terrain.spawn.x, p.z - terrain.spawn.z) < 100));
  for (const p of ashore) for (const s of p.spots) {
    const q = world(p, s[0], s[1]);
    assert.equal(terrain.waterDepthAt(q.x, q.z), 0, p.id);
    assert.ok(terrain.groundHeightAt(q.x, q.z) > 0.1 && terrain.groundHeightAt(q.x, q.z) < 3.5, p.id);
  }
});

test("finds and supplies of the ship are on ground kept free for them", () => {
  const all = RelicLog.all().filter(f => /^flotsam/.test(f.place));
  assert.ok(all.filter(f => f.loot).length >= 5);
  for (const f of all) {
    const at = finds(f.place)[f.id], p = ashore.find(q => q.id === f.place), q = world(p, at[0], at[2]);
    assert.ok(terrain.places.late(q.x, q.z, 0), f.id);
    assert.equal(terrain.places.reserved(q.x, q.z, 0), false, "taken only after planting");
  }
});
