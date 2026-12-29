/** Insel Adventure - finds: what the people of the sun left in the woods. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Relics) {
        require("../relic.js");
    }
    const { Relic, Relics } = InselAdventure, { Tells, Stays, Holds } = InselAdventure.RelicAbilities;

    Relics.add(class StoneWaymarker extends Relic {
        static id = "wayman";
        static place = "relic2";
        static at = [0, 0.9, 2.0];
        static abilities = [new Tells(), new Stays()];
    });
    Relics.add(class SleepingGiant extends Relic {
        static id = "bighead";
        static place = "relic";
        static at = [0, 0.9, 2.3];
        static abilities = [new Tells(), new Stays()];
    });
    Relics.add(class Sunstone extends Relic {
        static id = "sunstone";
        static place = "relic1";
        static at = [0, 1.0, 1.6];
        static abilities = [new Tells(), new Stays()];
    });
    Relics.add(class ToppledKing extends Relic {
        static id = "fallenking";
        static place = "relic4";
        static at = [1.6, 0.5, 1.4];
        static abilities = [new Tells(), new Stays()];
    });
    Relics.add(class SnakeBeneathEarth extends Relic {
        static id = "earthsnake";
        static place = "relic8";
        static at = [1.3, 0.6, 2.9];
        static abilities = [new Tells(), new Stays()];
    });
    Relics.add(class JarForestRuin extends Relic {
        static id = "s-hut";
        static place = "relic9";
        static at = [2.2, -1.4];
        static model = "finds/jar";
        static abilities = [new Holds({ items: { grain: 5, clay: 3 } })];
    });
    Relics.add(class JarBetweenColumns extends Relic {
        static id = "s-pillar";
        static place = "relic3";
        static at = [0.4, 0.6];
        static model = "finds/jar";
        static abilities = [new Holds({ items: { torch: 2, shell: 2 } })];
    });
})(typeof window !== "undefined" ? window : globalThis);
