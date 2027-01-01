"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
/** @type {any} */
const LoadGuard = require(path.join(__dirname, "..", "assets", "js", "load-guard.js"));

const BUILD = 7;
/** A browser that remembers notes, and the events of its page. */
function visit(/** @type {Map<string, string>} */ notes, build = BUILD) {
    /** @type {Record<string, () => void>} */
    const on = {};
    const page = { hidden: false, addEventListener: (/** @type {string} */ name, /** @type {() => void} */ done) => {
        on[name] = done;
    } };
    Object.assign(globalThis, { addEventListener: page.addEventListener, document: page });
    const storage = { getItem: (/** @type {string} */ key) => notes.get(key) ?? null, setItem: (/** @type {string} */ key, /** @type {string} */ value) => void notes.set(key, value) };
    const guard = new LoadGuard({ localStorage: storage }, build);
    guard.watch(/** @type {any} */ (page));
    return { guard, page, send: (/** @type {string} */ name) => (on[name] || assert.fail(name))() };
}

test("after the browser ended the game while loading it starts light, until there is a new build", () => {
    const notes = new Map();
    assert.equal(visit(notes).guard.light, false);
    visit(notes).guard.reached(46);
    /* Gone without a word. */
    const second = visit(notes);
    assert.equal(second.guard.endedAt, 46);
    assert.equal(second.guard.light && second.guard.ended, true);
    second.send("pagehide");
    const third = visit(notes);
    assert.equal(third.guard.light, true, "what went wrong once stays light");
    assert.equal(third.guard.ended, false);
    assert.equal(visit(notes, BUILD + 1).guard.light, false);
});

test("whoever closes the page or looks at another one did not lose the game", () => {
    const notes = new Map(), first = visit(notes);
    first.send("pagehide");
    assert.equal(visit(notes).guard.light, false);
    const away = visit(new Map(notes));
    away.page.hidden = true;
    away.send("visibilitychange");
    assert.equal(JSON.parse(String(away.guard.page.localStorage.getItem(LoadGuard.KEY))).loading, false);
});

test("once it has gone well for a while nothing is noted any more", (/** @type {any} */ t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const notes = new Map(), { guard, send } = visit(notes);
    guard.doneAfter(20);
    assert.equal(JSON.parse(notes.get(LoadGuard.KEY)).loading, true);
    t.mock.timers.tick(20000);
    assert.equal(JSON.parse(notes.get(LoadGuard.KEY)).loading, false);
    send("visibilitychange");
    assert.equal(visit(notes).guard.light, false);
});

test("without storage the game loads as always", () => {
    const broken = { getItem() {
        throw new Error("private");
    }, setItem() {
        throw new Error("private");
    } };
    const guard = new LoadGuard({ localStorage: broken }, BUILD);
    guard.write(true);
    assert.equal(guard.light, false);
});
