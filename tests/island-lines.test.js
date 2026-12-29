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

test("the lines of the island fit together", () => {
    const names = LINES.springs.map((/** @type {any} */ spring) => spring.name);
    assert.equal(new Set(names).size, names.length, "every spring has its own name");
    assert.ok(LINES.springs.every((/** @type {any} */ spring) => spring.flow >= 0 && Number.isFinite(spring.x + spring.z)));
    for (const { id } of GameData.world.sights) {
        assert.ok(LINES.sights[id], id + " lies somewhere");
    }
});

test("coast and sights are where they are drawn", () => {
    const land = island({ sights: { ...LINES.sights, circle: [12, 34] } });
    const circle = land.landmarks.find((/** @type {any} */ sight) => sight.id === "circle");
    assert.deepEqual([circle.x, circle.z], [12, 34]);
    const plain = island(), [x, z] = LINES.coast[40];
    assert.ok(Math.abs(plain.coastRadius(Math.atan2(z, x)) - Math.hypot(x, z)) < 0.5);
});
