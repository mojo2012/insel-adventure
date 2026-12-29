/** Insel Adventure - what moves in the places: the gates of the people of the sun. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Fixtures) {
        require("../fixture.js");
    }
    const { Fixture, Fixtures } = InselAdventure, { TakesKeys, OpenedByFires, Sinks } = InselAdventure.FixtureAbilities;

    /** Closes the inner chamber of the sun temple; the three sun discs belong into it. */
    Fixtures.add(class SunGate extends Fixture {
        static id = "sungate";
        static abilities = [
            new TakesKeys({ reach: 2.6, up: 1.5, rumble: [3.2, 180, 0.35] }),
            new Sinks({ deep: 2.44, seconds: 4, free: 0.7 })
        ];
    });
    /** One slab with the sun of fire, between the hall of the three fires and the lava. */
    Fixtures.add(class FireGate extends Fixture {
        static id = "firegate";
        static abilities = [
            new OpenedByFires({ reach: 2.8, up: 2, ahead: 0.8, bowl: 2.2, rumble: [4.5, 140, 0.4] }),
            new Sinks({ deep: 3.05, seconds: 5, free: 0.75 })
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
