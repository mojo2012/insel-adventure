"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { Catalogs, StarterKit, SeaLifeRules, GameState, Tools, ToolAbilities } = require("../assets/js/core.js");
const { Farm } = require("../assets/js/farming.js");
const { Wild, Wilds, WildAbilities: { OnFields, GrowsWild, Gives } } = /** @type {any} */ (globalThis).InselAdventure;
const GRAIN = Wilds.settings("grain", OnFields), WILD = Wilds.settings("grain", GrowsWild), wild = (/** @type {number} */ x) => ({ x, z: 0, kind: "grain" });

test("a cell is tilled, sown, ripens and gives more than was sown", () => {
    const farm = new Farm();
    assert.ok(farm.till(10, 10, 0));
    assert.ok(!farm.till(10.2, 10.2, 0), "same cell twice");
    const cell = farm.spotAt(10, 10).cell;
    assert.equal(Farm.growth(cell, 5), null);
    assert.ok(farm.sow(cell, 5, "grain"));
    assert.ok(!farm.sow(cell, 6, "grain"));
    assert.equal(farm.ripeNear(10, 10, 2, 5 + GRAIN.hours - 1), null);
    const found = farm.ripeNear(10, 10, 2, 5 + GRAIN.hours);
    assert.deepEqual(farm.harvest(found, 70), [{ kind: "grain", item: "grain", count: GRAIN.gives }]);
    assert.ok(GRAIN.gives > 1);
    assert.equal(cell.sown, null);
    assert.ok(farm.sow(cell, 71, "grain"), "can be sown again without tilling");
});

test("the scythe takes several cells with one stroke, the sickle fewer", () => {
    const farm = new Farm();
    for (let i = 0; i < 6; i++) {
        for (let j = 0; j < 6; j++) {
            farm.till((i + 0.5) * 1.5, (j + 0.5) * 1.5, 0); farm.sow(farm.cells.get(i + "," + j), 0, "grain");
        }
    }
    const n = (tool) => farm.ripeNear(4, 4, Tools.skill(tool, ToolAbilities.Reaps).settings.radius, 500).cells.length;
    assert.ok(n("scythe") >= 3 && n("scythe") > n("sickle"));
});

test("wild grain grows back, fallow ground turns into meadow", () => {
    const farm = new Farm([wild(0), wild(50)]);
    const found = farm.ripeNear(0.2, 0, 1, 3);
    assert.deepEqual(found.wild, [0]);
    assert.deepEqual(farm.harvest(found, 3), [{ kind: "grain", item: "grain", count: WILD.gives }]);
    assert.equal(farm.ripeNear(0, 0, 1, 4), null);
    assert.ok(farm.ripeNear(0, 0, 1, 3 + WILD.backHours));
    farm.till(5, 5, 0); farm.till(9, 9, 0); farm.sow(farm.spotAt(9, 9).cell, 0, "grain");
    farm.prune(Farm.FALLOW_HOURS + 1);
    assert.equal(farm.cells.size, 1);
});

test("saving and loading keeps the field, nonsense is dropped", () => {
    const farm = new Farm([wild(0)]);
    farm.till(-10, 3, 1); farm.sow(farm.spotAt(-10, 3).cell, 2, "grain"); farm.till(4, 4, 3);
    farm.harvest(farm.ripeNear(0, 0, 1, 4), 4);
    const copy = new Farm([wild(0)]);
    copy.restore(JSON.parse(JSON.stringify(farm.serialize())), 10);
    assert.deepEqual(copy.serialize(), farm.serialize());
    copy.restore({ cells: [[1.5, 2, 0, 0], ["a"], null, [1, 2, 99, null], [3, 4, 1, null]], wild: [[7, 1], 3] }, 10);
    assert.equal(copy.cells.size, 1);
    copy.restore(undefined, 10);
    assert.equal(copy.cells.size, 0);
});

