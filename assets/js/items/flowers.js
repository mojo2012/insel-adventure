/** Insel Adventure - items: flowers of the meadow. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Items) {
        require("../item.js");
    }
    const { Item, Items } = InselAdventure, { Gathered } = InselAdventure.ItemAbilities;

    Items.add(class Daisy extends Item {
        static id = "daisy";
        static category = "other";
        static abilities = [new Gathered({ respawn: 240 })];
    });
    Items.add(class Poppy extends Item {
        static id = "poppy";
        static category = "other";
        static abilities = [new Gathered({ respawn: 240 })];
    });
    Items.add(class Cornflower extends Item {
        static id = "cornflower";
        static category = "other";
        static abilities = [new Gathered({ respawn: 240 })];
    });
    Items.add(class Buttercup extends Item {
        static id = "buttercup";
        static category = "other";
        static abilities = [new Gathered({ respawn: 240 })];
    });
    Items.add(class Lavender extends Item {
        static id = "lavender";
        static category = "other";
        static abilities = [new Gathered({ respawn: 280 })];
    });
    Items.add(class Clover extends Item {
        static id = "clover";
        static category = "other";
        static abilities = [new Gathered({ respawn: 240 })];
    });
})(typeof window !== "undefined" ? window : globalThis);
