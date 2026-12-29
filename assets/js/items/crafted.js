/** Insel Adventure - items: made by hand or at the campfire. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Items) {
        require("../item.js");
    }
    const { Item, Items } = InselAdventure, { Recipe, InBook, GivesLight, LaysOut, LeansOn, LaysInWater } = InselAdventure.ItemAbilities;

    /* Cord is twisted from long grass or, just as well, from reeds. */
    Items.add(class Rope extends Item {
        static id = "rope";
        static category = "materials";
        static abilities = [new Recipe({ cost: { grassTuft: 4 }, altCost: { reed: 3 }, craftTime: 4 }), new InBook({ page: "supplies" })];
    });
    Items.add(class ClayPot extends Item {
        static id = "clayPot";
        static category = "building";
        static abilities = [new Recipe({ cost: { clay: 3 }, craftTime: 4, proves: ["clayPot"] })];
    });
    Items.add(class BirchGlue extends Item {
        static id = "birchGlue";
        static category = "materials";
        static abilities = [new Recipe({ cost: { birchBark: 2 }, craftTime: 6, at: ["fire"], using: "clayPot", fireside: "book", proves: ["birchGlue"] })];
    });
    /* Made ahead of time, never lit straight from a piece of wood: birch glue binds the head to the
       stick. Lighting one (key T) uses it up. */
    Items.add(class Torch extends Item {
        static id = "torch";
        static category = "other";
        static abilities = [
            new Recipe({ cost: { birchGlue: 1, wood: 1 }, yield: 2, craftTime: 3, proves: ["torch", "birchGlue"] }),
            new GivesLight({ seconds: 300 }),
            new InBook({ page: "supplies" })
        ];
    });
    Items.add(class Arrow extends Item {
        static id = "arrow";
        static category = "tools";
        static abilities = [
            new Recipe({ cost: { branch: 1, stone: 1, grassTuft: 1 }, yield: 3, craftTime: 2.5 }),
            new InBook({ page: "supplies" })
        ];
    });
    Items.add(class SleepMat extends Item {
        static id = "sleepMat";
        static category = "building";
        static abilities = [new LaysOut(), new InBook({ page: "furniture" })];
    });
    Items.add(class Ladder extends Item {
        static id = "ladder";
        static category = "tools";
        static abilities = [
            new Recipe({ cost: { wood: 3, branch: 4, rope: 2 }, craftTime: 8 }),
            new LeansOn(),
            new InBook({ page: "supplies" })
        ];
    });
    /* Woven, carried to the water and laid in the shallows, where it fishes by itself. */
    Items.add(class FishTrap extends Item {
        static id = "fishTrap";
        static category = "tools";
        static abilities = [new Recipe({ cost: { branch: 4, reed: 4 }, craftTime: 6 }), new LaysInWater(), new InBook({ page: "supplies" })];
    });
})(typeof window !== "undefined" ? window : globalThis);
