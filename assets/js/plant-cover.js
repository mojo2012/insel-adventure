/**
 * Insel Adventure - how densely forest and tall grass cover the island.
 *
 * Both are grey pictures, white is as dense as it gets: assets/islands/home/forest.png with a point every 12 m,
 * tall-grass.png with one for every corner of the ground (island-maps.js). They were made by the rules in here from
 * data/planting.js; an island without pictures still follows the rules. What must stay free (places, water,
 * paths, rocks) stays free whatever is painted.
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
    const { clamp, smooth } = InselAdventure.MathUtils;

    /** Metres between two points of forest.png; the trees of the forest ask at just these points. */
    const FOREST_STEP = 12;

    /** 0 at the first end of a pair in the data, 1 at the second. @param {number[]} pair @param {number} value */
    function full(pair, value) {
        return smooth(pair[0], pair[1], value);
    }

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
            return this.forest ? this.forest.at(x, z) : this.forestByRule(x, z);
        }

        /** Tall grass from 0 to 1, as far as the ground there is a meadow (meadow.js). @param {number} x @param {number} z */
        tallGrassAt(x, z) {
            return this.tallGrass ? this.tallGrass.at(x, z) : this.tallGrassByRule(x, z);
        }

        /**
         * Core forest reaches 1; meadows, cliffs, water, trails, fords, the start and the sights are carved out.
         * @param {number} x @param {number} z
         */
        forestByRule(x, z) {
            const land = this.land, config = land.config, rule = InselAdventure.GameData.planting.forest, tall = config.heightScale;
            const h = land.groundHeightAt(x, z);
            const d = land.coastDistance(x, z);
            if (h < rule.height[0] || h > rule.treeLine[0] * tall || d > rule.coast[0]) {
                return 0;
            }
            if (land.inLake(x, z, rule.lake)) {
                return 0;
            }

            const moisture = land.moistureAt(x, z);
            let mask = full(rule.height, h) *
        (1 - smooth(rule.treeLine[1] * tall, rule.treeLine[0] * tall, h));
            const pineCountry = smooth(rule.pines[0] * tall, rule.pines[1] * tall, h) +
        (z < -rule.north.beyond * config.scale ? rule.north.more : 0);
            mask *= rule.dryFloor + (1 - rule.dryFloor) * Math.max(
                full(rule.moist, moisture), clamp(pineCountry, 0, 1));
            mask *= 1 - smooth(rule.slope[1], rule.slope[0], land.slopeAt(x, z));
            mask *= rule.coastFloor + (1 - rule.coastFloor) * full(rule.coast, d);
            // The low beach band belongs to the palms: streamed broadleaf and
            // pine forest starts behind it instead of mixing into the palm
            // groves. Measured in metres from the shoreline so the band is
            // the same on every island size; high cliff coasts (h above the
            // fade) keep their forest right up to the edge.
            const shore = land.shoreDistance(x, z);
            mask *= 1 - (1 - full(rule.beach.shore, shore)) *
        (1 - full(rule.beach.height, h)) * rule.beach.share;

            const river = land.riverInfo(x, z);
            if (river) {
                mask *= full(rule.river, river.dist);
            }
            const volcanoDistance = Math.hypot(x - land.volcano.x, z - land.volcano.z);
            mask *= smooth(land.volcano.r * rule.volcano[0], land.volcano.r * rule.volcano[1], volcanoDistance);
            mask *= full(rule.start, Math.hypot(x - land.spawn.x, z - land.spawn.z));
            mask *= rule.trailFloor + (1 - rule.trailFloor) * full(rule.trail, land.trailDistanceAt(x, z));

            for (const landmark of land.landmarks) {
                mask *= full(rule.sights, Math.hypot(x - landmark.x, z - landmark.z));
            }
            for (const { fords } of land.rivers) {
                for (const ford of fords || []) {
                    mask *= full(rule.fords, Math.hypot(x - ford[0], z - ford[1]));
                }
            }

            // Large clearing patches keep meadows and sight lines in the forest.
            const clearing = land.noise.value(
                x / config.scale * rule.clearing.scale + 61.0,
                z / config.scale * rule.clearing.scale + 17.0);
            mask *= rule.clearing.floor + (1 - rule.clearing.floor) * full(rule.clearing.patch, clearing);
            return clamp(mask, 0, 1);
        }

        /**
         * Wide patches in open, gentle country below the mountains, most of them near rivers and lakes.
         * @param {number} x @param {number} z
         */
        tallGrassByRule(x, z) {
            const land = this.land, rule = InselAdventure.GameData.planting.tallGrass, { patch } = rule, { scale, heightScale } = land.config;
            const noise = (/** @type {number} */ size, /** @type {number} */ ox, /** @type {number} */ oz) =>
                land.noise.value((x * size + ox) / scale, (z * size + oz) / scale);
            const thick = noise(patch.large, 91.3, 17.9) + patch.share * noise(patch.small, 5.7, 33.1), h = land.groundHeightAt(x, z);
            if (thick + rule.wet < patch.from[0] || h < rule.height[0] || h > rule.height[1] * heightScale) {
                return 0;
            }
            const river = land.riverInfo(x, z);
            let wet = river && !river.dry ? full(rule.river, river.dist) : 0;
            for (const lake of land.lakes) {
                wet = Math.max(wet, full(rule.lake, Math.hypot(x - lake.x, z - lake.z) - lake.r));
            }
            const amount = full(patch.from, thick + wet * rule.wet);
            if (amount <= 0 || Math.hypot(x - land.volcano.x, z - land.volcano.z) < land.volcano.r * rule.volcano) {
                return 0;
            }
            return amount * full(rule.start, Math.hypot(x - land.spawn.x, z - land.spawn.z)) * full(rule.trail, land.trailDistanceAt(x, z)) *
                full(rule.slope, land.slopeAt(x, z));
        }
    }

    PlantCover.FOREST_STEP = FOREST_STEP;
    InselAdventure.PlantCover = PlantCover;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.PlantCover;
    }
})(typeof window !== "undefined" ? window : globalThis);
