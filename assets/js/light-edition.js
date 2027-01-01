/**
 * Insel Adventure - the light edition of the game, for phones.
 *
 * A phone ends a page that takes too much memory. So phones load simpler models
 * (models-light.js, scenes-light.js, written by tools/models/pack.js), smaller pictures and have
 * the walls of caves only close by (data/memory.js). Whoever picks a better graphics quality there gets
 * the whole game, until the phone has once ended it (load-guard.js). ?light=1 and ?light=0 win for
 * one visit. Decided before the models are loaded.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const MEMORY = InselAdventure.GameData.memory;
    const SIMPLE = ["auto", "low"];   // qualities that do not ask for more

    /**
     * @param {{ search: string, phone: boolean, ended: boolean, quality: string }} now ended: the browser has ended the game before
     * @returns {boolean}
     */
    function decide({ search, phone, ended, quality }) {
        const asked = /[?&]light=([01])\b/.exec(search);
        return asked ? asked[1] === "1" : ended || phone && SIMPLE.includes(quality);
    }

    /**
     * The entries of a packed file, one after the other, while it still arrives: [name, packed]. It has
     * one entry in every line, so never more than one is in memory. @param {string} url
     */
    async function* entries(url) {
        const answer = await global.fetch(url);
        if (!answer.ok || !answer.body) {
            throw new Error(url + ": " + answer.status);
        }
        const reader = answer.body.getReader(), text = new TextDecoder();
        /** @type {string[]} */
        let begun = [];
        for (;;) {
            const { done, value } = await reader.read(), lines = (done ? text.decode() + "\n" : text.decode(value, { stream: true })).split("\n");
            for (let i = 0; i < lines.length - 1; i++) {
                const line = begun.join("") + lines[i];
                begun = [];
                const entry = /^ {2}("[^"]+"): /.exec(line);
                if (entry) {
                    yield [JSON.parse(String(entry[1])), JSON.parse(line.slice(entry[0].length).replace(/,$/, ""))];
                }
            }
            begun.push(String(lines[lines.length - 1]));
            if (done) {
                return;
            }
        }
    }

    const page = !!global.document, builds = global.InselBuilds || [];
    const phone = page && Math.min(global.screen.width, global.screen.height) < MEMORY.phone;
    const guard = page ? new InselAdventure.LoadGuard(global, builds.reduce((/** @type {number} */ most, /** @type {{ number: number }} */ build) => Math.max(most, build.number), 0)) : null;
    const active = page && decide({ search: global.location.search, phone, ended: guard.light, quality: InselAdventure.GameSettings.load().quality });
    /** A page opened from disk may not fetch files, it takes them as scripts. */
    const streams = active && /^http/.test(global.location.protocol);
    const PHOTOS = active ? "assets/js/photo-textures-light.js" : "assets/js/photo-textures.js";
    const FILES = { models: active ? "assets/models/models-light.js" : "assets/models/models.js", scenes: active ? "assets/scenes/scenes-light.js" : "assets/scenes/scenes.js" };

    InselAdventure.LightEdition = {
        decide, entries, active, phone, guard,
        /** How much memory for what, see data/memory.js. low: for the simplest quality */
        amounts: (/** @type {boolean} */ low) => active ? MEMORY.light : phone || low ? MEMORY.phones : MEMORY.full,
        /** The script tags of the models and scenes, for document.write. */
        tags: () => streams ? "" : Object.values(FILES).map((file) => '<script src="' + file + `"></${"script"}>`).join(""),
        photoTag: () => `<script src="${PHOTOS}"></${"script"}>`,
        /** All entries of a file, arriving, or null if it was loaded as a script. @param {"models" | "scenes"} which */
        arriving: (which) => streams ? entries(FILES[which]) : null
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.LightEdition;
    }
})(typeof window !== "undefined" ? window : globalThis);
