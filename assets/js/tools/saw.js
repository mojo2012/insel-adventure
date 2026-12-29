/** Insel Adventure - the saw: cuts lying trunks up. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Tools) {
        require("../tool.js");
    }
    const { Craft, CutsLogs } = InselAdventure.ToolAbilities;

    class Saw extends InselAdventure.Tool {
        static id = "saw";
        static model = "tools/saw";
        static reach = 2.6;
        static grip = [0.7, 2.3];
        static abilities = [
            new Craft({ cost: { wood: 1, stone: 2 }, craftTime: 3 }),
            new CutsLogs({ more: 1, stamina: 1.2, move: "chop", suggest: true })
        ];
    }
    InselAdventure.Tools.add(Saw);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Saw;
    }
})(typeof window !== "undefined" ? window : globalThis);
