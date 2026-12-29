"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const IA = require("../assets/js/core.js");
const { BirchRules, Catalogs, CabinetStorage, ToolBelt } = IA;

test("torches are crafted from birch glue and wood, two at a time", () => {
    assert.deepEqual(Catalogs.recipes.torch.cost, { birchGlue: 1, wood: 1 });
    assert.equal(Catalogs.recipes.torch.yield, 2);
    assert.ok(Catalogs.recipeOrder.includes("torch"));
    assert.equal(Catalogs.items.torch.label, "Fackel");
    assert.equal(Catalogs.items.torch.plural, "Fackeln");
    // No fire or vessel needed; missing material is the only blocker.
    assert.equal(BirchRules.recipeOption("torch",
        { inv: { birchGlue: 1, wood: 1 }, nearFire: false }).enabled, true);
    assert.equal(BirchRules.recipeOption("torch",
        { inv: { birchGlue: 0, wood: 5 }, nearFire: true }).reason, "material");
    assert.equal(BirchRules.recipeOption("torch",
        { inv: { birchGlue: 2, wood: 0 } }).reason, "material");
    assert.equal(BirchRules.jobCanProgress("torch",
        { inv: {}, nearFire: false }), true, "queued torches craft anywhere");
});

test("torches live in inventory, cabinet, save and old-save migration", () => {
    assert.ok(CabinetStorage.ITEMS.includes("torch"));
    const storage = new CabinetStorage({});
    const inv = { torch: 4 };
    assert.equal(storage.deposit(inv, "torch", 3), 3);
    assert.equal(storage.withdraw(inv, "torch", 2), 2);
    assert.equal(inv.torch, 3);
    const migrated = IA.SeaLifeRules.migrateInventory({ wood: 7 }, {});
    assert.equal(migrated.inv.torch, 0, "old saves start without torches");
    assert.equal(IA.SeaLifeRules.migrateInventory({ torch: 5 }, {}).inv.torch, 5);
    const fresh = IA.GameState.create({ x: 0, z: 0 }, 0);
    assert.equal(fresh.inv.torch, 5);
    const app = require("./app-source.js").appSource;
    assert.match(app, /ItemCatalog\.visible/, "inventory grid shows known items");
    assert.match(require("../assets/js/tool-icons.js").torch, /^<svg/, "icon");
    assert.match(IA.Catalogs.goals.torch.text, /Mache Fackeln aus Birkenkleber und Holz/, "plan objective");
});

test("lighting consumes a crafted torch, never a piece of wood", () => {
    const app = require("./app-source.js").appSource;
    const toggle = app.match(/function toggleTorch\(\) \{[\s\S]*?\n\}/)[0];
    assert.match(toggle, /Items\.carried\(S, GivesLight\)[\s\S]*S\.inv\[torch\.item\]--/);
    assert.doesNotMatch(toggle, /S\.inv\.wood/);
    assert.match(toggle, /keine Fackel dabei/);
    assert.match(toggle, /1 Birkenkleber und 1 Holz/);
    // Burn time, water and sleep behaviour stay as they were.
    assert.equal(IA.Items.settings("torch", IA.ItemAbilities.GivesLight).seconds, 300);
    assert.match(app, /Deine Fackel ist im Wasser erloschen/);
    assert.doesNotMatch(app, /1 Holz\)|Mit 1 Holz|brauchst du 1 Holz\."\)/);
    assert.match(require("./page-source.js").html, /hergestellte Fackel anzünden/);
});

test("swimming stows the tool and land re-equips it", () => {
    const state = IA.GameState.create({ x: 0, z: 0 }, 0);
    state.tools.rod = true;
    state.tools.knife = true;
    const belt = new ToolBelt(state);
    belt.equip("rod");
    assert.equal(belt.stowForSwim(), "rod");
    assert.equal(state.tools.equipped, "hand", "empty hand in the water");
    assert.equal(state.tools.rod, true, "tool is never lost");
    assert.equal(belt.restoreAfterSwim(), "rod", "back on land");
    assert.equal(state.tools.stowed, null);
    // Empty hands remember nothing.
    belt.equip("hand");
    assert.equal(belt.stowForSwim(), null);
    assert.equal(belt.restoreAfterSwim(), "hand");
});

test("a deliberate selection in the water wins on land", () => {
    const state = IA.GameState.create({ x: 0, z: 0 }, 0);
    state.tools.rod = true;
    state.tools.knife = true;
    const belt = new ToolBelt(state);
    belt.equip("axe");
    belt.stowForSwim();
    // Choosing the knife while swimming only remembers it.
    assert.equal(belt.select("knife", true), true);
    assert.equal(state.tools.equipped, "hand");
    assert.equal(belt.restoreAfterSwim(), "knife");
    // Choosing the bare hand while swimming stays bare-handed.
    belt.stowForSwim();
    belt.select("hand", true);
    assert.equal(belt.restoreAfterSwim(), "hand");
    // Unowned tools cannot be selected anywhere.
    state.tools.rod = false;
    assert.equal(belt.select("rod", true), false);
    assert.equal(belt.select("rod", false), false);
    // On land selection equips at once and clears any memory.
    belt.select("axe", true);
    belt.select("hammer", false);
    assert.equal(state.tools.equipped, "hammer");
    assert.equal(state.tools.stowed, null);
});

test("swim stow is wired into swim state, respawn, load and fishing", () => {
    const app = require("./app-source.js").appSource;
    assert.match(app, /if \(S\.swimming !== wasSwimming\) \{\s*syncSwimTool\(\)/);
    assert.match(app, /stowed: S\.tools\.stowed \|\| null/, "stowed tool saved");
    assert.match(app, /S\.tools\.stowed = TOOLS\[d\.tools\.stowed\]/, "stowed tool loaded");
    assert.match(app, /Angel eingeholt — im Wasser bleibt die Hand leer/);
    assert.match(app, /wird an Land wieder ausgerüstet/);
    // Respawn puts the player on land and restores the tool.
    const lose = app.match(/function loseGame\(reason\) \{[\s\S]*?\n\}/)[0];
    assert.match(lose, /syncSwimTool\(\)/);
    assert.match(require("./page-source.js").html, /beim Schwimmen und Tauchen wird das Werkzeug automatisch weggesteckt/);
});
