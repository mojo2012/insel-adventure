"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { PitRules } = require("../assets/js/core.js");

function inv(values) {
  return Object.assign({ apple: 0, berry: 0, coconut: 0 }, values);
}
function site(values) {
  return Object.assign({
    height: 10, moisture: 0, slope: 0.1,
    freshDistance: 200, shoreDistance: 300, depth: 2
  }, values);
}

test("menu fruit options carry counts and disabled reasons", () => {
  const options = PitRules.fruitOptions(
    inv({ apple: 2, coconut: 1 }), false);
  const byType = Object.fromEntries(options.map((o) => [o.type, o]));
  assert.deepStrictEqual(
    [byType.apple.enabled, byType.apple.count, byType.apple.reason],
    [true, 2, null]);
  assert.deepStrictEqual(
    [byType.berry.enabled, byType.berry.reason], [false, "none"]);
  // Coconut inland: carried, but a palm only grows in the beach band.
  assert.deepStrictEqual(
    [byType.coconut.enabled, byType.coconut.reason],
    [false, "palmHabitat"]);
  const beach = PitRules.fruitOptions(inv({ coconut: 1 }), true);
  assert.strictEqual(beach.find((o) => o.type === "coconut").enabled, true);
});

test("planting consumes exactly one fruit, failures consume nothing", () => {
  const carried = inv({ apple: 2, berry: 1, coconut: 1 });
  assert.deepStrictEqual(PitRules.plant(carried, "apple", false),
    { ok: true, reason: null });
  assert.strictEqual(carried.apple, 1);
  assert.strictEqual(PitRules.plant(carried, "berry", false).ok, true);
  assert.strictEqual(carried.berry, 0);
  // No berries left, coconut inland, unknown fruit: nothing consumed.
  assert.strictEqual(PitRules.plant(carried, "berry", false).reason, "none");
  assert.strictEqual(
    PitRules.plant(carried, "coconut", false).reason, "palmHabitat");
  assert.strictEqual(PitRules.plant(carried, "stone", true).reason, "unknown");
  assert.deepStrictEqual(carried, { apple: 1, berry: 0, coconut: 1 });
  // On the beach the coconut plants and is consumed.
  assert.strictEqual(PitRules.plant(carried, "coconut", true).ok, true);
  assert.strictEqual(carried.coconut, 0);
});

test("growth timing keeps the apple schedule and orders the fruits", () => {
  const apple = PitRules.fruitInfo("apple");
  assert.deepStrictEqual(
    [apple.matureDays, apple.harvest, apple.regrowHours], [4, 3, 24]);
  assert.ok(PitRules.fruitInfo("berry").matureDays < apple.matureDays);
  assert.ok(PitRules.fruitInfo("coconut").matureDays > apple.matureDays);
  assert.strictEqual(PitRules.fruitInfo("stone"), null);
});

test("groundwater chance follows terrain, moisture and freshwater distance", () => {
  const good = PitRules.waterChance(site({
    height: 5, moisture: 0.3, freshDistance: 25, slope: 0.1
  }));
  const meadow = PitRules.waterChance(site({
    height: 10, moisture: 0.2, freshDistance: 80, slope: 0.1
  }));
  const poor = PitRules.waterChance(site({
    height: 80, moisture: -0.5, freshDistance: 300, slope: 0.5
  }));
  assert.ok(good > 0.55, `good site chance ${good}`);
  assert.ok(meadow > poor && meadow < good, `meadow chance ${meadow}`);
  assert.ok(poor <= 0.05, `poor site chance ${poor}`);
  // Deeper helps, steeper and drier hurt, near fresh water helps.
  const base = site({ height: 12, moisture: 0.1, freshDistance: 90 });
  assert.ok(PitRules.waterChance({ ...base, depth: 3 }) >
            PitRules.waterChance({ ...base, depth: 2 }));
  assert.ok(PitRules.waterChance({ ...base, slope: 0.6 }) <
            PitRules.waterChance(base));
  assert.ok(PitRules.waterChance({ ...base, moisture: -0.6 }) <
            PitRules.waterChance(base));
  assert.ok(PitRules.waterChance({ ...base, freshDistance: 15 }) >
            PitRules.waterChance(base));
  assert.ok(PitRules.waterChance({ ...base, height: 90 }) <
            PitRules.waterChance(base));
  // Always a real, never certain chance.
  for (const height of [0, 20, 60, 160])
  for (const moisture of [-1, 0, 1])
  for (const freshDistance of [0, 50, 500]) {
    const chance = PitRules.waterChance(
      site({ height, moisture, freshDistance, depth: 3 }));
    assert.ok(chance >= 0.03 && chance <= 0.92, `chance ${chance}`);
  }
});

