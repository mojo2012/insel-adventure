/** Insel Adventure - tasks in the logbook: the first days ashore. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Goals) {
        require("../goal.js");
    }
    const { Goal, Goals } = InselAdventure, { Gathered, Stands, OwnsVessel, Carries, TorchBurns, HasMade } = InselAdventure.GoalAbilities;

    Goals.add(class GatherFood extends Goal {
        static id = "food";
        static abilities = [new Gathered({ amounts: { food: 3 } })];
    });
    Goals.add(class GatherTimber extends Goal {
        static id = "timber";
        static abilities = [new Gathered({ amounts: { wood: 5, stone: 3 } })];
    });
    Goals.add(class BuildCampfire extends Goal {
        static id = "campfire";
        static abilities = [new Stands({ can: "Fire" })];
    });
    Goals.add(class PlantFruit extends Goal {
        static id = "planting";
        static abilities = [new Stands({ can: "Growth", being: "fruit", counted: true })];
    });
    Goals.add(class MakeVessel extends Goal {
        static id = "vessel";
        static abilities = [new OwnsVessel()];
    });
    /** Whoever has torches has made glue for them. */
    Goals.add(class MakeGlue extends Goal {
        static id = "glue";
        static abilities = [new Carries({ items: ["birchGlue", "torch"] })];
    });
    Goals.add(class MakeTorches extends Goal {
        static id = "torch";
        static abilities = [
            new Carries({ items: ["torch"] }),
            new TorchBurns()
        ];
    });
    Goals.add(class BakeBread extends Goal {
        static id = "bread";
        static abilities = [new HasMade({ recipe: "bread" })];
    });
    Goals.add(class CatchFromSea extends Goal {
        static id = "seafood";
        static abilities = [new Gathered({ amounts: { sea: 1 } })];
    });
    Goals.add(class PickInMeadow extends Goal {
        static id = "forage";
        static abilities = [new Gathered({ amounts: { forage: 1 } })];
    });
})(typeof window !== "undefined" ? window : globalThis);
