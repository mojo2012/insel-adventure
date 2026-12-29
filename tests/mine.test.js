"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const IA = require("../assets/js/core.js") && globalThis.InselAdventure;
const { theIsland } = require("./island.js");
const { Rails } = require("../assets/js/mine-plan.js");
const { CaveField } = require("../assets/js/interiors.js");
const { RelicLog } = require("../assets/js/relics.js");
const rails = new Rails(IA.GameData.caves.colliery.rails), lorry = IA.Fixtures.ability("lorry", IA.FixtureAbilities.RollsOnRails);

function mine() {
    const terrain = theIsland(), before = Float32Array.from(terrain.heights), changed = terrain.places.open();
    const place = terrain.places.find("colliery")[0];
    return { terrain, before, changed, place, field: new CaveField(place, "colliery", (x, z) => terrain.groundHeightAt(x, z), terrain.noise) };
}

test("the ground of the island is already as the late places need it", () => {
    const { terrain, before, changed } = mine();
    assert.ok(terrain.places.list.some((/** @type {any} */ place) => place.late));
    assert.equal(changed.length, 0);
    assert.deepEqual(terrain.heights, before);
});

test("rails run through open galleries", () => {
    const { field } = mine();
    for (let s = 0; s <= rails.length; s += 0.5) {
        const p = rails.at(s);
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
        lorry.roll(cart, 0.02, 1, 0, 0, 100);
    }
    assert.ok(cart.v > 3 && cart.v <= 7.5);
    for (let i = 0; i < 6000; i++) {
        lorry.roll(cart, 0.02, 0, 0, 0, 1000);
    }
    assert.equal(cart.v, 0);
    let bump = 0;
    cart.s = 20;
    for (let i = 0; i < 2000; i++) {
        bump = Math.max(bump, lorry.roll(cart, 0.02, 1, 0, 0, 90)); assert.ok(cart.s <= 90);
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
    assert.equal(log.add("minefall"), true);
    assert.equal(log.count(), count);
    const next = new RelicLog();
    next.restore(log.serialize());
    assert.equal(next.has("minefall"), true);
});

test("the pickaxe is not in the starting kit", () => {
    const state = IA.GameState.create({ x: 0, z: 0 }, 0);
    assert.ok(!state.tools.pickaxe);
    assert.ok(state.tools.hammer);
    assert.ok(IA.Catalogs.toolOrder.includes("pickaxe"));
});
