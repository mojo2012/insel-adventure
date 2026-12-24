"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { ReedBeds, ReedMat } = require("../assets/js/reeds.js");
const { Catalogs, CabinetStorage, SeaLifeRules, GameState } = globalThis.InselAdventure;

test("a clump gives reeds once and grows back after three days", () => {
  const beds = new ReedBeds();
  beds.add(0, 0); const id = beds.add(-9, 2);
  assert.equal(beds.nearest(-8, 2, 2.4).id, id);
  assert.equal(beds.cut(id, 100), ReedBeds.YIELD);
  assert.equal(beds.cut(id, 101), 0);
  assert.equal(beds.nearest(-8, 2, 2.4), null);
  assert.deepEqual(beds.regrown(171), []);
  assert.deepEqual(beds.regrown(172).map((c) => c.id), [id]);
  assert.equal(beds.nearest(-8, 2, 2.4).id, id);
});

test("cut clumps survive saving, broken entries do not", () => {
  const beds = new ReedBeds();
  for (let i = 0; i < 4; i++) beds.add(i * 3, 0);
  beds.cut(1, 50.04); beds.cut(3, 10);
  const list = JSON.parse(JSON.stringify(beds.serialize()));
  assert.deepEqual(beds.restore(list.concat([[99, 60], ["x", 1], null, [2, "a"], [0, 900]]), 90).map((c) => c.id), [1]);
  assert.deepEqual(beds.reset().map((c) => c.id), [1]);
  assert.deepEqual(beds.serialize(), []);
});

test("the mat costs reeds, and reeds and mat fit into inventory and cabinet", () => {
  assert.deepEqual(Object.keys(Catalogs.buildings.mat.cost).filter((k) => Catalogs.buildings.mat.cost[k]), ["reed"]);
  for (const item of ["reed", "sleepMat"]) {
    assert.ok(Catalogs.items[item]);
    assert.ok(CabinetStorage.ITEMS.includes(item));
    assert.equal(SeaLifeRules.migrateInventory({}, {}).inv[item], 0);
    assert.equal(SeaLifeRules.migrateInventory({ [item]: 3 }, {}).inv[item], 3);
  }
});

test("the mat lies on the ground, with a roll at the head end", () => {
  const slope = (x, z) => 0.1 * x - 0.05 * z;
  const mat = ReedMat.build(slope, 3);
  let high = 0, low = 9;
  for (let i = 0; i < mat.position.length; i += 3) {
    const [x, y, z] = mat.position.slice(i, i + 3), h = y - slope(x, z);
    assert.ok(Number.isFinite(h) && Math.abs(x) < 0.9 && Math.abs(z) < 1.5);
    if (z > -0.9) assert.ok(h < 0.08);
    high = Math.max(high, h); low = Math.min(low, h);
  }
  assert.ok(low > -0.03 && high > 0.2 && high < 0.36, low + " " + high);
  assert.ok(Math.max(...mat.index) < mat.position.length / 3);
});
