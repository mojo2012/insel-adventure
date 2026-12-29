/**
 * Insel Adventure - data: flowers, ferns, water plants and what else covers the ground.
 *
 * One line is one kind around the player; the shape is in assets/models/plants. The same
 * kind may be there twice. The order counts: it decides where each plant stands.
 *
 * kind: file; count: how many are strewn within radius metres of the player, those in
 *   unfit places are left out; tall: metres of the shape and wind: how far it bends;
 *   size: from, to, times the shape.
 * height: from, to, metres above the sea; the upper end moves along with the height of
 *   the mountains (GameConfig). moist: from, to, -1 dry to 1 wet; -9 and 9 are no limit.
 * patch: [scale, threshold, offset] of the noise that makes patches: small scale, large
 *   patches; high threshold, few of them; the offset keeps kinds apart.
 * slope: steepest ground, metres of rise on 1.2; river: metres it keeps from the middle of
 *   a river; forest: how dense the wood has to be, 0 to 1; tinted: takes colour from wet
 *   and dry ground.
 * sea, pond: grows under salt or fresh water from so deep to so deep; never sticks out.
 * soft: how densely it stands on mud, mire and bog (soft-ground.js), 0 to 1.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.meadow = [
        { kind: "straw", count: 920, radius: 70, tall: 1.15, wind: 0.13, size: [0.8, 1.3], height: [2.6, 72], moist: [-9, 0.05], patch: [0.02, 0.05, 11.7], slope: 0.9, river: 7, tinted: true },
        { kind: "daisy", count: 560, radius: 64, tall: 0.62, wind: 0.05, size: [0.85, 1.42], height: [2.7, 80], moist: [-0.55, 9], patch: [0.021, 0.12, 21.3], slope: 0.85, river: 7 },
        { kind: "poppy", count: 420, radius: 64, tall: 0.66, wind: 0.05, size: [0.85, 1.42], height: [2.7, 64], moist: [-0.75, 0.45], patch: [0.02, 0.18, 31.9], slope: 0.85, river: 7 },
        { kind: "cornflower", count: 460, radius: 64, tall: 0.62, wind: 0.05, size: [0.85, 1.42], height: [2.7, 76], moist: [-0.5, 0.6], patch: [0.02, 0.16, 41.2], slope: 0.85, river: 7 },
        { kind: "buttercup", count: 620, radius: 64, tall: 0.55, wind: 0.05, size: [0.85, 1.42], height: [2.7, 108], moist: [-0.15, 9], patch: [0.021, 0.05, 51.6], slope: 0.85, river: 5 },
        { kind: "lavender", count: 300, radius: 64, tall: 0.72, wind: 0.06, size: [0.85, 1.42], height: [3, 70], moist: [-0.9, 0.1], patch: [0.02, 0.22, 61.4], slope: 0.85, river: 8 },
        { kind: "clover", count: 900, radius: 42, tall: 0.42, wind: 0.03, size: [0.8, 1.3], height: [2.6, 78], moist: [-0.2, 9], patch: [0.022, -0.05, 71.8], slope: 0.9, river: 6 },
        { kind: "fern", count: 420, radius: 66, tall: 0.85, wind: 0.07, size: [0.8, 1.35], height: [2.6, 82], moist: [0.05, 9], patch: [0.02, 0.0, 81.5], slope: 1.0, river: 3.5 },
        /* On the floor of the forest. */
        { kind: "fern", count: 620, radius: 52, tall: 0.85, wind: 0.05, size: [1.15, 2.0], height: [3, 100], moist: [-0.35, 9], patch: [0.035, -0.15, 87.7], slope: 1.0, river: 3.5, forest: 0.3 },
        { kind: "broadleaf", count: 1500, radius: 46, tall: 0.7, wind: 0.05, size: [0.9, 1.9], height: [3, 92], moist: [-0.45, 9], patch: [0.041, -0.22, 133.1], slope: 1.0, river: 3.5, forest: 0.22 },
        { kind: "sapling", count: 420, radius: 56, tall: 1.4, wind: 0.05, size: [0.6, 1.5], height: [3, 100], moist: [-0.6, 9], patch: [0.05, -0.2, 151.9], slope: 0.9, river: 5, forest: 0.25 },
        /* Under water. */
        { kind: "seagrass", count: 2600, radius: 40, tall: 1, wind: 0.16, size: [0.5, 1.1], sea: [0.7, 9], patch: [0.045, 0.0, 171.3], slope: 1.0 },
        { kind: "kelp", count: 360, radius: 46, tall: 1, wind: 0.10, size: [1.6, 4.2], sea: [2.2, 16], patch: [0.03, 0.12, 191.7], slope: 1.6 },
        { kind: "pondweed", count: 700, radius: 38, tall: 1, wind: 0.10, size: [0.5, 1.5], pond: [0.5, 8], patch: [0.05, -0.12, 211.9], slope: 1.0 },
        /* Wood on the floor of the forest, and once more the meadow. Mushrooms are gathered, see forage.js. */
        { kind: "twigs", count: 520, radius: 54, tall: 0.3, wind: 0, size: [1.3, 2.4], height: [3, 108], patch: [0.03, -0.4, 97.1], slope: 0.7, river: 5, forest: 0.25 },
        { kind: "dandelion", count: 840, radius: 52, tall: 0.3, wind: 0.03, size: [0.9, 1.4], height: [2.7, 90], moist: [-0.4, 9], patch: [0.024, 0.02, 233.7], slope: 0.8, river: 6 },
        /* On mud, morass and bog. */
        { kind: "rush", count: 620, radius: 46, tall: 0.9, wind: 0.05, size: [0.7, 1.35], soft: { mud: 0.45, mire: 0.75, bog: 0.35 }, slope: 0.6 },
        { kind: "marigold", count: 380, radius: 42, tall: 0.4, wind: 0.02, size: [0.8, 1.4], soft: { mud: 0.55, mire: 0.5 }, slope: 0.6 },
        { kind: "butterbur", count: 260, radius: 44, tall: 0.8, wind: 0.03, size: [0.8, 1.5], soft: { mud: 0.18, mire: 0.7 }, slope: 0.6 },
        { kind: "horsetail", count: 420, radius: 42, tall: 0.8, wind: 0.03, size: [0.7, 1.3], soft: { mud: 0.12, mire: 0.8 }, slope: 0.6 },
        { kind: "cottongrass", count: 620, radius: 52, tall: 0.7, wind: 0.07, size: [0.8, 1.35], soft: { bog: 0.8 }, slope: 0.6 },
        { kind: "heather", count: 420, radius: 48, tall: 0.5, wind: 0.02, size: [0.8, 1.6], soft: { bog: 0.6 }, slope: 0.6 },
        { kind: "peatmoss", count: 460, radius: 36, tall: 0.3, wind: 0, size: [0.7, 1.7], soft: { bog: 0.95, mire: 0.15 }, slope: 0.6 }
    ];

    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
