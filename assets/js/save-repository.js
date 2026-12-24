/**
 * Save-game persistence.
 *
 * The save game is stored in the browser's localStorage under the key
 * "insel-adventure-save-v1". That is the only persistent storage used by the
 * game; the selected island size is part of the save payload itself, so no
 * separate configuration key is needed. Storage is injectable to keep this
 * class testable outside a browser.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  class SaveGameRepository {
    constructor(storage) {
      this.key = SaveGameRepository.KEY;
      this.version = SaveGameRepository.VERSION;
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
        if (!data || [1, 2, 3, 4, 5, this.version].indexOf(data.v) < 0) return null;
        if (!isFinite(data.px) || !isFinite(data.pz) ||
            Math.abs(data.px) > 6500 || Math.abs(data.pz) > 6500) return null;
        return data;
      } catch (error) {
        return null;
      }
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
  // Versions 4 (eroded terrain), 5 (new outline of the island) and 6 (great
  // cliff, sites of the old places) moved
  // trees, stones and other things, so what older saves note about single
  // trees, boulders and gathered things is dropped; everything else is kept.
  SaveGameRepository.VERSION = 6;

  InselAdventure.SaveGameRepository = SaveGameRepository;

  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure;
})(typeof window !== "undefined" ? window : globalThis);
