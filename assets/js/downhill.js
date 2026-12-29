/**
 * Insel Adventure - what happens on foot on a steep way down.
 *
 * Going down steep ground one leans back and brakes. Who is too fast for the
 * slope and for the ground underfoot loses balance, slides on the backside and,
 * faster still, tumbles head over heels. Sliding costs nothing but control;
 * tumbling hurts all the time, and running into something hurts most. How much
 * grip and how hard a landing there is depends on the ground.
 *
 * Slopes are metres of height per metre of way, speeds metres per second on the
 * map. Free of DOM and Three.js; player-downhill.js puts it to use.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, smooth = MathUtils.smooth, lerp = MathUtils.lerp;

    /**
     * grip: hold of the soles, 0..1; rub: friction of a body sliding over it;
     * hard: how much a tumble hurts, 1 is bare rock; wet: grip left in the rain.
     */
    const GROUNDS = {
        grass:  { grip: 0.75, rub: 0.55, hard: 0.50, wet: 0.65 },
        forest: { grip: 0.78, rub: 0.62, hard: 0.42, wet: 0.80 },
        sand:   { grip: 0.80, rub: 0.85, hard: 0.22, wet: 1.00 },
        mud:    { grip: 0.35, rub: 0.32, hard: 0.20, wet: 0.85 },
        snow:   { grip: 0.42, rub: 0.20, hard: 0.25, wet: 1.00 },
        earth:  { grip: 0.70, rub: 0.60, hard: 0.55, wet: 0.70 },
        gravel: { grip: 0.50, rub: 0.55, hard: 0.80, wet: 0.95 },
        rock:   { grip: 0.70, rub: 0.50, hard: 1.00, wet: 0.70 }
    };
    /** Seconds to get back on the feet after sliding and after tumbling. */
    const UP = { slide: 0.75, tumble: 1.6 };
    /** Gentler ways down are walked as ever. */
    const STEEP = 0.4;
    const TOP_SPEED = 13;

    /**
     * Which ground it is. at: { stone (standing on rock or stones), soft (id of
     * the soft ground or null), snow, meadow, grit, forest (shares 0..1), height, slope }.
     */
    function groundKind(at) {
        if (at.stone) {
            return "rock";
        }
        if (at.soft) {
            return at.soft === "gravel" ? "gravel" : "mud";
        }
        if (at.snow > 0.45) {
            return "snow";
        }
        if (at.height < 2.3) {
            return "sand";
        }
        if (at.slope > 0.8) {
            return "rock";
        }
        if (at.forest > 0.35) {
            return "forest";
        }
        if (at.meadow > 0.35) {
            return "grass";
        }
        return at.grit > 0.4 ? "gravel" : "earth";
    }
    function gripOf(kind, wet) {
        const ground = GROUNDS[kind];
        return ground.grip * lerp(1, ground.wet, clamp(wet || 0, 0, 1));
    }
    /** How much somebody leans back and brakes on this way down, 0..1. */
    function braking(steep) {
        return smooth(STEEP, 0.95, steep);
    }
    /** Pace on the way down: who walks holds back, who sprints is carried along. */
    function pace(steep, sprint) {
        return sprint ? 1 + 0.18 * smooth(0.3, 1, steep) : 1 - 0.32 * smooth(STEEP, 1.2, steep);
    }
    /** Fastest speed at which the feet still keep up. */
    function safeSpeed(steep, grip) {
        return steep <= STEEP ? Infinity : 3 + 9 * grip * (1 - smooth(STEEP, 1.5, steep));
    }
    /** Balance lost so far, 0..1: grows while too fast, comes back otherwise. */
    function lose(lost, speed, safe, dt) {
        const over = speed / safe - 1;
        return over > 0 ? Math.min(1, lost + (0.25 + over * 1.5) * dt) : Math.max(0, lost - 0.9 * dt);
    }
    /** Sliding turns into tumbling from this speed on, the sooner the steeper it is. */
    function tumbleSpeed(steep) {
        return clamp(11 - 2 * steep, 7.5, 10);
    }
    /**
     * Speed { x, z } of a sliding or tumbling body one step later. slope: uphill
     * vector { x, z } with its length as slope; rub: friction.
     */
    function glide(v, slope, rub, dt) {
        const s2 = slope.x * slope.x + slope.z * slope.z, cos2 = 1 / (1 + s2);
        const x = v.x - slope.x * 9.8 * cos2 * dt, z = v.z - slope.z * 9.8 * cos2 * dt;
        const speed = Math.hypot(x, z), kept = speed > 0 ? clamp(speed - (rub * 9.8 * cos2 + 0.02 * speed * speed) * dt, 0, TOP_SPEED) / speed : 0;
        return { x: x * kept, z: z * kept };
    }
    /** Health lost per second of tumbling. */
    function tumbleHurt(speed, kind) {
        return speed < 0.5 ? 0 : (2 + 0.9 * speed) * GROUNDS[kind].hard;
    }
    /** Health lost by running into something solid: lost is the speed it took away. */
    function crashHurt(lost, phase) {
        return lost < 3 ? 0 : Math.min(60, 0.34 * lost * lost * (phase === "slide" ? 0.6 : 1));
    }

    InselAdventure.Downhill = {
        GROUNDS: GROUNDS, UP: UP, STEEP: STEEP, TOP_SPEED: TOP_SPEED,
        groundKind: groundKind, gripOf: gripOf, braking: braking, pace: pace, safeSpeed: safeSpeed, lose: lose,
        tumbleSpeed: tumbleSpeed, glide: glide, tumbleHurt: tumbleHurt, crashHurt: crashHurt
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Downhill;
    }
})(typeof window !== "undefined" ? window : globalThis);
