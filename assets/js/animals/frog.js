/** Insel Adventure - the frog among the water lilies. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Animals) {
        require("../animal.js");
    }
    if (typeof require === "function") {
        require("../abilities/swarms.js");
    }
    const { Hops, NettedAtWater } = InselAdventure.AnimalAbilities;

    class Frog extends InselAdventure.Animal {
        static id = "frog";
        static model = "animals/frog";
        static abilities = [
            new Hops({ count: [1, 3], size: [0.17, 0.23], hop: 0.95, hopTime: 0.42, swim: 0.75, backHours: 24 }),
            new NettedAtWater({ item: "frog", reach: 2.6, hoop: 0.8, scares: 3.5, always: true, marker: 0.45, milestone: "frog" })
        ];
    }
    InselAdventure.Animals.add(Frog);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Frog;
    }
})(typeof window !== "undefined" ? window : globalThis);
