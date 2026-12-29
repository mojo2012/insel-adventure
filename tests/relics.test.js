"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
require("../assets/js/terrain-erosion.js");
require("../assets/js/terrain-places.js");
const { GameConfig, TerrainModel } = require("../assets/js/terrain-model.js");
const { RelicLog } = require("../assets/js/relics.js");
const { Relic, Relics, RelicAbilities: A, Catalogs } = /** @type {any} */ (globalThis).InselAdventure;
const ids = (/** @type {any} */ Skill) => Relics.able(Skill).map((/** @type {any} */ relic) => relic.id);

test("finds are taken once and survive a save", () => {
    const log = new RelicLog(), first = ids(A.Tells)[0];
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
    assert.equal(ids(A.Tells).length, 48);
    assert.equal(ids(A.Holds).length, 27);
    for (const relic of Relics.all()) {
        assert.ok(places.includes(relic.place), relic.id + " lies at " + relic.place);
        assert.ok(Relics.one(relic.id).title && (Relics.ability(relic.id, A.Holds) || Relics.one(relic.id).text), relic.id);
        /* The others are in the scene files, see scenes.test.js. */
        if (/^relic/.test(relic.place)) {
            assert.ok(relic.at, relic.id);
        }
    }
});

test("the sun gate opens only with all three discs and stays open", () => {
    const log = new RelicLog(), discs = ids(A.OpensGate);
    /* The gate has three hollows. */
    assert.deepEqual(log.keys(RelicLog.GATE), { all: 3, found: 0 });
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

test("whoever takes a find gets what it holds, its tool or its story", () => {
    const /** @type {string[]} */ heard = [], S = { inv: /** @type {any} */ ({ coal: 1 }), tools: /** @type {any} */ ({}) };
    const finder = { S, sfx: { pickup: () => heard.push("pickup"), fanfare: () => heard.push("fanfare") }, toast: (/** @type {string} */ text) => heard.push(text),
        bumpChip: (/** @type {string} */ item) => heard.push("+" + item), equipTool: (/** @type {string} */ tool) => heard.push("hand: " + tool), showFind: (/** @type {any} */ relic) => heard.push("card: " + relic.id) };
    Relics.one("s-stope").taken(finder);
    assert.deepEqual(S.inv, { coal: 6, ironOre: 3 });
    assert.deepEqual(heard.splice(0), ["+coal", "+ironOre", "pickup", "Kiste der Hauer: 5 Kohle, 3 Eisenerz gefunden."]);
    Relics.one("pickaxe").taken(finder);
    assert.equal(S.tools.pickaxe, true);
    assert.deepEqual(heard.splice(0), ["hand: pickaxe", "fanfare", "card: pickaxe"]);
    Relics.one("ponies").taken(finder);
    assert.deepEqual(heard, ["fanfare", "card: ponies"]);
    assert.equal(Relics.one("ponies").stays, true);
    assert.equal(Relics.one("pickaxe").stays, false);
});

test("what a find is good for counts from the moment it is found", () => {
    for (const [Skill, id] of [[A.Warms, "heart"], [A.Shines, "carbide"], [A.KnowsFires, "beasts"]]) {
        const log = new RelicLog();
        log.add("figure");
        assert.equal(log.can(Skill), false);
        log.add(id);
        assert.equal(log.can(Skill), true, id);
    }
    /* What is only found needs a find that is it. */
    for (const tool of Catalogs.foundTools) {
        assert.ok(ids(A.IsTool).some((/** @type {string} */ id) => Relics.settings(id, A.IsTool).tool === tool), tool);
    }
});

test("a find with a mistake is not taken, and the error says where it is", () => {
    const add = (/** @type {any} */ about, /** @type {any} */ make = () => new A.Tells()) => () => Relics.add(Object.assign(class Ring extends Relic {}, { id: "ring", place: "cave", abilities: [make()] }, about));
    assert.throws(add({ id: "-ring" }), /"-ring": id/);
    assert.throws(add({ id: "a ring" }), /"a ring": id/);
    assert.throws(add({ id: "s-ship" }), /there twice/);
    assert.throws(add({ place: "" }), /"ring": place/);
    assert.throws(add({ at: [1] }), /"ring": at/);
    assert.throws(add({ model: "finds/ring.glb" }), /"ring": model/);
    assert.throws(add({ loot: {} }), /no field "loot"/);
    assert.throws(add({}, () => new A.Holds({ items: { coal: 1.5 } })), /Holds\.items/);
    assert.equal(Relics.one("ring"), null);
});

test("no other file asks for a find by its name", () => {
    const fs = require("node:fs"), js = __dirname + "/../assets/js/", names = Relics.all().map((/** @type {any} */ Kind) => Kind.id).join("|");
    for (const file of fs.readdirSync(js)) {
        if (file.endsWith(".js")) {
            assert.doesNotMatch(fs.readFileSync(js + file, "utf8"), new RegExp(`log\\.has\\("|relic\\.id *[!=]== *"|Relics\\.(one|get)\\("(${names})"`), file);
        }
    }
});
