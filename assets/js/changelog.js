/**
 * Insel Adventure - news ("Neuigkeiten") on the start screen.
 *
 * The start screen stays slim: the news hide behind a collapsible button
 * and only open as a scrollable list when the player asks for them.
 * The entries are in data/news.js. Loaded early, so the button works even
 * if the game itself fails to start.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.news)) {
        require("./data/news.js");
    }
    const ENTRIES = InselAdventure.GameData.news;

    /* The tags in English; "Build 127" and the like stay. */
    const TAGS = {
        Anzeige: "Display", Aussehen: "Look", Behoben: "Fixed", Einstellungen: "Settings", Insel: "Island", Jagd: "Hunting", Kamera: "Camera",
        Karte: "Map", Klettern: "Climbing", Landschaft: "Landscape", Leistung: "Performance", Neu: "New", Spiel: "Game", Spielstand: "Saves",
        Start: "Start", Steuerung: "Controls", Testen: "Testing", Verbessert: "Improved", Welt: "World"
    };

    /** Flip the panel; returns whether it is open now. */
    function toggle(button, panel, chevron) {
        panel.hidden = !panel.hidden;
        button.setAttribute("aria-expanded", panel.hidden ? "false" : "true");
        if (chevron) {
            chevron.textContent = panel.hidden ? "▸" : "▾";
        }
        return !panel.hidden;
    }

    /** The words of an entry in the language of the game; German where nobody translated it. */
    function wordsOf(entry, language) {
        const words = language !== "de" && entry[language] || entry;
        return { tag: language !== "de" && TAGS[entry.tag] || entry.tag, title: words.title, text: words.text };
    }

    function render(document, list) {
        ENTRIES.map(function (entry) {
            return wordsOf(entry, InselAdventure.Texts ? InselAdventure.Texts.language : "de");
        }).forEach(function (entry) {
            const item = document.createElement("li");
            const tag = document.createElement("span");
            tag.className = "newsTag";
            tag.textContent = entry.tag;
            const title = document.createElement("b");
            title.className = "newsTitle";
            title.textContent = entry.title;
            const text = document.createElement("span");
            text.className = "newsText";
            text.textContent = entry.text;
            item.appendChild(tag);
            item.appendChild(title);
            item.appendChild(text);
            list.appendChild(item);
        });
    }

    function start(document) {
        const button = document.getElementById("btnNews");
        const panel = document.getElementById("newsPanel");
        const list = document.getElementById("newsList");
        if (!button || !panel || !list) {
            return;
        }
        render(document, list);
        button.addEventListener("click", function () {
            toggle(button, panel, document.getElementById("newsChevron"));
            if (!panel.hidden && button.scrollIntoView) {
                button.scrollIntoView({ block: "start", behavior: "smooth" });
            }
        });
    }

    InselAdventure.Changelog = { ENTRIES: ENTRIES, TAGS: TAGS, wordsOf: wordsOf, toggle: toggle, render: render };
    if (global.document) {
        start(global.document);
    }
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Changelog;
    }
})(typeof window !== "undefined" ? window : globalThis);
