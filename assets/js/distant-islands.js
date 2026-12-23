/**
 * Insel Adventure - distant islands on the horizon.
 *
 * The landmasses a player sees across the sea are real (if coarse)
 * terrain, not cones or silhouettes: every island has its own irregular
 * coastline with bays and headlands, a beach or cliff shore with a foam
 * line at the waterline, ridges, peaks and drainage gullies, forest
 * masses, meadow and dry patches, and grey/brown/ochre rock with strata
 * and moss. A few rocky satellite islets and sea stacks break up the
 * groups so no two islands read as clones.
 *
 * Everything is baked once at boot into one merged, vertex-coloured
 * geometry (plus one foam ribbon mesh) with a shared procedural grain
 * texture, so the whole archipelago costs two draw calls and nothing
 * per frame. The material is a plain built-in material, which means the
 * atmosphere haze, sun and day/night lighting apply to the distant
 * islands exactly as they do to the home island: nearer islands keep
 * their contrast, farther ones fade into the horizon on their own.
 *
 * Coordinates and heights are authored at the normal island scale and
 * converted through the distance/height functions the caller passes in,
 * like the rest of the world. Generation uses its own seeded noise and
 * never touches the shared world RNG, so tree placement and old save
 * games are unaffected.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  /* ---------- small deterministic helpers ---------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function clamp01(v) { return clamp(v, 0, 1); }
  function mix(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, v) {
    var t = clamp01((v - a) / (b - a));
    return t * t * (3 - 2 * t);
  }
  function mulberry(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash2(x, y, seed) {
    var h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) +
      Math.imul(seed | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  /** Smooth value noise in [-1, 1]. */
  function noise2(x, y, seed) {
    var xi = Math.floor(x), yi = Math.floor(y);
    var xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
    var c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
    return mix(mix(a, b, u), mix(c, d, u), v) * 2 - 1;
  }
  function fbm(x, y, seed) {
    var sum = 0, amp = 0.55, freq = 1, norm = 0;
    for (var i = 0; i < 4; i++) {
      sum += amp * noise2(x * freq, y * freq, seed + i * 101);
      norm += amp; amp *= 0.52; freq *= 2.13;
    }
    return sum / norm;
  }
  /** Ridged noise in [0, 1]: sharp crests, soft valley floors. */
  function ridged(x, y, seed) {
    var sum = 0, amp = 0.55, freq = 1, norm = 0;
    for (var i = 0; i < 4; i++) {
      var n = 1 - Math.abs(noise2(x * freq, y * freq, seed + i * 57));
      sum += amp * n * n;
      norm += amp; amp *= 0.52; freq *= 2.21;
    }
    return sum / norm;
  }
  function angleDiff(a, b) {
    var d = (a - b) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  /* ---------- island specifications ----------
     x/z/radius/peak are authored units at normal island scale. The five
     main islands keep their established positions and sizes; the three
     small ones are rocky satellites of their neighbours. peaks are
     [nx, nz, heightFraction, width] in island-normalised coordinates,
     ridge is [x1, z1, x2, z2, heightFraction, width] or null. */
  var SPECS = [
    { /* North-west: the tall, cliff-bound mountain island. */
      x: -3050, z: -2450, radius: 520, peak: 175, seed: 1103,
      stretch: 1.18, rotation: 0.6, dry: 0.25, forest: 0.85, cliff: 0.95,
      cliffAngle: 2.6, cliffWidth: 0.85, bayAngle: -0.5, bayDepth: 0.16,
      peaks: [[-0.18, -0.10, 0.59, 0.46], [0.34, 0.22, 0.44, 0.38], [0.05, 0.48, 0.30, 0.34]],
      ridge: [-0.55, -0.38, 0.42, 0.30, 0.26, 0.30], crater: 0, stacks: 3
    },
    { /* East: a long, dry ridge island with ochre rock. */
      x: 3300, z: -1500, radius: 400, peak: 120, seed: 2207,
      stretch: 1.42, rotation: -0.45, dry: 0.72, forest: 0.42, cliff: 0.7,
      cliffAngle: 0.4, cliffWidth: 0.7, bayAngle: 2.4, bayDepth: 0.20,
      peaks: [[-0.30, 0.05, 0.52, 0.40], [0.28, -0.08, 0.62, 0.42]],
      ridge: [-0.62, 0.10, 0.58, -0.12, 0.33, 0.26], crater: 0, stacks: 2
    },
    { /* South-east: the largest, lush twin-peak island with a bay. */
      x: 2450, z: 2850, radius: 580, peak: 150, seed: 3313,
      stretch: 1.10, rotation: 1.15, dry: 0.12, forest: 1.0, cliff: 0.55,
      cliffAngle: 3.6, cliffWidth: 0.65, bayAngle: -2.2, bayDepth: 0.24,
      peaks: [[-0.28, -0.22, 0.64, 0.48], [0.36, 0.28, 0.52, 0.42], [0.10, -0.45, 0.34, 0.36]],
      ridge: [-0.40, -0.30, 0.45, 0.38, 0.30, 0.34], crater: 0, stacks: 2
    },
    { /* West: low, rounded, meadow-and-forest island. */
      x: -3450, z: 1050, radius: 360, peak: 95, seed: 4421,
      stretch: 1.25, rotation: 0.25, dry: 0.38, forest: 0.72, cliff: 0.3,
      cliffAngle: 3.1, cliffWidth: 0.55, bayAngle: 0.7, bayDepth: 0.18,
      peaks: [[-0.12, 0.08, 0.64, 0.55], [0.42, -0.25, 0.42, 0.40]],
      ridge: null, crater: 0, stacks: 1
    },
    { /* North: an old volcano cone, irregular and dark-capped. */
      x: 600, z: -3550, radius: 440, peak: 110, seed: 5531,
      stretch: 1.05, rotation: -0.9, dry: 0.45, forest: 0.62, cliff: 0.62,
      cliffAngle: -1.4, cliffWidth: 0.75, bayAngle: 1.5, bayDepth: 0.13,
      peaks: [[0.02, -0.04, 0.82, 0.52], [-0.45, 0.35, 0.38, 0.36]],
      ridge: null, crater: 1, stacks: 2
    },
    { /* Satellites: small, rocky, mostly bare. */
      x: 3050, z: 3250, radius: 125, peak: 36, seed: 6647,
      stretch: 1.3, rotation: 0.8, dry: 0.3, forest: 0.35, cliff: 0.85,
      cliffAngle: 1.2, cliffWidth: 0.9, bayAngle: -1.8, bayDepth: 0.15,
      peaks: [[0, 0, 0.62, 0.55]], ridge: null, crater: 0, stacks: 1
    },
    {
      x: -3600, z: -2050, radius: 98, peak: 30, seed: 7753,
      stretch: 1.15, rotation: -0.3, dry: 0.4, forest: 0.22, cliff: 1.0,
      cliffAngle: 2.9, cliffWidth: 1.0, bayAngle: 0.4, bayDepth: 0.12,
      peaks: [[-0.1, 0.1, 0.66, 0.5]], ridge: null, crater: 0, stacks: 2
    },
    {
      x: 1120, z: -3320, radius: 82, peak: 24, seed: 8861,
      stretch: 1.35, rotation: 1.9, dry: 0.5, forest: 0.3, cliff: 0.8,
      cliffAngle: -0.6, cliffWidth: 0.8, bayAngle: 2.2, bayDepth: 0.16,
      peaks: [[0.05, -0.05, 0.6, 0.55]], ridge: null, crater: 0, stacks: 1
    }
  ];

  /* ---------- shape of one island ---------- */

  /** Coastline radius in a direction: ellipse, harmonic wobble, one bay. */
  function coastRadius(spec, theta) {
    var a = theta - spec.rotation;
    var ca = Math.cos(a), sa = Math.sin(a);
    var ellipse = 1 / Math.sqrt(
      (ca / spec.stretch) * (ca / spec.stretch) +
      (sa * spec.stretch) * (sa * spec.stretch));
    var p = spec.seed * 0.37;
    var wobble = 1
      + 0.085 * Math.sin(3 * theta + p)
      + 0.058 * Math.sin(5 * theta + p * 1.7)
      + 0.036 * Math.sin(8 * theta + p * 2.9)
      + 0.045 * noise2(Math.cos(theta) * 2.3 + spec.seed, Math.sin(theta) * 2.3, spec.seed);
    var bay = spec.bayDepth *
      Math.exp(-Math.pow(angleDiff(theta, spec.bayAngle), 2) / (2 * 0.30 * 0.30));
    var spur = 0.07 *
      Math.exp(-Math.pow(angleDiff(theta, spec.bayAngle + Math.PI), 2) / (2 * 0.38 * 0.38));
    return spec.radius * ellipse * wobble * (1 - bay + spur);
  }

  /** How cliff-bound the shore is in a direction, 0 (beach) to 1. */
  function cliffMask(spec, theta) {
    var sector = Math.exp(-Math.pow(angleDiff(theta, spec.cliffAngle), 2) /
      (2 * spec.cliffWidth * spec.cliffWidth));
    var variation = 0.5 + 0.5 * noise2(
      Math.cos(theta) * 3.1 + spec.seed * 2, Math.sin(theta) * 3.1, spec.seed + 7);
    return clamp01(spec.cliff * (0.30 + 0.85 * sector) * (0.55 + 0.65 * variation));
  }

  function ridgeHeight(spec, nx, nz) {
    var r = spec.ridge;
    if (!r) return 0;
    var dx = r[2] - r[0], dz = r[3] - r[1];
    var t = clamp01(((nx - r[0]) * dx + (nz - r[1]) * dz) / (dx * dx + dz * dz));
    var px = r[0] + dx * t, pz = r[1] + dz * t;
    var dist = Math.hypot(nx - px, nz - pz);
    var along = Math.sin(Math.PI * clamp01(0.08 + 0.84 * t));
    return spec.peak * r[4] * Math.exp(-Math.pow(dist / r[5], 2) * 1.7) * (0.45 + 0.55 * along);
  }

  /**
   * Authored height at island-local coordinates (x, z). The shoreline
   * sits at normalised radius 1: inside it the terrain rises to peaks
   * and ridges, at the edge it either flattens into a beach or holds a
   * cliff plateau and drops steeply, and outside it falls away as a
   * shallow sand shelf or a dark cliff foot under the sea.
   */
  function heightAt(spec, x, z) {
    var theta = Math.atan2(z, x);
    var coast = coastRadius(spec, theta);
    var r = Math.hypot(x, z) / coast;
    var nx = x / spec.radius, nz = z / spec.radius;
    var cliff = cliffMask(spec, theta);

    if (r > 0.97) {
      /* Shore drop and seabed, interpolated from the coast height so the
         waterline is always closed, never a floating edge. The sample
         point sits just inside the shore branch to avoid recursing. */
      var coastH = heightAt(spec, Math.cos(theta) * coast * 0.969,
        Math.sin(theta) * coast * 0.969);
      var dropEnd = mix(1.10, 1.022, cliff);
      var foot = mix(-6, -15, cliff);
      if (r < dropEnd) {
        return mix(coastH, foot, smooth(0.97, dropEnd, r));
      }
      return mix(foot, -24, smooth(dropEnd, 1.34, r));
    }

    var env = Math.pow(clamp01(1 - r * r), 0.72);
    var h = spec.peak * 0.18 * env;

    for (var i = 0; i < spec.peaks.length; i++) {
      var pk = spec.peaks[i];
      var d = Math.hypot(nx - pk[0], nz - pk[1]) / pk[3];
      h += spec.peak * pk[2] * (0.66 * Math.exp(-d * d * 1.55) +
        0.36 * Math.pow(clamp01(1 - d), 1.6));
    }
    h += ridgeHeight(spec, nx, nz);

    /* Crater bowl on the volcano island. */
    if (spec.crater) {
      var cp = spec.peaks[0];
      var cd = Math.hypot(nx - cp[0], nz - cp[1]);
      h -= spec.crater * spec.peak * 0.17 * Math.exp(-cd * cd / 0.016);
      h += spec.crater * spec.peak * 0.05 *
        Math.exp(-Math.pow(cd - 0.20, 2) / 0.004);
    }

    /* Mountain relief: ridged crests and rolling foothills. */
    var relief = ridged(nx * 3.4 + spec.seed, nz * 3.4, spec.seed + 13);
    h += spec.peak * 0.19 * (relief - 0.45) * Math.pow(env, 0.65);
    /* Broad spurs and valleys that shape the silhouette itself. */
    var spur = ridged(nx * 1.9 + spec.seed * 2, nz * 1.9, spec.seed + 19);
    h += spec.peak * 0.11 * (spur - 0.45) * Math.pow(env, 0.5) *
      smooth(0.18, 0.55, r);
    h += spec.peak * 0.075 * fbm(nx * 5.2, nz * 5.2, spec.seed + 29) * env;
    h += spec.peak * 0.040 * fbm(nx * 11, nz * 11, spec.seed + 43) *
      smooth(0.15, 0.75, r);

    /* Drainage gullies running down to the coast. */
    var gullyPhase = theta * 13 + 3.2 * fbm(nx * 2.1, nz * 2.1, spec.seed + 59);
    var gully = Math.pow(0.5 + 0.5 * Math.sin(gullyPhase), 3);
    h -= spec.peak * 0.065 * gully * smooth(0.22, 0.72, r) * (1 - smooth(0.9, 0.99, r));

    /* Shore shaping: beach plain where the coast is gentle, a held-up
       cliff plateau where it is not. */
    var beach = smooth(0.86, 0.97, r) * (1 - cliff);
    if (beach > 0) {
      var plain = 1.7 + 1.1 * (0.5 + 0.5 * noise2(nx * 7, nz * 7, spec.seed + 71));
      h = mix(h, Math.min(h, plain + spec.peak * 0.02), beach * 0.85);
    }
    if (cliff > 0.03) {
      var cliffH = spec.peak * 0.34 * Math.pow(cliff, 1.6) *
        (0.82 + 0.36 * (0.5 + 0.5 * noise2(
          Math.cos(theta) * 4.2 + spec.seed * 3, Math.sin(theta) * 4.2, spec.seed + 83)));
      h = Math.max(h, cliffH * smooth(0.55, 0.95, r));
    }
    /* A low berm closes the waterline on beach shores. */
    h = Math.max(h, mix(1.35, spec.peak * 0.05, cliff * cliff) * smooth(0.90, 0.97, r));
    return h;
  }

  function slopeAt(spec, x, z) {
    var d = spec.radius * 0.014;
    var hx = heightAt(spec, x + d, z) - heightAt(spec, x - d, z);
    var hz = heightAt(spec, x, z + d) - heightAt(spec, x, z - d);
    return Math.hypot(hx, hz) / (2 * d);
  }

  /** Forest cover 0..1 from moisture patches, height band and slope. */
  function forestAt(spec, x, z, h, slope) {
    var nx = x / spec.radius, nz = z / spec.radius;
    var patch = 0.5 + 0.5 * fbm(nx * 2.6 + 9, nz * 2.6, spec.seed + 97);
    var moist = 0.5 + 0.5 * fbm(nx * 1.7, nz * 1.7 + 4, spec.seed + 113);
    var band = smooth(2.5, 9, h) * (1 - smooth(spec.peak * 0.72, spec.peak * 0.94, h));
    var cover = spec.forest * 1.38 * band * (1 - smooth(0.42, 0.82, slope)) *
      smooth(0.18, 0.52, patch * 0.62 + moist * 0.38 + (1 - spec.dry) * 0.16);
    return clamp01(cover);
  }

  /* ---------- colour ---------- */
  var PALETTE = {
    sand: 0xc9ab72, wetSand: 0xb99a68, seabed: 0x93a06e, seabedDeep: 0x46543f,
    grass: 0x55763a, lush: 0x38622f, forest: 0x244726, forestLight: 0x3c6130,
    dry: 0x8a7142, meadowDry: 0x97824e, moss: 0x4d6b38,
    rock: 0x665e52, rockBrown: 0x5d4c39, rockOchre: 0x7d6440,
    rockDark: 0x48423a, scree: 0x857c6a, basalt: 0x3a352f,
    snow: 0xedf1f0, foam: 0xf2f7f5
  };

  function makePainter(THREE) {
    var pal = {}, key;
    for (key in PALETTE) pal[key] = new THREE.Color(PALETTE[key]);
    var c = new THREE.Color(), rock = new THREE.Color();

    /* Vertex colour for one terrain point; writes into out[0..2]. */
    return function paint(spec, x, z, h, slope, out) {
      var nx = x / spec.radius, nz = z / spec.radius;
      var moist = 0.5 + 0.5 * fbm(nx * 1.9, nz * 1.9 + 4, spec.seed + 113);
      var patch = 0.5 + 0.5 * fbm(nx * 4.4 + 3, nz * 4.4, spec.seed + 131);
      var grain = 0.5 + 0.5 * noise2(nx * 26, nz * 26, spec.seed + 149);

      /* Vegetation base: lush in moist hollows, dry ochre on exposed
         ground, alpine-dry towards the summits. */
      c.copy(pal.grass).lerp(pal.lush, moist * 0.65);
      c.lerp(pal.dry, clamp01(spec.dry * 0.75 + (patch - 0.5) * 0.7) *
        (0.35 + 0.65 * (1 - moist)));
      c.lerp(pal.meadowDry, smooth(0.55, 0.9, patch) * 0.38 * (0.4 + spec.dry * 0.6));
      c.lerp(pal.dry, smooth(spec.peak * 0.58, spec.peak * 0.90, h) * 0.25);

      /* Forest masses. */
      var forest = forestAt(spec, x, z, h, slope);
      if (forest > 0.01) {
        c.lerp(pal.forest, forest * 0.92);
        c.lerp(pal.forestLight, forest * grain * 0.35);
      }

      /* Rock on steep faces and high ground, in grey/brown/ochre tones
         with sedimentary strata and dark crevices. */
      var rockAmt = Math.max(
        smooth(0.34, 0.72, slope),
        smooth(spec.peak * 0.62, spec.peak * 0.92, h) *
          (0.30 + 0.70 * smooth(0.22, 0.65, slope)) *
          (0.55 + 0.45 * patch));
      if (spec.crater) {
        rockAmt = Math.max(rockAmt,
          smooth(spec.peak * 0.42, spec.peak * 0.75, h) * 0.85);
      }
      if (rockAmt > 0.01) {
        rock.copy(pal.rock)
          .lerp(pal.rockBrown, smooth(0.35, 0.75, patch))
          .lerp(pal.rockOchre, spec.dry * smooth(0.5, 0.9, moist) * 0.7);
        if (spec.crater) {
          rock.lerp(pal.basalt, smooth(spec.peak * 0.45, spec.peak * 0.85, h) * 0.75);
        }
        var strata = 0.5 + 0.5 * Math.sin(h * 0.34 + patch * 5.0);
        rock.lerp(pal.rockDark, strata * 0.50);
        rock.lerp(pal.scree, smooth(0.7, 0.95, grain) * 0.30);
        /* Moss creeps over gentler, moist rock below the tree line. */
        var moss = (1 - smooth(0.55, 0.95, slope)) * moist *
          (1 - smooth(spec.peak * 0.45, spec.peak * 0.7, h)) * (1 - spec.dry * 0.7);
        rock.lerp(pal.moss, clamp01(moss) * 0.55);
        c.lerp(rock, clamp01(rockAmt) * 0.96);
      }

      /* Pale scree aprons under the summits, a dusting of snow only on
         the tallest island's shaded high ground. */
      c.lerp(pal.scree, smooth(spec.peak * 0.74, spec.peak * 0.97, h) *
        (1 - smooth(0.6, 1.0, slope)) * 0.22);
      if (spec.peak > 150) {
        c.lerp(pal.snow, smooth(spec.peak * 0.88, spec.peak * 1.02, h) *
          (1 - smooth(0.45, 0.85, slope)) * smooth(0.35, 0.75, moist) * 0.8);
      }

      /* Shore: dry sand, wet band, foam tint, then the seabed shelf. */
      var beachAmt = (1 - smooth(1.9, 3.6, h)) * (1 - smooth(0.30, 0.62, slope));
      if (h > -0.4) c.lerp(pal.sand, clamp01(beachAmt) * 0.92);
      if (h < 1.0 && h > -0.6) {
        c.lerp(pal.wetSand, (1 - smooth(0.2, 1.0, h)) * (1 - smooth(0.5, 1.0, slope)) * 0.7);
      }
      if (h > -0.35 && h < 0.75) {
        c.lerp(pal.foam, (1 - Math.abs(h - 0.2) / 0.55) * 0.38);
      }
      if (h <= -0.4) {
        c.copy(pal.seabed).lerp(pal.seabedDeep, smooth(-2.5, -16, h));
        c.lerp(pal.rockDark, smooth(0.5, 1.1, slope) * 0.55);
      }

      var v = 0.90 + grain * 0.17 + (patch - 0.5) * 0.06;
      out[0] = c.r * v; out[1] = c.g * v; out[2] = c.b * v;
    };
  }

  /* ---------- shared grain texture ---------- */

  /** Tileable multi-scale grain so slopes keep texture at a distance. */
  function grainTexture(THREE) {
    if (typeof document === "undefined") return null;
    var size = 256;
    var canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    var ctx = canvas.getContext("2d");
    var img = ctx.createImageData(size, size);
    function periodicNoise(x, y, period, seed) {
      var xi = Math.floor(x), yi = Math.floor(y);
      var xf = x - xi, yf = y - yi;
      var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      function at(ix, iy) {
        return hash2(((ix % period) + period) % period,
          ((iy % period) + period) % period, seed);
      }
      return mix(mix(at(xi, yi), at(xi + 1, yi), u),
        mix(at(xi, yi + 1), at(xi + 1, yi + 1), u), v);
    }
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var n = 0.46 * periodicNoise(x / size * 6, y / size * 6, 6, 17) +
          0.30 * periodicNoise(x / size * 14, y / size * 14, 14, 31) +
          0.24 * periodicNoise(x / size * 34, y / size * 34, 34, 47);
        var speckle = hash2(x, y, 61);
        var lum = 204 + n * 64 + (speckle > 0.93 ? 30 : speckle < 0.06 ? -38 : 0);
        var warm = (periodicNoise(x / size * 5, y / size * 5, 5, 71) - 0.5) * 14;
        var i = (y * size + x) * 4;
        img.data[i] = clamp(lum + warm, 0, 255);
        img.data[i + 1] = clamp(lum, 0, 255);
        img.data[i + 2] = clamp(lum - warm, 0, 255);
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    var texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }

  /* ---------- geometry building ---------- */

  function Builder() {
    this.pos = []; this.col = []; this.uv = []; this.index = [];
  }
  Builder.prototype.vertex = function (x, y, z, rgb) {
    this.pos.push(x, y, z);
    this.col.push(rgb[0], rgb[1], rgb[2]);
    this.uv.push(x / 115, z / 115);
    return this.pos.length / 3 - 1;
  };
  Builder.prototype.triangle = function (a, b, c) {
    this.index.push(a, b, c);
  };
  Builder.prototype.build = function (THREE) {
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position",
      new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    geo.setAttribute("color",
      new THREE.BufferAttribute(new Float32Array(this.col), 3));
    geo.setAttribute("uv",
      new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    geo.setIndex(this.index);
    geo.computeVertexNormals();
    return geo;
  };

  /**
   * Build the whole archipelago. options: { quality, distance, height }
   * where distance/height convert authored units to world units.
   */
  function create(THREE, options) {
    options = options || {};
    var D = options.distance || function (v) { return v; };
    var H = options.height || function (v) { return v; };
    var quality = options.quality || "medium";
    var sectors = quality === "high" ? 104 : quality === "low" ? 56 : 80;
    var canopyScale = quality === "high" ? 1 : quality === "low" ? 0.4 : 0.7;
    var paint = makePainter(THREE);
    var land = new Builder();
    var foam = new Builder();
    var rgb = [0, 0, 0];
    var foamRgb = new THREE.Color(PALETTE.foam);
    var foamOuter = foamRgb.clone().lerp(new THREE.Color(0xbfd4d2), 0.55);

    /* Ring radii: fine near the shore where beach, cliff foot and foam
       meet, coarser over the interior and the seabed shelf. */
    var rings = [0.055, 0.12, 0.19, 0.27, 0.35, 0.43, 0.51, 0.59, 0.66,
      0.73, 0.79, 0.845, 0.89, 0.925, 0.952, 0.97, 0.986, 1.0, 1.018,
      1.045, 1.085, 1.14, 1.22, 1.34];
    if (quality === "low") {
      rings = rings.filter(function (_, i) { return i % 2 === 0 || i > 13; });
    }

    SPECS.forEach(function (spec) {
      var rng = mulberry(spec.seed * 7919);
      var cx = D(spec.x), cz = D(spec.z);

      function worldVertex(x, z, h) {
        paint(spec, x, z, h, slopeAt(spec, x, z), rgb);
        return land.vertex(cx + D(x), H(h), cz + D(z), rgb);
      }

      /* Terrain: polar grid wrapped around the coastline, so the shore
         is a smooth irregular line instead of a clipped circle. */
      var center = worldVertex(0, 0, heightAt(spec, 0, 0));
      var grid = [];
      rings.forEach(function (r) {
        var row = [];
        for (var s = 0; s < sectors; s++) {
          var theta = s / sectors * Math.PI * 2;
          var dist = coastRadius(spec, theta) * r;
          var x = Math.cos(theta) * dist, z = Math.sin(theta) * dist;
          row.push(worldVertex(x, z, heightAt(spec, x, z)));
        }
        grid.push(row);
      });
      for (var s0 = 0; s0 < sectors; s0++) {
        land.triangle(center, grid[0][(s0 + 1) % sectors], grid[0][s0]);
      }
      for (var ri = 0; ri < grid.length - 1; ri++) {
        for (var s1 = 0; s1 < sectors; s1++) {
          var s2 = (s1 + 1) % sectors;
          land.triangle(grid[ri][s1], grid[ri + 1][s2], grid[ri + 1][s1]);
          land.triangle(grid[ri][s1], grid[ri][s2], grid[ri + 1][s2]);
        }
      }

      /* Foam ribbon hugging the waterline: wider and softer on beaches,
         a tight bright line against cliff feet. */
      var foamSegs = quality === "low" ? 72 : 128;
      var foamInner = [], foamOuterRow = [];
      for (var fs = 0; fs < foamSegs; fs++) {
        var fTheta = fs / foamSegs * Math.PI * 2;
        var fCoast = coastRadius(spec, fTheta);
        var fCliff = cliffMask(spec, fTheta);
        var wob = 0.5 + 0.5 * noise2(Math.cos(fTheta) * 6 + spec.seed,
          Math.sin(fTheta) * 6, spec.seed + 167);
        var innerR = fCoast * mix(0.992, 1.004, fCliff);
        var outerR = fCoast * (mix(1.045, 1.016, fCliff) + wob * 0.014);
        foamInner.push(foam.vertex(
          cx + D(Math.cos(fTheta) * innerR), H(0.22),
          cz + D(Math.sin(fTheta) * innerR),
          [foamRgb.r, foamRgb.g, foamRgb.b]));
        foamOuterRow.push(foam.vertex(
          cx + D(Math.cos(fTheta) * outerR), H(0.10),
          cz + D(Math.sin(fTheta) * outerR),
          [foamOuter.r, foamOuter.g, foamOuter.b]));
      }
      for (var fq = 0; fq < foamSegs; fq++) {
        var fq2 = (fq + 1) % foamSegs;
        foam.triangle(foamInner[fq], foamOuterRow[fq2], foamOuterRow[fq]);
        foam.triangle(foamInner[fq], foamInner[fq2], foamOuterRow[fq2]);
      }

      /* Forest canopy masses: squashed, jittered icosahedra merged into
         the land geometry. At horizon distance these read as the bumpy
         texture of real tree cover and break up the silhouette. */
      var canopyTarget = Math.round(
        clamp(spec.radius * spec.radius / 950, 18, 330) *
        spec.forest * canopyScale);
      var blobGeo = new THREE.IcosahedronGeometry(1, 0);
      var blobPos = blobGeo.attributes.position;
      var placed = 0, attempts = 0;
      var canopyA = new THREE.Color(PALETTE.forest);
      var canopyB = new THREE.Color(PALETTE.forestLight);
      var canopyDry = new THREE.Color(0x66713c);
      var blobColor = new THREE.Color();
      while (placed < canopyTarget && attempts < canopyTarget * 14 + 40) {
        attempts++;
        var bTheta = rng() * Math.PI * 2;
        var bR = Math.sqrt(rng()) * 0.93;
        var bDist = coastRadius(spec, bTheta) * bR;
        var bx = Math.cos(bTheta) * bDist, bz = Math.sin(bTheta) * bDist;
        var bh = heightAt(spec, bx, bz);
        if (bh < 3.5 || bh > spec.peak * 0.78) continue;
        var bSlope = slopeAt(spec, bx, bz);
        if (bSlope > 0.70) continue;
        if (forestAt(spec, bx, bz, bh, bSlope) < 0.22 + rng() * 0.40) continue;
        var size = (10 + rng() * 15) * (spec.radius > 200 ? 1 : 0.62);
        var squash = 0.55 + rng() * 0.30;
        var rot = rng() * Math.PI * 2;
        var cosR = Math.cos(rot), sinR = Math.sin(rot);
        var stretchB = 0.78 + rng() * 0.5;
        blobColor.copy(canopyA).lerp(canopyB, rng())
          .lerp(canopyDry, spec.dry * rng() * 0.55);
        var seedB = Math.floor(rng() * 100000);
        var base = land.pos.length / 3;
        for (var vi = 0; vi < blobPos.count; vi++) {
          var vx = blobPos.getX(vi), vy = blobPos.getY(vi), vz = blobPos.getZ(vi);
          var jitter = 0.72 + 0.56 * hash2(
            Math.round(vx * 40) + seedB, Math.round(vz * 40) - Math.round(vy * 40), 181);
          var lx = vx * size * jitter, lz = vz * size * stretchB * jitter;
          var ly = vy * size * squash * jitter;
          if (ly < 0) ly *= 0.35;
          var shade = 0.82 + clamp01(vy * 0.5 + 0.5) * 0.34;
          land.vertex(
            cx + D(bx + lx * cosR - lz * sinR),
            H(bh - size * squash * 0.22) + H(ly),
            cz + D(bz + lx * sinR + lz * cosR),
            [blobColor.r * shade, blobColor.g * shade, blobColor.b * shade]);
        }
        for (var ti = 0; ti < blobPos.count; ti++) {
          land.index.push(base + ti);
        }
        placed++;
      }
      blobGeo.dispose();

      /* Sea stacks and surf boulders off the cliff shores. */
      for (var st = 0; st < spec.stacks; st++) {
        var stTheta = spec.cliffAngle + (rng() - 0.5) * spec.cliffWidth * 2.4;
        var stDist = coastRadius(spec, stTheta) * (1.10 + rng() * 0.20);
        var stX = Math.cos(stTheta) * stDist, stZ = Math.sin(stTheta) * stDist;
        var stR = (11 + rng() * 13) * (spec.radius > 200 ? 1 : 0.7);
        var stH = spec.peak * (0.20 + rng() * 0.20);
        var stSeed = Math.floor(rng() * 100000);
        var stackSegs = 11, stackRings = 6;
        var stackGrid = [];
        for (var sr = 0; sr <= stackRings; sr++) {
          var t = sr / stackRings;
          var ringR = stR * (1.08 - 0.52 * t + 0.16 * Math.sin(t * Math.PI));
          var rowS = [];
          for (var ss = 0; ss < stackSegs; ss++) {
            var sTheta = ss / stackSegs * Math.PI * 2;
            var jag = 0.62 + 0.66 * hash2(ss * 7 + stSeed, sr * 13, 191);
            var px = stX + Math.cos(sTheta) * ringR * jag;
            var pz = stZ + Math.sin(sTheta) * ringR * jag;
            var py = mix(-9, stH, Math.pow(t, 0.9));
            /* Colour the stack like a cliff: strata, dark wet foot,
               a cap of grass and moss where the top flattens. */
            paint(spec, px, pz, Math.max(py, 0.4), 1.15, rgb);
            if (t > 0.82) {
              var cap = new THREE.Color(PALETTE.grass)
                .lerp(new THREE.Color(PALETTE.forest), spec.forest * 0.6);
              var capAmt = smooth(0.82, 1, t) * 0.75;
              rgb = [mix(rgb[0], cap.r, capAmt), mix(rgb[1], cap.g, capAmt),
                mix(rgb[2], cap.b, capAmt)];
            }
            if (py < 1.6) {
              var wet = new THREE.Color(PALETTE.rockDark);
              var wetAmt = (1 - smooth(-2, 1.6, py)) * 0.6;
              rgb = [mix(rgb[0], wet.r, wetAmt), mix(rgb[1], wet.g, wetAmt),
                mix(rgb[2], wet.b, wetAmt)];
            }
            rowS.push(land.vertex(cx + D(px), H(py), cz + D(pz), rgb));
          }
          stackGrid.push(rowS);
        }
        for (var sr2 = 0; sr2 < stackRings; sr2++) {
          for (var ss2 = 0; ss2 < stackSegs; ss2++) {
            var ss3 = (ss2 + 1) % stackSegs;
            land.triangle(stackGrid[sr2][ss2], stackGrid[sr2 + 1][ss2],
              stackGrid[sr2 + 1][ss3]);
            land.triangle(stackGrid[sr2][ss2], stackGrid[sr2 + 1][ss3],
              stackGrid[sr2][ss3]);
          }
        }
        /* Cap fan and a foam ring in the surf around the foot. */
        paint(spec, stX, stZ, stH, 0.2, rgb);
        var capCenter = land.vertex(cx + D(stX), H(stH + stR * 0.16),
          cz + D(stZ), rgb);
        var topRow = stackGrid[stackRings];
        for (var sc = 0; sc < stackSegs; sc++) {
          land.triangle(capCenter, topRow[(sc + 1) % stackSegs], topRow[sc]);
        }
        var surfInner = [], surfOuter = [];
        for (var sf = 0; sf < 28; sf++) {
          var sfTheta = sf / 28 * Math.PI * 2;
          var sfWob = 0.5 + 0.5 * noise2(Math.cos(sfTheta) * 5 + stSeed,
            Math.sin(sfTheta) * 5, 199);
          var sfIn = stR * (1.02 + sfWob * 0.12);
          var sfOut = stR * (1.45 + sfWob * 0.4);
          surfInner.push(foam.vertex(
            cx + D(stX + Math.cos(sfTheta) * sfIn), H(0.20),
            cz + D(stZ + Math.sin(sfTheta) * sfIn),
            [foamRgb.r, foamRgb.g, foamRgb.b]));
          surfOuter.push(foam.vertex(
            cx + D(stX + Math.cos(sfTheta) * sfOut), H(0.09),
            cz + D(stZ + Math.sin(sfTheta) * sfOut),
            [foamOuter.r, foamOuter.g, foamOuter.b]));
        }
        for (var sfq = 0; sfq < 28; sfq++) {
          var sfq2 = (sfq + 1) % 28;
          foam.triangle(surfInner[sfq], surfOuter[sfq2], surfOuter[sfq]);
          foam.triangle(surfInner[sfq], surfInner[sfq2], surfOuter[sfq2]);
        }
      }
    });

    var group = new THREE.Group();
    var landMesh = new THREE.Mesh(land.build(THREE),
      new THREE.MeshStandardMaterial({
        vertexColors: true, map: grainTexture(THREE),
        roughness: 1, metalness: 0, envMapIntensity: 0.15
      }));
    landMesh.frustumCulled = false;
    var foamMesh = new THREE.Mesh(foam.build(THREE),
      new THREE.MeshLambertMaterial({
        vertexColors: true, transparent: true, opacity: 0.52,
        depthWrite: false
      }));
    foamMesh.frustumCulled = false;
    foamMesh.renderOrder = 3; /* above the sea surface */
    group.add(landMesh, foamMesh);
    group.userData = {
      islandCount: SPECS.length,
      triangles: (land.index.length + foam.index.length) / 3
    };
    return group;
  }

  InselAdventure.DistantIslands = {
    create: create,
    specs: SPECS,
    /* Exposed for diagnostics and tests. */
    coastRadius: coastRadius,
    heightAt: heightAt
  };
})(typeof window !== "undefined" ? window : globalThis);
