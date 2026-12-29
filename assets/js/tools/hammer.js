/** Insel Adventure - the hammer: builds, and smashes rock. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Tools) {
        require("../tool.js");
    }
    const { Craft, Builds, Breaks } = InselAdventure.ToolAbilities;

    class Hammer extends InselAdventure.Tool {
        static id = "hammer";
        static model = "tools/hammer";
        static reach = 3.2;
        static grip = [0.75, 2.2];
        static abilities = [
            new Craft({ cost: { wood: 4, stone: 3 }, craftTime: 4 }),
            new Builds(),
            new Breaks({ blows: 1, extra: 0 })
        ];
    }
    InselAdventure.Tools.add(Hammer);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Hammer;
    }
})(typeof window !== "undefined" ? window : globalThis);
