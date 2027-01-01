/**
 * Insel Adventure - data: rocks and stones by the sea.
 *
 * Every rock and stone one can bump into is in the list assets/islands/home/planting.js ("shoreBlock", "scree", "wetScree").
 * What is smaller lies by rule around the player, mostly where soil.png has gravel. Metres, unless it says otherwise.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.shore = {
        /* Large rocks. near: until so many times their size away with all corners. lying, wide, long, high: shape of one on the beach, in
           its size, [from, to]; sunk: how far its middle, where it is widest, lies below the ground, share of its height; tilt: radians. */
        blocks: {
            models: ["nature/sea-boulder-1", "nature/sea-boulder-2", "nature/sea-boulder-3", "nature/sea-boulder-4"], near: 24,
            long: [0.95, 1.25], wide: [0.75, 1.0], high: [0.7, 1.15], sunk: 0.16, tilt: 0.3,
            /* In the sea, deeper than wet: its middle lies up to so much deeper still below the surface, and its foot reaches into the ground by foot. */
            sea: { wet: 0.25, below: 0.3, foot: 0.4 },
            /* Surf around those that look out at least so far; reach: of the foam, and more for each metre of size. */
            surf: { out: 0.25, reach: 0.7, more: 0.25 },
            colours: [0xffffff, 0xe9e4da, 0xdadfe2, 0xf0e4d0, 0xcfd2d0]
        },
        /* Loose stones around the player, one for each square of so many metres (cell) at most. gravel, sand: the chance for it there; size: half
           the length, [from, to], small ones are more frequent the higher rare is; near: metres up to which they have all corners and, with shadow, throw one. */
        shingle: [
            { models: ["nature/cobble-1", "nature/cobble-2"], cell: 0.8, radius: 40, near: 16, gravel: 0.8, sand: 0.035, size: [0.07, 0.27], rare: 2.4, shadow: true },
            { models: ["nature/cobble-1", "nature/cobble-2"], cell: 0.32, radius: 12, near: 5, gravel: 0.85, sand: 0.03, size: [0.022, 0.07], rare: 1.4, shadow: false }
        ],
        /* Share of gravel in the ground, and height above the sea: [none, all, all, none]. */
        lies: { gravel: [0.25, 0.6], height: [-1.5, -0.8, 3, 4.2] },
        wet: [-0.12, 0.25],      // dark between these heights, where the waves reach; under water the sea gives them their colour
        wetColours: [0x6b6860, 0x74716a, 0x62666a, 0x706a5f, 0x5c5a55],
        sea: 70,                 // no further from the line of the coast
        again: 0.1,              // laid out anew after walking so much of the radius
        fades: 0.2,              // share of the radius in which they get smaller towards the edge
        lying: { tilt: 0.35, out: 0.25 },       // radians; share of the size its middle is above the ground
        budget: 1                // milliseconds for it in a frame
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
