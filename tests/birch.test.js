"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const IA = require("../assets/js/core.js");
const { leafy, labelFor, LEAFY } = require("../assets/js/tree-species.js");
const { BirchRules, Catalogs, CabinetStorage } = IA;
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const site = (o) => Object.assign({ dry: 0, wet: 0.5, bloom: 0, grove: 0, high: 0 }, o);
const share = (id, at) => {
    let n = 0;
    for (let i = 0; i < 2000; i++) {
        if (leafy(i / 2000, at).id === id) {
            n++;
        }
    }
    return n / 2000;
};

test("birches grow in moist groves near fresh water, not on dry or high ground", () => {
    const grove = share("birch", site({ wet: 1, grove: 1 }));
    const moist = share("birch", site({ wet: 1 }));
    const dry = share("birch", site({ dry: 1, wet: 0 }));
    const high = share("birch", site({ wet: 1, grove: 1, high: 1 }));
    assert.ok(grove > 0.35, "birch grove share " + grove);
    assert.ok(moist > 0.12 && moist < grove);
    assert.ok(dry < 0.02, "dry share " + dry);
    assert.ok(high < grove * 0.5);
    const birch = LEAFY.find((f) => f.id === "birch");
    assert.equal(birch.label, "Birke");
    assert.ok(birch.trunkWidth < 0.13, "slender trunk");
    assert.equal(labelFor(birch, "sapling"), "Junge Birke");
    assert.equal(labelFor(birch, "ancient"), "Uralte Birke");
    // Both rendering paths draw the white birch trunk.
    const app = require("./app-source.js").appSource;
    assert.match(app, /birchTrunk/);
    assert.match(app, /limb: limbPart, crown: plainCrown \} = own \|\| shape/);
    assert.match(app, /addInstance\(own \? own\.trunk/);
    assert.match(read("assets/js/nature-models.js"), /birchBarkTextures/);
});

test("the knife is a craftable tool on belt key 5", () => {
    assert.deepEqual(Catalogs.tools.knife.cost, { wood: 1, stone: 1 });
    assert.equal(Catalogs.toolOrder.indexOf("knife"), 4);
    assert.match(read("assets/js/player-animation.js"), /cut:/);
    const app = require("./app-source.js").appSource;
    assert.match(app, /Birkenrinde schneiden/);
    assert.match(app, /Digit\[1-9\]/); // knife is key 5, saw key 6
});

test("bark is limited per living birch and regrows over three days", () => {
    assert.equal(BirchRules.maxStrips(0.3), 1);
    assert.equal(BirchRules.maxStrips(0.8), 2);
    assert.equal(BirchRules.maxStrips(1.4), 3);
    const state = { birch: true, felled: false, ageFactor: 1.2, cuts: [] };
    for (let i = 0; i < 3; i++) {
        const r = BirchRules.cutBark(state, { knife: true, stamina: 50, now: 100 + i });
        assert.equal(r.ok, true);
        assert.equal(r.bark, 1);
    }
    assert.equal(state.cuts.length, 3, "cuts recorded in the stored array");
    const fourth = BirchRules.cutBark(state, { knife: true, stamina: 50, now: 104 });
    assert.deepEqual([fourth.ok, fourth.reason], [false, "stripped"]);
    // After the regrowth time the strips are back.
    assert.equal(BirchRules.stripsLeft(1.2, state.cuts, 102 + 73), 3);
    const again = BirchRules.cutBark(state, { knife: true, stamina: 50, now: 200 });
    assert.equal(again.ok, true);
    // No knife, no stamina, no bark from other or felled trees.
    assert.equal(BirchRules.cutBark(
        { birch: true, felled: false, ageFactor: 1, cuts: [] },
        { knife: false, stamina: 50, now: 0 }).reason, "knife");
    assert.equal(BirchRules.cutBark(
        { birch: false, felled: false, ageFactor: 1, cuts: [] },
        { knife: true, stamina: 50, now: 0 }).reason, "tree");
    assert.equal(BirchRules.cutBark(
        { birch: true, felled: true, ageFactor: 1, cuts: [] },
        { knife: true, stamina: 50, now: 0 }).reason, "tree");
    assert.equal(BirchRules.cutBark(
        { birch: true, felled: false, ageFactor: 1, cuts: [] },
        { knife: true, stamina: 1, now: 0 }).reason, "stamina");
});

test("felling a birch yields only the bark still on it", () => {
    assert.equal(BirchRules.fellingBark(1.2, [], 0), 2);
    assert.equal(BirchRules.fellingBark(0.8, [], 0), 1);
    assert.equal(BirchRules.fellingBark(1.2, [0, 1], 2), 1);
    assert.equal(BirchRules.fellingBark(1.2, [0, 1, 2], 3), 0);
    assert.equal(BirchRules.fellingBark(1.2, [0, 1, 2], 100), 2, "regrown bark counts again");
});

