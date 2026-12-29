"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const IA = globalThis.InselAdventure;
const FruitTrees = require("../assets/js/fruit-trees.js");
const { meshTop, CollisionGrid } = require("../assets/js/collision.js");
const { rollAt } = require("../assets/js/tree-species.js");

test("every kind can be picked, eaten, stored, planted and saved", () => {
    const migrated = IA.SeaLifeRules.migrateInventory({}, {});
    const inv = migrated.inv || migrated;
    for (const kind of FruitTrees.NAMES) {
        assert.ok(IA.Items.settings(kind, IA.ItemAbilities.Gathered).give > 0, kind);
        assert.ok(IA.Items.settings(kind, IA.ItemAbilities.Food).hunger > 0 && IA.Catalogs.items[kind].eaten, kind);
        assert.ok(IA.CabinetStorage.ITEMS.includes(kind), kind);
        assert.equal(IA.ItemCatalog.categoryOf(kind), "food");
        assert.ok(IA.PitRules.fruitInfo(kind).treeLabel, kind);
        assert.equal(inv[kind], 0, kind + " is missing in an old save and starts at none");
    }
});

test("an apple tree carries 10 to 20 apples, not a bunch count", () => {
    assert.ok(FruitTrees.KINDS.apple.count >= 10 && FruitTrees.KINDS.apple.count <= 20);
});

test("all kinds grow on the island, neighbours mostly share one", () => {
    const seen = new Set();
    let same = 0, total = 0;
    for (let x = -1800; x < 1800; x += 90) {
        for (let z = -1800; z < 1800; z += 90) {
            const site = { dry: x > 900 ? 1 : 0, wet: x < 0 ? 0.6 : 0, high: 0.2 };
            const a = FruitTrees.kindAt(x + 10, z + 10, site, rollAt), b = FruitTrees.kindAt(x + 40, z + 25, site, rollAt);
            assert.equal(a, FruitTrees.kindAt(x + 10, z + 10, site, rollAt));
            seen.add(a); total++; if (a === b) {
                same++;
            }
        }
    }
    assert.equal(seen.size, FruitTrees.NAMES.length);
    assert.ok(same / total > 0.5 && same / total < 0.95, String(same / total));
});

test("fruit hangs only on twigs, each used once and none buried in a neighbour", () => {
    const ball = (cx) => ({ rad: 2, count: 200, at: (i) => [cx + 1.8 * Math.cos(i), 1.8 * Math.sin(i * 1.7) * 0.2, 1.8 * Math.sin(i)],
        inside: (x, y, z) => Math.hypot(x - cx, y, z) / 2 });
    const balls = [ball(0), ball(2)], out = FruitTrees.hang(balls, 60, IA.SeededRandom.source(5));
    assert.equal(out.length, 60);
    assert.equal(new Set(out.map(String)).size, 60);
    for (const p of out) {
        assert.ok(balls.some((b) => Math.abs(b.inside(p[0], 0, p[2]) - 0.9) < 0.01));
        assert.ok(balls.every((b) => b.inside(p[0], p[1], p[2]) >= 0.72));
    }
    assert.ok(new Set(out.map((p) => p[0] > 1)).size === 2, "on both balls");
});

test("a stone carries where its surface is and nowhere else", () => {
    /* A roof: ridge at height 2 along z, eaves at 0. */
    let asked = 0;
    const top = meshTop(() => {
        asked++; return [-2, 0, -2, -2, 0, 2, 0, 2, -2, 0, 2, -2, -2, 0, 2, 0, 2, 2, 2, 0, -2, 0, 2, -2, 2, 0, 2, 2, 0, 2, 0, 2, -2, 0, 2, 2];
    });
    assert.equal(asked, 0);
    assert.ok(Math.abs(top(-1, 0.3) - 1) < 0.06 && Math.abs(top(1.5, 1) - 0.5) < 0.06);
    assert.equal(top(3, 0), -Infinity);
    assert.equal(asked, 1);
    const grid = new CollisionGrid(40);
    grid.addShape({ x: 0, z: 0, r: 2, rock: true, top });
    assert.equal(grid.floorAt(-1.9, 0, 0.3) > 0, true, "steps onto the low edge");
    assert.equal(grid.floorAt(-0.5, 0, 0.3), null, "but not up to the ridge");
    assert.ok(grid.floorAt(-0.5, 0, 1.3) > 1.4);
});
