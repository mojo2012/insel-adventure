/**
 * Insel Adventure - what the ground of the island is made of: grass, sand and stones, snow.
 *
 * One value from 0 to 1 for every corner of the grid the ground is made of, from the pictures soil.png
 * (red: sand and stones, green: grass, blue: gravel) and snow.png in assets/islands/home/ (island-maps.js). Blue, and
 * wet.png with mud, morass and bog, belong to soft-ground.js.
 *
 * What colour the ground has is up to island-ground.js: it goes by height, slope and water. usual() says how much grass
 * and stones such a colour stands for, so that the colour goes along where the pictures want something else.
 *
 * No DOM and no Three.js in here.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const { smooth } = InselAdventure.MathUtils;

    /** 0 at the first end of a pair in the data, 1 at the second. @param {number[]} pair @param {number} value @param {number} [scale] of the pair */
    function full([from = 0, to = 0], value, scale = 1) {
        return smooth(from * scale, to * scale, value);
    }

    /**
     * What there is at a corner of the grid.
     * loose: sand, scree, stones, as far as no grass covers them. scree: fallen from the great cliff, counted in loose already.
     * @typedef {{ meadow: number, loose: number, scree: number }} Kinds
     */
    /**
     * Where a corner lies. hx, hz: how much higher the next ones east and south are; river: what riverInfo says; volcano: metres from its middle.
     * @typedef {{ i: number, x: number, z: number, h: number, hx: number, hz: number, slope: number, river: any, volcano: number }} Spot
     */

    class Soil {
        /** @param {any} land the TerrainModel */
        constructor(land) {
            this.land = land;
            const maps = land.painted && InselAdventure.GameData.maps || {}, open = (/** @type {any} */ map) => map ? InselAdventure.IslandMaps.unpack(map).greys : new Uint16Array(0);
            /** @type {{ meadow: Uint16Array, loose: Uint16Array, snow: Uint16Array }} */
            this.painted = { meadow: open(maps.meadow), loose: open(maps.loose), snow: open(maps.snow) };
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

        /** What the pictures say; without them there is nothing. @param {number} i @returns {{ meadow: number, loose: number, snow: number }} */
        paintedAt(i) {
            const { painted } = this;
            return { meadow: (painted.meadow[i] || 0) / 255, loose: (painted.loose[i] || 0) / 255, snow: (painted.snow[i] || 0) / 255 };
        }

        /** How much of each a place like this has by its height, slope and water (data/planting.js). @param {Spot} spot @returns {Kinds} */
        usual({ i, x, z, h, slope, river, volcano: away }) {
            const { land } = this, { volcano, heights } = land, row = land.terrainSegments + 1, tall = land.config.heightScale;
            const { grass, beach, steep, bank, scree: fallen, top, volcano: ash } = InselAdventure.GameData.planting.soil;
            const atBank = river && river.dist < river.valley * bank.valley && h < river.bed + bank.above;
            /* Scree instead of meadow where the cliff wall meets the ledge. */
            let scree = 0;
            if (land.places.cliffFoot(x, z)) {
                let rise = 0;
                for (let nb = 0; nb < 9; nb++) {
                    rise = Math.max(rise, heights[i + (nb % 3 - 1) + (Math.floor(nb / 3) - 1) * row] - h);
                }
                scree = full(fallen.rise, rise);
            }
            let meadow = full(grass.height, h) * (1 - full(grass.top, h, tall)) * (1 - full(grass.slope, slope));
            if (away < volcano.r) {
                const { scale, east, south, share } = ash.ragged;
                meadow *= full(ash.grass, away / volcano.r + share * this.noise(x * scale + east, z * scale + south));
            }
            if (atBank) {
                meadow *= bank.grass;
            }
            meadow *= 1 - scree * fallen.lessGrass;
            let loose = Math.max(h < beach.height ? beach.loose : 0, full(steep.slope, slope) * steep.loose);
            if (atBank && h > bank.deepest) {
                loose = Math.max(loose, bank.loose);
            }
            if (away < volcano.r * ash.stones[0] && h > beach.height) {
                loose = Math.max(loose, full(ash.stones, away, volcano.r) * ash.loose);
            }
            loose = Math.max(loose, scree * fallen.loose);
            if (h > top.height[0] * tall) {
                loose *= 1 - full(top.height, h, tall) * top.less;
            }
            return { meadow, loose, scree };
        }
    }

    InselAdventure.Soil = Soil;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Soil;
    }
})(typeof window !== "undefined" ? window : globalThis);
