/**
 * Insel Adventure - notices when the browser ended the game while it was loading.
 *
 * A phone ends a page that takes too much memory, without an error and without a word.
 * So it is written down that the game is loading; if that still stands there at the next
 * start, and nobody closed the page, the game starts light: the light
 * edition (light-edition.js). That holds until there is a new build.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    const KEY = "insel-adventure-loading", SECOND = 1000;

    /** @typedef {{ build: number, loading: boolean, light: boolean, at?: number }} Note at: percent loaded */

    /** What to make of the note of the last visit. @param {any} note @param {number} build @returns {{ light: boolean, ended: boolean }} */
    function judge(note, build) {
        if (!note || note.build !== build) {
            return { light: false, ended: false };
        }
        return { light: note.light === true || note.loading === true, ended: note.loading === true };
    }

    class LoadGuard {
        /** @param {{ localStorage: Pick<Storage, "getItem" | "setItem"> }} page whoever forbids storage throws already at this name @param {number} build */
        constructor(page, build) {
            this.page = page;
            this.build = build;
            this.over = false;
            let note = null;
            try {
                note = JSON.parse(page.localStorage.getItem(KEY) || "null");
            } catch (e) { /* nothing remembered */ }
            const { light, ended } = judge(note, build);
            /** Load with little memory? */
            this.light = light;
            /** Did the browser end the last visit? */
            this.ended = ended;
            /** How far the last visit had come, percent. */
            this.endedAt = ended && Number(note.at) || 0;
            this.at = 0;
        }
        /** @param {boolean} loading */
        write(loading) {
            /** @type {Note} */
            const note = { build: this.build, loading, light: this.light, at: this.at };
            try {
                this.page.localStorage.setItem(KEY, JSON.stringify(note));
            } catch (e) { /* then it is not noticed */ }
        }
        /** From here to done() the page must not vanish. @param {Document} document */
        watch(document) {
            this.write(true);
            /* Whoever closes the page or looks at another one ends it themselves. */
            global.addEventListener("pagehide", () => this.write(false));
            document.addEventListener("visibilitychange", () => this.write(!this.over && !document.hidden));
        }
        /** The game has come so far with loading. @param {number} percent */
        reached(percent) {
            this.at = Math.round(percent);
            this.write(!global.document.hidden);
        }
        /** Loaded; the first pictures are the heaviest, so a while longer. @param {number} seconds */
        doneAfter(seconds) {
            global.setTimeout(() => {
                this.over = true;
                this.write(false);
            }, seconds * SECOND);
        }
    }

    InselAdventure.LoadGuard = Object.assign(LoadGuard, { judge, KEY });
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.LoadGuard;
    }
})(typeof window !== "undefined" ? window : globalThis);
