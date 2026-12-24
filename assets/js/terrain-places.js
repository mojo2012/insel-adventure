/**
 * Insel Adventure - sites of the places worth finding.
 *
 * Chooses where villages, temples, caves, the mine and the sea wreck lie and
 * shapes the ground for them: level sites, a steep face for every cave mouth
 * and the great sea cliff with a ledge to walk along. Works on a TerrainModel,
 * without DOM or Three.js. Distances are metres and do not scale with the
 * island: a door is as high on a small island as on a large one.
 *
 * Site frame: u points out of the hillside (or out to sea), v to its left.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp, smooth = MathUtils.smooth;

  /* The cliff runs along the coast; a is the way along it in metres. */
  var CLIFF = { theta: -2.80, half: 130, ledge: 21, top: 47, up: 95, down: 85 };
  var VILLAGE = 0.80, SHIP = -2.99;   // directions from the middle of the island

  /* Stilt huts of the village: x along the beach, z out to sea, turn, half
     width, half depth, floor above ground, state, fixed floor height, no steps. */
  var HUTS = [
    [-11, -4, 0.35, 2.6, 2.0, 1.1, "good"], [10, -3, -0.4, 2.9, 2.2, 1.0, "open"], [-22, 6, 0.6, 2.4, 1.9, 1.2, "broken"],
    [23, -1, -0.6, 2.5, 2.0, 1.1, "fallen"], [1, -16, 0, 3.6, 2.5, 1.2, "good"], [-31, -7, 0.5, 2.3, 1.8, 1.0, "fallen"],
    [33, 11, -0.7, 2.5, 1.9, 1.3, "broken"], [13.2, 52.5, -1.5708, 2.7, 2.1, 0, "good", 1.45, true]
  ];

  /** Height of the ledge along the cliff. */
  function ledgeAt(a) {
    var wave = 0.7 * Math.sin(a * 0.05) + 0.4 * Math.sin(a * 0.13 + 1);
    if (a > CLIFF.half) return mix(CLIFF.ledge, CLIFF.top, clamp((a - CLIFF.half) / CLIFF.up, 0, 1)) + wave * smooth(CLIFF.half + 40, CLIFF.half, a);
    if (a < -CLIFF.half) return mix(CLIFF.ledge, 1.6, clamp((-CLIFF.half - a) / CLIFF.down, 0, 1)) + wave * smooth(-CLIFF.half - 40, -CLIFF.half, a);
    return CLIFF.ledge + wave;
  }

  class TerrainPlaces {
    constructor(model) {
      this.model = model;
      this.list = [];
      this.cliff = { theta: CLIFF.theta, radius: model.coastRadius(CLIFF.theta) };
      this.village = { theta: VILLAGE, radius: model.coastRadius(VILLAGE) };
      this.plan();
    }

    /** Point by way a along the coast and distance s from the sea. */
    coastPoint(frame, a, s) {
      var theta = frame.theta + a / frame.radius, r = this.model.coastRadius(theta) - s;
      return { x: Math.cos(theta) * r, z: Math.sin(theta) * r, theta: theta };
    }
    along(frame, theta) {
      var d = theta - frame.theta;
      return Math.atan2(Math.sin(d), Math.cos(d)) * frame.radius;
    }

    add(kind, x, z, out, h, extra) {
      var place = Object.assign({ kind: kind, x: x, z: z, ux: Math.sin(out), uz: Math.cos(out), rot: out, h: h, clear: 14 }, extra);
      this.list.push(place);
      return place;
    }
    find(kind) { return this.list.filter(function (p) { return p.kind === kind; }); }

    plan() {
      var model = this.model, self = this, i, p;
      /* Dwellings in the cliff, on the ledge. */
      [[-96, "small"], [-46, "home"], [6, "hall"], [58, "small"], [100, "store"]].forEach(function (d, n) {
        p = self.coastPoint(self.cliff, d[0], 25);
        self.add("cliffCave", p.x, p.z, Math.atan2(Math.cos(p.theta), Math.sin(p.theta)), ledgeAt(d[0]), { a: d[0], room: d[1], index: n, clear: 9 });
      });
      p = this.coastPoint(this.village, 0, 34);
      this.add("village", p.x, p.z, Math.atan2(Math.cos(p.theta), Math.sin(p.theta)), 2.3, { clear: 62, spots: HUTS.map(function (h) { return [h[0], h[1], h[3] + 3.6]; }).concat([[0, 0, 7.5], [0, 14, 9], [2, 24, 8], [-15, 21, 7], [16, 20, 8], [-30, 28, 7], [34, 26, 5]]) });
      p = this.coastPoint({ theta: SHIP, radius: model.coastRadius(SHIP) }, 0, -58);
      this.add("ship", p.x, p.z, Math.atan2(Math.cos(p.theta), Math.sin(p.theta)), -5.2, { clear: 0 });
      /* The temple stands where the old ruins are, the fortress on a ridge. */
      p = model.landmarks[5];
      this.add("temple", p.x, p.z, Math.atan2(-p.x, -p.z), this.level(p.x, p.z, 30), { clear: 52, flat: 38, fade: 100 });
      p = this.ridge(-520, -640, 170);
      this.add("fortress", p.x, p.z, p.out, this.level(p.x, p.z, 12) + 1, { clear: 36, flat: 25, fade: 52 });
      [["mine", -930, 800], ["cave", -330, 1130], ["cave", -1000, -660], ["cave", 480, -640]].forEach(function (d, n) {
        var at = self.hillside(d[1], d[2], 190);
        self.add(d[0], at.x, at.z, at.out, at.h, { index: n, clear: 13, face: true });
      });
      for (i = 0; i < this.list.length; i++) this.list[i].id = this.list[i].kind + (this.find(this.list[i].kind).indexOf(this.list[i]) || "");
    }
    level(x, z, r) {
      var sum = 0;
      for (var i = 0; i < 12; i++) sum += this.model.carvedHeightAt(x + Math.cos(i * 0.5236) * r, z + Math.sin(i * 0.5236) * r);
      return sum / 12;
    }
    /** Highest spot nearby that is not the authored summit, looking downhill. */
    ridge(px, pz, range) {
      var model = this.model, at = model.place(px, pz), best = null, scale = Math.min(1, model.config.scale);
      for (var i = 0; i < 90; i++) {
        var a = i * 2.4, r = Math.sqrt(i / 90) * range * scale, x = at[0] + Math.cos(a) * r, z = at[1] + Math.sin(a) * r;
        if (Math.hypot(x - model.peaks[0].x, z - model.peaks[0].z) < 150 * scale || this.wet(x, z, 60)) continue;
        var h = model.carvedHeightAt(x, z);
        if (!best || h > best.h) best = { x: x, z: z, h: h };
      }
      best = best || { x: at[0], z: at[1] };
      var g = this.gradient(best.x, best.z, 60);
      best.out = Math.atan2(-g.x, -g.z);
      return best;
    }
    gradient(x, z, e) {
      var m = this.model;
      return { x: (m.carvedHeightAt(x + e, z) - m.carvedHeightAt(x - e, z)) / (2 * e), z: (m.carvedHeightAt(x, z + e) - m.carvedHeightAt(x, z - e)) / (2 * e) };
    }
    wet(x, z, margin) {
      var river = this.model.riverInfo(x, z);
      return this.model.inLake(x, z, margin) || (river && river.dist < margin * 0.7) || this.model.coastDistance(x, z) > 0.95;
    }
    /** The trail grid does not exist yet while the sites are chosen. */
    trailDistance(x, z) {
      var best = 1e9;
      this.model.trails.forEach(function (trail) {
        for (var i = 0; i + 1 < trail.length; i++) {
          var a = trail[i], bx = trail[i + 1][0] - a[0], bz = trail[i + 1][1] - a[1];
          var t = clamp(((x - a[0]) * bx + (z - a[1]) * bz) / (bx * bx + bz * bz || 1), 0, 1);
          best = Math.min(best, Math.hypot(x - a[0] - bx * t, z - a[1] - bz * t));
        }
      });
      return best;
    }
    /** Steep, dry spot near a point of the plan for a hole in the ground. */
    hillside(px, pz, range) {
      var model = this.model, at = model.place(px, pz), best = null, scale = Math.min(1, model.config.scale);
      for (var i = 0; i < 160; i++) {
        var a = i * 2.4, r = Math.sqrt(i / 160) * range * scale, x = at[0] + Math.cos(a) * r, z = at[1] + Math.sin(a) * r;
        if (this.wet(x, z, 45)) continue;
        var g = this.gradient(x, z, 9), steep = Math.hypot(g.x, g.z);
        if (steep < 0.05) continue;
        var ox = -g.x / steep, oz = -g.z / steep;
        /* Hill behind, gentle ground in front, not in the way of a trail. */
        var here = model.carvedHeightAt(x, z), back = model.carvedHeightAt(x - ox * 28, z - oz * 28) - here;
        var front = Math.abs(model.carvedHeightAt(x + ox * 22, z + oz * 22) - here) / 22;
        var score = Math.min(back, 22) - front * 26 - Math.max(0, 22 - this.trailDistance(x, z)) * 2 - r * 0.02 / scale;
        if (here < 4) score -= 20;
        if (!best || score > best.score) best = { x: x, z: z, out: Math.atan2(ox, oz), h: here, score: score };
      }
      return best || { x: at[0], z: at[1], out: 0, h: model.carvedHeightAt(at[0], at[1]) };
    }

    /** Ground height with the sites worked into it. */
    shape(x, z, h) {
      var theta = Math.atan2(z, x), r = Math.hypot(x, z), noise = this.model.noise;
      var s = this.model.coastRadius(theta) - r, a = this.along(this.cliff, theta);
      if (Math.abs(a) < CLIFF.half + 330 && s > -30 && s < 280) {
        /* Land behind the edge, falling back to its own height at the ends. */
        var wide = smooth(-CLIFF.half - 270, -CLIFF.half - 95, a) * smooth(CLIFF.half + 290, CLIFF.half + 110, a);
        var top = CLIFF.top + 3.5 * noise.value(x * 0.017 + 3, z * 0.017 + 8) + smooth(30, 160, s) * 8;
        var land = mix(h, Math.max(h, top), wide * smooth(250, 110, s));
        var ledge = Math.min(ledgeAt(a), land), jag = 1.6 * noise.value(a * 0.06, 4.5);
        var path = a > -CLIFF.half - CLIFF.down - 40 && a < CLIFF.half + CLIFF.up + 5 ? smooth(-CLIFF.half - CLIFF.down - 45, -CLIFF.half - CLIFF.down, a) * smooth(CLIFF.half + CLIFF.up + 5, CLIFF.half + CLIFF.up - 20, a) : 0;
        var upper = smooth(25, 32, s);
        if (this.settled) upper *= smooth(0.08, 0.5, upper);
        /* Sea foot - lower wall - ledge - upper wall - land. */
        var step = mix(mix(Math.min(h, 0.6), ledge, smooth(1 + jag, 9 + jag, s)), land, upper);
        var plain = mix(Math.min(h, 0.6), land, smooth(1 + jag, 14 + jag, s));
        if (s > 0) h = mix(h, mix(plain, step, path), Math.max(wide, path));
      }
      a = this.along(this.village, theta);
      if (Math.abs(a) < 125 && s > -10 && s < 170) {
        h = mix(h, 0.3 + 2.0 * smooth(4, 30, s) + Math.max(0, s - 60) * 0.03 + 0.25 * noise.value(x * 0.05, z * 0.05), smooth(120, 62, Math.abs(a)) * smooth(-4, 6, s) * smooth(165, 80, s));
      }
      for (var i = 0; i < this.list.length; i++) {
        var p = this.list[i], dx = x - p.x, dz = z - p.z;
        if (Math.abs(dx) > 110 || Math.abs(dz) > 110) continue;
        if (p.flat) h = mix(h, p.h, smooth(p.fade, p.flat, Math.hypot(dx, dz)));
        else if (p.kind === "ship") h = mix(h, p.h, smooth(34, 14, Math.hypot(dx, dz)));
        else if (p.kind === "cliffCave") {
          /* A level step before the door. */
          var du = dx * p.ux + dz * p.uz, dv = Math.abs(dx * p.uz - dz * p.ux);
          h = mix(h, p.h, smooth(20, 8, dv) * smooth(-3.5, 1, du) * smooth(16, 12.5, du));
        }
        else if (p.face) {
          var u = dx * p.ux + dz * p.uz, v = Math.abs(dx * p.uz - dz * p.ux);
          /* Knoll of rock over the mouth, level ground before it. */
          var crown = p.h + 9.5 + 2 * noise.value(x * 0.05 + 7, z * 0.05 + 2);
          h = mix(h, Math.max(h, crown), smooth(26, 10, v) * smooth(-0.5, -7.5, u) * smooth(-75, -34, u));
          h = mix(h, p.h, smooth(20, 7.5, v) * smooth(-4.5, 0.5, u) * smooth(34, 13, u));
        }
      }
      return h;
    }

    /** Water kept free of rocks: around the wreck, the piers and the cliff view. */
    seaFree(x, z, r) {
      return this.list.every(function (p) {
        return p.kind === "ship" ? Math.hypot(x - p.x, z - p.z) > 30 + r : p.kind === "village" ? Math.hypot(x - p.x - p.ux * 45, z - p.z - p.uz * 45) > 62 + r : true;
      });
    }
    /** The strip along the foot of the upper cliff wall, where rock has come down. */
    cliffFoot(x, z) {
      var theta = Math.atan2(z, x), a = this.along(this.cliff, theta);
      if (a < -CLIFF.half - 80 || a > CLIFF.half + CLIFF.up + 5) return false;
      var s = this.model.coastRadius(theta) - Math.hypot(x, z);
      return s > 17 && s < 33;
    }
    /** True where nothing may grow or lie about. */
    reserved(x, z, margin) {
      for (var i = 0; i < this.list.length; i++) {
        var p = this.list[i], r = p.clear + (margin || 0);
        if (p.spots) {
          /* Palms may stand between the huts. */
          var lx = (x - p.x) * p.uz - (z - p.z) * p.ux, lz = (x - p.x) * p.ux + (z - p.z) * p.uz;
          if (p.spots.some(function (s) { return Math.hypot(lx - s[0], lz - s[1]) < s[2] + (margin || 0); })) return true;
        } else if (p.clear && Math.hypot(x - p.x - (p.face ? p.ux * 4 : 0), z - p.z - (p.face ? p.uz * 4 : 0)) < r) return true;
      }
      /* The ledge stays free to walk on. */
      var theta = Math.atan2(z, x), a = this.along(this.cliff, theta);
      if (a > -CLIFF.half - CLIFF.down && a < CLIFF.half + CLIFF.up) {
        var s = this.model.coastRadius(theta) - Math.hypot(x, z);
        if (s < 34) return true;
      }
      return false;
    }
  }
  TerrainPlaces.CLIFF = CLIFF;
  TerrainPlaces.HUTS = HUTS;

  InselAdventure.TerrainPlaces = TerrainPlaces;
  if (typeof module !== "undefined" && module.exports) module.exports = { TerrainPlaces: TerrainPlaces };
})(typeof globalThis !== "undefined" ? globalThis : this);
