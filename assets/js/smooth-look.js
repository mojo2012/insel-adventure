/**
 * Insel Adventure - looking around without steps.
 *
 * A mouse counts in whole steps, and one of them turns the picture by several pixels. Moved slowly
 * and aslant it counts now one to the side, now one up: a staircase. So the view follows softly,
 * both directions by the same share, which makes one line of it. The more there is to follow, the
 * quicker it is: a fast turn stays direct. Nothing gets lost, the view always arrives.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    class SmoothLook {
        /** @param {{ calm: number, quick: number, many: number, rest: number }} rules data/camera.js */
        constructor(rules) {
            this.rules = rules; this.x = 0; this.y = 0;
        }
        /** The mouse or a finger moved by so much. @param {number} x @param {number} y */
        add(x, y) {
            this.x += x; this.y += y;
        }
        /** What was not followed yet is forgotten. */
        stop() {
            this.x = this.y = 0;
        }
        /** How far to turn in this picture. @param {number} dt seconds @returns {{ x: number, y: number }} */
        step(dt) {
            const { calm, quick, many, rest } = this.rules, left = Math.hypot(this.x, this.y);
            const time = calm + (quick - calm) * Math.min(1, left / many), share = left < rest ? 1 : 1 - Math.exp(-dt / time);
            const go = { x: this.x * share, y: this.y * share };
            this.x -= go.x; this.y -= go.y;
            return go;
        }
    }

    InselAdventure.SmoothLook = SmoothLook;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = SmoothLook;
    }
})(typeof window !== "undefined" ? window : globalThis);
