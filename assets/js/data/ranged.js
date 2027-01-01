/**
 * Insel Adventure - data: aiming whatever flies, see ranged.js. How it is drawn is in hunting.js, how
 * each one flies with the tools, assets/js/tools/.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.ranged = {
        /* Radians the shot can be lowered and raised. */
        tilt: [-0.6, 1.0],
        /* Radians per second with the arrow keys. */
        keys: { turn: 1.6, tilt: 0.9 },
        /* Colours of the ring where it lands: as it should, or to no avail. */
        ring: { good: 0xffffff, bad: 0xff6a55, inner: 0.16, outer: 0.23, dot: 0.05, sides: 28, opacity: 0.95, pulse: 0.12, beats: 6, grows: 0.055, most: 3.2 },
        /* The white dots, in metres: most of them, how large, free: so far from the figure there are none yet; on their picture, in
           pixels: its width, the dark rim and the white disc. */
        dots: { most: 160, size: 0.30, free: 1.1, picture: { width: 64, rim: 26, disc: 19 } },
        /* A long hold sways sideways and up, once in so many seconds by 2 pi; up: so much of it. */
        sway: { side: 0.64, rise: 0.53, up: 0.7 },
        /* Where the flight begins: below the eyes, and ahead of them. */
        starts: { below: 0.07, ahead: 0.45 },
        /* What stops it. Trunks: radius at least and if unknown, height if unknown and at most, the share of it that is trunk; near: so far around
           is looked for them. Rocks: share of their size in breadth and height. ground: metres over it. */
        stops: { trunk: { least: 0.20, radius: 0.3, height: 8, most: 14, share: 0.8, near: 1.2 }, rock: { wide: 0.92, high: 1.15 }, ground: 0.05 },
        /* Sounds [seconds, pitch, loudness]; letting go is higher than drawing, whose pitch is with the tool. */
        sounds: { draw: [0.10, 0.05], lower: [0.08, 900, 0.04], loose: [0.12, 300, 0.14] }
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
