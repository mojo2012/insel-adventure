/** Insel Adventure - the pickaxe: ore, fallen rock and boulders. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Tools) {
        require("../tool.js");
    }
    const { Craft, Breaks, Mines } = InselAdventure.ToolAbilities;

    class Pickaxe extends InselAdventure.Tool {
        static id = "pickaxe";
        static model = "tools/pickaxe";
        static reach = 3.2;
        static grip = [0.75, 2.45];
        static abilities = [
            new Craft({ cost: { wood: 2, metalParts: 2 }, craftTime: 5, found: true }),
            new Breaks({ blows: 2, extra: 1 }),
            new Mines()
        ];
    }
    InselAdventure.Tools.add(Pickaxe);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Pickaxe;
    }
})(typeof window !== "undefined" ? window : globalThis);
