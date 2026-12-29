"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
/** @type {any} */ (globalThis).self = globalThis;
require("../assets/three.min.js");
require("../assets/gltf-loader.min.js");
const THREE = globalThis.THREE;
require("../assets/js/core.js");
require("../assets/js/mesh-tools.js");
require("../assets/js/terrain-erosion.js");
require("../assets/js/terrain-places.js");
const { GameConfig, TerrainModel } = require("../assets/js/terrain-model.js");
const { CaveField, SolidBoxes } = require("../assets/js/interiors.js");
const { RelicLog } = require("../assets/js/relics.js"), { Relics } = globalThis.InselAdventure;
const { load, loadScenes } = require("../assets/js/model-store.js");
const { read } = require("../assets/js/place-scenes.js");
const { packed, read: files, names, SCENES, MODELS } = require("../tools/models/pack.js");

const SURFACES = ["stone", "rock", "carved", "wood", "iron", "cloth", "clay", "leather", "pages", "gold", "quartz", "shimmer", "gills", "fungus", "sand", "basalt", "mossy", "ember", "thatch", "silk", "boulder", "cliff"];
const PICTURES = ["voyage", "hands", "mountain", "hunt"];
const terrain = new TerrainModel(new GameConfig(GameConfig.ISLAND));
terrain.places.open();
const caves = terrain.places.list.filter((p) => ["cave", "cliffCave", "mine", "colliery", "firetemple"].includes(p.kind));
const materials = () => Object.fromEntries(SURFACES.map((name) => [name, new THREE.MeshStandardMaterial({ name, color: 0x808080 })]));

async function scenes() {
    globalThis.InselAdventure.SceneData = files(SCENES);
    return loadScenes();
}

/** The models scenes refer to. */
let models = null;
function store() {
    if (!models) {
        globalThis.InselAdventure.ModelData = files(MODELS); models = load(THREE);
    }
    return models;
}

test("the page gets the scenes as they are in the files (node tools/models/pack.js)", () => {
    assert.equal(fs.readFileSync(path.join(SCENES.dir, SCENES.file), "utf8"), packed(SCENES));
});

test("every place of the island and the stranded boats, the stone circle and the great cliff have a scene, with surfaces and pictures the game knows", async () => {
    const all = await scenes();
    assert.deepEqual(Object.keys(all).sort(), [...new Set(terrain.places.list.map((p) => p.kind === "relic" ? "relic-" + p.form : p.id)), "wreck1", "wreck2", "stonecircle", "cliff"].sort());
    for (const [id, root] of Object.entries(all)) {
        root.traverse((o) => {
            if (o.isMesh && o.material.userData.surface) {
                assert.ok(SURFACES.includes(o.material.userData.surface), id + ": " + o.material.userData.surface);
            }
        });
        const scene = read(THREE, root, materials(), await store());
        assert.ok(scene.group.children.length > 0 && scene.group.children.length < 12, id + " is drawn in " + scene.group.children.length + " pieces");
        for (const p of scene.paintings) {
            assert.ok(PICTURES.includes(p.picture) && p.width > 0 && p.height > 0, id);
        }
    }
});

test("finds of the caves are in their scene, once, within reach on the floor of the cave", async () => {
    const all = await scenes();
    for (const place of caves) {
        const plan = place.kind === "cliffCave" ? place.room : place.kind !== "cave" ? place.kind : ["", "crack", "tomb", "pool"][place.index];
        const field = new CaveField(place, plan, (x, z) => terrain.groundHeightAt(x, z), terrain.noise);
        let marks = 0;
        all[place.id].traverse((o) => {
            if (o.userData.find) {
                marks++;
            }
        });
        const scene = read(THREE, all[place.id], materials(), await store()), wanted = Relics.all().filter((r) => r.place === place.id);
        assert.deepEqual(Object.keys(scene.finds).sort(), wanted.map((r) => r.id).sort(), place.id);
        assert.equal(marks, wanted.length, place.id + " has a find twice");
        for (const relic of wanted) {
            const at = scene.finds[relic.id], up = at.y - field.floorLocal(at.x, at.z);
            /* nearestFind in places.js reaches no higher than 2.5 m. */
            assert.ok(up > -0.05 && up < 2.4, relic.id + " is " + up + " above the floor");
            assert.ok(relic.stays || field.wallLocal(at.x, at.y + 0.3, at.z) < 0.2, relic.id + " is in the rock");
        }
        for (const [x, z, radius] of scene.obstacles) {
            if (!(field.plan.lava || []).some((lake) => Math.hypot(lake[0] - z, lake[1] - x) < 0.01)) {
                assert.ok(radius <= 2 && field.wallLocal(x, field.floorLocal(x, z) + 0.5, z) < 0.5, place.id + " obstacle at " + [x, z]);
            }
        }
    }
});

