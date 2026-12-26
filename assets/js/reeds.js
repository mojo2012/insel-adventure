/**
 * Insel Adventure - reeds that can be cut, and the mat woven from them.
 *
 * - ReedBeds remembers which clumps were cut and when they have grown back.
 *   Times are absolute game hours. No DOM, no Three.js.
 * - ReedMat.build models the sleeping mat as plain arrays: single stalks side
 *   by side, bound by cords, the head end rolled up as a pillow.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  if (typeof require === "function" && !InselAdventure.SeededRandom) require("./core.js");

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

  /* ---------- The mat ---------- */
  var WIDTH = 1.5, LENGTH = 2.55, STALK = 0.0135, ROLL = 0.12;
  var CORDS = [-0.62, -0.31, 0, 0.31, 0.62];
  var STRAW = [[0.56, 0.41, 0.18], [0.62, 0.47, 0.22], [0.48, 0.36, 0.16], [0.45, 0.41, 0.17], [0.58, 0.46, 0.24]];

  /** Point of the mat's middle line: flat, then curling up into the roll. */
  function profile(s) {
    var flat = LENGTH - 0.12;
    if (s <= flat) return { z: LENGTH / 2 - s, y: STALK, nz: 0, ny: 1 };
    /* An Archimedean spiral, wound from the outside in. */
    var a = 0, r = ROLL, step = 0.02, left = s - flat;
    while (left > 0 && r > STALK * 2) { a += step; r = ROLL - a / (2 * Math.PI) * STALK * 2.1; left -= r * step; }
    return { z: LENGTH / 2 - flat - Math.sin(a) * r, y: STALK + ROLL - Math.cos(a) * r, nz: Math.sin(a), ny: Math.cos(a) };
  }

  /**
   * heightAt(x, z): ground below the mat relative to its middle, optional.
   * Returns { position, normal, color, index }.
   */
  function build(heightAt, seed) {
    var rnd = InselAdventure.SeededRandom.source(seed || 5), pos = [], nor = [], col = [], index = [];
    var ground = heightAt || function () { return 0; };
    /** Tube through points [x, y, z, radius]; ring normals lie across the line. */
    function tube(points, sides, colorAt) {
      var first = pos.length / 3;
      points.forEach(function (p, i) {
        var a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
        var tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2], tl = Math.hypot(tx, ty, tz) || 1;
        tx /= tl; ty /= tl; tz /= tl;
        /* side = t x up (or t x z for steep ones), other = side x t */
        var ux = 0, uy = Math.abs(ty) < 0.9 ? 1 : 0, uz = uy ? 0 : 1;
        var sx = ty * uz - tz * uy, sy = tz * ux - tx * uz, sz = tx * uy - ty * ux, sl = Math.hypot(sx, sy, sz);
        sx /= sl; sy /= sl; sz /= sl;
        var ox = sy * tz - sz * ty, oy = sz * tx - sx * tz, oz = sx * ty - sy * tx, c = colorAt(i);
        for (var k = 0; k < sides; k++) {
          var w = k / sides * Math.PI * 2, cw = Math.cos(w), sw = Math.sin(w);
          var nx = sx * cw + ox * sw, ny = sy * cw + oy * sw, nz = sz * cw + oz * sw;
          pos.push(p[0] + nx * p[3], p[1] + ny * p[3], p[2] + nz * p[3]);
          nor.push(nx, ny, nz); col.push(c[0], c[1], c[2]);
          if (i < points.length - 1) {
            var n = (k + 1) % sides, o = first + i * sides;
            index.push(o + k, o + n, o + sides + k, o + n, o + sides + n, o + sides + k);
          }
        }
      });
    }
    var total = LENGTH + 1.05, s = 0, stalks = [];
    while (s < total) {
      var r = STALK * (0.75 + rnd() * 0.5), q = profile(s + r);
      stalks.push({ s: s + r, r: r, q: q });
      s += r * 1.62;
    }
    stalks.forEach(function (st) {
      var tint = STRAW[Math.floor(rnd() * STRAW.length)], light = 0.8 + rnd() * 0.35;
      var l = -WIDTH / 2 - (rnd() - 0.4) * 0.11, rgt = WIDTH / 2 + (rnd() - 0.4) * 0.09, flip = rnd() < 0.5, skew = (rnd() - 0.5) * 0.02;
      var points = [], node = 0.15 + rnd() * 0.7;
      [0, node - 0.012, node, node + 0.012, 1].forEach(function (t, i) {
        var x = l + (rgt - l) * t, z = st.q.z + skew * (t - 0.5);
        points.push([x, st.q.y + ground(x, z), z, st.r * (flip ? 0.82 + 0.3 * t : 1.12 - 0.3 * t) * (i === 2 ? 1.14 : 1)]);
      });
      tube(points, 5, function (i) {
        var f = light * (i === 2 ? 0.62 : i === 0 || i === 4 ? 0.78 : 1);   // knots and cut ends are darker
        return [tint[0] * f, tint[1] * f, tint[2] * f];
      });
    });
    /* Cords run lengthwise, over one stalk and under the next. */
    CORDS.forEach(function (x, c) {
      [0, 1].forEach(function (strand) {
        var points = stalks.filter(function (st, i) { return i % 2 === 0; }).map(function (st, i) {
          var up = (i + strand) % 2 ? 1 : -0.4, off = (st.r + 0.004) * up, z = st.q.z + st.q.nz * off;
          return [x + (strand ? 0.006 : -0.006), st.q.y + st.q.ny * off + ground(x, z), z, 0.0065];
        });
        tube(points, 4, function (i) { var f = 0.85 + 0.15 * Math.sin(i * 2.1 + c); return [0.36 * f, 0.27 * f, 0.15 * f]; });
      });
    });
    return { position: pos, normal: nor, color: col, index: index };
  }

  InselAdventure.ReedBeds = ReedBeds;
  InselAdventure.ReedMat = { build: build, WIDTH: WIDTH, LENGTH: LENGTH };
  if (typeof module !== "undefined" && module.exports) module.exports = { ReedBeds: ReedBeds, ReedMat: InselAdventure.ReedMat };
})(typeof window !== "undefined" ? window : globalThis);
