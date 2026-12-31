"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const loaded = require("../assets/three.min.js");
const THREE = loaded.Color ? loaded : globalThis.THREE;
/** @type {any} */ (globalThis).self = globalThis;
require("../assets/gltf-loader.min.js");
["core", "mesh-tools", "fruit-trees", "tree-species", "crown-levels", "whole-trees"].forEach((name) => require("../assets/js/" + name + ".js"));
const { load } = require("../assets/js/model-store.js");
const { read, MODELS } = require("../tools/models/pack.js");
const TreeShapes = require("../assets/js/tree-shapes.js");

/* The painted leaves and barks do not matter here. */
const nature = new Proxy({}, { get: (_, name) => name === "geo" ? {} : name === "photograph" || name === "leaves" ? () => null : { map: null } });
/** @type {any} */
let shapes = null;
test.before(async () => {
    globalThis.InselAdventure.ModelData = read(MODELS);
    shapes = TreeShapes.create(THREE, { lerp: (a, b, t) => a + (b - a) * t, nature, models: await load(THREE) });
});

test("a limb is never thicker than the trunk it grows from", () => {
    for (const at of [0.3, 0.6, 0.95]) {
        assert.ok(shapes.limbWidth("trunk", 1, at, 99) < 99);
        assert.equal(shapes.limbWidth("trunk", 1, at, 0.01), 0.01, "slim limbs stay as they are");
    }
    assert.ok(shapes.limbWidth("trunk", 1, 0.9, 99) < shapes.limbWidth("trunk", 1, 0.2, 99), "slimmer towards the top");
});

test("earth lies around the foot of a tree on a slope only, and follows it", () => {
    assert.equal(shapes.moundAt(() => 5, 0, 0, 1), null);
    assert.equal(shapes.moundAt((x) => x * 0.2, 0, 0, 1), null);
    const mound = shapes.moundAt((x) => x * 0.8, 10, 0, 2), up = new THREE.Vector3(0, 1, 0).applyQuaternion(mound.q);
    assert.ok(mound.x < 10, "creeps downhill");
    assert.ok(Math.abs(mound.y - mound.x * 0.8) < 1e-9, "on the ground");
    assert.ok(Math.abs(up.x / up.y + 0.8) < 1e-6, "tilted like the slope");
});

test("the numbers of a trunk describe the shape in its file, so that cut pieces fit", () => {
    for (const [name, y] of /** @type {[string, number][]} */ ([["trunk", 0.45], ["pineTrunk", 0.45], ["palmTrunk", 0.5]])) {
        const at = shapes.treeGeo[name].attributes.position, shape = shapes.TRUNK_SHAPES[name], ring = [];
        for (let i = 0; i < at.count; i++) {
            if (Math.abs(at.getY(i) - y) < 0.02) {
                ring.push([at.getX(i), at.getZ(i)]);
            }
        }
        assert.ok(ring.length > 8, name);
        for (const [x, z] of ring) {
            const wide = Math.hypot(x - shapes.trunkBend(shape, y), z);
            assert.ok(Math.abs(wide / shapes.trunkRadius(shape, y) - 1) < 0.15, name + " is " + wide + " wide");
        }
    }
});

test("the line of a whole tree is where its trunk stands, for the axe and for climbing", () => {
    assert.deepEqual(Object.keys(shapes.whole), ["birch"]);
    for (const [i, tree] of shapes.whole.birch.trees.entries()) {
        const shape = shapes.TRUNK_SHAPES["birchTrunk" + i], at = tree.trunk.attributes.position, half = 0.6;
        let inside = 0;
        assert.ok(shape.line[0] < 0.01 && Math.abs(shape.line.at(-4) - 1) < 0.02, "from the ground to the top");
        for (let k = 4; k < shape.line.length; k += 4) {
            assert.ok(shape.line[k] > shape.line[k - 4], "upwards");
        }
        let checked = 0;
        for (let k = 0; k < at.count; k++) {
            const y = at.getY(k);
            if (y > 0.02 && y < half) {
                const off = Math.hypot(at.getX(k) - shapes.trunkBend(shape, y), at.getZ(k) - shapes.trunkAside(shape, y));
                checked++;
                if (off < shapes.trunkRadius(shape, y) * 1.6) {
                    inside++;
                }
            }
        }
        /* The rest is the beginning of a thick limb. */
        assert.ok(checked > 100 && inside / checked > 0.9, "tree " + i + ": " + inside + " of " + checked);
        /* What is felled lies on that line, too. */
        const log = shapes.trunkPiece(shape, 0.1, 1, 8, 12).attributes.position;
        for (let k = 0; k < log.count; k++) {
            assert.ok([log.getX(k), log.getY(k), log.getZ(k)].every(Number.isFinite));
        }
        assert.ok(tree.foot > 0.1 && tree.foot < 0.2 && tree.reach > 0.2 && tree.reach < 0.45);
        assert.ok(shapes.wholeOf({ kind: "birch", number: i }).trunk === "birchTrunk" + i);
    }
    assert.equal(shapes.wholeOf({ kind: "oak", number: 0 }), null);
});

test("a trunk is found where the tree stands, turned and grown", () => {
    const high = 13, turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 2);
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(5, 7, -3), turn, new THREE.Vector3(high, high, high));
    const trunk = shapes.placedTrunk("birchTrunk0", matrix), foot = trunk.axis(0).clone(), top = trunk.axis(1);
    assert.equal(trunk.high, high);
    assert.ok(Math.hypot(foot.x - 5, foot.y - 7, foot.z + 3) < 0.05);
    assert.ok(Math.abs(top.y - 7 - high) < 0.05);
    assert.ok(trunk.radius(0.1) > trunk.radius(0.5) && trunk.radius(0.5) > 0.05);
    const chest = shapes.wholeRadius(shapes.wholeOf({ kind: "birch", number: 0 }), high);
    assert.ok(chest > 0.15 && chest < trunk.radius(0) + 1e-9, "one bumps into the trunk, not into air: " + chest);
});

test("a finer shape has four times the triangles in the same place", () => {
    const { finer } = globalThis.InselAdventure.MeshTools, plain = new THREE.PlaneGeometry(2, 2), made = finer(THREE, plain);
    assert.equal(made.index.count, plain.index.count * 4);
    assert.equal(made.attributes.position.count, 9, "corners in between are shared");
    made.computeBoundingBox();
    assert.deepEqual([made.boundingBox.min.x, made.boundingBox.max.y], [-1, 1]);
    assert.equal(made.attributes.uv.itemSize, 2);
});
