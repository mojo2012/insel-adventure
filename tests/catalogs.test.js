"use strict";
/* The data files are written by hand: a key with a typing error would only show in
   the middle of a game, so every reference between them is followed here. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const IA = /** @type {any} */ (require("../assets/js/core.js"));
const { Catalogs, GameData, Languages, ItemCatalog } = IA;
const { items, tools, recipes, buildings, workshops } = Catalogs;
const { Portable, Workshop } = IA.Abilities, { Food, InBook, LaysOut, Poisonous, Recipe, Used } = IA.ItemAbilities, things = /** @type {any[]} */ (IA.Entities.all());
/** Things that are classes have their names among the buildings, too. */
const /** @type {Record<string, string[]>} */ classes = { buildings: things.map((Kind) => Kind.id), tools: IA.Tools.all().map((/** @type {any} */ Kind) => Kind.id),
    items: IA.Items.all().map((/** @type {any} */ Kind) => Kind.id), recipes: IA.Items.able(Recipe).map((/** @type {any} */ recipe) => recipe.item) };

const ALLOWED = {
    items: ["category"],
    tools: ["cost", "craftTime", "found"],
    recipes: Object.keys(Recipe.fields),
    buildings: ["cost", "buildTime", "clear", "tools", "old", "page", "distance", "radius", "floor"]
};
const TEXTS = { items: ["label", "plural", "verb", "desc"], tools: ["label", "desc"], recipes: ["label", "desc", "made", "finished"], buildings: ["label", "one", "built", "desc", "finished"] };

function checkCost(cost, where) {
    for (const [type, count] of Object.entries(cost)) {
        assert.ok(items[type], `${where}: there is no item "${type}"`);
        assert.ok(Number.isInteger(count) && count >= 0, `${where}: ${type}`);
    }
}

for (const table of Object.keys(ALLOWED)) {
    test(`${table}: only known fields, and a text for every key`, () => {
        for (const [key, entry] of Object.entries(GameData[table] || {})) {
            for (const field of Object.keys(entry)) {
                assert.ok(ALLOWED[table].includes(field), `${table}.${key}: unknown field "${field}"`);
            }
        }
        for (const [name, language] of Object.entries(Languages)) {
            assert.deepEqual(Object.keys(language[table]).sort(), Object.keys(GameData[table] || {}).concat(classes[table] || []).sort(), `${name}.${table}`);
            for (const [key, texts] of Object.entries(language[table])) {
                if (table !== "buildings" || buildings[key]) {
                    for (const field of TEXTS[table]) {
                        assert.ok(texts[field], `${name}.${table}.${key} has no "${field}"`);
                    }
                }
                for (const field of Object.keys(texts)) {
                    assert.ok(!ALLOWED[table].includes(field), `${name}.${table}.${key}: "${field}" is a field of the data`);
                }
            }
        }
    });
}

test("everything is made of things that exist", () => {
    for (const [key, tool] of Object.entries(tools)) {
        checkCost(tool.cost, "tools." + key); assert.ok(tool.craftTime > 0, key);
    }
    for (const [key, building] of Object.entries(buildings)) {
        checkCost(building.cost, "buildings." + key); assert.ok(building.buildTime > 0 && building.clear > 0 && building.radius > 0, key);
    }
    for (const [key, recipe] of Object.entries(recipes)) {
        assert.ok(items[key], `recipes.${key} makes an item that does not exist`);
        checkCost(recipe.cost, "recipes." + key);
        checkCost(recipe.altCost || {}, "recipes." + key);
        checkCost(recipe.bonus || {}, "recipes." + key);
        for (const fuel of recipe.fuel || []) {
            assert.ok(items[fuel], `recipes.${key}: fuel "${fuel}"`);
        }
        for (const fuel of Object.keys(recipe.bonus || {})) {
            assert.ok(recipe.fuel.includes(fuel), `recipes.${key}: bonus "${fuel}"`);
        }
        if (recipe.using) {
            assert.ok(items[recipe.using], `recipes.${key}: using "${recipe.using}"`);
        }
        if (recipe.leadsTo) {
            assert.ok(recipes[recipe.leadsTo] && recipe.tooFew, `recipes.${key}: leadsTo "${recipe.leadsTo}"`);
        }
        assert.ok(recipe.craftTime > 0, key);
    }
    for (const [key, place] of Object.entries(workshops)) {
        assert.ok(buildings[key], key);
        for (const type of place.makes) {
            assert.ok(recipes[type], `workshops.${key} makes "${type}"`);
        }
    }
});

