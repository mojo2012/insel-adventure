/** Insel Adventure - the trowel: looks for clay and worms. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Tools) {
        require("../tool.js");
    }
    const { Craft, DigsLittle } = InselAdventure.ToolAbilities;

    class Trowel extends InselAdventure.Tool {
        static id = "trowel";
        static model = "tools/trowel";
        static reach = 1.8;
        static grip = [-2.4, -0.3];
        static abilities = [
            new Craft({ cost: { branch: 1, stone: 1 }, craftTime: 2.5 }),
            new DigsLittle({ needs: 2, stamina: 1.2 })
        ];
    }
    InselAdventure.Tools.add(Trowel);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Trowel;
    }
})(typeof window !== "undefined" ? window : globalThis);
