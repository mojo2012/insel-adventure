/** Insel Adventure - places: the hidden caves and the old mine in the hills. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.SiteAbilities && InselAdventure.SiteAbilities.KeepsFree)) {
        require("../abilities/site-room.js");
    }
    const { Site, Sites } = InselAdventure, { Hollow, KeepsFree, OnMap } = InselAdventure.SiteAbilities;

    Sites.add(class Cave extends Site {
        static id = "cave";
        static abilities = [
            new Hollow(),
            new KeepsFree({ metres: 13, ahead: 4 }),
            new OnMap({ sign: "cave", tip: "cave", reach: 13, level: true })
        ];
    });
    /** Dug by the castaways of the "Morgenstern". */
    Sites.add(class OldMine extends Site {
        static id = "mine";
        static abilities = [
            new Hollow({ plan: "mine" }),
            new KeepsFree({ metres: 13, ahead: 4 }),
            new OnMap({ sign: "mine", tip: "mine", reach: 22 })
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
