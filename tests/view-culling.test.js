"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { addInstance, enclose, ROOM } = require("../assets/js/view-culling.js");

class V {
    set(x, y, z) {
        Object.assign(this, { x, y, z });
    }
}
const THREE = { Box3: class {
    constructor() {
        this.min = new V(); this.max = new V();
    }
} };
function at(x, y, z, s) {
    return [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, x, y, z, 1];
}
const ball = { center: { x: 0, y: 0.5, z: 0 }, radius: 1 };

test("the ball of an instance grows and moves with it", () => {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    addInstance(b, at(10, 0, -5, 4), 0, ball);
    assert.deepEqual(b, [6, -2, -9, 14, 6, -1]);
});
test("a box holds the picked instances only, with some room", () => {
    const all = /** @type {any[]} */ ([]).concat(at(0, 0, 0, 1), at(100, 0, 0, 1), at(200, 0, 0, 1));
    const mesh = { geometry: { boundingSphere: ball }, instanceMatrix: { array: all }, count: 3, userData: {} };
    enclose(THREE, mesh);
    assert.deepEqual([mesh.userData.box.min.x, mesh.userData.box.max.x], [-1 - ROOM, 201 + ROOM]);
    enclose(THREE, mesh, all, [1]);
    assert.deepEqual([mesh.userData.box.min.x, mesh.userData.box.max.x], [99 - ROOM, 101 + ROOM]);
});
