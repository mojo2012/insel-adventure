"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const TorchFlame = require("../assets/js/torch-flame.js");

const settle = (vx, windX) => {
    const lean = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < 120; i++) {
        TorchFlame.leanTowards(lean, vx, 0, 0, windX, 0, 1 / 60);
    }
    return lean;
};

test("the flame trails behind the hand and leans with the wind, but never lies flat", () => {
    assert.ok(Math.abs(settle(0, 0).x) < 1e-9, "upright in still air");
    assert.ok(settle(4, 0).x < -0.1);
    assert.ok(settle(0, 0.1).x > 0.09);
    assert.ok(Math.abs(settle(50, 0).x) <= 0.24 + 1e-9);
});

test("the torch flickers unevenly, yet never goes dark", () => {
    let low = 9, high = 0;
    for (let t = 0; t < 60; t += 0.03) {
        const f = TorchFlame.flickerAt(t); low = Math.min(low, f); high = Math.max(high, f);
    }
    assert.ok(low >= 0.8 && high <= 1.1 && high - low > 0.15, low + " to " + high);
});
