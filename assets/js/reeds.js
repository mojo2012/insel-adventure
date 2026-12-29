/**
 * Insel Adventure - reeds that can be cut, and whatever else grows in clumps.
 *
 * ReedBeds remembers which clumps were cut and when they have grown back. How much one gives and
 * how long that takes says its kind (InClumps in abilities/stands.js).
 * Times are absolute game hours. No DOM, no Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    if (typeof require === "function" && !(InselAdventure.WildAbilities && InselAdventure.WildAbilities.InClumps)) {
        require("./wilds/stands.js");
    }
    const CELL = 8;   // metres; no kind reaches further

    /** @param {string} kind @returns {any} */
    function rules(kind) {
        return InselAdventure.Wilds.settings(kind, InselAdventure.WildAbilities.InClumps);
    }

    class ReedBeds {
        constructor() {
            this.clumps = []; this.grid = new Map(); this.cutAt = new Map();
        }
        /** kind: a class of wilds/; entries: whatever the view needs to show the clump. Returns its id. @param {number} x @param {number} z @param {string} kind @param {any[]} [entries] */
        add(x, z, kind, entries) {
            const id = this.clumps.length, key = Math.floor(x / CELL) + "," + Math.floor(z / CELL);
            this.clumps.push({ id: id, x: x, z: z, kind: kind, rules: rules(kind), entries: entries || [] });
            if (!this.grid.has(key)) {
                this.grid.set(key, []);
            }
            this.grid.get(key).push(this.clumps[id]);
            return id;
        }
        isCut(id) {
            return this.cutAt.has(id);
        }
        /** Closest clump that still stands and is within the reach of its kind, or null. */
        nearest(x, z) {
            let best = null, bestD = Infinity;
            const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
            for (let i = cx - 1; i <= cx + 1; i++) {
                for (let j = cz - 1; j <= cz + 1; j++) {
                    (this.grid.get(i + "," + j) || []).forEach((clump) => {
                        const d = Math.hypot(clump.x - x, clump.z - z);
                        if (d < bestD && d < clump.rules.reach && !clump.gone && !this.cutAt.has(clump.id)) {
                            best = clump; bestD = d;
                        }
                    });
                }
            }
            return best;
        }
        /** Cut a clump; returns how many of its item it gives. */
        cut(id, now) {
            if (!this.clumps[id] || this.cutAt.has(id)) {
                return 0;
            }
            this.cutAt.set(id, now);
            return this.clumps[id].rules.gives;
        }
        /** Clumps that have grown back since the last call. */
        regrown(now) {
            const list = [];
            this.cutAt.forEach((at, id) => {
                if (now - at >= this.clumps[id].rules.backHours) {
                    list.push(id);
                }
            });
            list.forEach((id) => {
                this.cutAt.delete(id);
            });
            return list.map((id) => {
                return this.clumps[id];
            });
        }
        /** Lets everything stand again; returns the clumps that were cut. */
        reset() {
            const list = Array.from(this.cutAt.keys(), (id) => {
                return this.clumps[id];
            });
            this.cutAt.clear();
            return list;
        }
        /** [[clump id, hour], ...] */
        serialize() {
            return Array.from(this.cutAt, function (e) {
                return [e[0], Math.round(e[1] * 10) / 10];
            });
        }
        /** Returns the clumps that are cut. */
        restore(list, now) {
            this.cutAt.clear();
            (Array.isArray(list) ? list : []).forEach((e) => {
                if (!Array.isArray(e) || !this.clumps[e[0]] || typeof e[1] !== "number") {
                    return;
                }
                if (e[1] <= now + 1 && now - e[1] < this.clumps[e[0]].rules.backHours) {
                    this.cutAt.set(e[0], e[1]);
                }
            });
            return Array.from(this.cutAt.keys(), (id) => {
                return this.clumps[id];
            });
        }
    }

    InselAdventure.ReedBeds = ReedBeds;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { ReedBeds: ReedBeds };
    }
})(typeof window !== "undefined" ? window : globalThis);