test("water outcome: fresh seep, salt at the beach, or dry deeper hole", () => {
  const good = site({ height: 5, moisture: 0.3, freshDistance: 25 });
  assert.strictEqual(PitRules.waterOutcome(good, 0), "fresh");
  assert.strictEqual(PitRules.waterOutcome(good, 0.99), "dry");
  const beach = site({
    height: 1.5, shoreDistance: 10, freshDistance: 400, moisture: 0
  });
  assert.strictEqual(PitRules.isSaltSite(beach), true);
  assert.strictEqual(PitRules.waterOutcome(beach, 0), "salt");
  // Low but far inland is not a salt site; high near the coast neither.
  assert.strictEqual(PitRules.isSaltSite(site({
    height: 1.5, shoreDistance: 200 })), false);
  assert.strictEqual(PitRules.isSaltSite(site({
    height: 12, shoreDistance: 10 })), false);
  const poor = site({ height: 90, moisture: -0.6, freshDistance: 400, slope: 0.6 });
  assert.strictEqual(PitRules.waterOutcome(poor, 0.5), "dry");
});

test("seep refills slowly and stays weaker than a well", () => {
  assert.strictEqual(PitRules.WATER_CAPACITY, 3);
  assert.ok(Math.abs(PitRules.refill(0, 3) - 1) < 1e-9);
  assert.ok(Math.abs(PitRules.refill(2, 3) - 3) < 1e-9);
  assert.strictEqual(PitRules.refill(2.5, 100), 3);
  assert.strictEqual(PitRules.refill(1, -5), 1);
});

test("old pits migrate to the menu state, planted pits stay apple trees", () => {
  assert.deepStrictEqual(PitRules.migrateHole([10, 20, null, 0]), {
    x: 10, z: 20, plantedAt: null, lastHarvest: 0,
    fruit: null, depth: 1, water: null, waterAt: 0
  });
  const planted = PitRules.migrateHole([10, 20, 100, 150]);
  assert.deepStrictEqual(
    [planted.plantedAt, planted.fruit, planted.water], [100, "apple", null]);
  assert.strictEqual(PitRules.migrateHole(null), null);
  assert.strictEqual(PitRules.migrateHole(["x", 20]), null);
  assert.strictEqual(PitRules.migrateHole([10]), null);
});

test("new pit state round-trips through the save entry", () => {
  const seep = {
    x: 12.5, z: -40, plantedAt: null, lastHarvest: 0,
    fruit: null, depth: 3, water: 1.5, waterAt: 220
  };
  assert.deepStrictEqual(
    PitRules.migrateHole(PitRules.serializeHole(seep)), seep);
  const palm = {
    x: 1, z: 2, plantedAt: 300, lastHarvest: 0,
    fruit: "coconut", depth: 2, water: null, waterAt: 0
  };
  assert.deepStrictEqual(
    PitRules.migrateHole(PitRules.serializeHole(palm)), palm);
  // Corrupt tails are clamped, never trusted.
  const clamped = PitRules.migrateHole([1, 2, null, 0, "stone", 99, 50, -3]);
  assert.deepStrictEqual(
    [clamped.fruit, clamped.depth, clamped.water, clamped.waterAt],
    [null, PitRules.MAX_DEPTH, PitRules.WATER_CAPACITY, 0]);
});
