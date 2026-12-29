/**
 * Insel Adventure - the temple of fire on the volcano: its heat.
 *
 * Where the lava burns, for the play. Halls, lava and bowls are in
 * data/caves.js, how the bowls open the gate is in fixture.js. Metres
 * in the frame of the place: x to the side, z out of the mountain, the mouth
 * at z = 0. No DOM, no Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.caves)) {
        require("./data/caves.js");
    }

    const PLAN = InselAdventure.GameData.caves.firetemple;

    /**
     * The heat on somebody in the hall of lava, in the frame of the
     * place (x to the side, z out of the mountain, up above the place):
     * { heat, touch, distance }. The way between the lakes stays
     * passable, but standing beside one hurts, and stepping in is death.
     */
    function heatAt(x, z, up) {
        let distance = 99, level = 0;
        PLAN.lava.forEach(function (l) {
            const d = Math.hypot(x - l[1], z - l[0]) - l[3];
            if (d < distance) {
                distance = d; level = l[2];
            }
        });
        const above = up == null ? 0 : Math.max(0, up - level);
        const heat = InselAdventure.HeatRules.fromDistance(distance, 9) *
      Math.max(0, 1 - above / 10);
        /* The drawn surface reaches 0.15 m past the radius (fire-temple.js), and
           feet at or under it - a hand's breadth above counts - are touch, as
           at the crater lake. Standing on the rim above it is only heat. */
        const touch = distance < 0.15 && (up == null || up < level + 0.35);
        return { heat: touch ? 1 : heat, touch: touch, distance: distance };
    }

    InselAdventure.TemplePlan = { PLAN: PLAN, heatAt: heatAt };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.TemplePlan;
    }
})(typeof window !== "undefined" ? window : globalThis);
