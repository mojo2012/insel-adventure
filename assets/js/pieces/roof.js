/** Insel Adventure - roof: slopes over one cell, rows of it rise on. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Pieces) {
        require("../piece.js");
    }
    const { PartPlan, OnWalls, Slopes } = InselAdventure.PieceAbilities;

    class Roof extends InselAdventure.Piece {
        static id = "roof";
        static model = "building/roof";
        static number = 9;
        static abilities = [
            new PartPlan({ time: 1.8, cost: [{ wood: 1, reed: 2 }, { wood: 3 }, { wood: 2, clay: 2 }], icon: "M3 24 27 8v16zM11 18.7V24M19 13.3V24" }),
            new OnWalls({ aim: 0.9 }),
            new Slopes({ sides: 1 })
        ];
    }
    InselAdventure.Pieces.add(Roof);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Roof;
    }
})(typeof window !== "undefined" ? window : globalThis);
