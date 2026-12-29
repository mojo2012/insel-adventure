/**
 * Save-game persistence.
 *
 * The save game is stored in the browser's localStorage under the key
 * "insel-adventure-save-v1". Player settings (graphics, key bindings) live under
 * their own key in settings.js/game-app.js, so a restart keeps them.
 * Storage is injectable to keep this
 * class testable outside a browser.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    class SaveGameRepository {
        constructor(storage) {
            this.key = SaveGameRepository.KEY;
            this.version = SaveGameRepository.VERSION;
            /** True when load() threw away a game from an island that is gone. */
            this.discarded = false;
            /** Why load() found a game it could not read: "newer", "broken" or null. */
            this.unreadable = null;
            this.storage = storage || SaveGameRepository.defaultStorage();
        }

        static defaultStorage() {
            try {
                return global.localStorage || null;
            } catch (error) {
                return null;
            }
        }

        /** Read and minimally validate a save. Returns null when absent/corrupt. */
        load() {
            if (!this.storage) {
                return null;
            }
            this.unreadable = null;
            try {
                const raw = this.storage.getItem(this.key);
                if (!raw) {
                    return null;
                }
                const data = SaveGameRepository.parse(raw);
                if (!data || !(data.v >= 1 && data.v <= this.version)) {
                    this.unreadable = data && data.v > this.version ? "newer" : "broken";
                    this.setAside(this.unreadable);
                    return null;
                }
                if (!SaveGameRepository.fits(data)) {
                    this.discarded = true;
                    this.clear();
                    return null;
                }
                if (!isFinite(data.px) || !isFinite(data.pz) ||
            Math.abs(data.px) > 6500 || Math.abs(data.pz) > 6500) {
                    this.unreadable = "broken";
                    this.setAside("broken");
                    return null;
                }
                return data;
            } catch (error) {
                return null;
            }
        }

        static parse(raw) {
            try {
                return JSON.parse(raw);
            } catch (error) {
                return null;
            }
        }

        /* A game that cannot be loaded is never lost: a copy goes into a second
           entry of the storage before the next save writes over it. */

        /** [{ reason, build, raw }], the oldest first. */
        keptGames() {
            const list = this.storage ? SaveGameRepository.parse(this.storage.getItem(SaveGameRepository.KEPT_KEY)) : null;
            return (Array.isArray(list) ? list : []).filter(function (e) {
                return e && typeof e.raw === "string";
            });
        }

        /** Keep a copy of the stored game. build: number of the running build. */
        setAside(reason, build) {
            if (!this.storage) {
                return false;
            }
            try {
                const raw = this.storage.getItem(this.key);
                if (!raw) {
                    return false;
                }
                const list = this.keptGames().filter(function (e) {
                    return e.raw !== raw;
                });
                list.push({ reason: reason, build: build || 0, raw: raw });
                this.storage.setItem(SaveGameRepository.KEPT_KEY, JSON.stringify(list.slice(-SaveGameRepository.KEPT)));
                return true;
            } catch (error) {
                return false;
            }
        }

        /** The latest kept game this build can load, or null. */
        keptGame(build) {
            const version = this.version, current = this.storage && this.storage.getItem(this.key);
            return this.keptGames().filter(function (e) {
                const data = SaveGameRepository.parse(e.raw);
                /* What failed to load in this very build would fail again. */
                return e.raw !== current && data && data.v >= 1 && data.v <= version && isFinite(data.px) && isFinite(data.pz) &&
          SaveGameRepository.fits(data) && (e.reason !== "failed" || build > e.build);
            }).pop() || null;
        }

        /** Make the kept game the stored one; the game stored now is kept instead. */
        bringBack(build) {
            const kept = this.keptGame(build);
            if (!kept) {
                return false;
            }
            if (this.storage.getItem(this.key) && !this.setAside("swapped", build)) {
                return false;
            }
            try {
                this.storage.setItem(this.key, kept.raw);
                this.storage.setItem(SaveGameRepository.KEPT_KEY, JSON.stringify(
                    this.keptGames().filter(function (e) {
                        return e.raw !== kept.raw;
                    })));
                return true;
            } catch (error) {
                return false;
            }
        }

        /** Was this game played on the island there is today? The oldest games name no size: they were on the normal one. */
        static fits(data) {
            const Config = InselAdventure.GameConfig;
            return Config.normalizeIslandSize(data.islandSize) === Config.ISLAND;
        }

        save(data) {
            if (!this.storage) {
                return false;
            }
            try {
                this.storage.setItem(this.key, JSON.stringify(data));
                return true;
            } catch (error) {
                return false;
            }
        }

        clear() {
            if (!this.storage) {
                return false;
            }
            try {
                this.storage.removeItem(this.key);
                return true;
            } catch (error) {
                return false;
            }
        }
    }

    SaveGameRepository.KEY = "insel-adventure-save-v1";
    SaveGameRepository.KEPT_KEY = "insel-adventure-save-kept";
    SaveGameRepository.KEPT = 3;
    // Version 3 adds islandSize and streamed-forest felling state. Versions 1
    // and 2 migrate to the normal island size; their position, inventory,
    // buildings and progress are kept.
    // Version 4 came with the eroded terrain: trees, stones and other things
    // stand elsewhere, so what older saves note about single trees, boulders
    // and gathered things is dropped; everything else is kept.
    // Version 5 was written by two world changes at once - the new island
    // outline with peninsulas and bays, and coastal-only palms with ancient
    // giant trees - so version 6 is the merged world. Version 7 bends the
    // rivers into meanders and adds tributaries, which moves channels,
    // banks and everything placed by river distance. Saves from version 6
    // (and older) keep position, inventory (including collected coconuts),
    // vitals, tools, buildings and progress; only the state of single
    // trees, boulders and gathered things starts fresh, because those
    // stand elsewhere along the new river courses.
    // Version 8 adds the great cliff and the sites of the old places, which
    // clears trees and stones there; it also keeps finds and torch.
    // Version 9 gives the rivers real banks and depth, which moves what grows
    // there and shifts the ids after it.
    // Version 10 was the time when everybody had the largest island, version 11
    // has the normal one for everybody. Games from an island of another size
    // are thrown away once, on loading; those from the normal one go on.
    // Version 12 names trees, stones, piles and sights by their place and not
    // by their number (place-names.js), so the island may change from now on.
    // Games from before still have numbers; they are right as long as nothing on
    // the island is planted anew. Then SAME_WORLD becomes 12 and what they note about single
    // things is dropped.
    SaveGameRepository.VERSION = 12;
    // Since this version everything on the normal island is where it is now.
    SaveGameRepository.SAME_WORLD = 9;

    InselAdventure.SaveGameRepository = SaveGameRepository;

    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure;
    }
})(typeof window !== "undefined" ? window : globalThis);
