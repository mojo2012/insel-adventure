/** Insel Adventure - steps: from the ground up to a foundation. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Pieces) {
        require("../piece.js");
    }
    const { PartPlan, ToEdge, Flight } = InselAdventure.PieceAbilities;

    class Steps extends InselAdventure.Piece {
        static id = "steps";
        static model = "building/steps";
        static number = 8;
        static abilities = [
            new PartPlan({ time: 1.8, cost: [{ wood: 2 }, { wood: 3 }, { stone: 3 }], icon: "M4 27h24V15h-8v4h-8v4H4z" }),
            new ToEdge({ aim: -0.3 }),
            new Flight()
        ];
    }
    InselAdventure.Pieces.add(Steps);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Steps;
    }
})(typeof window !== "undefined" ? window : globalThis);
