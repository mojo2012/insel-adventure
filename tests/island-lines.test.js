"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");

["core", "terrain-erosion", "terrain-places", "terrain-model"].forEach((name) => require("../assets/js/" + name + ".js"));
["maps", "spots", "lines"].forEach((name) => require("../assets/islands/home/" + name + ".js"));
const IA = /** @type {any} */ (globalThis).InselAdventure, { IslandLines, GameConfig, TerrainModel, GameData } = IA, LINES = GameData.lines;

/** The island, with some of its lines drawn otherwise. @param {any} [other] */
function island(other) {
    GameData.lines = { ...LINES, ...other };
    try {
        return new TerrainModel(new GameConfig(GameConfig.ISLAND));
    } finally {
        GameData.lines = LINES;
    }
}

test("the coast is known in every direction from a few points", () => {
    const table = IslandLines.coastTable([[-100, 100], [-100, -100], [100, -100], [100, 100]], 8);
    [100, 141.42, 100, 141.42, 100, 141.42, 100, 141.42, 100].forEach((far, i) => assert.ok(Math.abs(table[i] - far) < 0.01, i + ": " + table[i]));
    assert.throws(() => IslandLines.coastTable([[-100, 100], [-100, -100], [100, -100], [-20, -100], [100, 100]], 8), /without turning back/);
});

test("a river runs downhill, and its length counts where nothing else is said", () => {
    const [a, b, c] = IslandLines.course({ path: [[0, 0, 5], [30, 0, 6], [30, 10, 2]] });
    assert.deepEqual([a.bed, b.bed, c.bed], [5, 5, 2]);
    assert.deepEqual([a.prog, b.prog, c.prog], [0, 0.75, 1]);
    assert.equal(IslandLines.course({ path: [[0, 0, 5, 0.4], [30, 0, 5, 0.6]] })[0].prog, 0.4);
});

test("the lines of the island fit together", () => {
    const names = LINES.rivers.map((/** @type {any} */ river) => river.name);
    for (const { name, joins, path, fords } of LINES.rivers) {
        assert.ok(!joins || names.includes(joins), name + " joins " + joins);
        assert.ok(path.length > 1 && fords.every((/** @type {number[]} */ ford) => ford.length === 2), name);
    }
    for (const { id } of GameData.world.sights) {
        assert.ok(LINES.sights[id], id + " lies somewhere");
    }
});

test("water, coast and sights are where they are drawn", () => {
    const pond = { x: 300, z: 0, r: 50, floor: 1, level: 4 };
    const land = island({ lakes: [pond], rivers: [{ name: "Neubach", valley: 40, width: 1, fords: [[0, 50]], path: [[0, 0, 40], [0, 100, 20]] }], sights: { ...LINES.sights, circle: [12, 34] } });
    assert.equal(land.inLake(300, 0), true);
    assert.equal(land.rivers.length, 1);
    const at = land.riverInfo(3, 50);
    assert.deepEqual([at.dist, at.bed, at.prog, at.grad, at.ford], [3, 30, 0.5, 0.2, 1]);
    const circle = land.landmarks.find((/** @type {any} */ sight) => sight.id === "circle");
    assert.deepEqual([circle.x, circle.z], [12, 34]);
    const plain = island(), [x, z] = LINES.coast[40];
    assert.ok(Math.abs(plain.coastRadius(Math.atan2(z, x)) - Math.hypot(x, z)) < 0.5);
});
