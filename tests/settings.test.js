"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { GameSettings } = require("../assets/js/settings.js");

test("defaults bind every action exactly once", () => {
    const bindings = GameSettings.defaults();
    const codes = Object.values(bindings);
    assert.equal(codes.length, GameSettings.ACTIONS.length);
    assert.equal(new Set(codes).size, codes.length);
    assert.equal(bindings.interact, "KeyE");
    assert.equal(bindings.collect, "KeyF");
    assert.equal(bindings.eat, undefined, "eating has no key of its own any more");
    assert.equal(bindings.forward, "KeyW");
});

test("normalize repairs corrupt stored settings", () => {
    assert.deepEqual(GameSettings.normalize(null), {
        quality: "auto", renderer: "webgl", debug: false, softDistance: true, groundDetail: 0.5, rockDetail: 0.5, mouseSpeed: 1, language: null, bindings: GameSettings.defaults()
    });
    const repaired = GameSettings.normalize({
        quality: "ultra",
        bindings: { interact: "KeyF", eat: "KeyF", jump: "Escape", map: 42, bogus: "KeyZ" }
    });
    assert.equal(repaired.quality, "auto");
    assert.equal(repaired.bindings.interact, "KeyF");
    // The old eat key is ignored; collecting fell back to its default F,
    // which interact took, so it stays unbound instead of sharing the key.
    assert.equal(repaired.bindings.collect, null);
    assert.equal(repaired.bindings.eat, undefined);
    assert.equal(repaired.bindings.jump, "Space");
    assert.equal(repaired.bindings.map, "KeyM");
    assert.equal(repaired.bindings.bogus, undefined);
    const codes = Object.values(repaired.bindings).filter(Boolean);
    assert.equal(new Set(codes).size, codes.length);
    assert.equal(GameSettings.normalize({ quality: "low" }).quality, "low");
});

test("assigning a taken key swaps the two actions", () => {
    const before = GameSettings.defaults();
    const result = GameSettings.assign(before, "interact", "KeyF");
    assert.equal(result.swappedWith, "collect");
    assert.equal(result.bindings.interact, "KeyF");
    assert.equal(result.bindings.collect, "KeyE");
    assert.equal(before.interact, "KeyE", "the old layout is untouched");
    const free = GameSettings.assign(before, "interact", "KeyU");
    assert.equal(free.swappedWith, null);
    assert.equal(free.bindings.interact, "KeyU");
});

test("reserved keys cannot be bound", () => {
    for (const code of ["Escape", "Enter", "Tab", "Digit1", "F5", "AltLeft", "", null]) {
        assert.equal(GameSettings.assign(GameSettings.defaults(), "interact", code).error,
            "reserved", String(code));
    }
    assert.equal(GameSettings.assign(GameSettings.defaults(), "bogus", "KeyU").error, "unknown");
});

test("key labels read well in German", () => {
    assert.equal(GameSettings.label("KeyE"), "E");
    assert.equal(GameSettings.label("Space"), "Leertaste");
    assert.equal(GameSettings.label("ShiftLeft"), "Shift links");
    assert.equal(GameSettings.label("ArrowUp"), "↑");
    assert.equal(GameSettings.label(null), "—");
});

