"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
    Catalogs, CabinetStorage, GameState, Inventory, SeaLifeRules
} = require("../assets/js/core.js");

require("../assets/js/data/animals.js");

test("fishing chance is never zero and rises with visible fish", () => {
    const empty = SeaLifeRules.fishingChance(0);
    assert.ok(empty >= 0.10 && empty <= 0.15, "small base chance, got " + empty);
    let previous = empty;
    for (const score of [0.5, 1, 2, 3, 4, 6, 10]) {
        const chance = SeaLifeRules.fishingChance(score);
        assert.ok(chance > previous, "monotonic at score " + score);
        previous = chance;
    }
    // A visible school (score about 4) bites far more often than empty water.
    assert.ok(SeaLifeRules.fishingChance(4) > empty * 4);
    assert.ok(SeaLifeRules.fishingChance(4) > 0.6);
    assert.ok(SeaLifeRules.fishingChance(100) <= 0.8);
    assert.equal(SeaLifeRules.fishingChance(-3), empty);
    assert.equal(SeaLifeRules.fishingChance(undefined), empty);
});

test("diving finds are likely with a visible find, rare without", () => {
    const blind = SeaLifeRules.diveFindChance(0);
    assert.ok(blind > 0 && blind < 0.25, "small non-zero blind chance");
    assert.ok(SeaLifeRules.diveFindChance(1) > 0.8);
    assert.ok(SeaLifeRules.diveFindChance(3) >= SeaLifeRules.diveFindChance(1));
    assert.ok(SeaLifeRules.diveFindChance(50) <= 0.95);
});

test("sea life is life-size and smaller than a coconut", () => {
    const { Animals, AnimalAbilities, Wilds, WildAbilities: { LiesAtShore } } = /** @type {any} */ (globalThis).InselAdventure, coconut = 0.26;
    const /** @type {any} */ sizes = { fish: Animals.settings("fish", AnimalAbilities.Schools).size, crab: Animals.settings("crab", AnimalAbilities.Scuttles).size, starfish: Wilds.settings("starfish", LiesAtShore).size, shell: Wilds.settings("shell", LiesAtShore).size };
    assert.deepEqual(sizes.fish, [0.12, 0.30]);
    assert.deepEqual(sizes.crab, [0.08, 0.16]);
    assert.deepEqual(sizes.starfish, [0.08, 0.15]);
    assert.deepEqual(sizes.shell, [0.03, 0.09]);
    for (const type of ["crab", "starfish", "shell"]) {
        assert.ok(sizes[type][1] < coconut,
            type + " stays clearly smaller than a coconut gatherable");
    }
    assert.ok(sizes.fish[0] < coconut);
});

test("the fishing rod is a craftable tool on the belt (key 4)", () => {
    assert.deepEqual([...Catalogs.toolOrder].slice(0, 6),
        ["axe", "shovel", "hammer", "rod", "knife", "saw"]);
    assert.equal(Catalogs.tools.rod.label, "Angel");
    assert.deepEqual(Catalogs.tools.rod.cost, { wood: 4 });
    const state = GameState.create({ x: 0, z: 0 }, 0);
    assert.equal(state.tools.rod, true); // test starting kit
    state.inv.wood = 4;
    const inventory = new Inventory(state);
    assert.ok(inventory.canAfford(Catalogs.tools.rod.cost));
    assert.ok(inventory.pay(Catalogs.tools.rod.cost));
    assert.equal(state.inv.wood, 0);
});

test("sea items exist in the catalog and fit in a cabinet", () => {
    for (const type of ["fish", "crab", "starfish", "shell"]) {
        assert.ok(Catalogs.items[type], type);
        assert.ok(CabinetStorage.ITEMS.includes(type), type + " storable");
    }
    assert.equal(Catalogs.items.fish.label, "Fisch");
    assert.equal(Catalogs.items.crab.label, "Krebs");
    assert.equal(Catalogs.items.starfish.label, "Seestern");
    assert.equal(Catalogs.items.shell.label, "Muschel");
    const storage = new CabinetStorage({ fish: 3, shell: 25 });
    assert.equal(storage.contents.fish, 3);
    assert.equal(storage.contents.shell, 25);
});

