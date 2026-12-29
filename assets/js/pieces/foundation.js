/** Insel Adventure - foundation: every base begins with one; posts even out the ground. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Pieces) {
        require("../piece.js");
    }
    const { PartPlan, Founds, Deck, Footing, EitherWay } = InselAdventure.PieceAbilities;

    class Foundation extends InselAdventure.Piece {
        static id = "foundation";
        static model = "building/foundation";
        static number = 0;
        static abilities = [
            new PartPlan({ time: 2.4, cost: [{ wood: 3 }, { wood: 4, stone: 1 }, { stone: 5, brick: 2 }], icon: "M3 15h26v5H3zM6 20v7M16 20v7M26 20v7" }),
            new Founds({ aim: 0 }),
            new Deck(),
            new Footing(),
            new EitherWay()
        ];
    }
    InselAdventure.Pieces.add(Foundation);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Foundation;
    }
})(typeof window !== "undefined" ? window : globalThis);
