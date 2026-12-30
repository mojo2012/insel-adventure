/**
 * Insel Adventure - data: how dense forest and tall grass are, and where a palm can grow.
 *
 * What stands and lies on the island is in the list assets/islands/home/planting.js. What kind of tree stands at a spot of
 * the dense forest is in wilds/trees-*.js, what a boulder is like in wilds/stones.js, flowers and ferns are in data/meadow.js.
 *
 * Of these rules the game itself only uses palmBeach, volcano.grass and, in tallGrass, meadow and forest. How dense
 * forest and tall grass are comes out of forest.png and tall-grass.png in assets/islands/home/, which
 * tools/island-maps.js --calculate forest tall-grass draws by these rules.
 *
 * height: [from, to] metres above the sea; the upper end moves with the height of the mountains.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.planting = {
        /* grass: from none to a full meadow, in radii of the volcano. */
        volcano: { grass: [0.44, 0.58] },

        /* The only ground for a palm, wherever one plants it or it grows again: shore: metres from the sea. */
        palmBeach: { shore: [3, 75], height: [0.65, 7], slope: 0.6, river: 10 },

        /* The forest that is grown around the player. A pair [none, full] is where it thins out: density
           runs from nothing at the first to all at the second. floor: what is left at least. */
        forest: {
            height: [2.2, 5.5], treeLine: [155, 112],
            /* Dry ground; high up and far in the north pines grow there all the same. */
            moist: [-0.68, 0.28], pines: [48, 82], north: { beyond: 650, more: 0.35 }, dryFloor: 0.22,
            slope: [1.12, 0.62], coast: [0.992, 0.94], coastFloor: 0.18,
            /* The low beach belongs to the palms: metres from the sea, and height above which it does not. */
            beach: { shore: [70, 102], height: [8.5, 14], share: 0.97 },
            river: [15, 38], lake: 18, volcano: [0.58, 1.02], start: [72, 135], trail: [9, 30], trailFloor: 0.08, sights: [30, 72], fords: [26, 58],
            /* Large clearings: scale of the noise. */
            clearing: { scale: 0.00105, patch: [-0.78, -0.08], floor: 0.10 }
        },
        /* Fields of tall grass. patch: scales and share of the small one; wet: how much more near water; river, lake: metres [none, full]. */
        tallGrass: {
            height: [2.6, 80], patch: { large: 0.0085, small: 0.05, share: 0.22, from: [0.22, 0.36] }, wet: 0.4, river: [110, 30], lake: [80, 10],
            start: [30, 60], trail: [3, 8], slope: [0.55, 0.3], volcano: 1.1, meadow: [0.3, 0.7], forest: [0.45, 0.12]
        }
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
