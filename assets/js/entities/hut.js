/** Insel Adventure - the hut. It stands only in old saves; now houses are put together piece by piece. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.Abilities && InselAdventure.Abilities.House)) {
        require("../abilities/house.js");
    }
    const { BuildPlan, House, MapSign, Placement } = InselAdventure.Abilities;

    class Hut extends InselAdventure.Entity {
        static id = "hut";
        static model = "hut";
        static saveAs = "huts";
        static abilities = [
            new BuildPlan({ old: true, cost: { wood: 10, stone: 4 }, buildTime: 14, tools: ["hammer"] }),
            new Placement({ radius: 5.6, clear: 8.6, room: 5.332, grass: 0.35, pit: 0, base: 5.332, area: [4.3, 3.7] }),
            new House({
                width: 8.6, depth: 7.4, wall: 3.6, door: 2.0, roof: 2.2, floor: 0.24, above: 0.12, ramp: 1.7,
                sleep: { hunger: 1.35, thirst: 1.45, stamina: 13, health: 2.0 }
            }),
            new MapSign({ symbol: "house" })
        ];
        /** Once the houses were in the same list. @param {any} data */
        static upgrade(data) {
            if (!Array.isArray(data.huts)) {
                return;
            }
            const houses = data.huts.filter(function (/** @type {any} */ e) {
                return Array.isArray(e) && e[3] === "house";
            });
            if (!houses.length) {
                return;
            }
            data.huts = data.huts.filter(function (/** @type {any} */ e) {
                return houses.indexOf(e) < 0;
            });
            data.houses = (Array.isArray(data.houses) ? data.houses : []).concat(houses.map(function (/** @type {any[]} */ e) {
                return e.slice(0, 3);
            }));
        }
    }
    InselAdventure.Entities.add(Hut);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Hut;
    }
})(typeof window !== "undefined" ? window : globalThis);
