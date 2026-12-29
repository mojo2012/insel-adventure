/** Insel Adventure - the landing net: for small animals. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Tools) {
        require("../tool.js");
    }
    const { Craft, Nets } = InselAdventure.ToolAbilities;

    class Net extends InselAdventure.Tool {
        static id = "net";
        static model = "tools/net";
        static reach = 2.6;
        static grip = [0.6, 2.9];
        static abilities = [
            new Craft({ cost: { branch: 2, grassTuft: 3 }, craftTime: 3 }),
            new Nets({ stamina: 2 })
        ];
    }
    InselAdventure.Tools.add(Net);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Net;
    }
})(typeof window !== "undefined" ? window : globalThis);
