/**
 * Insel Adventure - data: the camera behind the figure, over the shoulder and through its eyes.
 *
 * How far away it is and how fast it turns is chosen in the settings. Metres, seconds, radians; heights are above the feet,
 * rates per second. near: how close to the lens the picture begins; nearer things are cut open.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.camera = {
        /* turns: height it turns around; looks: height it looks at, when diving; comes: metres per second back out after a wall let go. */
        behind: { turns: 1.7, looks: 1.55, diving: 1.15, comes: 7 },
        most: { hut: 4.2, diving: 8.5, cave: 5.2 },              // never farther away there
        /* Lower while crouched and lying (upright, crouched, lying) and by this share of how deep the feet are in. */
        lower: { stance: [0, 0.42, 1.05], sunk: 0.6 },
        near: { outside: 0.5, inside: 0.12, slope: 0.2, close: 4 },  // slope: with the camera closer than close
        /* Above the ground: at least, beside a wall, when diving; above and below the surface of water; at most so steeply up over a hill. */
        above: { ground: 0.7, wall: 0.4, seabed: 0.45, water: 0.3, under: 0.35, hill: 1.3 },
        hides: 0.75,             // closer than this the figure is not drawn

        /* Aiming: back, to the right, high; ahead: point it looks at, looks: its height, more or less by aiming up or down;
           nearest: beside a wall; ground: at least above it; seconds in and out. */
        aiming: { back: 3.4, right: 2.9, high: 2.15, ahead: 8, looks: 1.30, tilt: 3.0, nearest: 0.7, ground: 0.55, in: 0.38, out: 0.30 },

        /* The own eyes, chosen by themselves where there is no room: squeezed: with less room for the camera than this, roomy: until there is this much
           again; roof: lower than this. */
        eyes: {
            squeezed: 2.6, roomy: 3.4, roof: 4.5,
            wait: { in: 0.12, out: 0.5 }, change: 0.3,           // seconds before and during the change
            inside: 0.4,                                         // share of the change from which the own head and back are left out
            pitch: 0.08, near: 0.08,
            /* ahead of the middle of the head: at least; as a rule, more when looking down past the chest. */
            ahead: { least: 0.19, level: 0.07, down: 0.17 },
            sitting: 1.0,                                        // height
            /* How quickly they follow the head up and down: walking, freely when climbing, lying and swimming. To the sides, where the
               steps would else pump the picture: aside, only by this share; own: lying and in the water, wholly; from so far at most. */
            follows: { walking: 9, freely: 14, aside: 1.5, own: 3, share: 0.15, most: 0.9 },
            stride: { rate: 9, high: 0.02 }                      // how they go up and down with the steps
        },
        /* Looking around with mouse or finger. turn, tilt: radians for one count to the side, up or down. The view follows softly
           (smooth-look.js): calm: seconds it takes when little is left to follow, quick: when it is many counts; under rest counts it is there. */
        mouse: { turn: 0.0052, tilt: 0.0042, calm: 0.05, quick: 0.012, many: 24, rest: 0.05,
            /* Slower than below (counts per second) one count turns only this share, faster than above all of it; over: seconds the pace is taken from. */
            fine: { share: 0.2, below: 80, above: 500, over: 0.08 } },
        /* With the gamepad it turns along (chase-camera.js). curve: turned per second for each radian the stick points aside; about: pulled back so far
           (radians from straight ahead) the figure turns about, until the stick is less than sideways again; hand: seconds
           the camera stays as the right stick put it, before it turns along again; rate, most: how quickly the camera
           comes behind the figure, and radians per second at most; there: near enough. */
        chase: { curve: 1.1, about: 2.6, sideways: 2.0, hand: 3, rate: 6, most: 5, there: 0.01 },
        menu: 0.12               // radians per second around the figure behind the menu
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
