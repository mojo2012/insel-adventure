"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const IA = require("../assets/js/core.js");
const { Catalogs, CabinetStorage, ForageRules, GameState, SeaLifeRules } = IA;

test("fallen coconuts lie only within the palm drip radius", () => {
  assert.ok(ForageRules.isUnderPalm(0.8, 2));
  assert.ok(ForageRules.isUnderPalm(2.9, 2));
  assert.equal(ForageRules.isUnderPalm(3.4, 2), false);
  assert.equal(ForageRules.isUnderPalm(12, 2), false);
  assert.ok(ForageRules.coconutDripRadius(4) <= 3.0);
});

test("loose wood belongs beside trees, not mid-meadow", () => {
  assert.ok(ForageRules.isWoodSpot(1.5, 0.6));
  assert.ok(ForageRules.isWoodSpot(3.5, 0.4));
  assert.equal(ForageRules.isWoodSpot(3.5, 0.02), false);
  assert.equal(ForageRules.isWoodSpot(14, 0.9), false);
});

test("mushrooms need dense forest shade", () => {
  assert.ok(ForageRules.isMushroomHabitat(0.8, 0.1, 0.3));
  assert.equal(ForageRules.isMushroomHabitat(0.3, 0.1, 0.3), false);
  assert.equal(ForageRules.isMushroomHabitat(0.05, 0.1, 0.3), false);
  assert.equal(ForageRules.isMushroomHabitat(0.8, -0.7, 0.3), false);
  assert.equal(ForageRules.isMushroomHabitat(0.8, 0.1, 1.1), false);
});

test("mushroom varieties: edible ones and the poisonous fly agaric", () => {
  for (const type of ["porcini", "chanterelle", "parasol", "russula"]) {
    assert.ok(ForageRules.isEdible(type), type);
    assert.ok(ForageRules.isMushroom(type), type);
    assert.ok(Catalogs.items[type].label.length > 2, type);
  }
  assert.ok(ForageRules.isPoisonous("flyAgaric"));
  assert.equal(ForageRules.isEdible("flyAgaric"), false);
  assert.equal(Catalogs.items.flyAgaric.label, "Fliegenpilz");
  assert.equal(Catalogs.items.porcini.label, "Steinpilz");
  assert.equal(Catalogs.items.chanterelle.label, "Pfifferling");
  assert.ok(ForageRules.MUSHROOM_SIZE[1] <= 0.2);
});

test("flower varieties are pickable collectibles", () => {
  for (const type of ForageRules.FLOWERS) {
    assert.ok(Catalogs.items[type], type);
    assert.equal(Catalogs.items[type].verb, "pflücken", type);
    assert.equal(ForageRules.isEdible(type), false, type);
  }
  assert.equal(Catalogs.items.daisy.label, "Gänseblümchen");
  assert.equal(Catalogs.items.poppy.label, "Mohnblume");
});

test("mushrooms and flowers fit the cabinet", () => {
  for (const type of ForageRules.MUSHROOMS.concat(ForageRules.FLOWERS)) {
    assert.ok(CabinetStorage.ITEMS.includes(type), type);
  }
});

test("old saves migrate: forage fields default, progress preserved", () => {
  const migrated = SeaLifeRules.migrateInventory(
    { coconut: 2, wood: 7, fish: 1 }, { food: 5, wood: 9, sea: 2 });
  const inv = migrated.inv;
  const totals = migrated.totals;
  assert.equal(inv.coconut, 2);
  assert.equal(inv.fish, 1);
  assert.equal(inv.porcini, 0);
  assert.equal(inv.flyAgaric, 0);
  assert.equal(inv.daisy, 0);
  assert.equal(totals.forage, 0);
  assert.equal(totals.sea, 2);
  const fresh = GameState.create({ x: 0, y: 2, z: 0 });
  assert.equal(fresh.inv.chanterelle, 5);
  assert.equal(fresh.totals.forage, 0);
});
