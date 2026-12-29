/** Insel Adventure - the furnace: clay becomes bricks. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function") {
        require("../abilities.js"); require("../abilities/workshop.js"); require("../abilities/hearth.js");
    }
    const { BuildPlan, Placement, Solid, Workshop, Hearth, MapSign } = InselAdventure.Abilities;

    class Furnace extends InselAdventure.Entity {
        static id = "furnace";
        static model = "furnace";
        static saveAs = "furnaces";
        static foot = { reach: 1.65, deeper: 0 };
        static abilities = [
            new BuildPlan({ page: "supplies", cost: { stone: 10, clay: 2 }, buildTime: 12, tools: ["hammer"] }),
            new Placement({ distance: 5, radius: 1.9, clear: 3.6, room: 2, grass: 1.7, pit: 1.5, base: 1.6 }),
            new Solid({ shape: "round", radius: 1.45 }),
            new Workshop({ makes: ["brick"], reach: 4.6, mark: 1.9 }),
            new Hearth({ lasts: 90, warms: 7, light: { night: 20, day: 11, range: 18 }, seen: 160,
                glow: [{ part: "mouth", hot: 1.15, cold: 0 }, { part: "embers", hot: 1.7, cold: 0 }] }),
            new MapSign({ symbol: "work" })
        ];
    }
    InselAdventure.Entities.add(Furnace);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Furnace;
    }
})(typeof window !== "undefined" ? window : globalThis);
