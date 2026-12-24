"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { Trenches } = require("../assets/js/trenches.js");

/* 32 x 32 cells of 6.4 m; a river of level 5 runs along x < 0 with its banks at 5.5. */
function meadow(height, water) {
  const segments = 32, size = segments * 6.4, heights = new Float32Array(33 * 33);
  for (let i = 0; i < heights.length; i++) heights[i] = height(-size / 2 + (i % 33) * 6.4, -size / 2 + Math.floor(i / 33) * 6.4);
  return new Trenches({ heights, segments, size, water: water || ((x) => x < 0 ? 5 : null) });
}
function trench(t, from, to, strokes = 2) {
  for (let x = from; x <= to; x += 0.6) for (let k = 0; k < strokes; k++) t.dig(x, 3);
}
function run(t, seconds) { let n = 0; while (t.moving && n < seconds * 20) { t.flow(0.05); n++; } return n / 20; }

test("nothing dug, nothing changed", () => {
  const t = meadow(() => 5.5);
  assert.equal(t.depthAt(3, 3), 0);
  assert.equal(t.levelAt(3, 3), null);
  assert.equal(t.near(3, 3, 5), false);
});

test("a stroke lowers the ground and leaves its cells closed at the rim", () => {
  const t = meadow(() => 5.5), changed = t.dig(20, 3);
  assert.ok(changed.size > 0);
  assert.ok(Math.abs(t.depthAt(20, 3) - 0.75) < 0.05);
  assert.equal(t.depthAt(22, 3), 0);
  for (let k = 0; k < 9; k++) t.dig(20, 3);
  assert.ok(Math.abs(t.depthAt(20, 3) - Trenches.MAX_DEPTH) < 0.03);
  assert.equal(t.dig(20, 3).size, 0, "deepest already");
  /* Every small point deeper than nothing lies in an open cell on all its sides. */
  t.dug.forEach((p) => [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([dx, dz]) =>
    assert.ok(t.open.has(t.cellOf(p.gx - dx, p.gz - dz)))));
});

test("a trench never reaches below the sea", () => {
  const t = meadow(() => 0.6, () => null);
  for (let k = 0; k < 6; k++) t.dig(20, 3);
  assert.ok(0.6 - t.depthAt(20, 3) > 0);
});

test("water runs in from the river, bit by bit, and stands below the bank", () => {
  const t = meadow(() => 5.5);
  trench(t, 0, 24);
  t.flow(0.05);
  assert.equal(t.levelAt(20, 3), null, "not there yet");
  const seconds = run(t, 200);
  assert.ok(seconds > 8 && seconds < 90, "took " + seconds);
  assert.ok(Math.abs(t.levelAt(20, 3) - 5) < 0.01);
  assert.equal(t.levelAt(40, 3), null);
});

test("a trench without a river stays dry, and so does one that is too shallow", () => {
  const far = meadow(() => 5.5);
  trench(far, 10, 24);
  run(far, 60);
  assert.equal(far.levelAt(20, 3), null);
  const shallow = meadow(() => 7);
  trench(shallow, 0, 24);
  run(shallow, 60);
  assert.equal(shallow.levelAt(20, 3), null);
});

test("downhill the water follows the land instead of standing above it", () => {
  const t = meadow((x) => x > 8 ? 5.5 - (x - 8) * 0.1 : 5.5);
  trench(t, 0, 40);
  t.settle();
  for (let x = 1; x < 40; x += 1) {
    const level = t.levelAt(x, 3), ground = x > 8 ? 5.5 - (x - 8) * 0.1 : 5.5;
    assert.ok(level !== null, "wet at " + x);
    assert.ok(level < ground + 0.05, "at " + x + ": " + level + " above " + ground);
  }
});

test("a dam cuts the water off, and the rest drains away", () => {
  const t = meadow(() => 5.5);
  trench(t, 0, 24);
  t.settle();
  for (let k = 0; k < 5; k++) for (let z = 2; z <= 4; z += 0.5) t.fill(6, z);
  assert.equal(t.depthAt(6, 3), 0);
  run(t, 60);
  assert.equal(t.levelAt(20, 3), null);
  assert.ok(t.levelAt(2, 3) !== null);
});

test("saving and loading keeps the shape; the newer state of a cell wins", () => {
  const t = meadow(() => 5.5);
  trench(t, 0, 10);
  const list = JSON.parse(JSON.stringify(t.serialize())), b = meadow(() => 5.5);
  assert.ok(b.restore(list).size > 0);
  for (let x = 0; x < 12; x += 0.7) assert.equal(b.depthAt(x, 3), t.depthAt(x, 3));
  assert.equal(b.restore(list).size, 0, "the same again changes nothing");
  for (let k = 0; k < 5; k++) b.fill(6, 3);
  t.restore(b.serialize());
  assert.equal(t.depthAt(6, 3), 0);
  b.restore(list);
  assert.equal(b.depthAt(6, 3), 0, "old news does not dig it up again");
});

test("water comes to rest at levels that do not fit a small float", () => {
  const t = meadow(() => 12.8001, (x) => x < 0 ? 12.3000001907 : null);
  trench(t, 0, 12);
  run(t, 120);
  assert.equal(t.moving, false);
});

test("broken saves are ignored", () => {
  const t = meadow(() => 5.5);
  for (const bad of [null, 7, "x", [null, [1], [-1, 1, ""], [1.5, 1, ""], [5, 1, "%%"], [5, 1, "AAAA"], [1e9, 1, ""]]]) t.restore(bad);
  assert.equal(t.size, 0);
});
