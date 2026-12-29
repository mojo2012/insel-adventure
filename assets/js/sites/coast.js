/** Insel Adventure - places: the fishing village and the wreck of the "Morgenstern". */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.SiteAbilities && InselAdventure.SiteAbilities.KeepsFree)) {
        require("../abilities/site-ground.js");
    }
    const { Site, Sites } = InselAdventure, { Stands, LowShore, KeepsFree, OpenSea, OnMap, LevelGround, FillsWater } = InselAdventure.SiteAbilities;

    Sites.add(class Village extends Site {
        static id = "village";
        static abilities = [
            new Stands({ seen: [420, 1300], fromSea: true }),
            new LowShore(),
            new KeepsFree({ metres: 62 }),
            new OpenSea({ metres: 62, ahead: 45 }),
            new OnMap({ sign: "village", tip: "village", reach: 60 })
        ];
    });
    Sites.add(class Morgenstern extends Site {
        static id = "ship";
        static abilities = [
            new Stands({ seen: [420, 1300], fromSea: true }),
            new LevelGround({ flat: 14, fade: 34 }),
            new OpenSea({ metres: 30 }),
            new FillsWater({ reach: 15 }),
            new OnMap({ sign: "wreck", tip: "wreck", reach: 60 })
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
