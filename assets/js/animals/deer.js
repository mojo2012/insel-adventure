/** Insel Adventure - the deer, in light woods and high up. */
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

    class Deer extends InselAdventure.Animal {
        static id = "deer";
        static model = "animals/deer";
        static abilities = [
            new Herd({ count: [2, 5], male: 0.7, bigger: { male: 1.08, female: 0.92 } }),
            new LivesOnLand({ places: [{ chance: 0.38, height: [4, 150], forest: 0.08 }] }),
            new Walks({ walk: 1.15, run: 3.4, lift: 0.13, bob: 0.02, graze: [1.95, -0.70], alert: -0.10 }),
            new SolidBody({ parts: [{ z: [-0.45, 0.55], r: 0.18, up: [0, 0.95] }, { z: [0.55, 0.85], r: 0.12, up: [0.75, 1.35] }] }),
            new Roams({ walk: 1.1, run: 8.4, notice: 24, flee: 13, roam: 28, turn: 2.6, radius: 0.45, slope: 0.75 }),
            new Voice({ alarm: [{ shape: "sawtooth", hz: 520, to: 260, seconds: 0.22, loud: 0.10 }, { shape: "noise", hz: 900, seconds: 0.12, loud: 0.10 }] }),
            new Health({ life: 100 }),
            new Meat({ pieces: 4 }),
            new LeavesCarcass({ turned: 1.45, wide: 0.15 })
        ];
    }
    InselAdventure.Animals.add(Deer);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Deer;
    }
})(typeof window !== "undefined" ? window : globalThis);
