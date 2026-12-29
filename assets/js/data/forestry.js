/**
 * Insel Adventure - data: how trees grow, what they give, and the fruit that is planted.
 *
 * Which kinds there are is in wilds/trees-*.js, with blows and wood, where they stand in data/planting.js. The
 * size of a tree is 1 when it is grown. ages and room decide which trees the forest has:
 * felled ones are saved by their number, so a change makes old saves miss other trees.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.forestry = {
    /* Youngest first. upTo: the roll below which a tree is of this age; it may pass 1 inside a grove, so the oldest
       stay rare. About 16 of 100 are saplings, 48 mature, 3 huge, and 3 of 1000 ancient. size: [from, to]. */
        ages: [
            { age: "sapling", upTo: 0.16, size: [0.16, 0.34] },
            { age: "half", upTo: 0.42, size: [0.42, 0.68] },
            { age: "mature", upTo: 0.90, size: [0.78, 1.22] },
            { age: "large", upTo: 0.985, size: [1.30, 1.65] },
            { age: "huge", upTo: 1.12, size: [1.80, 2.30] },
            { age: "ancient", upTo: 1.3, size: [2.70, 4.40] }
        ],
        /* How thick the trunk and how wide the crown is at a size, for its height: [size, share]. */
        trunk: [[0, 0.55], [1, 1], [2.3, 1.364], [4.4, 1.742]],
        crown: [[0, 0.68], [1, 1], [2.3, 1.208], [4.4, 1.418]],
        /* Metres around a trunk without another tree: always, and per metre of height, which counts up to tallest. */
        room: { tallest: 75, broadleaf: [0.8, 0.17], pine: [0.7, 0.125], palm: [0.6, 0.09] },

        /* Blows and wood, times those of the grown tree. none, one: below this size no wood, or one piece. */
        blows: { size: [0.22, 4.4] },
        wood: { none: 0.25, one: 0.42, square: [0.18, 8] },
        /* Too thick for an axe: from this size or height in metres. */
        giant: { size: 2.3, height: 48 },
        /* A lying trunk is cut into pieces: one per so much wood or so many metres. times: every tree gives so much more
           wood. */
        logs: {
            times: 3, perWood: 3, perMetres: 5, pieces: [2, 8]
        },
        /* Branches cut from a living tree, and bark from a birch. strips: [below this size, how many]; grown: what a
           felled one still gives at most, young and grown. backHours: until they have grown again. */
        prune: { times: 3, branches: 6, backHours: 72 },
        bark: { strips: [[0.5, 1], [1, 2]], most: 3, felled: { young: 1, grown: 2 }, stamina: 3, backHours: 72 },

        /* Days until the sprout shows and the first harvest, pieces of one harvest, hours to the next. grows: like a tree,
           a palm or a bush; beach: only near the sea. Names are in lang/. */
        planted: {
            apple: { grows: "tree", sproutDays: 0.4, matureDays: 4, harvest: 3, regrowHours: 24 },
            pear: { grows: "tree", sproutDays: 0.4, matureDays: 4, harvest: 3, regrowHours: 24 },
            plum: { grows: "tree", sproutDays: 0.4, matureDays: 4, harvest: 4, regrowHours: 24 },
            cherry: { grows: "tree", sproutDays: 0.4, matureDays: 4, harvest: 6, regrowHours: 24 },
            orange: { grows: "tree", sproutDays: 0.4, matureDays: 5, harvest: 3, regrowHours: 24 },
            walnut: { grows: "tree", sproutDays: 0.4, matureDays: 6, harvest: 5, regrowHours: 24 },
            chestnut: { grows: "tree", sproutDays: 0.4, matureDays: 6, harvest: 5, regrowHours: 24 },
            hazelnut: { grows: "tree", sproutDays: 0.4, matureDays: 3, harvest: 6, regrowHours: 24 },
            berry: { grows: "bush", sproutDays: 0.4, matureDays: 2, harvest: 3, regrowHours: 24 },
            coconut: { grows: "palm", beach: true, sproutDays: 1, matureDays: 6, harvest: 2, regrowHours: 48 }
        }
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
