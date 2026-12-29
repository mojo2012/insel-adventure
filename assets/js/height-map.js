/**
 * Insel Adventure - the ground of the island as a map of heights.
 *
 * assets/islands/<island>/ground.png is a grey picture with 16 bit: one point for every corner of the grid the
 * ground is made of, black the deepest and white the highest (ground in data/world.js says how many metres that is).
 * tools/height-map.js packs it into ground.js, because the page may not read the points of a picture
 * when it is opened from the disk.
 *
 * Packed is what is left when every point is guessed from its three neighbours above and to the left: mostly small
 * numbers of one byte. Seven bits a byte, the lowest first, the eighth says that more follow; odd numbers are
 * negative. All that as base64. No DOM and no Three.js in here.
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
        for (let i = 0; i < greys.length; i++) {
            const by = (greys[i] || 0) - guess(greys, i, points);
            let left = by < 0 ? -by * 2 - 1 : by * 2;
            while (left > 127) {
                bytes.push(left % 128 + 128);
                left = Math.floor(left / 128);
            }
            bytes.push(left);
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
        for (let i = 0; i < greys.length; i++) {
            let by = 0, worth = 1, byte = 128;
            while (byte > 127) {
                if (at >= text.length) {
                    throw new Error("height map: it ends too early");
                }
                byte = text.charCodeAt(at++);
                by += byte % 128 * worth; worth *= 128;
            }
            greys[i] = guess(greys, i, points) + (by % 2 ? -(by + 1) / 2 : by / 2);
        }
        if (at !== text.length) {
            throw new Error("height map: it has more points than " + points + " x " + points);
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

    InselAdventure.HeightMap = { pack, unpack, heights, greys };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.HeightMap;
    }
})(typeof window !== "undefined" ? window : globalThis);
