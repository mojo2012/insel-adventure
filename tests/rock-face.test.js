"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const RockFace = require("../assets/js/rock-face.js");

/* Blocks as [from x, bottom, top]: the rock begins at that x and goes on to x = 20; ground at 0. */
const world = blocks => ({
  rocky: () => true,
  column: x => [0].concat(...blocks.filter(b => x >= b[0] && x < 20).map(b => [b[1], b[2]]))
});
const start = blocks => RockFace.find(world(blocks), 9.5, 0, 0, 1, 0, 1.2);

/** Climbs up and checks every small step. */
function climb(face, blocks, metres) {
  const w = world(blocks);
  for (let gone = 0; gone < metres; gone += 0.03) {
    const x = face.x, y = face.y, end = face.move(0.03, 0);
    assert.ok(face.y - y <= 0.0301, "leapt up at " + y);
    assert.ok(Math.abs(face.x - x) < 0.06, "leapt sideways at " + y);
    if (end) return end;
    let near = Infinity;
    for (const h of [0.1, 0.5, 0.9, 1.3, 1.7]) for (const b of blocks) if (face.y + h > b[1] && face.y + h < b[2]) near = Math.min(near, b[0] - face.x - h * face.tan);
    assert.ok(near < 0.8, "hangs in the air at " + face.y);
    assert.ok(w.column(face.x)[0] === 0);
  }
  return null;
}

test("a wall that steps back is climbed close to the rock, without a leap", () => {
  const blocks = [[10, -1, 2.5], [10.3, 2, 5], [10.6, 4.5, 8]], face = start(blocks);
  assert.ok(face);
  assert.equal(climb(face, blocks, 40), "top");
  const top = face.exit("top");
  assert.equal(top.y, 8);
  assert.ok(top.x > 10.6);
});

test("a small overhang is climbed around", () => {
  const blocks = [[10, -1, 3.5], [9.6, 3.5, 7]], face = start(blocks);
  assert.equal(climb(face, blocks, 40), "top");
  assert.equal(face.exit("top").y, 7);
});

test("a wide roof stops the climber", () => {
  const blocks = [[10, -1, 5], [7, 5, 9]], face = start(blocks);
  assert.equal(climb(face, blocks, 20), null);
  assert.ok(face.blocked);
  assert.ok(face.y < 4);
});

test("climbing down ends at the foot", () => {
  const blocks = [[10, -1, 8]], face = start(blocks);
  climb(face, blocks, 3);
  let end = null;
  for (let i = 0; i < 300 && !end; i++) end = face.move(-0.03, 0);
  assert.equal(end, "bottom");
  assert.equal(face.exit(end).y, 0);
});

test("nothing to climb: no rock, or a block one simply steps over", () => {
  assert.equal(start([]), null);
  assert.equal(start([[10, -1, 1]]), null);
});
