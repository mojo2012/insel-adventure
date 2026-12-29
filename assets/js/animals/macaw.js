/** Insel Adventure - the macaw, over the woods. */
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
    const { Circles, Health, Herd, LivesOverWoods, Meat, Voice } = InselAdventure.AnimalAbilities;

    class Macaw extends InselAdventure.Animal {
        static id = "macaw";
        static model = "animals/macaw";
        static seen = 400;
        static abilities = [
            new Herd({ count: [3, 5], young: 1 }),
            new LivesOverWoods({ mark: "b", seed: 7, chance: 0.30, height: [1, 90], forest: 0.25 }),
            new Circles({ radius: [34, 56], above: [15, 22], speed: 9 }),
            new Voice({ call: [0, 0.26].flatMap(function (at) {
                return [{ at, shape: "sawtooth", hz: 760, to: 540, seconds: 0.2, loud: 0.045 }, { at, shape: "noise", hz: 1700, seconds: 0.18, loud: 0.12 }];
            }) }),
            new Health({ life: 30 }),
            new Meat({ pieces: 1 })
        ];
    }
    InselAdventure.Animals.add(Macaw);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Macaw;
    }
})(typeof window !== "undefined" ? window : globalThis);
