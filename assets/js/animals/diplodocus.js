/** Insel Adventure - the diplodocus, a gentle giant in the light woods west of the old mine.
 *
 * Model: "Diplodocus" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0,
 * converted to a skinned mesh; the island's own bone animation moves it.
 */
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
    const { Family, Health, LivesOnLand, Noted, Roams, ShiesAway, Voice, Walks } = InselAdventure.AnimalAbilities;

    class Diplodocus extends InselAdventure.Animal {
        static id = "diplodocus";
        static model = "animals/diplodocus";
        static middle = 3.4;
        static abilities = [
            new Family({ count: [2, 3], leader: 1.0, sizes: [0.92, 1.0], foal: 0.45 }),
            new LivesOnLand({ places: [{ chance: 0.02, height: [2, 90], forest: 0.05 }] }),
            new Walks({ walk: 2.6, run: 4.2, lift: 0.22, bob: 0.03, graze: [0.85, -0.30], alert: -0.06 }),
            new Roams({ walk: 1.3, run: 4.6, notice: 46, flee: 22, fleeTime: 5, roam: 90, turn: 0.55, radius: 2.6, slope: 0.38 }),
            new Voice({
                call: [{ shape: "sine", hz: 68, to: 52, seconds: 1.4, loud: 0.20 }, { shape: "noise", hz: 240, seconds: 0.5, loud: 0.05 }],
                alarm: [{ shape: "sine", hz: 92, to: 60, seconds: 1.1, loud: 0.26 }]
            }),
            new Health({ life: 600 }),
            new Noted({ milestone: "diplodocus", within: 80 }),
            new ShiesAway({ reach: 34 })
        ];
    }
    InselAdventure.Animals.add(Diplodocus);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = Diplodocus;
    }
})(typeof window !== "undefined" ? window : globalThis);
