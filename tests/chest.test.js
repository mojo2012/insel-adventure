"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { CabinetStorage, Catalogs } = require("../assets/js/core.js");
const MP = require("../assets/js/multiplayer.js");
const app = fs.readFileSync(path.join(__dirname, "../assets/js/game-app.js"), "utf8");

test("the chest is cheaper than the cabinet and needs no hammer", () => {
  const { chest, cabinet } = Catalogs.buildings;
  assert.ok(chest.cost.wood < cabinet.cost.wood);
  assert.ok(!chest.hammer && cabinet.hammer);
  assert.ok(Catalogs.buildOrder.includes("chest"));
});

test("a chest holds 12 stacks, a cabinet still 24, nothing gets lost", () => {
  const inv = { wood: 1000 };
  const chest = new CabinetStorage(null, CabinetStorage.CHEST_SLOTS);
  assert.equal(chest.deposit(inv, "wood", 1000), 240);
  assert.equal(inv.wood, 760);
  assert.equal(chest.freeSlots(), 0);
  assert.equal(chest.deposit(inv, "stone", 1), 0);
  assert.equal(chest.withdraw(inv, "wood", 40), 40);
  assert.equal(chest.contents.wood + inv.wood, 1000);
  assert.equal(new CabinetStorage().deposit({ wood: 1000 }, "wood", 1000), 480);
});

test("a full chest and a full cabinet survive saving", () => {
  const chest = new CabinetStorage({ wood: 240 }, CabinetStorage.CHEST_SLOTS);
  assert.deepEqual(new CabinetStorage(chest.serialize(), CabinetStorage.CHEST_SLOTS).contents, chest.contents);
  assert.equal(new CabinetStorage({ wood: 9999 }, CabinetStorage.CHEST_SLOTS).contents.wood, 240);
  assert.equal(new CabinetStorage({ wood: 480 }).contents.wood, 480);
  assert.match(app, /chests: storagesOf\("chest"\)/);
  assert.match(app, /restore\(d\.chests/);
  assert.match(app, /buildMissing\(cabinets, w\.chests/);
  assert.ok(MP.WORLD_KEYS.includes("chests"));
  assert.match(app, /\bchest: '<svg/);
});
