/** Insel Adventure - the well: fresh water that never runs out. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Abilities) {
        require("../abilities.js");
    }
    const { BuildPlan, Placement, Solid, WaterSource, MapSign } = InselAdventure.Abilities;

    class Well extends InselAdventure.Entity {
        static id = "well";
        static model = "well";
        static saveAs = "wells";
        static foot = { reach: 1.7, deeper: 0 };
        static abilities = [
            new BuildPlan({ page: "supplies", cost: { stone: 12, rope: 1 }, buildTime: 12, tools: ["hammer", "shovel"] }),
            new Placement({ distance: 5.4, radius: 2.1, clear: 3.8, room: 2.1, grass: 1.7, pit: 1.7, base: 1.6 }),
            new Solid({ shape: "round" }),
            new WaterSource({ reach: 3.6 }),
            new MapSign({ symbol: "well" })
        ];
    }
    InselAdventure.Entities.add(Well);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Well;
    }
})(typeof window !== "undefined" ? window : globalThis);
