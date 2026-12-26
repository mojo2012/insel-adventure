/**
 * Insel Adventure - fruit and nut trees.
 *
 * What the trees look like (the fruit is in assets/models/food), where they grow, and where on a crown the fruit
 * hangs. Food values are in data/items.js, names in lang/ and growing times
 * in core.js (PitRules). Fruit is about one and a half times its real size, so that a
 * tree shows from a few steps away what it bears.
 *
 * Shape factors compare a kind with the apple tree (all 1):
 *   trunk, width    height and thickness of the trunk
 *   crown, squash   radius of the main crown, its height over its width
 *   spread, side    reach and radius of the side crowns
 *   stems           grows from the ground with that many further stems
 *   leaf, bark      colour factors over the textures (one leaf is picked)
 * Fruit:
 *   count           bunches on a full-grown tree
 *   drop            length of the stem: the fruit hangs that far below its twig
 *   colours         hex tints over the vertex colours, one is picked
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  /* weight(site): site.dry 0/1, site.wet 0..1, site.high 0..1 */
  var KINDS = {
    /* Apples are counted one by one: 10 to 20 a tree (apple-trees.js),
       13 to 19 on a wild tree and 16 on a planted one. */
    apple: {
      trunk: 1, width: 1, crown: 1, squash: 0.72, spread: 1, side: 1, leaf: [[1, 1, 1]], bark: [1, 1, 1],
      count: 16, drop: 0.088, colours: [0xd92323, 0xc21818, 0xe03428, 0xd8642c, 0xb8121e],
      weight: function (site) { return 1.3 - site.dry * 0.8; }
    },
    /* Slim and pointed. */
    pear: {
      trunk: 1.15, width: 0.85, crown: 0.74, squash: 1.30, spread: 0.62, side: 0.80, leaf: [[0.86, 0.96, 0.72], [0.94, 1.02, 0.76]], bark: [0.82, 0.78, 0.74],
      count: 58, drop: 0.118, colours: [0xc9c23a, 0xb4bd3c, 0xd6b03e, 0xc99a3a],
      weight: function (site) { return 0.9 - site.dry * 0.6; }
    },
    /* Small and dense. */
    plum: {
      trunk: 0.90, width: 0.72, crown: 0.80, squash: 0.86, spread: 0.80, side: 0.84, leaf: [[0.72, 0.82, 0.66], [0.80, 0.90, 0.70]], bark: [0.66, 0.60, 0.58],
      count: 90, drop: 0.074, colours: [0x4a2a6e, 0x3a2560, 0x5a2c62, 0x6a3a7c],
      weight: function (site) { return 0.8 + site.wet * 0.3 - site.dry * 0.6; }
    },
    /* Tall and round, reddish bark. */
    cherry: {
      trunk: 1.28, width: 0.95, crown: 1.02, squash: 0.92, spread: 0.95, side: 1, leaf: [[0.88, 1, 0.78], [0.96, 1.04, 0.80]], bark: [0.86, 0.62, 0.58],
      count: 110, drop: 0, colours: [0xffffff, 0xf0c8c8, 0xd8a0a8],
      weight: function (site) { return 0.8 + site.high * 0.4 - site.dry * 0.6; }
    },
    /* A dark ball on a short trunk; likes it warm. */
    orange: {
      trunk: 0.72, width: 0.72, crown: 0.86, squash: 0.94, spread: 0.58, side: 0.82, leaf: [[0.50, 0.70, 0.46], [0.58, 0.78, 0.48]], bark: [0.90, 0.84, 0.74],
      count: 64, drop: 0.078, colours: [0xf08a1c, 0xe87a14, 0xf29a2c, 0xd8942c],
      weight: function (site) { return (0.35 + site.dry * 1.5) * (1 - site.high); }
    },
    /* Broad and airy with pale bark. */
    walnut: {
      trunk: 1.32, width: 1.30, crown: 1.24, squash: 0.78, spread: 1.32, side: 1.24, leaf: [[1.02, 1.06, 0.74], [0.94, 1, 0.70]], bark: [1.12, 1.10, 1.04],
      count: 80, drop: 0.054, colours: [0xffffff, 0xe8f0d0, 0xdcd8b8],
      weight: function (site) { return 0.55 + site.wet * 0.4 - site.dry * 0.4; }
    },
    /* Mighty and high-domed. */
    chestnut: {
      trunk: 1.36, width: 1.42, crown: 1.20, squash: 0.98, spread: 1.12, side: 1.20, leaf: [[0.80, 0.94, 0.64], [0.88, 1, 0.66]], bark: [0.84, 0.78, 0.70],
      count: 72, drop: 0.058, colours: [0xffffff, 0xf0ead0, 0xe4d8a8],
      weight: function (site) { return 0.45 + site.high * 0.6 - site.dry * 0.35; }
    },
    /* A tall bush of many thin stems. */
    hazelnut: {
      trunk: 0.55, width: 0.45, crown: 0.72, squash: 0.98, spread: 0.92, side: 0.86, stems: 6, leaf: [[0.94, 1.02, 0.80], [0.86, 0.96, 0.72]], bark: [0.94, 0.84, 0.72],
      count: 76, drop: 0.035, colours: [0xffffff, 0xece4c8, 0xd8c8a0],
      weight: function (site) { return 0.6 + site.wet * 0.5 - site.dry * 0.4; }
    }
  };
  var NAMES = Object.keys(KINDS);

  function choose(roll, site) {
    var total = 0, i, weights = NAMES.map(function (name) { var w = Math.max(0, KINDS[name].weight(site)); total += w; return w; });
    var left = roll * total;
    for (i = 0; i < NAMES.length - 1; i++) { left -= weights[i]; if (left < 0) break; }
    return NAMES[i];
  }

  /**
   * The kind at a place, always the same for one place. roll(x, z) is a
   * repeatable number 0..1. Trees of a grove are mostly of one kind.
   */
  function kindAt(x, z, site, roll) {
    var own = roll(x, z);
    return choose(own < 0.75 ? roll(Math.floor(x / 90), Math.floor(z / 90)) : own * 4 - 3, site);
  }

  /**
   * Places where fruit hangs: on leaf sprays of the crown, evenly at random
   * over all leaf balls by their surface, but not deep inside a neighbour
   * where nobody would see it.
   * balls: { rad, count, at(i), inside(x, y, z) } with [x, y, z] of its spray
   *   number i, and how far out a point is: 0 in the middle, 1 at the surface.
   * Returns [x, y, z] of the twigs.
   */
  function hang(balls, count, rnd) {
    var total = 0, taken = {}, out = [];
    balls.forEach(function (ball) { total += ball.rad * ball.rad; });
    for (var tries = count * 6; tries > 0 && out.length < count; tries--) {
      var left = rnd() * total, b = 0, i, key;
      while (b < balls.length - 1 && (left -= balls[b].rad * balls[b].rad) > 0) b++;
      i = Math.floor(rnd() * balls[b].count); key = b + ":" + i;
      if (taken[key]) continue;
      taken[key] = true;
      var p = balls[b].at(i), hidden = false;
      for (var o = 0; o < balls.length && !hidden; o++) hidden = o !== b && balls[o].inside(p[0], p[1], p[2]) < 0.72;
      if (!hidden) out.push(p);
    }
    return out;
  }

  InselAdventure.FruitTrees = { KINDS: KINDS, NAMES: NAMES, choose: choose, kindAt: kindAt, hang: hang };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.FruitTrees;
})(typeof window !== "undefined" ? window : globalThis);
