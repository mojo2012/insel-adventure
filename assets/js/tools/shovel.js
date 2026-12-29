/** Insel Adventure - the shovel: holes, trenches and ground water. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Tools) {
        require("../tool.js");
    }
    const { Craft, Digs } = InselAdventure.ToolAbilities;

    class Shovel extends InselAdventure.Tool {
        static id = "shovel";
        static model = "tools/shovel";
        static reach = 2.2;
        static grip = [-2.6, -0.35];
        static slide = 0.15;
        static abilities = [
            new Craft({ cost: { wood: 2, stone: 3 }, craftTime: 3.5 }),
            new Digs({ hole: { needs: 5, stamina: 3 }, trench: { needs: 4, stamina: 2 }, water: 8 })
        ];
    }
    InselAdventure.Tools.add(Shovel);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Shovel;
    }
})(typeof window !== "undefined" ? window : globalThis);
