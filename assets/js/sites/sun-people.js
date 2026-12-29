/** Insel Adventure - places: what the people of the sun built on the heights. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.SiteAbilities && InselAdventure.SiteAbilities.KeepsFree)) {
        require("../abilities/site-ground.js");
    }
    const { Site, Sites } = InselAdventure, { Stands, LevelGround, KeepsFree, Walled, OldRoads, OnMap } = InselAdventure.SiteAbilities;

    /** Is on the map as a sight of the landscape already, see sights in data/world.js. */
    Sites.add(class SunTemple extends Site {
        static id = "temple";
        static abilities = [
            new Stands({ seen: [420, 1300] }),
            new LevelGround({ flat: 38, fade: 100 }),
            new KeepsFree({ metres: 52 }),
            new Walled({ half: 32, back: 19, front: 34 }),
            new OldRoads({ roads: [
                { id: "temple", ahead: 36, to: "trail", length: [260, 40], half: 1.55, whole: 0.97 },
                { id: "circle", ahead: 37, to: "circle", length: [170, 30], half: 1.2, whole: 0.80 }
            ] })
        ];
    });
    Sites.add(class Fortress extends Site {
        static id = "fortress";
        static abilities = [
            new Stands({ seen: [420, 1300] }),
            new LevelGround({ flat: 25, fade: 52 }),
            new KeepsFree({ metres: 36 }),
            new Walled({ half: 19, back: 16, front: 14.5 }),
            new OldRoads({ roads: [{ id: "fortress", ahead: 15, to: "valley", length: [260, 40], half: 1.0, whole: 0.92 }] }),
            new OnMap({ sign: "fort", tip: "fortress", reach: 60 })
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
