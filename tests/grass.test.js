"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
["tall-grass"].forEach((name) => require("../assets/js/" + name + ".js"));
const { TallGrass } = /** @type {any} */ (globalThis).InselAdventure;
const BACK = /** @type {any} */ (globalThis).InselAdventure.WildAbilities.CoversMeadows.here.backHours;

test("one grass height drives slowing, sprinting and cutting", () => {
    const full = new TallGrass(() => 1);
    assert.ok(Math.abs(full.heightAt(0, 0, 0) - 1.3) < 1e-9);
    assert.equal(full.resistance(0, 0, 0), 1);
    assert.equal(TallGrass.pace(1), 0.5);
    assert.equal(TallGrass.canSprint(1), false);
    assert.equal(full.stands(0, 0, 0), true);
    const none = new TallGrass(() => 0);
    assert.equal(none.resistance(0, 0, 0), 0);
    assert.equal(none.stands(0, 0, 0), false);
    const knee = new TallGrass(() => Math.pow(0.6 / 1.3, 2));
    assert.ok(Math.abs(knee.resistance(0, 0, 0) - 1) < 1e-9);
});

test("cut grass is short and grows back", () => {
    const grass = new TallGrass(() => 1);
    assert.ok(grass.cut(0, 0, 1, 100) > 0);
    assert.equal(grass.heightAt(0, 0, 100), 0);
    assert.ok(grass.heightAt(0, 0, 100 + BACK) > 1.2);
});
