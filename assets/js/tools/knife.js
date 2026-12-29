/** Insel Adventure - the knife: reeds, birch bark and game. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Tools) {
        require("../tool.js");
    }
    const { Craft, CutsReed, TakesBark, Butchers, CutsGrass } = InselAdventure.ToolAbilities;

    class Knife extends InselAdventure.Tool {
        static id = "knife";
        static model = "tools/knife";
        static reach = 2.4;
        static grip = [0.7, 2.3];
        static abilities = [
            new Craft({ cost: { wood: 1, stone: 1 }, craftTime: 2.5 }),
            new CutsReed({ stamina: 2, move: "cut" }),
            new TakesBark(),
            new Butchers(),
            new CutsGrass({ radius: 0.8, stamina: 2, tuft: 3.2, move: "cut" })
        ];
    }
    InselAdventure.Tools.add(Knife);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Knife;
    }
})(typeof window !== "undefined" ? window : globalThis);
