/** Insel Adventure - items: from the furnace, the kiln and the forge. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Items) {
        require("../item.js");
    }
    const { Item, Items } = InselAdventure, { Secret, Recipe, InBook, Lasting } = InselAdventure.ItemAbilities;

    /* Fired in the furnace, wood first, so that rare coal is kept. */
    Items.add(class Brick extends Item {
        static id = "brick";
        static category = "building";
        static abilities = [
            new Secret(),
            new Recipe({ cost: { clay: 2 }, fuel: ["wood", "charcoal", "coal"], yield: 2, bonus: { charcoal: 1 }, craftTime: 8, at: ["furnace"] }),
            new InBook({ page: "supplies" })
        ];
    });
    /* Made in the kiln, slowly and with much smoke; it burns hotter than wood and is the fuel of the forge. */
    Items.add(class Charcoal extends Item {
        static id = "charcoal";
        static category = "materials";
        static abilities = [
            new Secret(),
            new Recipe({ cost: { wood: 3 }, yield: 2, craftTime: 20, at: ["kiln"] }),
            new InBook({ page: "supplies" })
        ];
    });
    Items.add(class IronBar extends Item {
        static id = "ironBar";
        static category = "materials";
        static abilities = [
            new Secret(),
            new Recipe({ cost: { ironOre: 2 }, fuel: ["charcoal", "coal"], yield: 1, craftTime: 12, at: ["forge"] }),
            new InBook({ page: "supplies" })
        ];
    });
    Items.add(class CopperBar extends Item {
        static id = "copperBar";
        static category = "materials";
        static abilities = [
            new Secret(),
            new Recipe({ cost: { copperOre: 2 }, fuel: ["charcoal", "coal"], yield: 1, craftTime: 12, at: ["forge"] }),
            new InBook({ page: "supplies" })
        ];
    });
    Items.add(class MetalParts extends Item {
        static id = "metalParts";
        static category = "materials";
        static abilities = [
            new Secret(),
            new Recipe({ cost: { ironBar: 1, copperBar: 1 }, yield: 4, craftTime: 10, at: ["forge"] }),
            new InBook({ page: "supplies" })
        ];
    });
    /* Forged once and never used up. It takes two pieces at a time and gets more out of them than the bare stick. */
    Items.add(class Pan extends Item {
        static id = "pan";
        static category = "tools";
        static abilities = [
            new Recipe({ cost: { ironBar: 1, branch: 1 }, craftTime: 8, at: ["forge"] }),
            new Lasting(),
            new InBook({ page: "supplies" })
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
