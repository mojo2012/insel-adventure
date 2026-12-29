"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const { find, grips: gripsOf, passes, Pull, HIGH } = require("../assets/js/ledge-pull.js");

/** Boxes [x0, x1, z0, z1, bottom, top] on level ground. */
function world(...boxes) {
    const inside = (b, x, z, r) => x > b[0] - r && x < b[1] + r && z > b[2] - r && z < b[3] + r;
    return {
        floorAt: (x, z, cap) => boxes.filter((b) => inside(b, x, z, 0) && b[5] <= cap).reduce((h, b) => h === null ? b[5] : Math.max(h, b[5]), null),
        fits: (x, y, z) => !boxes.some((b) => inside(b, x, z, 0.35) && b[5] > y + 0.4 && b[4] < y + 1.65)
    };
}
const me = { x: 0, y: 0, z: 0 }, ahead = { x: 0, z: 1 };

test("a ledge in reach is found, with room to stand on it", () => {
    const l = find(world([-3, 3, 0.7, 4, 0, 1.6]), me, ahead);
    assert.ok(Math.abs(l.z - 0.7) < 0.02 && l.y === 1.6);
    assert.ok(l.to.z > 1 && l.to.y === 1.6);
});

test("on a face that leans back the hands go on to its edge, and the body stays before it", () => {
    /* From 0.4 m ahead the face rises to 1.7 m over this many metres. */
    for (const run of [0.2, 0.4, 0.6]) {
        const face = (/** @type {number} */ z) => z < 0.4 ? null : Math.min(1.7, (z - 0.4) / run * 1.7);
        const /** @type {any} */ slab = {
            floorAt: (/** @type {number} */ _x, /** @type {number} */ z, /** @type {number} */ cap) => {
                const h = face(z); return h !== null && h <= cap ? h : null;
            },
            fits: (/** @type {number} */ _x, /** @type {number} */ y, /** @type {number} */ z) => (face(z + 0.1) || 0) < y + 0.6
        };
        const l = find(slab, { x: 0, y: 0, z: 0 }, ahead);
        assert.ok(l, "found with a run of " + run);
        assert.ok(Math.abs(l.y - 1.7) < 0.1 && Math.abs(l.z - 0.4 - run) < 0.1, "at the edge, not on the face: " + l.y + " / " + l.z);
        assert.ok(l.tan >= run / 1.7 - 0.05, "leans with it");
    }
    const steep = { floorAt: (/** @type {number} */ _x, /** @type {number} */ z, /** @type {number} */ cap) => z > 0.4 && (z - 0.4) * 3 <= cap ? (z - 0.4) * 3 : null, fits: () => true };
    assert.equal(find(steep, me, ahead), null, "a face without an edge in reach");
});

test("too low, too high, too far or too narrow is no ledge", () => {
    assert.equal(find(world([-3, 3, 0.7, 4, 0, 0.5]), me, ahead), null);
    assert.equal(find(world([-3, 3, 0.7, 4, 0, HIGH + 0.1]), me, ahead), null);
    assert.equal(find(world([-3, 3, 1.6, 4, 0, 1.5]), me, ahead), null);
    assert.equal(find(world([-3, 3, 0.7, 0.9, 0, 1.5]), me, ahead), null, "a thin wall");
    assert.equal(find(world([-3, 3, 0.7, 4, 0, 1.5]), me, { x: 0, z: -1 }), null, "behind");
});

test("nobody is pulled into rock: a roof over the ledge or over the head", () => {
    assert.equal(find(world([-3, 3, 0.7, 4, 0, 1.5], [-3, 3, 0.7, 4, 2.4, 6]), me, ahead), null);
    assert.equal(find(world([-3, 3, 0.7, 4, 0, 1.5], [-3, 3, -2, 4, 2.0, 6]), me, ahead), null);
    /* A slab that sticks out is fine as long as one stands before it. */
    assert.ok(find(world([-3, 3, 0.7, 4, 1.1, 1.6]), me, ahead));
});

test("the body turns square to the edge", () => {
    const slope = (x) => 0.7 + x * 0.4;
    const w = { floorAt: (x, z, cap) => z > slope(x) && cap >= 1.5 ? 1.5 : null, fits: (x, y, z) => y > 1.1 || z < slope(x) - 0.3 };
    const l = find(w, me, ahead), n = Math.hypot(0.4, 1);
    assert.ok(Math.hypot(l.nx + 0.4 / n, l.nz - 1 / n) < 0.05, l.nx + " " + l.nz);
});

