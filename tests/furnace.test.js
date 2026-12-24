"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const IA = require("../assets/js/core.js");
const { Catalogs, BirchRules, FurnaceRules, ItemCatalog, CabinetStorage,
  StarterKit, GameState } = IA;
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("furnace building: stone, clay and hammer", () => {
  const furnace = Catalogs.buildings.furnace;
  assert.equal(furnace.label, "Schmelzofen");
  assert.deepEqual(furnace.cost, { stone: 10, clay: 2 });
  assert.equal(furnace.hammer, true);
  assert.ok(Catalogs.buildOrder.includes("furnace"));
});

test("firing bricks needs furnace, clay and fuel; wood before coal", () => {
  const recipe = Catalogs.recipes.brick;
  assert.equal(recipe.requiresFurnace, true);
  assert.equal(recipe.yield, 2);
  assert.deepEqual(recipe.cost, { clay: 2 });
  const inv = { clay: 4, wood: 1, coal: 1 };
  assert.equal(BirchRules.recipeOption("brick", { inv }).reason, "furnace");
  const opt = BirchRules.recipeOption("brick", { inv, nearFurnace: true });
  assert.equal(opt.enabled, true);
  assert.equal(opt.fuel, "wood", "rare coal is kept while wood is carried");
  assert.deepEqual(opt.cost, { clay: 2, wood: 1 });
  const coalOnly = BirchRules.recipeOption("brick",
    { inv: { clay: 2, wood: 0, coal: 1 }, nearFurnace: true });
  assert.equal(coalOnly.fuel, "coal");
  assert.deepEqual(coalOnly.cost, { clay: 2, coal: 1 });
  assert.equal(BirchRules.recipeOption("brick",
    { inv: { clay: 2, wood: 0, coal: 0 }, nearFurnace: true }).reason, "fuel");
  assert.equal(BirchRules.recipeOption("brick",
    { inv: { clay: 1, wood: 3 }, nearFurnace: true }).reason, "material");
  assert.equal(BirchRules.jobCanProgress("brick", { inv, nearFurnace: false }), false,
    "a queued firing waits at the furnace");
  assert.equal(BirchRules.jobCanProgress("brick", { inv, nearFurnace: true }), true);
  assert.deepEqual(FurnaceRules.firingCost({ clay: 2, coal: 1 }), { clay: 2, coal: 1 });
  assert.equal(FurnaceRules.firingCost({ clay: 2 }), null);
});

test("one firing consumes clay and fuel and yields two bricks", () => {
  const state = GameState.create({ x: 0, z: 0 }, 1);
  state.inv = { clay: 3, wood: 2, coal: 1, brick: 0 };
  const inventory = new IA.Inventory(state);
  const opt = BirchRules.recipeOption("brick",
    { inv: state.inv, nearFurnace: true });
  assert.equal(inventory.pay(opt.cost), true);
  state.inv.brick += Catalogs.recipes.brick.yield;
  assert.deepEqual(state.inv, { clay: 1, wood: 1, coal: 1, brick: 2 });
});

test("bricks are hidden until fired, then building material everywhere", () => {
  assert.ok(ItemCatalog.HIDDEN_UNTIL_FOUND.includes("brick"));
  assert.ok(!ItemCatalog.knownInitially().includes("brick"));
  assert.ok(!StarterKit.items().includes("brick"), "test kit never grants bricks");
  const fresh = GameState.create({ x: 0, z: 0 }, 1);
  assert.equal(fresh.inv.brick, 0);
  assert.equal(ItemCatalog.categoryOf("brick"), "building");
  assert.ok(CabinetStorage.ITEMS.includes("brick"), "cabinet can store bricks");
  const known = ItemCatalog.normalizeKnown(null, { brick: 2 }, []);
  assert.ok(known.includes("brick"), "carried bricks count as discovered");
  const migrated = IA.SeaLifeRules.migrateInventory({ brick: 3 }, {});
  assert.equal(migrated.inv.brick, 3, "old saves keep their bricks");
  assert.equal(IA.SeaLifeRules.migrateInventory({}, {}).inv.brick, 0);
});

test("bricks are spent on stone-tier modular pieces", () => {
  const grid = require("../assets/js/building-grid.js");
  const G = IA.BuildingGrid || grid.BuildingGrid || grid;
  assert.equal(G.TIERS[2].label, "Stein und Ziegel");
  for (const type of ["foundation", "wall", "window", "doorway"]) {
    assert.ok(G.PIECES[type].cost[2].brick >= 2, type + " costs bricks");
  }
});

test("furnace heat persists through save normalization", () => {
  const saved = FurnaceRules.serializeFurnace(
    { x: 12.34, z: -5, rot: 1.2, heatUntil: 190 }, 100);
  assert.deepEqual(saved, [12.34, -5, 1.2, 90]);
  const loaded = FurnaceRules.normalizeFurnaces([saved, ["x", 1], null, [1, 2, 99, 9999]]);
  assert.deepEqual(loaded[0], { x: 12.34, z: -5, rot: 1.2, heat: 90 });
  assert.equal(loaded.length, 2, "junk entries dropped");
  assert.equal(loaded[1].heat, 600, "heat clamped");
  assert.deepEqual(FurnaceRules.normalizeFurnaces(undefined), []);
  const cold = FurnaceRules.serializeFurnace({ x: 1, z: 2, rot: 0, heatUntil: 50 }, 100);
  assert.equal(cold[3], 0, "a cold furnace saves no heat");
});

test("furnace is wired into the game: build, fire, save, help", () => {
  const app = read("assets/js/game-app.js");
  assert.match(app, /function buildFurnace/, "placed furnace model");
  assert.match(app, /function nearFurnace/, "firing range");
  assert.match(app, /kind: "furnace"/, "E prompt at the furnace");
  assert.match(app, /craftItem\("brick"\)/, "E fires bricks");
  assert.match(app, /heatUntil = S\.playTime \+ IA\.FurnaceRules\.HEAT_SECONDS/,
    "firing heats the furnace");
  assert.match(app, /furnaces: furnaces\.map/, "furnaces saved");
  assert.match(app, /normalizeFurnaces\(d\.furnaces\)/, "furnaces loaded");
  assert.match(app, /discoverItem\(job\.type\)/, "first products discovered");
  assert.match(app, /Schmelzofen gebaut/, "logbook milestone");
  assert.match(app, /brick: '<svg/, "brick icon");
  assert.match(app, /furnace: '<svg/, "furnace icon");
  const html = read("index.html");
  assert.match(html, /Schmelzofen/, "help mentions the furnace");
  assert.match(html, /Ziegel brennen/, "help mentions firing");
});
