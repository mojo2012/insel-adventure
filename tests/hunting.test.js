"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { Catalogs, CabinetStorage, BirchRules } = require("../assets/js/core.js");
const Hunt = require("../assets/js/hunting.js");

const animal = (kind, x, z, more) => Object.assign({ kind, x, z, y: 0, size: 1, heading: 1, speed: 0 }, more);
const world = (animals, more) => Object.assign({ ground: () => 0, water: () => -Infinity, solid: () => false, animals }, more);
function fly(target, w) {
  const from = { x: 0, y: 1.6, z: 0 }, m = new Hunt.Missile("spear", from, Hunt.aim(from, target, "spear"));
  for (let i = 0; i < 200; i++) {
    target.x += Math.sin(target.heading) * target.speed / 60; target.z += Math.cos(target.heading) * target.speed / 60;
    const hit = m.step(1 / 60, w);
    if (hit) return { hit, m };
  }
}

test("an aimed spear meets standing and running animals", () => {
  for (const kind of Object.keys(Hunt.GAME)) for (const d of [3, 10, 18, 23]) for (const speed of [0, 5]) {
    const a = animal(kind, 0, d, { speed });
    assert.equal(fly(a, world([a])).hit.animal, a, kind + " at " + d + " running " + speed);
  }
});

test("trunks and water stop a spear", () => {
  const a = animal("deer", 0, 15);
  assert.ok(fly(a, world([a], { solid: (x, y, z) => z > 7 && z < 7.6 })).hit.solid);
  const b = animal("deer", 0, 15), wet = fly(b, world([], { water: () => 0.5, ground: () => -2 }));
  assert.ok(wet.m.wet && wet.hit.ground);
});

test("a calm deer falls at once, a startled one needs two hits", () => {
  assert.equal(Hunt.wound(animal("deer", 0, 0), "spear", true), true);
  const a = animal("deer", 0, 0);
  assert.equal(Hunt.wound(a, "spear", false), false);
  assert.equal(Hunt.wound(a, "spear", false), true);
});

test("only game in front and in reach is aimed at", () => {
  const from = { x: 0, y: 0, z: 0 }, near = animal("deer", 1, 10), list = [animal("monkey", 0, 5), animal("deer", 0, -5), animal("deer", 0, 90), near];
  assert.equal(Hunt.pick(from, 0, "spear", list), near);
  near.dead = true;
  assert.equal(Hunt.pick(from, 0, "spear", list), null);
});

test("herds recover after a while and hunting survives saving", () => {
  const h = new Hunt(), back = new Hunt();
  h.take("l1,2", 10); h.take("l1,2", 12);
  back.restore(JSON.parse(JSON.stringify(h.serialize())), 13);
  assert.equal(back.missing("l1,2", 13), 2);
  assert.equal(back.missing("l1,2", 12 + Hunt.RETURN_HOURS), 0);
  back.restore([["x"], null, ["y", -1, 99], ["z", 1, 5]], 13);
  assert.deepEqual(back.serialize(), []);
});

test("spear, meat and roast belong to the game", () => {
  assert.equal(Catalogs.toolOrder[7], "spear");   // merged belt: bow 7, spear 8, sickle 9
  assert.equal(BirchRules.recipeOption("roast", { inv: { meat: 1 } }).reason, "fire");
  assert.ok(BirchRules.recipeOption("roast", { inv: { meat: 1 }, nearFire: true }).enabled);
  for (const item of ["meat", "roast"]) assert.ok(CabinetStorage.ITEMS.includes(item));
});
