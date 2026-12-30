/**
 * Insel Adventure - data: what lies about to be gathered, and the trunks that fell long ago.
 *
 * Strewn at random, but always the same way. A change in woods, meadows or deadwood shows at once, and old saves then
 * miss other plants and trunks. The piles lie where the list of the island says (assets/islands/home/planting.js).
 *
 * size: [from, to].
 * height: metres above the sea; the upper end moves with the height of the mountains.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.finds = {
        /* What is picked, in every square of so many metres. The kinds are classes in wilds/; here is where they are and
           how many of all kinds together: at most most in a square; chance: at a fitting spot. */
        square: 30,
        /* Mushrooms. forest: at least so dense; moist: from -1 dry to 1 wet, above this; slope: below this; river: metres from one. */
        woods: { most: 5, chance: 0.72, height: [2.8, 95], coast: 0.975, river: 6, forest: 0.55, moist: -0.38, slope: 0.78 },
        /* Flowers. meadow: how much of a flower meadow it must be, 0 to 1. */
        meadows: { most: 6, chance: 0.66, meadow: 0.45 },

        /* Shells and starfish, looked for in every square near the water. coast: 1 is the shore line, less is inland;
           lake: metres around one; chance: at a fitting spot. */
        shore: {
            square: 26, most: 6, coast: [0.86, 1.10], lake: 70, river: 70,
            chance: { shallow: 0.50, rocky: 0.42, beach: 0.62 },
            /* On the starting beach, so that the first walk along the shore already finds some: [kind, where]. */
            start: [["shell", "beach"], ["shell", "beach"], ["starfish", "beach"], ["shell", "beach"], ["starfish", "shallow"], ["shell", "shallow"], ["starfish", "shallow"]]
        },

        /* Fallen trunks. most: below so many in a square of the forest; apart: metres; forest: how dense it must be; palms:
           share of those tried under palms, which fall more rarely; steep: most rise per metre.
           What kinds there are is in wilds/trunks.js. */
        deadwood: {
            most: 4.4, apart: 22, forest: 0.3, palms: 0.35, steep: 0.45, size: [0.75, 1.3]
        }
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
