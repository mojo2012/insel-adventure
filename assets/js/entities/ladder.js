/** Insel Adventure - the ladder: leans on trees and rocks. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Gears) {
        require("../tree-gear.js");
    }
    const { Leans } = InselAdventure.GearAbilities;

    class Ladder extends InselAdventure.Gear {
        static id = "ladder";
        static model = "parts/ladder";
        static number = 0;
        static abilities = [
            /* One can stand and rest on it. */
            new Leans({ length: 5.2, stand: 1.25, speed: 2.2, stamina: 0.8, hold: 0, pitch: 520 })
        ];
    }
    InselAdventure.Gears.add(Ladder);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Ladder;
    }
})(typeof window !== "undefined" ? window : globalThis);
