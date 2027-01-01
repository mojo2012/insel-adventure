/**
 * Insel Adventure - data: the buttons A, B, X and Y and the one of the tool (RT), the same on a gamepad and on the screen.
 *
 * Every place keeps its meaning: use works with the tool in the hand, B belongs to the world and also
 * collects, X changes what the tool does, A leads up or out, Y down. What it does right now is named here as a command of four-buttons.js.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});
    data.fourButtons = {
        /* The first one that fits right now counts (when: a condition of four-buttons.js). A place without
           a command stays empty, so that the others never move. */
        situations: [
            { when: "choosing", a: "first", b: "leave", x: "second", y: "third" },
            { when: "aiming", a: "lower", use: "use" },
            { when: "climbing", b: "act", x: "choice", y: "slide" },
            { when: "resting", b: "act" },
            { when: "more", a: "rest", b: "back", x: "eat", y: "torch", use: "use" },
            { when: "placing", a: "done", b: "act", x: "turn", y: "otherPart", use: "use" },
            { when: "siting", a: "cancel", b: "act", use: "use" },
            { when: "swimming", a: "rise", b: "act", y: "dive", use: "use" },
            { when: "always", a: "jump", b: "act", x: "mode", y: "duck", use: "use" }
        ],
        /* Drawings (LeatherIcons in tool-icons.js) for B and the tool: by the kind of S.nearAction or S.toolAction; the tool else shows itself. */
        kinds: {
            chop: "axe", cutUp: "axe", prune: "axe", mine: "pick", smash: "pick", smashStonePile: "pick",
            dig: "shovel", trench: "shovel", trowelDig: "shovel", till: "shovel", cutGrass: "sickle", cutReed: "sickle", reap: "sickle",
            place: "build", site: "build", part: "build", workshop: "build", craft: "build", shoot: "arrow", throwSpear: "arrow", thrustSpear: "arrow",
            diveSearch: "search", info: "search", giantInfo: "search", choose: "choice", pitMenu: "choice",
            drink: "drop", saltDrink: "drop", fill: "drop", sleep: "moon", cast: "hook", reel: "hook", climb: "jump"
        },
        /* On the button of the tool only these show their drawing instead of the tool. */
        atWork: ["place", "site"],
        /* The places on which the entries of a choice stand, page by page; B always leads back. */
        choosing: ["a", "x", "y"],
        /* The buttons say themselves what they do, so with them no note stands above the belt,
           except for these kinds of S.nearAction: it says what the piece costs and what is missing. */
        notes: ["place", "site"],
        /* From this daylight down (0 deep in a cave, 1 outside) and at night "…" shines when there is a light to take out. */
        dusk: 0.4
    };
})(typeof window !== "undefined" ? window : globalThis);
