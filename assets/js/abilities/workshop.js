/**
 * Insel Adventure - an ability of its own file: something is made here. What a recipe is
 * made of and how long it takes says the item (Recipe in item.js); there `at` asks for the
 * thing "forge". What the player reads about being there or not is under places.<id> in lang/.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Abilities) {
        require("../abilities.js");
    }
    const Ability = InselAdventure.Ability, f = InselAdventure.fields;

    /**
     * With one product E makes it at once, with several it opens the building book; G offers
     * them all. While somebody works here the thing says "worked"; with "prompting" others
     * add what there is to be seen, see Hearth.
     */
    class Workshop extends Ability {
        static fields = {
            makes: f.names(),              // recipes that need this place
            also: f.optional(f.names(), Object.freeze([])),   // recipes that go anywhere, but are offered here, too; needs the text alsoHere
            reach: f.metres(0.5, 10),      // of the player, from the middle
            mark: f.metres(0.3, 5)         // size of the sign on the ground
        };
        /* use: on the button; ready: with E. With one product it may say more, each only if there is
           such a text: readyCoal, readyCharcoal, ...: with this fuel; need: something is missing;
           needFuel, needSea, ...: just this is missing. */
        static texts = ["use", "ready"];
        /** The recipe E makes at once, or null. @returns {string | null} */
        get only() {
            return this.settings.makes.length === 1 ? this.settings.makes[0] : null;
        }
        /** What the game says while the player stands here. @param {any} context home.craftContext() */
        prompt(context) {
            const heard = { hints: /** @type {string[]} */ ([]) }, words = this.words;
            let says = words.ready;
            if (this.only) {
                const able = InselAdventure.BirchRules.recipeOption(this.only, context), detail = able.enabled ? able.fuel : able.reason;
                says = words[(able.enabled ? "ready" : "need") + (detail ? named(detail) : "")] || !able.enabled && words.need || says;
            }
            this.entity.emit("prompting", heard);
            return InselAdventure.hints.apply(null, [says].concat(heard.hints, this.settings.also.length ? words.alsoHere : []));
        }
        /** What E does. */
        use() {
            if (this.only) {
                this.game.craftItem(this.only);
            } else {
                this.game.openBook("supplies");
            }
        }

        /** All in reach of the player, the nearest first, but only one of a kind. @param {any} world @returns {any[]} */
        static here(world) {
            const S = world.game.S, /** @type {{ e: any, d: number }[]} */ found = [];
            world.with(Workshop).forEach(function (/** @type {any} */ e) {
                const d = Math.hypot(e.x - S.px, e.z - S.pz);
                if (d < e.get(Workshop).settings.reach) {
                    found.push({ e: e, d: d });
                }
            });
            found.sort(function (a, b) {
                return a.d - b.d;
            });
            return found.map(function (one) {
                return one.e;
            }).filter(function (e, i, all) {
                return all.findIndex(function (other) {
                    return other.kind === e.kind;
                }) === i;
            });
        }
        /** For recipes that need a place: { nearForge: true, nearKiln: false, ... }. @param {any} world */
        static context(world) {
            const /** @type {Record<string, boolean>} */ out = {}, here = Workshop.here(world);
            Workshop.kinds().forEach(function (id) {
                out["near" + named(id)] = here.some(function (e) {
                    return e.kind === id;
                });
            });
            return out;
        }
        /** The player works on this: the places it is made at in reach hear of it. @param {any} world @param {string} product */
        static work(world, product) {
            Workshop.here(world).forEach(function (e) {
                if (e.get(Workshop).settings.makes.indexOf(product) >= 0) {
                    e.emit("worked");
                }
            });
        }
        /** Every kind of thing one can make something at. @returns {string[]} */
        static kinds() {
            return InselAdventure.Entities.all().map(function (/** @type {any} */ Kind) {
                return Kind.id;
            }).filter(function (/** @type {string} */ id) {
                return InselAdventure.Entities.settings(id, Workshop);
            });
        }
    }
    /** "forge" as in nearForge. @param {string} id */
    function named(id) {
        return id.charAt(0).toUpperCase() + id.slice(1);
    }

    InselAdventure.Abilities.Workshop = Workshop;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = Workshop;
    }
})(typeof window !== "undefined" ? window : globalThis);
