"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ENTRIES, toggle } = require("../assets/js/changelog.js");
const html = require("./page-source.js").html;
const menu = html.slice(html.indexOf('id="menuOverlay"'), html.indexOf('id="helpOverlay"'));

test("the news hide behind a collapsible button, closed by default", () => {
    assert.match(menu, /<button[^>]*id="btnNews"[^>]*aria-expanded="false"[^>]*aria-controls="newsPanel"[^>]*><span>Neuigkeiten/);
    assert.match(menu, /<div id="newsPanel"[^>]*hidden>/);
    assert.ok(menu.includes('id="newsList"'));
    // The long notices live inside the panel, not loose on the start screen.
    const panel = menu.slice(menu.indexOf('id="newsPanel"'));
    assert.ok(panel.includes('id="saveHint"'));
    assert.ok(panel.includes('id="newsList"'));
    assert.doesNotMatch(menu.slice(0, menu.indexOf('id="newsPanel"')), /automatisch gespeichert/);
    assert.ok(html.includes('<script src="assets/js/changelog.js"></script>'));
});

test("the open list scrolls with the page of the start screen", () => {
    const css = fs.readFileSync(path.join(__dirname, "../assets/css/fieldbook.css"), "utf8");
    assert.match(css, /\.cardBody \{[^}]*overflow-y: auto/);
    assert.match(css, /#newsPanel\[hidden\]/);
    assert.match(html, /class="cardBody">(?:(?!class="cardBody")[\s\S])*id="newsPanel"/);
});

test("only the discarded-save line stays outside, short and conditional", () => {
    assert.match(menu, /<p id="saveNews" hidden><\/p>/);
    const app = require("./app-source.js").appSource;
    assert.match(app, /saveRepository\.discarded\s*\? "Alter Spielstand passt nicht mehr zur Insel – du beginnst neu\. Mehr unter „Neuigkeiten“\."/);
    assert.ok(app.includes('$("saveNews").hidden = !news;'));
});

test("entries are complete summaries, newest first, old-save note included", () => {
    assert.ok(ENTRIES.length >= 5);
    for (const entry of ENTRIES) {
        assert.ok(entry.tag && entry.title && entry.text, JSON.stringify(entry));
    }
    const all = ENTRIES.map((e) => e.title + " " + e.text).join("\n");
    assert.match(all, /normale Insel, für alle gleich/);
    assert.match(all, /von anderen Größen passen nicht mehr, darum beginnst du dort neu/);
    assert.doesNotMatch(all, /größte Insel/);
});

test("toggling flips panel, aria state and chevron", () => {
    const attrs = {};
    const button = { setAttribute: (k, v) => {
        attrs[k] = v;
    } };
    const panel = { hidden: true };
    const chevron = { textContent: "▸" };
    assert.equal(toggle(button, panel, chevron), true);
    assert.equal(panel.hidden, false);
    assert.equal(attrs["aria-expanded"], "true");
    assert.equal(chevron.textContent, "▾");
    assert.equal(toggle(button, panel, chevron), false);
    assert.equal(panel.hidden, true);
    assert.equal(attrs["aria-expanded"], "false");
    assert.equal(chevron.textContent, "▸");
});
