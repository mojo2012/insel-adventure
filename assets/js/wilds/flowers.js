/** Insel Adventure - flowers to pick; those that only stand there are in data/meadow.js. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Wilds) {
        require("../wild.js");
    }
    const { Wild, Wilds } = InselAdventure, { GrowsInMeadows, Gives } = InselAdventure.WildAbilities;

    Wilds.add(class Daisy extends Wild {
        static id = "daisy";
        static models = ["plants/daisy-picked"];
        static abilities = [new GrowsInMeadows({ share: 0.24, size: [0.95, 1.35] }), new Gives({ item: "daisy", backHours: 4 })];
    });

    Wilds.add(class Buttercup extends Wild {
        static id = "buttercup";
        static models = ["plants/buttercup-picked"];
        static abilities = [new GrowsInMeadows({ share: 0.22, size: [0.95, 1.35] }), new Gives({ item: "buttercup", backHours: 4 })];
    });

    Wilds.add(class Poppy extends Wild {
        static id = "poppy";
        static models = ["plants/poppy-picked"];
        static abilities = [new GrowsInMeadows({ share: 0.16, size: [0.95, 1.35] }), new Gives({ item: "poppy", backHours: 4 })];
    });

    Wilds.add(class Cornflower extends Wild {
        static id = "cornflower";
        static models = ["plants/cornflower-picked"];
        static abilities = [new GrowsInMeadows({ share: 0.16, size: [0.95, 1.35] }), new Gives({ item: "cornflower", backHours: 4 })];
    });

    Wilds.add(class Lavender extends Wild {
        static id = "lavender";
        static models = ["plants/lavender-picked"];
        static abilities = [new GrowsInMeadows({ share: 0.11, size: [0.95, 1.35] }), new Gives({ item: "lavender", backHours: 4 })];
    });

    Wilds.add(class Clover extends Wild {
        static id = "clover";
        static models = ["plants/clover-picked"];
        static abilities = [new GrowsInMeadows({ share: 0.11, size: [0.95, 1.35] }), new Gives({ item: "clover", backHours: 4 })];
    });
})(typeof window !== "undefined" ? window : globalThis);
