/**
 * Insel Adventure - movement of the player figure.
 *
 * Every frame a full pose is computed from what the figure is doing (gait,
 * jump, swimming, sitting, a work movement) and written to the joints of
 * player-model.js. Legs and working arms are solved from where feet and hands
 * have to be, so feet stay on the ground on slopes and both hands stay on the
 * handle. A change of activity fades from the last pose shown, never jumps.
 *
 * Body frame: metres, +X left, +Y up, +Z forward, origin on the ground below
 * the figure. The timing part (ACTIONS, gait, footPath, reachFor) is pure and
 * runs without Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp, smooth = MathUtils.smooth;

    /* ---------- Work movements ----------
       duration: whole movement in seconds; impact: when the tool or hand does
       its work; free: from here on walking breaks the movement off. */
    const ACTIONS = {
        chop:   { duration: 1.50, impact: 0.86, free: 1.08 },
        smash:  { duration: 1.40, impact: 0.80, free: 1.00 },
        dig:    { duration: 2.50, impact: 1.62, free: 2.00 },
        /* The same three times, quicker. like: whose poses it plays, every so many seconds; beats: when the blade goes in. */
        digHole: { duration: 4.05, impact: 0.86, free: 3.70, like: "dig", every: 1.30, beats: [0.38, 1.68, 2.98] },
        build:  { duration: 1.80, impact: 0.42, free: 1.20 },
        pick:   { duration: 1.25, impact: 0.58, free: 0.80 },
        plant:  { duration: 2.20, impact: 1.25, free: 1.60 },
        scoop:  { duration: 2.60, impact: 1.45, free: 2.00 },
        fill:   { duration: 1.90, impact: 0.95, free: 1.30 },
        cast:   { duration: 1.50, impact: 0.82, free: 1.10 },
        cut:    { duration: 2.20, impact: 1.45, free: 1.80 },
        swing:  { duration: 1.20, impact: 0.55, free: 0.80 },
        shoot:  { duration: 1.20, impact: 0.72, free: 0.90 },
        thrust: { duration: 1.20, impact: 0.52, free: 0.75 },
        throw:  { duration: 1.20, impact: 0.68, free: 0.90 },
        trowel: { duration: 1.45, impact: 0.90, free: 1.15 },
        bandsaw: { duration: 2.60, impact: 1.90, free: 2.25 },
        hoe:    { duration: 1.60, impact: 0.86, free: 1.15 },
        net:    { duration: 1.30, impact: 0.50, free: 0.95 },
        mow:    { duration: 1.70, impact: 0.86, free: 1.20 },
        /* Upper body only, possible while walking. */
        drink:  { duration: 1.90, impact: 0.70, free: 0, upper: true },
        eat:    { duration: 2.00, impact: 0.55, free: 0, upper: true }
    };

    /** Which poses a movement plays at a time, and where in them it is. @param {string} type @param {number} t @returns {[string, number]} */
    function playing(type, t) {
        const a = /** @type {any} */ (ACTIONS)[type];
        if (!a || !a.like) {
            return [type, t];
        }
        const whole = /** @type {any} */ (ACTIONS)[a.like].duration;
        return [a.like, t >= a.every * a.beats.length ? whole : t % a.every / a.every * whole];
    }

    /**
     * Where to stand for a movement: distance from the middle of the target
     * and how far the figure turns to the right of it (radians). r: radius.
     * slack: how far off it may stand without stepping (default 0.10 m).
     */
    function reachFor(type, r) {
        if (type === "chop") {
            /* The bit comes in from the right and stops in the near side. */
            const x = 0.13 + r, z = 0.94;
            return { distance: Math.hypot(x, z), turn: Math.atan2(x, z) };
        }
        if (type === "smash") {
            return { distance: r + 0.60, turn: -0.10 };
        }
        if (type === "cut" || type === "swing") {
            return { distance: r + 0.58, turn: 0.08 };
        }
        if (type === "thrust") {
            return { distance: r + 1.15, turn: 0 };
        }
        if (type === "shoot" || type === "throw") {
            return { distance: r + 0.4, turn: 0 };
        }
        if (type === "trowel") {
            return { distance: 0.8, turn: 0 };
        }
        /* At the edge of the pit; the blade goes in on the near side. */
        if (type === "dig" || type === "digHole") {
            return { distance: 1.45, turn: 0, slack: 0.5 };
        }
        if (type === "hoe") {
            return { distance: 1.10, turn: 0 };
        }
        /* Long handle: it reaches from the bank into the water. */
        if (type === "net") {
            return { distance: 1.5, turn: 0, slack: 0.7 };
        }
        if (type === "mow") {
            return { distance: 1.20, turn: 0 };
        }
        return { distance: r + 0.52, turn: 0 };
    }

    /* ---------- Gait ---------- */
    /** Stride length (two steps), ground contact share and running share. */
    function gait(speed) {
        const run = smooth(2.1, 3.8, speed);
        const stride = Math.min(4.7, mix(0.62 + 0.62 * speed, 0.75 + 0.5 * speed, run));
        const contact = Math.min(mix(0.62, 0.36, run) * stride, mix(0.80, 0.86, run));
        return { stride: stride, duty: contact / stride, contact: contact, run: run };
    }
    function hermite(keys, t) {
    /* keys: [t, ...values] over one cycle, t in [0, 1); periodic. */
        const n = keys.length;
        let i = 0;
        while (i < n && keys[i][0] <= t) {
            i++;
        }
        function at(k) {
            const turn = Math.floor(k / n), key = keys[k - turn * n]; return { t: key[0] + turn, v: key };
        }
        const a = at(i - 2), b = at(i - 1), c = at(i), d = at(i + 1), w = c.t - b.t, u = (t - b.t) / w, out = [];
        const u2 = u * u, u3 = u2 * u;
        for (let k = 1; k < b.v.length; k++) {
            const m0 = (c.v[k] - a.v[k]) / (c.t - a.t) * w, m1 = (d.v[k] - b.v[k]) / (d.t - b.t) * w;
            out.push((2 * u3 - 3 * u2 + 1) * b.v[k] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * c.v[k] + (u3 - u2) * m1);
        }
        return out;
    }
    /**
     * Ankle of one foot during a stride: phase 0 = heel strike. Returns
     * z before the hip, height above the ankle's rest height and pitch
     * (toes down positive). During contact it moves back at ground speed.
     */
    function footPath(g, phase) {
        phase -= Math.floor(phase);
        const front = g.contact * 0.42, back = front - g.contact, d = g.duty, r = g.run;
        if (phase < d) {
            const s = phase / d, off = smooth(0.55, 1, s);
            return { z: front - g.contact * s, y: off * mix(0.075, 0.095, r), pitch: -mix(0.28, 0.10, r) * (1 - smooth(0, 0.22, s)) + off * mix(0.52, 0.62, r), contact: true };
        }
        const q = (phase - d) / (1 - d), up = 1 - d;
        const v = hermite([
            [0, back, mix(0.075, 0.095, r), mix(0.52, 0.62, r)],
            [0.20, back - mix(-0.06, 0.10, r), mix(0.15, 0.40, r), mix(0.75, 1.25, r)],
            [0.45, mix(0.02, -0.10, r), mix(0.13, 0.42, r), mix(0.25, 0.95, r)],
            [0.72, mix(front * 0.95, front + 0.10, r), mix(0.07, 0.24, r), mix(-0.12, 0.12, r)],
            [0.92, front + 0.03, mix(0.02, 0.06, r), mix(-0.28, -0.12, r)],
            [0.999, front, 0, -mix(0.28, 0.10, r)]
        ], Math.min(q, 0.998));
        /* Ease from the ground speed of the contact into the swing. */
        const lead = Math.max(0, 1 - q / 0.12);
        return { z: v[0] - lead * lead * q * up * g.stride * 0.3, y: Math.max(0, v[1]), pitch: v[2], contact: false };
    }

    /* ---------- Turning on the spot ---------- */
    /**
     * Feet of somebody who turns without walking: each foot stays where it is on
     * the ground until the body has turned away from it, then steps after it,
     * one at a time. update() returns for both feet how far they are turned
     * against the body (radians), how high they are lifted (0..1) and how far
     * the current step has got.
     */
    function footwork() {
        let yaw = null, stepping = null, last = "", quiet = 0;
        const out = { l: 0, r: 0, liftL: 0, liftR: 0, step: 0 };
        function reset(face) {
            yaw = { l: face, r: face }; stepping = null; last = "";
        }
        return {
            reset: reset,
            update: function (dt, face, rate) {
                if (!yaw) {
                    reset(face);
                }
                const fast = Math.abs(rate);
                if (!stepping) {
                    const dl = MathUtils.turn(face, yaw.l), dr = MathUtils.turn(face, yaw.r), turning = fast > 0.2;
                    /* While the body turns only the foot left behind counts; at rest both draw level. */
                    const needL = turning ? -dl * Math.sign(rate) : Math.abs(dl), needR = turning ? -dr * Math.sign(rate) : Math.abs(dr);
                    const enough = turning ? mix(0.22, 0.12, smooth(2, 4, fast)) : 0.07;
                    if (Math.max(needL, needR) > enough) {
                        /* The foot on the side of the turn opens, then they take turns. */
                        let foot = last ? (last === "l" ? "r" : "l") : Math.abs(needL - needR) < 0.04 ? (dl < 0 ? "l" : "r") : needL > needR ? "l" : "r";
                        if ((foot === "l" ? needL : needR) < 0.07) {
                            foot = foot === "l" ? "r" : "l";
                        }
                        last = foot;
                        stepping = { foot: foot, from: yaw[foot], t: 0, time: mix(0.34, 0.165, smooth(0.4, 3, fast)) };
                    }
                    /* After standing a while either foot may begin. */
                    quiet = stepping ? 0 : quiet + dt;
                    if (quiet > 0.5) {
                        last = "";
                    }
                }
                out.liftL = out.liftR = out.step = 0;
                if (stepping) {
                    stepping.t = Math.min(1, stepping.t + dt / stepping.time);
                    /* Set down a little ahead of the turn, where the body will be. */
                    const goal = face + clamp(rate * stepping.time * 0.9, -0.5, 0.5);
                    yaw[stepping.foot] = stepping.from + MathUtils.turn(stepping.from, goal) * smooth(0, 1, stepping.t);
                    out[stepping.foot === "l" ? "liftL" : "liftR"] = Math.sin(Math.PI * stepping.t);
                    out.step = stepping.t;
                    if (stepping.t >= 1) {
                        stepping = null;
                    }
                }
                /* No hip turns further than this; then the foot is dragged along. */
                out.l = clamp(MathUtils.turn(face, yaw.l), -0.95, 0.95); yaw.l = face + out.l;
                out.r = clamp(MathUtils.turn(face, yaw.r), -0.95, 0.95); yaw.r = face + out.r;
                return out;
            }
        };
    }

    /* ---------- Poses ----------
       A pose is a flat object of numbers so that poses can be mixed. */
    const REST = {
        hx: 0, hy: 0.954, hz: 0, hrx: 0, hry: 0, hrz: 0,          // pelvis
        srx: 0.02, sry: 0, srz: 0, nrx: 0, nry: 0, nrz: 0,        // spine, head
        lx: 0.105, ly: 0, lz: 0.02, lp: 0, lt: 0.16,              // left foot: place, pitch, turned out
        rx: -0.105, ry: 0, rz: -0.02, rp: 0, rt: 0.16,
        kl: 0.10, kr: 0.10,                                       // knees apart
        alx: 0, aly: 0, alz: 0.13, el: -0.24,                     // arms: shoulder angles, elbow
        arx: 0, ary: 0, arz: -0.13, er: -0.28,
        wl: 0, wr: 0,                                             // wrists
        ihl: 0, hlx: 0.2, hly: 1, hlz: 0.3,                       // hand targets and their weight
        ihr: 0, hrx_: -0.2, hry_: 1, hrz_: 0.3,
        breath: 0, lay: 0, stick: 1,                                      // lay: whole body on the slope, stick: feet follow the ground
        tilt: 0,                                                          // like lay, for somebody on the backside
        frog: 0, pl: 0, pr: 0                                             // knees exactly as far apart as kl, kr say, and ankles that turn only so far; left, right hand lies on the stone (palms)
    };
    const KEYS = Object.keys(REST);
    function pose(values) {
        const p = {};
        for (let i = 0; i < KEYS.length; i++) {
            p[KEYS[i]] = REST[KEYS[i]];
        }
        if (values) {
            for (const k in values) {
                p[k] = values[k];
            }
        }
        return p;
    }
    function blend(out, a, b, t) {
        for (let i = 0; i < KEYS.length; i++) {
            out[KEYS[i]] = mix(a[KEYS[i]], b[KEYS[i]], t);
        }
        return out;
    }
    /** Pose along keys [time, {values}]; every value eases on its own. */
    function along(keys, t) {
        let i = 1;
        while (i < keys.length - 1 && keys[i][0] < t) {
            i++;
        }
        const a = keys[i - 1], b = keys[i];
        return blend({}, pose(a[1]), pose(b[1]), smooth(a[0], b[0], t));
    }

    /* Tool path: [time, hand, handle direction, edge direction, curve].
       curve 0 eases in and out, 1 accelerates into the hit. */
    const TOOL = {
        chop: [
            [0.00, [-0.20, 0.98, 0.34], [0.35, 0.50, 0.80], [0.5, -0.8, 0.3], 0],
            [0.30, [-0.24, 1.22, 0.30], [0.10, 0.90, 0.30], [0.7, -0.3, 0.6], 0],
            [0.62, [-0.27, 1.46, 0.12], [-0.42, 0.66, -0.62], [0.35, 0.72, 0.55], 0],
            [0.75, [-0.25, 1.36, 0.36], [-0.62, 0.52, 0.42], [0.72, 0.25, 0.60], 1],
            [0.86, [-0.03, 1.12, 0.50], [0.12, -0.04, 0.99], [0.95, -0.28, -0.12], 2],
            [0.98, [-0.02, 1.11, 0.50], [0.13, -0.05, 0.99], [0.95, -0.28, -0.12], 0],
            [1.14, [-0.16, 1.08, 0.38], [0.02, 0.12, 0.98], [0.93, -0.35, 0.03], 0],
            [1.50, [-0.20, 0.98, 0.34], [0.35, 0.50, 0.80], [0.5, -0.8, 0.3], 0]
        ],
        smash: [
            [0.00, [-0.24, 1.00, 0.34], [0.05, 0.70, 0.70], [0, -0.7, 0.7], 0],
            [0.52, [-0.40, 1.70, -0.10], [0.05, 0.45, -0.88], [0, 0.88, 0.45], 0],
            [0.68, [-0.36, 1.62, 0.22], [0.05, 0.95, -0.10], [0, 0.10, 0.99], 1],
            [0.80, [-0.12, 1.12, 0.52], [0.05, 0.86, 0.50], [0, -0.50, 0.86], 2],
            [0.92, [-0.13, 1.20, 0.44], [0.05, 0.92, 0.38], [0, -0.38, 0.92], 0],
            [1.40, [-0.24, 1.00, 0.34], [0.05, 0.70, 0.70], [0, -0.7, 0.7], 0]
        ],
        /* Shovel: the handle direction points to the grip, the blade is below. */
        dig: [
            [0.00, [-0.20, 0.92, 0.40], [0.42, 0.86, -0.30], [0, 0.35, 0.93], 0],
            [0.45, [-0.14, 1.10, 0.52], [0.22, 0.96, -0.16], [0, 0.18, 0.98], 0],
            [0.72, [-0.12, 0.70, 0.62], [0.18, 0.95, -0.24], [0, 0.26, 0.96], 2],
            [0.95, [-0.12, 0.58, 0.64], [0.18, 0.92, -0.34], [0, 0.36, 0.93], 0],
            [1.25, [-0.14, 0.56, 0.62], [0.36, 0.62, -0.68], [0, 0.76, 0.65], 0],
            [1.62, [-0.18, 0.84, 0.56], [0.58, 0.34, -0.72], [0.2, 0.92, 0.32], 0],
            [1.88, [-0.40, 0.96, 0.42], [0.86, 0.20, -0.42], [-0.50, 0.70, -0.45], 0],
            [2.50, [-0.20, 0.92, 0.40], [0.42, 0.86, -0.30], [0, 0.35, 0.93], 0]
        ],
        /* Knife at a trunk: score around, then draw the blade down and
           peel the strip away. Handle points up-forward, edge to the bark. */
        cut: [
            [0.00, [-0.18, 1.02, 0.36], [0.10, 0.72, 0.69], [0.85, -0.30, 0.42], 0],
            [0.45, [-0.10, 1.34, 0.50], [0.05, 0.55, 0.83], [0.90, -0.20, 0.38], 0],
            [0.80, [0.06, 1.36, 0.52], [-0.10, 0.50, 0.86], [0.88, -0.25, 0.40], 0],
            [1.10, [0.04, 1.10, 0.54], [-0.05, 0.35, 0.94], [0.85, -0.35, 0.39], 0],
            [1.45, [-0.02, 0.92, 0.52], [0, 0.30, 0.95], [0.82, -0.42, 0.39], 2],
            [1.75, [-0.14, 0.98, 0.42], [0.08, 0.55, 0.83], [0.85, -0.32, 0.42], 0],
            [2.20, [-0.18, 1.02, 0.36], [0.10, 0.72, 0.69], [0.85, -0.30, 0.42], 0]
        ],
        swing: [
            [0.00, [-0.24, 1.02, 0.34], [0.30, 0.55, 0.78], [0.55, -0.75, 0.35], 0],
            [0.32, [-0.34, 1.28, 0.16], [-0.30, 0.80, 0.52], [0.75, 0.25, 0.62], 0],
            [0.55, [0.05, 0.92, 0.56], [0.55, 0.05, 0.83], [0.80, -0.55, -0.24], 2],
            [1.05, [-0.24, 1.02, 0.34], [0.30, 0.55, 0.78], [0.55, -0.75, 0.35], 0]
        ],
        /* The bow upright in the right arm, stretched out; the left hand draws the string (AIM). */
        shoot: [
            [0.00, [-0.14, 1.30, 0.50], [0.10, 0.99, 0.06], [0, -0.06, 1], 0],
            [0.30, [-0.10, 1.42, 0.66], [0.10, 0.99, 0], [0, 0, 1], 0],
            [0.60, [-0.09, 1.43, 0.70], [0.10, 0.99, 0], [0, 0, 1], 0],
            [1.15, [-0.20, 1.10, 0.40], [0.05, 0.95, 0.30], [0, -0.30, 0.95], 0]
        ],
        thrust: [
            [0.00, [-0.24, 1.02, 0.30], [0.10, 0.35, 0.93], [0, -0.93, 0.35], 0],
            [0.30, [-0.30, 1.12, 0.08], [0.10, 0.30, 0.95], [0, -0.95, 0.30], 0],
            [0.52, [-0.10, 1.18, 0.72], [0.05, 0.18, 0.98], [0, -0.98, 0.18], 2],
            [1.00, [-0.24, 1.02, 0.30], [0.10, 0.35, 0.93], [0, -0.93, 0.35], 0]
        ],
        /* Overhand, always with the point ahead: back beside the ear, then forward. */
        throw: [
            [0.00, [-0.32, 1.50, 0.10], [0.06, 0.10, 0.99], [0, -0.99, 0.10], 0],
            [0.60, [-0.36, 1.62, -0.16], [0.08, 0.10, 0.99], [0, -0.99, 0.10], 0],
            [0.72, [-0.16, 1.58, 0.50], [0.03, 0.02, 1], [0, -1, 0.02], 2],
            [1.20, [-0.24, 1.10, 0.34], [0.10, 0.20, 0.97], [0, -0.97, 0.20], 0]
        ],
        trowel: [
            [0.00, [-0.20, 0.92, 0.40], [0.42, 0.86, -0.30], [0, 0.35, 0.93], 0],
            [0.50, [-0.14, 0.72, 0.58], [0.18, 0.95, -0.24], [0, 0.26, 0.96], 2],
            [0.90, [-0.16, 0.62, 0.60], [0.30, 0.75, -0.58], [0, 0.58, 0.75], 0],
            [1.45, [-0.20, 0.92, 0.40], [0.42, 0.86, -0.30], [0, 0.35, 0.93], 0]
        ],
        bandsaw: [
            [0.00, [-0.22, 1.00, 0.38], [0.15, 0.45, 0.88], [0.30, -0.85, 0.42], 0],
            [0.55, [-0.16, 1.02, 0.58], [0.15, 0.40, 0.90], [0.30, -0.85, 0.42], 0],
            [1.05, [-0.24, 0.98, 0.36], [0.15, 0.45, 0.88], [0.30, -0.85, 0.42], 0],
            [1.55, [-0.16, 1.02, 0.58], [0.15, 0.40, 0.90], [0.30, -0.85, 0.42], 0],
            [1.90, [-0.20, 1.00, 0.48], [0.15, 0.42, 0.89], [0.30, -0.85, 0.42], 2],
            [2.60, [-0.22, 1.00, 0.38], [0.15, 0.45, 0.88], [0.30, -0.85, 0.42], 0]
        ],
        /* Hoe: lifted over the shoulder, struck into the ground, drawn back. */
        hoe: [
            [0.00, [-0.20, 0.98, 0.34], [0.05, 0.50, 0.86], [0, -0.86, 0.50], 0],
            [0.48, [-0.28, 1.52, 0.10], [0.05, 0.70, -0.70], [0, 0.70, 0.70], 0],
            [0.66, [-0.22, 1.42, 0.36], [0.05, 0.90, 0.42], [0, -0.42, 0.90], 1],
            [0.86, [-0.10, 0.80, 0.50], [0.03, -0.66, 0.75], [0, -0.75, -0.66], 2],
            [1.10, [-0.12, 0.80, 0.34], [0.03, -0.70, 0.71], [0, -0.71, -0.70], 0],
            [1.60, [-0.20, 0.98, 0.34], [0.05, 0.50, 0.86], [0, -0.86, 0.50], 0]
        ],
        /* Net: raised over the head and clapped down, the hoop flat on the frog. */
        net: [
            [0.00, [-0.20, 1.04, 0.32], [0.05, 0.62, 0.78], [0, -0.78, 0.62], 0],
            [0.26, [-0.26, 1.46, 0.14], [0.03, 0.92, -0.38], [0, 0.38, 0.92], 0],
            [0.50, [-0.12, 0.80, 0.58], [0.02, -0.64, 0.77], [0, -0.77, -0.64], 2],
            [0.85, [-0.12, 0.79, 0.56], [0.02, -0.65, 0.76], [0, -0.76, -0.65], 0],
            [1.30, [-0.20, 1.04, 0.32], [0.05, 0.62, 0.78], [0, -0.78, 0.62], 0]
        ],
        /* Scythe: the blade sweeps from the right to the left just above the ground. */
        mow: [
            [0.00, [-0.20, 0.96, 0.32], [0.10, -0.62, 0.78], [0.95, 0, -0.12], 0],
            [0.50, [-0.36, 1.00, 0.16], [-0.62, -0.62, 0.48], [0.61, 0, 0.79], 0],
            [0.86, [-0.12, 0.92, 0.42], [0.05, -0.64, 0.77], [0.99, 0, -0.06], 1],
            [1.10, [0.06, 0.94, 0.34], [0.62, -0.62, 0.48], [0.61, 0, -0.79], 0],
            [1.70, [-0.20, 0.96, 0.32], [0.10, -0.62, 0.78], [0.95, 0, -0.12], 0]
        ],
        cast: [
            [0.00, [-0.20, 1.02, 0.34], [0, 0.72, 0.69], [0, -0.69, 0.72], 0],
            [0.52, [-0.24, 1.44, 0.10], [0, 0.72, -0.69], [0, 0.69, 0.72], 0],
            [0.82, [-0.16, 1.30, 0.46], [0, 0.62, 0.78], [0, -0.78, 0.62], 2],
            [1.00, [-0.14, 1.16, 0.48], [0, 0.30, 0.95], [0, -0.95, 0.30], 0],
            [1.50, [-0.16, 1.04, 0.36], [0, 0.55, 0.83], [0, -0.83, 0.55], 0]
        ]
    };
    /* Aiming plays the movement from the first to the second time, by how far the weapon is drawn. pull: metres the string
       comes back; turns: the height of the shoulders, around which arms and weapon go up and down with the aim. */
    const AIM = { from: 0.15, drawn: 0.60, pull: 0.42, turns: 1.42 };
    /** Where in its movement whatever is aimed is. @param {number} power 0 to 1 @param {string} [type] the movement */
    function aimedAt(power, type) {
        return AIM.from + power * (((type && HOLDS[type]) || {}).drawn || AIM.drawn) - power * AIM.from;
    }
    /* How the arms hold what is aimed. turned: otherwise round in the fist than when carried, for overhand the thumb points to
       the back end; left, right: where the elbow points, if not down: of whoever draws a bow it is level with the arrow;
       swings: the arms go up and down with the aim, otherwise only the weapon tilts in the hand, or with still nothing at all;
       drawn: when it is drawn fully, if not at AIM.drawn. */
    const /** @type {Record<string, { swings?: boolean, still?: boolean, drawn?: number, turned?: number[], left?: number[], right?: number[] }>} */ HOLDS = {
        shoot: { swings: true, left: [1, 0.1, -0.5] },
        throw: { turned: [-2.4, -0.8], right: [-0.25, -0.8, 0.5] },
        cast: { still: true, drawn: 0.52 }
    };
    /* What the rest of the body does meanwhile. */
    const STANCE = { lx: 0.17, lz: 0.20, rx: -0.17, rz: -0.20, rt: 0.45, hy: 0.905 };
    function stance(values) {
        const p = pose(STANCE);
        for (const k in values) {
            p[k] = values[k];
        }
        return p;
    }
    const BODY = {
        shoot: [
            [0.00, stance({ hry: 0.30, sry: 0.30, nry: -0.55 })],
            [0.60, stance({ hry: 0.42, sry: 0.52, srx: -0.02, nry: -0.86, lx: 0.16, lz: -0.20, rx: -0.12, rz: 0.22, lt: 0.9, rt: 0.1 })],
            [1.15, stance({ srx: 0.04 })]
        ],
        thrust: [
            [0.00, stance({ srx: 0.10, alx: -0.3, el: -0.7 })],
            [0.30, stance({ hry: -0.24, sry: -0.34, hz: -0.06, nry: 0.50, alx: -0.6, el: -0.8 })],
            [0.52, stance({ hry: 0.16, sry: 0.26, srx: 0.24, hz: 0.10, hy: 0.86, nry: -0.30, alx: 0.2, alz: 0.3, el: -0.6, rp: 0.30 })],
            [1.00, stance({ srx: 0.10, alx: -0.3, el: -0.7 })]
        ],
        /* The free arm points at the game; it goes back as the other comes forward. */
        throw: [
            [0.00, stance({ hry: -0.20, sry: -0.20, nry: 0.36, alx: -0.8, el: -0.4 })],
            [0.60, stance({ hry: -0.22, sry: -0.20, srx: -0.10, hz: -0.06, nry: 0.40, alx: -1.35, alz: 0.30, el: -0.15, arx: -2.5, er: -1.3 })],
            [0.72, stance({ hry: 0.20, sry: 0.34, srx: 0.26, hz: 0.10, hy: 0.87, nry: -0.44, alx: 0.3, alz: 0.35, el: -0.5, arx: -1.6, er: -0.2, rp: 0.5 })],
            [1.20, stance({ srx: 0.08, alx: -0.1, arx: -0.3, er: -0.5 })]
        ],
        chop: [
            [0.00, stance({ srx: 0.14, nrx: -0.04 })],
            [0.62, stance({ hry: -0.38, sry: -0.52, srx: -0.02, srz: -0.10, hz: -0.07, hy: 0.915, nry: 0.72, lp: 0.12 })],
            [0.86, stance({ hry: 0.16, sry: 0.30, srx: 0.30, srz: 0.05, hz: 0.07, hy: 0.855, nry: -0.12, nrx: -0.16, rp: 0.30 })],
            [1.02, stance({ hry: 0.16, sry: 0.28, srx: 0.29, hz: 0.06, hy: 0.86, nry: -0.12, nrx: -0.14, rp: 0.25 })],
            [1.50, stance({ srx: 0.14, nrx: -0.04 })]
        ],
        smash: [
            [0.00, stance({ srx: 0.10, alx: -0.3, el: -0.6 })],
            [0.52, stance({ hry: -0.22, sry: -0.34, srx: -0.16, hz: -0.06, nry: 0.40, nrx: 0.06, alx: -0.40, alz: 0.28, el: -0.9 })],
            [0.80, stance({ hry: 0.14, sry: 0.30, srx: 0.32, hz: 0.08, hy: 0.85, nry: -0.18, nrx: -0.12, alx: 0.35, alz: 0.35, el: -0.5, rp: 0.25 })],
            [0.95, stance({ hry: 0.10, sry: 0.22, srx: 0.24, hz: 0.05, hy: 0.87, nrx: -0.10, alx: 0.2, alz: 0.30, el: -0.6 })],
            [1.40, stance({ srx: 0.10, alx: -0.3, el: -0.6 })]
        ],
        dig: [
            [0.00, stance({ srx: 0.22, nrx: 0.12 })],
            [0.45, stance({ srx: 0.16, hy: 0.92, nrx: 0.22 })],
            [0.72, stance({ srx: 0.62, hy: 0.80, hz: 0.02, nrx: 0.10 })],
            [1.25, stance({ srx: 0.72, hy: 0.74, hz: -0.10, nrx: 0.06 })],
            [1.62, stance({ srx: 0.38, hy: 0.86, hz: -0.05, nrx: 0.12 })],
            [1.88, stance({ srx: 0.26, sry: -0.50, hry: -0.28, hy: 0.89, nry: 0.10, nrx: 0.12 })],
            [2.50, stance({ srx: 0.22, nrx: 0.12 })]
        ],
        cut: [
            [0.00, stance({ srx: 0.10, nrx: -0.02, alx: -0.25, el: -0.55 })],
            [0.80, stance({ srx: 0.16, sry: 0.14, nrx: -0.10, alx: -0.75, alz: 0.30, el: -0.35 })],
            [1.45, stance({ srx: 0.30, sry: 0.08, nrx: 0.06, hy: 0.885, alx: -0.55, alz: 0.26, el: -0.55 })],
            [2.20, stance({ srx: 0.10, nrx: -0.02, alx: -0.25, el: -0.55 })]
        ],
        net: [
            [0.00, stance({ srx: 0.10, nrx: 0.06 })],
            [0.26, stance({ srx: -0.06, sry: -0.16, hz: -0.04, nrx: 0.20 })],
            [0.50, stance({ srx: 0.46, sry: 0.10, hz: 0.05, hy: 0.84, nrx: 0.06, rp: 0.20 })],
            [0.85, stance({ srx: 0.46, hz: 0.03, hy: 0.84, nrx: 0.12 })],
            [1.30, stance({ srx: 0.10, nrx: 0.06 })]
        ],
        hoe: [
            [0.00, stance({ srx: 0.14, nrx: 0.04 })],
            [0.48, stance({ hry: -0.18, sry: -0.28, srx: -0.10, hz: -0.05, nry: 0.32, nrx: 0.14 })],
            [0.86, stance({ hry: 0.08, sry: 0.16, srx: 0.55, hz: 0.04, hy: 0.84, nry: -0.10, nrx: 0.06, rp: 0.20 })],
            [1.10, stance({ hry: 0.04, sry: 0.06, srx: 0.50, hz: -0.03, hy: 0.85, nrx: 0.08 })],
            [1.60, stance({ srx: 0.14, nrx: 0.04 })]
        ],
        mow: [
            [0.00, stance({ srx: 0.24, nrx: 0.10 })],
            [0.50, stance({ hry: -0.34, sry: -0.46, srx: 0.26, hy: 0.885, nry: 0.50, nrx: 0.10 })],
            [0.86, stance({ hry: 0.02, sry: 0.06, srx: 0.32, hy: 0.87, nrx: 0.10 })],
            [1.10, stance({ hry: 0.32, sry: 0.46, srx: 0.26, hy: 0.885, nry: -0.40, nrx: 0.10 })],
            [1.70, stance({ srx: 0.24, nrx: 0.10 })]
        ],
        cast: [
            [0.00, stance({ srx: 0.04, alx: -0.3, el: -0.7 })],
            [0.52, stance({ hry: -0.20, sry: -0.28, srx: -0.12, hz: -0.06, nry: 0.40, alx: -0.6, el: -0.7 })],
            [0.82, stance({ hry: 0.08, sry: 0.12, srx: 0.18, hz: 0.07, hy: 0.88, alx: 0.1, alz: 0.3, el: -0.6 })],
            [1.50, stance({ srx: 0.04, alx: -0.3, el: -0.7 })]
        ]
    };
    /* Kneeling on the right knee, for everything done at the ground. */
    const KNEEL = { hy: 0.50, hz: -0.06, srx: 0.42, lx: 0.15, lz: 0.30, rx: -0.13, rz: -0.36, rp: 0.95, ry: 0.06, rt: 0.05, lt: 0.10, nrx: 0.16 };

    /* Sneaking: deep in the knees, leaning forward, eyes ahead. */
    const CROUCH = {
        hy: 0.615, hz: -0.10, srx: 0.70, nrx: -0.54, lx: 0.13, lz: 0.20, rx: -0.14, rz: -0.24, rp: 0.50, lt: 0.14, rt: 0.22, kl: 0.22, kr: 0.28,
        alx: -0.62, alz: 0.20, el: -0.95, arx: -0.50, arz: -0.22, er: -1.05
    };
    /* Between crouching and lying: on hands and knees. */
    const FOURS = {
        hy: 0.470, hz: -0.26, hrx: 0.95, srx: 0.30, nrx: -0.72, lx: 0.13, lz: -0.66, lp: 1.9, ly: 0.02, lt: 0, rx: -0.13, rz: -0.66, rp: 1.9, ry: 0.02, rt: 0,
        kl: 0.05, kr: 0.05, ihl: 1, hlx: 0.20, hly: 0.10, hlz: 0.36, ihr: 1, hrx_: -0.20, hry_: 0.10, hrz_: 0.36, wl: -0.9, wr: -0.9, lay: 0.6, stick: 0.4
    };
    /* Flat on the belly, propped on the forearms. */
    const PRONE = {
        hy: 0.150, hz: -0.36, hrx: 1.50, srx: -0.20, nrx: -0.72, lx: 0.13, lz: -1.16, ly: -0.025, lp: 2.75, lt: 0.35, rx: -0.13, rz: -1.16, ry: -0.025, rp: 2.75, rt: 0.35,
        kl: 0.05, kr: 0.05, ihl: 1, hlx: 0.15, hly: 0.06, hlz: 0.52, ihr: 1, hrx_: -0.15, hry_: 0.06, hrz_: 0.52, wl: 0, wr: 0, lay: 1, stick: 0
    };

    /* Sliding down on the backside: leaning back, legs ahead, hands behind on the ground. */
    const SLIDE = {
        hy: 0.150, hz: -0.22, hrx: -0.42, srx: -0.10, nrx: 0.42, lx: 0.17, lz: 0.56, ly: 0.06, lp: -0.45, rx: -0.15, rz: 0.38, ry: 0.05, rp: -0.25, lt: 0.25, rt: 0.25,
        kl: 0.22, kr: 0.26, ihl: 1, hlx: 0.44, hly: 0.14, hlz: -0.50, ihr: 1, hrx_: -0.42, hry_: 0.16, hrz_: -0.46, wl: 0.9, wr: 0.9, tilt: 1, stick: 0
    };
    /* Rolled up, rolling head over heels; the limbs fly about on top of it. */
    const TUMBLE = {
        hy: 0.50, hz: -0.10, hrx: 0.45, srx: 0.72, nrx: 0.45, lx: 0.16, ly: 0.12, lz: 0.22, lp: 0.6, rx: -0.15, ry: 0.02, rz: 0.10, rp: 0.7, kl: 0.30, kr: 0.34,
        alx: -1.3, alz: 0.45, el: -1.2, arx: -1.1, arz: -0.5, er: -1.3, stick: 0
    };
    /* Getting back on the feet after a tumble, after a slide. */
    const RISE = {
        tumble: [
            [0.00, PRONE], [0.45, PRONE],
            [0.95, FOURS],
            [1.30, { hy: 0.55, hz: -0.08, srx: 0.55, lx: 0.15, lz: 0.28, rx: -0.13, rz: -0.32, rp: 0.9, ry: 0.05, alx: -0.5, el: -0.6, arx: -0.2, er: -0.5 }],
            [1.65, {}]
        ],
        slide: [
            [0.00, SLIDE],
            [0.35, { hy: 0.42, hz: -0.16, hrx: 0.10, srx: 0.62, lx: 0.15, lz: 0.20, rx: -0.14, rz: 0.04, kl: 0.2, kr: 0.2, alx: -0.4, alz: 0.5, el: -0.4, arx: 0.4, arz: -0.4, er: -0.4 }],
            [0.80, {}]
        ]
    };
    ["tumble", "slide"].forEach(function (kind) {
        RISE[kind].forEach(function (key) {
            key[1] = pose(key[1]);
        });
    });

    /* Sitting on the ground, knees up, forearms on the knees. */
    const SIT = {
        hy: 0.150, hz: -0.24, hrx: -0.18, srx: 0.46, nrx: -0.10,
        lx: 0.15, lz: 0.27, rx: -0.15, rz: 0.22, lt: 0.22, rt: 0.22, kl: 0.20, kr: 0.20,
        ihl: 1, hlx: 0.10, hly: 0.45, hlz: 0.31, ihr: 1, hrx_: -0.13, hry_: 0.44, hrz_: 0.27, wl: -0.5, wr: -0.45, stick: 1
    };
    function sit(values) {
        const p = pose(SIT);
        for (const k in values) {
            p[k] = values[k];
        }
        return p;
    }
    const SIT_DOWN = [
        [0.00, pose()],
        [0.45, pose({ lz: 0.24, rz: 0.10, hy: 0.80, hz: -0.02, srx: 0.40, nrx: 0.12, alx: -0.30, arx: -0.25, el: -0.5, er: -0.5 })],
        [0.95, sit({ hy: 0.46, hz: -0.16, hrx: 0.05, srx: 0.62, nrx: 0.0, ihl: 0.8, hlx: 0.17, hly: 0.58, hlz: 0.24, ihr: 1, hrx_: -0.32, hry_: 0.16, hrz_: -0.36, wr: 0.6, wl: 0 })],
        [1.40, sit({ hy: 0.165, hrx: -0.24, srx: 0.30, ihl: 0.9, hlx: 0.15, hly: 0.50, hlz: 0.24, hrx_: -0.32, hry_: 0.09, hrz_: -0.46, wr: 0.9, sry: -0.16 })],
        [2.00, sit()]
    ];
    const SIT_TIME = 2.0, STAND_TIME = 1.5, LIE_TIME = 2.4;
    /* Upper side of what one sits or lies on, above the feet. */
    const MAT_TOP = 0.05, BED_TOP = 0.88;
    /** A pose lifted by h, feet and hands included. */
    function lifted(p, h) {
        ["hy", "ly", "ry", "hly", "hry_"].forEach(function (key) {
            p[key] += h;
        });
        return p;
    }
    /* On the edge of a bed, the feet dangling, hands beside the hips. */
    const EDGE = {
        hy: BED_TOP + 0.13, hz: -0.32, hrx: -0.10, srx: 0.20, nrx: 0.08, lx: 0.13, ly: 0.42, lz: 0.16, lp: 0.25, rx: -0.13, ry: 0.40, rz: 0.13, rp: 0.25, kl: 0.12, kr: 0.12,
        ihl: 1, hlx: 0.36, hly: BED_TOP + 0.09, hlz: -0.24, ihr: 1, hrx_: -0.36, hry_: BED_TOP + 0.09, hrz_: -0.24, wl: -0.9, wr: -0.9, stick: 0
    };
    const SIT_ON_BED = [
        [0.00, pose()],
        [0.60, pose({ hy: 0.86, hz: -0.14, hrx: 0.10, srx: 0.42, nrx: 0.05, lz: 0.10, rz: 0.04, ihl: 0.9, hlx: 0.36, hly: BED_TOP + 0.10, hlz: -0.26, ihr: 0.9, hrx_: -0.36, hry_: BED_TOP + 0.10, hrz_: -0.26, wl: -0.8, wr: -0.8 })],
        [1.20, pose(Object.assign({}, EDGE, { hy: BED_TOP + 0.15, hz: -0.24, srx: 0.34, ly: 0.20, lz: 0.10, ry: 0.16, rz: 0.06 }))],
        [2.00, pose(EDGE)]
    ];
    /** Lying down on something of height h, from sitting: keys over 0..1. */
    function lieDown(h, start) {
        return [[0.00, start]].concat([
            /* Leaning back onto the hands, the legs come up. */
            [0.32, { hy: 0.14, hz: -0.26, hrx: -0.50, srx: 0.22, nrx: 0.18, lx: 0.13, ly: 0.10, lz: 0.34, lp: -0.10, rx: -0.13, ry: 0.06, rz: 0.30, rp: -0.10, kl: 0.15, kr: 0.15,
                ihl: 1, hlx: 0.36, hly: 0.09, hlz: -0.62, ihr: 1, hrx_: -0.36, hry_: 0.09, hrz_: -0.62, wl: 0.6, wr: 0.6, stick: 0 }],
            /* Down onto the elbows, the legs stretch. */
            [0.64, { hy: 0.13, hz: -0.30, hrx: -1.02, srx: 0.20, nrx: 0.34, lx: 0.12, ly: 0.00, lz: 0.48, lp: -0.80, rx: -0.12, ry: 0.02, rz: 0.36, rp: -0.60, kl: 0.10, kr: 0.12,
                ihl: 1, hlx: 0.36, hly: 0.08, hlz: -0.52, ihr: 1, hrx_: -0.36, hry_: 0.08, hrz_: -0.52, wl: 0, wr: 0, stick: 0 }],
            [1.00, { hy: 0.13, hz: -0.32, hrx: -1.50, srx: 0.02, nrx: 0.20, lx: 0.12, ly: -0.03, lz: 0.50, lp: -1.20, lt: 0.35, rx: -0.12, ry: -0.03, rz: 0.48, rp: -1.20, rt: 0.35, kl: 0.10, kr: 0.12,
                ihl: 1, hlx: 0.08, hly: 0.27, hlz: -0.46, ihr: 1, hrx_: -0.34, hry_: 0.08, hrz_: -0.18, wl: 0, wr: 0, stick: 0 }]
        ].map(function (key) {
            return [key[0], lifted(pose(key[1]), h)];
        }));
    }
    const RESTS = {
        ground: { sit: SIT_DOWN, lie: lieDown(0, sit()), top: 0 },
        flat: { sit: SIT_DOWN, lie: lieDown(MAT_TOP, sit()), top: MAT_TOP },
        edge: { sit: SIT_ON_BED, lie: lieDown(BED_TOP, pose(EDGE)), top: BED_TOP }
    };

    const timing = {
        ACTIONS: ACTIONS, playing: playing, SIT_TIME: SIT_TIME, STAND_TIME: STAND_TIME, LIE_TIME: LIE_TIME, RESTS: RESTS,
        reachFor: reachFor, aimedAt: aimedAt, gait: gait, footPath: footPath, footwork: footwork
    };

    /* ---------- Figure ---------- */
    function create(THREE, parts, options) {
        const reduced = options && options.reducedMotion;
        const UPPER_ARM = -parts.elbowL.position.y, FOREARM = -parts.handL.position.y;
        const THIGH = -parts.kneeL.position.y, SHIN = -parts.footL.position.y;
        const ANKLE = 0.095, HAND = 0.108;   // ankle above the sole, wrist to the middle of the grip
        const V = THREE.Vector3, Q = THREE.Quaternion;
        const current = pose(), from = pose();
        let fade = 1, fadeTime = 0.2, state = "", phase = 0, speed = 0, lean = 0, turn = 0, lastFace = null;
        let dip = 0, dipSpeed = 0;
        const tool = { w: 0, p: new V(), q: new Q() };
        const toolRest = {};
        let slope = 0, across = 0, clock = 0;
        Object.keys(parts.handTools).forEach(function (type) {
            toolRest[type] = parts.handTools[type].rotation.x;
        });

        const v1 = new V(), v2 = new V(), v3 = new V(), axisX = new V(), axisY = new V(), axisZ = new V();
        const q1 = new Q(), q2 = new Q(), q3 = new Q(), qa = new Q(), e1 = new THREE.Euler(), m1 = new THREE.Matrix4();

        /**
         * Two-part limb: turns the upper and lower joint so that the end reaches
         * `to` (space of the upper joint's parent). bend: direction in which the
         * middle joint gives way; sign: +1 knees, -1 elbows. weight mixes with
         * the angles already set.
         */
        function limb(upper, lower, l1, l2, to, bend, sign, weight) {
            v1.copy(to).sub(upper.position);
            const d = clamp(v1.length(), Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.002);
            v1.normalize();
            const a = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
            const b = Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
            v2.copy(bend).addScaledVector(v1, -bend.dot(v1));
            if (v2.lengthSq() < 1e-6) {
                v2.set(0, 0, sign);
            }
            v2.normalize();
            axisY.copy(v1).multiplyScalar(-Math.cos(a)).addScaledVector(v2, -Math.sin(a)).normalize();
            axisX.crossVectors(v2, v1).multiplyScalar(sign).normalize();
            axisZ.crossVectors(axisX, axisY);
            q1.setFromRotationMatrix(m1.makeBasis(axisX, axisY, axisZ));
            if (weight >= 0.999) {
                upper.quaternion.copy(q1); lower.quaternion.setFromAxisAngle(v3.set(1, 0, 0), sign * b); return;
            }
            upper.quaternion.slerp(q1, weight);
            lower.quaternion.slerp(q2.setFromAxisAngle(v3.set(1, 0, 0), sign * b), weight);
        }

        function idle(t, input) {
            const b = Math.sin(t * 1.6), shift = Math.sin(t * 0.31) + 0.4 * Math.sin(t * 0.83);
            const look = Math.sin(t * 0.23) + 0.6 * Math.sin(t * 0.57 + 1);
            return pose({
                hx: shift * 0.016, hy: 0.954 - Math.abs(shift) * 0.004, hrz: shift * 0.022, hry: shift * 0.03,
                srx: 0.03 + b * 0.008, srz: -shift * 0.026, sry: -shift * 0.02 + look * 0.03,
                nry: look * 0.22, nrx: Math.sin(t * 0.41) * 0.05, nrz: shift * 0.012,
                alx: 0.02 + b * 0.012, alz: 0.13 + b * 0.008, el: -0.26 + b * 0.02,
                arx: input.carrying ? -0.12 : 0.02 + b * 0.012, arz: -0.13 - b * 0.008, er: input.carrying ? -0.52 : -0.28,
                breath: b
            });
        }

        function moving(input, g) {
            const b = input.brake || 0;
            /* Braking downhill: short steps, the feet longer on the ground. */
            if (b > 0) {
                const share = 1 - 0.38 * b, duty = mix(g.duty, 0.52, b); g = { stride: g.stride * share, duty: duty, contact: g.stride * share * duty, run: g.run * (1 - 0.65 * b) };
            }
            const p = striding(input, g);
            if (b > 0) {
                leanBack(p, b);
            }
            if (input.wobble > 0.15) {
                flail(p, smooth(0.15, 1, input.wobble));
            }
            return p;
        }
        /** Weight behind the feet, deep in the knees, heels first, arms out for balance. */
        function leanBack(p, b) {
            p.srx -= 0.20 * b; p.hrx -= 0.10 * b; p.nrx += 0.16 * b;
            p.hy -= 0.115 * b; p.hz -= 0.13 * b;
            p.lz += 0.07 * b; p.rz += 0.07 * b; p.lp = mix(p.lp, p.lp * 0.5 - 0.26, b); p.rp = mix(p.rp, p.rp * 0.5 - 0.26, b);
            p.lx += 0.035 * b; p.rx -= 0.035 * b; p.lt += 0.16 * b; p.rt += 0.16 * b; p.kl += 0.12 * b; p.kr += 0.12 * b;
            p.alz = mix(p.alz, 0.80, b * 0.85); p.arz = mix(p.arz, -0.80, b * 0.85);
            p.alx = mix(p.alx, p.alx * 0.45 - 0.12, b); p.arx = mix(p.arx, p.arx * 0.45 - 0.12, b);
            p.el = mix(p.el, -0.55, b * 0.8); p.er = mix(p.er, -0.55, b * 0.8);
        }
        /** Arms circling on the way to losing balance. */
        function flail(p, w) {
            const c = clock * 11;
            p.alx += Math.sin(c) * 0.75 * w; p.alz += (0.45 + Math.cos(c) * 0.35) * w; p.arx += Math.sin(c + 2.2) * 0.75 * w; p.arz -= (0.45 + Math.cos(c + 2.2) * 0.35) * w;
            p.srz += Math.sin(clock * 6.5) * 0.14 * w; p.srx += Math.sin(clock * 5.1) * 0.10 * w;
        }
        function sliding(t) {
            const p = pose(SLIDE), a = Math.sin(t * 17), b = Math.sin(t * 11 + 1);
            p.hy += Math.abs(a) * 0.012; p.srx += b * 0.05; p.srz = Math.sin(t * 4.3) * 0.12; p.hrz = -p.srz * 0.4;
            p.ly += Math.max(0, a) * 0.05; p.ry += Math.max(0, -a) * 0.05; p.lz += b * 0.04; p.rz -= b * 0.05;
            /* One arm keeps up in the air now and then. */
            p.ihl = 1 - smooth(0.2, 0.7, Math.sin(t * 2.7)); p.alx = -0.6 + b * 0.4; p.alz = 1.25; p.el = -0.5;
            return p;
        }
        function tumbling(t) {
            const p = pose(TUMBLE), a = Math.sin(t * 7.3), b = Math.sin(t * 9.1 + 1.3), c = Math.sin(t * 5.7 + 2);
            p.lz += a * 0.20; p.ly += b * 0.10; p.rz -= b * 0.22; p.ry += a * 0.10; p.srz = c * 0.22; p.sry = a * 0.25; p.hry = -a * 0.12;
            p.alx += b * 0.9; p.alz += Math.max(0, c) * 0.9; p.arx += c * 0.9; p.arz -= Math.max(0, a) * 0.9; p.el += c * 0.6; p.er += a * 0.6;
            return p;
        }
        function striding(input, g) {
            const l = footPath(g, phase), r = footPath(g, phase + 0.5), c = 2 * Math.PI * phase, run = g.run;
            const fast = smooth(6.5, 9.2, speed), wade = input.wading ? 1 : 0;
            /* The left leg is in front at phase 0. */
            const swing = Math.cos(c - 0.25), bob = Math.cos(2 * c + mix(-0.5, 0.35 - g.duty * 2 * Math.PI, run));
            const side = Math.sin(c + 0.4), arm = mix(0.42, 0.72 + fast * 0.25, run), carry = input.carrying ? 0.55 : 1;
            return pose({
                hy: mix(0.915, 0.885, run) + bob * mix(-0.018, -0.034, run) - Math.abs(slope) * 0.05,
                hx: side * mix(0.020, 0.008, run), hz: 0,
                hry: -swing * mix(0.10, 0.16, run), hrz: side * mix(0.045, 0.055, run), hrx: run * 0.10 + slope * 0.12,
                srx: mix(0.04, 0.07 + fast * 0.12, run) + slope * 0.26, sry: swing * mix(0.20, 0.36, run), srz: -side * mix(0.045, 0.04, run) - lean,
                nrx: -run * 0.10 - fast * 0.08 - slope * 0.22, nry: -swing * mix(0.10, 0.20, run), nrz: lean * 0.6,
                lx: mix(0.085, 0.060, run), lz: l.z, ly: l.y * (1 + wade * 0.5), lp: l.pitch, lt: 0.10,
                rx: -mix(0.085, 0.060, run), rz: r.z, ry: r.y * (1 + wade * 0.5), rp: r.pitch, rt: 0.10,
                kl: 0.06, kr: 0.06,
                alx: swing * arm + run * 0.12, alz: mix(0.12, 0.17, run) + wade * 0.35, aly: run * 0.25,
                el: -mix(0.30, 1.45, run) - Math.max(0, -swing) * mix(0.22, 0.35, run),
                arx: -swing * arm * carry + run * 0.12 - (input.carrying ? 0.12 : 0), arz: -mix(0.12, 0.17, run) - wade * 0.35, ary: -run * 0.25,
                er: -mix(input.carrying ? 0.5 : 0.30, input.carrying ? 1.15 : 1.45, run) - Math.max(0, swing) * mix(0.22, 0.35, run) * carry,
                breath: Math.sin(clock * 3.4) * run
            });
        }

        const feet = footwork();
        /** Turning on the spot: the head leads, the feet step after the body. */
        function steppingAround(p, dt, face, w) {
            const f = feet.update(dt, face, turn), middle = (f.l + f.r) / 2, lead = clamp(turn * 0.11, -0.5, 0.5) * w;
            function around(name, angle) {
                const c = Math.cos(angle * w), s = Math.sin(angle * w), x = p[name + "x"], z = p[name + "z"];
                p[name + "x"] = x * c + z * s; p[name + "z"] = z * c - x * s;
            }
            around("l", f.l); around("r", f.r);
            p.lt += f.l * w; p.rt -= f.r * w; p.kl += f.l * 0.6 * w; p.kr -= f.r * 0.6 * w;
            p.ly += f.liftL * 0.075 * w; p.ry += f.liftR * 0.075 * w;
            /* The heel comes off first, the sole is set down flat. */
            p.lp += f.liftL * (1 - f.step) * 0.75 * w; p.rp += f.liftR * (1 - f.step) * 0.75 * w;
            /* The weight goes over the standing leg; the pelvis stays with the feet. */
            p.hx += (f.liftR - f.liftL) * 0.028 * w; p.hrz += (f.liftR - f.liftL) * 0.035 * w; p.hy -= (f.liftL + f.liftR) * 0.012 * w;
            p.hry += middle * 0.45 * w; p.sry += lead * 0.35 - middle * 0.45 * w; p.nry += lead * 0.65;
            p.alx += (f.liftR - f.liftL) * 0.10 * w; p.arx += (f.liftL - f.liftR) * 0.10 * w;
        }

        /** Steps of somebody sneaking or crawling. */
        function lowGait(low) {
            return low > 1.5 ? { stride: 0.95, duty: 0.6, contact: 0.57, run: 0 } : { stride: 1.45, duty: 0.60, contact: 0.87, run: 0 };
        }
        function crouched(t, input, walking) {
            const b = Math.sin(t * 1.7), look = Math.sin(t * 0.43) + 0.6 * Math.sin(t * 0.91 + 1), p = pose(CROUCH);
            p.srx += b * 0.012; p.nry = look * 0.24; p.breath = b;
            if (input.carrying) {
                p.arx = -0.34; p.er = -0.85;
            }
            if (walking <= 0) {
                return p;
            }
            const g = lowGait(1), l = footPath(g, phase), r = footPath(g, phase + 0.5), c = 2 * Math.PI * phase, swing = Math.cos(c - 0.25), side = Math.sin(c + 0.4);
            const q = pose(CROUCH);
            q.hy = 0.675 + Math.cos(2 * c - 0.5) * 0.012; q.hx = side * 0.028; q.hry = -swing * 0.13; q.hrz = side * 0.04;
            q.srx = 0.78 + slope * 0.2; q.sry = swing * 0.17; q.srz = -side * 0.04 - lean; q.nry = -swing * 0.04 + look * 0.10; q.nrx = -0.60;
            /* Placed softly: toes first, lifted higher than in a stroll. */
            q.lx = 0.11; q.lz = l.z - 0.04; q.ly = l.y * 1.15; q.lp = l.contact ? Math.max(0.06, l.pitch) : l.pitch * 0.8 + 0.12;
            q.rx = -0.11; q.rz = r.z - 0.04; q.ry = r.y * 1.15; q.rp = r.contact ? Math.max(0.06, r.pitch) : r.pitch * 0.8 + 0.12;
            q.alx = -0.62 + swing * 0.24; q.arx = p.arx - swing * (input.carrying ? 0.08 : 0.24); q.er = p.er;
            return blend({}, p, q, walking);
        }
        function lying(t, _input, walking) {
            const b = Math.sin(t * 1.4), look = Math.sin(t * 0.37) + 0.6 * Math.sin(t * 0.83 + 2), p = pose(PRONE);
            p.srx += b * 0.010; p.nry = look * 0.26; p.breath = b;
            if (walking <= 0) {
                return p;
            }
            /* Opposite arm and leg: reach and draw up the knee, then pull and push. */
            function limbAt(k) {
                k -= Math.floor(k);
                if (k < 0.6) {
                    return { along: 1 - k / 0.6, up: 0 };
                }
                const u = (k - 0.6) / 0.4;
                return { along: u * u * (3 - 2 * u), up: Math.sin(u * Math.PI) };
            }
            const a = limbAt(phase), o = limbAt(phase + 0.5), sway = a.along - o.along, q = pose(PRONE);
            q.hx = -sway * 0.025; q.hrz = sway * 0.10; q.hry = -sway * 0.10; q.hy = 0.158 + (a.up + o.up) * 0.008; q.sry = sway * 0.10; q.srz = -sway * 0.16; q.nrz = sway * 0.08; q.nry = look * 0.10;
            q.hlx = 0.16 + a.up * 0.04; q.hlz = 0.10 + a.along * 0.56; q.hly = 0.06 + a.up * 0.07;
            q.hrx_ = -0.16 - o.up * 0.04; q.hrz_ = 0.10 + o.along * 0.56; q.hry_ = 0.06 + o.up * 0.07;
            q.lz = -1.17 + o.along * 0.36; q.lx = 0.13 + o.along * 0.11; q.kl = 0.05 + o.along * 1.3; q.ly = -0.02 + o.up * 0.02; q.lt = 0.35 + o.along * 0.5;
            q.rz = -1.17 + a.along * 0.36; q.rx = -0.13 - a.along * 0.11; q.kr = 0.05 + a.along * 1.3; q.ry = -0.02 + a.up * 0.02; q.rt = 0.35 + a.along * 0.5;
            return blend({}, p, q, walking);
        }
        /** From upright (0) over crouched (1) and hands and knees to lying (2). */
        function lowered(p, low, t, input, pace) {
            const walking = smooth(0.05, 0.6, pace);
            if (low <= 1) {
                return blend({}, p, crouched(t, input, walking), smooth(0, 1, low));
            }
            if (low < 1.5) {
                return blend({}, crouched(t, input, walking), pose(FOURS), smooth(1, 1.5, low));
            }
            return blend({}, pose(FOURS), lying(t, input, walking), smooth(1.5, 2, low));
        }

        function airborne(vy) {
            const up = smooth(-3, 5, vy);
            return pose({
                hy: 0.96, srx: mix(0.16, 0.02, up), hrx: mix(0.10, -0.04, up), nrx: mix(0.22, -0.08, up),
                lx: 0.11, ly: mix(0.10, 0.34, up), lz: mix(0.16, 0.26, up), lp: mix(0.25, 0.35, up),
                rx: -0.11, ry: mix(0.06, 0.16, up), rz: mix(-0.06, -0.30, up), rp: mix(0.35, 0.95, up),
                alx: mix(-0.55, -1.25, up), alz: mix(0.85, 0.35, up), el: mix(-0.6, -0.9, up),
                arx: mix(-0.35, 0.35, up), arz: -mix(0.85, 0.40, up), er: mix(-0.6, -0.8, up), stick: 0
            });
        }

        /* Hip frame to body frame for the swimming legs. */
        function kickFoot(p, name, x, y, z, pitch) {
            v1.set(x, y, z).applyEuler(e1.set(p.hrx, p.hry, p.hrz)).add(v2.set(p.hx, p.hy, p.hz));
            p[name + "x"] = v1.x; p[name + "y"] = v1.y - ANKLE; p[name + "z"] = v1.z; p[name + "p"] = pitch + p.hrx;
        }
        function swimming(t, input) {
            const forward = smooth(0.4, 2.2, speed), dive = input.diving ? 1 : 0;
            /* Upright: treading water with sculling hands and a slow cycling kick. */
            const a = t * 3.6, up = pose({
                hy: 0.50 + Math.sin(t * 1.9) * 0.02, hz: -0.06, hrx: 0.20, srx: 0.06, nrx: -0.24, hry: Math.sin(a * 0.5) * 0.06,
                alx: -0.95 + Math.sin(a) * 0.14, alz: 0.95 + Math.cos(a) * 0.35, aly: 0.35, el: -0.75 + Math.sin(a) * 0.12,
                arx: -0.95 + Math.sin(a + 0.4) * 0.14, arz: -0.95 - Math.cos(a + 0.4) * 0.35, ary: -0.35, er: -0.75 + Math.sin(a + 0.4) * 0.12,
                stick: 0, kl: 0.35, kr: 0.35
            });
            kickFoot(up, "l", 0.16, -0.68 + Math.sin(a) * 0.12, 0.10 + Math.cos(a) * 0.20, 0.5 + Math.sin(a) * 0.3);
            kickFoot(up, "r", -0.16, -0.68 - Math.sin(a) * 0.12, 0.10 - Math.cos(a) * 0.20, 0.5 - Math.sin(a) * 0.3);
            /* Forward: crawl at the surface, a wide breaststroke below it. */
            const c = t * 4.4, kick = Math.sin(t * 13) * 0.13, roll = Math.sin(c) * 0.36 * (1 - dive);
            const flat = pose({
                hy: mix(0.80, 0.95, dive), hz: -0.10, hrx: mix(1.42, 1.48 - clamp(input.vy * 0.28, -0.6, 0.6), dive), hrz: 0, hry: roll,
                srx: -0.10, nrx: mix(-0.50, -0.42, dive), nry: Math.max(0, Math.sin(c + 0.6)) * 0.75 * (1 - dive), stick: 0, kl: 0.02, kr: 0.02
            });
            kickFoot(flat, "l", 0.09, -0.80, kick, 1.05);
            kickFoot(flat, "r", -0.09, -0.80, -kick, 1.05);
            function crawl(p, arm, elbow, side, s) {
                /* One turn of the arm: reach ahead, pull under the body, over the water. */
                const k = s / (2 * Math.PI), f = k - Math.floor(k), over = smooth(0.55, 0.70, f) * (1 - smooth(0.86, 1, f));
                p[arm + "x"] = -Math.PI + 0.10 + 2 * Math.PI * (f < 0.55 ? f / 0.55 * 0.5 : 0.5 + (f - 0.55) / 0.45 * 0.5) * 1;
                p[arm + "z"] = side * (0.10 + over * 0.55);
                p[elbow] = f < 0.55 ? -Math.sin(f / 0.55 * Math.PI) * 0.95 : -over * 1.35 - 0.08;
            }
            if (dive) {
                const s = (t * 0.62) % 1, pull = smooth(0.30, 0.62, s) - smooth(0.70, 1, s), glide = 1 - pull;
                flat.alx = -mix(1.0, 3.0, glide); flat.arx = flat.alx;
                flat.alz = mix(0.55, 0.12, glide) + Math.sin(pull * Math.PI) * 0.65; flat.arz = -flat.alz;
                flat.el = flat.er = -0.12 - Math.sin(pull * Math.PI) * 0.7;
            } else {
                crawl(flat, "al", "el", 1, c);
                crawl(flat, "ar", "er", -1, c + Math.PI);
            }
            return blend({}, up, flat, forward);
        }

        /**
         * On a wall: hands and feet hold while the body rises past them, then
         * reach for the next hold. way and side are the metres climbed so far,
         * radius that of a trunk to hold around. holds: where hands and feet are (climb-holds.js), if they are known.
         */
        function climbing(/** @type {any} */ climb, /** @type {number} */ t, /** @type {any} */ holds, /** @type {boolean} */ torch) {
            function hold(k) {
                /* 0..1 down the hold (0.68 of the stride), then up again off the wall. */
                k -= Math.floor(k);
                const free = smooth(0.68, 1, k);
                return { y: k < 0.68 ? 1 - k / 0.68 : free, off: Math.sin(free * Math.PI) };
            }
            const k = climb.way / 0.84 + Math.abs(climb.side) / 1.1, a = hold(k), b = hold(k + 0.5), sway = (a.y - b.y), breath = Math.sin(t * 2.1);
            let hand = 0.24, foot = 0.17, handZ = 0.20, footZ = 0.10;
            if (climb.radius) {
                const r = climb.radius;
                hand = Math.min(hand, r * 0.95 + 0.02); foot = Math.min(foot, r * 0.8 + 0.05);
                handZ = 0.27 + r - Math.sqrt(Math.max(0, r * r - hand * hand));
                footZ = 0.14 + Math.min(0.12, r - Math.sqrt(Math.max(0, r * r - foot * foot)));
            }
            /* The right hand picks something above. */
            const pick = climb.pick ? Math.sin(Math.PI * clamp(climb.pick.t, 0, 1)) : 0;
            if (holds) {
                return holdingOn(holds, breath, pick, torch);
            }
            return pose({
                hx: -sway * 0.035, hy: 0.93, hz: -0.10, hrx: 0.10, hrz: sway * 0.09, srx: 0.06, srz: -sway * 0.07, nrx: -0.34, nry: sway * 0.12,
                lx: foot, ly: 0.04 + b.y * 0.50, lz: footZ - b.off * 0.10, lp: -0.10, lt: 0.35, kl: 0.75,
                rx: -foot, ry: 0.04 + a.y * 0.50, rz: footZ - a.off * 0.10, rp: -0.10, rt: 0.35, kr: 0.75, stick: 0,
                ihl: 1, hlx: hand, hly: 1.34 + a.y * 0.50, hlz: handZ - a.off * 0.12, wl: -0.5,
                ihr: 1, hrx_: -hand - pick * 0.12, hry_: mix(1.34 + b.y * 0.50, 2.05, pick), hrz_: handZ - b.off * 0.12 - pick * 0.05, wr: -0.5,
                breath: breath
            });
        }

        /** Knees keep this far from the stone, metres; how far apart they go at least and at most, and how much of that the toes follow. */
        const KNEE = 0.10, APART = { least: 0.32, most: 1.2 }, TOES = 0.6;
        /**
         * A leg on the rock: the knee forward as far as the stone lets it, the rest of the bend to the side, the toes after the knee.
         * @param {any} hold from ClimbHolds @param {number} side 1 left @param {number} hx @param {number} hy @param {number} hz the hips
         */
        function footOn(hold, side, hx, hy, hz) {
            const rays = InselAdventure.HoldRays, at = hold.at;
            let apart = 0.68;
            const hip = parts.legL.position;
            if (hold.room != null) {
                const dx = at.x - hx - side * Math.abs(hip.x), dy = at.y - hy - hip.y, dz = at.z - hz, d = clamp(Math.hypot(dx, dy, dz), 0.1, THIGH + SHIN - 0.002);
                const cos = clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1), bend = THIGH * Math.sqrt(1 - cos * cos);
                /* The knee is on a circle around the line from hip to ankle. */
                apart = Math.acos(clamp((hold.room - KNEE - hz - dz / d * THIGH * cos) / Math.max(bend, 0.02), Math.cos(APART.most), Math.cos(APART.least)));
            }
            const turn = apart * TOES;
            /* The ball of the foot stays where it stands. */
            return { knee: apart, turn: turn, x: at.x - (hold.n ? side * rays.BALL * Math.sin(turn) : 0), z: at.z + (hold.n ? rays.BALL * (1 - Math.cos(turn)) : 0), pitch: hold.n ? rays.pitch(hold.n) : hold.room != null ? rays.HANGS : -0.10 };
        }

        /**
         * Every hand and foot on its own hold, the hips over the lower foot and close to the stone.
         * @param {any} holds @param {number} breath @param {number} pick @param {boolean} [torch] in the left hand
         */
        function holdingOn(holds, breath, pick, torch) {
            const a = holds.handL, b = holds.handR, l = holds.footL, r = holds.footR, sway = clamp(a.at.y - b.at.y, -0.5, 0.5), feet = clamp((l.at.y + r.at.y) / 2 - 0.30, -0.12, 0.14);
            const hy = 0.96 + feet * 0.4, hx = clamp((l.at.x + r.at.x) * 0.25, -0.06, 0.06) - sway * 0.035, left = footOn(l, 1, hx, hy, holds.hips), right = footOn(r, -1, hx, hy, holds.hips);
            if (a.n) {
                palms.L.copy(a.n);
            }
            if (b.n) {
                palms.R.copy(b.n);
            }
            return pose({
                hx: hx, hy: hy, hz: holds.hips, hrx: 0.10, hrz: sway * 0.10, srx: holds.pitch - 0.10, srz: -sway * 0.09,
                nrx: -0.30 - holds.pitch * 0.5, nry: sway * 0.16,
                lx: left.x, ly: l.at.y - ANKLE, lz: left.z, lp: left.pitch, lt: left.turn, kl: left.knee,
                rx: right.x, ry: r.at.y - ANKLE, rz: right.z, rp: right.pitch, rt: right.turn, kr: right.knee, stick: 0, frog: 1,
                ihl: 1, hlx: a.at.x, hly: a.at.y, hlz: a.at.z, wl: -0.5,
                /* The right hand picks something above. */
                ihr: 1, hrx_: mix(b.at.x, b.at.x - 0.12, pick), hry_: mix(b.at.y, 2.05, pick), hrz_: b.at.z - pick * 0.05, wr: -0.5,
                pl: a.n && !torch ? 1 : 0, pr: b.n ? 1 - pick : 0, breath: breath
            });
        }

        /**
         * Over a ledge: hanging by the hands, then propped on them, then a foot
         * is on top. h: height of the edge above the feet, d: distance to it.
         * grips: where hands and feet find the edge (LedgePull.grips) in the space of the body; without them it is straight.
         */
        function pullingUp(/** @type {any} */ pull, /** @type {any} */ grips) {
            const h = pull.h, d = pull.d, propped = smooth(1.25, 0.90, h), step = smooth(0.96, 0.66, h), follow = smooth(0.40, 0.04, h);
            const bent = propped * smooth(-0.05, 0.40, h), kick = Math.sin(h * 9) * (1 - step), hands = smooth(0.22, 0.60, h);
            const a = grips ? grips.handL : { x: 0.23, y: h, z: d }, b = grips ? grips.handR : { x: -0.23, y: h, z: d };
            const left = Math.max(grips ? grips.footL.y : h, 0), right = Math.max(grips ? grips.footR.y : h, 0), up = grips ? 0 : mix(-0.05, 0.08, propped), over = grips ? 0 : mix(-0.03, 0.08, propped);
            if (grips) {
                palms.L.copy(grips.up); palms.R.copy(grips.up);
            }
            return pose({
                hy: 0.93 - bent * 0.10, hz: -0.06 - bent * 0.10, hrx: bent * 0.35, hrz: step * (1 - follow) * -0.08, srx: 0.04 + bent * 0.62, sry: (step - follow) * 0.12,
                nrx: mix(-0.55, -0.42, propped) * smooth(0, 0.5, h),
                /* The left foot climbs the rock and is set onto the edge, the right one is drawn after it. */
                lx: 0.13, ly: mix(0.22 + kick * 0.14, left, step) + Math.sin(Math.PI * step) * 0.10, lz: mix(d - 0.17, d + 0.28, step), lp: mix(0.35, 0, step), lt: 0.2, kl: 0.45,
                rx: -0.13, ry: mix(0.12 - kick * 0.12, right, follow) + Math.sin(Math.PI * follow) * 0.20, rz: mix(Math.max(d - 0.18, -0.35), d + 0.44, smooth(0.35, 1, follow)),
                rp: 0.45 + step * 0.5 - follow * 0.95, rt: 0.2, kr: 0.35, stick: 0,
                ihl: hands, hlx: a.x, hly: a.y + up, hlz: a.z + over, pl: grips ? hands : 0, pr: grips ? hands : 0, wl: mix(-0.3, -1.1, propped) * hands,
                ihr: hands, hrx_: b.x, hry_: b.y + up, hrz_: b.z + over, wr: mix(-0.3, -1.1, propped) * hands,
                breath: 0.6
            });
        }

        function sitting(rest, t) {
            const b = Math.sin(t * 1.3);
            let p;
            const look = Math.sin(t * 0.19) + 0.6 * Math.sin(t * 0.47 + 2);
            const way = RESTS[rest.on] || RESTS.ground;
            if (rest.lay > 0) {
                /* Lying: the chest rises and falls, the head sinks to one side in sleep. */
                p = along(way.lie, rest.lay);
                const still = smooth(0.8, 1, rest.lay);
                p.hly += b * 0.008 * still; p.nry += rest.asleep * 0.38 * still;
                p.breath = b * (1 + still);
                return p;
            }
            if (rest.leaving) {
                p = along(way.sit, SIT_TIME * (1 - smooth(0, 1, rest.t / STAND_TIME)));
            } else {
                p = along(way.sit, Math.min(rest.t, SIT_TIME));
            }
            const calm = rest.leaving ? 0 : smooth(SIT_TIME - 0.5, SIT_TIME + 1, rest.t);
            p.srx += b * 0.014 * calm; p.hly += b * 0.006 * calm; p.hry_ += b * 0.006 * calm;
            p.nry += look * 0.26 * calm * (1 - rest.asleep); p.nrx += calm * (Math.sin(t * 0.37) * 0.05 + rest.asleep * 0.55);
            p.srx += rest.asleep * 0.22 * calm;
            p.breath = b;
            return p;
        }

        /** Work at the ground or at hand height; h: height of the thing. */
        function handWork(action, t) {
            const a = ACTIONS[action.type], h = action.height == null ? 0.05 : action.height;
            const reach = smooth(0, a.impact * 0.85, t) * (1 - smooth(Math.max(a.free, a.impact + 0.1), a.duration, t));
            const low = 1 - smooth(0.35, 1.0, h);
            const p = blend({}, pose({ srx: 0.10 }), blend({}, pose({ srx: 0.12, lz: 0.14, rz: -0.12, hy: 0.93, nrx: -0.05 }), pose(KNEEL), low), reach);
            const z = clamp(action.distance == null ? 0.52 : action.distance, 0.34, 0.60), grab = smooth(a.impact * 0.45, a.impact, t) * (1 - smooth(a.impact + 0.12, a.duration * 0.92, t));
            p.ihr = grab; p.hrx_ = -0.06; p.hry_ = clamp(h + 0.10, 0.10, 1.85); p.hrz_ = z;
            p.wr = -0.25;
            p.nrx += 0.12 * reach * low - (1 - low) * 0.15 * reach * smooth(1.3, 1.8, h);
            if (action.type === "plant" || action.type === "scoop") {
                p.ihl = grab; p.hlx = 0.08; p.hly = p.hry_; p.hlz = z;
                /* Pressing the soil down with both hands. */
                if (action.type === "plant" && t > a.impact) {
                    const press = Math.sin((t - a.impact) * 15) * 0.025; p.hly += press; p.hry_ -= press;
                }
            } else {
                /* The free hand rests on the raised knee. */
                p.ihl = reach * low; p.hlx = 0.17; p.hly = 0.56; p.hlz = 0.24;
            }
            if (action.type === "scoop") {
                /* Both hands to the mouth. */
                const sip = smooth(1.02, 1.42, t) * (1 - smooth(1.95, 2.25, t)), dipped = grab;
                p.ihl = p.ihr = Math.max(dipped, sip);
                p.hly = p.hry_ = mix(p.hry_, 1.00, sip); p.hlz = p.hrz_ = mix(z, 0.42, sip);
                p.hlx = mix(0.07, 0.045, sip); p.hrx_ = -p.hlx; p.wl = p.wr = -0.5 * sip;
                p.nrx += sip * -0.10;
            }
            return p;
        }

        /** Hand to the mouth on top of whatever the legs do. */
        function handToMouth(p, action, t) {
            const a = ACTIONS[action.type], w = smooth(0, 0.45, t) * (1 - smooth(a.duration - 0.5, a.duration, t));
            const tilt = action.type === "drink" ? smooth(0.55, 1.0, t) * (1 - smooth(1.35, 1.6, t)) : 0;
            const chew = action.type === "eat" ? Math.sin(t * 13) * 0.02 : 0;
            /* With a tool in the right hand the left one is used. */
            const left = action.left, sway = p.sry;
            const x = (left ? 1 : -1) * 0.045 + Math.sin(sway + p.hry) * 0.15, y = p.hy + 0.585 * Math.cos(Math.max(0, p.srx - 0.2)) + tilt * 0.03, z = p.hz + 0.20 + Math.sin(p.srx + p.hrx) * 0.6;
            if (left) {
                p.ihl = w; p.hlx = x; p.hly = y; p.hlz = z; p.wl = -0.5 * w;
            } else {
                p.ihr = w; p.hrx_ = x; p.hry_ = y; p.hrz_ = z; p.wr = -0.5 * w;
            }
            p.nrx = mix(p.nrx, -tilt * 0.36 + chew + 0.06, w); p.nry = mix(p.nry, 0, w);
        }

        function toolAt(keys, t, outP, outQ) {
            let i = 1;
            while (i < keys.length - 1 && keys[i][0] < t) {
                i++;
            }
            const a = keys[i - 1], b = keys[i];
            let u = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
            u = b[4] === 2 ? u : b[4] === 1 ? u * u : u * u * (3 - 2 * u);
            outP.set(mix(a[1][0], b[1][0], u), mix(a[1][1], b[1][1], u), mix(a[1][2], b[1][2], u));
            frame(a, qa); frame(b, outQ);
            outQ.copy(qa.slerp(outQ, u));
        }
        function frame(key, out) {
            axisY.fromArray(key[2]).normalize();
            axisZ.fromArray(key[3]).addScaledVector(axisY, -axisY.dot(axisZ)).normalize();
            axisX.crossVectors(axisY, axisZ);
            out.setFromRotationMatrix(m1.makeBasis(axisX, axisY, axisZ));
        }

        let roll = 0, skidding = null, skidTime = 0;
        const ROLL_CENTRE = 0.52;
        /** Keeps track of sliding, tumbling and getting up; the roll ends upright. */
        function followSkid(dt, input) {
            const skid = input.skid || null;
            if (skid !== skidding) {
                if (skid === "up") {
                    risen = skidding === "tumble" ? "tumble" : "slide"; roll = MathUtils.turn(0, roll);
                }
                skidding = skid; skidTime = 0;
            }
            skidTime += dt;
            if (skid === "tumble") {
                roll += dt * clamp(speed / 0.62, 3, 11);
            } else if (roll) {
                roll = MathUtils.turn(0, roll); roll -= clamp(roll, -dt * 9, dt * 9);
            }
        }
        let risen = "slide";
        const hipsQ = new Q(), spineQ = new Q(), ground = [0, 0];
        /** Writes a pose to the joints. */
        function apply(p, input, dt) {
            /* Whoever lies rests on the slope with the whole body. */
            parts.body.rotation.set(-Math.atan(slope) * Math.max(p.lay, p.tilt), 0, Math.atan(across) * p.lay);
            parts.body.position.set(0, 0, 0);
            if (roll) {
                /* Head over heels around the middle of the rolled-up body. */
                parts.body.rotation.x += roll; parts.body.rotation.z += Math.sin(roll * 0.5) * 0.45;
                parts.body.position.set(0, ROLL_CENTRE, 0).sub(v1.set(0, ROLL_CENTRE, 0).applyEuler(parts.body.rotation));
            }
            let gl = p.stick * clamp(input.ground(p.lx, p.lz), -0.45, 0.45), gr = p.stick * clamp(input.ground(p.rx, p.rz), -0.45, 0.45);
            const follow = 1 - Math.exp(-dt * 18);
            ground[0] += (gl - ground[0]) * follow; ground[1] += (gr - ground[1]) * follow;
            gl = ground[0]; gr = ground[1];
            const lower = Math.min(0, gl + p.ly, gr + p.ry) * (1 - p.lay);
            parts.hips.position.set(p.hx, p.hy + lower * 0.9 - dip, p.hz);
            parts.hips.rotation.set(p.hrx, p.hry, p.hrz);
            parts.spine.rotation.set(p.srx, p.sry, p.srz);
            parts.head.rotation.set(p.nrx, p.nry, p.nrz);
            parts.torso.scale.set(1 + p.breath * 0.006, 1, 1 + p.breath * 0.018);
            hipsQ.copy(parts.hips.quaternion).invert();
            spineQ.copy(parts.hips.quaternion).multiply(parts.spine.quaternion);
            leg(parts.legL, parts.kneeL, parts.footL, p.lx, p.ly + gl, p.lz, p.lp, p.lt, p.kl, p.lay, p.stick, p.frog);
            leg(parts.legR, parts.kneeR, parts.footR, p.rx, p.ry + gr, p.rz, p.rp, -p.rt, -p.kr, p.lay, p.stick, p.frog);
            parts.armL.rotation.set(p.alx, p.aly, p.alz);
            parts.armR.rotation.set(p.arx, p.ary, p.arz);
            parts.elbowL.rotation.set(p.el, 0, 0);
            parts.elbowR.rotation.set(p.er, 0, 0);
            parts.handL.rotation.set(p.wl, 0, 0);
            parts.handR.rotation.set(p.wr, 0, 0);
            if (p.ihl > 0.001) {
                arm(parts.armL, parts.elbowL, v3b.set(p.hlx, p.hly - dip, p.hlz), 1, p.ihl);
            }
            if (p.ihr > 0.001) {
                arm(parts.armR, parts.elbowR, v3b.set(p.hrx_, p.hry_ - dip, p.hrz_), -1, p.ihr);
            }
            if (p.pl > 0.001) {
                layHand(parts.armL, parts.elbowL, parts.handL, palms.L, 1, p.pl);
            }
            if (p.pr > 0.001) {
                layHand(parts.armR, parts.elbowR, parts.handR, palms.R, -1, p.pr);
            }
        }
        /** Which way the stone under the hands faces, in the space of the body. */
        const palms = { L: new V(0, 0, -1), R: new V(0, 0, -1) }, PALM_TURN = 1.35;
        /** Turns a hand so that its palm lies on the stone, as far as a wrist turns. */
        function layHand(/** @type {any} */ upper, /** @type {any} */ lower, /** @type {any} */ hand, /** @type {any} */ n, /** @type {number} */ side, /** @type {number} */ weight) {
            const f = InselAdventure.HoldRays.fingers(n);
            axisY.set(-f.x, -f.y, -f.z); axisX.copy(n).multiplyScalar(side); axisZ.crossVectors(axisX, axisY);
            q1.copy(spineQ).multiply(upper.quaternion).multiply(lower.quaternion).invert().multiply(q2.setFromRotationMatrix(m1.makeBasis(axisX, axisY, axisZ)));
            const far = 2 * Math.acos(Math.min(1, Math.abs(q1.w)));
            hand.quaternion.slerp(q1, weight * Math.min(1, PALM_TURN / Math.max(far, 1e-3)));
        }
        const v3b = new V(), pole = new V(), end = new V(), ANKLE_TURN = 0.95;
        function leg(upper, lower, foot, x, y, z, pitch, out, apart, lay, stick, /** @type {number} */ frog) {
            end.set(x, y + ANKLE, z).sub(parts.hips.position).applyQuaternion(hipsQ);
            limb(upper, lower, THIGH, SHIN, end, pole.set(Math.sin(apart), 0, 1 - lay * 1.15 - frog * (1 - Math.cos(apart))), 1, 1);
            /* Sole flat on the ground, whatever the leg does. */
            q1.copy(parts.hips.quaternion).multiply(upper.quaternion).multiply(lower.quaternion).invert();
            q2.setFromEuler(e1.set(pitch - Math.atan(slope) * stick * 0.9, out, 0, "YXZ"));
            foot.quaternion.copy(q1).multiply(q2);
            /* On rock only as far as an ankle turns. */
            const far = 2 * Math.acos(Math.min(1, Math.abs(foot.quaternion.w)));
            if (frog > 0 && far > ANKLE_TURN) {
                foot.quaternion.slerp(q1.identity(), frog * (1 - ANKLE_TURN / far));
            }
        }
        function arm(upper, lower, to, side, weight, /** @type {number[] | undefined} */ elbow = undefined) {
            end.copy(to).sub(parts.hips.position).applyQuaternion(q3.copy(parts.hips.quaternion).invert()).sub(parts.spine.position)
                .applyQuaternion(q3.copy(parts.spine.quaternion).invert());
            limb(upper, lower, UPPER_ARM, FOREARM, end, elbow ? pole.fromArray(elbow) : pole.set(side * 0.55, -0.8, -0.35), -1, weight);
        }
        /**
         * Both arms from the place of the tool; weight fades it in and out. both:
         * place of the left hand on the tool. The handle turns in the fist as far
         * as it can so that the wrist stays straight; its slide moves the fist along it.
         */
        function holdTool(type, weight, both, /** @type {(typeof HOLDS)[string]} */ hold) {
            const Kind = InselAdventure.Tools.get(type), held = parts.handTools[type], range = hold.turned || Kind.grip, middle = (range[0] + range[1]) / 2;
            let theta = toolRest[type];
            if (!held) {
                return;
            }
            for (let round = 0; round < 3; round++) {
                q2.copy(tool.q).multiply(q3.setFromAxisAngle(v3.set(1, 0, 0), -theta));
                v3b.set(0, -HAND, 0).applyQuaternion(q2);
                v3b.subVectors(tool.p, v3b);
                v3b.y -= dip;
                qa.copy(q2);
                if (round < 2) {
                    keepArm.copy(parts.armR.quaternion); keepElbow.copy(parts.elbowR.quaternion);
                    arm(parts.armR, parts.elbowR, v3b, -1, 1, hold.right);
                    q1.copy(spineQ).multiply(parts.armR.quaternion).multiply(parts.elbowR.quaternion).invert();
                    axisY.set(0, 1, 0).applyQuaternion(tool.q).applyQuaternion(q1);
                    theta = Math.atan2(axisY.z, axisY.y);
                    theta = clamp(middle + MathUtils.turn(middle, theta), range[0], range[1]);
                    parts.armR.quaternion.copy(keepArm); parts.elbowR.quaternion.copy(keepElbow);
                }
            }
            arm(parts.armR, parts.elbowR, v3b, -1, weight, hold.right);
            q1.copy(spineQ).multiply(parts.armR.quaternion).multiply(parts.elbowR.quaternion).invert().multiply(qa);
            if (q1.w < 0) {
                q1.set(-q1.x, -q1.y, -q1.z, -q1.w);
            }
            /* No wrist turns further than this. */
            const limit = 1.2, angle = 2 * Math.acos(clamp(q1.w, 0, 1));
            if (angle > limit) {
                q1.slerp(q2.identity(), 1 - limit / angle);
            }
            parts.handR.quaternion.slerp(q1, weight);
            held.rotation.x = mix(toolRest[type], theta, weight);
            const slide = (Kind.slide || 0) * weight;
            held.position.y = -HAND - slide * Math.cos(held.rotation.x);
            held.position.z = -slide * Math.sin(held.rotation.x);
            if (!both) {
                return;
            }
            /* The left hand goes to its place on the handle. */
            parts.body.updateMatrixWorld(true);
            v3b.set(both[0], both[1], both[2]);
            held.localToWorld(v3b);
            parts.body.worldToLocal(v3b);
            v2.copy(v3b).sub(end.set(0.182, 1.30, 0)).normalize();
            v3b.addScaledVector(v2, -HAND * 0.8);
            arm(parts.armL, parts.elbowL, v3b, 1, weight, hold.left);
        }
        /** Draws the string of a bow back to the hand, or lets it go (0), with the arrow on it. */
        function pullString(/** @type {string} */ type, /** @type {number} */ pull) {
            const string = parts.strings && parts.strings[type];
            if (!string) {
                return;
            }
            const half = string.up.position.y, long = Math.hypot(half, pull) / half, bent = Math.atan2(pull, half);
            string.up.rotation.x = bent; string.down.rotation.x = -bent;
            string.up.scale.y = string.down.scale.y = long;
            string.nocked.position.z = string.rest - pull;
        }
        /** Raises or lowers the aimed weapon. @param {number} pitch radians, up @param {boolean} [swings] around the shoulders */
        function pitchTool(pitch, swings) {
            q3.setFromAxisAngle(v3.set(1, 0, 0), -pitch);
            if (swings) {
                tool.p.y -= AIM.turns; tool.p.applyQuaternion(q3); tool.p.y += AIM.turns;
            }
            tool.q.premultiply(q3);
        }
        const keepArm = new Q(), keepElbow = new Q();

        /**
         * input: time, speed, face, grounded, vy, wading, swimming, diving,
         * carrying (tool type or null), ground(x, z) height below a point of the
         * body frame, rest {t, leaving, asleep, lay (0 sitting, 1 lying), on ("edge", "flat": pose of a SleepingPlace)} or null, action {type, t, height,
         * distance, left} or null, low (0 upright, 1 crouched, 2 lying),
         * brake and wobble (0..1, going down steep ground), skid (null, "slide", "tumble", "up"), fishing (rod in use), landed (fall speed).
         */
        function update(dt, input) {
            const t = input.time * (reduced ? 0.6 : 1), action = input.action, spec = action && ACTIONS[action.type];
            clock = t;
            speed += (input.speed - speed) * (1 - Math.exp(-dt * 9));
            if (lastFace == null) {
                lastFace = input.face;
            }
            const df = MathUtils.turn(lastFace, input.face);
            lastFace = input.face;
            turn += (clamp(df / Math.max(dt, 0.001), -5, 5) - turn) * (1 - Math.exp(-dt * 7));
            lean = clamp(turn * speed * 0.006, -0.22, 0.22);
            const rise = (input.ground(0, 0.55) - input.ground(0, -0.55)) / 1.1;
            const most = input.skid ? 1.4 : 0.75;
            slope += (clamp(rise, -most, most) - slope) * (1 - Math.exp(-dt * 10));
            const low = input.low || 0;
            if (low > 1) {
                across += (clamp((input.ground(0.4, 0) - input.ground(-0.4, 0)) / 0.8, -0.75, 0.75) - across) * (1 - Math.exp(-dt * 10));
            }

            /* Knees take up the landing. */
            if (input.landed > 0) {
                dipSpeed += clamp(input.landed * 0.19, 0, 2.2);
            }
            dipSpeed += (-dip * 130 - dipSpeed * 17) * dt;
            dip = clamp(dip + dipSpeed * dt, -0.04, 0.34);

            followSkid(dt, input);

            const full = spec && !spec.upper, played = full ? playing(action.type, action.t) : ["", 0];
            if (state !== "walk") {
                feet.reset(input.face);
            }
            const next = input.swimming ? "swim" : input.climb ? (input.climb.ledge ? "pull" : input.holds ? "hold" : "climb") : skidding ? "skid:" + skidding : input.rest ? "rest" : full ? "act:" + action.type : !input.grounded ? "air" : "walk";
            if (next !== state) {
                for (let i = 0; i < KEYS.length; i++) {
                    from[KEYS[i]] = current[KEYS[i]];
                }
                fadeTime = !state ? 0 : next === "air" ? 0.12 : state === "air" ? (next === "climb" || next === "hold" || next === "pull" ? 0.12 : 0.16) : next === "swim" || state === "swim" ? 0.45 : next === "skid:tumble" ? 0.18 : 0.28;
                fade = 0; state = next;
            }
            let p;
            if (state === "swim") {
                p = swimming(t, input);
            } else if (state === "climb" || state === "hold") {
                p = climbing(input.climb, t, input.holds, input.torch);
            } else if (state === "pull") {
                p = pullingUp(input.climb.ledge, input.holds);
            } else if (skidding) {
                p = skidding === "slide" ? sliding(t) : skidding === "tumble" ? tumbling(t) : along(RISE[risen], skidTime);
            } else if (state === "rest") {
                p = sitting(input.rest, t);
            } else if (state === "air") {
                p = airborne(input.vy);
            } else if (full) {
                p = BODY[played[0]] ? along(BODY[played[0]], played[1]) : action.type === "build" ? building(action) : handWork(action, action.t);
            } else {
                p = idle(t, input);
                if (speed > 0.12) {
                    const g = low > 0.5 ? lowGait(low) : gait(Math.max(speed, 0.8));
                    phase = (phase + dt * speed / (g.stride * (1 - 0.38 * (input.brake || 0)))) % 1;
                    p = blend({}, p, moving(input, g), smooth(0.12, 1.1, speed));
                }
                /* Whoever lies turns by crawling around. */
                const pivot = low > 1.3 ? Math.abs(turn) * 0.35 : 0;
                if (pivot > speed) {
                    phase = (phase + dt * pivot / lowGait(low).stride) % 1;
                }
                if (low > 0) {
                    p = lowered(p, low, t, input, Math.max(speed, pivot));
                }
                const still = (1 - smooth(0.12, 1.1, speed)) * (1 - smooth(1, 1.3, low));
                if (still > 0) {
                    steppingAround(p, dt, input.face, still);
                } else {
                    feet.reset(input.face);
                }
                if (input.fishing && !input.reeling) {
                    p.srx += 0.03; p.nry *= 0.3; p.nrx = 0.05;
                }
            }
            if (input.torch && !full && (state === "walk" || state === "air")) {
                /* The torch is held up beside the head and swings little. */
                p.alx = p.alx * 0.12 - 1.02; p.alz = 0.30; p.el = -1.05 + p.el * 0.08;
            }
            if (spec && spec.upper && !skidding && state !== "swim" && state !== "climb" && state !== "hold" && state !== "pull") {
                handToMouth(p, action, action.t);
            }
            fade = fadeTime ? Math.min(1, fade + dt / fadeTime) : 1;
            blend(current, from, p, smooth(0, 1, fade));
            apply(current, input, dt);

            /* Tools are placed by the path of the tool itself. */
            const path = full && TOOL[played[0]];
            let want = 0, both = null, pull = 0;
            const type = input.carrying, string = full && action.type === "shoot" && parts.strings && parts.strings[type];
            if (path && type) {
                toolAt(path, played[1], tool.p, tool.q);
                if (action.pitch && !(HOLDS[action.type] || {}).still) {
                    pitchTool(action.pitch, (HOLDS[action.type] || {}).swings);
                }
                want = 1;
                if (string) {
                    pull = AIM.pull * clamp((action.t - AIM.from) / (AIM.drawn - AIM.from), 0, 1);
                }
                both = string ? [0, 0, string.up.position.z - pull] : action.type === "chop" ? [0, -0.125, 0] : played[0] === "dig" ? [0, 0.58, 0]
                    : action.type === "hoe" ? [0, -0.20, 0] : action.type === "mow" ? [0, 0.34, 0] : null;
            } else if (full && action.type === "build" && type) {
                toolAt(BUILD_TOOL, (action.t % 0.6), tool.p, tool.q);
                want = 1;
            } else if (input.fishing && InselAdventure.Tools.skill(type, InselAdventure.ToolAbilities.CastsLine) && state === "walk") {
                tool.p.set(-0.12, 1.02 + Math.sin(t * 1.3) * 0.006, 0.34);
                const lift = input.reeling ? 0.95 + Math.sin(t * 5) * 0.10 : input.bite ? 0.70 + Math.sin(t * 21) * 0.03 : 0.52;
                frame([0, 0, [0.04, Math.sin(lift), Math.cos(lift)], [0, -Math.cos(lift), Math.sin(lift)]], tool.q);
                want = 1;
                both = input.reeling ? [0.06, -0.13 + Math.sin(t * 14) * 0.035, -0.075 + Math.cos(t * 14) * 0.035] : BESIDE_REEL;
            }
            tool.w += clamp(want - tool.w, -dt / 0.22, dt / 0.16);
            pullString(type, pull);
            if (tool.w > 0 && type) {
                holdTool(type, smooth(0, 1, tool.w), want ? both : null, full && HOLDS[action.type] || {});
            } else if (type) {
                parts.handTools[type].rotation.x = toolRest[type]; parts.handTools[type].position.set(0.022, -HAND, 0);
            }
        }

        /** The left hand on the rod while waiting; further back the arm would go through the belly. */
        const BESIDE_REEL = [0.06, -0.13, -0.075];
        const BUILD_TOOL = [
            [0.00, [-0.18, 0.62, 0.42], [0.05, 0.62, 0.78], [0, -0.78, 0.62], 0],
            [0.26, [-0.22, 0.92, 0.26], [0.05, 0.95, -0.25], [0, 0.25, 0.95], 0],
            [0.42, [-0.16, 0.52, 0.46], [0.05, 0.22, 0.97], [0, -0.97, 0.22], 2],
            [0.60, [-0.18, 0.62, 0.42], [0.05, 0.62, 0.78], [0, -0.78, 0.62], 0]
        ];
        function building(action) {
            const hit = Math.cos((action.t % 0.6 - 0.42) / 0.6 * 2 * Math.PI);
            const p = pose(KNEEL);
            p.srx += hit * 0.07; p.sry = hit * 0.10;
            p.ihl = 1; p.hlx = 0.12; p.hly = 0.42; p.hlz = 0.50;
            return p;
        }

        return {
            update: update,
            /** Where in the stride it is (0: the left heel comes down), and whether the legs walk at all. */
            get phase() {
                return phase;
            }, get walking() {
                return state === "walk";
            },
            /** For checks: the pose last shown. */
            get pose() {
                return current;
            }
        };
    }

    timing.create = create;
    InselAdventure.PlayerAnimation = timing;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = timing;
    }
})(typeof window !== "undefined" ? window : globalThis);
