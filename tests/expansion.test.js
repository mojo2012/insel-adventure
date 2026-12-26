"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const IA = require("../assets/js/core.js");
const { Catalogs, CabinetStorage, GameState, StarterKit,
  ItemCatalog, RareDropRules, MiningRules, HuntingRules, GrowthRules } = IA;
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("rare bonus materials: weighted table, about 8% total, gold rarest", () => {
  assert.ok(Math.abs(RareDropRules.TABLE.reduce((sum, e) => sum + e[1], 0) - 0.08) < 1e-9);
  const weights = Object.fromEntries(RareDropRules.TABLE);
  assert.ok(weights.coal > weights.quartz);
  assert.ok(weights.quartz > weights.ironOre);
  assert.ok(weights.ironOre > weights.copperOre);
  assert.ok(weights.copperOre > weights.sulfur);
  assert.ok(weights.sulfur > weights.goldNugget);
  assert.equal(RareDropRules.roll(0), "coal");
  assert.equal(RareDropRules.roll(0.079), "goldNugget");
  assert.equal(RareDropRules.roll(0.08), null);
  assert.equal(RareDropRules.roll(0.5), null);
  for (const type of ItemCatalog.RARE) {
    assert.ok(Catalogs.items[type], type + " in catalog");
    assert.ok(CabinetStorage.ITEMS.includes(type), type + " storable");
    assert.equal(ItemCatalog.categoryOf(type), "materials");
  }
  assert.equal(Catalogs.items.coal.label, "Kohle");
  assert.equal(Catalogs.items.quartz.label, "Quarzkristall");
  assert.equal(Catalogs.items.ironOre.label, "Eisenerz");
  assert.equal(Catalogs.items.copperOre.label, "Kupfererz");
  assert.equal(Catalogs.items.sulfur.label, "Schwefel");
  assert.equal(Catalogs.items.goldNugget.label, "Goldklumpen");
});

test("inventory categories cover every entry coherently", () => {
  assert.deepEqual(ItemCatalog.CATEGORIES.map((c) => c.label),
    ["Alle", "Nahrung", "Materialien", "Werkzeuge", "Baustoffe", "Sonstiges"]);
  for (const type of ItemCatalog.allEntries()) {
    assert.ok(["food", "materials", "tools", "building", "other"]
      .includes(ItemCatalog.categoryOf(type)), type);
  }
  assert.equal(ItemCatalog.categoryOf("meat"), "food");
  assert.equal(ItemCatalog.categoryOf("fish"), "food");
  assert.equal(ItemCatalog.categoryOf("branch"), "materials");
  assert.equal(ItemCatalog.categoryOf("grassTuft"), "materials");
  assert.equal(ItemCatalog.categoryOf("wood"), "building");
  assert.equal(ItemCatalog.categoryOf("stone"), "building");
  assert.equal(ItemCatalog.categoryOf("reed"), "building");
  assert.equal(ItemCatalog.categoryOf("bow"), "tools");
  assert.equal(ItemCatalog.categoryOf("arrow"), "tools");
  assert.equal(ItemCatalog.categoryOf("shell"), "other");
  const known = ItemCatalog.knownInitially();
  assert.ok(ItemCatalog.visible(known, "tools").includes("machete"));
  assert.ok(!ItemCatalog.visible(known, "food").includes("meat"));
});

