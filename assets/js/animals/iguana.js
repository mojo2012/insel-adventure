/** Insel Adventure - the iguana, at the coast. */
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

    class Iguana extends InselAdventure.Animal {
        static id = "iguana";
        static model = "animals/iguana";
        static abilities = [
            new Herd({ count: [1, 3] }),
            new LivesOnLand({ places: [{ chance: 0.30, height: [0, 9], shore: 45 }] }),
            new Walks({ walk: 0.22, run: 0.6, lift: 0.03, bob: 0.003, graze: [0.05, 0.05], alert: -0.28, winds: true }),
            new SolidBody({ parts: [{ z: [-0.5, 0.35], r: 0.08, up: [0, 0.2] }] }),
            new Roams({ walk: 0.35, run: 3.0, notice: 6, flee: 2.6, roam: 6, turn: 3.5, radius: 0.25, slope: 0.9 }),
            new Voice({ alarm: [{ shape: "noise", hz: 2600, seconds: 0.25, loud: 0.12 }] }),
            new Health({ life: 40 }),
            new Meat({ pieces: 1 }),
            new LeavesCarcass({ turned: 0.25, wide: -0.03 })   // flat enough to stay as it is
        ];
    }
    InselAdventure.Animals.add(Iguana);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Iguana;
    }
})(typeof window !== "undefined" ? window : globalThis);
