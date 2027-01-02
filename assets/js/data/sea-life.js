/**
 * Insel Adventure - data: how the small animals of the water and shore move, and what one finds there.
 *
 * It holds for every kind that swims in schools or scuttles. What only one kind does (how many, how large, how fast,
 * how shy) is in its class, assets/js/animals/; shells and starfish are in data/finds.js. Metres, seconds, radians.
 * [from, to] is a range. coast: 1 is the shore line, less is inland; slope: metres of rise per metre.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.seaLife = {
        /* Farther than this from the player nothing is moved. Every so many seconds the schools left behind are brought back,
           away: so far from the player, depth: into water so deep. */
        stream: { far: 95, every: 1.6, away: [10, 72], depth: [0.5, 11] },

        schools: {
            most: 150,           // fish of one kind that are drawn
            /* Where they start: water at least so deep all around them. */
            start: { around: 2.6, depth: 0.32 },
            /* One fish in its school: metres from the middle, over or under the depth they swim at; turns: radians per second. */
            fish: { radius: [0.5, 2.6], up: [-0.5, 0.25], turns: 0.22 },
            /* Water a fish needs to be seen at all, falls: no fish where the water around drops by more than that, and what it keeps: under: of the surface as a rule, top and bed: at least. */
            wet: 0.34, falls: 0.25, under: 0.38, top: 0.13, bed: 0.15,
            /* In water less deep than this the school draws together, but not below this share. */
            tight: { depth: 1.3, least: 0.3 },
            /* ahead: metres they look forward; between these depths they swim on, otherwise they look for a way, best with
               this much water; way: at least so much there; beached: less than this and they only want out, looking so far. */
            steer: { ahead: 4.5, depth: [0.7, 13], look: 5, best: 2.6, way: 0.45, headings: 12, beached: 0.55, out: 4 },
            /* Schools that stay where one can wade: like stream above, and how they look for their way, the rest as in steer. */
            shallows: { far: 42, away: [9, 34], depth: [0.6, 1.1], steer: { ahead: 2.5, depth: [0.6, 1.2], look: 3, best: 0.85, beached: 0.5 } },
            /* Radians per second. */
            turn: { calm: 1.6, beached: 3.4 },
            /* Seconds they flee: from a swimmer, from a float or arrow, when one is caught. scared: metres farther than the
               splash; hides: so many fish then stay away for so many seconds. */
            flee: { swimmer: 1.6, splash: 2.2, caught: 2 }, scared: 3, hides: { fish: 2, seconds: 50 },
            /* Deeper under the surface nobody on the shore sees them; score: what one adds to the fishing, [far, more when near]. */
            seen: { depth: 2.4, score: [0.25, 1.25] }
        },

        scuttles: {
            /* Where they come back: metres from the player, after being caught and when left behind (far); again: seconds
               until the next try when there is no place. */
            back: { away: [14, 60], again: 4 }, left: { far: 92, away: [18, 62], again: 3 },
            /* Seconds. */
            first: [0.5, 3], arrives: [0.5, 2.5], walks: [1.2, 3.4], rests: [0.6, 2.6], flees: 0.9, stuck: [0.4, 1.2],
            /* Radians: to either side when they walk on; per second while fleeing. */
            turns: 1.1, away: 2.2,
            /* Ground they walk on: at most so high, under so much water, so steep. */
            ground: { height: 2.0, depth: 3.0, slope: 0.85 },
            legs: 40             // metres up to which their legs are seen
        },

        /* What lies where. depth, height: range; around lakes the coast does not matter, lake: so far from them. */
        places: {
            lake: 30, steep: 0.42,
            water: { depth: [0.25, 7.5], coast: 0.90, rocky: 0.4 },     // steeper it is rocky ground, otherwise shallow
            beach: { height: [0.10, 1.8], coast: [0.93, 1.012] },
            rocky: { height: [-0.6, 1.3], coast: 0.93, slope: 0.9 }
        },
        finds: {
            most: 110,           // of one model that are drawn
            tries: 16,           // in every square
            /* The first ones at the start: apart: metres between them, seen: from so far; beach, water: metres from the start. */
            start: { apart: 3.2, seen: 85, beach: [5, 34], water: [5, 52], aside: 9 }
        },
        /* In deeper water one has to dive for it; metres a diver may be above or below: a find, a fish;
           net: so deep under the surface the net reaches a fish. */
        grab: { wade: 0.45, find: 2.6, fish: 1.3, net: 1 }
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