test("a thing of entities/ has every text its abilities ask for, a model and items that exist", () => {
    for (const Kind of things) {
        for (const [name, language] of Object.entries(Languages)) {
            for (const text of IA.Entities.texts(Kind)) {
                assert.ok(language.buildings[Kind.id][text], `${name}.buildings.${Kind.id} has no "${text}"`);
            }
        }
        assert.ok(fs.existsSync(path.join(__dirname, "../assets/models", Kind.model + ".glb")), Kind.id + ": there is no model " + Kind.model);
        const shop = IA.Entities.settings(Kind.id, Workshop);
        if (shop) {
            for (const language of /** @type {any[]} */ (Object.values(Languages))) {
                const words = language.buildings[Kind.id];
                for (const type of shop.also) {
                    assert.ok(recipes[type] && words.alsoHere, Kind.id + ": " + type);
                }
                if (shop.makes.length === 1) {
                    assert.ok(words.need, Kind.id + " does not say what its product needs");
                }
                /* A word for a fuel or a reason that does not exist would never be shown. */
                const said = ["Fuel", "Material", "Sea", ...recipes[shop.makes[0]].fuel || []].map((name) => name[0].toUpperCase() + name.slice(1));
                for (const text of Object.keys(words)) {
                    if (/^(ready|need)./.test(text)) {
                        assert.ok(said.includes(text.replace(/^ready|^need/, "")), Kind.id + "." + text);
                    }
                }
            }
        }
        const carried = IA.Entities.settings(Kind.id, Portable);
        if (carried) {
            assert.ok(IA.Items.trait(carried.item, LaysOut), Kind.id);
        }
    }
});

test("a piece of a base has its texts, a model in every material and costs items that exist", () => {
    const pieces = /** @type {any[]} */ (IA.Pieces.all()), { TIERS } = IA.PieceGrid;
    assert.deepEqual(pieces.map((Kind) => Kind.number).sort((a, b) => a - b), pieces.map((_, i) => i), "numbers in the save game");
    for (const language of /** @type {any[]} */ (Object.values(Languages))) {
        assert.deepEqual(Object.keys(language.pieces).sort(), pieces.map((Kind) => Kind.id).sort());
    }
    for (const Kind of pieces) {
        assert.ok(IA.Pieces.ability(Kind.id, IA.PieceAbilities.Slot), Kind.id + " has no place on the grid");
        for (const language of /** @type {any[]} */ (Object.values(Languages))) {
            for (const text of IA.Pieces.texts(Kind)) {
                assert.ok(language.pieces[Kind.id][text], Kind.id + "." + text);
            }
        }
        for (const tier of TIERS) {
            assert.ok(fs.existsSync(path.join(__dirname, "../assets/models", Kind.model + "-" + tier + ".glb")), Kind.id + ": there is no model " + Kind.model + "-" + tier);
        }
        Catalogs.pieces[Kind.id].cost.forEach((/** @type {any} */ cost) => checkCost(cost, "pieces." + Kind.id));
    }
});

