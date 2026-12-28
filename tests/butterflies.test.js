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

test("the net catches butterflies: prompt, stroke, miss, release", () => {
  const app = require("./app-source.js").appSource;
  /* In reach and in front, with the net in hand; otherwise a hint. */
  assert.match(app, /function butterflyAction\(act, forward\)/);
  assert.match(app, /nearestButterfly\(S\.px, S\.pz, NET_REACH, forward\)/);
  assert.match(app, /kind: "catchButterfly"/);
  assert.match(Catalogs.tools.net.flyPrompt, /Schmetterling mit dem Kescher fangen/);
  /* The stroke lands where it began; a miss startles the meadow. */
  assert.match(app, /function catchButterfly\(fly\)/);
  assert.match(app, /netButterfly\(x, z\)/);
  assert.match(app, /startleButterflies\(x, z, 4\)/);
  assert.match(app, /S\.inv\.butterfly = \(S\.inv\.butterfly \|\| 0\) \+ 1/);
  assert.match(app, /discoverItem\("butterfly"\)/, "first catch is discovered");
  /* Collection, not food: released from the inventory, never eaten. */
  assert.match(app, /function releaseButterfly\(item\)/);
  assert.match(app, /S\.inv\[item\]--/);
  const panel = read("assets/js/inventory-panel.js");
  assert.match(panel, /butterfly: '<svg[^']*#f07818/, "orange-blue butterfly icon");
  assert.match(Catalogs.items.butterfly.desc, /^Auf einer Blumenwiese mit dem Kescher gefangen/);
  assert.equal(Catalogs.items.butterfly.useText, "Freilassen");
  assert.ok(IA.Items.trait("butterfly", IA.ItemAbilities.FliesOff));
  /* The net's sector and hold-to-repeat know the new target. */
  assert.deepEqual(/** @type {any} */ (globalThis).InselAdventure.ActionSector.targets("net"), ["frog", "butterfly"]);
  assert.match(read("assets/js/hold-action.js"), /catchButterfly: true/);
  assert.match(read("assets/js/aim-view.js"), /ctx\.butterfly = true/);
  /* The meadow side: reachable height, hoop, startle, release. */
  const meadows = read("assets/js/butterfly-meadows.js");
  assert.match(meadows, /function nearestButterfly\(x, z, reach, accept\)/);
  assert.match(meadows, /function netButterfly\(x, z\)/);
  assert.match(meadows, /function startleButterflies\(x, z, reach\)/);
  assert.match(meadows, /function releaseButterfly\(x, z\)/);
});
