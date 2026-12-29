"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { GameState, TimeSystem, SleepRules, SurvivalSystem } = require("../assets/js/core.js");
const state = (values) =>
    Object.assign(GameState.create({ x: 0, z: 0 }, 0), values);
const plan = (day, hour, id) => SleepRules.plan(state({ day, hour }), id);

test("sleep dialog options are in the requested order", () => {
    assert.deepEqual(SleepRules.OPTIONS.map((o) => o.label), [
        "Bis zum Abend", "Bis zum Morgen", "Bis zum Mittag",
        "3 Stunden", "8 Stunden", "12 Stunden"
    ]);
});

test("clock targets are the next occurrence at every time of day", () => {
    const targets = { evening: 19, morning: 7, noon: 12 };
    for (let hour = 0; hour < 24; hour += 0.25) {
        for (const [id, target] of Object.entries(targets)) {
            const p = plan(5, hour, id);
            assert.ok(p.hours >= 0.25 && p.hours < 24.25,
                id + " from " + hour + " sleeps " + p.hours + "h");
            assert.equal(p.wakeHour, target);
            assert.equal((p.wakeDay - 1) * 24 + p.wakeHour,
                4 * 24 + hour + p.hours);
        }
    }
    // After midnight the morning is today, not a skipped day.
    assert.deepEqual(
        [plan(3, 2, "morning").wakeDay, plan(3, 2, "morning").hours], [3, 5]);
    assert.deepEqual(
        [plan(3, 2, "noon").wakeDay, plan(3, 2, "evening").wakeDay], [3, 3]);
    // Before midnight the morning is tomorrow.
    assert.deepEqual(
        [plan(2, 22, "morning").wakeDay, plan(2, 22, "morning").hours], [3, 9]);
    // A target minutes away means tomorrow, never a near-zero nap.
    assert.ok(plan(3, 18.9, "evening").hours > 24);
    assert.equal(plan(3, 18.9, "evening").wakeDay, 4);
    assert.ok(Math.abs(plan(3, 11.5, "noon").hours - 0.5) < 1e-9,
        "half an hour to noon is still a real nap");
    assert.deepEqual(
        ["hours3", "hours8", "hours12"].map((id) => plan(3, 23, id).hours),
        [3, 8, 12]);
    assert.equal(plan(3, 23, "hours3").wakeDay, 4);
    assert.equal(SleepRules.plan(state({ day: 1, hour: 8 }), "nope"), null);
});

test("a daytime nap advances time and vitals together", () => {
    const s = state({ day: 3, hour: 10, health: 50, hunger: 80,
        thirst: 80, stamina: 20 });
    const result = SleepRules.apply(s, SleepRules.plan(s, "hours3"), "bed", {});
    assert.deepEqual([s.day, s.hour], [3, 13]);
    assert.equal(result.hours, 3);
    assert.ok(s.hunger < 80 && s.hunger > 75);
    assert.ok(s.thirst < 80 && s.thirst > 75);
    assert.ok(s.stamina > 20 && s.stamina <= 100);
    assert.ok(s.health > 50 && s.health < 60, "bounded recovery, no full heal");
});

test("night sleep in a bed still recovers like before", () => {
    const s = state({ day: 2, hour: 22, health: 50, hunger: 90,
        thirst: 90, stamina: 20, wasNight: true });
    SleepRules.apply(s, SleepRules.plan(s, "morning"), "bed",
        { sheltered: true });
    assert.deepEqual([s.day, s.hour, s.wasNight], [3, 7, false]);
    assert.equal(s.stamina, 100);
    assert.ok(s.health > 72 && s.health < 80);
    assert.ok(s.hunger > 84 && s.hunger < 90);
    assert.ok(s.thirst > 84 && s.thirst < 90);
});

test("sleeping hungry, thirsty or cold neither kills nor heals by magic", () => {
    const s = state({ day: 3, hour: 10, health: 20, hunger: 5,
        thirst: 5, stamina: 10 });
    SleepRules.apply(s, SleepRules.plan(s, "hours12"), "bed", {});
    assert.deepEqual([s.hunger, s.thirst], [4, 4], "the old sleep floor");
    assert.ok(s.health <= 20 && s.health >= 1, "no death, no magic heal");

    const cold = state({ day: 2, hour: 22, health: 50, hunger: 90,
        thirst: 90, stamina: 20 });
    const warm = state({ day: 2, hour: 22, health: 50, hunger: 90,
        thirst: 90, stamina: 20 });
    const coldResult = SleepRules.apply(cold,
        SleepRules.plan(cold, "morning"), "mat", {});
    SleepRules.apply(warm, SleepRules.plan(warm, "morning"), "mat",
        { nearFire: true });
    assert.ok(coldResult.coldHours > 8);
    assert.ok(cold.health < warm.health, "a cold night recovers less");
    assert.ok(cold.health > 40, "but it does not kill the sleeper");
});

