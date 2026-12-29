"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const LogBridge = require("../assets/js/log-bridge.js");

/* A river along z, 12 m wide, its surface at 4; the bed at 3. */
const world = {
    ground: (x) => Math.abs(x) < 6 ? 3 : 4.2 + (Math.abs(x) - 6) * 0.1,
    water: (x) => Math.abs(x) < 6 ? 4 : null,
    free: () => true
};

test("a bridge reaches from dry bank to dry bank the short way", () => {
    const b = LogBridge.plan({ x: 2, z: 5 }, 1, 0.6, world);
    assert.equal(world.water(b.a.x), null);
    assert.equal(world.water(b.b.x), null);
    assert.ok(b.length < 20, "length " + b.length);
    assert.equal(LogBridge.plan({ x: 0, z: 0 }, 1, 0, { ...world, free: () => false }), null);
    assert.equal(LogBridge.plan({ x: 0, z: 0 }, 1, 0, { ...world, water: () => 4 }), null, "no bridge into the water");
});

test("one walks across it without a step, dry and above the ground", () => {
    const b = LogBridge.plan({ x: 0, z: 0 }, 1, 0, world);
    let y = world.ground(b.a.x);
    for (let s = 0; s <= b.length; s += 0.1) {
        const x = b.a.x + b.dx * s, z = b.a.z + b.dz * s, floor = b.floorAt(x, z, y);
        assert.notEqual(floor, null, "falls through at " + s);
        assert.ok(Math.abs(floor - y) < 0.2, "step at " + s);
        assert.ok(floor > world.ground(x) && floor > (world.water(x) ?? -9));
        y = floor;
    }
    assert.ok(Math.abs(y - world.ground(b.b.x)) < 0.1);
});

test("below the deck swimmers pass, a standing body is kept out", () => {
    const b = LogBridge.plan({ x: 0, z: 0 }, 1, 0, world), m = b.length / 2;
    const x = b.a.x + b.dx * m, z = b.a.z + b.dz * m;
    assert.equal(b.floorAt(x, z, 3.05), null);
    assert.deepEqual(b.resolve(x, z, 3.05, 0.4, 1.2), { x, z });
    const out = b.resolve(x, z, 3.05, 0.4, 2.4);
    assert.ok(Math.abs(b.local(out.x, out.z).side) >= LogBridge.WIDTH / 2 + 0.39);
    assert.equal(b.floorAt(x + b.dz * 2, z - b.dx * 2, 9), null, "beside it");
});
