"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const SunShadow = require("../assets/js/sun-shadow.js");

test("the still shadows are complete before they are used", () => {
    const plan = new SunShadow.Plan();
    assert.deepEqual(plan.step(false), { start: true, shares: [0, 1, 2, 3], swap: true }, "at the beginning all at once");
    for (let round = 0; round < 3; round++) {
        for (let i = 0; i < SunShadow.PARTS; i++) {
            assert.deepEqual(plan.step(false), { start: i === 0, shares: [i], swap: i === SunShadow.PARTS - 1 });
        }
    }
    plan.step(false);
    assert.equal(plan.step(true).shares.length, SunShadow.PARTS, "after a jump all at once");
    assert.deepEqual(plan.step(false), { start: true, shares: [0], swap: false }, "and then from the start");
});

test("what has no share moves, hidden things are left out", () => {
    const tree = { visible: true, castShadow: true, userData: { shadowShare: 5 } }, player = { visible: true, userData: {} };
    const shares = [[], [], [], []], moving = [];
    SunShadow.sortCasters([tree, player, { visible: false, userData: {} }, { visible: true, isLight: true, userData: {} },
        { visible: true, castShadow: false, userData: { shadowShare: 1 } }], shares, moving);
    assert.deepEqual(shares, [[], [tree], [], []]);
    assert.deepEqual(moving, [player]);
});

test("the map is copied before the moving things are added, and only when due", () => {
    class Vector3 {
        constructor(x = 0, y = 0, z = 0) {
            this.x = x; this.y = y; this.z = z;
        }
        copy(v) {
            return Object.assign(this, { x: v.x, y: v.y, z: v.z });
        }
        distanceTo(v) {
            return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z);
        }
        subVectors(a, b) {
            return Object.assign(this, { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
        }
        angleTo() {
            return 0;
        }
    }
    class DirectionalLight {
        constructor() {
            this.position = new Vector3(); this.target = { position: new Vector3(), updateMatrixWorld() {} }; this.userData = {}; this.isLight = true;
            this.shadow = { camera: { copy() {} }, mapSize: { copy() {} }, map: null };
        }
        updateMatrixWorld() {}
    }
    const camera = { layers: { mask: 1, enable(/** @type {number} */ layer) {
        this.mask |= 1 << layer;
    } } };
    const log = [], sun = new DirectionalLight(), tree = { visible: true, castShadow: true, userData: { shadowShare: 2 } }, man = { visible: true, userData: {} };
    const scene = { layers: {}, children: [sun, tree, man] };
    const renderer = { clear() {
        log.push("clear");
    }, copyTextureToTexture() {
        log.push("copy");
    }, shadowMap: { enabled: true, render(/** @type {any[]} */ lights, /** @type {any} */ root, /** @type {any} */ eye) {
        if (root === scene) {
            return;
        }
        assert.equal(eye.layers.mask, 1 | 1 << SunShadow.SHADOW_ONLY, "the own head has a shadow");
        lights[0].shadow.map = lights[0].shadow.map || { depthTexture: {} };
        renderer.clear();
        root.children.forEach((o) => log.push(o === tree ? "tree" : "man"));
    } } };
    const shadow = new SunShadow({ Vector3, DirectionalLight }, renderer, scene, sun), picture = () => {
        log.length = 0; renderer.shadowMap.render([], scene, camera); return log.join(" ");
    };
    assert.equal(picture(), "clear tree clear copy man");
    assert.equal(camera.layers.mask, 1, "but is not in the picture");
    assert.equal(picture(), "clear copy man");
    assert.equal(picture(), "copy man");
    shadow.wanted.target.x = 3;
    assert.equal(picture(), "tree copy man");
    assert.equal(sun.target.position.x, 0, "the light waits for its map");
    shadow.wanted.target.x = 50;
    assert.equal(picture(), "clear tree copy man");
    assert.equal(sun.target.position.x, 50, "unless the player is somewhere else");
    shadow.due = false;
    assert.equal(picture(), "");
});

test("shadows are sampled on the grid of the map, without noise from the screen", () => {
    const loaded = require("../assets/three.min.js"), THREE = loaded.Color ? loaded : globalThis.THREE;
    require("../assets/js/core.js");
    require("../assets/js/webgpu-start.js");
    require("../assets/js/atmosphere.js");
    globalThis.InselAdventure.Atmosphere.install(THREE);
    const chunk = THREE.ShaderChunk.shadowmap_pars_fragment, sun = chunk.slice(chunk.indexOf("float getShadow("), chunk.indexOf("return mix( 1.0, shadow"));
    assert.match(sun, /softShadow\( shadowMap/);
    assert.doesNotMatch(sun, /interleavedGradientNoise|vogelDiskSample/);
    assert.equal(chunk.split("uniform vec4 uClose;").length, 2);
});

test("the grid of the shadow map stays put around the player while walking and while the sun moves", () => {
    const { prototype } = globalThis.InselAdventure.Atmosphere, map = { sun: { shadow: { mapSize: { x: 2048 } } } };
    const vector = () => ({ set(x, y, z) {
        this.x = x; this.y = y; this.z = z;
    } });
    const anchor = { x: 2000, y: 20, z: 1500 }, texel = 152 / 2048;
    const phase = (turn, walked) => {
        const dir = { x: Math.cos(turn) * 0.8, y: 0.6, z: Math.sin(turn) * 0.8 }, target = vector();
        prototype.aim.call(map, vector(), target, dir, 0.04, anchor.x + walked, anchor.y, anchor.z, anchor);
        return ((target.x - anchor.x) * -Math.sin(turn) + (target.z - anchor.z) * Math.cos(turn)) / texel;
    };
    for (const [turn, walked] of [[0.3, 0], [0.3, 3.7], [0.31, 0], [0.35, 7.1]]) {
        const cells = phase(turn, walked);
        assert.ok(Math.abs(cells - Math.round(cells)) < 1e-6, turn + " " + walked + ": " + cells);
    }
});

test("the player is left to its own window", () => {
    const player = { visible: true, userData: {} }, deer = { visible: true, userData: {} }, moving = [];
    SunShadow.sortCasters([player, deer], [[], [], [], []], moving, player);
    assert.deepEqual(moving, [deer]);
});
