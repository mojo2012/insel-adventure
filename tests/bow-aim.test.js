"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const BowAim = require("../assets/js/bow-aim.js");
const IA = require("../assets/js/core.js");

test("the marker direction is the camera view direction", () => {
  // yaw 0 looks towards -z, level.
  assert.deepEqual(BowAim.direction(0, 0), { x: 0, y: 0, z: -1 });
  // Positive pitch looks down (camera convention), negative up.
  assert.ok(BowAim.direction(0, 0.5).y < 0);
  assert.ok(BowAim.direction(0, -0.5).y > 0);
  for (const [yaw, pitch] of [[1.2, 0.3], [-2.4, -0.9], [3.1, 1.2]]) {
    const d = BowAim.direction(yaw, pitch);
    assert.ok(Math.abs(Math.hypot(d.x, d.y, d.z) - 1) < 1e-9);
    assert.ok(Math.abs(d.x + Math.sin(yaw) * Math.cos(pitch)) < 1e-9);
    assert.ok(Math.abs(d.z + Math.cos(yaw) * Math.cos(pitch)) < 1e-9);
  }
});

test("holding draws power up to full, a tap stays weak", () => {
  assert.equal(BowAim.powerAt(0), BowAim.MIN_POWER);
  assert.equal(BowAim.powerAt(BowAim.DRAW_TIME), 1);
  assert.equal(BowAim.powerAt(99), 1);
  assert.ok(BowAim.powerAt(0.2) > BowAim.powerAt(0.05));
  assert.ok(BowAim.speedAt(1) > BowAim.speedAt(BowAim.MIN_POWER));
  const v = BowAim.velocity(0, 0, 1);
  assert.ok(Math.abs(Math.hypot(v.x, v.y, v.z) - BowAim.FULL_SPEED) < 1e-9);
  assert.equal(v.z, -BowAim.FULL_SPEED);
});

test("a full-draw arrow drops with gravity and must be aimed above", () => {
  // Simulate the game's own projectile step: level shot, 20 m out.
  const v0 = BowAim.velocity(Math.PI, 0, 1);
  const p = { x: 0, y: 1.6, z: 0, vx: v0.x, vy: v0.y, vz: v0.z };
  // yaw PI faces +z.
  let guard = 0;
  while (p.z < 20 && guard++ < 10000) IA.HuntingRules.stepProjectile(p, 1 / 240);
  const dropped = 1.6 - p.y;
  assert.ok(dropped > 1.2 && dropped < 1.9, "drop " + dropped);
  assert.ok(Math.abs(dropped - BowAim.dropAt(BowAim.FULL_SPEED, 20)) < 0.1);
  // Aiming slightly up compensates and lands near eye height again.
  const v1 = BowAim.velocity(Math.PI, -0.075, 1);
  const q = { x: 0, y: 1.6, z: 0, vx: v1.x, vy: v1.y, vz: v1.z };
  guard = 0;
  while (q.z < 20 && guard++ < 10000) IA.HuntingRules.stepProjectile(q, 1 / 240);
  assert.ok(Math.abs(q.y - 1.6) < 0.35, "compensated height " + q.y);
  // A weak tap drops far more over the same distance.
  assert.ok(BowAim.dropAt(BowAim.speedAt(BowAim.MIN_POWER), 20) >
    BowAim.dropAt(BowAim.FULL_SPEED, 20) * 2);
});

test("draw lifecycle: hold costs stamina, release fires, cancel is free", () => {
  const draw = new BowAim.Draw();
  assert.equal(draw.release(), null);
  assert.equal(draw.cancel(), false);
  assert.equal(draw.step(1), 0);
  assert.equal(draw.start(), true);
  assert.equal(draw.start(), false);
  const cost = draw.step(BowAim.DRAW_TIME);
  assert.ok(cost > 0);
  assert.equal(draw.full, true);
  assert.equal(draw.power, 1);
  const shot = draw.release();
  assert.equal(shot.power, 1);
  assert.equal(shot.speed, BowAim.FULL_SPEED);
  assert.equal(draw.drawing, false);
  // Cancel: no shot, back to idle.
  draw.start();
  draw.step(0.4);
  assert.equal(draw.cancel(), true);
  assert.equal(draw.drawing, false);
  assert.equal(draw.power, 0);
});

