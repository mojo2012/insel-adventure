/**
 * Insel Adventure - the great old places.
 *
 * Temple of the sun, mountain fortress, abandoned fishing village and the
 * wreck of the "Morgenstern". Every builder gets a site: a Kit working in the
 * frame of the place, and solid() for floors, stairs and walls, so what one
 * sees and what one walks on come from the same numbers. Metres.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp, smooth = MathUtils.smooth;

  var CLAY = [0.36, 0.17, 0.09], CLAY2 = [0.42, 0.27, 0.15], GOLD = [0.95, 0.66, 0.22];
  var BAMBOO = [0.74, 0.62, 0.42], GREY = [0.60, 0.56, 0.50], DARK = [0.40, 0.33, 0.27], ROPE = [0.42, 0.34, 0.21];

  function wave(s, seed) { return 0.5 + 0.28 * Math.sin(s * 0.9 + seed) + 0.22 * Math.sin(s * 2.3 + seed * 1.7); }

  /* ---------- Masonry ---------- */
  /**
   * Wall of hewn blocks from [x0, z0] to [x1, z1]. o: y, h, thick, course,
   * length (of a block), ruin (0..1 share the top has lost), wild, gaps
   * [{ at, half, h }] with sides leaning inward as the old builders liked it.
   */
  function wall(site, x0, z0, x1, z1, o) {
    var kit = site.kit, r = kit.r, dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), rot = Math.atan2(-dz, dx);
    var course = o.course || 0.55, rows = Math.max(1, Math.round(o.h / course)), gaps = o.gaps || [], seed = r() * 9, y0 = o.y || 0, thick = o.thick || 0.8;
    course = o.h / rows;
    function top(s) { return o.h * (1 - (o.ruin || 0) * wave(s, seed)); }
    function place(a, b, y, height, tone) {
      var s = (a + b) / 2;
      kit.block(x0 + dx * s / len, y0 + y, z0 + dz * s / len, (b - a) / 2 - 0.006, height / 2 - 0.004, thick / 2 * (0.96 + r() * 0.06), rot, 0.045, { wild: o.wild || 0.05, tone: tone || o.tone, mat: o.mat });
    }
    for (var row = 0; row < rows; row++) {
      var y = (row + 0.5) * course, /** @type {number[][]} */ cuts = [[0, len]];
      gaps.forEach(function (g) {
        var over = y - g.h, half = over < 0 ? g.half * (1 - 0.20 * y / g.h) : over < course ? g.half + 0.32 : 0;
        if (!half) return;
        if (over >= 0) place(g.at - half, g.at + half, y, course);
        cuts = cuts.reduce(function (list, c) {
          if (g.at + half <= c[0] || g.at - half >= c[1]) return list.concat([c]);
          return list.concat([[c[0], g.at - half], [g.at + half, c[1]]].filter(function (p) { return p[1] - p[0] > 0.08; }));
        }, /** @type {number[][]} */ ([]));
      });
      cuts.forEach(function (c) {
        var at = c[0], first = true;
        while (at < c[1] - 0.01) {
          var l = (o.length || 1.0) * (0.65 + r() * 0.7);
          if (first && row % 2) l *= 0.5;
          first = false;
          if (c[1] - at - l < 0.3) l = c[1] - at;
          if (y < top(at + l / 2) || row === 0) place(at, at + l, y, course);
          at += l;
        }
      });
    }
    /* Solid parts between the gaps, as high as the ruin still stands. */
    var points = [0, len];
    gaps.forEach(function (g) { points.push(g.at - g.half * 0.92, g.at + g.half * 0.92); });
    points.sort(function (a, b) { return a - b; });
    for (var i = 0; i + 1 < points.length; i++) {
      var middle = (points[i] + points[i + 1]) / 2, gap = gaps.filter(function (g) { return Math.abs(middle - g.at) < g.half * 0.9; })[0];
      var parts = Math.max(1, Math.round((points[i + 1] - points[i]) / (o.ruin ? 2.5 : 50)));
      for (var k = 0; k < parts; k++) {
        var a = mix(points[i], points[i + 1], k / parts), b = mix(points[i], points[i + 1], (k + 1) / parts), s = (a + b) / 2;
        if (b - a < 0.02) continue;
        site.solid(x0 + dx * s / len, z0 + dz * s / len, (b - a) / 2, thick / 2, rot, y0 + (gap ? gap.h : -0.6), y0 + Math.max(gap ? gap.h + course : 0.3, top(s)));
      }
    }
  }
  /** Floor of flags or a flat roof; keep(x, z) leaves holes. */
  function flags(site, x0, z0, x1, z1, y, thick, size, o) {
    o = o || {};
    var kit = site.kit, nx = Math.max(1, Math.round((x1 - x0) / size)), nz = Math.max(1, Math.round((z1 - z0) / size)), hx = (x1 - x0) / nx / 2, hz = (z1 - z0) / nz / 2;
    for (var i = 0; i < nx; i++) for (var k = 0; k < nz; k++) {
      var x = x0 + (2 * i + 1) * hx, z = z0 + (2 * k + 1) * hz;
      if (o.keep && !o.keep(x, z)) continue;
      kit.block(x, y - thick / 2 + (kit.r() - 0.5) * 0.03, z, hx - 0.01, thick / 2, hz - 0.01, 0, 0.03, { wild: o.wild || 0.04, tone: o.tone || 0.95 });
    }
  }
  function rubble(site, x, z, radius, count, size) {
    var kit = site.kit;
    for (var i = 0; i < count; i++) {
      var a = kit.r() * 6.28, d = Math.sqrt(kit.r()) * radius, s = size * (0.35 + kit.r() * 0.75), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      kit.block(px, site.ground(px, pz) + s * 0.28, pz, s, s * 0.55, s * 0.7, kit.r() * 3, 0.06, { wild: 0.16, tiltX: (kit.r() - 0.5) * 0.7, tiltZ: (kit.r() - 0.5) * 0.7 });
    }
  }
  function growth(site, x, z, radius, count, size, y) {
    var kit = site.kit;
    for (var i = 0; i < count; i++) {
      var a = kit.r() * 6.28, d = Math.sqrt(kit.r()) * radius, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, s = size * (0.5 + kit.r() * 0.8);
      kit.shrub(px, (y == null ? site.ground(px, pz) : y) + s * 0.25, pz, s, [0xd6ecba, 0xbfe0ae, 0xe8f4d2][Math.floor(kit.r() * 3)]);
    }
  }
  /** Standing stone with reliefs on both broad sides. */
  function stele(site, x, z, h, rot, tilt) {
    var kit = site.kit, y = site.ground(x, z), c = Math.cos(rot), s = Math.sin(rot);
    kit.block(x, y + 0.12, z, 0.95, 0.24, 0.65, rot, 0.05, { wild: 0.05 });
    kit.block(x, y + h / 2 + 0.2, z, 0.62, h / 2, 0.26, rot, 0.08, { wild: 0.05, tiltZ: tilt || 0 });
    if (!tilt) [0, Math.PI].forEach(function (t) { for (var i = 0; i < 2; i++) kit.relief(x + s * 0.285 * (t ? -1 : 1), y + 0.2 + h * (0.28 + i * 0.42), z + c * 0.285 * (t ? -1 : 1), 0.95, h * 0.38, rot + t, 1); });
    site.solid(x, z, 0.65, 0.3, rot, y - 0.5, y + h);
  }

  /* ---------- Temple of the sun ---------- */
  var TIERS = 5, TIER = 2.3, BASE = 16, BACK = 2;
  function temple(site) {
    var kit = site.kit, r = kit.r, i, k, side, top = TIERS * TIER, x, z;
    for (i = 0; i < TIERS; i++) {
      var half = BASE - i * BACK, y = i * TIER;
      site.solid(0, 0, half, half, 0, y - (i ? 0 : 1.5), y + TIER);
      /* Solid core: the tiers are a filled pyramid, not a shell. The wall
         blocks below skip their inner face, so without this the inside is a
         hollow void behind every lost block and the stair gap, while the
         solid box above already treats it as filled. The core face sits
         inside the wall blocks and its top just under the ledge, so the
         terrace one walks on is the top of the fill. */
      kit.block(0, y + TIER / 2 - 0.26, 0, half - 0.55, TIER / 2 + 0.25, half - 0.55, 0, 0.05, { tone: 0.82 });
      for (side = 0; side < 4; side++) {
        var c = Math.round(Math.cos(side * Math.PI / 2)), s = Math.round(Math.sin(side * Math.PI / 2));
        for (var row = 0; row < 3; row++) {
          var at = -half, out = row === 2 ? 0.16 : row === 0 ? 0.08 : 0;
          while (at < half - 0.01) {
            var l = 0.9 + r() * 0.8;
            if (half - at - l < 0.4) l = half - at;
            var m = at + l / 2, lost = row === 2 && wave(m + side * 9, i * 3.1) < 0.14;
            if (!lost && !(side === 0 && Math.abs(m) < 2.2)) kit.block(m * c + (half - 0.4 + out) * s, y + (row + 0.5) * TIER / 3, -m * s + (half - 0.4 + out) * c, l / 2 - 0.006, TIER / 6 - 0.004, 0.4, side * Math.PI / 2, 0.05, { wild: 0.06, skip: "4" });
            at += l;
          }
        }
        /* Carved panels along the middle course. */
        for (k = -2; k <= 2; k++) {
          m = k * half * 0.38;
          if (side === 0 && Math.abs(m) < 4) continue;
          if (r() < 0.8) kit.relief(m * c + (half + 0.035) * s, y + TIER * 0.48, -m * s + (half + 0.035) * c, 1.5, 0.86, side * Math.PI / 2, 2);
        }
        /* Ledge on top. */
        for (m = -half + 1; m < half; m += 1.6) kit.block(m * c + (half - 1.1) * s, y + TIER - 0.05, -m * s + (half - 1.1) * c, 0.79, 0.07, 1.15, side * Math.PI / 2, 0.03, { wild: 0.05, tone: 0.92 });
        if (i < 4) for (k = 0; k < 4; k++) { m = (r() - 0.5) * 2 * half; if (side || Math.abs(m) > 4) { if (r() < 0.6) kit.shrub(m * c + (half - 0.8) * s, y + TIER + 0.2, -m * s + (half - 0.8) * c, 0.4 + r() * 0.8, r() < 0.5 ? 0xd6ecba : 0xc2e2a4); else kit.vine(m * c + (half + 0.18) * s, y + TIER, -m * s + (half + 0.18) * c, 1 + r() * 1.6, side * Math.PI / 2); } }
      }
    }
    flags(site, -7.4, -7.4, 7.4, 7.4, top + 0.02, 0.2, 1.5);

    /* The great stairs. */
    var steps = 36, run = 10 / steps, rise = top / steps;
    for (i = 0; i < steps; i++) for (k = -1; k <= 1; k++) if (r() > 0.012 || i > 30) kit.block(k * 1.6 + (r() - 0.5) * 0.03, top - (i + 0.5) * rise, 8 + (i + 0.5) * run - 0.15, 0.79, rise / 2 + 0.02, run / 2 + 0.17, 0, 0.03, { wild: 0.05, skip: "24", tone: 0.96 });
    site.solid(0, 13, 2.5, 5, 0, -1, top, -0.05);
    /* Fill under the foot of the stairs, in front of the lowest tier: the
       tier cores fill under the rest of the flight, step for step. */
    for (i = 0; i < 4; i++) {
      var footZ = 16.3 + i * 0.5, footTop = top * (18 - footZ) / 10 - 0.12;
      kit.block(0, (footTop - 0.5) / 2, footZ, 2.4, (footTop + 0.5) / 2, 0.27, 0, 0.04, { tone: 0.85 });
    }
    [-1, 1].forEach(function (d) {
      for (i = 0; i < 9; i++) { var f = (i + 0.5) / 9; kit.block(d * 2.85, top * (1 - f) + 0.12, 8 + 10 * f, 0.36, 0.42, 0.86, 0, 0.06, { wild: 0.05, tiltX: 0.855 }); }
      /* Heads of the feathered snake at the foot. */
      kit.block(d * 2.85, 0.75, 18.6, 0.55, 0.62, 0.85, 0, 0.14, { wild: 0.06 }); kit.block(d * 2.85, 0.42, 19.6, 0.42, 0.22, 0.50, 0, 0.09, { wild: 0.05 }); kit.block(d * 2.85, 0.98, 19.6, 0.46, 0.24, 0.55, 0, 0.10, { wild: 0.05, tiltX: -0.16 });
      [-1, 1].forEach(function (e) { kit.block(d * 2.85 + e * 0.47, 1.12, 19.0, 0.10, 0.16, 0.16, 0, 0.05, { tone: 0.6 }); kit.block(d * 2.85 + e * 0.25, 0.70, 20.0, 0.05, 0.14, 0.05, 0, 0.02, { tone: 1.2 }); });
      for (i = 0; i < 6; i++) kit.block(d * 2.85 + (i - 2.5) * 0.26, 1.55 + 0.1 * Math.sin(i * 0.63), 18.1, 0.11, 0.42, 0.10, 0, 0.04, { tiltZ: -(i - 2.5) * 0.13 });
      site.solid(d * 2.85, 19, 0.6, 1.1, 0, -1, 1.4);
    });

    /* House on the top: a hall in front, the closed chamber behind. */
    var w = { y: top, h: 3.4, thick: 0.8, course: 0.48, length: 0.95 };
    function make(o) { return Object.assign({}, w, o); }
    wall(site, -6, 2, 6, 2, make({ gaps: [{ at: 2.4, half: 0.72, h: 2.3 }, { at: 6, half: 0.95, h: 2.5 }, { at: 9.6, half: 0.72, h: 2.3 }] }));
    wall(site, -5.6, -6, -5.6, 1.6, make({})); wall(site, 5.6, -6, 5.6, 1.6, make({}));
    wall(site, -5.2, -5.6, 5.2, -5.6, make({}));
    wall(site, -5.2, -1.9, 5.2, -1.9, make({ gaps: [{ at: 5.2, half: 0.95, h: 2.4 }] }));
    flags(site, -6.4, -6.4, 6.4, 2.6, top + 3.82, 0.42, 1.45, { keep: function (x, z) { return !(x < -2.6 && z > 0.2 && x > -5) && !(x > 3.4 && z < -1.8 && z > -3.4); } });
    site.solid(0, -4.2, 6.2, 2.2, 0, top + 3.42, top + 3.84); site.solid(1.8, 0.4, 4.4, 2.2, 0, top + 3.42, top + 3.84); site.solid(-5.4, 0.4, 0.8, 2.2, 0, top + 3.42, top + 3.84);
    for (x = -5.4; x < 6; x += 1.35) if (Math.abs(x) > 0.2) kit.relief(x, top + 2.98, 2.43, 1.2, 0.72, 0, 1);
    [-1, 1].forEach(function (d) { for (z = -5; z < 2; z += 1.4) kit.relief(d * 6.03, top + 2.9, z, 1.2, 0.8, d * Math.PI / 2, 1); });
    /* Open-work comb on the roof. */
    wall(site, -4.6, -2.6, 4.6, -2.6, { y: top + 3.84, h: 3.1, thick: 0.7, course: 0.52, length: 0.8, ruin: 0.35, gaps: [{ at: 1.6, half: 0.32, h: 1.9 }, { at: 3.6, half: 0.32, h: 1.9 }, { at: 5.6, half: 0.32, h: 1.9 }, { at: 7.6, half: 0.32, h: 1.9 }] });
    for (i = 0; i < 6; i++) kit.vine(-5 + i * 2 + r(), top + 3.6, 2.68, 0.8 + r() * 1.9, 0);
    /* Seat of the ruler in the hall, treasure in the chamber. */
    [-3.8, 3.8].forEach(function (d) { kit.block(d, top + 0.32, -0.9, 0.9, 0.32, 0.45, 0, 0.06); kit.relief(d, top + 0.32, -0.43, 1.4, 0.5, 0, 1); });
    kit.block(0, top + 0.5, -4.5, 1.25, 0.5, 0.55, 0, 0.06, { wild: 0.04 }); kit.block(0, top + 1.05, -4.5, 1.42, 0.09, 0.68, 0, 0.04, { wild: 0.03 });
    for (i = -1; i <= 1; i++) kit.relief(i * 0.8, top + 0.5, -3.94, 0.74, 0.74, 0, 1);
    site.solid(0, -4.5, 1.4, 0.66, 0, top, top + 1.14);
    [[-4.4, -4.6], [-3.6, -5.0], [4.5, -4.7], [3.7, -2.9], [-4.6, -2.8]].forEach(function (p, n) { kit.pot(p[0], top, p[1], 1.0 + 0.3 * (n % 2), n % 2 ? CLAY : CLAY2, { broken: n === 3 }); });
    for (i = 0; i < 44; i++) { x = (r() - 0.5) * 7; z = -3.2 - r() * 2; if (Math.abs(x) > 1.6) kit.pot(x, top + 0.03, z, 0.08 + r() * 0.12, GOLD, { mat: "gold", bands: false, tilt: r() * 1.5 }); }
    [-2.4, 2.4].forEach(function (d) { kit.pot(d, top, -4.9, 1, GOLD, { mat: "gold", bands: false, profile: [[0.02, 0], [0.16, 0], [0.18, 0.04], [0.06, 0.12], [0.05, 0.62], [0.20, 0.78], [0.27, 0.98], [0.25, 0.97], [0.05, 0.80]] }); });
    kit.block(0, top + 2.35, -5.13, 0.02, 0.02, 0.02, 0, 0.005);
    kit.pot(0, top + 2.3, -5.16, 3.2, GOLD, { mat: "gold", bands: false, tilt: Math.PI / 2, turn: 0, profile: [[0.001, 0.03], [0.10, 0.03], [0.11, 0.045], [0.13, 0.02], [0.20, 0.018], [0.21, 0.0]] });

    /* Square before the temple. */
    for (i = 0; i < 90; i++) { x = (r() - 0.5) * 22; z = 20.5 + r() * 15; if (r() < 0.75) kit.block(x, site.ground(x, z) - 0.02, z, 0.55 + r() * 0.5, 0.07, 0.5 + r() * 0.4, 0.05 * (r() - 0.5), 0.03, { wild: 0.10, tone: 0.9 }); }
    stele(site, -7, 24, 3.1, 0.12); stele(site, 7, 24, 2.7, -0.1); stele(site, -8.2, 31, 2.4, 0.2, 0.22); stele(site, 8.4, 31.5, 3.3, -0.2);
    [-1, 1].forEach(function (d) {
      var gx = d * 25, g = site.ground(gx, 6);
      wall(site, gx, -9, gx, 15, { y: g - 0.2, h: 3.2, thick: 1.0, course: 0.55, length: 1.1, ruin: 0.75, gaps: [{ at: 7, half: 0.8, h: 2.2 }, { at: 17, half: 0.8, h: 2.2 }] });
      wall(site, gx + d * 5.4, -9, gx + d * 5.4, 15, { y: g - 0.2, h: 3.0, thick: 1.0, course: 0.55, length: 1.1, ruin: 0.85 });
      wall(site, gx + d * 0.5, -9.4, gx + d * 5.4, -9.4, { y: g - 0.2, h: 2.8, thick: 0.9, ruin: 0.6 }); wall(site, gx + d * 0.5, 15.4, gx + d * 5.4, 15.4, { y: g - 0.2, h: 2.8, thick: 0.9, ruin: 0.8 });
      rubble(site, gx + d * 2.7, 3, 7, 26, 0.45); growth(site, gx + d * 2.7, 3, 9, 12, 1.0);
      /* Pillars of a colonnade, some down. */
      for (k = 0; k < 5; k++) {
        z = 20 + k * 3.6; x = d * 14; g = site.ground(x, z);
        var drums = [4, 2, 5, 1, 3][(k + (d > 0 ? 2 : 0)) % 5];
        for (i = 0; i < drums; i++) kit.block(x + (r() - 0.5) * 0.06, g + 0.38 + i * 0.75, z, 0.46, 0.37, 0.46, r() * 0.2, 0.10, { wild: 0.05 });
        for (i = drums; i < 5; i++) kit.block(x + d * (1.2 + (i - drums) * 0.95), g + 0.36, z + (r() - 0.5) * 0.7, 0.46, 0.37, 0.46, r(), 0.10, { wild: 0.06, tiltZ: 1.4 });
        site.solid(x, z, 0.5, 0.5, 0, g - 0.5, g + drums * 0.75);
      }
    });
    rubble(site, -13, 19, 4, 14, 0.5); rubble(site, 15, -17, 5, 18, 0.5); rubble(site, -17, -15, 5, 14, 0.5);
    growth(site, 0, -20, 14, 16, 1.2); growth(site, -19, 0, 5, 8, 1.1); growth(site, 19, 4, 5, 8, 1.1);

    /* The gate with three round hollows; sinks when all discs are found. */
    site.gate(0, -1.9, top, function (g) {
      g.block(0, 1.24, 0, 0.97, 1.24, 0.20, 0, 0.05, { wild: 0.02, tone: 0.85 });
      [[-0.45, 1.35], [0.45, 1.35], [0, 1.95]].forEach(function (p) {
        g.pot(p[0], p[1], 0.20, 1, [0.20, 0.18, 0.15], { bands: false, tilt: Math.PI / 2, turn: 0, profile: [[0.001, 0.012], [0.21, 0.012], [0.21, 0.035], [0.26, 0.03], [0.28, 0]] });
      });
      g.relief(0, 0.55, 0.215, 1.5, 0.75, 0, 2);
    });
  }

  /* ---------- Mountain fortress ---------- */
  function fortress(site) {
    var kit = site.kit, i, o = { h: 3.0, thick: 1.1, course: 0.62, length: 1.05, wild: 0.13, ruin: 0.45, y: -0.1, tone: 0.9 };
    function make(p) { return Object.assign({}, o, p); }
    /* Ring wall, gate towards the slope. */
    wall(site, -15, 12, 15, 12, make({ gaps: [{ at: 15, half: 1.0, h: 2.45 }], h: 3.3, ruin: 0.3 }));
    wall(site, -15, -12, -15, 11.5, make({ ruin: 0.6 })); wall(site, 15, -12, 15, 11.5, make({ ruin: 0.55 })); wall(site, -14.5, -12, 14.5, -12, make({ ruin: 0.35 }));
    kit.relief(0, 2.85, 12.58, 1.7, 0.6, 0, 1);
    /* Upper terrace with stairs, a place for the sun. */
    wall(site, -14.4, -3, 14.4, -3, { h: 1.5, thick: 0.8, course: 0.5, length: 0.95, wild: 0.12, y: 0, gaps: [{ at: 14.4, half: 1.5, h: 9 }], tone: 0.9 });
    site.solid(-8, -7.3, 6.5, 4.4, 0, -0.5, 1.5); site.solid(8, -7.3, 6.5, 4.4, 0, -0.5, 1.5); site.solid(0, -7.9, 1.6, 3.7, 0, -0.5, 1.5);
    flags(site, -14.4, -11.4, 14.4, -3.4, 1.5, 0.24, 1.35, { wild: 0.08 }); 
    for (i = 0; i < 6; i++) kit.block(0, 1.38 - i * 0.25, -3.95 + i * 0.32, 1.42, 0.14, 0.26, 0, 0.04, { wild: 0.05 });
    site.solid(0, -3.1, 1.45, 1.12, 0, -0.5, 1.5, -0.02);
    /* Stone to which the sun was tied: carved from one block. */
    kit.block(0, 1.78, -8, 1.7, 0.28, 1.25, 0.3, 0.10, { wild: 0.10 }); kit.block(0.1, 2.24, -8.05, 1.15, 0.20, 0.80, 0.3, 0.08, { wild: 0.08 }); kit.block(0.05, 2.98, -8.1, 0.27, 0.56, 0.24, 0.3, 0.07, { wild: 0.05, lean: 0.12 });
    site.solid(0, -8, 1.6, 1.15, 0.3, 1.4, 2.06); site.solid(0.05, -8.1, 0.27, 0.24, 0.3, 2, 3.5);
    /* Houses without roofs, niches and leaning door sides. */
    [[-9.2, 4.8, 0.02, 8], [8.6, 5.0, -0.03, 9]].forEach(function (h, n) {
      var x = h[0], z = h[1], w = h[3] / 2, d = 2.9;
      wall(site, x - w, z - d, x + w, z - d, { h: 2.9, thick: 0.75, course: 0.42, length: 0.72, wild: 0.10, ruin: 0.12 });
      wall(site, x - w, z + d, x + w, z + d, { h: 2.9, thick: 0.75, course: 0.42, length: 0.72, wild: 0.10, ruin: 0.2, gaps: [{ at: w, half: 0.66, h: 2.0 }] });
      [-1, 1].forEach(function (side) {
        wall(site, x + side * (w - 0.37), z - d + 0.37, x + side * (w - 0.37), z + d - 0.37, { h: 2.9, thick: 0.75, course: 0.42, length: 0.72, wild: 0.10, ruin: 0.1 });
        for (i = 0; i < 5; i++) kit.block(x + side * (w - 0.37), 3.05 + i * 0.4, z, 0.36, 0.2, (d - 0.3) * (1 - i / 5), 0, 0.05, { wild: 0.10 });
      });
      for (i = 0; i < 3; i++) kit.block(x - w + 1.5 + i * (2 * w - 3) / 2, 1.5, z - d + 0.36, 0.30, 0.38, 0.05, 0, 0.02, { tone: 0.28 });
      [[-0.7, -1.6], [0.2, -1.9]].forEach(function (p, m) { kit.pot(x + p[0] + n, 0, z + p[1], 1.0, m ? CLAY : CLAY2, { broken: m === 1 }); });
      kit.hearth(x + 1.6, 0.02, z + 0.4, 0.45); rubble(site, x - 1.6, z + 0.6, 1.4, 7, 0.3); growth(site, x - w + 1, z + 1, 0.8, 3, 0.6);
    });
    /* Watchtower at the corner, open to the view. */
    var tx = -12.2, tz = -9;
    for (i = 0; i < 12; i++) for (var k = 0; k < 7; k++) {
      var a = (i + (k % 2) * 0.5) / 12 * 6.2832, gap = Math.abs(Math.atan2(Math.sin(a - 1.2), Math.cos(a - 1.2))) < 0.42 && k < 5;
      if (!gap && (k < 5 || Math.sin(a * 2 + 1) > -0.2)) kit.block(tx + Math.cos(a) * 1.95, 1.5 + (k + 0.5) * 0.52, tz + Math.sin(a) * 1.95, 0.52, 0.26, 0.32, Math.PI / 2 - a, 0.05, { wild: 0.10, tone: 0.9 });
    }
    for (i = 0; i < 12; i++) { a = i / 12 * 6.2832; if (Math.abs(Math.atan2(Math.sin(a - 1.2), Math.cos(a - 1.2))) > 0.46) site.solid(tx + Math.cos(a) * 1.95, tz + Math.sin(a) * 1.95, 0.55, 0.32, Math.PI / 2 - a, 1.4, 4.4); }
    stele(site, -3.4, 8.2, 2.3, 0.1);
    /* Water channel cut into stone. */
    for (i = 0; i < 9; i++) { kit.block(3.6, 0.06, -1.6 + i * 1.35, 0.30, 0.10, 0.66, 0, 0.03, { wild: 0.05 }); kit.block(3.38, 0.18, -1.6 + i * 1.35, 0.07, 0.07, 0.66, 0, 0.02); kit.block(3.82, 0.18, -1.6 + i * 1.35, 0.07, 0.07, 0.66, 0, 0.02); }
    rubble(site, -13, 9.5, 2, 9, 0.4); rubble(site, 12.5, -1, 2.4, 9, 0.4); rubble(site, 0, 15.4, 3, 8, 0.4);
    growth(site, -12.5, 0, 2.2, 5, 0.8); growth(site, 12.6, 9.6, 1.6, 4, 0.8); growth(site, 11, -9, 2, 4, 0.7, 1.5);
  }

  /* ---------- Fishing village ---------- */
  /** Frame inside the site: x, z of the middle, turn. */
  function frame(x, z, rot) {
    var c = Math.cos(rot), s = Math.sin(rot);
    return function (a, y, b) { return [x + a * c + b * s, y, z - a * s + b * c]; };
  }
  function thatchRoof(site, F, w, d, eave, ridge, o) {
    var b = site.kit.of("thatch"), r = site.kit.r, rows = 6, hang = 0.75, i, k, side;
    function edge(f) { /* f 0 at the eave, 1 at the ridge: half width, half depth, height. */
      return [mix(w + hang, w * 0.72, f), mix(d + hang, 0.02, f), mix(eave - 0.32, ridge, Math.pow(f, 0.86))];
    }
    for (i = 0; i < rows; i++) {
      var lo = edge(Math.max(0, i / rows - 0.03)), hi = edge(Math.min(1, (i + 1.35) / rows)), lift = 0.02 + i * 0.012;
      for (side = -1; side <= 1; side += 2) {
        var n = Math.max(3, Math.round(lo[0] * 1.4));
        for (k = 0; k < n; k++) {
          if (r() < (o.holes || 0) * (0.5 + i / rows)) continue;
          var a = k / n * 2 - 1, c = (k + 1) / n * 2 - 1, u = r(), tone = (0.72 + r() * 0.36) * (o.tone || 1), sag = (r() - 0.5) * 0.09;
          b.quad([F(a * lo[0], lo[2] + lift + sag, side * lo[1]), F(c * lo[0], lo[2] + lift + sag, side * lo[1]), F(c * hi[0], hi[2] + lift, side * hi[1]), F(a * hi[0], hi[2] + lift, side * hi[1])].map(function (p) { return p; }),
            [[u, 0], [u + 0.45, 0], [u + 0.45, 0.95], [u, 0.95]], [tone, tone, tone]);
        }
        /* Hipped ends. */
        n = 3;
        for (k = 0; k < n; k++) {
          if (r() < (o.holes || 0)) continue;
          a = k / n * 2 - 1; c = (k + 1) / n * 2 - 1; u = r(); tone = (0.70 + r() * 0.34) * (o.tone || 1);
          b.quad([F(side * lo[0], lo[2] + lift, a * lo[1]), F(side * lo[0], lo[2] + lift, c * lo[1]), F(side * hi[0], hi[2] + lift, c * hi[1]), F(side * hi[0], hi[2] + lift, a * hi[1])],
            [[u, 0], [u + 0.4, 0], [u + 0.4, 0.95], [u, 0.95]], [tone, tone, tone]);
        }
      }
    }
    /* Ridge bundle and rafters. */
    var wood = site.kit.of("wood");
    wood.pole([F(-w * 0.82, ridge + 0.08, 0), F(w * 0.82, ridge + 0.05, 0)], 0.11, 7, [0.66, 0.56, 0.40]);
    for (i = 0; i <= 6; i++) for (side = -1; side <= 1; side += 2) { a = (i / 6 * 2 - 1); wood.pole([F(a * (w + 0.35), eave - 0.18, side * (d + 0.5)), F(a * w * 0.72, ridge - 0.06, 0)], 0.04, 5, BAMBOO); }
  }
  /** Stilt hut: h = [x, z, rot, half width, half depth, floor above ground, state]. */
  function hut(site, h) {
    var kit = site.kit, r = kit.r, wood = kit.of("wood"), F = frame(h[0], h[1], h[2]), w = h[3], d = h[4], state = h[6];
    var base = site.ground(h[0], h[1]), floor = h[7] != null ? h[7] : base + h[5], eave = floor + 2.25, ridge = eave + d * 1.12, i, k, p;
    function low(a, b) { var q = F(a, 0, b); return site.ground(q[0], q[2]) - 0.5; }
    function solid(a, b, hx, hz, y0, y1, y2) { var q = F(a, 0, b); site.solid(q[0], q[2], hx, hz, h[2], y0, y1, y2); }
    if (state === "fallen") {
      /* Posts still stand, the roof lies askew over the floor. */
      for (i = -1; i <= 1; i++) for (k = -1; k <= 1; k += 2) wood.pole([F(i * w, low(i * w, k * d), k * d), F(i * w + r() * 0.5, floor + r() * 1.7, k * d + (r() - 0.5) * 0.5)], 0.09, 7, GREY);
      var G = function (a, y, b) { var t = 0.42, y1 = y - eave; return F(a + 0.5, floor + 0.35 + y1 * Math.cos(t) - (b + 0.4) * Math.sin(t) * 0.55 + 0.35, b * Math.cos(t) * 1.05 + y1 * Math.sin(t) + 0.4); };
      thatchRoof({ kit: kit }, G, w * 0.95, d * 0.95, eave, ridge - 0.5, { holes: 0.22, tone: 0.8 });
      for (i = 0; i < 9; i++) { p = F((r() - 0.5) * w * 3, 0, (r() - 0.5) * d * 3); wood.beam([p[0], site.ground(p[0], p[2]) + 0.05, p[2]], [p[0] + (r() - 0.5) * 2, site.ground(p[0], p[2]) + 0.12, p[2] + (r() - 0.5) * 2], 0.14, 0.04, GREY, 0.3); }
      solid(0, 0.2, w, d * 0.9, base - 0.5, floor + 1.4);
      return;
    }
    /* Stilts, floor of split trunks. */
    for (i = -2; i <= 2; i++) for (k = -1; k <= 1; k++) if ((Math.abs(i) !== 1 || k) && (i || k !== 1)) { var outer = Math.abs(k) === 1 && Math.abs(i) !== 1; wood.pole([F(i * w / 2, low(i * w / 2, k * d), k * d), F(i * w / 2, outer ? eave : floor - 0.1, k * d * (outer ? 0.985 : 1))], 0.10, 7, GREY); }
    /* Two door posts instead of one in the middle of the way in. */
    [-0.74, 0.74].forEach(function (a) { wood.pole([F(a, low(a, d), d), F(a, eave, d * 0.985)], 0.075, 7, GREY); });
    for (k = -1; k <= 1; k++) wood.pole([F(-w - 0.2, floor - 0.16, k * d), F(w + 0.2, floor - 0.16, k * d)], 0.08, 6, DARK);
    for (i = 0; i < Math.round(w * 2 / 0.2); i++) { var x = -w + (i + 0.5) * 0.2; if (r() > (state === "broken" ? 0.10 : 0.02)) wood.beam([F(x, floor - 0.04, -d - 0.1), F(x, floor - 0.04, d + 0.9)][0], F(x + (r() - 0.5) * 0.03, floor - 0.04, d + 0.9), 0.18, 0.05, r() < 0.5 ? BAMBOO : GREY); }
    solid(0, 0.4, w, d + 0.5, floor - 0.22, floor);
    /* Woven walls: upright canes with cross bars, door in front. */
    function panel(a0, b0, a1, b1, top) {
      var len = Math.hypot(a1 - a0, b1 - b0), n = Math.round(len / 0.085), torn = state === "broken" ? 0.25 : 0.04, hole = r() * 9;
      for (var q = 0; q < n; q++) {
        var f = (q + 0.5) / n, a = mix(a0, a1, f), b = mix(b0, b1, f), t = 0.62 + r() * 0.4;
        if (Math.sin(q * 0.21 + hole) > 1 - torn * 2 || r() < torn * 0.3) continue;
        wood.beam(F(a, floor, b), F(a, floor + top * (r() < 0.06 ? 0.6 : 1), b), 0.078, 0.022, [BAMBOO[0] * t, BAMBOO[1] * t, BAMBOO[2] * t]);
      }
      [0.12, 0.5, 0.92].forEach(function (g) { wood.pole([F(a0, floor + top * g, b0), F(a1, floor + top * g, b1)], 0.028, 5, DARK); });
      solid((a0 + a1) / 2, (b0 + b1) / 2, Math.max(0.09, Math.abs(a1 - a0) / 2), Math.max(0.09, Math.abs(b1 - b0) / 2), floor - 0.2, floor + top);
    }
    panel(-w, -d, w, -d, 2.1); panel(-w, -d, -w, d, 2.1); panel(w, -d, w, d, state === "open" ? 0.8 : 2.1);
    panel(-w, d, -0.65, d, 2.1); panel(0.65, d, w, d, state === "open" ? 0.8 : 2.1);
    thatchRoof(site, F, w, d, eave, ridge, { holes: state === "broken" ? 0.16 : 0.03 });
    solid(0, 0, w + 0.4, d + 0.4, eave + 0.2, eave + 0.5); solid(0, 0, w * 0.8, d * 0.5, eave + 0.5, ridge);
    /* Steps up to the porch. */
    if (!h[8]) {
      var g = low(0, d + 2.2) + 0.5, out = 1.5, n = Math.max(3, Math.round((floor - g) / 0.24));
      [-0.55, 0.55].forEach(function (a) { wood.beam(F(a, floor - 0.1, d + 0.85), F(a, g - 0.15, d + 0.95 + out), 0.09, 0.16, DARK); });
      for (i = 0; i < n; i++) { var f = (i + 0.5) / n; wood.beam(F(-0.62, mix(floor, g, f), d + 0.9 + out * f), F(0.62, mix(floor, g, f), d + 0.9 + out * f), 0.24, 0.045, BAMBOO); }
      solid(0, d + 0.9 + out / 2, 0.66, out / 2 + 0.05, base - 1, floor, g);
    }
    /* What is left inside. */
    if (state !== "broken") {
      p = F(-w + 0.9, 0, -d + 0.9);
      for (i = 0; i < 9; i++) wood.beam(F(-w + 0.5 + i * 0.11, floor + 0.05, -d + 0.25), F(-w + 0.5 + i * 0.11, floor + 0.05, -d + 2.0), 0.10, 0.02, [0.85, 0.72, 0.42]);
      p = F(w - 0.6, floor, -d + 0.6); kit.pot(p[0], floor, p[2], 0.8, CLAY); p = F(w - 1.3, floor, -d + 0.5); kit.pot(p[0], floor, p[2], 0.6, CLAY2, { broken: true });
      p = F(w - 0.7, floor, 0.3); kit.crate(p[0], floor, p[2], 0.55, h[2] + 0.2, true);
    }
    for (i = 0; i < 4; i++) { p = F((r() - 0.5) * w * 2, 0, -d - 0.8 - r()); growth(site, p[0], p[2], 0.6, 1, 0.8); }
  }
  /** Boards on posts along a line; deck height y. */
  function pier(site, x0, z0, x1, z1, half, y, o) {
    var kit = site.kit, r = kit.r, wood = kit.of("wood"), len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len, i, n = Math.round(len / 0.27), s;
    o = o || {};
    function at(s, c, h) { return [x0 + ux * s + uz * c, h, z0 + uz * s - ux * c]; }
    [-1, 1].forEach(function (d) {
      for (i = 0; i * 3 <= len + 0.1; i++) {
        s = Math.min(len, i * 3);
        var p = at(s, d * half * 0.86, 0), high = y - 0.06 + (r() < 0.45 ? 0.5 + r() * 0.6 : 0), lean = (r() - 0.5) * 0.25;
        wood.pole([[p[0] + lean, site.ground(p[0], p[2]) - 0.8, p[2] + lean], [p[0], high, p[2]]], 0.12, 7, GREY);
        if (high > y + 0.2) for (var k = 0; k < 3; k++) kit.of("clay").pole([0, 1, 2, 3, 4, 5, 6].map(function (q) { return [p[0] + Math.cos(q * 1.05) * 0.14, y + 0.12 + k * 0.045, p[2] + Math.sin(q * 1.05) * 0.14]; }), 0.022, 4, ROPE);
      }
      wood.beam(at(0, d * half * 0.7, y - 0.16), at(len, d * half * 0.7, y - 0.16), 0.13, 0.18, DARK);
    });
    var lost = function (s) { return o.broken && s > o.broken[0] && s < o.broken[1]; };
    for (i = 0; i < n; i++) {
      s = (i + 0.5) / n * len;
      if (lost(s) || r() < 0.05) continue;
      var slip = r() < 0.06 ? 0.3 : 0, t = 0.75 + r() * 0.35;
      wood.beam(at(s, -half + (r() - 0.5) * 0.1, y - 0.03 - slip * 0.3), at(s + (r() - 0.5) * 0.08, half + (r() - 0.5) * 0.14, y - 0.03), 0.24, 0.055, [GREY[0] * t, GREY[1] * t, GREY[2] * t], r() < 0.08 ? 0.5 : 0);
    }
    var rot = Math.atan2(ux, uz), parts = o.broken ? [[0, o.broken[0]], [o.broken[1], len]] : [[0, len]];
    parts.forEach(function (p) { var m = at((p[0] + p[1]) / 2, 0, 0); site.solid(m[0], m[2], half, (p[1] - p[0]) / 2, rot, y - 0.25, y); });
  }
  /** Dugout with an outrigger; lies on the ground or hangs over it. */
  function canoe(site, x, z, rot, length, roll) {
    var kit = site.kit, wood = kit.of("wood"), F0 = frame(x, z, rot), y0 = site.ground(x, z) + 0.05, n = 14, m = 6, i, k, half = length / 2, cr = Math.cos(roll), sr = Math.sin(roll);
    function F(a, y, b) { return F0(a * cr - y * sr, y0 + Math.max(0, y * cr + a * sr + Math.abs(sr) * 0.35), b); }
    function P(i, k, out) {
      var t = i / n * 2 - 1, w = 0.34 * Math.pow(1 - t * t * 0.98, 0.6) + 0.02, a = (k / m - 0.5) * Math.PI, rise = 0.24 * t * t * t * t;
      return F(Math.sin(a) * (w - out), 0.52 + rise - Math.cos(a) * (0.52 - out), t * half);
    }
    for (i = 0; i < n; i++) for (k = 0; k < m; k++) {
      var t = 0.75 + kit.r() * 0.25, tint = [0.52 * t, 0.42 * t, 0.32 * t], uv = [[k / m, i / 3], [(k + 1) / m, i / 3], [(k + 1) / m, (i + 1) / 3], [k / m, (i + 1) / 3]];
      wood.quad([P(i, k, 0), P(i + 1, k, 0), P(i + 1, k + 1, 0), P(i, k + 1, 0)], uv, tint); wood.quad([P(i, k, 0.05), P(i, k + 1, 0.05), P(i + 1, k + 1, 0.05), P(i + 1, k, 0.05)], uv, DARK);
    }
    [-0.22, 0.25].forEach(function (s) { wood.pole([F(-0.4, 0.56, s * length), F(0.8, 0.62, s * length), F(1.65, 0.22, s * length)], 0.035, 5, BAMBOO); });
    wood.pole([F(1.65, 0.16, -half * 0.75), F(1.65, 0.12, 0), F(1.65, 0.20, half * 0.8)], [0.05, 0.10, 0.03], 7, GREY);
    site.solid(x, z, 0.4, half * 0.9, rot, y0 - 0.5, y0 + 0.6);
  }
  function net(site, a, b, h0, h1) {
    /* Hangs between two points, with knots and tears. */
    var kit = site.kit, rope = kit.of("clay"), n = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.22), rows = 8, i, k;
    function P(i, k) { var f = i / n, sag = Math.sin(f * Math.PI) * 0.35; return [mix(a[0], b[0], f), mix(a[1] + h1, a[1] + h0, k / rows) - sag * (1 - k / rows * 0.4), mix(a[2], b[2], f) + 0.12 * Math.sin(i * 0.9 + k)]; }
    for (i = 0; i <= n; i++) for (k = 0; k <= rows; k++) {
      if (Math.sin(i * 0.7) + Math.sin(k * 1.1 + 2) > 1.55) continue;
      if (k < rows) rope.pole([P(i, k), P(i, k + 1)], 0.006, 3, ROPE);
      if (i < n) rope.pole([P(i, k), P(i + 1, k)], 0.006, 3, ROPE);
    }
  }
  function rack(site, x, z, rot, length) {
    var kit = site.kit, wood = kit.of("wood"), F = frame(x, z, rot), y = site.ground(x, z), i;
    [-1, 1].forEach(function (d) { [-1, 1].forEach(function (e) { wood.pole([F(d * length / 2 + e * 0.45, y - 0.2, 0), F(d * length / 2 - e * 0.08, y + 1.95, 0)], 0.045, 6, GREY); }); });
    wood.pole([F(-length / 2 - 0.4, y + 1.82, 0), F(length / 2 + 0.4, y + 1.78, 0)], 0.04, 6, BAMBOO);
    if (length > 3.4) net(site, F(-length / 2, y, 0), F(length / 2, y, 0), 0.25, 1.78);
    else for (i = 0; i < 7; i++) { var a = -length / 2 + 0.4 + i * (length - 0.8) / 6, p = F(a, y + 1.76, 0), q = F(a, y + 1.35, 0); if (kit.r() < 0.75) kit.of("clay").pole([p, [q[0], q[1] + 0.2, q[2]], [q[0], q[1], q[2]], [q[0], q[1] - 0.14, q[2]]], [0.008, 0.045, 0.05, 0.012], 5, [0.42, 0.34, 0.24]); }
    site.solid(F(-length / 2, 0, 0)[0], F(-length / 2, 0, 0)[2], 0.12, 0.12, rot, y - 0.3, y + 1.9); site.solid(F(length / 2, 0, 0)[0], F(length / 2, 0, 0)[2], 0.12, 0.12, rot, y - 0.3, y + 1.9);
  }
  /** Carved ancestor post. */
  function ancestor(site, x, z, h, rot) {
    var kit = site.kit, wood = kit.of("wood"), F = frame(x, z, rot), y = site.ground(x, z), i;
    wood.pole([F(0, y - 0.4, 0), F(0, y + h * 0.3, 0), F(0, y + h, 0)], [0.24, 0.21, 0.17], 9, [0.46, 0.36, 0.28]);
    for (i = 0; i < 3; i++) {
      var b = y + h * (0.22 + i * 0.28), s = 0.9 - i * 0.12;
      wood.beam(F(-0.17 * s, b + 0.24, 0.20), F(0.17 * s, b + 0.24, 0.20), 0.13, 0.09, [0.40, 0.30, 0.23]);
      wood.pole([F(0, b + 0.22, 0.20), F(0, b + 0.02, 0.27)], [0.04, 0.07], 6, [0.44, 0.34, 0.26]);
      wood.beam(F(-0.14 * s, b - 0.12, 0.20), F(0.14 * s, b - 0.12, 0.20), 0.10, 0.10, [0.22, 0.12, 0.08]);
      [-1, 1].forEach(function (d) { kit.pot(F(d * 0.09 * s, 0, 0.225)[0], b + 0.13, F(d * 0.09 * s, 0, 0.225)[2], 0.12, [0.72, 0.68, 0.58], { bands: false, profile: [[0.001, 0], [0.30, 0.1], [0.36, 0.35], [0.25, 0.6], [0.001, 0.7]] }); });
    }
    wood.pole([F(0, y + h, 0), F(0, y + h + 0.14, 0)], [0.27, 0.23], 9, [0.42, 0.33, 0.26]);
    site.solid(x, z, 0.24, 0.24, 0, y - 0.3, y + h);
  }
  function village(site) {
    var kit = site.kit, layout = InselAdventure.GameData.world.places.find(function (entry) { return entry.kind === "village"; }).huts, i, g;
    layout.forEach(function (h) { hut(site, h); });
    var deck = 1.35, f;
    pier(site, 2, 23, 2, 74, 1.15, deck); pier(site, -3.5, 74.6, 9, 74.6, 1.2, deck); pier(site, 3.1, 52.5, 10.6, 52.5, 0.75, deck);
    pier(site, -30, 32, -33, 58, 0.9, deck - 0.1, { broken: [13, 17.5] });
    /* Ramps from the sand and ladders out of the water. */
    var wood = kit.of("wood");
    [[2, 21.4, 1.1, site.ground(2, 20), 0], [-29.8, 30.4, 0.85, site.ground(-29.8, 29), 0]].forEach(function (p) {
      var low = Math.min(p[3], deck - 0.1);
      for (i = 0; i < 8; i++) { var f = (i + 0.5) / 8; wood.beam([p[0] - p[2], mix(low, deck, f), p[1] - 1.6 + f * 3.3], [p[0] + p[2], mix(low, deck, f), p[1] - 1.6 + f * 3.3], 0.38, 0.05, GREY); }
      site.solid(p[0], p[1], p[2], 1.7, 0, low - 1, low, deck);
    });
    [[-3.9, 74.6, -1], [2, 76.4, 0]].forEach(function (p) {
      var side = p[2], a = side ? [p[0], p[1]] : [p[0], p[1]], F = frame(a[0], a[1], side ? -Math.PI / 2 : 0);
      [-0.35, 0.35].forEach(function (d) { wood.pole([F(d, -2.2, 2.6), F(d, deck + 0.4, -0.45)], 0.045, 6, DARK); });
      for (i = 0; i < 11; i++) { f = i / 10; wood.pole([F(-0.42, mix(-2.0, deck - 0.05, f), mix(2.44, -0.2, f)), F(0.42, mix(-2.0, deck - 0.05, f), mix(2.44, -0.2, f))], 0.032, 5, BAMBOO); }
      var m = F(0, 0, 1.25), top = F(0, 0, -0.4), turn = side ? -Math.PI / 2 : 0;
      site.solid(m[0], m[2], 0.55, 1.35, turn, -3, deck, -2.0); site.solid(top[0], top[2], 0.55, 0.32, turn, deck - 0.3, deck);
    });
    canoe(site, -11, 24, 0.3, 5.6, 0); canoe(site, -15.2, 22.5, 0.5, 5.0, 2.9); canoe(site, 15, 25, -0.5, 6.0, 0.2); canoe(site, 34, 27, -0.2, 5.2, 0);
    rack(site, -5, 14, 0.2, 5.0); rack(site, 11, 15.5, -0.25, 4.4); rack(site, 17, 12, -0.5, 3.0); rack(site, -19, 13, 0.3, 3.0);
    ancestor(site, -2.2, 18.6, 3.0, 0); ancestor(site, 6.2, 18.6, 2.6, 0); ancestor(site, 5.2, -10.8, 3.4, 0);
    /* Meeting place with a long cold fire. */
    g = site.ground(0, 0); kit.hearth(0, g, 0, 0.9);
    for (i = 0; i < 7; i++) { var a = i / 7 * 6.28 + 0.4; wood.pole([[Math.cos(a) * 3 - Math.sin(a) * 0.7, site.ground(Math.cos(a) * 3, Math.sin(a) * 3) + 0.2, Math.sin(a) * 3 + Math.cos(a) * 0.7], [Math.cos(a) * 3 + Math.sin(a) * 0.7, site.ground(Math.cos(a) * 3, Math.sin(a) * 3) + 0.2, Math.sin(a) * 3 - Math.cos(a) * 0.7]], 0.19, 8, GREY); }
    [[7, 74.8, 0.6], [-2.6, 74.2, 0.7], [1.3, 71, 0.55]].forEach(function (c, n) { kit.crate(c[0], deck, c[1], c[2], n * 0.7, n === 1); site.solid(c[0], c[1], c[2] / 2, c[2] / 2, n * 0.7, deck, deck + c[2]); });
    kit.barrel(8.2, deck, 74.2, 0, 0); site.solid(8.2, 74.2, 0.3, 0.3, 0, deck, deck + 0.85); kit.barrel(-8, site.ground(-8, 10) + 0.33, 10, 1.5, 0.4, true);
    /* Shell heap and broken things. */
    for (i = 0; i < 60; i++) { var sx = 20 + (kit.r() - 0.5) * 2.4, sz = 19 + (kit.r() - 0.5) * 2.4; kit.pot(sx, site.ground(sx, sz) + 0.02 + kit.r() * 0.1, sz, 0.28, [0.72, 0.66, 0.58], { bands: false, tilt: kit.r() * 2.5, profile: [[0.001, 0], [0.16, 0.05], [0.24, 0.13], [0.2, 0.12], [0.001, 0.05]] }); }
    growth(site, -8, -6, 5, 7, 0.9); growth(site, 9, -7, 5, 7, 0.9); growth(site, 24, 5, 5, 5, 0.9); growth(site, -26, 4, 5, 5, 0.9);
  }

  /* ---------- The Morgenstern ---------- */
  var SHIP = { length: 31, beam: 4.1, keel: -5.9, deck: 1.35, roll: -0.13, yaw: 0.32, quarter: -8.4, cabin: 2.35 };
  function shipHalf(t) { return SHIP.beam * Math.pow(Math.max(0, Math.sin(Math.PI * (0.27 + 0.73 * t))), 0.62) * (1 - 0.12 * smooth(0.2, 0, t)); }
  function shipRail(t) { return SHIP.deck + 1.0 + 2.7 * smooth(0.235, 0.215, t) + 0.5 * smooth(0.25, 0, t) + 1.3 * smooth(0.72, 1, t); }
  function shipKeel(t) { return SHIP.keel + 5.0 * Math.pow(smooth(0.80, 1.04, t), 1.6) + 1.5 * smooth(0.10, 0, t); }
  function shipPoint(t, v, side, inward) {
    var low = shipKeel(t), sharp = smooth(0.6, 1, t), stern = smooth(0.16, 0, t), y = mix(low, shipRail(t), v), h = clamp((y - low) / (SHIP.deck - low), 0, 1.6);
    var round = Math.pow(Math.min(1, h * 1.12), mix(0.36, 0.85, Math.max(sharp, stern * 0.7))), tumble = 1 - 0.11 * smooth(0.75, 1.5, h);
    return [(t - 0.5) * SHIP.length + 2.0 * v * smooth(0.82, 1, t) - 1.0 * v * smooth(0.12, 0, t), y, side * Math.max(0, shipHalf(t) * round * tumble - (inward || 0))];
  }
  function ship(site) {
    var kit = site.kit, r = kit.r, wood = kit.of("wood"), iron = kit.of("iron"), rope = kit.of("clay"), i, k, side, bands = 46, strakes = 22, f, g;
    var cy = Math.cos(SHIP.yaw), sy = Math.sin(SHIP.yaw), cr = Math.cos(SHIP.roll), sr = Math.sin(SHIP.roll);
    /** Ship frame (x bow, y up, z beam) to site frame, heeled over. */
    function S(p) { var y = p[1] * cr - p[2] * sr, z = p[1] * sr + p[2] * cr; return [p[0] * cy + z * sy, y, -p[0] * sy + z * cy]; }
    function beam(a, b, w, h, t, s) { wood.beam(S(a), S(b), w, h, t, s); }
    function pole(list, w, n, t, b) { (b || wood).pole(list.map(S), w, n, t); }
    function solid(x, z, hx, hz, y0, y1, y2) { site.solid(x * cy + z * sy, -x * sy + z * cy, hx, hz, SHIP.yaw, y0, y1, y2); }
    /** Height of a heeled deck at a distance across; on() stands on it. */
    function level(y, z) { return y / cr - z * sr / cr; }
    function on(x, z, hx, hz, y0, y1) { solid(x, z, hx, hz, y0 + level(0, z), y1 + level(0, z)); }
    function holed(x, y, side) {
      /* Torn open by the reef on the landward side. */
      if (side > 0) return (x > 5 && x < 8.4 && y < -2.6 + 0.6 * Math.sin(x * 3)) || Math.sin(x * 3.1 + y * 5.3) > 0.985;
      var cx = (x + 4.1) / 2.7, dy = (y + 2.2) / 2.6;
      return cx * cx + dy * dy < 1 + 0.35 * Math.sin(x * 4.1 + y * 3.3) || (x > 2.6 && x < 5.4 && y > SHIP.deck - 0.25);
    }
    function tint(y) {
      var t = 0.72 + r() * 0.34, wet = smooth(0.7, -0.5, y), weed = smooth(-0.1, -1.8, y) * (0.5 + r() * 0.5);
      return [mix(0.40, 0.20, wet) * t * (1 - weed * 0.25), mix(0.38, 0.22, wet) * t, mix(0.355, 0.17, wet) * t * (1 - weed * 0.4)];
    }
    for (side = -1; side <= 1; side += 2) {
      for (k = 0; k < strakes; k++) {
        var /** @type {number[]} */ shade = null, off = Math.floor(r() * 5);
        for (i = 0; i < bands; i++) {
          var t0 = i / bands, t1 = (i + 1) / bands, m = shipPoint((t0 + t1) / 2, (k + 0.5) / strakes, side);
          if ((i + off) % 5 === 0 || !shade) shade = tint(m[1]);
          if (holed(m[0], m[1], side) || r() < 0.006) continue;
          var a = S(shipPoint(t0, k / strakes, side)), b = S(shipPoint(t1, k / strakes, side)), c = S(shipPoint(t1, (k + 1.04) / strakes, side, 0.03)), d = S(shipPoint(t0, (k + 1.04) / strakes, side, 0.03));
          var a2 = S(shipPoint(t0, k / strakes, side, 0.12)), b2 = S(shipPoint(t1, k / strakes, side, 0.12)), c2 = S(shipPoint(t1, (k + 1) / strakes, side, 0.14)), d2 = S(shipPoint(t0, (k + 1) / strakes, side, 0.14)), u = i * 0.24, v = k * 0.37;
          var uv = [[u, v], [u + 0.24, v], [u + 0.24, v + 0.31], [u, v + 0.31]], rub = k === 13 ? 0.6 : 1, tone = [shade[0] * rub, shade[1] * rub, shade[2] * rub], inner = [shade[0] * 0.62, shade[1] * 0.60, shade[2] * 0.58];
          wood.quad(side > 0 ? [a, b, c, d] : [b, a, d, c], uv, tone); wood.quad(side > 0 ? [b2, a2, d2, c2] : [a2, b2, c2, d2], uv, inner);
        }
      }
      /* Ribs, rail cap. */
      for (i = 1; i < 24; i++) {
        var pts = [];
        for (k = 0; k <= 10; k++) pts.push(shipPoint(i / 24, k / 10 * (r() < 0.12 ? 0.8 : 1), side, 0.24));
        for (k = 0; k < 10; k++) beam(pts[k], pts[k + 1], 0.24, 0.22, [0.34, 0.28, 0.22]);
      }
      for (i = 0; i < bands; i++) { a = shipPoint(i / bands, 1, side, 0.05); b = shipPoint((i + 1) / bands, 1, side, 0.05); if (!holed((a[0] + b[0]) / 2, a[1], side) && r() > 0.05 && Math.abs(a[1] - b[1]) < 0.8) beam(a, b, 0.32, 0.10, [0.50, 0.43, 0.35]); }
    }
    /* Keel, stem and stern post, rudder. */
    for (i = 0; i < 24; i++) beam(shipPoint(i / 24, 0, 0), shipPoint((i + 1) / 24, 0, 0), 0.42, 0.45, [0.26, 0.24, 0.18]);
    for (i = 0; i < 10; i++) beam(shipPoint(1, i / 10, 0), shipPoint(1, (i + 1) / 10, 0), 0.34, 0.45, tint(shipPoint(1, i / 10, 0)[1]));
    var aft = shipPoint(0, 0.5, 0)[0];
    beam([aft - 0.7, -4.6, 0], [aft - 1.1, 1.8, 0], 0.16, 1.15, [0.28, 0.25, 0.20]);
    /* Flat stern with windows. */
    for (k = 0; k < strakes; k++) {
      var y = mix(shipKeel(0), shipRail(0), (k + 0.5) / strakes), pt = shipPoint(0, (k + 0.5) / strakes, 1), w = pt[2], open = y > SHIP.deck + 0.95 && y < SHIP.deck + 2.0;
      (open ? [[-w, -1.85], [-0.75, -0.35], [0.35, 0.75], [1.85, w]] : [[-w, w]]).forEach(function (s) { beam([pt[0], y, s[0]], [pt[0], y, s[1]], 0.10, (shipRail(0) - shipKeel(0)) / strakes, tint(y)); });
    }
    [-1.3, 0, 1.3].forEach(function (z) { beam([-16.2, SHIP.deck + 0.95, z], [-16.2, SHIP.deck + 2.0, z], 0.05, 0.05, DARK); beam([-16.2, SHIP.deck + 1.47, z - 0.55], [-16.2, SHIP.deck + 1.47, z + 0.55], 0.05, 0.05, DARK); });

    /* Decks: planks fore and aft, holes where they rotted. */
    function halfAt(x, y) { var t = clamp(x / SHIP.length + 0.5, 0, 1), v = clamp((y - shipKeel(t)) / (shipRail(t) - shipKeel(t)), 0, 1); return shipPoint(t, v, 1, 0.16)[2]; }
    function pit(x, z) { return x > -5.8 && x < -2.4 && z < 0.4 + 0.3 * Math.sin(x * 5) && z > -3.4; }
    function deck(from, to, y) {
      for (var z = -4; z <= 4; z += 0.27) for (var x = from; x < to; x += 2.2) {
        var x1 = Math.min(to, x + 2.2), mid = (x + x1) / 2;
        if (Math.abs(z) > Math.min(halfAt(x, y), halfAt(x1, y)) || (y < SHIP.deck + 1 && pit(mid, z)) || r() < 0.012) continue;
        var t = 0.72 + r() * 0.4;
        beam([x, y - 0.05, z], [x1 - 0.015, y - 0.05, z], 0.26, 0.10, [0.58 * t, 0.53 * t, 0.46 * t], r() < 0.02 ? 0.6 : 0);
      }
      for (x = from + 0.4; x < to; x += 1.4) { var hw = halfAt(x, y); if (y < SHIP.deck + 1 && x > -5.8 && x < -2.4) beam([x, y - 0.22, 0.3], [x, y - 0.22, hw], 0.22, 0.24, DARK, 0.5); else beam([x, y - 0.22, -hw], [x, y - 0.22, hw], 0.22, 0.24, DARK); }
    }
    deck(-15.4, 13.6, SHIP.deck); deck(-15.9, SHIP.quarter, SHIP.deck + SHIP.cabin);
    /* Heeled floors as ramps across the ship. */
    function floors(from, to, y) {
      for (var x = from; x < to - 0.1; x += 1.7) {
        var x1 = Math.min(to, x + 1.7), mid = (x + x1) / 2, hw = halfAt(mid, y), z0 = -hw, z1 = hw;
        if (y < SHIP.deck + 1 && mid > -5.8 && mid < -2.4) z0 = 0.4;
        z0 = z0 * cr + y * sr; z1 = z1 * cr + y * sr;
        solid(mid, (z0 + z1) / 2, (x1 - x) / 2 + 0.02, (z1 - z0) / 2, level(y, (z0 + z1) / 2) - 0.12, level(y, z0), level(y, z1));
      }
    }
    floors(-15.4, 13.6, SHIP.deck); floors(-15.9, SHIP.quarter, SHIP.deck + SHIP.cabin);
    /* Sides: hull below, bulwark above. */
    for (side = -1; side <= 1; side += 2) for (var x = -15.4; x < 15; x += 1.5) {
      var mid = x + 0.75, t = clamp(mid / SHIP.length + 0.5, 0, 1), edge = halfAt(mid, SHIP.deck) + 0.12, tilt = -SHIP.roll * edge * side, rail = shipRail(t) + tilt, bottom = -7;
      if (side < 0 && mid > -6.8 && mid < -1.5) bottom = SHIP.deck - 0.4 + tilt;      // way into the hold
      if (side < 0 && mid > 2.2 && mid < 5.6) rail = SHIP.deck - 0.2 + tilt;          // broken rail with the mast
      solid(mid, side * edge * cr, 0.77, 0.16, bottom, rail);
    }
    solid(-15.9, 0, 0.2, 3, -7, shipRail(0));

    /* Captain's cabin under the raised deck. */
    var D = SHIP.deck, q = SHIP.quarter, half = halfAt(q, D);
    for (var z = -half; z < half; z += 0.3) if (Math.abs(z - 0.9) > 0.62) beam([q, D, z], [q, D + SHIP.cabin, z], 0.10, 0.29, tint(2));
    beam([q, D + 2.05, 0.2], [q, D + 2.05, 1.6], 0.14, 0.24, DARK);
    solid(q, (-half + 0.28) / 2 * cr, 0.12, (half + 0.28) / 2, D - 0.6, D + 1.8); solid(q, (half + 1.52) / 2 * cr, 0.12, (half - 1.52) / 2, D - 0.6, D + 1.8);
    beam([q + 0.1, D + 0.02, 1.7], [q + 1.0, D + 0.02, 2.2], 1.3, 0.06, tint(2)); // the door lies on the deck
    beam([-13.6, D + 0.82, -0.9], [-11.9, D + 0.82, -0.9], 1.0, 0.07, [0.46, 0.34, 0.24]); [[-13.4, -1.3], [-13.4, -0.5], [-12.1, -1.3], [-12.1, -0.5]].forEach(function (p) { beam([p[0], D, p[1]], [p[0], D + 0.8, p[1]], 0.08, 0.08, DARK); });
    on(-12.75, -0.9, 0.9, 0.5, D - 0.4, D + 0.95);
    beam([-14.6, D + 0.35, 2.0], [-12.6, D + 0.35, 2.0], 0.85, 0.12, DARK); beam([-14.6, D + 0.46, 2.0], [-12.6, D + 0.46, 2.0], 0.75, 0.10, [0.60, 0.55, 0.45]);
    /* Stairs to the raised deck. */
    for (i = 0; i < 9; i++) beam([q + 0.2 + i * 0.27, D + SHIP.cabin - (i + 0.7) * 0.26, -2.9], [q + 0.2 + i * 0.27, D + SHIP.cabin - (i + 0.7) * 0.26, -1.9], 0.28, 0.05, tint(2));
    (function () { var m = [q + 1.25, -2.4 * cr], h = 2.4 * SHIP.roll; site.solid(m[0] * cy + m[1] * sy, -m[0] * sy + m[1] * cy, 0.5, 1.3, SHIP.yaw + Math.PI / 2, D - 0.6, D + SHIP.cabin + h, D + h); })();
    /* Wheel, bell frame, hatch, guns, cargo. */
    var W = D + SHIP.cabin + 0.95;
    for (i = 0; i < 8; i++) { var angle = i * 0.785; pole([[-10.6, W, 0], [-10.6, W + Math.sin(angle) * 0.72, Math.cos(angle) * 0.72]], 0.025, 5, DARK); pole([[-10.6, W + Math.sin(angle) * 0.55, Math.cos(angle) * 0.55], [-10.6, W + Math.sin(angle + 0.785) * 0.55, Math.cos(angle + 0.785) * 0.55]], 0.04, 6, [0.46, 0.34, 0.24]); }
    beam([-10.85, D + SHIP.cabin, 0], [-10.85, W + 0.1, 0], 0.22, 0.22, DARK);
    [-0.32, 0.32].forEach(function (z) { beam([9.4, D, z], [9.4, D + 1.5, z], 0.10, 0.10, DARK); }); beam([9.4, D + 1.5, -0.5], [9.4, D + 1.5, 0.5], 0.14, 0.14, DARK);
    var bell = S([9.4, D + 0.95, 0]); kit.pot(bell[0], bell[1], bell[2], 1, [0.46, 0.34, 0.14], { mat: "gold", bands: false, profile: [[0.24, 0], [0.245, 0.02], [0.17, 0.14], [0.14, 0.32], [0.08, 0.42], [0.02, 0.45], [0.001, 0.46]] });
    [[1.2, 3.0], [6.6, 2.7]].forEach(function (g) { beam([g[0] - 0.4, D + 0.28, g[1] - 1.3], [g[0] - 0.4, D + 0.28, g[1] - 0.1], 0.2, 0.34, DARK); beam([g[0] + 0.4, D + 0.28, g[1] - 1.3], [g[0] + 0.4, D + 0.28, g[1] - 0.1], 0.2, 0.34, DARK); pole([[g[0], D + 0.62, g[1] - 1.5], [g[0], D + 0.62, g[1] - 1.2], [g[0], D + 0.62, g[1] + 0.9]], [0.17, 0.20, 0.12], 10, [0.22, 0.15, 0.12], iron); on(g[0], g[1] - 0.6, 0.45, 0.8, D - 0.5, D + 0.7); });
    beam([-0.9, D + 0.16, -0.9], [-0.9, D + 0.16, 0.9], 0.14, 0.34, DARK); beam([0.9, D + 0.16, -0.9], [0.9, D + 0.16, 0.9], 0.14, 0.34, DARK);
    [[11.0, 0.4, 0.7], [10.6, -0.7, 0.55]].forEach(function (c) { var p = S([c[0], D, c[1]]); kit.crate(p[0], p[1] - 0.05, p[2], c[2], 0.5, c[2] < 0.6); on(c[0], c[1], c[2] / 2, c[2] / 2, D - 0.3, D + c[2]); });

    /* Masts: the fore mast still stands, the main mast fell to the land side. */
    pole([[8, -5, 0], [8, 4, 0], [8, 15.5, 0]], [0.36, 0.34, 0.20], 10, [0.50, 0.43, 0.35]); solid(8, 0, 0.36, 0.36, -7, 9);
    pole([[8.3, 11.4, -4.6], [8.3, 11.0, 0], [8.3, 10.6, 4.4]], [0.07, 0.14, 0.07], 7, GREY);
    pole([[0.2, -5, 0], [0.2, D + 1.7, 0]], [0.40, 0.38], 10, [0.46, 0.39, 0.32]); for (i = 0; i < 6; i++) { angle = i * 1.05; pole([[0.2 + Math.cos(angle) * 0.22, D + 1.6, Math.sin(angle) * 0.22], [0.2 + Math.cos(angle) * 0.26, D + 2.0 + r() * 0.7, Math.sin(angle) * 0.26]], [0.12, 0.02], 5, [0.62, 0.52, 0.40]); }
    solid(0.2, 0, 0.4, 0.4, -7, D + 2);
    /* Fallen mast as a way up from the water, with a net thrown over it. */
    var from = [3.9, D + 0.08, -3.9], to = [3.9, -2.9, -13.4], fallen = [[3.9, D + 0.16, 0.5]];
    for (i = 0; i <= 8; i++) fallen.push([3.9, mix(from[1], to[1], i / 8), mix(from[2], to[2], i / 8)]);
    function flat(p) { return [p[0] * cy + p[2] * sy, p[1], -p[0] * sy + p[2] * cy]; }
    wood.pole(fallen.map(flat), 0.33, 10, [0.44, 0.38, 0.31]);
    for (i = 0; i < 26; i++) { f = i / 26; var c0 = [3.9, mix(from[1], to[1], f) + 0.30, mix(from[2], to[2], f)]; wood.beam(flat([3.15, c0[1] - 0.02, c0[2]]), flat([4.65, c0[1] + 0.02, c0[2] + (r() - 0.5) * 0.1]), 0.20, 0.05, tint(c0[1])); }
    [-0.65, 0.65].forEach(function (d) { rope.pole(fallen.map(function (p) { return flat([p[0] + d, p[1] + 0.34, p[2]]); }), 0.03, 4, ROPE); });
    solid(3.9, (from[2] + to[2]) / 2, 0.8, (from[2] - to[2]) / 2, -6, to[1] + 0.33, from[1] + 0.33); solid(3.9, -1.7, 0.5, 2.2, D - 1, from[1] + 0.33, D + 0.49);
    /* Sail in rags, shrouds, bowsprit, anchor chain. */
    var cloth = kit.of("cloth"), n = 14, rows = 10;
    function sail(i, k) { var u = i / n, v = k / rows; return S([8.3 + 0.9 * Math.sin(v * 2.6) * (0.4 + 0.6 * Math.sin(u * 3.1)), mix(11.2, 5.2, v) - (u - 0.5) * 0.7, mix(-4.2, 4.0, u) * (1 - 0.05 * v)]); }
    for (i = 0; i < n; i++) for (k = 0; k < rows; k++) {
      if (k / rows > 0.45 + 0.42 * Math.sin(i * 1.7) + 0.2 * Math.sin(i * 0.6 + 1) || Math.sin(i * 2.3) * Math.sin(k * 1.9 + 1) > 0.72) continue;
      var tn = 0.6 + r() * 0.2; cloth.quad([sail(i, k + 1), sail(i + 1, k + 1), sail(i + 1, k), sail(i, k)], [[i / n, 1 - (k + 1) / rows], [(i + 1) / n, 1 - (k + 1) / rows], [(i + 1) / n, 1 - k / rows], [i / n, 1 - k / rows]], [tn, tn * 0.95, tn * 0.85]);
    }
    for (side = -1; side <= 1; side += 2) for (i = 0; i < 4; i++) if (r() < 0.85) pole([[8 - 0.9 - i * 0.5, D + 0.8, side * 3.4], [8, 13.6, 0]], 0.022, 4, ROPE, rope);
    pole([[13.4, 3.0, 0], [17.4, 4.6, 0], [21, 6.0, 0]], [0.26, 0.20, 0.10], 8, GREY); pole([[20.6, 5.8, 0], [8, 15.2, 0]], 0.02, 4, ROPE, rope);
    for (i = 0; i < 22; i++) pole([[14.2 + i * 0.12, 1.6 - i * 0.33, 1.9 + i * 0.12], [14.2 + (i + 0.8) * 0.12, 1.6 - (i + 0.8) * 0.33, 1.9 + (i + 0.8) * 0.12]], 0.05, 5, [0.25, 0.16, 0.12], iron);
    /* Cargo in and around the hold. */
    [[-1.4, 1.2], [0.8, 1.8], [2.2, -0.6], [-7.4, 1.0], [-3.4, -7.2], [-5.6, -8.6]].forEach(function (p, j) { var f = flat([p[0], 0, p[1]]), g = site.ground(f[0], f[2]); if (j % 2) kit.barrel(f[0], g + 0.3, f[2], 1.5, j, j === 5); else kit.crate(f[0], g - 0.05, f[2], 0.75, j, true); });
    for (i = 0; i < 26; i++) { f = flat([(r() - 0.5) * 34, 0, -4 - r() * 9]); g = site.ground(f[0], f[2]); wood.beam([f[0], g + 0.05, f[2]], [f[0] + (r() - 0.5) * 3, g + 0.12, f[2] + (r() - 0.5) * 3], 0.22, 0.06, tint(-3), 0.4); }
    site.sign = { at: S([-16.75, D + 2.75, 0]), rot: SHIP.yaw - Math.PI / 2, roll: SHIP.roll };
    site.frame = S;
  }

  InselAdventure.SiteModels = { temple: temple, fortress: fortress, village: village, ship: ship, SHIP: SHIP, TEMPLE_TOP: TIERS * TIER, tools: { wall: wall, flags: flags, rubble: rubble, growth: growth, stele: stele } };
})(typeof window !== "undefined" ? window : globalThis);
