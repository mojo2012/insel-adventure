"use strict";
const test = require("node:test");
const assert = require("node:assert");
require("../assets/js/core.js");
require("../assets/js/terrain-erosion.js");
require("../assets/js/terrain-places.js");
const { GameConfig, TerrainModel } = require("../assets/js/terrain-model.js");
const { OldPaths } = require("../assets/js/old-paths.js");

const flat = { height: () => 5, open: () => true, ease: () => 1, blocked: () => false, noise: () => 0 };

test("a way goes around what is closed", () => {
    const land = Object.assign({}, flat, { open: (x, z) => !(x > 20 && x < 30 && Math.abs(z) < 30) });
    const way = OldPaths.route(land, [0, 0], [60, 0]), end = way[way.length - 1];
    assert.ok(Math.hypot(end[0] - 60, end[1]) < 4);
    assert.ok(way.some(p => Math.abs(p[1]) >= 30));
    assert.ok(way.every(p => land.open(p[0], p[1])));
});
test("a way that cannot arrive ends at the closest point", () => {
    const land = Object.assign({}, flat, { open: (x, z) => Math.hypot(x, z) < 40 });
    const way = OldPaths.route(land, [0, 0], [100, 0]);
    assert.ok(way[way.length - 1][0] >= 32);
});
test("paving falls apart with the distance and never lies in a trunk", () => {
    const blocked = (x, z, r) => Math.hypot(x - 20, z) < 1 + r;
    const paths = new OldPaths(Object.assign({}, flat, { blocked }), [{ id: "a", from: [0, 0], to: [200, 0], length: 200, half: 1.5, whole: 0.95 }]);
    const flags = paths.paths[0].stones.filter(s => s.kind === "flag");
    assert.ok(flags.filter(s => s.s < 50).length > flags.filter(s => s.s > 150).length * 3);
    assert.ok(flags.every(s => !blocked(s.x, s.z, 0)));
    assert.ok(paths.cover(5, 0) > 0.7);
    assert.ok(paths.cover(5, 0) > paths.cover(190, 0));
    assert.strictEqual(paths.cover(5, 8), 0);
});
for (const size of ["small", "normal", "large", "huge"]) {
    test("paths of the island are dry, walkable and always the same: " + size, () => {
        const terrain = new TerrainModel(new GameConfig(size)), all = OldPaths.onIsland(terrain, () => true), paths = all.paths;
        assert.deepStrictEqual(paths.map(p => p.id), ["temple", "circle", "fortress", "stones"]);
        for (const path of paths) {
            assert.ok(path.length > 60, path.id + " is " + path.length.toFixed(0) + " m long");
            assert.ok(path.stones.length > 100);
            for (const s of path.stones) {
                assert.ok(terrain.waterDepthAt(s.x, s.z) <= 0, path.id + ": stone in the water");
                assert.ok([s.x, s.y, s.z, s.rot, s.tiltX, s.tiltZ].every(Number.isFinite), path.id + ": " + s.kind);
            }
        }
        for (const path of paths) {
            /* Level paving: height is won by steps one can climb, on banks that hold. */
            for (const s of path.stones) {
                if (/flag|step|kerb/.test(s.kind)) {
                    assert.ok(Math.abs(s.tiltX) + Math.abs(s.tiltZ) < 0.04, s.kind + " lies aslant");
                }
            }
            path.rows.forEach((row, i) => {
                if (i) {
                    assert.ok(Math.abs(row.top - path.rows[i - 1].top) < 0.55, path.id + ": step of " + (row.top - path.rows[i - 1].top));
                }
            });
            for (const row of path.rows) {
                if (!row.lost) {
                    assert.ok(row.drop < 1.8);
                }
            }
            const lost = path.rows.filter(row => row.lost).length / path.rows.length;
            /* The fortress of the small island stands on a crag: landslides took a good part. */
            assert.ok(lost < (size === "small" && path.id === "fortress" ? 0.5 : 0.05), path.id + ": " + lost.toFixed(2) + " lost");
        }
        /* Around the fortress, not through its yard. */
        const fort = terrain.places.find("fortress")[0];
        for (const p of paths[2].line) {
            const u = (p.x - fort.x) * fort.ux + (p.z - fort.z) * fort.uz, v = (p.x - fort.x) * fort.uz - (p.z - fort.z) * fort.ux;
            assert.ok(u > 12.6 || u < -13 || Math.abs(v) > 16);
        }
        /* The stones lie in the ground: no edge stands out by more than a hand. */
        for (const path of paths) {
            for (const s of path.stones) {
                if (s.kind === "flag") {
                    const over = s.y + s.hy - all.groundAt(s.x, s.z);
                    assert.ok(over < 0.08 && over > -0.4, path.id + ": flag stands out by " + over.toFixed(2));
                }
            }
        }
        assert.deepStrictEqual(OldPaths.onIsland(terrain, () => true).paths, paths);
    });
}
