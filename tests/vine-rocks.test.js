"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
/** @type {any} */ (globalThis).self = globalThis;
/** @param {string} file @returns {any} */
const asset = (file) => require(path.join(__dirname, "..", "assets", file));
asset("three.min.js"); asset("gltf-loader.min.js"); asset("js/core.js"); asset("js/mesh-tools.js"); asset("js/data/world.js");
const VineRocks = asset("js/vine-rocks.js"), { load } = asset("js/model-store.js");
const { read, names, MODELS } = require("../tools/models/pack.js");
const THREE = globalThis.THREE, TAU = Math.PI * 2;

/** @type {any} */ let models;
/** @type {any[]} */ let rocks = [];
const places = globalThis.InselAdventure.GameData.world.rocks, ground = () => 3;
test.before(async () => {
    globalThis.InselAdventure.ModelData = read(MODELS);
    models = await load(THREE);
    rocks = places.map((/** @type {any} */ place) => VineRocks.rockOf(place, models.shapes(place.model), ground));
});

test("every rock of the island has its file with rock, scree and the height of its wall", () => {
    assert.deepEqual(names(MODELS).filter((/** @type {string} */ name) => name.startsWith("nature/vine-rock-")).sort(), places.map((/** @type {any} */ place) => place.model).sort());
    for (const { model } of places) {
        const parts = models.shapes(model);
        assert.deepEqual(Object.keys(parts).sort(), ["rock", "scree"], model);
        assert.ok(parts.rock.userData.top > 8, model);
    }
});

test("what one bumps into is where the rock is seen", () => {
    rocks.forEach((rock, i) => {
        const mesh = new THREE.Mesh(models.shapes(places[i].model).rock, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster();
        let off = 0, most = 0, count = 0;
        for (let k = 0; k < 40; k++) {
            for (const share of [0.1, 0.35, 0.6, 0.85]) {
                const a = (k + 0.37) / 40 * TAU, y = share * rock.h, out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
                ray.set(out.clone().multiplyScalar(20).setY(y), out.negate());
                const hit = ray.intersectObject(mesh)[0];
                assert.ok(hit, places[i].model);
                const d = Math.abs(20 - hit.distance - rock.radiusAt(a, y));
                off += d; most = Math.max(most, d); count++;
            }
        }
        assert.ok(off / count < 0.08, places[i].model + ": " + off / count);
        assert.ok(most < 1, places[i].model + ": " + most);
    });
});

test("one stands on the top as it is seen", () => {
    rocks.forEach((rock, i) => {
        const mesh = new THREE.Mesh(models.shapes(places[i].model).rock, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster();
        let off = 0, count = 0;
        for (let k = 0; k < 24; k++) {
            for (const share of [0.15, 0.45, 0.75]) {
                const a = (k + 0.31) / 24 * TAU, d = share * rock.radiusAt(a, rock.h);
                ray.set(new THREE.Vector3(Math.cos(a) * d, 40, Math.sin(a) * d), new THREE.Vector3(0, -1, 0));
                off += Math.abs(ray.intersectObject(mesh)[0].point.y - rock.crest(a, share)); count++;
            }
        }
        assert.ok(off / count < 0.15, places[i].model + ": " + off / count);
    });
});

test("vines hold best, moss and steps hold, some stretches hold badly", () => {
    for (const rock of rocks) {
        const vines = new VineRocks.TowerSurface(rock, rock.vine, 2, ground);
        assert.equal(vines.grip(), 1);
        const bare = [];
        for (let k = 0; k < 60; k++) {
            for (let y = 0.5; y < rock.h - 1; y += 0.7) {
                const a = k / 60 * TAU;
                if (!rock.overgrown(a)) {
                    bare.push(new VineRocks.TowerSurface(rock, a, y, ground).grip());
                }
            }
        }
        const middle = bare.reduce((sum, v) => sum + v, 0) / bare.length;
        assert.ok(middle > 0.62 && middle < 0.85, "" + middle);
        assert.ok(Math.min(...bare) < 0.6 && Math.max(...bare) <= 0.88);
    }
});

test("a rock changed in Blender is climbed and stood on as it is", () => {
    /* A plain block of 6 x 9 x 6 metres. */
    const block = new THREE.BoxGeometry(6, 12, 6).translate(0, 3, 0).toNonIndexed();
    const rock = new VineRocks.TowerRock({ x: 0, z: 0, y: 0, r: 3, room: 4, vine: 0 }, 9, block.attributes.position.array);
    assert.ok(Math.abs(rock.radiusAt(0, 4) - 3) < 1e-3 && Math.abs(rock.radiusAt(Math.PI / 4, 4) - Math.hypot(3, 3)) < 1e-3);
    assert.ok(Math.abs(rock.crest(1, 0) - 9) < 1e-3 && Math.abs(rock.crest(2, 0.8) - 9) < 1e-3);
    /* Its foot ends higher than the table begins. */
    const short = new VineRocks.TowerRock({ x: 0, z: 0, y: 0, r: 3, room: 4, vine: 0 }, 9, block.clone().translate(0, 1.5, 0).attributes.position.array);
    assert.ok(Math.abs(short.radiusAt(0, -2) - 3) < 1e-3);
});

test("the vines lie on the rock, with fewer triangles from afar", () => {
    const field = VineRocks.create(THREE, { places: places.slice(0, 2), models, ground, rockMaterial: new THREE.MeshStandardMaterial() });
    for (const rock of field.rocks) {
        const [near, far] = rock.levels.vines, at = near.attributes.position;
        assert.ok(far.index.count < near.index.count * 0.5, far.index.count + " of " + near.index.count);
        assert.ok(rock.levels.rock[1].index.count < rock.levels.rock[0].index.count);
        let loose = 0, all = 0;
        for (let i = 0; i < at.count; i += 7) {
            const x = at.getX(i) * rock.r, y = at.getY(i) * rock.r, z = at.getZ(i) * rock.r;
            if (y < 0 || y > rock.h - 0.5) {
                continue;
            }
            all++;
            if (Math.abs(Math.hypot(x, z) - rock.radiusAt(Math.atan2(z, x), y)) > 0.6) {
                loose++;
            }
        }
        /* Below a ledge a leaf may hang free. */
        assert.ok(loose < all * 0.01, loose + " of " + all + " hang in the air");
    }
});
