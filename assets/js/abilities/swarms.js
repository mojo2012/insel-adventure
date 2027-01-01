/**
 * Insel Adventure - what small animals can do that come in swarms.
 *
 * There are many of them and each is only a short entry in a list, or the game gets too slow. So
 * no Animal is made for them: whoever draws and moves them asks the class for its numbers,
 * sea-life.js (Schools, Scuttles), butterfly-meadows.js (Flutters), pond-life.js (Hops) and
 * songbirds.js (Overhead). Those files know no kind by name, and there can be several of each.
 * Netted and Grabbed say how one catches them.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Animals) {
        require("../animal.js");
    }
    const { Nature, range } = InselAdventure.AnimalAbilities, f = InselAdventure.fields;

    /** By quality of the graphics. @param {any} one */
    function byQuality(one) {
        return f.group({ low: one, medium: one, high: one });
    }

    /** Where such an animal is and how it moves; every small one has exactly one of these. */
    class Swarm extends Nature {}

    const MOST = 40;   // schools of one sort around the player
    /** Swims in schools in the sea, lakes and rivers. */
    class Schools extends Swarm {
        static fields = {
            around: byQuality(f.group({ schools: f.whole(0, MOST), shallows: f.whole(0, MOST), singles: f.whole(0, MOST) })),   // around the player; shallows: schools where one can wade
            away: range(f.metres(0, 90)),                              // from the player when they come
            depth: range(f.metres(0.34, 60)), single: f.metres(0.34, 60),   // water they need; single: one alone
            count: range(f.whole(1, 40)), size: range(f.metres(0.02, 5)),   // in a school; length
            speed: range(f.number(0.01, 10)), fast: f.number(0.01, 20),     // metres per second
            shy: f.metres(0, 30),                                      // so near a swimmer drives them off
            colours: f.list({ colour: f.whole(0, 0xffffff) })          // times those of the model
        };
        /** Their word when an arrow hits one. */
        static texts = ["shot"];
    }

    /** Scuttles sideways over beach, rocks and shallow ground. */
    class Scuttles extends Swarm {
        static fields = {
            around: byQuality(f.whole(0, 60)), away: range(f.metres(0, 90)),
            /* coast: 1 is the shore line, less is inland; lake: metres around one; depth: at most. */
            coast: range(f.number(0, 2)), lake: f.metres(0, 200), height: range(f.number(-60, 100)), depth: f.metres(0, 60), slope: f.number(0, 3),
            size: range(f.metres(0.02, 3)), walk: f.number(0.01, 10), run: f.number(0.01, 20), shy: f.metres(0, 30)
        };
    }

    /** Lives in the flower meadows of data/animals.js, by day. */
    class Flutters extends Swarm {
        static fields = {
            each: range(f.whole(0, 40)), number: f.whole(1, 200),        // in one meadow, more the richer it is; at most of all
            span: range(f.metres(0.02, 3)),                          // width of the model times this
            flaps: range(f.number(0.1, 60)), speed: range(f.number(0.1, 20)),   // beats, radians per second; metres per second
            wings: f.list({ hue: f.number(0, 360), sat: f.number(0, 100), light: f.number(0, 100), rim: f.number(0, 360) })   // kinds of wings
        };
        /** Said when one from the bag is let go. */
        static texts = ["released"];
    }

    /** Lives where water lilies float, sits, hops, swims and dives away. */
    class Hops extends Swarm {
        static fields = {
            mark: f.optional(f.text()),   // before its places in the save game; one kind at most is without
            count: range(f.whole(0, 20)), size: range(f.metres(0.02, 3)),
            hop: f.metres(0.05, 10), hopTime: f.number(0.05, 5), swim: f.number(0.05, 10),   // metres, seconds, metres per second
            backHours: f.number(0, 10000)   // a caught one is replaced
        };
    }

    /** Circles high over the player by day and sings. */
    class Overhead extends Swarm {
        static fields = {
            number: f.whole(1, 100), radius: range(f.metres(1, 500)), above: range(f.metres(1, 300)),
            rounds: range(f.number(0.001, 1)), chirp: range(f.number(0.1, 600))   // per second; seconds between two calls
        };
    }

    /** Is caught with the net, alive. */
    class Netted extends Nature {
        static fields = {
            item: f.text(),                      // what one has then
            reach: f.metres(0.3, 6), hoop: f.metres(0.1, 4),     // the player, the net itself
            scares: f.metres(0, 30), always: f.optional(f.flag()),   // a stroke that misses drives off all so near; always: also one that catches
            marker: f.metres(0.1, 3), milestone: f.optional(f.text())   // milestone: in the logbook
        };
        /* netResting is said instead of netPrompt when it sits still, if there is such a text. */
        static texts = ["catch", "needNet", "netTake", "netPrompt", "missed", "caught"];
        /** Speaks up beside this, too: nothing. @param {string} _action what E would do @returns {boolean} */
        beside(_action) {
            return false;
        }
    }
    /** Sits where one can also drink. */
    class NettedAtWater extends Netted {
    /** @override */
        static texts = Netted.texts.concat("netSwitch");
        /** @param {string} action @override */
        beside(action) {
            return action === "fill" || action === "drink";
        }
    }

    /** Is picked up with the bare hand. */
    class Grabbed extends Nature {
        static fields = {
            item: f.text(), reach: f.metres(0.3, 6), back: f.number(0, 100000),   // back: seconds until there is another
            depth: f.optional(f.metres(0, 60))   // on foot down to such a depth; without it only by diving
        };
    }

    Object.assign(InselAdventure.AnimalAbilities, {
        Swarm: Swarm, Schools: Schools, Scuttles: Scuttles, Flutters: Flutters, Hops: Hops, Overhead: Overhead, Netted: Netted, NettedAtWater: NettedAtWater, Grabbed: Grabbed
    });
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.AnimalAbilities;
    }
})(typeof window !== "undefined" ? window : globalThis);
