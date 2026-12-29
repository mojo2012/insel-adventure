/**
 * Insel Adventure - the maps of the island: grey pictures in assets/islands/<island>/, north is up.
 *
 * ground.png is the ground as heights, with 16 bit: one point for every corner of the grid it is made of, black the
 * deepest and white the highest (ground in data/world.js says how many metres that is). forest.png and
 * tall-grass.png say how densely both cover it, with 8 bit (plant-cover.js); soil.png, wet.png
 * and snow.png, red, green and blue one map each, what the ground is made of (soil.js, soft-ground.js).
 * tools/island-maps.js packs them into
 * maps.js, because the page may not read the points of a picture when it is opened from the disk.
 *
 * Packed is what is left when every point is guessed from its three neighbours above and to the left: mostly small
 * numbers of one byte. Seven bits a byte, the lowest first, the eighth says that more follow; odd numbers are
 * negative. A zero is followed by how many more of them come. All that as base64. No DOM and no Three.js in here.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /** Greys of a picture, row by row from the north, and how many points a row has. @typedef {{ points: number, greys: Uint16Array }} Picture */
    /** @typedef {{ points: number, packed: string }} Packed */
    /** Metres of the darkest and the brightest grey. @typedef {{ black: number, white: number }} Range */

    const WHITE = 65535;

    /** What the neighbours let one expect. @param {Uint16Array} greys @param {number} i @param {number} points */
    function guess(greys, i, points) {
        const left = i % points ? greys[i - 1] || 0 : 0, up = i >= points ? greys[i - points] || 0 : 0;
        return i % points && i >= points ? left + up - (greys[i - points - 1] || 0) : left + up;
    }

    /** @param {Picture} picture @returns {Packed} */
    function pack({ points, greys }) {
        const /** @type {number[]} */ bytes = [];
        /** @param {number} left */
        function put(left) {
            for (; left > 127; left = Math.floor(left / 128)) {
                bytes.push(left % 128 + 128);
            }
            bytes.push(left);
        }
        const off = (/** @type {number} */ i) => (greys[i] || 0) - guess(greys, i, points);
        for (let i = 0; i < greys.length; i++) {
            const by = off(i), from = i;
            put(by < 0 ? -by * 2 - 1 : by * 2);
            if (!by) {
                while (i + 1 < greys.length && !off(i + 1)) {
                    i++;
                }
                put(i - from);
            }
        }
        let text = "";
        for (let i = 0; i < bytes.length; i += 8192) {
            text += String.fromCharCode(...bytes.slice(i, i + 8192));
        }
        return { points, packed: global.btoa(text) };
    }

    /** @param {Packed} map @returns {Picture} */
    function unpack({ points, packed }) {
        const text = global.atob(packed), greys = new Uint16Array(points * points);
        let at = 0;
        function take() {
            let by = 0, worth = 1, byte = 128;
            while (byte > 127) {
                if (at >= text.length) {
                    throw new Error("map of the island: it ends too early");
                }
                byte = text.charCodeAt(at++);
                by += byte % 128 * worth; worth *= 128;
            }
            return by;
        }
        let same = 0;
        for (let i = 0; i < greys.length; i++) {
            const by = same ? 0 : take();
            same = same ? same - 1 : by ? 0 : take();
            greys[i] = guess(greys, i, points) + (by % 2 ? -(by + 1) / 2 : by / 2);
        }
        if (at !== text.length || same) {
            throw new Error("map of the island: it has more points than " + points + " x " + points);
        }
        return { points, greys };
    }

    /** Metres above the sea for every point. @param {Packed} map @param {Range} range */
    function heights(map, { black, white }) {
        return Float32Array.from(unpack(map).greys, (grey) => black + grey * (white - black) / WHITE);
    }

    /** The greys for these heights; what is deeper or higher than the range is cut off. @param {ArrayLike<number>} metres @param {Range} range */
    function greys(metres, { black, white }) {
        return Uint16Array.from(metres, (height) => Math.max(0, Math.min(WHITE, Math.round((height - black) * WHITE / (white - black)))));
    }

    /** How dense something is, from a picture with 8 bit whose middle is the middle of the island. */
    class Shades {
        /** @param {Packed} map @param {number} step metres between two points */
        constructor(map, step) {
            this.greys = unpack(map).greys;
            this.points = map.points;
            this.step = step;
        }
        /** From 0, black, to 1, white; between the points evenly from one to the other. @param {number} x @param {number} z */
        at(x, z) {
            const { greys, points, step } = this, last = points - 1;
            const fx = Math.max(0, Math.min(last, x / step + last / 2)), fz = Math.max(0, Math.min(last, z / step + last / 2));
            const ix = Math.min(last - 1, Math.floor(fx)), iz = Math.min(last - 1, Math.floor(fz)), dx = fx - ix, dz = fz - iz, i = iz * points + ix;
            const north = (greys[i] || 0) * (1 - dx) + (greys[i + 1] || 0) * dx, south = (greys[i + points] || 0) * (1 - dx) + (greys[i + points + 1] || 0) * dx;
            return (north * (1 - dz) + south * dz) / 255;
        }
    }

    InselAdventure.IslandMaps = { pack, unpack, heights, greys, Shades };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.IslandMaps;
    }
})(typeof window !== "undefined" ? window : globalThis);
