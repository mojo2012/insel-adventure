"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

["core", "tree-species", "fruit-trees", "planter"].forEach((name) => require("../assets/js/" + name + ".js"));
const HOME = path.join(__dirname, "../assets/islands/home/planting.js");
require(HOME);
const IA = /** @type {any} */ (globalThis).InselAdventure;
const { Planter, SeededRandom, Wilds, TreeSpecies, FruitTrees } = IA, LIST = IA.GameData.planted;

/** A planter whose trees note what they were built from. @param {any} [list] */
function garden(list) {
    const shared = { rng: SeededRandom.source(5) }, /** @type {any[]} */ grown = [], planter = new Planter(shared, list);
    planter.teach("tree", (/** @type {any} */ { x, z, size }, /** @type {string} */ kind, /** @type {number} */ form) => {
        grown.push({ x, z, size, kind, form, drawn: [shared.rng(), shared.rng()] });
    });
    return { shared, grown, planter };
}

test("what is in the list grows once, and always the same", () => {
    const list = [{ way: "tree", kind: "oak", at: [1, 2, 1.5, 7, 5, 6, 1, 8] }, { way: "tree", kind: "oak", form: 1, at: [3, 4, 1, 7] }], { planter, grown, shared } = garden(list);
    planter.sow();
    planter.sow();
    assert.deepEqual(grown.map((one) => [one.x, one.z, one.size, one.kind, one.form || 0]), [[1, 2, 1.5, "oak", 0], [5, 6, 1, "oak", 0], [3, 4, 1, "oak", 1]]);
    assert.deepEqual(grown[0].drawn, grown[2].drawn, "the seed says what is left to chance");
    assert.notDeepEqual(grown[0].drawn, grown[1].drawn);
    assert.equal(shared.rng(), SeededRandom.source(5)(), "the shared numbers are not touched");
    const again = garden(list);
    again.planter.sow();
    assert.deepEqual(again.grown, grown);
});

test("mistakes in a list are named", () => {
    assert.deepEqual(garden([{ way: "tre", at: [] }]).planter.unknown(), ["tre"]);
    assert.throws(() => garden([{ way: "tree", kind: "oak", at: [1, 2, 3] }]).planter.sow(), /tree oak needs x, z, size, seed/);
});

test("the list of the island is whole: known kinds and forms, full lines, places on the island", () => {
    const text = fs.readFileSync(HOME, "utf8");
    const heads = [...text.matchAll(/^\/\* (.+) \*\/\n\{ way: "(\w+)"/gm)];
    assert.equal(heads.length, LIST.length);
    LIST.forEach((/** @type {any} */ { way, kind, form = 0, at }, /** @type {number} */ i) => {
        const [, columns = "", named] = heads[i] || [], width = columns.split(", ").length;
        assert.equal(named, way);
        assert.equal(at.length % width, 0, way);
        assert.ok(at.length && at.every(Number.isFinite), way);
        for (let k = 0; k < at.length; k += width) {
            assert.ok(Math.abs(at[k]) < 2400 && Math.abs(at[k + 1]) < 2400, way + " at " + at[k] + ", " + at[k + 1]);
        }
        if (way === "fruitTree") {
            assert.ok(FruitTrees.KINDS[kind], kind);
        } else if (kind) {
            assert.ok(Wilds.get(kind), kind);
        }
        const group = way === "broadleaf" ? TreeSpecies.LEAFY : way === "conifer" ? TreeSpecies.PINE : null;
        assert.ok(!group || group.filter((/** @type {any} */ one) => one.kind === kind)[form], way + " " + kind + " " + form);
    });
});
