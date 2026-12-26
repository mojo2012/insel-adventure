/**
 * Insel Adventure - the places on the island: caves, mine, finds.
 *
 * Builds what stands at the sites TerrainPlaces has chosen, answers questions
 * about walking in there, tells the ground shader where to leave the doors
 * open and shows the finds that have not been taken yet.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp;
  var Parts = InselAdventure.PlaceParts;
  /* The drawn rock is coarser than the cave's formula: a camera closer than this looks through it. */
  var CLEAR = 0.32;
  var CaveField = InselAdventure.Interiors.CaveField, SolidBoxes = InselAdventure.Interiors.SolidBoxes, RelicLog = InselAdventure.RelicLog;

  var CAVES = ["", "crack", "tomb", "pool"];   // plan by index of the hidden caves
  var PAINTINGS = { cliffCave2: ["voyage", [0, 2.3, -17.4], 0, 6.4, 3.2], cliffCave1: ["hands", [3.6, 1.7, -8.4], -Math.PI / 2, 4.2, 2.1], cave1: ["mountain", [-4.4, 1.0, -14], Math.PI / 2, 4.6, 2.3], cliffCave3: ["hunt", [3.6, 1.6, -7.6], -Math.PI / 2, 3.6, 1.8] };
  var CLAY = [0.36, 0.17, 0.09], CLAY2 = [0.42, 0.27, 0.15], GOLD = [0.95, 0.66, 0.22], WOOD = [0.62, 0.52, 0.42], DARK = [0.40, 0.33, 0.27];

  /* ---------- Furnishing; floor(x, z) is the ground in the cave's frame ---------- */
  function sleepingPlace(kit, floor, x, z, rot) {
    var c = Math.cos(rot), s = Math.sin(rot), y = floor(x, z), i;
    for (i = 0; i < 6; i++) { var d = (i - 2.5) * 0.36; kit.block(x + s * d, y + 0.12, z + c * d, 0.50, 0.16, 0.18, rot, 0.05, { mat: "rock", wild: 0.25, tone: 0.8 }); }
    /* Mat of reeds, rolled out and half rotten. */
    for (i = 0; i < 9; i++) { var o = (i - 4) * 0.10, l = 0.95 - kit.r() * 0.25; kit.of("wood").beam([x + c * o - s * l, y + 0.31, z - s * o - c * l], [x + c * o + s * l, y + 0.31, z - s * o + c * l], 0.095, 0.025, [0.85, 0.72, 0.42], 0.1); }
  }
  function potCorner(kit, floor, x, z, count) {
    for (var i = 0; i < count; i++) {
      var a = i * 2.4 + kit.r(), d = 0.25 + 0.28 * Math.sqrt(i) * 1.3, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, fallen = i === 2;
      kit.pot(px, floor(px, pz) + (fallen ? 0.22 : -0.02), pz, 0.75 + kit.r() * 0.6, i % 2 ? CLAY : CLAY2, { tilt: fallen ? 1.45 : 0, broken: i % 3 === 1 });
    }
  }
  function shelf(kit, floor, x, z, rot) {
    var y = floor(x, z), c = Math.cos(rot), s = Math.sin(rot), wood = kit.of("wood");
    [-0.8, 0.8].forEach(function (d) { wood.beam([x + c * d, y - 0.05, z - s * d], [x + c * d, y + 1.35, z - s * d], 0.09, 0.09, DARK); });
    [0.45, 0.95, 1.3].forEach(function (h, i) { wood.beam([x - c * 0.95, y + h, z + s * 0.95], [x + c * 0.95, y + h + (i === 2 ? -0.16 : 0), z - s * 0.95], 0.30, 0.04, WOOD); });
    kit.pot(x + c * 0.4, y + 0.98, z - s * 0.4, 0.42, CLAY); kit.pot(x - c * 0.3, y + 0.48, z + s * 0.3, 0.5, CLAY2); kit.skull(x - c * 0.35, y + 0.97, z + s * 0.35, rot + 0.3, 0.09);
  }
  function rubble(kit, floor, x, z, radius, count, big) {
    for (var i = 0; i < count; i++) {
      var a = kit.r() * 6.28, d = Math.sqrt(kit.r()) * radius, s = (0.08 + kit.r() * kit.r() * 0.35) * (big || 1), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      kit.block(px, floor(px, pz) + s * 0.45, pz, s, s * 0.7, s * 0.85, kit.r() * 3, s * 0.3, { mat: "rock", wild: 0.7, tone: 0.9 });
    }
  }
  /** Stone set of a door with a lintel, a little out of true. */
  function doorway(kit, floor, half, height, z) {
    [-1, 1].forEach(function (side) {
      for (var i = 0; i < 4; i++) kit.block(side * (half + 0.12 - i * 0.05), floor(side * half, z) + (i + 0.5) * height / 4, z, 0.26, height / 8, 0.28, 0, 0.04, { wild: 0.10 });
    });
    kit.block(0, floor(0, z) + height + 0.17, z, half + 0.55, 0.19, 0.30, 0, 0.05, { wild: 0.06 });
  }

  var FURNISH = {
    small: function (kit, f) {
      sleepingPlace(kit, f, -1.9, -8.2, 0.2); kit.hearth(0.5, f(0.5, -6.6), -6.6, 0.42); potCorner(kit, f, 2.2, -8.9, 4); rubble(kit, f, 0, -7.5, 2.8, 14, 0.4);
    },
    store: function (kit, f) {
      potCorner(kit, f, 1.0, -7.6, 5); potCorner(kit, f, -2.0, -11.8, 6); shelf(kit, f, -2.6, -7.0, Math.PI / 2 + 0.1); rubble(kit, f, -1, -8, 2.4, 10, 0.4);
    },
    home: function (kit, f) {
      doorway(kit, f, 1.05, 2.1, -1.6);
      sleepingPlace(kit, f, -8.2, -13.2, 1.2); sleepingPlace(kit, f, -6.4, -14.5, 1.5); kit.hearth(-0.4, f(-0.4, -8.4), -8.4, 0.55);
      potCorner(kit, f, -2.5, -9.6, 5); shelf(kit, f, 0.4, -10.8, 0.05);
      [[1.0, -7.5], [0.4, -9.6], [-1.6, -7.2]].forEach(function (p) { kit.block(p[0], f(p[0], p[1]) + 0.16, p[1], 0.30, 0.20, 0.26, p[0], 0.08, { mat: "rock", wild: 0.3 }); });
      rubble(kit, f, 0, -8, 3.4, 12, 0.4);
    },
    hall: function (kit, f) {
      doorway(kit, f, 1.75, 2.8, -1.8);
      /* Meeting place: seats of stone around a great fire. */
      kit.hearth(0, f(0, -11.4), -11.4, 0.85);
      for (var i = 0; i < 9; i++) { var a = i / 9 * 6.283 + 0.35, x = Math.cos(a) * 2.7, z = -11.4 + Math.sin(a) * 2.7; if (z < -9.4 || Math.abs(x) > 1.4) kit.block(x, f(x, z) + 0.2, z, 0.52, 0.24, 0.30, Math.PI / 2 - a, 0.07, { wild: 0.16 }); }
      [-1, 1].forEach(function (side) {
        kit.block(side * 4.1, f(side * 4.1, -14.6) + 0.9, -14.6, 0.42, 1.0, 0.34, side * 0.5, 0.06, { wild: 0.08 });
        kit.relief(side * 4.1 - side * 0.17 * 1, f(side * 4.1, -14.6) + 1.0, -14.6 + 0.36, 0.7, 1.4, -side * 0.02, 1);
      });
      potCorner(kit, f, -3.8, -9.0, 5); sleepingPlace(kit, f, 1.6, -23.6, 0.4); potCorner(kit, f, 4.6, -21.4, 4); rubble(kit, f, 0, -12, 4.6, 16, 0.45);
    },
    crack: function (kit, f, field) {
      dripstones(kit, field, [0, -27.5], 5.4, 26);
      /* One who did not find the way out. */
      kit.skull(1.5, f(1.5, -30.0), -30.0, 0.4, 0.105); kit.bone([1.0, f(1, -30) + 0.05, -30.2], [0.5, f(0.5, -30) + 0.05, -30.6], 0.02); kit.bone([1.3, f(1.3, -30.6) + 0.05, -30.5], [0.8, f(0.8, -31) + 0.05, -31.0], 0.02);
      for (var i = 0; i < 6; i++) kit.bone([1.15 - i * 0.09, f(1, -30.3) + 0.05, -30.25 - i * 0.04], [1.35 - i * 0.09, f(1, -30.3) + 0.14, -30.5 - i * 0.04], 0.010);
      kit.of("wood").beam([0.1, f(0.1, -29.5) + 0.05, -29.4], [0.7, f(0.7, -29.1) + 0.05, -29.1], 0.05, 0.05, [0.2, 0.16, 0.13]);
      kit.block(-8.4, f(-8.4, -34.6) + 0.3, -34.6, 0.55, 0.42, 0.45, 0.3, 0.07, { wild: 0.1 });
      kit.relief(-8.26, f(-8.4, -34.6) + 0.32, -34.13, 0.72, 0.5, 0.3, 1);
      kit.pot(-9.6, f(-9.6, -34) - 0.02, -34.0, 1.0, CLAY); kit.pot(-7.0, f(-7, -35.4) - 0.02, -35.4, 0.8, CLAY2, { broken: true });
      [[2.4, -8.4], [2.2, -12.8], [-7.4, -30.6], [2.6, -24.2], [-9.0, -36.0]].forEach(function (p) { glow(kit, field, p[0], p[1]); });
    },
    tomb: function (kit, f, field) {
      doorway(kit, f, 1.0, 2.05, -18.2);
      /* Grave of a ruler: slab on carved blocks, gifts around it. */
      var y = f(0, -29.4), i;
      for (i = -1; i <= 1; i++) kit.block(i * 0.95, y + 0.36, -29.6, 0.47, 0.42, 0.72, 0, 0.05, { wild: 0.04 });
      kit.block(0, y + 0.88, -29.6, 1.65, 0.13, 0.92, 0.02, 0.05, { wild: 0.03 });
      for (i = -1; i <= 1; i++) kit.relief(i * 0.95, y + 0.38, -28.86, 0.8, 0.66, 0, 1);
      kit.skull(-0.95, y + 1.0, -29.7, 0.3, 0.115);
      [[-3.2, -27.4], [3.1, -28.2], [2.9, -26.0], [-3.0, -29.6]].forEach(function (p, k) { kit.pot(p[0], f(p[0], p[1]) - 0.02, p[1], 1.1 + 0.2 * (k % 2), k % 2 ? CLAY : CLAY2, { broken: k === 2 }); });
      for (i = 0; i < 26; i++) { var a = kit.r() * 6.28, d = 1.9 + kit.r() * 0.7, x = Math.cos(a) * d, z = -29.4 + Math.sin(a) * d * 0.8; if (kit.r() < 0.5) kit.pot(x, f(x, z), z, 0.10, GOLD, { mat: "gold", bands: false, tilt: kit.r() }); }
      [-1, 1].forEach(function (side) { /* Guardians by the inner door. */
        var gx = -1 + side * 2.0, gz = -16.4, gy = f(gx, gz);
        kit.block(gx, gy + 0.6, gz, 0.36, 0.65, 0.30, side * 0.2, 0.08, { wild: 0.08 }); kit.block(gx, gy + 1.52, gz + 0.03, 0.30, 0.30, 0.29, side * 0.2, 0.09, { wild: 0.08 });
        kit.block(gx, gy + 1.88, gz, 0.40, 0.10, 0.34, side * 0.2, 0.04); kit.relief(gx - side * 0.06, gy + 0.65, gz + 0.33, 0.6, 1.0, side * 0.2, 1); kit.relief(gx - side * 0.06, gy + 1.52, gz + 0.35, 0.5, 0.5, side * 0.2, 1);
      });
      rubble(kit, f, -1, -13, 3.2, 14, 0.5); glow(kit, field, 2.2, -5.6); glow(kit, field, -4.0, -12.0);
    },
    pool: function (kit, f, field) {
      dripstones(kit, field, [0, -26], 6.4, 30);
      [[-5.4, -21.5], [5.8, -28.6], [-5.6, -29.8], [3.2, -32.0], [6.2, -24.6]].forEach(function (p, i) { kit.crystal(p[0], f(p[0], p[1]), p[1], 0.7 + 0.5 * (i % 3) * 0.6, "shimmer", i % 2 ? [0.30, 0.50, 0.42] : [0.40, 0.46, 0.44]); });
      potCorner(kit, f, -4.4, -23.0, 4);
      kit.block(-5.2, f(-5.2, -24.6) + 0.22, -24.6, 0.5, 0.30, 0.42, 0.5, 0.08, { wild: 0.14 });
      glow(kit, field, 3.4, -9.4); glow(kit, field, 6.0, -17.2);
    },
    mine: function (kit, f, field) {
      var wood = kit.of("wood"), iron = kit.of("iron"), i, z;
      function frame(x, z, half, h, rot, broken) {
        var c = Math.cos(rot), s = Math.sin(rot), y = f(x, z);
        [-1, 1].forEach(function (d) { wood.beam([x + c * half * d * 1.05, y - 0.1, z - s * half * d * 1.05], [x + c * half * d * 0.9, y + h, z - s * half * d * 0.9], 0.24, 0.24, [0.46, 0.38, 0.31]); });
        if (broken) wood.beam([x - c * half, y + h, z + s * half], [x + c * half * 0.3, y + h * 0.35, z - s * half * 0.3], 0.26, 0.24, [0.42, 0.34, 0.28], 0.4);
        else wood.beam([x - c * (half + 0.25), y + h + 0.1, z + s * (half + 0.25)], [x + c * (half + 0.25), y + h + 0.1, z - s * (half + 0.25)], 0.27, 0.26, [0.44, 0.36, 0.30]);
      }
      /* Portal with boards and the warning. */
      frame(0, 1.0, 1.6, 2.75, 0); frame(0, -0.6, 1.55, 2.7, 0);
      for (i = 0; i < 5; i++) wood.beam([-1.75, f(0, 0.6) + 2.98, 1.2 - i * 0.42], [1.75, f(0, 0.6) + 2.98 + (kit.r() - 0.5) * 0.05, 1.2 - i * 0.42], 0.36, 0.05, [0.58, 0.49, 0.40]);
      wood.beam([-1.6, f(0, 1.2) + 2.25, 1.18], [0.4, f(0, 1.2) + 1.6, 1.2], 0.20, 0.04, [0.6, 0.5, 0.4], 0.3);
      wood.beam([0.7, f(0, 1.2) + 1.42, 1.2], [1.75, f(0, 1.2) + 1.38, 1.2], 0.5, 0.05, [0.82, 0.74, 0.6]);
      [-3.6, -7.2, -10.8, -17.6, -21.2].forEach(function (z, k) { frame(z < -14 ? (z + 14) / -12 : 0, z, 1.42, 2.5, 0, k === 3); });
      frame(-3.6, -17.1, 1.2, 2.25, 0.86); frame(1.9, -27.4, 1.2, 2.2, -0.98); frame(1, -31.6, 1.7, 2.7, 0);
      /* Track: sleepers and iron rails. */
      function center(z) { return z < -14 ? Math.min(1, (z + 14) / -12) : 0; }
      for (z = 5; z > -35; z -= 0.85) { var x = center(z); wood.beam([x - 0.62, f(x, z) + 0.03, z], [x + 0.62, f(x, z) + 0.03, z + (kit.r() - 0.5) * 0.12], 0.17, 0.08, [0.40, 0.34, 0.28]); }
      [-0.36, 0.36].forEach(function (o) {
        for (z = 5; z > -34; z -= 2) if (kit.r() > 0.06) iron.beam([center(z) + o, f(center(z), z) + 0.12, z], [center(z - 2) + o, f(center(z - 2), z - 2) + 0.12, z - 2], 0.05, 0.09, [0.40, 0.23, 0.15]);
      });
      cart(kit, center(-24) , f(center(-24), -24) + 0.16, -24, 0, true); cart(kit, 2.1, f(2.1, 6.4) + 0.32, 6.4, 0.7, false);
      /* The gang that came down. */
      for (i = 0; i < 46; i++) { var d = kit.r(), s = 0.25 + kit.r() * 0.45, bx = 7.6 + d * 2.6 + (kit.r() - 0.5) * 2.4, bz = -29.6 - d * 2.0 + (kit.r() - 0.5) * 2.6; kit.block(bx, f(bx, bz) + kit.r() * (0.3 + d * 1.9), bz, s, s * 0.75, s * 0.85, kit.r() * 3, s * 0.25, { mat: "rock", wild: 0.7 }); }
      wood.beam([5.6, f(5.6, -29) + 0.2, -28.2], [8.4, f(8, -30) + 1.5, -30.4], 0.24, 0.24, [0.42, 0.34, 0.28], 0.4);
      field.obstacles.push([8.6, -30.8, 2.0]);
      /* Workplaces: table, tools, barrels, rock not yet taken away. */
      var ty = f(-12.0, -25.2);
      wood.beam([-12.9, ty + 0.78, -25.2], [-10.9, ty + 0.78, -25.2], 0.8, 0.06, WOOD); [[-12.7, -25.5], [-12.7, -24.9], [-11.1, -25.5], [-11.1, -24.9]].forEach(function (p) { wood.beam([p[0], ty - 0.02, p[1]], [p[0], ty + 0.76, p[1]], 0.08, 0.08, DARK); });
      kit.barrel(-13.6, f(-13.6, -22.8), -22.8, 0, 0); kit.barrel(-10.4, f(-10.4, -21.6) + 0.36, -21.6, 1.5, 0.6, true); kit.crate(-14.0, f(-14, -24.4), -24.4, 0.62, 0.3, true);
      kit.barrel(3.9, f(3.9, -34), -34.0, 0, 0); kit.barrel(3.6, f(3.6, -35.1), -35.1, 0, 1); rubble(kit, f, 1, -37, 2.4, 34, 1.1); rubble(kit, f, 0, -14, 9, 10, 0.4);
      pick(kit, 0.4, f(0.4, -36) + 0.12, -36.0, 0.5); pick(kit, -12.2, ty + 0.86, -25.3, 1.4);
      /* A vein of ore glints where they stopped. */
      for (i = 0; i < 22; i++) { var a = i / 22, ox = -2.4 + a * 5.2, oy = f(1, -37) + 0.7 + a * 1.6 + kit.r() * 0.25; kit.block(ox + 1, oy, wallZ(field, ox + 1, oy, -34), 0.05 + kit.r() * 0.06, 0.05, 0.05, kit.r() * 3, 0.015, { mat: "gold", wild: 0.5 }); }
    }
  };
  /** z of the end wall seen from a point inside. */
  function wallZ(field, x, y, z) {
    for (var i = 0; i < 80 && field.wallLocal(x, y, z) < 0; i++) z -= 0.08;
    return z;
  }
  function dripstones(kit, field, middle, radius, count) {
    for (var i = 0; i < count; i++) {
      var a = kit.r() * 6.28, d = radius * Math.sqrt(kit.r()), x = middle[0] + Math.cos(a) * d, z = middle[1] + Math.sin(a) * d, low = field.floorLocal(x, z), y = low + 1;
      if (field.wallLocal(x, y, z) > -0.5) continue;
      while (field.wallLocal(x, y, z) < 0 && y < low + 9) y += 0.12;
      var room = y - low, len = 0.4 + kit.r() * room * 0.35;
      kit.dripstone(x, y + 0.12, z, 0.10 + len * 0.10, -len);
      if (kit.r() < 0.5 && d > radius * 0.55 && field.probe(x, 1, z)) { var h = 0.35 + kit.r() * room * 0.25; kit.dripstone(x, low - 0.05, z, 0.16 + h * 0.13, h); if (h > 0.6) field.obstacles.push([x, z, 0.16 + h * 0.10]); }
    }
  }
  function glow(kit, field, x, z) {
    /* Fungi on the foot of the wall: brown caps with a faint green shine, mostly from the gills. */
    var y = field.floorLocal(x, z);
    for (var i = 0; i < 9; i++) {
      var a = kit.r() * 6.28, d = kit.r() * 0.45, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, h = 0.06 + kit.r() * 0.14, w = h * (0.42 + 0.12 * Math.sin(a * 5));
      if (field.wallLocal(px, y + 0.3, pz) > 0.1) continue;
      var s = h * 0.09 + 0.003, t = 0.85 + 0.25 * Math.sin(a * 7), tilt = 0.16 * Math.sin(a * 3), turn = kit.r() * 6.28;
      var piece = function (mat, tint, profile) { kit.pot(px, y - 0.01, pz, 1, tint, { mat: mat, bands: false, tilt: tilt, turn: turn, profile: profile }); };
      piece("clay", [0.50 * t, 0.46 * t, 0.34 * t], [[s * 1.5, 0], [s, h * 0.25], [s * 0.85, h * 0.8]]);
      piece("gills", [0.34 * t, 0.38 * t, 0.24 * t], [[s * 0.8, h * 0.80], [w * 0.6, h * 0.75], [w * 0.97, h * 0.69]]);
      piece("fungus", [0.30 * t, 0.20 * t, 0.11 * t], [[w * 0.97, h * 0.69], [w, h * 0.72], [w * 0.86, h * 0.86], [w * 0.52, h * 0.98], [w * 0.2, h * 1.03], [0.001, h * 1.04]]);
    }
  }
  function cart(kit, x, y, z, rot, full) {
    var c = Math.cos(rot), s = Math.sin(rot), wood = kit.of("wood"), iron = kit.of("iron"), i;
    function at(a, h, b) { return [x + a * c + b * s, y + h, z - a * s + b * c]; }
    [-1, 1].forEach(function (side) {
      for (i = 0; i < 3; i++) { wood.beam(at(side * (0.42 + i * 0.05), 0.42 + i * 0.2, -0.75), at(side * (0.42 + i * 0.05), 0.42 + i * 0.2, 0.75), 0.05, 0.19, [0.5, 0.42, 0.34]); wood.beam(at(-0.44 - i * 0.05, 0.42 + i * 0.2, side * 0.75), at(0.44 + i * 0.05, 0.42 + i * 0.2, side * 0.75), 0.05, 0.19, [0.46, 0.38, 0.31]); }
      [-0.45, 0.45].forEach(function (b) {
        iron.pole([at(side * 0.33, 0.15, b), at(side * 0.40, 0.15, b)], 0.17, 12, [0.32, 0.20, 0.14]); iron.beam(at(side * 0.5, 0.3, b), at(side * 0.56, 0.98, b), 0.05, 0.02, [0.30, 0.19, 0.13]);
      });
    });
    [-0.45, 0.45].forEach(function (b) { iron.pole([at(-0.42, 0.15, b), at(0.42, 0.15, b)], 0.03, 6, [0.3, 0.2, 0.14]); });
    wood.beam(at(0, 0.33, -0.75), at(0, 0.33, 0.75), 0.9, 0.05, DARK);
    for (i = 0; full && i < 16; i++) { var p = at((kit.r() - 0.5) * 0.7, 0.8 + kit.r() * 0.2, (kit.r() - 0.5) * 1.2), q = 0.10 + kit.r() * 0.12; kit.block(p[0], p[1], p[2], q, q * 0.8, q, kit.r() * 3, q * 0.3, { mat: "rock", wild: 0.7 }); }
  }
  function pick(kit, x, y, z, rot) {
    var c = Math.cos(rot), s = Math.sin(rot);
    kit.of("wood").pole([[x - c * 0.45, y, z + s * 0.45], [x + c * 0.45, y, z - s * 0.45]], 0.02, 6, WOOD);
    kit.of("iron").pole([[x + c * 0.40 - s * 0.3, y - 0.03, z - s * 0.40 - c * 0.3], [x + c * 0.45, y + 0.02, z - s * 0.45], [x + c * 0.40 + s * 0.3, y - 0.03, z - s * 0.40 + c * 0.3]], [0.006, 0.03, 0.006], 6, [0.34, 0.22, 0.16]);
  }

  FURNISH.colliery = InselAdventure.MineModels.furnish;
  FURNISH.firetemple = InselAdventure.TempleModels.furnish;

  /* ---------- Finds ---------- */
  var MODELS = {
    heart: function (kit) { InselAdventure.TempleModels.heart(kit); },
    mirror: function (kit) {
      kit.pot(0, 0.10, 0, 1, [0.02, 0.02, 0.025], { mat: "gloss", bands: false, tilt: 1.0, turn: 0, profile: [[0.001, 0.02], [0.13, 0.02], [0.135, 0.01], [0.13, 0]] });
      kit.pot(0, 0.095, 0, 1, GOLD, { mat: "gold", bands: false, tilt: 1.0, turn: 0, profile: [[0.128, 0.022], [0.15, 0.03], [0.165, 0.01], [0.15, -0.01], [0.001, -0.012]] });
    },
    sandals: function (kit) {
      [-0.09, 0.09].forEach(function (x, i) {
        kit.of("clay").pole([[x, 0.02, -0.13 + i * 0.05], [x, 0.025, 0], [x, 0.02, 0.13 + i * 0.05]], [0.035, 0.045, 0.04], 7, [0.36, 0.28, 0.16]);
        kit.of("clay").pole([[x - 0.045, 0.03, 0], [x, 0.09, 0.02], [x + 0.045, 0.03, 0]], 0.008, 5, [0.42, 0.12, 0.07]);
      });
    },
    pickaxe: function (kit) { InselAdventure.MineModels.pickaxe(kit, function (a, h, b) { return [h - 0.45, 0.05 + Math.abs(a) * 0.1, a + b]; }); },
    carbide: function (kit) {
      var brass = [0.72, 0.50, 0.20];
      kit.pot(0, 0, 0, 1, brass, { mat: "gold", bands: false, profile: [[0.001, 0], [0.052, 0], [0.055, 0.02], [0.052, 0.07], [0.056, 0.075], [0.050, 0.085], [0.044, 0.12], [0.022, 0.135], [0.018, 0.15], [0.001, 0.152]] });
      kit.of("gold").pole([[0, 0.095, 0.045], [0, 0.10, 0.075]], [0.05, 0.062], 14, brass); kit.of("glow").pole([[0, 0.098, 0.05], [0, 0.098, 0.078]], [0.052, 0.054], 14, [0.62, 0.58, 0.48]);
      kit.of("iron").pole([[-0.055, 0.05, 0], [-0.075, 0.13, 0], [0, 0.21, 0], [0.075, 0.13, 0], [0.055, 0.05, 0]], 0.004, 5, [0.3, 0.22, 0.17]);
    },
    harmonica: function (kit) { kit.block(0, 0.02, 0, 0.07, 0.012, 0.018, 0.4, 0.004, { mat: "gold" }); kit.block(0, 0.02, 0, 0.066, 0.007, 0.020, 0.4, 0.001, { mat: "leather" }); },
    doll: function (kit) {
      kit.of("cloth").pole([[0, 0.03, -0.10], [0, 0.05, -0.02], [0, 0.045, 0.05]], [0.075, 0.045, 0.02], 9, [0.50, 0.22, 0.18]); kit.of("cloth").pole([[0, 0.05, 0.04], [0, 0.05, 0.07], [0, 0.05, 0.12], [0, 0.05, 0.14]], [0.02, 0.042, 0.042, 0.004], 9, [0.72, 0.58, 0.44]);
      kit.of("cloth").pole([[-0.11, 0.03, 0.0], [0, 0.05, 0.035], [0.10, 0.025, 0.06]], 0.014, 5, [0.72, 0.58, 0.44]); [-0.03, 0.03].forEach(function (x) { kit.of("cloth").pole([[x, 0.03, -0.09], [x * 1.4, 0.02, -0.19]], 0.014, 5, [0.3, 0.24, 0.2]); });
    },
    disc: function (kit) {
      kit.pot(0, 0.02, 0, 1, GOLD, { mat: "gold", bands: false, profile: [[0.001, 0], [0.20, 0], [0.21, 0.02], [0.19, 0.045], [0.16, 0.035], [0.12, 0.035], [0.10, 0.055], [0.001, 0.07]] });
      for (var i = 0; i < 12; i++) { var a = i * 0.5236; kit.block(Math.cos(a) * 0.145, 0.055, Math.sin(a) * 0.145, 0.020, 0.012, 0.008, -a, 0.004, { mat: "gold" }); }
    },
    hook: function (kit) { var p = []; for (var i = 0; i <= 14; i++) { var a = i * 0.33 - 0.4; p.push([Math.cos(a) * 0.09, 0.02, Math.sin(a) * 0.09 + (i > 11 ? 0.05 : 0)]); } kit.of("clay").pole(p, p.map(function (_, i) { return 0.016 * (1 - i / 18); }), 6, [0.75, 0.68, 0.58]); },
    figure: function (kit) {
      kit.pot(0, 0, 0, 1, CLAY, { bands: false, profile: [[0.06, 0], [0.075, 0.02], [0.05, 0.12], [0.075, 0.20], [0.03, 0.25], [0.055, 0.29], [0.05, 0.35], [0.001, 0.38]] });
      kit.of("clay").pole([[-0.16, 0.26, 0.03], [0, 0.21, 0.02], [0.16, 0.26, 0.03]], [0.015, 0.028, 0.015], 6, CLAY); kit.pot(0, 0.17, 0.068, 0.10, GOLD, { bands: false, tilt: 1.5, turn: 0, profile: [[0.001, 0], [0.3, 0], [0.3, 0.1], [0.001, 0.1]] });
    },
    knots: function (kit) {
      kit.of("clay").pole([[-0.3, 0.04, 0], [0, 0.05, 0.02], [0.3, 0.04, 0]], 0.012, 5, [0.5, 0.4, 0.25]);
      for (var i = 0; i < 13; i++) { var x = -0.28 + i * 0.047, t = [[0.42, 0.12, 0.07], [0.5, 0.36, 0.1], [0.12, 0.2, 0.3], [0.5, 0.45, 0.33]][i % 4], l = 0.25 + kit.r() * 0.25; kit.of("clay").pole([[x, 0.04, 0], [x + 0.02, 0.02, l * 0.5], [x - 0.01, 0.015, l]], 0.007, 4, t); for (var k = 1; k < 4 && i < 12; k++) kit.block(x + 0.01, 0.022, l * k * 0.24, 0.012, 0.012, 0.012, 0, 0.004, { mat: "clay2", plain: true }); }
    },
    jar: function (kit) { kit.pot(0, 0, 0, 0.8, CLAY2); kit.pot(0, 0.52, 0, 0.8, [0.5, 0.42, 0.3], { bands: false, profile: [[0.18, 0], [0.19, 0.03], [0.1, 0.07], [0.001, 0.08]] }); },
    paper: function (kit) { [0, 1].forEach(function (i) { kit.of("clay").quad([[-0.11 + i * 0.03, 0.02 + i * 0.01, -0.15], [-0.12, 0.012 + i * 0.012, 0.15], [0.11, 0.03, 0.14], [0.10, 0.014 + i * 0.02, -0.15 + i * 0.03]], [[0, 0], [0, 0], [0, 0], [0, 0]], [0.72, 0.62, 0.42]); }); },
    book: function (kit) { kit.block(0, 0.03, 0, 0.11, 0.03, 0.15, 0.2, 0.006, { mat: "leather", tone: 1 }); kit.block(0.004, 0.03, 0, 0.108, 0.022, 0.145, 0.2, 0.002, { mat: "pages", tone: 1 }); },
    lamp: function (kit) { kit.pot(0, 0, 0, 0.55, [0.62, 0.42, 0.16], { mat: "gold", bands: false, profile: [[0.12, 0], [0.16, 0.02], [0.15, 0.10], [0.08, 0.14], [0.08, 0.36], [0.12, 0.40], [0.05, 0.50], [0.001, 0.51]] }); kit.of("iron").pole([[-0.08, 0.2, 0], [0, 0.36, 0], [0.08, 0.2, 0]], 0.006, 5, [0.35, 0.25, 0.18]); },
    bowl: function (kit) { kit.pot(0, 0, 0, 1, CLAY, { bands: false, profile: [[0.06, 0], [0.10, 0.01], [0.19, 0.08], [0.21, 0.12], [0.195, 0.115], [0.16, 0.07], [0.001, 0.03]] }); },
    crate: function (kit) { kit.crate(0, 0, 0, 0.7, 0.3); },
    chest: function (kit) {
      var wood = kit.of("wood"), iron = kit.of("iron"), i;
      for (i = 0; i < 3; i++) { wood.beam([-0.45, 0.10 + i * 0.16, 0.26], [0.45, 0.10 + i * 0.16, 0.26], 0.04, 0.155, WOOD); wood.beam([-0.45, 0.10 + i * 0.16, -0.26], [0.45, 0.10 + i * 0.16, -0.26], 0.04, 0.155, WOOD); [-0.45, 0.45].forEach(function (x) { wood.beam([x, 0.10 + i * 0.16, -0.26], [x, 0.10 + i * 0.16, 0.26], 0.04, 0.155, DARK); }); }
      for (i = 0; i < 6; i++) { var a = (i + 0.5) / 6 * Math.PI; wood.beam([-0.47, 0.50 + Math.sin(a) * 0.16, Math.cos(a) * 0.27], [0.47, 0.50 + Math.sin(a) * 0.16, Math.cos(a) * 0.27], 0.16, 0.04, WOOD); }
      [-0.28, 0.28].forEach(function (x) { iron.pole([[x, 0, 0.29], [x, 0.5, 0.29], [x, 0.64, 0.17], [x, 0.69, 0], [x, 0.64, -0.17], [x, 0.5, -0.29], [x, 0, -0.29]], 0.022, 5, [0.3, 0.2, 0.15]); });
      kit.block(0, 0.44, 0.31, 0.07, 0.09, 0.025, 0, 0.01, { mat: "gold", plain: true });
    },
    blade: function (kit) { kit.of("clay").pole([[-0.16, 0.02, 0], [-0.05, 0.025, 0], [0.10, 0.02, 0.01], [0.24, 0.015, 0]], [0.018, 0.045, 0.035, 0.002], 5, [0.03, 0.03, 0.035]); kit.of("wood").pole([[-0.42, 0.02, 0.01], [-0.14, 0.02, 0]], 0.018, 6, DARK); },
    toy: function (kit) { var w = kit.of("wood"); w.pole([[-0.22, 0.07, 0], [-0.12, 0.035, 0], [0.12, 0.035, 0], [0.22, 0.08, 0]], [0.012, 0.045, 0.045, 0.012], 7, [0.66, 0.46, 0.28]); w.pole([[-0.14, 0.02, 0.13], [0.14, 0.02, 0.13]], 0.014, 5, WOOD); [-0.07, 0.07].forEach(function (x) { w.pole([[x, 0.06, 0], [x, 0.03, 0.13]], 0.007, 4, WOOD); }); },
    mask: function (kit) {
      /* Stands upright and leans back a little. */
      kit.pot(0, 0.24, 0, 1, GOLD, { mat: "gold", bands: false, tilt: 1.35, turn: 0, profile: [[0.001, 0.10], [0.06, 0.095], [0.12, 0.07], [0.16, 0.03], [0.17, 0], [0.23, 0.0], [0.24, -0.02]] });
      for (var i = 0; i < 16; i++) { var a = i * 0.3927; kit.block(Math.cos(a) * 0.28, 0.24 + Math.sin(a) * 0.28, -0.01, 0.05, 0.016, 0.012, 0, 0.005, { mat: "gold", tiltZ: a }); }
      [-1, 1].forEach(function (d) { kit.block(d * 0.062, 0.275, 0.085, 0.030, 0.014, 0.015, 0, 0.004, { mat: "clay2", plain: true, tone: 0.12 }); });
      kit.block(0, 0.235, 0.105, 0.014, 0.040, 0.018, 0, 0.006, { mat: "gold" }); kit.block(0, 0.165, 0.085, 0.042, 0.011, 0.012, 0, 0.004, { mat: "clay2", plain: true, tone: 0.15 });
    }
  };

  /* ---------- The whole ---------- */
  /**
   * o: { terrain, nature, sandMap, mossTop, quality, ground(x, z),
   * shrubGeometry, doors (uniform for the ground shader),
   * tree: { geo, bark, leaves(colour), wind(material, strength, height) },
   * wind(): { blow, x, z } strength and direction right now }.
   */
  function create(THREE, o) {
    var terrain = o.terrain, group = new THREE.Group(), boxes = new SolidBoxes(), log = new RelicLog();
    var mats = Parts.materials(THREE, o.nature, o.mossTop, o.sandMap), low = o.quality === "low", caves = [], finds = [], doors = [];
    mats.leather = new THREE.MeshStandardMaterial({ color: 0x4a2a18, roughness: 0.8, vertexColors: true });
    mats.pages = new THREE.MeshStandardMaterial({ color: 0xcdbb90, roughness: 0.95, vertexColors: true });
    mats.clay2 = mats.clay;
    mats.quartz = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.1, emissive: 0x6a5a98, emissiveIntensity: 0.10, flatShading: true });
    mats.basalt = o.nature.rockMaterial(0x6a625a, o.mossTop, { object: false, mossScale: 0.55, lichenScale: 0.7 }); mats.basalt.vertexColors = true;
    mats.mossy = o.nature.rockMaterial(0x9c957f, null, { object: false, mossScale: 0.62, lichenScale: 0.8 }); mats.mossy.vertexColors = true;
    mats.silk = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide });
    mats.shimmer = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.1, emissive: 0x3f7a58, emissiveIntensity: 0.16, flatShading: true });
    mats.gills = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, emissive: 0x4f9a3c, emissiveIntensity: 0.35 });
    mats.fungus = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, emissive: 0x4f9a3c, emissiveIntensity: 0.05 });
    mats.gloss = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.2 });
    mats.ember = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: 0xff3600, emissiveIntensity: 0.75, side: THREE.DoubleSide });
    group.name = "places";
    var caveRock = null;
    function rock() {
      if (caveRock) return caveRock;
      caveRock = o.nature.rockMaterial(0x837d72, o.mossTop, { object: false, mossScale: 0.55 });
      caveRock.vertexColors = true;
      return (caveRock = Parts.daylit(caveRock));
    }

    terrain.places.list.forEach(function (place) {
      if (!/cave|mine|colliery|firetemple/i.test(place.kind)) return;
      var plan = place.kind === "cliffCave" ? place.room : place.kind === "cave" ? CAVES[place.index] : place.kind;
      var field = new CaveField(place, plan, o.ground, terrain.noise), root = new THREE.Group();
      field.obstacles = [];
      root.position.set(place.x, place.h, place.z);
      root.rotation.y = place.rot;
      root.updateMatrixWorld(true);
      root.visible = false;
      group.add(root);
      caves.push({ place: place, field: field, root: root, seed: 9000 + caves.length * 31, built: false });
      var inner = field.toWorld(0, -6), outer = field.toWorld(0, 5.4);
      doors.push([inner.x, inner.z, outer.x, outer.z, place.h, field.door.r, field.door.r + (3.4 - field.door.r) * 0.55, 0.62]);
      (field.plan.windows || []).forEach(function (w) {
        /* As far as the cut cliff reaches; the rest is open air. */
        var t = (5.4 - w[0][0]) / (w[1][0] - w[0][0]);
        inner = field.toWorld(w[0][1], w[0][0]); outer = field.toWorld(w[0][1] + (w[1][1] - w[0][1]) * t, 5.4);
        doors.push([inner.x, inner.z, outer.x, outer.z, place.h + w[0][2], w[0][3], w[0][3] + (w[1][3] - w[0][3]) * t, 0]);
      });
    });

    function build(cave) {
      cave.built = true;
      var geometry = Parts.caveGeometry(THREE, cave.field, (low ? 0.6 : 0.36) * (cave.field.plan.large ? 1.25 : 1)), mesh = new THREE.Mesh(geometry, rock());
      mesh.castShadow = mesh.receiveShadow = true;
      cave.root.add(mesh);
      var inside = cave.inside = new THREE.Group(), kit = new Parts.Kit(THREE, mats, cave.seed), f = function (x, z) { return cave.field.floorLocal(x, z); };
      FURNISH[cave.field.planName](kit, f, cave.field);
      var picture = PAINTINGS[cave.place.id];
      if (picture) inside.add(Parts.decal(THREE, geometry, picture[1], picture[2], picture[3], picture[4], Parts.paintingMaterial(THREE, picture[0])));
      if (cave.place.kind === "colliery") buildMine(cave, kit, f);
      kit.finish(inside);
      inside.traverse(function (m) { m.castShadow = false; });
      var pool = cave.field.plan.pool;
      if (pool) {
        var water = new THREE.Mesh(new THREE.CircleGeometry(pool[3] * 1.12, 40), new THREE.MeshStandardMaterial({ color: 0x0d3a40, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.82, emissive: 0x0b4a4a, emissiveIntensity: 0.35 }));
        water.rotation.x = -Math.PI / 2;
        water.position.set(pool[1], pool[2] + 0.12, pool[0]);
        inside.add(water);
        cave.pool = { x: cave.field.toWorld(pool[1], pool[0]).x, z: cave.field.toWorld(pool[1], pool[0]).z, r: pool[3] };
      }
      cave.root.add(inside);
      if (cave.place.kind === "firetemple") fires = InselAdventure.FireTemple.create(THREE, { cave: cave, log: log, reducedMotion: o.reducedMotion, kit: function (seed) { return new Parts.Kit(THREE, mats, seed); } });
    }

    /* Veins and the fall of rock in the great mine: both are work for the pickaxe. */
    var works = null, fires = null;
    function buildMine(cave, kit, f) {
      var Mine = InselAdventure.MineModels, fall = InselAdventure.MinePlan.FALL, rubble = new THREE.Group(), stones = new Parts.Kit(THREE, mats, 4242), at = cave.field.toWorld(fall.x, fall.z);
      function world(x, z, nx, nz) {
        var p = cave.field.toWorld(x, z), q = cave.field.toWorld(x + nx, z + nz);
        return { x: p.x, z: p.z, nx: q.x - p.x, nz: q.z - p.z };
      }
      works = { veins: InselAdventure.MinePlan.VEINS.map(function (vein) {
        var spot = Mine.veinSpot(cave.field, vein);
        Mine.drawVein(kit, cave.field, vein, spot);
        return Object.assign(world(spot.x, spot.z, spot.nx, spot.nz), { y: cave.place.h + spot.y, ore: vein.type });
      }) };
      Mine.drawFall(stones, f); stones.finish(rubble); cave.root.add(rubble);
      cave.inside.add(rubble);
      works.fall = { x: at.x, z: at.z, y: cave.place.h + f(fall.x, fall.z) + 1.2, mesh: rubble, block: [fall.x, fall.z, fall.r], hits: 0, field: cave.field };
    }

    /* Temple, fortress, village, ship and the settlement of the miners. */
    var sites = [], gate = null, SIGHT = { relic: [160, 380], flotsam: [220, 480], capsized: [1100, 2000], balloon: [340, 900], other: [420, 1300] };   // seen from: low, better
    terrain.places.list.forEach(function (place, n) {
      var model = InselAdventure.SiteModels[place.kind];
      if (!model) return;
      /* Village and ship count heights from the sea, the others from their ground. */
      var base = /temple|fortress|settlement|firesite|relic|balloon/.test(place.kind) ? place.h : 0, root = new THREE.Group();
      function world(x, z) { return { x: place.x + x * place.uz + z * place.ux, z: place.z - x * place.ux + z * place.uz }; }
      root.position.set(place.x, base, place.z);
      root.rotation.y = place.rot;
      var site = {
        place: place, base: base, root: root, world: world, low: low, THREE: THREE, tree: o.tree, silk: mats.silk, newKit: function (seed) { return new Parts.Kit(THREE, mats, seed); }, kit: new Parts.Kit(THREE, mats, 300 + n * 17),
        ground: function (x, z) { var p = world(x, z); return o.ground(p.x, p.z) - base; },
        solid: function (x, z, hx, hz, rot, y0, y1, y2) { var p = world(x, z); return boxes.add({ x: p.x, z: p.z, hx: hx, hz: hz, rot: place.rot + rot, y0: base + y0, y1: base + y1, y2: y2 == null ? null : base + y2 }); },
        gate: function (x, z, y, draw) {
          var kit = new Parts.Kit(THREE, mats, 88), mesh = new THREE.Group(), p = world(x, z);
          draw(kit); kit.finish(mesh); mesh.position.set(x, y, z); root.add(mesh);
          gate = { mesh: mesh, y: y, x: p.x, z: p.z, at: base + y, box: site.solid(x, z, 0.98, 0.22, 0, y - 0.2, y + 2.5), open: 0 };
        }
      };
      model(site);
      site.kit.finish(root, o.nature.geo.shrub);
      (site.signs || (site.sign ? [{ text: "MORGENSTERN", at: site.sign.at, rot: site.sign.rot, roll: site.sign.roll, w: 3.6, h: 0.45 }] : [])).forEach(function (board) {
        var cv = document.createElement("canvas"); cv.width = 1024; cv.height = 128;
        var g = cv.getContext("2d"); g.font = "bold 92px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = board.dark ? "rgba(38,28,20,.86)" : "rgba(214,178,96,.82)"; g.fillText(board.text, 512, 66, 1000);
        g.globalCompositeOperation = "destination-out"; for (var i = 0; i < 260; i++) { g.globalAlpha = 0.5; g.beginPath(); g.arc((i * 397) % 1024, (i * 71) % 128, 1 + i % 5, 0, 7); g.fill(); }
        var map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
        var sign = new THREE.Mesh(new THREE.PlaneGeometry(board.w, board.h), new THREE.MeshStandardMaterial({ map: map, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
        sign.position.fromArray(board.at); sign.rotation.set(0, board.rot, -(board.roll || 0), "YXZ"); (board.on || root).add(sign);
      });
      group.add(root);
      sites.push(site);
    });

    /* Finds: small models that vanish when they are taken. */
    RelicLog.all().forEach(function (relic, i) {
      var cave = caves.filter(function (c) { return c.place.id === relic.place; })[0];
      var site = sites.filter(function (s) { return s.place.id === relic.place; })[0];
      if (!cave && !site) return;
      if (site) cave = { place: { h: site.base, rot: site.place.rot }, field: { toWorld: site.world, floorLocal: site.ground } };
      var at = relic.spot ? site.spots[relic.spot] : relic.ship ? site.frame(relic.ship) : relic.at, x = at[0], z = at[at.length - 1], y = at.length > 2 && !relic.floor ? at[1] : cave.field.floorLocal(x, z), world = cave.field.toWorld(x, z);
      var lift = { disc1: 0.72, disc2: 1.01, minebook: 0.82, bowl: 0.52 }[relic.id] || 0;
      var find = { relic: relic, x: world.x, y: cave.place.h + y + lift, z: world.z, mesh: null };
      if (relic.model) {
        var kit = new Parts.Kit(THREE, mats, 7000 + i);
        MODELS[relic.model](kit);
        find.mesh = kit.finish(new THREE.Group());
        find.mesh.position.set(find.x, find.y, find.z);
        find.mesh.rotation.y = cave.place.rot;
        find.mesh.visible = false;
        group.add(find.mesh);
      }
      finds.push(find);
    });

    var slots = o.doors.value, current = null, checked = { x: 1e9, z: 1e9 }, Atmosphere = InselAdventure.Atmosphere;
    /** The closed gate can be examined like a find. */
    var gateFind = gate && { gate: true, relic: { id: RelicLog.GATE, stays: true, title: "Das Tor der drei Sonnen" }, x: gate.x, y: gate.at + 1, z: gate.z };
    var fallFind = { gate: true, relic: { id: RelicLog.FALL, stays: true, title: "Eingestürzter Stollen" }, x: 0, y: 0, z: 0 };
    function fallOpen() { return log.has(RelicLog.FALL); }
    function gone(find) { return !find.relic.stays && log.has(find.relic.id); }

    /* What is worth a mark on the map; caves only once somebody stands there. */
    var NAMES = { cave: "eine versteckte Höhle", cave1: "ein vergessenes Grab", cave2: "der Höhlensee", mine: "die alte Mine", cliffCave2: "die Höhlen im großen Kliff", settlement: "die Bergmannssiedlung St. Barbara", firesite: "der Feuertempel am Vulkan", firetemple: "die Halle der Glut", colliery: "die tiefe Kammer von St. Barbara", village: "das verlassene Fischerdorf", fortress: "die Bergfestung", ship: "das Wrack der Morgenstern", flotsam: "das Strandgut der Albatros", balloon: "der abgestürzte Ballon" };
    var sights = terrain.places.list.filter(function (p) { return NAMES[p.id]; }).map(function (p) {
      var small = /cave/i.test(p.kind);
      if (p.kind === "settlement") return { name: NAMES[p.id], x: p.x + p.ux * 52, z: p.z + p.uz * 52, y: null, r: 48, found: false, late: true };
      if (p.kind === "firesite") return { name: NAMES[p.id], x: p.x + p.ux * 44, z: p.z + p.uz * 44, y: null, r: 46, found: false, late: true };
      if (p.kind === "flotsam") return { name: NAMES[p.id], x: p.x - p.ux * 22, z: p.z - p.uz * 22, y: null, r: 36, found: false, late: true };
      if (p.kind === "balloon") return { name: NAMES[p.id], x: p.x, z: p.z, y: null, r: 24, found: false, late: true };
      if (p.kind === "colliery" || p.kind === "firetemple") {
        var deep = caves.filter(function (c) { return c.place === p; })[0].field.toWorld(p.kind === "colliery" ? -4 : 0, p.kind === "colliery" ? -90 : -84);
        return { name: NAMES[p.id], x: deep.x, z: deep.z, y: p.h, r: 9, found: false, late: true };
      }
      return { name: NAMES[p.id], x: p.x, z: p.z, y: small ? p.h : null, r: small ? 13 : p.kind === "mine" ? 22 : 60, found: false };
    });

    var api = {
      sights: sights.filter(function (s) { return !s.late; }),
      /** Sights that came later; saved games know the others by their number. */
      lateSights: sights.filter(function (s) { return s.late; }),
      /** An empty kit for models out of the materials of the places. */
      kit: function (seed) { return new Parts.Kit(THREE, mats, seed); },
      /**
       * Vein or fall of rock in front of somebody underground: { x, y, z, nx,
       * nz, ore or fall }; null when there is nothing for a pickaxe.
       */
      workHere: function (x, y, z, heading) {
        var best = null, bestD = 2.6, fx = Math.sin(heading), fz = Math.cos(heading);
        if (!works) return null;
        works.veins.forEach(function (v) {
          var d = Math.hypot(v.x - x, v.z - z);
          if (d < bestD && Math.abs(v.y - y - 1.3) < 2 && (d < 0.8 || ((v.x - x) * fx + (v.z - z) * fz) / d > 0.35)) { bestD = d; best = v; }
        });
        var f = works.fall, d = Math.hypot(f.x - x, f.z - z);
        if (!best && !fallOpen() && d < InselAdventure.MinePlan.FALL.reach && Math.abs(f.y - y - 1.2) < 2 && ((f.x - x) * fx + (f.z - z) * fz) / d > 0.35) {
          var k = (d - Math.min(1.5, d - 0.3)) / d;
          best = { x: f.x + (x - f.x) * k, z: f.z + (z - f.z) * k, y: f.y, nx: -fx, nz: -fz, fall: true, left: InselAdventure.MinePlan.FALL.hits - f.hits };
        }
        return best;
      },
      /** One blow at the fall of rock; true when the way is free. */
      clearFall: function (blows) {
        works.fall.hits += blows;
        if (works.fall.hits < InselAdventure.MinePlan.FALL.hits) return false;
        log.add(RelicLog.FALL);
        checked.x = 1e9;
        return true;
      },
      /** Fire held to a bowl in the temple of fire: "lit", "open", "wrong" or "same". */
      lightBowl: function (id) { return fires.light(id); },
      /** A new game: what was only begun is undone. */
      reset: function () { if (fires) fires.reset(); checked.x = 1e9; },
      /** Circles { x, z, r } without undergrowth. */
      glades: sites.filter(function (s) { return s.glade; }).map(function (s) { var p = s.world(s.glade[0], s.glade[1]); return { x: p.x, z: p.z, r: s.glade[2] }; }),
      group: group, log: log, boxes: boxes, caves: caves, finds: finds,
      /** Cave whose open space holds these feet, if any. */
      caveAt: function (x, z, y) {
        for (var i = 0; i < caves.length; i++) if (caves[i].field.contains(x, z, y)) return caves[i];
        return null;
      },
      /** Heat from the lava lakes in the hall of the fire temple. */
      lavaHeat: function (x, y, z) {
        var cave = caves.filter(function (c) { return c.place.kind === "firetemple"; })[0];
        if (!cave) return { heat: 0, touch: false, distance: 99 };
        var local = cave.field.toLocal(x, z), up = y - cave.place.h;
        if (local.z > -60 || local.z < -112 || Math.abs(local.x) > 18 || up < -14 || up > 2) {
          return { heat: 0, touch: false, distance: 99 };
        }
        return InselAdventure.TemplePlan.heatAt(local.x, local.z, up);
      },
      /** Ground under feet at height y: cave floor, deck or null for terrain. */
      floorAt: function (x, z, y) {
        var cave = api.caveAt(x, z, y), top = boxes.floorAt(x, z, y);
        if (!cave) return top;
        var floor = cave.field.floorAt(x, z, y);
        return cave.field.toLocal(x, z).z < 1.5 || o.ground(x, z) > floor ? floor : top;
      },
      resolve: function (x, z, y, radius, tall) {
        var at = boxes.resolve(x, z, y, radius, tall), cave = api.caveAt(at.x, at.z, y);
        if (!cave) return at;
        var l = cave.field.toLocal(at.x, at.z);
        cave.field.obstacles.forEach(function (c) {
          var dx = l.x - c[0], dz = l.z - c[1], d = Math.hypot(dx, dz), min = c[2] + radius;
          if (d < min && d > 0.001) { l.x = c[0] + dx / d * min; l.z = c[1] + dz / d * min; }
        });
        at = cave.field.toWorld(l.x, l.z);
        return cave.field.resolve(at.x, at.z, y, radius) || at;
      },
      /** Inside rock or under a roof: no rain, closer camera. */
      inside: function (x, z, y) {
        var cave = api.caveAt(x, z, y);
        if (cave) return cave.field.toLocal(x, z).z < -1.2 ? cave : null;
        var roof = boxes.ceilingAt(x, z, y + 1);
        return roof !== null ? { roof: roof } : null;
      },
      /** Where the eyes of somebody standing at (px, pz) can be: clear of the rock of a cave. */
      eyesAt: function (at, px, pz, feet) {
        var cave = api.caveAt(px, pz, feet);
        return cave ? cave.field.keepOff(at.x, at.y, at.z, CLEAR) : at;
      },
      /** How far a camera may go from a point along a direction. */
      sight: function (x, y, z, dx, dy, dz, distance) {
        var near = caves.filter(function (c) { return c.field.near(x, z, distance) && Math.abs(y - c.place.h) < 16; });
        for (var d = 0.4; d < distance; d += 0.2) {
          var px = x + dx * d, py = y + dy * d, pz = z + dz * d;
          if (!boxes.open(px, py, pz, 0.12)) return d - 0.3;
          for (var i = 0; i < near.length; i++) {
            var l = near[i].field.toLocal(px, pz);
            if (l.z < 0.5 && py < o.ground(px, pz) + 0.5 && !near[i].field.open(px, py, pz, CLEAR)) return Math.max(0.3, d - 0.3);
          }
        }
        return distance;
      },
      /** No grass where the ground is cut away. */
      bare: function (x, z) {
        for (var i = 0; i < doors.length; i++) {
          var d = doors[i], ax = d[2] - d[0], az = d[3] - d[1], t = ((x - d[0]) * ax + (z - d[1]) * az) / (ax * ax + az * az);
          if (t > 0 && t < 1 && Math.hypot(x - d[0] - ax * t, z - d[1] - az * t) < d[5] + (d[6] - d[5]) * t + 0.9) return true;
        }
        return false;
      },
      /**
       * Openings to the outside that the camera at a point in a cave could see
       * (see CaveField.exitsFrom); null when it is outside or near an opening.
       */
      exitsFrom: function (x, y, z) {
        for (var i = 0; i < caves.length; i++) {
          var field = caves[i].field;
          if (!field.near(x, z) || Math.abs(y - caves[i].place.h) > 16 || !field.contains(x, z, y - 0.9)) continue;
          var l = field.toLocal(x, z), exits = field.exitsFrom(x, y, z);
          /* In the daylight things outside still throw their shadows. */
          return exits && exits.length && field.daylight(l.x, y - caves[i].place.h, l.z) > 0.12 ? null : exits;
        }
        return null;
      },
      /** Closest find within reach. */
      nearestFind: function (x, y, z) {
        var best = null, bestD = 2.3;
        finds.forEach(function (f) {
          var d = Math.hypot(f.x - x, f.z - z);
          if (d < (f.relic.stays ? 3.0 : bestD) && Math.abs(f.y - y - 0.6) < 1.9 && !(f.relic.stays && log.has(f.relic.id)) && !gone(f)) { if (!best || d < bestD) { best = f; bestD = Math.min(bestD, d); } }
        });
        if (!best && works && !fallOpen() && Math.hypot(works.fall.x - x, works.fall.z - z) < InselAdventure.MinePlan.FALL.reach && Math.abs(works.fall.y - y - 1.2) < 2) { fallFind.x = x; fallFind.z = z; fallFind.y = y; return fallFind; }
        if (!best && fires) best = fires.nearest(x, y, z);
        if (!best && gateFind && !log.has(RelicLog.GATE) && Math.hypot(gate.x - x, gate.z - z) < 2.6 && Math.abs(gate.at - y) < 1.5) return gateFind;
        return best;
      },
      poolNear: function (x, z, y) {
        for (var i = 0; i < caves.length; i++) { var p = caves[i].pool; if (p && Math.hypot(p.x - x, p.z - z) < p.r + 1.2 && Math.abs(y - caves[i].place.h) < 7) return p; }
        return null;
      },
      take: function (find) { log.add(find.relic.id); if (find.mesh && !find.relic.stays) find.mesh.visible = false; },
      /** Daylight at the player, for sounds, hints and the torch. */
      daylight: function () { return current && current.depth ? current.day : 1; },
      update: function (x, y, z, dt) {
        if (gate) {
          var wide = log.has(RelicLog.GATE) ? 1 : 0;
          if (gate.open !== wide) {
            gate.open = clamp(gate.open + (wide ? (dt || 0) / 4 : -1), 0, 1);
            gate.mesh.position.y = gate.y - 2.44 * gate.open;
            gate.box.off = gate.open > 0.7;
          }
        }
        if (works) {
          var f = works.fall, list = f.field.obstacles, there = list.indexOf(f.block), shut = !fallOpen();
          if (shut !== there >= 0) { if (shut) { list.push(f.block); f.hits = 0; } else list.splice(there, 1); }
          f.mesh.visible = shut;
        }
        var best = null, bestD = 1e9, i;
        for (i = 0; i < caves.length; i++) { var d = Math.hypot(caves[i].place.x - x, caves[i].place.z - z) + Math.abs(caves[i].place.h - y) * 0.5; if (d < bestD) { bestD = d; best = caves[i]; } }
        var cave = Atmosphere.cave;
        current = null;
        if (best && bestD < (best.field.plan.large ? 125 : 70)) {
          var b = best.field.bounds, l = best.field.toLocal(x, z), inside = best.field.contains(x, z, y);
          cave.set([best.place.x, best.place.z, best.place.ux, best.place.uz, best.place.h + b.y0 - 1, best.place.h + b.y1, Math.max(b.x1, -b.x0), -b.z0, best.field.plan.windows ? 12 : 5, best.field.plan.paths[0].length > 4 ? 0.14 : 0]);
          current = { depth: inside && l.z < 0 ? -l.z : 0, day: best.field.daylight(l.x, y - best.place.h + 1, l.z) };
        } else cave[7] = 0;
        if (!o.reducedMotion && dt) { var wind = o.wind(); sites.forEach(function (s) { if (s.sway && s.root.visible) s.sway(dt, wind.blow, wind.x, wind.z); }); }
        if (fires) fires.update(x, y, z, dt, !!current && best.place.kind === "firetemple" && (current.depth > 0 || bestD < 14));
        if (Math.hypot(x - checked.x, z - checked.z) < 3) return;
        checked = { x: x, z: z };
        caves.forEach(function (c) {
          var d = Math.hypot(c.place.x - x, c.place.z - z);
          c.root.visible = d < (low ? 260 : 900);
          if (c.inside) c.inside.visible = d < (c.field.plan.large ? 130 : 80);
        });
        sites.forEach(function (s) { s.root.visible = Math.hypot(s.place.x - x, s.place.z - z) < (SIGHT[s.place.kind] || SIGHT.other)[low ? 0 : 1]; });
        finds.forEach(function (f) { if (f.mesh) f.mesh.visible = !gone(f) && Math.hypot(f.x - x, f.z - z) < 60; });
        doors.sort(function (a, b) { return Math.hypot(a[2] - x, a[3] - z) - Math.hypot(b[2] - x, b[3] - z); });
        for (i = 0; i < slots.length / 2; i++) { var s = doors[i]; if (s) { slots[i * 2].set(s[0], s[1], s[2], s[3]); slots[i * 2 + 1].set(s[4], s[5], s[6], s[7]); } }
      },
      /** Builds everything; called once while the game loads. */
      buildAll: function () {
        caves.forEach(function (c) { if (!c.built) build(c); });
        var face = o.nature.rockMaterial(0x8d877b, o.mossTop, { object: false, mossScale: 0.45 });
        face.vertexColors = true;
        var cliff = InselAdventure.CliffModel.create(THREE, {
          places: terrain.places, noise: terrain.noise, ground: o.ground, material: face, step: low ? 3 : 1.2,
          fields: caves.filter(function (c) { return c.place.kind === "cliffCave"; }).map(function (c) { return c.field; })
        });
        group.add(cliff.mesh);
        api.cliffMesh = cliff.mesh;
        var plants = new Parts.Kit(THREE, mats, 555);
        cliff.spots.forEach(function (p) { plants.shrub(p[0], p[1] + 0.2, p[2], 0.45 + plants.r() * 0.75, [0xc2e2a4, 0xd6ecba, 0xbfe0ae][Math.floor(plants.r() * 3)]); });
        plants.finish(group, o.nature.geo.shrub);
        checked.x = 1e9;
      },
      refresh: function () { checked.x = 1e9; }
    };
    return api;
  }

  InselAdventure.Places = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
