"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { GameConfig } = require("../assets/js/core.js");
require("../assets/js/terrain-erosion.js");
require("../assets/js/terrain-places.js");
const { TerrainModel } = require("../assets/js/terrain-model.js");
const { RockArchField, plan } = require("../assets/js/rock-arches.js");

const fields = {};
function island(size) {
  if (fields[size]) return fields[size];
  const config = new GameConfig(size), terrain = new TerrainModel(config), ground = (x, z) => terrain.groundHeightAt(x, z);
  const arches = plan({ peaks: terrain.peaks, trails: terrain.trails, ground, slope: (x, z) => terrain.slopeAt(x, z), least: config.height(24), count: 6, free: () => true });
  return fields[size] = { terrain, ground, arches, field: new RockArchField(arches, ground) };
}
/** Walk through along the middle; returns how far the walker was pushed aside. */
function walk(field, ground, a, from, to) {
  let u = 0, most = 0, x = a.x - a.s * from, z = a.z + a.c * from;
  for (let v = from; v <= to; v += 0.18) {
    const at = field.resolve(x - a.s * 0.18, z + a.c * 0.18, ground(x, z), 0.42, 1.7);
    x = at.x; z = at.z;
    u = (x - a.x) * a.c + (z - a.z) * a.s; most = Math.max(most, Math.abs(u));
  }
  return { most, v: (z - a.z) * a.c - (x - a.x) * a.s };
}

test("several arches stand in the mountains, far from each other", () => {
  const { arches, terrain } = island("normal");
  assert.ok(arches.length >= 4, "found " + arches.length);
  arches.forEach((a, i) => {
    assert.ok(terrain.peaks.some((p) => Math.hypot(p.x - a.x, p.z - a.z) < p.s));
    let rock = 0;
    for (let k = 0; k < 60; k++) if (terrain.slopeAt(a.x + Math.cos(k) * (8 + k * 0.4), a.z + Math.sin(k) * (8 + k * 0.4)) > 0.9) rock++;
    assert.ok(rock >= 14, "among cliffs, not in a meadow: " + rock);
    arches.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 250));
  });
});

test("one can walk through every arch, but not through its feet", () => {
  const { arches, ground, field } = island("normal");
  for (const a of arches) {
    const through = walk(field, ground, a, -9, 9);
    assert.ok(through.v > 8.5 && through.most < 1.5, a.seed + ": " + JSON.stringify(through));
    for (const side of [-1, 1]) {
      const x = a.x + a.c * a.half * side, z = a.z + a.s * a.half * side;
      assert.ok(field.near(x, z, 0), "rock at the foot");
      const out = field.resolve(x + a.c * 0.9 * side * -1, z + a.s * 0.9 * side * -1, ground(x, z), 0.42, 1.7);
      assert.ok(Math.hypot(out.x - x, out.z - z) > 0.9);
    }
    assert.equal(field.near(a.x, a.z, 0.5), false, "the way is free");
    assert.equal(field.floorAt(a.x, a.z, ground(a.x, a.z)), null, "nobody below is lifted onto the bow");
    const top = a.heightAt(a.x, a.z);
    assert.ok(top > ground(a.x, a.z) + 6);
    assert.ok(Math.abs(field.floorAt(a.x, a.z, top + 0.1) - top) < 0.05, "but one can stand on top");
  }
});

test("the camera sees through the opening and not through the rock", () => {
  const { arches, ground, field } = island("normal"), a = arches[0], y = ground(a.x, a.z) + 1.6;
  assert.equal(field.sight(a.x, y, a.z, -a.s, 0, a.c, 6), 6);
  assert.ok(field.sight(a.x, y, a.z, 0, 1, 0, 20) < 12);
  assert.ok(field.sight(a.x, y, a.z, a.c, 0, a.s, 12) < 8);
});

test("an arch makes way for something built earlier", () => {
  const { arches, ground } = island("normal"), field = new RockArchField(arches.slice(), ground), a = arches[1];
  field.giveWay([{ x: a.x, z: a.z }], 1);
  assert.equal(field.arches.length, arches.length - 1);
});
