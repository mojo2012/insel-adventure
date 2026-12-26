"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const WebGpuSteady = require("../assets/js/webgpu-steady.js");
const { Budget, kindOf } = WebGpuSteady;

test("the first pictures wait for every shader, later ones only for a few", () => {
  const budget = new Budget();
  for (let i = 1; i <= 3; i++) { budget.begin(i * 20, 0, 0); budget.spent = 500; assert.ok(budget.open); }
  budget.begin(80, 0, 0);
  assert.ok(budget.open, "one is always written");
  budget.spent = 7;
  assert.ok(!budget.open);
  budget.begin(1080, 0, 0); budget.spent = 50;
  assert.ok(budget.open, "slow pictures leave more time");
});
test("after a jump nothing may be missing, walking is no jump", () => {
  const budget = new Budget();
  for (let i = 1; i <= 9; i++) budget.begin(i * 20, i, 0);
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
  for (let i = 1; i <= 9; i++) budget.begin(i * 20, 0, 0);
  budget.restart(); budget.begin(200, 0, 0);
  assert.ok(!budget.running);
});