test("old saves migrate: sea fields appear, counts are kept", () => {
    const old = SeaLifeRules.migrateInventory(
        { coconut: 2, wood: 7, stone: 1 }, { food: 5, eaten: 2 });
    assert.equal(old.inv.coconut, 2);
    assert.equal(old.inv.wood, 7);
    assert.equal(old.inv.fish, 0);
    assert.equal(old.inv.crab, 0);
    assert.equal(old.inv.starfish, 0);
    assert.equal(old.inv.shell, 0);
    assert.equal(old.totals.food, 5);
    assert.equal(old.totals.sea, 0);
    const fresh = SeaLifeRules.migrateInventory(null, null);
    assert.equal(fresh.inv.shell, 0);
    assert.equal(fresh.totals.sea, 0);
    const corrupt = SeaLifeRules.migrateInventory(
        { fish: -2, crab: "x", shell: 3.9 }, { sea: -1 });
    assert.equal(corrupt.inv.fish, 0);
    assert.equal(corrupt.inv.crab, 0);
    assert.equal(corrupt.inv.shell, 3);
    assert.equal(corrupt.totals.sea, 0);
});

test("new game state starts with the test kit sea inventory and full breath", () => {
    const state = GameState.create({ x: 0, z: 0 }, 0);
    assert.equal(state.inv.fish + state.inv.crab +
    state.inv.starfish + state.inv.shell, 20); // five each, test kit
    assert.equal(state.totals.sea, 0);
    assert.equal(state.diving, false);
    assert.equal(state.breath, 100);
    assert.ok(SeaLifeRules.breathSeconds() >= 20);
});

test("fish are only drawn in real water and schools turn off the bank", () => {
    const fs = require("node:fs");
    const sea = fs.readFileSync(__dirname + "/../assets/js/sea-life.js", "utf8");
    const app = require("./app-source.js").appSource;
    /* Per-fish validity: hidden over dry bank, never clamped into air. */
    assert.match(sea, /const wet = depth >= SCHOOLS\.wet;/);
    assert.match(sea, /hidden = t < fish\.hiddenUntil \|\| !wet/);
    assert.doesNotMatch(sea, /surface - ground < 0\.35/);
    /* School centre checks, beaching guard and orbit tightening. */
    assert.match(sea, /school\.depth = waterDepthAt\(school\.x, school\.z\)/);
    assert.match(sea, /waterDepthAt\(nx, nz\) < SCHOOLS\.wet/);
    assert.match(sea, /clamp\(\(school\.depth \|\| 1\) \/ SCHOOLS\.tight\.depth, SCHOOLS\.tight\.least, 1\)/);
    /* Spawn needs water under the whole orbit. */
    assert.match(sea, /waterDepthAt\(x \+ Math\.cos\(a\) \* SCHOOLS\.start\.around/);
    /* Player leaves the swim pose promptly and is never clamped
       above the surface over a rising bank. */
    assert.match(app, /ends: SWIM_EXIT_DEPTH[^;]*GameData\.movement\.swim\.depth;/);
    assert.match(app, /Never clamp above the surface/);
    /* River ribbon is a channel, the lake has its own surface, falls are dressed. */
    assert.match(app, /clamp\(sum \/ 2, 3\.2, 11\)/);
    assert.match(app, /lakeSurface\(lk\)/);
    assert.match(app, /dressFalls/);
    assert.match(app, /WaterCourse\.create/);
    /* Mountain slopes get dressing and shader detail. */
    assert.match(app, /dressSlopes/);
    const ground = fs.readFileSync(__dirname + "/../assets/js/ground-cover.js", "utf8");
    assert.match(ground, /Mountain detail: multi-scale moss/);
});
