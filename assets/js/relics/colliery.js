/** Insel Adventure - finds: the great mine of St. Barbara. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Relics) {
        require("../relic.js");
    }
    const { Relic, Relics } = InselAdventure, { Tells, Stays, Holds } = InselAdventure.RelicAbilities;

    Relics.add(class NamesPonyStable extends Relic {
        static id = "ponies";
        static place = "colliery";
        static abilities = [new Tells(), new Stays()];
    });
    Relics.add(class MineForemansDiary extends Relic {
        static id = "silver";
        static place = "colliery";
        static model = "finds/book";
        static abilities = [new Tells()];
    });
    Relics.add(class HewersChest extends Relic {
        static id = "s-stope";
        static place = "colliery";
        static model = "finds/crate";
        static abilities = [new Holds({ items: { coal: 5, ironOre: 3 } })];
    });
    Relics.add(class ChestDeepChamber extends Relic {
        static id = "s-deep";
        static place = "colliery";
        static model = "finds/chest";
        static abilities = [new Holds({ items: { goldNugget: 3, quartz: 4 } })];
    });
})(typeof window !== "undefined" ? window : globalThis);
