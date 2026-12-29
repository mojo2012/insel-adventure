/** Insel Adventure - piles that lie about to be gathered: coconuts, berries, wood and stones. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Wilds) {
        require("../wild.js");
    }
    if (typeof require === "function") {
        require("../abilities/piles.js");
    }
    const { Wild, Wilds } = InselAdventure;
    const { UnderPalms, BesideTrees, InTheOpen, FallenFruit, BerryBush, Branches, LooseStones, Shatters, Burns, Gives } = InselAdventure.WildAbilities;

    /* In this order they are strewn, and the save game knows what was gathered by its number in that
       order: whoever changes a number here, or adds a kind, makes old saves miss other piles than before. */
    Wilds.add(class Coconut extends Wild {
        static id = "coconut";
        static models = ["food/coconut"];
        static abilities = [
            new UnderPalms({ number: 430, reach: 1.5, under: [1.6, 3.0] }),
            new FallenFruit({ hand: 0.08, marker: 0.72, pieces: 3, spread: 0.9, size: 1.05, lift: 0.10, green: 0x86a044, ripe: 0x8a6a42 }),
            new Burns(), new Gives({ item: "coconut" })
        ];
    });

    Wilds.add(class Berry extends Wild {
        static id = "berry";
        static models = ["nature/shrub", "food/berry"];
        static abilities = [
            new InTheOpen({ number: 620, above: 2.4, below: 108, moist: -0.45, volcano: 380 }),
            new BerryBush({ hand: 0.75, marker: 1.25, pieces: 2, spread: 0.8, bush: [0.78, 1.08], berries: 10, size: 1.25 }),
            new Burns(), new Gives({ item: "berry" })
        ];
    });

    Wilds.add(class Wood extends Wild {
        static id = "wood";
        static models = ["nature/branch"];
        static abilities = [
            new BesideTrees({ number: 500, away: [1.1, 3.5], meadow: 0.12, close: { anywhere: 2.2, wood: 4.0, forest: 0.08 } }),
            new Branches({
                hand: 0.08, marker: 0.72,
                branches: [
                    { along: 0, up: 0.06, across: -0.17, turn: 0.10, size: 1.25 },
                    { along: 0.10, up: 0.06, across: 0.03, turn: -0.12, size: 1.2, back: true },
                    { along: -0.05, up: 0.06, across: 0.21, turn: 0.16, size: 1.1 },
                    { along: 0.03, up: 0.15, across: -0.07, turn: -0.20, size: 1.2, back: true },
                    { along: 0, up: 0.15, across: 0.12, turn: 0.24, size: 1.05 },
                    { along: 0.04, up: 0.23, across: 0.02, turn: 0.02, size: 1 }
                ]
            }),
            new Burns({ dry: true }), new Gives({ item: "wood" })
        ];
    });

    Wilds.add(class Stone extends Wild {
        static id = "stone";
        static models = ["nature/rock"];
        static abilities = [
            new InTheOpen({ number: 460, above: 0.5, rocky: { above: 50, coast: 0.92, elsewhere: 0.45 } }),
            new LooseStones({ hand: 0.08, marker: 0.72, pieces: 4, spread: 0.75, size: [0.11, 0.22] }),
            new Shatters({ needs: 3, stamina: 2, more: 0.5 }), new Gives({ item: "stone" })
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
