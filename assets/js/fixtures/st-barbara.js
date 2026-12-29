/** Insel Adventure - what moves in the places: the great mine "Sankt Barbara". */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Fixtures) {
        require("../fixture.js");
    }
    const { Fixture, Fixtures } = InselAdventure, { ClearedWithPick, Vanishes, RollsOnRails, Ridden } = InselAdventure.FixtureAbilities;

    /** Bars the main gallery before the deep chamber. */
    Fixtures.add(class FallOfRock extends Fixture {
        static id = "minefall";
        static abilities = [
            new ClearedWithPick({ reach: 4.4, up: 2, blows: 9 }),
            new Vanishes()
        ];
    });
    /** Still runs from the ore bunker into the mountain. */
    Fixtures.add(class Lorry extends Fixture {
        static id = "lorry";
        static model = "props/lorry";
        static abilities = [
            new RollsOnRails({ wheels: 0.17, half: [0.60, 0.88], high: 1.05, push: 2.6, drag: 0.16, air: 0.05, fastest: 7.5, bounce: 0.25 }),
            new Ridden({ reach: 2.3, seat: 0.52, back: 0.34 })
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
