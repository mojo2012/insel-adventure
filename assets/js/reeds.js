/**
 * Insel Adventure - reeds that can be cut.
 *
 * ReedBeds remembers which clumps were cut and when they have grown back.
 * Times are absolute game hours. No DOM, no Three.js.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  var CELL = 8;

  class ReedBeds {
    constructor() { this.clumps = []; this.grid = new Map(); this.cutAt = new Map(); }
    /** entries: whatever the view needs to show the clump. Returns its id. */
    add(x, z, entries) {
      var id = this.clumps.length, key = Math.floor(x / CELL) + "," + Math.floor(z / CELL);
      this.clumps.push({ id: id, x: x, z: z, entries: entries || [] });
      if (!this.grid.has(key)) this.grid.set(key, []);
      this.grid.get(key).push(this.clumps[id]);
      return id;
    }
    isCut(id) { return this.cutAt.has(id); }
    /** Closest clump that still stands, or null. */
    nearest(x, z, reach) {
      var best = null, bestD = reach, cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
      for (var i = cx - 1; i <= cx + 1; i++) {
        for (var j = cz - 1; j <= cz + 1; j++) {
          (this.grid.get(i + "," + j) || []).forEach(function (clump) {
            var d = Math.hypot(clump.x - x, clump.z - z);
            if (d < bestD && !clump.gone && !this.cutAt.has(clump.id)) { best = clump; bestD = d; }
          }, this);
        }
      }
      return best;
    }
    /** Cut a clump; returns the reeds it gives. */
    cut(id, now) {
      if (!this.clumps[id] || this.cutAt.has(id)) return 0;
      this.cutAt.set(id, now);
      return ReedBeds.YIELD;
    }
    /** Clumps that have grown back since the last call. */
    regrown(now) {
      var list = [];
      this.cutAt.forEach(function (at, id) { if (now - at >= ReedBeds.REGROW_HOURS) list.push(id); });
      list.forEach(function (id) { this.cutAt.delete(id); }, this);
      return list.map(function (id) { return this.clumps[id]; }, this);
    }
    /** Lets everything stand again; returns the clumps that were cut. */
    reset() {
      var list = Array.from(this.cutAt.keys(), function (id) { return this.clumps[id]; }, this);
      this.cutAt.clear();
      return list;
    }
    /** [[clump id, hour], ...] */
    serialize() { return Array.from(this.cutAt, function (e) { return [e[0], Math.round(e[1] * 10) / 10]; }); }
    /** Returns the clumps that are cut. */
    restore(list, now) {
      this.cutAt.clear();
      (Array.isArray(list) ? list : []).forEach(function (e) {
        if (!Array.isArray(e) || !this.clumps[e[0]] || typeof e[1] !== "number") return;
        if (e[1] <= now + 1 && now - e[1] < ReedBeds.REGROW_HOURS) this.cutAt.set(e[0], e[1]);
      }, this);
      return Array.from(this.cutAt.keys(), function (id) { return this.clumps[id]; }, this);
    }
  }
  ReedBeds.YIELD = 2;
  ReedBeds.REGROW_HOURS = 72;

  InselAdventure.ReedBeds = ReedBeds;
  if (typeof module !== "undefined" && module.exports) module.exports = { ReedBeds: ReedBeds };
})(typeof window !== "undefined" ? window : globalThis);