test("discovery: hidden until found, then permanent, migrated from counts", () => {
  const known = ItemCatalog.knownInitially();
  for (const type of ItemCatalog.HIDDEN_UNTIL_FOUND) {
    assert.ok(!known.includes(type), type + " hidden");
    assert.ok(!ItemCatalog.visible(known, "all").includes(type));
  }
  assert.equal(ItemCatalog.discover(known, "coal"), true);
  assert.equal(ItemCatalog.discover(known, "coal"), false, "once only");
  assert.ok(ItemCatalog.visible(known, "materials").includes("coal"),
    "stays visible even at zero count");
  // Migration: positive inventory and cabinet counts discover items.
  const migrated = ItemCatalog.normalizeKnown(null,
    { ironOre: 2, coal: 0 }, [{ goldNugget: 1 }]);
  assert.ok(migrated.includes("ironOre"));
  assert.ok(migrated.includes("goldNugget"));
  assert.ok(!migrated.includes("coal"));
  assert.ok(migrated.includes("wood"), "basics always known");
  const app = require("./app-source.js").appSource;
  assert.match(app, /knownItems: knownItems\(\)/, "known items saved");
  assert.match(app, /normalizeKnown\(d\.knownItems/, "known items loaded");
  assert.match(app, /Neu entdeckt:/, "discovery toast");
  assert.match(app, /entdeckt/, "logbook entry");
});

test("starter kit excludes rare materials and meat, arrows included", () => {
  const fresh = GameState.create({ x: 0, z: 0 }, 0);
  assert.equal(fresh.inv.arrow, 5);
  assert.equal(fresh.inv.branch, 5);
  assert.equal(fresh.inv.grassTuft, 5);
  for (const type of ItemCatalog.HIDDEN_UNTIL_FOUND) {
    assert.equal(fresh.inv[type], 0, type);
    assert.ok(!StarterKit.items().includes(type), type);
  }
  // Expansion migration for saves that already had the old kit.
  const old = GameState.create({ x: 0, z: 0 }, 0);
  old.tools.bow = false; old.tools.machete = false;
  old.inv.arrow = 1; old.inv.branch = 0; old.inv.coal = 0;
  assert.equal(StarterKit.migrateExpansion(old, false), true);
  assert.equal(old.tools.bow, true);
  assert.equal(old.tools.machete, true);
  assert.equal(old.inv.arrow, 5);
  assert.equal(old.inv.branch, 5);
  assert.equal(old.inv.coal, 0, "rare never granted");
  old.inv.arrow = 0;
  assert.equal(StarterKit.migrateExpansion(old, true), false);
  assert.equal(old.inv.arrow, 0, "flag stops repeats");
  const app = require("./app-source.js").appSource;
  assert.match(app, /expansionKit: true/, "flag saved");
  assert.match(app, /migrateExpansion\(S, !!d\.expansionKit\)/, "flag loaded");
});

test("new tools: recipes, keys 7-9 plus Q, models and icons", () => {
  assert.deepEqual([...Catalogs.toolOrder],
    ["axe", "shovel", "hammer", "rod", "knife", "saw",
     "bow", "spear", "sickle", "trowel", "machete", "bandsaw", "hoe", "scythe", "net", "pickaxe"]);
  assert.equal(Catalogs.tools.bow.label, "Bogen");
  assert.equal(Catalogs.tools.spear.label, "Speer");
  assert.equal(Catalogs.tools.sickle.label, "Sichel");
  assert.equal(Catalogs.tools.trowel.label, "Handschaufel");
  assert.equal(Catalogs.tools.machete.label, "Machete");
  for (const type of ["bow", "spear", "sickle", "trowel", "machete"]) {
    assert.ok(Object.keys(Catalogs.tools[type].cost).length >= 2, type);
    for (const mat of Object.keys(Catalogs.tools[type].cost)) {
      assert.ok(Catalogs.items[mat], type + " cost " + mat);
    }
  }
  assert.deepEqual(Catalogs.recipes.arrow.cost,
    { branch: 1, stone: 1, grassTuft: 1 });
  assert.equal(Catalogs.recipes.arrow.yield, 3);
  const app = require("./app-source.js").appSource;
  assert.match(app, /Digit\[1-9\]/, "keys 7-9 equip bow/spear/sickle");
  assert.match(app, /isBound\("toolCycle", e\.code\)/, "Q (rebindable) cycles to trowel/machete");
  for (const type of ["bow", "spear", "sickle", "trowel", "machete",
      "branch", "grassTuft", "arrow", "meat",
      "coal", "quartz", "ironOre", "copperOre", "sulfur", "goldNugget"]) {
    assert.ok(require("../assets/js/tool-icons.js")[type] || app.includes(type + ": '<svg"), type + " icon");
  }
  const model = read("assets/js/player-model.js");
  for (const type of ["bow", "spear", "sickle", "trowel", "machete"]) {
    assert.match(model, new RegExp('type === "' + type + '"'), type + " held model");
  }
  const fresh = GameState.create({ x: 0, z: 0 }, 0);
  for (const type of IA.StarterKit.tools()) assert.equal(fresh.tools[type], true, type);
});

test("rock-face mining: detection, yield, exhaustion, regeneration", () => {
  const face = { slopeAhead: 1.6, rise: 4, facing: 0.9, hammer: true };
  assert.equal(MiningRules.isRockFace(face), true);
  assert.equal(MiningRules.isRockFace({ ...face, slopeAhead: 0.4 }), false,
    "gentle slope rejected");
  assert.equal(MiningRules.isRockFace({ ...face, rise: 1 }), false);
  assert.equal(MiningRules.isRockFace({ ...face, facing: 0.1 }), false,
    "must face the wall");
  assert.equal(MiningRules.isRockFace({ ...face, blocked: true }), false);
  assert.equal(MiningRules.isRockFace({ ...face, swimming: true }), false);
  assert.equal(MiningRules.isRockFace({ ...face, climbing: true }), false);
  assert.equal(MiningRules.isRockFace({ ...face, hammer: false }), false);

  const spots = [];
  let spot = null;
  for (let i = 0; i < MiningRules.EXHAUST_HITS; i++) {
    spot = MiningRules.recordHit(spots,
      { x: 10 + i * 0.3, y: 5, z: 20, nx: 0, nz: -1 }, 100);
  }
  assert.equal(spots.length, 1, "nearby hits merge into one crack spot");
  assert.equal(MiningRules.exhausted(spot, 100), true);
  const tired = MiningRules.yieldFor(spot, 100, 0.99, 0.5);
  assert.ok(tired.stone <= 1, "exhausted spot yields much less");
  assert.equal(tired.exhausted, true);
  // Regeneration over game days.
  assert.equal(MiningRules.effectiveHits(spot, 100 + 24), spot.hits - 1);
  assert.equal(MiningRules.exhausted(spot, 100 + 24 * 3), false);
  assert.equal(MiningRules.effectiveHits(spot, 100 + 24 * 30), 0);
  // Fresh spot: normal stone plus rare chance.
  const freshYield = MiningRules.yieldFor(null, 0, 0.5, 0.001);
  assert.ok(freshYield.stone >= 1 && freshYield.stone <= 3);
  assert.equal(freshYield.rare, "coal");
  // Persistence cleanup: bounded and merged.
  const loaded = MiningRules.normalizeSpots([
    { x: 1, y: 2, z: 3, hits: 4, lastHour: 50 },
    { x: 1.5, y: 2, z: 3.4, hits: 7, lastHour: 60 },
    { x: "no", y: 2, z: 3 },
    null
  ]);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].hits, 7);
  const app = require("./app-source.js").appSource;
  assert.match(app, /Felsen abbauen/, "German prompt");
  assert.match(app, /mineSpots: mineSpots\.map/, "cracks saved");
  assert.match(app, /normalizeSpots\(sameWorld \? d\.mineSpots/, "cracks loaded");
  assert.match(app, /ausgelaugt/, "exhaustion communicated");
});

