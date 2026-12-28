/**
 * Insel Adventure - data: what is made by hand, at the fire or in a workshop.
 *
 * One entry is one recipe, its key is the item it makes; the order is the order in
 * the building book. Names and descriptions are in lang/de.js.
 * cost: items by key; altCost: may be paid instead; fuel: one piece of the first of
 * these carried; yield: pieces per batch (1); bonus: more pieces with this fuel;
 * craftTime: seconds; requiresFire, requiresFurnace, ...: must stand there;
 * requiresItem: needed, but not used up; leadsTo: the recipe it is meant for; dish: cooked food
 * for the menu at the fire.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var data = InselAdventure.GameData || (InselAdventure.GameData = {});

  data.recipes = {
    /* Cord is twisted from long grass or, just as well, from reeds. */
    rope: { cost: { grassTuft: 4 }, altCost: { reed: 3 }, craftTime: 4 },
    ladder: { cost: { wood: 3, branch: 4, rope: 2 }, craftTime: 8 },
    clayPot: { cost: { clay: 3 }, craftTime: 4 },
    birchGlue: { cost: { birchBark: 2 }, craftTime: 6, requiresFire: true, requiresItem: "clayPot" },
    /* A torch is crafted ahead of time, never lit straight from a
       piece of wood: birch glue binds the head to the stick, and
       one batch makes two torches. Lighting one (key T) consumes
       it; it then burns for five minutes. */
    torch: { cost: { birchGlue: 1, wood: 1 }, craftTime: 3, yield: 2 },
    arrow: { cost: { branch: 1, stone: 1, grassTuft: 1 }, craftTime: 2.5, yield: 3 },
    /* Bricks are fired in a furnace: clay plus one piece of fuel,
       wood first so rare coal is kept. One batch makes two. */
    brick: { cost: { clay: 2 }, fuel: ["wood", "charcoal", "coal"], requiresFurnace: true, craftTime: 8, yield: 2, bonus: { charcoal: 1 } },
    /* Charcoal is made in the kiln, slowly and with much smoke;
       it burns hotter than wood and is the forge fuel. */
    charcoal: { cost: { wood: 3 }, requiresKiln: true, craftTime: 20, yield: 2 },
    ironBar: { cost: { ironOre: 2 }, fuel: ["charcoal", "coal"], requiresForge: true, craftTime: 12, yield: 1 },
    copperBar: { cost: { copperOre: 2 }, fuel: ["charcoal", "coal"], requiresForge: true, craftTime: 12, yield: 1 },
    metalParts: { cost: { ironBar: 1, copperBar: 1 }, requiresForge: true, craftTime: 10, yield: 4 },
    /* Smoking: two raw pieces hang in the smokehouse over one
       piece of wood or charcoal and come out far more filling
       than raw, and they keep in the cabinet as a reserve. */
    smokedFish: { cost: { fish: 2 }, fuel: ["wood", "charcoal"], requiresSmokehouse: true, craftTime: 18, yield: 2 },
    smokedMeat: { cost: { meat: 2 }, fuel: ["wood", "charcoal"], requiresSmokehouse: true, craftTime: 20, yield: 2 },
    smokedCrab: { cost: { crab: 2 }, fuel: ["wood", "charcoal"], requiresSmokehouse: true, craftTime: 16, yield: 2 },
    /* A woven fish trap is carried to the water and laid in the
       shallows; it then fishes passively until collected. */
    fishTrap: { cost: { branch: 4, reed: 4 }, craftTime: 6 },
    /* Salt is boiled from seawater in the salt pan: the pan must
       stand near the sea, and one firing over wood or charcoal
       leaves two portions of salt. */
    salt: { cost: {}, fuel: ["wood", "charcoal"], requiresSaltPan: true, requiresSea: true, craftTime: 14, yield: 2 },
    saltedFish: { cost: { fish: 2, salt: 1 }, craftTime: 4, yield: 2 },
    saltedMeat: { cost: { meat: 2, salt: 1 }, craftTime: 4, yield: 2 },
    flour: { cost: { grain: 3 }, craftTime: 3, leadsTo: "bread" },
    roast: { cost: { meat: 1 }, craftTime: 6, requiresFire: true, dish: true },
    /* Grilled on a stick over the fire, one piece at a time. */
    grilledFish: { cost: { fish: 1 }, craftTime: 6, requiresFire: true, dish: true },
    grilledCrab: { cost: { crab: 1 }, craftTime: 6, requiresFire: true, dish: true },
    grilledFrog: { cost: { frog: 1 }, craftTime: 6, requiresFire: true, dish: true },
    /* The pan is forged once and never used up. It takes two pieces
       at a time and gets more out of them than the bare stick. */
    pan: { cost: { ironBar: 1, branch: 1 }, craftTime: 8, requiresForge: true },
    panFish: { cost: { fish: 2 }, requiresFire: true, requiresItem: "pan", craftTime: 8, yield: 2, dish: true },
    panMeat: { cost: { meat: 2 }, requiresFire: true, requiresItem: "pan", craftTime: 8, yield: 2, dish: true },
    panCrab: { cost: { crab: 2 }, requiresFire: true, requiresItem: "pan", craftTime: 8, yield: 2, dish: true },
    panFrog: { cost: { frog: 2 }, requiresFire: true, requiresItem: "pan", craftTime: 8, yield: 2, dish: true },
    islandPan: { cost: { fish: 1, meat: 1, porcini: 1 }, requiresFire: true, requiresItem: "pan", craftTime: 12, yield: 2, dish: true },
    bread: { cost: { flour: 2 }, craftTime: 8, requiresFire: true }
  };

  /* Seconds to make the drinking vessel from a coconut. */
  data.vesselCraftTime = 2.5;
  if (typeof module !== "undefined" && module.exports) module.exports = data;
})(typeof window !== "undefined" ? window : globalThis);
