/**
 * Insel Adventure - data: the animals of the island.
 *
 * What a kind of animal is, does and where it lives is in its class, assets/js/animals/. Here is
 * what belongs to the island: who is always there, how the map is divided, where flower meadows
 * and water lilies are. Metres, seconds, metres per second. [from, to] is a range; chance and
 * share run from 0 to 1.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.animals = {
    /* Always there: [animal, place of data/world.js or null, x across, z in front of it, how many];
           with no place, x and z are the spot itself, as on the map. */
        homes: [
            ["monkey", "temple", 14, 24, 5], ["macaw", "temple", -10, 8, 4], ["iguana", "village", 15, 12, 3], ["deer", "temple", -30, 34, 4],
            ["diplodocus", null, -1764, 1073, 2], ["shark", "ship", 26, 24, 3], ["turtle", "village", -34, 78, 2], ["manta", "ship", -46, 38, 2]
        ],

        /* One spot in every square of so many metres; which kinds fit there they say themselves. height: at least,
           slope: at most, depth of the water: at least. */
        onLand: { square: 105, height: 1.2, slope: 0.5 },
        inSea: { square: 150, depth: 3.4 },
        /* Flower meadows, where butterflies live: where these kinds of data/meadow.js grow. river, volcano: metres it keeps; score: how
           rich in flowers it has to be. */
        meadows: {
            flowers: ["daisy", "poppy", "cornflower", "buttercup", "lavender", "clover"],
            height: [2.7, 82], slope: 0.85, volcano: 380, river: 7, forest: 0.55,
            square: 110, most: 2, apart: 46, score: 0.55, radius: [20, 32]
        },

        /* Water lilies on calm fresh water; the frogs among them say the rest themselves. A pair [none, full] is where it stops to suit them;
           fresh: height from which river water is no longer salty; flow: slope of the bed; bank: metres to it. */
        /* How a four-legged animal moves what is not its legs, radians and per second:
           jaw: chewing while it eats, open at least and by so much more, beats;
           tail: sway to the side, beats eating and otherwise, rests: share of the sway
           in the quiet spells between, quiet: how often those spells come, from: above
           this the tail is fully awake; bob: up and down of the tail root, beats;
           longTail: one of many joints. sway and bob: how far each joint turns, beats,
           bobs: up and down so much more often than to the side, lag: each joint later
           than the one before, straightens: share of its bends it loses in a second, bend: most
           at one joint, soon: how fast it follows, thick: metres it keeps from a trunk, follows:
           how fast it rises over the ground, feels: at which parts of its length it looks for the ground,
           sinks: how much of a ground that falls away it follows, most: bend at most;
           longNeck: ways: bends to either side it tries to get past a trunk, thick: metres it
           keeps, stays: how much it likes the bend it has, soon: how fast it bends, deep: metres
           into a trunk at which the animal has to stop. */
        gait: {
            jaw: { open: 0.16, more: 0.14, beats: 3.2 },
            tail: { sway: 0.35, eating: 5.5, otherwise: 1.7, rests: 0.15, quiet: 0.6, from: 0.2, bob: 0.1, beats: 2.1 },
            longTail: { sway: 0.05, bob: 0.012, beats: 0.75, bobs: 1.3, lag: 0.55, straightens: 0.12, bend: 0.32, soon: 5, thick: 0.28, follows: 1.5, feels: [0.45, 0.75, 1], sinks: 0.4, most: 0.9 },
            longNeck: { ways: [0, 0.35, 0.7, 1.05], thick: 0.4, stays: 0.6, soon: 1.3, deep: 0.1 }
        },
        /* How land animals get around what stands in their way: births: tries to find room when they come,
           ways: directions they look at on each side, ahead: metres they look, goes: seconds they keep to the
           new way, turned: radians off it at which they first turn, back: seconds they step back out of a corner,
           slower: share of their walk then, nearly: metres to the water that will do when others stand in between. */
        around: { births: 24, ways: 9, ahead: 0.6, goes: 1.6, turned: 0.35, back: 1.5, slower: 0.5, nearly: 6 },
        /* Sneaking up: how far an animal notices somebody also depends on stance (data/movement.js
           noise: upright 1, crouched 0.5, lying 0.3) and on the wind carrying the scent.
           scent: share added or taken off the notice distance at full wind (1 = gale, data/weather.js)
           when it blows straight from the player to the animal, or straight the other way. */
        sneaking: { scent: 0.5 },
        ponds: {
            square: 24, fresh: 0.35, shallow: [0.25, 0.45], deep: [2.2, 1.5], flow: [0.022, 0.008], bank: [9, 4],
            leaves: [10, 35], leaf: [0.15, 0.34], pink: 0.3, flowers: 0.24
        }
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
