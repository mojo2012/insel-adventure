/** Insel Adventure - door: hangs in a door frame, opens and shuts with E. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Pieces) {
        require("../piece.js");
    }
    const { PartPlan, InFrame, Swings } = InselAdventure.PieceAbilities;

    class Door extends InselAdventure.Piece {
        static id = "door";
        static model = "building/door";
        static number = 4;
        static abilities = [
            new PartPlan({ time: 1.2, cost: [{ wood: 1, reed: 1 }, { wood: 3 }, { wood: 2, metalParts: 1 }], icon: "M9 4h14v24H9zM9 10h14M9 22h14M19.5 16v2" }),
            new InFrame({ aim: 1.3 }),
            new Swings()
        ];
    }
    InselAdventure.Pieces.add(Door);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Door;
    }
})(typeof window !== "undefined" ? window : globalThis);
