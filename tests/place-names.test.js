"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
["core", "place-names"].forEach((name) => require("../assets/js/" + name + ".js"));
const { PlaceNames } = /** @type {any} */ (globalThis).InselAdventure;

const TREES = [[10, 10], [-20.04, 5.5], [30, -7.26], [40, 40]], STONES = [[1, 1], [2, 2], [2, 2]];
/** An island with these trees; the rest is the same everywhere. */
function island(/** @type {number[][]} */ trees = TREES, /** @type {string[]} */ sights = ["lake", "peak", "arch1"]) {
    const spots = (/** @type {any[]} */ list) => list.map(([x, z]) => ({ x, z }));
    return new PlaceNames({ trees: spots(trees), boulders: spots(STONES), rocks: spots(STONES), nodes: spots(STONES), reeds: spots(STONES) }, sights.map((id) => ({ id })));
}
const running = () => ({
    v: 12, day: 3, felled: [[1, 50, null, 0, null], [3, 60, 1.5, 1, 2]], palmNuts: [[2, 99]], appleCrop: [[0, 4, 80], ["p1.5,-2", 1, 70]],
    boulders: [[2, 1]], rocks: [[1, 0]], nodes: [[0, 30]], reeds: [[2, 44]], bark: [["r1", [5], 1, 2, 3, 4], ["s12:-4", [6], 1, 2, 3, 4]],
    treeGear: [["r3", 0, 7], ["w5,6", 0, 8], ["p1.5,-2", 1, 9]], pruneCuts: { r2: [4], "s1:1": [5] },
    cleared: { trees: [0], forest: ["3:4"], boulders: [0], nodes: [1, 2] }, landmarks: [1, 0, 1]
});

test("a game comes back as it was saved", () => {
    const names = island(), data = running(), saved = JSON.parse(JSON.stringify(names.write(data)));
    assert.deepEqual(data, running(), "the running game is left alone");
    assert.deepEqual(names.read(saved), running());
});

test("a saved game holds places and no numbers", () => {
    const saved = island().write(running());
    assert.deepEqual(saved.felled.map((/** @type {any[]} */ entry) => entry[0]), ["-20,5.5", "40,40"]);
    assert.deepEqual(saved.boulders, [["2,2#2", 1]], "two at one spot");
    assert.deepEqual(saved.bark.map((/** @type {any[]} */ entry) => entry[0]), ["r-20,5.5", "s12:-4"]);
    assert.deepEqual(saved.treeGear.map((/** @type {any[]} */ entry) => entry[0]), ["r40,40", "w5,6", "p1.5,-2"]);
    assert.deepEqual(Object.keys(saved.pruneCuts), ["r30,-7.3", "s1:1"]);
    assert.deepEqual(saved.cleared, { trees: ["10,10"], forest: ["3:4"], boulders: ["1,1"], nodes: ["2,2", "2,2#2"] });
    assert.deepEqual(saved.landmarks, ["lake", "arch1"]);
});

test("on a changed island the same trees are felled, and one that is gone is left out", () => {
    const saved = island().write(running());
    const now = island([[7, 7], [40.05, 39.95], [10, 10], [30, -7.26]], ["cave", "arch1", "lake"]).read(saved);
    assert.deepEqual(now.felled.map((/** @type {any[]} */ entry) => entry[0]), [1], "one tree is gone, the other has another number and stands a hand beside");
    assert.deepEqual(now.palmNuts, [[3, 99]]);
    assert.deepEqual(now.appleCrop, [[2, 4, 80], ["p1.5,-2", 1, 70]]);
    assert.deepEqual(now.bark.map((/** @type {any[]} */ entry) => entry[0]), ["s12:-4"]);
    assert.deepEqual(now.treeGear.map((/** @type {any[]} */ entry) => entry[0]), ["r1", "w5,6", "p1.5,-2"]);
    assert.deepEqual(now.cleared.trees, [2]);
    assert.deepEqual(now.landmarks, [0, 1, 1]);
});

test("a snapshot has numbers already, and a damaged game does no harm", () => {
    const names = island(), data = running();
    assert.equal(names.read(data), data);
    const odd = names.read({ byPlace: true, felled: [null, 5, [{}], ["x"], [null, 1]], nodes: "no", pruneCuts: null, cleared: { trees: 4 }, landmarks: 7 });
    assert.deepEqual([odd.felled, odd.nodes, odd.pruneCuts, odd.landmarks], [[], "no", null, [0, 0, 0]]);
});

test("numbers from before the island had a list mean nothing any more, the rest of the game stays", () => {
    const old = { felled: [[0, 5]], nodes: [[1, 9]], bark: [["r1", 4], ["p3,4", 2]], cleared: { trees: [0], forest: ["3:4"] }, day: 7 };
    const names = island();
    const now = names.read({ ...old, v: 11 });
    assert.deepEqual([now.felled, now.nodes, now.bark, now.cleared, now.day], [[], [], [["p3,4", 2]], { trees: [], forest: ["3:4"] }, 7]);
    assert.deepEqual(names.read({ ...old, v: 12 }).felled, [[0, 5]], "a snapshot of today has numbers of today");
});
