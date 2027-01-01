"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { alive, kindsWith, Animals, Abilities } = require("./animal-kit.js");
const { Roams, Swims, Circles, LivesOnLand, LivesInSea } = Abilities;
const land = kindsWith(Roams), sea = kindsWith(Swims);

test("land animals stay near their home when nobody is around", () => {
    for (const kind of land) {
        const a = alive(kind);
        let walked = 0;
        for (let i = 0; i < 6000; i++) {
            const x = a.x; a.live(1 / 20); walked += Math.abs(a.x - x);
        }
        assert.ok(Math.hypot(a.x, a.z) < Animals.settings(kind, Roams).roam + 3, kind + " stays");
        assert.ok(walked > 1, kind + " moves about");
    }
});

test("they look up first, then run away and calm down again", () => {
    for (const kind of land) {
        const a = alive(kind, { seed: 3 }), r = Animals.settings(kind, Roams), p = a.player;
        Object.assign(p, { x: a.x + r.flee + (r.notice - r.flee) / 2, z: a.z, speed: 3 });
        assert.equal(a.live(0.05), false);
        assert.equal(a.state, "alert", kind);
        Object.assign(p, { x: a.x + r.flee * 0.7, z: a.z });
        assert.equal(a.live(0.05), true, kind);
        let least = 1e9;
        for (let i = 0; i < 400; i++) {
            a.live(0.05); if (i > 40) {
                least = Math.min(least, Math.hypot(a.x - p.x, a.z - p.z));
            }
        }
        assert.ok(least > r.flee * 0.7, kind + " got away: " + least);
        assert.notEqual(a.state, "flee", kind);
    }
});

test("animals never enter forbidden ground", () => {
    const passable = (/** @type {number} */ x, /** @type {number} */ z) => x < 6 && Math.abs(z) < 9 && x > -9;
    const a = alive("deer", { seed: 11, passable });
    for (let i = 0; i < 4000; i++) {
        Object.assign(a.player, { x: -7 + (i % 900) / 100, z: 0, speed: 6 });
        a.live(0.05);
        assert.ok(passable(a.x, a.z));
    }
});

test("sharks circle a swimmer but keep their distance, and avoid shallows", () => {
    const depth = (/** @type {number} */ x) => Math.max(0, 9 - Math.max(0, x) * 0.2);
    for (const kind of sea) {
        const player = { x: -20, y: -1, z: 6, swimming: true }, a = alive(kind, { home: { x: -20, z: 0 }, seed: 5, player, depth });
        a.x = -44; a.z = 0;
        let least = 1e9, last = 0;
        for (let i = 0; i < 6000; i++) {
            a.live(0.05);
            last = Math.hypot(a.x - player.x, a.z - player.z);
            least = Math.min(least, last);
            assert.ok(a.y > -depth(a.x) && a.y < -0.3, kind + " height " + a.y);
            assert.ok(depth(a.x) > 1.1, kind + " runs aground");
        }
        assert.ok(least > 1.5, kind + " came as close as " + least);
        if (Animals.settings(kind, Swims).orbit) {
            assert.ok(last < 16, kind + " circles at " + last);
        }
    }
});

test("birds fly on a round over the trees", () => {
    for (const kind of kindsWith(Circles)) {
        const a = alive(kind), root = { position: { set() {} }, rotation: { set() {} } };
        a.model = { root }; a.herd.round = { angle: 1, radius: 40, above: 18, shape: 2 };
        for (let i = 0; i < 2000; i++) {
            const x = a.x, z = a.z;
            a.live(0.05);
            if (i) {
                assert.ok(Math.hypot(a.x - x, a.z - z) < 1.2, "no leaps");
            }
            assert.ok(a.y > 10 && a.y < 30 && Math.hypot(a.x, a.z) < 60);
        }
    }
});

test("every kind finds a habitat and none lives in water or on cliffs", () => {
    const kinds = new Set();
    for (let i = 0; i < 100; i++) {
        for (const spot of [{ height: 4, shore: 20, forest: 0.1, slope: 0.1 }, { height: 30, shore: 300, forest: 0.6, slope: 0.1 }]) {
            kinds.add(LivesOnLand.at(spot, i / 100));
        }
    }
    for (const kind of kindsWith(LivesOnLand)) {
        assert.ok(kinds.has(kind), kind);
    }
    assert.equal(LivesOnLand.at({ height: 0.2, shore: 1, forest: 0, slope: 0 }, 0.1), null);
    assert.equal(LivesOnLand.at({ height: 30, shore: 300, forest: 0.6, slope: 0.9 }, 0.1), null);
    assert.equal(LivesOnLand.at({ height: 30, shore: 300, forest: 0.6, slope: 0.1, water: true }, 0.1), null);
    assert.deepEqual([[5, 0.1], [5, 0.5], [3.5, 0.5], [5, 0.7], [5, 0.9]].map(([depth, roll]) => LivesInSea.at(/** @type {number} */ (depth), /** @type {number} */ (roll))), ["shark", "manta", "turtle", "turtle", null]);
});

test("keeping low and wind from the animal let one sneak closer, wind to it does not", () => {
    const r = Animals.settings("deer", Roams);
    /* Just inside the notice distance upright and calm: it looks up. */
    const near = r.notice * 0.9;
    const noticed = (/** @type {any} */ player) => {
        const a = alive("deer", { seed: 3 });
        Object.assign(a.player, { x: a.x + near, z: a.z, speed: 3 }, player);
        a.live(0.05);
        return a.state === "alert" || a.state === "flee";
    };
    assert.equal(noticed({ noise: 1 }), true, "upright is noticed");
    assert.equal(noticed({ noise: 0.5 }), false, "crouched is not");
    assert.equal(noticed({ noise: 0.3 }), false, "lying is not");
    /* Player east of the deer: wind blowing east comes from the deer and carries the scent
       away past the player, wind blowing west carries it from the player to the deer. */
    assert.equal(noticed({ noise: 1, wind: { x: 1, z: 0, strength: 1 } }), false, "wind from the animal");
    assert.equal(noticed({ noise: 1, wind: { x: -1, z: 0, strength: 1 } }), true, "wind to the animal");
    /* Farther out, only the wind to the animal gives it away. */
    const far = r.notice * 1.2;
    const noticedFar = (/** @type {any} */ wind) => {
        const a = alive("deer", { seed: 3 });
        Object.assign(a.player, { x: a.x + far, z: a.z, speed: 3, noise: 1, wind });
        a.live(0.05);
        return a.state === "alert" || a.state === "flee";
    };
    assert.equal(noticedFar({ x: 0, z: 0, strength: 0 }), false, "calm and far");
    assert.equal(noticedFar({ x: -1, z: 0, strength: 1 }), true, "scent carried to it");
});
