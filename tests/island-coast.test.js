"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");

["core", "terrain-erosion", "terrain-places", "terrain-model"].forEach((name) => require("../assets/js/" + name + ".js"));
["maps", "spots", "island"].forEach((name) => require("../assets/islands/home/" + name + ".js"));
const IA = /** @type {any} */ (globalThis).InselAdventure, { IslandCoast, GameConfig, TerrainModel, GameData } = IA, ISLAND = GameData.island;

/** The island, with something about it set otherwise. @param {any} [other] */
function island(other) {
    GameData.island = { ...ISLAND, ...other };
    try {
        return new TerrainModel(new GameConfig(GameConfig.ISLAND));
    } finally {
        GameData.island = ISLAND;
    }
}

test("the coast is known in every direction from a few points", () => {
    const table = IslandCoast.coastTable([[-100, 100], [-100, -100], [100, -100], [100, 100]], 8);
    [100, 141.42, 100, 141.42, 100, 141.42, 100, 141.42, 100].forEach((far, i) => assert.ok(Math.abs(table[i] - far) < 0.01, i + ": " + table[i]));
    assert.throws(() => IslandCoast.coastTable([[-100, 100], [-100, -100], [100, -100], [-20, -100], [100, 100]], 8), /without turning back/);
});

test("the parts of the island fit together", () => {
    const names = ISLAND.springs.map((/** @type {any} */ spring) => spring.name);
    assert.equal(new Set(names).size, names.length, "every spring has its own name");
    assert.ok(ISLAND.springs.every((/** @type {any} */ spring) => spring.flow >= 0 && Number.isFinite(spring.x + spring.z)));
    for (const { id } of GameData.world.sights) {
        assert.ok(ISLAND.sights[id], id + " lies somewhere");
    }
});

test("coast and sights are where they are drawn", () => {
    const land = island({ sights: { ...ISLAND.sights, circle: [12, 34] } });
    const circle = land.landmarks.find((/** @type {any} */ sight) => sight.id === "circle");
    assert.deepEqual([circle.x, circle.z], [12, 34]);
    const plain = island(), [x, z] = ISLAND.coast[40];
    assert.ok(Math.abs(plain.coastRadius(Math.atan2(z, x)) - Math.hypot(x, z)) < 0.5);
});
