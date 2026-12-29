"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const IA = require("../assets/js/core.js");
const { Catalogs, CabinetStorage, GameState, ItemCatalog,
    SeaLifeRules, StarterKit } = IA;
["action-sector"].forEach((name) => require("../assets/js/" + name + ".js"));
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("butterfly item: hidden until caught, storable, saved, never in the kit", () => {
    assert.equal(Catalogs.items.butterfly.label, "Schmetterling");
    assert.equal(Catalogs.items.butterfly.plural, "Schmetterlinge");
    assert.ok(CabinetStorage.ITEMS.includes("butterfly"), "fits the cabinet");
    assert.ok(ItemCatalog.HIDDEN_UNTIL_FOUND.includes("butterfly"));
    assert.equal(ItemCatalog.categoryOf("butterfly"), "other");
    const known = ItemCatalog.knownInitially();
    assert.ok(!known.includes("butterfly"));
    assert.ok(!ItemCatalog.visible(known, "all").includes("butterfly"));
    assert.equal(ItemCatalog.discover(known, "butterfly"), true);
    assert.ok(ItemCatalog.visible(known, "other").includes("butterfly"));
    assert.ok(!StarterKit.items().includes("butterfly"), "must be caught first");
    assert.equal(GameState.create({ x: 0, z: 0 }, 0).inv.butterfly, 0);
    /* Old saves gain the field at zero; a collection survives and
       counts as discovered. */
    assert.equal(SeaLifeRules.migrateInventory({}, {}).inv.butterfly, 0);
    assert.equal(SeaLifeRules.migrateInventory({ butterfly: 4 }, {}).inv.butterfly, 4);
    assert.ok(ItemCatalog.normalizeKnown(null, { butterfly: 2 }, []).includes("butterfly"));
    assert.ok(!ItemCatalog.normalizeKnown(null, { butterfly: 0 }, []).includes("butterfly"));
});

test("butterflies are a collection: caught with the net, released from the inventory, never eaten", () => {
    const { ActionSector, Animals, AnimalAbilities } = /** @type {any} */ (globalThis).InselAdventure;
    assert.equal(Animals.settings("butterfly", AnimalAbilities.Netted).item, "butterfly");
    assert.match(Catalogs.animals.butterfly.netPrompt, /Schmetterling mit dem Kescher fangen/);
    assert.match(read("assets/js/inventory-panel.js"), /butterfly: '<svg[^']*#f07818/, "orange-blue butterfly icon");
    assert.match(Catalogs.items.butterfly.desc, /^Auf einer Blumenwiese mit dem Kescher gefangen/);
    assert.equal(Catalogs.items.butterfly.useText, "Freilassen");
    assert.ok(IA.Items.trait("butterfly", IA.ItemAbilities.FliesOff));
    /* The net's sector and hold-to-repeat know the target. */
    assert.deepEqual(ActionSector.targets("net"), ["smallAnimal"]);
    assert.match(read("assets/js/hold-action.js"), /netAnimal: true/);
    assert.match(read("assets/js/aim-view.js"), /ctx\.smallAnimal = true/);
});
