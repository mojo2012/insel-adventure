"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const PhotoScans = require("../assets/js/photo-scans.js");

test("colour and height become one texture", () => {
  const out = PhotoScans.combine([10, 20, 30, 255], [1, 2, 3, 255], 2);
  assert.deepEqual([...out], [10, 20, 30, 3]);
});

test("the rock mask is level on flat stone and tilts across a ramp", () => {
  const size = 8, relief = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) { relief[i * 4] = 7; relief[i * 4 + 1] = 9; relief[i * 4 + 2] = 100; }
  let mask = PhotoScans.rockMask(relief, size);
  assert.deepEqual([...mask.slice(0, 4)], [7, 9, 128, 128]);
  for (let i = 0; i < size * size; i++) relief[i * 4 + 2] = (i % size) * 30;
  mask = PhotoScans.rockMask(relief, 8);
  assert.ok(mask[3 * 4 + 2] < 128 && mask[3 * 4 + 3] === 128, "slopes along x only");
});

test("without scans the game paints its own textures", async () => {
  assert.equal(await PhotoScans.load(16), null);
});

test("all scans are there and the page loads them before the game", () => {
  const root = path.join(__dirname, ".."), data = fs.readFileSync(path.join(root, "assets/js/photo-textures.js"), "utf8");
  for (const name of ["meadow", "litter", "sand", "gravel", "rock", "bark", "wood", "palm", "pineBark", "clay", "thatch", "soil", "iron", "cloth", "mud"]) {
    assert.match(data, new RegExp("\\n  " + name + ": \\[\"data:image/webp;base64,"));
  }
  assert.match(data, /\n  leaves: \["data:image\/webp;base64,/);
  assert.ok(data.length < 7e6, "small enough to download");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const at = (file) => html.indexOf("assets/js/" + file + '"');
  assert.ok(at("photo-textures.js") > 0 && at("photo-textures.js") < at("game-app.js") && at("photo-scans.js") < at("game-app.js"));
});

test("leaves lie on the sheet with the tip on top, each in its own place", () => {
  const seen = [];
  for (const [kind, count] of [["fern", 3], ["fir", 4], ["broad", 4], ["birch", 3], ["willow", 2], ["dock", 2], ["blade", 3], ["plain", 1], ["jagged", 2], ["lobed", 1], ["oval", 1], ["trefoil", 1], ["round", 1],
    ["daisy", 1], ["poppy", 1], ["cornflower", 1], ["buttercup", 1], ["celandine", 1], ["clover", 1], ["violet", 1], ["dandelion", 1]]) {
    for (let i = 0; i < count; i++) {
      const [u0, u1, stalk, tip] = PhotoScans.leafUv(kind, i);
      assert.ok(u0 >= 0 && u1 <= 1 && u0 < u1 && tip >= 0 && stalk <= 1 && tip < stalk, kind + i);
      for (const o of seen) assert.ok(u1 <= o[0] || u0 >= o[1] || stalk <= o[3] || tip >= o[2], kind + i + " overlaps");
      seen.push([u0, u1, stalk, tip]);
    }
    assert.deepEqual(PhotoScans.leafUv(kind, count), PhotoScans.leafUv(kind, 0), "starts over");
  }
});

test("grain runs along the longer side of a plank", () => {
  const uv = PhotoScans.boxUv(new Float32Array([0, 0, 0, 4, 0, 0, 4, 1, 0]), 2, [0, 0]);
  assert.ok(Math.abs(uv[2] - uv[0] - 2) < 1e-6 && Math.abs(uv[5] - uv[3] - 0.5) < 1e-6);
});

test("flowers use the photographs when there are some and are painted otherwise", () => {
  const loaded = require("../assets/three.min.js"), THREE = loaded.Color ? loaded : globalThis.THREE;
  for (const file of ["core", "mesh-tools", "nature-models"]) require("../assets/js/" + file + ".js");
  require("../assets/js/undergrowth.js");
  const Undergrowth = globalThis.InselAdventure.Undergrowth;
  for (const kind of ["daisy", "poppy", "cornflower", "buttercup", "lavender", "clover", "dandelion", "marigold"]) {
    const painted = Undergrowth.geometry(THREE, kind), photo = Undergrowth.geometry(THREE, kind, PhotoScans.leafUv);
    assert.equal(painted.attributes.uv, undefined, kind);
    assert.equal(photo.attributes.uv.count, photo.attributes.position.count, kind);
    assert.ok([...photo.attributes.uv.array, ...photo.attributes.position.array].every(Number.isFinite), kind);
    assert.ok([...photo.attributes.uv.array].every((v) => v >= 0 && v <= 1), kind);
  }
});

test("the page does not shine through the edges of leaves", () => {
  const app = fs.readFileSync(path.join(__dirname, "../assets/js/game-app.js"), "utf8");
  assert.match(app, /getContext\("webgl2", \{ alpha: false/);
});
