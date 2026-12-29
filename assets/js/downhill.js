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

    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.movement)) {
        require("./data/movement.js");
    }
    const { grounds: GROUNDS, downhill: DOWN } = InselAdventure.GameData.movement;
    const { up: UP, steep: STEEP } = DOWN, TOP_SPEED = DOWN.slide.fastest;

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
        return smooth(STEEP, DOWN.brakes, steep);
    }
    /** Pace on the way down: who walks holds back, who sprints is carried along. */
    function pace(steep, sprint) {
        return sprint ? 1 + DOWN.sprinting.pace * smooth(DOWN.sprinting.from, 1, steep) : 1 - DOWN.walking.pace * smooth(STEEP, DOWN.walking.to, steep);
    }
    /** Fastest speed at which the feet still keep up. */
    function safeSpeed(steep, grip) {
        return steep <= STEEP ? Infinity : DOWN.safe.least + DOWN.safe.grip * grip * (1 - smooth(STEEP, DOWN.safe.to, steep));
    }
    /** Balance lost so far, 0..1: grows while too fast, comes back otherwise. */
    function lose(lost, speed, safe, dt) {
        const over = speed / safe - 1;
        return over > 0 ? Math.min(1, lost + (DOWN.balance.lost + over * DOWN.balance.more) * dt) : Math.max(0, lost - DOWN.balance.back * dt);
    }
    /** Sliding turns into tumbling from this speed on, the sooner the steeper it is. */
    function tumbleSpeed(steep) {
        return clamp(DOWN.tumble.speed - DOWN.tumble.slope * steep, DOWN.tumble.least, DOWN.tumble.most);
    }
    /**
     * Speed { x, z } of a sliding or tumbling body one step later. slope: uphill
     * vector { x, z } with its length as slope; rub: friction.
     */
    function glide(v, slope, rub, dt) {
        const s2 = slope.x * slope.x + slope.z * slope.z, cos2 = 1 / (1 + s2);
        const x = v.x - slope.x * DOWN.slide.pull * cos2 * dt, z = v.z - slope.z * DOWN.slide.pull * cos2 * dt;
        const speed = Math.hypot(x, z), kept = speed > 0 ? clamp(speed - (rub * DOWN.slide.pull * cos2 + DOWN.slide.air * speed * speed) * dt, 0, TOP_SPEED) / speed : 0;
        return { x: x * kept, z: z * kept };
    }
    /** Health lost per second of tumbling. */
    function tumbleHurt(speed, kind) {
        return speed < DOWN.hurts.from ? 0 : (DOWN.hurts.always + DOWN.hurts.speed * speed) * GROUNDS[kind].hard;
    }
    /** Health lost by running into something solid: lost is the speed it took away. */
    function crashHurt(lost, phase) {
        return lost < DOWN.crash.from ? 0 : Math.min(DOWN.crash.most, DOWN.crash.health * lost * lost * (phase === "slide" ? DOWN.crash.sliding : 1));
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
