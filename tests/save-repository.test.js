"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
require("../assets/js/save-repository.js");
const IA = globalThis.InselAdventure;

function repoWith(data) {
  const storage = {
    getItem: () => JSON.stringify(data),
    setItem: () => {},
    removeItem: () => {}
  };
  return new IA.SaveGameRepository(storage);
}

test("the current world saves as version 9 and still loads older worlds", () => {
  assert.equal(IA.SaveGameRepository.VERSION, 9);
  // Version 5 was written by the new island outline and by coastal
  // palms with ancient giants, version 6 is their merged world; all
  // must load so their inventory, buildings and progress survive into
  // the current one. Version 7 bent the rivers, version 8 added the cliff,
  // version 9 banks along the rivers.
  for (const v of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
    const save = { v, px: 10, pz: -20, inv: { coconut: 3, wood: 7 } };
    const loaded = repoWith(save).load();
    assert.ok(loaded, "version " + v + " loads");
    assert.equal(loaded.inv.coconut, 3);
    assert.equal(loaded.inv.wood, 7);
  }
  assert.equal(repoWith({ v: 10, px: 0, pz: 0 }).load(), null);
  assert.equal(repoWith({ v: 5, px: "x", pz: 0 }).load(), null);
});

test("inventory migration keeps every count from an older save", () => {
  const migrated = IA.SeaLifeRules.migrateInventory(
    { coconut: 3, apple: 1, wood: 7, stone: 2 }, { food: 4, wood: 9 });
  assert.equal(migrated.inv.coconut, 3);
  assert.equal(migrated.inv.wood, 7);
  assert.equal(migrated.inv.fish, 0);
  assert.equal(migrated.totals.food, 4);
});
