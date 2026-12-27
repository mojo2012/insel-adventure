/**
 * Insel Adventure - data: what lies about to be gathered, and the trunks that fell long ago.
 *
 * Like data/planting.js: strewn at random, but always the same way. What has been gathered
 * is saved by its number in that order, so a change in piles makes old saves miss other
 * piles than before, and one in mushrooms, flowers or deadwood other plants and trunks.
 *
 * number: how many on an island of the basic size. count, size, away: [from, to].
 * height: metres above the sea; the upper end moves with the height of the mountains.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var data = InselAdventure.GameData || (InselAdventure.GameData = {});

  data.finds = {
    /* Piles of coconuts, berries, wood and stones; they grow back. Coconuts lie under a palm, wood beside a tree. */
    piles: {
      /* At the start, in this order: [what, x, z] from there. */
      start: [
        ["coconut", 1.5, -7], ["berry", -6, -14], ["wood", 7.5, -17], ["stone", -9.5, -4], ["coconut", -14, -24],
        ["berry", 13, -31], ["wood", -19, -36], ["stone", 17, -44], ["coconut", 24, -12], ["berry", -27, -52]
      ],
      /* reach: metres from the trunk under a palm of size 1, and the least and most. */
      coconut: { number: 430, reach: 1.5, under: [1.6, 3.0] },
      berry: { number: 620, height: [2.4, 108], moist: -0.45, volcano: 380 },
      /* away: from the tree; meadow: chance at a tree that stands alone, in a dense forest it is 1; near: metres to a tree
         anywhere, and in a wood at least so dense. */
      wood: { number: 500, away: [1.1, 3.5], meadow: 0.12, near: { anywhere: 2.2, wood: 4.0, forest: 0.08 } },
      /* rocky: above so many metres or so near the coast; elsewhere: share left in other places. */
      stone: { number: 460, height: 0.5, rocky: { above: 50, coast: 0.92 }, elsewhere: 0.45 },
      /* At every sight, metres from its middle, and at the lakes: [lake, what, x, z] in shares of its radius. */
      sights: [["berry", 26, 14], ["wood", -30, 20], ["stone", 18, -28]],
      lakes: [[0, "wood", 0.85, 0.33], [0, "berry", -0.91, -0.22], [1, "berry", 0.87, -0.37]],

      /* More stones: in every field of stones, on the way inland from the start [x, z], and scattered. */
      moreStone: {
        apart: 6.5, trail: 11, sights: 28, start: 40, river: 12,
        field: [5, 10],
        onTheWay: [[-25, -32], [27, -60], [-40, -78], [46, -100], [-16, -116], [62, -142], [-58, -150]],
        /* chance at any spot, and more where it is steep (times the slope), high, at a steep coast, near a river or dry; less on moist meadows. */
        number: 650, chance: { always: 0.14, steep: 0.60, mountain: 0.26, coast: 0.30, river: 0.30, dry: 0.16, meadow: -0.55 }
      }
    },

    /* In every square of so many metres, each at most most times; chance: at a fitting spot. weight: share of a kind,
       all together 1; model: file in models/plants; backHours: until it has grown again. */
    square: 30,
    /* forest: only in a wood at least so dense; moist: from -1 dry to 1 wet, above this; slope: below this. */
    mushrooms: {
      most: 5, chance: 0.72, size: [0.75, 1.3], height: [2.8, 95], coast: 0.975, river: 6, forest: 0.55, moist: -0.38, slope: 0.78, backHours: 6,
      kinds: [
        { type: "porcini", model: "porcini", weight: 0.24 },
        { type: "chanterelle", model: "chanterelle", weight: 0.26 },
        { type: "russula", model: "russula", weight: 0.22 },
        { type: "parasol", model: "parasol", weight: 0.15 },
        { type: "flyAgaric", model: "fly-agaric", weight: 0.13 }
      ]
    },
    /* meadow: how much of a flower meadow it must be, 0 to 1. */
    flowers: {
      most: 6, chance: 0.66, size: [0.95, 1.35], meadow: 0.45, backHours: 4,
      kinds: [
        { type: "daisy", model: "daisy-picked", weight: 0.24 },
        { type: "buttercup", model: "buttercup-picked", weight: 0.22 },
        { type: "poppy", model: "poppy-picked", weight: 0.16 },
        { type: "cornflower", model: "cornflower-picked", weight: 0.16 },
        { type: "lavender", model: "lavender-picked", weight: 0.11 },
        { type: "clover", model: "clover-picked", weight: 0.11 }
      ]
    },

    /* Shells and starfish, looked for in every square near the water. chance: at a fitting spot; starfish: share of them,
       the rest are shells; coast: 1 is the shore line, less is inland; lake: metres around one. */
    shore: {
      square: 26, most: 6, coast: [0.86, 1.10], lake: 70, river: 70,
      places: {
        shallow: { chance: 0.50, starfish: 0.48 },
        rocky: { chance: 0.42, starfish: 0.55 },
        beach: { chance: 0.62, starfish: 0.38 }
      },
      size: { starfish: [0.08, 0.15], shell: [0.03, 0.09] },
      backHours: { starfish: 4, shell: 3 },
      /* Share of starfish among those a diver finds without having seen one. */
      hidden: { rocky: 0.55, elsewhere: 0.38 },
      /* On the starting beach, so that the first walk along the shore already finds some. */
      start: [["shell", "beach"], ["shell", "beach"], ["starfish", "beach"], ["shell", "beach"], ["starfish", "shallow"], ["shell", "shallow"], ["starfish", "shallow"]]
    },

    /* Fallen trunks. most: below so many in a square of the forest; apart: metres; forest: how dense it must be; palms:
       share of those tried under palms, which fall more rarely; steep: most rise per metre. */
    deadwood: {
      most: 4.4, apart: 22, forest: 0.3, palms: 0.35, steep: 0.45, size: [0.75, 1.3],
      /* length, radius: metres at size 1; moss: share of the upper side that is overgrown; share: how often in the forest,
         all together 1. The trunks themselves are models/nature/log-<kind>. */
      kinds: {
        mossy: { length: 8.5, radius: 0.36, moss: 1.0, share: 0.38 },
        rooted: { length: 10.5, radius: 0.33, moss: 0.62, share: 0.24 },
        bare: { length: 9.0, radius: 0.25, moss: 0.12, share: 0.20 },
        fresh: { length: 10.0, radius: 0.27, moss: 0, share: 0.18, crown: true },
        palm: { length: 8.5, radius: 0.17, moss: 0.08, share: 0, palm: true, crown: true }
      }
    }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = data;
})(typeof window !== "undefined" ? window : globalThis);