test("a long full hold sways, a fresh draw is steady", () => {
  const draw = new BowAim.Draw();
  draw.start();
  draw.step(BowAim.DRAW_TIME);
  assert.equal(draw.sway(), 0);
  draw.step(BowAim.SWAY_AFTER + 1);
  assert.ok(draw.sway() > 0);
  draw.step(60);
  assert.ok(draw.sway() <= 0.012);
});

test("spear wind-up speed grows with the hold, below the bow", () => {
  assert.equal(BowAim.speedFor("spear", 1), BowAim.SPEAR_FULL_SPEED);
  assert.ok(BowAim.speedFor("spear", BowAim.MIN_POWER) > BowAim.SPEAR_MIN_SPEED);
  assert.ok(BowAim.speedFor("spear", 1) < BowAim.speedFor("bow", 1));
  assert.equal(BowAim.speedFor("bow", 1), BowAim.FULL_SPEED);
});

test("the white line ends where the projectile lands", () => {
  // Level full-draw shot from shoulder height over flat ground.
  const from = { x: 0, y: 1.6, z: 0 };
  const vel = BowAim.velocity(Math.PI, 0, 1); // faces +z
  const path = BowAim.trajectory(from, vel, (p) => (p.y <= 0.05 ? "ground" : null));
  assert.equal(path.hit, "ground");
  assert.ok(path.points.length > 10);
  assert.ok(path.impact.y <= 0.05 && path.impact.z > 15);
  // The same flight through the game's projectile step lands there too.
  const p = { x: from.x, y: from.y, z: from.z, vx: vel.x, vy: vel.y, vz: vel.z };
  let guard = 0;
  while (p.y > 0.05 && guard++ < 10000) IA.HuntingRules.stepProjectile(p, 1 / 240);
  assert.ok(Math.abs(p.z - path.impact.z) < 0.2, p.z + " vs " + path.impact.z);
  // More power flies farther and flatter; aiming up carries farther.
  const weak = BowAim.trajectory(from,
    { x: 0, y: 0, z: BowAim.speedFor("spear", BowAim.MIN_POWER) },
    (q) => (q.y <= 0.05 ? "ground" : null));
  const strong = BowAim.trajectory(from,
    { x: 0, y: 0, z: BowAim.speedFor("spear", 1) },
    (q) => (q.y <= 0.05 ? "ground" : null));
  assert.ok(strong.impact.z > weak.impact.z);
  const lobbed = BowAim.trajectory(from, BowAim.velocity(Math.PI, -0.35, 1),
    (q) => (q.y <= 0.05 ? "ground" : null));
  assert.ok(lobbed.impact.z > path.impact.z);
  // A wall stops the line at the wall, not behind it.
  const walled = BowAim.trajectory(from, vel, (q) => (q.z >= 8 ? "solid" : null));
  assert.equal(walled.hit, "solid");
  assert.ok(walled.impact.z >= 8 && walled.impact.z < 8.3);
});

test("aiming never takes the camera into the figure's eyes", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  for (const file of ["assets/js/player-view.js", "assets/js/hunting-actions.js",
      "assets/js/player-input.js", "assets/js/aim-view.js"]) {
    assert.ok(!read(file).includes("bowAim.share"), file + " still blends to first person");
  }
  assert.ok(!read("assets/js/hunting-actions.js").includes("buildBowView"));
  // The white line and its impact ring are drawn while aiming.
  const hunting = read("assets/js/hunting-actions.js");
  assert.ok(hunting.includes("trajLine") && hunting.includes("impactMark"));
  assert.ok(hunting.includes("startSpearAim") && hunting.includes("thrustSpear"));
});
