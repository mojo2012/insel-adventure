/**
 * Insel Adventure - data: the tools.
 *
 * One line is one tool; the order is the order on the belt (keys 1 to 9, then Q).
 * Names and descriptions are in lang/de.js. cost: items by key; craftTime: seconds;
 * found: not in the kit everybody starts with, to be found or made of iron.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var data = InselAdventure.GameData || (InselAdventure.GameData = {});

  data.tools = {
    axe: { cost: { wood: 3, stone: 2 }, craftTime: 3 },
    shovel: { cost: { wood: 2, stone: 3 }, craftTime: 3.5 },
    hammer: { cost: { wood: 4, stone: 3 }, craftTime: 4 },
    rod: { cost: { wood: 4 }, craftTime: 4 },
    knife: { cost: { wood: 1, stone: 1 }, craftTime: 2.5 },
    saw: { cost: { wood: 1, stone: 2 }, craftTime: 3 },
    bow: { cost: { branch: 3, reed: 2 }, craftTime: 4 },
    spear: { cost: { branch: 2, stone: 1 }, craftTime: 3.5 },
    sickle: { cost: { branch: 1, stone: 2 }, craftTime: 3 },
    trowel: { cost: { branch: 1, stone: 1 }, craftTime: 2.5 },
    machete: { cost: { branch: 1, stone: 3 }, craftTime: 3.5 },
    bandsaw: { cost: { wood: 3, branch: 2, ironOre: 2 }, craftTime: 6 },
    hoe: { cost: { wood: 2, stone: 2 }, craftTime: 3 },
    scythe: { cost: { wood: 3, stone: 2 }, craftTime: 3.5 },
    net: { cost: { branch: 2, grassTuft: 3 }, craftTime: 3 },
    pickaxe: { cost: { wood: 2, metalParts: 2 }, craftTime: 5, found: true }
  };

  /* Seconds to make the drinking vessel from a coconut. */
  data.vesselCraftTime = 2.5;
  if (typeof module !== "undefined" && module.exports) module.exports = data;
})(typeof window !== "undefined" ? window : globalThis);
