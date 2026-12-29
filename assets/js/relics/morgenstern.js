/** Insel Adventure - finds: the wreck of the "Morgenstern". */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Relics) {
        require("../relic.js");
    }
    const { Relic, Relics } = InselAdventure, { Tells, Stays, Holds } = InselAdventure.RelicAbilities;

    Relics.add(class LogbookMorgenstern extends Relic {
        static id = "logbook";
        static place = "ship";
        static model = "finds/book";
        static abilities = [new Tells()];
    });
    Relics.add(class ShipsBell extends Relic {
        static id = "bell";
        static place = "ship";
        static abilities = [new Tells(), new Stays()];
    });
    Relics.add(class ChestHold extends Relic {
        static id = "s-ship";
        static place = "ship";
        static model = "finds/chest";
        static abilities = [new Holds({ items: { stone: 6, shell: 5, wood: 3 } })];
    });
    Relics.add(class CarpentersChest extends Relic {
        static id = "s-deck";
        static place = "ship";
        static model = "finds/crate";
        static abilities = [new Holds({ items: { wood: 6 } })];
    });
})(typeof window !== "undefined" ? window : globalThis);
