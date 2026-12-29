/** Insel Adventure - half wall: a railing, carries nothing. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Pieces) {
        require("../piece.js");
    }
    const { PartPlan, OnEdge, Blocks, Posts, EitherWay } = InselAdventure.PieceAbilities;
    const { CELL, WALL, HALF } = InselAdventure.PieceGrid;

    class HalfWall extends InselAdventure.Piece {
        static id = "halfwall";
        static model = "building/halfwall";
        static number = 5;
        static abilities = [
            new PartPlan({ time: 1.2, cost: [{ wood: 1 }, { wood: 2 }, { stone: 2 }], icon: "M4 15h24v12H4zM12 15v12M20 15v12" }),
            new OnEdge({ aim: 0.6 }),
            new Blocks({ boxes: [{ half: [CELL / 2, WALL / 2], to: HALF }] }),
            new Posts({ tall: false }),
            new EitherWay()
        ];
    }
    InselAdventure.Pieces.add(HalfWall);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = HalfWall;
    }
})(typeof window !== "undefined" ? window : globalThis);
