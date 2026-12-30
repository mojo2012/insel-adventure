"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");

["core", "terrain-erosion", "terrain-places", "terrain-model", "water-ways", "river-surface"].forEach((name) => require("../assets/js/" + name + ".js"));
["maps", "spots", "island"].forEach((name) => require("../assets/islands/home/" + name + ".js"));
const IA = /** @type {any} */ (globalThis).InselAdventure, { WaterWays, GameConfig, TerrainModel, GameData, LightestFirst } = IA;
const POINTS = 101, STEP = 6;

/** Land that falls to the sea in the east, with what is dug into it. @param {(x: number, z: number, h: number) => number} dig @param {any} set */
function water(dig, set) {
    const heights = Float32Array.from({ length: POINTS * POINTS }, (_none, i) => {
        const x = (i % POINTS - 50) * STEP, z = (Math.floor(i / POINTS) - 50) * STEP, h = 20 - x * 0.1;
        return x > 240 ? -5 : dig(x, z, h);
    });
    return new WaterWays({ heights, points: POINTS, step: STEP }, set);
}
/** A trench along z = 0 that turns south at x = 100. @type {(x: number, z: number, h: number) => number} */
const trench = (x, z, h) => (x < 100 ? Math.abs(z) < 7 : x < 114 && z > -7) || z > 100 && z < 114 && x >= 100 ? h - 3 - Math.max(0, x < 100 ? 0 : z * 0.005) : h;

test("the lightest comes first", () => {
    const open = new LightestFirst(), out = [];
    [5, 1, 4, 1, 3].forEach((weight) => open.push(weight, weight));
    while (open.size) {
        out.push(open.pop());
    }
    assert.deepEqual(out, [1, 1, 3, 4, 5]);
    assert.equal(open.pop(), undefined);
});

test("water follows its trench down to the sea", () => {
    const { rivers: [river], lakes } = water(trench, { springs: [{ name: "Bach", x: -200, z: 0, flow: 1 }], fords: [[0, 3], [0, 200]] });
    assert.equal(lakes.length, 0);
    assert.ok(river.path.every((/** @type {any} */ p, /** @type {number} */ i) => !i || p.bed <= river.path[i - 1].bed + 1e-9), "only downhill");
    assert.ok(river.path.some((/** @type {any} */ p) => Math.hypot(p.x - 107, p.z - 60) < 8), "round the corner");
    const end = river.path[river.path.length - 1];
    assert.ok(end.x > 150 && Math.abs(end.z - 107) < 12, "ends in the sea at " + end.x + ", " + end.z);
    assert.deepEqual(river.fords, [[0, 3]]);
});

test("rivers that meet carry the water of both", () => {
    const side = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ h) => Math.abs(x) < 7 && z < 0 ? h - 3 + (-z) * 0.02 : trench(x, z, h);
    const { rivers: [main, brook] } = water(side, { springs: [{ name: "Fluss", x: -200, z: 0, flow: 0.64 }, { name: "Bach", x: 0, z: -90, flow: 0.36 }] });
    assert.equal(brook.joins, "Fluss");
    assert.ok(Math.abs(main.path[0].width - 0.8) < 1e-9 && Math.abs(main.width - 1) < 1e-9, main.path[0].width + " to " + main.width);
    const mouth = brook.path[brook.path.length - 1];
    assert.ok(main.path.some((/** @type {any} */ p) => Math.hypot(p.x - mouth.x, p.z - mouth.z) < 6), "the brook reaches the river");
});

