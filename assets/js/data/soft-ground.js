/**
 * Insel Adventure - data: how mud, morass and bog hold the feet.
 *
 * Where they lie is painted in assets/islands/<island>/wet.png and soil.png, what grows there is in data/meadow.js.
 * Metres, seconds; pace: share of the walking speed; effort: more stamina per second while walking; rates are per second.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.softGround = {
        /* In the order of the pictures. sink: how deep after standing for a while; rain: so much deeper in full rain. The names are in lang/. */
        kinds: [
            { id: "mud", name: "softGround.mud", sink: 0.16, pace: 0.70, effort: 0.3, rain: 0.6 },
            { id: "mire", name: "softGround.mire", sink: 0.45, pace: 0.45, effort: 0.8, rain: 0 },
            { id: "bog", name: "softGround.bog", sink: 0.65, pace: 0.34, effort: 1.0, rain: 0 },
            { id: "gravel", name: "softGround.gravel", sink: 0, pace: 1, effort: 0, rain: 0 }
        ],
        counts: 0.35,            // share of a spot from which it is called so
        border: [0.15, 0.65],    // share at which it begins to give way and does so fully
        /* Share of the depth while walking on; crouched so much less, lying twice that. */
        sinks: { walking: 0.62, crouched: 0.35 },
        /* down: metres per second at least, faster by so much for each metre still to go; up: out again. */
        rate: { down: 0.10, more: 0.9, up: 0.9 },
        deepest: 0.65, held: 0.25,           // metres; share of the pace that being in so deep takes
        slowest: 0.25,           // the pace never falls lower
        /* At or below this pace the feet are stuck and there is no jump; above sprints one can run. Pure bog walks
           at about 0.29 (0.26 standing still), pure morass at 0.40. */
        stuck: 0.30, sprints: 0.85
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
