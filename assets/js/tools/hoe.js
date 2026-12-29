/** Insel Adventure - the hoe: turns meadows into fields. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Tools) {
        require("../tool.js");
    }
    const { Craft, Tills } = InselAdventure.ToolAbilities;

    class Hoe extends InselAdventure.Tool {
        static id = "hoe";
        static model = "tools/hoe";
        static reach = 2.2;
        static grip = [0.6, 2.9];
        static abilities = [
            new Craft({ cost: { wood: 2, stone: 2 }, craftTime: 3 }),
            new Tills({ stamina: 2.5 })
        ];
    }
    InselAdventure.Tools.add(Hoe);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Hoe;
    }
})(typeof window !== "undefined" ? window : globalThis);
