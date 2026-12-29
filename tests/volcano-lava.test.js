"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
require("../assets/js/terrain-erosion.js");
require("../assets/js/terrain-places.js");
const { GameConfig, TerrainModel } = require("../assets/js/terrain-model.js");
const { LavaPlan } = require("../assets/js/volcano-lava.js");
const { LavaTouch, Slots } = require("../assets/js/lava-contact.js");

const terrain = new TerrainModel(new GameConfig(GameConfig.ISLAND)), volcano = terrain.volcano;
const ground = (x, z) => terrain.groundHeightAt(x, z);
const plan = new LavaPlan(ground, volcano);

test("the lake lies in the crater and its edge is always inside the ground", () => {
    assert.ok(plan.cells.size > 200);
    const lake = plan.lake(), edges = new Map();
    for (let i = 0; i < lake.index.length; i += 3) {
        for (let k = 0; k < 3; k++) {
            const a = lake.index[i + k], b = lake.index[i + (k + 1) % 3], name = Math.min(a, b) + "," + Math.max(a, b);
            edges.set(name, (edges.get(name) || 0) + 1);
        }
    }
    for (const [name, count] of edges) {
        if (count > 1) {
            continue;
        }
        for (const n of name.split(",")) {
            const x = lake.position[n * 3], z = lake.position[n * 3 + 2];
            assert.ok(ground(x, z) >= plan.level, "edge hangs free at " + x + "/" + z);
            assert.ok(Math.hypot(x - volcano.x, z - volcano.z) < volcano.crater * 1.2);
        }
    }
    assert.ok(plan.depthAt(plan.low.x, plan.low.z) > 5);
    assert.equal(plan.depthAt(volcano.x + 300, volcano.z), 0);
});

test("the stream leaves the lake and runs down the mountain", () => {
    const way = plan.ways[0], first = way[0], last = way[way.length - 1];
    assert.ok(ground(first.x, first.z) < plan.level + 0.2);
    assert.ok(ground(last.x, last.z) < plan.level - 80);
    let highest = Infinity;
    for (const p of way.slice(9)) {
        const h = ground(p.x, p.z);
        assert.ok(h < highest + 3, "runs uphill at " + p.x + "/" + p.z);
        highest = Math.min(highest, h);
    }
});

test("the stream lies on the ground: middle above it, edges below it", () => {
    for (const number of [0, 1]) {
        checkStream(plan.stream(number));
    }
});

function checkStream(stream) {
    const wide = 15, rows = stream.position.length / 3 / wide;
    for (let r = 24; r < rows - 14; r++) {
        for (const c of [0, 7, 14]) {
            const n = (r * wide + c) * 3, over = stream.position[n + 1] - ground(stream.position[n], stream.position[n + 2]);
            if (c === 7) {
                assert.ok(over > 0.3 && over < 1);
            } else {
                assert.ok(over < 0 && over > -1);
            }
        }
    }
}

test("the first stream reaches the forest, the second the sea", () => {
    const [wood, sea] = plan.ways, end = wood[wood.length - 1], shore = sea[sea.length - 1];
    assert.ok(terrain.forestMaskAt(end.x, end.z) > 0.3 && !plan.ash(end.x, end.z));
    assert.ok(ground(shore.x, shore.z) < -1);
    for (const way of plan.ways) {
        for (let r = 1; r < way.length; r++) {
            assert.ok(Math.hypot(way[r].x - way[r - 1].x, way[r].z - way[r - 1].z) < 1.6);
        }
    }
});

test("nothing grows on the volcano or in the lava", () => {
    assert.ok(plan.bare(volcano.x, volcano.z));
    assert.ok(plan.bare(volcano.x + volcano.r * 0.6, volcano.z));
    assert.ok(!plan.bare(volcano.x + volcano.r * 0.8, volcano.z));
    const p = plan.ways[0][plan.ways[0].length - 30];
    assert.ok(plan.bare(p.x, p.z) && plan.edge(p.x, p.z) < 0);
    /* Grass still covers the foot, around the temple of fire, but no lava. */
    assert.ok(plan.bare(556, -923) && !plan.singed(556, -923) && plan.singed(p.x, p.z));
});

