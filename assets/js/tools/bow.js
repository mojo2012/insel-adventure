/** Insel Adventure - the bow: shoots arrows. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Tools) {
        require("../tool.js");
    }
    const { Craft, Shoots } = InselAdventure.ToolAbilities;

    class Bow extends InselAdventure.Tool {
        static id = "bow";
        static model = "tools/bow";
        static reach = 20;
        static grip = [-0.6, 1.9];
        static abilities = [
            new Craft({ cost: { branch: 3, reed: 2 }, craftTime: 4 }),
            new Shoots({ missile: "arrow", speed: [15, 36], range: 70, damage: 45, unaware: 1.7, stamina: 2, raise: 0.05, dots: 1, sound: 1500 })
        ];
    }
    InselAdventure.Tools.add(Bow);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Bow;
    }
})(typeof window !== "undefined" ? window : globalThis);
