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
    const { BeatsWings, Health, Herd, LivesInSea, Swims } = InselAdventure.AnimalAbilities;

    class Manta extends InselAdventure.Animal {
        static id = "manta";
        static model = "animals/manta";
        static abilities = [
            new Herd({ count: [1, 2] }),
            new LivesInSea({ upTo: 0.58, depth: 4 }),
            new BeatsWings({ leans: 0.9 }),
            new Swims({ speed: 1.2, fast: 2.0, turn: 0.5, min: 3.6, far: 45, orbit: 0, keep: 5, level: 0.35 }),
            new Health({ life: 45 })
        ];
    }
    InselAdventure.Animals.add(Manta);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Manta;
    }
})(typeof window !== "undefined" ? window : globalThis);
