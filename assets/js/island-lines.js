/**
 * Insel Adventure - reads assets/islands/<island>/lines.js: coast, water, trails and sights as they lie on the finished
 * island, in metres from its middle (x east, z south). What each entry means is said there.
 *
 * No DOM and no Three.js in here.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /** East, south, and for rivers the height of the bed and how far along it is, 0 at the source to 1 at the mouth. @typedef {number[]} Point */
    /**
     * @typedef {{ name: string, valley: number, width: number, dry?: boolean, joins?: string, fords: Point[], path: Point[] }} River
     * @typedef {{ x: number, z: number, bed: number, prog: number, half: number }} Station
     */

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
                throw new Error("lines.js: seen from the middle of the island the coast has to go round once, without turning back at " + point.x + ", " + point.z);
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

    /** The course of a river. Without a fourth number a point is as far along as its share of the length. @param {River} river @returns {Station[]} */
    function course({ path }) {
        let long = 0;
        const along = path.map(([x = 0, z = 0], i) => {
            const [px = x, pz = z] = path[i - 1] || [];
            return long += Math.hypot(x - px, z - pz);
        });
        let low = Infinity;
        return path.map(([x = 0, z = 0, bed = 0, prog], i) => {
            low = Math.min(low, bed);   // water only flows downhill
            return { x, z, bed: low, prog: prog ?? (along[i] || 0) / (long || 1), half: 6 };
        });
    }

    InselAdventure.IslandLines = { coastTable, course };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.IslandLines;
    }
})(typeof window !== "undefined" ? window : globalThis);