test("the great mine has its veins in the wall, facing open space, and the fall of rock in the way", async () => {
    const place = caves.find((p) => p.kind === "colliery"), scene = read(THREE, (await scenes()).colliery, materials(), await store());
    const field = new CaveField(place, "colliery", (x, z) => terrain.groundHeightAt(x, z), terrain.noise), { ItemCatalog } = globalThis.InselAdventure;
    assert.equal(scene.veins.length, 11);
    for (const v of scene.veins) {
        const name = v.ore + " at " + [v.x, v.z];
        assert.ok(ItemCatalog.HIDDEN_UNTIL_FOUND.includes(v.ore), name);
        assert.ok(Math.abs(field.wallLocal(v.x, v.y, v.z)) < 0.3 && field.wallLocal(v.x + v.nx, v.y, v.z + v.nz) < -0.3, name);
        const up = v.y - field.floorLocal(v.x + v.nx, v.z + v.nz);
        assert.ok(up > 0.5 && up < 2.5, name + " is " + up + " above the floor");
    }
    /* Posts, shaft, bench, barrels, crates, pump, lorries, crystals. */
    assert.equal(scene.obstacles.length, 20);
    const fall = scene.until[RelicLog.FALL];
    assert.deepEqual(Object.keys(scene.until), [RelicLog.FALL]);
    assert.equal(fall.obstacles.length, 1);
    assert.ok(fall.group.children.length > 0 && !scene.obstacles.some((o) => Math.hypot(o[0] - fall.x, o[1] - fall.z) < 0.1));
    /* Too wide to squeeze by on either side of the gallery. */
    for (let x = fall.x - 4; x < fall.x + 4; x += 0.1) {
        if (field.wallLocal(x, field.floorLocal(x, fall.z) + 1.1, fall.z) < -0.42) {
            assert.ok(Math.abs(x - fall.x) < fall.obstacles[0][2] + 0.42, "gap at " + x);
        }
    }
});

