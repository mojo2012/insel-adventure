/**
 * Insel Adventure - what kinds of trees grow where, and their proportions.
 *
 * All lengths are fractions of the height of the tree. A form describes the
 * trunk, the main crown over its end and side crowns carried by branches:
 *   trunkFrac, trunkWidth  height and thickness of the trunk
 *   mainRad, squash        radius of the main crown, height over width
 *   sides                  { angle, dist, rad, dy, baseFrac } per side crown;
 *                          dy from the main crown, baseFrac up the trunk
 *   bark, leaf             colour factors over the textures (one is picked)
 *   bare                   branches without leaves
 *   sink                   how far the main crown sits over the trunk end
 *   crown                  part its leaves are made of, if not the plain one
 *   ageless                the name says nothing about the age
 *   tiers                  conifer: { from, height, rad } of the needle crown
 * No DOM, no Three.js.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var clamp01 = InselAdventure.MathUtils.clamp01;

  function side(angle, dist, rad, dy, baseFrac) { return { angle: angle, dist: dist, rad: rad, dy: dy, baseFrac: baseFrac }; }
  var PALE_BARK = [[1.25, 1.22, 1.12], [1.12, 1.10, 1.02]], GREY_BARK = [[0.80, 0.78, 0.75], [0.95, 0.92, 0.88]];
  var DARK_LEAF = [[0.62, 0.74, 0.58], [0.70, 0.82, 0.62]];

  /* weight(site): site.dry 0/1, site.wet 0..1, site.bloom 0..1 (flower
     groves), site.grove 0..1 (birch groves), site.high 0..1,
     site.bank 0..1 (1 at the edge of a river or lake). */
  function broad() { return 0.9; }
  var LEAFY = [
    { id: "broad", trunkFrac: 0.58, trunkWidth: 0.190, mainRad: 0.340, squash: 0.82, tilt: 0.30, spin: 0.4, weight: broad,
      sides: [side(0.6, 0.265, 0.215, 0.010, 0.72), side(2.8, 0.240, 0.190, 0.045, 0.80), side(4.9, 0.285, 0.205, -0.015, 0.65)] },
    { id: "broad", trunkFrac: 0.63, trunkWidth: 0.175, mainRad: 0.310, squash: 0.82, tilt: -0.42, spin: 2.1, weight: broad,
      sides: [side(1.7, 0.230, 0.185, 0.030, 0.78), side(4.1, 0.260, 0.210, -0.005, 0.68)] },
    { id: "broad", trunkFrac: 0.54, trunkWidth: 0.205, mainRad: 0.365, squash: 0.82, tilt: 0.55, spin: 4.0, weight: broad,
      sides: [side(0.1, 0.295, 0.225, -0.020, 0.62), side(2.2, 0.250, 0.195, 0.050, 0.82), side(3.9, 0.275, 0.215, 0.015, 0.70), side(5.6, 0.235, 0.180, 0.060, 0.86)] },
    /* Flat roof of leaves on a bare trunk, at home on dry ground. */
    { id: "umbrella", label: "Schirmbaum", trunkFrac: 0.78, trunkWidth: 0.150, mainRad: 0.330, squash: 0.34, tilt: 0.10, spin: 1.2,
      weight: function (site) { return 0.45 + site.dry * 2.6; },
      sides: [side(0.4, 0.330, 0.235, -0.030, 0.74), side(1.9, 0.300, 0.215, 0.018, 0.84), side(3.5, 0.345, 0.225, -0.045, 0.68), side(5.0, 0.310, 0.205, 0.005, 0.80)] },
    /* Slim and tall like a poplar, with pale bark. */
    { id: "column", label: "Säulenbaum", trunkFrac: 0.40, trunkWidth: 0.115, mainRad: 0.165, squash: 1.45, tilt: 0.06, spin: 0.9, bark: PALE_BARK,
      weight: function (site) { return site.dry ? 0.1 : 0.6; },
      sides: [side(1.0, 0.045, 0.135, 0.190, 0.90), side(4.0, 0.070, 0.115, -0.110, 0.60), side(2.6, 0.055, 0.130, 0.080, 0.80)] },
    /* Jungle tree with its leaves in storeys. */
    { id: "storeys", label: "Etagenbaum", trunkFrac: 0.80, trunkWidth: 0.165, mainRad: 0.245, squash: 0.55, tilt: 0.16, spin: 3.0, leaf: [[0.74, 0.92, 0.66], [0.82, 1.0, 0.70]],
      weight: function (site) { return 0.15 + site.wet * 1.3; },
      sides: [side(0.8, 0.235, 0.190, -0.130, 0.72), side(3.4, 0.250, 0.200, -0.230, 0.58), side(5.3, 0.215, 0.170, -0.340, 0.46), side(2.1, 0.195, 0.150, -0.050, 0.84), side(4.4, 0.200, 0.150, -0.420, 0.36)] },
    /* In flower; stands in groves and shines from afar. */
    { id: "blossom", label: "Blütenbaum", trunkFrac: 0.50, trunkWidth: 0.180, mainRad: 0.330, squash: 0.72, tilt: 0.35, spin: 5.1, bark: GREY_BARK,
      /* Strong factors: they have to turn the green of the leaves. */
      leaf: [[4.0, 0.95, 12], [3.4, 0.42, 2.0], [3.0, 1.55, 1.4], [2.1, 0.75, 12]],
      weight: function (site) { return 0.03 + site.bloom * 1.7; },
      sides: [side(0.9, 0.290, 0.220, -0.030, 0.66), side(2.9, 0.270, 0.205, 0.020, 0.78), side(4.8, 0.300, 0.215, -0.015, 0.70)] },
    /* Birch: slender white trunk with black marks (its own bark
       texture), a light airy crown. Grows in groves on moist forest
       edges and near rivers and lakes; rare on dry or high ground. */
    { id: "birch", label: "Birke", trunkFrac: 0.78, trunkWidth: 0.100, mainRad: 0.165, squash: 1.35, sink: 0.30, tilt: 0.06, spin: 1.6,
      leaf: [[1.06, 1.06, 0.92], [0.96, 1.02, 0.86]],
      weight: function (site) {
        if (site.dry) return 0.02;
        return (0.02 + site.wet * site.wet * 0.85 + (site.grove || 0) * site.wet * 1.7) * (1 - (site.high || 0) * 0.75);
      },
      sides: [side(0.7, 0.095, 0.127, -0.060, 0.72), side(2.9, 0.116, 0.133, -0.140, 0.60), side(5.1, 0.082, 0.121, 0.010, 0.82), side(1.8, 0.125, 0.121, -0.200, 0.53), side(4.0, 0.120, 0.121, -0.235, 0.48)] },
    { id: "birch", label: "Birke", trunkFrac: 0.74, trunkWidth: 0.090, mainRad: 0.148, squash: 1.5, sink: 0.32, tilt: -0.08, spin: 3.8,
      leaf: [[0.98, 1.02, 0.88], [1.10, 1.06, 0.90]],
      weight: function (site) {
        if (site.dry) return 0.015;
        return (0.015 + site.wet * site.wet * 0.60 + (site.grove || 0) * site.wet * 1.2) * (1 - (site.high || 0) * 0.75);
      },
      sides: [side(1.4, 0.082, 0.114, -0.050, 0.75), side(4.2, 0.103, 0.121, -0.130, 0.62), side(2.8, 0.107, 0.108, -0.190, 0.53), side(5.7, 0.099, 0.102, -0.225, 0.48)] },
    /* Weeping willow: short thick trunk, a dome with curtains of thin twigs
       that hang almost to the ground. Only on the banks of fresh water. */
    { id: "willow", label: "Trauerweide", crown: "canopyWillow", trunkFrac: 0.52, trunkWidth: 0.200, mainRad: 0.330, squash: 0.92, sink: 0.30, tilt: 0.05, spin: 0.7, bark: GREY_BARK,
      leaf: [[1.00, 1.00, 0.82], [0.92, 1.00, 0.80], [1.08, 1.04, 0.78]],
      weight: function (site) { return (site.bank || 0) * 3.2 * (1 - (site.high || 0)); },
      sides: [side(0.5, 0.235, 0.215, -0.045, 0.72), side(2.5, 0.215, 0.235, -0.020, 0.80), side(4.4, 0.250, 0.205, -0.060, 0.66)] },
    /* Dead, its bark gone grey. */
    { id: "bare", label: "Abgestorbener Baum", trunkFrac: 0.86, trunkWidth: 0.135, mainRad: 0.200, squash: 0.5, tilt: 0, spin: 0, bark: GREY_BARK, bare: true, ageless: true,
      weight: function (site) { return 0.10 + site.dry * 0.25; },
      sides: [side(0.5, 0.190, 0.10, -0.060, 0.62), side(2.4, 0.150, 0.10, 0.010, 0.78), side(3.9, 0.210, 0.10, -0.180, 0.50), side(5.5, 0.110, 0.10, 0.050, 0.88)] }
  ];
  var PINE = [
    { id: "fir", trunkFrac: 0.31, trunkWidth: 0.145, tiers: { from: 0.186, height: 0.75, rad: 0.235 }, weight: broad },
    { id: "fir", trunkFrac: 0.35, trunkWidth: 0.135, tiers: { from: 0.210, height: 0.70, rad: 0.215 }, weight: broad },
    { id: "fir", trunkFrac: 0.28, trunkWidth: 0.155, tiers: { from: 0.168, height: 0.78, rad: 0.250 }, weight: broad },
    /* Spire of the high slopes, needles almost to the ground. */
    { id: "spire", label: "Spitzfichte", trunkFrac: 0.20, trunkWidth: 0.120, tiers: { from: 0.060, height: 0.94, rad: 0.150 }, leaf: DARK_LEAF,
      weight: function (site) { return 0.5 + site.high * 1.4; } },
    /* Old trunk that has shed its lower branches. */
    { id: "mast", trunkFrac: 0.66, trunkWidth: 0.120, tiers: { from: 0.430, height: 0.57, rad: 0.190 },
      weight: function () { return 0.6; } },
    /* Umbrella pine: a dark flat crown. */
    { id: "stonepine", label: "Schirmkiefer", trunkFrac: 0.80, trunkWidth: 0.130, mainRad: 0.300, squash: 0.36, tilt: 0.08, spin: 2.2, leaf: DARK_LEAF,
      weight: function (site) { return 0.45 * (1 - site.high); },
      sides: [side(0.2, 0.250, 0.205, -0.020, 0.78), side(2.3, 0.270, 0.215, -0.035, 0.70), side(4.3, 0.240, 0.195, 0.015, 0.84)] }
  ];

  /** The form for a roll 0..1 at a site. */
  function choose(forms, roll, site) {
    var total = 0, i, weights = forms.map(function (form) { var w = form.weight(site); total += w; return w; });
    var left = clamp01(roll) * total;
    for (i = 0; i < forms.length - 1; i++) { left -= weights[i]; if (left < 0) break; }
    return forms[i];
  }

  /** Repeatable number 0..1 for a place, so a tree keeps its kind after loading. */
  function rollAt(x, z) {
    var n = Math.imul(Math.round(x * 10), 374761393) + Math.imul(Math.round(z * 10), 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  /** Which of its colours a tree has: groves in flower mostly share one. */
  function colourRoll(form, x, z) {
    var own = rollAt(z, x);
    return form.id === "blossom" && own < 0.8 ? rollAt(Math.floor(x / 110), Math.floor(z / 110)) : own * 13 % 1;
  }

  /** German name of a tree by kind and age. */
  function labelFor(form, pine, ageClass) {
    var name = form.label || (pine ? "Kiefer" : "Baum");
    if (form.ageless) return name;
    var e = /(kiefer|fichte|birke|weide)$/i.test(name) ? "e" : "er";
    if (ageClass === "sapling") return "Jung" + e + " " + name;
    if (ageClass === "huge") return "Alt" + e + " " + name;
    if (ageClass === "ancient") return "Uralt" + e + " " + name;
    return name;
  }

  InselAdventure.TreeSpecies = {
    LEAFY: LEAFY, PINE: PINE, rollAt: rollAt, colourRoll: colourRoll, labelFor: labelFor,
    leafy: function (roll, site) { return choose(LEAFY, roll, site); },
    pine: function (roll, site) { return choose(PINE, roll, site); }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.TreeSpecies;
})(typeof window !== "undefined" ? window : globalThis);
