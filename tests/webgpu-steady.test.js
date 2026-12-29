"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const WebGpuSteady = require("../assets/js/webgpu-steady.js");
const { Budget, kindOf } = WebGpuSteady;

test("the first pictures wait for every shader, later ones only for a few", () => {
    const budget = new Budget();
    for (let i = 1; i <= 3; i++) {
        budget.begin(i * 20, 0, 0); budget.spent = 500; assert.ok(budget.open);
    }
    budget.begin(80, 0, 0);
    assert.ok(budget.open, "one is always written");
    budget.spent = 7;
    assert.ok(!budget.open);
    budget.begin(1080, 0, 0); budget.spent = 50;
    assert.ok(budget.open, "slow pictures leave more time");
});
test("after a jump nothing may be missing, walking is no jump", () => {
    const budget = new Budget();
    for (let i = 1; i <= 9; i++) {
        budget.begin(i * 20, i, 0);
    }
    assert.ok(budget.running);
    budget.begin(200, 100, 0);
    assert.ok(!budget.running);
});
test("instanced meshes are told apart only by what their shader has to read", () => {
    const mesh = (more) => Object.assign({ userData: {}, instanceColor: null }, more);
    assert.equal(kindOf(mesh()), kindOf(mesh()));
    assert.equal(new Set([mesh(), mesh({ instanceColor: {} }), mesh({ userData: { pool: {} } })].map(kindOf)).size, 3);
});
test("reading a texture in another way does not send it again", () => {
    const known = new Map(), renderer = { _textures: { has: (t) => known.has(t), get: (t) => known.get(t) } };
    const there = { version: 3 }, fresh = { version: 1 };
    known.set(there, { initialized: true, version: 3 });
    WebGpuSteady.resample(renderer, there);
    assert.deepEqual([there.version, known.get(there).version, there.needsUpdate], [4, 4, undefined]);
    WebGpuSteady.resample(renderer, fresh);
    assert.equal(fresh.needsUpdate, true);
});
test("before the menu opens pictures are complete again", () => {
    const budget = new Budget();
    for (let i = 1; i <= 9; i++) {
        budget.begin(i * 20, 0, 0);
    }
    budget.restart(); budget.begin(200, 0, 0);
    assert.ok(!budget.running);
});
test("from the menu to the player is no jump, the next one is again", () => {
    const budget = new Budget();
    for (let i = 1; i <= 9; i++) {
        budget.begin(i * 20, 0, 0);
    }
    budget.prepared();
    budget.begin(200, 100, 0);
    assert.ok(budget.running);
    budget.begin(220, 300, 0);
    assert.ok(!budget.running);
});
test("one sample for every kind of shader, hidden or not", () => {
    const material = { uuid: "a", visible: true }, other = { uuid: "b", visible: true };
    const mesh = (more) => Object.assign({ isMesh: true, visible: false, userData: {}, material, geometry: { attributes: { position: {} } } }, more);
    const things = [mesh(), mesh(), mesh({ castShadow: true }), mesh({ material: other }), mesh({ geometry: { attributes: { position: {}, uv: {} } } }),
        mesh({ geometry: { attributes: {} } }), mesh({ material: { uuid: "c", visible: false } }), { isLight: true }];
    const root = { traverse: (f) => things.forEach(f) };
    assert.deepEqual(WebGpuSteady.samplesOf([root]), [things[0], things[2], things[3], things[4]]);
});
test("the page does not run ahead of the graphics card", async () => {
    const queue = new WebGpuSteady.Queue(2), ends = [];
    for (let i = 0; i < 2; i++) {
        assert.ok(!queue.full); queue.add(new Promise((yes, no) => ends.push(i ? no : yes)));
    }
    assert.ok(queue.full);
    ends[0](); await null; await null;
    assert.ok(!queue.full);
    ends[1](new Error("lost")); await null; await null;
    assert.equal(queue.waiting, 0);
});
