/**
 * Insel Adventure - reads assets/islands/<island>/island.js: the coast as it lies on the finished
 * island, in metres from its middle (x east, z south). Everything else in there is read by terrain-model.js.
 *
 * No DOM and no Three.js in here.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /** East and south. @typedef {number[]} Point */

    /**
     * How far the coast is from the middle in every direction, from west over north and east back to west.
     * @param {Point[]} coast its points, once around in the same sense @param {number} steps how many directions
     */
    function coastTable(coast, steps) {
        const around = coast.map(([x = 0, z = 0]) => ({ x, z, angle: Math.atan2(z, x) }));
        const first = around.reduce((least, point, i) => point.angle < (around[least]?.angle ?? Infinity) ? i : least, 0);
        const line = around.slice(first).concat(around.slice(0, first));
        line.forEach((point, i) => {
            if (i && point.angle <= (line[i - 1]?.angle ?? 0)) {
                throw new Error("island.js: seen from the middle of the island the coast has to go round once, without turning back at " + point.x + ", " + point.z);
            }
        });
        const table = new Float32Array(steps + 1), count = line.length;
        for (let i = 0, next = 0; i <= steps; i++) {
            const angle = i / steps * 2 * Math.PI - Math.PI, dx = Math.cos(angle), dz = Math.sin(angle);
            while (next < count && (line[next]?.angle ?? 0) < angle) {
                next++;
            }
            const a = line[(next + count - 1) % count], b = line[next % count];
            if (a && b) {
                table[i] = (a.x * b.z - a.z * b.x) / (dx * (b.z - a.z) - dz * (b.x - a.x));
            }
        }
        return table;
    }

    InselAdventure.IslandCoast = { coastTable };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.IslandCoast;
    }
})(typeof window !== "undefined" ? window : globalThis);
