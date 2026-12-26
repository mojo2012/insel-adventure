"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
globalThis.self = globalThis;
require("../assets/three.min.js");
require("../assets/gltf-loader.min.js");
const THREE = globalThis.THREE;
require("../assets/js/core.js");
require("../assets/js/mesh-tools.js");
require("../assets/js/terrain-erosion.js");
require("../assets/js/terrain-places.js");
const { GameConfig, TerrainModel } = require("../assets/js/terrain-model.js");
const { CaveField } = require("../assets/js/interiors.js");
const { RelicLog } = require("../assets/js/relics.js");
const { loadScenes } = require("../assets/js/model-store.js");
const { read } = require("../assets/js/place-scenes.js");
const { packed, read: files, SCENES } = require("../tools/models/pack.js");

const SURFACES = ["stone", "rock", "carved", "wood", "iron", "cloth", "clay", "gold", "shimmer", "gills", "fungus"];
const PICTURES = ["voyage", "hands", "mountain", "hunt"];
const terrain = new TerrainModel(new GameConfig(GameConfig.ISLAND));
terrain.places.open();
const caves = terrain.places.list.filter((p) => ["cave", "cliffCave", "mine"].includes(p.kind));
const materials = () => Object.fromEntries(SURFACES.map((name) => [name, new THREE.MeshStandardMaterial({ name, color: 0x808080 })]));

async function scenes() {
  globalThis.InselAdventure.SceneData = files(SCENES);
  return loadScenes();
}

test("the page gets the scenes as they are in the files (node tools/models/pack.js)", () => {
  assert.equal(fs.readFileSync(path.join(SCENES.dir, SCENES.file), "utf8"), packed(SCENES));
});

test("every small cave and the old mine have their scene, with surfaces and pictures the game knows", async () => {
  const all = await scenes();
  assert.deepEqual(Object.keys(all).sort(), caves.map((p) => p.id).sort());
  for (const [id, root] of Object.entries(all)) {
    root.traverse((o) => { if (o.isMesh && o.material.userData.surface) assert.ok(SURFACES.includes(o.material.userData.surface), id + ": " + o.material.userData.surface); });
    const scene = read(THREE, root, materials());
    assert.ok(scene.group.children.length > 0 && scene.group.children.length < 12, id + " is drawn in " + scene.group.children.length + " pieces");
    for (const p of scene.paintings) assert.ok(PICTURES.includes(p.picture) && p.width > 0 && p.height > 0, id);
  }
});

test("finds of the caves are in their scene, once, within reach on the floor of the cave", async () => {
  const all = await scenes();
  for (const place of caves) {
    const plan = place.kind === "cliffCave" ? place.room : place.kind === "mine" ? "mine" : ["", "crack", "tomb", "pool"][place.index];
    const field = new CaveField(place, plan, (x, z) => terrain.groundHeightAt(x, z), terrain.noise);
    let marks = 0;
    all[place.id].traverse((o) => { if (o.userData.find) marks++; });
    const scene = read(THREE, all[place.id], materials()), wanted = RelicLog.all().filter((r) => r.place === place.id);
    assert.deepEqual(Object.keys(scene.finds).sort(), wanted.map((r) => r.id).sort(), place.id);
    assert.equal(marks, wanted.length, place.id + " has a find twice");
    for (const relic of wanted) {
      const at = scene.finds[relic.id], up = at.y - field.floorLocal(at.x, at.z);
      /* nearestFind in places.js reaches no higher than 2.5 m. */
      assert.ok(up > -0.05 && up < 2.4, relic.id + " is " + up + " above the floor");
      assert.ok(relic.stays || field.wallLocal(at.x, at.y + 0.3, at.z) < 0.2, relic.id + " is in the rock");
    }
    for (const [x, z, radius] of scene.obstacles) assert.ok(radius <= 2 && field.wallLocal(x, field.floorLocal(x, z) + 0.5, z) < 0.5, place.id + " obstacle at " + [x, z]);
  }
});

test("objects of one surface become one mesh, turned, mirrored and tinted as in the file", () => {
  const mats = materials(), root = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1);
  const red = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.2, 0.05, 0.05) }), plain = new THREE.MeshBasicMaterial();
  red.userData.surface = "clay";
  const one = new THREE.Mesh(box, red), two = new THREE.Mesh(box, red), own = new THREE.Mesh(box, plain), family = new THREE.Group();
  one.position.set(3, 0.5, 0); two.scale.set(-1, 2, 1); one.userData.radius = 0.7;
  family.position.set(0, 0, -5); family.rotation.y = 0.6; family.userData.find = "disc1";
  family.add(two); root.add(one, own, family);
  const scene = read(THREE, root, mats);
  assert.equal(scene.group.children.length, 2);
  assert.deepEqual(scene.obstacles, [[3, 0, 0.7]]);
  assert.ok(Math.abs(scene.finds.disc1.rot - 0.6) < 1e-6 && scene.finds.disc1.z === -5);
  const clay = scene.group.children.find((o) => o.material === mats.clay).geometry, at = clay.attributes;
  assert.equal(clay.index.count, box.index.count * 2);
  assert.ok(Math.abs(at.color.getX(0) * mats.clay.color.r - 0.2) < 1e-6);
  /* Every triangle still looks the way its normal does. */
  const [a, b, c, n] = [0, 1, 2, 3].map(() => new THREE.Vector3());
  for (let i = 0; i < clay.index.count; i += 3) {
    [a, b, c].forEach((v, k) => v.fromBufferAttribute(at.position, clay.index.getX(i + k)));
    n.fromBufferAttribute(at.normal, clay.index.getX(i));
    assert.ok(b.sub(a).cross(c.sub(a)).dot(n) > 0, "triangle " + i / 3);
  }
});
