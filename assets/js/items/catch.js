/** Insel Adventure - items: what the sea, the ponds, the meadow and the hunt give. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Items) {
        require("../item.js");
    }
    const { Item, Items } = InselAdventure, { Gathered, Food, Secret, Bait, FliesOff } = InselAdventure.ItemAbilities;

    Items.add(class Fish extends Item {
        static id = "fish";
        static category = "food";
        static abilities = [new Gathered({ respawn: 150 }), new Food({ hunger: 36, thirst: 5, health: 8 })];
    });
    Items.add(class Crab extends Item {
        static id = "crab";
        static category = "food";
        static abilities = [new Gathered({ respawn: 180 }), new Food({ hunger: 24, thirst: 5, health: 6 })];
    });
    Items.add(class Starfish extends Item {
        static id = "starfish";
        static category = "other";
        static abilities = [new Gathered({ respawn: 240 })];
    });
    Items.add(class Shell extends Item {
        static id = "shell";
        static category = "other";
        static abilities = [new Gathered({ respawn: 200 })];
    });
    Items.add(class Meat extends Item {
        static id = "meat";
        static category = "food";
        static abilities = [new Secret(), new Food({ hunger: 42, thirst: 5, health: 4 })];
    });
    Items.add(class Frog extends Item {
        static id = "frog";
        static category = "food";
        static abilities = [new Secret(), new Food({ hunger: 16, thirst: 5, health: 4 })];
    });
    Items.add(class Worm extends Item {
        static id = "worm";
        static category = "other";
        static abilities = [new Secret(), new Bait()];
    });
    Items.add(class Butterfly extends Item {
        static id = "butterfly";
        static category = "other";
        static abilities = [new Secret(), new FliesOff()];
    });
})(typeof window !== "undefined" ? window : globalThis);
