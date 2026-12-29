/** Insel Adventure - the ready-made house. It stands only in old saves, like the hut. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.Abilities && InselAdventure.Abilities.House)) {
        require("../abilities/house.js");
    }
    const { BuildPlan, House, MapSign, Placement } = InselAdventure.Abilities;

    class OldHouse extends InselAdventure.Entity {
        static id = "house";
        static model = "house";
        static saveAs = "houses";
        static abilities = [
            new BuildPlan({ old: true, cost: { wood: 15, stone: 4 }, buildTime: 18, tools: ["hammer"] }),
            new Placement({ radius: 7.2, clear: 8.6, room: 7.192, grass: 0.35, pit: 0, base: 7.192, area: [5.8, 4.9] }),
            new House({
                width: 11.6, depth: 9.8, wall: 4.4, door: 2.4, roof: 2.9, floor: 0.24, above: 0.12, ramp: 1.7,
                sleep: { hunger: 1.35, thirst: 1.45, stamina: 14, health: 2.7 }
            }),
            new MapSign({ symbol: "house" })
        ];
    }
    InselAdventure.Entities.add(OldHouse);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = OldHouse;
    }
})(typeof window !== "undefined" ? window : globalThis);
