"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { TallGrass } = require("../assets/js/tall-grass.js");
const BACK = /** @type {any} */ (globalThis).InselAdventure.WildAbilities.CoversMeadows.here.backHours;
/** Grass only where x > 0. */
const half = () => new TallGrass((x) => (x > 0 ? 1 : 0));

test("a stroke gives the square metres it cut, and nothing a second time", () => {
    const grass = half();
    assert.ok(Math.abs(grass.cut(10, 0, 1, 100) - Math.PI) < 1e-9);
    assert.equal(grass.cut(10, 0, 1, 101), 0);
    assert.equal(grass.cut(-10, 0, 1, 101), 0);
    const edge = grass.cut(0, 20, 1, 101);
    assert.ok(edge > 1 && edge < 2, String(edge));
    assert.equal(grass.cuts.length, 2);
});

test("cut grass grows back slowly", () => {
    const grass = half();
    grass.cut(10, 0, 1, 0);
    assert.equal(grass.grown(10, 0, 0), 0);
    assert.equal(grass.grown(12, 0, 0), 1);
    assert.equal(grass.stands(10, 0, 20), false);
    assert.equal(grass.stands(10, 0, 25), true);
    grass.prune(BACK - 1); assert.equal(grass.cuts.length, 1);
    grass.prune(BACK); assert.equal(grass.cuts.length, 0);
    assert.equal(grass.grown(10, 0, 96), 1);
});

test("standing grass slows and forbids sprinting, a cut path does not", () => {
    const grass = half();
    assert.equal(grass.resistance(-5, 0, 0), 0);
    assert.equal(grass.resistance(10, 0, 0), 1);
    assert.equal(TallGrass.pace(1), 0.5);
    assert.equal(TallGrass.canSprint(1), false);
    grass.cut(10, 0, 1.4, 0);
    assert.equal(TallGrass.pace(grass.resistance(10, 0, 0)), 1);
    assert.equal(TallGrass.canSprint(grass.resistance(10, 0, 0)), true);
    assert.equal(grass.resistance(10, 3, 0), 1);
    assert.equal(TallGrass.canSprint(grass.resistance(10, 0, 60)), false);
    assert.equal(TallGrass.canSprint(grass.resistance(10, 0, 96)), false);
});

test("cuts survive saving, broken entries do not", () => {
    const grass = half(), again = half();
    grass.cut(10, 3, 1.5, 50);
    const list = JSON.parse(JSON.stringify(grass.serialize()));
    again.restore(list.concat([null, [1, 2], ["a", 1, 1, 50], [1, 1, 99, 50], [1, 1, 1, 900], [1, 1, 1, -90]]), 60);
    assert.deepEqual(again.serialize(), [[10, 3, 1.5, 50]]);
    assert.equal(again.stands(10, 3, 60), false);
    again.restore(undefined, 60); assert.equal(again.cuts.length, 0);
});

test("only the newest cuts are remembered", () => {
    const grass = half();
    for (let i = 0; i < TallGrass.MOST + 20; i++) {
        grass.cut(5 + i * 3, 0, 1, i / 1000);
    }
    assert.equal(grass.cuts.length, TallGrass.MOST);
    assert.equal(grass.grown(5, 0, 2), 1);
});
