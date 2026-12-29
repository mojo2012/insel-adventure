"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
require("../assets/js/terrain-erosion.js");
require("../assets/js/terrain-places.js");
const { GameConfig, TerrainModel } = require("../assets/js/terrain-model.js");
const { Relics, RelicAbilities } = globalThis.InselAdventure;
const DayAndNeeds = require("../assets/js/day-and-needs.js");
const fs = require("node:fs"), path = require("node:path");

const { finds } = require("./scene-file.js");
const terrain = new TerrainModel(new GameConfig(GameConfig.ISLAND));
const [ship] = terrain.places.find("capsized"), ashore = terrain.places.find("flotsam");
const out = (x, z) => Math.hypot(x, z) - terrain.coastRadius(Math.atan2(z, x));
const world = (p, x, z) => ({ x: p.x + x * p.uz + z * p.ux, z: p.z - x * p.ux + z * p.uz });

test("the ship lies far out in deep water, in sight of the start", () => {
    assert.ok(out(ship.x, ship.z) > 250);
    assert.ok(Math.hypot(ship.x - terrain.spawn.x, ship.z - terrain.spawn.z) < 700);
    for (const x of [-34, 0, 34]) {
        const p = world(ship, x, 0); assert.ok(terrain.groundHeightAt(p.x, p.z) < -3);
    }
});

test("its bow touches the lonely rock", () => {
    /* The same spot as the stack in sea-rocks.js: 0.17 before the start, 330 m out, 14 m thick. */
    const a = Math.atan2(terrain.spawn.z, terrain.spawn.x) - 0.17, r = terrain.coastRadius(a) + 330;
    const bow = world(ship, 35, 0), d = Math.hypot(bow.x - Math.cos(a) * r, bow.z - Math.sin(a) * r);
    assert.ok(d > 5 && d < 14, "bow is " + d.toFixed(1) + " m from the middle of the rock");
});

test("the remains lie on dry sand near the start", () => {
    assert.equal(ashore.length, 3);
    assert.ok(ashore.some(p => Math.hypot(p.x - terrain.spawn.x, p.z - terrain.spawn.z) < 100));
    for (const p of ashore) {
        for (const s of p.entry.spots) {
            const q = world(p, s[0], s[1]);
            assert.equal(terrain.waterDepthAt(q.x, q.z), 0, p.id);
            assert.ok(terrain.groundHeightAt(q.x, q.z) > 0.1 && terrain.groundHeightAt(q.x, q.z) < 3.5, p.id);
        }
    }
});

test("finds and supplies of the ship are on ground kept free for them", () => {
    const all = Relics.able().filter(f => /^flotsam/.test(f.constructor.place));
    assert.ok(all.filter(f => f.has(RelicAbilities.Holds)).length >= 5);
    for (const f of all) {
        const at = finds(f.constructor.place)[f.id], p = ashore.find(q => q.id === f.constructor.place), q = world(p, at[0], at[2]);
        assert.ok(terrain.places.late(q.x, q.z, 0), f.id);
        assert.equal(terrain.places.reserved(q.x, q.z, 0), false, "taken only after planting");
    }
});

/** A camera at a point that looks at another one, with the matrices three.js gives it. */
function cameraAt(x, y, z, tx, ty, tz) {
    const d = Math.hypot(tx - x, ty - y, tz - z), b = [(x - tx) / d, (y - ty) / d, (z - tz) / d], flat = Math.hypot(b[0], b[2]);
    const r = [b[2] / flat, 0, -b[0] / flat], u = [b[1] * r[2] - b[2] * r[1], b[2] * r[0] - b[0] * r[2], b[0] * r[1] - b[1] * r[0]];
    const at = v => -(v[0] * x + v[1] * y + v[2] * z), f = 1 / Math.tan(30 * Math.PI / 180);
    return { position: { x, y, z }, projectionMatrix: { elements: [f / 1.8, 0, 0, 0, 0, f] },
        matrixWorldInverse: { elements: [r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, at(r), at(u), at(b), 1] } };
}
test("the ship is discovered by seeing it from the beach, not through forest, hills, fog or behind one's back", () => {
    for (const size of ["small", "normal", "large", "huge"]) {
        const land = new TerrainModel(new GameConfig(size)), [wreck] = land.places.find("capsized"), ground = (x, z) => land.groundHeightAt(x, z);
        const sight = { x: wreck.x, z: wreck.z, seen: { from: 900, top: 8 } };
        const look = (x, z, tx, tz, clear = 9999) => DayAndNeeds.sees(cameraAt(x, Math.max(0, ground(x, z)) + 2.4, z, tx, 4, tz), sight, ground, clear);
        const s = land.spawn;
        assert.ok(look(s.x, s.z, wreck.x, wreck.z), size + ": from the start");
        assert.ok(!look(s.x, s.z, 2 * s.x - wreck.x, 2 * s.z - wreck.z), size + ": behind the back");
        assert.ok(!look(s.x, s.z, wreck.x, wreck.z, 300), size + ": in thick fog");
        assert.ok(!look(s.x * 0.8, s.z * 0.8, wreck.x, wreck.z), size + ": from the forest");
        assert.ok(!look(-s.x, -s.z, wreck.x, wreck.z), size + ": from the other coast");
    }
});
test("the ship comes last among the places, so that old saves keep the others", () => {
    const code = fs.readFileSync(path.join(__dirname, "../assets/js/places.js"), "utf8");
    assert.match(code, /lateSights: sights\.filter\(function \(s\) \{\s*return s\.late && !s\.seen;\s*\}\)\.concat\(/);
});
