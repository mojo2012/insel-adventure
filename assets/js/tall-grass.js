/**
 * Insel Adventure - one grass, one height, everywhere it grows.
 *
 * Grass remembers where grass was cut and how far it has grown back.
 * Times are absolute game hours. No DOM, no Three.js; the blades themselves
 * are drawn by GroundCover.Grass.
 *
 * A tool cuts with cut(x, z, radius, now) and gets the square metres back.
 * Which tools can do it, and how wide, say their ability CutsGrass (tool.js).
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var CELL = 4;
  var MAX_HEIGHT = 1.3;   // metres, where the field is full
  var SLOW_FROM = 0.05;   // metres: below this grass does not hold back
  var SLOW_FULL = 0.6;    // metres: full resistance from here
  var CUT_FROM = 0.3;     // metres: worth cutting from here

  class TallGrass {
    /** field(x, z): how much grass belongs there, 0..1. */
    constructor(field) {
      /** @type {any[]} */ this.cuts;
      /** @type {Map<any, any>} */ this.grid;
      this.field = field; this.reset();
    }
    reset() { this.cuts = []; this.grid = new Map(); }
    static key(x, z) { return Math.floor(x / CELL) + "," + Math.floor(z / CELL); }
    add(cut) {
      this.cuts.push(cut);
      for (var i = Math.floor((cut.x - cut.r) / CELL); i <= Math.floor((cut.x + cut.r) / CELL); i++) {
        for (var j = Math.floor((cut.z - cut.r) / CELL); j <= Math.floor((cut.z + cut.r) / CELL); j++) {
          var key = i + "," + j;
          if (!this.grid.has(key)) this.grid.set(key, []);
          this.grid.get(key).push(cut);
        }
      }
    }
    /** Height of the grass at a spot, 0 (just cut) to 1 (full grown). */
    grown(x, z, now) {
      var list = this.grid.get(TallGrass.key(x, z)), age = TallGrass.REGROW_HOURS;
      for (var i = 0; list && i < list.length; i++) {
        if (Math.hypot(list[i].x - x, list[i].z - z) <= list[i].r + 1e-6) age = Math.min(age, now - list[i].at);
      }
      return Math.max(0, age / TallGrass.REGROW_HOURS);
    }
    /** One grass, one height in metres: the field says how high it
        stands there (0..1.3 m), grown says how far it is back after
        cutting. Drawing and walking both read this height. */
    heightAt(/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ now) {
      return Math.sqrt(Math.max(0, this.field(x, z))) * MAX_HEIGHT * this.grown(x, z, now);
    }
    /** How much the grass holds back whoever walks there, 0..1: nothing
        below SLOW_FROM, full at SLOW_FULL. */
    resistance(x, z, now) {
      var height = this.heightAt(x, z, now);
      return Math.max(0, Math.min(1, (height - SLOW_FROM) / (SLOW_FULL - SLOW_FROM)));
    }
    /** Walking speed left at a resistance. */
    static pace(resistance) { return 1 - 0.5 * resistance; }
    static canSprint(resistance) { return resistance < 0.4; }
    /** Is there grass to cut? */
    stands(x, z, now) { return this.heightAt(x, z, now) > CUT_FROM; }
    /** Cuts everything within the radius; returns the square metres of grass it gave. */
    cut(x, z, radius, now) {
      var hit = 0, all = 0, step = radius / 3;
      for (var i = -3; i <= 3; i++) {
        for (var j = -3; j <= 3; j++) {
          if (i * i + j * j > 9) continue;
          all++;
          if (this.stands(x + i * step, z + j * step, now)) hit++;
        }
      }
      if (!hit) return 0;
      if (this.cuts.length >= TallGrass.MOST) this.rebuild(this.cuts.slice(-TallGrass.MOST + 1));
      this.add({ x: x, z: z, r: radius, at: now });
      return hit / all * Math.PI * radius * radius;
    }
    rebuild(cuts) { this.reset(); cuts.forEach(this.add, this); }
    /** Forgets what is full grown again. */
    prune(now) {
      var left = this.cuts.filter(function (c) { return now - c.at < TallGrass.REGROW_HOURS; });
      if (left.length < this.cuts.length) this.rebuild(left);
    }
    /** [[x, z, radius, hour], ...] */
    serialize() {
      return this.cuts.map(function (c) { return [c.x, c.z, c.r, c.at].map(function (v) { return Math.round(v * 10) / 10; }); });
    }
    restore(list, now) {
      this.rebuild((Array.isArray(list) ? list : []).filter(function (e) {
        return Array.isArray(e) && e.length === 4 && e.every(Number.isFinite) && e[2] > 0 && e[2] <= 5 &&
          e[3] <= now + 1 && now - e[3] < TallGrass.REGROW_HOURS;
      }).slice(-TallGrass.MOST).map(function (e) { return { x: e[0], z: e[1], r: e[2], at: e[3] }; }));
    }
  }
  TallGrass.REGROW_HOURS = 96;
  /** Cuts that are remembered; the oldest go first. */
  TallGrass.MOST = 1500;

  InselAdventure.TallGrass = TallGrass;
  if (typeof module !== "undefined" && module.exports) module.exports = { TallGrass: TallGrass };
})(typeof window !== "undefined" ? window : globalThis);
