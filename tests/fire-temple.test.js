"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
require("../assets/js/terrain-erosion.js");
require("../assets/js/terrain-places.js");
const { GameConfig, TerrainModel } = require("../assets/js/terrain-model.js");
const Plan = require("../assets/js/temple-plan.js");
const { CaveField } = require("../assets/js/interiors.js");
const { RelicLog } = require("../assets/js/relics.js");

const terrain = new TerrainModel(new GameConfig(GameConfig.ISLAND));
terrain.places.open();
const place = terrain.places.find("firetemple")[0];
const field = new CaveField(place, "firetemple", (x, z) => terrain.groundHeightAt(x, z), terrain.noise);

test("the temple of fire stands on the flank of the volcano, on dry level ground", () => {
    const v = terrain.volcano, far = Math.hypot(place.x - v.x, place.z - v.z);
    assert.ok(far > v.crater && far < v.r, String(far));
    for (let u = 20; u <= 88; u += 17) {
        for (let side = -26; side <= 26; side += 13) {
            const x = place.x + place.ux * u + place.uz * side, z = place.z + place.uz * u - place.ux * side;
            assert.ok(Math.abs(terrain.groundHeightAt(x, z) - place.h) < 3);
            assert.equal(terrain.waterDepthAt(x, z), 0);
        }
    }
});

test("only the order of the picture opens the gate", () => {
    let state = { burning: [] };
    for (const [i, id] of ["snake", "bird", "jaguar"].entries()) {
        state = Plan.light(state.burning, id);
        assert.equal(state.result, i === 2 ? "open" : "lit");
    }
    assert.deepEqual(Plan.light([], "bird"), { burning: [], result: "wrong" });
    assert.deepEqual(Plan.light(["snake"], "jaguar"), { burning: [], result: "wrong" });
    assert.deepEqual(Plan.light(["snake"], "snake"), { burning: ["snake"], result: "same" });
});

test("lava and spring lie open in the floor and leave a way between them", () => {
    const pools = Plan.PLAN.lava.concat([[...Plan.PLAN.pool.slice(0, 2), Plan.PLAN.pool[2] + 0.12, Plan.PLAN.pool[3]]]);
    for (const [z, x, level] of pools) {
        assert.ok(field.floorLocal(x, z) < level - 0.1, "bottom at " + field.floorLocal(x, z));
        assert.ok(field.caveLocal(x, level, z) < 0, "surface under the floor");
    }
    for (const [, x, , r] of Plan.PLAN.lava) {
        assert.ok(Math.abs(x) - r - 0.35 > 1.2);
    }
});

test("bowls stand in the hall and the gate closes the passage", () => {
    for (const b of Plan.BOWLS) {
        assert.ok(field.wallLocal(b.x, field.floorLocal(b.x, b.z) + 1, b.z) < -0.8, b.id);
    }
    let half = 0;
    while (field.wallLocal(half, field.floorLocal(0, Plan.GATE.z) + 1.1, Plan.GATE.z) < 0) {
        half += 0.05;
    }
    assert.ok(half - Plan.GATE.r < 0.84, "gap beside the gate: " + (half - Plan.GATE.r));
});

test("the opened gate survives a save and is no find", () => {
    const log = new RelicLog();
    assert.equal(log.add(RelicLog.FIRE), true);
    assert.equal(log.count(), 0);
    const next = new RelicLog();
    next.restore(log.serialize());
    assert.equal(next.has(RelicLog.FIRE), true);
});

test("the hall of lava heats the way between the lakes, stepping in is touch", () => {
    const [z, x, level, r] = Plan.PLAN.lava[0];
    const inLake = Plan.heatAt(x, z, level + 0.2);
    assert.equal(inLake.touch, true);
    assert.equal(inLake.heat, 1);
    // The drawn surface reaches 0.15 m past the radius; its edge is touch too.
    assert.equal(Plan.heatAt(x + r + 0.1, z, level + 0.2).touch, true, "on the drawn edge");
    assert.equal(Plan.heatAt(x + r + 0.3, z, level + 0.2).touch, false, "past the drawn edge");
    assert.equal(Plan.heatAt(x, z, level + 0.45).touch, false, "on the rim above the surface is only heat");
    const between = Plan.heatAt(0, z, -8.5);
    assert.equal(between.touch, false, "the way between stays passable");
    assert.ok(between.heat > 0.4 && between.heat < 0.85, "but it glows there: " + between.heat);
    const entry = Plan.heatAt(0, -70, -6.8);
    assert.ok(entry.heat < between.heat, "cooler at the entry");
    assert.equal(Plan.heatAt(0, -44, -5.2).heat, 0, "the hall of the fires is safe");
    assert.ok(Plan.heatAt(x + r + 1, z, -8.5).heat > between.heat, "beside a lake is hotter");
});
