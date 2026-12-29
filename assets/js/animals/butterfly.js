/** Insel Adventure - the butterflies of the flower meadows. */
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
    const { Flutters, Netted } = InselAdventure.AnimalAbilities;

    class Butterfly extends InselAdventure.Animal {
        static id = "butterfly";
        static model = "animals/butterfly";
        static abilities = [
            new Flutters({
                each: [2, 5], number: 30, span: [0.364, 0.49], flaps: [16, 22], speed: [0.9, 3.2],
                wings: [
                    { hue: 28, sat: 88, light: 52, rim: 24 },     // orange like a red admiral
                    { hue: 212, sat: 78, light: 56, rim: 228 },   // blue
                    { hue: 48, sat: 82, light: 74, rim: 36 },     // yellow-white
                    { hue: 275, sat: 58, light: 58, rim: 262 }    // violet
                ]
            }),
            new Netted({ item: "butterfly", reach: 2.6, hoop: 1.25, scares: 4, marker: 0.4 })
        ];
    }
    InselAdventure.Animals.add(Butterfly);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Butterfly;
    }
})(typeof window !== "undefined" ? window : globalThis);
