/** Insel Adventure - floor: ceiling of one storey and floor of the next. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Pieces) {
        require("../piece.js");
    }
    const { PartPlan, OnWalls, Deck, Blocks, EitherWay } = InselAdventure.PieceAbilities;
    const { CELL, SLAB } = InselAdventure.PieceGrid;

    class Floor extends InselAdventure.Piece {
        static id = "floor";
        static model = "building/floor";
        static number = 6;
        static abilities = [
            new PartPlan({ time: 1.8, cost: [{ wood: 2 }, { wood: 3 }, { wood: 2, stone: 1, metalParts: 1 }], icon: "M3 19 16 12l13 7-13 7zM9.5 15.5l13 7M16 12v0" }),
            new OnWalls({ aim: 0 }),
            new Deck(),
            /* A little larger than the cell: no gap to fall through at a seam. */
            new Blocks({ boxes: [{ half: [CELL / 2 + 0.01, CELL / 2 + 0.01], from: -SLAB, to: 0, slab: true }] }),
            new EitherWay()
        ];
    }
    InselAdventure.Pieces.add(Floor);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Floor;
    }
})(typeof window !== "undefined" ? window : globalThis);
