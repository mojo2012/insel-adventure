"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { BirchRules, CabinetStorage, Catalogs, CookRules, GameState, ItemCatalog, SeaLifeRules, SmokeRules, StarterKit } = require("../assets/js/core.js");
const { TONES } = require("../assets/js/cooking-model.js");
const app = require("./app-source.js").appSource;

test("every catch can be grilled at a fire without a pan", () => {
    for (const [raw, dish] of [["fish", "grilledFish"], ["meat", "roast"], ["crab", "grilledCrab"], ["frog", "grilledFrog"]]) {
        assert.equal(BirchRules.recipeOption(dish, { inv: { [raw]: 1 } }).reason, "fire");
        const option = BirchRules.recipeOption(dish, { inv: { [raw]: 1 }, nearFire: true });
        assert.ok(option.enabled, dish);
        assert.deepEqual(option.cost, { [raw]: 1 });
    }
});

test("frying needs the pan, which is kept", () => {
    for (const dish of CookRules.TYPES.filter(CookRules.needsPan)) {
        const cost = Catalogs.recipes[dish].cost;
        assert.equal(BirchRules.recipeOption(dish, { inv: { ...cost }, nearFire: true }).reason, "pan");
        const ctx = { inv: { ...cost, pan: 1 }, nearFire: true };
        assert.ok(BirchRules.recipeOption(dish, ctx).enabled, dish);
        assert.ok(!("pan" in BirchRules.recipeOption(dish, ctx).cost));
        assert.ok(BirchRules.jobCanProgress(dish, ctx));
        assert.ok(!BirchRules.jobCanProgress(dish, { inv: {}, nearFire: true }));
    }
    assert.equal(BirchRules.recipeOption("pan", { inv: { ironBar: 1, branch: 1 } }).reason, "forge");
    assert.ok(BirchRules.recipeOption("pan", { inv: { ironBar: 1, branch: 1 }, nearForge: true }).enabled);
});

test("cooking always pays: raw < stick < pan", () => {
    for (const [raw, stick, pan] of [["fish", "grilledFish", "panFish"], ["meat", "roast", "panMeat"], ["crab", "grilledCrab", "panCrab"]]) {
        assert.ok(SmokeRules.hunger(raw) < CookRules.hunger(stick), stick);
        assert.ok(CookRules.hunger(stick) < CookRules.hunger(pan), pan);
    }
    assert.ok(CookRules.hunger("grilledFrog") > 16 && CookRules.hunger("panFrog") > CookRules.hunger("grilledFrog"));
    /* The two portions of the island pan beat eating its parts separately. */
    assert.ok(CookRules.hunger("islandPan") * 2 > CookRules.hunger("panFish") + CookRules.hunger("panMeat") + 22);
});

test("offered and eaten dishes follow the inventory", () => {
    assert.deepEqual(CookRules.possible({}), []);
    assert.deepEqual(CookRules.possible({ fish: 1 }), ["grilledFish"]);
    assert.deepEqual(CookRules.possible({ fish: 2 }), ["grilledFish", "panFish"]);
    assert.ok(CookRules.possible({ fish: 1, meat: 1, porcini: 1 }).includes("islandPan"));
    const eaten = Catalogs.eatOrder.filter(CookRules.isCooked).map(CookRules.hunger);
    assert.deepEqual(eaten, eaten.slice().sort((a, b) => b - a), "the most filling dish first");
});

test("dishes and pan are stored, saved, shown and come with an icon", () => {
    for (const type of ["pan", ...CookRules.TYPES]) {
        assert.ok(Catalogs.items[type] && Catalogs.recipes[type] && Catalogs.recipeOrder.includes(type), type);
        assert.ok(CabinetStorage.ITEMS.includes(type), type);
        assert.match(app, new RegExp(`\\b${type}: '<svg`), type + " icon");
        assert.equal(SeaLifeRules.migrateInventory({ [type]: 3 }, {}).inv[type], 3);
    }
    for (const type of CookRules.TYPES) {
        assert.equal(ItemCatalog.categoryOf(type), "food");
        assert.ok(ItemCatalog.HIDDEN_UNTIL_FOUND.includes(type));
        for (const raw of CookRules.ingredients(type)) {
            assert.ok(TONES[raw], raw + " has a model");
        }
    }
});

test("everyone gets one pan, once", () => {
    const state = GameState.create({ x: 0, z: 0 }, 0);
    assert.equal(state.inv.pan, 1);
    state.inv.pan = 0;
    assert.equal(StarterKit.migratePan(state, true), false);
    assert.equal(state.inv.pan, 0);
    assert.equal(StarterKit.migratePan(state, false), true);
    assert.equal(state.inv.pan, 1);
});
