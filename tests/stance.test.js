"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const Stance = require("../assets/js/stance.js");
const { alive, Animals, Abilities: { Roams } } = require("./animal-kit.js");
const { SolidBoxes } = require("../assets/js/interiors.js");

test("the body goes down and up over time, step by step", () => {
    const s = new Stance();
    s.set(2);
    let before = 0;
    for (let i = 0; i < 100; i++) {
        s.step(1 / 60); assert.ok(s.low >= before && s.low - before < 0.05); before = s.low;
    }
    assert.equal(s.low, 2);
    s.set(0); s.step(0.5);
    assert.ok(s.low > 1 && s.low < 2);
    s.step(5);
    assert.equal(s.low, 0);
});

test("lower means slower, quieter and smaller", () => {
    const s = new Stance(), seen = [];
    for (const want of [0, 1, 2]) {
        s.set(want); s.step(5); seen.push([s.pace, s.noise, s.height, s.eye, s.wind]);
    }
    for (let i = 0; i < 5; i++) {
        assert.ok(seen[0][i] > seen[1][i] && seen[1][i] > seen[2][i]);
    }
});

test("nobody gets up below a low ceiling", () => {
    const s = new Stance();
    s.set(2); s.step(5); s.set(0); s.step(5, 0.8);
    assert.equal(s.low, 2);
    s.step(5, 1.3);
    assert.equal(s.low, 1);
    s.step(5);
    assert.equal(s.low, 0);
});

test("a low beam stops a walker but not somebody crawling", () => {
    const boxes = new SolidBoxes();
    boxes.add({ x: 0, z: 0, hx: 2, hz: 0.2, y0: 0.7, y1: 1.4 });
    assert.notEqual(boxes.resolve(0, 0, 0, 0.42).z, 0);
    assert.equal(boxes.resolve(0, 0, 0, 0.42, 0.52).z, 0);
});

test("animals notice a sneaking player much later", () => {
    const seenAt = noise => {
        for (let d = 40; d > 0; d -= 0.25) {
            const a = alive("deer");
            Object.assign(a.player, { x: a.x + d, z: a.z, speed: 1, noise });
            a.live(0.01);
            if (a.state === "alert" || a.state === "flee") {
                return d;
            }
        }
        return 0;
    };
    assert.ok(seenAt() > Animals.settings("deer", Roams).notice - 0.5);
    assert.ok(seenAt(0.5) < seenAt() * 0.6 && seenAt(0.3) < seenAt(0.5));
});
