"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const IA = require("../assets/js/core.js");
const { Catalogs, BirchRules, FishTrapRules, SaltRules, SmokeRules,
  ItemCatalog, CabinetStorage, StarterKit, GameState } = IA;
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("fish trap recipe: woven from branches and reeds", () => {
  const recipe = Catalogs.recipes.fishTrap;
  assert.equal(recipe.label, "Fischreuse");
  assert.deepEqual(recipe.cost, { branch: 4, reed: 4 });
  assert.ok(Catalogs.recipeOrder.includes("fishTrap"));
  assert.match(recipe.desc, /Flachwasser/);
  assert.equal(ItemCatalog.categoryOf("fishTrap"), "tools");
  assert.ok(CabinetStorage.ITEMS.includes("fishTrap"), "fits the cabinet");
  assert.equal(GameState.create({ x: 0, z: 0 }, 1).inv.fishTrap, 5,
    "test kit carries traps");
  assert.ok(StarterKit.items().includes("fishTrap"));
});

test("trap placement needs shallow water", () => {
  assert.equal(FishTrapRules.canPlace(0), false, "dry land");
  assert.equal(FishTrapRules.canPlace(0.1), false, "too shallow");
  assert.equal(FishTrapRules.canPlace(0.25), true);
  assert.equal(FishTrapRules.canPlace(1.0), true, "wading depth");
  assert.equal(FishTrapRules.canPlace(1.7), true);
  assert.equal(FishTrapRules.canPlace(2.5), false, "too deep to reach");
  assert.equal(FishTrapRules.canPlace(NaN), false);
});

test("trap catches passively over time, sea richer than fresh", () => {
  assert.ok(FishTrapRules.ratePerHour("sea", 0) >
    FishTrapRules.ratePerHour("fresh", 0), "sea beats fresh");
  assert.ok(FishTrapRules.ratePerHour("sea", 5) >
    FishTrapRules.ratePerHour("sea", 0), "visible fish help");
  const sea = FishTrapRules.lay(
    { x: 1, z: 2, habitat: "sea", quality: 4 }, 10);
  const caught = FishTrapRules.advance(sea, 22, () => 0.9);
  assert.ok(caught >= 3, "overnight sea trap fills, got " + caught);
  assert.equal(sea.fish, caught, "high rolls give fish");
  assert.equal(sea.crab, 0);
  const fresh = FishTrapRules.lay(
    { x: 1, z: 2, habitat: "fresh", quality: 0 }, 10);
  FishTrapRules.advance(fresh, 22, () => 0.1);
  assert.equal(fresh.crab, 0, "fresh water never gives crab");
  assert.ok(fresh.fish >= 1 && fresh.fish < caught,
    "empty fresh water fishes slower");
});

test("sea trap also catches crab and caps at four pieces", () => {
  const trap = FishTrapRules.lay(
    { x: 0, z: 0, habitat: "sea", quality: 6 }, 0);
  FishTrapRules.advance(trap, 72, () => 0.1);
  assert.equal(FishTrapRules.totalCatch(trap), FishTrapRules.MAX_CATCH);
  assert.ok(trap.crab > 0, "low rolls give crab in the sea");
  assert.ok(trap.progress <= 0.99, "no banking beyond the cap");
});

test("collecting empties, resets and wears the trap", () => {
  const trap = FishTrapRules.lay(
    { x: 0, z: 0, habitat: "sea", quality: 4 }, 0);
  const out = FishTrapRules.collect(trap, 12, () => 0.9);
  assert.ok(out.fish >= 3, "collect advances time first");
  assert.equal(FishTrapRules.totalCatch(trap), 0, "emptied");
  assert.equal(trap.durability, FishTrapRules.MAX_DURABILITY - 1,
    "one emptying of wear");
  const empty = FishTrapRules.collect(trap, 12, () => 0.9);
  assert.deepEqual(empty, { fish: 0, crab: 0 });
  assert.equal(trap.durability, FishTrapRules.MAX_DURABILITY - 1,
    "empty collect wears nothing");
  const again = FishTrapRules.collect(trap, 24, () => 0.9);
  assert.ok(again.fish >= 1, "trap fishes again after emptying");
});

