/** Insel Adventure - places: the temple in the volcano and the court before it. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.SiteAbilities && InselAdventure.SiteAbilities.KeepsFree)) {
        require("../abilities/site-ground.js");
    }
    const { Site, Sites } = InselAdventure, { Hollow, RockFace, Yard, Doorstep, KeepsFree, FireBowls, LavaHall, OnMap, Stands } = InselAdventure.SiteAbilities;

    /** Its mark is the hall between the lakes of lava. */
    Sites.add(class FireTemple extends Site {
        static id = "firetemple";
        static abilities = [
            new Hollow({ plan: "firetemple" }),
            new RockFace({ crown: 15.5, deep: 120, wide: 34, side: 24 }),
            new Yard({ from: 14, to: 92, right: -31, left: 31, fall: 0.02 }),
            new Doorstep({ side: [20, 7.5], inner: [-4.5, 0.5], outer: [34, 13] }),
            new KeepsFree({ metres: 13, ahead: 4 }),
            new FireBowls(),
            new LavaHall({ wide: 18, from: -60, to: -112, low: -14, high: 2 }),
            new OnMap({ sign: "temple", tip: "embers", reach: 9, at: [0, -84], level: true })
        ];
    });
    /** Stands on the yard of the temple. */
    Sites.add(class FireCourt extends Site {
        static id = "firesite";
        static abilities = [
            new Stands({ seen: [420, 1300] }),
            new OnMap({ sign: "temple", tip: "fireTemple", reach: 46, at: [0, 44] })
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
