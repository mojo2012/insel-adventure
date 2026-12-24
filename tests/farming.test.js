"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { Catalogs, StarterKit, SeaLifeRules, GameState } = require("../assets/js/core.js");
const { Farm } = require("../assets/js/farming.js");

test("a cell is tilled, sown, ripens and gives more than was sown", () => {
  const farm = new Farm();
  assert.ok(farm.till(10, 10, 0));
  assert.ok(!farm.till(10.2, 10.2, 0), "same cell twice");
  const cell = farm.spotAt(10, 10).cell;
  assert.equal(Farm.growth(cell, 5), null);
  assert.ok(farm.sow(cell, 5));
  assert.ok(!farm.sow(cell, 6));
  assert.equal(farm.ripeNear(10, 10, 2, 5 + Farm.GROW_HOURS - 1), null);
  const found = farm.ripeNear(10, 10, 2, 5 + Farm.GROW_HOURS);
  assert.equal(farm.harvest(found, 70), Farm.YIELD);
  assert.ok(Farm.YIELD > 1);
  assert.equal(cell.sown, null);
  assert.ok(farm.sow(cell, 71), "can be sown again without tilling");
});

test("the scythe takes several cells with one stroke, the sickle fewer", () => {
  const farm = new Farm();
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { farm.till((i + 0.5) * 1.5, (j + 0.5) * 1.5, 0); farm.sow(farm.cells.get(i + "," + j), 0); }
  const n = (tool) => farm.ripeNear(4, 4, Farm.TOOLS[tool].radius, 500).cells.length;
  assert.ok(n("scythe") >= 3 && n("scythe") > n("sickle"));
});

test("wild grain grows back, fallow ground turns into meadow", () => {
  const farm = new Farm([{ x: 0, z: 0 }, { x: 50, z: 0 }]);
  const found = farm.ripeNear(0.2, 0, 1, 3);
  assert.deepEqual(found.wild, [0]);
  assert.equal(farm.harvest(found, 3), Farm.WILD_YIELD);
  assert.equal(farm.ripeNear(0, 0, 1, 4), null);
  assert.ok(farm.ripeNear(0, 0, 1, 3 + Farm.WILD_HOURS));
  farm.till(5, 5, 0); farm.till(9, 9, 0); farm.sow(farm.spotAt(9, 9).cell, 0);
  farm.prune(Farm.FALLOW_HOURS + 1);
  assert.equal(farm.cells.size, 1);
});

test("saving and loading keeps the field, nonsense is dropped", () => {
  const farm = new Farm([{ x: 0, z: 0 }]);
  farm.till(-10, 3, 1); farm.sow(farm.spotAt(-10, 3).cell, 2); farm.till(4, 4, 3);
  farm.harvest(farm.ripeNear(0, 0, 1, 4), 4);
  const copy = new Farm([{ x: 0, z: 0 }]);
  copy.restore(JSON.parse(JSON.stringify(farm.serialize())), 10);
  assert.deepEqual(copy.serialize(), farm.serialize());
  copy.restore({ cells: [[1.5, 2, 0, 0], ["a"], null, [1, 2, 99, null], [3, 4, 1, null]], wild: [[7, 1], 3] }, 10);
  assert.equal(copy.cells.size, 1);
  copy.restore(undefined, 10);
  assert.equal(copy.cells.size, 0);
});

test("a building takes its place on the field", () => {
  const farm = new Farm();
  farm.till(1, 1, 0); farm.till(20, 20, 0);
  farm.clear(1, 1, 2);
  assert.equal(farm.cells.size, 1);
});

test("hoe, scythe and grain belong to the game", () => {
  for (const tool of ["hoe", "scythe"]) {
    assert.ok(Catalogs.toolOrder.includes(tool) && Catalogs.tools[tool].cost.wood > 0);
    assert.ok(GameState.create({ x: 0, z: 0 }, 0).tools[tool]);
  }
  assert.ok(Catalogs.items.grain && StarterKit.items().includes("grain"));
  assert.equal(SeaLifeRules.migrateInventory({ grain: 4 }, {}).inv.grain, 4);
  assert.equal(SeaLifeRules.migrateInventory({}, {}).inv.grain, 0);
});

test("older saves get hoe, scythe and grain exactly once", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const old = GameState.create({ x: 0, z: 0 }, 0);
  old.tools.hoe = false; old.tools.scythe = false; old.inv.grain = 1;
  assert.equal(StarterKit.migrateFarming(old, false), true);
  assert.equal(old.tools.hoe, true);
  assert.equal(old.tools.scythe, true);
  assert.equal(old.inv.grain, 5);
  old.inv.grain = 0;
  assert.equal(StarterKit.migrateFarming(old, true), false);
  assert.equal(old.inv.grain, 0, "flag stops repeats");
  const app = fs.readFileSync(path.join(__dirname, "../assets/js/game-app.js"), "utf8");
  assert.match(app, /farmingKit: true/, "flag saved");
  assert.match(app, /migrateFarming\(S, !!d\.farmingKit\)/, "flag loaded");
  assert.match(app, /function buildSmokehouse|function fieldAction/, "farming wired");
  assert.match(app, /act = huntAction\(act\) \|\| fieldAction\(act\) \|\| act/, "field action offered");
  const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  assert.match(html, /farming\.js/, "farming script loaded");
  assert.match(html, /Hacke wählen/, "help explains the hoe via Q");
});

test("grain becomes flour anywhere and bread at the fire only", () => {
  const { BirchRules, CabinetStorage } = require("../assets/js/core.js");
  assert.ok(BirchRules.recipeOption("flour", { inv: { grain: 3 } }).enabled);
  assert.equal(BirchRules.recipeOption("flour", { inv: { grain: 2 } }).reason, "material");
  assert.equal(BirchRules.recipeOption("bread", { inv: { flour: 2 } }).reason, "fire");
  assert.ok(BirchRules.recipeOption("bread", { inv: { flour: 2 }, nearFire: true }).enabled);
  for (const item of ["flour", "bread"]) {
    assert.ok(CabinetStorage.ITEMS.includes(item));
    assert.equal(SeaLifeRules.migrateInventory({ [item]: 2 }, {}).inv[item], 2);
  }
});
