/**
 * Insel Adventure - data: trenches and dams dug with the shovel, and how water runs in them.
 *
 * Metres and seconds. A stroke works fully around its middle and less and less towards its edge: full is the share of
 * its radius up to which it does. Depths and heights are kept in whole centimetres and never above 2.5 metres.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.trenches = {
        /* most: squares of the ground that may be dug up on the whole island. */
        most: 300,
        /* One stroke: how deep, its radius; deepest; above the sea: every hole below that would be part of it;
           least: where less than that could be dug out above it, one does not begin. */
        dig: { bite: 0.75, radius: 1.3, full: 0.35, deepest: 1.8, aboveSea: 0.05, least: 0.1 },
        /* A dam: highest, radius of a stroke; bite: times that of digging; broad: times, so its top gets broad. away: taking it away. */
        dam: { highest: 2.5, radius: 1.9, bite: 1.2, full: 0.5, broad: 1.6, away: { full: 0.6, rest: 0.05 } },
        /* The wall beside a trench. aside: metres from the middle of a stroke; laid, taken: by one stroke; reach: from how far away it
           goes back in, near earth first (nearer: what a whole reach counts in metres of height); takes: radius of that, times; rest:
           lower than this it is gone; into: a trench so deep swallows what falls in. */
        wall: { aside: 2.2, radius: 1.05, full: 0.15, laid: 0.24, highest: 0.42, taken: 0.4, reach: 3.6, nearer: 0.2, takes: 1.2, rest: { dug: 0.03, taken: 0.05 }, into: 0.02 },
        /* Filling in: radius, times that of digging; everything gives way fully up to "full". */
        fill: { radius: 1.2, full: 0.5, rest: 0.05 },
        /* Pits and a trench, in metres. joins: a stroke so near takes a pit into the trench; fills: so near earth falls into it; planted: so far
           from something planted nothing is heaped up; around: of its middle the ground has to be untouched, moved: up to so much; grass: comes back. */
        pits: { joins: 2.4, fills: 2, planted: 3.1, around: 1, moved: 0.05, grass: 2 },
        /* What counts as a trench, as a wall and as water for whoever asks whether one is near; a heap; a dam that holds a river back. */
        counts: { trench: 0.04, wall: 0.15, water: 0.1, heap: 0.05, dam: 0.1 },
        /* Water runs where it is higher than the ground by film, ends below the bank by freeboard and rises so many metres per second; a
           neighbour gives some once it is itself so full. rim: small points around that count as bank, deep: dug so far they are none. */
        water: { film: 0.02, freeboard: 0.06, rises: 0.5, passesOn: 0.25, rim: 4, deep: 0.1 },
        /* The bed a river has washed out: deepest; owns: from this depth on the water is the river's, loose: up to this all loose earth is gone. */
        bed: { deepest: 2.5, owns: 0.05, loose: 0.3 },
        /* A river let out through a trench (river-courses.js). It is as wide as the trench at its narrowest: what is dug at least half as
           deep as the middle (opens) counts, width: least and most. Width times depth of that opening in square metres is the amount of water;
           everything else follows from it, as [with none, more for every square metre, most]:
           reach: so far it runs over land nobody dug before the ground has swallowed it; climbs: so high a rim it fills a hollow to;
           deep: its water in the trench; sheet: the same on land nobody dug, which stays as it is, grass and trees too;
           pools: where that rises again the water spreads so far to both sides. A river dammed up below the trench goes all that way: whole.
           sinks: share of its opening in that of the river, from which on the old river gets lower, in such steps, and most.
           edge: it looks for its banks up to so many times half its width, and metres beside that; inside: the same in a trench, whose own
           banks are there. draws: a trench so many metres outside stands no higher than it. seeps: over the last share of its way it gets that narrow. */
        stream: {
            opens: 0.5, width: [0.7, 9], reach: [0, 20, 320], climbs: [0.1, 0.25, 1.5], deep: [0.18, 0.12, 0.85], sheet: [0.1, 0.03, 0.25], pools: 14, whole: 8,
            sinks: { from: 0.1, most: 0.7, metres: 0.38 }, edge: 1.25, beside: 1.2, inside: 4, draws: 5, seeps: { last: 0.4, narrow: 0.35 },
            /* Metres per second of the first water, and more for every metre it has run; it fills the trench in such pieces. */
            runs: 5, faster: 0.03, piece: 6
        },

        /* Looks. gives: seconds until the ground has given way to a stroke; steps: the water moves on so often, and never more at once. Colours
           are linear. dug: depth from which on, and in full, the ground looks dug up. */
        gives: 0.35, steps: { every: 0.08, most: 0.25 },
        earth: { fresh: [0.098, 0.068, 0.041], dry: [0.150, 0.105, 0.064], dug: [0.02, 0.22] },
        /* Sand and gravel stay what they are, only damp: colour and brightness become these shares of themselves, on a dam, just below the ground and deeper
           down; dark: depth at which only little light gets there. meadow, mud: shares at which ground counts as sand, none and fully, or as mud. */
        sand: {
            color: [1, 0.965, 0.92], dam: 0.92, damp: 0.8, wet: { depth: [0.15, 0.45], less: 0.2 }, dark: { depth: [0, 1.2], less: 0.4 },
            meadow: [0.55, 0.35], mud: [0.2, 0.4]
        },
        /* The water in a trench lies that much below that of the river, which fades out in so shallow water;
           rim: where a river is no deeper than that in a trench, it only ends there, and slopes down to it over so many small points. */
        surface: { below: 0.004, shallow: 0.1, rim: 0.16, slopes: 4 }
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
