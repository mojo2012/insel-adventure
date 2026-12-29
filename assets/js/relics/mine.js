/** Insel Adventure - finds: the old mine of the castaways of the "Morgenstern". */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Relics) {
        require("../relic.js");
    }
    const { Relic, Relics } = InselAdventure, { Tells, Stays, Holds } = InselAdventure.RelicAbilities;

    Relics.add(class MineJournal extends Relic {
        static id = "minebook";
        static place = "mine";
        static model = "finds/book";
        static abilities = [new Tells()];
    });
    Relics.add(class MinersLamp extends Relic {
        static id = "lamp";
        static place = "mine";
        static model = "finds/lamp";
        static abilities = [new Tells()];
    });
    Relics.add(class WarningSignTunnel extends Relic {
        static id = "warning";
        static place = "mine";
        static abilities = [new Tells(), new Stays()];
    });
    Relics.add(class Toolbox extends Relic {
        static id = "s-mine";
        static place = "mine";
        static model = "finds/crate";
        static abilities = [new Holds({ items: { wood: 5, stone: 4 } })];
    });
})(typeof window !== "undefined" ? window : globalThis);
