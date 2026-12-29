/** Insel Adventure - small birds high over the island. */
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
    const { Overhead } = InselAdventure.AnimalAbilities;

    class Songbird extends InselAdventure.Animal {
        static id = "songbird";
        static model = "animals/songbird";
        static abilities = [new Overhead({ number: 7, radius: [55, 110], above: [27, 47], rounds: [0.028, 0.050], chirp: [3, 10] })];
    }
    InselAdventure.Animals.add(Songbird);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Songbird;
    }
})(typeof window !== "undefined" ? window : globalThis);
