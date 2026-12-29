"use strict";
const test = require("node:test");
const assert = require("node:assert");
require("../assets/js/core.js");
require("../assets/js/terrain-erosion.js");
require("../assets/js/terrain-places.js");
const { GameConfig, TerrainModel } = require("../assets/js/terrain-model.js");
const { CaveField, SolidBoxes } = require("../assets/js/interiors.js");

const plans = place => place.kind === "cliffCave" ? place.room : place.kind === "cave" ? ["", "crack", "tomb", "pool"][place.index] : place.kind;

for (const size of ["small", "normal", "large", "huge"]) {
    const terrain = new TerrainModel(new GameConfig(size));
    terrain.places.open();
    const caves = terrain.places.list.filter(p => /cave|mine|colliery|firetemple/i.test(p.kind))
        .map(p => new CaveField(p, plans(p), (x, z) => terrain.groundHeightAt(x, z), terrain.noise));

    test("caves lie under solid ground: " + size, () => {
        assert.strictEqual(caves.length, 11);
        for (const cave of caves) {
            for (const path of cave.plan.paths) {
                for (const n of path) {
                    if (n[0] > -5) {
                        continue;
                    }
                    const at = cave.toWorld(n[1], n[0]), cover = terrain.groundHeightAt(at.x, at.z) - cave.place.h - n[2] - n[4];
                    assert.ok(cover > 0.8, cave.place.id + " at " + n[0] + ": cover " + cover.toFixed(1));
                }
            }
        }
    });
    test("no opening in sight is ever missing: " + size, () => {
        for (const cave of caves) {
            const rooms = cave.plan.paths.flatMap(p => p.filter(n => n[0] < -5)), doors = [[0.5, 0, 0, cave.door.r, cave.door.h]].concat((cave.plan.windows || []).map(w => w[1]));
            for (const n of rooms) {
                for (let k = 0; k < 6; k++) {
                    const x = n[1] + (k % 3 - 1) * n[3] * 0.6, y = n[2] + (k < 3 ? 0.8 : n[4] * 0.8), z = n[0];
                    const at = cave.toWorld(x, z), exits = cave.exitsFrom(at.x, y + cave.place.h, at.z);
                    if (!exits) {
                        continue;
                    }
                    doors.forEach(d => {
                        for (let i = 0; i < 12; i++) {
                            const tx = d[1] + d[3] * 0.8 * (i % 4 / 1.5 - 1), ty = d[2] + d[4] * (0.2 + 0.3 * Math.floor(i / 4));
                            let open = true;
                            for (let t = 0.01; t < 0.99 && open; t += 0.01) {
                                open = cave.caveLocal(x + (tx - x) * t, y + (ty - y) * t, z + (d[0] - z) * t) < 0;
                            }
                            const door = cave.toWorld(d[1], d[0]);
                            if (open) {
                                assert.ok(exits.some(e => Math.hypot(e.x - door.x, e.z - door.z) < 0.01), cave.place.id + " from " + [x, y, z]);
                            }
                        }
                    });
                }
            }
            const end = cave.plan.paths[0].at(-1), far = cave.toWorld(end[1], end[0]);
            if (cave.planName === "pool" || cave.planName === "crack") {
                assert.deepStrictEqual(cave.exitsFrom(far.x, cave.place.h + end[2] + 1.6, far.z), []);
            }
        }
    });
    test("caves can be walked from the door to the end: " + size, () => {
        for (const cave of caves) {
            for (const path of cave.plan.paths) {
                const from = path[0][0] > 0 ? 1 : 0;
                let at = cave.toWorld(path[from][1], path[from][0]), y = cave.place.h + path[from][2];
                for (let i = from + 1; i < path.length; i++) {
                    const goal = cave.toWorld(path[i][1], path[i][0]);
                    for (let k = 0; k < 400; k++) {
                        const d = Math.hypot(goal.x - at.x, goal.z - at.z);
                        if (d < 0.4) {
                            break;
                        }
                        const x = at.x + (goal.x - at.x) / d * 0.15, z = at.z + (goal.z - at.z) / d * 0.15;
                        at = cave.resolve(x, z, y, 0.42) || { x, z };
                        const floor = cave.floorAt(at.x, at.z, y);
                        assert.ok(floor !== null, cave.place.id + " lost the floor");
                        assert.ok(Math.abs(floor - y) < 0.3, cave.place.id + " step " + (floor - y));
                        y = floor;
                    }
                    assert.ok(Math.hypot(goal.x - at.x, goal.z - at.z) < 0.6, cave.place.id + " stuck before " + path[i]);
                }
            }
        }
    });
}

