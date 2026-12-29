/** Insel Adventure - fruit and nut trees. What is planted becomes the same kind; its times are in data/forestry.js. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Wilds) {
        require("../wild.js");
    }
    if (typeof require === "function") {
        require("../abilities/trees.js");
    }
    const { Wild, Wilds } = InselAdventure;
    const { OrchardShape, BearsFruit, HangsFruit, Shaken, PickedInCrown, Timber } = InselAdventure.WildAbilities;

    const LEAVES = ["nature/tree-trunk", "nature/tree-limb", "nature/tree-crown"], WOOD = { hits: 6, wood: 10 };

    /* Apples are counted one by one: 10 to 20 a tree (apple-trees.js),
       13 to 19 on a wild tree and 16 on a planted one. */
    Wilds.add(class AppleTree extends Wild {
        static id = "appleTree";
        static models = LEAVES.concat("food/apple");
        static abilities = [
            new OrchardShape({
                trunk: 1, width: 1, crown: 1, squash: 0.72, spread: 1, side: 1, leaf: [[1, 1, 1]], bark: [1, 1, 1],
                likes: { always: 1.3, dry: -0.8 }
            }),
            new BearsFruit({ item: "apple", felled: 2 }),
            new HangsFruit({ count: 16, drop: 0.088, colours: [0xd92323, 0xc21818, 0xe03428, 0xd8642c, 0xb8121e] }),
            new Shaken(), new PickedInCrown({ seconds: 1.5 }),
            new Timber(WOOD)
        ];
    });

    /* Slim and pointed. */
    Wilds.add(class PearTree extends Wild {
        static id = "pearTree";
        static models = LEAVES.concat("food/pear");
        static abilities = [
            new OrchardShape({
                trunk: 1.15, width: 0.85, crown: 0.74, squash: 1.30, spread: 0.62, side: 0.80, leaf: [[0.86, 0.96, 0.72], [0.94, 1.02, 0.76]], bark: [0.82, 0.78, 0.74],
                likes: { always: 0.9, dry: -0.6 }
            }),
            new BearsFruit({ item: "pear", felled: 2 }),
            new HangsFruit({ count: 58, drop: 0.118, colours: [0xc9c23a, 0xb4bd3c, 0xd6b03e, 0xc99a3a] }),
            new Timber(WOOD)
        ];
    });

    /* Small and dense. */
    Wilds.add(class PlumTree extends Wild {
        static id = "plumTree";
        static models = LEAVES.concat("food/plum");
        static abilities = [
            new OrchardShape({
                trunk: 0.90, width: 0.72, crown: 0.80, squash: 0.86, spread: 0.80, side: 0.84, leaf: [[0.72, 0.82, 0.66], [0.80, 0.90, 0.70]], bark: [0.66, 0.60, 0.58],
                likes: { always: 0.8, wet: 0.3, dry: -0.6 }
            }),
            new BearsFruit({ item: "plum", felled: 2 }),
            new HangsFruit({ count: 90, drop: 0.074, colours: [0x4a2a6e, 0x3a2560, 0x5a2c62, 0x6a3a7c] }),
            new Timber(WOOD)
        ];
    });

    /* Tall and round, reddish bark. */
    Wilds.add(class CherryTree extends Wild {
        static id = "cherryTree";
        static models = LEAVES.concat("food/cherry");
        static abilities = [
            new OrchardShape({
                trunk: 1.28, width: 0.95, crown: 1.02, squash: 0.92, spread: 0.95, side: 1, leaf: [[0.88, 1, 0.78], [0.96, 1.04, 0.80]], bark: [0.86, 0.62, 0.58],
                likes: { always: 0.8, high: 0.4, dry: -0.6 }
            }),
            new BearsFruit({ item: "cherry", felled: 2 }),
            new HangsFruit({ count: 110, drop: 0, colours: [0xffffff, 0xf0c8c8, 0xd8a0a8] }),
            new Timber(WOOD)
        ];
    });

    /* A dark ball on a short trunk; likes it warm. */
    Wilds.add(class OrangeTree extends Wild {
        static id = "orangeTree";
        static models = LEAVES.concat("food/orange");
        static abilities = [
            new OrchardShape({
                trunk: 0.72, width: 0.72, crown: 0.86, squash: 0.94, spread: 0.58, side: 0.82, leaf: [[0.50, 0.70, 0.46], [0.58, 0.78, 0.48]], bark: [0.90, 0.84, 0.74],
                likes: { always: 0.35, dry: 1.5 }, shuns: { high: 1 }
            }),
            new BearsFruit({ item: "orange", felled: 2 }),
            new HangsFruit({ count: 64, drop: 0.078, colours: [0xf08a1c, 0xe87a14, 0xf29a2c, 0xd8942c] }),
            new Timber(WOOD)
        ];
    });

    /* Broad and airy with pale bark. */
    Wilds.add(class WalnutTree extends Wild {
        static id = "walnutTree";
        static models = LEAVES.concat("food/walnut");
        static abilities = [
            new OrchardShape({
                trunk: 1.32, width: 1.30, crown: 1.24, squash: 0.78, spread: 1.32, side: 1.24, leaf: [[1.02, 1.06, 0.74], [0.94, 1, 0.70]], bark: [1.12, 1.10, 1.04],
                likes: { always: 0.55, wet: 0.4, dry: -0.4 }
            }),
            new BearsFruit({ item: "walnut", felled: 2 }),
            new HangsFruit({ count: 80, drop: 0.054, colours: [0xffffff, 0xe8f0d0, 0xdcd8b8] }),
            new Timber(WOOD)
        ];
    });

    /* Mighty and high-domed. */
    Wilds.add(class ChestnutTree extends Wild {
        static id = "chestnutTree";
        static models = LEAVES.concat("food/chestnut");
        static abilities = [
            new OrchardShape({
                trunk: 1.36, width: 1.42, crown: 1.20, squash: 0.98, spread: 1.12, side: 1.20, leaf: [[0.80, 0.94, 0.64], [0.88, 1, 0.66]], bark: [0.84, 0.78, 0.70],
                likes: { always: 0.45, high: 0.6, dry: -0.35 }
            }),
            new BearsFruit({ item: "chestnut", felled: 2 }),
            new HangsFruit({ count: 72, drop: 0.058, colours: [0xffffff, 0xf0ead0, 0xe4d8a8] }),
            new Timber(WOOD)
        ];
    });

    /* A tall bush of many thin stems. */
    Wilds.add(class HazelnutTree extends Wild {
        static id = "hazelnutTree";
        static models = LEAVES.concat("food/hazelnut");
        static abilities = [
            new OrchardShape({
                trunk: 0.55, width: 0.45, crown: 0.72, squash: 0.98, spread: 0.92, side: 0.86, stems: 6, leaf: [[0.94, 1.02, 0.80], [0.86, 0.96, 0.72]], bark: [0.94, 0.84, 0.72],
                likes: { always: 0.6, wet: 0.5, dry: -0.4 }
            }),
            new BearsFruit({ item: "hazelnut", felled: 2 }),
            new HangsFruit({ count: 76, drop: 0.035, colours: [0xffffff, 0xece4c8, 0xd8c8a0] }),
            new Timber(WOOD)
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
