"use strict";
/* The items and what they are good for: no other file asks for their names. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
["core"].forEach((name) => require("../assets/js/" + name + ".js"));
const { Item, Items, ItemAbilities: A, Catalogs, CookRules } = /** @type {any} */ (globalThis).InselAdventure;
const js = path.join(__dirname, "../assets/js");

test("what is carried is asked for by what it can do", () => {
    const S = { inv: { worm: 2, torch: 0, bread: 1, daisy: 4 } };
    assert.equal(Items.carried(S, A.Bait).item, "worm");
    assert.equal(Items.count(S, A.Bait), 2);
    assert.equal(Items.carried(S, A.GivesLight), null);
    assert.equal(Items.carried(S, A.Food).item, "bread");
    assert.equal(Items.carried({ inv: {} }, A.Food), null, "an old save without the item");
    for (const Kind of [A.Bait, A.Seed, A.GivesLight, A.Lasting]) {
        assert.ok(Items.able(Kind).length > 0, Kind.name);
    }
});

test("eating stays between none and full", () => {
    const S = { hunger: 90, thirst: 3, health: 50 };
    Items.trait("saltedMeat", A.Food).nourish(S);
    assert.deepEqual(S, { hunger: 100, thirst: 0, health: 62 });
});

test("the campfire offers dishes that are possible, bread always, glue from the book", () => {
    assert.deepEqual(CookRules.besides("always"), ["bread"]);
    assert.deepEqual(CookRules.besides("book"), ["birchGlue"]);
    assert.ok(CookRules.TYPES.length > 8 && !CookRules.isCooked("bread"));
});

test("every button does what its item says", () => {
    const /** @type {string[]} */ did = [];
    const game = {
        finds: { toggleTorch: () => did.push("light") }, gathering: { release: (/** @type {string} */ item) => did.push(item) },
        climbing: { leanHere: (/** @type {string} */ item) => did.push(item) }, hud: {}, sfx: {}
    };
    for (const item of ["torch", "butterfly", "ladder"]) {
        Items.trait(item, A.Used).use(game);
    }
    assert.deepEqual(did, ["light", "butterfly", "ladder"]);
    assert.deepEqual(Items.able(A.Used).map((/** @type {any} */ use) => use.item).sort(), ["butterfly", "fishTrap", "ladder", "sleepMat", "torch"]);
});

test("an item with a mistake is refused, with a word on what is wrong", () => {
    class Soup extends Item {}
    const about = { id: "soup", category: "food", abilities: [] };
    Object.assign(Soup, about, { category: "drinks" });
    assert.throws(() => Items.add(Soup), /category/);
    Object.assign(Soup, about, { abilities: [new A.Food({ hunger: "much", thirst: 0, health: 0 })] });
    assert.throws(() => Items.add(Soup), /Food\.hunger/);
    Object.assign(Soup, about, { abilities: [new A.Recipe({ cost: { fish: 1 }, craftTime: 5, requiresFire: true })] });
    assert.throws(() => Items.add(Soup), /requiresFire/);
    assert.equal(Items.get("soup"), null);
});

/* What grows, lies and swims follows with the plants (TODO.md); until then these ask what a find is,
   and cooking-model.js how a fish lies in the pan. */
const LATER = ["action-menu.js", "aim-view.js", "climb-feel.js", "climbing.js", "cooking-model.js", "crag-scenery.js",
    "felled-trees.js", "gathering.js", "interaction-prompt.js", "mine-plan.js", "multiplayer-session.js", "photo-scans.js", "planted-models.js",
    "player-actions.js", "player-climbing.js", "save-game.js", "sea-life.js", "tree-fading.js", "tree-planting.js"];
test("no other file asks for an item by its name", () => {
    const names = Object.keys(Catalogs.items).join("|");
    const has = new RegExp(`\\binv\\.(?:${names})\\b(?: \\|\\| 0\\))? *(?:(?:[<>]=?|[!=]==) *\\d)`), asks = new RegExp(`(?:type|kind|item|reason|using) [!=]== "(?:${names})"`);
    for (const file of fs.readdirSync(js).filter((/** @type {string} */ name) => name.endsWith(".js"))) {
        const lines = fs.readFileSync(path.join(js, file), "utf8").split("\n");
        assert.equal(lines.findIndex((/** @type {string} */ line) => has.test(line)), -1, file + " asks whether there is a certain item");
        if (!LATER.includes(file)) {
            assert.equal(lines.findIndex((/** @type {string} */ line) => asks.test(line)), -1, file);
        }
    }
});
