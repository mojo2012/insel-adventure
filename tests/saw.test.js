"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const IA = require("../assets/js/core.js");
const { Catalogs, LogRules, StarterKit } = IA;
const cuts = (/** @type {string} */ tool) => IA.Tools.settings(tool, IA.ToolAbilities.CutsLogs);

test("the saw is a queueable tool on the belt (key 6)", () => {
    assert.equal(Catalogs.toolOrder[5], "saw");
    assert.equal(Catalogs.tools.saw.label, "Säge");
    assert.deepEqual(Catalogs.tools.saw.cost, { wood: 1, stone: 2 });
    const app = require("./app-source.js").appSource;
    assert.match(require("../assets/js/tool-icons.js").saw, /^<svg/, "icon");
    assert.match(app, /ItemCatalog\.visible/, "inventory grid");
    assert.match(app, /Digit\[1-9\]/, "number key 6");
    assert.match(require("./page-source.js").html, /0–9/, "help dialog");
});

test("lying trunks are cut segment by segment, saw yields more", () => {
    assert.ok(LogRules.segmentsFor(30, 40) > LogRules.segmentsFor(6, 8));
    assert.equal(LogRules.segmentsFor(0, 0), 2);
    assert.equal(LogRules.segmentsFor(999, 999), 8);
    // Every cut yields wood; trees and palms give three times their
    // wood, so the axe total is three times the tree's wood and the
    // saw adds three per segment (the bandsaw six). Nothing is left
    // after the last cut.
    assert.equal(LogRules.YIELD_FACTOR, 3);
    for (const [wood, segs] of [[12, 4], [10, 4], [3, 2], [25, 8]]) {
        let axe = 0, saw = 0, bandsaw = 0;
        for (let left = segs; left >= 1; left--) {
            const a = LogRules.yieldFor(wood, segs, left, cuts("axe").more);
            const s = LogRules.yieldFor(wood, segs, left, cuts("saw").more);
            const b = LogRules.yieldFor(wood, segs, left, cuts("bandsaw").more);
            assert.ok(a >= 3 && s === a + 3 && b === a + 6);
            axe += a; saw += s; bandsaw += b;
        }
        assert.equal(axe, 3 * Math.max(wood, segs));
        assert.equal(saw, axe + 3 * segs);
        assert.equal(bandsaw, axe + 6 * segs);
    }
    assert.ok(cuts("saw").stamina < cuts("axe").stamina);
    assert.equal(LogRules.normalizeLeft(null, 4), null, "old save: absent");
    assert.equal(LogRules.normalizeLeft(99, 4), 4);
    assert.equal(LogRules.normalizeLeft(-2, 4), 0);
    const app = require("./app-source.js").appSource;
    assert.match(app, /function refreshLogSegments/, "trunk visibly shortens");
    assert.match(app, /function refreshLogCollider/, "collision follows");
    assert.match(app, /deadwoodCut/, "deadwood segments persist");
    assert.match(app, /info\.segs/, "streamed segments persist");
    assert.match(app, /t\.logLeft/, "registry segments persist");
});

test("test starting kit: all tools, vessel, five of everything", () => {
    const fresh = IA.GameState.create({ x: 0, z: 0 }, 0);
    for (const type of StarterKit.tools()) {
        assert.equal(fresh.tools[type], true, type);
    }
    assert.equal(fresh.vessel.owned, true);
    for (const type of IA.StarterKit.items()) {
        assert.equal(fresh.inv[type], 5, type);
    }
    for (const type of IA.ItemCatalog.HIDDEN_UNTIL_FOUND) {
        assert.equal(fresh.inv[type], 0, type + " stays undiscovered");
    }
    // One-time migration: top up, never reduce, never repeat.
    const old = IA.GameState.create({ x: 0, z: 0 }, 0);
    old.tools.rod = false; old.tools.saw = false; old.vessel.owned = false;
    old.inv.wood = 40; old.inv.torch = 1; old.inv.fish = 0;
    assert.equal(StarterKit.migrate(old, false), true);
    assert.equal(old.tools.rod, true);
    assert.equal(old.tools.saw, true);
    assert.equal(old.vessel.owned, true);
    assert.equal(old.inv.wood, 40, "larger counts stay");
    assert.equal(old.inv.torch, 5);
    assert.equal(old.inv.fish, 5);
    old.inv.torch = 0; // spent after migration
    assert.equal(StarterKit.migrate(old, true), false, "flag stops repeats");
    assert.equal(old.inv.torch, 0);
    const app = require("./app-source.js").appSource;
    assert.match(app, /starterKit: true/, "flag saved");
    assert.match(app, /StarterKit\.migrate\(S, !!d\.starterKit\)/, "flag loaded");
});
