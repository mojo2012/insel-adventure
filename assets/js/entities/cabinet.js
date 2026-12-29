/** Insel Adventure - the cabinet: two doors and room for a lot. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Abilities) {
        require("../abilities.js");
    }
    const { BuildPlan, Placement, Solid, SmallerIndoors, Opens, Container, Dismantle, MapSign } = InselAdventure.Abilities;

    class Cabinet extends InselAdventure.Entity {
        static id = "cabinet";
        static model = "cabinet";
        static saveAs = "cabinets";
        static foot = { reach: 1.35, deeper: 0 };
        static abilities = [
            new BuildPlan({ page: "furniture", cost: { wood: 12 }, buildTime: 10, tools: ["hammer"] }),
            new Placement({ distance: 4.2, radius: 1.6, clear: 3.4, room: 1.9, grass: 1.0, pit: 1.28, base: 1.4, floor: { size: [1.0, 0.5], room: 1.5, nearest: 1.1, reach: 0.9 } }),
            new Solid({ shape: "round" }),
            new SmallerIndoors({ width: 0.85, height: 0.70 }),
            new Opens({ parts: [{ part: "doorLeft", axis: "y", angle: -1.85 }, { part: "doorRight", axis: "y", angle: 1.85 }] }),
            new Container({ slots: 24, reach: 3.4, mark: 1.8 }),
            new Dismantle(),
            new MapSign({ symbol: "chest" })
        ];
    }
    InselAdventure.Entities.add(Cabinet);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Cabinet;
    }
})(typeof window !== "undefined" ? window : globalThis);
