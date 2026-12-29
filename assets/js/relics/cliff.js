/** Insel Adventure - finds: the dwellings of the people of the sun in the great cliff. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Relics) {
        require("../relic.js");
    }
    const { Relic, Relics } = InselAdventure, { Tells, Stays, Holds } = InselAdventure.RelicAbilities;

    Relics.add(class ShellFishhook extends Relic {
        static id = "hook";
        static place = "cliffCave";
        static model = "finds/hook";
        static abilities = [new Tells()];
    });
    Relics.add(class ClayFigure extends Relic {
        static id = "figure";
        static place = "cliffCave1";
        static model = "finds/figure";
        static abilities = [new Tells()];
    });
    Relics.add(class MuralGreatVoyage extends Relic {
        static id = "voyage";
        static place = "cliffCave2";
        static abilities = [new Tells(), new Stays()];
    });
    Relics.add(class KnottedCords extends Relic {
        static id = "knots";
        static place = "cliffCave2";
        static model = "finds/knots";
        static abilities = [new Tells()];
    });
    Relics.add(class SealedJar extends Relic {
        static id = "jar";
        static place = "cliffCave4";
        static model = "finds/jar";
        static abilities = [new Tells()];
    });
    Relics.add(class StorageJar extends Relic {
        static id = "s-cliff";
        static place = "cliffCave4";
        static model = "finds/jar";
        static abilities = [new Holds({ items: { grain: 6, coconut: 2 } })];
    });
})(typeof window !== "undefined" ? window : globalThis);