test("where the river stands higher than its bed, a brook meets it at that height", () => {
    /* A sill in the river just below the mouth, too low for a lake. */
    const side = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ h) => Math.abs(x) < 7 && z < 0 ? h - 3 + (-z) * 0.02 : x > 8 && x < 20 && Math.abs(z) < 7 ? 17.5 : trench(x, z, h);
    const { rivers: [main, brook], lakes } = water(side, { springs: [{ name: "Fluss", x: -200, z: 0, flow: 1 }, { name: "Bach", x: 0, z: -90, flow: 1 }] });
    assert.equal(lakes.length, 0);
    const mouth = brook.path[brook.path.length - 1], far = (/** @type {any} */ p) => Math.hypot(p.x - mouth.x, p.z - mouth.z);
    const there = main.path.reduce((/** @type {any} */ a, /** @type {any} */ b) => far(b) < far(a) ? b : a);
    assert.ok(there.bed > 17.4 && Math.abs(mouth.bed - there.bed) < 0.1, mouth.bed + " and " + there.bed);
});

test("a hollow fills up to a lake that runs over, or only as high as the ground lets it", () => {
    const bowl = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ h) => Math.hypot(x, z) < 50 ? 10 : trench(x, z, h);
    const springs = [{ name: "Zulauf", x: -200, z: 0, flow: 1 }, { name: "Ablauf", x: 0, z: 0, flow: 0.44 }];
    const { lakes: [lake], rivers } = water(bowl, { springs });
    assert.ok(Math.hypot(lake.x, lake.z) < 15 && lake.r > 45 && lake.r < 85, [lake.x, lake.z, lake.r].join());
    assert.ok(lake.level > 12 && lake.level < 13.5, "as high as its rim: " + lake.level);
    assert.ok(lake.covers(0, 0) && !lake.covers(0, 120) && lake.inside(0, 0) > 30);
    assert.equal(lake.share(0, 0), 0);
    assert.ok(lake.outline(8).every((/** @type {number} */ far) => far > 35));
    assert.deepEqual(rivers.map((/** @type {any} */ river) => river.name), ["Zulauf", "Ablauf"]);
    assert.ok(Math.abs(rivers[1].width - 1.2) < 1e-9, "both springs run out of it");

    const shut = water(bowl, { springs: springs.slice(0, 1), drains: [{ x: 0, z: 0, level: 11 }] });
    assert.equal(shut.lakes[0].level, 11);
    assert.equal(shut.rivers.length, 1, "nothing runs out");
});

test("a dry spring leaves a gorge", () => {
    const { rivers: [gorge] } = water(trench, { springs: [{ name: "Schlucht", x: -200, z: 0, flow: 0 }] });
    assert.equal(gorge.dry, true);
});

test("on the island all water reaches a river, a lake or the sea", () => {
    const land = new TerrainModel(new GameConfig(GameConfig.ISLAND)), names = GameData.island.springs.map((/** @type {any} */ spring) => spring.name);
    assert.deepEqual(land.rivers.map((/** @type {any} */ river) => river.name).sort(), names.sort());
    assert.deepEqual(land.lakes.map((/** @type {any} */ lake) => Math.round(lake.level * 10) / 10).sort(), [12.3, 20.6]);
    for (const river of land.rivers) {
        const end = river.path[river.path.length - 1];
        const lake = land.lakes.some((/** @type {any} */ one) => one.covers(end.x, end.z));
        assert.ok(river.joins || lake || land.groundHeightAt(end.x, end.z) < 0 && land.coastDistance(end.x, end.z) > 0.9, river.name);
    }
});

test("where the sea stands higher the land lies lower", () => {
    const before = GameData.island, land = new TerrainModel(new GameConfig(GameConfig.ISLAND));
    try {
        GameData.island = { ...before, seaLevel: 2 };
        const wet = new TerrainModel(new GameConfig(GameConfig.ISLAND));
        assert.ok(Math.abs(wet.groundHeightAt(300, 300) - land.groundHeightAt(300, 300) + 2) < 0.01);
        assert.ok(Math.abs(wet.places.list[0].h - land.places.list[0].h + 2) < 0.01);
        assert.ok(wet.lakes.some((/** @type {any} */ lake) => Math.abs(lake.level - 18.6) < 0.01));
    } finally {
        GameData.island = before;
    }
});
