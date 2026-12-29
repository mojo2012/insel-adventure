"use strict";
/* Both language files hold the same texts, the code uses all of them and none that is missing. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Texts = require("../assets/js/texts.js");
const { ENTRIES, TAGS, wordsOf } = require("../assets/js/changelog.js");
require("../assets/js/lang/de.js");
require("../assets/js/lang/en.js");
const { Languages, fillText, phrase } = globalThis.InselAdventure;
const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

function flat(node, prefix = "", into = {}) {
    for (const [key, value] of Object.entries(node)) {
        if (value && typeof value === "object") {
            flat(value, prefix + key + ".", into);
        } else {
            into[prefix + key] = value;
        }
    }
    return into;
}
const de = flat(Languages.de), en = flat(Languages.en);

test("both languages have the same texts with the same placeholders and markup", () => {
    assert.deepEqual(Object.keys(en).sort(), Object.keys(de).sort());
    const parts = (text) => [
        [...new Set([...String(text).matchAll(/\{(\w+)[|}]/g)].map((m) => m[1]))].sort(),
        [...String(text).matchAll(/<\/?(\w+)/g)].map((m) => m[1]).sort(),
        [...String(text).matchAll(/\[[^\]|]*\|(\w+)\]/g)].map((m) => m[1]).sort()
    ];
    for (const key of Object.keys(de)) {
        assert.deepEqual(parts(en[key]), parts(de[key]), key + ": " + en[key]);
    }
});

test("no German is left in the English texts", () => {
    for (const [key, text] of Object.entries(en)) {
        assert.doesNotMatch(String(text), /[äöüßÄÖÜ„]|\b(und|nicht|der|dein|ist|mit)\b/, key);
    }
});

test("every text the game asks for exists, and every text is asked for", () => {
    const files = fs.readdirSync(path.join(root, "assets/js")).filter((f) => f.endsWith(".js") && f !== "texts.js");
    const source = files.map((f) => read("assets/js/" + f)).join("\n");
    const asked = new Set([...source.matchAll(/\bphrase\("([\w.]+)"\s*[,)]/g)].map((m) => m[1]));
    for (const m of read("index.html").matchAll(/data-text(?:-\w+)?="([^"]+)"/g)) {
        asked.add(m[1]);
    }
    // Names of the kinds of weather.
    for (const m of read("assets/js/data/weather.js").matchAll(/label: "([^"]+)"/g)) {
        asked.add(m[1]);
    }
    // Names of the kinds of soft ground.
    for (const m of read("assets/js/data/soft-ground.js").matchAll(/name: "([^"]+)"/g)) {
        asked.add(m[1]);
    }
    // Signs in the scene files.
    for (const m of read("assets/scenes/scenes.js").matchAll(/"sign":"([^"]+)"/g)) {
        asked.add(m[1]);
    }
    for (const key of asked) {
        assert.equal(typeof de["ui." + key], "string", key);
    }
    // phrase("sights.names." + id): the whole group is in use.
    const groups = [...source.matchAll(/\bphrase\("([\w.]+)" \+/g)].map((m) => m[1]);
    const unused = Object.keys(Languages.de.ui).flatMap((section) => Object.keys(flat(Languages.de.ui[section], section + ".")))
        .filter((key) => !asked.has(key) && !groups.some((group) => key.startsWith(group)));
    assert.deepEqual(unused, []);
});

/* Words of the German texts that the English ones never use. */
const wordsIn = (texts) => new Set(Object.values(texts).join(" ").toLowerCase().match(/[a-zäöüß]{3,}/g));
const english = wordsIn(en), german = new Set([...wordsIn(de)].filter((word) => !english.has(word)));
["false", "dir", "lang", "matte", "null"].forEach((word) => german.delete(word));

test("no text is written into the code or the page", () => {
    const files = fs.readdirSync(path.join(root, "assets/js")).filter((f) => f.endsWith(".js") && !/^(three|peerjs|changelog)/.test(f));
    for (const file of files) {
        const code = read("assets/js/" + file).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$|\s\/\/ .*$/gm, "");
        for (const m of code.matchAll(/"((?:[^"\\\n]|\\.)*)"/g)) {
            if (ALLOWED[file] && ALLOWED[file].test(m[1])) {
                continue;
            }
            assert.doesNotMatch(m[1], /[äöüßÄÖÜ„]/, file + ": " + m[1]);
            if (/[;{}#]|\/\*/.test(m[1])) {
                continue;
            } // shader code
            const word = (m[1].toLowerCase().match(/[a-zäöüß]{3,}/g) || []).find((part) => german.has(part));
            assert.equal(word, undefined, file + ": " + m[1]);
        }
    }
    const page = read("index.html").replace(/<!--[\s\S]*?-->|<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, "");
    assert.doesNotMatch(page, /[äöüßÄÖÜ„]/);
});
/* Not shown to anybody: names that shape the rivers, keys of old saves, letters of a pattern. */
const ALLOWED = { "core.js": /^(ß|groß)$/, "terrain-model.js": /bach|fluss|strom|arm|quell|rinn/i, "logbook-panel.js": /^(der|die|das|ein|eine) / };

test("the language: address, then settings, then browser, then English", () => {
    assert.equal(Texts.choose("?lang=en", "de", ["de-AT"]), "en");
    assert.equal(Texts.choose("", "de", ["en-US"]), "de");
    assert.equal(Texts.choose("", null, ["de-AT", "en"]), "de");
    assert.equal(Texts.choose("", undefined, ["fr-FR", "de"]), "de");
    assert.equal(Texts.choose("?lang=xx", "xx", ["fr-FR"]), "en");
    assert.equal(Texts.choose("", null, [undefined]), "en");
});

test("the chosen language is kept with the settings", () => {
    const { GameSettings } = require("../assets/js/settings.js").GameSettings ? require("../assets/js/settings.js") : globalThis.InselAdventure;
    assert.equal(GameSettings.normalize({ language: "en" }).language, "en");
    assert.equal(GameSettings.normalize({ language: "klingon" }).language, null);
    assert.equal(GameSettings.normalize({}).language, null);
});

test("texts are filled in, with a word for one and one for many", () => {
    assert.equal(fillText("{n} {n|blow|blows}", { n: 1 }), "1 blow");
    assert.equal(fillText("{n} {n|blow|blows}", { n: 3 }), "3 blows");
    assert.equal(fillText("{a} {b}", { a: 0 }), "0 {b}");
    assert.equal(phrase("no.such.key"), "no.such.key");
});

test("the news are there in English too", () => {
    for (const entry of ENTRIES) {
        const words = wordsOf(entry, "en");
        assert.ok(entry.en && words.title && words.text, entry.title);
        assert.doesNotMatch(words.title + words.text, /[äöüßÄÖÜ„]/, entry.title);
        assert.ok(TAGS[entry.tag] || /^Build \d+$/.test(entry.tag), "tag " + entry.tag);
        assert.equal(wordsOf(entry, "de").text, entry.text);
    }
});
