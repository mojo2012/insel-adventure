/** Insel Adventure - finds: the old places of the priests at the volcano. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Relics) {
        require("../relic.js");
    }
    const { Relic, Relics } = InselAdventure, { Tells, Stays, Holds, Warms, KnowsFires } = InselAdventure.RelicAbilities;

    Relics.add(class PictureTabletThreeAnimals extends Relic {
        static id = "beasts";
        static place = "firesite";
        static abilities = [new Tells(), new Stays(), new KnowsFires()];
    });
    Relics.add(class VolcanicGlassMirror extends Relic {
        static id = "mirror";
        static place = "firesite";
        static model = "finds/mirror";
        static abilities = [new Tells()];
    });
    Relics.add(class TwoSandals extends Relic {
        static id = "sandals";
        static place = "firesite";
        static model = "finds/sandals";
        static abilities = [new Tells()];
    });
    Relics.add(class CordQuietDays extends Relic {
        static id = "tally";
        static place = "firetemple";
        static model = "finds/knots";
        static abilities = [new Tells()];
    });
    Relics.add(class BenchWarmSpring extends Relic {
        static id = "spring";
        static place = "firetemple";
        static abilities = [new Tells(), new Stays()];
    });
    Relics.add(class HeartFireMountain extends Relic {
        static id = "heart";
        static place = "firetemple";
        static model = "finds/heart";
        static abilities = [new Tells(), new Warms()];
    });
    Relics.add(class TabletLastPriestess extends Relic {
        static id = "farewell";
        static place = "firetemple";
        static abilities = [new Tells(), new Stays()];
    });
    Relics.add(class JarOfferings extends Relic {
        static id = "s-shrine";
        static place = "firesite";
        static model = "finds/jar";
        static abilities = [new Holds({ items: { grain: 6, torch: 2 } })];
    });
    Relics.add(class PriestsStorageJar extends Relic {
        static id = "s-priest";
        static place = "firesite";
        static model = "finds/jar";
        static abilities = [new Holds({ items: { clay: 6, grain: 4 } })];
    });
    Relics.add(class JarYellowPowder extends Relic {
        static id = "s-ember";
        static place = "firetemple";
        static model = "finds/jar";
        static abilities = [new Holds({ items: { sulfur: 4, charcoal: 4 } })];
    });
    Relics.add(class ChestBehindFire extends Relic {
        static id = "s-fire";
        static place = "firetemple";
        static model = "finds/chest";
        static abilities = [new Holds({ items: { goldNugget: 5, quartz: 3 } })];
    });
})(typeof window !== "undefined" ? window : globalThis);
