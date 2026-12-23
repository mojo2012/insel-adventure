"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { GameState, TimeSystem, SurvivalSystem } = require("../assets/js/core.js");

function state(values) {
  return Object.assign(GameState.create({ x: 0, z: 0 }, 0), values);
}

test("sleeping before midnight advances to the next day", () => {
  const s = state({ day: 2, hour: 22, wasNight: true });
  TimeSystem.skipToMorning(s, 6.8);
  assert.deepStrictEqual([s.day, s.hour, s.wasNight], [3, 6.8, false]);
});

test("sleeping after midnight stays on the same day", () => {
  const s = state({ day: 3, hour: 2, wasNight: true });
  TimeSystem.skipToMorning(s, 6.8);
  assert.deepStrictEqual([s.day, s.hour, s.wasNight], [3, 6.8, false]);
});

test("a well-fed dead player does not regenerate", () => {
  const s = state({ hour: 12, health: 0, hunger: 90, thirst: 90 });
  SurvivalSystem.tick(s, 0.05, {});
  assert.strictEqual(s.health, 0);
});

test("a well-fed living player regenerates", () => {
  const s = state({ hour: 12, health: 50, hunger: 90, thirst: 90 });
  SurvivalSystem.tick(s, 0.05, {});
  assert.ok(s.health > 50);
});
