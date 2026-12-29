/**
 * Insel Adventure - what can be carried and stacked, and what it is good for.
 *
 * An item is a thing like any other (entity.js), one class per kind in assets/js/items/:
 *
 *   class Porcini extends InselAdventure.Item {
 *     static id = "porcini";
 *     static category = "food";     // tab of the inventory
 *     static abilities = [new Gathered({ respawn: 300 }), new Food({ hunger: 22, thirst: 5, health: 4 })];
 *   }
 *   InselAdventure.Items.add(Porcini);
 *
 * What is made of what is an ability, too: Recipe. Names and descriptions are under items.<id>
 * and recipes.<id> in lang/, the icon is in inventory-panel.js, the order in the inventory and
 * in the building book in data/items.js.
 *
 * Whoever needs bait does not ask for the earthworm, but for what is carried that can do it:
 *
 *   var bait = Items.carried(S, Bait);       // the ability with its numbers and texts, or null
 *   if (bait) S.inv[bait.item]--;
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Ability) {
        require("./entity.js");
    }
    const { Ability, Entity, About, fields: f } = InselAdventure;

    /** @typedef {{ inv: Record<string, number> }} Bearer S, the state of the game */

    /** Something carried, as many as one likes. Only their number is known, so it has no place of its own. */
    class Item extends Entity {
        constructor() {
            super(null, { x: 0, z: 0 });
        }
    }
    /** Tab of the inventory. */
    Item.category = "";

    /* ---------- What items can do ---------- */
    /** Anything an item can do or be good for. */
    class Trait extends Ability {
    /** Its texts for the player, under items.<id>. */
        get words() {
            return InselAdventure.Catalogs.items[this.entity.kind];
        }
        /** Name of the item. @returns {string} */
        get item() {
            return this.entity.kind;
        }
    }

    /* ----- Where it comes from ----- */
    /** Lies or grows on the island and is there again after a while. */
    class Gathered extends Trait {
        static fields = {
            give: f.optional(f.whole(1, 20), 1),   // so many at once
            respawn: f.number(1, 3600)             // seconds until it is there again
        };
    }
    /** Not shown in the inventory before the first one was found. */
    class Secret extends Trait {}
    /** Falls out of the rock now and then. Not shown before the first one was found, either. */
    class Rare extends Trait {
        static fields = { chance: f.number(0.0001, 0.5) };   // of a piece more with every blow
    }
    /** What the goals at the start count when it is gathered; food is counted by itself. */
    class Counts extends Trait {
        static fields = { as: f.oneOf(["wood", "stone"]) };
    }

    /** Is made: of what, how and where. Its texts are under recipes.<id>. */
    class Recipe extends Trait {
        static fields = {
            cost: f.items(),
            altCost: f.optional(f.items()),        // may be paid instead
            fuel: f.optional(f.names()),           // one piece of the first of these that is carried
            yield: f.optional(f.whole(1, 50)),     // pieces at once, 1 when left out
            bonus: f.optional(f.items()),          // more pieces with this fuel
            craftTime: f.number(0.5, 120),         // seconds of work
            at: f.optional(f.names()),             // has to be near: "fire", "sea" or the id of a workshop
            using: f.optional(f.text()),           // an item that is needed, but not used up
            leadsTo: f.optional(f.text()),         // the recipe it is meant for
            proves: f.optional(f.names()),         // whoever carries it has made these: for the logbook of older saves
            /* In the menu of the campfire: a dish, there when everything raw is at hand; always, with
               what is missing; book: always, and it opens the page of the building book. */
            fireside: f.optional(f.oneOf(["dish", "always", "book"]))
        };
        /** @override */
        get words() {
            return InselAdventure.Catalogs.recipes[this.entity.kind];
        }
    }
    /** Texts every recipe has. */
    Recipe.said = ["label", "desc", "made", "finished"];

    /* ----- What it is good for ----- */
    /** Can be eaten. */
    class Food extends Trait {
        static fields = { hunger: f.number(0, 100), thirst: f.number(-50, 100), health: f.number(0, 100) };   // points more
        static texts = ["eaten"];
        /** What eating one does. @param {{ hunger: number, thirst: number, health: number }} S */
        nourish(S) {
            const gives = this.settings;
            function more(/** @type {number} */ now, /** @type {number} */ by) {
                return Math.min(100, Math.max(0, now + by));
            }
            S.hunger = more(S.hunger, gives.hunger);
            S.thirst = more(S.thirst, gives.thirst);
            S.health = more(S.health, gives.health);
        }
    }
    /** Looks like food, but the player refuses it. */
    class Poisonous extends Trait {
        static texts = ["eaten", "useText"];
    }
    /** Hangs on the hook of the fishing rod. */
    class Bait extends Trait {}
    /** Is sown on a field. */
    class Seed extends Trait {
        static fields = { grows: f.text() };   // what comes of it: a class of wilds/ that grows OnFields
    }
    /** One is enough for good. */
    class Lasting extends Trait {}
    /** When there is none, its button in the inventory opens this page of the building book. */
    class InBook extends Trait {
        static fields = { page: f.oneOf(["supplies", "furniture"]) };
        static texts = ["makeText"];
    }

    /* ----- Its button in the inventory ----- */
    /** Something can be done with it; useText is on the button. There is one such ability at most. */
    class Used extends Trait {
        static texts = ["useText"];
        /** The button was pressed; the inventory is closed already. @param {any} _game */
        use(_game) {}
    }
    /** Gives light in the hand, for so many seconds. */
    class GivesLight extends Used {
        static fields = { seconds: f.number(10, 3600) };
        /** @param {any} game @override */
        use(game) {
            game.finds.toggleTorch();
        }
    }
    /** Is laid out as the thing that is Portable as this item. */
    class LaysOut extends Used {
    /** @param {any} game @override */
        use(game) {
            InselAdventure.Abilities.Portable.layOut(game.entities, this.item);
        }
    }
    /** Is laid into the water as the thing that catches fish. */
    class LaysInWater extends Used {
    /** @param {any} game @override */
        use(game) {
            const CatchesFish = InselAdventure.Abilities.CatchesFish;
            CatchesFish.lay(game.entities, CatchesFish.thingOf(this.item));
        }
    }
    /** Is leaned against the tree or rock in front. */
    class LeansOn extends Used {
    /** @param {any} game @override */
        use(game) {
            if (game.climbing.leanHere(this.item)) {
                return;
            }
            game.hud.toast(InselAdventure.phrase("inventoryPanel.standFrontTreeRock"));
            game.sfx.denied();
        }
    }
    /** Flies away again. */
    class FliesOff extends Used {
    /** @param {any} game @override */
        use(game) {
            game.gathering.release(this.item);
        }
    }

    /* ---------- All items ---------- */
    const /** @type {Map<string, Item>} */ specimens = new Map();
    const kinds = InselAdventure.kindsOf(Item, "Items", { id: About.id, category: f.oneOf(["food", "materials", "tools", "building", "other"]) });
    const Items = Object.assign(kinds, {
    /** What the item can, or null. @param {string | null | undefined} id @param {typeof Ability} Kind @returns {any} */
        trait: function (id, Kind) {
            const Class = kinds.get(id || "");
            if (!Class) {
                return null;
            }
            let made = specimens.get(Class.id);
            if (!made) {
                specimens.set(Class.id, made = new Class());
            }
            return /** @type {Item} */ (made).get(Kind);
        },
        /** The same of every item there is. @param {typeof Ability} Kind @returns {any[]} */
        able: function (Kind) {
            return kinds.all().map(function (/** @type {any} */ Each) {
                return Items.trait(Each.id, Kind);
            }).filter(Boolean);
        },
        /** The same of the first item one has, or null. @param {Bearer} S @param {typeof Ability} Kind @returns {any} */
        carried: function (S, Kind) {
            return Items.able(Kind).find(function (/** @type {any} */ trait) {
                return (S.inv[trait.item] || 0) > 0;
            }) || null;
        },
        /** How many one has of all that can do it. @param {Bearer} S @param {typeof Ability} Kind @returns {number} */
        count: function (S, Kind) {
            return Items.able(Kind).reduce(function (/** @type {number} */ sum, /** @type {any} */ trait) {
                return sum + (S.inv[trait.item] || 0);
            }, 0);
        }
    });

    InselAdventure.Item = Item;
    InselAdventure.Items = Items;
    InselAdventure.ItemAbilities = {
        Trait: Trait, Gathered: Gathered, Secret: Secret, Rare: Rare, Counts: Counts, Recipe: Recipe, Food: Food, Poisonous: Poisonous, Bait: Bait,
        Seed: Seed, Lasting: Lasting, InBook: InBook, Used: Used, GivesLight: GivesLight, LaysOut: LaysOut, LaysInWater: LaysInWater, LeansOn: LeansOn, FliesOff: FliesOff
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { Item: Item, Items: Items, ItemAbilities: InselAdventure.ItemAbilities };
    }
})(typeof window !== "undefined" ? window : globalThis);
