/** Insel Adventure - the scythe: mows grain and grass. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Tools) {
        require("../tool.js");
    }
    const { Craft, Reaps, CutsGrass } = InselAdventure.ToolAbilities;

    class Scythe extends InselAdventure.Tool {
        static id = "scythe";
        static model = "tools/scythe";
        static reach = 3;
        static grip = [1, 2.9];
        static abilities = [
            new Craft({ cost: { wood: 3, stone: 2 }, craftTime: 3.5 }),
            new Reaps({ radius: 1.7, stamina: 2, suggest: true }),
            new CutsGrass({ radius: 1.9, stamina: 1.5, tuft: 3.2, move: "mow" })
        ];
    }
    InselAdventure.Tools.add(Scythe);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Scythe;
    }
})(typeof window !== "undefined" ? window : globalThis);
