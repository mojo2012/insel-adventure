"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const Tracks = require("../assets/js/tracks.js");

const DRY = { mud: 0, mire: 0, bog: 0, gravel: 0 };

test("only snow and wet ground take a print", () => {
  assert.equal(Tracks.groundFor(0, DRY), null);
  assert.equal(Tracks.groundFor(0, { ...DRY, gravel: 1 }), null);
  assert.equal(Tracks.groundFor(1, DRY).ground, "snow");
  assert.equal(Tracks.groundFor(0, { ...DRY, mud: 0.8, bog: 0.1 }).ground, "mud");
  assert.equal(Tracks.groundFor(0, { ...DRY, mud: 0.2, bog: 0.7 }).ground, "bog");
  assert.equal(Tracks.snowShare([0.95, 0.96, 0.96], 10), 0, "pale sand at the sea is no snow");
  assert.equal(Tracks.snowShare([0.95, 0.96, 0.96], 190), 1);
});

test("prints last a few minutes, longest in snow", () => {
  for (const ground of Object.values(Tracks.GROUNDS)) assert.ok(ground.life >= 120 && ground.life <= 600);
  assert.ok(Tracks.GROUNDS.snow.life > Tracks.GROUNDS.bog.life);
});

test("each stride sets down the left and the right foot once, at any frame rate", () => {
  for (const frames of [7, 24, 61]) {
    const walker = new Tracks.Walker(), steps = [];
    for (let i = 0; i <= frames * 4; i++) steps.push(...walker.step({ phase: (i / frames) % 1, walking: true, grounded: true }));
    assert.equal(steps.join(""), "LRLRLRLR", frames + " pictures a stride");
  }
});

test("standing and flying leave nothing, landing leaves both feet", () => {
  const walker = new Tracks.Walker(), still = { phase: 0.3, walking: true, grounded: true };
  walker.step(still);
  assert.deepEqual(walker.step(still), []);
  assert.deepEqual(walker.step({ phase: 0.3, walking: false, grounded: false }), []);
  assert.deepEqual(walker.step(still), ["L", "R"]);
  assert.deepEqual(walker.step(still), []);
});
