/**
 * Insel Adventure - the great mine "Sankt Barbara" as plain numbers.
 *
 * Where the galleries, the rails, the veins of ore and the fall of rock are,
 * and how a lorry rolls. The models (mine-models.js), the ride (mine-cart.js)
 * and the pickaxe work (rock-work.js) all read it from here. Metres in the
 * frame of the mine: x to the side, z out of the mountain, the mouth at z = 0.
 * No DOM, no Three.js.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp;

  /* Galleries as in Interiors.PLANS: [z, x, floor, half width, height]. */
  var MOUTH = [9, 0, 0, 3.4, 4.6];
  var PLAN = {
    square: true, large: true,
    paths: [
      /* Main gallery: portal, winding hall, behind the fall the deep chamber. */
      [MOUTH, [0, 0, 0, 2.1, 3.2], [-16, 0, -0.2, 2.0, 3.1], [-30, 0, -0.5, 2.2, 3.2], [-44, 0, -0.8, 8.4, 8.0], [-60, 0, -1.2, 2.1, 3.1], [-76, -3, -1.8, 2.0, 3.0], [-92, -4, -2.2, 6.6, 6.4]],
      /* West: stable of the pit ponies and the drowned level. */
      [[-44, 0, -0.8, 1.9, 2.9], [-48, -14, -1.0, 1.8, 2.8], [-51, -26, -1.4, 4.8, 4.2]],
      [[-51, -26, -1.4, 1.7, 2.7], [-65, -30, -2.6, 1.7, 2.7], [-79, -28, -3.4, 5.4, 5.0]],
      /* East: where the ore was cut. */
      [[-44, 0, -0.8, 1.9, 2.9], [-46, 13, -0.8, 1.8, 2.8], [-52, 24, -0.6, 1.7, 2.7], [-66, 29, -0.4, 5.0, 4.4]]
    ],
    pool: [-81, -28, -3.6, 3.9]
  };

  /* Rails, from the ore bunker in the settlement to the end of the mountain. */
  var MAIN = [[86, -10], [72, -9.4], [58, -7.6], [42, -3.4], [28, -0.4], [16, 0], [0, 0], [-16, 0], [-30, 0], [-44, 0], [-60, 0], [-76, -3], [-92, -4]];
  var SIDINGS = [
    [[25, -0.1], [34, 3.4], [44, 7.6], [54, 9.0], [66, 9.0]],
    [[-37, 0], [-42.6, 5], [-45.2, 9.5], [-46.6, 14], [-49.4, 19.2], [-52.2, 23.8], [-63, 28.6]],
    [[-38, 0], [-44.6, -5.6], [-48, -14], [-50.4, -23.6]]
  ];
  /* The gallery behind the winding hall came down. */
  var FALL = { x: -1.5, z: -68, r: 2.7, hits: 9, reach: 4.4 };

  /* Veins: from this point in this direction the wall carries ore. */
  var VEINS = [
    { type: "coal", x: 27, z: -66, dx: -0.55, dz: -0.84 }, { type: "coal", x: 30, z: -66, dx: 0.35, dz: -0.94 },
    { type: "ironOre", x: 30, z: -65, dx: 1, dz: 0.1 }, { type: "ironOre", x: 28, z: -65, dx: -1, dz: 0.25 },
    { type: "ironOre", x: 3, z: -45, dx: 0.8, dz: -0.6 }, { type: "copperOre", x: -3, z: -45, dx: -0.75, dz: -0.66 },
    { type: "copperOre", x: -28, z: -79, dx: -1, dz: 0.2 },
    { type: "copperOre", x: -4, z: -92, dx: -1, dz: 0.15 }, { type: "goldNugget", x: -4, z: -93, dx: -0.3, dz: -0.95 },
    { type: "quartz", x: -4, z: -92, dx: 0.7, dz: -0.7 }, { type: "ironOre", x: -4, z: -91, dx: 1, dz: 0.2 }
  ];

  /**
   * What one blow of the pickaxe brings: mostly the ore, always a chance of
   * stone; gold is rare even in its vein, and a worked-out vein gives little.
   */
  function yieldOf(type, tired, oreRoll, stoneRoll) {
    var share = (type === "goldNugget" ? 0.18 : type === "coal" ? 0.75 : 0.55) * (tired ? 0.15 : 1);
    return { ore: oreRoll < share ? 1 : 0, stone: stoneRoll < 0.5 ? 1 : 0 };
  }

  /** A smooth line through points [z, x] with the way along it. */
  class Rails {
    constructor(points) {
      var list = this.points = [], length = 0;
      function at(i) { return points[clamp(i, 0, points.length - 1)]; }
      for (var i = 0; i + 1 < points.length; i++) {
        var steps = Math.max(1, Math.round(Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]) / 0.5));
        for (var k = 0; k < steps + (i + 2 === points.length ? 1 : 0); k++) {
          var t = k / steps, p = [0, 1].map(function (c) {
            var a = at(i - 1)[c], b = at(i)[c], d = at(i + 1)[c], e = at(i + 2)[c];
            return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t);
          }), last = list[list.length - 1];
          if (last) length += Math.hypot(p[1] - last.x, p[0] - last.z);
          list.push({ x: p[1], z: p[0], s: length });
        }
      }
      this.length = length;
    }
    /** Point at a way s with the direction of growing s. */
    at(s) {
      var list = this.points, lo = 0, hi = list.length - 1;
      s = clamp(s, 0, this.length);
      while (hi - lo > 1) { var mid = lo + hi >> 1; if (list[mid].s <= s) lo = mid; else hi = mid; }
      var a = list[lo], b = list[hi], t = (s - a.s) / (b.s - a.s || 1), d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / d, dz: (b.z - a.z) / d };
    }
    /** Way of the point closest to x, z. */
    nearest(x, z) {
      var best = 0, bestD = Infinity;
      this.points.forEach(function (p) { var d = Math.hypot(p.x - x, p.z - z); if (d < bestD) { bestD = d; best = p.s; } });
      return best;
    }
  }
  var main = new Rails(MAIN), sidings = SIDINGS.map(function (p) { return new Rails(p); });

  /**
   * One step of a rolling lorry. cart: { s, v }; push -1..1 along growing s;
   * slope: rise per metre along s; from, to: the free piece of the track.
   * Returns the speed of a bump against its end, or 0.
   */
  function roll(cart, dt, push, slope, from, to) {
    var drag = 0.16 + Math.abs(cart.v) * 0.05, pull = push * 2.6 - 9.8 * slope * 0.6, v = cart.v + pull * dt;
    /* Rolling resistance slows down, but never pushes back. */
    var slowed = drag * dt * (push ? 0.6 : 1);
    v = Math.abs(v) <= slowed && !push ? 0 : v - Math.sign(v) * Math.min(Math.abs(v), slowed);
    cart.v = clamp(v, -7.5, 7.5);
    cart.s += cart.v * dt;
    if (cart.s >= from && cart.s <= to) return 0;
    var hit = Math.abs(cart.v);
    cart.s = clamp(cart.s, from, to);
    cart.v = hit > 1 ? -cart.v * 0.25 : 0;
    return hit;
  }

  InselAdventure.MinePlan = { PLAN: PLAN, FALL: FALL, VEINS: VEINS, Rails: Rails, main: main, sidings: sidings, yieldOf: yieldOf, roll: roll, START: main.nearest(0, 17) };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.MinePlan;
})(typeof globalThis !== "undefined" ? globalThis : this);