test("hunting: projectile arc, sphere hits, loot", () => {
  const p = { x: 0, y: 10, z: 0, vx: 20, vy: 5, vz: 0 };
  HuntingRules.stepProjectile(p, 0.5);
  assert.equal(p.x, 10);
  assert.ok(p.y < 12.5, "gravity bends the arc");
  assert.ok(HuntingRules.hitsSphere(
    { x: 1, y: 1, z: 1 }, { x: 1.4, y: 1, z: 1 }, 0.6));
  assert.ok(!HuntingRules.hitsSphere(
    { x: 1, y: 1, z: 1 }, { x: 3, y: 1, z: 1 }, 0.6));
  assert.deepEqual(HuntingRules.lootFor("deer"), { meat: 2 });
  assert.deepEqual(HuntingRules.lootFor("fish"), { fish: 1 });
  assert.ok(HuntingRules.HEALTH.deer > HuntingRules.DAMAGE.bow,
    "a deer needs more than one arrow");
  const app = require("./app-source.js").appSource;
  assert.match(app, /function startBowDraw/, "bow draw in first person");
  assert.match(app, /function releaseBowDraw/, "bow release along the marker");
  assert.match(app, /function cancelBowDraw/, "bow can be lowered");
  assert.match(app, /function retrieveArrow/, "stuck arrows come back");
  assert.match(app, /function throwSpear/, "spear throw");
  assert.match(app, /function retrieveSpear/, "spear retrieve");
  assert.match(app, /visibleFishNear/, "fish can be hit");
  assert.match(app, /startle/, "wildlife flees");
});

