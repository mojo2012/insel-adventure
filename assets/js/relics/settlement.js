/** Insel Adventure - finds: the settlement of the miners of St. Barbara. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Relics) {
        require("../relic.js");
    }
    const { Relic, Relics } = InselAdventure, { Tells, Stays, Holds, IsTool, Shines } = InselAdventure.RelicAbilities;

    Relics.add(class Pickaxe extends Relic {
        static id = "pickaxe";
        static place = "settlement";
        static model = "finds/pickaxe";
        static abilities = [new IsTool({ tool: "pickaxe" }), new Tells()];
    });
    Relics.add(class CarbideLamp extends Relic {
        static id = "carbide";
        static place = "settlement";
        static model = "finds/carbide";
        static abilities = [new Tells(), new Shines()];
    });
    Relics.add(class PayrollStBarbaraMine extends Relic {
        static id = "payroll";
        static place = "settlement";
        static model = "finds/book";
        static abilities = [new Tells()];
    });
    Relics.add(class MinePlan extends Relic {
        static id = "mineplan";
        static place = "settlement";
        static model = "finds/paper";
        static abilities = [new Tells()];
    });
    Relics.add(class LetterTheres extends Relic {
        static id = "letter";
        static place = "settlement";
        static model = "finds/paper";
        static abilities = [new Tells()];
    });
    Relics.add(class Harmonica extends Relic {
        static id = "harmonica";
        static place = "settlement";
        static model = "finds/harmonica";
        static abilities = [new Tells()];
    });
    Relics.add(class RagDoll extends Relic {
        static id = "doll";
        static place = "settlement";
        static model = "finds/doll";
        static abilities = [new Tells()];
    });
    Relics.add(class FourCrossesSlope extends Relic {
        static id = "graves";
        static place = "settlement";
        static abilities = [new Tells(), new Stays()];
    });
    Relics.add(class EngineersChest extends Relic {
        static id = "s-smith";
        static place = "settlement";
        static model = "finds/crate";
        static abilities = [new Holds({ items: { metalParts: 4, ironBar: 1 } })];
    });
    Relics.add(class ProvisionsChest extends Relic {
        static id = "s-miner";
        static place = "settlement";
        static model = "finds/crate";
        static abilities = [new Holds({ items: { grain: 6, saltedMeat: 2 } })];
    });
    Relics.add(class ChestPowderHouse extends Relic {
        static id = "s-powder";
        static place = "settlement";
        static model = "finds/crate";
        static abilities = [new Holds({ items: { sulfur: 3, coal: 3 } })];
    });
})(typeof window !== "undefined" ? window : globalThis);
