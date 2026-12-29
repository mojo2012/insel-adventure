/** Insel Adventure - roof corner: joins two slopes over a corner of the house. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Pieces) {
        require("../piece.js");
    }
    const { PartPlan, OnWalls, Slopes } = InselAdventure.PieceAbilities;

    class RoofCorner extends InselAdventure.Piece {
        static id = "corner";
        static model = "building/corner";
        static number = 10;
        static abilities = [
            new PartPlan({ time: 1.8, cost: [{ wood: 1, reed: 2 }, { wood: 3 }, { wood: 2, clay: 2 }], icon: "M3 25 16 7l13 18zM16 7v18" }),
            new OnWalls({ aim: 0.9 }),
            new Slopes({ sides: 2 })
        ];
    }
    InselAdventure.Pieces.add(RoofCorner);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = RoofCorner;
    }
})(typeof window !== "undefined" ? window : globalThis);
