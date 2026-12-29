"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
require("../assets/js/terrain-erosion.js");
require("../assets/js/terrain-places.js");
const { GameConfig, TerrainModel } = require("../assets/js/terrain-model.js");
const { RelicLog } = require("../assets/js/relics.js");

test("finds are taken once and survive a save", () => {
    const log = new RelicLog(), first = RelicLog.FINDS[0].id;
    assert.equal(log.add(first), true);
    assert.equal(log.add(first), false);
    assert.equal(log.add("unknown"), false);
    assert.equal(log.count(), 1);
    const next = new RelicLog();
    next.restore(JSON.parse(JSON.stringify(log.serialize())));
    assert.equal(next.has(first), true);
    next.restore(undefined);
    assert.equal(next.count(), 0);
});

test("every find has a unique id, a text and a place on the island", () => {
    const places = new TerrainModel(new GameConfig("small")).places.list.map((p) => p.id);
    const ids = RelicLog.all().map((r) => r.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const relic of RelicLog.all()) {
        assert.ok(places.includes(relic.place), relic.id + " lies at " + relic.place);
        assert.ok(relic.title && (relic.loot || relic.text), relic.id);
        /* The others are in the scene files, see scenes.test.js. */
        if (/^relic/.test(relic.place)) {
            assert.ok(relic.at, relic.id);
        }
    }
});

test("the sun gate opens only with all three discs and stays open", () => {
    const log = new RelicLog(), discs = RelicLog.FINDS.filter((f) => f.disc).map((f) => f.id);
    assert.equal(discs.length, RelicLog.DISCS);
    assert.equal(log.add(RelicLog.GATE), false);
    discs.forEach((id) => log.add(id));
    const before = log.count();
    assert.equal(log.add(RelicLog.GATE), true);
    assert.equal(log.count(), before);
    const next = new RelicLog();
    next.restore([RelicLog.GATE].concat(discs));
    assert.equal(next.has(RelicLog.GATE), true);
    next.restore([RelicLog.GATE]);
    assert.equal(next.has(RelicLog.GATE), false);
});
