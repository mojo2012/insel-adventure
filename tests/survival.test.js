"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { SurvivalSystem } = require("../assets/js/core.js");

test("a full player walks for three quarters of an hour before food or water run out", () => {
  const s = { health: 100, hunger: 100, thirst: 100, stamina: 100, hour: 12, speedNow: 5, grounded: true, announced: {} };
  for (let i = 0; i < 2700; i++) {
    SurvivalSystem.tick(s, 1, { sheltered: true });
    s.hunger -= 0.024 * SurvivalSystem.NEED;   // walking, as in game-app.js
  }
  assert.ok(s.hunger > 10 && s.thirst > 0, s.hunger + " " + s.thirst);
  assert.ok(s.hunger < 60 && s.thirst < 60, "both still matter");
  assert.equal(s.health, 100);
});

test("all effort of the game goes through one place", () => {
  const app = fs.readFileSync(path.join(__dirname, "../assets/js/game-app.js"), "utf8");
  assert.equal((app.match(/S\.stamina - /g) || []).length, 1);
  assert.equal((app.match(/S\.hunger - /g) || []).length, 1);
});
