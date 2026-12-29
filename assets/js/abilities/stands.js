/**
 * Insel Adventure - what the plants can do that stand close together and are cut (wilds/stands.js).
 *
 * InClumps: tufts at the water, each cut as a whole; reeds.js remembers which. OnFields: is sown and
 * harvested, GrowsWild: the same by itself on meadows; farming.js. CoversMeadows: one height for the
 * whole island, no plant of its own; tall-grass.js. None of them is ever made one by one.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Wilds) {
        require("../wild.js");
    }
    const { Ability, Wilds, fields: f } = InselAdventure;

    const colour = f.whole(0, 0xffffff);

    /** Tufts in the shallows and on the banks; which kind stands where say the shares. */
    class InClumps extends Ability {
        static fields = {
            share: f.number(0, 1000),
            reach: f.metres(0.5, 8),              // from the player
            gives: f.whole(1, 50),                // of its item for a clump, before what the tool adds
            backHours: f.number(1, 1000),
            stubble: f.number(0, 1),              // what is left of its height
            colours: f.list({ colour: colour }),  // times those of the model
            chips: colour                         // what flies about when it is cut
        };
        static texts = ["cut", "needsTool", "needsToolHint", "short", "enough"];
    }

    /** Is sown on a tilled field and harvested when it is ripe. */
    class OnFields extends Ability {
        static fields = {
            hours: f.number(1, 1000),             // until it is ripe
            gives: f.whole(1, 50),                // of its item for a cell sown with one
            young: colour, ripe: colour,          // times the colours of the model
            chips: colour
        };
        static texts = ["name", "sowPrompt", "sown", "growsDays", "growsHours", "ripe", "reapPrompt", "needsTool", "needsToolHint", "got"];
    }

    /** Stands ripe in small patches on open meadows; needs OnFields as well. */
    class GrowsWild extends Ability {
        static fields = { share: f.number(0, 1000), gives: f.whole(1, 50), backHours: f.number(1, 1000) };
        static texts = ["gotWild"];
    }

    /** Is everywhere on the meadows, high or low. There is one such kind: the first. */
    class CoversMeadows extends Ability {
        static fields = {
            height: f.metres(0.1, 5),             // where the meadow is full of it
            backHours: f.number(1, 1000),
            cutFrom: f.metres(0, 5),              // worth cutting from here
            slows: f.group({
                from: f.metres(0, 5), full: f.metres(0.01, 5),   // height that begins to hold back, and that does so fully
                pace: f.number(0.05, 1),            // speed that is left then
                sprint: f.number(0, 1)              // no running from this part of it on
            }),
            chips: colour
        };
        static texts = ["got", "gotBranch", "noRunning"];
        /** That of the island. @returns {any} */
        static get here() {
            return /** @type {any} */ (Wilds.able(CoversMeadows)[0]).ability.settings;
        }
    }

    /** Always the same number for a place, 0 to 1; taken from no list of random numbers, so nothing else moves. @param {number} x @param {number} z */
    function roll(x, z) {
        const n = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return n - Math.floor(n);
    }
    /** Which of the kinds that can do this stands at a place. @param {typeof Ability} Skill one with a share @param {number} x @param {number} z @returns {string} */
    function kindAt(Skill, x, z) {
        return Wilds.pick(Wilds.able(Skill), function (/** @type {any} */ one) {
            return one.ability.settings.share;
        }, roll(x, z)).kind;
    }

    Object.assign(InselAdventure.WildAbilities, { InClumps: InClumps, OnFields: OnFields, GrowsWild: GrowsWild, CoversMeadows: CoversMeadows, kindAt: kindAt });
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.WildAbilities;
    }
})(typeof window !== "undefined" ? window : globalThis);
