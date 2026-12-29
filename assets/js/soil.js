/**
 * Insel Adventure - what the ground of the island is made of: grass, sand and stones, snow.
 *
 * One value from 0 to 1 for every corner of the grid the ground is made of. They come from the pictures soil.png
 * (red: sand and stones, green: grass, blue: gravel) and snow.png in assets/islands/home/ (island-maps.js), and those were
 * made by the rules in here; an island without pictures still follows the rules. Blue, and wet.png with mud, morass and
 * bog, belong to soft-ground.js. What colour the ground has is up to island-ground.js.
 *
 * No DOM and no Three.js in here.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const { smooth } = InselAdventure.MathUtils;

    /**
     * What there is at a corner of the grid.
     * loose: sand, scree, stones, as far as no grass covers them. scree: fallen from the great cliff, counted in loose already.
     * @typedef {{ meadow: number, loose: number, snow: number, scree: number }} Kinds
     */
    /**
     * Where a corner lies. hx, hz: how much higher the next ones east and south are; river: what riverInfo says; volcano: metres from its middle.
     * @typedef {{ i: number, x: number, z: number, h: number, hx: number, hz: number, slope: number, river: any, volcano: number }} Spot
     */

    class Soil {
        /** @param {any} land the TerrainModel */
        constructor(land) {
            this.land = land;
            const maps = land.painted && InselAdventure.GameData.maps || {}, open = (/** @type {any} */ map) => map ? InselAdventure.IslandMaps.unpack(map).greys : null;
            /** @type {{ meadow: Uint16Array, loose: Uint16Array, snow: Uint16Array } | null} */
            this.painted = maps.meadow && maps.loose && maps.snow ? { meadow: open(maps.meadow), loose: open(maps.loose), snow: open(maps.snow) } : null;
        }

        /** @param {number} x @param {number} z */
        noise(x, z) {
            const { noise, config } = this.land;
            return noise.value(x / config.scale, z / config.scale);
        }

        /** @param {number} i @returns {Spot} */
        spot(i) {
            const { land } = this, { heights, terrainSegments: last, terrainStep: step, terrainSize: size, volcano } = land, row = last + 1;
            const gx = i % row, gz = Math.floor(i / row), x = -size / 2 + gx * step, z = -size / 2 + gz * step, h = heights[i];
            const hx = heights[i + (gx < last ? 1 : -1)] - h, hz = heights[i + (gz < last ? row : -row)] - h;
            return { i, x, z, h, hx, hz, slope: Math.hypot(hx, hz) / step, river: land.riverInfo(x, z), volcano: Math.hypot(x - volcano.x, z - volcano.z) };
        }

        /** What the pictures say, or null without them. @param {number} i @returns {{ meadow: number, loose: number, snow: number } | null} */
        paintedAt(i) {
            const { painted } = this;
            return painted && { meadow: (painted.meadow[i] || 0) / 255, loose: (painted.loose[i] || 0) / 255, snow: (painted.snow[i] || 0) / 255 };
        }

        /** What would be there by the rules. @param {Spot} spot @returns {Kinds} */
        byRule({ i, x, z, h, slope, river, volcano: away }) {
            const { land } = this, { volcano, heights } = land, row = land.terrainSegments + 1, high = (/** @type {number} */ metres) => metres * land.config.heightScale;
            const bank = river && river.dist < river.valley * 0.62 && h < river.bed + 1.6;
            let snow = 0;
            if (h > high(150) && away > volcano.r * 0.92 && slope < 0.85) {
                /* Snow lies in hollows and on gentle ground; ribs stay bare. */
                const drift = 26 * this.noise(x * 0.018 + 5.0, z * 0.018 + 29.0) + 14 * this.noise(x * 0.055, z * 0.055 + 12.0);
                snow = smooth(high(150), high(190), h + high(drift)) * (1 - smooth(0.42, 0.72, slope));
            }
            /* Scree instead of meadow where the cliff wall meets the ledge. */
            let scree = 0;
            if (land.places.cliffFoot(x, z)) {
                let rise = 0;
                for (let nb = 0; nb < 9; nb++) {
                    rise = Math.max(rise, heights[i + (nb % 3 - 1) + (Math.floor(nb / 3) - 1) * row] - h);
                }
                scree = smooth(2, 6, rise);
            }
            /* Meadow only where grass really grows: high on the mountains, too,
               but not on beaches, truly steep faces, bare volcano or river gravel. */
            let meadow = smooth(1.7, 3.4, h) * (1 - smooth(high(196), high(248), h)) * (1 - smooth(2.6, 4.2, slope));   // grass holds until nearly vertical
            /* The volcano is bare further up; its foot is as green as the land around. */
            if (away < volcano.r) {
                const foot = InselAdventure.GameData.planting.volcano.grass;
                meadow *= smooth(foot[0], foot[1], away / volcano.r + 0.05 * this.noise(x * 0.021 + 9.0, z * 0.021 + 41.0));
            }
            if (bank) {
                meadow *= 0.12;
            }
            meadow *= 1 - scree * 0.35;
            let loose = Math.max(h < 2.3 ? 0.9 : 0, smooth(0.36, 0.7, slope) * 0.85);
            if (bank && h > -0.3) {
                loose = Math.max(loose, 0.9);
            }
            if (away < volcano.r * 1.04 && h > 2.3) {
                loose = Math.max(loose, smooth(volcano.r * 1.04, volcano.r * 0.62, away) * 0.7);
            }
            loose = Math.max(loose, scree * 0.9);
            if (h > high(150)) {
                loose *= 1 - smooth(high(150), high(178), h) * 0.85;
            }
            return { meadow, loose, snow, scree };
        }
    }

    InselAdventure.Soil = Soil;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Soil;
    }
})(typeof window !== "undefined" ? window : globalThis);
