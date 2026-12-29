/**
 * Insel Adventure - what grows and lies on the island by itself, and what it can do.
 *
 * One class per kind in assets/js/wilds/, like any other thing (entity.js):
 *
 *   class Porcini extends InselAdventure.Wild {
 *     static id = "porcini";
 *     static models = ["plants/porcini"];      // files in assets/models; each looks like one of them
 *     static abilities = [new GrowsInWoods({ share: 0.24, size: [0.75, 1.3] }), new Gives({ item: "porcini", backHours: 6 })];
 *   }
 *   InselAdventure.Wilds.add(Porcini);
 *
 * There are thousands of them. So no Wild is made for one; each is a plain entry of a list, and
 * whoever strews and draws them asks the class for its numbers: forage.js what is a Patch,
 * sea-life.js what LiesAtShore, resource-nodes.js every Pile (abilities/piles.js), and what is cut
 * is in abilities/stands.js, trees in abilities/trees.js, rocks and ore in abilities/stones.js, old
 * trunks in abilities/trunks.js. What the game says about a kind is under wilds.<id> in lang/. How a place has to be and how many of all kinds
 * together are there is a matter of the island: data/finds.js.
 *
 * share: how often one kind is met among those of the same place. Shares need not add up to 1,
 * so a new kind can simply be added. The order of the kinds counts, too: it decides with the
 * same random numbers what grows where, so a new one belongs at the end.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Ability) {
        require("./entity.js");
    }
    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.finds)) {
        require("./data/finds.js");
    }
    const { Ability, Entity, About, fields: f } = InselAdventure;

    class Wild extends Entity {}
    /** Files in assets/models, without .glb; false when it is drawn without one. @type {string[] | false} */
    Wild.models = [];

    /** [from, to]. @param {any} one */
    function range(one) {
        return f.each(one, 2);
    }

    /** @param {number[]} pair @param {number} roll 0 to 1 */
    function between(pair, roll) {
        const from = /** @type {number} */ (pair[0]); return from + roll * (/** @type {number} */ (pair[1]) - from);
    }

    /* ---------- Where it is ---------- */
    /** @typedef {{ height: number, coast: number, lake: boolean, river: number, forest: number, moisture: number, slope: number, meadow: number }} Spot
     *  river: metres to the next one with water; meadow: how much of a flower meadow it is, 0 to 1 */

    /** Grows in patches on land; one such ability at most. */
    class Patch extends Ability {
        static fields = { share: f.number(0, 1000), size: range(f.number(0.05, 20)) };   // size: times the model
        /** Before its places in the save game; never to be changed. */
        static mark = "";
        /** Its place in data/finds.js: most, chance and what suits() asks for. @returns {any} */
        static get place() {
            return null;
        }
        /** @param {Spot} _spot @param {(height: number) => number} _scaled heights grow with the mountains @returns {boolean} */
        static suits(_spot, _scaled) {
            return false;
        }
    }
    /** Needs the shade, roots and moss of dense forest; never on meadow, beach or clearing. */
    class GrowsInWoods extends Patch {
    /** @override */
        static mark = "m";
        /** @override */
        static get place() {
            return InselAdventure.GameData.finds.woods;
        }
        /** @param {Spot} spot @param {(height: number) => number} scaled @override */
        static suits(spot, scaled) {
            const like = this.place;
            return spot.height >= like.height[0] && spot.height <= scaled(like.height[1]) && !spot.lake && spot.coast <= like.coast && spot.river >= like.river &&
        spot.forest >= like.forest && spot.moisture > like.moist && spot.slope < like.slope;
        }
    }
    /** Grows where the flowers of the meadow are. */
    class GrowsInMeadows extends Patch {
    /** @override */
        static mark = "f";
        /** @override */
        static get place() {
            return InselAdventure.GameData.finds.meadows;
        }
        /** @param {Spot} spot @override */
        static suits(spot) {
            return spot.meadow >= this.place.meadow;
        }
    }

    /** Lies on beaches, between rocks at the water and on shallow ground. */
    class LiesAtShore extends Ability {
        static fields = {
            share: f.group({ shallow: f.number(0, 1000), rocky: f.number(0, 1000), beach: f.number(0, 1000) }),
            hidden: f.group({ rocky: f.number(0, 1000), elsewhere: f.number(0, 1000) }),   // the same among what a diver finds without having seen it
            size: range(f.metres(0.005, 3)), first: range(f.metres(0.005, 3)),   // first: on the beach where the game starts
            colours: f.list({ colour: f.whole(0, 0xffffff) }),                   // times those of the model
            rough: f.number(0, 1), metal: f.number(0, 1)
        };
    }

    /* ---------- What it gives ---------- */
    /** Is picked up, and there is another after a while. */
    class Gives extends Ability {
        static fields = { item: f.text(), backHours: f.optional(f.number(0, 48)) };   // without backHours the item knows (Gathered)
    }

    /* ---------- All kinds ---------- */
    const kinds = InselAdventure.kindsOf(Wild, "Wilds", { id: About.id, models: { what: "a list of files", take: function (/** @type {any} */ value, /** @type {string} */ where) {
        if (value === false) {
            return [];
        }
        return f.names().take(value, where).map(function (/** @type {string} */ name, /** @type {number} */ i) {
            return About.model.take(name, where + "[" + i + "]");
        });
    } } });
    const Wilds = Object.assign(kinds, {
    /** Every kind that can do this, in the order they were added. @param {typeof Ability} Skill @returns {{ kind: string, ability: any }[]} */
        able: function (Skill) {
            return kinds.all().map(function (/** @type {any} */ Kind) {
                return { kind: Kind.id, ability: kinds.ability(Kind.id, Skill) };
            })
                .filter(function (/** @type {any} */ one) {
                    return one.ability;
                });
        },
        /** What the game says about a kind, with everything in braces filled in. @param {string} id @param {string} key @param {Record<string, any>} [values] @returns {string} */
        says: function (id, key, values) {
            return InselAdventure.fillText(InselAdventure.Catalogs.wilds[id][key], values || {});
        },
        /** One of a list by their shares. @template T @param {T[]} list @param {(one: T) => number} share @param {number} roll 0 to 1 @returns {T} */
        pick: function (list, share, roll) {
            let left = roll * list.reduce(function (sum, one) {
                return sum + share(one);
            }, 0);
            const last = list[list.length - 1];
            return /** @type {T} */ (list.find(function (one) {
                return (left -= share(one)) < 0;
            }) || last);
        }
    });

    InselAdventure.Wild = Wild;
    InselAdventure.Wilds = Wilds;
    InselAdventure.WildAbilities = { Patch: Patch, GrowsInWoods: GrowsInWoods, GrowsInMeadows: GrowsInMeadows, LiesAtShore: LiesAtShore, Gives: Gives, between: between };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { Wild: Wild, Wilds: Wilds, WildAbilities: InselAdventure.WildAbilities };
    }
})(typeof window !== "undefined" ? window : globalThis);
