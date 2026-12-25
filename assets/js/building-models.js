/**
 * Insel Adventure - how the pieces of a base look.
 *
 * Every piece is made once as a template of vertex arrays (a few variants
 * each), then copied into one mesh per material and base, so a large base
 * costs no more draw calls than a small one. Doors are meshes of their own.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MeshTools = InselAdventure.MeshTools, Grid = InselAdventure.BuildingGrid, mix = InselAdventure.MathUtils.lerp;
  var C = Grid.CELL, H = C / 2, TOP = Grid.STOREY - Grid.SLAB, IN = H - 0.09, RISE = Grid.RISE, LIFT = 0.10;
  var DOOR = Grid.DOOR_W / 2, DOOR_H = Grid.DOOR_H, WIN = { x: 0.6, y0: 1.0, y1: 2.1 };
  /* Poles with bark, sawn boards, dark timber. */
  var WOODS = [[0.66, 0.53, 0.38], [0.86, 0.70, 0.50], [0.50, 0.39, 0.29]], REED = [1.25, 1.17, 0.94], CLAY = [0.86, 0.74, 0.58], TILE = [0.74, 0.37, 0.24];

  function tone(c, t) { return [c[0] * t, c[1] * t, c[2] * t]; }

  /** Smoothed clay, also the burnt clay of the tiles: tinted by the vertices. */
  function clayMaterial(THREE) {
    var tools = InselAdventure.NatureModels.textureTools, photos = InselAdventure.PhotoScans && InselAdventure.PhotoScans.surfaces;
    var t = photos ? photos.get(THREE, "clay") : tools.paintSurface(THREE, 256, 256, function (u, v, texel) {
      var trowel = tools.tileFbm(u, v, 4, 7, 4, 911), grain = tools.tileFbm(u, v, 34, 34, 3, 921);
      var crack = Math.max(0, 1 - Math.abs(tools.tileFbm(u, v, 5, 5, 3, 931) - 0.5) * 45) * Math.max(0, tools.tileFbm(u, v, 4, 4, 2, 941) - 0.48) * 3;
      var shade = 0.74 + trowel * 0.24 + grain * 0.12 - crack * 0.4;
      texel[0] = shade; texel[1] = shade * 0.985; texel[2] = shade * 0.96; texel[3] = 0.3 + trowel * 0.35 + grain * 0.35 - crack * 0.5;
    });
    return new THREE.MeshLambertMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 3, vertexColors: true, side: THREE.DoubleSide });
  }

  /* ---------- Parts of pieces ---------- */
  function quadUp(b, p, uv, tint, down) {
    var ax = p[2][0] - p[0][0], az = p[2][2] - p[0][2], bx = p[3][0] - p[1][0], bz = p[3][2] - p[1][2];
    var up = az * bx - ax * bz > 0;
    if (up === !!down) { p = [p[3], p[2], p[1], p[0]]; uv = [uv[3], uv[2], uv[1], uv[0]]; }
    b.quad(p, uv, tint);
  }
  function log(kit, from, to, r, t) { kit.of("wood").pole([from, to], [r, r * 0.92], 6, tone(WOODS[0], (0.80 + kit.r() * 0.36) * (t || 1))); }
  function board(kit, from, to, w, h, tier, t) { kit.of("wood").beam(from, to, w, h, tone(WOODS[tier], (0.84 + kit.r() * 0.28) * (t || 1))); }
  function blocks(kit, x0, x1, y0, y1, size, hz) {
    var rows = Math.max(1, Math.round((y1 - y0) / 0.31)), rh = (y1 - y0) / rows;
    for (var n = 0; n < rows; n++) {
      var count = Math.max(1, Math.round((x1 - x0) / size)), at = x0, cuts = [];
      for (var i = 0; i < count; i++) cuts.push(0.75 + kit.r() * 0.5);
      var sum = cuts.reduce(function (a, b) { return a + b; }, 0);
      for (i = 0; i < count; i++) {
        var w = cuts[i] / sum * (x1 - x0);
        kit.block(at + w / 2, y0 + (n + 0.5) * rh, 0, w / 2 - 0.008, rh / 2 - 0.008, hz + kit.r() * 0.02, 0, 0.022, { wild: 0.05, tone: 1.02, skip: n + 1 < rows ? "23" : "2" });
        at += w;
      }
    }
    /* Clay in the joints. */
    var b = kit.of("clay"), joint = tone(CLAY, 0.62), uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
    [1, -1].forEach(function (s) { b.quad([[x0, y0, s * (hz - 0.03)], [x1, y0, s * (hz - 0.03)], [x1, y1, s * (hz - 0.03)], [x0, y1, s * (hz - 0.03)]].slice()[s > 0 ? "slice" : "reverse"](), uv, joint); });
  }
  function plaster(kit, x0, x1, y0, y1, z) {
    var b = kit.of("clay"), nx = Math.max(1, Math.round((x1 - x0) / 0.5)), ny = Math.max(1, Math.round((y1 - y0) / 0.5)), u0 = kit.r() * 4;
    function wear(y) { return y < 1.15 ? 0.84 : 1; }
    [1, -1].forEach(function (s) {
      var bulge = [];
      for (var i = 0; i <= nx; i++) { bulge.push([]); for (var j = 0; j <= ny; j++) bulge[i].push(i % nx && j % ny ? kit.r() * 0.022 : 0); }
      function at(i, j) { return [mix(x0, x1, i / nx), mix(y0, y1, j / ny), s * (z + bulge[i][j])]; }
      for (i = 0; i < nx; i++) for (j = 0; j < ny; j++) {
        var q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], lo = tone(CLAY, wear(q[0][1])), hi = tone(CLAY, wear(q[2][1]));
        var uv = q.map(function (p) { return [u0 + p[0] / 1.6, p[1] / 1.6]; });
        if (s < 0) { q.reverse(); uv.reverse(); b.quad(q, uv, [hi, hi, lo, lo]); } else b.quad(q, uv, [lo, lo, hi, hi]);
      }
    });
  }
  function reedPanel(kit, x0, x1, y0, y1) {
    var b = kit.of("thatch"), rows = Math.max(1, Math.round((y1 - y0) / 0.72)), step = (y1 - y0) / rows;
    [1, -1].forEach(function (s) {
      for (var n = 0; n < rows; n++) {
        var low = y0 + n * step - (n ? 0.22 : 0), high = y0 + (n + 1) * step, u = kit.r() * 3, z = s * (0.035 + n * 0.004), t = tone(REED, 0.74 + kit.r() * 0.22);
        var q = [[x0, low, z + s * 0.035], [x1, low, z + s * 0.035], [x1, high, z], [x0, high, z]], uv = [[u, 0.03], [u + (x1 - x0) / 1.7, 0.03], [u + (x1 - x0) / 1.7, 0.97], [u, 0.97]];
        if (s < 0) { q.reverse(); uv.reverse(); }
        b.quad(q, uv, [tone(t, s > 0 ? 0.8 : 1), tone(t, s > 0 ? 0.8 : 1), tone(t, s > 0 ? 1 : 0.8), tone(t, s > 0 ? 1 : 0.8)]);
      }
    });
  }
  /** Part of a wall between x0 and x1, y0 and y1. */
  function fill(kit, tier, x0, x1, y0, y1) {
    var n, i, w, x;
    if (tier === 0) {
      reedPanel(kit, x0, x1, y0, y1);
      [1, -1].forEach(function (s) {
        for (n = Math.max(1, Math.round((y1 - y0) / 0.9)), i = 0; i < n; i++) { var y = y0 + (i + 0.55) * (y1 - y0) / n; log(kit, [x0, y, s * 0.085], [x1, y + (kit.r() - 0.5) * 0.05, s * 0.085], 0.024); }
      });
      return;
    }
    if (tier === 1) {
      n = Math.max(1, Math.round((x1 - x0) / 0.24)); w = (x1 - x0) / n;
      for (i = 0; i < n; i++) { x = x0 + (i + 0.5) * w; board(kit, [x, y0, (i % 2 ? 1 : -1) * 0.012], [x, y1, (i % 2 ? 1 : -1) * 0.012], 0.05, w + 0.012, 1); }
      return;
    }
    var plinth = Math.min(y1, 0.93);
    if (y0 < plinth) blocks(kit, x0, x1, y0, plinth, 0.48, 0.115);
    if (y1 > plinth) plaster(kit, x0, x1, Math.max(y0, plinth), y1, 0.075);
  }
  function rail(kit, tier, x0, x1, y) {
    if (tier === 0) log(kit, [x0, y, 0], [x1, y, 0], 0.06);
    else board(kit, [x0, y, 0], [x1, y, 0], tier === 1 ? 0.13 : 0.20, tier === 1 ? 0.11 : 0.15, tier);
  }
  function post(kit, tier, x, y0, y1, size) {
    if (tier === 0) log(kit, [x, y0, 0], [x, y1, 0], size || 0.07);
    else board(kit, [x, y0, 0], [x, y1, 0], tier === 1 ? 0.13 : 0.207, tier === 1 ? 0.13 : 0.17, tier);
  }

  /** Beam on top of a wall; it closes the height of the floor above as well. */
  function plate(kit, tier) {
    if (tier === 0) { log(kit, [-IN, TOP - 0.05, 0], [IN, TOP - 0.05, 0], 0.075); log(kit, [-IN, TOP + 0.08, 0], [IN, TOP + 0.08, 0], 0.07); }
    else board(kit, [-IN, TOP + 0.01, 0], [IN, TOP + 0.01, 0], tier === 1 ? 0.15 : 0.21, 0.27, tier);
  }

  var WALLS = {
    wall: function (kit, tier) {
      fill(kit, tier, -IN, IN, 0, TOP);
      plate(kit, tier); if (tier < 2) rail(kit, tier, -IN, IN, 0.06);
      if (tier === 1) rail(kit, tier, -IN, IN, 1.4);
      if (tier === 2) {
        rail(kit, tier, -IN, IN, 0.98); post(kit, tier, 0, 1.05, TOP - 0.14);
        var s = kit.r() < 0.5 ? 1 : -1;
        [-1, 1].forEach(function (e) { board(kit, [e * 0.12, s * e > 0 ? 1.08 : 2.6, 0], [e * (IN - 0.05), s * e > 0 ? 2.6 : 1.08, 0], 0.205, 0.13, 2); });
      }
    },
    window: function (kit, tier) {
      fill(kit, tier, -IN, -WIN.x, 0, TOP); fill(kit, tier, WIN.x, IN, 0, TOP);
      fill(kit, tier, -WIN.x, WIN.x, 0, WIN.y0); fill(kit, tier, -WIN.x, WIN.x, WIN.y1, TOP);
      plate(kit, tier); if (tier < 2) rail(kit, tier, -IN, IN, 0.06);
      post(kit, tier, -WIN.x, tier === 2 ? 1 : 0, TOP - 0.1); post(kit, tier, WIN.x, tier === 2 ? 1 : 0, TOP - 0.1);
      rail(kit, tier, -WIN.x - 0.12, WIN.x + 0.12, WIN.y0); rail(kit, tier, -WIN.x, WIN.x, WIN.y1);
      if (tier === 0) return;
      /* Open shutters outside and inside of the frame, and a mullion. */
      board(kit, [0, WIN.y0, 0], [0, WIN.y1, 0], 0.05, 0.05, tier);
      board(kit, [-WIN.x, 1.58, 0], [WIN.x, 1.58, 0], 0.05, 0.05, tier);
    },
    doorway: function (kit, tier) {
      fill(kit, tier, -IN, -DOOR, 0, TOP); fill(kit, tier, DOOR, IN, 0, TOP); fill(kit, tier, -DOOR, DOOR, DOOR_H, TOP);
      plate(kit, tier);
      post(kit, tier, -DOOR - 0.07, 0, TOP - 0.1); post(kit, tier, DOOR + 0.07, 0, TOP - 0.1); rail(kit, tier, -DOOR - 0.1, DOOR + 0.1, DOOR_H + 0.07);
    },
    halfwall: function (kit, tier) {
      var i;
      if (tier === 0) {
        rail(kit, 0, -IN, IN, 0.96); rail(kit, 0, -IN, IN, 0.12);
        for (i = 0; i < 4; i++) { var x = -IN + (i + 0.5) * IN / 2, s = i % 2 ? 0.3 : -0.3; log(kit, [x - s, 0.12, 0.03], [x + s, 0.96, 0.03], 0.03); log(kit, [x + s, 0.12, -0.03], [x - s, 0.96, -0.03], 0.03); }
      } else if (tier === 1) {
        fill(kit, 1, -IN, IN, 0.04, 0.92); board(kit, [-IN, 0.97, 0], [IN, 0.97, 0], 0.19, 0.07, 1);
      } else {
        blocks(kit, -IN, IN, 0, 0.9, 0.48, 0.115);
        for (i = 0; i < 3; i++) kit.block((i - 1) * IN * 2 / 3, 0.95, 0, IN / 3 - 0.006, 0.05, 0.155, 0, 0.02, { tone: 1.08 });
      }
    }
  };
  /** Deck of a foundation or floor; its top is y = 0. */
  function deck(kit, tier, storey) {
    var i, n;
    if (tier === 0) {
      for (n = 13, i = 0; i < n; i++) log(kit, [-H + 0.01, -0.108, -H + (i + 0.5) * C / n], [H - 0.01, -0.108, -H + (i + 0.5) * C / n], 0.112 + kit.r() * 0.006);
      for (i = -1; i <= 1; i++) log(kit, [i * 1.1, -0.27, -H + 0.02], [i * 1.1, -0.27, H - 0.02], 0.07, 0.8);
      return;
    }
    if (tier === 1 || storey) for (n = 11, i = 0; i < n; i++) board(kit, [-H + 0.004, tier === 1 ? -0.03 : -0.12, -H + (i + 0.5) * C / n], [H - 0.004, tier === 1 ? -0.03 : -0.12, -H + (i + 0.5) * C / n], C / n - 0.012, 0.055, 1, tier === 1 ? 1 : 0.8);
    if (tier === 1 || storey) for (i = -1; i <= 1; i++) board(kit, [i * 1.05, tier === 1 ? -0.14 : -0.21, -H + 0.02], [i * 1.05, tier === 1 ? -0.14 : -0.21, H - 0.02], 0.12, 0.15, tier === 1 ? 1 : 2, 0.8);
    if (tier === 2) for (i = 0; i < 4; i++) for (n = 0; n < 3; n++) {
      var shift = i % 2 ? 0.16 : -0.16, x0 = n ? -H + n + shift : -H, x1 = n < 2 ? -H + n + 1 + shift : H;
      kit.block((x0 + x1) / 2, -0.045, -H + (i + 0.5) * C / 4, (x1 - x0) / 2 - 0.008, 0.045, C / 8 - 0.008, 0, 0.014, { tone: 0.92, skip: "2" });
    }
    if (tier === 2 && !storey) quadUp(kit.of("clay"), [[-H, -0.03, -H], [H, -0.03, -H], [H, -0.03, H], [-H, -0.03, H]], [[0, 0], [2, 0], [2, 2], [0, 2]], tone(CLAY, 0.5));
  }
  /** Flight of steps rising along +z from (z0, y0) over length and drop. */
  function flight(kit, tier, half, z0, y0, length, drop, floor) {
    var n = Math.max(1, Math.round(drop / 0.25)), rise = drop / n, run = length / n, i, side;
    for (i = 0; i < n; i++) {
      var z = z0 + (i + 0.5) * run, y = y0 + (i + 1) * rise;
      if (tier === 0) { log(kit, [-half, y - 0.08, z - run * 0.22], [half, y - 0.08, z - run * 0.22], 0.085); log(kit, [-half, y - 0.08, z + run * 0.28], [half, y - 0.08, z + run * 0.28], 0.08); }
      else if (tier === 1) board(kit, [-half, y - 0.03, z - 0.01], [half, y - 0.03, z - 0.01], run + 0.05, 0.06, 1);
      else {
        /* Under the stairs the stone reaches to the ground. */
        var low = floor ? y0 - 0.4 : Math.max(y0, y - rise * 2.4);
        for (side = -1; side <= 1; side += 2) kit.block(side * half / 2, (y + low) / 2, z, half / 2 - 0.004, (y - low) / 2, run / 2 + 0.012, 0, 0.02, { tone: 1.0, wild: 0.02, skip: "2" });
      }
    }
    if (tier < 2) for (side = -1; side <= 1; side += 2) {
      var a = [side * (half - 0.06), y0 - 0.12, z0], b = [side * (half - 0.06), y0 + drop - 0.12, z0 + length];
      if (tier === 0) log(kit, a, b, 0.085, 0.85); else board(kit, a, b, 0.09, 0.26, 1, 0.85);
    }
  }
  function doorLeaf(kit, tier) {
    var w = DOOR * 2 - 0.05, h = DOOR_H - 0.015, i, n;
    if (tier === 0) {
      for (n = 11, i = 0; i < n; i++) log(kit, [(i + 0.5) * w / n, 0.05, 0], [(i + 0.5) * w / n, h - kit.r() * 0.05, 0], 0.058);
      [0.35, 1.1, 1.85].forEach(function (y) { log(kit, [0, y, 0.065], [w, y, 0.065], 0.035, 0.8); log(kit, [0, y, -0.065], [w, y, -0.065], 0.035, 0.8); });
      return;
    }
    for (n = 6, i = 0; i < n; i++) board(kit, [(i + 0.5) * w / n, 0.04, 0], [(i + 0.5) * w / n, h, 0], 0.05, w / n - 0.008, tier, tier === 2 ? 1.25 : 1);
    [1, -1].forEach(function (s) {
      board(kit, [0.03, 0.35, s * 0.045], [w - 0.03, 0.35, s * 0.045], 0.04, 0.16, tier); board(kit, [0.03, 1.85, s * 0.045], [w - 0.03, 1.85, s * 0.045], 0.04, 0.16, tier);
      board(kit, [0.10, 0.45, s * 0.043], [w - 0.10, 1.75, s * 0.043], 0.036, 0.14, tier);
      /* Hinges and handle, dark as old iron. */
      var iron = [0.13, 0.12, 0.12], b = kit.of("wood");
      if (tier === 2) { b.beam([0, 0.35, s * 0.068], [w * 0.7, 0.35, s * 0.068], 0.012, 0.05, iron); b.beam([0, 1.85, s * 0.068], [w * 0.7, 1.85, s * 0.068], 0.012, 0.05, iron); }
      b.beam([w - 0.13, 0.98, s * 0.09], [w - 0.13, 1.20, s * 0.09], 0.03, 0.03, iron);
    });
  }
  /**
   * One slope of a roof cell, rising along +z. x0(s): left edge at the share s
   * of the slope; swap mirrors it over the diagonal for the other half of a
   * corner; over: how far it hangs over below, left and right.
   */
  function slope(kit, tier, x0, x1, swap, over) {
    function at(x, s, lift) { var y = s * RISE + LIFT + lift; return swap ? [-H + s * C, y, x] : [x, y, -H + s * C]; }
    var from = -over, rows, n, i, k;
    function row(s0, s1, lift0, lift1, each) {
      var a0 = x0(s0), a1 = x0(s1), width = x1 - a0;
      if (width > 0.02) each(a0, Math.min(a1, x1), width, function (x, top) { return at(x, top ? s1 : s0, top ? lift1 : lift0); });
    }
    if (tier === 0) {
      rows = 5;
      for (n = 0; n < rows; n++) {
        var s0 = mix(from, 1, n / rows) - (n ? 0.05 : 0), s1 = Math.min(1.01, mix(from, 1, (n + 1) / rows) + 0.10), u = kit.r() * 3, t = tone(REED, 0.78 + kit.r() * 0.22);
        [0, 0.05].forEach(function (more) {
          row(s0 + more * 0.6, s1, 0.10 - more, 0.03, function (a0, a1, w, p) {
            quadUp(kit.of("thatch"), [p(a0), p(x1), p(x1, 1), p(a1, 1)], [[u, 0.02], [u + w / 1.7, 0.02], [u + w / 1.7, 0.96], [u + (a1 - a0) / 1.7, 0.96]], [tone(t, 1.08), tone(t, 1.08), tone(t, 0.6), tone(t, 0.6)]);
          });
        });
      }
    } else if (tier === 1) {
      rows = 9;
      for (n = 0; n < rows; n++) row(mix(from, 1, n / rows), Math.min(1, mix(from, 1, (n + 1.25) / rows)), 0.075, 0.03, function (a0, a1, w, p) {
        var count = Math.max(1, Math.round(w / 0.27)), b = kit.of("wood"), off = n % 2 ? 0.5 : 0;
        for (i = 0; i <= count; i++) {
          var l = Math.max(a0, a0 + (i - off) / count * w), r = Math.min(x1, a0 + (i + 1 - off) / count * w) - 0.008;
          if (r - l < 0.02) continue;
          var tint = tone(WOODS[1], 0.62 + kit.r() * 0.34), l1 = Math.max(l, a1), r1 = Math.max(r, l1), u = kit.r() * 4, v = kit.r() * 4, uv = [[u, v], [u, v + r - l], [u + 0.25, v + r - l], [u + 0.25, v]];
          var low = [p(l), p(r)], under = low.map(function (q) { return [q[0], q[1] - 0.045, q[2]]; });
          quadUp(b, [p(l), p(r), p(r1, 1), p(l1, 1)], uv, tint);
          b.quad([under[0], under[1], low[1], low[0]], [[u, v], [u, v + r - l], [u + 0.02, v + r - l], [u + 0.02, v]], tone(tint, 0.7));
        }
      });
    } else {
      rows = 8;
      for (n = 0; n < rows; n++) row(mix(from, 1, n / rows), Math.min(1, mix(from, 1, (n + 1.15) / rows)), 0.09, 0.045, function (a0, a1, w, p) {
        var count = Math.max(1, Math.round(w / 0.25)), b = kit.of("clay");
        for (i = 0; i < count; i++) {
          var tint = tone(TILE, 0.72 + kit.r() * 0.42), l = a0 + i / count * w, step = w / count, wave = [0, 0.055, 0.055, 0, 0];
          var xs = [0, 0.22, 0.52, 0.74, 1].map(function (f) { return l + f * step; });
          for (k = 0; k < 4; k++) {
            var q0 = p(xs[k]), q1 = p(xs[k + 1]), t0 = p(Math.max(xs[k], a1), 1), t1 = p(Math.max(xs[k + 1], a1), 1), dark = k === 3 ? 0.62 : 1;
            q0[1] += wave[k]; q1[1] += wave[k + 1]; t0[1] += wave[k]; t1[1] += wave[k + 1];
            quadUp(b, [q0, q1, t1, t0], [[i * 0.3, 0], [i * 0.3 + 0.07, 0], [i * 0.3 + 0.07, 0.25], [i * 0.3, 0.25]], tone(tint, dark));
          }
        }
      });
    }
    /* Boards and rafters below. */
    if (tier) for (n = 0; n < 6; n++) row(mix(from * 0.9, 1, n / 6), mix(from * 0.9, 1, (n + 1.02) / 6), 0.02, 0.02, function (a0, a1, w, p) {
      var v = kit.r() * 4;
      quadUp(kit.of("wood"), [p(a0), p(x1), p(x1, 1), p(a1, 1)], [[a0 / 2, v], [x1 / 2, v], [x1 / 2, v + 0.5], [a1 / 2, v + 0.5]], tone(WOODS[1], 0.62 + kit.r() * 0.2), true);
    });
    for (i = -1; i <= 1; i++) {
      /* On a corner the hip cuts the rafters off. */
      var x = i * 1.1, end = x0(1) > 0 ? (x + H) / C : 1;
      line(x, from * 0.8, end);
    }
    function line(x, s0, s1) { if (tier === 0) log(kit, at(x, s0, -0.05), at(x, s1, -0.05), 0.05, 0.85); else board(kit, at(x, s0, -0.05), at(x, s1, -0.05), 0.09, 0.12, tier, 0.8); }
    if (tier === 0) for (n = 0; n < 4; n++) row((n + 0.3) / 4, (n + 0.3) / 4, 0.02, 0.02, function (a0, a1, w, p) { log(kit, p(a0), p(x1), 0.03, 0.85); });
  }
  function roofCell(kit, tier, corner, low, left, right) {
    var hang = 0.14, side = 0.24;
    if (!corner) {
      slope(kit, tier, function () { return -H - (left ? side : 0); }, H + (right ? side : 0), false, low ? hang : 0);
      return;
    }
    [false, true].forEach(function (swap) { slope(kit, tier, function (s) { return -H + s * C; }, H, swap, hang); });
    var a = -H - hang * C, y = LIFT + 0.11;
    ridge(kit, tier, [a, y - hang * RISE, a], [H, y + RISE, H]);
  }
  function ridge(kit, tier, from, to) {
    var b = kit.of(tier === 2 ? "clay" : "wood"), n = 7;
    if (tier < 2) { log(kit, from, to, tier ? 0.085 : 0.10, 0.9); return; }
    for (var i = 0; i < n; i++) {
      var p = function (f, up) { return [mix(from[0], to[0], f), mix(from[1], to[1], f) + up, mix(from[2], to[2], f)]; };
      b.pole([p(i / n, 0.01), p((i + 1.08) / n, 0)], [0.125, 0.105], 8, tone(TILE, 0.75 + kit.r() * 0.35));
    }
  }
  function gable(kit, tier, h0, h1) {
    var n = tier === 0 ? 20 : 12, w = C / n, i;
    function top(x) { return mix(h0, h1, (x + H) / C) + LIFT - 0.03; }
    for (i = 0; i < n; i++) {
      var x = -H + (i + 0.5) * w, l = x - w / 2, r = x + w / 2, a = Math.max(0.01, top(l)), c = Math.max(0.01, top(r)), t = 0.82 + kit.r() * 0.3, u = kit.r() * 4;
      if (Math.max(a, c) < 0.09) continue;
      if (tier === 0) { log(kit, [x, 0, 0], [x, Math.max(0.05, top(x) - 0.02), 0], 0.074); continue; }
      [1, -1].forEach(function (s) {
        var z = s * (tier === 1 ? 0.03 + (i % 2) * 0.01 : 0.07), e = tier === 1 ? -0.008 : 0, q = [[l + e, 0, z], [r - e, 0, z], [r - e, c, z], [l + e, a, z]];
        var uv = tier === 1 ? [[0, u], [0, u + w], [c / 2, u + w], [a / 2, u]] : [[l / 1.6, 0], [r / 1.6, 0], [r / 1.6, c / 1.6], [l / 1.6, a / 1.6]];
        if (s < 0) { q.reverse(); uv.reverse(); }
        kit.of(tier === 1 ? "wood" : "clay").quad(q, uv, tier === 1 ? tone(WOODS[1], t) : CLAY);
      });
    }
    if (tier) board(kit, [-H, 0.02, 0], [H, 0.02, 0], tier === 1 ? 0.14 : 0.2, 0.16, tier);
    if (tier === 2 && Math.max(h0, h1) > 1) { var m = h0 > h1 ? -0.75 : h1 > h0 ? 0.75 : 0; board(kit, [m, 0.1, 0], [m, top(m) - 0.05, 0], 0.17, 0.15, 2); }
  }

  /* ---------- Bases ---------- */
  function hash(p) { return Math.abs(Math.sin(p.i * 12.99 + p.k * 78.23 + p.l * 37.7 + (p.a || 0) * 9.1) * 43758.5) % 1; }

  function create(THREE, shared) {
    var mats = Object.assign({}, shared, { clay: clayMaterial(THREE) }), templates = {}, ghosts = {};

    /** Vertex arrays of a finished kit, one set per material. */
    function harvest(kit) {
      var out = {};
      Object.keys(kit.builders).forEach(function (name) {
        var b = kit.builders[name];
        if (b.pos.length) out[name] = { pos: b.pos, nor: b.nor, uv: b.uv, col: b.col };
      });
      Object.keys(kit.stoneParts).forEach(function (name) {
        var s = kit.stoneParts[name], o = { pos: [], nor: [], uv: [], col: [] };
        s.idx.forEach(function (i) {
          for (var n = 0; n < 3; n++) { o.pos.push(s.pos[i * 3 + n]); o.nor.push(s.nor[i * 3 + n]); o.col.push(s.col[i * 3 + n]); }
          o.uv.push(s.uv[i * 2], s.uv[i * 2 + 1]);
        });
        out[name] = o;
      });
      return out;
    }
    function make(seed, build) {
      var kit = new InselAdventure.PlaceParts.Kit(THREE, mats, seed);
      build(kit);
      return harvest(kit);
    }
    /** flags: whatever changes the shape, as a string. */
    function template(type, tier, variant, flags) {
      var key = type + tier + "/" + variant + "/" + (flags || "");
      if (templates[key]) return templates[key];
      var seed = 17 + Grid.ORDER.indexOf(type) * 101 + tier * 31 + variant * 7;
      return templates[key] = make(seed, function (kit) {
        if (WALLS[type]) WALLS[type](kit, tier);
        else if (type === "foundation" || type === "floor") deck(kit, tier, type === "floor");
        else if (type === "stairs") flight(kit, tier, 1.3, -H, 0, C, Grid.STOREY);
        else if (type === "door") doorLeaf(kit, tier);
        else if (type === "roof" || type === "corner") roofCell(kit, tier, type === "corner", flags[0] === "1", flags[1] === "1", flags[2] === "1");
        else if (type === "gable") { var h = flags.split("|"); gable(kit, tier, +h[0], +h[1]); }
      });
    }
    function roofFlags(base, p) {
      var D = Grid.DIRS;
      function free(d) { d = (d + 4) % 4; var c = base.cover(p.i + D[d][0], p.k + D[d][1], p.l); return !c || c.type !== "roof" && c.type !== "corner"; }
      return "" + (free(p.d + 2) ? 1 : 0) + (free(p.d + 3) ? 1 : 0) + (free(p.d + 1) ? 1 : 0);
    }
    /** What the ground decides: posts and skirting, steps from the terrain. */
    function grounded(base, p, ground, seed) {
      return make(seed, function (kit) {
        if (p.type === "steps") {
          var shape = base.stepsShape(p, ground);
          flight(kit, p.tier, Grid.STEPS_W / 2, -shape.length, -shape.drop, shape.length, shape.drop, true);
          return;
        }
        for (var d = 0; d < 4; d++) {
          var dir = Grid.DIRS[d], beside = base.cover(p.i + dir[0], p.k + dir[1], 0), low = 0, n, y;
          if (beside) continue;
          for (n = -2; n <= 2; n++) {
            var w = base.toWorld((p.i + dir[0] * 0.5 + dir[1] * n / 4) * C, (p.k + dir[1] * 0.5 + dir[0] * n / 4) * C);
            low = Math.min(low, ground(w.x, w.z) - base.y);
          }
          low -= 0.25;
          /* Made along the +z side, then turned to its own. */
          kit.of("wood").matrix.makeRotationY(d * Math.PI / 2); kit.of("clay").matrix.copy(kit.of("wood").matrix);
          var z = H - 0.07;
          if (p.tier === 0) {
            for (y = -0.36; y > low; y -= 0.20) log(kit, [-H, y, z], [H, y + (kit.r() - 0.5) * 0.04, z], 0.052);
            for (n = -1; n <= 1; n++) log(kit, [n * 1.38, 0.0, z + 0.03], [n * 1.38, low - 0.3, z + 0.03], 0.085);
          } else if (p.tier === 1) {
            for (y = -0.17; y > low - 0.1; y -= 0.23) board(kit, [-H, y, z + 0.02], [H, y, z + 0.02], 0.045, 0.215, 1, 0.92);
            for (n = -1; n <= 1; n++) board(kit, [n * 1.42, -0.06, z], [n * 1.42, low - 0.3, z], 0.15, 0.15, 1, 0.75);
          } else {
            var stone = kit.part("stone"), at = stone.pos.length;
            blocks(kit, -H, H, low, -0.09, 0.62, 0.13);
            var c = Math.cos(d * Math.PI / 2), s = Math.sin(d * Math.PI / 2);
            for (n = at; n < stone.pos.length; n += 3) {
              var X = stone.pos[n], Z = stone.pos[n + 2] + H - 0.13, NX = stone.nor[n], NZ = stone.nor[n + 2];
              stone.pos[n] = X * c + Z * s; stone.pos[n + 2] = -X * s + Z * c; stone.nor[n] = NX * c + NZ * s; stone.nor[n + 2] = -NX * s + NZ * c;
            }
          }
        }
        kit.of("wood").matrix.identity(); kit.of("clay").matrix.identity();
      });
    }
    /** Corners shared by walls get one post, ridges one cap: put(key, build) for each of them. */
    function joints(base, put) {
      var posts = {}, caps = {};
      base.pieces.forEach(function (p) {
        if (WALLS[p.type]) {
          for (var e = 0; e < 2; e++) {
            var i = p.i + (p.a ? 0 : e), k = p.k + (p.a ? e : 0), key = i + "," + k + "," + p.l, had = posts[key] || (posts[key] = { x: (i - 0.5) * C, z: (k - 0.5) * C, y: p.l * Grid.STOREY, tier: 0, h: 0 });
            had.tier = Math.max(had.tier, p.tier); had.h = Math.max(had.h, p.type === "halfwall" ? 1.06 : Grid.STOREY - 0.03);
          }
        } else if (p.type === "roof") {
          var d = Grid.DIRS[p.d], next = base.cover(p.i + d[0], p.k + d[1], p.l);
          if (next && next.type === "roof" && next.d === p.d) return;
          var cx = (p.i + d[0] / 2) * C, cz = (p.k + d[1] / 2) * C, y = p.l * Grid.STOREY + (base.roofOffset(p) + 1) * RISE + LIFT + 0.06, id = [Math.round(cx * 2), Math.round(cz * 2), Math.round(y * 10)].join();
          if (caps[id]) return;
          caps[id] = 1;
          put("cap" + [id, p.d, p.tier].join(), function (kit) { ridge(kit, p.tier, [cx - d[1] * (H + 0.12), y, cz - d[0] * (H + 0.12)], [cx + d[1] * (H + 0.12), y, cz + d[0] * (H + 0.12)]); });
        }
      });
      Object.keys(posts).forEach(function (key) {
        var q = posts[key];
        put("post" + [key, q.tier, q.h].join(), function (kit) {
          if (q.tier === 0) log(kit, [q.x, q.y, q.z], [q.x, q.y + q.h, q.z], 0.105);
          else if (q.h < 2 && q.tier === 2) kit.block(q.x, q.y + 0.52, q.z, 0.15, 0.54, 0.15, 0, 0.03, { tone: 0.95 });
          else board(kit, [q.x, q.y, q.z], [q.x, q.y + q.h, q.z], q.tier === 1 ? 0.19 : 0.25, q.tier === 1 ? 0.19 : 0.25, q.tier);
        });
      });
    }
    /** The vertex arrays of a piece at its place in the base. */
    function placed(parts, x, y, z, turn, shade) {
      var c = Math.cos(turn), s = Math.sin(turn), out = {};
      Object.keys(parts).forEach(function (name) {
        var P = parts[name].pos, N = parts[name].nor, K = parts[name].col, size = P.length;
        var pos = new Float32Array(size), nor = new Float32Array(size), col = new Float32Array(size);
        for (var n = 0; n < size; n += 3) {
          pos[n] = P[n] * c + P[n + 2] * s + x; pos[n + 1] = P[n + 1] + y; pos[n + 2] = -P[n] * s + P[n + 2] * c + z;
          nor[n] = N[n] * c + N[n + 2] * s; nor[n + 1] = N[n + 1]; nor[n + 2] = -N[n] * s + N[n + 2] * c;
          col[n] = K[n] * shade; col[n + 1] = K[n + 1] * shade; col[n + 2] = K[n + 2] * shade;
        }
        out[name] = { pos: pos, nor: nor, col: col, uv: new Float32Array(parts[name].uv), box: new THREE.Box3().setFromArray(pos) };
      });
      return out;
    }
    /** One geometry from the arrays of many pieces. */
    function geometryOf(list) {
      var size = 0, at = 0, box = new THREE.Box3();
      list.forEach(function (part) { size += part.pos.length; if (part.box) box.union(part.box); });
      var pos = new Float32Array(size), nor = new Float32Array(size), col = new Float32Array(size), uv = new Float32Array(size / 3 * 2);
      list.forEach(function (part) {
        pos.set(part.pos, at); nor.set(part.nor, at); col.set(part.col, at); uv.set(part.uv, at / 3 * 2);
        at += part.pos.length;
      });
      var g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
      g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      if (box.isEmpty()) g.computeBoundingSphere();
      else g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      return g;
    }
    function gableFlags(base, p) {
      var line = base.gableLine(p.a, p.i, p.k, p.l) || [0.1, 0.1];
      return (p.a ? line.slice().reverse() : line).map(function (v) { return v.toFixed(2); }).join("|");
    }
    function flagsOf(base, p) { return p.type === "roof" || p.type === "corner" ? roofFlags(base, p) : p.type === "gable" ? gableFlags(base, p) : ""; }

    /** What the ground and the neighbours decide about a piece, as a string. */
    function footing(base, p, ground) {
      if (p.type === "steps") { var shape = base.stepsShape(p, ground); return [shape.length, shape.drop].join(); }
      if (p.type !== "foundation") return "";
      return Grid.DIRS.map(function (d) { return base.cover(p.i + d[0], p.k + d[1], 0) ? 1 : 0; }).join("");
    }

    /** Group that shows a base; call update after every change. */
    function BaseView(base, ground) {
      this.base = base; this.ground = ground; this.group = new THREE.Group(); this.meshes = {}; this.doors = [];
      this.made = {};   // arrays of every piece and joint, by all that decides their shape
      this.group.position.set(base.x, base.y, base.z); this.group.rotation.y = base.rot;
      this.update();
    }
    BaseView.prototype.update = function () {
      var base = this.base, ground = this.ground, group = this.group, meshes = this.meshes, lists = {}, doors = this.doors = [];
      var before = this.made, made = this.made = {};
      function keep(key, build) {
        var parts = made[key] = before[key] || build();
        Object.keys(parts).forEach(function (name) { (lists[name] = lists[name] || []).push(parts[name]); });
      }
      group.children.filter(function (m) { return m.userData.door; }).forEach(function (m) { group.remove(m); });
      base.pieces.forEach(function (p) {
        var at = base.place(p), h = hash(p), shade = 0.90 + h * 0.16;
        if (p.type === "door") {
          var mesh = new THREE.Mesh(ghost("door", p.tier, "").real, mats.wood), hinge = p.d % 2 ? 1 : -1;
          var c = Math.cos(at.turn), s = Math.sin(at.turn);
          mesh.position.set(at.x + hinge * DOOR * c, at.y, at.z - hinge * DOOR * s);
          mesh.castShadow = mesh.receiveShadow = true;
          mesh.userData.door = true;
          var leaf = { piece: p, mesh: mesh, shut: at.turn + (hinge > 0 ? Math.PI : 0), swing: p.open ? 1 : 0, way: p.d > 1 ? 1.75 : -1.75 };
          mesh.rotation.y = leaf.shut + leaf.swing * leaf.way;
          group.add(mesh); doors.push(leaf);
          return;
        }
        var flags = flagsOf(base, p), below = footing(base, p, ground), key = [p.type, p.tier, at.x, at.y, at.z, at.turn, h].join();
        function onGround(turn) { return placed(grounded(base, p, ground, 40 + Math.floor(h * 900)), at.x, at.y, at.z, turn, shade); }
        if (p.type === "steps") { keep(key + "/" + below, function () { return onGround(at.turn); }); return; }
        keep(key + "/" + flags, function () {
          return placed(template(p.type, p.tier, p.type === "gable" || p.type === "corner" ? 0 : Math.floor(h * 3), flags), at.x, at.y, at.z, at.turn, shade);
        });
        if (p.type === "foundation") keep(key + "/below" + below, function () { return onGround(0); });
      });
      joints(base, function (key, build) { keep(key, function () { return placed(make(5, build), 0, 0, 0, 0, 1); }); });
      Object.keys(meshes).forEach(function (name) { if (!lists[name]) { group.remove(meshes[name]); meshes[name].geometry.dispose(); delete meshes[name]; } });
      Object.keys(lists).forEach(function (name) {
        var g = geometryOf(lists[name]), mesh = meshes[name];
        if (mesh) { mesh.geometry.dispose(); mesh.geometry = g; return; }
        mesh = meshes[name] = new THREE.Mesh(g, mats[name]);
        mesh.castShadow = mesh.receiveShadow = true;
        group.add(mesh);
      });
    };
    /** Doors swing open and shut. */
    BaseView.prototype.animate = function (dt) {
      for (var n = 0; n < this.doors.length; n++) {
        var leaf = this.doors[n], wanted = leaf.piece.open ? 1 : 0;
        if (leaf.swing === wanted) continue;
        leaf.swing += Math.max(-dt * 2.8, Math.min(dt * 2.8, wanted - leaf.swing));
        leaf.mesh.rotation.y = leaf.shut + leaf.swing * leaf.swing * (3 - 2 * leaf.swing) * leaf.way;
      }
    };
    BaseView.prototype.dispose = function () {
      for (var name in this.meshes) this.meshes[name].geometry.dispose();
    };

    /** Shape for the preview, cached: { shape } plain, { real } with colours. */
    function ghost(type, tier, flags) {
      var key = type + tier + "/" + flags;
      if (ghosts[key]) return ghosts[key];
      var parts = type === "steps" ? make(3, function (kit) { flight(kit, tier, Grid.STEPS_W / 2, -1.1, -0.95, 1.1, 0.95); }) : template(type, tier, 0, flags), list = [];
      if (type === "foundation") {
        var legs = make(4, function (kit) { [-1, 1].forEach(function (x) { [-1, 1].forEach(function (z) { board(kit, [x * 1.38, -0.1, z * 1.38], [x * 1.38, -2.2, z * 1.38], 0.16, 0.16, 1); }); }); });
        list.push(legs.wood);
      }
      Object.keys(parts).forEach(function (name) { list.push(parts[name]); });
      return ghosts[key] = { real: geometryOf(list) };
    }
    return {
      BaseView: BaseView,
      ghost: function (base, p) { return ghost(p.type, p.tier, flagsOf(base, p)).real; }
    };
  }

  InselAdventure.BuildingModels = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
