"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const D = require("../assets/js/downhill.js");
const WALK = 6, SPRINT = 9.2, CROUCH = 2.5;

/** Seconds until somebody going down like this falls, Infinity if never. */
function balance(steep, speed, sprint, kind, wet) {
    let lost = 0;
    const going = speed * (speed === CROUCH ? 1 : D.pace(steep, sprint)), safe = D.safeSpeed(steep, D.gripOf(kind, wet));
    for (let t = 0; t < 30; t += 0.02) {
        if ((lost = D.lose(lost, going, safe, 0.02)) >= 1) {
            return t;
        }
    }
    return Infinity;
}
/** Runs a body down an even slope and tells its speed after some seconds. */
function glideFor(steep, from, kind, seconds) {
    let v = { x: from, z: 0 };
    for (let t = 0; t < seconds; t += 0.02) {
        v = D.glide(v, { x: -steep, z: 0 }, D.GROUNDS[kind].rub, 0.02);
    }
    return v.x;
}

test("gentle slopes are never a danger", () => {
    for (const kind of Object.keys(D.GROUNDS)) {
        assert.equal(balance(0.35, SPRINT, true, kind, 1), Infinity, kind);
    }
});

test("sprinting down steep ground ends badly, walking and sneaking do not", () => {
    assert.ok(balance(0.9, SPRINT, true, "grass", 0) < 3);
    assert.equal(balance(0.9, WALK, false, "grass", 0), Infinity);
    for (const kind of Object.keys(D.GROUNDS)) {
        assert.equal(balance(1.2, CROUCH, false, kind, 1), Infinity, kind);
    }
});

test("the steeper, wetter and looser the ground, the sooner one falls", () => {
    assert.ok(balance(1.2, SPRINT, true, "grass", 0) < balance(0.9, SPRINT, true, "grass", 0));
    assert.ok(balance(0.9, SPRINT, true, "grass", 1) < balance(0.9, SPRINT, true, "grass", 0));
    assert.ok(balance(0.9, SPRINT, true, "gravel", 0) < balance(0.9, SPRINT, true, "grass", 0));
});

test("balance comes back once slow again", () => {
    assert.ok(D.lose(0.5, 3, 8, 0.1) < 0.5);
    assert.equal(D.lose(0.02, 3, Infinity, 1), 0);
});

test("a slide gathers speed on steep ground and ends on the level", () => {
    assert.ok(glideFor(1.2, 4, "grass", 3) > 7);
    assert.equal(glideFor(0, 8, "grass", 3), 0);
    assert.ok(glideFor(3, 4, "snow", 60) <= D.TOP_SPEED);
    assert.ok(glideFor(0.4, 6, "snow", 2) > 6 && glideFor(0.4, 6, "sand", 2) === 0, "snow carries on, sand stops");
});

test("hard ground hurts more, and a crash more than a second of tumbling", () => {
    const order = ["mud", "forest", "grass", "gravel", "rock"].map((k) => D.tumbleHurt(7, k));
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
    assert.ok(D.crashHurt(9, "tumble") > D.tumbleHurt(9, "rock"));
    assert.ok(D.crashHurt(9, "slide") < D.crashHurt(9, "tumble"));
    assert.equal(D.crashHurt(2, "tumble"), 0);
});

test("the ground is told by what lies there", () => {
    const at = { stone: false, soft: null, snow: 0, meadow: 0, grit: 0, forest: 0, height: 20, slope: 0.5 };
    const kind = (more) => D.groundKind(Object.assign({}, at, more));
    assert.equal(kind({ meadow: 0.8 }), "grass");
    assert.equal(kind({ meadow: 0.8, forest: 0.6 }), "forest");
    assert.equal(kind({ meadow: 0.8, height: 1 }), "sand");
    assert.equal(kind({ meadow: 0.8, soft: "bog" }), "mud");
    assert.equal(kind({ grit: 0.7 }), "gravel");
    assert.equal(kind({ slope: 1.1 }), "rock");
    assert.equal(kind({ snow: 0.9 }), "snow");
    assert.equal(kind({ stone: true, meadow: 1 }), "rock");
    assert.equal(kind({}), "earth");
});
