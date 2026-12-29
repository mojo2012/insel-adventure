"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const WaterMaterial = require("../assets/js/water-material.js");

test("the sea gives way to a river above it and takes over at its end", () => {
    const land = { segments: 40, size: 200 }, stations = [];
    for (let i = 0; i <= 40; i++) {
        stations.push({ x: 0, z: -60 + i * 3, level: Math.max(0, 1.5 - i * 0.04), tx: 0, tz: 1, left: { d: 8 }, right: { d: 8 }, lake: null });
    }
    const at = (cover, x, z) => cover[Math.round((z + 100) / 5) * 41 + Math.round((x + 100) / 5)];
    const cover = WaterMaterial.coverOf([{ stations }], land);
    assert.equal(at(cover, 0, 0), 255);
    assert.equal(at(cover, 30, 0), 0, "beside the river");
    assert.ok(at(cover, 0, 50) > 0 && at(cover, 0, 50) < 255, "both at the mouth");
    assert.equal(at(cover, 0, 80), 0, "out at sea");
    assert.ok(WaterMaterial.coverOf([{ stations, sink: 2 }], land).every((v) => v === 0), "a river that fell dry");
    assert.equal(at(WaterMaterial.coverOf([{ stations, limit: 10 }], land), 0, 0), 0, "a stream that is not there yet");
});
