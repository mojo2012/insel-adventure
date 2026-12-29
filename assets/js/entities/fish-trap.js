/** Insel Adventure - the fish trap: woven of branches and reeds, laid in shallow water. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.Abilities && InselAdventure.Abilities.CatchesFish)) {
        require("../abilities/catches-fish.js");
    }
    const { CatchesFish, MapSign } = InselAdventure.Abilities;

    class FishTrap extends InselAdventure.Entity {
        static id = "fishTrap";
        static model = "fishTrap";
        static saveAs = "fishTraps";
        static shared = false;
        static abilities = [
            new CatchesFish({ item: "fishTrap", reach: 3.8, ahead: 2.4, apart: 4, stake: 1.85, drawn: 160 }),
            new MapSign({ symbol: "trap" })
        ];
        /** Older saves have all its numbers in one row. @param {any} data */
        static upgrade(data) {
            if (Array.isArray(data.fishTraps)) {
                data.fishTraps = data.fishTraps.map(function (/** @type {any} */ e) {
                    return Array.isArray(e) && e.length > 3 && !Array.isArray(e[3]) ? [e[0], e[1], e[2], e.slice(3)] : e;
                });
            }
        }
    }
    InselAdventure.Entities.add(FishTrap);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = FishTrap;
    }
})(typeof window !== "undefined" ? window : globalThis);
