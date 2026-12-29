/**
 * Insel Adventure - data: the animals of the island.
 *
 * What a kind of animal is, does and where it lives is in its class, assets/js/animals/. Here is
 * what belongs to the island: who is always there, how the map is divided, and the small ones
 * that come in swarms. Metres, seconds, metres per second. [from, to] is a range; chance and
 * share run from 0 to 1.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var data = InselAdventure.GameData || (InselAdventure.GameData = {});

  data.animals = {
    /* Always there: [animal, place of data/world.js, x across, z in front of it, how many]. */
    homes: [
      ["monkey", "temple", 14, 24, 5], ["macaw", "temple", -10, 8, 4], ["iguana", "village", 15, 12, 3], ["deer", "temple", -30, 34, 4],
      ["shark", "ship", 26, 24, 3], ["turtle", "village", -34, 78, 2], ["manta", "ship", -46, 38, 2]
    ],

    /* One spot in every square of so many metres; which kinds fit there they say themselves. height: at least,
       slope: at most, depth of the water: at least. */
    onLand: { square: 105, height: 1.2, slope: 0.5 },
    inSea: { square: 150, depth: 3.4 },
    /* Small birds that circle over the player by day. above: metres over the ground; rounds: per second; chirp: seconds
       between two calls. */
    birds: { number: 7, radius: [55, 110], above: [27, 47], rounds: [0.028, 0.050], chirp: [3, 10] },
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
