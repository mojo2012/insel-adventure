/** Insel Adventure - the salt pan: seawater is boiled down over a fire. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function") {
        require("../abilities.js"); require("../abilities/workshop.js"); require("../abilities/hearth.js");
    }
    const { BuildPlan, Placement, Solid, Workshop, Hearth, MapSign } = InselAdventure.Abilities;

    class SaltPan extends InselAdventure.Entity {
        static id = "saltPan";
        static model = "saltPan";
        static saveAs = "saltPans";
        static foot = { reach: 1.8, deeper: 0 };
        static abilities = [
            new BuildPlan({ page: "supplies", cost: { stone: 6, clay: 4, wood: 2 }, buildTime: 12, tools: ["hammer"] }),
            new Placement({ distance: 5.2, radius: 2, clear: 3.8, room: 2, grass: 1.8, pit: 1.7, base: 1.6 }),
            new Solid({ shape: "round", radius: 1.6 }),
            new Workshop({ makes: ["salt"], also: ["saltedFish", "saltedMeat"], reach: 5, mark: 2 }),
            new Hearth({ lasts: 90, warms: 7, light: { night: 13, day: 6, range: 15 }, seen: 160,
                glow: [{ part: "mouth", hot: 1, cold: 0 }, { part: "embers", hot: 1.5, cold: 0 }],
                smoke: { color: 0xeef4f2, size: 0.3, count: 6, rise: 2.6, drift: 0.55, dense: 0.38 } }),
            new MapSign({ symbol: "work" })
        ];
    }
    InselAdventure.Entities.add(SaltPan);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = SaltPan;
    }
})(typeof window !== "undefined" ? window : globalThis);
