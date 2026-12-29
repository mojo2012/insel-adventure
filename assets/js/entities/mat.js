/** Insel Adventure - sleeping mat of bound reeds, which one can roll up and take along. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Abilities) {
        require("../abilities.js");
    }
    const { BuildPlan, Placement, LiesFlat, SleepingPlace, Portable, MapSign } = InselAdventure.Abilities;

    class Mat extends InselAdventure.Entity {
        static id = "mat";
        static model = "mat";
        static saveAs = "mats";
        static abilities = [
            new BuildPlan({ page: "furniture", cost: { reed: 6 }, buildTime: 4 }),
            new Placement({ distance: 3.4, radius: 1.7, clear: 3.0, room: 1.8, grass: 1.6, pit: 1.3, base: 1.4, floor: { size: [0.7, 1.25], room: 1.8, nearest: 0, reach: 0.9 } }),
            new LiesFlat({ lift: 0.015 }),
            new SleepingPlace({ reach: 2.9, hunger: 1.1, thirst: 1.45, stamina: 11, health: 1.3, pose: "flat", stand: 1.2, foot: 1.8, seat: 0, seatZ: 0 }),
            new Portable({ item: "sleepMat" }),
            new MapSign({ symbol: "bed" })
        ];
    }
    InselAdventure.Entities.add(Mat);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Mat;
    }
})(typeof window !== "undefined" ? window : globalThis);
