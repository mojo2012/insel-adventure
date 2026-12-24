"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const IA = require("../assets/js/core.js");
const { Catalogs, BirchRules, FurnaceRules, SmokeRules, ItemCatalog,
  CabinetStorage, StarterKit, GameState } = IA;
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("smokehouse building: stone, wood, clay and hammer", () => {
  const smokehouse = Catalogs.buildings.smokehouse;
  assert.equal(smokehouse.label, "Räucherofen");
  assert.deepEqual(smokehouse.cost, { stone: 6, wood: 6, clay: 3 });
  assert.equal(smokehouse.hammer, true);
  assert.ok(Catalogs.buildOrder.includes("smokehouse"));
  assert.match(smokehouse.desc, /Räucherkammer/);
});

test("smoking needs the smokehouse, raw food and wood or charcoal", () => {
  const cases = [
    ["smokedFish", "fish", "Geräucherter Fisch"],
    ["smokedMeat", "meat", "Geräuchertes Fleisch"],
    ["smokedCrab", "crab", "Geräucherter Krebs"]
  ];
  for (const [type, raw, label] of cases) {
    const recipe = Catalogs.recipes[type];
    assert.equal(recipe.label, label, type);
    assert.equal(recipe.requiresSmokehouse, true, type);
    assert.deepEqual(recipe.cost, { [raw]: 2 }, type);
    assert.equal(recipe.yield, 2, type);
    assert.ok(recipe.craftTime >= 16, type + " takes its time in the smoke");
    assert.ok(Catalogs.recipeOrder.includes(type), type);
    const inv = { [raw]: 2, wood: 1, charcoal: 1 };
    assert.equal(BirchRules.recipeOption(type, { inv }).reason, "smokehouse", type);
    const opt = BirchRules.recipeOption(type, { inv, nearSmokehouse: true });
    assert.equal(opt.enabled, true, type);
    assert.equal(opt.fuel, "wood", type + ": wood smoke first");
    assert.deepEqual(opt.cost, { [raw]: 2, wood: 1 }, type);
    const charcoalOnly = BirchRules.recipeOption(type,
      { inv: { [raw]: 2, charcoal: 1 }, nearSmokehouse: true });
    assert.equal(charcoalOnly.fuel, "charcoal", type);
    assert.equal(BirchRules.recipeOption(type,
      { inv: { [raw]: 2 }, nearSmokehouse: true }).reason, "fuel", type);
    assert.equal(BirchRules.recipeOption(type,
      { inv: { [raw]: 1, wood: 3 }, nearSmokehouse: true }).reason, "material", type);
    assert.equal(BirchRules.jobCanProgress(type, { inv, nearSmokehouse: false }), false,
      type + ": a queued smoking waits at the smokehouse");
    assert.equal(BirchRules.jobCanProgress(type, { inv, nearSmokehouse: true }), true, type);
  }
});

test("one smoking batch converts two raw pieces into two smoked", () => {
  const state = GameState.create({ x: 0, z: 0 }, 1);
  state.inv = { fish: 3, meat: 2, crab: 2, wood: 2, charcoal: 1,
    smokedFish: 0, smokedMeat: 0, smokedCrab: 0 };
  const inventory = new IA.Inventory(state);
  for (const type of ["smokedFish", "smokedMeat", "smokedCrab"]) {
    const opt = BirchRules.recipeOption(type,
      { inv: state.inv, nearSmokehouse: true });
    assert.equal(inventory.pay(opt.cost), true, type);
    state.inv[type] += Catalogs.recipes[type].yield;
  }
  assert.deepEqual(state.inv, { fish: 1, meat: 0, crab: 0, wood: 0,
    charcoal: 0, smokedFish: 2, smokedMeat: 2, smokedCrab: 2 });
});

test("smoked food is far more filling than raw and storable", () => {
  for (const [smoked, raw] of Object.entries(SmokeRules.RAW)) {
    assert.ok(SmokeRules.isSmoked(smoked), smoked);
    assert.ok(SmokeRules.hunger(smoked) > SmokeRules.hunger(raw) + 15,
      smoked + " beats raw " + raw);
    assert.equal(ItemCatalog.categoryOf(smoked), "food", smoked);
    assert.ok(CabinetStorage.ITEMS.includes(smoked), smoked + " fits the cabinet");
    assert.ok(ItemCatalog.HIDDEN_UNTIL_FOUND.includes(smoked), smoked + " hidden until smoked");
    assert.ok(!StarterKit.items().includes(smoked), smoked + " not in the test kit");
    assert.equal(GameState.create({ x: 0, z: 0 }, 1).inv[smoked], 0, smoked);
    const known = ItemCatalog.normalizeKnown(null, { [smoked]: 2 }, []);
    assert.ok(known.includes(smoked), smoked + " carried counts as discovered");
    assert.equal(IA.SeaLifeRules.migrateInventory({ [smoked]: 3 }, {}).inv[smoked], 3,
      smoked + " survives save migration");
    assert.equal(IA.SeaLifeRules.migrateInventory({}, {}).inv[smoked], 0, smoked);
  }
  assert.equal(SmokeRules.hunger("berry"), 0);
});

test("smokehouse heat persists like the furnace", () => {
  const saved = FurnaceRules.serializeFurnace(
    { x: 4, z: -9, rot: 0.5, heatUntil: 160 }, 100);
  assert.deepEqual(saved, [4, -9, 0.5, 60]);
  const loaded = FurnaceRules.normalizeFurnaces([saved, ["x"]]);
  assert.deepEqual(loaded, [{ x: 4, z: -9, rot: 0.5, heat: 60 }]);
  const app = read("assets/js/game-app.js");
  assert.match(app, /smokehouses: smokehouses\.map/, "smokehouses saved");
  assert.match(app, /normalizeFurnaces\(d\.smokehouses\)/, "smokehouses loaded");
  assert.match(app, /smokedFish: S\.inv\.smokedFish/, "smoked fish saved");
  assert.match(app, /smokedMeat: S\.inv\.smokedMeat/, "smoked meat saved");
  assert.match(app, /smokedCrab: S\.inv\.smokedCrab/, "smoked crab saved");
});

test("smokehouse is wired into the game: build, smoke, eat, help", () => {
  const app = read("assets/js/game-app.js");
  assert.match(app, /function buildSmokehouse/, "placed smokehouse model");
  assert.match(app, /function updateSmokehouses/, "smoke and fire state");
  assert.match(app, /function nearSmokehouse/, "smoking range");
  assert.match(app, /kind: "smokehouse"/, "E prompt at the smokehouse");
  assert.match(app, /nearSmokehouse: !!nearSmokehouse\(\)/, "craft context");
  assert.match(app, /IA\.SmokeRules\.isSmoked\(job\.type\) \? nearSmokehouse\(\)/,
    "smoking heats the smokehouse");
  assert.match(app, /Räucherofen gebaut/, "logbook milestone");
  assert.match(app, /Fisch geräuchert/, "logbook recipe");
  assert.match(app, /smokehouse: '<svg/, "smokehouse icon");
  for (const type of ["smokedFish", "smokedMeat", "smokedCrab"]) {
    assert.match(app, new RegExp(type + ": '<svg"), type + " icon");
  }
  assert.match(app, /"smokedFish", "smokedMeat", "smokedCrab"/, "smoked food is edible");
  const html = read("index.html");
  assert.match(html, /Räucherofen/, "help mentions the smokehouse");
  assert.match(html, /Räucherkammer/, "help mentions the smoking chamber");
});
