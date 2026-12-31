/**
 * Insel Adventure - data: climbing on rock, vines and trunks, and falling off.
 *
 * What ladders and ropes do is in their classes, assets/js/pieces/ and tree-gear.js. Metres, seconds; stamina and health
 * run from 0 to 100; grip from 0 (polished) over 0.5 (ordinary rock) to 1 (vines); rates are per second.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.climbing = {
        /* speed: metres per second up the wall; stamina: per second while moving. */
        vine: { speed: 1.30, stamina: 2.6 },
        rock: { speed: 0.65, stamina: 2.45 },
        tree: { speed: 1.05, stamina: 2.3 },
        sideways: 0.7,           // share of the speed
        slide: 2.4, sag: 0.9,    // metres per second down a trunk on purpose, and down the vines when exhausted
        hold: 0.9,               // stamina per second just for hanging there
        /* Stamina one needs to begin, and with a ladder or rope; again: above it the warning may come once more;
           spent: with so little the arms give out; over: what it costs to go over the edge. */
        begins: { rock: 12, gear: 3, again: 30, spent: 0.5, over: 2 },

        /* Chance to lose the hold for each metre of bare rock: chance, times [on polished stone, less with grip]; rain, tired: so much more in
           full rain and without strength, which begins to count at tires[0] and counts fully at tires[1]; at most. */
        slips: { chance: 0.075, grip: [1.9, 1.8], rain: 1.3, tired: 1.8, tires: [45, 5], most: 0.6 },
        pace: [0.5, 0.7],        // on bare rock: [polished, more with grip]
        effort: [1.35, 0.6],     // stamina on bare rock: [polished, less with grip]
        feels: { cracks: 0.72, good: 0.48, smooth: 0.28 },       // grip from which the wall is called so
        /* How good the holds are: best where a wall just begins, by steep less over these slopes; small, large: more or less by
           patches of moss and of polished stone; range: never less, never more; crag: more on blocky rock. */
        holds: { best: 0.62, steep: 0.34, slope: [1.55, 4.5], small: 0.20, large: 0.13, range: [0.05, 0.9], crag: 0.22 },

        /* Pushing at a wall starts the climb. push: how straight at it, 0 to 1; dwell: seconds; rise: metres of wall above; stick: of the
           joystick; pause: seconds after a climb, and after being told that one is too tired. */
        auto: { push: 0.55, dwell: 0.22, rise: 3.2, stick: 0.35, pause: 1.1, tired: 2 },
        slopes: { wall: 1.55, edge: 1.0 },       // what can no longer be walked up; what is level again at the top and the bottom

        /* Falling off, height in metres: none below from; health: always, and for each metre; at most; water: share of the height that counts there. */
        fall: { from: 1.2, always: 6, metre: 3.2, most: 95, water: 0.35, deep: 1.2 },
        /* Tumbling down a face: faster by so much per second, times the slope up to steep; caught by a gully after so many seconds without going down so many
           metres; calm: ends after so many seconds on ground gentler than level. */
        tumble: { starts: 1.2, faster: 6, steep: 1.5, fastest: 7, bounce: 1.4, turns: 2.2, caught: { metres: 0.3, seconds: 0.7 }, calm: { slope: 0.85, seconds: 0.25 } },

        /* Limbs in the way up a trunk; one goes around them. The body, in metres: bark: so far off the trunk the chest begins, deep: so far off
           reaches the back, wide: to either side, high. twig: thinner edges only brush past. ahead: metres it looks ahead; swerve: radians
           around for each metre; turning: what a radian counts against a metre of limb in the body; waits: with more to turn one does that first. */
        limbs: { bark: 0.14, deep: 0.62, wide: 0.21, high: 1.7, twig: 0.02, ahead: 0.5, swerve: 3, turning: 0.15, waits: 0.35 },

        /* Pulling oneself over an edge: metres of the edge above the feet, how far off it may be, body to edge while hanging, height of
           the edge when the arms are stretched downwards; tires: once. */
        ledge: { rise: [0.6, 1.9], reach: 1.15, stand: 0.44, support: 0.95, tires: 5,
            /* Seconds: grab; lift, more for each metre; over the edge; stand up. */
            time: { grab: 0.20, lift: 0.30, metre: 0.38, over: 0.42, stand: 0.42 } }
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
