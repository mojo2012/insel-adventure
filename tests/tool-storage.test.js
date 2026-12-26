"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { CabinetStorage, Catalogs } = require("../assets/js/core.js");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const belt = () => ({ axe: true, bow: true, spear: true, equipped: "bow", stowed: "axe" });

test("a stored tool leaves the belt and the hand, and comes back", () => {
  const cabinet = new CabinetStorage();
  const tools = belt();
  assert.equal(cabinet.depositTool(tools, "bow"), 1);
  assert.equal(tools.bow, false);
  assert.equal(tools.equipped, "hand", "equipped tool stored: bare hand");
  assert.equal(cabinet.contents.bow, 1);
  assert.equal(cabinet.depositTool(tools, "axe"), 1);
  assert.equal(tools.stowed, null, "swim-stowed tool stored: nothing remembered");
  assert.equal(cabinet.depositTool(tools, "bow"), 0, "not on the belt any more");
  assert.equal(cabinet.withdrawTool(tools, "bow"), 1);
  assert.equal(tools.bow, true, "back on the belt");
  assert.equal(cabinet.contents.bow, 0);
  assert.equal(cabinet.withdrawTool(tools, "bow"), 0, "nothing stored");
});

test("every tool and weapon fits, each in its own compartment", () => {
  assert.deepEqual([...CabinetStorage.TOOLS], [...Catalogs.toolOrder]);
  const chest = new CabinetStorage(null, CabinetStorage.CHEST_SLOTS);
  const tools = { equipped: "hand", stowed: null };
  Catalogs.toolOrder.forEach((type) => { tools[type] = true; });
  /* Twelve compartments, twelve tools, the rest stays on the belt. */
  const moved = Catalogs.toolOrder.filter((type) => chest.depositTool(tools, type));
  assert.equal(moved.length, CabinetStorage.CHEST_SLOTS);
  assert.equal(chest.usedSlots(), CabinetStorage.CHEST_SLOTS);
  assert.equal(chest.freeSlots(), 0);
  assert.equal(chest.deposit({ wood: 5 }, "wood", 5), 0, "full of tools");
  /* Tools never stack: two bows are two compartments. */
  const cabinet = new CabinetStorage({ bow: 2, wood: 20 });
  assert.equal(cabinet.usedSlots(), 3);
  assert.equal(cabinet.freeCapacityFor("bow"), 21);
  assert.equal(new CabinetStorage({ bow: 99 }, CabinetStorage.CHEST_SLOTS).contents.bow, 12);
});

test("a spare stays stored while the same tool is on the belt", () => {
  const cabinet = new CabinetStorage({ axe: 1 });
  const tools = belt();
  assert.equal(cabinet.withdrawTool(tools, "axe"), 0);
  assert.equal(cabinet.contents.axe, 1, "not merged into the carried one");
  tools.axe = false;
  assert.equal(cabinet.withdrawTool(tools, "axe"), 1);
});

test("stored tools survive saving and stay out of the carried counts", () => {
  const cabinet = new CabinetStorage();
  const tools = belt();
  cabinet.depositTool(tools, "spear");
  const saved = cabinet.serialize();
  assert.equal(saved.spear, 1);
  assert.equal(new CabinetStorage(saved).contents.spear, 1);
  assert.equal(new CabinetStorage(saved, CabinetStorage.CHEST_SLOTS).contents.spear, 1);
  /* Tools are no stackable inventory entries. */
  for (const type of Catalogs.toolOrder) {
    assert.ok(!CabinetStorage.ITEMS.includes(type), type);
  }
  const app = require("./app-source.js").appSource;
  assert.match(app, /cabinets: storagesOf\("cabinet"\)/);
  assert.match(app, /chests: storagesOf\("chest"\)/);
  /* Loading with the equipped tool stored falls back to a belt tool
     or the bare hand, never to a tool that is not there. */
  assert.match(app, /TOOL_ORDER\.filter\(function \(type\) \{ return S\.tools\[type\]; \}\)\[0\] \|\| "hand"/);
});

test("panel, belt and inventory know the stored tool", () => {
  const panel = require("./app-source.js").spoken(read("assets/js/storage-panel.js"));
  assert.match(panel, /function storageToolTransfer\(type, direction\)/);
  assert.match(panel, /depositTool\(S\.tools, type\)/);
  assert.match(panel, /withdrawTool\(S\.tools, type\)/);
  assert.match(panel, /"Einlagern"/);
  assert.match(panel, /"Entnehmen"/);
  assert.match(panel, /carried \? "toolOnBelt" : "toolNotOnBelt"/);
  assert.match(panel, /type === "spear" && game\.thrownSpear/,
    "a thrown spear cannot be stored from afar");
  const inventory = require("./app-source.js").spoken(read("assets/js/inventory-panel.js"));
  assert.match(inventory, /function storedTool\(type\)/);
  assert.match(inventory, /el\.style\.display = !S\.tools\[type\] && storedTool\(type\) \? "none" : ""/,
    "stored tool has no belt slot");
  assert.match(inventory, /liegt im Schrank oder in einer Truhe/);
});

test("multiplayer carries storage contents, tools included", () => {
  const session = read("assets/js/multiplayer-session.js");
  assert.match(session, /\[\["cabinets", "cabinet"\], \["chests", "chest"\]\]/);
  assert.match(session, /near\.storage\.contents = InselAdventure\.CabinetStorage\.normalize\(/);
});
