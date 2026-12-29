/** Insel Adventure - window: a wall with a view, carries like a wall. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Pieces) {
        require("../piece.js");
    }
    const { PartPlan, OnEdge, Bears, Blocks, Posts, EitherWay } = InselAdventure.PieceAbilities;
    const { CELL, STOREY, SLAB, WALL } = InselAdventure.PieceGrid;

    class Window extends InselAdventure.Piece {
        static id = "window";
        static model = "building/window";
        static number = 2;
        static abilities = [
            new PartPlan({ time: 1.8, cost: [{ wood: 2 }, { wood: 3 }, { wood: 1, stone: 1, brick: 2 }], icon: "M5 5h22v22H5zM11 11h10v8H11zM16 11v8" }),
            new OnEdge({ aim: 1.3 }),
            new Bears(),
            new Blocks({ boxes: [{ half: [CELL / 2, WALL / 2], to: STOREY - SLAB }] }),
            new Posts({ tall: true }),
            new EitherWay()
        ];
    }
    InselAdventure.Pieces.add(Window);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Window;
    }
})(typeof window !== "undefined" ? window : globalThis);
