"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
/** @param {string} file @returns {any} */
const asset = (file) => require(path.join(__dirname, "..", "assets", file));
const Capsule = asset("js/capsule.js"), Room = asset("js/camera-room.js");

/** A block that stands in the world. @param {any} b x0, x1, y0, y1, z0, z1 */
function block(b) {
    const at = (/** @type {any} */ k) => [b[k & 1], b[2 + (k >> 1 & 1)], b[4 + (k >> 2 & 1)]];
    const corners = [[2, 6, 7, 3], [0, 1, 5, 4], [0, 2, 3, 1], [4, 5, 7, 6], [0, 4, 6, 2], [1, 3, 7, 5]]
        .flatMap(([p, q, r, s]) => [p, q, r, p, r, s].flatMap(at));
    return {
        triangles: (/** @type {any[]} */ ...args) => {
            for (let i = 0; i < corners.length; i += 9) {
                args[6](corners, i);
            }
        },
        inside: (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => x > b[0] && x < b[1] && y > b[2] && y < b[3] && z > b[4] && z < b[5]
    };
}
const close = (/** @type {number} */ a, /** @type {number} */ b) => assert.ok(Math.abs(a - b) < 1e-6, a + " instead of " + b);

test("the nearest face is told with the way from it, at a face, an edge and a corner", () => {
    const stone = block([0, 2, 0, 2, 0, 2]);
    const face = Capsule.nearest(stone, 1, 1, -0.3, 1);
    close(face.away, 0.3); close(face.z, -0.3); close(face.x, 0);
    close(Capsule.nearest(stone, 1, 2.3, -0.4, 1).away, 0.5);
    close(Capsule.nearest(stone, -0.1, 2.2, -0.2, 1).away, 0.3);
    assert.equal(Capsule.nearest(stone, 1, 1, -0.3, 0.29), null);
});

test("the ball holds the corners of the picture, also of a very wide one", () => {
    for (const aspect of [0.5, 1.78, 2.4]) {
        const up = 0.08 * Math.tan(29 * Math.PI / 180);
        assert.ok(Room.ball(0.08, 58, aspect) > Math.hypot(0.08, up, up * aspect));
    }
});

test("lying in front of a stone the eyes go back until the picture no longer cuts it", () => {
    /* A lying body is 0.26 m wide to each side and just touches the stone. */
    const stone = block([-3, 3, -1, 3, 0.27, 3]), room = Room.ball(0.08, 58, 1.72), eyes = { x: 0, y: 0.38, z: 0.19 };
    assert.ok(Capsule.nearest(stone, eyes.x, eyes.y, eyes.z, room), "too near before");
    const head = { x: 0, y: 0.26, z: 0 }, kept = Room.back(stone, eyes, head, room);
    assert.ok(kept.z > 0.11 && kept.z < 0.19 && kept.y === 0.38, "as far ahead as it goes: " + kept.z);
    assert.equal(Capsule.nearest(stone, kept.x, kept.y, kept.z, room), null);
    const away = { x: 0, y: 0.38, z: -0.19 };
    assert.equal(Room.back(stone, away, head, room), away, "looking away nothing changes");
    const roof = Room.back(block([-3, 3, 0.47, 3, -3, 3]), eyes, head, room);
    assert.ok(roof.y < 0.38 && roof.y > 0.3, "a little lower below a low roof: " + roof.y);
});

test("behind the player the camera steps aside from a stone, and out of it", () => {
    const stone = block([0.1, 3, 0, 6, -8, -4]), home = { x: 0, y: 1.5, z: 0 }, room = 0.3;
    const free = { x: -2, y: 3, z: -6 };
    assert.equal(Room.clear(stone, free, home, room), free);
    const beside = Room.clear(stone, { x: 0, y: 3, z: -6 }, home, room);
    close(beside.z, -6); assert.ok(beside.x <= -0.2 && beside.x > -0.21, "only aside: " + beside.x);
    const within = Room.clear(stone, { x: 1, y: 3, z: -6 }, home, room);
    assert.equal(Room.clear(block([-9, 9, -9, 9, -9, 9]), free, home, room), null, "nowhere to go");
    assert.ok(!stone.inside(within.x, within.y, within.z) && !Capsule.nearest(stone, within.x, within.y, within.z, room));
});
