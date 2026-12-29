/** Insel Adventure - the campfire: warmth, light and a place to cook. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Abilities) {
        require("../abilities.js");
    }
    const { BuildPlan, Placement, Solid, Heap, Fire, MapSign } = InselAdventure.Abilities;

    class Campfire extends InselAdventure.Entity {
        static id = "fire";
        static model = "campfire";
        static saveAs = "fires";
        static foot = { reach: 0, deeper: 0 };
        static abilities = [
            new BuildPlan({ page: "supplies", cost: { wood: 5, stone: 3 }, buildTime: 5 }),
            new Placement({ distance: 4.6, radius: 1.6, clear: 3.2, room: 2.2, grass: 1.6, pit: 1.6, base: 1.6 }),
            new Solid({ shape: "round", radius: 1.25 }),
            new Heap({ sunk: 0.03 }),
            new Fire({ warms: 9, cook: 4.4, light: { night: 29, day: 13.05 }, seen: 200 }),
            new MapSign({ symbol: "fire" })
        ];
    }
    InselAdventure.Entities.add(Campfire);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Campfire;
    }
})(typeof window !== "undefined" ? window : globalThis);
