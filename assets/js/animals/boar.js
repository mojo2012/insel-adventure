/** Insel Adventure - the wild boar, in the woods. */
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
    const { Health, Herd, LeavesCarcass, LivesOnLand, Meat, Roams, SolidBody, Voice, Walks } = InselAdventure.AnimalAbilities;

    class Boar extends InselAdventure.Animal {
        static id = "boar";
        static model = "animals/boar";
        static abilities = [
            new Herd({ count: [1, 4] }),
            new LivesOnLand({ places: [{ chance: 0.26, height: [3, 75], forest: 0.3 }] }),
            new Walks({ walk: 0.85, run: 2.2, lift: 0.08, bob: 0.015, graze: [0.42, 0.30], alert: -0.12 }),
            new SolidBody({ parts: [{ z: [-0.4, 0.8], r: 0.2, up: [0, 0.75] }] }),
            new Roams({ walk: 0.9, run: 6.4, notice: 13, flee: 7, roam: 22, turn: 2.4, radius: 0.45, slope: 0.7 }),
            new Voice({
                call: [0, 0.16, 0.30].flatMap(function (at) {
                    return [{ at, shape: "noise", hz: 240, seconds: 0.10, loud: 0.35 }, { at, shape: "sawtooth", hz: 95, to: 70, seconds: 0.09, loud: 0.09 }];
                }),
                alarm: [{ shape: "sawtooth", hz: 420, to: 180, seconds: 0.35, loud: 0.09 }, { shape: "noise", hz: 500, seconds: 0.3, loud: 0.2 }]
            }),
            new Health({ life: 120 }),
            new Meat({ pieces: 3 }),
            new LeavesCarcass({ turned: 1.45, wide: 0.17 })
        ];
    }
    InselAdventure.Animals.add(Boar);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Boar;
    }
})(typeof window !== "undefined" ? window : globalThis);
