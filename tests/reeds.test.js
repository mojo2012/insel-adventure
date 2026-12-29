"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const { ReedBeds } = require("../assets/js/reeds.js");
const { Catalogs, CabinetStorage, SeaLifeRules } = globalThis.InselAdventure;

test("a clump gives reeds once and grows back after three days", () => {
    const beds = new ReedBeds();
    beds.add(0, 0, "reed"); const id = beds.add(-9, 2, "reed");
    assert.equal(beds.nearest(-8, 2).id, id);
    assert.equal(beds.cut(id, 100), 2);
    assert.equal(beds.cut(id, 101), 0);
    assert.equal(beds.nearest(-8, 2), null);
    assert.deepEqual(beds.regrown(171), []);
    assert.deepEqual(beds.regrown(172).map((c) => c.id), [id]);
    assert.equal(beds.nearest(-8, 2).id, id);
});

test("cut clumps survive saving, broken entries do not", () => {
    const beds = new ReedBeds();
    for (let i = 0; i < 4; i++) {
        beds.add(i * 3, 0, "reed");
    }
    beds.cut(1, 50.04); beds.cut(3, 10);
    const list = JSON.parse(JSON.stringify(beds.serialize()));
    assert.deepEqual(beds.restore(list.concat([[99, 60], ["x", 1], null, [2, "a"], [0, 900]]), 90).map((c) => c.id), [1]);
    assert.deepEqual(beds.reset().map((c) => c.id), [1]);
    assert.deepEqual(beds.serialize(), []);
});

test("the mat costs reeds, and reeds and mat fit into inventory and cabinet", () => {
    assert.deepEqual(Object.keys(Catalogs.buildings.mat.cost).filter((k) => Catalogs.buildings.mat.cost[k]), ["reed"]);
    for (const item of ["reed", "sleepMat"]) {
        assert.ok(Catalogs.items[item]);
        assert.ok(CabinetStorage.ITEMS.includes(item));
        assert.equal(SeaLifeRules.migrateInventory({}, {}).inv[item], 0);
        assert.equal(SeaLifeRules.migrateInventory({ [item]: 3 }, {}).inv[item], 3);
    }
});
