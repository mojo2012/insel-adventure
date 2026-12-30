/**
 * Insel Adventure - data: how lava looks and how fast it creeps, see lava-look.js.
 *
 * Distances are in metres, times in seconds. Heat runs from 0 (cold crust) to 1.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.lavaLook = {
        crust: 0x23211f,             // cooled skin in daylight
        /* Light of the hottest lava, red, green and blue: over 1 shines. */
        hot: [2.6, 0.80, 0.08],
        /* How far the cracks open: where it is cold, where it is hottest. */
        open: [0.015, 0.40],
        relief: 1.5,                 // of the folds in the light
        roughness: [0.42, 0.95],     // glassy backs of the folds, dull furrows
        /* tile: metres the pattern covers, across and along; drift: metres a second all of
           it moves along; rush: how much faster its hot middle goes; beat: seconds after
           which the pattern starts again from where it was, unseen under another one. */
        lake: { tile: [15, 15], drift: 0, rush: 0.16, beat: 26 },
        stream: { tile: [8.5, 12], drift: 0.22, rush: 0.30, beat: 9 },
        pool: { tile: [7, 7], drift: 0, rush: 0.07, beat: 24 },
        fall: { tile: [4, 9], drift: 0.9, rush: 0.25, beat: 5 }
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data.lavaLook;
    }
})(typeof window !== "undefined" ? window : globalThis);
