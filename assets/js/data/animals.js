/**
 * Insel Adventure - data: the animals, how they move and where they live.
 *
 * What an animal looks like is in assets/models/animals, what hunting it brings in
 * data/hunting.js. Metres, seconds, metres per second. [from, to] is a range; chance and share
 * run from 0 to 1. A place, for land animals: height above the sea, shore: metres from the
 * sea, forest: how dense the wood is, 0 to 1, slope: metres of rise per metre, river: metres
 * from its bank, moist: -1 dry to 1 wet.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var data = InselAdventure.GameData || (InselAdventure.GameData = {});

  data.animals = {
    /* herd: smallest and largest group; notice: it looks up; flee: it runs; roam: how far it goes from its home;
       turn: radians per second; radius: room it needs; slope: steepest ground it walks on. */
    land: {
      deer: { walk: 1.1, run: 8.4, notice: 24, flee: 13, roam: 28, herd: [2, 5], turn: 2.6, radius: 0.45, slope: 0.75 },
      boar: { walk: 0.9, run: 6.4, notice: 13, flee: 7, roam: 22, herd: [1, 4], turn: 2.4, radius: 0.45, slope: 0.7 },
      monkey: { walk: 1.0, run: 5.0, notice: 11, flee: 5, roam: 14, herd: [3, 6], turn: 4.5, radius: 0.25, slope: 0.9 },
      iguana: { walk: 0.35, run: 3.0, notice: 6, flee: 2.6, roam: 6, herd: [1, 3], turn: 3.5, radius: 0.25, slope: 0.9 },
      /* Wild horses: very shy, they gallop away long before anyone reaches them. They walk,
         or trot when it is far, to the river to drink. */
      horse: { walk: 1.6, trot: 3.9, run: 11.5, notice: 40, flee: 25, roam: 27, herd: [3, 7], turn: 2.1, radius: 0.55, slope: 0.55, fleeTime: 4.5, drinks: true }
    },
    /* min: water it needs; far: how far it swims from its home; orbit: circles a swimmer at that distance; keep: it never
       comes closer; level: where it swims, 0 at the surface, 1 at the bottom. */
    sea: {
      shark: { speed: 1.5, fast: 2.6, turn: 0.75, min: 3.2, far: 42, orbit: 9.5, keep: 4.5, level: 0.55, herd: [1, 3] },
      manta: { speed: 1.2, fast: 2.0, turn: 0.5, min: 3.6, far: 45, orbit: 0, keep: 5, level: 0.35, herd: [1, 2] },
      turtle: { speed: 0.6, fast: 1.3, turn: 0.9, min: 2.0, far: 25, orbit: 0, keep: 3, level: 0.45, herd: [1, 2] }
    },

    /* Always there: [animal, place of data/world.js, x across, z in front of it, how many]. */
    homes: [
      ["monkey", "temple", 14, 24, 5], ["macaw", "temple", -10, 8, 4], ["iguana", "village", 15, 12, 3], ["deer", "temple", -30, 34, 4],
      ["shark", "ship", 26, 24, 3], ["turtle", "village", -34, 78, 2], ["manta", "ship", -46, 38, 2]
    ],

    /* One spot in every square of so many metres. The chances of all that fit there add up, the rest stays empty. */
    onLand: {
      square: 105, height: 1.2, slope: 0.5,
      kinds: [
        { kind: "iguana", chance: 0.30, height: [0, 9], shore: 45 },
        { kind: "monkey", chance: 0.10, height: [0, 9], shore: 45 },
        { kind: "boar", chance: 0.26, height: [3, 75], forest: 0.3 },
        { kind: "monkey", chance: 0.20, height: [3, 75], forest: 0.3 },
        { kind: "deer", chance: 0.38, height: [4, 150], forest: 0.08 }
      ]
    },
    /* The first whose upTo is above the roll and for which it is deep enough; above the last nobody. */
    inSea: {
      square: 150, depth: 3.4,
      kinds: [{ kind: "shark", upTo: 0.40 }, { kind: "manta", upTo: 0.58, depth: 4 }, { kind: "turtle", upTo: 0.80 }]
    },
    /* Macaws circle over the woods; count: birds; radius, above: of the round and over the ground. */
    macaws: { chance: 0.30, height: [1, 90], forest: 0.25, count: [3, 5], radius: [34, 56], above: [15, 22] },
    /* Small birds that circle over the player by day. above: metres over the ground; rounds: per second; chirp: seconds
       between two calls. */
    birds: { number: 7, radius: [55, 110], above: [27, 47], rounds: [0.028, 0.050], chirp: [3, 10] },
    /* An open meadow by a river; near: so far from a river it is worth looking for one. coats: share of each colour. */
    horses: {
      chance: 0.85, near: 150, meadow: { height: [2.5, 65], slope: 0.30, forest: 0.24, shore: 28, river: [10, 90], moist: -0.45 },
      coats: [["bay", 0.28], ["chestnut", 0.24], ["black", 0.14], ["grey", 0.12], ["pinto", 0.09], ["palomino", 0.06], ["buckskin", 0.04], ["white", 0.03]]
    },

    /* In flower meadows: where these kinds of data/meadow.js grow. river, volcano: metres it keeps; score: how
       rich in flowers it has to be; each: in one meadow, more the richer it is. */
    butterflies: {
      flowers: ["daisy", "poppy", "cornflower", "buttercup", "lavender", "clover"],
      height: [2.7, 82], slope: 0.85, volcano: 380, river: 7, forest: 0.55,
      square: 110, most: 2, apart: 46, score: 0.55, radius: [20, 32], each: [2, 5], number: 30
    },

    /* Water lilies on calm fresh water and the frogs among them. A pair [none, full] is where it stops to suit them;
       fresh: height from which river water is no longer salty; flow: slope of the bed; bank: metres to it. */
    ponds: {
      square: 24, fresh: 0.35, shallow: [0.25, 0.45], deep: [2.2, 1.5], flow: [0.022, 0.008], bank: [9, 4],
      leaves: [10, 35], leaf: [0.15, 0.34], pink: 0.3, flowers: 0.24, frogs: [1, 3], frog: [0.85, 1.15], backHours: 24
    },

    /* Schools of fish, single ones and crabs around the player, by quality of the graphics. */
    aroundPlayer: { low: { schools: 6, singles: 4, crabs: 7 }, medium: { schools: 9, singles: 6, crabs: 10 }, high: { schools: 12, singles: 8, crabs: 13 } },
    fish: { away: [6, 78], depth: [0.65, 11], single: 0.45, count: [5, 9], size: [0.12, 0.30], speed: [0.32, 0.55] },
    /* coast: 1 is the shore line, less is inland; lake: metres around one; depth: at most. */
    crabs: { away: [4, 66], coast: [0.90, 1.05], lake: 26, height: [-1.6, 1.9], depth: 2.6, slope: 0.75, size: [0.08, 0.16] }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = data;
})(typeof window !== "undefined" ? window : globalThis);
