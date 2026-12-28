"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const { LAND, SEA, LandAnimal, SeaAnimal, inhabitant } = require("../assets/js/wildlife-rules.js");

function random(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const open = () => true;

test("land animals stay near their home when nobody is around", () => {
  for (const kind of Object.keys(LAND)) {
    const a = new LandAnimal(kind, { x: 0, z: 0 }, random(7));
    const player = { x: 500, z: 0, speed: 0 };
    let walked = 0;
    for (let i = 0; i < 6000; i++) { const x = a.x; a.step(1 / 20, { player, passable: open }); walked += Math.abs(a.x - x); }
    assert.ok(Math.hypot(a.x, a.z) < LAND[kind].roam + 3, kind + " stays");
    assert.ok(walked > 1, kind + " moves about");
  }
});

test("they look up first, then run away and calm down again", () => {
  for (const kind of Object.keys(LAND)) {
    const a = new LandAnimal(kind, { x: 0, z: 0 }, random(3)), r = LAND[kind];
    a.step(0.05, { player: { x: a.x + r.flee + (r.notice - r.flee) / 2, z: a.z, speed: 3 }, passable: open });
    assert.equal(a.state, "alert", kind);
    const player = { x: a.x + r.flee * 0.7, z: a.z, speed: 3 };
    assert.equal(a.step(0.05, { player, passable: open }), "alarm", kind);
    let least = 1e9;
    for (let i = 0; i < 400; i++) { a.step(0.05, { player, passable: open }); if (i > 40) least = Math.min(least, Math.hypot(a.x - player.x, a.z - player.z)); }
    assert.ok(least > r.flee * 0.7, kind + " got away: " + least);
    assert.notEqual(a.state, "flee", kind);
  }
});

test("animals never enter forbidden ground", () => {
  const passable = (x, z) => x < 6 && Math.abs(z) < 9 && x > -9;
  const a = new LandAnimal("deer", { x: 0, z: 0 }, random(11));
  for (let i = 0; i < 4000; i++) {
    a.step(0.05, { player: { x: -7 + (i % 900) / 100, z: 0, speed: 6 }, passable });
    assert.ok(passable(a.x, a.z));
  }
});

test("sharks circle a swimmer but keep their distance, and avoid shallows", () => {
  const depth = (x) => Math.max(0, 9 - Math.max(0, x) * 0.2);
  for (const kind of Object.keys(SEA)) {
    const a = new SeaAnimal(kind, { x: -20, z: 0 }, random(5)), player = { x: -20, y: -1, z: 6, swimming: true };
    a.x = -44; a.z = 0;
    let least = 1e9, last = 0;
    for (let i = 0; i < 6000; i++) {
      a.step(0.05, { player, depth });
      least = Math.min(least, Math.hypot(a.x - player.x, a.z - player.z));
      assert.ok(a.y > -depth(a.x) && a.y < -0.3, kind + " height " + a.y);
      assert.ok(depth(a.x) > 1.1, kind + " runs aground");
      last = Math.hypot(a.x - player.x, a.z - player.z);
    }
    assert.ok(least > 1.5, kind + " came as close as " + least);
    if (SEA[kind].orbit) assert.ok(last < 16, kind + " circles at " + last);
  }
});

test("every kind finds a habitat and none lives in water or on cliffs", () => {
  const kinds = new Set();
  for (let i = 0; i < 100; i++) for (const spot of [{ height: 4, shore: 20, forest: 0.1, slope: 0.1 }, { height: 30, shore: 300, forest: 0.6, slope: 0.1 }]) kinds.add(inhabitant(spot, i / 100));
  /* Horses have their own meadow habitat (horseMeadow), not inhabitant. */
  for (const kind of Object.keys(LAND)) if (kind !== "horse") assert.ok(kinds.has(kind), kind);
  assert.equal(inhabitant({ height: 0.2, shore: 1, forest: 0, slope: 0 }, 0.1), null);
  assert.equal(inhabitant({ height: 30, shore: 300, forest: 0.6, slope: 0.9 }, 0.1), null);
});
