"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { SurvivalSystem, HeatRules } = require("../assets/js/core.js");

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

test("hungry or thirsty every effort takes twice the stamina, but not four times", () => {
    const { below, times } = /** @type {any} */ (globalThis).InselAdventure.GameData.needs.weak;
    const strain = (/** @type {number} */ hunger, /** @type {number} */ thirst) => SurvivalSystem.strain({ hunger, thirst }, 10);
    assert.equal(times, 2);
    assert.equal(strain(below, below), 10 * SurvivalSystem.EFFORT);
    assert.equal(strain(below - 1, 100), 2 * strain(100, 100));
    assert.equal(strain(100, below - 1), 2 * strain(100, 100));
    assert.equal(strain(0, 0), 2 * strain(100, 100));
});

test("running asks for stamina alone", () => {
    const moves = require("node:fs").readFileSync(__dirname + "/../assets/js/player-movement.js", "utf8");
    assert.doesNotMatch(moves, /S\.(thirst|hunger)/);
});

test("all effort of the game goes through one place", () => {
    const app = require("./app-source.js").appSource;
    assert.equal((app.match(/S\.stamina - /g) || []).length, 1);
    assert.equal((app.match(/S\.hunger - /g) || []).length, 1);
});

test("by the lava at night there is a pleasant band: neither cold nor heat damage", () => {
    // A cold night: day 3 is spring before the warm spell, hour 0 is night.
    const at = (/** @type {number} */ heat) => {
    /** @type {any} */
        const s = { health: 80, hunger: 90, thirst: 90, stamina: 50, hour: 0, day: 3, speedNow: 0, grounded: true, announced: {} };
        SurvivalSystem.tick(s, 10, { heat });
        return s;
    };
    const away = at(0);
    assert.equal(away.cold, true, "away from the lava the night is cold");
    assert.ok(away.health < 80, "and it hurts: " + away.health);
    for (const heat of [0.06, 0.2, 0.405]) {
        const pleasant = at(heat);
        assert.equal(pleasant.cold, false, "heat " + heat + " warms against the cold");
        assert.ok(pleasant.health >= 80, "heat " + heat + " does not hurt: " + pleasant.health);
        assert.equal(HeatRules.damage(heat), 0);
    }
    const close = at(0.6);
    assert.equal(close.cold, false);
    assert.ok(close.health < 80, "too close hurts again: " + close.health);
    assert.equal(HeatRules.warms(0.05), false, "a trace of heat does not warm yet");
});

test("lava heat hurts by proximity, and touching lava is death", () => {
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

    // The left and right edges glow like the cold one, and a toast names the lava.
    const html = require("./page-source.js").html;
    const app = require("./app-source.js").appSource;
    assert.match(html, /id="heatVin" class="edgeGlow"/);
    assert.match(html, /#heatVin \{ --glow: 255 92 20;/);
    assert.match(html, /\.edgeGlow \{[^}]*linear-gradient\(to right/);
    assert.match(html, /\.edgeGlow \{[^}]*linear-gradient\(to left/);
    assert.doesNotMatch(html, /\.edgeGlow \{[^}]*linear-gradient\(to (top|bottom)/);
    assert.match(app, /glow\("heatVin", S\.heat/);
    // The glow pulses like a heartbeat, driven in the game loop:
    // a double beat with a pause, scaling the level, so an off
    // glow stays off. No CSS animation: a variable inside
    // keyframes did not pulse on every browser.
    assert.doesNotMatch(html, /edgeHeartbeat/);
    assert.match(app, /function heartbeat\(/);
    assert.match(app, /pulseSeconds/);
    assert.match(app, /style\.opacity = String\(shown\[id\] \* pulse\)/);
    assert.match(app, /survivalFlags\.heat\) \{\s*toast\("Die Lava glüht!/);
    assert.match(app, /if \(S\.lavaTouch\) \{\s*return "Die Lava hat dich erwischt/);
});

test("undying (debug mode) hurts but never reaches zero, not even in lava", () => {
    const base = { health: 5, hunger: 0, thirst: 0, stamina: 50, hour: 0, day: 3, speedNow: 0, grounded: true, announced: {} };
    const hurt = { ...base, announced: {} };
    SurvivalSystem.tick(hurt, 1000, { heat: 1, undying: true });
    assert.equal(hurt.health, 1);
    const lava = { ...base, announced: {} };
    const flags = SurvivalSystem.tick(lava, 1, { lavaTouch: true, undying: true });
    assert.equal(lava.health, 1);
    assert.equal(flags.lavaDeath, undefined);
    const mortal = { ...base, announced: {} };
    SurvivalSystem.tick(mortal, 1000, { heat: 1 });
    assert.ok(mortal.health <= 0, "without debug one still dies: " + mortal.health);
});
