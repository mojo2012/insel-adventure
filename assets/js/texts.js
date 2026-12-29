/**
 * Insel Adventure - the language of the game and its texts.
 *
 * All words the player sees are in lang/, one file per language with the same keys.
 * Which one: the settings, else the language of the browser, else English;
 * ?lang=de|en wins for one visit. Only that file is loaded (index.html), so a change
 * needs a fresh page. A new language is a file in lang/ and a line in NAMES.
 *
 * In the code: phrase("prompt.fell", { name: "Oak", blows: 3 }). {name} is filled in,
 * {blows|blow|blows} is the first word for exactly one and the second for more.
 * In index.html: data-text="page.help" for the content of an element, data-text-title,
 * -placeholder and -label (aria-label) for its attributes; [E|interact] is a key cap that
 * follows the key binding, [Esc] one that does not.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const KEY = "insel-adventure-settings-v1";   // the object of settings.js
    const NAMES = { de: "Deutsch", en: "English" };

    /** Language to use: address, settings, browser (its list, best first), English. */
    function choose(search, setting, wanted) {
        const asked = /[?&]lang=(\w+)/.exec(search || "");
        if (asked && NAMES[asked[1]]) {
            return asked[1];
        }
        if (NAMES[setting]) {
            return setting;
        }
        const own = (wanted || []).map(function (tag) {
            return String(tag).slice(0, 2).toLowerCase();
        }).find(function (code) {
            return NAMES[code];
        });
        return own || "en";
    }
    function fromBrowser() {
        let setting = null;
        /** @type {any} */
        const browser = global.navigator || {};
        try {
            setting = JSON.parse(global.localStorage.getItem(KEY) || "{}").language;
        } catch (e) { /* nothing remembered */ }
        return choose(global.location.search, setting, browser.languages && browser.languages.length ? browser.languages : [browser.language]);
    }

    const language = global.document ? fromBrowser() : "de";   // tests read the German texts
    const found = {};
    let things = null;

    function words() {
        if (!(InselAdventure.Languages && InselAdventure.Languages[language]) && typeof require === "function") {
            require("./lang/" + language + ".js");
        }
        return InselAdventure.Languages[language];
    }

    /** "{count} Fackeln fertig!" with { count: 2 }: the text with everything in braces filled in. */
    function fillText(text, values) {
        return text.replace(/\{(\w+)(?:\|([^{}|]*)\|([^{}|]*))?\}/g, function (all, name, one, many, at) {
            const value = values && values[name];
            if (value == null) {
                return all;
            }
            if (one !== undefined) {
                return Number(value) === 1 ? one : many;
            }
            return STARTS.test(text.slice(0, at).replace(/<[^>]*>/g, "")) ? value : inside(value);
        });
    }
    const STARTS = /(^|[.!?:—·–]\s*)$/;   // here a sentence or a heading begins
    /* English writes "Stone" on a button and "2 stones" in a sentence, German has a
       capital everywhere: names of things are made small inside a sentence. */
    function inside(value) {
        if (typeof value !== "string" || !words().smallNames) {
            return value;
        }
        if (!things) {
            things = {};
            ["items", "tools", "recipes", "buildings", "wilds"].forEach(function (group) {
                Object.keys(words()[group] || {}).forEach(function (id) {
                    const thing = words()[group][id];
                    [thing.label, thing.plural, thing.name].forEach(function (name) {
                        if (name) {
                            things[name.toLowerCase()] = true;
                        }
                    });
                });
            });
            const { core, treePlanting } = words().ui;
            Object.values(core && core.planted || {}).map(function (/** @type {any} */ one) {
                return one.tree;
            }).concat(Object.values(treePlanting || {}))
                .forEach(function (name) {
                    things[name.toLowerCase()] = true;
                });
        }
        const small = value.toLowerCase();   // "young oak" is known by its "oak"
        return things[small] || things[small.slice(small.indexOf(" ") + 1)] ? value.charAt(0).toLowerCase() + value.slice(1) : value;
    }
    /** "2 Äste, 1 Seil und 1 Stein"; type "disjunction": with "oder". */
    function listed(parts, type) {
        return new Intl.ListFormat(words().locale, { type: type || "conjunction" }).format(parts);
    }
    /* Texts that go together, each a whole one; what is empty or false is left out. */
    function sentences() {
        return Array.from(arguments).filter(Boolean).join(" ");
    }
    function hints() {
        return Array.from(arguments).filter(Boolean).join(" · ");
    }
    function capital(text) {
        return text.charAt(0).toUpperCase() + text.slice(1);
    }
    /** The text under a key like "prompt.fell"; an unknown key comes back as it is. */
    function phrase(key, values) {
        if (found[key] === undefined) {
            const text = key.split(".").reduce(function (node, part) {
                return node && node[part];
            }, words().ui);
            found[key] = typeof text === "string" ? text : key;
        }
        return values ? fillText(found[key], values) : found[key];
    }
    /** A number as text, with the decimal sign of the language. */
    function decimal(value, digits) {
        return (digits == null ? String(value) : value.toFixed(digits)).replace(".", words().decimal);
    }

    /** Puts the texts into the page; index.html itself has none. */
    function fillPage(document) {
        document.documentElement.lang = language;
        document.querySelectorAll("[data-text]").forEach(function (element) {
            element.innerHTML = phrase(element.getAttribute("data-text")).replace(/\[([^\]|]+)(?:\|(\w+))?\]/g, function (_all, label, binding) {
                return '<span class="key"' + (binding ? ' data-bind="' + binding + '"' : "") + ">" + label + "</span>";
            });
        });
        [["title", "title"], ["placeholder", "placeholder"], ["label", "aria-label"]].forEach(function (pair) {
            document.querySelectorAll("[data-text-" + pair[0] + "]").forEach(function (element) {
                element.setAttribute(pair[1], phrase(element.getAttribute("data-text-" + pair[0])));
            });
        });
    }

    InselAdventure.phrase = phrase;
    InselAdventure.fillText = fillText;
    InselAdventure.decimal = decimal;
    InselAdventure.inside = inside;
    InselAdventure.capital = capital;
    InselAdventure.listed = listed;
    InselAdventure.sentences = sentences;
    InselAdventure.hints = hints;
    InselAdventure.Texts = {
        NAMES: NAMES, language: language, choose: choose, fillPage: fillPage, phrase: phrase,
        get words() {
            return words();
        }
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Texts;
    }
})(typeof window !== "undefined" ? window : globalThis);
