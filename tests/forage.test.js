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

const { Wilds, WildAbilities: A } = /** @type {any} */ (globalThis).InselAdventure;
/** The items a place gives. @param {any} Skill @returns {string[]} */
const from = (Skill) => Wilds.able(Skill).map((/** @type {any} */ one) => Wilds.settings(one.kind, A.Gives).item);
const MUSHROOMS = from(A.GrowsInWoods), FLOWERS = from(A.GrowsInMeadows);
const isFood = (/** @type {string} */ type) => !!IA.Items.trait(type, IA.ItemAbilities.Food);

test("mushrooms need dense forest shade, flowers a meadow", () => {
  const wood = { height: 20, coast: 0.5, lake: false, river: 50, forest: 0.8, moisture: 0.1, slope: 0.3, meadow: 0 }, same = (/** @type {number} */ h) => h;
  const suits = (/** @type {any} */ other) => A.GrowsInWoods.suits({ ...wood, ...other }, same);
  assert.ok(suits({}));
  for (const other of [{ forest: 0.3 }, { forest: 0.05 }, { moisture: -0.7 }, { slope: 1.1 }, { height: 1 }, { height: 200 }, { lake: true }, { coast: 0.99 }, { river: 3 }]) assert.equal(suits(other), false, JSON.stringify(other));
  assert.ok(A.GrowsInWoods.suits({ ...wood, height: 150 }, (/** @type {number} */ h) => h * 2), "heights grow with the mountains");
  assert.equal(A.GrowsInMeadows.suits(wood, same), false);
  assert.ok(A.GrowsInMeadows.suits({ ...wood, meadow: 0.6 }, same));
});

test("a new kind only has to say its share", () => {
  const list = [["a", 1], ["b", 3], ["c", 0]], pick = (/** @type {number} */ roll) => Wilds.pick(list, (/** @type {any} */ one) => one[1], roll)[0];
  assert.deepEqual([0, 0.24, 0.26, 0.999].map(pick), ["a", "a", "b", "b"]);
  class Moss extends /** @type {any} */ (globalThis).InselAdventure.Wild {}
  Object.assign(Moss, { id: "moss", models: ["plants/moss"], abilities: [new A.GrowsInWoods({ share: "often", size: [1, 2] })] });
  assert.throws(() => Wilds.add(Moss), /GrowsInWoods\.share/);
  Object.assign(Moss, { models: [] });
  assert.throws(() => Wilds.add(Moss), /models/);
  assert.equal(Wilds.get("moss"), null);
});

test("what is found is an item, and places in the save game stay apart", () => {
  for (const Kind of Wilds.all()) assert.ok(Catalogs.items[Wilds.settings(Kind.id, A.Gives).item], Kind.id);
  const marks = [...new Set(Wilds.able(A.Patch).map((/** @type {any} */ one) => one.ability.constructor))].map((/** @type {any} */ Place) => Place.mark);
  assert.deepEqual(marks, ["m", "f"], "old saves know them by these, and the order decides what grows where");
  for (const [kind, where] of /** @type {any} */ (globalThis).InselAdventure.GameData.finds.shore.start) assert.ok(Wilds.settings(kind, A.LiesAtShore).share[where] > 0, kind);
});

test("no other file asks for a find by its name", () => {
  const fs = require("node:fs"), js = __dirname + "/../assets/js/", names = Wilds.all().map((/** @type {any} */ Kind) => Kind.id).join("|");
  const asks = new RegExp(`[!=]==? *"(${names})"|"(${names})" *[!=]==?`);
  /* In cooking-model.js it is the item in the pan. */
  for (const file of fs.readdirSync(js)) if (file.endsWith(".js") && file !== "cooking-model.js") assert.doesNotMatch(fs.readFileSync(js + file, "utf8"), asks, file);
});

test("mushroom varieties: edible ones and the poisonous fly agaric", () => {
  for (const type of ["porcini", "chanterelle", "parasol", "russula"]) {
    assert.ok(isFood(type), type);
    assert.ok(MUSHROOMS.includes(type), type);
    assert.ok(Catalogs.items[type].label.length > 2, type);
  }
  assert.ok(IA.Items.trait("flyAgaric", IA.ItemAbilities.Poisonous));
  assert.equal(isFood("flyAgaric"), false);
  assert.equal(Catalogs.items.flyAgaric.label, "Fliegenpilz");
  assert.equal(Catalogs.items.porcini.label, "Steinpilz");
  assert.equal(Catalogs.items.chanterelle.label, "Pfifferling");
});

test("flower varieties are pickable collectibles", () => {
  for (const type of FLOWERS) {
    assert.ok(Catalogs.items[type], type);
    assert.equal(Catalogs.items[type].verb, "pflücken", type);
    assert.equal(isFood(type), false, type);
  }
  assert.equal(Catalogs.items.daisy.label, "Gänseblümchen");
  assert.equal(Catalogs.items.poppy.label, "Mohnblume");
});

test("mushrooms and flowers fit the cabinet", () => {
  for (const type of MUSHROOMS.concat(FLOWERS)) {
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
