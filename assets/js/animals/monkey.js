/** Insel Adventure - the monkey, at the coast and in the woods. */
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
    const { Health, Herd, LivesOnLand, Meat, Roams, SolidBody, Voice, Walks } = InselAdventure.AnimalAbilities;

    class Monkey extends InselAdventure.Animal {
        static id = "monkey";
        static model = "animals/monkey";
        static abilities = [
            new Herd({ count: [3, 6] }),
            new LivesOnLand({ places: [{ chance: 0.10, height: [0, 9], shore: 45 }, { chance: 0.20, height: [3, 75], forest: 0.3 }] }),
            new Walks({ walk: 0.55, run: 1.5, lift: 0.07, bob: 0.012, graze: [0.25, 0.25], alert: -0.15, sits: true }),
            new SolidBody({ parts: [{ z: [-0.18, 0.32], r: 0.1, up: [0, 0.6] }] }),
            new Roams({ walk: 1.0, run: 5.0, notice: 11, flee: 5, roam: 14, turn: 4.5, radius: 0.25, slope: 0.9 }),
            new Voice({
                call: [0, 0.13, 0.25].map(function (at) {
                    return { at, shape: "sine", hz: 880, to: 1250, seconds: 0.10, loud: 0.07 };
                }),
                alarm: [0, 0.09, 0.18, 0.27, 0.36].map(function (at) {
                    return { at, shape: "triangle", hz: 1300, to: 900, seconds: 0.08, loud: 0.09 };
                })
            }),
            new Health({ life: 45 }),
            new Meat({ pieces: 1 })
        ];
    }
    InselAdventure.Animals.add(Monkey);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Monkey;
    }
})(typeof window !== "undefined" ? window : globalThis);
