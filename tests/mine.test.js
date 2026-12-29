"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const IA = require("../assets/js/core.js") && globalThis.InselAdventure;
require("../assets/js/terrain-erosion.js");
require("../assets/js/terrain-places.js");
const { GameConfig, TerrainModel } = require("../assets/js/terrain-model.js");
const Plan = require("../assets/js/mine-plan.js");
const { CaveField } = require("../assets/js/interiors.js");
const { RelicLog } = require("../assets/js/relics.js");

function mine() {
    const terrain = new TerrainModel(new GameConfig(GameConfig.ISLAND)), before = Float32Array.from(terrain.heights), changed = terrain.places.open();
    const place = terrain.places.find("colliery")[0];
    return { terrain, before, changed, place, field: new CaveField(place, "colliery", (x, z) => terrain.groundHeightAt(x, z), terrain.noise) };
}

test("late places change the ground only after planting and only around them", () => {
    const { terrain, before, changed } = mine(), late = terrain.places.list.filter(p => p.late);
    assert.ok(changed.length > 50);
    const touched = new Set(changed), row = terrain.terrainSegments + 1;
    for (let i = 0; i < before.length; i++) {
        if (!touched.has(i)) {
            assert.equal(terrain.heights[i], before[i]); continue;
        }
        const x = i % row * terrain.terrainStep - terrain.terrainSize / 2, z = Math.floor(i / row) * terrain.terrainStep - terrain.terrainSize / 2;
        assert.ok(late.some(p => Math.hypot(x - p.x, z - p.z) < 230));
    }
});

test("rails run through open galleries", () => {
    const { field } = mine();
    for (let s = 0; s <= Plan.main.length; s += 0.5) {
        const p = Plan.main.at(s);
        if (p.z > 0) {
            continue;
        }
        const floor = field.floorLocal(p.x, p.z);
        assert.ok(field.wallLocal(p.x, floor + 1.2, p.z) < -0.8, "wall at " + p.x.toFixed(1) + ", " + p.z.toFixed(1));
    }
});

test("a lorry rolls, stops by itself and stays on the free track", () => {
    const cart = { s: 20, v: 0 };
    for (let i = 0; i < 200; i++) {
        Plan.roll(cart, 0.02, 1, 0, 0, 100);
    }
    assert.ok(cart.v > 3 && cart.v <= 7.5);
    for (let i = 0; i < 6000; i++) {
        Plan.roll(cart, 0.02, 0, 0, 0, 1000);
    }
    assert.equal(cart.v, 0);
    let bump = 0;
    cart.s = 20;
    for (let i = 0; i < 2000; i++) {
        bump = Math.max(bump, Plan.roll(cart, 0.02, 1, 0, 0, 90)); assert.ok(cart.s <= 90);
    }
    assert.ok(bump > 1);
});

test("veins give their ore, worked-out ones little, gold is rare", () => {
    const { Wilds, WildAbilities: { Vein } } = /** @type {any} */ (globalThis).InselAdventure;
    const vein = (/** @type {string} */ item) => Wilds.ability(Vein.of(item), Vein);
    assert.equal(vein("coal").blow(false, 0.5, 0.9).ore, 1);
    assert.equal(vein("coal").blow(true, 0.5, 0.9).ore, 0);
    assert.equal(vein("goldNugget").blow(false, 0.5, 0.1).ore, 0);
    assert.throws(() => Vein.of("silver"), /vein of "silver"/);
});

test("the cleared gallery survives a save and is no find", () => {
    const log = new RelicLog(), count = log.count();
    assert.equal(log.add(RelicLog.FALL), true);
    assert.equal(log.count(), count);
    const next = new RelicLog();
    next.restore(log.serialize());
    assert.equal(next.has(RelicLog.FALL), true);
});

test("the pickaxe is not in the starting kit", () => {
    const state = IA.GameState.create({ x: 0, z: 0 }, 0);
    assert.ok(!state.tools.pickaxe);
    assert.ok(state.tools.hammer);
    assert.ok(IA.Catalogs.toolOrder.includes("pickaxe"));
});