test("the settings menu is wired into the page and the game", () => {
    const html = fs.readFileSync(__dirname + "/../index.html", "utf8");
    const app = require("./app-source.js").appSource;
    assert.ok(html.includes('src="assets/js/settings.js"'));
    assert.match(html, /<nav id="topBar"[^>]*>[\s\S]*?id="btnSettings"/);
    const panel = html.slice(html.indexOf('id="settingsOverlay"'), html.indexOf('id="endOverlay"'));
    for (const id of ["btnSettingsClose", "settingsTabs", "qualityRow", "softRow", "groundStrength", "rockStrength", "keyBindList",
        "btnKeysReset", "btnSettingsHelp", "btnRestart", "btnQuit"]) {
        assert.ok(panel.includes('id="' + id + '"'), id);
    }
    for (const quality of ["auto", "low", "medium", "high"]) {
        assert.ok(panel.includes('data-quality="' + quality + '"'), quality);
    }
    assert.ok(app.includes('closeOtherDialogs("settings")'));
    assert.match(app, /\n    settings: \{ shown:/);
    // Quitting saves first, then returns to the start menu.
    const quit = app.slice(app.indexOf("function quitToMenu()"),
        app.indexOf("function toggleSettings("));
    assert.ok(quit.indexOf('saveGame("action")') < quit.indexOf('S.mode = "menu"'));
    assert.ok(quit.includes('$("menuOverlay").classList.add("open")'));
    // Bindings and quality persist under their own storage key.
    assert.ok(app.includes("GameSettings.load()"));
    for (const id of ["webgl", "webgpu"]) {
        assert.ok(panel.includes('data-renderer="' + id + '"'), id);
    }
    for (const tab of ["general", "graphics", "keys"]) {
        assert.ok(panel.includes('data-tab="' + tab + '"'), tab);
    }
    assert.equal(GameSettings.normalize({ softDistance: false }).softDistance, false);
    assert.equal(GameSettings.normalize({}).softDistance, true);
    assert.equal(GameSettings.normalize({ groundDetail: false }).groundDetail, 0);
    assert.equal(GameSettings.normalize({ groundDetail: 0.5 }).groundDetail, 0.5);
    assert.equal(GameSettings.normalize({ groundDetail: 9 }).groundDetail, 1.5);
    assert.equal(GameSettings.normalize({}).groundDetail, 0.5);
    assert.deepEqual([undefined, "fast", 0, 0.4, 9].map((mouseSpeed) => GameSettings.normalize({ mouseSpeed }).mouseSpeed), [1, 1, 0.1, 0.4, 2]);
    assert.equal(GameSettings.normalize({ rockDetail: false }).rockDetail, 0);
    assert.equal(GameSettings.normalize({}).rockDetail, 0.5);
});

test("settings survive a reload under their own key, broken ones and private mode do no harm", () => {
    const kept = {};
    /** @type {any} */ (globalThis).localStorage = { getItem: (k) => kept[k] || null, setItem: (k, v) => {
        kept[k] = v;
    } };
    try {
        assert.equal(GameSettings.store(GameSettings.normalize({ quality: "low", renderer: "webgpu" })), true);
        assert.deepEqual(Object.keys(kept), ["insel-adventure-settings-v1"]);
        assert.equal(GameSettings.load().renderer, "webgpu");
        assert.equal(GameSettings.load().quality, "low");
        kept["insel-adventure-settings-v1"] = "{";
        assert.deepEqual(GameSettings.load(), GameSettings.normalize(null));
        /** @type {any} */ (globalThis).localStorage = { getItem() {
            throw new Error("no");
        }, setItem() {
            throw new Error("no");
        } };
        assert.equal(GameSettings.store(GameSettings.load()), false);
    } finally {
        delete /** @type {any} */ (globalThis).localStorage;
    }
});

test("the debug mode is off unless it was switched on on purpose", () => {
    assert.equal(GameSettings.normalize(null).debug, false);
    assert.equal(GameSettings.normalize({}).debug, false);
    assert.equal(GameSettings.normalize({ debug: "yes" }).debug, false);
    assert.equal(GameSettings.normalize({ debug: 1 }).debug, false);
    assert.equal(GameSettings.normalize({ debug: true }).debug, true);
    const kept = {};
    /** @type {any} */ (globalThis).localStorage = { getItem: (k) => kept[k] || null, setItem: (k, v) => {
        kept[k] = v;
    } };
    try {
        GameSettings.store(GameSettings.normalize({ debug: true }));
        assert.equal(GameSettings.load().debug, true, "remembered across a reload");
    } finally {
        delete /** @type {any} */ (globalThis).localStorage;
    }
    const html = fs.readFileSync(__dirname + "/../index.html", "utf8");
    const panel = html.slice(html.indexOf('id="settingsOverlay"'), html.indexOf('id="endOverlay"'));
    assert.ok(panel.includes('id="debugRow"'), "the switch sits in the settings");
    for (const id of ["off", "on"]) {
        assert.ok(panel.includes('data-debug="' + id + '"'), id);
    }
});

test("V became the view: whoever never chose a key for lying down gets the new one", () => {
    const old = Object.assign(GameSettings.defaults(), { prone: "KeyV" });
    delete old.view;
    const b = GameSettings.normalize({ bindings: old }).bindings;
    assert.deepEqual([b.prone, b.view], ["KeyH", "KeyV"]);
    const swapped = GameSettings.normalize({ bindings: Object.assign(GameSettings.defaults(), { prone: "KeyV", view: "KeyH" }) }).bindings;
    assert.deepEqual([swapped.prone, swapped.view], ["KeyV", "KeyH"], "chosen on purpose");
});

test("F became collecting: an old layout keeps its keys, eating is gone", () => {
    const old = GameSettings.defaults();
    delete old.collect;
    old.eat = "KeyF";
    const b = GameSettings.normalize({ bindings: old }).bindings;
    assert.equal(b.collect, "KeyF");
    assert.equal(b.eat, undefined);
    // Whoever had moved eating elsewhere still gets F for collecting.
    const moved = GameSettings.normalize({ bindings: Object.assign({}, old, { eat: "KeyJ" }) }).bindings;
    assert.equal(moved.collect, "KeyF");
});
