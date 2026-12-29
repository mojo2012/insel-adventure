"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const { ACTIONS, playing, gait, footPath, reachFor } = require("../assets/js/player-animation.js");

test("feet stay in place on the ground at every speed", () => {
    for (const speed of [0.8, 1.6, 2.6, 3.5, 6, 9.2]) {
        const g = gait(speed), dt = 0.002;
        for (let p = 0; p < g.duty - dt; p += dt) {
            const moved = footPath(g, p).z - footPath(g, p + dt).z;
            assert.ok(Math.abs(moved - dt * g.stride) < 1e-9, "slides at " + speed);
        }
    }
});

test("a foot path has no jumps and never goes below the ground", () => {
    for (const speed of [1, 2.8, 6, 9.2]) {
        const g = gait(speed);
        for (let p = 0; p < 1; p += 0.004) {
            const a = footPath(g, p), b = footPath(g, p + 0.004);
            assert.ok(a.y >= 0);
            assert.ok(Math.hypot(a.z - b.z, a.y - b.y) < 0.08, speed + " m/s at " + p);
        }
    }
});

test("running has a flight phase, walking has not", () => {
    assert.ok(gait(1.4).duty > 0.5);
    assert.ok(gait(6).duty < 0.4);
});

test("work movements take a realistic time and hit before they can be left", () => {
    for (const [name, a] of Object.entries(ACTIONS)) {
        assert.ok(a.duration >= 1.2, name);
        assert.ok(a.impact < a.duration, name);
        if (!a.upper && name !== "build") {
            assert.ok(a.free > a.impact, name);
        }
    }
    assert.ok(reachFor("chop", 0.25).distance > 0.8 && reachFor("chop", 0.25).distance < 1.5);
});

test("a hole is dug with three strokes in the poses of one", () => {
    const { dig, digHole } = ACTIONS;
    assert.deepEqual(playing("chop", 0.4), ["chop", 0.4]);
    for (const beat of digHole.beats) {
        assert.ok(Math.abs(playing("digHole", beat)[1] - 0.72) < 0.05, "the blade goes in");
    }
    for (let i = 0; i < 3; i++) {
        assert.ok(Math.abs(playing("digHole", digHole.impact + i * digHole.every)[1] - dig.impact) < 0.05, "the earth comes out");
    }
    assert.deepEqual(playing("digHole", digHole.duration), ["dig", dig.duration]);
});

test("every tool on the belt has a place in the fist", () => {
    const { Tools } = require("../assets/js/core.js");
    for (const { id, grip } of Tools.all()) {
        assert.ok(grip[0] < grip[1] && grip[1] - grip[0] < Math.PI, id);
    }
});

test("turning on the spot: one foot at a time steps, the other stays planted", () => {
    const { footwork } = require("../assets/js/player-animation.js");
    for (const way of [1, -1]) {
        for (const rate of [1, 2.5, 4.5]) {
            const feet = footwork(), dt = 1 / 60;
            const /** @type {any[]} */ steps = [];
            let face = 0, before = null, lifted = "";
            for (let i = 0; i < 240; i++) {
                const left = way * rate * 1.5 - face, v = Math.max(-rate, Math.min(rate, left * 7));
                face += v * dt;
                const f = { ...feet.update(dt, face, v) };
                assert.ok(!(f.liftL > 0.001 && f.liftR > 0.001), "both feet in the air");
                if (before) {
                    for (const [k, lift] of [["l", "liftL"], ["r", "liftR"]]) {
                        if (f[lift] < 1e-6 && before[lift] < 1e-6) {
                            assert.ok(Math.abs(f[k] + face - before.world[k]) < 1e-6, "foot slides at " + rate);
                        }
                    }
                }
                const up = f.liftL > 0.001 ? "l" : f.liftR > 0.001 ? "r" : "";
                if (up && up !== lifted) {
                    steps.push(up);
                }
                lifted = up;
                before = { ...f, world: { l: f.l + face, r: f.r + face } };
            }
            assert.equal(steps[0], way > 0 ? "l" : "r", "the foot on the side of the turn begins");
            /* A short correction at the end may be made by the same foot. */
            const again = steps.filter((s, i) => i && s === steps[i - 1]).length;
            assert.ok(steps.length >= 4 && again <= 1, "feet alternate: " + steps.join(""));
            assert.ok(Math.abs(before.l) < 0.08 && Math.abs(before.r) < 0.08, "feet end under the body");
        }
    }
});

test("sitting and lying begin where the other ends, and one lies on top of the bed", () => {
    const { RESTS, LIE_TIME } = require("../assets/js/player-animation.js");
    assert.ok(LIE_TIME > 1.5);
    for (const [name, rest] of Object.entries(RESTS)) {
        const seated = rest.sit[rest.sit.length - 1][1], lying = rest.lie[rest.lie.length - 1][1];
        assert.deepEqual(rest.lie[0][1], seated, name);
        assert.ok(lying.hrx < -1.3 && lying.hy > rest.top && lying.hy < rest.top + 0.2, name);
        for (const [, p] of rest.lie.slice(1)) {
            assert.ok(Math.min(p.ly, p.ry) > rest.top - 0.1, name + ": no foot through the bed");
        }
    }
});
