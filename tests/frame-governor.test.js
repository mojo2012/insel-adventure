"use strict";
const test = require("node:test");
const assert = require("node:assert");
require("../assets/js/frame-governor.js");
const { FrameGovernor } = globalThis.InselAdventure;

/** Runs a machine whose frame time depends on scale and level; returns what was asked for. */
function run(governor, seconds, frameTime) {
  const asked = [];
  let level = 0;
  for (let t = 0; t < seconds;) {
    const dt = frameTime(governor.scale, level);
    t += dt;
    const change = governor.add(dt);
    if (change) asked.push(change);
    if (change === "level") level++;
  }
  return { asked, level };
}

test("a fast machine is left alone", () => {
  const g = new FrameGovernor(), r = run(g, 120, () => 1 / 60);
  assert.deepStrictEqual([r.asked, g.scale], [[], 1]);
});
test("too many pixels: fewer of them until it runs at 60, scenery untouched", () => {
  const g = new FrameGovernor(), r = run(g, 60, (s) => Math.max(1 / 60, 0.021 * s * s));
  assert.ok(g.scale < 1 && g.scale >= 0.8, "scale " + g.scale);
  assert.strictEqual(r.level, 0);
});
test("going back up becomes rarer when it was too early", () => {
  const g = new FrameGovernor(), r = run(g, 600, (s) => (s > 0.95 ? 0.021 : 1 / 60));
  assert.ok(r.asked.length < 16, "changes " + r.asked.length);
});
test("where pixels do not matter they are given back and the scenery gets simpler", () => {
  const g = new FrameGovernor(), r = run(g, 40, (s, level) => (level ? 1 / 60 : 0.028));
  assert.deepStrictEqual([r.level, g.scale], [1, 1]);
});
test("a screen with 30 frames per second keeps the good picture", () => {
  const g = new FrameGovernor(), r = run(g, 120, () => 1 / 30);
  assert.deepStrictEqual([r.level, g.scale], [0, 1]);
});
test("pauses do not count", () => {
  const g = new FrameGovernor();
  for (let i = 0; i < 50; i++) assert.strictEqual(g.add(3), null);
});