test("boxes carry, block and cover", () => {
    const boxes = new SolidBoxes();
    boxes.add({ x: 0, z: 0, hx: 3, hz: 3, rot: 0.5, y0: 0, y1: 0.4 });
    boxes.add({ x: 10, z: 0, hx: 1, hz: 4, y0: 0, y1: 0, y2: 4 });
    boxes.add({ x: 20, z: 0, hx: 0.2, hz: 4, y0: 0, y1: 3 });
    boxes.add({ x: 0, z: 0, hx: 3, hz: 3, y0: 3, y1: 3.2 });
    assert.strictEqual(boxes.floorAt(0, 0, 0), 0.4);
    assert.strictEqual(boxes.ceilingAt(0, 0, 1), 3);
    assert.ok(Math.abs(boxes.floorAt(10, 0, 2) - 2) < 1e-9);
    assert.strictEqual(boxes.floorAt(10, 4, 0), null);
    assert.ok(boxes.resolve(20.1, 0, 0, 0.4).x >= 20.6 - 1e-9);
    assert.strictEqual(boxes.resolve(20.1, 0, 3, 0.4).x, 20.1);
    assert.ok(!boxes.open(20, 1, 0, 0.1) && boxes.open(22, 1, 0, 0.1));
});

test("a box switched off no longer blocks or carries", () => {
    const boxes = new SolidBoxes(), gate = boxes.add({ x: 0, z: 0, hx: 1, hz: 0.2, rot: 0, y0: 0, y1: 2.5 });
    assert.notEqual(boxes.resolve(0, 0.3, 0, 0.42).z, 0.3);
    gate.off = true;
    assert.equal(boxes.resolve(0, 0.3, 0, 0.42).z, 0.3);
    assert.equal(boxes.open(0, 1, 0, 0.1), true);
});

test("the floor of a cave is drawn whole, also under water and lava", () => {
    ["mesh-tools", "nature-models", "wreck-model"].forEach(name => require("../assets/js/" + name + ".js"));
    const { caveGeometry } = require("../assets/js/place-parts.js") && globalThis.InselAdventure.PlaceParts;
    const terrain = new TerrainModel(new GameConfig(GameConfig.ISLAND));
    terrain.places.open();
    const tools = globalThis.InselAdventure.MeshTools, original = tools.bufferGeometry;
    for (const id of ["cave2", "firetemple"]) {
        const place = terrain.places.list.find(p => p.id === id);
        const field = new CaveField(place, plans(place), (x, z) => terrain.groundHeightAt(x, z), terrain.noise);
        let /** @type {any} */ mesh;
        tools.bufferGeometry = (_THREE, parts, idx) => {
            mesh = { pos: parts.position, idx };
        };
        try {
            caveGeometry({}, field, 0.75);
        } finally {
            tools.bufferGeometry = original;
        }
        const edges = new Map();
        for (let i = 0; i < mesh.idx.length; i += 3) {
            for (let k = 0; k < 3; k++) {
                const a = mesh.idx[i + k], b = mesh.idx[i + (k + 1) % 3], key = Math.min(a, b) + "," + Math.max(a, b);
                edges.set(key, (edges.get(key) || 0) + 1);
            }
        }
        const open = [...edges].filter(([key, n]) => n === 1 && key.split(",").every(v => {
            const [x, y, z] = [0, 1, 2].map(j => mesh.pos[v * 3 + j]);
            return z < 0 && field.caveLocal(x, y, z) < 0.4;
        }));
        assert.equal(open.length, 0, id);
    }
});

test("eyes near a cave wall are kept out of the rock", () => {
    const terrain = new TerrainModel(new GameConfig(GameConfig.ISLAND));
    terrain.places.open();
    const place = terrain.places.list.find(p => p.id === "cave1");
    const field = new CaveField(place, plans(place), (x, z) => terrain.groundHeightAt(x, z), terrain.noise);
    for (let i = 0; i < 80; i++) {
    /* Pressed against the wall, the way a body is, and leaning on. */
        const a = i * 0.7, start = field.toWorld(-1 + Math.cos(a) * 3.6, -14 + Math.sin(a) * 3), y = field.floorAt(start.x, start.z, place.h - 1);
        const body = y === null ? null : field.resolve(start.x, start.z, y, 0.42);
        if (!body) {
            continue;
        }
        const feet = field.toLocal(body.x, body.z), floor = field.floorLocal(feet.x, feet.z) + place.h;
        const eyes = field.keepOff(body.x + Math.sin(a) * 0.24, floor + 1.62, body.z + Math.cos(a) * 0.24, 0.32), at = field.toLocal(eyes.x, eyes.z);
        assert.ok(field.wallLocal(at.x, eyes.y - place.h, at.z) < -0.25, "spot " + i);
        assert.ok(Math.hypot(eyes.x - body.x, eyes.z - body.z) < 0.9);
    }
});

