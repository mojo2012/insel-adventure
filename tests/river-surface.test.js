"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const RiverSurface = require("../assets/js/river-surface.js");

/* A river straight along x: 8 m wide, falling to the sea at x = 300, with a
   steep reach between 100 and 130 and a sill at 200. */
function bed(x) {
    return 12 - x * 0.02 - Math.min(Math.max(x - 100, 0), 30) * 0.2;
}
function ground(x, z) {
    const side = Math.abs(z), floor = bed(x) + (Math.abs(x - 200) < 4 ? 0.5 : 0);
    return side < 4 ? floor : floor + Math.min(side - 4, 6) * 0.5;
}
const path = [];
for (let x = 0; x <= 400; x += 10) {
    path.push({ x, z: 0, bed: bed(x), prog: x / 400 });
}
const make = (over) => new RiverSurface([{ path, halfAt: () => 4 }], { ground, lakes: [], ...over });

test("the water is level across the river and lies between its banks", () => {
    const rivers = make();
    for (const x of [20, 60, 160, 260]) {
        const y = rivers.levelAt(x, 0);
        assert.ok(y > ground(x, 0), "wet at " + x);
        assert.ok(Math.abs(rivers.levelAt(x, 3) - y) < 1e-9 && Math.abs(rivers.levelAt(x, -3) - y) < 1e-9, "level at " + x);
        assert.equal(rivers.levelAt(x, 14), null, "dry bank at " + x);
    }
});

test("it only ever flows downhill and backs up behind a sill", () => {
    const s = make().rivers[0].stations;
    for (let i = 1; i < s.length; i++) {
        assert.ok(s[i].level <= s[i - 1].level + 1e-9, "rises at " + s[i].x);
    }
    const above = s.find((p) => p.x > 190), sill = s.find((p) => p.x >= 199);
    assert.ok(above.level >= sill.floor, "no gap before the sill");
});

test("a steep reach falls in steps and foams there", () => {
    const s = make().rivers[0].stations;
    const steep = s.filter((p) => p.x > 100 && p.x < 135), calm = s.filter((p) => p.x > 20 && p.x < 80);
    assert.ok(Math.max(...steep.map((p) => p.fall)) > 0.2);
    assert.ok(Math.max(...calm.map((p) => p.fall)) < 0.05);
});

test("at the mouth the river ends in the sea without an edge above it", () => {
    const s = make().rivers[0].stations, last = s[s.length - 1];
    assert.ok(Math.abs(last.level) < 0.05, "ends at " + last.level);
});

test("dry rivers have no water", () => {
    assert.equal(new RiverSurface([{ path, dry: true, halfAt: () => 4 }], { ground, lakes: [] }).levelAt(50, 0), null);
});

test("a hole in the bed fills with water up to the bank behind it", () => {
    const land = (/** @type {number} */ x, /** @type {number} */ z) => Math.abs(z) > 8 ? 12 : Math.abs(x - 50) < 8 && z < -2 && z > -7 ? 6 : 10 - x * 0.001;
    const [river] = new RiverSurface([{ path: [{ x: 0, z: 0, bed: 10 }, { x: 100, z: 0, bed: 9.9 }], halfAt: () => 4 }], { ground: land, lakes: [] }).rivers;
    for (const p of river.stations) {
        assert.ok(!p.left.open && !p.right.open && p.left.d > 7 && p.right.d > 7, "bank to bank at " + p.x);
    }
});
