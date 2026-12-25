"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const SunShadow = require("../assets/js/sun-shadow.js");

test("the still shadows are complete before they are used", () => {
  const plan = new SunShadow.Plan();
  assert.deepEqual(plan.step(false), { start: true, shares: [0, 1, 2, 3], swap: true }, "at the beginning all at once");
  for (let round = 0; round < 3; round++) for (let i = 0; i < SunShadow.PARTS; i++) {
    assert.deepEqual(plan.step(false), { start: i === 0, shares: [i], swap: i === SunShadow.PARTS - 1 });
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
    constructor(x = 0, y = 0, z = 0) { Object.assign(this, { x, y, z }); }
    copy(v) { return Object.assign(this, { x: v.x, y: v.y, z: v.z }); }
    distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
    subVectors(a, b) { return Object.assign(this, { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }); }
    angleTo() { return 0; }
  }
  class DirectionalLight {
    constructor() {
      this.position = new Vector3(); this.target = { position: new Vector3(), updateMatrixWorld() {} }; this.userData = {}; this.isLight = true;
      this.shadow = { camera: { copy() {} }, mapSize: { copy() {} }, map: null };
    }
    updateMatrixWorld() {}
  }
  const log = [], sun = new DirectionalLight(), tree = { visible: true, castShadow: true, userData: { shadowShare: 2 } }, man = { visible: true, userData: {} };
  const scene = { layers: {}, children: [sun, tree, man] };
  const renderer = { clear() { log.push("clear"); }, copyTextureToTexture() { log.push("copy"); }, shadowMap: { enabled: true, render(lights, root) {
    if (root === scene) return;
    lights[0].shadow.map = lights[0].shadow.map || { depthTexture: {} };
    renderer.clear();
    root.children.forEach((o) => log.push(o === tree ? "tree" : "man"));
  } } };
  const shadow = new SunShadow({ Vector3, DirectionalLight }, renderer, scene, sun), picture = () => { log.length = 0; renderer.shadowMap.render([], scene, {}); return log.join(" "); };
  assert.equal(picture(), "clear tree clear copy man");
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
