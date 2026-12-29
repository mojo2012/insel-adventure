/** Insel Adventure - the forge: ore becomes bars, and bars tools and parts. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function") {
        require("../abilities.js"); require("../abilities/workshop.js"); require("../abilities/hearth.js");
    }
    const { BuildPlan, Placement, Solid, Workshop, Hearth, MapSign } = InselAdventure.Abilities;

    class Forge extends InselAdventure.Entity {
        static id = "forge";
        static model = "forge";
        static saveAs = "forges";
        static foot = { reach: 2.1, deeper: 0 };
        static abilities = [
            new BuildPlan({ page: "supplies", cost: { stone: 8, wood: 6, clay: 4 }, buildTime: 16, tools: ["hammer"] }),
            new Placement({ distance: 5.8, radius: 2.4, clear: 4.2, room: 2.4, grass: 2, pit: 1.9, base: 1.6 }),
            new Solid({ shape: "round", radius: 1.9 }),
            new Workshop({ makes: ["ironBar", "copperBar", "metalParts", "pan"], reach: 5.2, mark: 2.2 }),
            new Hearth({ lasts: 90, warms: 7, light: { night: 22, day: 12, range: 20 }, seen: 160,
                glow: [{ part: "coals", hot: 1.8, cold: 0.12 }] }),
            new MapSign({ symbol: "work" })
        ];
    }
    InselAdventure.Entities.add(Forge);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Forge;
    }
})(typeof window !== "undefined" ? window : globalThis);