test("items are complete: tab of the inventory, food and its texts", () => {
    const tabs = ItemCatalog.CATEGORIES.map((tab) => tab.id);
    for (const [key, item] of Object.entries(items)) {
        assert.ok(tabs.includes(item.category), `items.${key}: category "${item.category}"`);
        assert.ok(!IA.Items.trait(key, Food) || !IA.Items.trait(key, Poisonous), key);
    }
    const food = Object.keys(items).filter((key) => IA.Items.trait(key, Food));
    assert.deepEqual([...GameData.eatOrder].sort(), food.sort(), "eatOrder names every food once");
    assert.deepEqual([...GameData.itemOrder].sort(), Object.keys(items).sort(), "itemOrder names every item once");
    assert.deepEqual([...GameData.recipeOrder].sort(), Object.keys(recipes).sort(), "recipeOrder names every recipe once");
});

test("what a button of the inventory offers has its word", () => {
    for (const key of Object.keys(items)) {
        const book = IA.Items.trait(key, InBook), use = IA.Items.trait(key, Used);
        if (book) {
            assert.ok(recipes[key] || Portable.thingOf(key), `items.${key}: craft without a recipe`);
        }
        for (const language of Object.values(Languages)) {
            if (use) {
                assert.ok(language.items[key].useText, `items.${key} has no text "useText"`);
            }
            if (book) {
                assert.ok(language.items[key].makeText, `items.${key} has no text "makeText"`);
            }
        }
    }
});

test("every place and borrowed item can say what is missing", () => {
    const asked = ["fire", "sea", ...Object.keys(workshops)];
    for (const language of Object.values(Languages)) {
        for (const place of asked) {
            for (const field of ["missing", "need", "wait"]) {
                assert.ok(language.places[place][field], `places.${place}.${field}`);
            }
        }
        for (const recipe of Object.values(recipes)) {
            if (recipe.using) {
                for (const field of ["missing", "need", "wait"]) {
                    assert.ok(language.items[recipe.using][field], recipe.using + "." + field);
                }
            }
        }
        for (const recipe of Object.keys(recipes).filter((key) => Object.values(workshops).some((place) => place.makes.includes(key)))) {
            assert.ok(language.recipes[recipe].title, `recipes.${recipe} has no "title" for the choice menu`);
        }
    }
});

test("texts ask only for what the game fills in", () => {
    const known = ["name", "count", "fuel", "cost", "hunger", "yield", "used", "slots", "label", "moved", "stored", "carried", "list", "fish", "crab", "durability",
        "blows", "left", "arrows", "animal", "meters", "got", "told", "pruneN", "one", "need", "have", "decimal", "gained", "found", "all"];
    const things = Object.values(Languages).map((language) => ({ ...language, ui: null }));
    for (const [, name] of JSON.stringify(things).matchAll(/\{(\w+)\}/g)) {
        assert.ok(known.includes(name), name);
    }
    assert.equal(IA.fillText("{count} {name}, {other}", { count: 2, name: "Seil" }), "2 Seil, {other}");
});

test("dishes are eaten and have their words", () => {
    for (const [key, recipe] of Object.entries(recipes)) {
        if (recipe.fireside) {
            assert.ok(recipe.at.includes("fire") && recipe.title, key);
        }
        if (recipe.fireside === "dish") {
            assert.ok(IA.Items.trait(key, Food), key);
        }
    }
});

test("index.html loads every class, data and language file before the catalogs", () => {
    const root = path.join(__dirname, "..");
    const html = fs.readFileSync(path.join(root, "index.html"), "utf8"), last = html.indexOf('"assets/js/catalogs.js"');
    for (const dir of ["data", "lang", "entities", "pieces", "tools", "items", "animals", "wilds"]) {
        for (const file of fs.readdirSync(path.join(root, "assets/js", dir))) {
            const at = html.indexOf(dir === "lang" ? '"assets/js/lang/' : `"assets/js/${dir}/${file}"`);
            assert.ok(at > 0 && at < last, dir + "/" + file);
        }
    }
    assert.ok(last < html.indexOf('"assets/js/core.js"'));
});
