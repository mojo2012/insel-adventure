/**
 * Insel Adventure - data: the look of light and colours, see atmosphere.js and nature-models.js.
 *
 * Colours are red, green and blue as factors, 1 leaves things as they are.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.light = {
        /* The finished picture. */
        grade: {
            olive: [0.25, -0.19, 0.03],    // what excess green turns into, added for each part of it
            saturation: 0.92,              // 0 grey, 1 as lit
            shade: [0.90, 0.98, 1.13],     // tint of dark parts
            sunny: [1.06, 1.005, 0.90],    // tint of bright parts
            split: [0.02, 0.5]             // from dark to bright, brightness 0 to 1
        },
        /* Haze towards the sun: how much of its light it takes on. */
        hazeGlow: 1.0,
        /* Under a closed roof of leaves by day: so much more light comes from all around. */
        underTrees: 1.6,
        woodGlow: 0.8,                     // more of that under trees, where beams fall into the air
        /* Beams between the trunks (wood-beams.js), in metres: how far one sees them, how high the air shines,
           and from where to where it begins to, so that what is close stays clear.
           steps: points looked up on the way; aside: how much is left looking across them;
           gain: brings the picture of them into its range; colour: of the brightest, by the light of the sun. */
        beams: { reach: 55, high: 14, begins: [3, 16], steps: 16, aside: 0.30, gain: 2.5, colour: 0.62 },
        leaves: {
            below: [0.78, 0.88, 0.62],     // undersides of a crown
            above: [1.20, 1.14, 0.80],     // its top
            /* Sun through the leaves: looking towards it (the higher the power, the closer to the sun), */
            towards: { power: 3, light: [0.24, 0.20, 0.05] },
            /* on the side turned away from it, */
            turned: [0.095, 0.085, 0.022],
            /* and passed on from leaf to leaf, also where a crown shades itself. */
            passed: [0.040, 0.036, 0.014]
        }
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data.light;
    }
})(typeof window !== "undefined" ? window : globalThis);
