/** Insel Adventure - items: cooked at the campfire: grilled on a stick, one piece at a time, or
 * fried in the pan. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Items) {
        require("../item.js");
    }
    const { Item, Items } = InselAdventure, { Secret, Recipe, Food } = InselAdventure.ItemAbilities;

    Items.add(class Roast extends Item {
        static id = "roast";
        static category = "food";
        static abilities = [
            new Secret(),
            new Recipe({ cost: { meat: 1 }, craftTime: 6, at: ["fire"], fireside: "dish" }),
            new Food({ hunger: 56, thirst: 0, health: 12 })
        ];
    });
    Items.add(class GrilledFish extends Item {
        static id = "grilledFish";
        static category = "food";
        static abilities = [
            new Secret(),
            new Recipe({ cost: { fish: 1 }, craftTime: 6, at: ["fire"], fireside: "dish" }),
            new Food({ hunger: 48, thirst: 0, health: 12 })
        ];
    });
    Items.add(class GrilledCrab extends Item {
        static id = "grilledCrab";
        static category = "food";
        static abilities = [
            new Secret(),
            new Recipe({ cost: { crab: 1 }, craftTime: 6, at: ["fire"], fireside: "dish" }),
            new Food({ hunger: 34, thirst: 0, health: 9 })
        ];
    });
    Items.add(class GrilledFrog extends Item {
        static id = "grilledFrog";
        static category = "food";
        static abilities = [
            new Secret(),
            new Recipe({ cost: { frog: 1 }, craftTime: 6, at: ["fire"], fireside: "dish" }),
            new Food({ hunger: 26, thirst: 0, health: 7 })
        ];
    });
    Items.add(class PanFish extends Item {
        static id = "panFish";
        static category = "food";
        static abilities = [
            new Secret(),
            new Recipe({ cost: { fish: 2 }, yield: 2, craftTime: 8, at: ["fire"], using: "pan", fireside: "dish" }),
            new Food({ hunger: 55, thirst: 0, health: 14 })
        ];
    });
    Items.add(class PanMeat extends Item {
        static id = "panMeat";
        static category = "food";
        static abilities = [
            new Secret(),
            new Recipe({ cost: { meat: 2 }, yield: 2, craftTime: 8, at: ["fire"], using: "pan", fireside: "dish" }),
            new Food({ hunger: 65, thirst: 0, health: 15 })
        ];
    });
    Items.add(class PanCrab extends Item {
        static id = "panCrab";
        static category = "food";
        static abilities = [
            new Secret(),
            new Recipe({ cost: { crab: 2 }, yield: 2, craftTime: 8, at: ["fire"], using: "pan", fireside: "dish" }),
            new Food({ hunger: 40, thirst: 0, health: 11 })
        ];
    });
    Items.add(class PanFrog extends Item {
        static id = "panFrog";
        static category = "food";
        static abilities = [
            new Secret(),
            new Recipe({ cost: { frog: 2 }, yield: 2, craftTime: 8, at: ["fire"], using: "pan", fireside: "dish" }),
            new Food({ hunger: 32, thirst: 0, health: 9 })
        ];
    });
    Items.add(class IslandPan extends Item {
        static id = "islandPan";
        static category = "food";
        static abilities = [
            new Secret(),
            new Recipe({ cost: { fish: 1, meat: 1, porcini: 1 }, yield: 2, craftTime: 12, at: ["fire"], using: "pan", fireside: "dish" }),
            new Food({ hunger: 80, thirst: 0, health: 20 })
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
