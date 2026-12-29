"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { GameSettings } = require("../assets/js/settings.js");
const WebGpu = require("../assets/js/webgpu-start.js");

test("WebGL is the default, the settings choose, the address wins", () => {
    const plain = GameSettings.normalize(null), gpu = GameSettings.normalize({ renderer: "webgpu" });
    assert.equal(WebGpu.active, false);
    assert.equal(WebGpu.chosen("", plain), "webgl");
    assert.equal(WebGpu.chosen("?perf=1", gpu), "webgpu");
    assert.equal(WebGpu.chosen("?perf=1&renderer=webgl", gpu), "webgl");
    assert.equal(WebGpu.chosen("?renderer=webgpu", plain), "webgpu");
    assert.equal(WebGpu.chosen("?renderer=other", plain), "webgl");
    assert.equal(GameSettings.normalize({ renderer: "other" }).renderer, "webgl");
});

test("changing the renderer keeps the other choices of the address", () => {
    assert.equal(WebGpu.addressFor("https://a.b/?graphics=low&renderer=webgpu&perf=1", null), "https://a.b/?graphics=low&perf=1");
    assert.equal(WebGpu.addressFor("https://a.b/?renderer=webgpu", null), "https://a.b/");
    assert.equal(WebGpu.addressFor("https://a.b/?perf=1&renderer=webgpu", "webgl"), "https://a.b/?perf=1&renderer=webgl");
});
