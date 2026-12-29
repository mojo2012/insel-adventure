"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const IA = require("../assets/js/core.js");
const { LogbookRules } = IA;

test("discoveries are recorded once with day and season", () => {
    const list = [];
    assert.equal(LogbookRules.addDiscovery(list,
        { kind: "place", key: "der große See", title: "der große See", day: 17 }), true);
    assert.equal(LogbookRules.addDiscovery(list,
        { kind: "place", key: "der große See", title: "der große See", day: 20 }),
    false, "no duplicate, original day kept");
    assert.equal(list.length, 1);
    assert.equal(LogbookRules.dayLabel(list[0]), "Tag 17 · Sommer");
    assert.equal(LogbookRules.dayLabel({ day: 1 }), "Tag 1 · Frühling");
    assert.equal(LogbookRules.dayLabel({ day: 46 }), "Tag 46 · Winter");
    assert.equal(LogbookRules.dayLabel({ day: null }), "", "backfilled: no day");
    // Same key under another kind is a different entry.
    assert.equal(LogbookRules.addDiscovery(list,
        { kind: "milestone", key: "der große See", title: "x", day: 2 }), true);
});

test("loaded discoveries and notes are sanitized", () => {
    const clean = LogbookRules.normalizeDiscoveries([
        { kind: "find", key: "disc1", title: "Sonnenscheibe", day: 3 },
        { kind: "find", key: "disc1", title: "Sonnenscheibe", day: 9 },
        { kind: "bogus", key: "x", title: "Meilenstein?", day: -4 },
        { kind: "place", key: "", title: "ohne Schlüssel" },
        "garbage", null, { title: "ohne alles" }
    ]);
    assert.equal(clean.length, 2);
    assert.equal(clean[0].day, 3);
    assert.equal(clean[1].kind, "milestone");
    assert.equal(clean[1].day, null);
    assert.deepEqual(LogbookRules.normalizeDiscoveries("nope"), []);
    assert.equal(LogbookRules.sanitizeNotes(null), "");
    assert.equal(LogbookRules.sanitizeNotes("a".repeat(5000)).length,
        LogbookRules.NOTE_LIMIT);
    assert.equal(LogbookRules.sanitizeNotes("Zeile 1\nZeile 2"), "Zeile 1\nZeile 2");
});

test("the side task list is gone; the logbook replaces it", () => {
    const html = require("./page-source.js").html;
    const app = require("./app-source.js").appSource;
    assert.doesNotMatch(html, /Dein Plan|id="objectives"|hiddenPlan/);
    assert.doesNotMatch(app, /planVisible|togglePlan/);
    for (const tab of ["Aufgaben", "Entdeckungen", "Notizen"]) {
        assert.ok(html.includes(">" + tab + "<"), tab + " tab");
    }
    assert.match(html, /id="btnRailLogbook"[^>]*aria-label="Logbuch öffnen \(Taste L\)"/);
    assert.match(html, /<span class="key" data-bind="logbook">L<\/span> Logbuch/);
    assert.doesNotMatch(html, /keyHints/, "the keys are listed behind the question mark only");
    assert.match(app, /else if \(isBound\("logbook", e\.code\)\) \{\s*toggleLogbook\(\)/);
    assert.match(app, /logbook: \{ shown:/, "one dialog at a time");
    assert.match(app, /closeOtherDialogs\("logbook"\)/);
});

test("notes persist, typing triggers no shortcuts, old saves migrate", () => {
    const app = require("./app-source.js").appSource;
    assert.match(app, /logbook: \{ notes: S\.notes/, "notes saved");
    assert.match(app, /S\.notes = IA\.LogbookRules\.sanitizeNotes\(d\.logbook/);
    assert.match(app, /syncDiscoveries\(null\)/, "backfill without a day");
    // Esc closes even from the textarea; other keys there are plain text.
    assert.match(app, /S\.logbookOpen && e\.code === "Escape"/);
    assert.match(app, /tag === "TEXTAREA"\) \{\s*return/);
    // Movement is inert while the logbook is open.
    assert.match(app, /!S\.logbookOpen && !findOpen\(\)/);
    const fresh = IA.GameState.create({ x: 0, z: 0 }, 0);
    assert.equal(fresh.notes, "");
    assert.deepEqual(fresh.discoveries, []);
    assert.equal(fresh.logbookOpen, false);
    assert.equal("planVisible" in fresh, false);
});