test("the settlement stands on its ground, its finds can be reached and its cabins entered", async () => {
    const p = terrain.places.find("settlement")[0], all = await scenes(), scene = read(THREE, all.settlement, materials(), await store()), boxes = new SolidBoxes();
    const ground = (x, z) => terrain.groundHeightAt(p.x + x * p.uz + z * p.ux, p.z - x * p.ux + z * p.uz) - p.h;
    for (const b of scene.solids) {
        assert.ok(b.hx > 0 && b.hz > 0 && b.y1 >= b.y0 && b.y2 >= b.y0 && Math.max(b.y1, b.y2) > b.y0, "solid at " + [b.x, b.z]);
        boxes.add({ ...b });
    }
    for (const plant of scene.plants) {
        const at = new THREE.Vector3().setFromMatrixPosition(plant.matrix);
        assert.ok(plant.kind === "shrub" && Math.abs(at.y - ground(at.x, at.z)) < 0.4, "shrub at " + at.toArray());
    }
    const floor = (x, z, from) => Math.max(ground(x, z), boxes.floorAt(x, z, from) ?? -Infinity);
    const wanted = Relics.all().filter((r) => r.place === "settlement");
    assert.deepEqual(Object.keys(scene.finds).sort(), wanted.map((r) => r.id).sort());
    for (const [id, at] of Object.entries(scene.finds)) {
    /* From somewhere within arm's length, on the ground or a floor, not in a wall. */
        let near = false;
        for (let a = 0; a < 6.28 && !near; a += 0.4) {
            for (const d of [0.6, 1, 1.4]) {
                const x = at.x + Math.cos(a) * d, z = at.z + Math.sin(a) * d, y = floor(x, z, at.y - 0.3), free = boxes.resolve(x, z, y, 0.3, 1.7);
                if (at.y - y > -0.1 && at.y - y < 2.4 && Math.hypot(free.x - x, free.z - z) < 0.01) {
                    near = true;
                }
            }
        }
        assert.ok(near, id);
    }
    /* The way through the door, at the origin of a cabin its front looks along +z. */
    const doors = [];
    all.settlement.traverse((o) => {
        if (/^cabin/.test(o.name)) {
            doors.push(o);
        }
    });
    assert.equal(doors.length, 5);
    for (const cabin of doors.filter((o) => o.name !== "cabin002")) {   // that one fell down
        for (let out = 0; out < 5; out += 0.2) {
            const at = new THREE.Vector3(0, 0, out).applyMatrix4(cabin.matrixWorld), y = floor(at.x, at.z, at.y + 0.2), free = boxes.resolve(at.x, at.z, y, 0.3, 1.7);
            assert.ok(Math.hypot(free.x - at.x, free.z - at.z) < 0.01, cabin.name + " is shut " + out + " m from its middle");
        }
    }
    assert.equal(scene.signs.length, 3);
});

test("a solid may be turned and slope to its front, and is not drawn", () => {
    const root = new THREE.Group(), wedge = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4), new THREE.MeshStandardMaterial()), at = wedge.geometry.attributes.position;
    for (let i = 0; i < at.count; i++) {
        if (at.getY(i) > 0 && at.getZ(i) > 0) {
            at.setY(i, 0.1);
        }
    }
    wedge.userData.solid = true; wedge.position.set(5, 1, -3); wedge.rotation.y = 0.8; root.add(wedge);
    const { group, solids: [b] } = read(THREE, root, materials());
    assert.equal(group.children.length, 0);
    for (const [key, value] of Object.entries({ x: 5, z: -3, hx: 1, hz: 2, rot: 0.8, y0: 0.5, y1: 1.5, y2: 1.1 })) {
        assert.ok(Math.abs(b[key] - value) < 1e-5, key + " " + b[key]);
    }
});

test("a model stands where a scene refers to it, and only the editor sees the mesh there", async () => {
    const all = await scenes(), known = names(MODELS), models = await store(), used = {};
    for (const [id, root] of Object.entries(all)) {
        root.traverse((o) => {
            if (!o.userData.model) {
                return;
            }
            assert.ok(known.includes(o.userData.model), id + ": " + o.userData.model);
            assert.ok(!o.isMesh && !o.children.some((c) => c.isMesh && !c.name), id + ": " + o.name + " is packed twice");
            used[o.userData.model] = (used[o.userData.model] || 0) + 1;
        });
    }
    assert.ok(used["props/barrel"] > 8 && used["props/hull"] === 2 && used["props/lorry"] === 5, JSON.stringify(used));
    const root = new THREE.Group(), barrel = new THREE.Mesh(new THREE.BoxGeometry(9, 9, 9), new THREE.MeshStandardMaterial());
    barrel.userData = { model: "props/barrel", radius: 0.5 }; barrel.position.set(4, 1, -2); barrel.scale.setScalar(2); root.add(barrel);
    const scene = read(THREE, root, materials(), models), box = new THREE.Box3().setFromObject(scene.group);
    assert.deepEqual(scene.obstacles, [[4, -2, 0.5]]);
    assert.ok(Math.abs(box.min.y - 1) < 0.01 && Math.abs(box.max.y - 3) < 0.01 && box.max.x - box.min.x < 1.7, "the barrel, twice as large");
});

