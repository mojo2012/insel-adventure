/**
 * Insel Adventure - the temple of fire on the volcano: its rules.
 *
 * How the three fire bowls are lit and where the lava burns, for the play
 * (fire-temple.js). Halls, lava and bowls are in data/caves.js. Metres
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
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    const PLAN = InselAdventure.GameData.caves.firetemple, DEEP = 120;
    const TITLES = { snake: phrase("templePlan.fireBowlSnake"), bird: phrase("templePlan.fireBowlBird"), jaguar: phrase("templePlan.fireBowlJaguar") };
    const BOWLS = PLAN.bowls.map(function (bowl) {
        return Object.assign({ title: TITLES[bowl.id] }, bowl);
    });

    /**
     * Lights a bowl: burning is the list of ids that burn already. Returns the
     * new list and what happened: "lit", "open" with the last one, "wrong" when
     * it was not its turn and all fires go out, "same" when it burns already.
     */
    function light(burning, id) {
        if (burning.indexOf(id) >= 0) {
            return { burning: burning, result: "same" };
        }
        if (!BOWLS[burning.length] || BOWLS[burning.length].id !== id) {
            return { burning: [], result: "wrong" };
        }
        const now = burning.concat([id]);
        return { burning: now, result: now.length === BOWLS.length ? "open" : "lit" };
    }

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

    InselAdventure.TemplePlan = { PLAN: PLAN, DEEP: DEEP, BOWLS: BOWLS, GATE: PLAN.gate, light: light, heatAt: heatAt };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.TemplePlan;
    }
})(typeof window !== "undefined" ? window : globalThis);
