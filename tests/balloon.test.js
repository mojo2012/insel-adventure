"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
require("../assets/js/terrain-erosion.js");
require("../assets/js/terrain-places.js");
const { GameConfig, TerrainModel } = require("../assets/js/terrain-model.js");
const { Relics, RelicAbilities } = globalThis.InselAdventure;
const IA = globalThis.InselAdventure;
require("../assets/js/balloon.js");
const { Balloon } = IA;

const { finds } = require("./scene-file.js");
const terrain = new TerrainModel(new GameConfig(GameConfig.ISLAND));
const [place] = terrain.places.find("balloon");
const world = (x, z) => ({ x: place.x + x * place.uz + z * place.ux, z: place.z - x * place.ux + z * place.uz });

test("the balloon hangs in a forest, away from other places and on level ground", () => {
    assert.ok(terrain.forestMaskAt(place.x, place.z) > 0.3);
    const heights = [];
    for (const [x, z] of [[0, 0], [5, 0], [-5, 0], [0, 6], [0, 11], [-4, 8], [5, 8]]) {
        const p = world(x, z);
        assert.equal(terrain.waterDepthAt(p.x, p.z), 0);
        heights.push(terrain.groundHeightAt(p.x, p.z));
    }
    assert.ok(Math.max(...heights) - Math.min(...heights) < 1.6);
    for (const q of terrain.places.list) {
        if (q !== place) {
            assert.ok(Math.hypot(q.x - place.x, q.z - place.z) > 120, q.id);
        }
    }
});

test("the envelope is torn but holds together and stays clear of heads", () => {
    let holes = 0, all = 0;
    for (let s = 0.01; s <= 1; s += 0.02) {
        for (let a = 0; a < 6.28; a += 0.1) {
            const p = Balloon.envelopePoint(s, a);
            assert.ok(p.every(Number.isFinite) && p[1] > 7.5 && p[1] < 25 && Math.hypot(p[0], p[2]) < 12);
            all++; if (Balloon.torn(s, a)) {
                holes++;
            }
        }
    }
    assert.ok(holes / all > 0.01 && holes / all < 0.15, "share of holes " + holes / all);
    assert.ok(Balloon.FLOOR > 2.2, "one can walk below the basket");
});

test("finds of the balloon lie on ground kept free", () => {
    const all = Relics.able().filter(f => f.constructor.place === "balloon");
    assert.ok(all.some(f => f.has(RelicAbilities.Holds)) && all.some(f => f.has(RelicAbilities.Tells)));
    for (const f of all) {
        const at = finds("balloon")[f.id], p = world(at[0], at[2]); assert.ok(terrain.places.late(p.x, p.z, 0), f.id);
    }
});

/** Largest swing of the basket (degrees) and drag of the ring (metres) in two minutes. */
function ride(blow, dt) {
    const swing = new Balloon.Swing();
    let angle = 0, drag = 0, along = 0;
    for (let t = 0; t < 120; t += dt) {
        swing.step(dt, blow, 1, 0);
        angle = Math.max(angle, Math.hypot(...swing.angle) * 57.3); drag = Math.max(drag, Math.hypot(...swing.drag)); along += swing.drag[0] * dt / 120;
    }
    return { angle, drag, along };
}
test("the balloon swings gently in calm air and hard in a storm", () => {
    const calm = ride(0.05, 1 / 60), breeze = ride(0.5, 1 / 60), storm = ride(1.5, 1 / 60);
    assert.ok(calm.angle > 0.2 && calm.angle < 3, "calm " + calm.angle);
    assert.ok(breeze.angle > calm.angle * 1.5 && storm.angle > breeze.angle * 1.8, breeze.angle + " " + storm.angle);
    assert.ok(storm.angle < 45 && storm.drag < 1.6, "storm " + storm.angle + " " + storm.drag);
    assert.ok(storm.along > 0.3, "is dragged where the wind blows");
});
test("slow frames do not shake the balloon apart", () => {
    const slow = ride(1.6, 0.2);
    assert.ok(slow.angle < 50 && slow.drag < 1.8);
});
test("the crown of the balloon is caught, its mouth gives way", () => {
    const top = Balloon.give(...Balloon.envelopePoint(0.01, 1)), mouth = Balloon.give(...Balloon.envelopePoint(1, 1));
    assert.ok(top[0] < 0.02 && mouth[0] > 0.8);
});