test("a second crop ripens and saves by its own numbers, and old saves mean grain", () => {
    const farm = new Farm([wild(0)]);
    farm.restore({ cells: [[3, 3, 0, 1], [4, 3, 0, 1, "nothing"]], wild: [] }, 2);
    assert.deepEqual(farm.serialize().cells, [[3, 3, 0, 1], [4, 3, 0, null]], "what is not known any more leaves a tilled cell");
    assert.equal(farm.cells.get("3,3").crop, "grain");
    class Maize extends Wild {}
    Object.assign(Maize, { id: "maize", models: ["plants/wheat"], abilities: [new OnFields({ hours: 100, gives: 5, young: 0, ripe: 0, chips: 0 }), new Gives({ item: "wood" })] });
    Wilds.add(Maize);
    farm.sow(farm.cells.get("4,3"), 1, "maize");
    assert.deepEqual(farm.serialize().cells[1], [4, 3, 0, 1, "maize"]);
    const copy = new Farm([wild(0)]);
    copy.restore(JSON.parse(JSON.stringify(farm.serialize())), 2);
    assert.deepEqual(copy.serialize(), farm.serialize());
    assert.deepEqual(copy.ripeNear(6, 5, 3, 61).cells.map((/** @type {any} */ c) => c.crop), ["grain"]);
    assert.deepEqual(copy.harvest(copy.ripeNear(6, 5, 3, 101), 101), [{ kind: "grain", item: "grain", count: 3 }, { kind: "maize", item: "wood", count: 5 }]);
});

test("a building takes its place on the field", () => {
    const farm = new Farm();
    farm.till(1, 1, 0); farm.till(20, 20, 0);
    farm.clear(1, 1, 2);
    assert.equal(farm.cells.size, 1);
});

test("hoe, scythe and grain belong to the game", () => {
    for (const tool of ["hoe", "scythe"]) {
        assert.ok(Catalogs.toolOrder.includes(tool) && Catalogs.tools[tool].cost.wood > 0);
        assert.ok(GameState.create({ x: 0, z: 0 }, 0).tools[tool]);
    }
    assert.ok(Catalogs.items.grain && StarterKit.items().includes("grain"));
    assert.equal(SeaLifeRules.migrateInventory({ grain: 4 }, {}).inv.grain, 4);
    assert.equal(SeaLifeRules.migrateInventory({}, {}).inv.grain, 0);
});

test("older saves get hoe, scythe and grain exactly once", () => {
    const old = GameState.create({ x: 0, z: 0 }, 0);
    old.tools.hoe = false; old.tools.scythe = false; old.inv.grain = 1;
    assert.equal(StarterKit.migrateFarming(old, false), true);
    assert.equal(old.tools.hoe, true);
    assert.equal(old.tools.scythe, true);
    assert.equal(old.inv.grain, 5);
    old.inv.grain = 0;
    assert.equal(StarterKit.migrateFarming(old, true), false);
    assert.equal(old.inv.grain, 0, "flag stops repeats");
    const app = require("./app-source.js").appSource;
    assert.match(app, /farmingKit: true/, "flag saved");
    assert.match(app, /migrateFarming\(S, !!d\.farmingKit\)/, "flag loaded");
    assert.match(app, /function buildSmokehouse|function fieldTool/, "farming wired");
    assert.match(app, /woodPrompt, fieldTool, grassPrompt/, "the tool works the field");
    assert.match(app, /reedHint\(fieldHere\(first\(/, "and the field itself is offered");
    const html = require("./page-source.js").html;
    assert.match(html, /farming\.js/, "farming script loaded");
    assert.match(html, /Hacke wählen/, "help explains the hoe via Q");
});

test("grain becomes flour anywhere and bread at the fire only", () => {
    const { BirchRules, CabinetStorage } = require("../assets/js/core.js");
    assert.ok(BirchRules.recipeOption("flour", { inv: { grain: 3 } }).enabled);
    assert.equal(BirchRules.recipeOption("flour", { inv: { grain: 2 } }).reason, "material");
    assert.equal(BirchRules.recipeOption("bread", { inv: { flour: 2 } }).reason, "fire");
    assert.ok(BirchRules.recipeOption("bread", { inv: { flour: 2 }, nearFire: true }).enabled);
    for (const item of ["flour", "bread"]) {
        assert.ok(CabinetStorage.ITEMS.includes(item));
        assert.equal(SeaLifeRules.migrateInventory({ [item]: 2 }, {}).inv[item], 2);
    }
});
