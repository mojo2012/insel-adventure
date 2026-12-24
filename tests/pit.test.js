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
    fruit: null, depth: 1, water: null, waterAt: 0, filledIn: false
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
    fruit: null, depth: 3, water: 1.5, waterAt: 220, filledIn: false
  };
  assert.deepStrictEqual(
    PitRules.migrateHole(PitRules.serializeHole(seep)), seep);
  const palm = {
    x: 1, z: 2, plantedAt: 300, lastHarvest: 0,
    fruit: "coconut", depth: 2, water: null, waterAt: 0, filledIn: false
  };
  assert.deepStrictEqual(
    PitRules.migrateHole(PitRules.serializeHole(palm)), palm);
  // Corrupt tails are clamped, never trusted.
  const clamped = PitRules.migrateHole([1, 2, null, 0, "stone", 99, 50, -3]);
  assert.deepStrictEqual(
    [clamped.fruit, clamped.depth, clamped.water, clamped.waterAt],
    [null, PitRules.MAX_DEPTH, PitRules.WATER_CAPACITY, 0]);
});

function hole(values) {
  return Object.assign({
    x: 10, z: 20, plantedAt: null, lastHarvest: 0,
    fruit: null, depth: 1, water: null, waterAt: 0, filledIn: false
  }, values);
}

test("every open pit can be filled in, planted pits and patches cannot", () => {
  // Fresh, deepened dry, and a seep holding water.
  assert.strictEqual(PitRules.canFillIn(hole({})), true);
  assert.strictEqual(PitRules.canFillIn(hole({ depth: 3 })), true);
  assert.strictEqual(PitRules.canFillIn(hole({ depth: 2, water: 2.5 })), true);
  // Planted and covered: the fruit in it is safe.
  assert.strictEqual(PitRules.canFillIn(
    hole({ plantedAt: 100, fruit: "apple" })), false);
  assert.strictEqual(PitRules.canFillIn(
    hole({ plantedAt: 100, fruit: "coconut", depth: 2 })), false);
  // Already filled in: the brown patch stays as it is.
  assert.strictEqual(PitRules.canFillIn(hole({ filledIn: true })), false);
  assert.strictEqual(PitRules.isPatch(hole({ filledIn: true })), true);
  assert.strictEqual(PitRules.isPatch(hole({})), false);
  assert.strictEqual(PitRules.canFillIn(null), false);
});

test("fill-in option needs the shovel and stamina, warns about seep water", () => {
  const fresh = PitRules.fillInOption(hole({}), { shovel: true, stamina: 100 });
  assert.deepStrictEqual(
    [fresh.enabled, fresh.reason, fresh.losesWater], [true, null, false]);
  const seep = PitRules.fillInOption(
    hole({ depth: 3, water: 1.5 }), { shovel: true, stamina: 100 });
  assert.deepStrictEqual(
    [seep.enabled, seep.losesWater], [true, true]);
  // Deeper pits cost more stamina to fill in.
  assert.ok(seep.stamina > fresh.stamina);
  assert.strictEqual(PitRules.fillInOption(
    hole({}), { shovel: false, stamina: 100 }).reason, "shovel");
  assert.strictEqual(PitRules.fillInOption(
    hole({}), { shovel: true, stamina: fresh.stamina - 1 }).reason, "stamina");
  assert.strictEqual(PitRules.fillInOption(
    hole({ plantedAt: 5, fruit: "berry" }),
    { shovel: true, stamina: 100 }).reason, "planted");
});

test("filling in leaves a permanent patch entry, water and fruit untouched", () => {
  const seep = hole({ depth: 2, water: 2, waterAt: 300 });
  const planted = hole({ x: 40, plantedAt: 100, fruit: "apple" });
  const holes = [seep, planted];
  const carried = inv({ apple: 2 });
  const result = PitRules.fillIn(holes, seep, { shovel: true, stamina: 100 });
  assert.deepStrictEqual(
    [result.ok, result.losesWater], [true, true]);
  // The entry stays in the list as a patch: no pit, no water.
  assert.strictEqual(holes.length, 2);
  assert.strictEqual(PitRules.isPatch(seep), true);
  assert.deepStrictEqual(
    [seep.plantedAt, seep.fruit, seep.water], [null, null, null]);
  // Nothing else changed: planted pit and inventory are intact.
  assert.deepStrictEqual(
    [planted.plantedAt, planted.fruit], [100, "apple"]);
  assert.deepStrictEqual(carried, { apple: 2, berry: 0, coconut: 0 });
  // A second fill-in, or one without a shovel, changes nothing.
  assert.strictEqual(PitRules.fillIn(
    holes, seep, { shovel: true, stamina: 100 }).ok, false);
  const dry = hole({ x: -5, depth: 3 });
  holes.push(dry);
  assert.strictEqual(PitRules.fillIn(
    holes, dry, { shovel: false, stamina: 100 }).reason, "shovel");
  assert.strictEqual(PitRules.isPatch(dry), false);
  assert.strictEqual(PitRules.fillIn(
    holes, planted, { shovel: true, stamina: 100 }).reason, "planted");
  assert.strictEqual(planted.fruit, "apple");
});

