/** Insel Adventure - finds: the camps and flotsam of the "Albatros". */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Relics) {
        require("../relic.js");
    }
    const { Relic, Relics } = InselAdventure, { Tells, Stays, Holds } = InselAdventure.RelicAbilities;

    Relics.add(class NameboardAlbatros extends Relic {
        static id = "albatros";
        static place = "flotsam";
        static abilities = [new Tells(), new Stays()];
    });
    Relics.add(class NoteCamp extends Relic {
        static id = "campnote";
        static place = "flotsam";
        static model = "finds/paper";
        static abilities = [new Tells()];
    });
    Relics.add(class LifeboatNumber2 extends Relic {
        static id = "lifeboat";
        static place = "flotsam";
        static abilities = [new Tells(), new Stays()];
    });
    Relics.add(class CooksChest extends Relic {
        static id = "s-galley";
        static place = "flotsam";
        static model = "finds/chest";
        static abilities = [new Holds({ items: { bread: 3, saltedMeat: 3, orange: 4, pan: 1 } })];
    });
    Relics.add(class ShipsCarpentersChest extends Relic {
        static id = "s-carpenter";
        static place = "flotsam";
        static model = "finds/chest";
        static abilities = [new Holds({ items: { metalParts: 3, rope: 2, ironBar: 1 } })];
    });
    Relics.add(class CargoCrate extends Relic {
        static id = "s-cargo";
        static place = "flotsam";
        static model = "finds/crate";
        static abilities = [new Holds({ items: { grain: 10, salt: 4, saltedFish: 2 } })];
    });
    Relics.add(class CrateHold extends Relic {
        static id = "s-lamps";
        static place = "flotsam";
        static model = "finds/crate";
        static abilities = [new Holds({ items: { torch: 3, coal: 4, sleepMat: 1 } })];
    });
    Relics.add(class WashedUpCrate extends Relic {
        static id = "s-tide1";
        static place = "flotsam1";
        static model = "finds/crate";
        static abilities = [new Holds({ items: { wood: 4, orange: 2 } })];
    });
    Relics.add(class WashedUpCrate extends Relic {
        static id = "s-tide2";
        static place = "flotsam2";
        static model = "finds/crate";
        static abilities = [new Holds({ items: { wood: 4, bread: 1 } })];
    });
})(typeof window !== "undefined" ? window : globalThis);
