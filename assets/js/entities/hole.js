/** Insel Adventure - a hole dug with the shovel: for planting, for ground water, or filled in again. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function") {
        if (!(InselAdventure.GameData && InselAdventure.GameData.digging)) {
            require("../data/digging.js");
        }
        if (!(InselAdventure.Abilities && InselAdventure.Abilities.Hollow)) {
            require("../abilities/hollow.js");
        }
        if (!InselAdventure.Abilities.Growth) {
            require("../abilities/growth.js");
        }
    }
    const { Growth, Hollow, Seep } = InselAdventure.Abilities, { pit, seep } = InselAdventure.GameData.digging;

    const PATCH = 1, LEVEL = 2;   // in the save game

    /** @param {any} v @param {number} factor */
    function round(v, factor) {
        return v == null ? null : Math.round(v * factor) / factor;
    }

    class Hole extends InselAdventure.Entity {
        static id = "hole";
        static model = "parts/soil";
        static loose = true;
        static saveAs = "holes";
        static abilities = [
            new Growth({ seedling: 0.14, trunk: { tree: 0.44, palm: 0.44, bush: 0.34 }, solid: 0.4 }),
            new Hollow({ reach: 3.1, building: 1.6, base: 1.2, grass: 1.35, deepest: pit.deepest, fill: pit.fill, trace: pit.trace, strokes: 3 }),
            new Seep({ reach: 3.4, holds: seep.holds, sipHours: seep.sipHours, first: 2 })
        ];
        /**
         * Its line in the save game has an order of its own, from before there were abilities:
         * [x, z, planted at, last harvest, fruit, depth, water, water at, 1 for a patch or 2 for levelled ground, (side of the heap)]
         */
        entry() {
            const grown = this.get(Growth).save() || [null, null, 0], water = this.get(Seep).save() || [null, 0], hollow = this.get(Hollow);
            return [round(this.x, 10), round(this.z, 10), round(grown[1], 10), round(grown[2], 10), grown[0], hollow.depth,
                round(water[0], 100), round(water[1], 10), hollow.level ? LEVEL : hollow.filled ? PATCH : null].concat(hollow.side === null ? [] : [round(hollow.side, 100)]);
        }
        /**
         * Oldest saves have only the first four; what was planted then was an apple. Nothing in a
         * line is trusted: a planted hole is no patch, and neither of them has water.
         * @param {any} e @returns {any}
         */
        static read(e) {
            if (!Array.isArray(e) || !Number.isFinite(e[0]) || !Number.isFinite(e[1])) {
                return null;
            }
            const planted = Number.isFinite(e[2]), state = planted ? null : e[8], level = state === LEVEL, filled = level || state === PATCH;
            return { x: e[0], z: e[1], saved: [
                planted ? [InselAdventure.PitRules.fruitInfo(e[4]) ? e[4] : "apple", e[2], e[3]] : null,
                { depth: e[5], filled: filled, level: level, side: e[9] },
                !planted && !filled && Number.isFinite(e[6]) ? [e[6], e[7]] : null
            ] };
        }
    }
    InselAdventure.Entities.add(Hole);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Hole;
    }
})(typeof window !== "undefined" ? window : globalThis);
