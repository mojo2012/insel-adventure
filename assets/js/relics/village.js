/** Insel Adventure - finds: the village of the fishing folk. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Relics) {
        require("../relic.js");
    }
    const { Relic, Relics } = InselAdventure, { Tells, Holds } = InselAdventure.RelicAbilities;

    Relics.add(class FishermensDiary extends Relic {
        static id = "diary";
        static place = "village";
        static model = "finds/book";
        static abilities = [new Tells()];
    });
    Relics.add(class ToyBoat extends Relic {
        static id = "toy";
        static place = "village";
        static model = "finds/toy";
        static abilities = [new Tells()];
    });
    Relics.add(class FishermensStorageJar extends Relic {
        static id = "s-village";
        static place = "village";
        static model = "finds/jar";
        static abilities = [new Holds({ items: { grain: 8, fish: 1 } })];
    });
})(typeof window !== "undefined" ? window : globalThis);
