/** Insel Adventure - finds: the caves in the mountains. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Relics) {
        require("../relic.js");
    }
    const { Relic, Relics } = InselAdventure, { Tells, Stays, Holds, OpensGate } = InselAdventure.RelicAbilities;

    Relics.add(class SunDiscMorning extends Relic {
        static id = "disc1";
        static place = "cave";
        static model = "finds/disc";
        static abilities = [new Tells(), new OpensGate({ gate: "sungate" })];
    });
    Relics.add(class NoteLostMan extends Relic {
        static id = "lost";
        static place = "cave";
        static model = "finds/paper";
        static abilities = [new Tells()];
    });
    Relics.add(class SunDiscNoon extends Relic {
        static id = "disc2";
        static place = "cave1";
        static model = "finds/disc";
        static abilities = [new Tells(), new OpensGate({ gate: "sungate" })];
    });
    Relics.add(class MuralFireMountain extends Relic {
        static id = "mountain";
        static place = "cave1";
        static abilities = [new Tells(), new Stays()];
    });
    Relics.add(class OfferingBowl extends Relic {
        static id = "bowl";
        static place = "cave2";
        static model = "finds/bowl";
        static abilities = [new Tells()];
    });
    Relics.add(class OldJar extends Relic {
        static id = "s-pool";
        static place = "cave2";
        static model = "finds/jar";
        static abilities = [new Holds({ items: { grain: 4, shell: 2 } })];
    });
    Relics.add(class TreasureHuntersChest extends Relic {
        static id = "s-crack";
        static place = "cave";
        static model = "finds/crate";
        static abilities = [new Holds({ items: { wood: 6 } })];
    });
})(typeof window !== "undefined" ? window : globalThis);
