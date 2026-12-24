"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
require("../assets/js/terrain-model.js");
const { ClimbRules, SlopeSurface, TreeSurface } = require("../assets/js/climbing.js");
const { TowerRock, TowerSurface, VineRockField } = require("../assets/js/vine-rocks.js");

const rock = () => new TowerRock({ x: 100, z: -40, y: 5, r: 5, h: 12, seed: 3, vine: 0, spread: 0.45 });
const flat = () => 5;

test("bare rock is dangerous, more so when tired or in rain", () => {
  const fall = (rain, stamina, metres) => 1 - Math.pow(1 - ClimbRules.slipPerMetre(rain, stamina), metres);
  assert.ok(fall(0, 100, 10) > 0.5, "ten metres go wrong more often than not");
  assert.ok(fall(0, 100, 10) < 0.7);
  assert.ok(ClimbRules.slipPerMetre(1, 100) > 1.8 * ClimbRules.slipPerMetre(0, 100));
  assert.ok(ClimbRules.slipPerMetre(0, 5) > 2 * ClimbRules.slipPerMetre(0, 100));
  /* The risk belongs to the way, not to the number of frames. */
  let kept = 1;
  for (let i = 0; i < 100; i++) kept *= ClimbRules.slips(0.01, 0, 100, 1 - Math.pow(1 - ClimbRules.slipPerMetre(0, 100), 0.01) - 1e-9) ? 1 - ClimbRules.slipPerMetre(0, 100) * 0.01 : 0;
  assert.ok(Math.abs(kept - (1 - ClimbRules.slipPerMetre(0, 100))) < 0.01);
});

test("falls hurt with their height", () => {
  assert.equal(ClimbRules.fallDamage(1), 0);
  assert.ok(ClimbRules.fallDamage(5) > 15 && ClimbRules.fallDamage(5) < 35);
  assert.ok(ClimbRules.fallDamage(40) <= 95 && ClimbRules.fallDamage(40) > 90);
});

test("a rock is stacked blocks with overhangs, a broken top and firm walls", () => {
  const r = rock(), field = new VineRockField([r], flat);
  let overhangs = 0, rimMin = 1e9, rimMax = 0;
  for (let k = 0; k < 48; k++) {
    const a = k / 48 * Math.PI * 2;
    let last = r.radiusAt(a, -2);
    for (let y = -1.5; y <= r.h; y += 0.45) {
      const d = r.radiusAt(a, y);
      if (d > last + 0.05) overhangs++;
      assert.ok(Math.abs(d - last) < 0.75, "blocks step, they do not float");
      assert.ok(d > r.r * 0.3 && d < r.r * 1.45, "the tower keeps its girth");
      last = d;
    }
    rimMin = Math.min(rimMin, r.radiusAt(a, r.h));
    rimMax = Math.max(rimMax, r.radiusAt(a, r.h));
  }
  assert.ok(overhangs > 40, "blocks jut out over the ones below: " + overhangs);
  assert.ok(rimMax > r.r * 0.55, "the top is a broken plateau, not a cone point");
  assert.ok(rimMax - rimMin > 0.8, "the crest is uneven block by block");
  for (let k = 0; k < 24; k++) {
    const a = k / 24 * Math.PI * 2;
    const top = r.heightAt(r.x + Math.cos(a) * 1.5, r.z + Math.sin(a) * 1.5);
    assert.ok(Math.abs(top - 17) < 0.8);
    /* Walking into the wall from outside stops in front of it. */
    const out = field.resolve(r.x + Math.cos(a) * 4, r.z + Math.sin(a) * 4, 5, 0.42);
    assert.ok(Math.hypot(out.x - r.x, out.z - r.z) >= r.radiusAt(a, 0.9) + 0.41);
  }
  assert.equal(field.floorAt(r.x, r.z, 5), null, "nobody stands on it from below");
  assert.ok(field.floorAt(r.x, r.z, 17.5) > 16);
});

