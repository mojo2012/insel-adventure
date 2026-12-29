/** Insel Adventure - doorway: a frame one walks through, carries like a wall. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Pieces) {
        require("../piece.js");
    }
    const { PartPlan, OnEdge, Bears, Frame, Blocks, Posts, EitherWay } = InselAdventure.PieceAbilities;
    const { CELL, STOREY, SLAB, WALL, DOOR_W, DOOR_H } = InselAdventure.PieceGrid;
    const SIDE = (CELL - DOOR_W) / 4;   // half of what is left on each side of the way through

    class Doorway extends InselAdventure.Piece {
        static id = "doorway";
        static model = "building/doorway";
        static number = 3;
        static abilities = [
            new PartPlan({ time: 1.8, cost: [{ wood: 2 }, { wood: 3 }, { wood: 1, stone: 1, brick: 2 }], icon: "M5 27V5h22v22h-6V12H11v15z" }),
            new OnEdge({ aim: 1.3 }),
            new Bears(),
            new Frame(),
            new Blocks({ boxes: [
                { at: SIDE - CELL / 2, half: [SIDE, WALL / 2], to: STOREY - SLAB },
                { at: CELL / 2 - SIDE, half: [SIDE, WALL / 2], to: STOREY - SLAB },
                { half: [DOOR_W / 2, WALL / 2], from: DOOR_H, to: STOREY - SLAB }
            ] }),
            new Posts({ tall: true }),
            new EitherWay()
        ];
    }
    InselAdventure.Pieces.add(Doorway);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Doorway;
    }
})(typeof window !== "undefined" ? window : globalThis);
