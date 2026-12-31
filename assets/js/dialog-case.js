/**
 * Insel Adventure - the one leather dialog: inventory, building, logbook, map, settings, help and an open
 * cabinet are its pages. Every page is a dialog of dialog-desk.js in the same place; here are the round
 * buttons at the edge, the keys and the shoulders of the gamepad that change between them.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /** The page so many steps on, round in a circle; from outside the list it begins at its end or start.
     * @param {string[]} pages @param {string} now @param {number} step */
    function pageAfter(pages, now, step) {
        const at = pages.indexOf(now);
        return /** @type {string} */ (pages[at < 0 ? (step > 0 ? 0 : pages.length - 1) : (at + step + pages.length) % pages.length]);
    }

    /** @param {{ S: any, initAudio: () => void, boundCode: (action: string) => string, open: Record<string, () => void> }} game open: opens a page by its name */
    function create(game) {
        const phrase = InselAdventure.phrase, PAGES = InselAdventure.GameData.display.pages;
        /** @type {Record<string, string>} */
        const TITLES = {
            storage: phrase("page.cabinet"), inventory: phrase("page.inventory2"), build: phrase("page.buildCraft2"), logbook: phrase("page.logbook2"),
            map: phrase("page.map"), settings: phrase("page.settings"), help: phrase("page.helpControls2")
        };
        /** An open cabinet or chest has its own name. @param {any} page */
        function title(page) {
            const own = page.visit && document.getElementById(page.dialog + "Title");
            return own && own.textContent || TITLES[page.dialog];
        }
        const rail = /** @type {HTMLElement} */ (document.getElementById("caseTabs"));
        let now = "";
        const playing = () => !!game.S && game.S.mode === "playing";
        const there = (/** @type {any} */ page) => page.visit ? page.dialog === now : playing() || !page.inGame;
        const buttons = PAGES.map(function (/** @type {any} */ page) {
            const el = document.createElement("button");
            el.type = "button"; el.className = "caseTab"; el.innerHTML = InselAdventure.LeatherIcons[page.icon];
            el.setAttribute("role", "tab");
            el.addEventListener("click", function () {
                game.initAudio(); show(page.dialog);
            });
            rail.appendChild(el);
            return { page, el };
        });

        /** @param {string} dialog */
        function show(dialog) {
            if (dialog !== now && game.open[dialog]) {
                game.open[dialog]();
            }
        }
        /** Which dialog is open now ("" or nothing for none): the buttons are there with every page. @param {string} [dialog] */
        function refresh(dialog = "") {
            now = PAGES.some((/** @type {any} */ page) => page.dialog === dialog) ? dialog : "";
            document.body.classList.toggle("caseOpen", !!now);
            buttons.forEach(function (/** @type {{ page: any, el: HTMLElement }} */ button) {
                const { page, el } = button, key = page.key ? InselAdventure.GameSettings.label(game.boundCode(page.key)) : "";
                el.hidden = !there(page);
                el.classList.toggle("active", page.dialog === now);
                el.setAttribute("aria-selected", page.dialog === now ? "true" : "false");
                el.setAttribute("aria-label", title(page));
                el.title = title(page) + (key ? " (" + key + ")" : "");
            });
        }
        /** Turns so many pages on or back; true if the dialog is open. @param {number} step */
        function turn(step) {
            if (!now) {
                return false;
            }
            show(pageAfter(PAGES.filter(there).map((/** @type {any} */ page) => page.dialog), now, step));
            return true;
        }
        /** A key while the dialog is open: true if it belongs to another page, which opens. @param {string} code */
        function key(code) {
            const page = now && playing() && PAGES.find((/** @type {any} */ one) => one.key && one.dialog !== now && game.boundCode(one.key) === code);
            if (!page) {
                return false;
            }
            show(page.dialog);
            return true;
        }
        return { refresh, turn, key };
    }

    InselAdventure.DialogCase = { create: create, pageAfter: pageAfter };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.DialogCase;
    }
})(typeof window !== "undefined" ? window : globalThis);
