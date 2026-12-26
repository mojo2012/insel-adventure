/**
 * Insel Adventure - data: everything that can be carried and stacked.
 *
 * One line is one item; the order is the order in the inventory. Names and
 * descriptions are in lang/de.js under the same key.
 * category: tab of the inventory; give: how many one picking gives (1); respawn:
 * game minutes until it is there again (0: never); food: what eating it does;
 * treeFruit: grows on a tree and can be planted; hidden: not shown before it was
 * found once; rare: hidden, and the chance of a bonus piece per hit on rock;
 * poisonous: refused as food; single: one is enough for good; use: what the button
 * in the inventory does with it (USES in inventory-panel.js); craft: page of the
 * building book the button opens when there is none.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var data = InselAdventure.GameData || (InselAdventure.GameData = {});

  data.items = {
    coconut: { category: "food", respawn: 90, food: { hunger: 30, thirst: 14, health: 7 } },
    apple: { category: "food", give: 3, respawn: 150, treeFruit: true, food: { hunger: 20, thirst: 7, health: 5 } },
    berry: { category: "food", give: 2, respawn: 80, food: { hunger: 16, thirst: 5, health: 4 } },
    wood: { category: "building", give: 2, respawn: 110 },
    stone: { category: "building", give: 2, respawn: 110 },
    fish: { category: "food", respawn: 150, food: { hunger: 36, thirst: 5, health: 8 } },
    crab: { category: "food", respawn: 180, food: { hunger: 24, thirst: 5, health: 6 } },
    starfish: { category: "other", respawn: 240 },
    shell: { category: "other", respawn: 200 },
    porcini: { category: "food", respawn: 300, food: { hunger: 22, thirst: 5, health: 4 } },
    chanterelle: { category: "food", respawn: 300, food: { hunger: 18, thirst: 5, health: 4 } },
    parasol: { category: "food", respawn: 340, food: { hunger: 20, thirst: 5, health: 4 } },
    russula: { category: "food", respawn: 300, food: { hunger: 14, thirst: 5, health: 4 } },
    flyAgaric: { category: "other", respawn: 340, poisonous: true },
    daisy: { category: "other", respawn: 240 },
    poppy: { category: "other", respawn: 240 },
    cornflower: { category: "other", respawn: 240 },
    buttercup: { category: "other", respawn: 240 },
    lavender: { category: "other", respawn: 280 },
    clover: { category: "other", respawn: 240 },
    birchBark: { category: "materials" },
    clay: { category: "building" },
    clayPot: { category: "building" },
    birchGlue: { category: "materials" },
    torch: { category: "other", use: "lightTorch", craft: "supplies" },
    reed: { category: "building", give: 2 },
    sleepMat: { category: "building", use: "layMat", craft: "furniture" },
    branch: { category: "materials" },
    grassTuft: { category: "materials" },
    arrow: { category: "tools", craft: "supplies" },
    meat: { category: "food", hidden: true, food: { hunger: 42, thirst: 5, health: 4 } },
    coal: { category: "materials", rare: 0.028 },
    quartz: { category: "materials", rare: 0.020 },
    ironOre: { category: "materials", rare: 0.014 },
    copperOre: { category: "materials", rare: 0.010 },
    sulfur: { category: "materials", rare: 0.006 },
    goldNugget: { category: "materials", rare: 0.002 },
    brick: { category: "building", hidden: true, craft: "supplies" },
    charcoal: { category: "materials", hidden: true, craft: "supplies" },
    ironBar: { category: "materials", hidden: true, craft: "supplies" },
    copperBar: { category: "materials", hidden: true, craft: "supplies" },
    metalParts: { category: "materials", hidden: true, craft: "supplies" },
    grain: { category: "food" },
    smokedFish: { category: "food", hidden: true, food: { hunger: 58, thirst: 5, health: 12 } },
    smokedMeat: { category: "food", hidden: true, food: { hunger: 68, thirst: 5, health: 12 } },
    smokedCrab: { category: "food", hidden: true, food: { hunger: 42, thirst: 5, health: 12 } },
    flour: { category: "food" },
    bread: { category: "food", food: { hunger: 45, thirst: 0, health: 8 } },
    roast: { category: "food", hidden: true, food: { hunger: 56, thirst: 0, health: 12 } },
    pear: { category: "food", give: 3, respawn: 150, treeFruit: true, food: { hunger: 20, thirst: 9, health: 5 } },
    plum: { category: "food", give: 4, respawn: 150, treeFruit: true, food: { hunger: 12, thirst: 6, health: 4 } },
    cherry: { category: "food", give: 6, respawn: 150, treeFruit: true, food: { hunger: 8, thirst: 5, health: 4 } },
    orange: { category: "food", give: 3, respawn: 150, treeFruit: true, food: { hunger: 14, thirst: 14, health: 7 } },
    walnut: { category: "food", give: 5, respawn: 150, treeFruit: true, food: { hunger: 18, thirst: 0, health: 5 } },
    chestnut: { category: "food", give: 5, respawn: 150, treeFruit: true, food: { hunger: 18, thirst: 0, health: 4 } },
    hazelnut: { category: "food", give: 6, respawn: 150, treeFruit: true, food: { hunger: 12, thirst: 0, health: 4 } },
    fishTrap: { category: "tools", use: "layFishTrap", craft: "supplies" },
    salt: { category: "materials", hidden: true, craft: "supplies" },
    saltedFish: { category: "food", hidden: true, food: { hunger: 52, thirst: -6, health: 12 } },
    saltedMeat: { category: "food", hidden: true, food: { hunger: 62, thirst: -6, health: 12 } },
    frog: { category: "food", hidden: true, food: { hunger: 16, thirst: 5, health: 4 } },
    worm: { category: "other", hidden: true },
    butterfly: { category: "other", hidden: true, use: "setFree" },
    pan: { category: "tools", single: true, craft: "supplies" },
    grilledFish: { category: "food", hidden: true, food: { hunger: 48, thirst: 0, health: 12 } },
    grilledCrab: { category: "food", hidden: true, food: { hunger: 34, thirst: 0, health: 9 } },
    grilledFrog: { category: "food", hidden: true, food: { hunger: 26, thirst: 0, health: 7 } },
    panFish: { category: "food", hidden: true, food: { hunger: 55, thirst: 0, health: 14 } },
    panMeat: { category: "food", hidden: true, food: { hunger: 65, thirst: 0, health: 15 } },
    panCrab: { category: "food", hidden: true, food: { hunger: 40, thirst: 0, health: 11 } },
    panFrog: { category: "food", hidden: true, food: { hunger: 32, thirst: 0, health: 9 } },
    islandPan: { category: "food", hidden: true, food: { hunger: 80, thirst: 0, health: 20 } },
    rope: { category: "materials", craft: "supplies" },
    ladder: { category: "tools", use: "leanLadder", craft: "supplies" }
  };

  /* What is eaten first when no food is chosen. */
  data.eatOrder = [
    "smokedMeat", "saltedMeat", "islandPan", "panMeat", "roast", "panFish", "grilledFish", "panCrab", "grilledCrab", "panFrog", "grilledFrog",
    "smokedFish", "saltedFish", "smokedCrab", "meat", "fish", "coconut", "crab", "porcini", "parasol", "chanterelle", "russula",
    "apple", "pear", "plum", "cherry", "orange", "walnut", "chestnut", "hazelnut", "berry", "bread", "frog"
  ];
  if (typeof module !== "undefined" && module.exports) module.exports = data;
})(typeof window !== "undefined" ? window : globalThis);
