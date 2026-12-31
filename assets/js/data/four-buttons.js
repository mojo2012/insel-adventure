/**
 * Insel Adventure - data: the four buttons A, B, X and Y, the same on a gamepad and on the screen.
 *
 * Every place keeps its meaning: B does what is in front, also collecting; A leads up or out,
 * Y down, X is speed. What it does right now is named here as a command of four-buttons.js.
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
            { when: "aiming", a: "lower", b: "act" },
            { when: "climbing", b: "act", x: "choice", y: "slide" },
            { when: "resting", b: "act" },
            { when: "more", a: "rest", b: "back", x: "eat", y: "torch" },
            { when: "placing", a: "done", b: "act", x: "turn", y: "otherPart" },
            { when: "siting", a: "cancel", b: "act" },
            { when: "swimming", a: "rise", b: "act", x: "run", y: "dive" },
            { when: "always", a: "jump", b: "act", x: "run", y: "duck" }
        ],
        /* Drawings (LeatherIcons in tool-icons.js) for B: by the kind of S.nearAction, else by the tool in hand, else the hand. */
        kinds: {
            chop: "axe", cutUp: "axe", prune: "axe", mine: "pick", smash: "pick", smashStonePile: "pick",
            dig: "shovel", trench: "shovel", trowelDig: "shovel", till: "shovel", cutGrass: "sickle", cutReed: "sickle", reap: "sickle",
            place: "build", site: "build", part: "build", workshop: "build", craft: "build", shoot: "arrow", throwSpear: "arrow", thrustSpear: "arrow",
            diveSearch: "search", info: "search", giantInfo: "search", choose: "choice", pitMenu: "choice",
            drink: "drop", saltDrink: "drop", fill: "drop", sleep: "moon", cast: "hook", reel: "hook", climb: "jump"
        },
        tools: { axe: "axe", shovel: "shovel", trowel: "shovel", sickle: "sickle", scythe: "sickle", hammer: "build", rod: "hook", bow: "arrow", spear: "arrow" },
        /* The places on which the entries of a choice stand, page by page; B always leads back. */
        choosing: ["a", "x", "y"],
        /* The buttons say themselves what they do, so with them no note stands above the belt,
           except for these kinds of S.nearAction: it says what the piece costs and what is missing. */
        notes: ["place", "site"],
        /* From this daylight down (0 deep in a cave, 1 outside) and at night "…" shines when there is a light to take out. */
        dusk: 0.4,
        /* X let go of within so many milliseconds was a tap: one runs on until standing still or the next tap. Held longer, one runs while it is held. */
        tap: 350
    };
})(typeof window !== "undefined" ? window : globalThis);
