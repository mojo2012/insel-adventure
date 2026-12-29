/** Insel Adventure - mushrooms of the dense forest. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Wilds) {
        require("../wild.js");
    }
    const { Wild, Wilds } = InselAdventure, { GrowsInWoods, Gives } = InselAdventure.WildAbilities;

    Wilds.add(class Porcini extends Wild {
        static id = "porcini";
        static models = ["plants/porcini"];
        static abilities = [new GrowsInWoods({ share: 0.24, size: [0.75, 1.3] }), new Gives({ item: "porcini", backHours: 6 })];
    });

    Wilds.add(class Chanterelle extends Wild {
        static id = "chanterelle";
        static models = ["plants/chanterelle"];
        static abilities = [new GrowsInWoods({ share: 0.26, size: [0.75, 1.3] }), new Gives({ item: "chanterelle", backHours: 6 })];
    });

    Wilds.add(class Russula extends Wild {
        static id = "russula";
        static models = ["plants/russula"];
        static abilities = [new GrowsInWoods({ share: 0.22, size: [0.75, 1.3] }), new Gives({ item: "russula", backHours: 6 })];
    });

    Wilds.add(class Parasol extends Wild {
        static id = "parasol";
        static models = ["plants/parasol"];
        static abilities = [new GrowsInWoods({ share: 0.15, size: [0.75, 1.3] }), new Gives({ item: "parasol", backHours: 6 })];
    });

    Wilds.add(class FlyAgaric extends Wild {
        static id = "flyAgaric";
        static models = ["plants/fly-agaric"];
        static abilities = [new GrowsInWoods({ share: 0.13, size: [0.75, 1.3] }), new Gives({ item: "flyAgaric", backHours: 6 })];
    });
})(typeof window !== "undefined" ? window : globalThis);
