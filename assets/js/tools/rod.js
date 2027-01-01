/** Insel Adventure - the fishing rod. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Tools) {
        require("../tool.js");
    }
    const { Craft, CastsLine } = InselAdventure.ToolAbilities;

    class Rod extends InselAdventure.Tool {
        static id = "rod";
        static model = "tools/rod";
        static reach = 16;
        static grip = [0.8, 2.4];
        static abilities = [
            new Craft({ cost: { wood: 4 }, craftTime: 4 }),
            new CastsLine({ speed: [6, 12], range: 30, stamina: 1, raise: 0.35, dots: 0.7, sound: 900 })
        ];
    }
    InselAdventure.Tools.add(Rod);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Rod;
    }
})(typeof window !== "undefined" ? window : globalThis);
