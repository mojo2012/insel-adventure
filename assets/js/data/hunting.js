/**
 * Insel Adventure - data: hunting. How weapons are drawn and fly. Their own numbers are with the
 * tools, assets/js/tools/, life and meat with the animals, assets/js/animals/.
 *
 * Metres, seconds, metres per second; stamina out of 100.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.hunting = {
        gravity: 9.8,
        /* full: seconds to a full draw; tap: power of the shortest one, 1 is full; click: a mouse click draws so long by
           itself; stamina: per second; then the aim sways: after so many seconds, by radians per second, at most. */
        draw: { full: 0.85, tap: 0.3, click: 0.45, stamina: 2.0, sway: { after: 2.2, grows: 0.004, most: 0.012 } },
        /* Arrows left sticking in the world. */
        arrowsKept: 24,

        /* The ball a weapon has to meet, times the size of the animal; more: added for all. Where its middle is
           says the animal. */
        body: { radius: 0.85, more: 0.25 },
        /* How near one has to be to butcher one that lies there. */
        butcher: 2.2,
        /* Hunted herds are back to full strength after so many hours. */
        backHours: 72
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
