/**
 * Insel Adventure - data: how dense the woods, tall grass, reeds and stones are, and where.
 *
 * What kind of tree stands at a spot is in wilds/trees-*.js, what a boulder is like in wilds/stones.js, flowers and ferns are in
 * data/meadow.js.
 *
 * Of these rules the game itself only uses palmBeach, volcano.grass and, in tallGrass, meadow and forest. How dense
 * forest and tall grass are comes out of forest.png and tall-grass.png in assets/islands/home/, which
 * tools/island-maps.js --calculate forest tall-grass draws by these rules. All single trees, stones and
 * reeds come out of the list assets/islands/home/planting.js, which tools/plant-island.js wrote by these rules: run it after a change here.
 * An island without a list is planted by them when the game starts.
 *
 * number: how many are tried on an island of the basic size, those in unfit places are left
 *   out. count: [from, to] in one group. size: [from, to]. spread: metres around the middle
 *   of a group. inland: [from, to] from the middle of the island, 0, to the coast, 1.
 * A place (middle: of the group, each: of its trees):
 *   height: [from, to] metres above the sea; the upper end moves with the height of the
 *     mountains, with mountain: true the lower one too.
 *   moist: [from, to], -1 dry to 1 wet; damp: metres from a river in which dry ground does not matter.
 *   lake, river: metres it keeps from the water; start: from the start and the sights;
 *     volcano: from the volcano; thin: only a few on its slopes; beach: also among the palms.
 *   north: so far north also at the other height; dryLand: only in the south or east,
 *     see dryLand.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.planting = {
    /* The south and the east, metres from the middle of the island. */
        dryLand: { south: 120, east: 480 },
        /* Share of trees left on the slopes of the volcano: [metres from its middle, share];
           grass: from none to a full meadow, in radii of the volcano. */
        volcano: { leafy: [[310, 0.05], [470, 0.34]], pine: [[330, 0.05], [500, 0.42]], grass: [0.44, 0.58] },

        /* Groves along the coast; coast: metres from the sea to the middle of a grove. */
        palms: { number: 150, coast: [26, 56], count: [18, 37], spread: 34, height: [0.65, 9], shore: 2, river: 13, start: 44, size: [0.88, 1.28] },

        /* The only ground for a palm, wherever it is planted or grows again: shore: metres from the sea. In the belt, a little
           wider and higher, no other tree stands either. */
        palmBeach: { shore: [3, 75], height: [0.65, 7], slope: 0.6, river: 10, belt: { shore: 82, height: 8.5 } },

        /* In the order in which they are planted. */
        broadleaf: {
            number: 170, inland: [0, 0.92], count: [74, 121], spread: 84, size: [0.9, 1.5],
            middle: { height: [3, 92], moist: [-0.42, 9], damp: 120, lake: 60, volcano: 430 },
            each: { height: [2.4, 102], river: 13, start: 46, thin: true, moist: [-0.62, 9], damp: 110 },
            undergrowth: { count: [42, 77], spread: 92, size: [0.8, 1.6], each: { height: [2.6, 96], river: 9, thin: true, beach: true } }
        },
        pine: {
            number: 175, inland: [0, 0.9], count: [54, 99], spread: 78, size: [0.95, 1.6],
            middle: { mountain: true, height: [38, 158], north: { beyond: 650, height: [20, 120] }, lake: 60 },
            each: { mountain: true, height: [21, 168], river: 13, start: 46, thin: true }
        },
        /* Flat-topped trees on dry land. */
        savanna: {
            number: 95, inland: [0.35, 0.93], count: [16, 33], spread: 80, size: [1.0, 1.5],
            middle: { height: [3, 62], dryLand: true, moist: [-9, 0.12], lake: 60 },
            each: { height: [2.4, 68], river: 13, start: 46 }
        },
        /* Single trees, so that meadows do not look empty: pines above so many metres, trees of the savanna on dry land. */
        single: {
            number: 1900, inland: [0, 0.965], pineAbove: 55, dry: { moist: -0.25, river: 110 },
            each: { height: [0.8, 152], river: 13, start: 46, thin: true, beach: true },
            size: { palm: [0.9, 1.25], pine: [0.95, 1.45], savanna: [1.0, 1.4], broadleaf: [0.95, 1.5] }
        },
        fruit: {
            number: 34, inland: [0.18, 0.86], count: [5, 11], spread: 30, size: [0.95, 1.35],
            middle: { height: [3, 52], moist: [-0.30, 9], lake: 70, volcano: 520 },
            each: { height: [2.6, 58], river: 14, start: 46, thin: true }
        },
        singleFruit: { number: 750, inland: [0, 0.94], size: [0.95, 1.35], each: { height: [2.6, 60], river: 14, start: 46, thin: true, moist: [-0.35, 9] } },
        /* Seen from afar. at: tried first, metres from the start; apart: from one another; sights: from those. */
        giants: {
            at: [[-420, -520], [520, -760]], number: 30, atLeast: 8, tries: 1400, inland: [0.15, 0.93], height: [4, 92], pineAbove: 50, slope: 0.55,
            lake: 80, river: 36, start: 300, volcano: 580, sights: 100, apart: 270, moist: -0.38, damp: 140
        },
        bushes: { number: 9500, inland: [0, 0.98], size: [0.85, 1.8], from: 28, each: { height: [1.4, 118], river: 10, thin: true, beach: true } },
        undergrowth: { number: 4600, inland: [0, 0.95], size: [0.75, 1.55], middle: { moist: [-0.05, 9], river: 9, height: [2.8, 95], beach: true }, each: { height: [2.8, 95], thin: true, beach: true } },

        /* On both sides of every river, at each point of its course. chance: of one there; off: metres from the edge of the bed. */
        banks: {
            reeds: { chance: 0.38, off: [1.2, 4.4] },
            trees: { chance: 0.62, every: 5, off: [8, 25], height: 105, size: { palm: [0.9, 1.25], broadleaf: [1.02, 1.52] } },
            rocks: { chance: 0.14, off: [3, 11], size: [0.5, 1.7] }
        },
        lakes: {
            /* Belt of reeds in the shallows. patch: [scale, threshold] of the noise that leaves gaps; step: metres along the shore. */
            belt: { patch: [0.022, 0.02], step: 1.5, rows: 3, between: 1.3 },
            /* Reeds and trees around each lake; tree: chance of one where it is too dry for reeds. */
            shore: { number: 340, atLeast: 120, around: [0.76, 1.10], tree: 0.4, pineAbove: 55, size: { pine: [1.0, 1.4], broadleaf: [1.0, 1.45] } }
        },
        /* The same along the finished channels: chance, and thick: how much more where the bank grows thick. patch: scale of thick and open stretches. */
        riverside: {
            patch: 0.010,
            reeds: { chance: 0.16, thick: 0.64 },
            shallows: { thick: 0.40 },
            scree: { chance: 0.62, count: [1, 3] },
            rocks: { chance: 0.20, size: [0.65, 1.5] },
            boulders: { chance: 0.016, size: [1.35, 2.6] },
            piles: { what: "stone", chance: 0.022, apart: 16 }
        },

        /* Small and medium rocks. rocky: above so many metres, near the coast or so close to a river; elsewhere: share left in other places; high: larger ones above. */
        rocks: { number: 3800, inland: [0, 0.995], rocky: { above: 60, coast: 0.935, river: 90 }, elsewhere: 0.3, size: [0.45, 1.6], high: { above: 82, size: [0.9, 3.0] } },
        volcanicRocks: { number: 650, around: 1.06, size: [0.55, 2.55] },
        /* Boulders for the hammer; nearStart: a few that are found early; high: up to so much larger above. */
        boulders: {
            nearStart: { number: 6, away: [75, 205], size: [1.5, 2.6] },
            number: 170, rocky: { above: 38, coast: 0.9, river: 110 }, elsewhere: 0.30, start: 55, size: [1.5, 3.4], high: { above: 70, more: 0.7 }
        },
        /* Fields of stones at cliffs, on slopes, river banks and rocky coasts. */
        stoneFields: {
            number: 52, apart: [185, 128], long: [24, 46], wide: [16, 34], trail: 58, sights: 85, start: 150, volcano: 430,
            /* Where they are looked for, shares of all tries; the rest anywhere. */
            search: { mountains: 0.34, coast: 0.20, rivers: 0.22 }, least: 0.55,
            boulders: { count: [3, 6], size: [1.4, 2.65], large: { share: 0.18, size: [2.7, 3.6] } },
            rocks: { count: [14, 29], size: [0.75, 1.55] },
            scree: { count: [42, 89], size: [0.16, 0.74] }
        },
        /* Boulders between the fields: chance at any spot, and more where it is steep (times the slope), high, at a steep coast, near a river or dry. */
        loneBoulders: { number: 120, apart: 5, size: [1.45, 3.25], high: { above: 70, more: 0.6 }, chance: { always: 0.10, steep: 0.55, mountain: 0.28, coast: 0.30, river: 0.30, dry: 0.16 } },
        /* Scree on both sides of the starting beach. */
        startScree: { number: 240, aside: [30, 82], inland: [26, 144], size: [0.18, 0.80] },

        /* Around the start: palms [aside, metres from the sea], fruit trees and bushes [x, z] from there. */
        start: {
            palms: [[-64, 44], [-38, 34], [-20, 56], [22, 38], [40, 52], [66, 36], [-52, 62], [54, 46]],
            fruit: [[-30, -105, "apple"], [26, -118, "cherry"], [-4, -140, "pear"]],
            bushes: [[-18, -26], [20, -44], [-30, -18], [34, -66], [-42, -76]]
        },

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
