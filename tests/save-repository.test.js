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

test("games from islands of another size are thrown away once", () => {
  for (const [v, islandSize] of [[9, "small"], [9, "gross"], [10, "huge"]]) {
    let stored = JSON.stringify({ v, px: 10, pz: -20, islandSize });
    const storage = { getItem: () => stored, setItem: (k, d) => { stored = d; }, removeItem: () => { stored = null; } };
    const repo = new IA.SaveGameRepository(storage);
    assert.equal(repo.load(), null, "version " + v);
    assert.ok(repo.discarded && stored === null);
    /* The new game stays. */
    repo.save({ v: IA.SaveGameRepository.VERSION, px: 1, pz: 2, islandSize: "normal", inv: { wood: 7 } });
    const next = new IA.SaveGameRepository(storage);
    assert.equal(next.load().inv.wood, 7);
    assert.equal(next.discarded, false);
  }
});

test("games from the normal island go on, however old", () => {
  assert.ok(IA.SaveGameRepository.SAME_WORLD <= 9);
  for (const save of [{ v: 1 }, { v: 5, islandSize: "normal" }, { v: 9, islandSize: "normal" }]) {
    const repo = repoWith(Object.assign({ px: 10, pz: -20 }, save));
    assert.equal(repo.load().px, 10);
    assert.equal(repo.discarded, false);
  }
});

test("a save from a newer version or a broken one is not loaded, but not deleted", () => {
  for (const save of [{ v: 99, px: 0, pz: 0 }, { v: 10, px: "x", pz: 0 }, { px: 0, pz: 0 }]) {
    let removed = false;
    const repo = new IA.SaveGameRepository({ getItem: () => JSON.stringify(save), removeItem: () => { removed = true; } });
    assert.equal(repo.load(), null);
    assert.equal(removed, false);
  }
});

test("inventory migration keeps every count from an older save", () => {
  const migrated = IA.SeaLifeRules.migrateInventory(
    { coconut: 3, apple: 1, wood: 7, stone: 2 }, { food: 4, wood: 9 });
  assert.equal(migrated.inv.coconut, 3);
  assert.equal(migrated.inv.wood, 7);
  assert.equal(migrated.inv.fish, 0);
  assert.equal(migrated.totals.food, 4);
});
