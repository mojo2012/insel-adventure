"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Sector = require("../assets/js/action-sector.js");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("the sector is a 120-degree forward sector, not a full circle", () => {
  assert.equal(Sector.ANGLE, 120);
  const face = 0;                       // facing +z
  assert.ok(Sector.inSector(0, 0, face, 0, 3, 3.4), "straight ahead");
  assert.ok(Sector.inSector(0, 0, face, 2.6, 1.7, 3.4), "inside the edge");
  assert.ok(!Sector.inSector(0, 0, face, 3.2, 0.4, 3.4), "past the side line");
  assert.ok(!Sector.inSector(0, 0, face, 0, -2, 3.4), "behind");
  assert.ok(!Sector.inSector(0, 0, face, 0, 4, 3.4), "past the reach arc");
  assert.ok(Sector.inSector(0, 0, face, 0.1, -0.1, 3.4), "at the feet");
  // Turning turns the sector with the player.
  assert.ok(Sector.inSector(0, 0, Math.PI, 0, -3, 3.4));
  assert.ok(!Sector.inSector(0, 0, Math.PI, 0, 3, 3.4));
});

test("every tool has its own reach", () => {
  for (const tool of ["axe", "shovel", "hammer", "rod", "knife", "saw",
    "bow", "spear", "sickle", "trowel", "machete", "bandsaw", "hoe", "scythe"]) {
    assert.ok(Sector.reach(tool) > 0, tool);
    assert.ok(Sector.TARGETS[tool].length > 0, tool);
  }
  assert.ok(Sector.reach("rod") > Sector.reach("axe"), "the cast flies farther");
  assert.ok(Sector.reach("bow") > Sector.reach("spear"));
  assert.equal(Sector.reach("hand"), 0);
});

test("green only with a valid target or context in the sector", () => {
  assert.equal(Sector.applicable("axe", { tree: true }), "tree");
  assert.equal(Sector.applicable("axe", { giantTree: true }), null,
    "the axe cannot fell an ancient giant");
  assert.equal(Sector.applicable("bandsaw", { giantTree: true }), "giantTree");
  assert.equal(Sector.applicable("rod", {}), null,
    "a rod on a meadow has no water");
  assert.equal(Sector.applicable("rod", { water: true }), "water");
  assert.equal(Sector.applicable("shovel", { ground: true }), "ground");
  assert.equal(Sector.applicable("bow", { animal: true }), "animal");
  assert.equal(Sector.applicable("spear", { tree: true }), null);
  assert.equal(Sector.applicable("hammer", { boulder: true }), "boulder");
  assert.equal(Sector.applicable("knife", { birch: true }), "birch");
  assert.equal(Sector.applicable("scythe", { grain: true }), "grain");
  assert.equal(Sector.applicable("hand", { tree: true }), null);
});

test("empty hand, dialogs and swimming hide the sector", () => {
  const base = { tool: "axe", owned: true, mode: "playing" };
  assert.ok(Sector.shown(base));
  assert.ok(!Sector.shown({ ...base, tool: "hand" }));
  assert.ok(!Sector.shown({ ...base, owned: false }));
  assert.ok(!Sector.shown({ ...base, mode: "menu" }));
  for (const flag of ["swimming", "diving", "climbing", "resting",
    "sleeping", "dialogOpen"]) {
    assert.ok(!Sector.shown({ ...base, [flag]: true }), flag);
  }
});

test("the sector is wired into the game, Mockup B style", () => {
  const app = read("assets/js/game-app.js");
  const html = read("index.html");
  assert.ok(html.includes('<script src="assets/js/action-sector.js"></script>'));
  assert.ok(app.includes("function updateActionSector("));
  assert.ok(app.includes("updateActionSector(act, windfall);"));
  assert.ok(app.includes("hideActionSector();"));
  // Very light fill, dashed side lines and outer arc, terrain-following.
  assert.match(app, /sectorFill[\s\S]*?opacity: 0\.10/);
  assert.ok(app.includes("LineDashedMaterial"));
  assert.ok(app.includes("computeLineDistances()"));
  assert.ok(app.includes("groundH(x, z)"));
  // Greenish when applicable, reddish when not; target ring highlighted.
  assert.match(app, /valid: \{ fill: new THREE\.Color\(0x9fe8b0\)/);
  assert.match(app, /idle: \{ fill: new THREE\.Color\(0xe86a5a\)/);
  // It fades and stands back behind the ring instead of switching.
  assert.ok(app.includes("fadeSector(dt);"));
  assert.ok(app.includes("sectorState.valid ? 0xb8ffc4 : 0xfff1cf"));
  assert.ok(html.includes("zeigt ein Sektor am Boden vor dir seine Reichweite"));
});