test("worn-out trap catches nothing until repaired", () => {
  const trap = FishTrapRules.lay(
    { x: 0, z: 0, habitat: "sea", quality: 6 }, 0);
  trap.durability = 1;
  FishTrapRules.advance(trap, 25, () => 0.9);
  assert.equal(trap.durability, 0, "a day soaking wears the last point");
  assert.equal(FishTrapRules.isBroken(trap), true);
  const before = FishTrapRules.totalCatch(trap);
  FishTrapRules.advance(trap, 72, () => 0.9);
  assert.equal(FishTrapRules.totalCatch(trap), before,
    "broken trap catches nothing more");
  assert.deepEqual(FishTrapRules.REPAIR_COST, { reed: 2, branch: 1 });
  FishTrapRules.repair(trap);
  assert.equal(trap.durability, FishTrapRules.MAX_DURABILITY);
  FishTrapRules.collect(trap, 72, () => 0.9);
  const after = FishTrapRules.collect(trap, 84, () => 0.9);
  assert.ok(after.fish + after.crab >= 1, "repaired trap fishes again");
});

test("trap state persists through serialize and normalize", () => {
  const trap = FishTrapRules.lay(
    { x: 12.5, z: -40.25, rot: 0.7, habitat: "sea", quality: 3.5 }, 100);
  FishTrapRules.advance(trap, 108, () => 0.1);
  const saved = FishTrapRules.serializeTrap(trap);
  const loaded = FishTrapRules.normalizeTraps([saved, ["x"], null, [1]]);
  assert.equal(loaded.length, 1, "junk entries dropped");
  assert.equal(loaded[0].x, 12.5);
  assert.equal(loaded[0].habitat, "sea");
  assert.equal(loaded[0].fish, trap.fish);
  assert.equal(loaded[0].crab, trap.crab);
  assert.equal(loaded[0].durability, trap.durability);
  assert.equal(loaded[0].lastHour, 108);
  const fresh = FishTrapRules.normalizeTraps(
    [FishTrapRules.serializeTrap(FishTrapRules.lay(
      { x: 0, z: 0, habitat: "fresh", quality: 0 }, 5))]);
  assert.equal(fresh[0].habitat, "fresh");
  const capped = FishTrapRules.normalizeTraps(
    [[0, 0, 0, 1, 99, 9, 9, 99, -5, 9, 99]]);
  assert.equal(FishTrapRules.totalCatch(capped[0]),
    FishTrapRules.MAX_CATCH, "corrupt catch capped");
  assert.equal(capped[0].durability, FishTrapRules.MAX_DURABILITY);
  assert.equal(capped[0].lastHour, 0);
});

test("salt pan building and salt recipe need pan, sea and fuel", () => {
  const pan = Catalogs.buildings.saltPan;
  assert.equal(pan.label, "Salzsiedepfanne");
  assert.deepEqual(pan.cost, { stone: 6, clay: 4, wood: 2 });
  assert.equal(pan.hammer, true);
  assert.ok(Catalogs.buildOrder.includes("saltPan"));
  const recipe = Catalogs.recipes.salt;
  assert.equal(recipe.requiresSaltPan, true);
  assert.equal(recipe.requiresSea, true);
  assert.deepEqual(recipe.fuel, ["wood", "charcoal"]);
  assert.equal(recipe.yield, 2);
  const inv = { wood: 1, charcoal: 1 };
  assert.equal(BirchRules.recipeOption("salt", { inv }).reason, "saltPan");
  assert.equal(BirchRules.recipeOption("salt",
    { inv, nearSaltPan: true }).reason, "sea",
    "inland pan has no seawater");
  const opt = BirchRules.recipeOption("salt",
    { inv, nearSaltPan: true, nearSea: true });
  assert.equal(opt.enabled, true);
  assert.equal(opt.fuel, "wood", "wood first");
  assert.deepEqual(opt.cost, { wood: 1 });
  assert.equal(BirchRules.recipeOption("salt",
    { inv: {}, nearSaltPan: true, nearSea: true }).reason, "fuel");
  assert.equal(BirchRules.jobCanProgress("salt",
    { inv, nearSaltPan: true, nearSea: false }), false,
    "queued boiling waits at the coast");
  assert.equal(BirchRules.jobCanProgress("salt",
    { inv, nearSaltPan: true, nearSea: true }), true);
});

