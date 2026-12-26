/**
 * Insel Adventure - bodies of the animals.
 *
 * Four-legged animals are sculpted from distance fields into one skin over a
 * small skeleton (surface nets as for the player), sea animals and parrots are
 * lofted from cross sections. Geometry and materials are built once per kind
 * and shared; every animal only gets its own bones. Metres, looking along +Z,
 * feet at y = 0.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp, smooth = MathUtils.smooth;
  var tools = InselAdventure.NatureModels.textureTools, MeshTools = InselAdventure.MeshTools, smin = MeshTools.fields.smin;

  /* ---------- Shapes: E ellipsoid, C cone between two points ---------- */
  function E(bone, c, r, o) {
    return Object.assign({ bone: bone, k: 0.06, d: function (x, y, z) {
      return MeshTools.fields.ellipsoid(x, y, z, c[0], c[1], c[2], r[0], r[1], r[2]);
    } }, o);
  }
  function C(bone, a, b, ra, rb, o) {
    var dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = dx * dx + dy * dy + dz * dz, flat = o && o.flat || 1;
    return Object.assign({ bone: bone, k: 0.05, d: function (x, y, z) {
      var t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / l, 0, 1);
      return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, (z - a[2] - dz * t) * flat) / (flat > 1 ? 1.4 : 1) - mix(ra, rb, t);
    } }, o);
  }

  /* Bones: 0 rump, 1 chest, 2 neck, 3 head, 4 tail, 5 tail tip, then per leg
     (front left, front right, hind left, hind right) upper, lower, foot. */
  var LEG = { front: 6, hind: 12 };
  function leg(kind, pivot, joint, foot, r) {
    var b = LEG[kind];
    return [
      C(b, pivot, joint, r[0], r[1], { side: true, k: 0.07 }), C(b + 1, joint, [foot[0], foot[1] + 0.02, foot[2]], r[2], r[3], { side: true, k: 0.02 }),
      E(b + 2, [foot[0], r[5] || 0.03, foot[2] + r[4] * 0.35], [r[4] * 0.75, r[5] || 0.03, r[4]], { side: true, k: 0.015, hoof: true })
    ];
  }

  /* ---------- Horse coats: bay, black, chestnut, grey, white, pinto,
     palomino and buckskin, coloured by where on the body a point lies
     (mane and tail, dark points, socks, blaze, pinto patches), so one
     sculpted body serves every coat by recolouring its vertices. ------- */
  var COATS = {
    bay: { body: [0.295, 0.140, 0.058], mane: [0.042, 0.028, 0.020], points: [0.050, 0.034, 0.024], muzzle: [0.070, 0.045, 0.032] },
    black: { body: [0.048, 0.042, 0.040], mane: [0.020, 0.018, 0.016], points: [0.030, 0.027, 0.025], muzzle: [0.095, 0.078, 0.066] },
    chestnut: { body: [0.365, 0.160, 0.068], mane: [0.270, 0.105, 0.042], points: [0.330, 0.145, 0.062], muzzle: [0.150, 0.085, 0.052], socks: true, blaze: true },
    grey: { body: [0.415, 0.425, 0.435], mane: [0.150, 0.152, 0.160], points: [0.230, 0.235, 0.245], muzzle: [0.130, 0.125, 0.125], dapple: true },
    white: { body: [0.620, 0.600, 0.545], mane: [0.540, 0.515, 0.450], points: [0.575, 0.555, 0.500], muzzle: [0.430, 0.340, 0.305], paleHoof: true },
    pinto: { body: [0.295, 0.140, 0.058], mane: [0.060, 0.040, 0.028], points: [0.620, 0.600, 0.545], muzzle: [0.430, 0.340, 0.305], socks: true, blaze: true, patches: true },
    palomino: { body: [0.545, 0.355, 0.135], mane: [0.715, 0.655, 0.510], points: [0.500, 0.320, 0.120], muzzle: [0.200, 0.125, 0.075], blaze: true },
    buckskin: { body: [0.475, 0.335, 0.155], mane: [0.045, 0.032, 0.022], points: [0.055, 0.040, 0.028], muzzle: [0.075, 0.050, 0.035], dorsal: true }
  };
  var COAT_NAMES = Object.keys(COATS);
  function horseColor(coat, x, y, z, n, f) {
    var c = coat.body.slice(), ax = Math.abs(x);
    /* Paler belly, slightly darker back. */
    var belly = smooth(0.1, -0.7, n[1]) * smooth(1.25, 0.95, y);
    c = [mix(c[0], c[0] * 1.18 + 0.03, belly), mix(c[1], c[1] * 1.18 + 0.028, belly), mix(c[2], c[2] * 1.18 + 0.024, belly)];
    if (coat.dapple) {
      var dap = 0.92 + 0.13 * Math.sin(z * 14 + Math.sin(y * 11) * 2) * Math.sin(y * 16 + Math.sin(z * 9) * 2);
      c = c.map(function (q) { return q * dap; });
    }
    if (coat.patches && y > 0.55 && z < 0.85) {
      var field = Math.sin(z * 2.7 + Math.sin(y * 3.2) * 1.5) + Math.sin(y * 4.4 + 1.7) + Math.sin((z - y) * 3.6 + 0.6);
      var white = smooth(0.45, 0.85, field);
      c = [mix(c[0], 0.620, white), mix(c[1], 0.600, white), mix(c[2], 0.545, white)];
    }
    /* Dark points (or white socks) on the legs. */
    if (y < 0.68 && z > -0.95 && z < 0.75) {
      var leg = smooth(0.68, 0.34, y), target = coat.socks && y < 0.36 ? [0.620, 0.600, 0.545] : coat.points;
      c = [mix(c[0], target[0], leg), mix(c[1], target[1], leg), mix(c[2], target[2], leg)];
    }
    if (coat.dorsal && ax < 0.035 && y > 1.42 && z < 0.48) c = coat.mane.slice();
    /* Mane along the crest of the neck, forelock, and the tail. */
    var crestT = clamp(((y - 1.60) * 0.42 + (z - 0.38) * 0.58) / (0.42 * 0.42 + 0.58 * 0.58), 0, 1);
    var crestD = Math.hypot(y - (1.60 + 0.42 * crestT), z - (0.38 + 0.58 * crestT));
    if ((ax < 0.072 && crestD < 0.16 && y > 1.45) || (ax < 0.088 && z < -0.80 && y < 1.52) ||
        (ax < 0.078 && y > 1.90 && z > 0.86 && z < 1.16)) c = coat.mane.slice();
    if (coat.blaze && ax < 0.034 && z > 1.12 && y > 1.52 && y < 2.02) c = [0.620, 0.600, 0.545];
    if (z > 1.46 && y < 1.85) c = coat.muzzle.slice();
    if (y > 2.02) c = coat.mane.slice();                       /* ear tips */
    if (y < 0.088) c = coat.paleHoof ? [0.340, 0.315, 0.275] : [0.048, 0.043, 0.038];
    return c.map(function (q) { return q * (0.88 + 0.24 * f); });
  }

  var KINDS = {
    deer: {
      cell: 0.019, soft: 0.030, bounds: [-0.24, -0.01, -0.72, 0.24, 1.36, 1.02], eye: [0.052, 1.185, 0.795, 0.016],
      joints: [[0, 0.72, -0.36], [0, 0.72, 0.18], [0, 0.82, 0.44], [0, 1.15, 0.68], [0, 0.80, -0.56], [0, 0.72, -0.62]],
      front: [[0.085, 0.66, 0.34], [0.085, 0.35, 0.36], [0.085, 0.03, 0.34]], hind: [[0.09, 0.68, -0.40], [0.09, 0.38, -0.53], [0.09, 0.03, -0.47]],
      parts: function (s) {
        return [
          E(1, [0, 0.71, 0.27], [0.145, 0.195, 0.26]), E(1, [0, 0.69, -0.04], [0.150, 0.170, 0.32], { k: 0.12 }), E(0, [0, 0.73, -0.36], [0.140, 0.180, 0.22], { k: 0.12 }),
          C(2, [0, 0.79, 0.42], [0, 1.12, 0.66], 0.105, 0.066, { k: 0.12 }), E(3, [0, 1.17, 0.72], [0.060, 0.070, 0.105], { k: 0.05 }), C(3, [0, 1.15, 0.78], [0, 1.095, 0.925], 0.048, 0.030, { k: 0.05 }),
          C(3, [0.045, 1.22, 0.67], [0.145, 1.285, 0.635], 0.018, 0.030, { side: true, k: 0.02, flat: 2.2 }), C(4, [0, 0.82, -0.54], [0, 0.66, -0.64], 0.034, 0.014, { k: 0.04 })
        ].concat(leg("front", s.front[0], s.front[1], s.front[2], [0.062, 0.030, 0.026, 0.017, 0.036]), leg("hind", s.hind[0], s.hind[1], s.hind[2], [0.092, 0.030, 0.028, 0.018, 0.036]));
      },
      color: function (x, y, z, n, part, f) {
        var belly = smooth(0.62, 0.52, y) * smooth(0.2, -0.5, n[1]), c = [0.40, 0.215, 0.10];
        var dark = smooth(0.84, 0.92, y) * smooth(0.45, 0.3, z);
        c = [mix(c[0], 0.24, dark), mix(c[1], 0.13, dark), mix(c[2], 0.06, dark)];
        /* White spots in rows, white throat and rump. */
        var u = z * 9.5 + Math.sin(y * 23) * 0.35, v = y * 13, spot = smooth(0.20, 0.12, Math.hypot(u - Math.round(u), (v + (Math.round(u) & 1) * 0.5) - Math.round(v + (Math.round(u) & 1) * 0.5))) * smooth(0.60, 0.66, y) * smooth(0.89, 0.85, y) * smooth(0.46, 0.38, z);
        var white = Math.max(spot * 0.9, belly * 0.8, smooth(-0.55, -0.60, z) * smooth(0.55, 0.65, y), smooth(0.4, 0.8, z) * smooth(0, -0.6, n[1]) * (y > 0.8 ? 0.8 : 0));
        if (y < 0.45) c = [0.33, 0.20, 0.11];
        c = [mix(c[0], 0.66, white), mix(c[1], 0.60, white), mix(c[2], 0.50, white)];
        if (part.hoof || (z > 0.915 && y > 1)) c = [0.035, 0.03, 0.03];
        return c.map(function (q) { return q * (0.85 + 0.3 * f); });
      },
      gait: { walk: 1.15, run: 3.4, lift: 0.13, bob: 0.02, graze: [1.95, -0.70], alert: -0.10 }, fur: 1
    },
    boar: {
      cell: 0.018, soft: 0.034, bounds: [-0.26, -0.01, -0.66, 0.26, 0.82, 1.02], eye: [0.092, 0.535, 0.70, 0.013],
      joints: [[0, 0.48, -0.34], [0, 0.50, 0.16], [0, 0.53, 0.40], [0, 0.51, 0.58], [0, 0.55, -0.56], [0, 0.46, -0.60]],
      front: [[0.105, 0.40, 0.30], [0.105, 0.21, 0.32], [0.105, 0.03, 0.30]], hind: [[0.105, 0.42, -0.36], [0.105, 0.21, -0.46], [0.105, 0.03, -0.42]],
      parts: function (s) {
        return [
          E(1, [0, 0.50, 0.23], [0.178, 0.235, 0.29]), E(1, [0, 0.46, -0.08], [0.182, 0.200, 0.32], { k: 0.12 }), E(0, [0, 0.47, -0.36], [0.158, 0.185, 0.21], { k: 0.12 }),
          C(2, [0, 0.53, 0.38], [0, 0.51, 0.60], 0.190, 0.140, { k: 0.12 }), C(3, [0, 0.51, 0.60], [0, 0.37, 0.93], 0.128, 0.052, { k: 0.08 }), E(3, [0, 0.362, 0.955], [0.052, 0.050, 0.022], { k: 0.02, nose: true }),
          C(3, [0.075, 0.61, 0.60], [0.125, 0.72, 0.60], 0.045, 0.014, { side: true, k: 0.03, flat: 2.0 }), E(1, [0, 0.665, 0.16], [0.045, 0.085, 0.42], { k: 0.12 }), C(4, [0, 0.55, -0.55], [0, 0.36, -0.60], 0.018, 0.010, { k: 0.03 })
        ].concat(leg("front", s.front[0], s.front[1], s.front[2], [0.078, 0.042, 0.036, 0.026, 0.044]), leg("hind", s.hind[0], s.hind[1], s.hind[2], [0.100, 0.042, 0.038, 0.027, 0.044]));
      },
      color: function (x, y, z, n, part, f) {
        var c = [0.115, 0.085, 0.062], back = smooth(0.58, 0.72, y), pale = smooth(0.5, 0.9, z) * 0.5;
        c = [mix(c[0], 0.05, back), mix(c[1], 0.04, back), mix(c[2], 0.033, back)]; c = [mix(c[0], 0.22, pale), mix(c[1], 0.17, pale), mix(c[2], 0.13, pale)];
        if (y < 0.2) c = [0.05, 0.04, 0.035];
        if (part.nose) c = [0.20, 0.10, 0.085];
        return c.map(function (q) { return q * (0.65 + 0.8 * f); });
      },
      gait: { walk: 0.85, run: 2.2, lift: 0.08, bob: 0.015, graze: [0.42, 0.30], alert: -0.12 }, fur: 1.5
    },
    monkey: {
      cell: 0.0115, soft: 0.018, bounds: [-0.16, -0.01, -0.72, 0.16, 0.64, 0.46], eye: [0.024, 0.545, 0.378, 0.0085],
      joints: [[0, 0.37, -0.16], [0, 0.37, 0.10], [0, 0.42, 0.22], [0, 0.50, 0.29], [0, 0.42, -0.26], [0, 0.49, -0.45]],
      front: [[0.070, 0.36, 0.18], [0.078, 0.19, 0.15], [0.078, 0.02, 0.18]], hind: [[0.065, 0.35, -0.19], [0.080, 0.20, -0.09], [0.078, 0.02, -0.18]],
      parts: function (s) {
        return [
          E(1, [0, 0.365, 0.13], [0.088, 0.100, 0.13]), E(1, [0, 0.355, -0.03], [0.080, 0.088, 0.17], { k: 0.07 }), E(0, [0, 0.365, -0.18], [0.086, 0.092, 0.10], { k: 0.07 }),
          C(2, [0, 0.41, 0.20], [0, 0.49, 0.29], 0.066, 0.058, { k: 0.06 }), E(3, [0, 0.535, 0.31], [0.066, 0.070, 0.072], { k: 0.03 }), E(3, [0, 0.505, 0.375], [0.034, 0.031, 0.038], { k: 0.03 }), E(3, [0.068, 0.540, 0.300], [0.010, 0.024, 0.019], { side: true, k: 0.012 }),
          C(4, [0, 0.42, -0.25], [0, 0.49, -0.45], 0.022, 0.017, { k: 0.03 }), C(5, [0, 0.49, -0.45], [0, 0.39, -0.67], 0.017, 0.012, { k: 0.02 })
        ].concat(leg("front", s.front[0], s.front[1], s.front[2], [0.040, 0.024, 0.023, 0.016, 0.040, 0.016]), leg("hind", s.hind[0], s.hind[1], s.hind[2], [0.054, 0.026, 0.026, 0.017, 0.046, 0.016]));
      },
      color: function (x, y, z, n, part, f) {
        var c = [0.25, 0.185, 0.105], under = smooth(0.1, -0.6, n[1]) * (y > 0.2 ? 0.7 : 0.2);
        c = [mix(c[0], 0.46, under), mix(c[1], 0.39, under), mix(c[2], 0.29, under)];
        if (part.hoof) c = [0.10, 0.075, 0.06];
        var face = smooth(0.062, 0.045, Math.hypot(x, (y - 0.525) * 0.9)) * smooth(0.345, 0.362, z);
        c = [mix(c[0], 0.42, face), mix(c[1], 0.25, face), mix(c[2], 0.18, face)];
        return c.map(function (q) { return q * (0.75 + 0.5 * f); });
      },
      gait: { walk: 0.55, run: 1.5, lift: 0.07, bob: 0.012, graze: [0.25, 0.25], alert: -0.15 }, fur: 1.4, sits: true
    },
    iguana: {
      cell: 0.0095, soft: 0.014, bounds: [-0.24, -0.005, -0.86, 0.24, 0.27, 0.46], eye: [0.034, 0.176, 0.352, 0.0085],
      joints: [[0, 0.10, -0.14], [0, 0.10, 0.06], [0, 0.12, 0.19], [0, 0.15, 0.28], [0, 0.09, -0.26], [0, 0.06, -0.52]],
      front: [[0.065, 0.10, 0.14], [0.150, 0.115, 0.10], [0.165, 0.012, 0.17]], hind: [[0.065, 0.095, -0.17], [0.165, 0.120, -0.11], [0.175, 0.012, -0.20]],
      parts: function (s) {
        return [
          E(1, [0, 0.10, 0.04], [0.080, 0.064, 0.19]), E(0, [0, 0.092, -0.13], [0.072, 0.058, 0.13], { k: 0.05 }), C(2, [0, 0.115, 0.17], [0, 0.15, 0.29], 0.055, 0.044, { k: 0.05 }),
          E(3, [0, 0.160, 0.32], [0.041, 0.038, 0.062], { k: 0.03 }), E(3, [0, 0.150, 0.375], [0.029, 0.025, 0.046], { k: 0.025 }), E(2, [0, 0.100, 0.275], [0.009, 0.050, 0.042], { k: 0.015 }),
          E(1, [0, 0.165, 0.06], [0.006, 0.028, 0.25], { k: 0.012 }), C(4, [0, 0.088, -0.22], [0, 0.055, -0.52], 0.052, 0.027, { k: 0.05 }), C(5, [0, 0.055, -0.52], [0, 0.020, -0.84], 0.027, 0.006, { k: 0.02 })
        ].concat(leg("front", s.front[0], s.front[1], s.front[2], [0.030, 0.021, 0.019, 0.013, 0.036, 0.012]), leg("hind", s.hind[0], s.hind[1], s.hind[2], [0.040, 0.025, 0.022, 0.014, 0.046, 0.012]));
      },
      color: function (x, y, z, n, part, f) {
        var c = [0.17, 0.20, 0.095], band = z < -0.24 ? smooth(-0.2, 0.3, Math.sin(z * 42)) : smooth(0.35, 0.8, Math.sin(z * 27 + y * 20)) * 0.6, pale = smooth(0.1, -0.7, n[1]) * 0.6 + (z > 0.24 ? 0.25 : 0);
        c = [mix(c[0], 0.065, band), mix(c[1], 0.070, band), mix(c[2], 0.045, band)]; c = [mix(c[0], 0.33, pale), mix(c[1], 0.33, pale), mix(c[2], 0.20, pale)];
        return c.map(function (q) { return q * (0.6 + 0.8 * f); });
      },
      gait: { walk: 0.22, run: 0.6, lift: 0.03, bob: 0.003, graze: [0.05, 0.05], alert: -0.28 }, scales: true
    },
    /* Wild horse, about 1.6 m at the withers. The coat comes from the
       variant; the mane is a row of flattened lumps along the crest. */
    horse: {
      cell: 0.031, soft: 0.038, bounds: [-0.36, -0.01, -1.10, 0.36, 2.20, 1.72], eye: [0.082, 1.94, 1.20, 0.020],
      joints: [[0, 1.30, -0.58], [0, 1.30, 0.42], [0, 1.38, 0.66], [0, 1.90, 1.14], [0, 1.46, -0.86], [0, 1.02, -0.97]],
      front: [[0.155, 1.16, 0.50], [0.155, 0.60, 0.52], [0.155, 0.04, 0.50]], hind: [[0.165, 1.20, -0.64], [0.165, 0.64, -0.80], [0.165, 0.04, -0.68]],
      parts: function (s) {
        var list = [
          E(1, [0, 1.27, 0.30], [0.255, 0.335, 0.48]), E(1, [0, 1.24, -0.16], [0.275, 0.330, 0.50], { k: 0.14 }),
          E(0, [0, 1.29, -0.60], [0.260, 0.345, 0.34], { k: 0.14 }), E(0, [0, 1.42, -0.72], [0.195, 0.215, 0.24], { k: 0.10 }),
          E(1, [0, 1.23, 0.54], [0.225, 0.330, 0.27]), E(1, [0, 1.52, 0.38], [0.150, 0.175, 0.25], { k: 0.10 }),
          C(2, [0, 1.32, 0.60], [0, 1.78, 1.04], 0.140, 0.092, { k: 0.13 }), C(2, [0, 1.48, 0.50], [0, 1.90, 0.98], 0.125, 0.082, { k: 0.13 }),
          E(3, [0, 1.90, 1.14], [0.100, 0.135, 0.160], { k: 0.06 }), E(3, [0, 1.76, 1.16], [0.105, 0.110, 0.140], { k: 0.06 }),
          C(3, [0, 1.86, 1.20], [0, 1.66, 1.56], 0.088, 0.058, { k: 0.06 }), E(3, [0, 1.63, 1.60], [0.064, 0.070, 0.085], { k: 0.03 }),
          C(3, [0.055, 1.98, 1.02], [0.078, 2.14, 0.97], 0.033, 0.008, { side: true, k: 0.02, flat: 1.8 }),
          E(3, [0, 1.99, 1.00], [0.052, 0.085, 0.085], { k: 0.03 }),
          C(4, [0, 1.48, -0.84], [0, 1.00, -0.98], 0.070, 0.052, { k: 0.05 }), C(5, [0, 1.00, -0.98], [0, 0.42, -1.00], 0.052, 0.026, { k: 0.04 }),
          E(6, [0.155, 1.00, 0.50], [0.090, 0.260, 0.165], { side: true, k: 0.08 }),
          E(12, [0.165, 1.04, -0.62], [0.110, 0.300, 0.205], { side: true, k: 0.08 })
        ];
        for (var i = 0; i <= 8; i++) {
          var t = i / 8;
          list.push(E(2, [0, 1.62 + 0.40 * t, 0.40 + 0.56 * t], [0.033, 0.125 - 0.038 * t, 0.110], { k: 0.05 }));
        }
        return list.concat(
          leg("front", s.front[0], s.front[1], s.front[2], [0.105, 0.050, 0.044, 0.032, 0.052, 0.042]),
          leg("hind", s.hind[0], s.hind[1], s.hind[2], [0.155, 0.058, 0.047, 0.033, 0.052, 0.042]));
      },
      color: function (x, y, z, n, part, f) { return horseColor(COATS.bay, x, y, z, n, f); },
      gait: { walk: 1.95, trot: 2.7, run: 5.4, lift: 0.17, bob: 0.028, graze: [1.55, -0.42], alert: -0.14, trotPhase: [0, 0.5, 0.5, 0] },
      fur: 0.7, coats: COATS
    }
  };

  /* ---------- Coat ---------- */
  function coatTexture(THREE, seed, stretch, contrast) {
    var n = 128, data = new Uint8Array(n * n * 4);
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var v = tools.tileFbm(x / n, y / n, stretch ? 14 : 18, stretch ? 48 : 18, 3, seed), i = (y * n + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255 * clamp(1 - contrast + contrast * 2 * (v - 0.25), 0, 1); data[i + 3] = 255;
    }
    var t = tools.dataTexture(THREE, data, n, n, false);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  /* ---------- Four-legged animals ---------- */
  function sculpt(THREE, spec, seed) {
    var parts = spec.parts(spec), noise = tools.randomSource(seed), near = [], ns = [];
    for (var q = 0; q < 64; q++) ns.push(noise() * 6.28);
    function field(x, y, z) {
      var d = 1e9, a = Math.abs(x);
      for (var i = 0; i < parts.length; i++) { var p = parts[i], v = p.d(p.side ? a : x, y, z); d = d > 1e8 ? v : v - d > p.k ? d : smin(d, v, p.k); }
      return d;
    }
    /** Cheap streaky noise for the coat colour. */
    function speck(x, y, z) { return 0.5 + 0.17 * Math.sin(x * 61 + ns[0] + Math.sin(z * 23) * 2) + 0.17 * Math.sin(z * 47 + y * 71 + ns[1]) + 0.16 * Math.sin(y * 113 - z * 31 + x * 90 + ns[2]); }
    var m = MeshTools.polygonise(field, spec.bounds, spec.cell), count = m.pos.length / 3;
    var col = new Float32Array(count * 3), si = new Uint16Array(count * 4), sw = new Float32Array(count * 4), uv = new Float32Array(count * 2);
    for (var i = 0; i < count; i++) {
      var x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2], n = [m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]], total = 0, k;
      near.length = 0;
      parts.forEach(function (p) {
        var bone = p.bone + (p.side && p.bone >= 6 && x < 0 ? 3 : 0), v = Math.exp(-Math.max(0, p.d(p.side ? Math.abs(x) : x, y, z) + 0.004) / spec.soft * 2.2);
        var old = near.filter(function (o) { return o.bone === bone; })[0];
        if (old) { if (v > old.w) { old.w = v; old.part = p; } } else near.push({ bone: bone, w: v, part: p });
      });
      near.sort(function (a, b) { return b.w - a.w; });
      for (k = 0; k < 4; k++) total += near[k].w;
      for (k = 0; k < 4; k++) { si[i * 4 + k] = near[k].bone; sw[i * 4 + k] = near[k].w / total; }
      var c = spec.color(x, y, z, n, near[0].part, speck(x, y, z));
      /* Darker where legs and belly meet. */
      var ao = clamp(0.62 + 6 * field(x + n[0] * 0.06, y + n[1] * 0.06, z + n[2] * 0.06), 0.55, 1);
      col[i * 3] = c[0] * ao; col[i * 3 + 1] = c[1] * ao; col[i * 3 + 2] = c[2] * ao;
      uv[i * 2] = z * 3; uv[i * 2 + 1] = (Math.abs(n[1]) > 0.7 ? x : y) * 3;
    }
    var g = MeshTools.bufferGeometry(THREE, { position: m.pos, normal: m.nor, color: col, uv: uv, skinIndex: si, skinWeight: sw }, m.idx);
    return g;
  }
  /** Bind positions of all bones and their parents. */
  function skeletonOf(spec) {
    var at = spec.joints.slice(), parent = [-1, 0, 1, 2, 0, 4];
    [["front", 1], ["front", -1], ["hind", 1], ["hind", -1]].forEach(function (/** @type {any} */ l) {
      spec[l[0]].forEach(function (p, i) { at.push([p[0] * l[1], p[1], p[2]]); parent.push(i ? at.length - 2 : l[0] === "front" ? 1 : 0); });
    });
    return { at: at, parent: parent };
  }
  function makeBones(THREE, layout) {
    var bones = layout.at.map(function () { return new THREE.Bone(); });
    layout.at.forEach(function (p, i) {
      var up = layout.parent[i], q = up < 0 ? [0, 0, 0] : layout.at[up];
      bones[i].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      if (up >= 0) bones[up].add(bones[i]);
    });
    return bones;
  }

  /* ---------- Lofted bodies ---------- */
  function Loft() { this.pos = []; this.nor = []; this.col = []; this.uv = []; this.idx = []; }
  /** Grid of points; point(i, k) returns [x, y, z], color(i, k, p) an rgb. */
  Loft.prototype.grid = function (n, m, point, color, flip) {
    var at = this.pos.length / 3, i, k, P = [];
    for (i = 0; i <= n; i++) for (k = 0; k <= m; k++) P.push(point(i / n, k / m));
    function get(i, k) { return P[clamp(i, 0, n) * (m + 1) + clamp(k, 0, m)]; }
    for (i = 0; i <= n; i++) for (k = 0; k <= m; k++) {
      var p = get(i, k), closed = Math.hypot(get(i, 0)[0] - get(i, m)[0], get(i, 0)[1] - get(i, m)[1], get(i, 0)[2] - get(i, m)[2]) < 1e-5;
      var a = get(i + 1, k), b = get(i - 1, k), c, d, row = i;
      /* At a pole the ring has no width: take the next one. */
      if (Math.hypot(get(i, 0)[0] - get(i, m >> 1)[0], get(i, 0)[1] - get(i, m >> 1)[1], get(i, 0)[2] - get(i, m >> 1)[2]) < 1e-5) row = i ? i - 1 : 1;
      c = k === m && closed ? get(row, 1) : get(row, k + 1); d = k === 0 && closed ? get(row, m - 1) : get(row, k - 1);
      var u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [c[0] - d[0], c[1] - d[1], c[2] - d[2]], s = flip ? -1 : 1;
      var q = [(u[1] * v[2] - u[2] * v[1]) * s, (u[2] * v[0] - u[0] * v[2]) * s, (u[0] * v[1] - u[1] * v[0]) * s], l = Math.hypot(q[0], q[1], q[2]) || 1;
      this.pos.push(p[0], p[1], p[2]); this.nor.push(q[0] / l, q[1] / l, q[2] / l); this.uv.push(i / n * 3, k / m * 3);
      var t = color(i / n, k / m, p, [q[0] / l, q[1] / l, q[2] / l]); this.col.push(t[0], t[1], t[2]);
      if (i < n && k < m) { var e = at + i * (m + 1) + k, f = e + m + 1; if (flip) this.idx.push(e, e + 1, f, f, e + 1, f + 1); else this.idx.push(e, f, e + 1, e + 1, f, f + 1); }
    }
  };
  /** Fin: thin wing from root to tip; edge(t) = [front point, back point]. */
  Loft.prototype.fin = function (edge, thick, color, steps, bend) {
    this.grid(steps || 7, 12, function (t, k) {
      var e = edge(t), a = k * Math.PI * 2, c = 0.5 - 0.5 * Math.cos(a), h = thick * (1 - t * 0.85) * Math.sin(a) * Math.pow(1 - c * 0.85, 0.5), n = bend;
      return [mix(e[0][0], e[1][0], c) + n[0] * h, mix(e[0][1], e[1][1], c) + n[1] * h, mix(e[0][2], e[1][2], c) + n[2] * h];
    }, color);
  };
  Loft.prototype.geometry = function (THREE, weights) {
    var g = new THREE.BufferGeometry(), n = this.pos.length / 3, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (var i = 0; i < n; i++) { var w = weights(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]); for (var k = 0; k < w.length; k++) { si[i * 4 + k] = w[k][0]; sw[i * 4 + k] = w[k][1]; } }
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
    g.setIndex(this.idx);
    return g;
  };
  function table(rows, t) {
    for (var i = 0; i + 2 < rows.length && rows[i + 1][0] < t; i++);
    var a = rows[i], b = rows[i + 1], f = smooth(a[0], b[0], t) * 0.5 + clamp((t - a[0]) / (b[0] - a[0]), 0, 1) * 0.5;
    return a.map(function (v, k) { return mix(v, b[k], f); });
  }
  /** Weights along a chain of joints given by their coordinate. */
  function chain(stops, first) {
    return function (v) {
      for (var i = 0; i + 1 < stops.length; i++) {
        var f = (v - stops[i]) / (stops[i + 1] - stops[i]);
        if (f <= 0) return [[first + i, 1]];
        if (f < 1) return [[first + i, 1 - f], [first + i + 1, f]];
      }
      return [[first + stops.length - 1, 1]];
    };
  }
  var GREY = [0.17, 0.185, 0.19], PALE = [0.62, 0.62, 0.58], INK = [0.02, 0.022, 0.025];
  function two(top, under) { return function (t, k, p, n) { var f = smooth(-0.35, 0.05, n[1]); return [mix(under[0], top[0], f), mix(under[1], top[1], f), mix(under[2], top[2], f)]; }; }

  /** Blacktip reef shark, 1.9 m, spine from nose to tail. */
  function shark(THREE) {
    var L = new Loft(), body = two(GREY, PALE), rows = [[0, 0.004, 0.004, 0.02], [0.03, 0.045, 0.030, 0.015], [0.10, 0.092, 0.075, 0.0], [0.22, 0.125, 0.120, 0], [0.38, 0.135, 0.145, 0], [0.55, 0.105, 0.120, 0.005], [0.72, 0.060, 0.072, 0.018], [0.88, 0.030, 0.034, 0.03], [1, 0.014, 0.022, 0.035]];
    function z(t) { return 0.95 - t * 1.62; }
    L.grid(34, 18, function (t, k) { var r = table(rows, t), a = -k * Math.PI * 2; return [Math.sin(a) * r[1], Math.cos(a) * r[2] + r[3], z(t)]; }, function (t, k, p, n) {
      var c = body(t, k, p, n), y = p[1] - table(rows, t)[3];
      /* Pale stripe on the flank, gill slits, eye. */
      if (t > 0.17 && t < 0.255 && Math.abs(y) < 0.055 && Math.abs(Math.sin((t - 0.17) * 185)) > 0.86) return [0.10, 0.105, 0.105];
      return c;
    });
    function tipped(edge0) { return function (t, k, p, n) { return t > edge0 ? INK : body(t, k, p, n); }; }
    L.fin(function (t) { return [[0, 0.12 + t * 0.21, 0.24 - t * 0.17], [0, 0.11 + t * 0.21, 0.02 + t * 0.02]]; }, 0.016, tipped(0.62), 8, [1, 0, 0]);
    L.fin(function (t) { return [[0, 0.075 + t * 0.075, -0.40 - t * 0.05], [0, 0.07 + t * 0.075, -0.50 - t * 0.015]]; }, 0.007, tipped(0.6), 5, [1, 0, 0]);
    L.fin(function (t) { return [[0, -0.045 - t * 0.07, -0.38 - t * 0.06], [0, -0.045 - t * 0.07, -0.49 - t * 0.02]]; }, 0.007, tipped(0.6), 5, [1, 0, 0]);
    L.fin(function (t) { return [[0, 0.02 + t * 0.33, -0.60 - t * 0.33], [0, 0.03 + t * 0.32, -0.72 - t * 0.24]]; }, 0.014, tipped(0.72), 8, [1, 0, 0]);
    L.fin(function (t) { return [[0, 0.04 - t * 0.19, -0.60 - t * 0.14], [0, 0.04 - t * 0.18, -0.71 - t * 0.05]]; }, 0.012, tipped(0.62), 6, [1, 0, 0]);
    [1, -1].forEach(function (s) {
      L.fin(function (t) { return [[s * (0.10 + t * 0.32), -0.05 - t * 0.09, 0.42 - t * 0.24], [s * (0.09 + t * 0.32), -0.05 - t * 0.09, 0.22 - t * 0.09]]; }, 0.013, tipped(0.75), 8, [0, 1, 0]);
      L.fin(function (t) { return [[s * (0.05 + t * 0.10), -0.07 - t * 0.04, -0.12 - t * 0.09], [s * (0.05 + t * 0.10), -0.07 - t * 0.04, -0.24 - t * 0.03]]; }, 0.008, tipped(0.7), 5, [0, 1, 0]);
      L.grid(5, 8, function (t, k) { var a = t * Math.PI, b = k * Math.PI * 2; return [s * (0.075 + 0.016 * Math.cos(a)), 0.026 + 0.017 * Math.sin(a) * Math.cos(b), 0.775 + 0.017 * Math.sin(a) * Math.sin(b) * s]; }, function () { return INK; });
    });
    var spine = chain([-0.55, -0.25, 0.05, 0.32, 0.60], 0);   // counts backwards from the head
    return { geometry: L.geometry(THREE, function (x, y, z) { return spine(-z); }), layout: { at: [[0, 0, 0.55], [0, 0, 0.25], [0, 0, -0.05], [0, 0, -0.32], [0, 0, -0.60]], parent: [-1, 0, 1, 2, 3] } };
  }
  /** Reef manta, 2.9 m across. */
  function manta(THREE) {
    var L = new Loft(), top = [0.045, 0.05, 0.058], under = [0.60, 0.61, 0.59];
    [1, -1].forEach(function (s) {
      [1, -1].forEach(function (up) {
        L.grid(16, 12, function (t, k) {
          var front = 0.50 - 0.18 * t - 0.42 * Math.pow(t, 2.4), back = -0.55 + 0.12 * t + 0.34 * Math.pow(t, 0.8) - 0.12 * t * t, z = mix(front, back, k), w = Math.pow(t, 0.92) * 1.45;
          var h = 0.15 * Math.pow(1 - t, 1.7) * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(k, 0.75))), 0.7) + 0.006 * Math.sin(Math.PI * k);
          return [s * w, up * h * (up > 0 ? 1 : 0.7), z];
        }, function (t, k, p) {
          if (up < 0) return t > 0.72 ? [0.25, 0.26, 0.27] : Math.abs(p[2] - 0.12) < 0.13 && t > 0.05 && t < 0.16 && Math.sin(p[2] * 130) > 0.4 ? [0.1, 0.1, 0.1] : under;
          var patch = smooth(0.12, 0.22, t) * smooth(0.52, 0.36, t) * smooth(0.38, 0.22, Math.abs(k - 0.20));
          return [mix(top[0], 0.36, patch), mix(top[1], 0.37, patch), mix(top[2], 0.38, patch)];
        }, s * up < 0);
      });
      /* Head fins. */
      L.fin(function (t) { return [[s * (0.19 - t * 0.02), -0.01 - t * 0.03, 0.44 + t * 0.26], [s * (0.27 - t * 0.06), 0.01 - t * 0.02, 0.42 + t * 0.24]]; }, 0.02, function () { return top; }, 5, [0, 1, 0]);
    });
    L.grid(12, 6, function (t, k) { var a = -k * Math.PI * 2, r = 0.016 * (1 - t * 0.85); return [Math.sin(a) * r, Math.cos(a) * r, -0.5 - t * 1.05]; }, function () { return top; });
    var wing = chain([0.18, 0.55, 0.95], 0);
    return {
      geometry: L.geometry(THREE, function (x) { return wing(Math.abs(x)).map(function (w) { return [w[0] && x < 0 ? w[0] + 2 : w[0], w[1]]; }); }),
      layout: { at: [[0, 0, 0], [0.36, 0, 0], [0.75, 0, 0], [-0.36, 0, 0], [-0.75, 0, 0]], parent: [-1, 0, 1, 0, 3] }
    };
  }

  /** Green turtle, shell about 1 m. */
  function turtle(THREE) {
    var L = new Loft(), shell = [0.16, 0.13, 0.06], skin = [0.20, 0.20, 0.13], pale = [0.55, 0.50, 0.34];
    function outline(a) { return [0.37 * Math.sin(a) * (1 - 0.10 * Math.cos(a)), 0.50 * Math.cos(a)]; }
    L.grid(30, 56, function (t, k) { var o = outline(-k * Math.PI * 2), r = Math.sin(t * Math.PI / 2); return [o[0] * r, 0.20 * Math.pow(Math.cos(t * Math.PI / 2), 0.75), o[1] * r]; }, function (t, k, p) {
      /* Scutes with pale seams. */
      var a = p[2] * 5.2, row = Math.abs(p[0]) < 0.13, seam = row ? Math.min(Math.abs(a - Math.round(a)), Math.abs(Math.abs(p[0]) - 0.13) * 6) : Math.abs(a + 0.5 - Math.round(a + 0.5)), f = smooth(0.10, 0.02, seam), g = 0.75 + 0.4 * Math.sin(p[0] * 60 + Math.sin(p[2] * 40) * 2);
      return [mix(shell[0] * g, 0.34, f), mix(shell[1] * g, 0.29, f), mix(shell[2] * g, 0.15, f)];
    });
    L.grid(4, 28, function (t, k) { var o = outline(k * Math.PI * 2), r = Math.sin(t * Math.PI / 2); return [o[0] * r, -0.075 * Math.cos(t * Math.PI / 2), o[1] * r]; }, function () { return pale; });
    function scaled(t, k, p) { var g = Math.sin(p[0] * 95) * Math.sin(p[2] * 95 + p[1] * 40) > 0.1 ? 1 : 1.7; return [skin[0] * g, skin[1] * g, skin[2] * g]; }
    L.grid(14, 12, function (t, k) { var r = table([[0, 0.075, 0.065, 0.02], [0.35, 0.065, 0.06, 0.03], [0.6, 0.078, 0.078, 0.05], [0.85, 0.055, 0.055, 0.045], [1, 0.004, 0.008, 0.03]], t), a = k * Math.PI * 2; return [Math.sin(a) * r[1], Math.cos(a) * r[2] + r[3], 0.42 + t * 0.36]; }, scaled);
    [1, -1].forEach(function (s) {
      L.fin(function (t) { return [[s * (0.24 + t * 0.52), -0.01, 0.36 - t * t * 0.36], [s * (0.26 + t * 0.48), -0.01, 0.17 - t * 0.30 - t * t * 0.02]]; }, 0.024, scaled, 9, [0, 1, 0]);
      L.fin(function (t) { return [[s * (0.20 + t * 0.20), -0.01, -0.36 - t * 0.12], [s * (0.12 + t * 0.18), -0.01, -0.42 - t * 0.16]]; }, 0.018, scaled, 6, [0, 1, 0]);
      L.grid(4, 8, function (t, k) { var a = t * Math.PI, b = k * Math.PI * 2; return [s * (0.062 + 0.012 * Math.cos(a)), 0.105 + 0.014 * Math.sin(a) * Math.cos(b), 0.685 + 0.014 * Math.sin(a) * Math.sin(b) * s]; }, function () { return INK; });
    });
    return {
      geometry: L.geometry(THREE, function (x, y, z) {
        if (z > 0.42 && Math.abs(x) < 0.12) return [[5, smooth(0.42, 0.55, z)], [0, 1 - smooth(0.42, 0.55, z)]];
        var front = z > -0.12 && Math.abs(x) > 0.28 && y < 0.03 && y > -0.04, a = smooth(0.28, 0.52, Math.abs(x));
        if (front) return [[x > 0 ? 1 : 2, a], [0, 1 - a]];
        a = smooth(-0.42, -0.50, z);
        return a > 0 && y < 0.03 ? [[x > 0 ? 3 : 4, a], [0, 1 - a]] : [[0, 1]];
      }),
      layout: { at: [[0, 0, 0], [0.28, 0, 0.26], [-0.28, 0, 0.26], [0.18, 0, -0.38], [-0.18, 0, -0.38], [0, 0.03, 0.44]], parent: [-1, 0, 0, 0, 0, 0] }
    };
  }

  /** Scarlet macaw; wings spread along x, two joints each. */
  function macaw(THREE) {
    var L = new Loft(), red = [0.62, 0.035, 0.025], blue = [0.03, 0.12, 0.50], yellow = [0.75, 0.48, 0.03];
    L.grid(20, 12, function (t, k) { var r = table([[0, 0.006, 0.006, 0.025], [0.10, 0.036, 0.042, 0.03], [0.22, 0.046, 0.050, 0.028], [0.32, 0.042, 0.044, 0.012], [0.5, 0.062, 0.066, -0.005], [0.75, 0.048, 0.046, 0], [1, 0.016, 0.014, 0.004]], t), a = -k * Math.PI * 2; return [Math.sin(a) * r[1], Math.cos(a) * r[2] + r[3], 0.23 - t * 0.40]; },
      function (t, k, p) { return t < 0.20 && t > 0.06 && Math.abs(p[0]) > 0.026 && p[1] < 0.05 ? [0.72, 0.66, 0.60] : t > 0.85 ? blue : red; });
    /* Hooked bill. */
    L.grid(8, 8, function (t, k) { var a = -k * Math.PI * 2, r = 0.024 * Math.pow(1 - t, 0.6); return [Math.sin(a) * r * 0.7, Math.cos(a) * r + 0.036 - t * t * 0.055, 0.215 + 0.055 * Math.sin(t * 2.2)]; }, function (t) { return t > 0.7 ? INK : [0.62, 0.55, 0.42]; });
    /* Long tail feathers. */
    for (var i = -2; i <= 2; i++) (function (i) {
      L.fin(function (t) { var l = 0.50 - Math.abs(i) * 0.09, w = 0.017 * (1 - t * 0.6); return [[i * 0.010 + i * t * 0.018 - w, 0.004 - Math.abs(i) * 0.004, -0.13 - t * l], [i * 0.010 + i * t * 0.018 + w, 0.004 - Math.abs(i) * 0.004, -0.13 - t * l]]; }, 0.004, function (t) { return Math.abs(i) === 2 || t > 0.8 ? blue : red; }, 6, [0, 1, 0]);
    })(i);
    [1, -1].forEach(function (s) {
      L.fin(function (t) { return [[s * (0.035 + t * 0.47), 0.03, 0.095 + 0.035 * Math.sin(t * 2.6) - t * t * 0.09], [s * (0.035 + t * 0.43), 0.03, -0.075 - 0.035 * Math.sin(t * 3.0) - t * t * 0.03]]; }, 0.012, function (t, k, p) {
        var back = clamp((0.10 - p[2]) / 0.2, 0, 1) + t * 0.35, tip = Math.sin(p[0] * 190) > 0.86 ? 0.6 : 1, c = back < 0.42 ? red : back < 0.62 ? yellow : blue;
        return [c[0] * tip, c[1] * tip, c[2] * tip];
      }, 14, [0, 1, 0]);
      L.grid(4, 6, function (t, k) { var a = t * Math.PI, b = k * Math.PI * 2; return [s * (0.040 + 0.005 * Math.cos(a)), 0.045 + 0.006 * Math.sin(a) * Math.cos(b), 0.178 + 0.006 * Math.sin(a) * Math.sin(b) * s]; }, function () { return INK; });
    });
    return {
      geometry: L.geometry(THREE, function (x, y, z) {
        if (Math.abs(x) < 0.05 || z < -0.16) return [[0, 1]];
        var a = smooth(0.05, 0.09, Math.abs(x)), b = smooth(0.18, 0.28, Math.abs(x)), s = x > 0 ? 0 : 2;
        return [[0, 1 - a], [1 + s, a * (1 - b)], [2 + s, a * b]];
      }),
      layout: { at: [[0, 0, 0], [0.05, 0.03, 0.02], [0.23, 0.03, 0.02], [-0.05, 0.03, 0.02], [-0.23, 0.03, 0.02]], parent: [-1, 0, 1, 0, 3] }
    };
  }

  var LOFTED = { shark: shark, manta: manta, turtle: turtle, macaw: macaw };

  /* ---------- Library ---------- */
  /** Returns { make(kind, variant) } producing animals with a common shape. */
  function create(THREE, options) {
    var low = options && options.low, built = {}, Builder = InselAdventure.WreckModel.Builder;
    var fur = coatTexture(THREE, 71, true, 0.55), scales = coatTexture(THREE, 73, false, 0.6), horn = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), gloss = new THREE.MeshStandardMaterial({ color: 0x0a0706, roughness: 0.08, envMapIntensity: 1.6 });

    function quadruped(kind) {
      var spec = KINDS[kind], use = Object.assign({}, spec, { cell: spec.cell * (low ? 1.6 : 1) }), head = spec.joints[3], r = tools.randomSource(kind.length * 97);
      var made = {
        geometry: sculpt(THREE, use, 500 + kind.length), layout: skeletonOf(spec), spec: spec,
        material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: spec.scales ? 0.72 : 0.94, bumpMap: spec.scales ? scales : fur, bumpScale: spec.scales ? 1.2 : 0.55 * (spec.fur || 1), envMapIntensity: 0.4 })
      };
      function piece(draw) {
        var b = new Builder(THREE, r); draw(b, function (p) { return [p[0] - head[0], p[1] - head[1], p[2] - head[2]]; });
        var m = b.mesh(horn); return m.geometry;
      }
      made.eyes = new THREE.SphereGeometry(spec.eye[3], 10, 8);
      if (kind === "deer") made.antlers = piece(function (b, h) {
        var bone = [0.36, 0.27, 0.17];
        [1, -1].forEach(function (s) {
          b.pole([[0.030, 1.225, 0.69], [0.10, 1.36, 0.60], [0.175, 1.53, 0.57], [0.165, 1.70, 0.63], [0.12, 1.82, 0.70]].map(function (p) { return h([p[0] * s, p[1], p[2]]); }), [0.017, 0.015, 0.013, 0.010, 0.003], 7, bone);
          b.pole([[0.045, 1.25, 0.68], [0.075, 1.33, 0.78], [0.085, 1.43, 0.84]].map(function (p) { return h([p[0] * s, p[1], p[2]]); }), [0.012, 0.009, 0.003], 6, bone);
          b.pole([[0.172, 1.56, 0.58], [0.20, 1.66, 0.50], [0.19, 1.74, 0.46]].map(function (p) { return h([p[0] * s, p[1], p[2]]); }), [0.011, 0.008, 0.003], 6, bone);
        });
      });
      if (kind === "boar") made.antlers = piece(function (b, h) { [1, -1].forEach(function (s) { b.pole([[0.042, 0.355, 0.86], [0.082, 0.365, 0.875], [0.095, 0.415, 0.865]].map(function (p) { return h([p[0] * s, p[1], p[2]]); }), [0.012, 0.010, 0.002], 6, [0.70, 0.64, 0.50]); }); });
      return made;
    }
    function lofted(kind) {
      var made = LOFTED[kind](THREE);
      made.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: kind === "macaw" ? 0.7 : 0.42, side: THREE.DoubleSide, envMapIntensity: 0.6 });
      return made;
    }
    return {
      build: function (kind) { return built[kind] || (built[kind] = KINDS[kind] ? quadruped(kind) : lofted(kind)); },
      /** One sculpted body in every coat: clone and recolour the vertices. */
      coatGeometry: function (b, coatName) {
        b.coatGeometries = b.coatGeometries || {};
        if (b.coatGeometries[coatName]) return b.coatGeometries[coatName];
        var coat = b.spec.coats[coatName] || COATS.bay, g = b.geometry.clone();
        var pos = g.attributes.position, nor = g.attributes.normal, col = g.attributes.color;
        for (var i = 0; i < pos.count; i++) {
          var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
          var f = 0.5 + 0.17 * Math.sin(x * 61 + Math.sin(z * 23) * 2) + 0.17 * Math.sin(z * 47 + y * 71) + 0.16 * Math.sin(y * 113 - z * 31 + x * 90);
          var c = horseColor(coat, x, y, z, [nor.getX(i), nor.getY(i), nor.getZ(i)], f);
          var ao = 0.80 + 0.20 * smooth(-0.85, 0.25, nor.getY(i));
          col.setXYZ(i, c[0] * ao, c[1] * ao, c[2] * ao);
        }
        col.needsUpdate = true;
        return b.coatGeometries[coatName] = g;
      },
      /** variant: { size, male, tint, coat } */
      make: function (kind, variant) {
        var b = this.build(kind), root = new THREE.Group(), body = new THREE.Group(), bones = makeBones(THREE, b.layout);
        var geometry = b.spec && b.spec.coats && variant.coat ? this.coatGeometry(b, variant.coat) : b.geometry;
        var mesh = new THREE.SkinnedMesh(geometry, b.material);
        mesh.add(bones[0]); mesh.bind(new THREE.Skeleton(bones));
        mesh.castShadow = true; mesh.receiveShadow = !low;
        /* Room for every pose, so that nothing vanishes at the edge of the picture. */
        if (!b.geometry.boundingSphere) b.geometry.computeBoundingSphere();
        mesh.boundingSphere = b.geometry.boundingSphere.clone(); mesh.boundingSphere.radius *= 1.9;
        if (b.eyes) {
          var e = b.spec.eye, h = b.spec.joints[3];
          [1, -1].forEach(function (s) { var eye = new THREE.Mesh(b.eyes, gloss); eye.position.set(e[0] * s - h[0], e[1] - h[1], e[2] - h[2]); bones[3].add(eye); });
          if (b.antlers && variant.male) { var a = new THREE.Mesh(b.antlers, horn); a.castShadow = true; bones[3].add(a); }
        }
        body.add(mesh); root.add(body); root.scale.setScalar(variant.size || 1);
        return { root: root, body: body, bones: bones, mesh: mesh, rest: bones.map(function (q) { return q.position.clone(); }), spec: b.spec, kind: kind };
      }
    };
  }

  InselAdventure.AnimalModels = { create: create, KINDS: KINDS, COATS: COAT_NAMES };
})(typeof window !== "undefined" ? window : globalThis);
