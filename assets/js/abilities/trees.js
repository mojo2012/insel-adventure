/**
 * Insel Adventure - what trees can do (wilds/trees-leafy.js, trees-conifers.js, trees-palms.js, trees-fruit.js).
 *
 * How a tree is built says its TreeShape: Broadleaf and Conifer make the forest and are chosen by what
 * they like about a place (habitat.js, tree-species.js), PalmShape stands at the beach, OrchardShape are
 * the fruit and nut trees (fruit-trees.js). tree-planting.js and forest-streaming.js draw them.
 *
 * There are tens of thousands of trees. Each is a plain entry { x, z, height, kind, ... }; kind is the id
 * of its class, and treeCan(tree, Skill) asks that class.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Wilds) {
        require("../wild.js");
    }
    if (typeof require === "function" && !InselAdventure.Habitat) {
        require("../habitat.js");
    }
    const { Ability, Wilds, fields: f } = InselAdventure, TRAITS = InselAdventure.Habitat.TRAITS;

    /** @typedef {{ what: string, take: (value: any, where: string) => any, optional?: boolean, otherwise?: any }} Field as in entity.js */
    const part = f.text(), colour = f.whole(0, 0xffffff), factor = f.each(f.number(0, 20), 3);

    /** One or more values of one kind. @param {Field} one @returns {Field} */
    function some(one) {
        return { what: "a list, each " + one.what, take: function (value, where) {
            if (!Array.isArray(value) || !value.length) {
                throw new Error(where + " has to be a list, but is " + JSON.stringify(value) + ".");
            }
            return Object.freeze(value.map(function (/** @type {any} */ v, /** @type {number} */ i) {
                return one.take(v, where + "[" + i + "]");
            }));
        } };
    }
    /**
     * How much a kind cares for what a place has: { always: 0.2, wet: 0.5, "warm bank": 2 }.
     * @param {Field} much @param {boolean} [plain] only single traits
     * @returns {Field}
     */
    function traits(much, plain) {
        const known = plain ? TRAITS : TRAITS.concat("always");
        return { what: "traits of a place", take: function (value, where) {
            if (!value || typeof value !== "object" || Array.isArray(value)) {
                throw new Error(where + " has to be a group of traits, but is " + JSON.stringify(value) + ".");
            }
            Object.keys(value).forEach(function (key) {
                (plain ? [key] : key.split(" ")).forEach(function (trait) {
                    if (known.indexOf(trait) < 0) {
                        throw new Error(where + ": no place is \"" + trait + "\". There are: " + known.join(", ") + ".");
                    }
                });
                much.take(value[key], where + "." + key);
            });
            return Object.freeze(Object.assign({}, value));
        } };
    }
    /* likes: how often it is chosen; two traits in one name: only where both are. shuns: 1 is never there. */
    const LIKES = { likes: traits(f.number(-10, 10)), shuns: f.optional(traits(f.number(0.001, 1), true)) };

    /* ---------- How it is built ---------- */
    /** Every tree has one such ability. */
    class TreeShape extends Ability {
    /** Its group in forestry.room (data/forestry.js): the ground it needs. Never a matter of the single kind, or old saves miss other trees. @type {"broadleaf" | "pine" | "palm"} */
        static room = "broadleaf";
        /** How it hides the player: radius of the crown for its size, and the height (0 to 1) where the crown begins. */
        static crown = { wide: 2.7, from: 0.48 };
    }

    /** A crown: a ball of leaves on the trunk and smaller ones on limbs. All sizes are shares of the height of the tree. */
    const CROWN = {
        mainRad: f.number(0.01, 1), squash: f.number(0.1, 5),      // squash: height of the balls for their width
        tilt: f.number(-3, 3), spin: f.number(-7, 7),
        sink: f.optional(f.number(0, 1)),                          // how high the big ball sits on the trunk
        /* [direction in radians, distance, radius, height above the big ball, where on the trunk its limb begins (0 to 1)] */
        sides: some(f.each(f.number(-7, 7), 5))
    };
    const FOREST = Object.assign({
        trunkFrac: f.number(0.05, 1), trunkWidth: f.number(0.01, 1),
        size: f.optional(f.number(0.1, 2)),                        // small kinds stay below their neighbours
        bark: f.optional(some(factor)), leaf: f.optional(some(factor)),   // times the colours of all trees; each tree has one of them
        onDry: f.optional(f.number(0, 10))                         // on dry ground it is chosen so often, whatever it likes
    }, LIKES);
    /** @param {Record<string, Field>} list @returns {Record<string, Field>} */
    function loosely(list) {
        return Object.keys(list).reduce(function (/** @type {Record<string, Field>} */ out, name) {
            out[name] = f.optional(/** @type {Field} */ (list[name])); return out;
        }, {});
    }

    /** A tree of the forest. The first kind of each group is the plain one all others are measured against. */
    class ForestTree extends TreeShape {
    /** Metres of a grown one. */
        static height = 11.5;
        /** Radius of the crown for its height. */
        static share = 0.47;
        /** Parts it is drawn with, unless it is a WholeTree. */
        static parts = { trunk: "trunk", limb: "branch", crown: "canopy" };
        static texts = ["name"];
    }
    const KIND = {
        ageless: f.optional(f.flag()),    // is called the same, young or old
        together: f.optional(f.flag())    // the trees of a grove mostly share one of its colours
    };
    class Broadleaf extends ForestTree {
        static fields = Object.assign({
            forms: f.list(Object.assign({ crown: f.optional(part) }, FOREST, CROWN)),   // crown: part it is drawn with
            bare: f.optional(f.flag())      // dead, without leaves
        }, KIND);
    }
    /** Needles in tiers around the trunk or, without tiers, a crown on limbs. */
    class Conifer extends ForestTree {
        static fields = Object.assign({
            forms: eitherWay(f.list(Object.assign({ tiers: f.optional(f.group({ from: f.number(0, 1), height: f.number(0.05, 1), rad: f.number(0.01, 1) })) }, FOREST, loosely(CROWN))))
        }, KIND);
        /** @type {"broadleaf" | "pine" | "palm"} @override */
        static room = "pine";
        /** @override */
        static crown = { wide: 1.95, from: 0.16 };
        /** @override */
        static height = 14;
        /** @override */
        static share = 0.26;
        /** @override */
        static parts = { trunk: "pineTrunk", limb: "pineBranch", crown: "canopy" };
    }
    /** Tiers or everything a crown needs. @param {Field} list @returns {Field} */
    function eitherWay(list) {
        return { what: list.what, take: function (value, where) {
            return list.take(value, where).map(function (/** @type {any} */ form, /** @type {number} */ i) {
                if (!form.tiers) {
                    Object.keys(CROWN).forEach(function (name) {
                        if (name !== "sink" && form[name] === undefined) {
                            throw new Error(where + "[" + i + "] needs tiers or a crown, but " + name + " is missing.");
                        }
                    });
                }
                return form;
            });
        } };
    }

    /** Fronds at the top of a bent trunk, coconuts below them. */
    class PalmShape extends TreeShape {
    /** @type {"broadleaf" | "pine" | "palm"} @override */
        static room = "palm";
        /** @override */
        static crown = { wide: 3.4, from: 0.78 };
        static texts = ["name"];
    }

    /** A fruit or nut tree; its numbers are times the measures of a plain apple tree. */
    class OrchardShape extends TreeShape {
        static fields = {
            trunk: f.number(0.1, 5), width: f.number(0.1, 5), crown: f.number(0.1, 5), squash: f.number(0.1, 5),
            spread: f.number(0.1, 5), side: f.number(0.1, 5),   // how far out the smaller balls of leaves are, and how big
            stems: f.optional(f.whole(1, 20)),                  // thin ones from the ground, like a bush
            leaf: some(factor), bark: factor
        };
    }

    /**
     * Not put together from trunk, limbs and balls of leaves, but whole trees from one file (whole-trees.js). The
     * first form of the kind is the first tree in the file, and so on; its measures say how much room it takes.
     */
    class WholeTree extends Ability {
        static fields = {
            file: f.text(), bark: some(colour),
            climbs: f.number(0, 1),       // how far up the trunk carries a climber
            wind: f.number(0, 1)          // how far the top sways, of its height
        };
        /** The parts of tree number i (from 0) of a kind. @param {string} kind @param {number} i */
        static parts(kind, i) {
            return { trunk: kind + "Trunk" + i, limb: kind + "Branch" + i, crown: "canopy-" + kind + i };
        }
        /** The parts of bough number i (from 0) that lies about when one is cut up. @param {string} kind @param {number} i */
        static bough(kind, i) {
            return { limb: kind + "Bough" + i, leaf: kind + "Twigs" + i };
        }
    }

    /* ---------- Where it stands ---------- */
    /** Only on the beach, straight in the sand. There is one such kind: the first. */
    class OnBeach extends Ability {}
    /** The one the groves of the dry savanna are made of: the first. */
    class OnSavanna extends Ability {}

    /* ---------- What it gives ---------- */
    /** Can be felled; blows and wood of a grown one, more and less with its size. */
    class Timber extends Ability {
        static fields = { hits: f.whole(1, 100), wood: f.whole(0, 200) };
    }
    /** Its bark comes off in strips (BirchRules). */
    class Peels extends Ability {
        static fields = { item: f.text() };
    }
    /** Fruit or nuts grow on it. */
    class BearsFruit extends Ability {
        static fields = { item: f.text(), felled: f.whole(0, 50) };   // felled: how many of them when it is cut down
    }
    /** They can be seen on the twigs. */
    class HangsFruit extends Ability {
        static fields = {
            count: f.whole(1, 300),      // on a grown one
            drop: f.metres(0, 1),        // below the twig
            colours: some(colour)        // times those of the model
        };
    }
    /** Its fruit is counted one by one: a shaken trunk drops some, never all (AppleCrop). */
    class Shaken extends Ability {}
    /** Whoever climbs up can pick what hangs in the crown. */
    class PickedInCrown extends Ability {
        static fields = { seconds: f.number(0.1, 20) };
        static texts = ["pick", "none", "promptRipe", "promptNone", "promptClimb", "toastNone", "toastClimb",
            "menuRipe", "menuNone", "menuClimb", "chooseRipe", "chooseNone", "chooseClimb"];
    }

    /** The ability of the kind of a tree, or null. @param {{ kind?: string } | null | undefined} tree @param {typeof Ability} Skill @returns {any} */
    function treeCan(tree, Skill) {
        return tree ? Wilds.ability(tree.kind, Skill) : null;
    }

    Object.assign(InselAdventure.WildAbilities, {
        TreeShape: TreeShape, ForestTree: ForestTree, Broadleaf: Broadleaf, Conifer: Conifer, PalmShape: PalmShape, OrchardShape: OrchardShape, WholeTree: WholeTree,
        OnBeach: OnBeach, OnSavanna: OnSavanna, Timber: Timber, Peels: Peels, BearsFruit: BearsFruit, HangsFruit: HangsFruit, Shaken: Shaken, PickedInCrown: PickedInCrown,
        treeCan: treeCan
    });
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.WildAbilities;
    }
})(typeof window !== "undefined" ? window : globalThis);
