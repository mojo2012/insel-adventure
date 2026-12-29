/** Insel Adventure - places: the caves in the great sea cliff. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.SiteAbilities && InselAdventure.SiteAbilities.KeepsFree)) {
        require("../abilities/site-ground.js");
    }
    const { Site, Sites } = InselAdventure, { Hollow, Doorstep, KeepsFree, OnMap } = InselAdventure.SiteAbilities;

    /** The home of the first people; a level step leads from the ledge to its door. */
    Sites.add(class CliffCave extends Site {
        static id = "cliffCave";
        static abilities = [
            new Hollow(),
            new Doorstep({ side: [20, 8], inner: [-3.5, 1], outer: [16, 12.5] }),
            new KeepsFree({ metres: 9 }),
            new OnMap({ sign: "cave", tip: "cave", reach: 13, level: true })
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
