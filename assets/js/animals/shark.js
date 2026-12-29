/** Insel Adventure - the shark. It may circle a swimmer, but never comes close. */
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
    const { Health, Herd, LivesInSea, SolidBody, Swims, Undulates } = InselAdventure.AnimalAbilities;

    class Shark extends InselAdventure.Animal {
        static id = "shark";
        static model = "animals/shark";
        static abilities = [
            new Herd({ count: [1, 3] }),
            new LivesInSea({ upTo: 0.40 }),
            new Undulates({ leans: 0.5 }),
            new SolidBody({ parts: [{ z: [-0.8, 0.8], r: 0.2, up: [-0.2, 0.35] }] }),
            new Swims({ speed: 1.5, fast: 2.6, turn: 0.75, min: 3.2, far: 42, orbit: 9.5, keep: 4.5, level: 0.55 }),
            new Health({ life: 45 })
        ];
    }
    InselAdventure.Animals.add(Shark);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Shark;
    }
})(typeof window !== "undefined" ? window : globalThis);
