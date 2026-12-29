"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const IA = require("../assets/js/core.js");
const { Catalogs, CabinetStorage, GameState, ItemCatalog,
    SeaLifeRules, StarterKit, WormRules } = IA;
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const meadow = { height: 12, slope: 0.1, forest: 0.05, moisture: 0.3, shore: 120 };

test("earthworms: meadow soil sometimes yields bait, other ground never", () => {
    assert.equal(WormRules.isMeadow(meadow), true);
    assert.ok(WormRules.chance(meadow) > 0.4 && WormRules.chance(meadow) <= 0.6);
    /* Moist meadow holds more worms than dry meadow. */
    assert.ok(WormRules.chance({ ...meadow, moisture: 0.8 }) >
    WormRules.chance({ ...meadow, moisture: -0.4 }));
    assert.equal(WormRules.yield(meadow, 0, 0), 1);
    assert.equal(WormRules.yield(meadow, 0, 0.6), 2);
    assert.equal(WormRules.yield(meadow, 0, 0.95), 3);
    assert.equal(WormRules.yield(meadow, 0.99, 0), 0, "sometimes none");
    for (const site of [
        { ...meadow, forest: 0.9 },   // dense forest floor
        { ...meadow, shore: 2 },      // beach sand
        { ...meadow, slope: 0.9 },    // cliff
        { ...meadow, height: 0.5 },   // at the waterline
        { ...meadow, height: 120 },   // high mountain
        null
    ]) {
        assert.equal(WormRules.isMeadow(site), false, JSON.stringify(site));
        assert.equal(WormRules.chance(site), 0);
        assert.equal(WormRules.yield(site, 0, 0), 0);
    }
});

test("no bait, no bite; with bait the old visible-fish curve holds", () => {
    assert.equal(SeaLifeRules.fishingChance(10, false), 0);
    assert.equal(SeaLifeRules.fishingChance(0, false), 0);
    assert.ok(SeaLifeRules.fishingChance(0, true) > 0.1);
    assert.ok(SeaLifeRules.fishingChance(4, true) >
    SeaLifeRules.fishingChance(0, true));
    assert.equal(SeaLifeRules.fishingChance(4, true),
        SeaLifeRules.fishingChance(4), "callers without bait info keep the curve");
});

test("worm item: hidden until dug up, storable, saved, never in the kit", () => {
    assert.equal(Catalogs.items.worm.label, "Regenwurm");
    assert.equal(Catalogs.items.worm.plural, "Regenwürmer");
    assert.ok(CabinetStorage.ITEMS.includes("worm"), "fits the cabinet");
    assert.ok(ItemCatalog.HIDDEN_UNTIL_FOUND.includes("worm"));
    assert.equal(ItemCatalog.categoryOf("worm"), "other");
    const known = ItemCatalog.knownInitially();
    assert.ok(!known.includes("worm"));
    assert.ok(!ItemCatalog.visible(known, "all").includes("worm"));
    assert.equal(ItemCatalog.discover(known, "worm"), true);
    assert.ok(ItemCatalog.visible(known, "other").includes("worm"));
    assert.ok(!StarterKit.items().includes("worm"), "must be dug up first");
    assert.equal(GameState.create({ x: 0, z: 0 }, 0).inv.worm, 0);
    /* Old saves gain the field at zero; carried worms survive and
       count as discovered. */
    assert.equal(SeaLifeRules.migrateInventory({}, {}).inv.worm, 0);
    assert.equal(SeaLifeRules.migrateInventory({ worm: 3 }, {}).inv.worm, 3);
    assert.ok(ItemCatalog.normalizeKnown(null, { worm: 2 }, []).includes("worm"));
    assert.ok(!ItemCatalog.normalizeKnown(null, { worm: 0 }, []).includes("worm"));
});

test("digging and fishing wire the bait through, with messages", () => {
    const app = require("./app-source.js").appSource;
    /* Shovel hole, deeper digging and the trowel all turn up worms. */
    assert.match(app, /function findWorms\(x, z\)/);
    assert.match(app, /WormRules\.yield\(site/);
    assert.ok((app.match(/findWorms\(/g) || []).length >= 4,
        "hole, deepening and trowel dig for worms");
    assert.match(app, /discoverItem\("worm"\)/, "first find is discovered");
    assert.match(app, /Regenwurm gefunden!|Regenwürmer gefunden!/);
    /* Cast puts a worm on the hook by itself; the bite eats it. */
    assert.match(app, /fishing\.bait = worms\(\) > 0/);
    assert.match(app, /Regenwurm als Köder am Haken/);
    assert.match(app, /fishingChance\(seen\.score, fishing\.bait\)/);
    assert.match(app, /eaten = Items\.carried\(S, Bait\);\s*if \(eaten\) \{\s*S\.inv\[eaten\.item\]--/,
        "one worm per bite");
    assert.match(app, /Es beißt! Der Schwimmer tanzt — jetzt schnell mit E einholen!/);
    /* Without bait the player is told, at cast, prompt and reel-in. */
    assert.ok((app.match(/[Oo]hne Köder beißt kein Fisch/g) || []).length >= 3);
    assert.match(app, /Grabe mit der Schaufel auf einer Wiese nach Regenwürmern/);
    /* Nibbling fish wiggle the bobber before the bite. */
    assert.match(app, /fishing\.nibble/);
    /* Colourful worm icon and inventory text. */
    const panel = read("assets/js/inventory-panel.js");
    assert.match(panel, /worm: '<svg[^']*#e86a8a/, "pink segmented worm icon");
    assert.match(Catalogs.items.worm.desc, /^Auf einer Wiese/);
});

test("inventory tabs take the whole slip, icons keep their colours", () => {
    const css = read("assets/css/fieldbook.css");
    /* The page boxes reach over the slips' lower half; they take no
       clicks themselves, only their usable parts do. */
    assert.match(css, /\.pageL, \.pageR \{ pointer-events: none; \}/);
    assert.match(css,
        /:is\(\.pageL, \.pageR\) :is\(button, input, textarea, select, a, \.dlgBody\) \{ pointer-events: auto; \}/);
    /* Grid and detail icons are colourful; brown ink stays elsewhere. */
    assert.match(css,
        /\.dlg :is\(\.invSlot, #invDetail\) svg \{ filter: saturate\(1\.5\)/);
    const ink = css.match(/\.dlg :is\(([^)]*)\) svg \{ filter: sepia/);
    assert.ok(ink, "brown ink rule still exists");
    assert.ok(!ink[1].includes(".invSlot") && !ink[1].includes("#invDetail"),
        "inventory is not sepia any more");
});
