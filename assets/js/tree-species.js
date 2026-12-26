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
 *   size                   height against other trees of its age, at most 1
 *   ageless                the name says nothing about the age
 *   tiers                  conifer: { from, height, rad } of the needle crown
 * No DOM, no Three.js.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;
  var clamp01 = InselAdventure.MathUtils.clamp01;

  function side(angle, dist, rad, dy, baseFrac) { return { angle: angle, dist: dist, rad: rad, dy: dy, baseFrac: baseFrac }; }
  var PALE_BARK = [[1.25, 1.22, 1.12], [1.12, 1.10, 1.02]], GREY_BARK = [[0.80, 0.78, 0.75], [0.95, 0.92, 0.88]];
  var DARK_LEAF = [[0.62, 0.74, 0.58], [0.70, 0.82, 0.62]];

  /* weight(site), all 0..1: dry (0 or 1), wet, high (alpine zone), upland
     (hills below it), steep (thin stony soil), warm (the south of the
     island), bloom (flower groves), grove (birch groves), fresh (within some
     170 m of a river or lake), bank (1 at the edge of the water). */
  var NEUTRAL = { dry: 0, wet: 0, high: 0, upland: 0, steep: 0, warm: 0, bloom: 0, grove: 0, fresh: 0, bank: 0 };
  var SILVER_BARK = [[1.05, 1.08, 1.10], [0.92, 0.95, 0.97]], RED_BARK = [[1.45, 0.92, 0.62], [1.30, 0.86, 0.62]];
  function oak(site) { return 0.55 * (1 - site.bank) * (1 - site.dry * 0.5) * (1 - site.upland * 0.5); }
  var LEAFY = [
    /* The first form is the plain one all others are measured against.
       Oak: the common tree of the lowland, broad and dark. */
    { id: "oak", label: phrase("treeSpecies.oak"), trunkFrac: 0.58, trunkWidth: 0.190, mainRad: 0.340, squash: 0.82, tilt: 0.30, spin: 0.4, leaf: [[0.80, 0.88, 0.64], [0.88, 0.94, 0.66]], weight: oak,
      sides: [side(0.6, 0.265, 0.215, 0.010, 0.72), side(2.8, 0.240, 0.190, 0.045, 0.80), side(4.9, 0.285, 0.205, -0.015, 0.65)] },
    { id: "oak", label: phrase("treeSpecies.oak"), trunkFrac: 0.50, trunkWidth: 0.225, mainRad: 0.355, squash: 0.80, tilt: 0.55, spin: 4.0, leaf: [[0.74, 0.84, 0.60], [0.84, 0.90, 0.64]], weight: oak,
      sides: [side(0.1, 0.315, 0.225, -0.030, 0.60), side(2.2, 0.270, 0.200, 0.045, 0.82), side(3.9, 0.300, 0.215, 0.005, 0.70), side(5.6, 0.250, 0.185, 0.060, 0.86)] },
    /* Northern red oak in its autumn colours, on poor, rather dry soil. */
    { id: "redoak", label: phrase("treeSpecies.redOak"), trunkFrac: 0.46, trunkWidth: 0.180, mainRad: 0.325, squash: 1.02, tilt: 0.25, spin: 2.6, bark: GREY_BARK,
      leaf: [[2.10, 0.80, 0.45], [2.30, 1.00, 0.40], [1.75, 0.62, 0.42]],
      weight: function (site) { return 0.16 * (1 - site.wet * 0.8) * (1 - site.bank); },
      sides: [side(1.1, 0.240, 0.215, -0.120, 0.62), side(3.2, 0.225, 0.210, -0.060, 0.76), side(5.2, 0.250, 0.215, -0.140, 0.55)] },
    /* Beech: smooth silver trunk, dense dome. Hills with moist but never wet soil. */
    { id: "beech", label: phrase("treeSpecies.beech"), trunkFrac: 0.40, trunkWidth: 0.165, mainRad: 0.345, squash: 1.12, tilt: 0.12, spin: 5.0, bark: SILVER_BARK, leaf: [[0.86, 1.02, 0.70], [0.94, 1.06, 0.72]],
      weight: function (site) { return (0.30 + site.upland * 1.2) * (1 - site.dry) * (1 - site.wet * 0.45) * (1 - site.bank); },
      sides: [side(0.3, 0.215, 0.225, -0.150, 0.62), side(2.4, 0.210, 0.220, -0.110, 0.74), side(4.5, 0.220, 0.220, -0.170, 0.55)] },
    /* Hornbeam: smaller and slimmer, below the oaks of the lowland. */
    { id: "hornbeam", label: phrase("treeSpecies.hornbeam"), size: 0.85, trunkFrac: 0.36, trunkWidth: 0.145, mainRad: 0.250, squash: 1.45, tilt: 0.14, spin: 1.9, bark: SILVER_BARK, leaf: [[0.90, 1.04, 0.70], [0.98, 1.08, 0.74]],
      weight: function (site) { return 0.45 * (1 - site.dry * 0.6) * (1 - site.upland * 0.7) * (1 - site.bank); },
      sides: [side(0.9, 0.150, 0.180, -0.150, 0.66), side(3.0, 0.140, 0.175, -0.090, 0.80), side(5.1, 0.155, 0.180, -0.180, 0.56)] },
    /* Lime: tall heart-shaped crown on deep, fresh soil. */
    { id: "linden", label: phrase("treeSpecies.linden"), trunkFrac: 0.38, trunkWidth: 0.180, mainRad: 0.300, squash: 1.32, tilt: 0.10, spin: 3.3, bark: GREY_BARK, leaf: [[1.04, 1.12, 0.70], [0.96, 1.08, 0.68]],
      weight: function (site) { return 0.42 * (1 - site.dry * 0.85) * (1 - site.steep * 0.6) * (1 - site.bank); },
      sides: [side(0.7, 0.215, 0.215, -0.190, 0.62), side(2.7, 0.205, 0.210, -0.150, 0.74), side(4.8, 0.220, 0.215, -0.215, 0.54)] },
    /* Sycamore maple: gorges and hillsides. */
    { id: "maple", label: phrase("treeSpecies.maple"), trunkFrac: 0.44, trunkWidth: 0.175, mainRad: 0.340, squash: 1.02, tilt: 0.22, spin: 0.9, leaf: [[1.10, 1.14, 0.62], [1.02, 1.08, 0.66]],
      weight: function (site) { return (0.25 + site.upland * 0.65) * (1 - site.dry) * (1 - site.bank); },
      sides: [side(1.3, 0.250, 0.210, -0.090, 0.66), side(3.4, 0.245, 0.215, -0.130, 0.58), side(5.5, 0.240, 0.205, -0.040, 0.78)] },
    /* Field maple: low, branching close to the ground; dry warm places. */
    { id: "fieldmaple", label: phrase("treeSpecies.fieldMaple"), size: 0.72, trunkFrac: 0.40, trunkWidth: 0.170, mainRad: 0.330, squash: 1.00, tilt: 0.30, spin: 4.4, leaf: [[0.98, 1.02, 0.60], [0.88, 0.98, 0.60]],
      weight: function (site) { return (0.14 + site.dry * 0.75 + site.warm * 0.15) * (1 - site.upland * 0.8) * (1 - site.bank); },
      sides: [side(0.4, 0.250, 0.235, -0.110, 0.45), side(1.9, 0.235, 0.225, -0.080, 0.52), side(3.6, 0.255, 0.230, -0.120, 0.42), side(5.2, 0.230, 0.220, -0.060, 0.60)] },
    /* Ash and elm: the trees of the floodplain, a little back from the water. */
    { id: "ash", label: phrase("treeSpecies.ash"), trunkFrac: 0.50, trunkWidth: 0.150, mainRad: 0.260, squash: 1.26, tilt: 0.16, spin: 2.9, bark: GREY_BARK, leaf: [[0.98, 1.10, 0.80], [0.90, 1.04, 0.78]],
      weight: function (site) { return (0.10 + site.fresh * 0.85 + site.wet * 0.15) * (1 - site.dry); },
      sides: [side(0.8, 0.185, 0.175, -0.130, 0.68), side(2.9, 0.200, 0.175, -0.210, 0.56), side(5.0, 0.170, 0.170, -0.060, 0.82)] },
    { id: "elm", label: phrase("treeSpecies.elm"), trunkFrac: 0.44, trunkWidth: 0.180, mainRad: 0.325, squash: 1.06, tilt: 0.20, spin: 5.6, leaf: [[0.72, 0.90, 0.66], [0.80, 0.96, 0.70]],
      weight: function (site) { return (0.08 + site.fresh * 0.70) * (1 - site.dry); },
      sides: [side(0.2, 0.215, 0.205, -0.190, 0.56), side(2.1, 0.255, 0.220, -0.030, 0.80), side(4.3, 0.235, 0.210, -0.130, 0.64)] },
    /* Plane: broad with pale flaking bark, on warm river banks. */
    { id: "plane", label: phrase("treeSpecies.planeTree"), trunkFrac: 0.47, trunkWidth: 0.215, mainRad: 0.360, squash: 0.96, tilt: 0.26, spin: 1.4, bark: PALE_BARK, leaf: [[1.06, 1.10, 0.74], [1.00, 1.06, 0.72]],
      weight: function (site) { return site.warm * (site.bank * 1.3 + site.fresh * 0.25); },
      sides: [side(0.9, 0.290, 0.225, -0.030, 0.64), side(3.0, 0.270, 0.215, 0.010, 0.74), side(5.0, 0.300, 0.220, -0.050, 0.60)] },
    /* Black locust: loose light crown; settles on dry, poor and stony soil. */
    { id: "robinia", label: phrase("treeSpecies.blackLocust"), size: 0.88, trunkFrac: 0.58, trunkWidth: 0.150, mainRad: 0.255, squash: 1.05, tilt: 0.40, spin: 3.7, bark: GREY_BARK, leaf: [[1.22, 1.20, 0.72], [1.12, 1.16, 0.70]],
      weight: function (site) { return (0.05 + site.dry * 1.3 + site.steep * 0.25) * (1 - site.wet * 0.8) * (1 - site.upland * 0.5); },
      sides: [side(0.5, 0.225, 0.165, -0.060, 0.70), side(2.0, 0.205, 0.160, 0.050, 0.86), side(3.7, 0.235, 0.170, -0.120, 0.60), side(5.3, 0.210, 0.155, -0.010, 0.78)] },
    /* White willow: silvery and leaning, right at the water. */
    { id: "whitewillow", label: phrase("treeSpecies.whiteWillow"), size: 0.85, trunkFrac: 0.44, trunkWidth: 0.205, mainRad: 0.330, squash: 0.88, tilt: 0.35, spin: 2.3, bark: GREY_BARK, leaf: [[1.70, 1.30, 2.70], [1.50, 1.24, 2.30]],
      weight: function (site) { return site.bank * 1.5 * (1 - site.high); },
      sides: [side(0.7, 0.270, 0.230, -0.090, 0.58), side(2.6, 0.260, 0.215, -0.030, 0.70), side(4.7, 0.285, 0.225, -0.110, 0.52)] },
    /* Rowan: small, often on stony slopes where little else grows. */
    { id: "rowan", label: phrase("treeSpecies.rowan"), size: 0.62, trunkFrac: 0.52, trunkWidth: 0.115, mainRad: 0.270, squash: 1.05, tilt: 0.24, spin: 4.9, bark: SILVER_BARK, leaf: [[0.92, 1.04, 0.72], [1.00, 1.06, 0.70]],
      weight: function (site) { return (0.05 + site.upland * 0.55 + site.steep * 0.60) * (1 - site.bank); },
      sides: [side(1.0, 0.190, 0.185, -0.070, 0.60), side(3.1, 0.200, 0.180, -0.020, 0.74), side(5.2, 0.180, 0.175, -0.110, 0.52)] },
    /* Flat roof of leaves on a bare trunk, at home on dry ground. */
    { id: "umbrella", label: phrase("treeSpecies.umbrellaTree"), trunkFrac: 0.78, trunkWidth: 0.150, mainRad: 0.330, squash: 0.34, tilt: 0.10, spin: 1.2,
      weight: function (site) { return 0.04 + site.warm * 0.15 + site.dry * 2.4; },
      sides: [side(0.4, 0.330, 0.235, -0.030, 0.74), side(1.9, 0.300, 0.215, 0.018, 0.84), side(3.5, 0.345, 0.225, -0.045, 0.68), side(5.0, 0.310, 0.205, 0.005, 0.80)] },
    /* Poplar: slim and tall with pale bark, in the floodplain. */
    { id: "poplar", label: phrase("treeSpecies.poplar"), leaf: [[0.90, 1.02, 0.70], [0.98, 1.06, 0.74]], trunkFrac: 0.34, trunkWidth: 0.115, mainRad: 0.150, squash: 2.45, tilt: 0.06, spin: 0.9, bark: PALE_BARK,
      weight: function (site) { return (0.04 + site.fresh * 0.30 + site.bank * 1.0) * (1 - site.high); },
      sides: [side(1.0, 0.050, 0.125, -0.170, 0.60), side(4.0, 0.060, 0.120, -0.090, 0.75), side(2.6, 0.045, 0.110, 0.060, 0.90)] },
    /* Jungle tree with its leaves in storeys. */
    { id: "storeys", label: phrase("treeSpecies.tieredTree"), trunkFrac: 0.80, trunkWidth: 0.165, mainRad: 0.245, squash: 0.55, tilt: 0.16, spin: 3.0, leaf: [[0.74, 0.92, 0.66], [0.82, 1.0, 0.70]],
      weight: function (site) { return 0.04 + site.wet * 0.35; },
      sides: [side(0.8, 0.235, 0.190, -0.130, 0.72), side(3.4, 0.250, 0.200, -0.230, 0.58), side(5.3, 0.215, 0.170, -0.340, 0.46), side(2.1, 0.195, 0.150, -0.050, 0.84), side(4.4, 0.200, 0.150, -0.420, 0.36)] },
    /* In flower; stands in groves and shines from afar. */
    { id: "blossom", label: phrase("treeSpecies.blossomTree"), trunkFrac: 0.50, trunkWidth: 0.180, mainRad: 0.330, squash: 0.72, tilt: 0.35, spin: 5.1, bark: GREY_BARK,
      /* Strong factors: they have to turn the green of the leaves. */
      leaf: [[4.0, 0.95, 12], [3.4, 0.42, 2.0], [3.0, 1.55, 1.4], [2.1, 0.75, 12]],
      weight: function (site) { return 0.03 + site.bloom * 1.7; },
      sides: [side(0.9, 0.290, 0.220, -0.030, 0.66), side(2.9, 0.270, 0.205, 0.020, 0.78), side(4.8, 0.300, 0.215, -0.015, 0.70)] },
    /* Birch: slender white trunk with black marks (its own bark
       texture), a light airy crown. Grows in groves on moist forest
       edges and near rivers and lakes; rare on dry or high ground. */
    { id: "birch", label: phrase("treeSpecies.birch"), trunkFrac: 0.78, trunkWidth: 0.100, mainRad: 0.165, squash: 1.35, sink: 0.30, tilt: 0.06, spin: 1.6,
      leaf: [[1.06, 1.06, 0.92], [0.96, 1.02, 0.86]],
      weight: function (site) {
        if (site.dry) return 0.02;
        return (0.02 + site.wet * site.wet * 0.85 + site.grove * site.wet * 1.7) * (1 - site.high * 0.75);
      },
      sides: [side(0.7, 0.095, 0.127, -0.060, 0.72), side(2.9, 0.116, 0.133, -0.140, 0.60), side(5.1, 0.082, 0.121, 0.010, 0.82), side(1.8, 0.125, 0.121, -0.200, 0.53), side(4.0, 0.120, 0.121, -0.235, 0.48)] },
    { id: "birch", label: phrase("treeSpecies.birch"), trunkFrac: 0.74, trunkWidth: 0.090, mainRad: 0.148, squash: 1.5, sink: 0.32, tilt: -0.08, spin: 3.8,
      leaf: [[0.98, 1.02, 0.88], [1.10, 1.06, 0.90]],
      weight: function (site) {
        if (site.dry) return 0.015;
        return (0.015 + site.wet * site.wet * 0.60 + site.grove * site.wet * 1.2) * (1 - site.high * 0.75);
      },
      sides: [side(1.4, 0.082, 0.114, -0.050, 0.75), side(4.2, 0.103, 0.121, -0.130, 0.62), side(2.8, 0.107, 0.108, -0.190, 0.53), side(5.7, 0.099, 0.102, -0.225, 0.48)] },
    /* Weeping willow: short thick trunk, a dome with curtains of thin twigs
       that hang almost to the ground. Only on the banks of fresh water. */
    { id: "willow", label: phrase("treeSpecies.weepingWillow"), crown: "canopyWillow", trunkFrac: 0.52, trunkWidth: 0.200, mainRad: 0.330, squash: 0.92, sink: 0.30, tilt: 0.05, spin: 0.7, bark: GREY_BARK,
      leaf: [[1.00, 1.00, 0.82], [0.92, 1.00, 0.80], [1.08, 1.04, 0.78]],
      weight: function (site) { return site.bank * 2.4 * (1 - site.high); },
      sides: [side(0.5, 0.235, 0.215, -0.045, 0.72), side(2.5, 0.215, 0.235, -0.020, 0.80), side(4.4, 0.250, 0.205, -0.060, 0.66)] },
    /* Dead, its bark gone grey. */
    { id: "bare", label: phrase("treeSpecies.deadTree"), trunkFrac: 0.86, trunkWidth: 0.135, mainRad: 0.200, squash: 0.5, tilt: 0, spin: 0, bark: GREY_BARK, bare: true, ageless: true,
      weight: function (site) { return 0.10 + site.dry * 0.25; },
      sides: [side(0.5, 0.190, 0.10, -0.060, 0.62), side(2.4, 0.150, 0.10, 0.010, 0.78), side(3.9, 0.210, 0.10, -0.180, 0.50), side(5.5, 0.110, 0.10, 0.050, 0.88)] }
  ];
  function spruce(site) { return 0.7 * (1 - site.dry * 0.8) * (1 - site.high * 0.5); }
  var PINE = [
    /* Spruce, the plain conifer: cool, moist slopes. */
    { id: "spruce", label: phrase("treeSpecies.spruce"), trunkFrac: 0.31, trunkWidth: 0.145, tiers: { from: 0.186, height: 0.75, rad: 0.235 }, weight: spruce },
    { id: "spruce", label: phrase("treeSpecies.spruce"), trunkFrac: 0.28, trunkWidth: 0.155, tiers: { from: 0.150, height: 0.80, rad: 0.250 }, weight: spruce },
    /* Fir: slimmer, blue-green, pale bark; wants more moisture than the spruce. */
    { id: "fir", label: phrase("treeSpecies.fir"), trunkFrac: 0.35, trunkWidth: 0.135, tiers: { from: 0.200, height: 0.76, rad: 0.195 }, bark: SILVER_BARK, leaf: [[0.62, 0.80, 0.84], [0.70, 0.86, 0.86]],
      weight: function (site) { return (0.30 + site.wet * 1.0) * (1 - site.dry) * (1 - site.high * 0.8); } },
    /* Larch: light green and airy, up to the tree line. */
    { id: "larch", label: phrase("treeSpecies.larch"), trunkFrac: 0.38, trunkWidth: 0.130, tiers: { from: 0.220, height: 0.75, rad: 0.185 }, bark: RED_BARK, leaf: [[1.55, 1.42, 0.72], [1.40, 1.34, 0.70]],
      weight: function (site) { return 0.12 + site.upland * 0.25 + site.high * 1.3; } },
    /* Spire of the high slopes, needles almost to the ground. */
    { id: "spire", label: phrase("treeSpecies.spireSpruce"), trunkFrac: 0.20, trunkWidth: 0.120, tiers: { from: 0.060, height: 0.94, rad: 0.150 }, leaf: DARK_LEAF,
      weight: function (site) { return 0.15 + site.high * 1.1; } },
    /* Scots pine: red bark, bare below; dry and poor soil. */
    { id: "scots", label: phrase("treeSpecies.scotsPine"), trunkFrac: 0.76, trunkWidth: 0.115, mainRad: 0.200, squash: 0.62, tilt: 0.18, spin: 3.1, bark: RED_BARK, leaf: [[0.66, 0.82, 0.74], [0.74, 0.88, 0.76]],
      weight: function (site) { return (0.25 + site.dry * 1.3 + (1 - site.wet) * 0.45) * (1 - site.high * 0.7); },
      sides: [side(0.6, 0.185, 0.150, -0.070, 0.78), side(2.7, 0.200, 0.160, -0.150, 0.68), side(4.6, 0.165, 0.140, -0.010, 0.86), side(5.7, 0.190, 0.125, -0.250, 0.58)] },
    /* Mountain pine: low and crooked, on bare high rock. */
    { id: "mountainpine", label: phrase("treeSpecies.mountainPine"), size: 0.50, trunkFrac: 0.58, trunkWidth: 0.190, mainRad: 0.235, squash: 0.50, tilt: 0.22, spin: 1.1, leaf: DARK_LEAF,
      weight: function (site) { return 0.04 + site.high * 0.7 + site.steep * (0.3 + site.high * 0.8); },
      sides: [side(0.4, 0.290, 0.190, -0.150, 0.62), side(2.6, 0.230, 0.170, -0.040, 0.84), side(4.4, 0.320, 0.180, -0.240, 0.46)] },
    /* Umbrella pine: a dark flat crown. */
    { id: "stonepine", label: phrase("treeSpecies.stonePine"), trunkFrac: 0.80, trunkWidth: 0.130, mainRad: 0.300, squash: 0.36, tilt: 0.08, spin: 2.2, leaf: DARK_LEAF,
      weight: function (site) { return (0.12 + site.warm * 0.5 + site.dry * 0.3) * (1 - site.high); },
      sides: [side(0.2, 0.250, 0.205, -0.020, 0.78), side(2.3, 0.270, 0.215, -0.035, 0.70), side(4.3, 0.240, 0.195, 0.015, 0.84)] }
  ];

  /** The form for a roll 0..1 at a site. */
  function choose(forms, roll, site) {
    site = Object.assign({}, NEUTRAL, site);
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

  /** Name of a tree by kind and age. */
  function labelFor(form, pine, ageClass) {
    var name = form.label || (pine ? phrase("treeSpecies.pine") : phrase("treeSpecies.tree"));
    if (form.ageless) return name;
    /* German needs to know the gender: der Ahorn, die Eiche. */
    var masc = /(baum|ahorn)$/i.test(name) ? "Masc" : "";
    return ["sapling", "huge", "ancient"].indexOf(ageClass) >= 0 ? phrase("treeSpecies." + ageClass + masc, { name: name }) : name;
  }

  /** Parts that join a tree to the ground; they stay when it falls. */
  var FOOT_PARTS = { treeSoil: 1, treeRoots: 1 };

  InselAdventure.TreeSpecies = {
    /** Dead and without leaves. */
    BARE: LEAFY.find(function (form) { return form.id === "bare"; }),
    FOOT_PARTS: FOOT_PARTS,
    LEAFY: LEAFY, PINE: PINE, rollAt: rollAt, colourRoll: colourRoll, labelFor: labelFor,
    leafy: function (roll, site) { return choose(LEAFY, roll, site); },
    pine: function (roll, site) { return choose(PINE, roll, site); }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.TreeSpecies;
})(typeof window !== "undefined" ? window : globalThis);
