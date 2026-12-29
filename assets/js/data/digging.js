/**
 * Insel Adventure - data: pits, groundwater, clay, and stone from boulders and rock faces.
 *
 * What a site is like: height above the sea, metres to fresh water and to the sea; moist:
 * -1 dry to 1 wet; slope: metres of rise per metre. A pair [none, full] runs from where it
 * does not count to where it counts in full. Chances run from 0 to 1.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    var data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.digging = {
    /* deepest: stages; room: metres it needs with its heap of soil; fill: stamina for filling in, and more per stage. */
        pit: { deepest: 3, room: 1.15, fill: { stamina: 4, perStage: 1 } },
        /* A hole with groundwater. sips it holds, hours until one has seeped in. */
        seep: { holds: 3, sipHours: 3 },
        /* Of water when a pit is dug deeper: always so much, more or less by the site, deeper: per stage after the first.
           salt: so near the sea and so low it is brackish. */
        groundwater: {
            always: 0.08, moist: 0.18, fresh: { metres: [140, 0], more: 0.42 }, low: { height: [40, 4], more: 0.18 },
            high: { height: [40, 100], less: 0.15 }, steep: { slope: [0, 0.65], less: 0.25 }, deeper: 0.12, chance: [0.03, 0.92],
            salt: { shore: 30, height: 3 }
        },
        /* Best in moist, low, flat ground near a river or lake. away: share of moist that counts far from fresh water; steep,
           beach: share left there; deeper: times this in a deepened pit; second: less this is the chance of a second lump. */
        clay: {
            moist: [-0.25, 0.55], fresh: [190, 12], low: [85, 14], flat: [0.8, 0.25], inland: [6, 55],
            always: 0.02, wet: 0.52, away: 0.35, nearLow: 0.16, lowland: 0.04, steep: 0.25, beach: 0.18, deeper: 1.18, chance: [0.01, 0.82], second: 0.38
        },

        /* blows: times the square of the size; stones: of one blow; left: size of the last bit. */
        boulder: { blows: 1.7, range: [6, 20], stones: [1, 3], left: 0.55 },
        /* What counts as a rock face: slope, metres it rises, facing: how squarely one stands before it, up to 1. */
        rockFace: { slope: 1.15, rise: 2.2, facing: 0.45 },
        /* A worked spot: blows so near count for the same one; after so many it is worn out, one is forgotten after so many
           hours. worn: chance of a stone there, and share of the rare finds. most: spots that are remembered. */
        mining: { near: 2.4, blows: 6, backHours: 24, worn: { stone: 0.6, rare: 0.25 }, most: 120 }
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
