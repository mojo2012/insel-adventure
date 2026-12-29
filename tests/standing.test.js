"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const { CollisionGrid, ellipsoidFootprint, ellipsoidTop, trunkTop } = require("../assets/js/collision.js");

test("a stone blocks from the ground and carries whoever jumps onto it", () => {
    const axes = [[1, 0, 0], [0, 0.8, 0], [0, 0, 1]], grid = new CollisionGrid(40);
    grid.addCapsule(0, 0, 0, 0, 0.95, { top: ellipsoidTop(0, 0.2, 0, axes, 0.3) });
    let x = 1.2;
    for (let i = 0; i < 20; i++) {
        x = grid.resolve(x - 0.05, 0, 0.4, 0).x;
    }
    assert.ok(x >= 1.3, "stays outside at " + x);
    assert.equal(grid.floorAt(0, 0, 0), null);
    assert.equal(grid.resolve(0.5, 0, 0.4, 0.95).x, 0.5);
    assert.ok(Math.abs(grid.floorAt(0, 0, 0.95) - 1) < 1e-9);
    assert.ok(grid.floorAt(0.9, 0, 1) >= 0.7 - 1e-9, "the rim is part of the stone");
    assert.equal(grid.floorAt(1.5, 0, 1), null);
});

test("the upper side of a tilted ellipsoid lies on its surface", () => {
    const c = Math.cos(0.5), s = Math.sin(0.5), axes = [[2 * c, 2 * s, 0], [-0.6 * s, 0.6 * c, 0], [0, 0, 1]];
    const top = ellipsoidTop(3, 1, -2, axes), f = ellipsoidFootprint(3, -2, axes);
    for (const [dx, dz] of [[0, 0], [0.8, 0.2], [-1, -0.3]]) {
        const y = top(3 + dx, -2 + dz) - 1, along = (dx * c + y * s) / 2, up = (-dx * s + y * c) / 0.6;
        assert.ok(Math.abs(along * along + up * up + dz * dz - 1) < 1e-9);
    }
    assert.ok(Number.isFinite(top(f.ax, f.az)));
});

test("a lying trunk can be walked along, also uphill", () => {
    const grid = new CollisionGrid(40);
    grid.addCapsule(0, 0, 10, 0, 0.4, { top: trunkTop(0, 0.4, 0, 10, 2.4, 0, 0.4) });
    let y = 0.8;
    for (let x = 0; x <= 10; x += 0.1) {
        y = grid.floorAt(x, 0, y);
        assert.ok(Math.abs(y - (0.8 + x * 0.2)) < 1e-9);
    }
    assert.equal(grid.floorAt(5, 0, 0), null);
    assert.ok(Math.abs(grid.resolve(5, 0.5, 0.42, 0).z) > 0.5);
});
