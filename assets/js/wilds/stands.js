/** Insel Adventure - what stands close together and is cut: reeds, grain and grass. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Wilds) {
        require("../wild.js");
    }
    if (typeof require === "function") {
        require("../abilities/stands.js");
    }
    const { Wild, Wilds } = InselAdventure;
    const { InClumps, OnFields, GrowsWild, CoversMeadows, Gives } = InselAdventure.WildAbilities;

    Wilds.add(class Reed extends Wild {
        static id = "reed";
        static models = ["plants/reed"];
        static abilities = [
            new InClumps({
                share: 1, reach: 2.4, gives: 2, backHours: 72, stubble: 0.15, chips: 0xa8b060,
                colours: [{ colour: 0xffffff }, { colour: 0xe6f0d8 }, { colour: 0xffeec4 }, { colour: 0xd2dfc4 }]
            }),
            new Gives({ item: "reed" })
        ];
    });

    /* The first crop here is the one of old saves, which do not say what was sown. */
    Wilds.add(class Grain extends Wild {
        static id = "grain";
        static models = ["plants/wheat"];
        static abilities = [
            new OnFields({ hours: 60, gives: 3, young: 0x6f9c34, ripe: 0xb8a268, chips: 0xd9b45a }),
            new GrowsWild({ share: 1, gives: 1, backHours: 120 }),
            new Gives({ item: "grain" })
        ];
    });

    Wilds.add(class Grass extends Wild {
        static id = "grass";
        static models = false;   // the blades are drawn by ground-cover.js
        static abilities = [
            new CoversMeadows({ height: 1.3, backHours: 96, cutFrom: 0.3, slows: { from: 0.05, full: 0.6, pace: 0.5, sprint: 0.4 }, chips: 0xb0a860 }),
            new Gives({ item: "grassTuft" })
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
