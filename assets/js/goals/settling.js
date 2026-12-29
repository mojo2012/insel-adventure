/** Insel Adventure - tasks in the logbook: at home on the island. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Goals) {
        require("../goal.js");
    }
    const { Goal, Goals } = InselAdventure, { Carries, Stands, FieldDug, RoofBuilt, DaysPassed, WinsAtDawn } = InselAdventure.GoalAbilities;

    Goals.add(class DigWell extends Goal {
        static id = "well";
        static abilities = [new Stands({ can: "WaterSource", being: "endless" })];
    });
    Goals.add(class FireBricks extends Goal {
        static id = "bricks";
        static abilities = [new Carries({ items: ["brick"] })];
    });
    Goals.add(class ForgeMetal extends Goal {
        static id = "metal";
        static abilities = [new Carries({ items: ["metalParts"] })];
    });
    Goals.add(class SmokeFood extends Goal {
        static id = "smoking";
        static abilities = [new Carries({ items: ["smokedFish", "smokedMeat", "smokedCrab"] })];
    });
    Goals.add(class SaltFood extends Goal {
        static id = "salting";
        static abilities = [new Carries({ items: ["saltedFish", "saltedMeat"] })];
    });
    Goals.add(class StartField extends Goal {
        static id = "field";
        static abilities = [
            new Carries({ items: ["grain"], many: 6 }),
            new FieldDug()
        ];
    });
    Goals.add(class OwnHouse extends Goal {
        static id = "house";
        static abilities = [
            new Stands({ can: "House" }),
            new RoofBuilt()
        ];
    });
    /** The aim of the game. */
    Goals.add(class SurviveNight extends Goal {
        static id = "night";
        static abilities = [
            new DaysPassed({ days: 1 }),
            new WinsAtDawn({ needs: ["campfire", "house"] })
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
