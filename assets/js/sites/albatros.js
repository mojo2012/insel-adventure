/** Insel Adventure - places: the capsized "Albatros" and what the sea washed ashore of it. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.SiteAbilities && InselAdventure.SiteAbilities.KeepsFree)) {
        require("../abilities/site-ground.js");
    }
    const { Site, Sites } = InselAdventure, { Stands, BreaksWaves, OnMap, KeepsFree } = InselAdventure.SiteAbilities;

    /** Far out at sea: seeing it is enough. */
    Sites.add(class Albatros extends Site {
        static id = "capsized";
        static abilities = [
            new Stands({ seen: [1100, 2000], fromSea: true }),
            new BreaksWaves({ long: 36, wide: 9 }),
            new OnMap({ sign: "wreck", tip: "capsized", reach: 60, seen: { from: 900, top: 8 } })
        ];
    });
    Sites.add(class Flotsam extends Site {
        static id = "flotsam";
        static abilities = [
            new Stands({ seen: [220, 480], fromSea: true }),
            new KeepsFree({ metres: 14 }),
            new OnMap({ sign: "wreck", tip: "flotsam", reach: 36, at: [0, -22] })
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
