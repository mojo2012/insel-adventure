/** Insel Adventure - the bed: the best rest there is. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Abilities) {
        require("../abilities.js");
    }
    const { BuildPlan, Placement, Solid, SleepingPlace, Dismantle, MapSign } = InselAdventure.Abilities;

    class Bed extends InselAdventure.Entity {
        static id = "bed";
        static model = "bed";
        static saveAs = "beds";
        static foot = { reach: 1.5, deeper: 0.7 };
        static abilities = [
            new BuildPlan({ page: "furniture", cost: { wood: 10 }, buildTime: 8, tools: ["hammer"] }),
            new Placement({ distance: 4.4, radius: 2.0, clear: 3.6, room: 2.2, grass: 1.5, pit: 1.5, base: 1.4, floor: { size: [0.9, 1.5], room: 1.8, nearest: 0, reach: 1.4, freeSide: true } }),
            new Solid({ shape: "capsule" }),
            new SleepingPlace({ reach: 3.4, hunger: 1.35, thirst: 1.45, stamina: 15, health: 2.9, pose: "edge", stand: 1.42, foot: 2.1, seat: 1.10, seatZ: 0.15 }),
            new Dismantle(),
            new MapSign({ symbol: "bed" })
        ];
    }
    InselAdventure.Entities.add(Bed);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Bed;
    }
})(typeof window !== "undefined" ? window : globalThis);
