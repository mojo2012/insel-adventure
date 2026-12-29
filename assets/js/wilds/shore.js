/** Insel Adventure - what the sea leaves behind. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Wilds) {
        require("../wild.js");
    }
    const { Wild, Wilds } = InselAdventure, { LiesAtShore, Gives } = InselAdventure.WildAbilities;

    Wilds.add(class Starfish extends Wild {
        static id = "starfish";
        static models = ["animals/starfish"];
        static abilities = [
            new LiesAtShore({
                share: { shallow: 0.48, rocky: 0.55, beach: 0.38 }, hidden: { rocky: 0.55, elsewhere: 0.38 },
                size: [0.08, 0.15], first: [0.10, 0.14], rough: 0.5, metal: 0.08,
                colours: [0xe8762c, 0xd94f30, 0x9a5aa8, 0xe8a13a, 0xc24a6a].map(function (colour) {
                    return { colour };
                })
            }),
            new Gives({ item: "starfish", backHours: 4 })
        ];
    });

    Wilds.add(class Shell extends Wild {
        static id = "shell";
        static models = ["animals/shell-spiral", "animals/shell-bivalve"];
        static abilities = [
            new LiesAtShore({
                share: { shallow: 0.52, rocky: 0.45, beach: 0.62 }, hidden: { rocky: 0.45, elsewhere: 0.62 },
                size: [0.03, 0.09], first: [0.05, 0.085], rough: 0.34, metal: 0.12,
                colours: [0xf2e2cc, 0xe8c8b0, 0xd9a88a, 0xf0d8d8, 0xc8b8e0, 0xe8dcc0].map(function (colour) {
                    return { colour };
                })
            }),
            new Gives({ item: "shell", backHours: 3 })
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
