"use strict";
/* The places something is made at, with their real models. */
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/three.min.js");
require("../assets/js/core.js");
require("../assets/js/workshops.js");
const IA = globalThis.InselAdventure, THREE = globalThis.THREE;
const { Catalogs } = IA;

function workshopsOf(state) {
  const raised = [];
  const material = () => new THREE.MeshStandardMaterial();
  const world = {
    S: Object.assign({ px: 0, pz: 0, playTime: 100 }, state), groundH: () => 2, groundBaseY: () => 1.5,
    mat: material, clad: () => material(), waterLook: { still: material(), lake: material() }, builtStoneMaterial: material, isNight: () => true,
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
    assert.ok(place.group.children.length > 3, kind + " has a model");
    assert.equal(raised[i], Catalogs.workshops[kind].collider);
    S.px = 50 * i; S.pz = 8;
    assert.equal(shops.near(kind), place);
    assert.equal(shops.warms(7), false, "cold");
    shops.heat(Catalogs.workshops[kind].makes[0]);
    assert.equal(place.heatUntil, 100 + IA.FurnaceRules.HEAT_SECONDS);
    assert.equal(shops.warms(7), Catalogs.workshops[kind].warms, kind);
    shops.update();
    assert.ok(place.light.intensity > 0, kind + " glows");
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

test("rubbish in a save builds nothing", () => {
  const { shops } = workshopsOf();
  shops.restore({ furnaces: [["x", 1], null, 7], kilns: "no", forges: undefined }, shops.build);
  assert.equal(shops.count(), 0);
});