test("objects of one surface become one mesh, turned, mirrored and tinted as in the file", () => {
    const mats = materials(), root = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1);
    const red = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.2, 0.05, 0.05) }), plain = new THREE.MeshBasicMaterial();
    red.userData.surface = "clay";
    const one = new THREE.Mesh(box, red), two = new THREE.Mesh(box, red), own = new THREE.Mesh(box, plain), family = new THREE.Group();
    one.position.set(3, 0.5, 0); two.scale.set(-1, 2, 1); one.userData.radius = 0.7;
    family.position.set(0, 0, -5); family.rotation.y = 0.6; family.userData.find = "disc1";
    family.add(two); root.add(one, own, family);
    const wreck = new THREE.Group(), vein = new THREE.Object3D(), stone = new THREE.Mesh(box, red);
    wreck.userData = { until: "event", radius: 2 }; wreck.position.x = 9; wreck.add(stone);
    vein.userData.vein = "coal"; vein.rotation.y = Math.PI / 2; root.add(wreck, vein);
    const scene = read(THREE, root, mats);
    assert.equal(scene.group.children.length, 2);
    assert.deepEqual(scene.obstacles, [[3, 0, 0.7]]);
    assert.deepEqual(scene.until.event.obstacles, [[9, 0, 2]]);
    assert.equal(scene.until.event.group.children.length, 1);
    assert.ok(scene.veins[0].ore === "coal" && Math.abs(scene.veins[0].nx - 1) < 1e-6);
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

test("finds of temples, village, ships and balloon are in their scene, once", async () => {
    const all = await scenes();
    for (const place of terrain.places.list.filter((p) => !caves.includes(p) && p.kind !== "relic")) {
        const marks = [];
        all[place.id].traverse((o) => {
            if (o.userData.find) {
                marks.push(o.userData.find);
            }
        });
        assert.deepEqual(marks.sort(), Relics.all().filter((r) => r.place === place.id).map((r) => r.id).sort(), place.id);
    }
    /* Relics in the woods share files, so theirs are in the list. */
    for (const relic of Relics.all()) {
        assert.equal(!!relic.at, /^relic/.test(relic.place), relic.id);
    }
});

test("both gates shut the way until they are opened", async () => {
    const all = await scenes(), models = await store(), sun = read(THREE, all.temple, materials(), models), fire = read(THREE, all.firetemple, materials(), models);
    const gate = sun.until[RelicLog.GATE], stone = fire.until[RelicLog.FIRE], Plan = require("../assets/js/temple-plan.js");
    assert.ok(gate.group.children.length && gate.solids.length === 1 && gate.solids[0].y1 - gate.y > 2);
    assert.ok(!sun.solids.some((b) => Math.abs(b.x - gate.x) < 0.9 && Math.abs(b.z - gate.z) < 0.2 && b.y0 < gate.y + 1 && b.y1 > gate.y + 1));
    assert.ok(stone.group.children.length);
    assert.deepEqual(stone.obstacles.map((o) => o.map((v) => +v.toFixed(3))), [[Plan.GATE.x, Plan.GATE.z, Plan.GATE.r]]);
});

test("the sun temple is a filled pyramid, not a hollow shell", async () => {
    const scene = read(THREE, (await scenes()).temple, materials(), await store()), boxes = new SolidBoxes(), TIER = 1.8, TIERS = 5;
    for (const b of scene.solids) {
        boxes.add({ ...b });
    }
    const tops = [];
    for (let i = 0; i < TIERS; i++) {
        tops.push(boxes.floorAt(16 - i * 2 - 1, 0, 40));
    }
    for (let i = 0; i < TIERS; i++) {
        assert.ok(tops[i] > (i ? tops[i - 1] + TIER * 0.5 : 1), "terrace " + i + " is at " + tops[i]);
        for (let x = -14.8 + i * 2; x <= 14.8 - i * 2; x += 2.4) {
            for (let z = -14.8 + i * 2; z <= 14.8 - i * 2; z += 2.4) {
                assert.equal(boxes.open(x, (tops[i] + (tops[i - 1] || 0)) / 2, z, 0), false, "no collision inside tier " + i + " at " + [x, z]);
            }
        }
    }
});