const middle = plan.ways[0].length - 20, beside = plan.ways[0][middle], next = plan.ways[0][middle + 1];
const long = Math.hypot(next.x - beside.x, next.z - beside.z), across = { x: -(next.z - beside.z) / long, z: (next.x - beside.x) / long };
const tree = (away) => {
    const off = plan.halfAt(plan.ways[0], middle) + away; return { x: beside.x + across.x * off, y: 40, z: beside.z + across.z * off, height: 12, r: 0.4 };
};
const world = (trees) => ({ ground, water: (x, z) => Math.max(0, -ground(x, z)), grass: () => 1, trees: () => trees });

test("plants burn and smoke where the lava touches them, others do not", () => {
    const touch = new LavaTouch(plan, world([tree(1), tree(9)])), found = touch.around(beside.x, beside.z, 0);
    assert.ok(touch.burns(tree(1).x, tree(1).z) && !touch.burns(tree(9).x, tree(9).z));
    assert.equal(found.flames.filter((f) => f.key[0] === "t").length, 8);
    assert.equal(found.clouds.filter((c) => c.key[0] === "t").length, 1);
    assert.ok(found.clouds.every((c) => c.white === 0), "no steam without water");
    assert.ok(touch.edges.length > 20 && touch.edges.every((e) => !plan.ash(e.x, e.z)), "burning grass, but not on the ash");
    assert.ok(new LavaTouch(plan, world([])).around(beside.x, beside.z, 1).clouds.some((c) => c.white === 1), "rain turns to steam");
    assert.deepEqual(touch.around(0, 0, 1), { flames: [], clouds: [] });
});

test("steam rises where the lava runs into the sea", () => {
    const shore = plan.ways[1][plan.ways[1].length - 1], found = new LavaTouch(plan, world([])).around(shore.x, shore.z, 0);
    const steam = found.clouds.filter((c) => c.white === 1);
    assert.ok(steam.length >= 3);
    for (const c of steam) {
        assert.ok(Math.abs(c.y) < 4 && ground(c.x, c.z) < 6);
    }
});

test("bubbles rise from deep lava and lie on the streams", () => {
    const bubbles = new LavaTouch(plan, world([])).bubbles(80, 6);
    assert.equal(bubbles.filter((b) => b.lake).length, 80);
    for (const b of bubbles) {
        if (b.lake) {
            assert.ok(ground(b.x, b.z) < plan.level - 1 && b.y === plan.level);
        } else {
            assert.ok(plan.edge(b.x, b.z) < 0 && ground(b.x, b.z) >= 0);
        }
    }
});

test("a fire keeps its slot as long as it burns", () => {
    const slots = new Slots(2), drawn = {}, put = (slot, p) => {
        drawn[slot] = p && p.key;
    };
    slots.assign([{ key: "a" }, { key: "b" }, { key: "c" }], put);
    const b = slots.held.get("b");
    slots.assign([{ key: "c" }, { key: "b" }], put);
    assert.equal(slots.held.get("b"), b);
    assert.deepEqual(Object.values(drawn).sort(), ["b", "c"]);
    slots.assign([], put);
    assert.deepEqual(Object.values(drawn), [null, null]);
});

test("a bush taken out of the crater never grows back", () => {
    const { WorldMotion } = (require("../assets/js/world-motion.js"), globalThis.InselAdventure);
    const nodes = [{ gone: true, available: false, timer: 0 }, { available: false, timer: 0, x: 0, z: 0 }], shown = [];
    const motion = WorldMotion.create({ nodes, parts: { near: () => false }, setNodeScale: (n) => shown.push(n) });
    motion.regrowNodes(1);
    assert.deepEqual(nodes.map((n) => n.available), [false, true]);
    assert.deepEqual(shown, [nodes[1]]);
});

