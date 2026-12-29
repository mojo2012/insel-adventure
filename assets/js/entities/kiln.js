/** Insel Adventure - the charcoal kiln. It is covered with earth, so it gives no warmth. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function") {
        require("../abilities.js"); require("../abilities/workshop.js"); require("../abilities/hearth.js");
    }
    const { BuildPlan, Placement, Solid, Workshop, Hearth, MapSign } = InselAdventure.Abilities;

    class Kiln extends InselAdventure.Entity {
        static id = "kiln";
        static model = "kiln";
        static saveAs = "kilns";
        static foot = { reach: 2.05, deeper: 0 };
        static abilities = [
            new BuildPlan({ page: "supplies", cost: { wood: 8, stone: 4, clay: 2 }, buildTime: 12, tools: ["hammer"] }),
            new Placement({ distance: 5.6, radius: 2.2, clear: 4, room: 2.2, grass: 1.9, pit: 1.8, base: 1.6 }),
            new Solid({ shape: "round", radius: 1.85 }),
            new Workshop({ makes: ["charcoal"], reach: 5, mark: 2.1 }),
            new Hearth({ lasts: 90, warms: 0, light: { night: 9, day: 5, range: 14 }, seen: 160,
                glow: [{ part: "vent", hot: 0.9, cold: 0 }],
                smoke: { color: 0xb8b4ac, size: 0.42, count: 7, rise: 3.6, drift: 0.35, dense: 0.42 } }),
            new MapSign({ symbol: "work" })
        ];
    }
    InselAdventure.Entities.add(Kiln);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Kiln;
    }
})(typeof window !== "undefined" ? window : globalThis);
