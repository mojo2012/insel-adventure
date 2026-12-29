/** Insel Adventure - items: from the smokehouse and the salt pan. Two raw pieces
 * come out far more filling than raw, and keep in the cabinet as a reserve. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Items) {
        require("../item.js");
    }
    const { Item, Items } = InselAdventure, { Secret, Recipe, Food, InBook } = InselAdventure.ItemAbilities;

    Items.add(class SmokedFish extends Item {
        static id = "smokedFish";
        static category = "food";
        static abilities = [
            new Secret(),
            new Recipe({ cost: { fish: 2 }, fuel: ["wood", "charcoal"], yield: 2, craftTime: 18, at: ["smokehouse"] }),
            new Food({ hunger: 58, thirst: 5, health: 12 })
        ];
    });
    Items.add(class SmokedMeat extends Item {
        static id = "smokedMeat";
        static category = "food";
        static abilities = [
            new Secret(),
            new Recipe({ cost: { meat: 2 }, fuel: ["wood", "charcoal"], yield: 2, craftTime: 20, at: ["smokehouse"] }),
            new Food({ hunger: 68, thirst: 5, health: 12 })
        ];
    });
    Items.add(class SmokedCrab extends Item {
        static id = "smokedCrab";
        static category = "food";
        static abilities = [
            new Secret(),
            new Recipe({ cost: { crab: 2 }, fuel: ["wood", "charcoal"], yield: 2, craftTime: 16, at: ["smokehouse"] }),
            new Food({ hunger: 42, thirst: 5, health: 12 })
        ];
    });
    /* Boiled from seawater: the pan has to stand near the sea. */
    Items.add(class Salt extends Item {
        static id = "salt";
        static category = "materials";
        static abilities = [
            new Secret(),
            new Recipe({ cost: {}, fuel: ["wood", "charcoal"], yield: 2, craftTime: 14, at: ["saltPan", "sea"] }),
            new InBook({ page: "supplies" })
        ];
    });
    Items.add(class SaltedFish extends Item {
        static id = "saltedFish";
        static category = "food";
        static abilities = [
            new Secret(),
            new Recipe({ cost: { fish: 2, salt: 1 }, yield: 2, craftTime: 4 }),
            new Food({ hunger: 52, thirst: -6, health: 12 })
        ];
    });
    Items.add(class SaltedMeat extends Item {
        static id = "saltedMeat";
        static category = "food";
        static abilities = [
            new Secret(),
            new Recipe({ cost: { meat: 2, salt: 1 }, yield: 2, craftTime: 4 }),
            new Food({ hunger: 62, thirst: -6, health: 12 })
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
