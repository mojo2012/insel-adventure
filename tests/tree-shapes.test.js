"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const loaded = require("../assets/three.min.js");
const THREE = loaded.Color ? loaded : globalThis.THREE;
["core", "mesh-tools", "fruit-trees"].forEach((name) => require("../assets/js/" + name + ".js"));
const TreeShapes = require("../assets/js/tree-shapes.js");

/* The painted leaves and barks do not matter here. */
const nature = new Proxy({}, { get: (_, name) => name === "geo" ? {} : { map: null } });
const shapes = TreeShapes.create(THREE, { lerp: (a, b, t) => a + (b - a) * t, nature, models: { shape: () => null } });

test("a limb is never thicker than the trunk it grows from", () => {
  for (const at of [0.3, 0.6, 0.95]) {
    assert.ok(shapes.limbWidth("trunk", 1, at, 99, "branch") < 99);
    assert.equal(shapes.limbWidth("trunk", 1, at, 0.01, "branch"), 0.01, "slim limbs stay as they are");
  }
  assert.ok(shapes.limbWidth("trunk", 1, 0.9, 99, "branch") < shapes.limbWidth("trunk", 1, 0.2, 99, "branch"), "slimmer towards the top");
});

test("earth lies around the foot of a tree on a slope only, and follows it", () => {
  assert.equal(shapes.moundAt(() => 5, 0, 0, 1), null);
  assert.equal(shapes.moundAt((x) => x * 0.2, 0, 0, 1), null);
  const mound = shapes.moundAt((x) => x * 0.8, 10, 0, 2), up = new THREE.Vector3(0, 1, 0).applyQuaternion(mound.q);
  assert.ok(mound.x < 10, "creeps downhill");
  assert.ok(Math.abs(mound.y - mound.x * 0.8) < 1e-9, "on the ground");
  assert.ok(Math.abs(up.x / up.y + 0.8) < 1e-6, "tilted like the slope");
});
