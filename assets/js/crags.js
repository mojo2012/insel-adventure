/**
 * Insel Adventure - crags: bare rock that breaks through the mountain sides.
 *
 * Every crag is built like real rock, from beds of blocks parted by joints:
 * some beds jut out over the ones below, some sectors broke away and left a
 * niche, and dark cracks stay open between the blocks. The list of blocks is
 * all there is: the detailed mesh, the ledges where something can grow, and what
 * one bumps into or stands on come from it. For the distance one skin of uneven
 * triangles is drawn over all blocks: fewer triangles than bare boxes, and no
 * row of flat steps that gives the blocks away.
 *
 * Blocks are boxes in the crag's own space: +z looks down the slope, y = 0 is
 * the ground in the middle. build(), plan() and CragField need no Three.js.
 */
(function (global) {
  "use strict";
  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  if (typeof require === "function" && !InselAdventure.MathUtils) require("./core.js");
  var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp;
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

  /* net: metres between the points of the skin seen from afar; a wall takes fewer triangles than bare boxes would.
     gentle, steep: slopes (rise per metre) it stands on; crest: also on ridges. */
  var KINDS = [
    { id: "low", shape: face, seed: 11, net: 1.6, gentle: 0.5, steep: 0.85, slope: 0.66, width: 26, low: -5, high: 8, out: 2.2, size: 13, dip: 0.10, niche: 1.6, roof: 0.8 },
    { id: "roof", shape: face, seed: 58, net: 1.75, gentle: 0.5, steep: 0.95, slope: 0.72, width: 21, low: -5, high: 10, out: 2.3, size: 14, dip: -0.07, niche: 2.6, roof: 1.6 },
    { id: "face", shape: face, seed: 23, net: 1.6, gentle: 0.8, steep: 1.3, slope: 1.02, width: 28, low: -6, high: 14, out: 2.6, size: 17, dip: -0.16, niche: 1.8, roof: 1.0 },
    { id: "face2", shape: face, seed: 34, net: 1.6, gentle: 0.8, steep: 1.3, slope: 1.05, width: 20, low: -6, high: 17, out: 2.7, size: 15, dip: 0.13, niche: 2.2, roof: 1.2 },
    { id: "wall", shape: face, seed: 47, net: 1.8, gentle: 1.2, steep: 9, slope: 1.6, width: 27, low: -8, high: 19, out: 2.6, size: 21, dip: 0.08, niche: 2.0, roof: 1.2 },
    { id: "pillars", shape: pillars, seed: 71, net: 2.0, gentle: 0.45, steep: 1.5, crest: true, width: 11, low: -5, high: 12, out: 1.8, bed: 3.4, joint: 2.6 },
    { id: "slabs", shape: slabs, seed: 90, net: 1.6, gentle: 0, steep: 0.9, crest: true, width: 9, high: 4.6, bed: 1.7, joint: 3.4, count: 4 }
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
  /**
   * Numbers of points one after the other, three each; there is one at every index asked for.
   * @typedef {{ length: number, [index: number]: any }} Points
   */
  /**
   * Height of what is seen of the rock at (x, z) near height y, or null: edges
   * are worn and corners broke off. With feet, what carries feet at that height
   * instead: nothing above y, however far below. A steep face is no step up, but
   * it holds whoever is on it; else one would sink into the stone below its edge.
   * @param {Points} corners @param {number} x @param {number} z @param {number} y @param {number} [feet]
   */
  function surfaceAt(corners, x, z, y, feet) {
    var /** @type {number | null} */ best = null;
    pierced(corners, x, z, function (h, i) {
      if (best !== null && h <= best || h > (feet === undefined ? y + 0.7 : y) || feet === undefined && h <= y - 1.3) return;
      if (feet !== undefined) {
        var abx = corners[i + 3] - corners[i], aby = corners[i + 4] - corners[i + 1], abz = corners[i + 5] - corners[i + 2];
        var acx = corners[i + 6] - corners[i], acy = corners[i + 7] - corners[i + 1], acz = corners[i + 8] - corners[i + 2];
        var up = abz * acx - abx * acz;
        if (up <= (h > feet + 0.05 ? 0.35 : 0) * Math.hypot(aby * acz - abz * acy, up, abx * acy - aby * acx)) return;
      }
      best = h;
    });
    return best;
  }
  /**
   * Where on its ledge a plant has the most stone around it. Adds spot: { x, z,
   * top (height of the stone), fallX, fallZ (its slope), room (metres to the edge) },
   * or null where the rock broke away.
   */
  function settle(ledge, corners) {
    var E = 0.3, MOST = 0.85, spot = null;
    /* Only what lies around the ledge, for speed. */
    var close = [];
    for (var i = 0; i < corners.length; i += 9) {
      if (Math.min(corners[i], corners[i + 3], corners[i + 6]) < ledge.x + 2 && Math.max(corners[i], corners[i + 3], corners[i + 6]) > ledge.x - 2 &&
        Math.min(corners[i + 2], corners[i + 5], corners[i + 8]) < ledge.z + 2 && Math.max(corners[i + 2], corners[i + 5], corners[i + 8]) > ledge.z - 2.5) for (var k = 0; k < 9; k++) close.push(corners[i + k]);
    }
    function height(x, z) { return surfaceAt(close, x, z, ledge.y); }
    [0, -0.3, -0.6, -0.9].forEach(function (dz) {
      [0, -0.5, 0.5].forEach(function (dx) {
        if (spot && spot.room >= MOST) return;
        var x = ledge.x + dx, z = ledge.z + dz, top = height(x, z);
        if (top === null) return;
        var a = height(x - E, z), b = height(x + E, z), c = height(x, z - E), d = height(x, z + E);
        var fallX = a === null || b === null ? 0 : clamp((b - a) / (2 * E), -0.6, 0.6), fallZ = c === null || d === null ? 0 : clamp((d - c) / (2 * E), -0.6, 0.6), room = 0;
        for (var r = 0.25; r <= MOST + 0.01; r += 0.15) {
          for (var n = 0; n < 8; n++) {
            var ox = Math.cos(n * 0.785) * r, oz = Math.sin(n * 0.785) * r, h = height(x + ox, z + oz);
            if (h === null || Math.abs(h - top - ox * fallX - oz * fallZ) > 0.22) break;
          }
          if (n < 8) break;
          room = r;
        }
        if (!spot || room > spot.room) spot = { x: x, z: z, top: top, fallX: fallX, fallZ: fallZ, room: room };
      });
    });
    ledge.spot = spot;
  }
  /**
   * Visits the triangles above and below (x, z): visit(height, index).
   * @param {Points} corners @param {number} x @param {number} z @param {(h: number, i: number) => void} visit
   */
  function pierced(corners, x, z, visit) {
    for (var i = 0; i < corners.length; i += 9) {
      var ax = corners[i], az = corners[i + 2], bx = corners[i + 3], bz = corners[i + 5], cx = corners[i + 6], cz = corners[i + 8];
      if (x < Math.min(ax, bx, cx) || x > Math.max(ax, bx, cx) || z < Math.min(az, bz, cz) || z > Math.max(az, bz, cz)) continue;
      var area = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(area) < 1e-6) continue;
      var u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / area, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / area;
      if (u >= 0 && v >= 0 && u + v <= 1) visit(u * corners[i + 1] + v * corners[i + 4] + (1 - u - v) * corners[i + 7], i);
    }
  }
  /**
   * From where to where a block is solid above (x, z), or null beside it.
   * @param {number[]} corners @param {number} x @param {number} z @returns {number[] | null}
   */
  function spanAt(corners, x, z) {
    var low = 1e9, high = -1e9;
    pierced(corners, x, z, function (h) { low = Math.min(low, h); high = Math.max(high, h); });
    return high > low ? [low, high] : null;
  }
  /** The space a block takes up as drawn: turned, worn and skewed it reaches past its box. */
  function boundsOf(/** @type {Points} */ corners) {
    var b = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 };
    for (var i = 0; i < corners.length; i += 3) {
      b.x0 = Math.min(b.x0, corners[i]); b.x1 = Math.max(b.x1, corners[i]);
      b.y0 = Math.min(b.y0, corners[i + 1]); b.y1 = Math.max(b.y1, corners[i + 1]);
      b.z0 = Math.min(b.z0, corners[i + 2]); b.z1 = Math.max(b.z1, corners[i + 2]);
    }
    return b;
  }
  /**
   * Does a ray come through the space of a block before it is far metres long?
   * @param {any} b @param {Points} from @param {Points} way @param {number} far
   */
  function meets(b, from, way, far) {
    var low = /** @type {Points} */ ([b.x0, b.y0, b.z0]), high = /** @type {Points} */ ([b.x1, b.y1, b.z1]), near = 0;
    for (var a = 0; a < 3; a++) {
      var one = (low[a] - from[a]) / (way[a] || 1e-12), two = (high[a] - from[a]) / (way[a] || 1e-12);
      near = Math.max(near, Math.min(one, two)); far = Math.min(far, Math.max(one, two));
    }
    return near <= far;
  }
  /**
   * How far a ray gets until it enters the stone, at most far. Faces seen from
   * within do not count: whoever is in the stone for a moment sees out of it.
   * @param {Points} corners @param {Points} from @param {Points} way @param {number} far
   */
  function rayInto(corners, from, way, far) {
    for (var i = 0; i < corners.length; i += 9) {
      var ax = corners[i], ay = corners[i + 1], az = corners[i + 2];
      var ux = corners[i + 3] - ax, uy = corners[i + 4] - ay, uz = corners[i + 5] - az, vx = corners[i + 6] - ax, vy = corners[i + 7] - ay, vz = corners[i + 8] - az;
      var px = way[1] * vz - way[2] * vy, py = way[2] * vx - way[0] * vz, pz = way[0] * vy - way[1] * vx, det = ux * px + uy * py + uz * pz;
      if (det < 1e-9) continue;
      var tx = from[0] - ax, ty = from[1] - ay, tz = from[2] - az, u = (tx * px + ty * py + tz * pz) / det;
      if (u < 0 || u > 1) continue;
      var qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux, v = (way[0] * qx + way[1] * qy + way[2] * qz) / det;
      if (v < 0 || u + v > 1) continue;
      var hit = (vx * qx + vy * qy + vz * qz) / det;
      if (hit > 0 && hit < far) far = hit;
    }
    return far;
  }
  var made = null;
  /** All shapes: { kind, blocks, solids, ledges, reach (with what is buried), spread (sideways) }. */
  function build() {
    return made || (made = KINDS.map(function (kind) {
      var list = kind.shape(kind, source(kind.seed)), boxes = solids(list), reach = 0;
      boxes.forEach(function (b) { reach = Math.max(reach, Math.hypot(Math.max(-b.x0, b.x1), Math.max(Math.abs(b.z0), Math.abs(b.z1)))); });
      var spots = ledges(list, boxes), corners = /** @type {number[]} */ ([]), surfaces = list.map(function (b, i) {
        /** @type {number[]} */
        var own = [];
        blockTriangles(b, i, !!kind.crest, own);
        corners.push.apply(corners, own);
        return own;
      });
      spots.forEach(function (p) { settle(p, corners); });
      return { kind: kind, blocks: list, solids: boxes, surfaces: surfaces, bounds: surfaces.map(boundsOf), ledges: spots, reach: reach, spread: Math.min(reach, kind.width / 2) };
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
        for (var /** @type {any} */ at = first, m = Math.floor(r() * 5); at && m > 0; m--) {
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
    static within(c, b, x, z) { var p = CragField.into(c, x, z); return p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1; }
    /**
     * Would the body of someone standing at height y, from the knees to the head, be in the stone one sees?
     * @param {number} x @param {number} z @param {number} y @param {number} height
     */
    headIn(x, z, y, height) {
      var inside = false;
      this.drawn(x, z, 0, function (c, b, p, corners) {
        if (inside || c.y + b.y1 * c.size < y + 0.6 || c.y + b.y0 * c.size > y + height) return;
        var span = spanAt(corners, p.x, p.z);
        inside = !!span && c.y + Number(span[1]) * c.size > y + 0.6 && c.y + Number(span[0]) * c.size < y + height;
      });
      return inside;
    }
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
    /** Adds bottom and top of every block at (x, z) to a list. */
    column(x, z, list) {
      this.touching(x, z, 0, function (c, b) { list.push(c.y + b.y0 * c.size, c.y + b.y1 * c.size); });
      return list;
    }
    /** Does rock show above the ground (of height y) here? */
    covers(x, z, y, margin) { return this.touching(x, z, margin || 0, function (c, b) { return c.y + b.y1 * c.size > y + 0.05; }); }
    /** Highest rock here, or null. */
    topAt(x, z) { return this.floorAt(x, z, Infinity); }
    /**
     * Visits the blocks whose drawn stone may be at (x, z) or within r metres of it.
     * @param {number} x @param {number} z @param {number} r
     * @param {(crag: any, bounds: any, point: { x: number, z: number }, corners: number[]) => void} visit
     */
    drawn(x, z, r, visit) {
      var near = this.at(x, z);
      for (var i = 0; i < near.length; i++) {
        var c = near[i];
        if (c.gone || Math.hypot(c.x - x, c.z - z) > c.reach + 1.5 + r) continue;
        var p = CragField.into(c, x, z), s = r / c.size, shape = this.shapes[c.shape];
        for (var k = 0; k < shape.bounds.length; k++) {
          var b = shape.bounds[k];
          if (p.x > b.x0 - s && p.x < b.x1 + s && p.z > b.z0 - s && p.z < b.z1 + s) visit(c, b, p, shape.surfaces[k]);
        }
      }
    }
    /**
     * Rock that carries someone at height y, or null: the surface one sees,
     * turned and worn as drawn. The boxes are not asked, the stone reaches past
     * them and one would sink in there.
     * @param {number} x @param {number} z @param {number} y
     */
    floorAt(x, z, y) {
      var /** @type {number | null} */ best = null;
      this.drawn(x, z, 0, function (c, b, p, corners) {
        var feet = (y - c.y) / c.size, cap = feet + 0.6 / c.size;
        if (b.y0 > cap || best !== null && c.y + b.y1 * c.size <= best) return;
        var h = surfaceAt(corners, p.x, p.z, cap, feet);
        if (h !== null && (best === null || c.y + h * c.size > best)) best = c.y + h * c.size;
      });
      return best;
    }
    /**
     * Pushes a body of a radius out of the blocks between its knees and its head.
     * from: where it stood before the step. Then rock only holds the body up on the
     * side it came from and never throws it back: whoever climbs down a ledge has a
     * shoulder in the block next to it for a moment. from.ease: how far (metres)
     * such a shoulder may be eased out again.
     */
    resolve(x, z, y, radius, height, from) {
      function overhead(c, b) { return from && c.y + b.y0 * c.size > y + 0.6 && CragField.within(c, b, from.x, from.z); }
      /* An overhang the head is in already does not hold: the way out stays open. */
      function blocks(c, b) { return c.y + b.y1 * c.size > y + 0.6 && c.y + b.y0 * c.size < y + height && !overhead(c, b); }
      /* Caught inside a block: out by the shortest way, sliding and not in one leap. */
      if (from && this.touching(from.x, from.z, 0, blocks)) {
        var free = this.resolve(from.x, from.z, y, radius, height), far = Math.hypot(free.x - from.x, free.z - from.z), k = Math.min(1, 0.1 / (far || 1));
        return { x: from.x + (free.x - from.x) * k, z: from.z + (free.z - from.z) * k };
      }
      for (var round = 0; round < 4; round++) {
        var /** @type {any} */ hit = null;
        this.touching(x, z, radius, function (c, b, p) {
          if (!blocks(c, b)) return false;
          var r = radius / c.size, ways = [p.x - b.x0 + r, b.x1 + r - p.x, p.z - b.z0 + r, b.z1 + r - p.z], least = 0, k;
          if (from) {
            var f = CragField.into(c, from.x, from.z), out = [b.x0 - f.x, f.x - b.x1, b.z0 - f.z, f.z - b.z1];
            for (k = 1; k < 4; k++) if (out[k] > out[least]) least = k;
            ways[least] -= Math.max(0, r - out[least] - (from.ease || 0) / c.size);
          } else for (k = 1; k < 4; k++) if (k !== 2 && ways[k] < ways[least]) least = k;   // never deeper into the mountain
          if (ways[least] < 1e-6) return false;
          hit = CragField.outOf(c, p.x + (least === 0 ? -ways[0] : least === 1 ? ways[1] : 0), p.z + (least === 2 ? -ways[2] : least === 3 ? ways[3] : 0));
          return true;
        });
        if (!hit) return { x: x, z: z };
        x = hit.x; z = hit.z;
      }
      /* Wedged between blocks: no step at all. */
      return from ? { x: from.x, z: from.z } : { x: x, z: z };
    }
    /**
     * Free way of a ray in metres, at most limit: up to the stone one sees, not
     * to the corners of boxes that stand out into the air.
     * @param {number} x @param {number} y @param {number} z @param {number} dx @param {number} dy @param {number} dz @param {number} limit
     */
    sight(x, y, z, dx, dy, dz, limit) {
      var best = limit + 0.4, seen = new Set(), steps = Math.ceil(limit / (CELL / 2));
      for (var n = 0; n <= steps; n++) {
        var near = this.at(x + dx * limit * n / (steps || 1), z + dz * limit * n / (steps || 1));
        for (var i = 0; i < near.length; i++) {
          var c = near[i], shape = this.shapes[c.shape];
          if (c.gone || seen.has(c)) continue;
          seen.add(c);
          if (Math.hypot(c.x - x, c.z - z) > c.reach + 1.5 + limit) continue;
          /* The ray in the crag's own space; its length stays in metres. */
          var o = CragField.into(c, x, z), from = [o.x, (y - c.y) / c.size, o.z], way = [(dx * c.cos - dz * c.sin) / c.size, dy / c.size, (dx * c.sin + dz * c.cos) / c.size];
          for (var k = 0; k < shape.bounds.length; k++) if (meets(shape.bounds[k], from, way, best)) best = rayInto(shape.surfaces[k], from, way, best);
        }
      }
      /* A little before the stone, or the picture would cut into it. */
      return Math.min(limit, Math.max(0.3, best - 0.4));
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
  /** One block as triangles: rounded, chipped and rough. free: it stands in the open and is seen from all sides. */
  function blockTriangles(b, index, free, out) {
    var h = [b.hx, b.hy, b.hz], r = source(900 + index * 13), c = Math.cos(b.turn), s = Math.sin(b.turn), cd = Math.cos(b.dip), sd = Math.sin(b.dip);
    var cuts = [];
    for (var k = 0; k < 6; k++) {
      /* Corners that broke off, mostly at the front. */
      var n = [r() < 0.5 ? -1 : 1, r() < 0.65 ? 1 : -1, r() < 0.8 ? 1 : 0.1].map(function (v) { return v * (0.35 + r() * 0.65); }), len = Math.hypot(n[0], n[1], n[2]);
      n = n.map(function (v) { return v / len; });
      var most = Math.abs(n[0]) * h[0] + Math.abs(n[1]) * h[1] + Math.abs(n[2]) * h[2];
      cuts.push([n[0], n[1], n[2], most - (0.15 + 0.95 * r() * r()) * Math.min(h[0], h[1], 2.2)]);
    }
    var skew = [(r() - 0.5) * 0.44, (r() - 0.6) * 0.34, (r() - 0.5) * 0.30], bevel = Math.min(0.05 + 0.17 * r(), h[1] * 0.35);
    function place(p) {
      var x = p[0], y = p[1], z = p[2];
      /* Rounded edges: the inner box plus a ball. */
      var q = [x, y, z].map(function (v, a) { return clamp(v, -h[a] + bevel, h[a] - bevel); }), dx = x - q[0], dy = y - q[1], dz = z - q[2], d = Math.hypot(dx, dy, dz);
      if (d > bevel) { x = q[0] + dx / d * bevel; y = q[1] + dy / d * bevel; z = q[2] + dz / d * bevel; }
      cuts.forEach(function (cut) {
        var over = x * cut[0] + y * cut[1] + z * cut[2] - cut[3];
        if (over > 0) { x -= cut[0] * over; y -= cut[1] * over; z -= cut[2] * over; }
      });
      x += y * skew[0]; z += y * skew[1] + x * skew[2];
      var tx = x * c + z * s, tz = z * c - x * s;
      x = b.x + tx * cd - y * sd; y = b.y + tx * sd + y * cd; z = b.z + tz;
      x += rough(z, y, x); y += rough(x + 5, z, y) * 0.6; z += rough(x, y, z + 3) * 1.4;
      out.push(x, y, z);
    }
    /* Faces: axis, side, and the two axes along it. */
    [[2, 1, 0, 1], [1, 1, 2, 0], [0, 1, 1, 2], [0, -1, 2, 1], [1, -1, 0, 2], [2, -1, 1, 0]].forEach(function (f) {
      var u = f[2], v = f[3], nu = clamp(Math.round(h[u] * 2 / 1.25), 2, 5), nv = clamp(Math.round(h[v] * 2 / 1.25), 2, 5);
      /* The far half of tops and sides is inside the mountain; only on a ridge it may show.
         Faces that meet need the same points along their edge, or a gap opens there. */
      if (!free) {
        if (u === 2) nu = 2; if (v === 2) nv = 2;
      }
      function point(i, j) {
        var p = [0, 0, 0];
        p[f[0]] = f[1] * h[f[0]]; p[u] = (i / nu * 2 - 1) * h[u]; p[v] = (j / nv * 2 - 1) * h[v];
        /* Bevels need points close to the edges; depth counts only near the front. */
        if (i > 0 && i < nu && (nu < 3 || i === 1 || i === nu - 1)) p[u] = (i < nu / 2 ? -1 : 1) * Math.max(0, h[u] - Math.min(h[u] * 0.6, 0.42)) * (nu === 2 ? 0 : 1);
        if (j > 0 && j < nv && (nv < 3 || j === 1 || j === nv - 1)) p[v] = (j < nv / 2 ? -1 : 1) * Math.max(0, h[v] - Math.min(h[v] * 0.6, 0.42)) * (nv === 2 ? 0 : 1);
        return p;
      }
      for (var i = 0; i < nu; i++) for (var j = 0; j < nv; j++) {
        var a = point(i, j), b2 = point(i + 1, j), c2 = point(i + 1, j + 1), d2 = point(i, j + 1);
        [a, b2, c2, a, c2, d2].forEach(place);
      }
    });
  }
  /** Front of a block at a spot of the face, or null beside it; way -1: its back. */
  function frontOf(b, x, y, way) {
    var dx = x - b.x, dy = y - b.y, cd = Math.cos(b.dip), sd = Math.sin(b.dip), c = Math.cos(b.turn), s = Math.sin(b.turn);
    var along = (dx * cd + dy * sd - way * b.hz * s) / c, up = dy * cd - dx * sd, inside = Math.min(b.hx - Math.abs(along), b.hy - Math.abs(up));
    /* The joints between the blocks are closed; edges are a little worn. */
    if (inside < -0.14) return null;
    var worn = Math.max(0, 1 - Math.max(0, inside) / 0.5);
    return b.z + way * (b.hz * c - 0.3 * worn * worn) - along * s;
  }
  /**
   * The skin for the distance: the blocks seen from the front as a relief, with
   * one point per mesh of a net, put where the relief bends most. So the
   * triangles follow the real edges and no two are alike.
   */
  function skinTriangles(shape, out) {
    var FINE = 0.4, k = shape.kind, free = !!k.crest, net = k.net, blocks = shape.blocks, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    blocks.forEach(function (b) {
      var w = Math.abs(Math.cos(b.dip)) * b.hx + Math.abs(Math.sin(b.dip)) * b.hy, h = Math.abs(Math.sin(b.dip)) * b.hx + Math.abs(Math.cos(b.dip)) * b.hy;
      x0 = Math.min(x0, b.x - w); x1 = Math.max(x1, b.x + w); y0 = Math.min(y0, b.y - h); y1 = Math.max(y1, b.y + h);
    });
    x0 -= net; y0 -= net;
    var per = net / FINE, cols = Math.ceil((x1 - x0) / net) + 2, rows = Math.ceil((y1 - y0) / net) + 2, nx = Math.ceil(cols * per) + 1, ny = Math.ceil(rows * per) + 1;
    function relief(way) {
      var z = new Float32Array(nx * ny).fill(NaN);
      for (var j = 0; j < ny; j++) for (var i = 0; i < nx; i++) {
        var x = x0 + i * FINE, y = y0 + j * FINE, best = null;
        for (var n = 0; n < blocks.length; n++) {
          var at = frontOf(blocks[n], x, y, way);
          if (at !== null && (best === null || (at - best) * way > 0)) best = at;
        }
        if (best !== null) z[j * nx + i] = best + rough(x, y, best + 3) * 1.4;
      }
      return z;
    }
    var front = relief(1), back = free ? relief(-1) : null;
    function read(z, i, j) { return i < 0 || j < 0 || i >= nx || j >= ny ? NaN : z[j * nx + i]; }
    /* The point of every mesh: { x, y, z, rim } or null where there is no rock. */
    function points(z) {
      var list = [];
      for (var j = 0; j <= rows; j++) for (var i = 0; i <= cols; i++) {
        var ci = Math.round(i * per), cj = Math.round(j * per), reach = Math.round(per * 0.4), best = null, most = -1, rim = null, least = 1e9;
        for (var b = -reach * 2; b <= reach * 2; b++) for (var a = -reach * 2; a <= reach * 2; a++) {
          var h = read(z, ci + a, cj + b);
          if (h !== h) continue;
          var far = Math.hypot(a, b);
          if (far < least) { least = far; rim = [ci + a, cj + b, h]; }
          if (Math.abs(a) > reach || Math.abs(b) > reach) continue;
          var bend = 0;
          [[2, 0], [0, 2], [2, 2], [2, -2]].forEach(function (d) {
            var p = read(z, ci + a + d[0], cj + b + d[1]), q = read(z, ci + a - d[0], cj + b - d[1]);
            if (p === p && q === q) bend = Math.max(bend, Math.abs(h - (p + q) / 2) * (h * 2 > p + q ? 1.25 : 1));
          });
          bend -= 0.04 * far;
          if (bend > most) { most = bend; best = [ci + a, cj + b, h]; }
        }
        var middle = read(z, ci, cj), take = middle === middle ? best || rim : rim;
        list.push(take ? { x: x0 + take[0] * FINE, y: y0 + take[1] * FINE, z: take[2], rim: middle !== middle } : null);
      }
      return list;
    }
    var /** @type {any} */ skin = points(front), /** @type {any} */ behind = back && points(back), faces = [];
    function weave(list) {
      function triangle(a, b, c) {
        var p = list[a], q = list[b], o = list[c];
        if (!p || !q || !o || (q.x - p.x) * (o.y - p.y) - (q.y - p.y) * (o.x - p.x) < 0.02) return;
        /* Between points of the rim there may be a gap or a thin piece of rock. */
        if (p.rim && q.rim && o.rim) {
          var h = read(front, Math.round(((p.x + q.x + o.x) / 3 - x0) / FINE), Math.round(((p.y + q.y + o.y) / 3 - y0) / FINE));
          if (h !== h) return;
        }
        faces.push([a, b, c]);
      }
      for (var j = 0; j < rows; j++) for (var i = 0; i < cols; i++) {
        var a = j * (cols + 1) + i, b = a + 1, d = a + cols + 1, c = d + 1, A = list[a], B = list[b], C = list[c], D = list[d];
        /* The fold runs along the smaller step. */
        if (A && C && (!B || !D || Math.abs(A.z - C.z) < Math.abs(B.z - D.z))) { triangle(a, b, c); triangle(a, c, d); }
        else { triangle(a, b, d); triangle(b, c, d); }
      }
    }
    weave(skin);
    function add(p, z) { out.push(p.x, p.y, z); }
    /* The back lies under the same net; elsewhere it is inside the mountain. */
    function deep(i) { return !free ? skin[i].z - 5 : behind[i] ? Math.min(behind[i].z, skin[i].z - 0.3) : skin[i].z - 1.5; }
    var edges = new Map();
    faces.forEach(function (f) {
      f.forEach(function (i) { add(skin[i], skin[i].z); });
      if (behind) [f[0], f[2], f[1]].forEach(function (i) { add(skin[i], deep(i)); });
      f.forEach(function (i, k) {
        var j = f[(k + 1) % 3], other = j + ":" + i;
        if (!edges.delete(other)) edges.set(i + ":" + j, [i, j]);
      });
    });
    /* Tops and sides close the skin; undersides nobody sees from afar. */
    edges.forEach(function (edge) {
      var i = edge[0], j = edge[1], a = skin[i], b = skin[j];
      if (!free && b.x - a.x > Math.abs(b.y - a.y)) return;
      add(a, a.z); add(b, deep(j)); add(b, b.z);
      add(a, a.z); add(a, deep(i)); add(b, deep(j));
    });
  }
  /** Mesh of a shape: for close by, or its skin for the distance. */
  function geometry(THREE, shape, close, crease) {
    var out = [];
    if (close) shape.blocks.forEach(function (b, i) { blockTriangles(b, i, !!shape.kind.crest, out); });
    else skinTriangles(shape, out);
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
    crease(THREE, g, 0.72);
    return g;
  }

  var api = { KINDS: KINDS, build: build, plan: plan, CragField: CragField, geometry: geometry };
  InselAdventure.Crags = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
