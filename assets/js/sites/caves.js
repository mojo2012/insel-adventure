/** Insel Adventure - places: the hidden caves and the old mine in the hills. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.SiteAbilities && InselAdventure.SiteAbilities.KeepsFree)) {
        require("../abilities/site-ground.js");
    }
    const { Site, Sites } = InselAdventure, { Hollow, RockFace, Doorstep, KeepsFree, OnMap } = InselAdventure.SiteAbilities;

    Sites.add(class Cave extends Site {
        static id = "cave";
        static abilities = [
            new Hollow(),
            new RockFace({ crown: 9.5, deep: 34, wide: 10, side: 16 }),
            new Doorstep({ side: [20, 7.5], inner: [-4.5, 0.5], outer: [34, 13] }),
            new KeepsFree({ metres: 13, ahead: 4 }),
            new OnMap({ sign: "cave", tip: "cave", reach: 13, level: true })
        ];
    });
    /** Dug by the castaways of the "Morgenstern". */
    Sites.add(class OldMine extends Site {
        static id = "mine";
        static abilities = [
            new Hollow({ plan: "mine" }),
            new RockFace({ crown: 9.5, deep: 34, wide: 10, side: 16 }),
            new Doorstep({ side: [20, 7.5], inner: [-4.5, 0.5], outer: [34, 13] }),
            new KeepsFree({ metres: 13, ahead: 4 }),
            new OnMap({ sign: "mine", tip: "mine", reach: 22 })
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
