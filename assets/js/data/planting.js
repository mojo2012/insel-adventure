/**
 * Insel Adventure - data: where grass, stones and palms belong.
 *
 * What stands and lies on the island is in the list assets/islands/home/planting.js, how dense forest and tall grass are and
 * what the ground is made of in the pictures beside it. What kind of tree stands at a spot of the dense forest is in
 * wilds/trees-*.js, what a boulder is like in wilds/stones.js, flowers and ferns are in data/meadow.js.
 *
 * A pair [none, full]: nothing at the first, all at the second. height: metres above the sea. slope: rise per metre.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.planting = {
        /* What a place usually has, from 0 to 1; loose: sand, scree and stones. The colours of the ground stand for that, and
           go along where the pictures want something else (soil.js, island-ground.js). */
        soil: {
            /* Grows high on the mountains, too, and holds until nearly vertical. top: here it ends, [all, none]. */
            grass: { height: [1.7, 3.4], top: [196, 248], slope: [2.6, 4.2] },
            beach: { height: 2.3, loose: 0.9 },
            steep: { slope: [0.36, 0.7], loose: 0.85 },
            /* Of rivers. valley: share of its width; above, deepest: metres above the bed and the sea. */
            bank: { valley: 0.62, above: 1.6, deepest: -0.3, grass: 0.12, loose: 0.9 },
            /* At the foot of the great cliff; rise: metres to the next corner of the ground. */
            scree: { rise: [2, 6], lessGrass: 0.35, loose: 0.9 },
            /* High up there is less of it. */
            top: { height: [150, 178], less: 0.85 },
            /* In radii of the volcano: bare further up, its foot is as green as the land around. ragged: a noise at the edge. */
            volcano: { grass: [0.44, 0.58], ragged: { scale: 0.021, east: 9, south: 41, share: 0.05 }, stones: [1.04, 0.62], loose: 0.7 }
        },

        /* The only ground for a palm, wherever one plants it or it grows again: shore: metres from the sea. */
        palmBeach: { shore: [3, 75], height: [0.65, 7], slope: 0.6, river: 10 },

        /* Tall grass stands where the ground is a meadow and not in the shade of the forest. */
        tallGrass: { meadow: [0.3, 0.7], forest: [0.45, 0.12] }
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
