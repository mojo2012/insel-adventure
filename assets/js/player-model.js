/**
 * Insel Adventure - procedural player character.
 *
 * The figure is sculpted from signed distance fields, polygonised once at
 * boot (surface nets) and skinned to a small skeleton, so limbs, clothes and
 * face are continuous surfaces that bend instead of separate primitives. No
 * asset files are needed. Units are metres, the figure looks along +Z and is
 * about 1.84 m tall; its left side is +X.
 *
 * InselAdventure.PlayerModel.create(THREE, options) returns the root group
 * and the named joints that player-animation.js moves.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp, smooth = MathUtils.smooth;
  var MeshTools = InselAdventure.MeshTools, polygonise = MeshTools.polygonise, fields = MeshTools.fields;
  var smin = fields.smin, smax = fields.smax, ellipsoid = fields.ellipsoid, cone = fields.cone, box = fields.box;

  /* ---------- Skeleton layout (bind pose) ---------- */
  var HIPS_Y = 0.96, SPINE_Y = 1.08, HEAD_Y = 1.58;
  var SHOULDER = { x: 0.182, y: 1.475, z: -0.012 };
  var HIP = { x: 0.098, y: 0.90 };
  var KNEE_Y = 0.48, ANKLE_Y = 0.095;
  var UPPER_ARM = 0.29, FOREARM = 0.26;
  var ARM_BIND = 0.75;   // arms spread in the bind pose for clean shoulders
  var B = { hips: 0, spine: 1, torso: 2, head: 3,
    armL: 4, elbowL: 5, handL: 6, armR: 7, elbowR: 8, handR: 9,
    legL: 10, kneeL: 11, footL: 12, legR: 13, kneeR: 14, footR: 15 };

  /* ---------- Distance field helpers ---------- */
  /** Catmull-Rom lookup in rows [key, v1, v2, ...] with ascending keys. */
  function curve(table, key, column) {
    var n = table.length;
    if (key <= table[0][0]) return table[0][column];
    if (key >= table[n - 1][0]) return table[n - 1][column];
    var i = 0;
    while (key > table[i + 1][0]) i++;
    var a = table[Math.max(i - 1, 0)], b = table[i], c = table[i + 1], d = table[Math.min(i + 2, n - 1)];
    var w = c[0] - b[0], t = (key - b[0]) / w;
    var m0 = (c[column] - a[column]) / (c[0] - a[0]) * w;
    var m1 = (d[column] - b[column]) / (d[0] - b[0]) * w;
    var t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * b[column] + (t3 - 2 * t2 + t) * m0 +
      (3 * t2 - 2 * t3) * c[column] + (t3 - t2) * m1;
  }
  /** Body cross-sections: rows [y, half width, front depth, back depth]. */
  function loft(table, x, y, z, grow) {
    var w = curve(table, y, 1) + grow;
    var d = curve(table, y, z > 0 ? 2 : 3) + grow;
    var k = Math.pow(Math.pow(Math.abs(x) / w, 2.35) + Math.pow(Math.abs(z) / d, 2.35), 1 / 2.35);
    return (k - 1) * Math.min(w, d);
  }

  var TORSO = [
    [0.80, 0.150, 0.095, 0.105], [0.92, 0.172, 0.105, 0.128], [1.00, 0.158, 0.103, 0.105],
    [1.08, 0.147, 0.103, 0.090], [1.18, 0.155, 0.112, 0.095], [1.30, 0.175, 0.125, 0.110],
    [1.40, 0.182, 0.120, 0.117], [1.46, 0.168, 0.098, 0.105], [1.52, 0.108, 0.066, 0.082],
    [1.57, 0.062, 0.052, 0.066]
  ];
  var JERKIN = [
    [0.70, 0.234, 0.170, 0.184], [0.82, 0.222, 0.158, 0.176], [0.92, 0.206, 0.142, 0.160],
    [1.02, 0.172, 0.126, 0.124], [1.10, 0.166, 0.126, 0.113], [1.20, 0.176, 0.136, 0.118],
    [1.32, 0.196, 0.149, 0.132], [1.40, 0.202, 0.143, 0.138], [1.46, 0.186, 0.118, 0.126],
    [1.51, 0.132, 0.084, 0.102], [1.55, 0.084, 0.070, 0.086]
  ];
  /* Leg radius from sole to hip. */
  var TROUSERS = [
    [0.34, 0.050], [0.39, 0.060], [0.43, 0.076], [0.48, 0.077], [0.56, 0.080], [0.70, 0.092], [0.84, 0.097], [0.95, 0.084]
  ];
  var BOOT = [
    [0.02, 0.046], [0.10, 0.050], [0.17, 0.053], [0.26, 0.068], [0.34, 0.077], [0.395, 0.083], [0.43, 0.089]
  ];
  /* Arm radius by distance from the shoulder. */
  var SLEEVE = [
    [0.00, 0.070], [0.08, 0.068], [0.18, 0.062], [0.27, 0.058], [0.34, 0.060], [0.42, 0.056], [0.52, 0.044]
  ];

  /* ---------- Shapes ---------- */
  function trousers(x, y, z) {
    var ax = Math.abs(x);
    var bend = 0.010 * smooth(0.75, 0.5, y);
    var r = curve(TROUSERS, y, 1);
    var ang = Math.atan2(z, ax - HIP.x);
    /* Cloth gathers at the knee and bulges above the boot. */
    var knee = Math.exp(-Math.pow((y - 0.49) / 0.09, 2));
    var folds = Math.sin(y * 95 + Math.sin(ang * 2 + 1) * 1.6) * 0.0032 * (0.25 + knee) +
      Math.sin(ang * 3 + y * 16) * 0.0028;
    var leg = (Math.hypot(ax - HIP.x, (z - bend) * 0.94) - r - folds) * 0.9;
    leg = Math.max(leg, y - 0.99);
    var pelvis = Math.max(loft(TORSO, x, y, z, 0.012), y - 1.03, 0.83 - y);
    return Math.max(smin(leg, pelvis, 0.05), 0.36 - y);
  }
  function boot(x, y, z) {
    x -= HIP.x;
    var wrinkles = Math.sin(y * 120 + Math.sin(Math.atan2(z, x) * 2) * 1.3) * 0.0022 *
      Math.exp(-Math.pow((y - 0.13) / 0.05, 2));
    var shaft = Math.max((Math.hypot(x, z + 0.008) - curve(BOOT, y, 1) - wrinkles) * 0.9, y - 0.425, 0.05 - y);
    /* Folded cuff. */
    var cuff = Math.max(Math.abs(Math.hypot(x, z + 0.008) - 0.087) - 0.010, Math.abs(y - 0.385) - 0.036);
    var foot = cone(x, y, z, 0, 0.052, -0.045, 0.006, 0.040, 0.105, 0.044, 0.044);
    foot = smin(foot, cone(x, y, z, 0.006, 0.040, 0.10, 0.002, 0.034, 0.158, 0.045, 0.034), 0.03);
    foot = smin(foot, cone(x, y, z, 0, 0.115, -0.005, 0.004, 0.060, 0.075, 0.046, 0.040), 0.04);
    var sole = Math.max(cone(x, 0, z, 0, 0, -0.048, 0.005, 0, 0.142, 0.047, 0.051), Math.abs(y - 0.011) - 0.011);
    return Math.min(smin(smin(shaft, foot, 0.035), Math.max(cuff, -1), 0.008), sole);
  }
  function boots(x, y, z) { return Math.max(boot(x, y, z), 0.001 - y); }
  function jerkin(x, y, z) {
    var ang = Math.atan2(x, z);
    var skirt = smooth(1.0, 0.72, y);
    var d = loft(JERKIN, x, y, z, 0);
    d -= skirt * (0.007 * Math.sin(ang * 7 + 0.6) + 0.004 * Math.sin(ang * 13 + y * 9));
    /* Creases above the belt. */
    d -= 0.0035 * Math.sin(y * 85 + Math.cos(ang * 2) * 2.2) * Math.exp(-Math.pow((y - 1.10) / 0.055, 2));
    /* Panel seams, front opening and slits in the skirt. */
    var seam = Math.min(Math.abs(Math.abs(x) - 0.105 - (y - 1.2) * 0.12), 1);
    if (y > 1.05) d += 0.004 * Math.exp(-Math.pow(seam / 0.006, 2));
    d += 0.007 * Math.exp(-Math.pow(x / 0.006, 2)) * (z > 0 ? 1 : 0.35);
    var slit = Math.abs(x) - 0.002 - 0.10 * Math.max(0, 0.93 - y);
    d = smax(d, -Math.max(slit, (y - 0.94) * 0.3), 0.008);
    /* Raised hem and collar. */
    d -= 0.005 * smooth(0.012, 0.004, Math.abs(y - 0.742));
    d = smax(d, 0.735 - y, 0.006);
    /* Open V-neck. */
    var neck = cone(x, y, z, 0, 1.60, 0.03, 0, 1.43, 0.150, 0.080, 0.012);
    d = smax(d, -neck, 0.012);
    return Math.max(d, y - 1.535);
  }
  function shirtBody(x, y, z) {
    var d = loft(TORSO, x, y, z, 0.007);
    /* Loose linen collar. */
    d = smin(d, Math.max(Math.abs(Math.hypot(x, (z + 0.012) * 1.05) - 0.073 - (y - 1.52) * 0.18) - 0.007,
      Math.abs(y - 1.525) - 0.026), 0.02);
    var open = cone(x, y, z, 0, 1.60, 0.085, 0, 1.435, 0.128, 0.050, 0.010);
    return Math.max(smax(d, -open, 0.008), 1.28 - y);
  }
  /* Arm shapes live in arm space: shoulder at the origin, hanging along -Y. */
  function sleeve(x, y, z) {
    var t = -y, ang = Math.atan2(z, x);
    var elbow = Math.exp(-Math.pow((t - UPPER_ARM) / 0.075, 2));
    var folds = Math.sin(t * 105 + Math.sin(ang * 2) * 1.8) * 0.0034 * (0.35 + elbow) +
      Math.sin(ang * 3 + t * 21) * 0.0028;
    var d = (Math.hypot(x, z) - curve(SLEEVE, t, 1) - folds) * 0.9;
    if (t < 0) d = Math.hypot(x, y, z) - 0.070;
    return Math.max(d, t - 0.40);
  }
  function bracer(x, y, z) {
    var t = -y;
    var r = mix(0.053, 0.0385, smooth(0.36, 0.54, t));
    var rim = 0.004 * (Math.exp(-Math.pow((t - 0.368) / 0.006, 2)) + Math.exp(-Math.pow((t - 0.532) / 0.006, 2)));
    var strap = 0.0035 * (smooth(0.011, 0.007, Math.abs(t - 0.41)) + smooth(0.011, 0.007, Math.abs(t - 0.49)));
    return Math.max(Math.hypot(x, z) - r - rim - strap, 0.36 - t, t - 0.54);
  }
  /** Layered leather shoulder guard. */
  function pauldron(x, y, z) {
    var d = 1;
    for (var i = 0; i < 3; i++) {
      var shell = Math.abs(ellipsoid(x, y, z, 0.002, -0.012 - i * 0.034, 0, 0.083 - i * 0.002, 0.086, 0.090 - i * 0.002)) - 0.0080;
      var band = Math.max(-(y + 0.052 + i * 0.034) , y - 0.10 + i * 0.075);
      d = Math.min(d, Math.max(shell, band, -0.030 - x + (y + 0.05) * -0.35));
    }
    return d;
  }
  /** Hand; curl 1 closes the fist around a handle along Z. */
  function hand(x, y, z, curl) {
    var d = cone(x, y, z, 0, -0.53, 0, 0, -0.575, 0, 0.0265, 0.027);
    d = smin(d, ellipsoid(x, y, z, 0.001, -0.605, 0.002, 0.0175, 0.045, 0.040), 0.025);
    var cx = -0.022, cy = -0.658;
    for (var f = 0; f < 4; f++) {
      var fz = 0.030 - f * 0.0195;
      var len = [0.94, 1.04, 1.0, 0.86][f];
      var px, py, qx, qy, fd = 1;
      if (curl > 0.5) {
        var ang = 0.85;
        px = cx + Math.cos(ang) * 0.029; py = cy + Math.sin(ang) * 0.029;
        for (var j = 0; j < 3; j++) {
          ang -= [1.35, 1.25, 1.0][j];
          qx = cx + Math.cos(ang) * 0.030; qy = cy + Math.sin(ang) * 0.030;
          fd = Math.min(fd, cone(x, y, z, px, py, fz, qx, qy, fz, 0.0105 - j * 0.0008, 0.0097 - j * 0.0008));
          px = qx; py = qy;
        }
      } else {
        px = 0.004; py = -0.638;
        var dir = 0.12 + f * 0.05;
        for (var k = 0; k < 3; k++) {
          var l = [0.040, 0.027, 0.020][k] * len;
          qx = px - Math.sin(dir) * l; qy = py - Math.cos(dir) * l;
          fd = Math.min(fd, cone(x, y, z, px, py, fz, qx, qy, fz * 0.97, 0.0100 - k * 0.0010, 0.0090 - k * 0.0010));
          px = qx; py = qy; dir += 0.42;
        }
      }
      d = smin(d, fd, 0.010);
    }
    var thumb = curl > 0.5
      ? Math.min(cone(x, y, z, -0.006, -0.585, 0.032, -0.036, -0.618, 0.043, 0.0145, 0.0115),
          cone(x, y, z, -0.036, -0.618, 0.043, -0.056, -0.650, 0.030, 0.0115, 0.0092))
      : Math.min(cone(x, y, z, -0.004, -0.580, 0.030, -0.018, -0.622, 0.055, 0.0140, 0.0112),
          cone(x, y, z, -0.018, -0.622, 0.055, -0.024, -0.655, 0.058, 0.0112, 0.0088));
    return smin(d, thumb, 0.012);
  }

  /* Head shapes use coordinates relative to the head joint. */
  function skull(x, y, z, grow) {
    return smin(ellipsoid(x, y, z, 0, 0.158, -0.012, 0.0755 + grow, 0.097 + grow, 0.097 + grow),
      ellipsoid(x, y, z, 0, 0.096, 0.022, 0.0625 + grow, 0.092 + grow, 0.070 + grow), 0.04);
  }
  function head(x, y, z) {
    y -= HEAD_Y;
    var ax = Math.abs(x);
    var d = skull(x, y, z, 0);
    /* Jaw, chin, cheekbones and brow. */
    d = smin(d, cone(ax, y, z, 0.050, 0.062, 0.002, 0.014, 0.022, 0.066, 0.020, 0.018), 0.030);
    d = smin(d, ellipsoid(x, y, z, 0, 0.020, 0.074, 0.021, 0.016, 0.017), 0.022);
    d = smin(d, ellipsoid(ax, y, z, 0.045, 0.101, 0.058, 0.020, 0.012, 0.022), 0.025);
    d = smin(d, cone(ax, y, z, 0.008, 0.147, 0.086, 0.045, 0.149, 0.064, 0.0085, 0.0085), 0.018);
    /* Eye sockets, then lids around the eyeball. */
    d = smax(d, -ellipsoid(ax, y, z, 0.031, 0.128, 0.098, 0.018, 0.0125, 0.019), 0.014);
    var lid = ellipsoid(ax, y, z, 0.031, 0.128, 0.0735, 0.0170, 0.0148, 0.0148);
    lid = smax(lid, -ellipsoid(ax, y, z, 0.031, 0.1268, 0.092, 0.0134, 0.0041, 0.016), 0.002);
    d = smin(d, lid, 0.005);
    /* Nose. */
    d = smin(d, cone(x, y, z, 0, 0.140, 0.087, 0, 0.103, 0.109, 0.0065, 0.0095), 0.014);
    d = smin(d, ellipsoid(ax, y, z, 0.0105, 0.0985, 0.099, 0.0080, 0.0070, 0.0100), 0.007);
    d = smax(d, -ellipsoid(ax, y, z, 0.0065, 0.0915, 0.1045, 0.0034, 0.0035, 0.0050), 0.003);
    /* Lips. */
    d = smin(d, ellipsoid(ax, y, z, 0.006, 0.0692, 0.0870, 0.0185, 0.0040, 0.0075), 0.007);
    d = smin(d, ellipsoid(x, y, z, 0, 0.0605, 0.0862, 0.0185, 0.0046, 0.0080), 0.008);
    d = smax(d, -cone(ax, y, z, 0, 0.0648, 0.0980, 0.024, 0.0640, 0.0850, 0.0020, 0.0012), 0.003);
    /* Ears. */
    var ex = ax - 0.0765, ey = y - 0.113, ez = z + 0.010 + ey * 0.25;
    var ear = ellipsoid(ex - ez * -0.35, ey, ez, 0, 0, 0, 0.0075, 0.031, 0.0185);
    ear = smax(ear, -ellipsoid(ex, ey, ez, 0.010, 0.004, 0.003, 0.0075, 0.019, 0.010), 0.004);
    d = smin(d, ear, 0.007);
    /* Neck with sternomastoid and Adam's apple. */
    var neck = cone(x, y, z, 0, -0.12, -0.022, 0, 0.055, -0.018, 0.060, 0.053);
    neck = smin(neck, cone(ax, y, z, 0.056, 0.055, -0.022, 0.014, -0.075, 0.040, 0.012, 0.009), 0.02);
    neck = smin(neck, ellipsoid(x, y, z, 0, -0.022, 0.034, 0.010, 0.014, 0.010), 0.014);
    return smin(d, neck, 0.024);
  }
  function hairNoise(x, y, z) {
    /* Strands run from the forehead back and down to the nape. */
    var a = Math.atan2(x, Math.max(y, 0.12) - 0.05);
    return Math.sin(a * 23 + Math.sin(z * 34) * 1.1) * 0.0026 +
      Math.sin(a * 47 + z * 28 + 2) * 0.0014 + Math.sin(a * 9 + z * 18) * 0.0022;
  }
  /* Front limit (z) of the hair by height above the head joint. */
  var HAIRLINE = [
    [0.03, -0.035], [0.08, -0.030], [0.105, -0.010], [0.125, 0.024], [0.155, 0.040],
    [0.185, 0.058], [0.205, 0.084], [0.225, 0.130]
  ];
  function hair(x, y, z) {
    y -= HEAD_Y;
    var ax = Math.abs(x);
    var n = hairNoise(x, y, z);
    var d = skull(x, y, z, 0.0125) - n;
    /* Volume on the crown and shaggy lengths down to the collar. */
    d = smin(d, ellipsoid(x, y, z, 0, 0.200, 0.008, 0.066, 0.064, 0.084) - n, 0.03);
    d = smin(d, ellipsoid(x, y, z, 0, 0.070, -0.066, 0.068 + Math.sin(y * 70) * 0.002, 0.100, 0.042) - n * 1.4, 0.03);
    d = smin(d, cone(ax, y, z, 0.074, 0.160, -0.022, 0.066, 0.040, -0.052, 0.018, 0.012) - n, 0.022);
    /* Hairline: free forehead, temples and ears. */
    d = smax(d, (z - curve(HAIRLINE, y, 1) - Math.sin(x * 190) * 0.003) * 0.8, 0.010);
    var tips = -0.022 + 0.010 * Math.sin(x * 95) + 0.006 * Math.sin(x * 210 + 1);
    return Math.max(d, tips - y);
  }
  function beard(x, y, z) {
    y -= HEAD_Y;
    var ax = Math.abs(x);
    var n = Math.sin(x * 420 + y * 60) * 0.0009 + Math.sin(x * 260 - y * 180) * 0.0009;
    /* Cheek line, neck line, free lips; the moustache joins the beard. */
    var top = 0.050 + ax * 0.06 + smooth(0.040, -0.002, z) * 0.068;
    var under = 0.002 - y + (0.03 - z) * 0.12;
    var region = Math.max(y - top, under, -0.034 - z);
    var moustache = Math.max(Math.abs(y - 0.0825 + ax * 0.45) - 0.0115, ax - 0.040, 0.05 - z);
    var corner = Math.max(Math.abs(ax - 0.034) - 0.008, Math.abs(y - 0.057) - 0.018, 0.03 - z);
    region = Math.min(region, moustache, corner);
    region = Math.max(region, -ellipsoid(x, y, z, 0, 0.0630, 0.095, 0.0200, 0.0065, 0.03));
    /* Fade under the skin at the edges instead of ending in a step. */
    var d = head(x, y + HEAD_Y, z) - mix(0.0052 - 0.0022 * smooth(0.05, 0.10, y), -0.0030, smooth(-0.010, 0.001, region)) - n;
    return smin(d, ellipsoid(x, y, z, 0, 0.012, 0.073, 0.022, 0.020, 0.019) - n, 0.02);
  }
  function brows(x, y, z) {
    y -= HEAD_Y;
    var ax = Math.abs(x);
    return cone(ax, y, z, 0.014, 0.1465, 0.0940, 0.040, 0.1505, 0.0800, 0.0046, 0.0038) +
      Math.sin(ax * 500 + y * 300) * 0.0004;
  }

  /* Belt, straps, pouches and pack. */
  function belt(x, y, z) {
    return Math.max(Math.abs(loft(JERKIN, x, 1.02, z, 0.007)) - 0.0065, Math.abs(y - 1.02 - z * 0.03) - 0.025);
  }
  function strapPlane(x, y, z) {
    return Math.abs((x * 0.80 + (y - 1.27) * 0.60)) - 0.021;
  }
  function baldric(x, y, z) {
    var d = Math.max(Math.abs(loft(JERKIN, x, y, z, 0.007)) - 0.0060, strapPlane(x, y, z), 1.0 - y, y - 1.50);
    return Math.max(d, -0.02 - z);
  }
  function pouches(x, y, z) {
    var d = box(x, y, z, 0.158, 0.940, 0.108, 0.040, 0.050, 0.030, 0.016);
    d = Math.min(d, box(x, y, z, 0.158, 0.968, 0.114, 0.043, 0.026, 0.031, 0.012));
    d = Math.min(d, box(x, y, z, -0.112, 0.955, -0.158, 0.036, 0.042, 0.026, 0.015));
    return Math.min(d, box(x, y, z, -0.112, 0.978, -0.162, 0.039, 0.022, 0.027, 0.011));
  }
  function pack(x, y, z) {
    var sag = 0.012 * Math.sin(y * 24 + 1) * Math.cos(x * 9);
    var d = box(x, y, z + sag * 0.4, 0, 1.235, -0.198, 0.128 - (y - 1.2) * 0.10, 0.150, 0.074, 0.045) - 0.003 * Math.sin(x * 50) * Math.cos(y * 37);
    /* Flap over the top and two buckled straps. */
    var flap = box(x, y, z, 0, 1.325, -0.205, 0.128, 0.072, 0.082, 0.040);
    d = Math.min(d, flap);
    var straps = Math.max(Math.min(d, 1) - 0.007, Math.abs(Math.abs(x) - 0.070) - 0.012);
    return Math.min(d, straps);
  }
  function bedroll(x, y, z) {
    var r = Math.hypot(y - 1.435, z + 0.205), ang = Math.atan2(y - 1.435, z + 0.205);
    var tie = Math.exp(-Math.pow((Math.abs(x) - 0.095) / 0.010, 2));
    var d = r - 0.056 - 0.003 * Math.sin(ang * 3 + x * 14) + tie * 0.009;
    /* Spiral on the end faces. */
    return smax(d, Math.abs(x) - 0.190 + 0.006 * Math.sin(r * 330 + ang), 0.012);
  }
  function rollTies(x, y, z) {
    return Math.max(Math.abs(Math.hypot(y - 1.435, z + 0.205) - 0.054) - 0.005, Math.abs(Math.abs(x) - 0.095) - 0.009);
  }
  /** Rough whole-body field, only used to bake ambient occlusion. */
  function occluder(x, y, z) {
    var ax = Math.abs(x);
    var d = Math.max(loft(JERKIN, x, y, z, 0), 0.74 - y, y - 1.53);
    d = Math.min(d, cone(ax, y, z, HIP.x, 0.9, 0, HIP.x, 0.1, 0, 0.09, 0.055));
    d = Math.min(d, skull(x, y - HEAD_Y, z, 0.004), cone(x, y, z, 0, 1.46, -0.02, 0, 1.62, -0.018, 0.058, 0.053));
    d = Math.min(d, cone(ax, y, z, SHOULDER.x, SHOULDER.y, 0,
      SHOULDER.x + Math.sin(ARM_BIND) * 0.6, SHOULDER.y - Math.cos(ARM_BIND) * 0.6, 0, 0.068, 0.035));
    return Math.min(d, box(x, y, z, 0, 1.25, -0.20, 0.125, 0.16, 0.075, 0.04));
  }

  /* ---------- Skin weights: fill w with [bone, weight, ...] ---------- */
  function torsoWeights(x, y, z) {
    var up = smooth(0.98, 1.16, y);
    var arm = smooth(0.12, 0.23, Math.abs(x)) * smooth(1.28, 1.42, y) * 0.55;
    var neck = smooth(1.50, 1.58, y) * smooth(0.12, 0.07, Math.abs(x)) * 0.5;
    var rest = up * (1 - arm - neck);
    return [B.hips, 1 - up, B.torso, rest, x > 0 ? B.armL : B.armR, up * arm, B.head, up * neck];
  }
  function skirtWeights(x, y, z) {
    if (y > 0.98) return torsoWeights(x, y, z);
    var leg = smooth(0.98, 0.76, y) * 0.80;
    var left = smooth(-0.07, 0.07, x);
    return [B.hips, 1 - leg, B.legL, leg * left, B.legR, leg * (1 - left)];
  }
  function legWeights(x, y) {
    var leg = smooth(1.0, 0.80, y);
    var knee = smooth(KNEE_Y + 0.06, KNEE_Y - 0.06, y);
    var left = smooth(-0.025, 0.025, x);
    var side = left > 0.5 ? 1 : 0;
    if (y > 0.80) return [B.hips, 1 - leg, B.legL, leg * left, B.legR, leg * (1 - left)];
    return [side ? B.legL : B.legR, 1 - knee, side ? B.kneeL : B.kneeR, knee];
  }
  function bootWeights(x, y, z) {
    var foot = smooth(0.16, 0.075, y - z * 0.25);
    return [B.kneeL, 1 - foot, B.footL, foot];
  }
  function armWeights(x, y) {
    var t = -y;
    var elbow = smooth(UPPER_ARM - 0.055, UPPER_ARM + 0.055, t);
    var wrist = smooth(0.53, 0.57, t);
    var root = smooth(0.05, -0.06, t) * 0.4;
    return [B.torso, root, B.armL, (1 - elbow) * (1 - root), B.elbowL, elbow * (1 - wrist), B.handL, wrist];
  }
  function pauldronWeights(x, y) { return [B.torso, 0.45, B.armL, 0.55]; }
  function headWeights(x, y) {
    var h = smooth(1.50, 1.60, y);
    return [B.torso, 1 - h, B.head, h];
  }
  function rigid(bone) { return function () { return [bone, 1]; }; }
  var MIRROR_BONE = {};
  [["armL", "armR"], ["elbowL", "elbowR"], ["handL", "handR"], ["legL", "legR"],
    ["kneeL", "kneeR"], ["footL", "footR"]].forEach(function (p) {
    MIRROR_BONE[B[p[0]]] = B[p[1]]; MIRROR_BONE[B[p[1]]] = B[p[0]];
  });

  /* ---------- Colours (sRGB hex mixed in linear space) ---------- */
  function palette(THREE) {
    function c(hex) { var k = new THREE.Color(hex); return [k.r, k.g, k.b]; }
    function blend(a, b, t) { return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]; }
    var skin = c(0xc08a66), red = c(0xa85c48), lip = c(0x8f5a45), shade = c(0x7a5340), stubble = c(0x5d4637);
    var linen = c(0xb9aa8a), linenDirt = c(0x857558);
    var jerk = c(0x87593a), jerkWorn = c(0xb08253), jerkDark = c(0x553823);
    var pants = c(0x635e4b), pantsDirt = c(0x463d2f), bootC = c(0x62432c), sole = c(0x1d1713);
    var strap = c(0x523622), packC = c(0x82693f), roll = c(0x74815c), hairC = c(0x452e20), hairLight = c(0x745237);
    function blotch(x, y, z) {
      return 0.5 + 0.25 * Math.sin(x * 31 + Math.sin(y * 23) * 2) + 0.25 * Math.sin(y * 37 + Math.sin(z * 29 + x * 11) * 2);
    }
    return {
      head: function (x, y, z) {
        var hy = y - HEAD_Y, ax = Math.abs(x), k = blend(skin, shade, blotch(x * 2, y * 2, z * 2) * 0.10);
        k = blend(k, red, 0.35 * Math.exp(-(Math.pow((ax - 0.042) / 0.018, 2) + Math.pow((hy - 0.092) / 0.018, 2))));
        k = blend(k, red, z > 0.09 ? 0.35 * Math.exp(-Math.pow((hy - 0.103) / 0.014, 2) - Math.pow(ax / 0.016, 2)) : 0);
        k = blend(k, shade, z > 0.05 ? 0.55 * Math.exp(-(Math.pow((ax - 0.031) / 0.017, 2) + Math.pow((hy - 0.124) / 0.012, 2))) : 0);
        k = blend(k, stubble, 0.5 * smooth(0.085, 0.05, hy - ax * 0.45) * smooth(-0.03, 0.01, hy) * smooth(-0.03, 0.02, z));
        if (z > 0.075) k = blend(k, lip, 0.7 * smooth(0.0100, 0.0065, Math.hypot(ax * 0.36, hy - 0.0648)));
        return k;
      },
      hand: function (x, y, z) { return blend(skin, red, 0.25 * smooth(-0.62, -0.68, y) + 0.1 * blotch(x * 3, y * 3, z * 3)); },
      linen: function (x, y, z) { return blend(linen, linenDirt, blotch(x, y, z) * 0.5); },
      jerkin: function (x, y, z, n) {
        var k = blend(jerk, jerkDark, blotch(x, y, z) * 0.45);
        k = blend(k, jerkWorn, 0.6 * smooth(0.765, 0.745, y));
        return blend(k, jerkDark, 0.7 * Math.exp(-Math.pow((Math.abs(x) - 0.105 - (y - 1.2) * 0.12) / 0.007, 2)) * (y > 1.05 ? 1 : 0) +
          0.8 * Math.exp(-Math.pow(x / 0.008, 2)));
      },
      guard: function (x, y, z) { return blend(jerkDark, jerkWorn, 0.15 + 0.35 * blotch(x * 2, y * 2, z * 2)); },
      pants: function (x, y, z) { return blend(pants, pantsDirt, clamp(blotch(x, y, z) * 0.5 + 0.5 * smooth(0.6, 0.4, y), 0, 1)); },
      boot: function (x, y, z) {
        var k = blend(bootC, jerkDark, blotch(x * 2, y * 2, z) * 0.5);
        if (y > 0.345) k = blend(k, jerkWorn, 0.55);
        return y < 0.023 ? sole : blend(k, pantsDirt, 0.5 * smooth(0.08, 0.03, y));
      },
      strap: function (x, y, z) { return blend(strap, jerkWorn, blotch(x * 2, y * 2, z * 2) * 0.22); },
      pack: function (x, y, z) {
        var k = blend(packC, jerkDark, blotch(x, y, z) * 0.4);
        return Math.abs(Math.abs(x) - 0.070) < 0.014 && z < -0.15 ? strap : k;
      },
      roll: function (x, y, z) { return blend(roll, pantsDirt, blotch(x, y, z) * 0.4 + (Math.sin(x * 60) > 0.8 ? 0.3 : 0)); },
      hair: function (x, y, z) {
        var n = hairNoise(x, y - HEAD_Y, z) / 0.0066;
        return blend(hairC, hairLight, clamp(0.35 + n * 0.55, 0, 1));
      },
      beard: function (x, y, z) { return blend(hairC, hairLight, 0.25 + 0.25 * Math.sin(x * 420 + y * 60)); }
    };
  }

  /* ---------- Materials ---------- */
  /** Tileable grey height textures for skin, cloth, leather and hair. */
  function detailTexture(THREE, kind) {
    var size = 256, data = new Uint8Array(size * size * 4), TAU = Math.PI * 2;
    var seed = 7;
    function rnd() { seed = seed * 16807 % 2147483647; return seed / 2147483647; }
    function lattice(n) {
      var g = [];
      for (var i = 0; i < n * n; i++) g.push(rnd());
      return function (u, v) {
        var x = u * n, y = v * n, x0 = Math.floor(x), y0 = Math.floor(y);
        var fx = smooth(0, 1, x - x0), fy = smooth(0, 1, y - y0);
        function at(a, b) { return g[(a % n) + (b % n) * n]; }
        return mix(mix(at(x0, y0), at(x0 + 1, y0), fx), mix(at(x0, y0 + 1), at(x0 + 1, y0 + 1), fx), fy);
      };
    }
    var points = [], cells = 14;
    for (var p = 0; p < cells * cells; p++) points.push([rnd(), rnd()]);
    /** Distance to the nearest cell border: leather grain. */
    function grain(u, v) {
      var x = u * cells, y = v * cells, x0 = Math.floor(x), y0 = Math.floor(y), a = 9, b = 9;
      for (var j = -1; j <= 1; j++) for (var i = -1; i <= 1; i++) {
        var q = points[(x0 + i + cells) % cells + (y0 + j + cells) % cells * cells];
        var d = Math.hypot(x0 + i + q[0] - x, y0 + j + q[1] - y);
        if (d < a) { b = a; a = d; } else if (d < b) b = d;
      }
      return smooth(0, 0.35, b - a);
    }
    var coarse = lattice(8), mid = lattice(32), fine = lattice(128);
    for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) {
      var u = x / size, v = y / size, h;
      if (kind === "cloth") {
        var warp = Math.sin(u * TAU * 32), weft = Math.sin(v * TAU * 32);
        h = 0.5 + 0.22 * (warp * weft > 0 ? Math.abs(warp) : -Math.abs(weft)) + (mid(u, v) - 0.5) * 0.3 + (coarse(u, v) - 0.5) * 0.3;
      } else if (kind === "leather") {
        h = 0.25 + grain(u, v) * 0.35 + mid(u, v) * 0.15 + coarse(u, v) * 0.25;
      } else {
        h = 0.3 + fine(u, v) * 0.25 + mid(u, v) * 0.2 + coarse(u, v) * 0.15;
      }
      var o = (y * size + x) * 4;
      data[o] = data[o + 1] = data[o + 2] = clamp(h, 0, 1) * 255; data[o + 3] = 255;
    }
    var tex = new THREE.DataTexture(data, size, size);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }
  /**
   * Standard material with triplanar detail in bind-pose space, so the grain
   * sticks to the surface while it bends and no UV layout is needed.
   */
  /* What is closer to the camera than this is the own head, seen from inside.
     Only the picture leaves it out: the shadow keeps its head. */
  var OWN_HEAD = "#include <clipping_planes_fragment>\nif (dot(vViewPosition, vViewPosition) < 0.085) discard;";
  function besideOwnHead(material) {
    material.onBeforeCompile = function (shader) { shader.fragmentShader = shader.fragmentShader.replace("#include <clipping_planes_fragment>", OWN_HEAD); };
    material.customProgramCacheKey = function () { return "player-head"; };
    return material;
  }
  function detailMaterial(THREE, options) {
    var m = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: options.roughness, metalness: 0,
      side: options.doubleSide ? THREE.DoubleSide : THREE.FrontSide
    });
    m.onBeforeCompile = function (shader) {
      shader.uniforms.uDetail = { value: options.texture };
      shader.uniforms.uDetailParams = {
        value: new THREE.Vector4(options.scale, options.contrast, options.bump, options.rim || 0)
      };
      shader.vertexShader = "varying vec3 vBindPos;\nvarying vec3 vBindNormal;\n" +
        shader.vertexShader.replace("#include <begin_vertex>",
          "#include <begin_vertex>\nvBindPos = position;\nvBindNormal = normal;");
      shader.fragmentShader = [
        "varying vec3 vBindPos;", "varying vec3 vBindNormal;",
        "uniform sampler2D uDetail;", "uniform vec4 uDetailParams;",
        "float detailHeight() {",
        "  vec3 w = pow(abs(normalize(vBindNormal)), vec3(4.0)); w /= w.x + w.y + w.z;",
        "  vec3 p = vBindPos * uDetailParams.x;",
        "  return texture2D(uDetail, p.zy).r * w.x + texture2D(uDetail, p.xz).r * w.y + texture2D(uDetail, p.xy).r * w.z;",
        "}\n"].join("\n") + shader.fragmentShader
        .replace("#include <clipping_planes_fragment>", OWN_HEAD)
        .replace("#include <color_fragment>", [
          "#include <color_fragment>",
          "float detailH = detailHeight();",
          "diffuseColor.rgb *= 1.0 + (detailH - 0.5) * uDetailParams.y;"].join("\n"))
        .replace("#include <roughnessmap_fragment>", [
          "#include <roughnessmap_fragment>",
          "roughnessFactor = clamp(roughnessFactor + (0.5 - detailH) * 0.35, 0.05, 1.0);"].join("\n"))
        .replace("#include <normal_fragment_maps>", [
          "#include <normal_fragment_maps>",
          "{",
          "  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);",
          "  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);",
          "  float det = dot(sx, r1);",
          "  vec3 g = sign(det) * (dFdx(detailH) * r1 + dFdy(detailH) * r2) * uDetailParams.z;",
          "  normal = normalize(abs(det) * normal - g);",
          "}"].join("\n"))
        /* Soft fuzz or subsurface-like light at grazing angles. */
        .replace("#include <opaque_fragment>", [
          "outgoingLight += diffuseColor.rgb * uDetailParams.w *",
          "  pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0) * (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse);",
          "#include <opaque_fragment>"].join("\n"));
    };
    m.customProgramCacheKey = function () { return "player-detail"; };
    return m;
  }

  /* ---------- Tools ---------- */
  /** Tool with its handle along Y and the grip near the origin. */
  function createTool(THREE, type) {
    var g = new THREE.Group();
    var wood = new THREE.MeshStandardMaterial({ color: 0x80603c, roughness: 0.8 });
    var wrap = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.9 });
    var steel = new THREE.MeshStandardMaterial({ color: 0x8b9094, roughness: 0.42, metalness: 0.45 });
    var iron = new THREE.MeshStandardMaterial({ color: 0x74787b, roughness: 0.62, metalness: 0.4 });
    function add(geo, material, x, y, z, rx, ry, rz) {
      var m = new THREE.Mesh(geo, material);
      m.position.set(x || 0, y || 0, z || 0);
      m.rotation.set(rx || 0, ry || 0, rz || 0);
      m.castShadow = true;
      g.add(m);
      return m;
    }
    /** Gently curved oval handle; points are [y, z, radius]. */
    function handle(points) {
      var rings = 24, sides = 10, pos = [], idx = [];
      var table = points.map(function (p) { return p; });
      for (var i = 0; i <= rings; i++) {
        var y = mix(points[0][0], points[points.length - 1][0], i / rings);
        var z = curve(table, y, 1), r = curve(table, y, 2);
        for (var s = 0; s < sides; s++) {
          var a = s / sides * Math.PI * 2;
          pos.push(Math.cos(a) * r * 0.8, y, z + Math.sin(a) * r * 1.15);
          if (i < rings) {
            var n = (s + 1) % sides, o = i * sides;
            idx.push(o + s, o + s + sides, o + n, o + n, o + s + sides, o + n + sides);
          }
        }
      }
      for (var cap = 0; cap < 2; cap++) for (var q = 1; q < sides - 1; q++) {
        var b = cap * rings * sides;
        idx.push(b, b + (cap ? q + 1 : q), b + (cap ? q : q + 1));
      }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return add(geo, wood);
    }
    /** Profile in the Z/Y plane, tapering in thickness toward the edge (max Z). */
    function forged(outline, thick, edgeFrom, material) {
      var shape = new THREE.Shape();
      outline.forEach(function (p, i) { if (i) shape.lineTo(p[0], p[1]); else shape.moveTo(p[0], p[1]); });
      var geo = new THREE.ExtrudeGeometry(shape, { depth: thick, steps: 1, bevelEnabled: false });
      var p = geo.attributes.position, far = -1e9, i;
      for (i = 0; i < p.count; i++) far = Math.max(far, p.getX(i));
      for (i = 0; i < p.count; i++) {
        var z = p.getX(i), side = p.getZ(i) / thick - 0.5;
        p.setXYZ(i, -side * thick * (1 - 0.94 * clamp((z - edgeFrom) / (far - edgeFrom), 0, 1)), p.getY(i), z);
      }
      geo.computeVertexNormals();
      return add(geo, material);
    }
    if (type === "axe") {
      handle([[-0.20, -0.012, 0.020], [-0.14, 0, 0.016], [0.10, 0.004, 0.0165], [0.35, -0.004, 0.017], [0.56, 0, 0.018]]);
      add(new THREE.CylinderGeometry(0.019, 0.019, 0.15, 10), wrap, 0, 0, 0.002);
      forged([[-0.045, 0.475], [0.03, 0.478], [0.075, 0.450], [0.125, 0.385], [0.150, 0.420], [0.160, 0.470],
        [0.155, 0.520], [0.140, 0.560], [0.075, 0.535], [0.03, 0.530], [-0.045, 0.532]], 0.040, 0.02, steel);
      add(new THREE.CylinderGeometry(0.026, 0.026, 0.070, 10), iron, 0, 0.503, 0);
    } else if (type === "pickaxe") {
      /* Pickaxe ("Spitzhacke"): two forged points, bent down like a bow. */
      handle([[-0.24, 0, 0.0195], [-0.16, 0, 0.0165], [0.20, 0, 0.017], [0.50, 0, 0.018], [0.60, 0, 0.022]]);
      add(new THREE.CylinderGeometry(0.031, 0.029, 0.085, 10), iron, 0, 0.545, 0);
      forged([[-0.300, 0.440], [-0.200, 0.520], [-0.100, 0.562], [0, 0.576], [0.100, 0.562], [0.200, 0.520], [0.300, 0.440],
        [0.190, 0.486], [0.095, 0.522], [0, 0.532], [-0.095, 0.522], [-0.190, 0.486]], 0.032, 0.016, steel);
    } else if (type === "shovel") {
      handle([[-0.30, 0, 0.017], [0, 0, 0.0165], [0.36, 0, 0.0155], [0.60, 0, 0.016]]);
      add(new THREE.CylinderGeometry(0.015, 0.015, 0.13, 8), wood, 0, 0.605, 0, 0, 0, Math.PI / 2);
      add(new THREE.CylinderGeometry(0.023, 0.020, 0.15, 10), iron, 0, -0.27, 0);
      var blade = new THREE.PlaneGeometry(0.20, 0.28, 10, 12), bp = blade.attributes.position;
      for (var i = 0; i < bp.count; i++) {
        var u = bp.getX(i) / 0.10, v = (0.14 - bp.getY(i)) / 0.28;
        var w = 0.10 * (1 - 0.92 * Math.pow(smooth(0.45, 1, v), 1.4)) * mix(0.9, 1, v);
        bp.setXYZ(i, u * w, bp.getY(i), 0.028 * u * u * (1 - v * 0.4) - 0.030 * v * v);
      }
      blade.computeVertexNormals();
      var bladeM = iron.clone();
      bladeM.side = THREE.DoubleSide;
      add(blade, bladeM, 0, -0.45, 0);
    } else if (type === "rod") {
      /* Fishing rod ("Angel"): cork grip at the origin, a long tapered
         blank with a gentle bend, line guides, a small reel under the
         grip and a tip marker the fishing line attaches to. */
      var blank = new THREE.MeshStandardMaterial({ color: 0x4a5d3a, roughness: 0.45, metalness: 0.15 });
      var cork = new THREE.MeshStandardMaterial({ color: 0xc8a06a, roughness: 0.95 });
      var brass = new THREE.MeshStandardMaterial({ color: 0x9a7a3c, roughness: 0.4, metalness: 0.55 });
      /* Blank in segments so it can bend toward the tip. */
      var segY = [-0.34, -0.05, 0.45, 0.95, 1.42, 1.82, 2.12];
      var segZ = [0, 0, 0.008, 0.030, 0.075, 0.145, 0.235];
      var segR = [0.017, 0.016, 0.0135, 0.0105, 0.0078, 0.0054, 0.0034];
      for (var si = 0; si < segY.length - 1; si++) {
        var y0 = segY[si], y1 = segY[si + 1], z0 = segZ[si], z1 = segZ[si + 1];
        var len = Math.hypot(y1 - y0, z1 - z0);
        var seg = add(new THREE.CylinderGeometry(segR[si + 1], segR[si], len, 8),
          blank, 0, (y0 + y1) / 2, (z0 + z1) / 2);
        seg.rotation.x = Math.atan2(z1 - z0, y1 - y0);
      }
      /* Cork grip and butt cap. */
      add(new THREE.CylinderGeometry(0.021, 0.023, 0.34, 10), cork, 0, -0.16, 0);
      add(new THREE.CylinderGeometry(0.024, 0.024, 0.035, 10), wrap, 0, -0.345, 0);
      add(new THREE.CylinderGeometry(0.019, 0.019, 0.05, 10), brass, 0, 0.03, 0);
      /* Line guides: small rings standing off the blank. */
      [[0.42, 0.030, 0.030], [0.92, 0.052, 0.024], [1.40, 0.092, 0.019],
       [1.80, 0.158, 0.015], [2.10, 0.238, 0.011]].forEach(function (guide) {
        var ring = add(new THREE.TorusGeometry(guide[2], 0.0032, 6, 14),
          steel, 0, guide[0], guide[1]);
        ring.rotation.x = 0.35;
        add(new THREE.CylinderGeometry(0.003, 0.003, 0.035, 5),
          steel, 0, guide[0] - 0.012, guide[1] - 0.018, 0.7, 0, 0);
      });
      /* Reel: spool, body, bail arm and crank handle below the grip. */
      add(new THREE.BoxGeometry(0.035, 0.09, 0.05), iron, 0, -0.02, -0.045);
      var spool = add(new THREE.CylinderGeometry(0.042, 0.042, 0.045, 14),
        brass, 0, -0.10, -0.075, Math.PI / 2, 0, 0);
      spool.scale.set(1, 1, 1);
      add(new THREE.CylinderGeometry(0.030, 0.030, 0.05, 12),
        new THREE.MeshStandardMaterial({ color: 0xd8d2c2, roughness: 0.6 }),
        0, -0.10, -0.075, Math.PI / 2, 0, 0);
      var bail = add(new THREE.TorusGeometry(0.052, 0.0035, 6, 18, Math.PI * 1.25),
        steel, 0, -0.10, -0.075);
      bail.rotation.z = 0.6;
      add(new THREE.CylinderGeometry(0.006, 0.006, 0.07, 6), iron,
        0.055, -0.13, -0.075, 0, 0, 1.1);
      add(new THREE.SphereGeometry(0.016, 8, 6), wrap, 0.085, -0.16, -0.075);
      /* Short line from the reel through the guides to the tip, with a
         hook and bobber hanging ready. The cast line in fishing.js
         takes over from the tip marker while fishing. */
      var lineMat = new THREE.LineBasicMaterial({ color: 0xe8e4d4, transparent: true, opacity: 0.85 });
      var linePts = [new THREE.Vector3(0, -0.10, -0.05),
        new THREE.Vector3(0, 0.42, 0.03), new THREE.Vector3(0, 0.92, 0.052),
        new THREE.Vector3(0, 1.40, 0.092), new THREE.Vector3(0, 1.80, 0.158),
        new THREE.Vector3(0, 2.12, 0.24), new THREE.Vector3(0, 1.86, 0.34)];
      var line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(linePts), lineMat);
      g.add(line);
      var bobberTop = new THREE.MeshStandardMaterial({ color: 0xd93a2e, roughness: 0.4 });
      var bobberBottom = new THREE.MeshStandardMaterial({ color: 0xf4f1e6, roughness: 0.4 });
      add(new THREE.SphereGeometry(0.021, 10, 7, 0, Math.PI * 2, 0, Math.PI / 2),
        bobberTop, 0, 1.845, 0.34);
      add(new THREE.SphereGeometry(0.021, 10, 7, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
        bobberBottom, 0, 1.845, 0.34);
      var tip = new THREE.Object3D();
      tip.position.set(0, 2.12, 0.24);
      g.add(tip);
      g.userData.tip = tip;
      g.userData.idleLine = line;
    } else if (type === "knife") {
      /* Knife ("Messer"): wooden grip at the origin, a short steel
         blade with a clipped point above it. forged() outlines are
         [z, y]: the edge faces +Z, tapering thin toward it. */
      handle([[-0.085, -0.004, 0.017], [-0.03, 0, 0.016], [0.045, 0.002, 0.015]]);
      add(new THREE.CylinderGeometry(0.0175, 0.0175, 0.085, 10), wrap, 0, -0.02, 0);
      add(new THREE.CylinderGeometry(0.018, 0.018, 0.016, 10), iron, 0, 0.052, 0);
      forged([[-0.016, 0.058], [0.020, 0.058], [0.026, 0.120], [0.024, 0.190],
        [0.012, 0.248], [-0.004, 0.272], [-0.014, 0.210], [-0.016, 0.120]], 0.007, -0.002, steel);
    } else if (type === "saw") {
      /* Saw ("Säge"): wooden pistol grip at the origin, a long steel
         blade above it with teeth along the +Z edge. */
      handle([[-0.10, -0.01, 0.018], [-0.03, 0, 0.017], [0.05, 0.002, 0.016]]);
      add(new THREE.CylinderGeometry(0.019, 0.019, 0.11, 10), wrap, 0, -0.02, 0);
      add(new THREE.BoxGeometry(0.030, 0.055, 0.075), wood, 0, 0.045, -0.012);
      var teeth = [[-0.030, 0.060]];
      for (var ti = 0; ti <= 14; ti++) {
        var ty = 0.075 + ti * 0.034;
        teeth.push([0.052, ty]);
        if (ti < 14) teeth.push([0.040, ty + 0.017]);
      }
      teeth.push([0.010, 0.575], [-0.030, 0.520]);
      forged(teeth, 0.006, 0.030, steel);
      add(new THREE.CylinderGeometry(0.011, 0.011, 0.034, 8), iron, 0, 0.055, 0.005, 0, 0, Math.PI / 2);
    } else if (type === "bow") {
      /* Bow: curved limbs above and below the grip, string between
         the tips, an arrow resting ready. */
      var limbMat = new THREE.MeshStandardMaterial({ color: 0x6d4c2f, roughness: 0.75 });
      [[1], [-1]].forEach(function (side) {
        var seg = add(new THREE.CylinderGeometry(0.011, 0.016, 0.62, 7), limbMat,
          0, side[0] * 0.31, 0.045);
        seg.rotation.x = side[0] * 0.16;
        add(new THREE.SphereGeometry(0.016, 7, 6), wrap, 0, side[0] * 0.615, 0.095);
      });
      add(new THREE.CylinderGeometry(0.019, 0.019, 0.13, 8), wrap, 0, 0, 0);
      var stringMat = new THREE.LineBasicMaterial({ color: 0xe8e4d4 });
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, -0.615, 0.095), new THREE.Vector3(0, 0, 0.115),
        new THREE.Vector3(0, 0.615, 0.095)]), stringMat));
      var shaft = add(new THREE.CylinderGeometry(0.005, 0.005, 0.72, 6), wood, 0.02, 0, 0.30);
      shaft.rotation.x = Math.PI / 2;
      add(new THREE.ConeGeometry(0.014, 0.05, 6), steel, 0.02, 0, 0.68, Math.PI / 2, 0, 0);
    } else if (type === "spear") {
      handle([[-0.75, 0, 0.016], [-0.2, 0, 0.015], [0.45, 0, 0.014], [0.85, 0, 0.013]]);
      add(new THREE.CylinderGeometry(0.017, 0.017, 0.16, 8), wrap, 0, 0, 0);
      forged([[-0.030, 0.85], [0.030, 0.85], [0.018, 1.02], [0, 1.14], [-0.018, 1.02]],
        0.008, 0.0, steel);
      add(new THREE.CylinderGeometry(0.019, 0.019, 0.07, 8), iron, 0, 0.83, 0);
    } else if (type === "sickle") {
      handle([[-0.09, 0, 0.017], [0, 0, 0.016], [0.09, 0.01, 0.015]]);
      add(new THREE.CylinderGeometry(0.018, 0.018, 0.10, 8), wrap, 0, -0.01, 0);
      var sickleBlade = add(new THREE.TorusGeometry(0.17, 0.016, 6, 18, Math.PI * 1.15),
        steel, 0, 0.24, 0.02);
      sickleBlade.rotation.z = -0.5;
      sickleBlade.scale.set(1, 1, 0.35);
    } else if (type === "trowel") {
      handle([[-0.07, 0, 0.016], [0, 0, 0.015], [0.08, 0, 0.014]]);
      add(new THREE.CylinderGeometry(0.017, 0.017, 0.09, 8), wrap, 0, -0.01, 0);
      forged([[-0.045, 0.09], [0.045, 0.09], [0.030, 0.22], [0, 0.28], [-0.030, 0.22]],
        0.006, 0.0, iron);
    } else if (type === "bandsaw") {
      handle([[-0.09, -0.004, 0.017], [-0.02, 0, 0.016], [0.06, 0.002, 0.015]]);
      add(new THREE.CylinderGeometry(0.018, 0.018, 0.11, 8), wrap, 0, -0.02, 0);
      /* C-frame with the endless band running between two wheels. */
      add(new THREE.BoxGeometry(0.045, 0.56, 0.06), wood, 0, 0.30, -0.10);
      add(new THREE.BoxGeometry(0.045, 0.06, 0.34), wood, 0, 0.57, 0.05);
      add(new THREE.BoxGeometry(0.045, 0.06, 0.34), wood, 0, 0.03, 0.05);
      add(new THREE.BoxGeometry(0.012, 0.52, 0.045), steel, 0, 0.30, 0.20);
      add(new THREE.TorusGeometry(0.085, 0.020, 6, 16), iron, 0, 0.57, 0.20, 0, Math.PI / 2, 0);
      add(new THREE.TorusGeometry(0.085, 0.020, 6, 16), iron, 0, 0.03, 0.20, 0, Math.PI / 2, 0);
    } else if (type === "machete") {
      handle([[-0.09, -0.004, 0.017], [-0.02, 0, 0.016], [0.06, 0.002, 0.015]]);
      add(new THREE.CylinderGeometry(0.018, 0.018, 0.11, 8), wrap, 0, -0.02, 0);
      forged([[-0.020, 0.06], [0.035, 0.06], [0.055, 0.28], [0.045, 0.46],
        [0.010, 0.54], [-0.016, 0.40], [-0.018, 0.18]], 0.007, 0.01, steel);
    } else if (type === "hoe") {
      /* Hoe ("Hacke"): long handle, broad blade square to it. */
      handle([[-0.36, 0, 0.018], [0, 0, 0.0165], [0.45, 0, 0.016], [0.88, 0, 0.018]]);
      add(new THREE.CylinderGeometry(0.026, 0.026, 0.075, 10), iron, 0, 0.84, 0);
      add(new THREE.BoxGeometry(0.030, 0.026, 0.09), iron, 0, 0.84, 0.055);
      var plate = add(new THREE.CylinderGeometry(0.105, 0.075, 0.16, 4, 1), steel, 0, 0.845, 0.165, Math.PI / 2, Math.PI / 4, 0);
      plate.scale.set(1, 1, 0.10); plate.rotation.set(Math.PI / 2, 0, 0);
    } else if (type === "scythe") {
      /* Scythe ("Sense"): bent snath with a grip, a long curved blade
         that stands out to the edge side. */
      handle([[-0.42, 0.03, 0.017], [-0.10, 0, 0.0165], [0.30, -0.01, 0.0165], [0.75, 0.01, 0.017], [1.20, 0.05, 0.018]]);
      add(new THREE.CylinderGeometry(0.014, 0.014, 0.12, 8), wood, 0, 0.34, 0.05, Math.PI / 2, 0, 0);
      add(new THREE.CylinderGeometry(0.024, 0.024, 0.07, 10), iron, 0, 1.17, 0.047);
      var arc = new THREE.Shape(), n;
      for (n = 0; n <= 10; n++) { var s = n / 10; arc[n ? "lineTo" : "moveTo"](0.03 + 0.68 * s, 1.20 - 0.16 * s * s); }
      for (n = 10; n >= 0; n--) { var b = n / 10; arc.lineTo(0.03 + 0.68 * b, 1.20 - 0.16 * b * b - 0.075 * Math.sqrt(1 - b * b * 0.98)); }
      var bladeGeo = new THREE.ExtrudeGeometry(arc, { depth: 0.005, steps: 1, bevelEnabled: false });
      bladeGeo.rotateY(-Math.PI / 2);
      add(bladeGeo, steel, 0.003, 0, 0.03);
    } else if (type === "net") {
      /* Landing net ("Kescher"): long handle, wooden hoop, bag of cord
         that hangs away from the side which comes down first. */
      handle([[-0.36, 0, 0.016], [0, 0, 0.015], [0.40, 0, 0.0145], [0.84, 0, 0.014]]);
      add(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 8), wrap, 0, 0, 0);
      add(new THREE.CylinderGeometry(0.019, 0.019, 0.08, 8), wrap, 0, 0.82, 0);
      add(new THREE.TorusGeometry(0.185, 0.011, 7, 28), wood, 0, 1.03, 0);
      var cords = [], rows = 7, around = 16;
      function knot(row, k) {
        var f = row / rows, w = (k + (row % 2) / 2) / around * Math.PI * 2, wide = 0.183 * Math.sqrt(Math.max(0, 1 - f * f * 0.98));
        return new THREE.Vector3(Math.cos(w) * wide, 1.03 + Math.sin(w) * wide - f * 0.03, -f * 0.27);
      }
      for (var row = 0; row < rows; row++) for (var k = 0; k < around; k++) {
        cords.push(knot(row, k), knot(row + 1, k), knot(row, k), knot(row + 1, k + (row % 2 ? 1 : -1)));
      }
      g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(cords), new THREE.LineBasicMaterial({ color: 0xcfc39c })));
    } else {
      handle([[-0.16, -0.006, 0.019], [-0.08, 0, 0.016], [0.12, 0, 0.0155], [0.31, 0, 0.017]]);
      add(new THREE.CylinderGeometry(0.0195, 0.0195, 0.13, 10), wrap, 0, -0.01, 0);
      add(new THREE.BoxGeometry(0.046, 0.052, 0.085), iron, 0, 0.275, 0);
      add(new THREE.CylinderGeometry(0.030, 0.026, 0.045, 8), steel, 0, 0.275, 0.062, Math.PI / 2, 0, 0);
      add(new THREE.CylinderGeometry(0.026, 0.008, 0.075, 4), steel, 0, 0.275, -0.078, Math.PI / 2, 0, 0).scale.set(1, 1, 0.6);
    }
    return g;
  }

  /**
   * A tool as one mesh, because every separate piece costs a draw call for the
   * picture and another for the shadow. Colour, roughness and metalness go
   * into the vertices. Lines and marker points stay as they are.
   */
  function onePiece(THREE, tool) {
    var pieces = tool.children.filter(function (c) { return c.isMesh; }), surface = [];
    var geo = MeshTools.mergeParts(THREE, pieces.map(function (m) {
      m.updateMatrix();
      for (var i = 0; i < m.geometry.attributes.position.count; i++) surface.push(m.material.roughness, m.material.metalness);
      tool.remove(m);
      return { geo: m.geometry, matrix: m.matrix, color: m.material.color.getHex() };
    }));
    geo.setAttribute("aSurface", new THREE.Float32BufferAttribute(surface, 2));
    var mesh = new THREE.Mesh(geo, toolMaterial(THREE));
    mesh.castShadow = true;
    tool.add(mesh);
    return tool;
  }
  var sharedToolMaterial = null;
  function toolMaterial(THREE) {
    if (sharedToolMaterial) return sharedToolMaterial;
    var material = sharedToolMaterial = new THREE.MeshStandardMaterial({ vertexColors: true });
    material.onBeforeCompile = function (shader) {
      shader.vertexShader = "attribute vec2 aSurface;\nvarying vec2 vSurface;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurface = aSurface;");
      shader.fragmentShader = "varying vec2 vSurface;\n" + shader.fragmentShader
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = vSurface.x;")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = vSurface.y;");
    };
    material.customProgramCacheKey = function () { return "tool-surface"; };
    return material;
  }

  /* ---------- Assembly ---------- */
  /** options.detail: cell size factor, 1.2 = desktop, larger = coarser. */
  function create(THREE, options) {
    var coarse = options && options.detail || 1.2;
    var root = new THREE.Group();
    var parts = {};
    var bones = [];
    function joint(name, parent, x, y, z) {
      var bone = new THREE.Bone();
      bone.position.set(x, y, z);
      parent.add(bone);
      if (B[name] != null) bones[B[name]] = bone;
      parts[name] = bone;
      return bone;
    }
    var body = new THREE.Group();
    root.add(body);
    parts.body = body;
    var hips = joint("hips", body, 0, HIPS_Y, 0);
    var spine = joint("spine", hips, 0, SPINE_Y - HIPS_Y, 0);
    joint("torso", spine, 0, 1.30 - SPINE_Y, 0);   // leaf joint, scaled for breathing
    joint("head", spine, 0, HEAD_Y - SPINE_Y, 0);
    [["L", 1], ["R", -1]].forEach(function (/** @type {any} */ s) {
      var arm = joint("arm" + s[0], spine, s[1] * SHOULDER.x, SHOULDER.y - SPINE_Y, SHOULDER.z);
      joint("hand" + s[0], joint("elbow" + s[0], arm, 0, -UPPER_ARM, 0), 0, -FOREARM, 0);
      var leg = joint("leg" + s[0], hips, s[1] * HIP.x, HIP.y - HIPS_Y, 0);
      joint("foot" + s[0], joint("knee" + s[0], leg, 0, KNEE_Y - HIP.y, 0), 0, ANKLE_Y - KNEE_Y, 0);
      arm.rotation.z = s[1] * ARM_BIND;
    });
    root.updateMatrixWorld(true);
    var skeleton = new THREE.Skeleton(bones);
    var colors = palette(THREE);

    var cloth = detailTexture(THREE, "cloth"), leather = detailTexture(THREE, "leather"), pores = detailTexture(THREE, "skin");
    var materials = {
      skin: detailMaterial(THREE, { texture: pores, scale: 9, contrast: 0.22, bump: 0.0010, roughness: 0.58, rim: 0.35 }),
      cloth: detailMaterial(THREE, { texture: cloth, scale: 8, contrast: 0.50, bump: 0.0014, roughness: 0.95, rim: 0.45 }),
      leather: detailMaterial(THREE, { texture: leather, scale: 8, contrast: 0.60, bump: 0.0018, roughness: 0.66, doubleSide: true }),
      hair: detailMaterial(THREE, { texture: pores, scale: 14, contrast: 0.5, bump: 0.0012, roughness: 0.62, rim: 0.3 })
    };
    var buffers = {};
    var cosA = Math.cos(ARM_BIND), sinA = Math.sin(ARM_BIND);

    /**
     * Polygonise one shape into the buffer of a mesh.
     * arm: shape is in arm space; sides: "both" mirrors it to the right,
     * "right" builds only the mirrored copy, anything else only the left one.
     */
    function sculpt(target, material, field, bounds, cell, color, weights, opt) {
      opt = opt || {};
      var mesh = polygonise(field, bounds, cell * coarse);
      var buffer = buffers[target] || (buffers[target] = {
        material: material, pos: [], nor: [], col: [], si: [], sw: [], idx: []
      });
      var sides = opt.sides === "both" ? [1, -1] : opt.sides === "right" ? [-1] : [1];
      sides.forEach(function (side) {
        var base = buffer.pos.length / 3, i;
        for (i = 0; i < mesh.pos.length; i += 3) {
          var x = mesh.pos[i], y = mesh.pos[i + 1], z = mesh.pos[i + 2];
          var nx = mesh.nor[i], ny = mesh.nor[i + 1], nz = mesh.nor[i + 2];
          var c = color(x, y, z), w = weights(x, y, z);
          if (opt.arm) {
            var rx = x * cosA - y * sinA, ry = x * sinA + y * cosA;
            x = rx + SHOULDER.x; y = ry + SHOULDER.y; z += SHOULDER.z;
            rx = nx * cosA - ny * sinA; ny = nx * sinA + ny * cosA; nx = rx;
          }
          /* Baked ambient occlusion from the rough body field. */
          var ao = 1;
          for (var s = 1; s <= 3; s++) {
            var h = s * 0.030;
            ao -= clamp(h - occluder(x + nx * h, y + ny * h, z + nz * h), 0, h) / h * 0.20;
          }
          ao = clamp(ao, 0.4, 1);
          buffer.pos.push(x * side, y, z);
          buffer.nor.push(nx * side, ny, nz);
          buffer.col.push(c[0] * ao, c[1] * ao, c[2] * ao);
          for (var b = 0; b < 4; b++) {
            var bone = w.length > b * 2 ? w[b * 2] : 0;
            if (side < 0 && MIRROR_BONE[bone] != null) bone = MIRROR_BONE[bone];
            buffer.si.push(bone);
            buffer.sw.push(w.length > b * 2 ? w[b * 2 + 1] : 0);
          }
        }
        for (i = 0; i < mesh.idx.length; i += 3) {
          var a = mesh.idx[i], q = mesh.idx[i + 1], r = mesh.idx[i + 2];
          /* Leave hems open so cloth does not end in a solid block. */
          if (opt.openBelow != null && mesh.nor[a * 3 + 1] < -0.8 && mesh.pos[a * 3 + 1] < opt.openBelow) continue;
          if (side > 0) buffer.idx.push(base + a, base + q, base + r);
          else buffer.idx.push(base + a, base + r, base + q);
        }
      });
    }

    var both = { sides: "both" }, arms = { sides: "both", arm: true };
    sculpt("skin", "skin", head, [-0.10, 1.47, -0.13, 0.10, 1.86, 0.14], 0.0046, colors.head, headWeights);
    /* Each hand open and as a fist; only one of the two is shown. */
    ["left", "right"].forEach(function (side) {
      sculpt(side + "Open", "skin", function (x, y, z) { return hand(x, y, z, 0); },
        [-0.075, -0.79, -0.06, 0.05, -0.515, 0.085], 0.0052, colors.hand, rigid(B.handL), { arm: true, sides: side });
      sculpt(side + "Fist", "skin", function (x, y, z) { return hand(x, y, z, 1); },
        [-0.08, -0.72, -0.06, 0.05, -0.515, 0.07], 0.0052, colors.hand, rigid(B.handL), { arm: true, sides: side });
    });

    sculpt("cloth", "cloth", shirtBody, [-0.21, 1.27, -0.15, 0.21, 1.60, 0.16], 0.0106, colors.linen, torsoWeights);
    sculpt("cloth", "cloth", sleeve, [-0.09, -0.42, -0.09, 0.09, 0.09, 0.09], 0.0100, colors.linen, armWeights, arms);
    sculpt("cloth", "cloth", trousers, [-0.23, 0.34, -0.16, 0.23, 1.05, 0.15], 0.0119, colors.pants, legWeights);
    sculpt("cloth", "cloth", bedroll, [-0.21, 1.36, -0.28, 0.21, 1.51, -0.13], 0.0094, colors.roll, rigid(B.spine));

    sculpt("leather", "leather", jerkin, [-0.25, 0.72, -0.21, 0.25, 1.56, 0.20], 0.0100, colors.jerkin, skirtWeights, { openBelow: 0.75 });
    sculpt("leather", "leather", boots, [0, -0.012, -0.12, 0.21, 0.45, 0.22], 0.0088, colors.boot, bootWeights, both);
    sculpt("leather", "leather", bracer, [-0.07, -0.56, -0.07, 0.07, -0.34, 0.07], 0.0072, colors.guard, armWeights, arms);
    sculpt("leather", "leather", pauldron, [-0.10, -0.15, -0.11, 0.11, 0.10, 0.11], 0.0072, colors.guard, pauldronWeights, arms);
    sculpt("leather", "leather", belt, [-0.21, 0.98, -0.16, 0.21, 1.06, 0.16], 0.0072, colors.strap, torsoWeights);
    sculpt("leather", "leather", baldric, [-0.23, 0.99, -0.03, 0.23, 1.52, 0.18], 0.0072, colors.strap, torsoWeights);
    sculpt("leather", "leather", pouches, [-0.17, 0.87, -0.21, 0.22, 1.01, 0.16], 0.0078, colors.guard, rigid(B.hips));
    sculpt("leather", "leather", pack, [-0.17, 1.06, -0.31, 0.17, 1.42, -0.10], 0.0106, colors.pack, rigid(B.spine));
    sculpt("leather", "leather", rollTies, [-0.12, 1.36, -0.28, 0.12, 1.51, -0.13], 0.0072, colors.strap, rigid(B.spine));

    sculpt("hair", "hair", hair, [-0.11, 1.53, -0.14, 0.11, 1.87, 0.12], 0.0050, colors.hair, rigid(B.head));
    sculpt("hair", "hair", beard, [-0.095, 1.555, -0.05, 0.095, 1.735, 0.125], 0.0045, colors.beard, rigid(B.head));
    sculpt("hair", "hair", brows, [-0.05, 1.71, 0.07, 0.05, 1.75, 0.11], 0.0030, colors.beard, rigid(B.head));

    var triangles = 0;
    Object.keys(buffers).forEach(function (name) {
      var b = buffers[name], geo = MeshTools.bufferGeometry(THREE, { position: b.pos, normal: b.nor, color: b.col, skinIndex: b.si, skinWeight: b.sw }, b.idx);
      triangles += b.idx.length / 3;
      var mesh = new THREE.SkinnedMesh(geo, materials[b.material]);
      mesh.normalizeSkinWeights();
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;   // always on screen; bounds ignore the pose
      root.add(mesh);
      mesh.bind(skeleton, mesh.matrixWorld);
      parts[name + "Mesh"] = mesh;
    });

    /* Eyes: glossy eyeballs with a painted iris facing +Z. */
    var eyeGeo = new THREE.SphereGeometry(0.0128, 20, 16);
    eyeGeo.rotateX(Math.PI / 2);
    var ep = eyeGeo.attributes.position, eyeCol = [], tint = new THREE.Color();
    for (var i = 0; i < ep.count; i++) {
      var r = Math.hypot(ep.getX(i), ep.getY(i));
      tint.setHex(ep.getZ(i) < 0 || r > 0.0068 ? 0xa89c8e : r < 0.0030 ? 0x080606 : 0x4a5b52);
      eyeCol.push(tint.r, tint.g, tint.b);
    }
    eyeGeo.setAttribute("color", new THREE.Float32BufferAttribute(eyeCol, 3));
    var eyeMat = besideOwnHead(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12 }));
    [-1, 1].forEach(function (side) {
      var eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(side * 0.031, 0.1275, 0.0755);
      parts.head.add(eye);
    });
    /* Belt buckle. */
    var brass = new THREE.MeshStandardMaterial({ color: 0x9a7a3c, roughness: 0.4, metalness: 0.5 });
    var buckle = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0055, 6, 4), brass);
    buckle.rotation.z = Math.PI / 4;
    buckle.position.set(0, 1.024 - HIPS_Y, 0.142);
    hips.add(buckle);

    /* Tools: equipped in the right hand, otherwise stowed. */
    var stow = {
      axe: { bone: hips, p: [-0.218, -0.44, -0.12], r: [0.14, Math.PI, 0.05] },
      hammer: { bone: hips, p: [0.222, -0.22, -0.075], r: [0.12, Math.PI, -0.05] },
      pickaxe: { bone: spine, p: [-0.12, 0.02, -0.325], r: [0.03, Math.PI / 2, 0.42] },
      shovel: { bone: spine, p: [0.03, 0.10, -0.300], r: [0.03, 0, -0.62] },
      rod: { bone: spine, p: [-0.16, 0.16, -0.300], r: [0.05, 0, 0.72] },
      knife: { bone: hips, p: [-0.225, -0.16, 0.045], r: [0.10, Math.PI, -0.08] },
      saw: { bone: hips, p: [0.228, -0.30, 0.03], r: [0.12, Math.PI, 0.06] },
      bow: { bone: spine, p: [0.10, 0.14, -0.310], r: [0.05, 0, -0.85] },
      spear: { bone: spine, p: [-0.05, 0.18, -0.315], r: [0.03, 0, 0.55] },
      sickle: { bone: hips, p: [-0.228, -0.24, -0.05], r: [0.10, Math.PI, -0.06] },
      trowel: { bone: hips, p: [0.225, -0.18, 0.09], r: [0.10, Math.PI, 0.08] },
      machete: { bone: hips, p: [-0.230, -0.34, 0.10], r: [0.12, Math.PI, -0.04] },
      bandsaw: { bone: spine, p: [0.16, 0.02, -0.305], r: [0.05, 0, 0.45] },
      hoe: { bone: spine, p: [0.10, -0.10, -0.315], r: [0.03, 0, 0.35] },
      scythe: { bone: spine, p: [-0.04, -0.20, -0.330], r: [0.03, 0, -0.30] },
      net: { bone: spine, p: [0.02, -0.06, -0.335], r: [0.03, 0, 0.16] }
    };
    /* Grip direction: axe and hammer point forward-up, shovel blade
       forward-down, the rod angles forward-up over the water. */
    var grip = { axe: 1.25, hammer: 1.25, pickaxe: 1.25, shovel: -1.25, rod: 0.92, knife: 1.05, saw: 1.05,
      bow: 0.15, spear: 1.35, sickle: 1.05, trowel: -1.05, machete: 1.05, bandsaw: 1.05,
      hoe: 1.15, scythe: 0.55, net: 1.10 };
    parts.handTools = {};
    parts.beltTools = {};
    Object.keys(stow).forEach(function (type) {
      var held = new THREE.Group(), s = stow[type], stowed = new THREE.Group();
      held.position.set(0.022, 0.55 - 0.658, 0);
      held.rotation.x = grip[type];
      var toolModel = onePiece(THREE, createTool(THREE, type));
      held.add(toolModel);
      held.visible = false;
      parts.handR.add(held);
      parts.handTools[type] = held;
      if (type === "rod") {
        parts.rodTip = toolModel.userData.tip;
        parts.rodIdleLine = toolModel.userData.idleLine;
      }
      stowed.position.set(s.p[0], s.p[1], s.p[2]);
      stowed.rotation.set(s.r[0], s.r[1], s.r[2]);
      toolModel.children.forEach(function (c) { if (c.isMesh || c.isLine) stowed.add(c.clone()); });
      stowed.scale.setScalar(type === "rod" ? 0.58 : type === "spear" ? 0.62
        : type === "scythe" ? 0.72 : type === "net" ? 0.74 : type === "hoe" ? 0.80
        : type === "bow" ? 0.8 : type === "shovel" ? 0.88 : 0.95);
      stowed.visible = false;
      s.bone.add(stowed);
      parts.beltTools[type] = stowed;
    });
    parts.armL.rotation.z = 0.10;
    parts.armR.rotation.z = -0.10;
    parts.leftFistMesh.visible = parts.rightFistMesh.visible = false;
    return { root: root, parts: parts, triangles: triangles };
  }

  InselAdventure.PlayerModel = { create: create, createTool: createTool };
})(typeof window !== "undefined" ? window : globalThis);