test("seasons run fifteen days each and wrap after winter", () => {
    const expected = new Map([
        [1, "Frühling"], [15, "Frühling"], [16, "Sommer"], [30, "Sommer"],
        [31, "Herbst"], [45, "Herbst"], [46, "Winter"], [60, "Winter"],
        [61, "Frühling"], [75, "Frühling"], [76, "Sommer"], [120, "Winter"],
        [121, "Frühling"]
    ]);
    for (const [day, season] of expected) {
        assert.equal(TimeSystem.seasonForDay(day), season, "day " + day);
    }
    assert.equal(TimeSystem.seasonForDay(0), "Frühling");
});

test("warm nights of late spring, summer and early autumn never chill", () => {
    // Evenings: spring days 11-15, all summer, autumn days 1-5 are warm.
    for (const day of [11, 13, 15, 16, 23, 30, 31, 33, 35, 71, 76, 90, 95]) {
        assert.equal(TimeSystem.warmNight(day), true, "warm evening of day " + day);
        assert.equal(TimeSystem.coldNight({ day, hour: 22 }), false, "day " + day + " 22:00");
        // After midnight the night still belongs to that evening.
        assert.equal(TimeSystem.coldNight({ day: day + 1, hour: 3 }), false, "night after day " + day);
    }
    // Early spring, late autumn and winter nights stay cold.
    for (const day of [1, 5, 10, 36, 40, 45, 46, 53, 60]) {
        assert.equal(TimeSystem.warmNight(day), false, "cold evening of day " + day);
        assert.equal(TimeSystem.coldNight({ day, hour: 22 }), true, "day " + day + " 22:00");
        assert.equal(TimeSystem.coldNight({ day: day + 1, hour: 3 }), true, "night after day " + day);
    }
    // Daytime is never a cold night.
    assert.equal(TimeSystem.coldNight({ day: 50, hour: 12 }), false);

    // Standing outside all night: no cold, no health lost, in summer.
    const summer = state({ day: 20, hour: 23, health: 80, hunger: 90, thirst: 90, stamina: 50 });
    SurvivalSystem.tick(summer, 60, {});
    assert.equal(summer.cold, false);
    assert.ok(summer.health >= 80, "no cold damage on a summer night: " + summer.health);
    // The same in winter still hurts without fire or roof.
    const winter = state({ day: 50, hour: 23, health: 80, hunger: 90, thirst: 90, stamina: 50 });
    SurvivalSystem.tick(winter, 60, {});
    assert.equal(winter.cold, true);
    assert.ok(winter.health < 80, "winter night still chills: " + winter.health);

    // Sleeping outside through a warm night recovers like by a fire.
    const outside = state({ day: 20, hour: 22, health: 50, hunger: 90, thirst: 90, stamina: 20 });
    const byFire = state({ day: 20, hour: 22, health: 50, hunger: 90, thirst: 90, stamina: 20 });
    const result = SleepRules.apply(outside, SleepRules.plan(outside, "morning"), "mat", {});
    SleepRules.apply(byFire, SleepRules.plan(byFire, "morning"), "mat", { nearFire: true });
    assert.equal(result.coldHours, 0);
    assert.equal(outside.health, byFire.health);
    // And a winter night outside still counts as cold hours.
    const coldSleep = state({ day: 50, hour: 22, health: 50, hunger: 90, thirst: 90, stamina: 20 });
    const coldResult = SleepRules.apply(coldSleep, SleepRules.plan(coldSleep, "morning"), "mat", {});
    assert.ok(coldResult.coldHours > 8);
});

test("dialog, world advance and season HUD are wired in the game", () => {
    const app = require("./app-source.js").appSource;
    const html = require("./page-source.js").html;
    assert.match(app, /Wie lange möchtest du schlafen\?/);
    assert.match(app, /Aufwachen: Tag /);
    assert.match(app, /Schlafdauer /);
    assert.match(app, /title: "Abbrechen"/);
    assert.match(app, /openSleepMenu\(act\.spot\)/);
    assert.doesNotMatch(app, /schlafen geht erst in der Nacht/);
    // The world keeps living: regrowth, seeps, weather, timers, autosave.
    assert.match(app, /function advanceWorldForSleep\(plan\)/);
    assert.match(app, /updatePlanted\(\);\s+regrowCheck\(\);\s+regrowNodes\(seconds\)/);
    assert.match(app, /seaLife\.setNowHours\(absHours\(\)\)/);
    assert.match(app, /forage\.setNowHours\(absHours\(\)\)/);
    assert.match(app, /advanceCraftingForSleep\(seconds\)/);
    assert.match(app, /updateWeather\(0\)/);
    assert.match(app, /saveGame\("action"\)/);
    // Season beside the day in the HUD, compact on mobile.
    assert.match(app, /IA\.TimeSystem\.seasonForDay\(S\.day\)/);
    assert.match(html, /Tag 1 · Frühling · 07:30/);
    assert.match(html, /#clock \{[^}]*max-width: calc\(100vw - 24px\)/s);
});
