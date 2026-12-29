/** Insel Adventure - tasks in the logbook: what the island has to offer. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Goals) {
        require("../goal.js");
    }
    const { Goal, Goals } = InselAdventure, { CarriesRare, Carries, HasMade, HasCooked, SeesAll, KnowsStory } = InselAdventure.GoalAbilities;

    Goals.add(class MineOre extends Goal {
        static id = "ore";
        static abilities = [new CarriesRare()];
    });
    Goals.add(class Hunt extends Goal {
        static id = "hunt";
        static abilities = [
            new Carries({ items: ["roast"] }),
            new HasMade({ recipe: "roast" })
        ];
    });
    Goals.add(class CookDish extends Goal {
        static id = "dish";
        static abilities = [new HasCooked()];
    });
    Goals.add(class SeeIsland extends Goal {
        static id = "sights";
        static abilities = [new SeesAll()];
    });
    Goals.add(class KnowStory extends Goal {
        static id = "story";
        static abilities = [new KnowsStory()];
    });
})(typeof window !== "undefined" ? window : globalThis);
