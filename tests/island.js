"use strict";
/*
 * The island of the game for the tests: with its ground, coast, springs and spots from the files in
 * assets/islands/home/, as the page loads them.
 */
["core", "terrain-erosion", "terrain-places", "terrain-model"].forEach((name) => require("../assets/js/" + name + ".js"));
["maps", "spots", "island"].forEach((name) => require("../assets/islands/home/" + name + ".js"));
const IA = /** @type {any} */ (globalThis).InselAdventure;

/** A new one, as it is before the game changes anything on it. @returns {any} */
function theIsland() {
    return new IA.TerrainModel(new IA.GameConfig(IA.GameConfig.ISLAND));
}

module.exports = { theIsland };