test("the stone face before the halls of fire carries whoever comes down the hill onto it", async () => {
    const p = terrain.places.find("firesite")[0], root = (await scenes()).firesite, scene = read(THREE, root, materials(), await store()), boxes = new SolidBoxes();
    const ground = (/** @type {number} */ x, /** @type {number} */ z) => terrain.groundHeightAt(p.x + x * p.uz + z * p.ux, p.z - x * p.ux + z * p.uz) - p.h;
    for (const b of scene.solids) {
        boxes.add({ ...b });
    }
    scene.group.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    let seen = 0;
    for (let x = -8.6; x < 9; x += 1.3) {
        for (let z = -8.4; z < 0; z += 0.7) {
            ray.set(new THREE.Vector3(x, 40, z), new THREE.Vector3(0, -1, 0));
            const top = ray.intersectObject(scene.group, true)[0]?.point.y ?? -Infinity;
            if (top < ground(x, z) + 0.5) {
                continue;
            }
            seen++;
            /* Nobody sinks in, floats above it or falls through. */
            assert.ok(Math.abs((boxes.floorAt(x, z, top + 0.3) ?? -99) - top) < 0.3, "roof at " + [x, z] + " is at " + top + ", one stands at " + boxes.floorAt(x, z, top + 0.3));
        }
    }
    assert.ok(seen > 60, "only " + seen + " places on the roof");
    /* The door below it stays open. */
    for (let z = 6; z > -6; z -= 0.25) {
        const free = boxes.resolve(0, z, 0, 0.42, 1.8);
        assert.ok(Math.hypot(free.x, free.z - z) < 0.01, "the door is shut at " + z);
    }
});

test("things on the ground follow it where a file is used in several places, parts are kept apart", () => {
    const root = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1), stand = new THREE.Group(), stone = new THREE.Mesh(box, new THREE.MeshStandardMaterial());
    const fixed = new THREE.Mesh(box, stone.material), solid = new THREE.Mesh(box, stone.material), basket = new THREE.Group(), sign = new THREE.Object3D();
    stand.userData.ground = true; stand.position.set(4, 1, 0); solid.userData.solid = true; stand.add(stone, solid);
    basket.userData.part = "basket"; basket.position.set(0, 8, 0); basket.rotation.y = 1;
    sign.userData = { sign: "signs.aurora", width: 1, height: 1 }; sign.position.z = 0.7; basket.add(sign, new THREE.Mesh(box, stone.material));
    root.add(stand, fixed, basket);
    const scene = read(THREE, root, materials(), null, (x) => x * 10), size = new THREE.Box3().setFromObject(scene.group);
    assert.ok(Math.abs(size.max.y - 41.5) < 1e-5 && Math.abs(size.min.y + 0.5) < 1e-5, "one is lifted, the other is not");
    assert.ok(Math.abs(scene.solids[0].y1 - 41.5) < 1e-5);
    const part = scene.parts.basket;
    assert.ok(Math.abs(part.group.position.y - 8) < 1e-5 && Math.abs(part.group.children[0].geometry.attributes.position.getY(0)) < 0.51);
    assert.ok(Math.abs(part.signs[0].at[2] - 0.7) < 1e-5 && scene.signs.length === 0);
});

test("the stones of the circle stand in the ground and in the way", async () => {
    const root = (await scenes()).stonecircle, scene = read(THREE, root, materials(), null, (x, z) => x + z);
    assert.equal(scene.obstacles.length, 10);
    assert.equal(scene.group.children.length, 1);
    for (const stone of root.children[0].children.length ? root.children[0].children : root.children) {
        assert.ok(stone.userData.ground && stone.userData.radius > 0, stone.name);
        const box = new THREE.Box3().setFromObject(stone);
        assert.ok(box.min.y < 0 && box.max.y > 1, stone.name + " from " + box.min.y + " to " + box.max.y);
    }
});
