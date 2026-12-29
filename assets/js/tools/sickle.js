/** Insel Adventure - the sickle: reeds, grass and grain. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Tools) {
        require("../tool.js");
    }
    const { Craft, ReapsReed, CutsGrass, Reaps } = InselAdventure.ToolAbilities;

    class Sickle extends InselAdventure.Tool {
        static id = "sickle";
        static model = "tools/sickle";
        static reach = 2.6;
        static grip = [0.7, 2.3];
        static abilities = [
            new Craft({ cost: { branch: 1, stone: 2 }, craftTime: 3 }),
            new ReapsReed({ stamina: 1, move: "swing", more: 1, tufts: 1 }),
            new CutsGrass({ radius: 1.7, stamina: 1, tuft: 2.2, move: "swing", paths: true }),
            new Reaps({ radius: 0.9, stamina: 1.5 })
        ];
    }
    InselAdventure.Tools.add(Sickle);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Sickle;
    }
})(typeof window !== "undefined" ? window : globalThis);
