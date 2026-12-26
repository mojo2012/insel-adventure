"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { besideBed } = require("../assets/js/resting.js");

const bed = { x: 10, z: 20, rot: 0 };
const all = () => true;

test("one gets up on the side one came from", () => {
  assert.ok(besideBed(bed, 1.9, { x: 13, z: 20 }, all).x > 11.8);
  assert.ok(besideBed(bed, 1.9, { x: 7, z: 20 }, all).x < 8.2);
});
test("never through a wall next to the bed, whichever way the bed is turned", () => {
  for (const rot of [0, Math.PI / 2, Math.PI, 4]) for (const from of [{ x: 13, z: 20 }, { x: 9, z: 23 }]) {
    const at = besideBed({ x: 10, z: 20, rot }, 1.9, from, (s) => s.x < 11);
    assert.ok(at.x < 11);
    assert.ok(Math.abs(Math.hypot(at.x - 10, at.z - 20) - 1.9) < 1e-9 || at.z === from.z);
  }
});
test("nobody climbs out over the pillow", () => {
  assert.ok(besideBed(bed, 1.9, { x: 10, z: 10 }, all).z > 19.2);
});
test("walled in all round: back to where one came from", () => {
  assert.deepEqual(besideBed(bed, 1.9, { x: 12, z: 21 }, () => false), { x: 12, z: 21 });
});
