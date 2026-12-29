"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
require("../assets/js/terrain-model.js");
const { DeadwoodRules, StormRules } = require("../assets/js/deadwood.js");

const site = (over) => Object.assign({ forest: () => 0.8, palms: () => false, height: (x) => 10 + x * 0.1, free: () => true }, over);
const squares = Array.from({ length: 60 }, (_, i) => ({ x: (i % 8) * 144 - 500, z: Math.floor(i / 8) * 144 - 500, size: 144 }));
const all = (s) => squares.flatMap((q) => DeadwoodRules.plan(q, s));

test("old trunks lie in the same places every time and fit the ground", () => {
    const logs = all(site());
    assert.deepEqual(logs, all(site()));
    assert.ok(logs.length > 50 && logs.length < 200, "some, not everywhere: " + logs.length);
    assert.equal(new Set(logs.map((l) => l.kind)).size, 4, "all forest kinds occur");
    for (const l of logs) {
        assert.ok(Math.abs(Math.hypot(l.ex - l.x, l.ez - l.z) - l.length) < 1e-6);
        assert.ok(Math.abs(Math.tan(l.pitch) * l.length - (l.ex - l.x) * 0.1) < 1e-6);
    }
});

test("no trunks on meadows, on trees or across a hump; palms where palms grow", () => {
    assert.equal(all(site({ forest: () => 0 })).length, 0);
    assert.equal(all(site({ free: () => false })).length, 0);
    const square = squares[0], x = square.x + 60, z = square.z + 60;
    const over = (height) => DeadwoodRules.lay("mossyTrunk", x, z, 0, 1, square, site({ height }));
    assert.ok(over(() => 3));
    assert.equal(over((_px, pz) => 3 + Math.exp(-((pz - z - 4) ** 2))), null, "a hump in the middle");
    const palms = all(site({ palms: () => true }));
    assert.ok(palms.length > 5 && palms.every((l) => l.kind === "palmTrunk"));
});

test("only a real storm fells trees, and never onto the player or a building", () => {
    assert.equal(StormRules.rages({ storm: 0, wind: 1 }), false);
    assert.equal(StormRules.rages({ storm: 0.3, wind: 0.5 }), false);
    assert.ok(StormRules.rages({ storm: 1, wind: 1 }));
    const tree = { x: 0, z: 0, height: 10 };
    assert.ok(StormRules.mayFall(tree, 0, [{ x: 0, z: -8, r: 4 }]), "behind it");
    assert.equal(StormRules.mayFall(tree, 0, [{ x: 1, z: 8, r: 4 }]), false, "in the way");
    assert.ok(StormRules.mayFall(tree, 0, [{ x: 1, z: 16, r: 4 }]), "out of reach");
    assert.equal(StormRules.mayFall({ x: 0, z: 0, height: 2 }, 0, []), false, "a sapling bends");
    for (const r of [0, 0.5, 1]) {
        assert.ok(StormRules.pause(r) >= 18 && StormRules.pause(r) <= 73);
    }
});
