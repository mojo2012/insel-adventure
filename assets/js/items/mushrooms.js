/** Insel Adventure - items: mushrooms of the dense forest. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Items) {
        require("../item.js");
    }
    const { Item, Items } = InselAdventure, { Gathered, Food, Poisonous } = InselAdventure.ItemAbilities;

    Items.add(class Porcini extends Item {
        static id = "porcini";
        static category = "food";
        static abilities = [new Gathered({ respawn: 300 }), new Food({ hunger: 22, thirst: 5, health: 4 })];
    });
    Items.add(class Chanterelle extends Item {
        static id = "chanterelle";
        static category = "food";
        static abilities = [new Gathered({ respawn: 300 }), new Food({ hunger: 18, thirst: 5, health: 4 })];
    });
    Items.add(class Parasol extends Item {
        static id = "parasol";
        static category = "food";
        static abilities = [new Gathered({ respawn: 340 }), new Food({ hunger: 20, thirst: 5, health: 4 })];
    });
    Items.add(class Russula extends Item {
        static id = "russula";
        static category = "food";
        static abilities = [new Gathered({ respawn: 300 }), new Food({ hunger: 14, thirst: 5, health: 4 })];
    });
    Items.add(class FlyAgaric extends Item {
        static id = "flyAgaric";
        static category = "other";
        static abilities = [new Gathered({ respawn: 340 }), new Poisonous()];
    });
})(typeof window !== "undefined" ? window : globalThis);
