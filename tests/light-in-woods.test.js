"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
["atmosphere.js", "webgpu-shadow.js"].forEach((file) => require("../assets/js/" + file));
const { Atmosphere, WebGpuShadow } = /** @type {any} */ (globalThis).InselAdventure;
const read = (/** @type {string} */ file) => fs.readFileSync(__dirname + "/../assets/js/" + file, "utf8");

test("the eye closes towards the sun, not away from it", () => {
    const plain = Atmosphere.exposure(0, 0, 0, 0);
    assert.equal(plain, 1);
    assert.ok(Atmosphere.exposure(1, 0, 0, 0) < plain);
    assert.equal(Atmosphere.exposure(-1, 0, 0, 0), plain);
});
test("a wood is darker than the open by day, and the eye opens there at night", () => {
    assert.ok(Atmosphere.exposure(0, 0, 1, 0) < 1);
    assert.ok(Atmosphere.exposure(0, 0, 1, 1) > 1.3);
});
test("the eye takes the way to the sun, wherever the player is, and the same time at any speed", () => {
    const view = { x: 1, y: 0, z: 0, dot(/** @type {any} */ v) {
        return this.x * v.x + this.y * v.y + this.z * v.z;
    } };
    const eyeAfter = (/** @type {number} */ steps) => {
        const uTime = { value: 0 }, sky = Object.assign(Object.create(Atmosphere.prototype), {
            look: view, uniforms: { uTime }, sunDir: { x: 1, y: 0, z: 0 }, sun: { intensity: 4, position: { x: 562, y: 40, z: -900 } }, canopy: 0, night: 0, eye: 1, eyeTime: 0
        });
        for (let i = 1; i <= steps; i++) {
            uTime.value = i / steps; sky.adaptEye({ getWorldDirection: () => view });
        }
        return sky.eye;
    };
    assert.ok(eyeAfter(60) < 0.9);
    assert.ok(Math.abs(eyeAfter(60) - eyeAfter(15)) < 1e-9);
});
test("the shadow maps are there from the first picture on, also at night", () => {
    const made = /** @type {any[]} */ ([]);
    const shadow = Object.assign(Object.create(WebGpuShadow.prototype), {
        due: false, map: "map", still: "still", building: "building", closeMap: "close", renderer: { initRenderTarget: (/** @type {any} */ t) => made.push(t) }
    });
    shadow.update(); shadow.update();
    assert.deepEqual(made.sort(), ["building", "close", "map", "still"]);
});
test("trees of the streamed forest receive shadows, and crowns look the same from any view", () => {
    assert.match(read("forest-streaming.js"), /mesh\.receiveShadow = !!def\.receive && lod\.role !== "far"/);
    assert.match(read("nature-models.js"), /crownUp = clamp\(dot\(normalize\(vNormal\), viewMatrix\[1\]\.xyz\)/);
});
test("every part of a tree receives shadows, trunks as well as crowns", () => {
    const parts = read("instancing.js");
    for (const part of ["trunk", "pineTrunk", "palmTrunk", "birchTrunk", "birchBranch", "branch", "pineBranch", "palmHeart", "canopy", "canopyBig", "canopyBirch", "canopyWillow", "pine", "frond", "shrub"]) {
        assert.match(parts, new RegExp("\\n\\s+" + part + ":\\s*\\{[^\\n]*receive: true"), part);
    }
});
test("the sun shines only through leaves that it reaches", () => {
    for (const file of ["nature-models.js", "ground-cover.js"]) {
        assert.match(read(file), /directionalLights\[0\]\.color \* sunLit \* through/, file);
    }
    /* WebGL gets the share from this line of Three.js: a new version must still have it. */
    const line = /directLight\\?\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap[^;]*;/;
    assert.match(fs.readFileSync(__dirname + "/../assets/three.min.js", "utf8"), line);
    assert.match(read("webgpu-shadow.js"), /T\.property\("float", "sunLit"\)/);
    assert.match(read("webgpu-materials.js"), /sunLit\.assign\(1\)/);
});