test("salt preserves fish and meat into filling reserve food", () => {
  for (const [type, raw] of Object.entries(SaltRules.RAW)) {
    const recipe = Catalogs.recipes[type];
    assert.deepEqual(recipe.cost, { [raw]: 2, salt: 1 }, type);
    assert.equal(recipe.yield, 2, type);
    assert.ok(Catalogs.recipeOrder.includes(type), type);
    assert.ok(SaltRules.isSalted(type), type);
    assert.ok(SaltRules.hunger(type) > SmokeRules.hunger(raw) + 12,
      type + " beats raw");
    assert.ok(SaltRules.hunger(type) <
      SmokeRules.hunger(type === "saltedFish" ? "smokedFish" : "smokedMeat"),
      type + " stays below smoked");
    assert.equal(ItemCatalog.categoryOf(type), "food", type);
    assert.ok(CabinetStorage.ITEMS.includes(type), type + " fits cabinet");
    assert.ok(ItemCatalog.HIDDEN_UNTIL_FOUND.includes(type),
      type + " hidden until salted");
    assert.ok(!StarterKit.items().includes(type), type + " not in kit");
    assert.equal(GameState.create({ x: 0, z: 0 }, 1).inv[type], 0, type);
    assert.equal(
      IA.SeaLifeRules.migrateInventory({ [type]: 3 }, {}).inv[type], 3,
      type + " survives migration");
    assert.equal(IA.SeaLifeRules.migrateInventory({}, {}).inv[type], 0);
  }
  assert.equal(SaltRules.hunger("fish"), 0);
  assert.ok(ItemCatalog.HIDDEN_UNTIL_FOUND.includes("salt"));
  assert.ok(!StarterKit.items().includes("salt"));
  assert.equal(ItemCatalog.categoryOf("salt"), "materials");
  assert.ok(CabinetStorage.ITEMS.includes("salt"));
  const state = GameState.create({ x: 0, z: 0 }, 1);
  state.inv = { fish: 2, meat: 2, salt: 2, saltedFish: 0, saltedMeat: 0 };
  const inventory = new IA.Inventory(state);
  for (const type of ["saltedFish", "saltedMeat"]) {
    const opt = BirchRules.recipeOption(type, { inv: state.inv });
    assert.equal(opt.enabled, true, type + " salts anywhere");
    assert.equal(inventory.pay(opt.cost), true, type);
    state.inv[type] += Catalogs.recipes[type].yield;
  }
  assert.deepEqual(state.inv,
    { fish: 0, meat: 0, salt: 0, saltedFish: 2, saltedMeat: 2 });
});

test("trap and salt are wired into the game", () => {
  const app = read("assets/js/game-app.js");
  assert.match(app, /function buildFishTrap/, "placed trap model");
  assert.match(app, /function buildSaltPan/, "placed salt pan model");
  assert.match(app, /function updateFishTraps/, "passive catch update");
  assert.match(app, /function updateSaltPans/, "steam and fire state");
  assert.match(app, /function placeFishTrap/, "laying a trap");
  assert.match(app, /function collectFishTrap/, "emptying a trap");
  assert.match(app, /function repairFishTrap/, "repairing a trap");
  assert.match(app, /function takeFishTrap/, "packing a trap back up");
  assert.match(app, /kind: "fishTrap"/, "E prompt at the trap");
  assert.match(app, /kind: "placeFishTrap"/, "E prompt to lay a trap");
  assert.match(app, /kind: "saltPan"/, "E prompt at the salt pan");
  assert.match(app, /nearSaltPan: !!nearSaltPan\(\)/, "craft context");
  assert.match(app, /job\.type === "salt" \? nearSaltPan\(\)/,
    "boiling heats the pan");
  assert.match(app, /fishTraps: fishTraps\.map/, "traps saved");
  assert.match(app, /normalizeTraps\(d\.fishTraps\)/, "traps loaded");
  assert.match(app, /saltPans: saltPans\.map/, "salt pans saved");
  assert.match(app, /normalizeFurnaces\(d\.saltPans\)/, "salt pans loaded");
  assert.match(app, /salt: S\.inv\.salt/, "salt saved");
  assert.match(app, /saltedFish: S\.inv\.saltedFish/, "salted fish saved");
  assert.match(app, /Fischreuse ausgelegt/, "logbook milestone");
  assert.match(app, /Salz gesiedet/, "logbook recipe");
  for (const type of ["fishTrap", "salt", "saltedFish", "saltedMeat",
      "saltPan"]) {
    assert.match(app, new RegExp(type + ": '<svg"), type + " icon");
  }
  assert.match(app, /"saltedFish", "saltedMeat"\]/, "salted food is edible");
  const html = read("index.html");
  assert.match(html, /Fischreuse/, "help mentions the fish trap");
  assert.match(html, /Salzsiedepfanne/, "help mentions the salt pan");
});
