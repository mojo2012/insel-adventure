/** Insel Adventure - the wild horse. Herds graze on open meadows by the rivers.
 *
 * They are only there to be met: very shy, they gallop away long before anyone reaches them.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Animals) {
        require("../animal.js");
    }
    if (typeof require === "function") {
        require("../abilities/roams.js"); require("../abilities/walks.js"); require("../abilities/swims.js"); require("../abilities/circles.js");
    }
    const { Coats, Drinks, Family, Hooves, LivesOnMeadows, MovesOn, Noted, Roams, ShiesAway, SolidBody, Voice, Walks } = InselAdventure.AnimalAbilities;

    class Horse extends InselAdventure.Animal {
        static id = "horse";
        static model = "animals/horse";
        static middle = 1.25;
        static abilities = [
            new Family({ count: [3, 7], leader: 1.05, sizes: [0.93, 1.03], foal: 0.64 }),
            new LivesOnMeadows({
                mark: "h", seed: 13, first: true, chance: 0.85, near: 150,
                height: [2.5, 65], slope: 0.30, forest: 0.24, shore: 28, river: [10, 90], moist: -0.45
            }),
            new Coats({ coats: [
                { name: "bay", share: 0.28 }, { name: "chestnut", share: 0.24 }, { name: "black", share: 0.14 }, { name: "grey", share: 0.12 },
                { name: "pinto", share: 0.09 }, { name: "palomino", share: 0.06 }, { name: "buckskin", share: 0.04 }, { name: "white", share: 0.03 }
            ] }),
            new Walks({ walk: 1.95, trot: 2.7, run: 5.4, lift: 0.17, bob: 0.028, graze: [1.55, -0.42], alert: -0.14 }),
            new Drinks({ trot: 3.9 }),
            new MovesOn({ reach: 22 }),
            new SolidBody({ parts: [{ z: [-0.7, 0.6], r: 0.28, up: [0, 1.7] }, { z: [0.7, 1.4], r: 0.16, up: [1.3, 2.1] }] }),
            new Roams({ walk: 1.6, run: 11.5, notice: 40, flee: 25, fleeTime: 4.5, roam: 27, turn: 2.1, radius: 0.55, slope: 0.55 }),
            new Voice({
                /* A soft blow through the nostrils now and then, a whinny when the herd bolts. */
                call: [{ shape: "noise", hz: 700, seconds: 0.28, loud: 0.16 }, { shape: "triangle", hz: 140, to: 90, seconds: 0.2, loud: 0.05 }],
                alarm: /** @type {any[]} */ ([0, 0.09, 0.18, 0.27, 0.36, 0.46].map(function (at, i) {
                    return { at, shape: "sawtooth", hz: 980 - i * 85, to: 820 - i * 85, seconds: 0.11, loud: 0.055 };
                }))
                    .concat([{ at: 0, shape: "noise", hz: 900, seconds: 0.3, loud: 0.10 }])
            }),
            new Hooves({ running: 55, walking: 20, step: [{ shape: "noise", hz: 320, seconds: 0.07, loud: 0.30 }, { shape: "sine", hz: 72, to: 48, seconds: 0.07, loud: 0.16 }] }),
            new Noted({ milestone: "horses", within: 65 }),
            new ShiesAway({ reach: 30 })
        ];
    }
    InselAdventure.Animals.add(Horse);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Horse;
    }
})(typeof window !== "undefined" ? window : globalThis);
