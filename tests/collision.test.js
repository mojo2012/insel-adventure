"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const { CollisionGrid, ellipsoidFootprint } = require("../assets/js/collision.js");

test("solid shapes push the player out, also along a capsule", () => {
    const grid = new CollisionGrid(40);
    grid.addCapsule(-5, 0, 5, 0, 0.5);
    const at = grid.resolve(3, 0.4, 0.4);
    assert.ok(Math.abs(at.x - 3) < 1e-9);
    assert.ok(Math.abs(at.z - 0.9) < 1e-9);
    assert.equal(at.depth, 0);
});

test("bushes let the player in but keep a solid core", () => {
    const grid = new CollisionGrid(40);
    grid.addShape({ x: 0, z: 0, r: 1, soft: true, core: 0.4 });
    const edge = grid.resolve(0.9, 0, 0.42), middle = grid.resolve(0.1, 0, 0.42);
    assert.equal(edge.x, 0.9);
    assert.ok(edge.depth > 0 && edge.depth < 0.5);
    assert.ok(middle.x > 0.5 && middle.x < 1);
    assert.ok(middle.depth > edge.depth);
});

test("removed and dead shapes do not block", () => {
    const grid = new CollisionGrid(40);
    const a = grid.add(0, 0, 1), b = grid.add(10, 0, 1, true);
    a.dead = true;
    assert.equal(grid.resolve(0.5, 0, 0.4).x, 0.5);
    a.dead = false;
    grid.remove(a);
    assert.equal(grid.resolve(0.5, 0, 0.4).x, 0.5);
    grid.retainWorldColliders();
    assert.equal(grid.colliders.includes(b), false);
});

test("a stretched rock gets a long footprint along its axis", () => {
    const f = ellipsoidFootprint(0, 0, [[0, 0, 3], [0, 1, 0], [1, 0, 0]]);
    assert.ok(Math.abs(Math.abs(f.az) - 2) < 1e-6 && Math.abs(f.ax) < 1e-6);
    assert.ok(Math.abs(f.r - 1) < 1e-6);
});
