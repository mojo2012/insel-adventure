"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/lang/de.js");
const WorldEdits = require("../assets/js/world-edits.js");
const { EditBackups } = WorldEdits;

const game = () => ({
    inv: { wood: 5, stone: 0, ladder: 0, rope: 0 }, tools: { axe: true, saw: false, equipped: "axe", stowed: null }, knownItems: ["wood"], health: 80, hunger: 50, thirst: 50, stamina: 50, playTime: 100,
    huts: [], fires: [[10, 10]], beds: [[1, 2, 0], [103, 50, 0.5, 3.2]], chests: [[4, 4, 0, { wood: 3, saw: 1, stone: 0 }]], cabinets: [], furnaces: [[20, 5, 1, 30]], bases: [[100, 50, 3.2, 0, [[0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 1, 0, 0, 0, 0]]]],
    felled: [[7, 3, null, 0, 2]], forestFelled: [["3:-7", 5, null, 0, null]], rocks: [[2, 4]], treeGear: [["r7", 0, 5, 1, 2, 3, 4, 5, 6, 7], ["r8", 1, 5, 1, 2, 3, 4, 5, 6, 7]]
});
const world = () => ({
    items: { wood: 1, stone: 1, ladder: 1, rope: 1 }, tools: { axe: 1, saw: 1 }, from: { x: 0, z: 0 },
    tree: (i) => i === 7 || i === 8, forestTree: (id) => id === "3:-7", boulder: (i) => i === 4, rock: (i) => i === 2, node: (i) => i === 31,
    ground: () => 2, depth: (x) => (x < -50 ? 3 : 0), floor: (x) => (x > 95 ? 3.2 : 2), baseHeight: () => 5, trees: (x) => (x === 30 ? ["tree:8"] : []),
    inBase: (entry, x, z) => Math.abs(x - entry[0] - 1.5) < 3 && Math.abs(z - entry[1]) < 1.5
});
const edit = (...changes) => WorldEdits.apply(game(), changes, world());

test("things, tools and the body change without building the world again", () => {
    const { data, rebuild, done } = edit({ do: "give", item: "stone", count: 20 }, { do: "give", item: "wood", count: -9 }, { do: "tool", tool: "axe", owned: false }, { do: "tool", tool: "saw" }, { do: "body", health: 0, thirst: 400 });
    assert.deepEqual([data.inv.stone, data.inv.wood, data.tools.axe, data.tools.saw, data.tools.equipped, data.health, data.thirst, data.hunger], [20, 0, false, true, "hand", 5, 100, 50]);
    assert.deepEqual(data.knownItems, ["wood", "stone"]);
    assert.equal(rebuild, false);
    assert.equal(done.length, 5);
});

test("trees and stones go away for good, with their ladder in the bag", () => {
    const { data, rebuild } = edit(...["tree:7", "forest:3:-7", "boulder:4", "gather:31", "rock:2", "tree:7"].map((id) => ({ do: "remove", id })));
    assert.deepEqual(data.cleared, { trees: [7], forest: ["3:-7"], boulders: [4], nodes: [31] });
    assert.deepEqual([data.felled, data.forestFelled, data.rocks, data.inv.ladder, data.inv.rope, rebuild], [[], [], [[2, 0]], 1, 0, true]);
});

test("what is taken from a chest that goes away is kept", () => {
    const { data } = edit({ do: "remove", id: "chest:4:4" });
    assert.deepEqual([data.chests, data.inv.wood, data.tools.saw], [[], 8, true]);
    assert.throws(() => edit({ do: "tool", tool: "saw" }, { do: "remove", id: "chest:4:4" }), /would be lost/);
});

test("buildings are moved, turned and added", () => {
    const { data, notes } = edit({ do: "move", id: "bed:1:2", x: 6, z: 7, turn: 90 }, { do: "build", kind: "chest", x: 30, z: 0, turn: 0 }, { do: "build", kind: "kiln", x: 0, z: 9 }, { do: "move", id: "furnace:20:5", turn: 10 });
    assert.deepEqual(data.beds[0], [6, 7, -1.571]);
    assert.deepEqual(data.chests[1], [30, 0, -0, {}]);
    assert.equal(data.kilns[0].length, 4);
    assert.deepEqual(data.furnaces[0], [20, 5, 0.825, 30]);
    assert.match(notes.join(), /tree:8/);
});

test("a base takes along what stands in it, and leaves it on the ground when it goes", () => {
    const { data } = edit({ do: "move", id: "base:100:50", x: 200, z: 50, turn: 90 });
    assert.deepEqual(data.bases[0].slice(0, 4), [200, 50, 5, -1.571]);
    assert.deepEqual(data.beds[1], [200, 53, -1.071, 5]);   // three metres east of its middle is now south
    assert.deepEqual(data.fires, [[10, 10]]);
    assert.deepEqual(edit({ do: "remove", id: "base:100:50" }).data.beds[1], [103, 50, 0.5]);
    assert.deepEqual(edit({ do: "move", id: "bed:103:50", x: 5, z: 5 }).data.beds[1], [5, 5, 0.5]);
});

test("nonsense changes nothing", () => {
    const before = game();
    for (const change of [null, {}, { do: "constructor" }, { do: "give", item: "constructor", count: 1 }, { do: "give", item: "wood", count: 1.5 }, { do: "tool", tool: "sword" }, { do: "body" }, { do: "body", health: "9" }, { do: "remove", id: "tree:99" }, { do: "remove", id: "tree:" },
        { do: "remove", id: "bed:9:9" }, { do: "move", id: "bed:1:2" }, { do: "move", id: "bed:1:2", x: -60, z: 0 }, { do: "move", id: "bed:1:2", x: 900, z: 0 }, { do: "move", id: "fire:10:10", turn: 5 }, { do: "build", kind: "base", x: 1, z: 1 }, { do: "build", kind: "bed" }]) {
        assert.throws(() => WorldEdits.apply(before, [{ do: "give", item: "wood", count: 1 }, change], world()), Error, JSON.stringify(change));
    }
    assert.throws(() => WorldEdits.apply(before, [], world()));
    assert.deepEqual(before, game());
});

test("copies from before a change: a few, never too large, and undo goes back step by step", () => {
    const kept = {}, storage = { getItem: (k) => kept[k] || null, setItem: (k, v) => {
        if (v.length > 3000000) {
            throw new Error("full");
        } kept[k] = v;
    } };
    const backups = new EditBackups(storage);
    assert.equal(backups.pick(), null);
    for (let i = 1; i <= 14; i++) {
        assert.equal(backups.add("change", "step " + i, { playTime: i }).id, i);
    }
    assert.equal(backups.list().length, EditBackups.KEPT);
    backups.add("undo", "back", {});
    assert.equal(backups.pick().why, "step 14");
    backups.drop(13);
    assert.equal(backups.pick().why, "step 12");
    assert.equal(backups.pick(15).kind, "undo");
    backups.add("change", "large", { text: "x".repeat(900000) });
    backups.add("change", "large too", { text: "x".repeat(900000) });
    assert.deepEqual(backups.list().map((e) => e.why), ["large too"]);
    assert.equal(new EditBackups({ getItem: () => null, setItem: () => {
        throw new Error("full");
    } }).add("change", "", {}), null);
    kept[EditBackups.KEY] = "broken";
    assert.deepEqual(backups.list(), []);
});
