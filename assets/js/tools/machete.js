/** Insel Adventure - the machete: a way through tall grass, and branches. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Tools) {
        require("../tool.js");
    }
    const { Craft, CutsGrass, Prunes } = InselAdventure.ToolAbilities;

    class Machete extends InselAdventure.Tool {
        static id = "machete";
        static model = "tools/machete";
        static reach = 2.8;
        static grip = [0.7, 2.3];
        static abilities = [
            new Craft({ cost: { branch: 1, stone: 3 }, craftTime: 3.5 }),
            new CutsGrass({ radius: 1.4, stamina: 1.5, tuft: 3.2, branch: 0.3, move: "swing", paths: true }),
            new Prunes()
        ];
    }
    InselAdventure.Tools.add(Machete);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Machete;
    }
})(typeof window !== "undefined" ? window : globalThis);
