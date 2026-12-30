"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { Stretches, reachOf, canSift, versionOf } = require("../assets/js/webgpu-culling.js");

test("stretches never overlap, and what is given back can be had again", () => {
    const pool = new Stretches(100), a = pool.take(40), b = pool.take(30), c = pool.take(30);
    assert.deepEqual([a, b, c], [0, 40, 70]);
    assert.equal(pool.take(1), -1);
    pool.give(a, 40); pool.give(c, 30);
    assert.equal(pool.take(50), -1, "two gaps are not one");
    pool.give(b, 30);
    assert.deepEqual(pool.free, [[0, 100]]);
    assert.equal(pool.take(100), 0);
});
test("the end shrinks when the last stretch comes back", () => {
    const pool = new Stretches(100), a = pool.take(10), b = pool.take(20);
    assert.equal(pool.end, 30);
    pool.give(b, 20);
    assert.equal(pool.end, 10);
    pool.give(a, 10);
    assert.equal(pool.end, 0);
});
test("many trees come and go without a stretch being given out twice", () => {
    const pool = new Stretches(500), taken = new Map(), owner = new Array(500).fill(null);
    let seed = 7;
    const next = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    for (let i = 0; i < 3000; i++) {
        if (taken.size && next(2)) {
            const at = [...taken.keys()][next(taken.size)], count = taken.get(at);
            owner.fill(null, at, at + count); taken.delete(at); pool.give(at, count);
        } else {
            const count = 1 + next(40), at = pool.take(count);
            if (at < 0) {
                continue;
            }
            for (let k = at; k < at + count; k++) {
                assert.equal(owner[k], null); owner[k] = i;
            }
            taken.set(at, count);
        }
        assert.equal(pool.free.reduce((sum, gap) => sum + gap[1], 0), owner.filter((o) => o === null).length);
        assert.ok(pool.end > owner.findLastIndex((o) => o !== null));
    }
});
test("levels of detail meet where one becomes the other, and overlap where they blend", () => {
    const near = { value: { x: 30, y: 36 } }, far = { value: { x: 90, y: 99 } };
    assert.deepEqual(reachOf({ role: "near", near, far }), [0, 37]);
    assert.deepEqual(reachOf({ role: "mid", near, far }), [29, 100]);
    assert.deepEqual(reachOf({ role: "mid", near, far, follows: true }), [35, 100]);
    assert.deepEqual(reachOf({ role: "rest", near, far, follows: true }), [35, 1e9]);
    assert.deepEqual(reachOf({ role: "far", near, far }), [89, 1e9]);
    assert.deepEqual(reachOf(null), [0, 1e9]);
});
test("rocks and small plants are sifted like trees when they have a geometry of their own", () => {
    const attribute = (/** @type {number} */ version) => ({ version });
    const mesh = (/** @type {object} */ userData, /** @type {object} */ attributes) => ({ isInstancedMesh: true, userData, material: {},
        instanceMatrix: attribute(3), instanceColor: null, geometry: { index: {}, attributes } });
    assert.ok(canSift(mesh({}, { aFade: attribute(2) })), "a tree");
    assert.ok(canSift(mesh({ sifted: true }, {})), "a rock");
    assert.ok(!canSift(mesh({}, {})), "one that shares its geometry");
    assert.equal(versionOf(mesh({}, { aFade: attribute(2) })), 5);
    assert.equal(versionOf(mesh({ sifted: true }, {})), 3, "without fading and tint");
});
