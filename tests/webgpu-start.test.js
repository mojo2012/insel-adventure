"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const WebGpu = require("../assets/js/webgpu-start.js");

test("WebGL stays the default, and the way back to it keeps the other choices", () => {
  assert.equal(WebGpu.active, false);
  assert.equal(WebGpu.withoutChoice("https://a.b/?graphics=low&renderer=webgpu&perf=1"), "https://a.b/?graphics=low&perf=1");
  assert.equal(WebGpu.withoutChoice("https://a.b/?renderer=webgpu"), "https://a.b/");
});
