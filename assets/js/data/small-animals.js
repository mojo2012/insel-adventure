/**
 * Insel Adventure - data: how butterflies and frogs behave.
 *
 * It holds for every kind that flutters or hops. What only one kind does (how many, how large, how fast) is in its class,
 * assets/js/animals/; meadows and ponds are in data/animals.js. Metres, seconds, radians; [from, to] is a range, rates are per second.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.smallAnimals = {
        butterflies: {
            /* Those farther than far from the player move to a meadow within near. */
            stream: { far: 300, near: 260 },
            /* The next flower: so many places are looked at; low: chance that it sits on it, heights then and otherwise. */
            flower: { tries: 7, low: 0.35, sits: 0.45, flies: [0.85, 2.25] },
            reached: 1.3, lands: 1.8,        // so near it counts as there; from so far it settles down
            rests: [1.1, 2.9], flies: [4, 9],
            wobble: { wide: 1.7, high: 0.35 },
            speed: 0.55,                     // for each metre still to go, within the range of its kind
            steers: 2.2, turns: 4.5, least: 0.35,        // rates; above the ground
            reach: 2.6,                      // no net gets higher
            startled: { speed: 2.4, up: 1.1, seconds: [3, 7] },
            released: { high: 1.3, up: 0.8, seconds: [4, 8] }
        },
        frogs: {
            /* Where they live: metres from the lilies, high above or below the water at most. */
            home: { away: [1.5, 9.5], high: 0.7, spots: 40 },
            /* How far they notice somebody: standing still and quiet, more by speed, up to fastest; alarmed so long they flee. */
            notices: { least: 0.7, still: 0.5, speed: 0.62, fastest: 6 }, alarm: 0.45,
            awake: 55,                       // metres around the player
            first: [1, 6], croaks: 0.35, rests: { croaked: [2, 6], arrived: [1.5, 7.5], hop: [0.25, 1.05], fleeing: 0.06 },
            /* Seconds a frog stays away that dived, and longer as long as somebody is so near; rests once it is back. */
            under: { stays: [7, 14], near: 4, longer: 1.5, rests: [1, 3] },
            wanders: { far: 0.2, near: 2.2, most: 9 },   // chance of a long way; metres of a short and a long one
            /* Share of a full hop: fleeing, otherwise; high: [at least, more for each metre]. */
            hop: { fleeing: 1.15, calm: [0.75, 1.0], high: [0.12, 0.22] },
            turns: 5, night: [6.5, 19.5],    // rate; hours at which it ends and begins
            deep: 0.3                        // voices lower than this are heard by day, too
        }
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
