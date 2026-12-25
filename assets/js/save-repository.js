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

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  class SaveGameRepository {
    constructor(storage) {
      this.key = SaveGameRepository.KEY;
      this.version = SaveGameRepository.VERSION;
      /** True when load() threw away a game from an island that is gone. */
      this.discarded = false;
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
      if (!this.storage) return null;
      try {
        var raw = this.storage.getItem(this.key);
        if (!raw) return null;
        var data = JSON.parse(raw);
        if (!data || !(data.v >= 1 && data.v <= this.version)) return null;
        if (!SaveGameRepository.fits(data)) {
          this.discarded = true;
          this.clear();
          return null;
        }
        if (!isFinite(data.px) || !isFinite(data.pz) ||
            Math.abs(data.px) > 6500 || Math.abs(data.pz) > 6500) return null;
        return data;
      } catch (error) {
        return null;
      }
    }

    /** Was this game played on the island there is today? The oldest games name no size: they were on the normal one. */
    static fits(data) {
      var Config = InselAdventure.GameConfig;
      return Config.normalizeIslandSize(data.islandSize) === Config.ISLAND;
    }

    save(data) {
      if (!this.storage) return false;
      try {
        this.storage.setItem(this.key, JSON.stringify(data));
        return true;
      } catch (error) {
        return false;
      }
    }

    clear() {
      if (!this.storage) return false;
      try {
        this.storage.removeItem(this.key);
        return true;
      } catch (error) {
        return false;
      }
    }
  }

  SaveGameRepository.KEY = "insel-adventure-save-v1";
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
  SaveGameRepository.VERSION = 11;
  // Since this version everything on the normal island is where it is now.
  SaveGameRepository.SAME_WORLD = 9;

  InselAdventure.SaveGameRepository = SaveGameRepository;

  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure;
})(typeof window !== "undefined" ? window : globalThis);
