/**
 * Insel Adventure - how densely forest and tall grass cover the island.
 *
 * Both are grey pictures, white is as dense as it gets: assets/islands/home/forest.png with a point every 12 m,
 * tall-grass.png with one for every corner of the ground (island-maps.js). Without a picture nothing grows.
 * What must stay free (places, water, paths, rocks) stays free whatever is painted.
 *
 * No DOM and no Three.js in here.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.IslandMaps) {
        require("./island-maps.js");
    }

    /** Metres between two points of forest.png; the trees of the forest ask at just these points. */
    const FOREST_STEP = 12;

    class PlantCover {
        /** @param {any} land the TerrainModel */
        constructor(land) {
            this.land = land;
            const maps = land.painted && InselAdventure.GameData.maps || {}, { Shades } = InselAdventure.IslandMaps;
            /** @type {{ at(x: number, z: number): number } | null} */
            this.forest = maps.forest ? new Shades(maps.forest, FOREST_STEP) : null;
            /** @type {{ at(x: number, z: number): number } | null} */
            this.tallGrass = maps.tallGrass ? new Shades(maps.tallGrass, land.terrainStep) : null;
        }

        /** Points a side of forest.png: one in the middle of the island, and as many as the ground is wide. @param {any} land */
        static forestPoints(land) {
            return 2 * Math.ceil(land.terrainSize / 2 / FOREST_STEP) + 1;
        }

        /** Forest from 0 to 1, the full density of the game. @param {number} x @param {number} z */
        forestAt(x, z) {
            const places = this.land.places;
            if (places && places.reserved(x, z, 3)) {
                return 0;
            }
            return this.forest ? this.forest.at(x, z) : 0;
        }

        /** Tall grass from 0 to 1, as far as the ground there is a meadow (meadow.js). @param {number} x @param {number} z */
        tallGrassAt(x, z) {
            return this.tallGrass ? this.tallGrass.at(x, z) : 0;
        }
    }

    PlantCover.FOREST_STEP = FOREST_STEP;
    InselAdventure.PlantCover = PlantCover;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.PlantCover;
    }
})(typeof window !== "undefined" ? window : globalThis);