test("tall grass and pruning rules persist and regrow", () => {
  assert.equal(GrowthRules.PRUNE_BRANCHES, 6,
    "pruning gives three times the old two branches");
  assert.equal(GrowthRules.pruneLeft([], 0), GrowthRules.PRUNE_MAX);
  assert.equal(GrowthRules.pruneLeft([0, 1, 2], 10), 0);
  assert.equal(GrowthRules.pruneLeft([0, 1, 2], 100), GrowthRules.PRUNE_MAX,
    "branches regrow over days");
  const cuts = GrowthRules.normalizeCutMap(
    { "1,2": [0, 5], "3,4": [0] }, 75, GrowthRules.PRUNE_REGROW_HOURS);
  assert.deepEqual(cuts, { "1,2": [5] }, "expired cuts dropped");
  const app = require("./app-source.js").appSource;
  assert.match(app, /TallGrass\.pace\(grassHold\)/, "tall grass slows walking");
  assert.match(app, /TallGrass\.canSprint\(grassHold\)/, "no sprinting in tall grass");
  assert.match(app, /tallGrass: tallGrass\.serialize\(\)/, "grass cuts saved");
  const tg = read("assets/js/tall-grass.js");
  assert.match(tg, /sickle: \{ radius: 1\.7/, "sickle mows Claude tall grass");
  assert.match(tg, /machete: \{ radius: 1\.4/, "machete mows Claude tall grass");
  assert.match(app, /pruneCuts: pruneCuts/, "pruning saved");
  assert.match(app, /Äste abschneiden/, "prune prompt");
  assert.match(app, /Im hohen Gras kannst du nicht rennen/, "slow communicated");
});

test("help and inventory tabs are in the page", () => {
  const html = require("./page-source.js").html;
  assert.match(html, /id="invTabs"/);
  assert.match(html, /Felsen abbauen/);
  assert.match(html, /Bogen \(7\)/);
  assert.match(html, /Handschaufel, Machete, Bandsäge/);
  assert.match(html, /Alle, Nahrung, Materialien, Werkzeuge, Baustoffe, Sonstiges/);
});

test("bandsaw: only tool for ancient giant trees", () => {
  const { GiantTreeRules, LogRules } = IA;
  assert.equal(GiantTreeRules.isGiant({ ageClass: "ancient" }), true);
  assert.equal(GiantTreeRules.isGiant({ ageFactor: 3.1 }), true);
  assert.equal(GiantTreeRules.isGiant({ height: 55 }), true);
  assert.equal(GiantTreeRules.isGiant({ giant: true }), true);
  assert.equal(GiantTreeRules.isGiant({ ageClass: "huge", ageFactor: 2.0, height: 30 }), false);
  assert.equal(GiantTreeRules.isGiant(null), false);
  const giant = { ageClass: "ancient", height: 55 };
  for (const tool of ["axe", "saw", "machete", "knife"]) {
    assert.equal(GiantTreeRules.canFell(tool, giant), false, tool);
  }
  assert.equal(GiantTreeRules.canFell("bandsaw", giant), true);
  assert.equal(GiantTreeRules.canFell("axe", { height: 12 }), true,
    "normal trees stay axe-fellable");
  assert.equal(Catalogs.tools.bandsaw.label, "Bandsäge");
  assert.deepEqual(Catalogs.tools.bandsaw.cost,
    { wood: 3, branch: 2, ironOre: 2 });
  assert.ok(LogRules.yieldFor(30, 6, 6, "bandsaw") >
    LogRules.yieldFor(30, 6, 6, "saw"), "bandsaw best on lying trunks");
  assert.ok(LogRules.staminaFor("bandsaw") < LogRules.staminaFor("saw"));
  const fresh = GameState.create({ x: 0, z: 0 }, 0);
  assert.equal(fresh.tools.bandsaw, true, "test starting kit");
  const old = GameState.create({ x: 0, z: 0 }, 0);
  old.tools.bandsaw = false;
  assert.equal(StarterKit.migrateTool(old, "bandsaw", false), true);
  assert.equal(old.tools.bandsaw, true);
  old.tools.bandsaw = false;
  assert.equal(StarterKit.migrateTool(old, "bandsaw", true), false);
  const app = require("./app-source.js").appSource;
  assert.match(require("../assets/js/tool-icons.js").bandsaw, /^<svg/, "icon");
  assert.match(app, /viel zu dick/, "German rejection");
  assert.match(app, /function bandsawTree/, "bandsaw felling");
  assert.match(app, /if \(!isGiantTree\(tree\)\) list\.push\(\{ icon: ICONS\.axe/,
    "no axe entry in the action menu at a giant");
  assert.match(app, /refreshGiantNotch/, "visible notch");
  assert.match(app, /bandsawKit: true/, "migration flag saved");
  assert.match(app, /migrateTool\(S, "bandsaw", !!d\.bandsawKit\)/, "migration loaded");
  assert.match(read("assets/js/player-model.js"), /type === "bandsaw"/, "held model");
  assert.match(require("./page-source.js").html, /Bandsäge/, "help dialog");
});
