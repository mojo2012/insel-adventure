/** Insel Adventure - wall: a wall that carries the storey above. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Pieces) {
        require("../piece.js");
    }
    const { PartPlan, OnEdge, Bears, Blocks, Posts, EitherWay } = InselAdventure.PieceAbilities;
    const { CELL, STOREY, SLAB, WALL } = InselAdventure.PieceGrid;

    class Wall extends InselAdventure.Piece {
        static id = "wall";
        static model = "building/wall";
        static number = 1;
        static abilities = [
            new PartPlan({ time: 1.8, cost: [{ wood: 2 }, { wood: 3 }, { stone: 2, brick: 2 }], icon: "M5 5h22v22H5zM12.3 5v22M19.6 5v22" }),
            new OnEdge({ aim: 1.3 }),
            new Bears(),
            new Blocks({ boxes: [{ half: [CELL / 2, WALL / 2], to: STOREY - SLAB }] }),
            new Posts({ tall: true }),
            new EitherWay()
        ];
    }
    InselAdventure.Pieces.add(Wall);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Wall;
    }
})(typeof window !== "undefined" ? window : globalThis);
