/** Insel Adventure - gable: closes the open side under a roof. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Pieces) {
        require("../piece.js");
    }
    const { PartPlan, UnderRoof, FillsGable } = InselAdventure.PieceAbilities;

    class Gable extends InselAdventure.Piece {
        static id = "gable";
        static model = "building/gable";
        static number = 11;
        static abilities = [
            new PartPlan({ time: 1.2, cost: [{ wood: 1, reed: 1 }, { wood: 2 }, { wood: 1, clay: 1 }], icon: "M3 25 16 9l13 16zM10 17v8M16 9v16M22 17v8" }),
            new UnderRoof({ aim: 0.6 }),
            new FillsGable()
        ];
    }
    InselAdventure.Pieces.add(Gable);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Gable;
    }
})(typeof window !== "undefined" ? window : globalThis);
