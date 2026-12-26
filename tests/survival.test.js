"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { SurvivalSystem } = require("../assets/js/core.js");

test("a full player walks for three quarters of an hour before food or water run out", () => {
  const s = { health: 100, hunger: 100, thirst: 100, stamina: 100, hour: 12, speedNow: 5, grounded: true, announced: {} };
  for (let i = 0; i < 2700; i++) {
    SurvivalSystem.tick(s, 1, { sheltered: true });
    s.hunger -= 0.024 * SurvivalSystem.NEED;   // walking, as in player-movement.js
  }
  assert.ok(s.hunger > 10 && s.thirst > 0, s.hunger + " " + s.thirst);
  assert.ok(s.hunger < 60 && s.thirst < 60, "both still matter");
  assert.equal(s.health, 100);
});

test("all effort of the game goes through one place", () => {
  const app = require("./app-source.js").appSource;
  assert.equal((app.match(/S\.stamina - /g) || []).length, 1);
  assert.equal((app.match(/S\.hunger - /g) || []).length, 1);
});

test("lava heat hurts by proximity, and touching lava is death", () => {
  const { HeatRules } = require("../assets/js/core.js");
  assert.equal(HeatRules.fromDistance(0, 12), 1);
  assert.equal(HeatRules.fromDistance(6, 12), 0.5);
  assert.equal(HeatRules.fromDistance(12, 12), 0);
  assert.equal(HeatRules.fromDistance(30, 12), 0);
  assert.ok(HeatRules.damage(1) > HeatRules.damage(0.5) * 3, "closer hurts much more");

  const near = { health: 80, hunger: 90, thirst: 90, stamina: 50, hour: 12, day: 20, speedNow: 0, grounded: true, announced: {} };
  const flags = SurvivalSystem.tick(near, 10, { heat: 1 });
  assert.equal(near.heat, 1);
  assert.ok(near.health < 80 - 20, "ten seconds at the edge: " + near.health);
  assert.equal(flags.heat, true, "warned once");
  const far = { health: 80, hunger: 90, thirst: 90, stamina: 50, hour: 12, day: 20, speedNow: 0, grounded: true, announced: {} };
  SurvivalSystem.tick(far, 10, { heat: 0.25 });
  assert.ok(far.health > near.health + 15, "a few steps back help a lot: " + far.health);
  const safe = { health: 80, hunger: 90, thirst: 90, stamina: 50, hour: 12, day: 20, speedNow: 0, grounded: true, announced: {} };
  SurvivalSystem.tick(safe, 10, {});
  assert.equal(safe.heat, 0);
  assert.ok(safe.health >= 80, "no lava, no heat damage");

  const touched = { health: 100, hunger: 90, thirst: 90, stamina: 50, hour: 12, day: 20, speedNow: 0, grounded: true, announced: {} };
  const death = SurvivalSystem.tick(touched, 0.1, { lavaTouch: true });
  assert.equal(touched.health, 0, "touching lava kills at once");
  assert.equal(touched.lavaTouch, true);
  assert.equal(death.lavaDeath, true);

  // The frame glows like the cold one, and the warning names the lava.
  const fs = require("node:fs"), path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const app = require("./app-source.js").appSource;
  assert.match(html, /id="heatVin"/);
  assert.match(html, /#heatVin \{[^}]*rgba\(255,92,20/);
  assert.match(app, /\$\("heatVin"\)\.style\.opacity = S\.heat/);
  assert.match(app, /S\.heat > 0\.45 \? "Die Lava glüht!/);
  assert.match(app, /if \(S\.lavaTouch\) return "Die Lava hat dich erwischt/);
});
