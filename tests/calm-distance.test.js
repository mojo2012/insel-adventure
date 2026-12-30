"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

/** @param {string} name */
const read = (name) => fs.readFileSync(path.join(__dirname, "..", "assets", "js", name), "utf8");

test("tree levels of detail follow the player, not the swinging camera", () => {
    const fading = read("tree-fading.js");
    assert.match(fading, /distance\(instanceMatrix\[3\]\.xz, uLodAt\)/);
    assert.match(fading, /lodAt\.value\.set\(game\.S\.px, game\.S\.pz\)/);
    assert.doesNotMatch(fading, /lodDist = distance\([^)]*cameraPosition/);
});

test("distant shapes do not flip while turning or pacing", () => {
    assert.match(read("far-shapes.js"), /addLevel\(far, distance, 0\.2\)/);
});

test("the final pass calms sub-pixel detail with the last picture", () => {
    const atmosphere = read("atmosphere.js");
    assert.match(atmosphere, /uniform sampler2D tHistory; uniform mat4 uPrevViewProj;/);
    assert.match(atmosphere, /vec3 calm\(vec3 c\)/);
    assert.match(atmosphere, /float room = mix\(0\.09, 0\.05, far\);/);
    assert.match(atmosphere, /clamp\(before, c - room, c \+ room\)/);
    /* What moves near the camera, the figure above all, would let the ground shine through. */
    ["core.js"].forEach((name) => require("../assets/js/" + name));
    const farthest = /** @type {any} */ (globalThis).InselAdventure.CameraDistance.zoom(1000, 1), from = Number((atmosphere.match(/share = smoothstep\((\d+\.\d+)/) || [])[1]);
    assert.ok(from > farthest, from + " m");
    assert.match(atmosphere, /t\.history = \[target\(w, h/);
    assert.match(atmosphere, /u\.uPrevViewProj\.value\.multiplyMatrices\(camera\.projectionMatrix, camera\.matrixWorldInverse\)/);
});

test("alpha-tested leaves are smoothed by coverage", () => {
    assert.match(read("nature-models.js"), /alphaTest: 0\.5, alphaToCoverage: true/);
    assert.match(read("place-parts.js"), /alphaTest: 0\.4, alphaToCoverage: true/);
});

test("the far distance is softened, near things keep their edge", () => {
    const atmosphere = read("atmosphere.js");
    assert.match(atmosphere, /vec3 softFar\(vec3 c\)/);
    assert.match(atmosphere, /smoothstep\(180\.0, 420\.0, dist\) \* 0\.55/);
    assert.match(atmosphere, /if \(length\(viewPos\(uv\)\) < 120\.0\) continue;/);
    assert.match(atmosphere, /u\.uTexel\.value\.set\(1 \/ t\.scene\.width/);
});

test("a picture drawn with fewer points is sharpened instead of softened on top", () => {
    ["core.js", "data/display.js", "upscale.js"].forEach((name) => require("../assets/js/" + name));
    const { softness, sharpness } = /** @type {any} */ (globalThis).InselAdventure.Upscale;
    assert.equal(softness(1), 1);
    assert.equal(softness(0.63), 0);
    assert.ok(sharpness(1) < sharpness(0.63) && sharpness(0.63) < sharpness(0.5));
});