test("heat grows towards the lake and the streams, touching them is touch", () => {
    const inLake = plan.heatAt(plan.low.x, plan.low.z, plan.level - 1);
    assert.equal(inLake.touch, true, "standing in the crater lake");
    assert.equal(inLake.heat, 1);
    const overLake = plan.heatAt(plan.low.x, plan.low.z, plan.level + 30);
    assert.equal(overLake.touch, false, "high above it is no touch");
    assert.equal(overLake.heat, 0, "and no heat either");

    const p = plan.ways[0][plan.ways[0].length - 30];
    const onStream = plan.heatAt(p.x, p.z, ground(p.x, p.z));
    assert.equal(onStream.touch, true, "standing on a stream");
    const q = plan.ways[0][plan.ways[0].length - 31];
    const along = Math.hypot(p.x - q.x, p.z - q.z), across = { x: -(p.z - q.z) / along, z: (p.x - q.x) / along };
    const beside = (away) => {
        const off = plan.halfAt(plan.ways[0], plan.ways[0].length - 30) + away;
        const x = p.x + across.x * off, z = p.z + across.z * off;
        return plan.heatAt(x, z, ground(x, z));
    };
    assert.equal(beside(1).touch, false);
    assert.ok(beside(1).heat > beside(5).heat && beside(5).heat > beside(11).heat,
        "nearer is hotter: " + [beside(1).heat, beside(5).heat, beside(11).heat]);
    assert.equal(beside(20).heat, 0, "far enough is safe");
    assert.equal(plan.heatAt(volcano.x + 600, volcano.z, 0).heat, 0);
});

test("no plant stays green anywhere on the lava one sees", () => {
    for (const n of [0, 1]) {
        const at = plan.stream(n).position;
        for (let i = 0; i < at.length; i += 3) {
            assert.ok(plan.scorched(at[i], at[i + 2]), "green at " + at[i] + "/" + at[i + 2]);
        }
    }
    assert.equal(plan.scorched(volcano.x + volcano.r * 2, volcano.z + volcano.r * 2), false);
});

test("wherever lava is drawn over the ground, standing there is touch", () => {
    // The drawn surface reaches past the cells and past the nominal stream
    // width (shore pockets, wavering edges); the touch test must cover all
    // of it, or one can stand in the lava at its edge and live.
    for (const [name, shape] of [["lake", plan.lake()], ["stream", plan.stream(0)], ["vent stream", plan.stream(1)]]) {
        const P = shape.position, I = shape.index;
        let checked = 0;
        for (let i = 0; i < I.length; i += 3) {
            const corners = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3];
            const points = corners.concat([-1]);   // the three corners and the middle
            for (const corner of points) {
                const x = corner < 0 ? (P[corners[0]] + P[corners[1]] + P[corners[2]]) / 3 : P[corner];
                const y = corner < 0 ? (P[corners[0] + 1] + P[corners[1] + 1] + P[corners[2] + 1]) / 3 : P[corner + 1];
                const z = corner < 0 ? (P[corners[0] + 2] + P[corners[1] + 2] + P[corners[2] + 2]) / 3 : P[corner + 2];
                const g = ground(x, z);
                if (y <= g + 0.05) {
                    continue;
                }   // drawn under the ground: no lava to touch
                checked++;
                assert.equal(plan.heatAt(x, z, g).touch, true,
                    name + " surface " + (y - g).toFixed(2) + " m over the ground at " + x.toFixed(1) + "/" + z.toFixed(1) + " is no touch");
                if (name === "lake") {
                    assert.ok(plan.depthAt(x, z) > 0.02,
                        "walking into the lake is stopped at " + x.toFixed(1) + "/" + z.toFixed(1));
                }
            }
        }
        assert.ok(checked > 500, name + " checked " + checked);
    }
});

test("dry shore and a rock out of the lava are heat, not touch", () => {
    let /** @type {any} */ dry = null;
    for (let x = plan.middle.x - 80; x < plan.middle.x + 80 && !dry; x += 0.5) {
        for (let z = plan.middle.z - 80; z < plan.middle.z + 80; z += 0.5) {
            if (plan.lakeEdge(x, z) < 0 && ground(x, z) > plan.level + 0.5) {
                dry = { x, z }; break;
            }
        }
    }
    assert.ok(dry, "there is dry shore inside the drawn footprint");
    assert.equal(plan.heatAt(dry.x, dry.z, ground(dry.x, dry.z)).touch, false, "standing on dry shore");
    assert.equal(plan.heatAt(plan.low.x, plan.low.z, plan.level + 1).touch, false, "on a rock above the lake");
    const p = plan.ways[0][plan.ways[0].length - 30];
    assert.equal(plan.heatAt(p.x, p.z, ground(p.x, p.z) + 2).touch, false, "on a rock above a stream");
});
