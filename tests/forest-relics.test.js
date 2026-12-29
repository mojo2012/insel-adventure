"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
require("../assets/js/terrain-erosion.js");
require("../assets/js/terrain-places.js");
const { GameConfig, TerrainModel } = require("../assets/js/terrain-model.js");
const { Relics } = globalThis.InselAdventure;

const terrain = new TerrainModel(new GameConfig(GameConfig.ISLAND));
const relics = terrain.places.find("relic");

test("relics stand scattered in the woods on dry, fairly level ground", () => {
    assert.equal(relics.length, globalThis.InselAdventure.GameData.world.places.filter((entry) => entry.kind === "relic").length);
    for (const p of relics) {
        const name = p.id + " " + p.entry.form;
        assert.ok(terrain.forestMaskAt(p.x, p.z) > 0.3, name + " is not in a forest");
        assert.ok(terrain.trailDistanceAt(p.x, p.z) > 8, name);
        const around = [];
        for (let a = 0; a < 6.28; a += 0.785) {
            const x = p.x + Math.cos(a) * 6, z = p.z + Math.sin(a) * 6;
            assert.equal(terrain.waterDepthAt(x, z), 0, name);
            around.push(terrain.groundHeightAt(x, z));
        }
        assert.ok(Math.max(...around) - Math.min(...around) < 1.8, name + " stands on a slope");
        for (const q of terrain.places.list) {
            if (q !== p) {
                assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 120, name + " is close to " + q.id);
            }
        }
    }
});

test("pointing figures face the nearest temple", () => {
    const temples = [terrain.places.find("temple")[0], terrain.places.find("firetemple")[0]];
    const pointers = relics.filter(p => p.entry.form === "pointer");
    assert.ok(pointers.length > 1);
    for (const p of pointers) {
        const [near] = temples.map(t => ({ x: t.x - p.x, z: t.z - p.z, d: Math.hypot(t.x - p.x, t.z - p.z) })).sort((a, b) => a.d - b.d);
        assert.ok((near.x * p.ux + near.z * p.uz) / near.d > 0.999);
    }
});

test("relics take no room before the island is planted", () => {
    const p = relics[0];
    assert.equal(terrain.places.reserved(p.x, p.z, 0), false);
    assert.equal(terrain.places.late(p.x, p.z, 0), true);
});

test("finds in the woods belong to an existing relic of the right form", () => {
    const forms = { wayman: "pointer", bighead: "head", sunstone: "altar", fallenking: "fallen", earthsnake: "snake", "s-hut": "house", "s-pillar": "pillars" };
    for (const [id, form] of Object.entries(forms)) {
        assert.equal(relics.find(p => p.id === Relics.get(id).place).entry.form, form, id);
    }
});
