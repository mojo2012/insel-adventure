/**
 * Insel Adventure - data: fishing with rod and trap, worms for bait and diving for finds.
 *
 * Where the fish are is in data/animals.js, shells and starfish are in data/finds.js.
 * Metres, seconds, hours of the game. [from, to] is a range; a chance runs from 0 to 1.
 * score: how many fish are seen, near ones count more; a school makes 3 to 6.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.fishing = {
    /* Fish within so many metres of the float or trap count. */
        seen: 6.5,
        rod: {
            /* How far it flies is with the rod, assets/js/tools/rod.js. ahead: the prompt names water from so near to so far;
               depth: at least; bank: highest stand over the water; leave: walking so far away reels in; joins: seconds until
               the float, coming from the tip of the rod, is on the path of the white dots. */
            cast: { ahead: [4, 16], depth: 0.55, bank: 7.5, leave: 4.5, joins: 0.3 },
            /* Seconds until a fish may bite: after the cast, after a try in vain, after a missed bite. */
            wait: { first: [2.6, 5.0], again: [2.8, 5.4], missed: [3, 5.5] },
            /* Seconds to reel in. */
            bite: 1.7,
            /* Of a bite at each try: with no fish in sight and with very many; score: how fast it grows with those seen. */
            chance: { none: 0.12, most: 0.80, score: 2.6 }
        },
        /* Dug up on meadows. slope: metres of rise per metre; forest: at most so dense; shore: metres from the sea; moist: from
           -1 dry to 1 wet, over this range the chance rises; found: [worms, up to this roll]. */
        worms: { height: [1.2, 70], slope: 0.45, forest: 0.35, shore: 8, moist: [-0.4, 0.8], chance: [0.38, 0.60], found: [[1, 0.5], [2, 0.85], [3, 1]] },
        /* most: catch it holds; lasts: times it is emptied or days in the water; perHour: catch; seen: times this without
           fish in sight and with very many; crab: chance of one instead of a fish, only in the sea. */
        trap: { depth: [0.25, 1.7], most: 4, lasts: 6, repair: { reed: 2, branch: 1 }, perHour: { sea: 0.42, fresh: 0.30 }, seen: { none: 0.75, most: 1.30, score: 2.6 }, crab: 0.25 },
        /* breath: seconds; every: seconds between two searches; reach: something seen so near is grabbed; chance: with
           nothing in sight, with one thing, more for each further one. */
        dive: { breath: 30, every: 1.1, stamina: 1.2, reach: 3.1, chance: { blind: 0.14, seen: 0.84, more: 0.04, most: 0.95 } }
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
