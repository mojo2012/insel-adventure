/**
 * Insel Adventure - data: how trees fall and lie, storms that bring them down, and cutting them up.
 *
 * Blows, wood and how long a tree takes to grow again are in data/forestry.js. Metres and seconds; share: of something
 * from 0 to 1. A pair [from, to] is a range. chips: color, how many fly, how far apart (spread) and how high (up);
 * high: metres above the ground. seen: metres up to which it is drawn, slow: on a computer without a graphics card.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.felling = {
        /* A tree falls away from whoever fells it, but turns aside where fewer trees stand. reach: share of its height that has to be free,
           wide: metres to either side; turns: tried in this order, in radians; turned: what turning by 1 is worth in trees in the way. */
        aim: { reach: 0.8, wide: 1.3, turns: [0, 0.25, -0.25, 0.5, -0.5, 0.75, -0.75, 1, -1], turned: 0.4 },
        /* The stump, as a share of the height of the tree, but never lower or higher in metres; heights are rounded to steps in the
           whole trunk. blocks: from this height on one bumps into it. */
        stump: { share: 0.075, height: [0.12, 1.3], steps: 200, least: 0.005, blocks: 0.3 },
        /* The trunk tips over ever faster (power), slips off the stump from this share on and hops a little. rebound: how far it
           springs back in radians, how quickly that fades, how often it does, and when it lies still. */
        fall: {
            seconds: { always: 1.1, perMetre: 0.09, limits: [1.3, 5] }, power: 2.4, slips: 0.62, hop: 0.12,
            rebound: { angle: 0.03, fades: 5, beats: 9, still: 1.4 }, sound: [0.45, 170, 0.6]
        },
        /* aside, up: how far the cut end lies beside the stump and above the ground, times its radius; over: the same along the trunk,
           measured at so many places; steepest: radians. Its crown holds the tip up: a palm in metres, others times the crown. */
        lies: { aside: 1.9, up: 0.92, over: 0.9, places: 16, steepest: 1.1, thickAt: 0.45, crown: { palm: 0.35, other: 0.22 } },
        /* What one bumps into: trunks thicker than this radius, up to that share of their length; the crown as long as more than
           "left" of the trunk is there, larger than "from" metres, never larger than most, times "times". */
        blocks: { trunk: 0.13, length: 0.9, crown: { left: 0.8, from: 0.8, most: 30, times: 0.75 } },
        /* Lightning chars bark and wood: brightness that is left. */
        charred: { bark: 0.34, wood: 0.42 },
        /* Seconds until fruit is back on a felled tree. */
        fruitBack: 3600,

        /* pause: seconds until the storm tries to bring down the next tree; from: how strong storm and wind must be; reach: around the
           player; tries: trees it looks at; aside: radians to either side of the wind, both together; struck: share of the trees
           that lightning brings down. A tree has to be higher than height; clear: that much longer than itself nothing may
           stand in its way, neither the player nor a building, with so many metres around them. blows: of the axe to cut it up;
           first: seconds before the first one; heard, told: metres up to which one hears it and is told. */
        storm: {
            pause: [18, 73], first: 20, from: { storm: 0.6, wind: 0.7 }, reach: 130, tries: 12, aside: 1.3, struck: 0.4, height: 4,
            clear: 1.1, around: { player: 4, building: 3 }, blows: 3, heard: 90, told: 70
        },

        /* Cutting up a lying trunk and smashing a rock: reach, stamina it needs at least, stamina that smashing takes. A rock counts as
           a bit smaller than it is, times this; below: so far under the ground those above are out of reach. */
        cutting: { reach: 1.7, needs: 4 },
        smashing: { needs: 4, tires: 2.2, size: 0.92, stands: 0.9, below: 2.5 },
        /* Milliseconds until the message about a rare find makes way for the next one. */
        nextMessage: 2600,

        /* Old trunks: wood of one metre, for the number of pieces; crown and leaves of a withered one; hours since when its leaves lie there. They lie higher
           than this above the sea, off trails; palms: only where one grows this near; tree: room for one without a size of its own, thing: for anything to pick up. */
        old: { woodPerMetre: 1.6, crown: 2.4, leaf: 2.8, hours: 30, height: 1.2, sites: 2, trail: 3.5, palms: 14, tree: 0.3, thing: 0.5 },
        /* Where bark was taken: radians between two strips, height, radius at least; it stands out a little, times and metres. */
        bare: { apart: 0.95, high: 1.28, radius: 0.12, out: { times: 1.18, more: 0.015 } },

        seen: {
            litter: { normal: 110, slow: 60 }, old: { normal: 190, slow: 90 }, felled: { normal: 260, slow: 120 }, bare: { normal: 220, slow: 90 }
        },

        /* along: where on the trunk or the tree, as a share of its length. */
        chips: {
            felled: { color: 0x8a6544, count: 26, spread: 4.5, up: 3.5, high: 1.2 },
            leaves: { color: 0x5da24e, count: 20, spread: 5, up: 1.5, along: 0.5 },
            tip: { color: 0x5d8a3e, count: 26, spread: 4.5, up: 2.6, high: 0.8, along: 0.6 },
            slips: { color: 0x8a6544, count: 10, spread: 2.2, up: 1.6 },
            blown: { color: 0x8a6544, count: 22, spread: 4.5, up: 3.5, high: 1 },
            sparks: { color: 0xffc46a, count: 26, spread: 6, up: 3, along: 0.6 },
            /* When the crown comes off, at two places. */
            crown: { color: 0x5d8a3e, count: 16, spread: 3, up: 2.2, high: 0.7, along: [0.7, 0.95], from: 0.5 },
            cut: { color: 0xb08a64, count: 14, spread: 2.4, up: 2.2, high: 0.5 },
            /* Their colour belongs to the rock. */
            rock: { count: 16, spread: 3.6, up: 3, high: 1.25 }
        }
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
