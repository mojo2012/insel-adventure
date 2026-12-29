/** Insel Adventure - the band saw: for ancient giants. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Tools) {
        require("../tool.js");
    }
    const { Craft, Fells, CutsLogs } = InselAdventure.ToolAbilities;

    class Bandsaw extends InselAdventure.Tool {
        static id = "bandsaw";
        static model = "tools/bandsaw";
        static reach = 3.4;
        static grip = [0.7, 2.3];
        static abilities = [
            new Craft({ cost: { wood: 3, branch: 2, ironOre: 2 }, craftTime: 6 }),
            new Fells({ trees: "giant", needs: 8, stamina: 4.5, blows: 3, move: "bandsaw" }),
            new CutsLogs({ more: 2, stamina: 0.9, move: "bandsaw" })
        ];
    }
    InselAdventure.Tools.add(Bandsaw);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Bandsaw;
    }
})(typeof window !== "undefined" ? window : globalThis);