test("the pull goes up without jumps and ends on top", () => {
    for (const top of [0.65, 1.1, 1.9]) {
        const l = find(world([-3, 3, 0.7, 4, 0, top]), me, ahead), pull = new Pull(l, me);
        let last = me, n = 0;
        while (!pull.done && n++ < 400) {
            const at = pull.step(1 / 60);
            assert.ok(Math.hypot(at.y - last.y, at.z - last.z) < 0.09, top + " jumps at " + pull.t);
            /* Over the edge only once the feet are nearly up. */
            if (at.z > 0.7) {
                assert.ok(at.y > top - 0.4, "through the rock");
            }
            last = at;
        }
        assert.ok(pull.time > 0.8 && pull.time < 2);
        assert.ok(Math.abs(last.y - l.to.y) < 1e-6 && Math.abs(last.z - l.to.z) < 1e-6);
    }
});

test("a climber goes over the edge without a leap and without passing through the leaning wall", () => {
    for (const tan of [0, 0.3, 0.6, 1.2]) {
        const ledge = { x: 0, y: 5, z: 0, nx: 0, nz: 1, to: { x: 0, y: 5, z: 0.5 } }, rise = 1.45;
        const from = { x: 0, y: 5 - rise, z: -0.30 - tan * rise }, pull = new Pull(ledge, from, tan);
        let last = { ...from }, lean = pull.lean;
        assert.ok(Math.abs(lean - Math.atan(tan)) < 1e-9);
        while (!pull.done) {
            const at = pull.step(1 / 60), rock = Math.max(0, ledge.y - at.y) * tan;
            assert.ok(Math.hypot(at.y - last.y, at.z - last.z) < 0.12, "leap at " + pull.t);
            if (at.y < 4.55) {
                assert.ok(-at.z >= rock + 0.05, "in the rock at " + pull.t);
            }
            assert.ok(Math.abs(pull.lean - lean) < 0.1);
            last = at; lean = pull.lean;
        }
        assert.ok(Math.abs(last.y - 5) < 1e-6 && Math.abs(last.z - 0.5) < 1e-6 && pull.lean < 1e-9);
    }
});

test("the way over an edge leads through no stone", () => {
    const l = find(world([-3, 3, 0.7, 4, 0, 1.6]), me, ahead);
    /** @type {any[]} */ const way = [];
    assert.ok(passes(l, me, 0, (/** @type {any} */ at) => {
        way.push(at); return at.y < 1.4 ? 0.24 : 0;
    }), "the chest lies on the edge");
    assert.ok(way.length > 10 && way[way.length - 1].y === 1.6, "looked at all the way up");
    assert.ok(!passes(l, me, 0, (/** @type {any} */ at) => at.y > 1 ? 0.35 : 0), "a block in the way");
});

test("each hand lies on the edge as it runs", () => {
    /* An edge along x that steps back on the right and is higher on the left. */
    const edge = { x: 0, y: 2, z: 0, nx: 0, nz: 1 };
    const top = (/** @type {number} */ x, /** @type {number} */ z) => (z < (x < 0 ? 0.15 : 0) ? 0 : x > 0 ? 2.1 : 2);
    const grips = gripsOf(edge, top);
    assert.ok(Math.abs(grips.handL.x - 0.23) < 1e-9 && Math.abs(grips.handL.y - 2.1) < 1e-9 && Math.abs(grips.handL.z) < 0.031);
    assert.ok(Math.abs(grips.handR.x + 0.23) < 1e-9 && grips.handR.y === 2 && Math.abs(grips.handR.z - 0.15) < 0.031);
    assert.equal(grips.footL.y, 2.1);
    /* Where there is nothing, the straight edge. */
    const none = gripsOf(edge, () => 0);
    assert.deepEqual(none.handL, { x: 0.23, y: 2, z: 0 });
    assert.equal(none.footR.y, 2);
    /* A narrow edge: closer together. */
    assert.ok(Math.abs(gripsOf(edge, (/** @type {number} */ x) => (Math.abs(x) < 0.18 ? 2 : 0)).handL.x - 0.16) < 1e-9);
});
