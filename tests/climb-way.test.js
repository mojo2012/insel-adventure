"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const path = require("node:path");
/** @param {string} file @returns {any} */
const asset = (file) => require(path.join(__dirname, "..", "assets", file));
asset("js/core.js");
const { LimbWay, limbPoints } = asset("js/climb-way.js");
const { TreeSurface } = asset("js/climbing.js");

const slice = () => ({ x: 0, z: 0, r: 0.15 });
/** A limb that leaves the trunk at a height towards a side. @param {number} y @param {number} a */
const limb = (y, a) => Array.from({ length: 30 }, (_, i) => ({ x: Math.cos(a) * i * 0.05, y: y + i * 0.02, z: Math.sin(a) * i * 0.05 }));
/** Climbs and gives the most metres of limb that stood in the body. @param {any} way @param {number} from @param {number} to @param {number} a */
function climb(way, from, to, a) {
    let y = from, worst = 0, steps = 0, fastest = 0;
    while (Math.abs(to - y) > 0.001 && steps++ < 2000) {
        const step = way.step(y, a, Math.max(-0.02, Math.min(0.02, to - y)), 0);
        fastest = Math.max(fastest, Math.abs(step.a - a));
        y += step.up; a = step.a; worst = Math.max(worst, way.at(y, a));
    }
    return { y, a, worst, steps, fastest };
}

test("whoever climbs goes around a limb, up and down, without a whirl", () => {
    const way = new LimbWay(limb(4, 1), slice);
    assert.ok(way.at(3, 1) > 0, "it is in the way");
    assert.equal(way.at(3, 1 + Math.PI), 0, "not on the other side");
    assert.equal(way.at(1, 1), 0, "nor far below");
    for (const [from, to] of /** @type {[number, number][]} */ ([[0, 8], [8, 0]])) {
        const went = climb(way, from, to, 1.1);
        assert.ok(Math.abs(went.y - to) < 0.01, "gets there");
        assert.equal(went.worst, 0);
        assert.ok(went.fastest < 0.07 && went.steps < 500);
    }
    assert.equal(climb(way, 0, 8, 1 + Math.PI).a, 1 + Math.PI, "a free way is straight");
});

test("limbs all around slow nobody down for good", () => {
    const all = Array.from({ length: 16 }, (_, i) => limb(4, i / 16 * Math.PI * 2)).flat(), went = climb(new LimbWay(all, slice), 0, 8, 0.3);
    assert.ok(Math.abs(went.y - 8) < 0.01 && went.steps < 800);
});

test("nobody goes around the trunk into a limb", () => {
    const way = new LimbWay(limb(4, 0), slice);
    let a = 2;
    for (let i = 0; i < 200; i++) {
        a = way.step(3, a, 0, -0.02).a;
    }
    assert.ok(a > 0.2 && a < 2, "stops before it: " + a);
    assert.equal(way.at(3, a), 0);
});

test("only thick limbs count", () => {
    const tube = (/** @type {number} */ r) => [0, 0, 0, r, 0, 0, 0, 1, 0, r, 1, 0], index = [0, 1, 2, 1, 3, 2];
    assert.equal(limbPoints(tube(0.005), index).length, 0);
    const points = limbPoints(tube(0.05), index);
    assert.ok(points.length > 20 && points.every((/** @type {any} */ p) => p.y >= 0 && p.y <= 1));
});

test("the surface of a tree uses the way between its limbs", () => {
    const way = new LimbWay(limb(4, 0), slice);
    const trunk = { height: 9, radius: () => 0.15, axis: (/** @type {number} */ t) => ({ x: 0, y: t * 9, z: 0 }), way: () => way };
    const on = new TreeSurface(trunk, 1, 0, () => 0, 0);
    for (let i = 0; i < 400; i++) {
        on.move(0.02, 0);
        assert.equal(way.at(on.y, on.a), 0);
    }
    assert.ok(on.perched);
});
