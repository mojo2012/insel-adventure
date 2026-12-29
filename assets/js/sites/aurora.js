/** Insel Adventure - places: the hot-air balloon "Aurora" in its oak. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.SiteAbilities && InselAdventure.SiteAbilities.KeepsFree)) {
        require("../abilities/site-ground.js");
    }
    const { Site, Sites } = InselAdventure, { Stands, KeepsFree, HangsInTree, OnMap } = InselAdventure.SiteAbilities;

    Sites.add(class CrashedBalloon extends Site {
        static id = "balloon";
        static abilities = [
            new Stands({ seen: [340, 900] }),
            new KeepsFree({ metres: 14 }),
            new HangsInTree({ glade: [0.6, 6.8, 5.0] }),
            new OnMap({ sign: "balloon", tip: "balloon", reach: 24 })
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
