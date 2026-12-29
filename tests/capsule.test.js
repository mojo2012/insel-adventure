"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
/** @param {string} file @returns {any} */
const asset = (file) => require(path.join(__dirname, "..", "assets", file));
const Capsule = asset("js/capsule.js");
const R = Capsule.RADIUS;

/** @typedef {[number, number, number]} P */
/** @param {number[][]} triangles nine numbers each */
function solid(triangles) {
    const corners = triangles.flat();
    return { corners, triangles: (/** @type {any[]} */ ...args) => {
        for (let i = 0; i < corners.length; i += 9) {
            args[6](corners, i);
        }
    } };
}
/** A block, its corners moved by bend. */
function block(/** @type {number} */ x0, /** @type {number} */ x1, /** @type {number} */ y0, /** @type {number} */ y1, /** @type {number} */ z0, /** @type {number} */ z1, bend = (/** @type {P} */ p) => p) {
    const at = (/** @type {number} */ k) => bend([k & 1 ? x1 : x0, k & 2 ? y1 : y0, k & 4 ? z1 : z0]);
    const quads = [[2, 6, 7, 3], [0, 1, 5, 4], [0, 2, 3, 1], [4, 5, 7, 6], [0, 4, 6, 2], [1, 3, 7, 5]];
    return quads.flatMap(([a, b, c, d]) => [[a, b, c], [a, c, d]].map((t) => t.flatMap((k) => at(/** @type {number} */ (k)))));
}
const flat = (/** @type {any} */ y) => () => y;
const close = (/** @type {number | null} */ a, /** @type {number} */ b, d = 0.012) => assert.ok(a !== null && Math.abs(a - b) <= d, a + " instead of " + b);

test("a body beside a wall is free, one that reaches in is told how far and which way", () => {
    const wall = solid(block(-5, 5, 0, 4, 1, 3));
    assert.equal(Capsule.contact(wall, 0, 0, 1 - R, 1.75), null);
    const hit = Capsule.contact(wall, 0, 0, 1 - R + 0.1, 1.75);
    assert.ok(hit); close(hit.depth, 0.1, 1e-9); close(hit.away, 0.1, 1e-9); close(hit.z, -1, 1e-9);
    assert.equal(Capsule.contact(wall, 0, 4, 2, 5.75), null, "on top of it");
    assert.equal(Capsule.contact(wall, 0, -2, 2, -0.1), null, "below it");
});
test("the foot stands on a block, rolls over its edge and bridges a crack", () => {
    const one = solid(block(-5, 5, 0, 1, 0, 3));
    close(Capsule.rest(one, 0, 1.5, 1), 1);
    const rim = Capsule.rest(one, 0, 1.5, -0.2);
    assert.ok(rim !== null && rim < 1 && rim > 0.9, "a little lower past the edge: " + rim);
    assert.equal(Capsule.rest(one, 0, 1.5, -R), null, "off the edge");
    assert.equal(Capsule.rest(one, 0, 0.5, 1), null, "nothing above the start counts");
    const crack = solid([...block(-5, 5, 0, 1, 0, 3), ...block(-5, 5, 0, 1, 3.3, 6)]);
    assert.ok(Number(Capsule.rest(crack, 0, 1.5, 3.15)) > 0.95);
    const steep = solid(block(-5, 5, 0, 1, 0, 3, ([x, y, z]) => [x, y + z * 2, z]));
    assert.equal(Capsule.rest(steep, 0, 6, 1.5), null, "too steep to stand on");
});
test("the head stops at the underside of a rock", () => {
    const roof = solid(block(-5, 5, 2, 3, 0, 3));
    close(Capsule.rise(roof, 0, 1.75, 1), 2);
    assert.equal(Capsule.rise(roof, 0, 1.75, -1), Infinity);
    assert.equal(Capsule.rise(roof, 0, 4, 1), Infinity, "from above it is no ceiling");
});
test("one slides along a wall and is stopped in front of a gap that is too low", () => {
    const wall = solid(block(-5, 5, 0, 4, 1, 3)), low = solid(block(-5, 5, 1.5, 4, 1, 3));
    const along = Capsule.settle(wall, 0.3, 0.7, 0.4, flat(0), flat(1.75));
    assert.ok(along); close(along.x, 0.3, 1e-6); close(along.z, 1 - R);
    const before = Capsule.settle(low, 0, 0.8, 0.6, flat(0), flat(1.75));
    assert.ok(before && before.z < 0.8, "pushed back out");
    assert.equal(Capsule.settle(low, 0, 2, 0.4, flat(0), flat(1.75)), null, "no room for standing in there");
    assert.ok(Capsule.settle(low, 0, 2, 0.4, flat(0), flat(1.2)), "but for crouching");
});
test("depth is exact: checked against points sampled all over crooked blocks", () => {
    let seed = 7; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    let hits = 0;
    for (let n = 0; n < 400; n++) {
        const bend = /** @type {(p: P) => P} */ (([x, y, z]) => [x + y * 0.3, y + x * 0.2, z + y * 0.25]);
        const list = block(-1, 1, 0, 1.5, -1, 1, bend), s = solid(list);
        const x = random() * 5 - 2.5, y = random() * 4 - 2, z = random() * 5 - 2.5, top = y + 1.75, hit = Capsule.contact(s, x, y, z, top);
        let least = Infinity;
        for (const t of list) {
            for (let i = 0; i <= 24; i++) {
                for (let j = 0; i + j <= 24; j++) {
                    const u = i / 24, v = j / 24, p = [0, 1, 2].map((k) => Number(t[k]) * (1 - u - v) + Number(t[k + 3]) * u + Number(t[k + 6]) * v);
                    const h = Math.max(y + R, Math.min(top - R, Number(p[1])));
                    least = Math.min(least, Math.hypot(Number(p[0]) - x, Number(p[1]) - h, Number(p[2]) - z));
                }
            }
        }
        if (hit) {
            hits++; assert.ok(hit.depth >= R - least - 1e-9 && hit.depth <= R - least + 0.06, hit.depth + " / " + (R - least));
        } else {
            assert.ok(least > R - 0.021, "missed " + (R - least));
        }
    }
    assert.ok(hits > 50);
});
