/**
 * Insel Adventure - simpler triangles for distant ground.
 *
 * TerrainTiles picks triangles from the shared height grid. A coarse tile uses
 * only every second or fourth grid point inside but all of them along its
 * border, so that it meets a finer neighbour without gaps. Pure logic.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    class TerrainTiles {
    /**
     * Indices of a tile. tile: { x, z, size } in grid cells, row: points per
     * grid row, stride: 1, 2 or 4 cells per side of a square.
     */
        static indices(tile, row, stride) {
            const out = [], x1 = tile.x + tile.size, z1 = tile.z + tile.size;
            for (let z = tile.z; z < z1; z += stride) {
                for (let x = tile.x; x < x1; x += stride) {
                    const a = z * row + x, b = a + stride, c = a + row * stride, d = c + stride;
                    const west = x === tile.x, north = z === tile.z, east = x + stride === x1, south = z + stride === z1;
                    if (stride === 1 || !(west || north || east || south)) {
                        out.push(a, c, b, b, c, d);
                        continue;
                    }
                    /* A fan around the middle, through every point on the border. */
                    const ring = [];
                    for (let k = 0; k < stride; k++) {
                        if (!k || west) {
                            ring.push(a + k * row);
                        }
                    }
                    for (let k = 0; k < stride; k++) {
                        if (!k || south) {
                            ring.push(c + k);
                        }
                    }
                    for (let k = 0; k < stride; k++) {
                        if (!k || east) {
                            ring.push(d - k * row);
                        }
                    }
                    for (let k = 0; k < stride; k++) {
                        if (!k || north) {
                            ring.push(b - k);
                        }
                    }
                    const middle = a + (row + 1) * stride / 2;
                    for (let k = 0; k < ring.length; k++) {
                        out.push(middle, ring[k], ring[(k + 1) % ring.length]);
                    }
                }
            }
            return out;
        }
        /** Greatest height the coarse squares are off, in metres. */
        static error(tile, row, stride, heights) {
            let worst = 0;
            for (let z = tile.z; z < tile.z + tile.size; z += stride) {
                for (let x = tile.x; x < tile.x + tile.size; x += stride) {
                    const a = z * row + x, ha = heights[a], hb = heights[a + stride], hc = heights[a + row * stride], hd = heights[a + (row + 1) * stride];
                    for (let j = 0; j <= stride; j++) {
                        for (let i = 0; i <= stride; i++) {
                            const u = i / stride, v = j / stride;
                            const flat = u + v <= 1 ? ha + (hb - ha) * u + (hc - ha) * v : hd + (hc - hd) * (1 - u) + (hb - hd) * (1 - v);
                            worst = Math.max(worst, Math.abs(heights[a + j * row + i] - flat));
                        }
                    }
                }
            }
            return worst;
        }
        /** Distance from which an error of that many metres is lost on the screen. */
        static reach(error) {
            return Math.max(180, error * 420);
        }
        /** Which of the levels [{ from }], finest first, fits the distance. */
        static pick(levels, distance) {
            for (let i = levels.length - 1; i > 0; i--) {
                if (distance >= levels[i].from) {
                    return i;
                }
            }
            return 0;
        }
    }
    InselAdventure.TerrainTiles = TerrainTiles;
})(typeof window !== "undefined" ? window : globalThis);
