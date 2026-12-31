/**
 * Insel Adventure - looking around without steps.
 *
 * A mouse counts in whole steps, and one of them turns the picture by several pixels. Moved slowly
 * and aslant it counts now one to the side, now one up: a staircase. So a slow mouse turns the view
 * only a little for each count, like the pointer on a desktop, and a quick one all the way.
 * What is left of the steps the view follows softly,
 * both directions by the same share, which makes one line of it. The more there is to follow, the
 * quicker it is: a fast turn stays direct. Nothing gets lost, the view always arrives.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    class SmoothLook {
        /** @param {{ calm: number, quick: number, many: number, rest: number, fine: { share: number, below: number, above: number, over: number } }} rules data/camera.js */
        constructor(rules) {
            this.rules = rules; this.x = 0; this.y = 0;
            this.pace = 0;   // counts of the mouse per second, of late
        }
        /** The mouse counted so much. @param {number} x @param {number} y @param {number} speed as chosen in the settings */
        addMouse(x, y, speed) {
            const { share, below, above, over } = this.rules.fine;
            this.pace += Math.hypot(x, y) / over;
            const full = Math.max(0, Math.min(1, (this.pace - below) / (above - below))), by = speed * (share + (1 - share) * full);
            this.add(x * by, y * by);
        }
        /** A finger moved by so much; the picture stays under it. @param {number} x @param {number} y */
        add(x, y) {
            this.x += x; this.y += y;
        }
        /** What was not followed yet is forgotten. */
        stop() {
            this.x = this.y = this.pace = 0;
        }
        /** How far to turn in this picture. @param {number} dt seconds @returns {{ x: number, y: number }} */
        step(dt) {
            this.pace *= Math.exp(-dt / this.rules.fine.over);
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
