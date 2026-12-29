/**
 * Insel Adventure - standing, crouching and lying.
 *
 * low runs from 0 (upright) over 1 (crouched) to 2 (flat on the belly) and
 * follows the wanted stance over time; everything else depends on it: pace,
 * height of the eyes and the body, noise and hold in the wind. Free of DOM
 * and Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /* Values upright, crouched and lying. */
    const PACE = [1, 0.42, 0.17];
    const HEIGHT = [1.65, 1.12, 0.52];
    const EYE = [1.62, 1.10, 0.38];
    const NOISE = [1, 0.5, 0.3];
    const WIND = [1, 0.6, 0.2];
    /** Seconds from upright to crouched and from crouched to lying. */
    const TIME = [0.40, 0.90];

    class Stance {
        constructor() {
            /** @type {number} */ this.want;
            this.reset();
        }
        reset() {
            this.want = 0; this.low = 0;
        }
        /** Wanted stance: 0 upright, 1 crouched, 2 lying. */
        set(want) {
            this.want = Math.max(0, Math.min(2, want));
        }
        /** Lowest stance needed below a ceiling of this height. */
        static needed(room) {
            return room < HEIGHT[1] ? 2 : room < HEIGHT[0] ? 1 : 0;
        }
        /** Moves towards the wanted stance; room: free height above the feet. */
        step(dt, room) {
            const goal = Math.max(this.want, Stance.needed(room == null ? Infinity : room));
            let left = dt;
            while (left > 1e-6 && this.low !== goal) {
                const down = goal > this.low, part = down ? Math.floor(this.low) : Math.ceil(this.low) - 1;
                const end = down ? Math.min(goal, part + 1) : Math.max(goal, part), need = Math.abs(end - this.low) * TIME[part];
                if (need <= left) {
                    this.low = end; left -= need;
                } else {
                    this.low += (down ? 1 : -1) * left / TIME[part]; left = 0;
                }
            }
        }
        static at(values, low) {
            const i = low < 1 ? 0 : 1; return values[i] + (values[i + 1] - values[i]) * (low - i);
        }
        get pace() {
            return Stance.at(PACE, this.low);
        }
        /** Height for collisions: the wanted one counts once the body is down. */
        get height() {
            return Stance.at(HEIGHT, this.low);
        }
        get eye() {
            return Stance.at(EYE, this.low);
        }
        get noise() {
            return Stance.at(NOISE, this.low);
        }
        get wind() {
            return Stance.at(WIND, this.low);
        }
    }

    InselAdventure.Stance = Stance;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = Stance;
    }
})(typeof window !== "undefined" ? window : globalThis);
