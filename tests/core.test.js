"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { GameConfig, GameState, TimeSystem, SurvivalSystem } = require("../assets/js/core.js");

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

test("there is one island, the largest, whatever the address says", () => {
  const island = new GameConfig(GameConfig.ISLAND);
  assert.equal(island.islandSize, "huge");
  assert.ok(Object.values(GameConfig.PRESETS).every((p) => p.scale <= island.scale));
  const fs = require("node:fs"), path = require("node:path"), root = path.join(__dirname, "..");
  assert.match(fs.readFileSync(path.join(root, "assets/js/game-app.js"), "utf8"), /new IA\.GameConfig\(IA\.GameConfig\.ISLAND\)/);
  assert.doesNotMatch(fs.readFileSync(path.join(root, "index.html"), "utf8"), /islandSize/i);
});
