/** Insel Adventure - finds: the temple of the sun and the fortress. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Relics) {
        require("../relic.js");
    }
    const { Relic, Relics } = InselAdventure, { Tells, Stays, Holds, OpensGate } = InselAdventure.RelicAbilities;

    Relics.add(class PictureColumnThreeSuns extends Relic {
        static id = "calendar";
        static place = "temple";
        static abilities = [new Tells(), new Stays()];
    });
    Relics.add(class GoldenMaskSunKing extends Relic {
        static id = "mask";
        static place = "temple";
        static model = "finds/mask";
        static abilities = [new Tells()];
    });
    Relics.add(class SunDiscEvening extends Relic {
        static id = "disc3";
        static place = "fortress";
        static model = "finds/disc";
        static abilities = [new Tells(), new OpensGate({ gate: "sungate" })];
    });
    Relics.add(class VolcanicGlassBlade extends Relic {
        static id = "spear";
        static place = "fortress";
        static model = "finds/blade";
        static abilities = [new Tells()];
    });
    Relics.add(class GuardsJar extends Relic {
        static id = "s-fort";
        static place = "fortress";
        static model = "finds/jar";
        static abilities = [new Holds({ items: { grain: 5, stone: 2 } })];
    });
})(typeof window !== "undefined" ? window : globalThis);
