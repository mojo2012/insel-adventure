/** Insel Adventure - items: what one builds with, straight from nature. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Items) {
        require("../item.js");
    }
    const { Item, Items } = InselAdventure, { Gathered, Counts } = InselAdventure.ItemAbilities;

    Items.add(class Wood extends Item {
        static id = "wood";
        static category = "building";
        static abilities = [new Gathered({ give: 2, respawn: 110 }), new Counts({ as: "wood" })];
    });
    Items.add(class Stone extends Item {
        static id = "stone";
        static category = "building";
        static abilities = [new Gathered({ give: 2, respawn: 110 }), new Counts({ as: "stone" })];
    });
    Items.add(class Branch extends Item {
        static id = "branch";
        static category = "materials";
    });
    Items.add(class Reed extends Item {
        static id = "reed";
        static category = "building";
    });
    Items.add(class GrassTuft extends Item {
        static id = "grassTuft";
        static category = "materials";
    });
    Items.add(class BirchBark extends Item {
        static id = "birchBark";
        static category = "materials";
    });
    Items.add(class Clay extends Item {
        static id = "clay";
        static category = "building";
    });
})(typeof window !== "undefined" ? window : globalThis);
