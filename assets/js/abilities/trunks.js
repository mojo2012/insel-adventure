/**
 * Insel Adventure - what trunks can do that fell long ago (wilds/trunks.js).
 *
 * LiesInWoods and LiesUnderPalms say where, OldTrunk how it lies there and what it still gives,
 * WitheredCrown what hangs on it. deadwood.js finds their places and draws them; how many there are
 * and how the ground has to be is in data/finds.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Wilds) {
        require("../wild.js");
    }
    const { Ability, Wilds, fields: f } = InselAdventure;

    /* ---------- Where it lies ---------- */
    /** One such ability each; share: how often among those of the same place. */
    class Fallen extends Ability {
        static fields = { share: f.number(0, 1000) };
        /** The kind for a roll of 0 to 1; asked on LiesInWoods or LiesUnderPalms. @param {number} roll @returns {string | null} */
        static kindFor(roll) {
            const kinds = Wilds.able(this);
            return kinds.length ? Wilds.pick(kinds, function (/** @type {any} */ one) {
                return one.ability.settings.share;
            }, roll).kind : null;
        }
    }
    class LiesInWoods extends Fallen {}
    class LiesUnderPalms extends Fallen {}

    /* ---------- What it is ---------- */
    class OldTrunk extends Ability {
        static fields = {
            length: f.metres(1, 40), radius: f.metres(0.05, 3),   // at size 1, as its model
            sunk: f.number(0, 1),                                 // how high its middle is, in radii: the older, the deeper
            wood: f.number(0, 20),                                // for every metre
            bark: f.oneOf(["tree", "palm"]),
            saved: f.text()                                       // its name in save games: never to be changed
        };
        static texts = ["name"];
        /** Wood of a whole one. @param {number} length metres */
        woodIn(length) {
            return Math.round(length * this.settings.wood);
        }
    }
    /** Has fallen not so long ago: dry leaves or fronds are still on it. */
    class WitheredCrown extends Ability {
        static fields = { of: f.oneOf(["leaves", "fronds"]) };
    }

    Object.assign(InselAdventure.WildAbilities, { LiesInWoods: LiesInWoods, LiesUnderPalms: LiesUnderPalms, OldTrunk: OldTrunk, WitheredCrown: WitheredCrown });
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.WildAbilities;
    }
})(typeof window !== "undefined" ? window : globalThis);
