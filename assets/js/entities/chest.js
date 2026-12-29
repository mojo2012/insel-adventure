/** Insel Adventure - the chest: small and quickly made, it holds a few supplies. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Abilities) {
        require("../abilities.js");
    }
    const { BuildPlan, Placement, Solid, Opens, Container, Dismantle, MapSign } = InselAdventure.Abilities;

    class Chest extends InselAdventure.Entity {
        static id = "chest";
        static model = "chest";
        static saveAs = "chests";
        static foot = { reach: 0.8, deeper: 0 };
        static abilities = [
            new BuildPlan({ page: "furniture", cost: { wood: 6 }, buildTime: 5 }),
            new Placement({ distance: 2.8, radius: 1.0, clear: 2.4, room: 1.9, grass: 1.0, pit: 1.28, base: 1.4, floor: { size: [0.65, 0.42], room: 1.35, nearest: 1.1, reach: 0.9 } }),
            new Solid({ shape: "round" }),
            new Opens({ parts: [{ part: "lid", axis: "x", angle: -1.75 }] }),
            new Container({ slots: 12, reach: 3.4, mark: 1.0 }),
            new Dismantle(),
            new MapSign({ symbol: "chest" })
        ];
    }
    InselAdventure.Entities.add(Chest);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Chest;
    }
})(typeof window !== "undefined" ? window : globalThis);
