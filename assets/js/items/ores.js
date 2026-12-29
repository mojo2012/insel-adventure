/** Insel Adventure - items: what now and then falls out of the rock. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Items) {
        require("../item.js");
    }
    const { Item, Items } = InselAdventure, { Rare } = InselAdventure.ItemAbilities;

    Items.add(class Coal extends Item {
        static id = "coal";
        static category = "materials";
        static abilities = [new Rare({ chance: 0.028 })];
    });
    Items.add(class Quartz extends Item {
        static id = "quartz";
        static category = "materials";
        static abilities = [new Rare({ chance: 0.02 })];
    });
    Items.add(class IronOre extends Item {
        static id = "ironOre";
        static category = "materials";
        static abilities = [new Rare({ chance: 0.014 })];
    });
    Items.add(class CopperOre extends Item {
        static id = "copperOre";
        static category = "materials";
        static abilities = [new Rare({ chance: 0.01 })];
    });
    Items.add(class Sulfur extends Item {
        static id = "sulfur";
        static category = "materials";
        static abilities = [new Rare({ chance: 0.006 })];
    });
    Items.add(class GoldNugget extends Item {
        static id = "goldNugget";
        static category = "materials";
        static abilities = [new Rare({ chance: 0.002 })];
    });
})(typeof window !== "undefined" ? window : globalThis);
