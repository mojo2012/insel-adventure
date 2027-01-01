/** Insel Adventure - the small fish of the sea, lakes and rivers. */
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
    const { Grabbed, Netted, Schools } = InselAdventure.AnimalAbilities;

    class Fish extends InselAdventure.Animal {
        static id = "fish";
        static model = "animals/fish";
        static abilities = [
            new Schools({
                around: { low: { schools: 6, shallows: 3, singles: 4 }, medium: { schools: 9, shallows: 4, singles: 6 }, high: { schools: 12, shallows: 5, singles: 8 } },
                away: [6, 78], depth: [0.65, 11], single: 0.45, count: [5, 9], size: [0.12, 0.30], speed: [0.32, 0.55], fast: 2.3, shy: 3.4,
                colours: [0xffffff, 0xbfe3e0, 0xf2d8a0, 0xa9c8e8, 0xf0b8a0, 0xcfe8b8].map(function (colour) {
                    return { colour };
                })
            }),
            new Grabbed({ item: "fish", reach: 1.55, back: 55 }),
            new Netted({ item: "fish", reach: 2.6, hoop: 0.7, scares: 2.5, always: true, marker: 0.5 })
        ];
    }
    InselAdventure.Animals.add(Fish);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Fish;
    }
})(typeof window !== "undefined" ? window : globalThis);
