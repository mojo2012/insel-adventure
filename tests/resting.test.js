"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { besideBed } = require("../assets/js/resting.js");
const { SleepingPlace } = globalThis.InselAdventure.Abilities;

const bed = { x: 10, z: 20, rot: 0 };
const all = () => true;

test("one gets up on the side one came from", () => {
    assert.ok(besideBed(bed, "bed", { x: 13, z: 20 }, all).x > 11.3);
    assert.ok(besideBed(bed, "bed", { x: 7, z: 20 }, all).x < 8.7);
});
test("never on the side of a wall, whichever way the bed is turned", () => {
    for (const rot of [0, 1, Math.PI / 2, Math.PI, 4]) {
        for (const side of [1, -1]) {
            const across = (s) => (s.x - 10) * Math.cos(rot) - (s.z - 20) * Math.sin(rot);
            const at = besideBed({ x: 10, z: 20, rot }, "bed", null, (s) => across(s) * side > 0.5);
            assert.equal(at.side, side);
            assert.ok(Math.abs(across(at) - side * SleepingPlace.of("bed").stand) < 1e-9);
        }
    }
});
test("both long sides walled in: over the foot end, not over the pillow", () => {
    const at = besideBed(bed, "bed", { x: 10, z: 10 }, (s) => Math.abs(s.x - 10) < 0.9);
    assert.ok(at.z > 21.9);
    assert.equal(at.side, 0);
});
test("walled in all round: the nearest free place further off, else where one came from", () => {
    const far = besideBed(bed, "bed", null, (s) => Math.hypot(s.x - 10, s.z - 20) > 3);
    assert.ok(Math.hypot(far.x - 10, far.z - 20) < 4);
    assert.deepEqual(besideBed(bed, "bed", { x: 12, z: 21 }, () => false), { x: 12, z: 21, side: 0 });
});
