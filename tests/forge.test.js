"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const IA = require("../assets/js/core.js");
const { Catalogs, BirchRules, FurnaceRules, ItemCatalog, CabinetStorage,
  StarterKit, GameState } = IA;
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("kiln and forge buildings: sensible costs, hammer required", () => {
  assert.deepEqual(Catalogs.buildings.kiln.cost, { wood: 8, stone: 4, clay: 2 });
  assert.equal(Catalogs.buildings.kiln.label, "Köhlerei");
  assert.equal(Catalogs.buildings.kiln.hammer, true);
  assert.deepEqual(Catalogs.buildings.forge.cost, { stone: 8, wood: 6, clay: 4 });
  assert.equal(Catalogs.buildings.forge.label, "Schmiede");
  assert.equal(Catalogs.buildings.forge.hammer, true);
  for (const key of ["kiln", "forge"]) {
    assert.ok(Catalogs.buildOrder.includes(key), key);
  }
});

test("charcoal: wood carbonises in the kiln over time", () => {
  const recipe = Catalogs.recipes.charcoal;
  assert.equal(recipe.requiresKiln, true);
  assert.deepEqual(recipe.cost, { wood: 3 });
  assert.equal(recipe.yield, 2);
  assert.ok(recipe.craftTime >= 15, "carbonising takes time");
  const inv = { wood: 3 };
  assert.equal(BirchRules.recipeOption("charcoal", { inv }).reason, "kiln");
  assert.equal(BirchRules.recipeOption("charcoal",
    { inv, nearKiln: true }).enabled, true);
  assert.equal(BirchRules.jobCanProgress("charcoal",
    { inv, nearKiln: false }), false, "the kiln job waits at the kiln");
  const state = GameState.create({ x: 0, z: 0 }, 1);
  state.inv = { wood: 5, charcoal: 0 };
  assert.equal(new IA.Inventory(state).pay(recipe.cost), true);
  state.inv.charcoal += recipe.yield;
  assert.deepEqual(state.inv, { wood: 2, charcoal: 2 });
});

test("smelting needs forge, ore and hot fuel - wood is not enough", () => {
  for (const [type, ore] of [["ironBar", "ironOre"], ["copperBar", "copperOre"]]) {
    const recipe = Catalogs.recipes[type];
    assert.equal(recipe.requiresForge, true, type);
    assert.deepEqual(recipe.cost, { [ore]: 2 }, type);
    assert.deepEqual(recipe.fuel, ["charcoal", "coal"], type);
    const inv = { [ore]: 2, wood: 9 };
    assert.equal(BirchRules.recipeOption(type, { inv }).reason, "forge");
    assert.equal(BirchRules.recipeOption(type,
      { inv, nearForge: true }).reason, "fuel",
      "wood alone does not smelt " + type);
    const withCharcoal = BirchRules.recipeOption(type,
      { inv: Object.assign({ charcoal: 1 }, inv), nearForge: true });
    assert.equal(withCharcoal.enabled, true);
    assert.deepEqual(withCharcoal.cost, { [ore]: 2, charcoal: 1 });
    const withCoal = BirchRules.recipeOption(type,
      { inv: Object.assign({ coal: 1 }, inv), nearForge: true });
    assert.equal(withCoal.fuel, "coal", "mined coal also smelts");
    assert.equal(BirchRules.jobCanProgress(type,
      { inv, nearForge: false }), false);
  }
});

test("metal parts are forged from both bars and spent in building", () => {
  const recipe = Catalogs.recipes.metalParts;
  assert.equal(recipe.requiresForge, true);
  assert.deepEqual(recipe.cost, { ironBar: 1, copperBar: 1 });
  assert.equal(recipe.yield, 4);
  const state = GameState.create({ x: 0, z: 0 }, 1);
  state.inv = { ironBar: 1, copperBar: 2, metalParts: 0 };
  assert.equal(new IA.Inventory(state).pay(recipe.cost), true);
  state.inv.metalParts += recipe.yield;
  assert.deepEqual(state.inv, { ironBar: 0, copperBar: 1, metalParts: 4 });
  const G = require("../assets/js/building-grid.js");
  for (const type of ["door", "floor", "stairs"]) {
    assert.ok(G.PIECES[type].cost[2].metalParts >= 1,
      type + " costs metal parts at stone tier");
  }
});

