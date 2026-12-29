/**
 * Insel Adventure - puts what grows and lies on the island into its place, out of the list of the island.
 *
 * The list (assets/islands/<island>/planting.js) says for every tree, stone and pile what it is, where it stands, how large
 * it is and a number, its seed: all that is random about it (turn, limbs, colour) is drawn from the seed,
 * so the same line always makes the same tree. How a thing is built says a way of planting, which the file that
 * builds it teaches with teach(). sow() then plants what the list has for the ways known by now.
 *
 * An island without a list is planted by the rules (data/planting.js): they look for places and call plant()
 * themselves. What came out of it can be written() as a list, that is what tools/plant-island.js does.
 *
 * No DOM and no Three.js in here.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.SeededRandom) {
        require("./core.js");
    }
    const { SeededRandom } = InselAdventure;

    /** @typedef {"x" | "z" | "size" | "turn" | "look" | "seed"} Column */
    /**
     * One thing: size in metres or as a factor, as its way wants it; look: which of several shapes or colours; turn in radians.
     * @typedef {{ x: number, z: number, size: number, turn: number, look: number, seed: number }} Spot
     */
    /**
     * A row of things of one kind; form: which of the forms, where a kind has several.
     * @typedef {{ way: string, kind?: string, form?: number, at: number[] }} Group
     */
    /** @typedef {(spot: Spot, kind: string, form: number) => any} Build */
    /** @typedef {(() => number) & { state?: () => number }} Source */
    /** @typedef {{ way: string, kind: string, form: number, spot: Spot, entries: { dropped?: boolean }[] }} Planted */

    const /** @type {Column[]} */ USUAL = ["x", "z", "size", "seed"];
    /** Digits after the point; the place is given to the centimetre. */
    const DIGITS = { x: 2, z: 2, size: 3, turn: 3, look: 0, seed: 0 };

    /** @param {number} value @param {number} digits */
    function rounded(value, digits) {
        return Number(value.toFixed(digits)) || 0;
    }
    /** To the centimetre, but in the same tenth of a metre as before: the colour of a tree goes by that. @param {number} value */
    function place(value) {
        const near = rounded(value, 2), tenth = Math.round(value * 10);
        return Math.round(near * 10) === tenth ? near : rounded(near + (value > near ? 0.01 : -0.01), 2);
    }

    /** @param {number[]} at @param {number} i @param {Column[]} columns @returns {Spot} */
    function spotAt(at, i, columns) {
        const spot = { x: 0, z: 0, size: 1, turn: 0, look: 0, seed: 0 };
        columns.forEach((column, k) => {
            spot[column] = at[i + k] || 0;
        });
        return spot;
    }

    class Planter {
        /** @param {{ rng: Source }} shared the random numbers everybody draws from @param {Group[] | undefined} list of this island */
        constructor(shared, list) {
            this.shared = shared; this.list = list;
            /** @type {Map<string, { build: Build, columns: Column[] }>} */
            this.ways = new Map();
            /** @type {Set<Group>} */
            this.sown = new Set();
            /** @type {Planted[]} */
            this.planted = [];
            /** @type {Planted | null} */
            this.current = null;
        }
        /** Is the island planted from its list? Then the rules rest. */
        get listed() {
            return !!this.list;
        }
        /** How things of a way are built, and which numbers of them are in the list. @param {string} way @param {Build} build @param {Column[]} [columns] */
        teach(way, build, columns = USUAL) {
            this.ways.set(way, { build, columns });
        }
        /** @param {string} way */
        way(way) {
            const known = this.ways.get(way);
            if (!known) {
                throw new Error("planting: nobody knows how to plant \"" + way + "\"");
            }
            return known;
        }
        /**
         * Plants one thing by the rules. random: where its numbers come from, if not from the shared ones.
         * @param {string} way @param {Partial<Spot> & { x: number, z: number }} spot
         * @param {{ kind?: string, form?: number, random?: Source }} [more]
         */
        plant(way, spot, { kind = "", form = 0, random = this.shared.rng } = {}) {
            const { build } = this.way(way), seed = random.state ? random.state() >>> 0 : 0;
            const /** @type {Planted} */ planted = { way, kind, form, spot: { size: 1, turn: 0, look: 0, ...spot, seed }, entries: [] };
            this.planted.push(planted);
            this.current = planted;
            try {
                return this.drawing(random, () => build(planted.spot, kind, form));
            } finally {
                this.current = null;
            }
        }
        /** Everybody draws from this source meanwhile. @template T @param {Source} random @param {() => T} work @returns {T} */
        drawing(random, work) {
            const usual = this.shared.rng;
            this.shared.rng = random;
            try {
                return work();
            } finally {
                this.shared.rng = usual;
            }
        }
        /** A part of what is being planted now: gone once all its parts were taken away again. @param {{ dropped?: boolean }} entry */
        made(entry) {
            if (this.current) {
                this.current.entries.push(entry);
            }
        }
        /** Plants what is in the list for the ways known by now, each group once. */
        sow() {
            (this.list || []).forEach((group) => {
                if (this.sown.has(group) || !this.ways.has(group.way)) {
                    return;
                }
                this.sown.add(group);
                const { build, columns } = this.way(group.way), { at, kind = "", form = 0 } = group;
                if (at.length % columns.length) {
                    throw new Error("planting: " + group.way + " " + kind + " needs " + columns.join(", ") + " for each");
                }
                for (let i = 0; i < at.length; i += columns.length) {
                    const spot = spotAt(at, i, columns);
                    this.drawing(SeededRandom.source(spot.seed), () => build(spot, kind, form));
                }
            });
        }
        /** Everything of one way in the list, in its order. @param {string} way @returns {Spot[]} */
        spots(way) {
            const { columns } = this.way(way);
            return (this.list || []).filter((group) => group.way === way).flatMap(({ at }) => {
                const out = [];
                for (let i = 0; i < at.length; i += columns.length) {
                    out.push(spotAt(at, i, columns));
                }
                return out;
            });
        }
        /** Ways of the list that nobody taught: a word misspelt, or meant for a mod that is missing. @returns {string[]} */
        unknown() {
            return [...new Set((this.list || []).map((group) => group.way))].filter((way) => !this.ways.has(way));
        }
        /** What the rules planted and is still there, as a list. @returns {Group[]} */
        written() {
            const /** @type {Map<string, Group>} */ groups = new Map();
            this.planted.forEach(({ way, kind, form, spot, entries }) => {
                if (entries.length && entries.every((entry) => entry.dropped)) {
                    return;
                }
                const key = [way, kind, form].join("|");
                let group = groups.get(key);
                if (!group) {
                    group = Object.assign({ way }, kind && { kind }, form && { form }, { at: [] });
                    groups.set(key, group);
                }
                for (const column of this.way(way).columns) {
                    group.at.push(column === "x" || column === "z" ? place(spot[column]) : rounded(spot[column], DIGITS[column]));
                }
            });
            return [...groups.values()];
        }
    }

    InselAdventure.Planter = Planter;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = Planter;
    }
})(typeof window !== "undefined" ? window : globalThis);
