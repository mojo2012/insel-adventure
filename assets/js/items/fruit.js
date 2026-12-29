/** Insel Adventure - items: fruit and nuts, picked from trees, palms and bushes. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Items) {
        require("../item.js");
    }
    const { Item, Items } = InselAdventure, { Gathered, Food } = InselAdventure.ItemAbilities;

    Items.add(class Coconut extends Item {
        static id = "coconut";
        static category = "food";
        static abilities = [new Gathered({ respawn: 90 }), new Food({ hunger: 30, thirst: 14, health: 7 })];
    });
    Items.add(class Apple extends Item {
        static id = "apple";
        static category = "food";
        static abilities = [new Gathered({ give: 3, respawn: 150 }), new Food({ hunger: 20, thirst: 7, health: 5 })];
    });
    Items.add(class Pear extends Item {
        static id = "pear";
        static category = "food";
        static abilities = [new Gathered({ give: 3, respawn: 150 }), new Food({ hunger: 20, thirst: 9, health: 5 })];
    });
    Items.add(class Plum extends Item {
        static id = "plum";
        static category = "food";
        static abilities = [new Gathered({ give: 4, respawn: 150 }), new Food({ hunger: 12, thirst: 6, health: 4 })];
    });
    Items.add(class Cherry extends Item {
        static id = "cherry";
        static category = "food";
        static abilities = [new Gathered({ give: 6, respawn: 150 }), new Food({ hunger: 8, thirst: 5, health: 4 })];
    });
    Items.add(class Orange extends Item {
        static id = "orange";
        static category = "food";
        static abilities = [new Gathered({ give: 3, respawn: 150 }), new Food({ hunger: 14, thirst: 14, health: 7 })];
    });
    Items.add(class Walnut extends Item {
        static id = "walnut";
        static category = "food";
        static abilities = [new Gathered({ give: 5, respawn: 150 }), new Food({ hunger: 18, thirst: 0, health: 5 })];
    });
    Items.add(class Chestnut extends Item {
        static id = "chestnut";
        static category = "food";
        static abilities = [new Gathered({ give: 5, respawn: 150 }), new Food({ hunger: 18, thirst: 0, health: 4 })];
    });
    Items.add(class Hazelnut extends Item {
        static id = "hazelnut";
        static category = "food";
        static abilities = [new Gathered({ give: 6, respawn: 150 }), new Food({ hunger: 12, thirst: 0, health: 4 })];
    });
    Items.add(class Berry extends Item {
        static id = "berry";
        static category = "food";
        static abilities = [new Gathered({ give: 2, respawn: 80 }), new Food({ hunger: 16, thirst: 5, health: 4 })];
    });
})(typeof window !== "undefined" ? window : globalThis);
