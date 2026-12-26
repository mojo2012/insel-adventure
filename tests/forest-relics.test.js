"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
require("../assets/js/terrain-erosion.js");
require("../assets/js/terrain-places.js");
const { GameConfig, TerrainModel } = require("../assets/js/terrain-model.js");
const Figures = require("../assets/js/stone-figures.js");
const { RelicLog } = require("../assets/js/relics.js");

const terrain = new TerrainModel(new GameConfig(GameConfig.ISLAND));
const relics = terrain.places.find("relic");

test("relics stand scattered in the woods on dry, fairly level ground", () => {
  assert.equal(relics.length, globalThis.InselAdventure.GameData.world.places.filter((entry) => entry.kind === "relic").length);
  for (const p of relics) {
    const name = p.id + " " + p.form;
    assert.ok(terrain.forestMaskAt(p.x, p.z) > 0.3, name + " is not in a forest");
    assert.ok(terrain.trailDistanceAt(p.x, p.z) > 8, name);
    const around = [];
    for (let a = 0; a < 6.28; a += 0.785) {
      const x = p.x + Math.cos(a) * 6, z = p.z + Math.sin(a) * 6;
      assert.equal(terrain.waterDepthAt(x, z), 0, name);
      around.push(terrain.groundHeightAt(x, z));
    }
    assert.ok(Math.max(...around) - Math.min(...around) < 1.8, name + " stands on a slope");
    for (const q of terrain.places.list) if (q !== p) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 120, name + " is close to " + q.id);
  }
});

test("pointing figures face the nearest temple", () => {
  const temples = [terrain.places.find("temple")[0], terrain.places.find("firetemple")[0]];
  const pointers = relics.filter(p => p.form === "pointer");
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

test("statues are closed solid meshes of the expected size", () => {
  for (const name of Object.keys(Figures.FIGURES)) {
    const m = Figures.mesh(name, true), figure = Figures.FIGURES[name];
    assert.ok(m.idx.length / 3 > 1000, name);
    assert.ok(m.idx.every(i => i >= 0 && i < m.pos.length / 3));
    assert.ok(m.pos.every(Number.isFinite) && m.nor.every(Number.isFinite), name);
    /* Nothing is cut off by the box it is sculpted in. */
    const [x0, y0, z0, x1, y1, z1] = figure.bounds;
    const [open] = [0].map(() => { let n = 0; for (let a = 0; a <= 1; a += 0.04) for (let b = 0; b <= 1; b += 0.04) {
      const x = x0 + (x1 - x0) * a, y = y0 + (y1 - y0) * b, z = z0 + (z1 - z0) * b;
      if (figure.field(x, y1, z) < 0 || figure.field(x0, y, z0 + (z1 - z0) * a) < 0 || figure.field(x1, y, z0 + (z1 - z0) * a) < 0 || figure.field(x, y, z1) < 0 || figure.field(x, y, z0) < 0) n++;
    } return n; });
    assert.equal(open, 0, name + " is cut off");
  }
});

test("finds in the woods belong to an existing relic of the right form", () => {
  const forms = { wayman: "pointer", bighead: "head", sunstone: "altar", fallenking: "fallen", earthsnake: "snake", "s-hut": "house", "s-pillar": "pillars" };
  for (const [id, form] of Object.entries(forms)) assert.equal(relics.find(p => p.id === RelicLog.get(id).place).form, form, id);
});
