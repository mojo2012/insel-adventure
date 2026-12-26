"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
globalThis.self = globalThis;
require("../assets/three.min.js");
require("../assets/gltf-loader.min.js");
const THREE = globalThis.THREE, { load } = require("../assets/js/model-store.js");
const { SURFACES } = require("../assets/js/photo-scans.js");
const { packed, DIR } = require("../tools/models/pack.js");

/* Parts the game asks for by name, see home-buildings.js. */
const PARTS = { bed: ["foot"], cabinet: ["foot", "doorLeft", "doorRight"], chest: ["foot", "lid"] };
const files = fs.readdirSync(DIR).filter((file) => file.endsWith(".glb"));

async function store() {
  globalThis.InselAdventure.ModelData = Object.fromEntries(files.map((file) => [path.basename(file, ".glb"), fs.readFileSync(path.join(DIR, file)).toString("base64")]));
  return load(THREE);
}

test("the page gets the models as they are in the files (node tools/models/pack.js)", () => {
  assert.equal(fs.readFileSync(path.join(DIR, "models.js"), "utf8"), packed());
});

test("every model has its parts, a collider and only surfaces the game knows", async () => {
  const models = await store();
  assert.deepEqual(Object.keys(models.models).sort(), Object.keys(PARTS).sort());
  for (const [name, parts] of Object.entries(PARTS)) {
    const made = models.make(name, 0);
    for (const part of parts) assert.ok(made.part(part), name + " has no " + part);
    assert.ok(made.collider && made.collider.hx > 0.2 && made.collider.hz > 0.2 && made.collider.height > 0.2, name + " has no collider");
    assert.equal(made.part("collider"), undefined, "the collider is not drawn");
    let meshes = 0;
    made.group.traverse((o) => {
      if (!o.isMesh) return;
      meshes++;
      const surface = o.material.userData.surface;
      if (surface) assert.ok(SURFACES[surface], name + ": " + surface);
    });
    assert.ok(meshes > 0 && meshes < 24, name + " is drawn in " + meshes + " pieces");
    const box = new THREE.Box3().setFromObject(made.group);
    assert.ok(box.min.y < 0.1 && box.min.y > -0.5, name + " does not stand on the ground");
  }
});

test("only the foot of a model on a slope reaches down, and each has its own", async () => {
  const models = await store(), flat = models.make("chest", 0), slope = models.make("chest", 0.5);
  const low = (o) => new THREE.Box3().setFromObject(o).min.y, high = (o) => new THREE.Box3().setFromObject(o).max.y;
  assert.ok(Math.abs(low(flat.part("foot")) - low(slope.part("foot")) - 0.5) < 1e-6);
  assert.equal(high(flat.part("foot")), high(slope.part("foot")));
  assert.equal(low(flat.part("lid")), low(slope.part("lid")));
  assert.equal(low(models.make("chest", 0).part("foot")), low(flat.part("foot")));
});