test("clay is common in moist low ground near fresh water, rare elsewhere", () => {
    const rich = { moisture: 0.6, height: 4, slope: 0.05, freshDistance: 15, shoreDistance: 300 };
    const dry = { moisture: -0.6, height: 30, slope: 0.1, freshDistance: 600, shoreDistance: 300 };
    const beach = { moisture: 0.2, height: 2, slope: 0.05, freshDistance: 400, shoreDistance: 4 };
    const steep = { moisture: 0.6, height: 60, slope: 0.9, freshDistance: 15, shoreDistance: 300 };
    assert.ok(BirchRules.clayChance(rich) > 0.55, "rich " + BirchRules.clayChance(rich));
    assert.ok(BirchRules.clayChance(dry) < 0.08);
    assert.ok(BirchRules.clayChance(beach) < 0.1);
    assert.ok(BirchRules.clayChance(steep) < BirchRules.clayChance(rich) * 0.5);
    assert.ok(BirchRules.clayChance(Object.assign({ deepening: true }, rich)) >
    BirchRules.clayChance(rich));
    for (const s of [rich, dry, beach, steep, {}]) {
        const c = BirchRules.clayChance(s);
        assert.ok(c >= 0.01 && c <= 0.82, "chance bounded: " + c);
    }
    assert.equal(BirchRules.clayYield(rich, 0.99, 0), 0);
    assert.equal(BirchRules.clayYield(rich, 0.01, 0.99), 1);
    assert.equal(BirchRules.clayYield(rich, 0.01, 0.01), 2);
    assert.equal(BirchRules.clayYield(dry, 0.5, 0), 0);
});

test("clay pot from clay; glue needs fire, pot and bark, pot not consumed", () => {
    assert.deepEqual(Catalogs.recipes.clayPot.cost, { clay: 3 });
    assert.deepEqual(Catalogs.recipes.birchGlue.cost, { birchBark: 2 });
    assert.equal(Catalogs.recipes.birchGlue.using, "clayPot");
    const inv = { clay: 3, birchBark: 2, clayPot: 0 };
    assert.equal(BirchRules.recipeOption("clayPot", { inv }).enabled, true);
    assert.equal(BirchRules.recipeOption("birchGlue",
        { inv, nearFire: false }).reason, "fire");
    assert.equal(BirchRules.recipeOption("birchGlue",
        { inv, nearFire: true }).reason, "clayPot");
    inv.clayPot = 1;
    assert.equal(BirchRules.recipeOption("birchGlue",
        { inv, nearFire: true }).enabled, true);
    inv.birchBark = 1;
    assert.equal(BirchRules.recipeOption("birchGlue",
        { inv, nearFire: true }).reason, "material");
    // A queued glue job only progresses at the fire with the pot present.
    inv.birchBark = 2;
    assert.equal(BirchRules.jobCanProgress("birchGlue", { inv, nearFire: true }), true);
    assert.equal(BirchRules.jobCanProgress("birchGlue", { inv, nearFire: false }), false);
    assert.equal(BirchRules.jobCanProgress("birchGlue",
        { inv: { birchBark: 2 }, nearFire: true }), false);
    assert.equal(BirchRules.jobCanProgress("clayPot", { inv: {}, nearFire: false }), true);
});

test("new items live in inventory, cabinet and old-save migration", () => {
    for (const item of ["birchBark", "clay", "clayPot", "birchGlue"]) {
        assert.ok(Catalogs.items[item], item);
        assert.ok(CabinetStorage.ITEMS.includes(item), item + " storable");
    }
    const storage = new CabinetStorage({});
    const inv = { birchBark: 5, clay: 3, clayPot: 1, birchGlue: 2 };
    assert.equal(storage.deposit(inv, "birchGlue", 2), 2);
    assert.equal(storage.withdraw(inv, "birchGlue", 1), 1);
    assert.equal(inv.birchGlue, 1);
    // Old saves: new fields default to zero/absent, old counts kept.
    const migrated = IA.SeaLifeRules.migrateInventory(
        { wood: 7, coconut: 2 }, { wood: 9 });
    assert.equal(migrated.inv.wood, 7);
    assert.equal(migrated.inv.clay, 0);
    assert.equal(migrated.inv.birchGlue, 0);
    const fresh = IA.GameState.create({ x: 0, z: 0 }, 0);
    assert.equal(fresh.tools.knife, true); // test starting kit
    assert.equal(fresh.inv.birchBark, 5);
    // Save/load wiring for bark state, knife and item queue jobs.
    const app = require("./app-source.js").appSource;
    assert.match(app, /bark: Object\.keys\(barkCuts\)/);
    assert.match(app, /d\.bark/);
    assert.match(app, /entry\[0\] === "item"/);
});

test("birches have limbs and foliage of their own, on standing and on lying trees", () => {
    const app = require("./app-source.js").appSource, nature = read("assets/js/nature-models.js");
    for (const part of ["birchTrunk", "birchBranch", "canopyBirch"]) {
        assert.match(app, new RegExp("\\n\\s+" + part + ":\\{ geo"), part + " is drawn");
        assert.match(app, new RegExp("part === \"" + part + "\""), part + " survives felling");
        assert.match(app.match(/const FADE_PARTS = .*/)[0], new RegExp(part + ": 1"));
        assert.match(app.match(/const partLists = .*/)[0], new RegExp(part + ": \\[\\]"));
    }
    assert.match(nature, /shape\("birch-crown"\)/);
    for (const birch of LEAFY.filter((f) => f.id === "birch")) {
        assert.ok(birch.squash > 1.2 && birch.sides.length >= 4, "tall and loose");
        for (const at of birch.sides) {
            assert.ok(at.baseFrac < 0.85 && at.dy < 0.02, "limbs start along the trunk");
        }
    }
});
