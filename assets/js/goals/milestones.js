/** Insel Adventure - what the logbook notes with the day. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Milestones) {
        require("../goal.js");
    }
    const { Milestone, Milestones } = InselAdventure, { Happens, RoofBuilt, Stands, DaysPassed } = InselAdventure.GoalAbilities;

    Milestones.add(class OwnHouse extends Milestone {
        static id = "ownHouse";
        static abilities = [new RoofBuilt()];
    });
    Milestones.add(class FishTrap extends Milestone {
        static id = "fishTrap";
        static abilities = [new Happens({ event: "trapSet" }), new Stands({ can: "CatchesFish" })];
    });
    Milestones.add(class Night extends Milestone {
        static id = "night";
        static abilities = [new Happens({ event: "nightSurvived" }), new DaysPassed({ days: 1 })];
    });
    /* An animal says so itself, see horse.js. */
    Milestones.add(class Horses extends Milestone {
        static id = "horses";
    });
    /* An animal says so itself, see diplodocus.js. */
    Milestones.add(class Diplodocus extends Milestone {
        static id = "diplodocus";
    });
    Milestones.add(class AppleShake extends Milestone {
        static id = "appleShake";
        static abilities = [new Happens({ event: "treeShaken" })];
    });
    Milestones.add(class AppleCrown extends Milestone {
        static id = "appleCrown";
        static abilities = [new Happens({ event: "crownPicked" })];
    });
    /* An animal says so itself, see frog.js. */
    Milestones.add(class Frog extends Milestone {
        static id = "frog";
    });
    Milestones.add(class Hunt extends Milestone {
        static id = "hunt";
        static abilities = [new Happens({ event: "hunted" })];
    });
    Milestones.add(class Giant extends Milestone {
        static id = "giant";
        static abilities = [new Happens({ event: "giantFelled" })];
    });
})(typeof window !== "undefined" ? window : globalThis);