test("rock closes the ground that is cut away at every cave mouth and window", () => {
    ["mesh-tools", "nature-models", "wreck-model"].forEach(name => require("../assets/js/" + name + ".js"));
    const { caveGeometry } = require("../assets/js/place-parts.js") && globalThis.InselAdventure.PlaceParts;
    const terrain = new TerrainModel(new GameConfig(GameConfig.ISLAND));
    terrain.places.open();
    const tools = globalThis.InselAdventure.MeshTools, original = tools.bufferGeometry;
    for (const place of terrain.places.list.filter(p => /cave|mine|colliery|firetemple/i.test(p.kind))) {
        const field = new CaveField(place, plans(place), (x, z) => terrain.groundHeightAt(x, z), terrain.noise);
        for (const quality of [0.36, 0.6]) {
            let /** @type {any} */ mesh;
            tools.bufferGeometry = (_THREE, parts, idx) => {
                mesh = { pos: parts.position, idx };
            };
            try {
                caveGeometry({}, field, quality * (field.plan.large ? 1.25 : 1));
            } finally {
                tools.bufferGeometry = original;
            }
            /* An edge with one face only is where the rock ends: the hill has to be drawn above it. */
            const edges = new Map();
            for (let i = 0; i < mesh.idx.length; i += 3) {
                for (let k = 0; k < 3; k++) {
                    const a = mesh.idx[i + k], b = mesh.idx[i + (k + 1) % 3], key = Math.min(a, b) + "," + Math.max(a, b);
                    edges.set(key, (edges.get(key) || 0) + 1);
                }
            }
            const holes = [...edges].filter(([, n]) => n === 1).map(([key]) => [0, 1, 2].map(j => mesh.pos[key.split(",")[0] * 3 + j]))
                .filter(([x, y, z]) => z < 4.8 && field.cutAway(x, y + 0.15, z, 0.5)).map(at => at.map(v => v.toFixed(1)).join("/"));
            assert.deepEqual(holes, [], place.id + " at " + quality);
        }
    }
});
test("no window of a cave leads into the slope beside it", () => {
    const terrain = new TerrainModel(new GameConfig(GameConfig.ISLAND));
    terrain.places.open();
    for (const place of terrain.places.list.filter(p => p.kind === "cliffCave")) {
        const field = new CaveField(place, place.room, (x, z) => terrain.groundHeightAt(x, z), terrain.noise);
        /* Ground is only drawn from above: from inside, a slope before the window would be a hole. */
        for (const o of field.openings().slice(1)) {
            for (let x = -1; x <= 1; x += 0.25) {
                const at = field.toWorld(o.to[0] + x * o.r1, o.to[1]);
                assert.ok(terrain.groundHeightAt(at.x, at.z) - place.h < o.sill, place.id + " window at " + o.to[0]);
            }
        }
    }
});
test("nobody walks through the rock around a cave mouth or window, and every door stays free", () => {
    const terrain = new TerrainModel(new GameConfig(GameConfig.ISLAND)), ground = (x, z) => terrain.groundHeightAt(x, z);
    terrain.places.open();
    for (const place of terrain.places.list.filter(p => /cave|mine|colliery|firetemple/i.test(p.kind))) {
        const field = new CaveField(place, plans(place), ground, terrain.noise), i = field.toWorld(0, 0), o = field.toWorld(0, 1);
        for (let x = -9; x <= 9; x += 0.5) {
            let at = field.toWorld(x, 9), y = ground(at.x, at.z);
            if (y - place.h > 1.2) {
                continue;
            }
            for (let k = 0; k < 200; k++) {
                const pushed = field.keepOut(at.x + (i.x - o.x) * 0.08, at.z + (i.z - o.z) * 0.08, y, 0.42, 1.7), next = field.resolve(pushed.x, pushed.z, y, 0.42) || pushed;
                const floor = field.floorAt(next.x, next.z, y) ?? ground(next.x, next.z);
                if (floor - y > 0.45) {
                    break;
                }
                at = next; y = floor;
                const l = field.toLocal(at.x, at.z);
                if (l.z > -6) {
                    for (const h of [0.5, 1.1]) {
                        const deep = Math.max(field.bulgeLocal(l.x, y - place.h + h, l.z), -field.caveLocal(l.x, y - place.h + h, l.z));
                        assert.ok(deep > -0.1, place.id + " from " + x + ": " + deep.toFixed(2) + " in the rock");
                    }
                }
            }
            if (x === 0) {
                assert.ok(field.toLocal(at.x, at.z).z < -4, place.id + ": the door is blocked");
            }
        }
    }
});
