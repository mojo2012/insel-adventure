/**
 * Insel Adventure - the temple of fire in the flank of the volcano.
 *
 * Above ground: the stone face whose mouth leads into the mountain, a gate, a
 * shrine that still stands, a hall of pillars, the house of the priests and a
 * broken tower. Below: stairs, the hall of the three fires, the hall of lava
 * and the treasury. Drawn with a Kit (place-parts.js) in the frame of the
 * place, solid parts through site.solid(). Metres.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MathUtils = InselAdventure.MathUtils, mix = MathUtils.lerp, smooth = MathUtils.smooth, Plan = InselAdventure.TemplePlan;

  var CLAY = [0.36, 0.17, 0.09], CLAY2 = [0.42, 0.27, 0.15], GOLD = [0.62, 0.38, 0.10], SLATE = [0.62, 0.60, 0.58], EMBER = [0.35, 0.10, 0.02];
  var CORDS = [[0.42, 0.12, 0.07], [0.50, 0.36, 0.10], [0.12, 0.20, 0.30], [0.50, 0.45, 0.33]];

  function frame(x, z, rot) {
    var c = Math.cos(rot), s = Math.sin(rot);
    return function (a, y, b) { return [x + a * c + b * s, y, z - a * s + b * c]; };
  }
  /** Fire bowl of dark stone on a foot; its rim is at y + height. */
  function bowl(kit, x, y, z, height, scale) {
    kit.block(x, y + 0.10, z, 0.52 * scale, 0.14, 0.52 * scale, 0, 0.05, { wild: 0.05 });
    kit.block(x, y + height * 0.42, z, 0.27 * scale, height * 0.32, 0.27 * scale, 0.785, 0.07, { wild: 0.05, tone: 0.9 });
    kit.pot(x, y + height * 0.66, z, scale, SLATE, { mat: "basalt", bands: false, profile: [[0.22, 0], [0.34, 0.03], [0.58, 0.20], [0.68, 0.38], [0.70, 0.46], [0.63, 0.46], [0.52, 0.32], [0.001, 0.26]] });
    for (var i = 0; i < 9; i++) { var a = i * 0.7, d = (i % 3) * 0.15 * scale; kit.block(x + Math.cos(a) * d, y + height * 0.66 + 0.33 * scale, z + Math.sin(a) * d, 0.10, 0.06, 0.08, a * 2, 0.02, { mat: "clay2", tone: 0.05, wild: 0.6 }); }
  }

  /* ---------- Beasts ---------- */
  function snake(kit, F, y, s) {
    /* Coiled, the head raised over the bowl. */
    var pts = [], radii = [], i;
    for (i = 0; i <= 46; i++) {
      var t = i / 46, a = t * 15.5, d = mix(0.72, 0.26, Math.min(1, t * 1.25)), up = t < 0.72 ? t * 1.15 : 0.83 + (t - 0.72) * 4.4, fwd = smooth(0.80, 1, t) * 0.75;
      pts.push(F(Math.cos(a) * d * s * (1 - smooth(0.75, 0.95, t)), y + 0.16 * s + up * s, (Math.sin(a) * d * (1 - smooth(0.75, 0.95, t)) + fwd) * s)); radii.push(mix(0.10, 0.21, Math.min(1, t * 2.5)) * s);
    }
    kit.of("basalt").pole(pts, radii, 11, SLATE);
    var h = F(0, y + 2.26 * s, 1.02 * s), rot = Math.atan2(F(0, 0, 1)[0] - F(0, 0, 0)[0], F(0, 0, 1)[2] - F(0, 0, 0)[2]);
    kit.block(h[0], h[1], h[2], 0.30 * s, 0.17 * s, 0.44 * s, rot, 0.09, { tiltX: 0.12 });
    var jaw = F(0, y + 1.98 * s, 0.98 * s); kit.block(jaw[0], jaw[1], jaw[2], 0.24 * s, 0.07 * s, 0.36 * s, rot, 0.04, { tiltX: 0.35 });
    [-1, 1].forEach(function (d) {
      var e = F(d * 0.27 * s, y + 2.36 * s, 1.16 * s); kit.block(e[0], e[1], e[2], 0.06 * s, 0.06 * s, 0.08 * s, rot, 0.02, { mat: "ember", tone: 0.2 });
      kit.of("clay").pole([F(d * 0.15 * s, y + 2.16 * s, 1.36 * s), F(d * 0.14 * s, y + 1.94 * s, 1.40 * s)], [0.035 * s, 0.004], 5, [0.66, 0.6, 0.48]);
    });
    kit.of("clay").pole([F(0, y + 2.06 * s, 1.3 * s), F(0, y + 1.98 * s, 1.62 * s)], [0.03 * s, 0.01], 5, [0.5, 0.10, 0.05]);
  }
  function bird(kit, F, y, s) {
    var rot = Math.atan2(F(0, 0, 1)[0] - F(0, 0, 0)[0], F(0, 0, 1)[2] - F(0, 0, 0)[2]), p, i;
    function b(a, h, z, hx, hy, hz, o) { p = F(a * s, 0, z * s); kit.block(p[0], y + h * s, p[2], hx * s, hy * s, hz * s, rot, 0.06, o); }
    b(0, 0.25, 0, 0.50, 0.25, 0.45); b(0, 1.05, 0, 0.36, 0.62, 0.32, { lean: 0.15 }); b(0, 1.88, 0.12, 0.27, 0.26, 0.30, { lean: 0.12 });
    kit.of("clay").pole([F(0, y + 1.90 * s, 0.38 * s), F(0, y + 1.86 * s, 0.68 * s), F(0, y + 1.68 * s, 0.80 * s)], [0.15 * s, 0.09 * s, 0.008], 8, [0.52, 0.32, 0.10]);
    [-1, 1].forEach(function (d) {
      b(d * 0.25, 1.97, 0.24, 0.05, 0.06, 0.06, { mat: "ember", tone: 0.2 });
      /* Wings spread, feather by feather. */
      for (i = 0; i < 6; i++) b(d * (0.48 + i * 0.21), 1.52 + i * 0.13 - (i > 3 ? (i - 3) * 0.06 : 0), -0.12, 0.12, 0.62 - Math.abs(i - 2) * 0.07, 0.09, { tiltZ: -d * (0.10 + i * 0.09), tone: i % 2 ? 0.8 : 1.15 });
      b(d * 0.2, 0.55, 0.36, 0.13, 0.08, 0.20);
    });
    for (i = -1; i <= 1; i++) b(i * 0.16, 2.30, 0.02, 0.06, 0.20 + (i ? 0 : 0.08), 0.05, { tiltZ: -i * 0.35, tone: 1.2 });
  }
  function jaguar(kit, F, y, s) {
    var rot = Math.atan2(F(0, 0, 1)[0] - F(0, 0, 0)[0], F(0, 0, 1)[2] - F(0, 0, 0)[2]), p;
    function b(a, h, z, hx, hy, hz, o) { p = F(a * s, 0, z * s); kit.block(p[0], y + h * s, p[2], hx * s, hy * s, hz * s, rot, 0.08, o); }
    /* Sits upright, the great head low between the shoulders. */
    b(0, 0.14, 0.1, 0.85, 0.14, 0.95); b(0, 0.92, -0.18, 0.50, 0.72, 0.50, { lean: 0.12, tiltX: -0.12 });
    [-1, 1].forEach(function (d) {
      b(d * 0.33, 0.80, 0.42, 0.15, 0.58, 0.16); b(d * 0.33, 0.36, 0.62, 0.18, 0.11, 0.28); b(d * 0.56, 0.55, -0.12, 0.20, 0.32, 0.46);
      b(d * 0.36, 2.34, 0.22, 0.15, 0.17, 0.08, { tiltZ: -d * 0.2 }); b(d * 0.21, 1.98, 0.66, 0.09, 0.06, 0.05, { mat: "ember", tone: 0.2 }); b(d * 0.20, 2.10, 0.67, 0.15, 0.05, 0.08, { tiltZ: d * 0.25 });
      kit.of("clay").pole([F(d * 0.17 * s, y + 1.62 * s, 0.86 * s), F(d * 0.16 * s, y + 1.36 * s, 0.90 * s)], [0.05 * s, 0.006], 6, [0.66, 0.6, 0.48]);
    });
    b(0, 1.92, 0.28, 0.46, 0.36, 0.38, { lean: 0.08 }); b(0, 1.76, 0.74, 0.27, 0.15, 0.20); b(0, 1.90, 0.92, 0.10, 0.06, 0.05, { tone: 0.5 }); b(0, 1.44, 0.62, 0.22, 0.06, 0.24, { tiltX: 0.25 });
    /* Spots of the fur, hammered in. */
    for (var i = 0; i < 10; i++) b((i % 2 ? 1 : -1) * 0.51, 0.7 + (i % 5) * 0.17, -0.4 + (i * 0.37) % 0.6, 0.02, 0.06, 0.06, { tone: 0.35, plain: true });
    kit.of("basalt").pole([F(0.3 * s, y + 0.3 * s, -0.6 * s), F(0.9 * s, y + 0.25 * s, -0.5 * s), F(1.0 * s, y + 0.3 * s, 0.1 * s)], [0.10 * s, 0.09 * s, 0.06 * s], 7, SLATE);
  }

  /* ---------- Underground ---------- */
  /** From a point towards a direction to the wall, in the frame of the cave. */
  function wallAt(field, x, y, z, dx, dz) {
    for (var i = 0; i < 400 && field.wallLocal(x, y, z) < 0; i++) { x += dx * 0.05; z += dz * 0.05; }
    return { x: x, z: z };
  }
  function ceiling(field, x, z) {
    var y = field.floorLocal(x, z) + 1;
    while (field.wallLocal(x, y, z) < 0 && y < 9) y += 0.1;
    return y;
  }
  function furnish(kit, f, field) {
    var r = kit.r, i, k, y, z, side, a;
    kit.stone = "basalt";
    /* Pillar of drums up to the ceiling; broken ones end early. */
    function pillar(x, z, half, broken) {
      var low = f(x, z) - 0.1, top = broken || ceiling(field, x, z) + 0.3, n = Math.max(2, Math.round((top - low) / 0.85)), high = (top - low) / n;
      kit.block(x, low + 0.18, z, half * 1.35, 0.22, half * 1.35, 0, 0.05, { wild: 0.05 });
      for (var q = 0; q < n; q++) kit.block(x + (r() - 0.5) * 0.04, low + (q + 0.5) * high, z, half * (1 + (q % 3 === 1 ? 0.06 : 0)), high / 2 - 0.004, half, (r() - 0.5) * 0.05, 0.08, { wild: 0.05 });
      if (!broken) kit.block(x, top - 0.45, z, half * 1.45, 0.25, half * 1.45, 0, 0.06, { wild: 0.05 });
      for (q = 0; q < 4; q++) kit.relief(x + [0, 1, 0, -1][q] * (half + 0.05), low + 1.75, z + [1, 0, -1, 0][q] * (half + 0.05), half * 1.7, 1.5, q * Math.PI / 2, 1);
      field.obstacles.push([x, z, half * 1.2]);
    }
    /* Arch of three stones across a passage. */
    function arch(x, z, half, h, rot) {
      var F = frame(x, z, rot || 0), low = f(x, z), p;
      [-1, 1].forEach(function (d) { for (var q = 0; q < 4; q++) { p = F(d * (half + 0.05), 0, 0); kit.block(p[0], low + (q + 0.5) * h / 4, p[2], 0.26, h / 8 - 0.004, 0.30, rot || 0, 0.05, { wild: 0.07 }); } });
      p = F(0, 0, 0); kit.block(p[0], low + h + 0.18, p[2], half + 0.45, 0.22, 0.32, rot || 0, 0.06, { wild: 0.05 });
      p = F(0, 0, 0.33); kit.relief(p[0], low + h + 0.18, p[2], half * 1.4, 0.36, rot || 0, 2);
    }
    /* Stairs down into the mountain. */
    for (z = -10.6; z > -25.6; z -= 0.46) for (k = -1; k <= 1; k++) if (r() > 0.03) kit.block(k * 1.16 + (r() - 0.5) * 0.03, f(0, z) - 0.10, z, 0.57, 0.15, 0.25, 0, 0.03, { wild: 0.06, tone: 0.95 });
    [-3.2, -9.6, -16, -22.4, -28.8].forEach(function (at) { arch(0, at, 1.66, 2.62); });
    [-6.4, -12.8, -19.2, -25.6].forEach(function (at, n) { for (side = -1; side <= 1; side += 2) { var w = wallAt(field, 0, f(0, at) + 1.5, at, side, 0); kit.block(w.x + side * 0.15, f(0, at) + 1.5, at, 0.22, 0.85, 1.25, 0, 0.05, { wild: 0.04 }); kit.relief(w.x - side * 0.09, f(0, at) + 1.5, at, 2.2, 1.45, -side * Math.PI / 2, n % 2 ? 2 : 1); } });

    /* Hall of the three fires. */
    for (i = -7; i <= 7; i++) for (k = -7; k <= 7; k++) {
      var fx = i * 1.16, fz = -44 + k * 1.16;
      if (Math.hypot(i, k) < 7.4 && r() > 0.07 && field.wallLocal(fx, f(fx, fz) + 0.5, fz) < 0) kit.block(fx, f(fx, fz) - 0.05, fz, 0.57, 0.09, 0.57, 0, 0.03, { wild: 0.05, tone: 0.8 + ((i + k) & 1) * 0.16 });
    }
    pillar(-3.7, -38.2, 0.5); pillar(3.7, -38.2, 0.5); pillar(-4.3, -49.6, 0.55); pillar(4.3, -49.6, 0.55); pillar(-7.6, -46.8, 0.45, f(-7.6, -46.8) + 1.7); pillar(7.7, -46.6, 0.45, f(7.7, -46.6) + 2.4);
    Plan.BOWLS.forEach(function (b) { bowl(kit, b.x, f(b.x, b.z), b.z, 1.15, 0.92); field.obstacles.push([b.x, b.z, 0.62]); });
    snake(kit, frame(-7.4, -39.7, 2.3), f(-7.4, -39.7), 1.0); bird(kit, frame(7.4, -39.7, -2.3), f(7.4, -39.7), 1.05); jaguar(kit, frame(0, -45.6, 0), f(0, -45.6), 1.05);
    field.obstacles.push([-7.4, -39.7, 0.8], [7.4, -39.7, 0.8], [0, -45.7, 0.95]);
    arch(0, -58.6, 1.62, 2.55); arch(-10.2, -46, 1.45, 2.4, -1.35); arch(10.2, -45.6, 1.45, 2.4, 1.42);

    /* Archive: hundreds of knotted cords on poles, seats, a mirror stand. */
    [[-21.3, -47.9, 0.5], [-24.6, -47.4, 0.05], [-27.0, -49.8, -0.95]].forEach(function (p) {
      var F = frame(p[0], p[1], p[2]), low = f(p[0], p[1]), wood = kit.of("wood"), q, c;
      [-1, 1].forEach(function (d) { wood.pole([F(d * 1.05, low - 0.1, 0), F(d * 1.02, low + 2.0, 0)], 0.055, 7, [0.40, 0.33, 0.27]); });
      wood.pole([F(-1.2, low + 1.92, 0), F(1.2, low + 1.90, 0)], 0.045, 7, [0.5, 0.42, 0.34]);
      for (q = 0; q < 26; q++) {
        var at = -0.95 + q * 0.076, len = 0.5 + r() * 0.95, t = CORDS[Math.floor(r() * 4)];
        kit.of("clay").pole([F(at, low + 1.9, 0.05), F(at + 0.01, low + 1.9 - len * 0.5, 0.07), F(at + (r() - 0.5) * 0.06, low + 1.9 - len, 0.05)], 0.009, 4, t);
        for (c = 1; c < 4; c++) { var n = F(at + 0.005, 0, 0.065); kit.block(n[0], low + 1.9 - len * c / 4, n[2], 0.017, 0.014, 0.017, 0, 0.004, { mat: "clay2", plain: true, tone: 0.35 }); }
      }
      field.obstacles.push([F(-0.6, 0, 0)[0], F(-0.6, 0, 0)[2], 0.35], [F(0.6, 0, 0)[0], F(0.6, 0, 0)[2], 0.35]);
    });
    y = f(-24.6, -52.6); kit.block(-24.6, y + 0.36, -52.8, 1.05, 0.36, 0.5, 0, 0.06); kit.relief(-24.6, y + 0.36, -52.28, 1.8, 0.6, 0, 2); field.obstacles.push([-25.1, -52.8, 0.6], [-24.1, -52.8, 0.6]);
    [[-21.6, -51.8], [-21.0, -51.0], [-22.2, -53.0]].forEach(function (p, n) { kit.pot(p[0], f(p[0], p[1]) - 0.02, p[1], 1.0 + 0.3 * n, n % 2 ? CLAY : CLAY2, { broken: n === 1 }); });

    /* Warm spring: a rim of stones, benches, gifts. */
    for (i = 0; i < 20; i++) { a = i / 20 * 6.283; var sx = 26.4 + Math.cos(a) * 2.75, sz = -43 + Math.sin(a) * 2.75; if (i % 7 !== 3) kit.block(sx, f(sx, sz) + 0.10, sz, 0.24, 0.16, 0.40, -a, 0.06, { wild: 0.12 }); }
    [[25.2, -47.0, 0.2], [30.2, -41.4, 1.75]].forEach(function (p) { kit.block(p[0], f(p[0], p[1]) + 0.2, p[1], 1.1, 0.22, 0.34, p[2], 0.06, { wild: 0.05 }); });
    [[23.4, -39.6], [22.8, -40.4], [29.3, -46.4]].forEach(function (p, n) { kit.pot(p[0], f(p[0], p[1]) - 0.02, p[1], 0.9 + 0.2 * n, n % 2 ? CLAY : CLAY2, { tilt: n === 1 ? 1.4 : 0 }); });
    for (i = 0; i < 6; i++) { a = i * 1.1; kit.pot(26.4 + Math.cos(a) * 2.7, f(26.4 + Math.cos(a) * 2.7, -43 + Math.sin(a) * 2.7) + 0.27, -43 + Math.sin(a) * 2.7, 0.3, CLAY2); }

    /* Hall of lava: rims, the way between the lakes, pillars and the altar. */
    arch(0, -66, 1.64, 2.55); arch(0, -72.4, 1.75, 2.7);
    Plan.PLAN.lava.forEach(function (l) {
      for (i = 0; i < 34; i++) { a = i / 34 * 6.283; var x = l[1] + Math.cos(a) * (l[3] + 0.12), zz = l[0] + Math.sin(a) * (l[3] + 0.12); kit.block(x, f(x, zz) + 0.12, zz, 0.30, 0.30, 0.40, -a, 0.08, { wild: 0.16, tone: 0.8 }); }
      field.obstacles.push([l[1], l[0], l[3] + 0.35]);
    });
    for (z = -78; z > -95; z -= 1.12) for (k = -1; k <= 1; k++) if (r() > 0.05) kit.block(k * 1.16, f(k * 1.16, z) - 0.05, z, 0.56, 0.10, 0.54, 0, 0.03, { wild: 0.06, tone: 0.85 });
    pillar(-3.5, -79.4, 0.55); pillar(3.5, -79.4, 0.55); pillar(-4.4, -93.0, 0.6); pillar(4.4, -93.0, 0.6);
    y = f(0, -91.4);
    kit.block(0, y + 0.12, -91.6, 1.35, 0.16, 1.05, 0, 0.05); kit.block(0, y + 0.62, -91.6, 0.72, 0.42, 0.50, 0, 0.08, { lean: -0.12 }); kit.block(0, y + 1.10, -91.6, 0.98, 0.10, 0.68, 0, 0.05);
    kit.relief(0, y + 0.62, -91.02, 1.2, 0.7, 0, 2); [-1, 1].forEach(function (d) { kit.pot(d * 0.78, y + 1.2, -91.9, 0.42, GOLD, { mat: "gold", bands: false }); });
    field.obstacles.push([0, -91.6, 1.1]);
    arch(0, -99.2, 1.5, 2.4);

    /* Treasury behind the altar. */
    for (i = 0; i < 60; i++) { a = r() * 6.28; var d = 1.6 + r() * 1.9, gx = Math.cos(a) * d, gz = -109.4 + Math.sin(a) * d; if (gz < -107 || Math.abs(gx) > 1.6) kit.pot(gx, f(gx, gz) + 0.02, gz, 0.07 + r() * 0.12, GOLD, { mat: "gold", bands: false, tilt: r() * 1.5 }); }
    [[-2.9, -108.2], [2.8, -110.4], [-1.9, -111.6], [2.6, -107.4]].forEach(function (p, n) { kit.pot(p[0], f(p[0], p[1]) - 0.02, p[1], 1.1 + 0.2 * (n % 2), n % 2 ? CLAY : GOLD, { mat: n % 2 ? "clay" : "gold", bands: !!(n % 2) }); field.obstacles.push([p[0], p[1], 0.3]); });
    [-1, 1].forEach(function (e) { jaguar(kit, frame(e * 2.4, -105.6, -e * 0.7), f(e * 2.4, -105.6), 0.62); field.obstacles.push([e * 2.4, -105.6, 0.55]); });
    y = f(0, -111.6); kit.block(0, y + 1.25, -112.4, 1.15, 1.35, 0.22, 0, 0.06); kit.relief(0, y + 1.35, -112.16, 1.9, 1.9, 0, 2);

    /* Stones that came down, everywhere a few. */
    [[0, -18, 1.4, 10], [0, -44, 8, 26], [-24, -50, 3.4, 12], [25, -43, 4.4, 12], [0, -64, 1.5, 10], [0, -86, 9, 26], [0, -109, 3.2, 8]].forEach(function (p) {
      for (i = 0; i < p[3]; i++) { var q = r() * 6.28, e = Math.sqrt(r()) * p[2], s = 0.05 + r() * r() * 0.24, x = p[0] + Math.cos(q) * e, zz = p[1] + Math.sin(q) * e; if (field.wallLocal(x, f(x, zz) + 0.4, zz) < 0) kit.block(x, f(x, zz) + s * 0.4, zz, s, s * 0.7, s * 0.85, r() * 3, s * 0.3, { mat: "rock", wild: 0.7, tone: 0.7 }); }
    });
  }

  /* ---------- The court ---------- */
  /** The face in the mountain: rows of hewn stone leaning back, the mouth is the way in. */
  function face(site) {
    var kit = site.kit, r = kit.r, row, i, y;
    function front(h) { return 2.3 - h * 0.13; }
    for (row = 0; row < 15; row++) {
      y = (row + 0.5) * 0.9;
      var w = y < 9 ? 9.4 : 9.4 - (y - 9) * 1.0, gap = y < 3.4 ? 2.75 : y < 4.4 ? 2.3 : 0, deep = 1.2 + y * 0.27;
      (gap ? [[-w, -gap], [gap, w]] : [[-w, w]]).forEach(function (c) {
        for (var at = c[0]; at < c[1] - 0.01;) {
          var l = 1.0 + r() * 0.8;
          if (c[1] - at - l < 0.5) l = c[1] - at;
          if (row < 13 || r() < 0.72) kit.block(at + l / 2, y, front(y) - deep, l / 2 - 0.006, 0.446, deep * (0.98 + r() * 0.03), 0, 0.06, { wild: 0.04, tone: 0.92 });
          at += l;
        }
      });
    }
    [-1, 1].forEach(function (d) { site.solid(d * 6.1, 0.1, 3.35, 2.1, 0, -1.5, 13); });
    site.solid(0, 0.1, 2.75, 2.1, 0, 4.4, 13);
    function b(x, y, out, hx, hy, hz, o) { kit.block(x, y, front(y) + out, hx, hy, hz, 0, 0.10, Object.assign({ wild: 0.05 }, o)); }
    /* Lips, teeth, chin. */
    b(0, 4.78, 0.55, 3.5, 0.42, 0.85, { tone: 0.8 }); b(0, 5.35, 0.12, 2.6, 0.22, 0.42, { tone: 0.95 });
    for (i = -2; i <= 2; i++) kit.block(i * 0.80, 4.02, 2.75, 0.33, 0.38, 0.22, 0, 0.08, { mat: "clay2", tone: 0.22, lean: 0.12, wild: 0.08 });
    [-1, 1].forEach(function (d) {
      kit.of("clay").pole([[d * 2.2, 4.5, front(4) + 0.42], [d * 2.24, 3.7, front(4) + 0.50], [d * 2.1, 2.9, front(4) + 0.44]], [0.30, 0.22, 0.03], 8, [0.60, 0.55, 0.45]);
      for (i = 0; i < 4; i++) b(d * 3.2, 0.52 + i * 1.02, 0.16, 0.46, 0.50, 0.50, { tone: 0.82 });
      /* Nostrils, cheeks, eyes under heavy brows. */
      b(d * 0.86, 6.0, 0.30, 0.48, 0.42, 0.55); b(d * 5.6, 5.2, 0.12, 1.5, 0.75, 0.45, { tiltZ: d * 0.18 });
      kit.pot(d * 3.2, 7.95, front(8) + 0.02, 1.35, SLATE, { mat: "basalt", bands: false, tilt: Math.PI / 2, turn: 0, profile: [[0.62, 0.10], [0.66, 0.26], [0.80, 0.34], [0.96, 0.26], [1.02, 0]] });
      kit.pot(d * 3.2, 7.95, front(8) + 0.04, 1.35, EMBER, { mat: "ember", bands: false, tilt: Math.PI / 2, turn: 0, profile: [[0.001, 0.20], [0.30, 0.18], [0.52, 0.10], [0.64, 0]] });
      kit.pot(d * 3.2, 7.95, front(8) + 0.10, 1.35, [0.03, 0.03, 0.03], { bands: false, tilt: Math.PI / 2, turn: 0, profile: [[0.001, 0.22], [0.12, 0.20], [0.20, 0.10]] });
      b(d * 3.0, 9.55, 0.30, 2.1, 0.36, 0.62, { tiltZ: d * 0.20, tone: 0.8 });
      /* Ear discs and hanging bands. */
      kit.pot(d * 8.1, 6.9, front(7) + 0.05, 1.25, [0.40, 0.22, 0.08], { bands: false, tilt: Math.PI / 2, turn: 0, profile: [[0.001, 0.32], [0.25, 0.30], [0.30, 0.18], [0.62, 0.18], [0.70, 0.34], [0.92, 0.28], [0.98, 0]] });
      for (i = 0; i < 4; i++) b(d * 8.1, 4.9 - i * 1.0, 0.12, 0.62 - i * 0.04, 0.46, 0.30, { tone: i % 2 ? 0.8 : 1.1 });
      kit.relief(d * 5.6, 2.4, front(2.4) + 0.05, 3.2, 3.2, 0, 2);
    });
    b(0, 7.0, 0.35, 0.56, 1.35, 0.72, { lean: 0.25 }); b(0, 6.0, 0.62, 0.62, 0.46, 0.62);
    /* Band over the brow and a crown of feathers. */
    b(0, 10.7, 0.18, 7.0, 0.36, 0.5, { tone: 0.85 }); for (i = -4; i <= 4; i++) kit.relief(i * 1.42, 10.7, front(10.7) + 0.71, 1.2, 0.58, 0, 1);
    for (i = -7; i <= 7; i++) { var t = i * 0.115, l = 2.5 - Math.abs(i) * 0.12; if (i === 5 || i === -2) l *= 0.5; b(i * 0.86 + Math.sin(t) * l * 0.4, 11.2 + l * 0.8, -0.1, 0.36, l, 0.24, { tiltZ: -t, tone: i % 2 ? 1.35 : 0.75, lean: 0.15 }); }
    for (i = 0; i < 9; i++) kit.vine(-7 + i * 1.8 + r(), 9.8 + r() * 3, front(10) + 0.75, 1 + r() * 3.2, 0);
  }

  function court(site) {
    var kit = site.kit, r = kit.r, Old = InselAdventure.SiteModels.tools, /** @type {any} */ spots = site.spots = {}, i, k, x, z, g, p;
    kit.stone = "basalt";
    function wall(x0, z0, x1, z1, o) { Old.wall(site, x0, z0, x1, z1, Object.assign({ course: 0.5, length: 1.05, thick: 0.8, wild: 0.06 }, o)); }
    face(site);

    /* The way from the gate to the mouth, worn and full of gaps. */
    for (z = 4; z < 90; z += 1.15) for (k = -2; k <= 2; k++) if (r() < (z < 20 ? 0.95 : 0.74) && Math.hypot(k, z - 36) > 4.6) { x = k * 1.12 + (r() - 0.5) * 0.06; kit.block(x, site.ground(x, z) - 0.03, z, 0.55, 0.09, 0.56, (r() - 0.5) * 0.06, 0.03, { wild: 0.09, tone: 0.95 }); }

    /* Gate: one tower stands, the other lost its head, the lintel lies before it. */
    [[-6.2, 7.4, 0], [6.2, 3.7, 1]].forEach(function (t) {
      g = site.ground(t[0], 84);
      for (i = 0; i < t[1] / 0.92; i++) { var hx = 2.5 - i * 0.09, hz = 1.7 - i * 0.06; [-1, 0, 1].forEach(function (n) { if (i * 0.92 > t[1] - 1.8 && r() < 0.35 * (1 + t[2])) return; kit.block(t[0] + n * hx * 0.667, g + (i + 0.5) * 0.92 - 0.2, 84, hx / 3 - 0.006, 0.456, hz, 0, 0.06, { wild: 0.06 }); }); }
      site.solid(t[0], 84, 2.4, 1.6, 0, g - 1, g + t[1] - 0.4);
      [-1, 1].forEach(function (d) { kit.relief(t[0], g + 1.7, 84 + d * 1.74, 3.0, 2.2, d > 0 ? 0 : Math.PI, 2); });
      wall(t[0] + (t[2] ? 2.6 : -2.6), 84, t[0] + (t[2] ? 23 : -23), 84, { y: g - 0.3, h: 2.9, ruin: 0.8, thick: 1.0 });
    });
    g = site.ground(-6.2, 84); kit.block(-6.2, g + 7.6, 84, 2.7, 0.32, 1.9, 0, 0.08, { tone: 0.85 });
    g = site.ground(1.6, 88.4); kit.block(1.9, g + 0.36, 88.0, 2.9, 0.42, 0.52, 0.35, 0.07, { tiltZ: 0.06 }); site.solid(1.9, 88.0, 2.9, 0.5, 0.35, g - 0.5, g + 0.75);
    Old.rubble(site, 7.5, 80, 4.5, 26, 0.5);

    /* Pillars with fire bowls along the way; some have fallen. */
    [76, 67, 58, 49].forEach(function (at, n) {
      [-1, 1].forEach(function (d) {
        var down = (n + (d > 0 ? 1 : 0)) % 4 === 1; x = d * 4.9; g = site.ground(x, at);
        if (down) {
          kit.block(x, g + 0.35, at, 0.5, 0.5, 0.5, 0.1, 0.07, { wild: 0.1 }); for (i = 0; i < 3; i++) kit.block(x + d * (1.1 + i * 0.95), g + 0.36, at + 0.3 * i, 0.42, 0.44, 0.42, 0.3, 0.08, { wild: 0.08, tiltZ: 1.5 });
          site.solid(x, at, 0.5, 0.5, 0, g - 0.5, g + 0.85); site.solid(x + d * 2, at + 0.3, 1.5, 0.45, -d * 0.3, g - 0.5, g + 0.8);
        } else {
          for (i = 0; i < 3; i++) kit.block(x, g + 0.35 + i * 0.86, at, 0.46 - i * 0.03, 0.43, 0.46 - i * 0.03, 0, 0.06, { wild: 0.04 });
          kit.relief(x - d * 0.47, g + 1.2, at, 0.8, 1.6, -d * Math.PI / 2, 1); bowl(kit, x, g + 2.45, at, 0.35, 0.85); site.solid(x, at, 0.48, 0.48, 0, g - 0.5, g + 3.1);
        }
      });
    });

    /* Great fire place in the middle of the court. */
    g = site.ground(0, 36);
    for (i = 0; i < 22; i++) { var a = i / 22 * 6.283; kit.block(Math.cos(a) * 3.6, g + 0.16, 36 + Math.sin(a) * 3.6, 0.42, 0.24, 0.52, -a, 0.06, { wild: 0.07 }); }
    for (i = 0; i < 16; i++) { a = i / 16 * 6.283; kit.block(Math.cos(a) * 2.0, g + 0.32, 36 + Math.sin(a) * 2.0, 0.34, 0.42, 0.40, -a, 0.06, { wild: 0.07, tone: 0.8 }); }
    kit.block(0, g + 0.42, 36, 1.55, 0.06, 1.55, 0.4, 0.02, { mat: "clay2", tone: 0.05 }); for (i = 0; i < 26; i++) kit.block((r() - 0.5) * 2.4, g + 0.5, 36 + (r() - 0.5) * 2.4, 0.14, 0.07, 0.10, r() * 3, 0.03, { mat: "clay2", tone: 0.07, wild: 0.6 });
    site.solid(0, 36, 2.1, 2.1, 0.4, g - 0.5, g + 0.74);
    [[-6.6, 30, 0.25], [6.6, 30, -0.25], [-6.8, 41, 0.1], [6.9, 42, -0.2]].forEach(function (s, n) { Old.stele(site, s[0], s[1], 2.8 - (n === 2 ? 0.8 : 0), s[2], n === 3 ? 0.2 : 0); });

    /* West: the shrine of the three beasts still stands on its terrace. */
    g = site.ground(-21, 52); var T = g + 2.3;
    [[8.2, 0], [6.9, 1.15]].forEach(function (t, n) {
      var h = t[0], low = g + t[1];
      site.solid(-21, 52, h, h, 0, low - (n ? 0 : 1.6), low + 1.15);
      for (k = 0; k < 4; k++) { var c = [1, 0, -1, 0][k], s = [0, 1, 0, -1][k]; for (var m = -h; m < h - 0.01;) { var l = Math.min(h - m, 1.0 + r() * 0.7); if (h - m - l < 0.4) l = h - m; for (i = n ? 0 : -1; i < 2; i++) kit.block(-21 + (m + l / 2) * c + (h - 0.45) * s, low + (i + 0.5) * 0.575, 52 - (m + l / 2) * s + (h - 0.45) * c, l / 2 - 0.006, 0.284, 0.46, k * Math.PI / 2, 0.05, { wild: 0.05 }); m += l; } }
      Old.flags(site, -21 - h + 0.7, 52 - h + 0.7, -21 + h - 0.7, 52 + h - 0.7, low + 1.16, 0.16, 1.4);
    });
    for (i = 0; i < 10; i++) for (k = -1; k <= 1; k++) kit.block(-12.6 + (i + 0.5) * 0.42, T - (i + 0.5) * 0.23 - 0.10, 52 + k * 1.3, 0.24, 0.17, 0.64, 0, 0.03, { wild: 0.05 });
    kit.block(-13.6, T - 0.08, 52, 1.0, 0.08, 1.95, 0, 0.03); site.solid(-10.5, 52, 1.95, 2.1, Math.PI / 2, g - 1.5, T, g - 0.05); site.solid(-13.6, 52, 1.05, 1.95, 0, g - 1, T);
    var w = { y: T, h: 3.3 };
    wall(-26, 47.4, -16, 47.4, w); wall(-26, 56.6, -16, 56.6, w); wall(-26, 47.8, -26, 56.2, w);
    wall(-16, 47.8, -16, 56.2, Object.assign({ gaps: [{ at: 4.2, half: 0.95, h: 2.35 }, { at: 1.5, half: 0.4, h: 2.0 }, { at: 6.9, half: 0.4, h: 2.0 }] }, w));
    Old.flags(site, -26.7, 46.7, -15.3, 57.3, T + 3.72, 0.42, 1.4, { keep: function (x, z) { return !(x < -23.6 && z > 54.4); } });
    site.solid(-19.4, 52, 4.1, 5.3, 0, T + 3.3, T + 3.74); site.solid(-25.1, 50.5, 1.6, 3.8, 0, T + 3.3, T + 3.74);
    for (i = 0; i < 7; i++) if (i !== 3) kit.relief(-15.27, T + 2.9, 47.4 + i * 1.53, 1.3, 0.7, Math.PI / 2, 1);
    [-1, 1].forEach(function (d) { for (i = 0; i < 6; i++) kit.block(-15.4, T + 4.1 + (i % 2) * 0.12, 52 + d * (0.7 + i * 0.86), 0.24, 0.38, 0.32, 0, 0.05, { tone: i % 2 ? 1.3 : 0.75 }); kit.vine(-15.25, T + 3.6, 52 + d * 3.2, 1.8, Math.PI / 2); });
    /* Inside: the three beasts in a row and the picture above them. */
    [[-1, snake], [0, bird], [1, jaguar]].forEach(function (/** @type {any} */ b) { b[1](kit, frame(-24.6, 52 - b[0] * 2.5, Math.PI / 2), T, 0.62); });
    kit.block(-25.45, T + 2.05, 52, 0.12, 0.62, 3.1, 0, 0.04, { tone: 1.2 }); for (i = -1; i <= 1; i++) kit.relief(-25.31, T + 2.05, 52 - i * 2.0, 1.7, 1.05, Math.PI / 2, 1);
    site.solid(-24.7, 52, 0.75, 3.4, 0, T, T + 1.1);
    spots.tablet = [-23.2, T + 0.9, 52]; [[-17.2, 48.6], [-17.0, 55.6], [-18.0, 55.8]].forEach(function (q, n) { kit.pot(q[0], T, q[1], 0.9 + n * 0.2, n % 2 ? CLAY : CLAY2, { broken: n === 1 }); });
    spots.jar = [-18.4, T, 48.5];

    /* East: hall of pillars, half of its roof is down. */
    g = site.ground(20, 52); var H = g + 0.5;
    site.solid(20, 52, 7.2, 11.2, 0, g - 1.5, H); Old.flags(site, 12.8, 40.8, 27.2, 63.2, H, 0.5, 1.5);
    for (i = 0; i < 5; i++) for (k = -1; k <= 1; k++) {
      x = 20 + k * 5.4; z = 43 + i * 4.5; var tall = i < 2 ? 4.2 : [4.2, 1.6, 3.0, 0.9, 2.3, 4.2, 1.2, 0.7, 2.0][(i - 2) * 3 + k + 1];
      for (var q = 0; q < tall / 0.7; q++) kit.block(x + (r() - 0.5) * 0.05, H + (q + 0.5) * 0.7, z, 0.42, 0.346, 0.42, r() * 0.08, 0.09, { wild: 0.05 });
      site.solid(x, z, 0.44, 0.44, 0, H - 0.3, H + tall); kit.block(x, H + 0.08, z, 0.6, 0.12, 0.6, 0, 0.04);
      if (tall > 4) kit.block(x, H + 4.34, z, 0.62, 0.17, 0.62, 0, 0.05);
      else if (i > 2) for (q = 0; q < 2; q++) kit.block(x + 1.1 + q * 0.8, H + 0.36, z + (r() - 0.5), 0.40, 0.34, 0.40, r(), 0.09, { wild: 0.07, tiltZ: 1.4 });
    }
    for (k = -1; k <= 1; k++) kit.block(20 + k * 5.4, H + 4.72, 45.1, 0.45, 0.24, 3.4, 0, 0.06);
    Old.flags(site, 13.6, 41.6, 26.4, 48.6, H + 5.26, 0.3, 1.6, { keep: function (x, z) { return !(z > 46.8 && x > 21); } }); site.solid(20, 45, 6.4, 3.4, 0, H + 4.9, H + 5.26);
    for (i = 0; i < 6; i++) kit.block(15 + i * 2.1 + r(), H + 0.35 + r() * 0.3, 51.5 + r() * 9, 0.8, 0.14, 0.75, r() * 3, 0.05, { wild: 0.08, tiltX: 0.3 * (r() - 0.5), tiltZ: 0.5 * (r() - 0.5) });
    kit.block(20, H + 0.45, 42.2, 1.5, 0.45, 0.5, 0, 0.06); kit.relief(20, H + 0.45, 42.72, 2.6, 0.7, 0, 2); site.solid(20, 42.2, 1.5, 0.5, 0, H, H + 0.9); spots.mirror = [20.2, H + 0.92, 42.3];

    /* East, near the face: the house of the priests, two rooms. */
    g = site.ground(20, 23); w = { y: g - 0.2, h: 3.0, ruin: 0.35, thick: 0.7 };
    wall(14, 18, 27, 18, Object.assign({}, w, { ruin: 0.2 })); wall(27, 18.4, 27, 28, Object.assign({}, w, { ruin: 0.6 })); wall(14, 28, 27, 28, Object.assign({}, w, { ruin: 0.75, gaps: [{ at: 9.5, half: 0.7, h: 2.1 }] }));
    wall(14, 18.4, 14, 27.6, Object.assign({ gaps: [{ at: 4.6, half: 0.75, h: 2.15 }] }, w)); wall(20.5, 18.4, 20.5, 27.6, Object.assign({ gaps: [{ at: 6.6, half: 0.7, h: 2.1 }] }, w, { ruin: 0.5 }));
    kit.block(16.0, g + 0.22, 19.6, 1.3, 0.22, 0.8, 0, 0.06); site.solid(16.0, 19.6, 1.3, 0.8, 0, g - 0.3, g + 0.44); kit.hearth(17.4, g, 24.4, 0.5);
    [[25.6, 19.4], [25.9, 20.4], [24.8, 19.3], [25.4, 26.6]].forEach(function (q, n) { kit.pot(q[0], site.ground(q[0], q[1]) - 0.03, q[1], 1.0 + 0.15 * n, n % 2 ? CLAY : CLAY2, { broken: n === 2 }); });
    spots.sandals = [16.2, g + 0.46, 19.6]; spots.store = [23.0, site.ground(23, 19.6), 19.6]; Old.growth(site, 24, 24, 2.6, 5, 0.8);

    /* West, near the face: the watch tower, broken off. */
    g = site.ground(-21, 24);
    [[3.9, 0, 3.6], [3.2, 3.6, 3.2]].forEach(function (t) {
      wall(-21 - t[0], 24 - t[0], -21 + t[0], 24 - t[0], { y: g + t[1] - (t[1] ? 0 : 0.3), h: t[2] + (t[1] ? 0 : 0.3), ruin: t[1] ? 0.35 : 0, thick: 1.0 }); wall(-21 - t[0], 24 + t[0], -21 + t[0], 24 + t[0], { y: g + t[1] - (t[1] ? 0 : 0.3), h: t[2] + (t[1] ? 0 : 0.3), ruin: t[1] ? 0.85 : 0.1, thick: 1.0, gaps: t[1] ? [] : [{ at: 3.9, half: 0.85, h: 2.3 }] });
      [-1, 1].forEach(function (d) { wall(-21 + d * t[0], 24.5 - t[0], -21 + d * t[0], 23.5 + t[0], { y: g + t[1] - (t[1] ? 0 : 0.3), h: t[2] + (t[1] ? 0 : 0.3), ruin: t[1] ? 0.6 : 0, thick: 1.0 }); });
    });
    kit.block(-21, g + 7.3, 21.2, 3.5, 0.2, 0.7, 0, 0.05); spots.climb = [-21.4, site.ground(-21.4, 22.4), 22.4];
    Old.rubble(site, -20, 29.5, 3.6, 24, 0.5); Old.rubble(site, -15.6, 24, 2.4, 10, 0.4);

    /* Broken wall around the court, green in every corner. */
    wall(-29.5, 82, -29.5, 14, { y: site.ground(-29.5, 48) - 0.5, h: 2.4, ruin: 0.9, thick: 0.9 }); wall(29.5, 82, 29.5, 14, { y: site.ground(29.5, 48) - 0.5, h: 2.2, ruin: 0.95, thick: 0.9 });
    [[-21, 62, 6, 8], [21, 66, 6, 8], [-27, 38, 3, 5], [27, 36, 3, 5], [-11, 20, 4, 5], [11, 16, 3, 4], [0, 78, 8, 5]].forEach(function (p) { Old.growth(site, p[0], p[1], p[2], p[3], 0.9); });
    [[-12, 60, 3, 10], [11, 70, 4, 12], [-8, 14, 3, 12], [9, 12, 2.6, 12]].forEach(function (p) { Old.rubble(site, p[0], p[1], p[2], p[3], 0.42); });
    /* The sun's folk marked where the way goes on. */
    p = site.ground(-3.6, 12); [-1, 1].forEach(function (d) { snake(kit, frame(d * 4.4, 9.5, 0), site.ground(d * 4.4, 9.5), 1.25); site.solid(d * 4.4, 9.6, 1.0, 1.1, 0, p - 0.5, p + 2.6); });
  }

  /** The obsidian heart: a glowing core between black splinters. */
  function heart(kit) {
    kit.pot(0, 0.02, 0, 1, EMBER, { mat: "ember", bands: false, profile: [[0.001, 0], [0.07, 0.03], [0.10, 0.10], [0.08, 0.18], [0.03, 0.23], [0.001, 0.24]] });
    for (var i = 0; i < 9; i++) { var a = i * 0.7, d = 0.085 + (i % 2) * 0.012, x = Math.cos(a) * d, z = Math.sin(a) * d; kit.of("clay").pole([[x * 0.8, 0.0, z * 0.8], [x * 1.25, 0.10, z * 1.25], [x * 0.7, 0.20 + (i % 3) * 0.03, z * 0.7]], [0.012, 0.034, 0.003], 4, [0.03, 0.03, 0.035]); }
  }

  InselAdventure.TempleModels = { furnish: furnish, court: court, heart: heart, wallAt: wallAt };
  InselAdventure.SiteModels.firesite = court;
})(typeof window !== "undefined" ? window : globalThis);