test("charcoal is the hotter furnace fuel", () => {
  assert.deepEqual(Catalogs.recipes.brick.fuel, ["wood", "charcoal", "coal"]);
  const opt = BirchRules.recipeOption("brick",
    { inv: { clay: 2, charcoal: 1 }, nearFurnace: true });
  assert.equal(opt.fuel, "charcoal");
  assert.deepEqual(opt.cost, { clay: 2, charcoal: 1 });
  const app = read("assets/js/game-app.js");
  assert.match(app, /job\.type === "brick" && job\.cost\.charcoal\) made \+= 1/,
    "charcoal firing yields one extra brick");
});

test("new products hidden until made, stored and migrated", () => {
  for (const type of ["charcoal", "ironBar", "copperBar", "metalParts"]) {
    assert.ok(ItemCatalog.HIDDEN_UNTIL_FOUND.includes(type), type);
    assert.ok(!ItemCatalog.knownInitially().includes(type), type);
    assert.ok(!StarterKit.items().includes(type), type + " not in test kit");
    assert.ok(CabinetStorage.ITEMS.includes(type), type + " in cabinet");
    assert.equal(ItemCatalog.categoryOf(type), "materials", type);
    const known = ItemCatalog.normalizeKnown(null, { [type]: 1 }, []);
    assert.ok(known.includes(type), type + " discovered from carried count");
    assert.equal(IA.SeaLifeRules.migrateInventory({ [type]: 2 }, {}).inv[type], 2);
    assert.equal(IA.SeaLifeRules.migrateInventory({}, {}).inv[type], 0);
  }
  const fresh = GameState.create({ x: 0, z: 0 }, 1);
  assert.equal(fresh.inv.charcoal + fresh.inv.ironBar +
    fresh.inv.copperBar + fresh.inv.metalParts, 0);
  assert.ok(!ItemCatalog.RARE.includes("charcoal"),
    "charcoal is made, not a rare find; ores stay rare");
});

test("kiln and forge heat persist like the furnace", () => {
  for (const list of ["kilns", "forges"]) {
    const loaded = FurnaceRules.normalizeFurnaces([[3, 4, 0.5, 45], ["x"]]);
    assert.deepEqual(loaded, [{ x: 3, z: 4, rot: 0.5, heat: 45 }], list);
  }
  const app = read("assets/js/game-app.js");
  assert.match(app, /kilns: kilns\.map/, "kilns saved");
  assert.match(app, /forges: forges\.map/, "forges saved");
  assert.match(app, /normalizeFurnaces\(d\.kilns\)/, "kilns loaded");
  assert.match(app, /normalizeFurnaces\(d\.forges\)/, "forges loaded");
});

test("kiln and forge are wired into the game", () => {
  const app = read("assets/js/game-app.js");
  assert.match(app, /function buildKiln/, "kiln model");
  assert.match(app, /function buildForge/, "forge model");
  assert.match(app, /function updateKilns/, "kiln smoke state");
  assert.match(app, /function updateForges/, "forge bellows state");
  assert.match(app, /kind: "kiln"/, "E prompt at the kiln");
  assert.match(app, /kind: "forge"/, "E prompt at the forge");
  assert.match(app, /craftItem\("charcoal"\)/, "E makes charcoal");
  assert.match(app, /Köhlerei gebaut/, "logbook milestone");
  assert.match(app, /Schmiede gebaut/, "logbook milestone");
  for (const icon of ["charcoal", "ironBar", "copperBar", "metalParts", "kiln", "forge"]) {
    assert.match(app, new RegExp(icon + ": '<svg"), icon + " icon");
  }
  const html = read("index.html");
  assert.match(html, /Köhlerei/, "help mentions the kiln");
  assert.match(html, /Schmiede/, "help mentions the forge");
});
