"use strict";
/* The places something is made at, with their real models. */
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");
/** @type {any} */ (globalThis).self = globalThis;
require("../assets/three.min.js");
require("../assets/gltf-loader.min.js");
const { load } = require("../assets/js/model-store.js");
require("../assets/js/core.js");
require("../assets/js/workshops.js");
const IA = globalThis.InselAdventure, THREE = globalThis.THREE;
const { Catalogs } = IA, DIR = path.join(__dirname, "..", "assets", "models");
let models;
test.before(async () => {
  IA.ModelData = Object.fromEntries(Object.keys(Catalogs.workshops).map((kind) => [kind, fs.readFileSync(path.join(DIR, kind + ".glb")).toString("base64")]));
  models = await load(THREE);
});

function workshopsOf(state) {
  const raised = [];
  const world = {
    S: Object.assign({ px: 0, pz: 0, playTime: 100 }, state), groundH: () => 2, groundBaseY: () => 1.5, models, isNight: () => true,
    raise: (made, list, radius) => { raised.push(radius); list.push(made); return made; }
  };
  return { S: world.S, raised, shops: IA.Workshops.create(THREE, world) };
}

test("table, buildings and recipes belong together", () => {
  const lists = new Set();
  for (const [kind, row] of Object.entries(Catalogs.workshops)) {
    const building = Catalogs.buildings[kind];
    assert.ok(building.hammer && building.clear > row.collider && building.built && building.one, kind);
    assert.ok(Catalogs.buildOrder.includes(kind));
    assert.ok(row.reach > row.collider + 1, "the player gets close enough to " + kind);
    lists.add(row.list);
    for (const product of row.makes) {
      assert.equal(IA.BirchRules.missingPlace(Catalogs.recipes[product], { nearSea: true }), kind, product);
    }
  }
  assert.equal(lists.size, Object.keys(Catalogs.workshops).length);
  for (const [type, recipe] of Object.entries(Catalogs.recipes)) {
    const place = IA.BirchRules.missingPlace(recipe, { nearSea: true, nearFire: true });
    if (place) assert.ok(Catalogs.workshops[place].makes.includes(type), type + " heats its workplace");
  }
});

test("every workshop is built, found, heated, saved and loaded", () => {
  const { S, shops, raised } = workshopsOf();
  shops.KINDS.forEach((kind, i) => {
    const place = shops.build(kind, 50 * i, 10, 0.25, 0);
    assert.equal(place.kind, kind);
    assert.ok(place.group.getObjectByName(kind + "-clay-a9714b") || place.group.getObjectByName(kind + "-soil-5d4a33"), kind + " has a model");
    assert.equal(raised[i], Catalogs.workshops[kind].collider);
    S.px = 50 * i; S.pz = 8;
    assert.equal(shops.near(kind), place);
    assert.equal(shops.warms(7), false, "cold");
    shops.heat(Catalogs.workshops[kind].makes[0]);
    assert.equal(place.heatUntil, 100 + IA.FurnaceRules.HEAT_SECONDS);
    assert.equal(shops.warms(7), Catalogs.workshops[kind].warms, kind);
    shops.update();
    assert.ok(place.light.intensity > 0, kind + " glows");
    assert.ok(place.glowing.every((part) => part.material.emissiveIntensity > part.cold), kind + " glows");
    assert.ok(place.flames ? place.flames.visible : place.smoke.visible, kind + " burns");
    S.px = -500;
    assert.equal(shops.near(kind), null);
    shops.update();
    assert.equal(place.light.intensity, 0, "no light far away");
  });
  assert.equal(shops.count(), 5);
  assert.equal(shops.all().length, 5);
  const saved = JSON.parse(JSON.stringify(shops.serialize()));
  assert.deepEqual(saved.kilns, [[50, 10, 0.25, 90]]);
  const other = workshopsOf({ playTime: 7 });
  other.shops.restore(saved, other.shops.build);
  assert.deepEqual(other.shops.serialize(), saved);
  const removed = [];
  other.shops.reset((place) => removed.push(place.kind));
  assert.deepEqual(removed, other.shops.KINDS);
  assert.equal(other.shops.count(), 0);
});

test("each workshop glows for itself", () => {
  const { S, shops } = workshopsOf(), hot = shops.build("forge", 0, 0, 0, 50), cold = shops.build("forge", 8, 0, 0, 0);
  S.playTime += 1;
  shops.update();
  assert.ok(hot.glowing[0].material.emissiveIntensity > 1);
  assert.equal(cold.glowing[0].material.emissiveIntensity, Catalogs.workshops.forge.fire.glow.coals[1]);
  assert.equal(cold.flames.visible, false);
});

test("rubbish in a save builds nothing", () => {
  const { shops } = workshopsOf();
  shops.restore({ furnaces: [["x", 1], null, 7], kilns: "no", forges: undefined }, shops.build);
  assert.equal(shops.count(), 0);
});
