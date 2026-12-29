/** Insel Adventure - stairs: lead up one storey. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Pieces) {
        require("../piece.js");
    }
    const { PartPlan, OnDeck, Rises } = InselAdventure.PieceAbilities;

    class Stairs extends InselAdventure.Piece {
        static id = "stairs";
        static model = "building/stairs";
        static number = 7;
        static abilities = [
            new PartPlan({ time: 2.4, cost: [{ wood: 3 }, { wood: 4 }, { stone: 3, metalParts: 1 }], icon: "M4 27h24V6h-6v5h-6v5h-6v5H4z" }),
            new OnDeck({ aim: 1.3 }),
            new Rises({ half: 1.3 })
        ];
    }
    InselAdventure.Pieces.add(Stairs);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Stairs;
    }
})(typeof window !== "undefined" ? window : globalThis);
