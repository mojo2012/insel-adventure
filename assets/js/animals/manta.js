/** Insel Adventure - the manta ray. */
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
    const { BeatsWings, Health, Herd, LivesInSea, SolidBody, Swims } = InselAdventure.AnimalAbilities;

    class Manta extends InselAdventure.Animal {
        static id = "manta";
        static model = "animals/manta";
        static abilities = [
            new Herd({ count: [1, 2] }),
            new LivesInSea({ upTo: 0.58, depth: 4 }),
            new BeatsWings({ leans: 0.9 }),
            new SolidBody({ parts: [{ z: [-0.1, 0.4], x: 0.55, r: 0.45, up: [-0.15, 0.2] }] }),
            new Swims({ speed: 1.2, fast: 2.0, turn: 0.5, min: 3.6, far: 45, orbit: 0, keep: 5, level: 0.35 }),
            new Health({ life: 45 })
        ];
    }
    InselAdventure.Animals.add(Manta);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Manta;
    }
})(typeof window !== "undefined" ? window : globalThis);
