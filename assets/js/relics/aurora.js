/** Insel Adventure - finds: the balloon "Aurora" in the old oak. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Relics) {
        require("../relic.js");
    }
    const { Relic, Relics } = InselAdventure, { Tells, Stays, Holds } = InselAdventure.RelicAbilities;

    Relics.add(class BasketAurora extends Relic {
        static id = "balloon";
        static place = "balloon";
        static abilities = [new Tells(), new Stays()];
    });
    Relics.add(class IdaWolffsFlightLog extends Relic {
        static id = "flightlog";
        static place = "balloon";
        static model = "finds/book";
        static abilities = [new Tells()];
    });
    Relics.add(class BalloonistsTravelTrunk extends Relic {
        static id = "s-pilot";
        static place = "balloon";
        static model = "finds/chest";
        static abilities = [new Holds({ items: { bread: 2, smokedMeat: 2, apple: 3, sleepMat: 1 } })];
    });
    Relics.add(class ToolboxAurora extends Relic {
        static id = "s-ballast";
        static place = "balloon";
        static model = "finds/crate";
        static abilities = [new Holds({ items: { rope: 3, coal: 4, metalParts: 2 } })];
    });
})(typeof window !== "undefined" ? window : globalThis);
