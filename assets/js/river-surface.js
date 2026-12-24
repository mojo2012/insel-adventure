/**
 * Insel Adventure - surface of the rivers.
 *
 * The terrain knows where a river was carved; RiverSurface finds out how the
 * water really lies in it. Across the river it is level and reaches from bank
 * to bank, never above the lower bank. Downstream it only falls: it backs up
 * behind every sill and, where the bed is steep, drops from pool to pool.
 * Mesh, swimming, drinking and bridges read the same numbers. No Three.js.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var clamp = InselAdventure.MathUtils.clamp, mix = InselAdventure.MathUtils.lerp;

  var STEP = 3, DEPTH = 0.85, FILM = 0.14, CELL = 24;   // metres
  var STEEP = 0.07, FALL = 0.75;                        // slope from which pools form, height of one fall

  class RiverSurface {
    /** world: ground(x, z), lakes [{ x, z, r, level }]; rivers: [{ path [{ x, z, bed }], dry, halfAt(point) }] */
    constructor(rivers, world) {
      this.world = world;
      this.grid = new Map();
      this.rivers = rivers.filter(function (r) { return !r.dry && r.path.length > 1; }).map(function (r) { return this.trace(r); }, this);
      this.rivers.forEach(this.index, this);
    }

    /** Stations every few metres with level and reach to both banks. */
    trace(river) {
      var stations = RiverSurface.resample(river.path), ground = this.world.ground, self = this, i;
      function next(i, by) { return stations[clamp(i + by, 0, stations.length - 1)]; }
      stations.forEach(function (p, i) {
        var a = next(i, -4), b = next(i, 4), l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l;
        p.half = river.halfAt(p);
        p.floor = ground(p.x, p.z);
        p.lake = self.lakeAt(p);
      });
      stations.forEach(function (p, i) {
        var a = next(i, -2), b = next(i, 2), turn = b.tx * a.tz - b.tz * a.tx;
        /* On the inside of a bend the cross lines must not cross each other. */
        p.bend = 0.8 * 4 * STEP / Math.max(Math.abs(turn), 1e-3); p.inner = turn > 0 ? -1 : 1;
        /* On a steep reach the water is a thin sheet. */
        p.steep = clamp((a.floor - b.floor) / (4 * STEP) * 3 - 0.2, 0, 1);
        /* The lower of the two banks decides how high the water can stand. */
        p.brim = Math.min(self.bankTop(p, -1), self.bankTop(p, 1)) - 0.1;
        p.level = Math.max(Math.min(p.bed + DEPTH, p.brim, p.floor + mix(1.25, 0.3, p.steep)), p.floor + FILM);
        p.pool = p.lake && p.floor < p.lake.level ? p.lake.level : p.floor < 0 ? 0 : null;
        if (p.pool !== null) p.level = Math.max(p.pool, p.floor < p.pool - 0.4 ? p.pool : p.level);
      });
      RiverSurface.settle(stations);
      stations.forEach(function (p) { p.left = self.reach(p, -1); p.right = self.reach(p, 1); });
      for (i = 0; i < stations.length; i++) {
        var up = stations[Math.max(0, i - 1)];
        stations[i].fall = clamp((up.level - stations[i].level) / STEP * 2.2 - 0.12, 0, 1);
      }
      return { stations: this.cutAtSea(stations) };
    }
    /** Nothing to draw or to find once the river is part of the sea. */
    cutAtSea(stations) {
      for (var i = stations.length - 1; i > 1; i--) {
        if (!(stations[i].level <= 0.03 && stations[i - 1].level <= 0.03)) return stations.slice(0, i + 2);
      }
      return stations;
    }
    static resample(path) {
      var out = [], left = 0;
      for (var i = 0; i < path.length - 1; i++) {
        var a = path[i], b = path[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
        for (; left < l; left += STEP) {
          var t = left / l;
          out.push({ x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), bed: mix(a.bed, b.bed, t), prog: mix(a.prog || 0, b.prog || 0, t) });
        }
        left -= l;
      }
      return out;
    }
    lakeAt(p) {
      return this.world.lakes.filter(function (lake) { return Math.hypot(p.x - lake.x, p.z - lake.z) < lake.r; })[0] || null;
    }
    at(p, off) { return this.world.ground(p.x - p.tz * off, p.z + p.tx * off); }
    bankTop(p, side) {
      var top = -1e9;
      for (var d = 1; d <= p.half + 9; d++) top = Math.max(top, this.at(p, side * d));
      return top;
    }
    /** Distance to the shore on one side: { d, open } - open where no bank holds the water. */
    reach(p, side) {
      var most = p.half + 9, bound = side === p.inner && p.bend < most;
      if (bound) most = Math.max(p.bend, 1);
      for (var d = 0.5; d <= most; d += 0.5) {
        var h = this.at(p, side * d);
        if (h > p.level) return { d: d, open: false };
        /* No bank: the river runs over a rise and lies on the ground as a film. */
        if (p.pool === null && d > 1.5 && h < p.level - 1.6) return { d: Math.min(d, p.half), open: true };
      }
      return p.pool === null && !bound ? { d: p.half, open: true } : { d: most, open: false };
    }
    /** Make the levels fall downstream only, backed up behind sills, with falls where it is steep. */
    static settle(stations) {
      var n = stations.length, i, k;
      for (i = n - 2; i >= 0; i--) stations[i].level = Math.max(stations[i].level, stations[i + 1].level);
      for (i = 0; i < n - 1; i = k) {
        /* A pool lasts until the water below it lies one fall deeper. */
        var top = stations[i].level;
        for (k = i + 1; k < n - 1 && top - stations[k].level < FALL && k - i < 12; k++) { /* look ahead */ }
        var slope = (top - stations[k].level) / ((k - i) * STEP);
        if (slope < STEEP) { k = i + 1; continue; }
        for (var j = i + 1; j < k; j++) stations[j].level = Math.max(stations[j].level, Math.min(top, Math.max(stations[j].brim, stations[j].level)));
        for (j = k - 2; j > i; j--) stations[j].level = Math.max(stations[j].level, stations[j + 1].level);
      }
    }

    index(river) {
      river.stations.forEach(function (p, i) {
        if (!i) return;
        var key = Math.floor(p.x / CELL) + "," + Math.floor(p.z / CELL);
        if (!this.grid.has(key)) this.grid.set(key, []);
        this.grid.get(key).push({ a: river.stations[i - 1], b: p });
      }, this);
    }
    /** Height of the river surface over a point, or null beside the rivers. */
    levelAt(x, z) {
      var cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), best = null, least = 1e9;
      for (var gx = cx - 1; gx <= cx + 1; gx++) {
        for (var gz = cz - 1; gz <= cz + 1; gz++) {
          var cell = this.grid.get(gx + "," + gz);
          for (var i = 0; cell && i < cell.length; i++) {
            var a = cell[i].a, b = cell[i].b, dx = b.x - a.x, dz = b.z - a.z;
            var t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
            var ox = x - a.x - dx * t, oz = z - a.z - dz * t, d = Math.hypot(ox, oz);
            if (d >= least) continue;
            var side = -ox * a.tz + oz * a.tx > 0 ? "right" : "left";
            if (d > mix(a[side].d, b[side].d, t) + 0.3) continue;
            least = d; best = mix(a.level, b.level, t);
            if (b[side].open) best = Math.min(best, this.world.ground(x, z) + FILM);
          }
        }
      }
      return best;
    }

    /**
     * Vertex data of one river: position, uv (metres across and downstream),
     * aFoam, aEdge (1 at the shore, 0 where it is deep) and index. The rims reach into the banks, so the terrain draws the shore.
     */
    static ribbon(river, ground) {
      var pos = [], uv = [], foam = [], edge = [], index = [], list = river.stations, across = [-1.18, -1, -0.55, 0, 0.55, 1, 1.18], n = across.length;
      list.forEach(function (p, i) {
        function widest(side) {
          var d = p[side].d;
          for (var k = Math.max(0, i - 1); k <= Math.min(list.length - 1, i + 1); k++) if (!list[k][side].open) d = Math.max(d, Math.min(list[k][side].d, p[side].d + 3));
          return p[side].open ? p[side].d : d;
        }
        var reach = { left: widest("left"), right: widest("right") };
        across.forEach(function (c) {
          var side = c < 0 ? "left" : "right", rim = Math.abs(c) > 1, off = c * reach[side], y = p.level;
          if (rim) off = Math.sign(c) * (reach[side] + (p[side].open ? 0.8 : 1.6));
          var x = p.x - p.tz * off, z = p.z + p.tx * off;
          if (p[side].open && c) y = Math.min(y, ground(x, z) + (rim ? -0.15 : FILM));
          if (p.lake || p.pool === 0) y += p.lake ? 0.03 : -0.02;
          pos.push(x, y, z);
          uv.push(off, i * STEP);
          edge.push(Math.abs(c) >= 1 ? 1 : clamp(1 - (p.level - ground(x, z)) / 0.9, 0, 1));
          foam.push(p.fall * 0.9);
        });
        if (!i) return;
        for (var k = 0; k < n - 1; k++) {
          var a = (i - 1) * n + k, b = a + n;
          index.push(a, a + 1, b, a + 1, b + 1, b);
        }
      });
      return { position: pos, uv: uv, aFoam: foam, aEdge: edge, index: index };
    }
  }
  RiverSurface.STEP = STEP;

  InselAdventure.RiverSurface = RiverSurface;
  if (typeof module !== "undefined" && module.exports) module.exports = RiverSurface;
})(typeof window !== "undefined" ? window : globalThis);
