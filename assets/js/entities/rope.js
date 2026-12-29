/** Insel Adventure - the climbing rope: hangs from the crown of a tree. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Gears) {
        require("../tree-gear.js");
    }
    const { Hangs } = InselAdventure.GearAbilities;

    class Rope extends InselAdventure.Gear {
        static id = "rope";
        static model = "parts/rope";
        static number = 1;
        static abilities = [
            /* Quick both ways. */
            new Hangs({ speed: 1.75, stamina: 1.3, slide: 3.6, pitch: 2400 })
        ];
    }
    InselAdventure.Gears.add(Rope);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Rope;
    }
})(typeof window !== "undefined" ? window : globalThis);
