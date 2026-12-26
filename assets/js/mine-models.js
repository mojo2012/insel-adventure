/**
 * Insel Adventure - the great mine and the settlement its miners left.
 *
 * What stands in the galleries of "Sankt Barbara" and before its mouth: props,
 * rails, lorries, veins of ore; cabins, office, smithy, winding tower, engine
 * house, ore bunker and spoil heap. Drawn with a Kit (place-parts.js) in the
 * frame of the place, solid parts through site.solid(). Metres.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;
  var MathUtils = InselAdventure.MathUtils, mix = MathUtils.lerp, Plan = InselAdventure.MinePlan;

  var PINE = [0.62, 0.52, 0.41], GREY = [0.56, 0.52, 0.46], DARK = [0.40, 0.33, 0.27], SOOT = [0.16, 0.14, 0.13], ROPE = [0.42, 0.34, 0.21];
  var IRON = [0.32, 0.21, 0.15], RAIL = [0.44, 0.29, 0.21], TIN = [0.42, 0.36, 0.32];
  /* Tint of the lumps in a vein and the material they are drawn with. */
  var ORES = {
    coal: { mat: "clay2", tint: 0.045, size: 0.15 }, ironOre: { mat: "iron", tint: [0.40, 0.15, 0.08], size: 0.11 },
    copperOre: { mat: "clay", tint: [0.09, 0.24, 0.17], size: 0.10 }, goldNugget: { mat: "gold", tint: [0.95, 0.66, 0.22], size: 0.07 },
    quartz: { mat: "crystal", tint: [0.62, 0.60, 0.66], size: 0.16 }
  };

  function frame(x, z, rot) {
    var c = Math.cos(rot), s = Math.sin(rot);
    return function (a, y, b) { return [x + a * c + b * s, y, z - a * s + b * c]; };
  }
  function shade(tint, r, spread) { var t = 1 - spread / 2 + r() * spread; return [tint[0] * t, tint[1] * t, tint[2] * t]; }

  /* ---------- Rails and lorries ---------- */
  /** Sleepers and rails of the part of a line where keep(z) holds; ground(x, z) carries them. */
  function track(kit, line, ground, keep, worn) {
    var wood = kit.of("wood"), iron = kit.of("iron"), r = kit.r, s, side;
    for (s = 0.4; s < line.length; s += 0.82) {
      var p = line.at(s), y = ground(p.x, p.z), w = 0.66 + r() * 0.08, k = (r() - 0.5) * 0.10;
      if (!keep(p.z) || r() < worn * 0.5) continue;
      wood.beam([p.x - p.dz * w + p.dx * k, y + 0.03, p.z + p.dx * w + p.dz * k], [p.x + p.dz * w - p.dx * k, y + 0.03, p.z - p.dx * w - p.dz * k], 0.19, 0.09, shade(DARK, r, 0.35));
    }
    for (side = -1; side <= 1; side += 2) for (s = 0; s < line.length - 0.2; s += 2) {
      var a = line.at(s), b = line.at(Math.min(line.length, s + 2.02)), o = side * 0.36;
      if (!keep(a.z) || !keep(b.z) || r() < worn) continue;
      var from = [a.x + a.dz * o, ground(a.x, a.z) + 0.125, a.z - a.dx * o], to = [b.x + b.dz * o, ground(b.x, b.z) + 0.125, b.z - b.dx * o];
      iron.beam(from, to, 0.030, 0.10, RAIL);
      iron.beam([from[0], from[1] + 0.05, from[2]], [to[0], to[1] + 0.05, to[2]], 0.058, 0.026, [0.62, 0.50, 0.42]);
    }
  }
  /** Tipping lorry of riveted sheet iron on a wooden frame, wheels at height 0. */
  function lorry(kit, F, load) {
    var wood = kit.of("wood"), iron = kit.of("iron"), r = kit.r, side, end, i;
    for (side = -1; side <= 1; side += 2) {
      wood.beam(F(side * 0.30, 0.34, -0.86), F(side * 0.30, 0.34, 0.86), 0.11, 0.13, DARK);
      for (end = -1; end <= 1; end += 2) {
        iron.pole([F(side * 0.33, 0.17, end * 0.46), F(side * 0.40, 0.17, end * 0.46)], 0.17, 14, IRON);
        iron.pole([F(side * 0.30, 0.17, end * 0.46), F(side * 0.33, 0.17, end * 0.46)], 0.21, 14, [0.46, 0.33, 0.26]);
      }
      /* Slanted walls with an upright band at each rib. */
      iron.quad([F(side * 0.40, 0.44, -0.72), F(side * 0.40, 0.44, 0.72), F(side * 0.58, 1.06, 0.80), F(side * 0.58, 1.06, -0.80)], [[0, 0], [1.2, 0], [1.2, 0.6], [0, 0.6]], TIN);
      iron.quad([F(side * 0.38, 0.44, 0.72), F(side * 0.38, 0.44, -0.72), F(side * 0.56, 1.06, -0.80), F(side * 0.56, 1.06, 0.80)], [[0, 0], [1.2, 0], [1.2, 0.6], [0, 0.6]], [0.30, 0.24, 0.20]);
      iron.quad([F(-0.40, 0.44, side * 0.72), F(0.40, 0.44, side * 0.72), F(0.58, 1.06, side * 0.80), F(-0.58, 1.06, side * 0.80)], [[0, 0], [0.7, 0], [0.7, 0.6], [0, 0.6]], [0.38, 0.32, 0.28]);
      iron.quad([F(0.40, 0.44, side * 0.70), F(-0.40, 0.44, side * 0.70), F(-0.58, 1.06, side * 0.78), F(0.58, 1.06, side * 0.78)], [[0, 0], [0.7, 0], [0.7, 0.6], [0, 0.6]], [0.28, 0.22, 0.18]);
      iron.pole([F(side * 0.58, 1.07, -0.82), F(side * 0.58, 1.07, 0.82)], 0.026, 6, IRON);
      iron.pole([F(-0.58, 1.07, side * 0.82), F(0.58, 1.07, side * 0.82)], 0.026, 6, IRON);
      for (i = -1; i <= 1; i++) iron.beam(F(side * 0.415, 0.44, i * 0.5), F(side * 0.595, 1.06, i * 0.55), 0.05, 0.018, IRON);
      iron.pole([F(0, 0.36, side * 0.86), F(0, 0.36, side * 1.02)], 0.05, 7, IRON);
    }
    for (end = -1; end <= 1; end += 2) { iron.pole([F(-0.36, 0.17, end * 0.46), F(0.36, 0.17, end * 0.46)], 0.032, 7, IRON); wood.beam(F(-0.34, 0.34, end * 0.80), F(0.34, 0.34, end * 0.80), 0.12, 0.12, DARK); }
    wood.beam(F(0, 0.43, -0.72), F(0, 0.43, 0.72), 0.80, 0.03, DARK);
    for (i = 0; load && i < 24; i++) {
      var p = F((r() - 0.5) * 0.86, 0.86 + r() * 0.30, (r() - 0.5) * 1.3), q = 0.09 + r() * 0.11;
      if (load === "coal") kit.block(p[0], p[1], p[2], q, q * 0.8, q, r() * 3, q * 0.3, { mat: "clay2", wild: 0.7, tone: 0.035 });
      else kit.block(p[0], p[1], p[2], q, q * 0.8, q, r() * 3, q * 0.3, { mat: "rock", wild: 0.7, tone: 0.8 });
    }
  }
  /** A lorry on a line at way s. */
  function parked(kit, line, s, ground, load, solid) {
    var p = line.at(s), y = ground(p.x, p.z) + 0.17, rot = Math.atan2(p.dx, p.dz);
    lorry(kit, function (a, h, b) { var q = frame(p.x, p.z, rot)(a, 0, b); return [q[0], y + h, q[2]]; }, load);
    if (solid) solid(p.x, p.z, rot);
  }
  function lantern(kit, x, y, z) {
    var iron = kit.of("iron"), i;
    kit.pot(x, y, z, 1, IRON, { mat: "iron", bands: false, profile: [[0.001, 0], [0.075, 0], [0.08, 0.05], [0.05, 0.07]] });
    kit.pot(x, y + 0.24, z, 1, IRON, { mat: "iron", bands: false, profile: [[0.075, 0], [0.06, 0.04], [0.02, 0.09], [0.001, 0.09]] });
    for (i = 0; i < 4; i++) { var a = i * 1.5708; iron.pole([[x + Math.cos(a) * 0.065, y + 0.05, z + Math.sin(a) * 0.065], [x + Math.cos(a) * 0.065, y + 0.25, z + Math.sin(a) * 0.065]], 0.006, 4, IRON); }
    iron.pole([[x - 0.05, y + 0.32, z], [x, y + 0.42, z], [x + 0.05, y + 0.32, z]], 0.006, 4, IRON);
  }
  function pickaxe(kit, F) {
    kit.of("wood").pole([F(0, 0, 0), F(0, 0.86, 0)], 0.022, 7, PINE);
    kit.of("iron").pole([F(-0.36, 0.72, 0), F(-0.16, 0.84, 0), F(0, 0.87, 0), F(0.16, 0.84, 0), F(0.36, 0.72, 0)], [0.006, 0.024, 0.034, 0.024, 0.006], 7, [0.42, 0.34, 0.29]);
  }

  /* ---------- Underground ---------- */
  function furnish(kit, f, field) {
    var wood = kit.of("wood"), iron = kit.of("iron"), r = kit.r, i, k, y;
    /** Two props and a cap across a gallery, sagging or broken. */
    function prop(x, z, half, h, rot, broken) {
      var F = frame(x, z, rot), y = f(x, z);
      [-1, 1].forEach(function (d) { wood.pole([F(half * d * 1.05, y - 0.12, 0), F(half * d * 0.90, y + h, 0)], [0.14, 0.12], 8, shade(GREY, r, 0.3)); });
      if (broken) wood.beam(F(-half, y + h, 0), F(half * 0.35, y + h * 0.38, 0.2), 0.24, 0.22, DARK, 0.5);
      else wood.pole([F(-half - 0.15, y + h + 0.10, 0), F(0, y + h + 0.05, 0), F(half + 0.15, y + h + 0.10, 0)], 0.14, 8, shade(GREY, r, 0.3));
      /* Boards behind the props hold back loose stone. */
      if (!broken && r() < 0.6) for (var side = -1; side <= 1; side += 2) for (var n = 0; n < 3; n++) if (r() < 0.7) wood.beam(F(side * half * 1.06, y + 0.5 + n * 0.75, -0.9), F(side * half * 1.04, y + 0.52 + n * 0.75, 0.9), 0.04, 0.20, shade(GREY, r, 0.4));
    }
    /* Portal of hewn stone with the name above it. */
    for (var side = -1; side <= 1; side += 2) for (i = 0; i < 6; i++) kit.block(side * (2.42 + (i % 2) * 0.10), f(side * 2, 1.4) + 0.26 + i * 0.52, 1.25, 0.42 + (i % 2) * 0.10, 0.25, 0.55, 0, 0.05, { wild: 0.05 });
    for (i = 0; i < 9; i++) { var a = Math.PI * (i + 0.5) / 9; kit.block(Math.cos(a) * 2.35, f(0, 1.4) + 3.10 + Math.sin(a) * 1.05, 1.25, 0.30, 0.40, 0.58, 0, 0.05, { wild: 0.04, tiltZ: a - Math.PI / 2, tone: i === 4 ? 1.15 : 1 }); }
    wood.beam([-1.75, f(0, 2) + 4.95, 1.72], [1.75, f(0, 2) + 4.95, 1.72], 0.07, 0.62, [0.44, 0.36, 0.28]);
    [-1.9, 1.9].forEach(function (x) { lantern(kit, x, f(0, 2) + 2.55, 1.98); iron.pole([[x, f(0, 2) + 2.97, 1.6], [x, f(0, 2) + 3.02, 1.98]], 0.012, 5, IRON); });

    [-2.6, -5.6, -8.8, -12, -15.4, -19, -22.6, -26.4, -30.2].forEach(function (at, n) { prop(0, at, 1.72, 2.62, 0, n === 5); });
    prop(0, -53.8, 1.85, 2.7, 0); prop(0, -57.4, 1.75, 2.6, 0); prop(-0.3, -61.2, 1.72, 2.55, 0.05); 
    prop(-2.5, -73.4, 1.65, 2.45, 0.1); prop(-3.1, -78, 1.65, 2.45, 0.06); prop(-3.4, -82, 1.7, 2.5, 0.06);
    prop(8.6 - 9 + 8.9, -45.3, 1.5, 2.4, 1.45); prop(12.6, -46, 1.45, 2.35, 1.4); prop(17.2, -48.2, 1.42, 2.3, 1.08); prop(21.4, -50.6, 1.4, 2.3, 1.06, true); prop(25.4, -56, 1.4, 2.25, 0.35);
    prop(-9.6, -46.7, 1.5, 2.4, -1.3); prop(-13.8, -48, 1.45, 2.35, -1.32); prop(-18.4, -49.1, 1.45, 2.35, -1.34);
    prop(-28.0, -57.4, 1.42, 2.25, 0.28); prop(-29.5, -62.6, 1.4, 2.2, 0.28, true); prop(-29.8, -68.6, 1.42, 2.25, -0.14);

    function inside(z) { return z < 1.6; }
    track(kit, Plan.main, function (x, z) { return field.probe(x, 1, z).floor + 0.03; }, inside, 0);
    track(kit, Plan.sidings[1], f, inside, 0.05); track(kit, Plan.sidings[2], f, inside, 0.05);

    /* Winding hall: great timber frame, the shaft, a workshop corner. */
    var hy = f(0, -44);
    [[-5.4, -40], [5.4, -40], [-5.4, -48.6], [5.4, -48.6]].forEach(function (p) {
      wood.pole([[p[0], f(p[0], p[1]) - 0.1, p[1]], [p[0] * 0.95, hy + 5.4, p[1]]], [0.21, 0.18], 9, shade(GREY, r, 0.2));
      field.obstacles.push([p[0], p[1], 0.24]);
      wood.beam([p[0] * 0.95, hy + 4.2, p[1]], [p[0] * 0.62, hy + 5.35, p[1]], 0.16, 0.16, GREY);
    });
    [-40, -48.6].forEach(function (z) { wood.pole([[-6.4, hy + 5.5, z], [0, hy + 5.42, z], [6.4, hy + 5.5, z]], 0.21, 9, GREY); });
    [-5.1, 5.1].forEach(function (x) { wood.pole([[x, hy + 5.85, -38.4], [x, hy + 5.85, -50.2]], 0.19, 9, GREY); });
    /* Boarded shaft with a windlass above it. */
    var sx = -4.0, sz = -40.2 - 2.6;
    y = f(sx, sz);
    kit.block(sx, y + 0.02, sz, 0.95, 0.03, 0.95, 0, 0.01, { mat: "rock", tone: 0.06 });
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) { for (var n = 0; n < 2; n++) wood.beam([sx + d[0] * 1.08 - d[1] * 1.2, y + 0.16 + n * 0.28, sz + d[1] * 1.08 - d[0] * 1.2], [sx + d[0] * 1.08 + d[1] * 1.2, y + 0.16 + n * 0.28, sz + d[1] * 1.08 + d[0] * 1.2], 0.20, 0.26, DARK); });
    [-1.02, 1.02].forEach(function (d) { wood.pole([[sx + d, y, sz], [sx + d, y + 1.62, sz]], 0.09, 7, GREY); });
    wood.pole([[sx - 1.15, y + 1.55, sz], [sx + 1.15, y + 1.55, sz]], 0.14, 9, PINE);
    for (i = 0; i < 9; i++) kit.of("clay").pole(Array.from({ length: 9 }, function (_, q) { var b = q / 8 * 6.283; return [sx - 0.36 + i * 0.09, y + 1.55 + Math.sin(b) * 0.16, sz + Math.cos(b) * 0.16]; }), 0.022, 4, ROPE);
    kit.of("clay").pole([[sx + 0.1, y + 1.4, sz + 0.16], [sx + 0.1, y + 0.1, sz + 0.14]], 0.022, 5, ROPE);
    iron.pole([[sx + 1.15, y + 1.55, sz], [sx + 1.32, y + 1.55, sz], [sx + 1.32, y + 1.12, sz], [sx + 1.55, y + 1.12, sz]], 0.022, 6, IRON);
    field.obstacles.push([sx, sz, 1.25]);
    /* Workbench, tools against the wall, crates and coils. */
    var bx = 4.6, bz = -43.6;
    y = f(bx, bz);
    wood.beam([bx, y + 0.84, bz - 1.1], [bx, y + 0.84, bz + 1.1], 0.72, 0.07, PINE);
    [[-0.28, -1], [0.28, -1], [-0.28, 1], [0.28, 1]].forEach(function (p) { wood.beam([bx + p[0], y - 0.05, bz + p[1]], [bx + p[0], y + 0.8, bz + p[1]], 0.09, 0.09, DARK); });
    field.obstacles.push([bx, bz - 0.6, 0.55], [bx, bz + 0.6, 0.55]);
    lantern(kit, bx + 0.1, y + 0.88, bz - 0.7);
    kit.crate(6.2, f(6.2, -41.6), -41.6, 0.8, 0.3); kit.crate(6.5, f(6.5, -42.7), -42.7, 0.62, 0.9, true); kit.barrel(5.6, f(5.6, -39.0), -39.0, 0, 0); kit.barrel(6.4, f(6.4, -46.6), -46.6, 0, 1); kit.barrel(-6.2, f(-6.2, -46.8) + 0.3, -46.8, 1.5, 0.8, true);
    field.obstacles.push([6.3, -42.1, 0.75], [5.6, -39.0, 0.42], [6.4, -46.6, 0.42]);
    [[-1.7, -33.2, 0.10], [1.75, -9.8, -0.12], [27.4, -61.4, 0.2]].forEach(function (p) { var F = frame(p[0], p[1], 1.4), low = f(p[0], p[1]); pickaxe(kit, function (a, h, b) { var q = F(a, 0, b + h * p[2]); return [q[0], low + h, q[2]]; }); });
    /* Spare timber along the wall. */
    for (i = 0; i < 7; i++) wood.pole([[1.45 + (i % 3) * 0.22, f(1.4, -14) + 0.12 + Math.floor(i / 3) * 0.20, -11.2], [1.45 + (i % 3) * 0.22, f(1.4, -14) + 0.12 + Math.floor(i / 3) * 0.20, -14.2 + r() * 0.4]], 0.10, 7, shade(PINE, r, 0.4));

    /* Stable of the pit ponies. */
    [[-21.7, -52.4], [-24.0, -54.4]].forEach(function (p, n) {
      y = f(p[0], p[1]);
      for (var q = 0; q < 3; q++) wood.beam([p[0] - 1.45, y + 0.35 + q * 0.42, p[1] + 2.0], [p[0] - 1.45, y + 0.35 + q * 0.42, p[1]], 0.05, 0.20, shade(GREY, r, 0.3));
      wood.pole([[p[0] - 1.45, y - 0.1, p[1] + 2.05], [p[0] - 1.45, y + 1.7, p[1] + 2.05]], 0.08, 7, DARK);
      wood.beam([p[0] - 0.9, y + 0.62, p[1] - 0.25], [p[0] + 0.5, y + 0.62, p[1] - 0.25], 0.42, 0.05, DARK); wood.beam([p[0] - 0.9, y + 0.76, p[1] - 0.02], [p[0] + 0.5, y + 0.76, p[1] - 0.02], 0.05, 0.26, GREY);
      for (q = 0; q < 34; q++) { var hx = p[0] + (r() - 0.5) * 2.4, hz = p[1] + 1.0 + (r() - 0.5) * 1.8, ha = r() * 3; kit.of("clay").pole([[hx, f(hx, hz) + 0.02 + r() * 0.05, hz], [hx + Math.cos(ha) * 0.34, f(hx, hz) + 0.05, hz + Math.sin(ha) * 0.34]], 0.007, 3, [0.62, 0.50, 0.24]); }
      if (n) kit.of("leather").pole([[p[0] - 1.45, y + 1.45, p[1] + 2.0], [p[0] - 1.32, y + 1.1, p[1] + 2.08], [p[0] - 1.45, y + 0.82, p[1] + 2.05], [p[0] - 1.56, y + 1.1, p[1] + 2.08], [p[0] - 1.45, y + 1.45, p[1] + 2.0]], 0.045, 6, [1, 1, 1]);
    });
    kit.barrel(-29.0, f(-29.0, -49.2), -49.2, 0, 0);

    /* The drowned level: a pump, its pipe goes down into the water. */
    var px = -25.2, pz = -76.6;
    y = f(px, pz);
    kit.block(px, y + 0.12, pz, 0.55, 0.16, 0.40, 0.3, 0.04, { wild: 0.05 });
    iron.pole([[px, y + 0.2, pz], [px, y + 1.25, pz]], [0.13, 0.11], 10, [0.24, 0.33, 0.28]); iron.pole([[px - 0.1, y + 1.05, pz], [px - 0.45, y + 1.0, pz - 0.1], [px - 0.5, y + 0.85, pz - 0.1]], 0.05, 7, [0.24, 0.33, 0.28]);
    iron.pole([[px, y + 1.25, pz], [px, y + 1.5, pz]], 0.02, 6, IRON); iron.pole([[px - 0.2, y + 1.52, pz], [px + 0.5, y + 1.48, pz + 0.05], [px + 0.95, y + 1.0, pz + 0.1]], 0.024, 6, IRON);
    iron.pole([[px, y + 0.3, pz - 0.1], [px - 0.6, y + 0.12, pz - 1.4], [px - 1.4, y - 0.9, pz - 3.4]], 0.06, 7, IRON);
    field.obstacles.push([px, pz, 0.45]);
    [[-31.4, -77.0, 0.8], [-27.2, -83.2, -0.3], [-30.4, -84.0, 1.2]].forEach(function (p) { wood.beam([p[0], -3.95, p[1]], [p[0] + Math.cos(p[2]) * 1.6, -3.80, p[1] + Math.sin(p[2]) * 1.6], 0.24, 0.10, DARK, 0.3); });

    /* The stope in the east: ladder, planks, broken ore. */
    y = f(31.5, -69.0);
    [-0.25, 0.25].forEach(function (d) { wood.beam([31.2 + d, y, -68.2], [31.5 + d, y + 3.3, -69.6], 0.07, 0.07, GREY); });
    for (i = 0; i < 9; i++) wood.beam([31.0 + i * 0.033, y + 0.3 + i * 0.33, -68.3 - i * 0.14], [31.5 + i * 0.033, y + 0.3 + i * 0.33, -68.3 - i * 0.14], 0.05, 0.04, GREY);
    parked(kit, Plan.sidings[1], Plan.sidings[1].length - 0.9, f, "coal", function (x, z) { field.obstacles.push([x, z, 0.85]); });
    parked(kit, Plan.sidings[2], Plan.sidings[2].length - 1.0, f, null, function (x, z) { field.obstacles.push([x, z, 0.85]); });

    /* The deep chamber: what the mountain had kept to itself. */
    [[-9.2, -91.0, 1.3, 0], [-8.6, -95.0, 1.7, 1], [-0.4, -96.6, 1.5, 0], [1.4, -90.6, 1.2, 2], [-5.8, -97.6, 1.1, 2], [0.8, -87.8, 0.8, 1], [-8.4, -88.0, 0.9, 2]].forEach(function (p) {
      var tint = [[0.46, 0.34, 0.58], [0.34, 0.44, 0.60], [0.58, 0.42, 0.50]][p[3]];
      for (k = 0; k < 2; k++) kit.crystal(p[0] + (r() - 0.5) * 0.7, f(p[0], p[1]) - 0.05, p[1] + (r() - 0.5) * 0.7, p[2] * (1 - k * 0.35), "quartz", tint);
      field.obstacles.push([p[0], p[1], 0.5]);
    });
    for (i = 0; i < 9; i++) { var ca = i * 0.7, cx = -4 + Math.cos(ca) * 3.6, cz = -92.6 + Math.sin(ca) * 3.4, up = f(cx, cz) + 2; while (field.wallLocal(cx, up, cz) < 0 && up < 9) up += 0.1; kit.dripstone(cx, up + 0.1, cz, 0.16 + r() * 0.12, -0.7 - r() * 1.3); }

    /* Stones that came down, everywhere a few. */
    [[0, -24, 1.4, 9], [0, -44, 6.6, 26], [0, -61, 1.4, 14], [14, -47, 5, 9], [29, -66, 3.8, 30], [-29.6, -63, 1.2, 10], [-28, -76, 3.6, 14], [-3, -80, 1.5, 10], [-4, -92, 4.6, 18]].forEach(function (p) {
      for (i = 0; i < p[3]; i++) { var q = r() * 6.28, d = Math.sqrt(r()) * p[2], s = 0.05 + r() * r() * 0.26, x = p[0] + Math.cos(q) * d, zz = p[1] + Math.sin(q) * d; kit.block(x, f(x, zz) + s * 0.4, zz, s, s * 0.7, s * 0.85, r() * 3, s * 0.3, { mat: "rock", wild: 0.7, tone: 0.9 }); }
    });
  }

  /** The point of the wall a vein sits on, at breast height: { x, y, z } and the way it looks. */
  function veinSpot(field, vein) {
    var l = Math.hypot(vein.dx, vein.dz), dx = vein.dx / l, dz = vein.dz / l, x = vein.x, z = vein.z, y = field.floorLocal(x, z) + 1.3;
    for (var i = 0; i < 200 && field.wallLocal(x, y, z) < 0; i++) { x += dx * 0.06; z += dz * 0.06; }
    return { x: x, y: y, z: z, nx: -dx, nz: -dz };
  }
  function drawVein(kit, field, vein, spot) {
    var ore = ORES[vein.type], r = kit.r, ax = spot.nz, az = -spot.nx, n = vein.type === "goldNugget" ? 34 : 60;
    for (var i = 0; i < n; i++) {
      /* A band rising to one side. */
      var t = r() * 2 - 1, x = spot.x + ax * t * 1.5 + spot.nx, z = spot.z + az * t * 1.5 + spot.nz, y = spot.y + t * 0.55 + (r() - 0.5) * 0.55 * (1.2 - Math.abs(t)), s = ore.size * (0.5 + r() * 0.8);
      for (var k = 0; k < 60 && field.wallLocal(x, y, z) < 0; k++) { x -= spot.nx * 0.05; z -= spot.nz * 0.05; }
      if (y < field.floorLocal(x, z) + 0.15) continue;
      if (ore.mat === "crystal") { if (i % 3 === 0) kit.of("quartz").pole([[x - spot.nx * 0.05, y, z - spot.nz * 0.05], [x + (spot.nx + (r() - 0.5) * 0.9) * s * 1.6, y + (r() - 0.3) * s, z + (spot.nz + (r() - 0.5) * 0.9) * s * 1.6]], [s * 0.35, 0.01], 6, ore.tint); }
      else if (ore.mat === "gold" || ore.mat === "clay2") kit.block(x, y, z, s, s * 0.7, s, r() * 3, s * 0.3, { mat: ore.mat, wild: 0.7, tone: ore.mat === "gold" ? 1 : ore.tint });
      else kit.of(ore.mat).pole([[x - ax * s * 1.5, y - s * (0.7 + r() * 0.5), z - az * s * 1.5], [x - ax * s * 0.4, y - s * 0.2, z - az * s * 0.4], [x + ax * s * 0.5, y + s * 0.3, z + az * s * 0.5], [x + ax * s * 1.7, y + s * (0.5 + r() * 0.6), z + az * s * 1.7]], [0.01, s * (0.4 + r() * 0.3), s * (0.3 + r() * 0.4), 0.01], 4, shade(ore.tint, r, 0.5));
    }
  }
  /** Rock and splintered props that block the way to the deep chamber. */
  function drawFall(kit, f) {
    var fall = Plan.FALL, r = kit.r, wood = kit.of("wood"), i;
    for (i = 0; i < 90; i++) {
      var d = (r() - 0.5) * 2, x = fall.x + (r() - 0.5) * 4.2 - d * 0.35, z = fall.z + d * 2.6, s = 0.20 + r() * 0.42, high = 2.9 * (1 - Math.abs(d) * 0.75);
      kit.block(x, f(x, z) + r() * high, z, s, s * 0.75, s * 0.85, r() * 3, s * 0.25, { mat: "rock", wild: 0.7 });
    }
    [[-1.6, 1.6, 0.9, 2.2, 1.6], [0.6, 2.2, -0.8, 0.4, 2.3], [-0.4, 2.7, 0.8, 1.5, 0.8]].forEach(function (p) { wood.beam([fall.x + p[0], f(fall.x, fall.z) + 0.2, fall.z + p[1]], [fall.x + p[2], f(fall.x, fall.z) + p[3], fall.z + p[4] - 1.2], 0.22, 0.22, DARK, 0.5); });
  }

  /* ---------- The settlement ---------- */
  /**
   * Wall of overlapping boards from a0, b0 to a1, b1 in frame F, y0 to y1.
   * gaps: [{ at, half, low, high }] along it; lost: share of missing boards.
   */
  function boards(kit, F, a0, b0, a1, b1, y0, y1, gaps, lost, tint) {
    var wood = kit.of("wood"), r = kit.r, len = Math.hypot(a1 - a0, b1 - b0), rows = Math.round((y1 - y0) / 0.21), high = (y1 - y0) / rows;
    for (var row = 0; row < rows; row++) {
      var y = y0 + (row + 0.5) * high, cuts = [[0, len]];
      gaps.forEach(function (g) {
        if (y < g.low || y > g.high) return;
        cuts = cuts.reduce(function (list, c) { return list.concat([[c[0], Math.min(c[1], g.at - g.half)], [Math.max(c[0], g.at + g.half), c[1]]].filter(function (p) { return p[1] - p[0] > 0.05; })); }, []);
      });
      cuts.forEach(function (c) {
        for (var at = c[0]; at < c[1] - 0.02;) {
          var to = Math.min(c[1], at + 1.6 + r() * 1.6), hang = r() < lost * 0.7 ? (r() - 0.5) * 0.35 : 0, p, q;
          if (c[1] - to < 0.4) to = c[1];
          p = F(mix(a0, a1, at / len), y + (r() - 0.5) * 0.012, mix(b0, b1, at / len)); q = F(mix(a0, a1, to / len), y + hang, mix(b0, b1, to / len));
          if (r() >= lost) wood.beam(p, q, 0.035 + (row % 2) * 0.012, high * 1.12, shade(tint, r, 0.34));
          at = to;
        }
      });
    }
  }
  /** Ridged roof of long boards, ridge along a; lost: share of missing pieces. */
  function boardRoof(kit, F, w, d, eave, ridge, lost, tint) {
    var wood = kit.of("wood"), r = kit.r, rows = Math.max(5, Math.round(Math.hypot(d + 0.45, ridge - eave) / 0.34)), over = 0.42;
    for (var side = -1; side <= 1; side += 2) {
      for (var i = 0; i <= 5; i++) { var a = mix(-w - 0.2, w + 0.2, i / 5); wood.beam(F(a, eave - 0.10 - over * (ridge - eave) / d, side * (d + over)), F(a, ridge - 0.10, 0), 0.08, 0.12, DARK); }
      for (var k = 0; k < rows; k++) {
        var t0 = k / rows, b0 = mix(d + over, 0, t0), b1 = mix(d + over, 0, Math.min(1, (k + 1.18) / rows)), slope = (ridge - eave) / d;
        for (var at = -w - over; at < w + over - 0.05;) {
          var to = Math.min(w + over, at + 0.9 + r() * 1.4), lift = 0.03 + r() * 0.025, y0 = ridge - b0 * slope + lift, y1 = ridge - b1 * slope, tone = shade(tint, r, 0.42);
          if (r() >= lost) {
            var A = F(at + 0.006, y0, side * b0), B = F(to - 0.006, y0 + (r() - 0.5) * 0.02, side * b0), C = F(to - 0.006, y1, side * b1), D = F(at + 0.006, y1, side * b1), u = r() * 4, v = r() * 4;
            var uv = [[u, v], [u + (to - at) / 2, v], [u + (to - at) / 2, v + 0.2], [u, v + 0.2]];
            wood.quad(side > 0 ? [A, B, C, D] : [B, A, D, C], uv, tone);
            wood.quad(side > 0 ? [B, A, D, C] : [A, B, C, D], uv, [tone[0] * 0.6, tone[1] * 0.6, tone[2] * 0.6]);
            wood.quad(side > 0 ? [[A[0], A[1] - 0.045, A[2]], [B[0], B[1] - 0.045, B[2]], B, A] : [[B[0], B[1] - 0.045, B[2]], [A[0], A[1] - 0.045, A[2]], A, B], uv, [tone[0] * 0.8, tone[1] * 0.8, tone[2] * 0.8]);
          }
          at = to;
        }
      }
    }
    wood.beam(F(-w - over, ridge + 0.05, 0), F(w + over, ridge + 0.03, 0), 0.24, 0.05, DARK);
  }
  /**
   * Cabin. o: x, z, rot (its front looks along +b), w and d half sizes, h
   * height of the walls, state "good", "worn" or "fallen", windows, porch,
   * tint. Returns { F, floor } for the furniture.
   */
  function cabin(site, o) {
    var kit = site.kit, r = kit.r, wood = kit.of("wood"), F = frame(o.x, o.z, o.rot), w = o.w, d = o.d, h = o.h || 2.35, i, p, side;
    var tint = o.tint || GREY, lost = o.state === "worn" ? 0.09 : 0.015, high = -1e9, low = 1e9;
    [[-w, -d], [w, -d], [-w, d], [w, d], [0, 0]].forEach(function (c) { var q = F(c[0], 0, c[1]), g = site.ground(q[0], q[2]); high = Math.max(high, g); low = Math.min(low, g); });
    var floor = high + 0.22, eave = floor + h, ridge = eave + d * 0.72;
    function solid(a, b, ha, hb, y0, y1, y2, turn) { var q = F(a, 0, b); site.solid(q[0], q[2], ha, hb, o.rot + (turn || 0), y0, y1, y2); }
    /* Plinth of field stones, floor of boards. */
    for (side = -1; side <= 1; side += 2) {
      for (i = 0; i < Math.round(w * 2.4); i++) { p = F(mix(-w, w, (i + 0.5) / Math.round(w * 2.4)), 0, side * d); kit.block(p[0], (floor + low) / 2 - 0.12, p[2], 0.24, (floor - low) / 2 + 0.06, 0.19, o.rot, 0.06, { mat: "rock", wild: 0.25 }); }
      for (i = 0; i < Math.round(d * 2.4); i++) { p = F(side * w, 0, mix(-d, d, (i + 0.5) / Math.round(d * 2.4))); kit.block(p[0], (floor + low) / 2 - 0.12, p[2], 0.19, (floor - low) / 2 + 0.06, 0.24, o.rot, 0.06, { mat: "rock", wild: 0.25 }); }
    }
    for (i = 0; i < Math.round(d * 2 / 0.22); i++) if (r() > lost * 0.6) wood.beam(F(-w, floor - 0.03, -d + (i + 0.5) * 0.22), F(w, floor - 0.03, -d + (i + 0.5) * 0.22), 0.21, 0.05, shade(PINE, r, 0.3));
    solid(0, 0, w + 0.05, d + 0.05, low - 0.8, floor);
    if (o.state === "fallen") {
      /* One gable still stands, the roof lies on what was a room. */
      boards(kit, F, -w, -d, -w, d, floor, eave - 0.3, [], 0.16, tint); boards(kit, F, -w, -d, w * 0.2, -d, floor, floor + 1.5, [], 0.3, tint);
      [[-w, -d, h], [-w, d, h * 0.9], [w, -d, 1.1], [w, d, 0.5]].forEach(function (c) { wood.beam(F(c[0], floor - 0.1, c[1]), F(c[0] + r() * 0.2, floor + c[2], c[1]), 0.14, 0.14, DARK, 0.3); });
      var G = function (a, y, b) { var t = 0.40, v = y - eave; return F(a * 0.96 + 0.5, floor + 0.62 + v * 0.55 - a * Math.sin(t) * 0.42 + Math.abs(b) * 0.05, b * 1.05 + 0.3); };
      boardRoof(kit, G, w * 0.94, d * 0.94, eave, ridge - 0.5, 0.2, tint);
      solid(-w, 0, 0.12, d, floor, eave - 0.3); solid(0.4, 0.2, w * 0.9, d * 0.95, floor, floor + 1.25);
      for (i = 0; i < 10; i++) { p = F(w + r() * 1.8 - 0.4, 0, (r() - 0.5) * d * 2.6); var g = site.ground(p[0], p[2]), turn = r() * 3; wood.beam([p[0], g + 0.05, p[2]], [p[0] + Math.cos(turn) * 1.7, g + 0.12, p[2] + Math.sin(turn) * 1.7], 0.21, 0.04, shade(tint, r, 0.4), 0.3); }
      return { F: F, floor: floor };
    }
    [[-w, -d], [w, -d], [-w, d], [w, d]].forEach(function (c) { wood.beam(F(c[0], floor - 0.1, c[1]), F(c[0], eave, c[1]), 0.15, 0.15, DARK); });
    var door = o.door || 0, gapsFront = [{ at: w + door, half: 0.56, low: floor, high: floor + 2.02 }], window = { half: 0.42, low: floor + 0.95, high: floor + 1.75 };
    function pane(at) { return Object.assign({ at: at }, window); }
    if (w - Math.abs(door) > 1.6) [-1, 1].forEach(function (s) { var at = w + (door + s * w) / 2 + s * 0.28; if (Math.abs(at - w - door) > 1.15) gapsFront.push(pane(at)); });
    boards(kit, F, -w, d, w, d, floor, eave, gapsFront, lost, tint); boards(kit, F, -w, -d, w, -d, floor, eave, o.back ? [pane(w)] : [], lost, tint);
    boards(kit, F, -w, -d, -w, d, floor, eave, [pane(d)], lost, tint); boards(kit, F, w, -d, w, d, floor, eave, [pane(d)], lost, tint);
    /* Frames of door and windows; a few panes are still in. */
    function trim(P, half, y0, y1) { [-1, 1].forEach(function (s) { wood.beam(P(s * (half + 0.03), y0), P(s * (half + 0.03), y1), 0.09, 0.09, DARK); }); wood.beam(P(-half - 0.1, y1 + 0.04), P(half + 0.1, y1 + 0.04), 0.09, 0.10, DARK); if (y0 > floor + 0.1) { wood.beam(P(-half - 0.1, y0 - 0.03), P(half + 0.1, y0 - 0.03), 0.13, 0.06, DARK); wood.beam(P(-half, (y0 + y1) / 2), P(half, (y0 + y1) / 2), 0.03, 0.035, DARK); wood.beam(P(0, y0), P(0, y1), 0.035, 0.03, DARK); } }
    gapsFront.forEach(function (gap) { trim(function (a, y) { return F(gap.at - w + a, y, d + 0.03); }, gap.half, gap.low, gap.high); });
    [-1, 1].forEach(function (s) { trim(function (a, y) { return F(s * (w + 0.03), y, a); }, window.half, window.low, window.high); });
    /* The door hangs open, on one hinge where the cabin is worn. */
    var swing = 1.1 + r() * 0.7;
    for (i = 0; i < 5; i++) { var out = 0.08 + i * 0.21, sag = o.state === "worn" ? out * 0.12 : 0; wood.beam(F(door - 0.55 - Math.cos(swing) * out, floor + 0.05 - sag, d + 0.05 + Math.sin(swing) * out), F(door - 0.55 - Math.cos(swing) * out, floor + 1.95 - sag, d + 0.05 + Math.sin(swing) * out), 0.09, 0.19, shade(tint, r, 0.3)); }
    [0.45, 1.55].forEach(function (y) { wood.beam(F(door - 0.55, floor + y, d + 0.09), F(door - 0.55 - Math.cos(swing) * 1.0, floor + y - (o.state === "worn" ? 0.12 : 0), d + 0.09 + Math.sin(swing) * 1.0), 0.05, 0.12, DARK); });
    /* Gables and roof. */
    var rows = Math.round((ridge - eave) / 0.21);
    for (side = -1; side <= 1; side += 2) for (i = 0; i < rows; i++) { var half = d * (1 - (i + 0.5) / rows); if (half > 0.1 && r() > lost) wood.beam(F(side * w, eave + (i + 0.5) * 0.21, -half), F(side * w, eave + (i + 0.5) * 0.21, half), 0.04, 0.23, shade(tint, r, 0.3)); }
    boardRoof(kit, F, w, d, eave, ridge, o.state === "worn" ? 0.13 : 0.02, [tint[0] * 0.86, tint[1] * 0.86, tint[2] * 0.86]);
    /* What one bumps into. */
    solid(-(w - door + 0.56) / 2 - 0.0 + 0, d, (w + door - 0.56) / 2, 0.09, floor - 0.1, eave); solid((w + door + 0.56) / 2, d, (w - door - 0.56) / 2, 0.09, floor - 0.1, eave);
    solid(0, -d, w, 0.09, floor - 0.1, eave); solid(-w, 0, 0.09, d, floor - 0.1, eave); solid(w, 0, 0.09, d, floor - 0.1, eave);
    solid(0, (d + 0.42) / 2, w + 0.42, (d + 0.42) / 2, eave - 0.05, ridge, eave - 0.3); solid(0, -(d + 0.42) / 2, w + 0.42, (d + 0.42) / 2, eave - 0.05, ridge, eave - 0.3, Math.PI);
    /* Step before the door, porch on posts. */
    p = F(door, 0, d + 0.45); g = site.ground(p[0], p[2]);
    if (o.porch) {
      for (i = 0; i < 7; i++) wood.beam(F(-w, floor - 0.05, d + 0.12 + i * 0.22), F(w, floor - 0.05, d + 0.12 + i * 0.22), 0.21, 0.05, shade(GREY, r, 0.3));
      solid(0, d + 0.8, w, 0.85, low - 0.8, floor - 0.02);
      [-w + 0.1, -0.95, 0.95, w - 0.1].forEach(function (a) { wood.beam(F(a, floor - 0.3, d + 1.55), F(a, eave - 0.2, d + 1.55), 0.12, 0.12, DARK); });
      wood.beam(F(-w, eave - 0.14, d + 1.55), F(w, eave - 0.14, d + 1.55), 0.12, 0.14, DARK);
      for (i = 0; i < 6; i++) wood.beam(F(-w - 0.2, eave + 0.02 - i * 0.045 + 0.1, d + 0.35 + i * 0.26), F(w + 0.2, eave + 0.02 - i * 0.045 + 0.1, d + 0.35 + i * 0.26), 0.28, 0.035, shade(tint, r, 0.3));
      p = F(0, 0, d + 1.9); g = site.ground(p[0], p[2]);
      if (floor - g > 0.3) { kit.block(p[0], g + (floor - g) / 4, p[2], 0.8, (floor - g) / 4, 0.24, o.rot, 0.05, { mat: "rock", wild: 0.12 }); solid(0, d + 1.9, 0.8, 0.24, g - 0.4, g + (floor - g) / 2); }
    } else {
      kit.block(p[0], g + (floor - g) / 4 - 0.02, p[2], 0.62, Math.max(0.08, (floor - g) / 4), 0.30, o.rot, 0.05, { mat: "rock", wild: 0.14 });
      solid(door, d + 0.45, 0.62, 0.32, g - 0.4, g + (floor - g) / 2);
    }
    /* Stove pipe. */
    if (o.pipe !== false) { p = F(-w + 0.7, 0, -d + 0.7); kit.of("iron").pole([[p[0], floor + 0.8, p[2]], [p[0], ridge + 0.55, p[2]]], 0.075, 9, SOOT); kit.pot(p[0], ridge + 0.62, p[2], 1, SOOT, { mat: "iron", bands: false, profile: [[0.16, 0], [0.12, 0.06], [0.001, 0.14]] }); }
    /* Weeds take over the walls. */
    for (i = 0; i < 6; i++) { side = r() < 0.5 ? -1 : 1; p = r() < 0.5 ? F(side * (w + 0.45), 0, (r() - 0.5) * d * 2) : F((r() - 0.5) * w * 2, 0, -d - 0.45); var size = 0.28 + r() * 0.4; kit.shrub(p[0], site.ground(p[0], p[2]) + size * 0.25, p[2], size, [0xd6ecba, 0xbfe0ae, 0xe8f4d2][i % 3]); }
    return { F: F, floor: floor, solid: solid };
  }
  function bunk(kit, F, floor, a, b, high) {
    var wood = kit.of("wood"), r = kit.r;
    [[-0.42, -0.95], [0.42, -0.95], [-0.42, 0.95], [0.42, 0.95]].forEach(function (p) { wood.beam(F(a + p[0], floor, b + p[1]), F(a + p[0], floor + (high ? 1.75 : 0.72), b + p[1]), 0.07, 0.07, DARK); });
    (high ? [0.42, 1.32] : [0.42]).forEach(function (y) {
      for (var i = 0; i < 5; i++) if (r() > 0.08) wood.beam(F(a - 0.36 + i * 0.18, floor + y, b - 0.95), F(a - 0.36 + i * 0.18, floor + y, b + 0.95), 0.16, 0.03, PINE);
      kit.of("cloth").quad([F(a - 0.40, floor + y + 0.05, b - 0.8), F(a + 0.40, floor + y + 0.07, b - 0.8), F(a + 0.42, floor + y + 0.04, b + 0.5), F(a - 0.36, floor + y + 0.06, b + 0.6)].reverse(), [[0, 0], [0.5, 0], [0.5, 1], [0, 1]], [0.52, 0.46, 0.38]);
    });
  }
  function table(kit, F, floor, a, b, wide, deep) {
    var wood = kit.of("wood");
    wood.beam(F(a - wide, floor + 0.76, b), F(a + wide, floor + 0.76, b), deep * 2, 0.05, PINE);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) { wood.beam(F(a + p[0] * (wide - 0.08), floor, b + p[1] * (deep - 0.08)), F(a + p[0] * (wide - 0.08), floor + 0.74, b + p[1] * (deep - 0.08)), 0.07, 0.07, DARK); });
  }
  function stool(kit, F, floor, a, b, tipped) {
    var p = F(a, 0, b), wood = kit.of("wood");
    if (tipped) { wood.pole([[p[0], floor + 0.18, p[2]], [p[0] + 0.05, floor + 0.18, p[2] + 0.05]], 0.18, 10, PINE); for (var k = 0; k < 3; k++) wood.pole([[p[0], floor + 0.18 + Math.sin(k * 2.1) * 0.12, p[2] + Math.cos(k * 2.1) * 0.12], [p[0] - 0.4, floor + 0.18 + Math.sin(k * 2.1) * 0.17, p[2] - 0.05 + Math.cos(k * 2.1) * 0.17]], 0.02, 5, DARK); return; }
    wood.pole([[p[0], floor + 0.42, p[2]], [p[0], floor + 0.46, p[2]]], 0.18, 12, PINE);
    wood.pole([[p[0], floor + 0.461, p[2]], [p[0], floor + 0.462, p[2]]], [0.18, 0.001], 12, PINE);
    for (var i = 0; i < 3; i++) wood.pole([[p[0] + Math.cos(i * 2.1) * 0.17, floor, p[2] + Math.sin(i * 2.1) * 0.17], [p[0] + Math.cos(i * 2.1) * 0.10, floor + 0.43, p[2] + Math.sin(i * 2.1) * 0.10]], 0.02, 5, DARK);
  }
  function stove(kit, F, floor, a, b) {
    var p = F(a, 0, b);
    kit.pot(p[0], floor, p[2], 1, SOOT, { mat: "iron", bands: false, profile: [[0.24, 0], [0.22, 0.10], [0.27, 0.14], [0.29, 0.45], [0.25, 0.72], [0.28, 0.76], [0.28, 0.80], [0.001, 0.81]] });
  }

  function settlement(site) {
    var kit = site.kit, r = kit.r, wood = kit.of("wood"), iron = kit.of("iron"), i, k, p, y, c, spots = site.spots = {}, Old = InselAdventure.SiteModels.tools;
    function g(x, z) { return site.ground(x, z); }
    function spot(name, F, a, y, b) { var q = F(a, 0, b); spots[name] = [q[0], y, q[2]]; }
    var W = Math.PI / 2;
    site.signs = [{ text: "SANKT BARBARA", at: [0, 4.95, 1.77], rot: 0, w: 3.2, h: 0.5 }];

    /* The bare rock around the mouth and what has come down from it. */
    for (i = 0; i < 40; i++) {
      k = i % 2 ? 1 : -1;
      var far = r(), px = k * (3.6 + far * far * 26), size = (0.5 + r() * 1.5) * (1 - far * 0.45), pz = -0.4 - r() * 3.4 - (i % 3) * 0.8;
      kit.block(px, g(px, pz) - size * 0.38, pz - size * 0.25, size * 1.25, size * (0.6 + r() * 0.4), size * 0.8, r() * 3, size * 0.34, { mat: "rock", wild: 0.95, tone: 0.85 + r() * 0.2, tiltX: (r() - 0.5) * 0.5, tiltZ: (r() - 0.5) * 0.5 });
      if (i % 2) { px = k * (3.4 + r() * 16); pz = 1.5 + r() * 3; size = 0.12 + r() * 0.34; kit.block(px, g(px, pz) + size * 0.3, pz, size, size * 0.7, size * 0.8, r() * 3, size * 0.25, { mat: "rock", wild: 0.6, tone: 0.9 }); }
    }

    /* ---------- Rails ---------- */
    function outside(z) { return z > 1.2; }
    track(kit, Plan.main, g, outside, 0); track(kit, Plan.sidings[0], g, outside, 0.04);
    function block(x, z, rot) { site.solid(x, z, 0.62, 0.95, rot, g(x, z) - 0.2, g(x, z) + 1.2); }
    parked(kit, Plan.sidings[0], Plan.sidings[0].length - 2.2, g, "rock", block); parked(kit, Plan.sidings[0], Plan.sidings[0].length - 4.6, g, null, block);
    /* A lorry that was tipped off the rails and stayed there. */
    (function () { var F = frame(4.4, 27.2, 0.9), y = g(4.4, 27.2); lorry(kit, function (a, h, b) { return F(a * 0.2 - (h - 0.5) * 0.98, y + 0.55 + a * 0.98 + (h - 0.5) * 0.2, b); }, null); site.solid(4.4, 27.2, 0.7, 0.95, 0.9, y - 0.3, y + 1.0); })();
    /* Buffer stops. */
    [[Plan.main, 0], [Plan.sidings[0], Plan.sidings[0].length]].forEach(function (e) {
      var q = e[0].at(e[1]), out = e[1] ? 1 : -1, x = q.x + q.dx * out * 0.5, z = q.z + q.dz * out * 0.5, y = g(x, z), rot = Math.atan2(q.dx, q.dz), F = frame(x, z, rot);
      [-0.6, 0.6].forEach(function (a) { wood.beam(F(a, y - 0.2, 0), F(a, y + 1.0, 0), 0.20, 0.20, DARK); wood.beam(F(a, y + 0.8, 0), F(a, y, out * 1.0), 0.15, 0.15, DARK); });
      wood.beam(F(-0.95, y + 0.72, -out * 0.1), F(0.95, y + 0.72, -out * 0.1), 0.18, 0.30, GREY); site.solid(x, z, 0.95, 0.22, rot, y - 0.3, y + 1.0);
    });

    /* ---------- Winding tower: the landmark ---------- */
    var tx = 19.5, tz = 38, ty = g(tx, tz), top = 10.2, legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    function leg(c, h) { var s = mix(2.5, 1.15, h / top); return [tx + c[0] * s, ty + h, tz + c[1] * s]; }
    legs.forEach(function (c, n) {
      wood.beam(leg(c, -0.3), leg(c, top), 0.30, 0.30, shade(GREY, r, 0.15)); p = leg(c, 0); site.solid(p[0], p[2], 0.24, 0.24, 0, ty - 0.5, ty + 5);
      kit.block(p[0], ty + 0.08, p[2], 0.42, 0.28, 0.42, 0, 0.06, { wild: 0.06 });
      var next = legs[(n + 1) % 4];
      [0.2, 3.5, 6.8].forEach(function (h, q) {
        wood.beam(leg(c, h + 3.2), leg(next, h + 3.2), 0.18, 0.20, GREY);
        if (q === 0 && n === 3) return;   // the way in
        wood.beam(leg(c, h + 0.3), leg(next, h + 3.1), 0.09, 0.16, shade(GREY, r, 0.3)); if (!(q === 1 && n === 1)) wood.beam(leg(next, h + 0.3), leg(c, h + 3.1), 0.09, 0.16, shade(GREY, r, 0.3));
      });
    });
    for (i = 0; i < 8; i++) wood.beam([tx - 1.7, ty + top + 0.05, tz - 1.6 + i * 0.45], [tx + 1.7, ty + top + 0.05, tz - 1.6 + i * 0.45], 0.40, 0.06, shade(GREY, r, 0.3));
    /* The great wheel, its rope to the engine house and down the shaft. */
    var wy = ty + top + 1.75, R = 1.45;
    [-0.42, 0.42].forEach(function (d) { wood.beam([tx - 0.95, ty + top, tz + d], [tx, wy, tz + d], 0.18, 0.18, DARK); wood.beam([tx + 0.95, ty + top, tz + d], [tx, wy, tz + d], 0.18, 0.18, DARK); });
    iron.pole([[tx, wy, tz - 0.6], [tx, wy, tz + 0.6]], 0.07, 9, IRON);
    [-0.07, 0.07].forEach(function (d) { iron.pole(Array.from({ length: 29 }, function (_, q) { var a = q / 28 * 6.2832; return [tx + Math.cos(a) * R, wy + Math.sin(a) * R, tz + d]; }), 0.055, 6, IRON); });
    for (i = 0; i < 8; i++) { var a = i * 0.7854 + 0.2; iron.beam([tx, wy, tz], [tx + Math.cos(a) * R, wy + Math.sin(a) * R, tz], 0.05, 0.07, IRON); }
    kit.of("clay").pole([[tx - R, wy, tz], [tx - R * 0.98, ty + 6, tz], [tx - 0.3, ty + 0.4, tz]], 0.028, 5, ROPE);
    var ex = 27.0, ez = 46;   // engine house
    kit.of("clay").pole([[tx + 1.0, wy + 1.05, tz], [mix(tx, ex, 0.5), ty + 7.2, mix(tz, ez, 0.5)], [ex - 1.6, ty + 3.3, ez - 2.8]], 0.028, 5, ROPE);
    /* Struts against the pull of the rope. */
    [-1, 1].forEach(function (s) { wood.beam([tx + 1.0 + s * 0.7, ty + top - 0.3, tz + 1.0 - s * 0.7], [tx + 4.6 + s * 0.9, g(tx + 4.6, tz + 4.6) - 0.2, tz + 4.6 - s * 0.9], 0.26, 0.26, GREY); site.solid(tx + 4.5 + s * 0.9, tz + 4.5 - s * 0.9, 0.25, 0.25, 0, ty - 0.5, ty + 1.4); });
    /* Shaft, half boarded over. */
    kit.block(tx, ty + 0.03, tz, 1.05, 0.03, 1.05, 0, 0.01, { mat: "rock", tone: 0.05 });
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) { for (k = 0; k < 3; k++) wood.beam([tx + d[0] * 1.2 - d[1] * 1.32, ty + 0.13 + k * 0.25, tz + d[1] * 1.2 - d[0] * 1.32], [tx + d[0] * 1.2 + d[1] * 1.32, ty + 0.13 + k * 0.25, tz + d[1] * 1.2 + d[0] * 1.32], 0.22, 0.24, DARK); });
    for (i = 0; i < 4; i++) wood.beam([tx - 1.25, ty + 0.82, tz + 0.05 + i * 0.32], [tx + 1.25, ty + 0.82 + (r() - 0.5) * 0.08, tz + 0.05 + i * 0.32], 0.28, 0.05, shade(GREY, r, 0.4));
    site.solid(tx, tz, 1.32, 1.32, 0, ty - 0.4, ty + 0.84);
    wood.beam([tx - 2.62, ty + 1.2, tz - 0.5], [tx - 2.62, ty + 1.85, tz - 0.5], 0.05, 0.05, DARK);

    /* ---------- Engine house of stone with its chimney ---------- */
    var ey = Math.max(g(ex - 3, ez - 2.5), g(ex + 3, ez - 2.5), g(ex - 3, ez + 2.5), g(ex + 3, ez + 2.5)) + 0.1;
    var stone = { y: ey - 0.4, h: 3.5, thick: 0.45, course: 0.36, length: 0.7, wild: 0.08 };
    function walls(o) { return Object.assign({}, stone, o); }
    Old.wall(site, ex - 3.2, ez - 2.6, ex + 3.2, ez - 2.6, walls({ gaps: [{ at: 1.7, half: 0.6, h: 3.2 }] }));
    Old.wall(site, ex - 3.2, ez + 2.6, ex + 3.2, ez + 2.6, walls({ ruin: 0.35 }));
    Old.wall(site, ex - 3.2, ez - 2.6, ex - 3.2, ez + 2.6, walls({ gaps: [{ at: 2.6, half: 0.75, h: 2.5 }] })); Old.wall(site, ex + 3.2, ez - 2.6, ex + 3.2, ez + 2.6, walls({ ruin: 0.2 }));
    Old.flags(site, ex - 3, ez - 2.4, ex + 3, ez + 2.4, ey, 0.2, 0.9, {}); site.solid(ex, ez, 3.3, 2.7, 0, ey - 1.5, ey);
    for (i = 0; i < 5; i++) if (i !== 2) { wood.beam([ex - 3.0 + i * 1.5, ey + 3.0, ez - 2.8], [ex - 3.0 + i * 1.5, ey + 4.2, ez], 0.14, 0.16, DARK); wood.beam([ex - 3.0 + i * 1.5, ey + (i === 3 ? 1.4 : 3.0), ez + 2.6], [ex - 3.0 + i * 1.5, ey + 4.2, ez], 0.14, 0.16, DARK); }
    wood.beam([ex - 3.4, ey + 4.25, ez], [ex + 3.4, ey + 4.25, ez], 0.18, 0.2, DARK);
    for (i = 0; i < 26; i++) { var lx = ex - 3.2 + Math.floor(i / 5) * 1.08, t = (i % 5) / 5; if (r() > 0.68) continue; var sheet = [[lx, ey + 3.12 + t * 1.25, ez - 2.95 + t * 2.95], [lx + 1.1, ey + 3.12 + t * 1.25, ez - 2.95 + t * 2.95], [lx + 1.1, ey + 3.44 + t * 1.25, ez - 2.20 + t * 2.95], [lx, ey + 3.44 + t * 1.25, ez - 2.20 + t * 2.95]], rust = shade(TIN, r, 0.5); iron.quad(sheet, [[0, 0], [1, 0], [1, 1], [0, 1]], rust); iron.quad([sheet[1], sheet[0], sheet[3], sheet[2]], [[0, 0], [1, 0], [1, 1], [0, 1]], rust); }
    /* Winding drum and a boiler gone to rust. */
    iron.pole([[ex - 1.6, ey + 1.0, ez - 1.1], [ex + 0.2, ey + 1.0, ez - 1.1]], 0.62, 16, IRON); [ex - 1.7, ex + 0.3].forEach(function (x) { iron.pole([[x - 0.05, ey + 1.0, ez - 1.1], [x + 0.05, ey + 1.0, ez - 1.1]], 0.86, 18, [0.40, 0.27, 0.20]); kit.block(x, ey + 0.4, ez - 1.1, 0.14, 0.45, 0.5, 0, 0.05, { wild: 0.05 }); });
    for (i = 0; i < 12; i++) iron.pole(Array.from({ length: 13 }, function (_, q) { var b = q / 12 * 6.2832; return [ex - 1.45 + i * 0.13, ey + 1.0 + Math.sin(b) * 0.65, ez - 1.1 + Math.cos(b) * 0.65]; }), 0.028, 4, ROPE);
    site.solid(ex - 0.7, ez - 1.1, 1.2, 0.85, 0, ey, ey + 1.8);
    iron.pole([[ex + 1.9, ey + 0.95, ez - 1.6], [ex + 1.9, ey + 0.95, ez - 1.55], [ex + 1.9, ey + 0.95, ez + 1.5], [ex + 1.9, ey + 0.95, ez + 1.55]], [0.05, 0.75, 0.75, 0.05], 18, [0.36, 0.20, 0.14]); [-1.2, -0.2, 0.8].forEach(function (d) { iron.pole([[ex + 1.9, ey + 0.95, ez + d], [ex + 1.9, ey + 0.95, ez + d + 0.07]], 0.775, 18, IRON); });
    site.solid(ex + 1.9, ez, 0.78, 1.6, 0, ey, ey + 1.6);
    for (i = 0; i < 19; i++) { var s = mix(0.72, 0.46, i / 18), cy = ey - 0.3 + i * 0.44; if (i < 17 || i === 17) kit.block(ex + 4.3, cy + 0.2, ez + 1.2, s, 0.215, s, 0, 0.05, { wild: 0.05, tone: i > 13 ? 0.62 : 0.9 }); else kit.block(ex + 4.35, cy + 0.12, ez + 1.1, s * 0.6, 0.14, s * 0.8, 0.2, 0.05, { wild: 0.2, tone: 0.6 }); }
    site.solid(ex + 4.3, ez + 1.2, 0.75, 0.75, 0, ey - 1.5, ey + 8);
    spot("engine", frame(ex, ez, 0), -2.0, ey, 1.5);

    /* ---------- Cabins along the street ---------- */
    c = cabin(site, { x: -24, z: 35, rot: W, w: 2.9, d: 2.2, state: "worn" });
    bunk(kit, c.F, c.floor, 2.3, -1.0, true); stove(kit, c.F, c.floor, -2.2, -1.5); table(kit, c.F, c.floor, 0.2, -1.4, 0.7, 0.4); c.solid(2.3, -1.0, 0.45, 1.0, c.floor, c.floor + 0.9); c.solid(0.2, -1.4, 0.7, 0.4, c.floor, c.floor + 0.8);
    stool(kit, c.F, c.floor, 0.3, -0.6); stool(kit, c.F, c.floor, -1.0, 0.6, true); spot("letter", c.F, 0.25, c.floor + 0.80, -1.35);
    c = cabin(site, { x: -24.6, z: 47, rot: W + 0.05, w: 2.7, d: 2.2, state: "good", tint: [0.60, 0.50, 0.38] });
    bunk(kit, c.F, c.floor, 2.1, -1.0); bunk(kit, c.F, c.floor, -2.1, 0.9, true); stove(kit, c.F, c.floor, -2.0, -1.5); c.solid(2.1, -1.0, 0.45, 1.0, c.floor, c.floor + 0.6); c.solid(-2.1, 0.9, 0.45, 1.0, c.floor, c.floor + 0.6);
    p = c.F(0.4, 0, -1.6); kit.crate(p[0], c.floor, p[2], 0.6, W + 0.3); spot("harmonica", c.F, 2.1, c.floor + 0.52, -0.6); spot("food", c.F, 0.9, c.floor, 0.4);
    cabin(site, { x: -24, z: 59, rot: W - 0.06, w: 2.8, d: 2.1, state: "fallen" });
    c = cabin(site, { x: -24.4, z: 71, rot: W, w: 2.8, d: 2.2, state: "worn", tint: [0.50, 0.47, 0.42] });
    bunk(kit, c.F, c.floor, 2.2, -1.0); c.solid(2.2, -1.0, 0.45, 1.0, c.floor, c.floor + 0.6); stove(kit, c.F, c.floor, -2.1, -1.5); stool(kit, c.F, c.floor, 0.2, 0.2); spot("doll", c.F, 2.2, c.floor + 0.50, -1.5);

    /* The office of the mining company, with a porch. */
    c = cabin(site, { x: 21, z: 64, rot: -W, w: 3.8, d: 2.8, h: 2.6, state: "good", porch: true, back: true, tint: [0.62, 0.55, 0.44] });
    table(kit, c.F, c.floor, 1.6, -1.4, 0.95, 0.5); c.solid(1.6, -1.4, 0.95, 0.5, c.floor, c.floor + 0.8); stool(kit, c.F, c.floor, 1.6, -2.2); stove(kit, c.F, c.floor, -3.1, -2.1);
    [0.5, 0.95, 1.4, 1.85].forEach(function (h) { wood.beam(c.F(-1.9, c.floor + h, -2.55), c.F(-0.1, c.floor + h, -2.55), 0.34, 0.04, PINE); for (i = 0; i < 9; i++) if (r() < 0.75) { p = c.F(-1.8 + i * 0.2, 0, -2.55); kit.block(p[0], c.floor + h + 0.16, p[2], 0.115, 0.13, 0.035, 0, 0.01, { mat: i % 3 ? "leather" : "pages" }); } });
    [-1.95, -0.05].forEach(function (a) { wood.beam(c.F(a, c.floor, -2.55), c.F(a, c.floor + 2.05, -2.55), 0.05, 0.30, DARK); }); c.solid(-1.0, -2.55, 1.0, 0.2, c.floor, c.floor + 2);
    p = c.F(3.2, 0, -2.2); kit.block(p[0], c.floor + 0.42, p[2], 0.36, 0.42, 0.34, 0, 0.03, { mat: "iron2" in kit.mats ? "iron2" : "rock", tone: 0.35 });
    spot("payroll", c.F, 1.2, c.floor + 0.80, -1.45); spot("mineplan", c.F, 2.1, c.floor + 0.80, -1.3); spot("carbide", c.F, 1.65, c.floor + 0.79, -1.6);
    site.signs.push({ text: phrase("mineSigns.office"), at: c.F(0, c.floor + 2.62, 4.42), rot: -W, w: 2.4, h: 0.34, dark: true });
    wood.beam(c.F(-1.3, c.floor + 2.62, 4.38), c.F(1.3, c.floor + 2.62, 4.38), 0.05, 0.42, [0.70, 0.62, 0.48]);

    /* ---------- Smithy: a roof on posts ---------- */
    var fx = -13.5, fz = 25.5, fy = g(fx, fz) + 0.04, S = frame(fx, fz, W);
    [[-2.6, -2], [2.6, -2], [-2.6, 2], [2.6, 2], [0, -2]].forEach(function (q) { p = S(q[0], 0, q[1]); wood.beam([p[0], g(p[0], p[2]) - 0.2, p[2]], [p[0], fy + 2.5, p[2]], 0.17, 0.17, DARK); site.solid(p[0], p[2], 0.12, 0.12, 0, fy - 0.4, fy + 2.5); });
    boards(kit, S, -2.6, -2, 2.6, -2, fy + 0.05, fy + 2.4, [], 0.06, GREY); p = S(0, 0, -2); site.solid(p[0], p[2], 2.6, 0.09, W, fy - 0.3, fy + 2.4);
    boardRoof(kit, S, 2.7, 2.1, fy + 2.5, fy + 3.7, 0.06, GREY); site.solid(fx, fz, 2.9, 2.4, W, fy + 2.45, fy + 3.0);
    /* Forge with hood, bellows, anvil, trough. */
    p = S(-1.4, 0, -1.2); for (i = 0; i < 3; i++) for (k = 0; k < 3; k++) { var q = S(-1.95 + k * 0.55, 0, -1.2); kit.block(q[0], fy + 0.14 + i * 0.28, q[2], 0.52, 0.14, 0.27, 0, 0.04, { wild: 0.08, tone: 0.75 }); }
    kit.block(p[0], fy + 0.86, p[2], 0.40, 0.05, 0.62, 0, 0.02, { mat: "clay2", tone: 0.12 }); for (i = 0; i < 16; i++) { q = S(-1.4 + (r() - 0.5) * 0.9, 0, -1.2 + (r() - 0.5) * 0.6); kit.block(q[0], fy + 0.95, q[2], 0.07, 0.05, 0.06, r() * 3, 0.02, { mat: "clay2", wild: 0.6, tone: 0.10 }); }
    site.solid(p[0], p[2], 0.86, 0.55, W, fy - 0.2, fy + 0.95);
    iron.pole([[p[0], fy + 1.75, p[2]], [p[0], fy + 2.3, p[2]], [p[0], fy + 4.5, p[2]]], [0.62, 0.16, 0.14], 10, SOOT);
    p = S(0.3, 0, -1.2); kit.of("leather").pole([[p[0], fy + 0.78, p[2] - 0.55], [p[0], fy + 0.80, p[2] - 0.2], [p[0], fy + 0.82, p[2] + 0.35]], [0.05, 0.26, 0.32], 9, [1, 1, 1]); wood.beam([p[0], fy + 0.02, p[2]], [p[0], fy + 0.6, p[2]], 0.4, 0.4, DARK);
    p = S(0.6, 0, 0.5); wood.pole([[p[0], fy - 0.1, p[2]], [p[0], fy + 0.55, p[2]]], 0.27, 11, PINE); kit.block(p[0], fy + 0.60, p[2], 0.13, 0.06, 0.20, 0, 0.02, { mat: "clay2", tone: 0.28 }); kit.block(p[0], fy + 0.71, p[2], 0.09, 0.06, 0.12, 0, 0.02, { mat: "clay2", tone: 0.28 }); kit.block(p[0], fy + 0.81, p[2], 0.13, 0.06, 0.32, 0, 0.02, { mat: "clay2", tone: 0.32 }); iron.pole([[p[0], fy + 0.82, p[2] + 0.30], [p[0], fy + 0.84, p[2] + 0.60]], [0.075, 0.012], 8, [0.40, 0.36, 0.34]);
    site.solid(p[0], p[2], 0.25, 0.32, 0, fy - 0.2, fy + 0.86);
    p = S(2.0, 0, -1.4); kit.barrel(p[0], fy, p[2], 0, 0); site.solid(p[0], p[2], 0.38, 0.38, 0, fy - 0.2, fy + 0.95);
    [[-0.2, 0.1], [0.5, -0.1], [1.0, 0.15]].forEach(function (q) { var P = frame(S(q[0], 0, -1.85)[0], S(q[0], 0, -1.85)[2], 0); if (q[0] < 0.8) pickaxe(kit, function (a, h, b) { var z = P(b + h * 0.10 - 0.05, 0, a); return [z[0], fy + h, z[2]]; }); });
    spot("pickaxe", S, 1.3, fy + 0.02, 0.6);

    /* ---------- Ore bunker over the end of the line ---------- */
    var o = Plan.main.at(5.2), ox = o.x, oz = o.z, oy = g(ox, oz), O = frame(ox, oz, Math.atan2(o.dx, o.dz)), or = Math.atan2(o.dx, o.dz);
    [[-1.7, -1.9], [1.7, -1.9], [-1.7, 1.9], [1.7, 1.9]].forEach(function (q) { p = O(q[0], 0, q[1]); wood.beam([p[0], oy - 0.3, p[2]], [p[0], oy + 5.6, p[2]], 0.28, 0.28, shade(GREY, r, 0.2)); site.solid(p[0], p[2], 0.18, 0.18, or, oy - 0.4, oy + 5.6); });
    [-1, 1].forEach(function (s) { wood.beam(O(s * 1.7, oy + 0.4, -1.9), O(s * 1.7, oy + 2.9, 1.9), 0.10, 0.18, GREY); wood.beam(O(s * 1.7, oy + 0.4, 1.9), O(s * 1.7, oy + 2.9, -1.9), 0.10, 0.18, GREY); wood.beam(O(-1.9, oy + 3.0, s * 1.9), O(1.9, oy + 3.0, s * 1.9), 0.24, 0.26, DARK); wood.beam(O(s * 1.7, oy + 3.0, -2.1), O(s * 1.7, oy + 3.0, 2.1), 0.24, 0.26, DARK); });
    boards(kit, O, -1.85, -2.0, 1.85, -2.0, oy + 3.1, oy + 5.4, [], 0.05, GREY); boards(kit, O, -1.85, 2.0, 1.85, 2.0, oy + 3.1, oy + 5.4, [], 0.08, GREY); boards(kit, O, -1.85, -2.0, -1.85, 2.0, oy + 3.1, oy + 5.4, [], 0.05, GREY); boards(kit, O, 1.85, -2.0, 1.85, 2.0, oy + 3.1, oy + 5.4, [], 0.12, GREY);
    /* Funnel with its slide above the rails. */
    [-1, 1].forEach(function (s) { for (i = 0; i < 5; i++) { wood.beam(O(s * mix(1.7, 0.4, i / 4), oy + mix(3.05, 2.2, i / 4), -1.2), O(s * mix(1.7, 0.4, i / 4), oy + mix(3.05, 2.2, i / 4), 1.2), 0.34, 0.05, shade(GREY, r, 0.3)); } });
    iron.beam(O(0, oy + 2.05, -0.55), O(0, oy + 2.05, 0.75), 0.75, 0.04, IRON); site.solid(ox, oz, 1.9, 2.05, or, oy + 2.35, oy + 5.4);
    for (i = 0; i < 30; i++) { p = O((r() - 0.5) * 3.2, 0, (r() - 0.5) * 3.4); var cr = 0.14 + r() * 0.22; kit.block(p[0], oy + 5.25 + r() * 0.3, p[2], cr, cr * 0.7, cr, r() * 3, cr * 0.3, { mat: "rock", wild: 0.7, tone: 0.75 }); }
    /* Ladder up to it. */
    [-0.24, 0.24].forEach(function (d) { wood.beam(O(1.95, oy, 0.6 + d), O(1.95, oy + 5.7, 0.6 + d), 0.06, 0.08, DARK); }); for (i = 0; i < 16; i++) wood.beam(O(1.97, oy + 0.3 + i * 0.35, 0.34), O(1.97, oy + 0.3 + i * 0.35, 0.86), 0.05, 0.04, GREY);

    /* ---------- Spoil heap ---------- */
    var hx = -23, hz = 88, hr = 9.0, hh = 4.6;
    (function heap() {
      var part = kit.part("rock"), n = 40, m = 13, at = part.pos.length / 3, high = [];
      function y(rr, a) { var bump = 0.45 * Math.sin(a * 3 + 1) + 0.28 * Math.sin(a * 7 + rr * 3) + 0.22 * Math.sin(rr * 9 + a * 5); return Math.max(0, hh * Math.pow(Math.max(0, 1 - rr), 0.95)) + bump * (rr > 0.96 ? 0 : 0.6) * Math.min(1, (1 - rr) * 5); }
      for (var i = 0; i <= m; i++) for (var k = 0; k <= n; k++) {
        var rr = i / m, a = k / n * 6.2832, x = hx + Math.cos(a) * rr * hr, z = hz + Math.sin(a) * rr * hr * 0.9, h = g(x, z) + y(rr, a) - (i === m ? 0.4 : 0);
        high.push(h); part.pos.push(x, h, z); part.uv.push(0, 0); var t = 0.72 + r() * 0.25; part.col.push(t, t * 0.95, t * 0.88); part.nor.push(Math.cos(a) * 0.45, 0.89, Math.sin(a) * 0.45);
        if (i < m && k < n) { var q = at + i * (n + 1) + k, w = q + n + 1; part.idx.push(q, q + 1, w, q + 1, w + 1, w); }
      }
      /* Steps of the solid shape are low enough to walk up. */
      for (i = 0; i < 9; i++) { var rad = hr * (1 - (i + 0.35) / 9.4) * 0.80; [0, 0.7854].forEach(function (turn) { site.solid(hx, hz, rad * 0.98, rad * 0.88, turn, g(hx, hz) - 1, g(hx, hz) + (i + 1) * hh / 9.4); }); }
    })();
    for (i = 0; i < 130; i++) { var ha = r() * 6.28, hd = hr * (0.25 + 0.85 * Math.sqrt(r())), hs = 0.07 + r() * r() * 0.34, X = hx + Math.cos(ha) * hd, Z = hz + Math.sin(ha) * hd * 0.9; kit.block(X, g(X, Z) + Math.max(0, hh * (1 - hd / hr)) + hs * 0.3, Z, hs, hs * 0.7, hs * 0.85, r() * 3, hs * 0.3, { mat: "rock", wild: 0.7, tone: 0.85 }); }

    /* ---------- Powder house, off to the side ---------- */
    var qx = 26, qz = 86, qy = Math.max(g(qx - 1.6, qz), g(qx + 1.6, qz)) + 0.08, thick = { y: qy - 0.4, h: 2.6, thick: 0.55, course: 0.36, length: 0.7, wild: 0.08 };
    Old.wall(site, qx - 1.7, qz - 1.5, qx + 1.7, qz - 1.5, thick); Old.wall(site, qx - 1.7, qz + 1.5, qx + 1.7, qz + 1.5, thick); Old.wall(site, qx + 1.7, qz - 1.5, qx + 1.7, qz + 1.5, thick);
    Old.wall(site, qx - 1.7, qz - 1.5, qx - 1.7, qz + 1.5, Object.assign({}, thick, { gaps: [{ at: 1.5, half: 0.58, h: 2.4 }] })); boardRoof(kit, frame(qx, qz, 0), 1.9, 1.7, qy + 2.25, qy + 3.2, 0.03, DARK); [-1.68, 1.68].forEach(function (d) { for (i = 0; i < 5; i++) wood.beam([qx + d, qy + 2.3 + i * 0.18, qz - 1.6 + i * 0.33], [qx + d, qy + 2.3 + i * 0.18, qz + 1.6 - i * 0.33], 0.05, 0.20, shade(GREY, r, 0.3)); }); site.solid(qx, qz, 1.9, 1.75, 0, qy + 2.25, qy + 2.7); site.solid(qx, qz, 1.75, 1.55, 0, qy - 1.2, qy + 0.02);
    kit.barrel(qx + 0.9, qy + 0.02, qz + 0.7, 0, 0); kit.barrel(qx + 0.9, qy + 0.02, qz - 0.7, 0, 1); kit.crate(qx + 0.2, qy + 0.02, qz - 0.85, 0.55, 0.2, true); site.solid(qx + 0.95, qz, 0.4, 1.1, 0, qy, qy + 0.9);
    spot("powder", frame(qx, qz, 0), 0.0, qy + 0.02, 0.75);

    /* ---------- Between the houses ---------- */
    /* Graves on the slope, with a view over the plain. */
    [[-28.6, 22.4, 0.05], [-30.4, 23.0, -0.12], [-27.0, 21.2, 0.22], [-29.4, 26.0, 0.03]].forEach(function (q, n) {
      y = g(q[0], q[1]);
      wood.beam([q[0], y - 0.2, q[1]], [q[0] + q[2], y + 1.05, q[1]], 0.10, 0.12, GREY); wood.beam([q[0] + q[2] * 0.75, y + 0.72, q[1] - 0.32], [q[0] + q[2] * 0.75, y + 0.72 + q[2] * 0.3, q[1] + 0.32], 0.05, 0.12, GREY);
      for (k = 0; k < 9; k++) { var ga = k * 0.7; kit.block(q[0] + 1.0 + Math.cos(ga) * 0.85, g(q[0] + 1, q[1]) + 0.05, q[1] + Math.sin(ga) * 0.42, 0.13, 0.10, 0.12, ga, 0.04, { mat: "rock", wild: 0.5 }); }
      if (n === 0) spots.graves = [q[0], y + 0.6, q[1]];
    });
    /* Stacks of pit props, a wheelbarrow, a grindstone, a trough. */
    for (i = 0; i < 21; i++) { var row = i < 8 ? 0 : i < 15 ? 1 : 2, inRow = i - [0, 8, 15][row]; wood.pole([[8.2, g(9.5, 19) + 0.14 + row * 0.23, 17.6 + inRow * 0.27 + row * 0.13], [11.2 - r() * 0.3, g(9.5, 19) + 0.14 + row * 0.23, 17.6 + inRow * 0.27 + row * 0.13]], 0.125, 8, shade(PINE, r, 0.4)); }
    site.solid(9.7, 18.6, 1.5, 1.05, 0, g(9.7, 18.6) - 0.3, g(9.7, 18.6) + 0.72);
    (function barrow() { var F = frame(-12.4, 50.5, 0.8), y = g(-12.4, 50.5); [-0.24, 0.24].forEach(function (a) { wood.beam(F(a, y + 0.42, 0.95), F(a * 0.4, y + 0.24, -0.85), 0.06, 0.06, DARK); wood.beam(F(a, y, 0.35), F(a, y + 0.4, 0.3), 0.05, 0.05, DARK); wood.beam(F(a * 1.4, y + 0.58, -0.45), F(a * 1.4, y + 0.62, 0.45), 0.03, 0.30, GREY); }); wood.beam(F(0, y + 0.40, -0.45), F(0, y + 0.44, 0.45), 0.60, 0.04, GREY); wood.beam(F(-0.32, y + 0.58, -0.46), F(0.32, y + 0.58, -0.46), 0.03, 0.30, GREY); iron.pole([F(-0.03, y + 0.22, -0.88), F(0.03, y + 0.22, -0.88)], 0.22, 14, IRON); })();
    (function grind() { var x = -9.2, z = 31.4, y = g(x, z); wood.pole([[x - 0.06, y + 0.62, z], [x - 0.06, y + 0.62, z + 0.001], [x + 0.06, y + 0.62, z]], 0.03, 5, DARK); kit.of("clay").pole([[x - 0.061, y + 0.62, z], [x - 0.06, y + 0.62, z], [x + 0.06, y + 0.62, z], [x + 0.061, y + 0.62, z]], [0.02, 0.34, 0.34, 0.02], 20, [0.44, 0.40, 0.34]); [-0.26, 0.26].forEach(function (d) { wood.beam([x + d, y, z - 0.35], [x + d * 0.6, y + 0.64, z], 0.07, 0.07, DARK); wood.beam([x + d, y, z + 0.35], [x + d * 0.6, y + 0.64, z], 0.07, 0.07, DARK); }); site.solid(x, z, 0.35, 0.4, 0, y - 0.2, y + 0.9); })();
    [[-16.8, 41.5], [14.6, 58.4], [-16.6, 65.5], [3.6, 74.0]].forEach(function (q, n) {
      y = g(q[0], q[1]); wood.pole([[q[0], y - 0.2, q[1]], [q[0] + 0.06 * n - 0.08, y + 2.7, q[1]]], [0.085, 0.07], 7, DARK); wood.beam([q[0], y + 2.5, q[1]], [q[0] + 0.6, y + 2.55, q[1]], 0.06, 0.07, DARK); wood.beam([q[0], y + 2.1, q[1]], [q[0] + 0.4, y + 2.5, q[1]], 0.05, 0.05, DARK); lantern(kit, q[0] + 0.52, y + 2.05, q[1]); site.solid(q[0], q[1], 0.11, 0.11, 0, y - 0.3, y + 2.7);
    });
    /* A fence that still knows where it stood. */
    for (i = 0; i < 17; i++) { var Z0 = 42 + i * 2.6, y0 = g(-31.4, Z0), lean = (r() - 0.5) * 0.25; if (r() < 0.14) continue; wood.beam([-31.4, y0 - 0.2, Z0], [-31.4 + lean, y0 + 1.05, Z0], 0.10, 0.10, GREY); if (i < 16) [0.45, 0.85].forEach(function (h) { if (r() < 0.75) wood.beam([-31.4, y0 + h, Z0], [-31.4, g(-31.4, Z0 + 2.6) + h + (r() < 0.2 ? -0.4 : 0), Z0 + 2.6], 0.04, 0.11, shade(GREY, r, 0.4)); }); }
    /* Line with what is left of the washing. */
    wood.pole([[-15.6, g(-15.6, 53) - 0.2, 53], [-15.6, g(-15.6, 53) + 2.0, 53]], 0.06, 6, DARK); kit.of("clay").pole([[-15.6, g(-15.6, 53) + 1.95, 53], [-18.3, g(-18, 50) + 1.65, 51], [-21.2, g(-21, 49) + 2.1, 49]], 0.010, 4, ROPE);
    [0.25, 0.5, 0.68].forEach(function (t, n) { var x = mix(-15.6, -21.2, t), z = mix(53, 49, t), y = g(x, z) + 1.72 + Math.abs(t - 0.5) * 0.4, l = 0.5 + n * 0.12; [1, -1].forEach(function (s) { kit.of("cloth").quad((s > 0 ? [[x, y - l, z], [x - 0.5, y - l * 0.8, z - 0.36], [x - 0.5, y, z - 0.36], [x, y, z]] : [[x - 0.5, y - l * 0.8, z - 0.36], [x, y - l, z], [x, y, z], [x - 0.5, y, z - 0.36]]), [[0, 0], [0.4, 0], [0.4, 0.5], [0, 0.5]], [[0.62, 0.56, 0.46], [0.46, 0.42, 0.44], [0.55, 0.36, 0.28]][n]); }); });
    kit.barrel(14.6, g(14.6, 62.0), 62.0, 0, 0); kit.barrel(-20.6, g(-20.6, 41.2), 41.2, 0, 0); kit.barrel(-20.3, g(-20.3, 75.6) + 0.3, 75.6, 1.5, 0.4, true); kit.crate(-12.4, g(-12.4, 80), 80, 0.8, 0.3); kit.crate(-13.4, g(-13.4, 80.6), 80.6, 0.7, 1.0, true); kit.crate(5.6, g(5.6, 14.6), 14.6, 0.7, 0.5);
    [[14.6, 62.0, 0.4], [-20.6, 41.2, 0.4], [-12.4, 80, 0.55], [-13.4, 80.6, 0.5], [5.6, 14.6, 0.5]].forEach(function (q) { site.solid(q[0], q[1], q[2], q[2], 0, g(q[0], q[1]) - 0.2, g(q[0], q[1]) + 0.8); });
    /* Signpost by the way in. */
    y = g(-15.5, 95); wood.pole([[-15.5, y - 0.3, 95], [-15.45, y + 2.3, 95]], 0.09, 7, DARK); wood.beam([-17.0, y + 1.9, 95.10], [-14.1, y + 1.95, 95.10], 0.05, 0.42, [0.66, 0.57, 0.44]); site.solid(-15.5, 95, 0.12, 0.12, 0, y - 0.3, y + 2.3);
    site.signs.push({ text: phrase("mineSigns.entrance"), at: [-15.55, y + 1.925, 95.135], rot: 0, w: 2.7, h: 0.34, dark: true });
    /* Bushes and weeds between it all. */
    for (i = 0; i < 95; i++) {
      X = (r() - 0.5) * 66; Z = 16 + r() * 82; var bs = 0.18 + r() * r() * 0.55;
      if (Math.abs(X + 4) < 9 && Z < 90 || Math.abs(X - tx) < 4 && Math.abs(Z - tz) < 4 || Math.hypot(X - hx, Z - hz) < hr || Math.abs(X + 24) < 5 || Math.abs(X - 21) < 6 && Math.abs(Z - 64) < 7 || Math.abs(X - ex) < 6 && Math.abs(Z - ez) < 5 || Math.abs(X + 13.5) < 5 && Z < 31 || Math.hypot(X - qx, Z - qz) < 3 || X < -26 && Z < 30) continue;
      kit.shrub(X, g(X, Z) + bs * 0.25, Z, bs, [0xd6ecba, 0xbfe0ae, 0xe8f4d2, 0xd8d8a4][i % 4]);
    }
  }

  InselAdventure.MineModels = { furnish: furnish, settlement: settlement, lorry: lorry, veinSpot: veinSpot, drawVein: drawVein, drawFall: drawFall, pickaxe: pickaxe };
  InselAdventure.SiteModels.settlement = settlement;
})(typeof window !== "undefined" ? window : globalThis);
