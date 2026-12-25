/**
 * Insel Adventure - crags: bare rock that breaks through the mountain sides.
 *
 * Every crag is built like real rock, from beds of blocks parted by joints:
 * some beds jut out over the ones below, some sectors broke away and left a
 * niche, and dark cracks stay open between the blocks. The list of blocks is
 * all there is: the detailed mesh, the simple one for the distance, the ledges
 * where something can grow, and what one bumps into or stands on come from it.
 *
 * Blocks are boxes in the crag's own space: +z looks down the slope, y = 0 is
 * the ground in the middle. build(), plan() and CragField need no Three.js.
 */
(function (global) {
  "use strict";
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  if (typeof require === "function" && !InselAdventure.MathUtils) require("./core.js");
  var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp;
  function source(seed) { return InselAdventure.SeededRandom.source(seed); }

  function block(x0, x1, y0, y1, z0, z1, turn, dip) {
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hy: (y1 - y0) / 2, hz: (z1 - z0) / 2, turn: turn || 0, dip: dip || 0 };
  }

  /* ---------- Shapes ---------- */
  /**
   * A broken rock face on a slope: one great slab, split again and again into
   * large and small blocks. Whatever splits off a piece also shifts with it, so
   * parts of the face stand out together. o: { slope (it fits), width, high,
   * low, out (how far it stands out), size (of a usual block), dip, niche, roof }
   */
  function face(o, r) {
    var list = [], half = o.width / 2, lean = 0.92 / o.slope, steps = [], y, k;
    /* The face rises in a few tall walls with ledges between them. */
    for (y = o.low; y < o.high + 3; y += 3.2 + r() * 4.2) steps.push(y);
    var niche = { x: (r() - 0.5) * half, y: o.high * (0.05 + 0.2 * r()), wide: 2.4 + r() * 2.2, high: 1.8 + r() * 1.4 }, wave = [r() * 6, r() * 6, r() * 6];
    function top(x) { return o.high * (0.74 + 0.17 * Math.sin(x * 0.31 + wave[0]) + 0.13 * Math.sin(x * 0.83 + wave[1])); }
    function emit(x0, x1, y0, y1, shift) {
      var x = (x0 + x1) / 2, mid = (y0 + y1) / 2, side = Math.pow(Math.min(1.2, Math.abs(x) / half), 2.6), foot = Math.pow(clamp(-mid / -o.low, 0, 1), 2), base = steps[0];
      if (mid > top(x) || side > 0.97) return;
      for (k = 0; k < steps.length; k++) if (steps[k] <= mid) base = steps[k];
      var up = clamp(mid / o.high, 0, 1), z = o.out * (1 - side) - 3.2 * side - 2.2 * foot - 1.2 * up * up - (base + 1.6) * lean + shift;
      /* A piece fell out; the block above it hangs over. */
      var nx = (x - niche.x) / niche.wide;
      if (o.niche && Math.abs(nx) < 1 && Math.abs(mid - niche.y) < niche.high) z -= o.niche * (1 - nx * nx * 0.5);
      else if (o.roof && Math.abs(nx) < 1.25 && mid > niche.y && mid < niche.y + niche.high + 2.4) z += o.roof * (1 - nx * nx * 0.4);
      var tilt = o.dip || 0;
      list.push(block(x0, x1 - 0.05 - r() * 0.12, y0 + x * tilt, y1 - 0.04 - r() * 0.08 + x * tilt, z - 5 - 3.5 * lean, z, (r() - 0.5) * 0.44, Math.atan(tilt) + (r() - 0.5) * 0.10));
    }
    function split(x0, x1, y0, y1, shift, level) {
      var wide = x1 - x0, tall = y1 - y0, area = o.size * (0.15 + 3.6 * r() * r() * r());
      if (level > 1 && wide * tall < area || wide < 1.3 && tall < 1.3) { emit(x0, x1, y0, y1, shift); return; }
      var across = wide > tall * (0.8 + r() * 1.5), at = 0.30 + r() * 0.40, push = 0.32 * Math.min(3.5, across ? wide : tall) * (r() - 0.5);
      if (across) { split(x0, x0 + wide * at, y0, y1, shift + push, level + 1); split(x0 + wide * at, x1, y0, y1, shift - push, level + 1); }
      else { split(x0, x1, y0, y0 + tall * at, shift + push, level + 1); split(x0, x1, y0 + tall * at, y1, shift - push, level + 1); }
    }
    split(-half, half, o.low, o.high, 0, 0);
    return list;
  }
  /** Columns of stacked blocks, broken off at different heights. */
  function pillars(o, r) {
    var list = [], x = -o.width / 2;
    while (x < o.width / 2) {
      var wide = o.joint * (0.7 + r() * 0.7), side = 1 - Math.abs(x + wide / 2) / (o.width / 2 + 1), top = o.high * (0.30 + 0.75 * Math.sqrt(Math.max(0.02, side)) * (0.7 + r() * 0.4));
      var y = o.low, z = o.out + (r() - 0.5) * 1.8, deep = 3.2 + r() * 2.2;
      while (y < top) {
        var tall = o.bed * (0.7 + r() * 1.1), up = Math.min(top, y + tall), shrink = 0.10 * Math.max(0, y) / o.high;
        z += (r() - 0.6) * 0.5;
        var shift = (r() - 0.5) * 0.35;
        list.push(block(x + shift + wide * shrink, x + shift + wide * (1 - shrink) - 0.12, y - 0.05, up - 0.06, z - deep * (1 - shrink), z, (r() - 0.5) * 0.22));
        y = up;
      }
      x += wide;
    }
    return list;
  }
  /** Tilted beds that come out of the ground one behind the other. */
  function slabs(o, r) {
    var list = [], n = o.count, dip = 0.32 + r() * 0.2;
    for (var i = 0; i < n; i++) {
      var long = o.width * (0.45 + r() * 0.4), thick = o.bed * (0.5 + r() * 0.7), x = (i - (n - 1) / 2) * o.joint + (r() - 0.5), high = o.high * (0.30 + r() * 0.5) - 2.1, deep = 2.2 + r() * 2.6;
      for (var k = 0; k < 2; k++) {
        var z = (k - 0.5) * deep * 1.1 + (r() - 0.5) * 1.6;
        list.push(block(x - long / 2, x + long / 2, high - thick - Math.sin(dip) * long / 2, high - Math.sin(dip) * long / 2 - k * r() * 0.8, z - deep / 2, z + deep / 2 - 0.12, (r() - 0.5) * 0.1, dip));
      }
    }
    return list;
  }

  /* gentle, steep: slopes (rise per metre) it stands on; crest: also on ridges. */
  var KINDS = [
    { id: "low", shape: face, seed: 11, gentle: 0.5, steep: 0.85, slope: 0.66, width: 26, low: -5, high: 8, out: 2.2, size: 13, dip: 0.10, niche: 1.6, roof: 0.8 },
    { id: "roof", shape: face, seed: 58, gentle: 0.5, steep: 0.95, slope: 0.72, width: 21, low: -5, high: 10, out: 2.3, size: 14, dip: -0.07, niche: 2.6, roof: 1.6 },
    { id: "face", shape: face, seed: 23, gentle: 0.8, steep: 1.3, slope: 1.02, width: 28, low: -6, high: 14, out: 2.6, size: 17, dip: -0.16, niche: 1.8, roof: 1.0 },
    { id: "face2", shape: face, seed: 34, gentle: 0.8, steep: 1.3, slope: 1.05, width: 20, low: -6, high: 17, out: 2.7, size: 15, dip: 0.13, niche: 2.2, roof: 1.2 },
    { id: "wall", shape: face, seed: 47, gentle: 1.2, steep: 9, slope: 1.6, width: 27, low: -8, high: 19, out: 2.6, size: 21, dip: 0.08, niche: 2.0, roof: 1.2 },
    { id: "pillars", shape: pillars, seed: 71, gentle: 0.45, steep: 1.5, crest: true, width: 11, low: -5, high: 12, out: 1.8, bed: 3.4, joint: 2.6 },
    { id: "slabs", shape: slabs, seed: 90, gentle: 0, steep: 0.9, crest: true, width: 9, high: 4.6, bed: 1.7, joint: 3.4, count: 4 }
  ];

  /** Upright boxes to bump into: { x0, x1, y0, y1, z0, z1, of (its block) }. A tilted slab becomes stairs. */
  function solids(list) {
    var out = [];
    list.forEach(function (b, index) {
      var parts = Math.abs(b.dip) > 0.2 ? 4 : Math.abs(b.dip) * b.hx > 0.25 ? 2 : 1, c = Math.cos(b.dip), s = Math.sin(b.dip);
      for (var k = 0; k < parts; k++) {
        var along = parts === 1 ? 0 : ((k + 0.5) / parts * 2 - 1) * b.hx, half = b.hx / parts * c, x = b.x + along * c, y = b.y + along * s;
        out.push({ x0: x - half, x1: x + half, y0: y - b.hy, y1: y + b.hy, z0: b.z - b.hz, z1: b.z + b.hz, of: index });
      }
    });
    return out;
  }
  /** Spots on the front of blocks with nothing above them, where a plant finds hold. */
  function ledges(list, boxes) {
    return list.filter(function (b) { return Math.abs(b.dip) < 0.25 && b.hx > 0.6; }).map(function (b) {
      return { x: b.x, y: b.y + b.hy, z: b.z + b.hz - 0.75 };
    }).filter(function (p) {
      return !boxes.some(function (o) { return o.y1 > p.y + 0.3 && o.y0 < p.y + 4 && p.x > o.x0 - 0.3 && p.x < o.x1 + 0.3 && p.z > o.z0 && p.z < o.z1 + 0.35; });
    });
  }
  var made = null;
  /** All shapes: { kind, blocks, solids, ledges, reach (with what is buried), spread (sideways) }. */
  function build() {
    return made || (made = KINDS.map(function (kind) {
      var list = kind.shape(kind, source(kind.seed)), boxes = solids(list), reach = 0;
      boxes.forEach(function (b) { reach = Math.max(reach, Math.hypot(Math.max(-b.x0, b.x1), Math.max(Math.abs(b.z0), Math.abs(b.z1)))); });
      return { kind: kind, blocks: list, solids: boxes, ledges: ledges(list, boxes), reach: reach, spread: Math.min(reach, kind.width / 2) };
    }));
  }

  /* ---------- Places ---------- */
  /** Does every block stand in the ground or on one that does? */
  function rooted(c, boxes, ground) {
    var cos = Math.cos(c.face), sin = Math.sin(c.face), held = [], open = [], firm = new Set();
    boxes.forEach(function (b) {
      var x = (b.x0 + b.x1) / 2, z = b.z0 + 0.2 * (b.z1 - b.z0);
      if (ground(c.x + (x * cos + z * sin) * c.size, c.z + (z * cos - x * sin) * c.size) > c.y + (b.y0 + 0.25) * c.size) firm.add(b.of);
    });
    boxes.forEach(function (b) { (firm.has(b.of) ? held : open).push(b); });
    for (var i = 0; i < held.length && open.length; i++) {
      var a = held[i], above = new Set();
      open.forEach(function (b) {
        if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.4 * (b.x1 - b.x0) && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 0.4 * (b.z1 - b.z0) && Math.abs(a.y1 - b.y0) < 0.6) above.add(b.of);
      });
      if (above.size) open = open.filter(function (b) { if (above.has(b.of)) held.push(b); return !above.has(b.of); });
    }
    return !open.length;
  }
  /**
   * Where crags stand. world: { size, ground(x, z), noise(x, z) about -1..1,
   * free(x, z, radius), low (metres above the sea), count, seed }
   * Returns [{ x, y, z, face (direction of +z), size, shape }].
   */
  function plan(world) {
    var shapes = build(), r = source(world.seed || 8181), list = [], grid = new Map(), cell = 40;
    function crowded(x, y, z, reach) {
      var gx = Math.floor(x / cell), gz = Math.floor(z / cell);
      for (var i = gx - 1; i <= gx + 1; i++) for (var j = gz - 1; j <= gz + 1; j++) {
        if ((grid.get(i + "," + j) || []).some(function (c) { return Math.hypot(c.x - x, (c.y - y) * 0.9, c.z - z) < (shapes[c.shape].spread * c.size + reach) * 0.8; })) return true;
      }
      return false;
    }
    /** A crag at a spot, or null where none belongs. */
    function stand(x, z, eager) {
      var pickKind = r(), size = 0.8 + r() * r() * 0.8, turn = (r() - 0.5) * 0.3, h = world.ground(x, z);
      if (h < world.low) return null;
      var e = 8, gx = (world.ground(x + e, z) - world.ground(x - e, z)) / (2 * e), gz = (world.ground(x, z + e) - world.ground(x, z - e)) / (2 * e), slope = Math.hypot(gx, gz);
      /* Ridges: the ground falls away to both sides. */
      var w = 20, crest = h - (world.ground(x + w, z) + world.ground(x - w, z) + world.ground(x, z + w) + world.ground(x, z - w)) / 4;
      /* Bands of hard rock, with scree and grass between them. */
      var hard = world.noise(x, z) + (slope - 0.7) * 0.9 + clamp(crest / 9, 0, 0.7) + eager;
      if (hard < 0 || slope < 0.5 && crest < 2.5) return null;
      /* The steeper, the more rock. */
      if (!eager && r() > clamp((slope - 0.35) / 0.9, crest > 3 ? 0.35 : 0.12, 1)) return null;
      var fits = [];
      shapes.forEach(function (s, i) { if (slope >= s.kind.gentle && slope <= s.kind.steep && (!s.kind.crest || crest > 1.5 && r() < 0.4)) fits.push(i); });
      if (!fits.length) return null;
      var shape = fits[Math.floor(pickKind * fits.length)], reach = shapes[shape].spread * size;
      if (crowded(x, h, z, reach) || !world.free(x, z, reach)) return null;
      var crag = { x: x, y: h, z: z, face: Math.atan2(-gx, -gz) + turn, size: size, shape: shape };
      if (!rooted(crag, shapes[shape].solids, world.ground)) return null;
      list.push(crag);
      var key = Math.floor(x / cell) + "," + Math.floor(z / cell);
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(crag);
      return crag;
    }
    for (var n = 0; n < world.count * 60 && list.length < world.count; n++) {
      var first = stand((r() - 0.5) * world.size, (r() - 0.5) * world.size, 0);
      /* The same layer goes on along the slope, up and down a little. */
      for (var way = -1; first && way < 2; way += 2) {
        for (var at = first, m = Math.floor(r() * 5); at && m > 0; m--) {
          var step = shapes[at.shape].kind.width * at.size * (0.62 + r() * 0.3) * way, fall = (r() - 0.5) * 7;
          at = stand(at.x + Math.cos(at.face) * step + Math.sin(at.face) * fall, at.z - Math.sin(at.face) * step + Math.cos(at.face) * fall, 0.4);
        }
      }
    }
    return list;
  }

  /* ---------- Bodies ---------- */
  var CELL = 32;
  class CragField {
    constructor(list) {
      var self = this;
      this.shapes = build();
      this.crags = list;
      this.grid = new Map();
      list.forEach(function (c) {
        c.cos = Math.cos(c.face); c.sin = Math.sin(c.face);
        c.reach = self.shapes[c.shape].reach * c.size;
        for (var i = Math.floor((c.x - c.reach) / CELL); i <= Math.floor((c.x + c.reach) / CELL); i++) {
          for (var j = Math.floor((c.z - c.reach) / CELL); j <= Math.floor((c.z + c.reach) / CELL); j++) {
            var key = i * 4096 + j;
            if (!self.grid.has(key)) self.grid.set(key, []);
            self.grid.get(key).push(c);
          }
        }
      });
    }
    at(x, z) { return this.grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) || []; }
    /** World point in the crag's own space and back. */
    static into(c, x, z) { var dx = (x - c.x) / c.size, dz = (z - c.z) / c.size; return { x: dx * c.cos - dz * c.sin, z: dx * c.sin + dz * c.cos }; }
    static outOf(c, x, z) { return { x: c.x + (x * c.cos + z * c.sin) * c.size, z: c.z + (z * c.cos - x * c.sin) * c.size }; }
    /** Visits the blocks a circle touches until visit(crag, box, point) returns true. */
    touching(x, z, radius, visit) {
      var near = this.at(x, z);
      for (var i = 0; i < near.length; i++) {
        var c = near[i];
        if (c.gone || Math.hypot(c.x - x, c.z - z) > c.reach + radius) continue;
        var p = CragField.into(c, x, z), r = radius / c.size, boxes = this.shapes[c.shape].solids;
        for (var k = 0; k < boxes.length; k++) {
          var b = boxes[k];
          if (p.x > b.x0 - r && p.x < b.x1 + r && p.z > b.z0 - r && p.z < b.z1 + r && visit(c, b, p)) return true;
        }
      }
      return false;
    }
    /** Does rock show above the ground (of height y) here? */
    covers(x, z, y, margin) { return this.touching(x, z, margin || 0, function (c, b) { return c.y + b.y1 * c.size > y + 0.05; }); }
    /** Highest rock here, or null. */
    topAt(x, z) { return this.floorAt(x, z, Infinity); }
    /** Rock that carries someone at height y, or null. */
    floorAt(x, z, y) {
      var best = null;
      this.touching(x, z, 0, function (c, b) {
        var top = c.y + b.y1 * c.size;
        if (top <= y + 0.6 && (best === null || top > best)) best = top;
      });
      return best;
    }
    /** Pushes a body of a radius out of the blocks between its knees and its head; from: where it stood before. */
    resolve(x, z, y, radius, height, from) {
      for (var round = 0; round < 4; round++) {
        var hit = null;
        this.touching(x, z, radius, function (c, b, p) {
          if (c.y + b.y1 * c.size <= y + 0.6 || c.y + b.y0 * c.size >= y + height) return false;
          var r = radius / c.size, ways = [p.x - b.x0 + r, b.x1 + r - p.x, p.z - b.z0 + r, b.z1 + r - p.z], least = 0;
          /* Never deeper into the mountain. */
          for (var k = 1; k < 4; k++) if (k !== 2 && ways[k] < ways[least]) least = k;
          if (ways[least] < 1e-6) return false;
          hit = CragField.outOf(c, p.x + (least === 0 ? -ways[0] : least === 1 ? ways[1] : 0), p.z + (least === 3 ? ways[3] : 0));
          return true;
        });
        if (!hit) return { x: x, z: z };
        x = hit.x; z = hit.z;
      }
      /* Wedged between blocks: no step at all, unless one was caught in them already. */
      if (!from) return { x: x, z: z };
      var free = this.resolve(from.x, from.z, y, radius, height);
      return Math.hypot(free.x - from.x, free.z - from.z) < 0.02 ? { x: from.x, z: from.z } : { x: x, z: z };
    }
    /** Free way of a ray in metres, at most limit. */
    sight(x, y, z, dx, dy, dz, limit) {
      for (var s = 0.4; s < limit; s += 0.4) {
        var h = y + dy * s;
        if (this.touching(x + dx * s, z + dz * s, 0.15, function (c, b) { return c.y + b.y1 * c.size > h - 0.1 && c.y + b.y0 * c.size < h + 0.1; })) return Math.max(0.3, s - 0.5);
      }
      return limit;
    }
    /** Is there rock within r metres that shows above the ground? */
    near(x, z, r) { return this.touching(x, z, r, function () { return true; }); }
    /** Older buildings keep their place. */
    giveWay(built, margin) {
      return this.crags.filter(function (c) {
        if (c.gone || !built.some(function (b) { return Math.hypot(b.x - c.x, b.z - c.z) < c.reach + margin; })) return false;
        return c.gone = true;
      });
    }
  }

  /* ---------- Meshes ---------- */
  function rough(x, y, z) {
    return 0.20 * Math.sin(x * 0.9 + y * 0.5 + 0.4) * Math.sin(z * 1.1 - y * 0.8 + 1.9) + 0.10 * Math.sin(x * 1.7 + y * 0.9 + 1.3) * Math.sin(z * 1.9 - y * 1.1) + 0.05 * Math.sin(x * 4.3 - z * 3.1 + 0.7) * Math.sin(y * 3.7 + z * 2.3 + 2.1);
  }
  /** One block as triangles. fine: rounded, chipped and rough; otherwise the bare box without its back. */
  function blockTriangles(b, index, fine, out) {
    var h = [b.hx, b.hy, b.hz], r = source(900 + index * 13), c = Math.cos(b.turn), s = Math.sin(b.turn), cd = Math.cos(b.dip), sd = Math.sin(b.dip);
    var cuts = [];
    for (var k = 0; fine && k < 6; k++) {
      /* Corners that broke off, mostly at the front. */
      var n = [r() < 0.5 ? -1 : 1, r() < 0.65 ? 1 : -1, r() < 0.8 ? 1 : 0.1].map(function (v) { return v * (0.35 + r() * 0.65); }), len = Math.hypot(n[0], n[1], n[2]);
      n = n.map(function (v) { return v / len; });
      var most = Math.abs(n[0]) * h[0] + Math.abs(n[1]) * h[1] + Math.abs(n[2]) * h[2];
      cuts.push([n[0], n[1], n[2], most - (0.15 + 0.95 * r() * r()) * Math.min(h[0], h[1], 2.2)]);
    }
    var skew = [(r() - 0.5) * 0.44, (r() - 0.6) * 0.34, (r() - 0.5) * 0.30], bevel = Math.min(0.05 + 0.17 * r(), h[1] * 0.35);
    function place(p) {
      var x = p[0], y = p[1], z = p[2];
      if (fine) {
        /* Rounded edges: the inner box plus a ball. */
        var q = [x, y, z].map(function (v, a) { return clamp(v, -h[a] + bevel, h[a] - bevel); }), dx = x - q[0], dy = y - q[1], dz = z - q[2], d = Math.hypot(dx, dy, dz);
        if (d > bevel) { x = q[0] + dx / d * bevel; y = q[1] + dy / d * bevel; z = q[2] + dz / d * bevel; }
        cuts.forEach(function (cut) {
          var over = x * cut[0] + y * cut[1] + z * cut[2] - cut[3];
          if (over > 0) { x -= cut[0] * over; y -= cut[1] * over; z -= cut[2] * over; }
        });
      }
      x += y * skew[0]; z += y * skew[1] + x * skew[2];
      var tx = x * c + z * s, tz = z * c - x * s;
      x = b.x + tx * cd - y * sd; y = b.y + tx * sd + y * cd; z = b.z + tz;
      if (fine) { x += rough(z, y, x); y += rough(x + 5, z, y) * 0.6; z += rough(x, y, z + 3) * 1.4; }
      out.push(x, y, z);
    }
    /* Faces: axis, side, and the two axes along it. The back is inside the mountain. */
    [[2, 1, 0, 1], [1, 1, 2, 0], [0, 1, 1, 2], [0, -1, 2, 1], [1, -1, 0, 2]].forEach(function (f) {
      if (!fine && f[0] === 1 && f[1] < 0) return;   // nobody sees undersides from afar
      var u = f[2], v = f[3], nu = 1, nv = 1;
      if (fine) {
        nu = clamp(Math.round(h[u] * 2 / 1.25), 2, 5); nv = clamp(Math.round(h[v] * 2 / 1.25), 2, 5);
        /* The far half of tops and sides is inside the mountain. */
        if (u === 2) nu = 2; if (v === 2) nv = 2;
      }
      function point(i, j) {
        var p = [0, 0, 0];
        p[f[0]] = f[1] * h[f[0]]; p[u] = (i / nu * 2 - 1) * h[u]; p[v] = (j / nv * 2 - 1) * h[v];
        /* Bevels need points close to the edges; depth counts only near the front. */
        if (fine && i > 0 && i < nu && (nu < 3 || i === 1 || i === nu - 1)) p[u] = (i < nu / 2 ? -1 : 1) * Math.max(0, h[u] - Math.min(h[u] * 0.6, 0.42)) * (nu === 2 ? 0 : 1);
        if (fine && j > 0 && j < nv && (nv < 3 || j === 1 || j === nv - 1)) p[v] = (j < nv / 2 ? -1 : 1) * Math.max(0, h[v] - Math.min(h[v] * 0.6, 0.42)) * (nv === 2 ? 0 : 1);
        return p;
      }
      for (var i = 0; i < nu; i++) for (var j = 0; j < nv; j++) {
        var a = point(i, j), b2 = point(i + 1, j), c2 = point(i + 1, j + 1), d2 = point(i, j + 1);
        [a, b2, c2, a, c2, d2].forEach(place);
      }
    });
  }
  function geometry(THREE, shape, fine, crease) {
    var out = [];
    shape.blocks.forEach(function (b, i) { blockTriangles(b, i, fine, out); });
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
    if (fine) crease(THREE, g, 0.72); else g.computeVertexNormals();
    return g;
  }

  var api = { KINDS: KINDS, build: build, plan: plan, CragField: CragField, geometry: geometry };
  InselAdventure.Crags = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
