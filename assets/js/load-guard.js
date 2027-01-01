/**
 * Insel Adventure - notices when the browser ended the game while it was loading.
 *
 * A phone ends a page that takes too much memory, without an error and without a word.
 * So it is written down that the game is loading; if that still stands there at the next
 * start, and nobody closed the page, the game starts light: simple graphics and small
 * pictures (data/display.js, memory). That holds until there is a new build.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    const KEY = "insel-adventure-loading", SECOND = 1000;

    /** @typedef {{ build: number, loading: boolean, light: boolean }} Note */

    /** What to make of the note of the last visit. @param {any} note @param {number} build @returns {{ light: boolean, ended: boolean }} */
    function judge(note, build) {
        if (!note || note.build !== build) {
            return { light: false, ended: false };
        }
        return { light: note.light === true || note.loading === true, ended: note.loading === true };
    }

    class LoadGuard {
        /** @param {Pick<Storage, "getItem" | "setItem">} storage @param {number} build */
        constructor(storage, build) {
            this.storage = storage;
            this.build = build;
            this.over = false;
            let note = null;
            try {
                note = JSON.parse(storage.getItem(KEY) || "null");
            } catch (e) { /* nothing remembered */ }
            const { light, ended } = judge(note, build);
            /** Load with little memory? */
            this.light = light;
            /** Did the browser end the last visit? */
            this.ended = ended;
        }
        /** @param {boolean} loading */
        write(loading) {
            /** @type {Note} */
            const note = { build: this.build, loading, light: this.light };
            try {
                this.storage.setItem(KEY, JSON.stringify(note));
            } catch (e) { /* then it is not noticed */ }
        }
        /** From here to done() the page must not vanish. @param {Document} document */
        watch(document) {
            this.write(true);
            /* Whoever closes the page or looks at another one ends it themselves. */
            global.addEventListener("pagehide", () => this.write(false));
            document.addEventListener("visibilitychange", () => this.write(!this.over && !document.hidden));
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
