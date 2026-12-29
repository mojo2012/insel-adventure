/** Insel Adventure - trunks that fell long ago. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.WildAbilities && InselAdventure.WildAbilities.OldTrunk)) {
        require("../abilities/trunks.js");
    }
    const { Wild, Wilds } = InselAdventure, { LiesInWoods, LiesUnderPalms, OldTrunk, WitheredCrown } = InselAdventure.WildAbilities;

    Wilds.add(class MossyTrunk extends Wild {
        static id = "mossyTrunk";
        static models = ["nature/log-mossy"];
        static abilities = [new LiesInWoods({ share: 0.38 }), new OldTrunk({ length: 8.5, radius: 0.36, sunk: 0.62, wood: 1.3, bark: "tree", saved: "mossy" })];
    });
    Wilds.add(class RootedTrunk extends Wild {
        static id = "rootedTrunk";
        static models = ["nature/log-rooted"];
        static abilities = [new LiesInWoods({ share: 0.24 }), new OldTrunk({ length: 10.5, radius: 0.33, sunk: 0.62, wood: 1.3, bark: "tree", saved: "rooted" })];
    });
    Wilds.add(class BareTrunk extends Wild {
        static id = "bareTrunk";
        static models = ["nature/log-bare"];
        static abilities = [new LiesInWoods({ share: 0.20 }), new OldTrunk({ length: 9.0, radius: 0.25, sunk: 0.82, wood: 1.3, bark: "tree", saved: "bare" })];
    });
    /* Not rotten yet, so there is more wood in it. */
    Wilds.add(class FreshTrunk extends Wild {
        static id = "freshTrunk";
        static models = ["nature/log-fresh"];
        static abilities = [
            new LiesInWoods({ share: 0.18 }), new WitheredCrown({ of: "leaves" }),
            new OldTrunk({ length: 10.0, radius: 0.27, sunk: 0.82, wood: 1.8, bark: "tree", saved: "fresh" })
        ];
    });
    Wilds.add(class PalmTrunk extends Wild {
        static id = "palmTrunk";
        static models = ["nature/log-palm"];
        static abilities = [
            new LiesUnderPalms({ share: 1 }), new WitheredCrown({ of: "fronds" }),
            new OldTrunk({ length: 8.5, radius: 0.17, sunk: 0.82, wood: 1.3, bark: "palm", saved: "palm" })
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
