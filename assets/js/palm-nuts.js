/**
 * Insel Adventure - ripe coconuts on the palms.
 *
 * Remembers which palms were picked and when those nuts are ripe again.
 * Times are absolute game hours. No DOM, no Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    class PalmNuts {
        constructor() {
            this.picked = new Map();
        }   // palm id -> hours at which each nut is ripe again
        /** Ripe nuts of a palm that carries `ripe` when nobody picks. */
        left(id, ripe, now) {
            return Math.max(0, Math.min(ripe, PalmNuts.MOST) - this.missing(id, now));
        }
        /** Nuts that were picked and have not grown back. */
        missing(id, now) {
            const times = (this.picked.get(id) || []).filter(function (at) {
                return at > now;
            });
            if (times.length) {
                this.picked.set(id, times);
            } else {
                this.picked.delete(id);
            }
            return times.length;
        }
        /** Pick one; false if none is ripe. */
        take(id, ripe, now) {
            if (this.left(id, ripe, now) < 1) {
                return false;
            }
            this.picked.set(id, (this.picked.get(id) || []).concat(now + PalmNuts.REGROW_HOURS));
            return true;
        }
        reset() {
            this.picked.clear();
        }
        /** [[palm id, hour, ...], ...] */
        serialize() {
            return Array.from(this.picked, function (entry) {
                return [entry[0]].concat(entry[1].map(function (at) {
                    return Math.round(at * 10) / 10;
                }));
            });
        }
        restore(list, now) {
            this.reset();
            if (!Array.isArray(list)) {
                return;
            }
            list.forEach((entry) => {
                if (!Array.isArray(entry) || !Number.isInteger(entry[0]) || entry[0] < 0) {
                    return;
                }
                const times = entry.slice(1, 1 + PalmNuts.MOST).filter(function (at) {
                    return typeof at === "number" && at > now && at <= now + PalmNuts.REGROW_HOURS + 1;
                });
                if (times.length) {
                    this.picked.set(entry[0], times);
                }
            });
        }
    }
    PalmNuts.MOST = 4;            // of one palm, however many hang there
    PalmNuts.REGROW_HOURS = 48;

    InselAdventure.PalmNuts = PalmNuts;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = PalmNuts;
    }
})(typeof window !== "undefined" ? window : globalThis);
