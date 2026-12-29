/** Insel Adventure - the crab, on beaches and in the shallows. */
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
    const { Grabbed, Scuttles } = InselAdventure.AnimalAbilities;

    class Crab extends InselAdventure.Animal {
        static id = "crab";
        static model = "animals/crab";
        static abilities = [
            new Scuttles({
                around: { low: 7, medium: 10, high: 13 }, away: [4, 66],
                coast: [0.90, 1.05], lake: 26, height: [-1.6, 1.9], depth: 2.6, slope: 0.75,
                size: [0.08, 0.16], walk: 0.22, run: 0.85, shy: 2.3
            }),
            new Grabbed({ item: "crab", reach: 1.7, back: 100, depth: 0.9 })
        ];
    }
    InselAdventure.Animals.add(Crab);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Crab;
    }
})(typeof window !== "undefined" ? window : globalThis);
