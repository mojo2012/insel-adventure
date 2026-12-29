/** Insel Adventure - places: what the people of the sun left in the woods. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.SiteAbilities && InselAdventure.SiteAbilities.KeepsFree)) {
        require("../abilities/site-ground.js");
    }
    const { Site, Sites } = InselAdventure, { Stands, ManyForms, FreeByForm } = InselAdventure.SiteAbilities;

    /** A head, an altar, a gate: single stones that are not on the map. */
    Sites.add(class WoodRelic extends Site {
        static id = "relic";
        static abilities = [
            new Stands({ seen: [160, 380] }),
            new ManyForms({ forms: {
                head: { clear: 4.4 }, pillars: { clear: 4.6 }, guardian: { clear: 4.2 }, stelae: { clear: 4.4 }, pointer: { clear: 3.8, points: true },
                gate: { clear: 5.6 }, snake: { clear: 5.4 }, altar: { clear: 4.6 }, fallen: { clear: 4.4 }, house: { clear: 5.4 }
            } }),
            new FreeByForm()
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