test("vines lead from the foot to the top and back", () => {
  const r = rock(), field = new VineRockField([r], flat);
  const x = r.x + r.radiusAt(0, 0.9) + 0.5, up = field.climbFrom(x, 5, r.z, -1, 0);
  assert.ok(up && up.safe && !up.down);
  assert.equal(field.climbFrom(x, 5, r.z, 1, 0), null, "looking away");
  let end = null, n = 0;
  while (!end && n++ < 1000) end = up.surface.move(0.05, 0);
  assert.equal(end, "top");
  const top = up.surface.exit("top");
  assert.ok(field.floorAt(top.x, top.z, top.y) !== null);
  const down = field.climbFrom(top.x, top.y, top.z, 1, 0);
  assert.ok(down && down.down);
  end = null; n = 0;
  while (!end && n++ < 1000) end = down.surface.move(-0.05, 0);
  assert.equal(end, "bottom");
  assert.equal(down.surface.exit("bottom").y, 5);
});

test("beside the vines the rock is bare", () => {
  const s = new TowerSurface(rock(), 0, 4, flat);
  assert.equal(s.at().safe, true);
  for (let i = 0; i < 60; i++) s.move(0, 0.1);
  assert.equal(s.at().safe, false);
});

test("a cliff of the terrain can be climbed from foot to edge", () => {
  const world = { ground: (x) => Math.min(20, Math.max(0, (x - 10) * 2.5)) };
  assert.equal(SlopeSurface.find(world, 0, 0, 1, 0), null, "level ground");
  assert.equal(SlopeSurface.find(world, 9.6, 0, -1, 0), null, "looking away");
  const s = SlopeSurface.find(world, 9.6, 0, 1, 0);
  assert.ok(s);
  let end = null, n = 0;
  while (!end && n++ < 2000) end = s.move(0.05, 0);
  assert.equal(end, "top");
  assert.ok(s.exit("top").y > 18.5);
  end = null; n = 0;
  while (!end && n++ < 2000) end = s.move(-0.05, 0);
  assert.equal(end, "bottom");
});

test("a trunk can be climbed up to the crown, around and down again", () => {
  const trunk = (height, r) => ({ height, radius: (t) => r * (1 - t * 0.5), axis: (t) => ({ x: 20 + t * 0.4, y: 4.9 + t * height, z: 7 }) });
  const s = new TreeSurface(trunk(9, 0.3), 21.5, 7, flat);
  assert.ok(s.climbable && s.at().safe && !s.perched);
  assert.equal(s.at().y, 5);
  for (let i = 0; i < 400; i++) assert.equal(s.move(0.05, 0), null);
  assert.ok(s.perched);
  assert.ok(Math.abs(s.at().y - (4.9 + 9 - 1.7)) < 1e-6, "hands at the end of the trunk");
  const before = s.at();
  for (let i = 0; i < 20; i++) s.move(0, 0.07);
  assert.ok(s.at().nx < 0 && before.nx > 0, "on the other side");
  let end = null, n = 0;
  while (!end && n++ < 1000) end = s.move(-0.05, 0);
  assert.equal(end, "bottom");
  assert.equal(s.exit().y, 5);
  assert.equal(new TreeSurface(trunk(2.2, 0.3), 21, 7, flat).climbable, false, "too low");
  assert.equal(new TreeSurface(trunk(6, 0.05), 21, 7, flat).climbable, false, "too thin");
});

test("the action key on a palm harvests or explains, but never slides down", () => {
  assert.equal(ClimbRules.treeAction(true, false, 3), "climb",
    "below the crown E only says to climb on");
  assert.equal(ClimbRules.treeAction(true, true, 3), "harvest");
  assert.equal(ClimbRules.treeAction(true, true, 1), "harvest");
  assert.equal(ClimbRules.treeAction(true, true, 0), "none",
    "no ripe nuts: report it and stay up");
  assert.equal(ClimbRules.treeAction(false, true, 0), "slide",
    "other trees keep their slide");
  const trunk = { height: 9, radius: () => 0.3, axis: (t) => ({ x: 20, y: 4.9 + t * 9, z: 7 }) };
  const s = new TreeSurface(trunk, 21.5, 7, flat);
  s.y = s.top - 0.86;
  assert.equal(s.atCrown, false);
  s.y = s.top - 0.85;
  assert.equal(s.atCrown, true, "hands reach the nuts below the perch");
  assert.equal(s.perched, false);
});
