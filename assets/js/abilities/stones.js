/**
 * Insel Adventure - what rocks and veins of ore can do (wilds/stones.js).
 *
 * Boulder: stands alone and is seen from afar (stone-planting.js). LooseRock: the small and medium ones,
 * drawn by the thousand (instancing.js). Both break up under the hammer as Crumbles says. Vein: ore in
 * the wall of a mine (places.js, rock-work.js); where it is says the scene of the mine.
 *
 * Where rocks lie is a matter of the island: data/planting.js. What a tool does to them: Breaks and Mines
 * in tool.js. What rarely falls out of any rock: Rare in item.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Wilds) {
        require("../wild.js");
    }
    const { Ability, Wilds, fields: f } = InselAdventure, colour = f.whole(0, 0xffffff);

    /* ---------- How it stands there ---------- */
    /** Each looks like one of the models of its kind, in one of its colours, both in turn. */
    class Boulder extends Ability {
        static fields = { share: f.number(0, 1000), colours: f.list({ colour: colour }) };
        /** The kind of the boulder with this number: always the same, and without a random number of the island. @param {number} id @returns {string} */
        static kindOf(id) {
            const roll = Math.abs(Math.sin((id + 1) * 12.9898) * 43758.5453) % 1;
            return Wilds.pick(Wilds.able(Boulder), function (/** @type {any} */ one) {
                return one.ability.settings.share;
            }, roll).kind;
        }
    }
    /** Lies about as rubble and rock of any size. There is one such kind: the first. */
    class LooseRock extends Ability {
        static fields = { from: f.metres(0, 5) };   // smaller ones are only scree and nothing for a hammer
    }

    /* ---------- What can be got out of it ---------- */
    /** Every blow knocks a bit off, until nothing is left. Which item: Gives. */
    class Crumbles extends Ability {
        static fields = {
            blows: f.number(0.1, 20),              // for one of size 1; more by the square of the size
            range: f.each(f.whole(1, 1000), 2),    // the least and the most, whatever the size
            pieces: f.each(f.whole(0, 50), 2),     // of one blow
            left: f.number(0, 1),                  // size of the last bit
            chips: colour
        };
        static texts = ["name", "smash", "needsTool", "got", "gotAll", "gotToo"];
        /** So many blows one of this size takes. @param {number} size */
        blowsFor(size) {
            const set = this.settings;
            return Math.min(set.range[1], Math.max(set.range[0], Math.round(size * size * set.blows)));
        }
        /** Pieces of one blow, each number as likely as the others. @param {number} roll 0 to 1 */
        piecesOf(roll) {
            return InselAdventure.MathUtils.evenly(this.settings.pieces, roll);
        }
        /** What is left of its size. @param {number} left blows @param {number} all blows */
        scale(left, all) {
            return left > 0 ? InselAdventure.MathUtils.lerp(this.settings.left, 1, left / Math.max(1, all)) : 0;
        }
    }
    /** Ore in the wall of a mine, for a tool that Mines. Never used up, but tired for days. Which item: Gives. */
    class Vein extends Ability {
        static fields = {
            chance: f.number(0, 1),   // of a piece with every blow
            tired: f.number(0, 1),    // share of it that is left when the spot is worked out (data/digging.js, mining)
            stone: f.number(0, 1),    // chance of a stone besides
            chips: colour
        };
        /** The kind of the veins of an item, as the scenes of the mines call it. @param {string} item @returns {string} */
        static of(item) {
            const found = Wilds.able(Vein).find(function (/** @type {any} */ one) {
                const gives = Wilds.settings(one.kind, InselAdventure.WildAbilities.Gives);
                return gives && gives.item === item;
            });
            if (!found) {
                throw new Error("A scene has a vein of \"" + item + "\", but no kind in wilds/ is a Vein that gives it.");
            }
            return found.kind;
        }
        /** What one blow brings. @param {boolean} tired @param {number} oreRoll @param {number} stoneRoll both 0 to 1 */
        blow(tired, oreRoll, stoneRoll) {
            const set = this.settings;
            return { ore: oreRoll < set.chance * (tired ? set.tired : 1) ? 1 : 0, stone: stoneRoll < set.stone ? 1 : 0 };
        }
    }

    Object.assign(InselAdventure.WildAbilities, { Boulder: Boulder, LooseRock: LooseRock, Crumbles: Crumbles, Vein: Vein });
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.WildAbilities;
    }
})(typeof window !== "undefined" ? window : globalThis);
