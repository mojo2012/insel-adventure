/** Insel Adventure - places: the great mine "Sankt Barbara" and the settlement before it. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.SiteAbilities && InselAdventure.SiteAbilities.KeepsFree)) {
        require("../abilities/site-ground.js");
    }
    const { Site, Sites } = InselAdventure, { Hollow, RockFace, Yard, Doorstep, KeepsFree, Railway, OnMap, Stands } = InselAdventure.SiteAbilities;

    /** Its mark is the deep chamber behind the fall of rock. */
    Sites.add(class Colliery extends Site {
        static id = "colliery";
        static abilities = [
            new Hollow({ plan: "colliery" }),
            new RockFace({ crown: 13.5, deep: 108, wide: 46, side: 24 }),
            new Yard({ from: 16, to: 98, right: -34, left: 32, fall: 0.018 }),
            new Doorstep({ side: [20, 7.5], inner: [-4.5, 0.5], outer: [34, 13] }),
            new KeepsFree({ metres: 13, ahead: 4 }),
            new Railway({ lorry: "lorry", starts: 17, from: 4.6, end: 1.4, shut: { by: "minefall", at: -63.6 } }),
            new OnMap({ sign: "mine", tip: "crystals", reach: 9, at: [-4, -90], level: true })
        ];
    });
    /** Stands on the yard of the mine. */
    Sites.add(class Settlement extends Site {
        static id = "settlement";
        static abilities = [
            new Stands({ seen: [420, 1300] }),
            new OnMap({ sign: "mine", tip: "settlement", reach: 48, at: [0, 52] })
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
