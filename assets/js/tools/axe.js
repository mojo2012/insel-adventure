/** Insel Adventure - the axe: fells trees. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Tools) {
        require("../tool.js");
    }
    const { Craft, Fells, CutsLogs } = InselAdventure.ToolAbilities;

    class Axe extends InselAdventure.Tool {
        static id = "axe";
        static model = "tools/axe";
        static reach = 3.4;
        static grip = [0.75, 2.45];
        static abilities = [
            new Craft({ cost: { wood: 3, stone: 2 }, craftTime: 3 }),
            new Fells({ trees: "common", needs: 4, stamina: 2.2, blows: 1, move: "chop" }),
            new CutsLogs({ more: 0, stamina: 2.2, move: "chop" })
        ];
    }
    InselAdventure.Tools.add(Axe);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Axe;
    }
})(typeof window !== "undefined" ? window : globalThis);
