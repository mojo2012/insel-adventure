/** Insel Adventure - items: from the field to the bread. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Items) {
        require("../item.js");
    }
    const { Item, Items } = InselAdventure, { Seed, Recipe, Food } = InselAdventure.ItemAbilities;

    Items.add(class Grain extends Item {
        static id = "grain";
        static category = "food";
        static abilities = [new Seed({ grows: "grain" })];
    });
    Items.add(class Flour extends Item {
        static id = "flour";
        static category = "food";
        static abilities = [new Recipe({ cost: { grain: 3 }, craftTime: 3, leadsTo: "bread" })];
    });
    Items.add(class Bread extends Item {
        static id = "bread";
        static category = "food";
        static abilities = [
            new Recipe({ cost: { flour: 2 }, craftTime: 8, at: ["fire"], fireside: "always" }),
            new Food({ hunger: 45, thirst: 0, health: 8 })
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
