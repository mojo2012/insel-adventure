/** Insel Adventure - the smokehouse for fish, meat and crabs. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function") {
        require("../abilities.js"); require("../abilities/workshop.js"); require("../abilities/hearth.js");
    }
    const { BuildPlan, Placement, Solid, Workshop, Hearth, MapSign } = InselAdventure.Abilities;

    class Smokehouse extends InselAdventure.Entity {
        static id = "smokehouse";
        static model = "smokehouse";
        static saveAs = "smokehouses";
        static foot = { reach: 1.75, deeper: 0 };
        static abilities = [
            new BuildPlan({ page: "supplies", cost: { stone: 6, wood: 6, clay: 3 }, buildTime: 14, tools: ["hammer"] }),
            new Placement({ distance: 5.4, radius: 2.1, clear: 3.9, room: 2.1, grass: 1.8, pit: 1.7, base: 1.6 }),
            new Solid({ shape: "round", radius: 1.55 }),
            new Workshop({ makes: ["smokedFish", "smokedMeat", "smokedCrab"], reach: 5, mark: 2 }),
            new Hearth({ lasts: 90, warms: 7, light: { night: 14, day: 7, range: 15 }, seen: 160,
                glow: [{ part: "mouth", hot: 1, cold: 0 }, { part: "embers", hot: 1.5, cold: 0 }],
                smoke: { color: 0xcac4ba, size: 0.34, count: 7, rise: 3.4, drift: 0.4, dense: 0.42 } }),
            new MapSign({ symbol: "work" })
        ];
    }
    InselAdventure.Entities.add(Smokehouse);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Smokehouse;
    }
})(typeof window !== "undefined" ? window : globalThis);
