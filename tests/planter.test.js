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
        const entry = { x, z, size, kind, form, drawn: [shared.rng(), shared.rng()], dropped: false };
        planter.made(entry); grown.push(entry);
        return entry;
    });
    return { shared, grown, planter };
}

test("what the rules planted grows again from the list, random parts included", () => {
    const { planter, grown, shared } = garden();
    assert.equal(planter.listed, false);
    planter.plant("tree", { x: 1, z: 2, size: 1.5 }, { kind: "oak" });
    planter.plant("tree", { x: 3, z: 4 }, { kind: "oak", form: 1 });
    planter.plant("tree", { x: 5, z: 6 }, { kind: "oak", random: SeededRandom.source(99) });
    const after = shared.rng();
    const list = planter.written();
    assert.deepEqual(list.map((/** @type {any} */ g) => [g.way, g.kind, g.form, g.at.length]), [["tree", "oak", undefined, 8], ["tree", "oak", 1, 4]]);

    const again = garden(list);
    assert.equal(again.planter.listed, true);
    again.planter.sow();
    again.planter.sow();
    const byPlace = (/** @type {any[]} */ all) => all.slice().sort((a, b) => a.x - b.x);
    assert.deepEqual(byPlace(again.grown), byPlace(grown), "once each, and the same");
    assert.equal(again.shared.rng(), SeededRandom.source(5)(), "the shared numbers are not touched");
    const plain = SeededRandom.source(5);
    for (let i = 0; i < 4; i++) {
        plain();
    }
    assert.equal(after, plain(), "by the rules everybody goes on drawing from the same numbers");
});

test("what was taken away again is not in the list", () => {
    const { planter, grown } = garden();
    planter.plant("tree", { x: 1, z: 2 });
    planter.plant("tree", { x: 3, z: 4 });
    grown[0].dropped = true;
    assert.deepEqual(planter.written().map((/** @type {any} */ g) => g.at.slice(0, 2)), [[3, 4]]);
});

test("places are kept to the centimetre and in their tenth of a metre", () => {
    for (const x of [12.3456, -0.0499, 7.0496, -7.0504, 1.2549]) {
        const { planter } = garden();
        planter.plant("tree", { x, z: 0 });
        const [kept] = planter.written()[0].at;
        assert.ok(Math.abs(kept - x) <= 0.0101, x + " " + kept);
        assert.equal(Math.round(kept * 10) + 0, Math.round(x * 10) + 0, "a tree takes its colour from there: " + x);
    }
});

test("mistakes in a list are named", () => {
    assert.deepEqual(garden([{ way: "tre", at: [] }]).planter.unknown(), ["tre"]);
    assert.throws(() => garden([{ way: "tree", kind: "oak", at: [1, 2, 3] }]).planter.sow(), /tree oak needs x, z, size, seed/);
    assert.throws(() => garden().planter.plant("tre", { x: 0, z: 0 }), /tre/);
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
