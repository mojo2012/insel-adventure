/** Insel Adventure - the spear: thrown, or thrust close by. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Tools) {
        require("../tool.js");
    }
    const { Craft, Throws } = InselAdventure.ToolAbilities;

    class Spear extends InselAdventure.Tool {
        static id = "spear";
        static model = "tools/spear";
        static reach = 9;
        static grip = [0.8, 2.4];
        static abilities = [
            new Craft({ cost: { branch: 2, stone: 1 }, craftTime: 3.5 }),
            new Throws({
                speed: [13, 27], range: 30, damage: 62, unaware: 1.7, stamina: 3, raise: 0.05, loose: 2, dots: 0.7, sees: 24, sound: 1100,
                thrust: { damage: 30, unaware: 1, stamina: 1.6, reach: 2.8, hits: 3.2 }
            })
        ];
    }
    InselAdventure.Tools.add(Spear);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Spear;
    }
})(typeof window !== "undefined" ? window : globalThis);
