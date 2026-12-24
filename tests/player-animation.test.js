"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const { ACTIONS, gait, footPath, reachFor } = require("../assets/js/player-animation.js");

test("feet stay in place on the ground at every speed", () => {
  for (const speed of [0.8, 1.6, 2.6, 3.5, 6, 9.2]) {
    const g = gait(speed), dt = 0.002;
    for (let p = 0; p < g.duty - dt; p += dt) {
      const moved = footPath(g, p).z - footPath(g, p + dt).z;
      assert.ok(Math.abs(moved - dt * g.stride) < 1e-9, "slides at " + speed);
    }
  }
});

test("a foot path has no jumps and never goes below the ground", () => {
  for (const speed of [1, 2.8, 6, 9.2]) {
    const g = gait(speed);
    for (let p = 0; p < 1; p += 0.004) {
      const a = footPath(g, p), b = footPath(g, p + 0.004);
      assert.ok(a.y >= 0);
      assert.ok(Math.hypot(a.z - b.z, a.y - b.y) < 0.08, speed + " m/s at " + p);
    }
  }
});

test("running has a flight phase, walking has not", () => {
  assert.ok(gait(1.4).duty > 0.5);
  assert.ok(gait(6).duty < 0.4);
});

test("work movements take a realistic time and hit before they can be left", () => {
  for (const [name, a] of Object.entries(ACTIONS)) {
    assert.ok(a.duration >= 1.2, name);
    assert.ok(a.impact < a.duration, name);
    if (!a.upper && name !== "build") assert.ok(a.free > a.impact, name);
  }
  assert.ok(reachFor("chop", 0.25).distance > 0.8 && reachFor("chop", 0.25).distance < 1.5);
});

test("every tool on the belt has a place in the fist", () => {
  const source = require("node:fs").readFileSync(require("node:path").join(__dirname, "../assets/js/player-animation.js"), "utf8");
  const fist = source.match(/var FIST = \{([\s\S]*?)\};/)[1];
  const { Catalogs } = require("../assets/js/core.js");
  for (const tool of Catalogs.toolOrder) assert.ok(fist.includes(tool + ":"), tool);
});
