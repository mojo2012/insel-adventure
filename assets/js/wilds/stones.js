/** Insel Adventure - rocks for the hammer, and veins of ore for the pickaxe. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.WildAbilities && InselAdventure.WildAbilities.Crumbles)) {
        require("../abilities/stones.js");
    }
    const { Wild, Wilds } = InselAdventure, { Boulder, LooseRock, Crumbles, Vein, Gives } = InselAdventure.WildAbilities;

    Wilds.add(class GreyBoulder extends Wild {
        static id = "boulder";
        static models = ["nature/boulder-1", "nature/boulder-2", "nature/boulder-3", "nature/boulder-4"];
        static abilities = [
            new Boulder({ share: 1, colours: [0x8d8a80, 0x7f7c74, 0x99958a, 0x86817a, 0x8b9296, 0x968d7d, 0x8d7d6d, 0x9a8f7c].map(function (colour) {
                return { colour: colour };
            }) }),
            new Crumbles({ blows: 1.7, range: [6, 20], pieces: [1, 3], left: 0.55, chips: 0x8d8a80 }), new Gives({ item: "stone" })
        ];
    });
    Wilds.add(class Rock extends Wild {
        static id = "rock";
        static models = ["nature/rock"];
        static abilities = [
            new LooseRock({ from: 0.4 }),
            new Crumbles({ blows: 2.2, range: [2, 14], pieces: [1, 3], left: 0.55, chips: 0x8d8a80 }), new Gives({ item: "stone" })
        ];
    });

    /* Veins are part of the wall, so they have no model. */
    Wilds.add(class CoalVein extends Wild {
        static id = "coalVein";
        static models = false;
        static abilities = [new Vein({ chance: 0.75, tired: 0.15, stone: 0.5, chips: 0x2a2624 }), new Gives({ item: "coal" })];
    });
    Wilds.add(class QuartzVein extends Wild {
        static id = "quartzVein";
        static models = false;
        static abilities = [new Vein({ chance: 0.55, tired: 0.15, stone: 0.5, chips: 0x8d8a80 }), new Gives({ item: "quartz" })];
    });
    Wilds.add(class IronVein extends Wild {
        static id = "ironVein";
        static models = false;
        static abilities = [new Vein({ chance: 0.55, tired: 0.15, stone: 0.5, chips: 0x8d8a80 }), new Gives({ item: "ironOre" })];
    });
    Wilds.add(class CopperVein extends Wild {
        static id = "copperVein";
        static models = false;
        static abilities = [new Vein({ chance: 0.55, tired: 0.15, stone: 0.5, chips: 0x8d8a80 }), new Gives({ item: "copperOre" })];
    });
    /* Rare even in its vein. */
    Wilds.add(class GoldVein extends Wild {
        static id = "goldVein";
        static models = false;
        static abilities = [new Vein({ chance: 0.18, tired: 0.15, stone: 0.5, chips: 0x8d8a80 }), new Gives({ item: "goldNugget" })];
    });
})(typeof window !== "undefined" ? window : globalThis);
