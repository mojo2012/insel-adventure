/**
 * Insel Adventure - data: what the bare ground of the volcano looks like, see volcano-ground.js.
 *
 * Distances are in radii of the volcano: 0 the middle of the crater, 1 its foot.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.volcanoGround = {
        colors: {
            cinder: 0x2e2a27,    // loose lava gravel, most of the ground
            basalt: 0x38342f,    // solid rock where it is steep
            rust: 0x492f23,      // slag burnt red
            ash: 0x57514a,       // drifts of fine ash
            sulfur: 0x8f7d38     // crusts around the crater
        },
        /* [all of it, nothing any more]: how far the volcanic ground and the sulfur reach. */
        reach: [0.52, 0.66],
        sulfur: [0.20, 0.31],
        /* How much of the ground the slag and the ash cover, 0 to 1. */
        rust: 0.5,
        ash: 0.32,
        /* Rills running down from the crater: how many side by side all around, how deep. */
        rills: { count: 150, depth: 0.5 },
        /* Light of the crags up there, 1 as elsewhere. */
        crags: 0.45,
        /* Relief of the loose stones in the light. */
        relief: 1.0
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data.volcanoGround;
    }
})(typeof window !== "undefined" ? window : globalThis);
