"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  Catalogs, CabinetStorage, GameState, Inventory, SeaLifeRules
} = require("../assets/js/core.js");

test("fishing chance is never zero and rises with visible fish", () => {
  const empty = SeaLifeRules.fishingChance(0);
  assert.ok(empty >= 0.10 && empty <= 0.15, "small base chance, got " + empty);
  let previous = empty;
  for (const score of [0.5, 1, 2, 3, 4, 6, 10]) {
    const chance = SeaLifeRules.fishingChance(score);
    assert.ok(chance > previous, "monotonic at score " + score);
    previous = chance;
  }
  // A visible school (score about 4) bites far more often than empty water.
  assert.ok(SeaLifeRules.fishingChance(4) > empty * 4);
  assert.ok(SeaLifeRules.fishingChance(4) > 0.6);
  assert.ok(SeaLifeRules.fishingChance(100) <= 0.8);
  assert.equal(SeaLifeRules.fishingChance(-3), empty);
  assert.equal(SeaLifeRules.fishingChance(undefined), empty);
});

test("diving finds are likely with a visible find, rare without", () => {
  const blind = SeaLifeRules.diveFindChance(0);
  assert.ok(blind > 0 && blind < 0.25, "small non-zero blind chance");
  assert.ok(SeaLifeRules.diveFindChance(1) > 0.8);
  assert.ok(SeaLifeRules.diveFindChance(3) >= SeaLifeRules.diveFindChance(1));
  assert.ok(SeaLifeRules.diveFindChance(50) <= 0.95);
});

test("sea life is life-size and smaller than a coconut", () => {
  const sizes = SeaLifeRules.SIZES;
  assert.deepEqual([...sizes.fish], [0.12, 0.30]);
  assert.deepEqual([...sizes.crab], [0.08, 0.16]);
  assert.deepEqual([...sizes.starfish], [0.08, 0.15]);
  assert.deepEqual([...sizes.shell], [0.03, 0.09]);
  for (const type of ["crab", "starfish", "shell"]) {
    assert.ok(sizes[type][1] < sizes.coconut[0],
      type + " stays clearly smaller than a coconut gatherable");
  }
  assert.ok(sizes.fish[0] < sizes.coconut[0]);
});

test("the fishing rod is a craftable tool on the belt (key 4)", () => {
  assert.deepEqual([...Catalogs.toolOrder], ["axe", "shovel", "hammer", "rod"]);
  assert.equal(Catalogs.tools.rod.label, "Angel");
  assert.deepEqual(Catalogs.tools.rod.cost, { wood: 4 });
  const state = GameState.create({ x: 0, z: 0 }, 0);
  assert.equal(state.tools.rod, false);
  state.inv.wood = 4;
  const inventory = new Inventory(state);
  assert.ok(inventory.canAfford(Catalogs.tools.rod.cost));
  assert.ok(inventory.pay(Catalogs.tools.rod.cost));
  assert.equal(state.inv.wood, 0);
});

test("sea items exist in the catalog and fit in a cabinet", () => {
  for (const type of ["fish", "crab", "starfish", "shell"]) {
    assert.ok(Catalogs.items[type], type);
    assert.ok(CabinetStorage.ITEMS.includes(type), type + " storable");
  }
  assert.equal(Catalogs.items.fish.label, "Fisch");
  assert.equal(Catalogs.items.crab.label, "Krebs");
  assert.equal(Catalogs.items.starfish.label, "Seestern");
  assert.equal(Catalogs.items.shell.label, "Muschel");
  const storage = new CabinetStorage({ fish: 3, shell: 25 });
  assert.equal(storage.contents.fish, 3);
  assert.equal(storage.contents.shell, 25);
});

test("old saves migrate: sea fields appear, counts are kept", () => {
  const old = SeaLifeRules.migrateInventory(
    { coconut: 2, wood: 7, stone: 1 }, { food: 5, eaten: 2 });
  assert.equal(old.inv.coconut, 2);
  assert.equal(old.inv.wood, 7);
  assert.equal(old.inv.fish, 0);
  assert.equal(old.inv.crab, 0);
  assert.equal(old.inv.starfish, 0);
  assert.equal(old.inv.shell, 0);
  assert.equal(old.totals.food, 5);
  assert.equal(old.totals.sea, 0);
  const fresh = SeaLifeRules.migrateInventory(null, null);
  assert.equal(fresh.inv.shell, 0);
  assert.equal(fresh.totals.sea, 0);
  const corrupt = SeaLifeRules.migrateInventory(
    { fish: -2, crab: "x", shell: 3.9 }, { sea: -1 });
  assert.equal(corrupt.inv.fish, 0);
  assert.equal(corrupt.inv.crab, 0);
  assert.equal(corrupt.inv.shell, 3);
  assert.equal(corrupt.totals.sea, 0);
});

test("new game state starts with empty sea inventory and full breath", () => {
  const state = GameState.create({ x: 0, z: 0 }, 0);
  assert.equal(state.inv.fish + state.inv.crab +
    state.inv.starfish + state.inv.shell, 0);
  assert.equal(state.totals.sea, 0);
  assert.equal(state.diving, false);
  assert.equal(state.breath, 100);
  assert.ok(SeaLifeRules.breathSeconds() >= 20);
});
