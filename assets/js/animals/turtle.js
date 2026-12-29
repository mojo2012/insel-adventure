/** Insel Adventure - the sea turtle. */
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
    const { Health, Herd, LivesInSea, Paddles, SolidBody, Swims } = InselAdventure.AnimalAbilities;

    class Turtle extends InselAdventure.Animal {
        static id = "turtle";
        static model = "animals/turtle";
        static abilities = [
            new Herd({ count: [1, 2] }),
            new LivesInSea({ upTo: 0.80 }),
            new Paddles({ leans: 0.5 }),
            new SolidBody({ parts: [{ z: [-0.1, 0.3], r: 0.5, up: [-0.1, 0.2] }] }),
            new Swims({ speed: 0.6, fast: 1.3, turn: 0.9, min: 2.0, far: 25, orbit: 0, keep: 3, level: 0.45 }),
            new Health({ life: 45 })
        ];
    }
    InselAdventure.Animals.add(Turtle);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Turtle;
    }
})(typeof window !== "undefined" ? window : globalThis);
