/** Insel Adventure - palms. */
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
    const { PalmShape, OnBeach, BearsFruit, PickedInCrown, Timber } = InselAdventure.WildAbilities;

    Wilds.add(class CoconutPalm extends Wild {
        static id = "coconutPalm";
        static models = ["nature/palm-trunk", "nature/palm-heart", "nature/palm-frond", "food/coconut"];
        static abilities = [
            new PalmShape(), new OnBeach(),
            new BearsFruit({ item: "coconut", felled: 1 }), new PickedInCrown({ seconds: 0.9 }),
            new Timber({ hits: 5, wood: 6 })
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