test("the brown patch persists through the save, several at once", () => {
  const holes = [
    hole({ x: 1, z: 2, filledIn: true, depth: 2 }),
    hole({ x: 30, z: -8, filledIn: true }),
    hole({ x: 60, z: 60, depth: 3, water: 1, waterAt: 90 })
  ];
  const restored = holes.map((h) =>
    PitRules.migrateHole(PitRules.serializeHole(h)));
  assert.deepStrictEqual(restored, holes);
  assert.deepStrictEqual(
    restored.map((h) => PitRules.isPatch(h)), [true, true, false]);
  // A patch flag on a planted pit or with stray water is not trusted.
  const stray = PitRules.migrateHole([1, 2, null, 0, "apple", 2, 3, 50, 1]);
  assert.deepStrictEqual(
    [PitRules.isPatch(stray), stray.fruit, stray.water], [true, null, null]);
  const plantedPatch = PitRules.migrateHole([1, 2, 100, 0, "apple", 1, null, 0, 1]);
  assert.deepStrictEqual(
    [PitRules.isPatch(plantedPatch), plantedPatch.fruit], [false, "apple"]);
  // Older saves without the flag have no patches.
  assert.strictEqual(
    PitRules.migrateHole([1, 2, null, 0, null, 1, null, 0]).filledIn, false);
});

test("digging again at a patch replaces it, other holes stay", () => {
  const patch = hole({ x: 10, z: 20, filledIn: true });
  const farPatch = hole({ x: 80, z: 80, filledIn: true });
  const planted = hole({ x: 11, z: 21, plantedAt: 5, fruit: "berry" });
  const open = hole({ x: 9, z: 19, depth: 2 });
  const holes = [patch, farPatch, planted, open];
  assert.strictEqual(PitRules.patchNear(holes, 10.4, 20.2, 1.6), patch);
  assert.strictEqual(PitRules.clearPatch(holes, 10.4, 20.2, 1.6), patch);
  assert.deepStrictEqual(holes, [farPatch, planted, open]);
  // Nothing to replace away from a patch; open and planted holes
  // near the spot are never cleared.
  assert.strictEqual(PitRules.clearPatch(holes, 10, 20, 1.6), null);
  assert.deepStrictEqual(holes, [farPatch, planted, open]);
});

test("digging is blocked by stumps, trunks, buildings and rocks, not by a brown patch", () => {
  const spot = { x: 0, z: 0 };
  // A stump whose footprint overlaps the pit mouth plus heap.
  assert.equal(PitRules.digBlock(spot, [{ kind: "stump", x: 1.6, z: 0, r: 0.6 }]), "stump");
  assert.equal(PitRules.digBlock(spot, [{ kind: "stump", x: 2.2, z: 0, r: 0.6 }]), null);
  // A giant stump blocks from further away than a birch stump.
  assert.equal(PitRules.digBlock(spot, [{ kind: "stump", x: 3.4, z: 0, r: 2.6 }]), "stump");
  assert.equal(PitRules.digBlock(spot, [{ kind: "stump", x: 1.5, z: 0, r: 0.18 }]), null);
  // Lying trunk capsule, deadwood included.
  assert.equal(PitRules.digBlock(spot, [{
    kind: "lying", x: 5, z: 0, r: 0.3, ax: 0.5, az: 3, bx: 0.5, bz: -3
  }]), "lying");
  // Building rectangle and rock.
  assert.equal(PitRules.digBlock(spot, [{
    kind: "building", x: 4, z: 0, rot: 0, hw: 3, hd: 2
  }]), "building");
  assert.equal(PitRules.digBlock(spot, [{ kind: "rock", x: 0, z: 1.8, r: 0.8 }]), "rock");
  assert.equal(PitRules.digBlock(spot, [{ kind: "tree", x: -1.3, z: 0, r: 0.3 }]), "tree");
  assert.equal(PitRules.digBlock(spot, [{ kind: "pit", x: 2.0, z: 0, r: 1.25 }]), "pit");
  // Re-digging right on a filled-in patch is allowed; beside it is not.
  const patch = { kind: "patch", x: 0.4, z: 0, r: 0.95, allow: 1.25 };
  assert.equal(PitRules.digBlock(spot, [patch]), null);
  assert.equal(PitRules.digBlock({ x: 1.8, z: 0 }, [patch]), "patch");
  assert.equal(PitRules.digBlock(spot, []), null);
});

test("save cleanup converts an overlapping open pit to the brown patch", () => {
  const app = require("node:fs").readFileSync(
    require("node:path").join(__dirname, "..", "assets/js/game-app.js"), "utf8");
  assert.match(app, /function cleanupOverlappingPits\(\)/);
  assert.match(app, /cleanupOverlappingPits\(\);/);
  assert.match(app, /hole\.plantedAt != null \|\| IA\.PitRules\.isPatch\(hole\)/);
  assert.match(app, /Hier ist ein Baumstumpf im Weg\./);
  // A converted patch is a normal filled-in patch: refill rules and
  // re-digging treat it like any other, and it round-trips the save.
  const hole = { x: 0, z: 0, plantedAt: null, fruit: null, depth: 1,
    water: 2, waterAt: 5, filledIn: true, lastHarvest: 0 };
  assert.equal(PitRules.isPatch(hole), true);
  assert.equal(PitRules.canFillIn(hole), false);
  const restored = PitRules.migrateHole(PitRules.serializeHole(hole));
  assert.equal(restored.filledIn, true);
  assert.equal(restored.water, null);
});

test("a pit remembers to which side the soil was thrown", () => {
  const hole = PitRules.migrateHole([1, 2, null, 0, null, 1, null, 0, null, 0.5]);
  assert.strictEqual(hole.side, 0.5);
  assert.strictEqual(PitRules.migrateHole(PitRules.serializeHole(hole)).side, 0.5);
  /* Older saves know nothing about it. */
  const old = PitRules.migrateHole([1, 2, null, 0]);
  assert.ok(!("side" in old));
  assert.strictEqual(PitRules.serializeHole(old).length, 9);
});
