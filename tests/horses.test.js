"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { alive, island, Animals, Abilities } = require("./animal-kit.js");
const { Drinks, Health, LivesOnMeadows, Roams, ShiesAway } = Abilities;
const meadows = Animals.ability("horse", LivesOnMeadows), roams = Animals.settings("horse", Roams);
const read = (p) => fs.readFileSync(__dirname + "/../" + p, "utf8");

test("horses live only on open meadows near a river", () => {
    const meadow = { height: 14, slope: 0.12, shore: 180, forest: 0.08, water: false, river: 42, moisture: 0.1 };
    assert.equal(meadows.suits(meadow), true);
    for (const bad of [
        { forest: 0.6 },            // deep forest
        { river: 240 },             // no river in reach
        { river: 999 },             // no river at all
        { river: 4 },               // in the river bed itself
        { shore: 8 },               // beach
        { slope: 0.6 },             // steep
        { height: 120 },            // high mountains
        { height: 1 },              // shore band
        { water: true },
        { moisture: -0.8 }          // parched ground
    ]) {
        assert.equal(meadows.suits(Object.assign({}, meadow, bad)), false, JSON.stringify(bad));
    }
});

test("horses are very shy: watch from afar, gallop off early", () => {
    const r = roams, { trot } = Animals.settings("horse", Drinks);
    assert.ok(r.notice >= 35 && r.flee >= 20, "notice/flee distances");
    assert.ok(r.run > Animals.settings("deer", Roams).run, "gallop faster than a deer runs");
    assert.ok(trot > r.walk && trot < r.run, "a trot between walk and gallop");
    const a = alive("horse", { seed: 5 }), player = a.player;
    Object.assign(player, { x: a.x + 32, z: a.z, speed: 3 });
    a.live(0.05);
    assert.equal(a.state, "alert", "watches at 32 m");
    player.x = a.x + 20;
    assert.equal(a.live(0.05), true, "bolts at 20 m");
    let peak = 0, least = 1e9;
    for (let i = 0; i < 300; i++) {
        a.live(0.05);
        peak = Math.max(peak, a.speed);
        if (i > 30) {
            least = Math.min(least, Math.hypot(a.x - player.x, a.z - player.z));
        }
    }
    assert.ok(peak > 9, "gallops: " + peak);
    assert.ok(least > 28, "gets well away: " + least);
    assert.notEqual(a.state, "flee", "calms down again");
});

test("a thirsty horse trots to the bank, drinks head down, then grazes", () => {
    const a = alive("horse", { seed: 9, drink: { x: 46, z: 0, face: Math.PI / 2 }, player: { x: 400, z: 400, speed: 0 } });
    a.x = 0; a.z = 0; a.get(Drinks).thirst = 0.01;
    const seen = new Set();
    let peak = 0, /** @type {any} */ drankAt = null;
    for (let i = 0; i < 4000 && !(seen.has("drink") && a.state === "graze"); i++) {
        a.live(0.05);
        seen.add(a.state);
        peak = Math.max(peak, a.speed);
        if (a.state === "drink" && !drankAt) {
            drankAt = { x: a.x, z: a.z, heading: a.heading };
        }
    }
    assert.ok(seen.has("drinkWalk") && seen.has("drink"), "went and drank: " + [...seen]);
    assert.ok(peak > roams.walk + 1, "trotted the long way: " + peak);
    assert.ok(Math.hypot(drankAt.x - 46, drankAt.z) < 4.5, "at the bank");
    assert.ok(a.get(Drinks).thirst > 40, "thirst reset after drinking");
});

test("somebody near the bank keeps a horse from drinking", () => {
    const a = alive("horse", { seed: 4, drink: { x: 20, z: 0, face: Math.PI / 2 }, player: { x: 26, z: 0, speed: 0 } });
    a.x = 0; a.z = 0; a.get(Drinks).thirst = 0.01;
    for (let i = 0; i < 200; i++) {
        a.live(0.05);
    }
    assert.notEqual(a.state, "drink");
    assert.notEqual(a.state, "drinkWalk");
});

test("horses are not game: a hit only makes them shy", () => {
    assert.ok(Animals.ability("horse", ShiesAway) && !Animals.ability("horse", Health));
});

test("a herd spawns on a meadow even when the animal cap is full, but never without water", () => {
    const meadow = { height: 14, slope: 0.12, shore: 180, forest: 0.08, water: false, river: 42, moisture: 0.1 };
    const spot = () => meadow;
    /* Low quality caps at 14 animals; deer herds around would fill that,
       the horse herd must still come. */
    const wildlife = island({ spot, drinkSpot: (/** @type {any} */ home) => ({ x: home.x + 30, z: home.z, face: 0 }) });
    for (let i = 0; i < 6; i++) {
        wildlife.populate(400, 1200, true);
    }
    const horses = wildlife.list().filter((/** @type {any} */ a) => a.kind === "horse");
    assert.ok(horses.length >= 3, "a herd is there: " + horses.length);
    assert.ok(horses.every((/** @type {any} */ a) => Math.hypot(a.x - 400, a.z - 1200) < 200));
    assert.ok(meadows.settings.chance >= 0.8, "most meadow cells are tried");
    const dry = island({ spot, drinkSpot: () => null });
    dry.populate(400, 1200, true);
    assert.ok(!dry.list().some((/** @type {any} */ a) => a.kind === "horse"));
});

test("the inventory shows live vitals under the detail", () => {
    const html = require("./page-source.js").html;
    const detail = html.indexOf('id="invDetail"'), vitals = html.indexOf('id="invVitals"'), finds = html.indexOf('id="findsTitle"');
    assert.ok(detail > 0 && vitals > detail && finds > vitals, "vitals between detail and finds");
    for (const id of ["invHealthFill", "invHungerFill", "invThirstFill", "invStaminaFill",
        "invHealthNum", "invHungerNum", "invThirstNum", "invStaminaNum"]) {
        assert.ok(html.includes('id="' + id + '"'), id);
    }
    for (const label of ["Gesundheit", "Hunger", "Durst", "Ausdauer"]) {
        assert.ok(html.includes(">" + label + "<"), label);
    }
    const panel = read("assets/js/inventory-panel.js");
    assert.match(panel, /function updateInvVitals\(\)/);
    /* Updated before the signature early-return, so bars move live even
       when the grid itself does not change. */
    const refresh = panel.slice(panel.indexOf("function refreshInventoryPanel"));
    assert.ok(refresh.indexOf("updateInvVitals();") < refresh.search(/invSignature\) \{\s*return;/),
        "vitals update on every refresh");
    assert.match(panel, /\["invHealth", S\.health/, "reads the live state");
});
