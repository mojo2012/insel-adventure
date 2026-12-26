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
 *
 * Late sites came to the island after games had been saved on it. What grows
 * and lies about is numbered in the order it was planted, so late sites are
 * shaped and kept free only after planting, by site-clearing.js.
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

  /* The miners' settlement before the great mine: level from u0 to u1 and v0 to v1. */
  var YARD = { u0: 16, u1: 98, v0: -34, v1: 32, fall: 0.018 };

  /* The court of the temple of fire, before the stone face in the volcano. */
  var COURT = { u0: 14, u1: 92, v0: -31, v1: 31, fall: 0.02 };

  /* What the people of the sun left in the woods: point of the plan and form,
     see forest-relics.js. Chosen on open spots under the trees. */
  var FOREST = [
    [684, 897, "head"], [-22, 803, "altar"], [241, 1502, "pointer"], [-573, 316, "pillars"], [-285, -998, "fallen"], [401, -198, "gate"],
    [573, 2, "guardian"], [-98, -92, "stelae"], [396, 578, "snake"], [300, 217, "house"], [-493, -1221, "head"], [552, 1133, "altar"],
    [1790, 457, "pointer"], [-78, 1392, "pillars"], [141, 397, "fallen"], [-1136, -1206, "gate"], [-898, -967, "guardian"], [339, -431, "house"],
    [-900, 1231, "stelae"], [-219, 225, "snake"], [1095, 453, "head"], [584, 382, "altar"], [-313, 505, "pointer"], [-449, 1102, "guardian"],
    [-538, 566, "fallen"], [350, -1224, "pillars"], [-758, 439, "stelae"], [-954, 522, "house"], [-1328, 1054, "snake"], [1632, 675, "gate"],
    [129, -342, "head"], [-352, 754, "stelae"], [601, -470, "pointer"], [-1631, 490, "pillars"]
  ];
  /* Metres around each form that stay free. */
  var RELIC_ROOM = { head: 4.4, pillars: 4.6, guardian: 4.2, stelae: 4.4, pointer: 3.8, gate: 5.6, snake: 5.4, altar: 4.6, fallen: 4.4, house: 5.4 };

  /** Height of the ledge along the cliff. */
  function ledgeAt(a) {
    var wave = 0.7 * Math.sin(a * 0.05) + 0.4 * Math.sin(a * 0.13 + 1);
    if (a > CLIFF.half) return mix(CLIFF.ledge, CLIFF.top, clamp((a - CLIFF.half) / CLIFF.up, 0, 1)) + wave * smooth(CLIFF.half + 40, CLIFF.half, a);
    if (a < -CLIFF.half) return mix(CLIFF.ledge, 1.6, clamp((-CLIFF.half - a) / CLIFF.down, 0, 1)) + wave * smooth(-CLIFF.half - 40, -CLIFF.half, a);
    return CLIFF.ledge + wave;
  }

  /* The ship lost in the storm: rock (angle from the start, way out to sea), its
     distance from the rock and its turn; ashore: way along the coast, size. */
  var LOST = { turn: 0.17, out: 330, away: 45, yaw: -0.42, ashore: [[-140, "camp"], [-46, "few"], [70, "few"]] };
  /* Circles [x, z, radius] kept free of plants and stones. */
  var CAMP = [[-25, -31, 6], [-8, -16, 7], [3, -24, 4.5], [14, -20, 8], [27, -25, 5], [-17, -21, 4], [-13.5, -24, 3], [33, -20, 2]], FEW = [[0, -19, 4.5]];

  var BALLOON = { at: [-29, 1007], out: 3.5 };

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
      p = this.mountainFoot(-642.4, 506.2, 8);
      this.add("colliery", p.x, p.z, p.out, p.h, { clear: 13, face: true, late: true, deep: 108, wide: 46, crown: 13.5, yard: YARD, range: 150 });
      this.add("settlement", p.x, p.z, p.out, p.h, { clear: 0, late: true, yard: YARD });
      p = this.mountainFoot(520, -1002.4, 8);
      this.add("firetemple", p.x, p.z, p.out, p.h, { clear: 13, face: true, late: true, deep: 120, wide: 34, crown: 15.5, yard: COURT, range: 162 });
      this.add("firesite", p.x, p.z, p.out, p.h, { clear: 0, late: true, yard: COURT });
      var goals = [this.find("temple")[0], p];
      FOREST.forEach(function (d, n) {
        var at = model.place(d[0], d[1]), x = at[0], z = at[1], out = n * 2.4;
        if (d[2] === "pointer") {
          /* These show the way to the nearest temple. */
          var goal = goals.slice().sort(function (a, b) { return Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z); })[0];
          out = Math.atan2(goal.x - x, goal.z - z);
        }
        self.add("relic", x, z, out, model.carvedHeightAt(x, z), { clear: RELIC_ROOM[d[2]], late: true, form: d[2] });
      });
      this.shipwreck();
      /* A balloon in an old oak, in the woods north of the start, open to the widest gap. */
      p = model.place(BALLOON.at[0], BALLOON.at[1]);
      this.add("balloon", p[0], p[1], BALLOON.out, model.carvedHeightAt(p[0], p[1]), { late: true, form: "balloon", spots: [[0, 0, 7], [0, 7, 5.5], [0, 15, 5], [0, 22, 4]] });
      for (i = 0; i < this.list.length; i++) this.list[i].id = this.list[i].kind + (this.find(this.list[i].kind).indexOf(this.list[i]) || "");
    }
    /**
     * The "Albatros" on the lonely rock off the starting beach (see plan()
     * in sea-rocks.js), and what the sea carried to the shore: most of it in one
     * place, a few things nearer to the start to lead the way.
     */
    shipwreck() {
      var self = this, model = this.model, start = Math.atan2(model.spawn.z, model.spawn.x), theta = start - LOST.turn, r = model.coastRadius(theta) + LOST.out;
      var facing = Math.atan2(Math.cos(theta), Math.sin(theta)) + LOST.yaw, x = Math.cos(theta) * r, z = Math.sin(theta) * r;
      this.add("capsized", x - Math.cos(facing) * LOST.away, z + Math.sin(facing) * LOST.away, facing, 0, { clear: 0, late: true });
      LOST.ashore.forEach(function (d) {
        var p = self.coastPoint({ theta: start, radius: model.coastRadius(start) }, d[0], 0);
        self.add("flotsam", p.x, p.z, Math.atan2(Math.cos(p.theta), Math.sin(p.theta)), 1, { late: true, form: d[1], spots: d[1] === "camp" ? CAMP : FEW });
      });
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
    /** Foot of a mountain with room for a mine behind and a settlement before it. */
    mountainFoot(px, pz, range) {
      var model = this.model, at = model.place(px, pz), best = null, scale = Math.min(1, model.config.scale);
      for (var i = 0; i < 40; i++) {
        var a = i * 2.4, r = Math.sqrt(i / 40) * range * scale, x = at[0] + Math.cos(a) * r, z = at[1] + Math.sin(a) * r;
        var g = this.gradient(x, z, 30), steep = Math.hypot(g.x, g.z), here = model.carvedHeightAt(x, z);
        if (steep < 0.03) continue;
        var ox = -g.x / steep, oz = -g.z / steep, back = 0, front = 0;
        for (var k = 1; k <= 4; k++) {
          back += Math.min(30, model.carvedHeightAt(x - ox * k * 20, z - oz * k * 20) - here) / 4;
          for (var side = -1; side <= 1; side++) front += Math.abs(model.carvedHeightAt(x + ox * k * 22 + oz * side * 26, z + oz * k * 22 - ox * side * 26) - here) / 12;
        }
        var score = back - front * 3 - r * 0.02 / scale - (this.wet(x + ox * 50, z + oz * 50, 60) ? 30 : 0);
        if (!best || score > best.score) best = { x: x, z: z, out: Math.atan2(ox, oz), h: here, score: score };
      }
      return best || { x: at[0], z: at[1], out: 0, h: model.carvedHeightAt(at[0], at[1]) };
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
      for (var i = 0; i < this.list.length; i++) if (!this.list[i].late) h = this.shapeSite(this.list[i], x, z, h);
      return h;
    }
    /** Ground height with one place worked into it. */
    shapeSite(p, x, z, h) {
      var noise = this.model.noise, dx = x - p.x, dz = z - p.z;
      if (Math.abs(dx) > (p.range || 110) || Math.abs(dz) > (p.range || 110)) return h;
      if (p.flat) return mix(h, p.h, smooth(p.fade, p.flat, Math.hypot(dx, dz)));
      if (p.kind === "ship") return mix(h, p.h, smooth(34, 14, Math.hypot(dx, dz)));
      if (p.kind === "cliffCave") {
        /* A level step before the door. */
        var du = dx * p.ux + dz * p.uz, dv = Math.abs(dx * p.uz - dz * p.ux);
        return mix(h, p.h, smooth(20, 8, dv) * smooth(-3.5, 1, du) * smooth(16, 12.5, du));
      }
      if (!p.face) return h;
      var u = dx * p.ux + dz * p.uz, v = Math.abs(dx * p.uz - dz * p.ux);
      /* Knoll of rock over the mouth, level ground before it. */
      var crown = p.h + (p.crown || 9.5) + 2 * noise.value(x * 0.05 + 7, z * 0.05 + 2), deep = p.deep || 34;
      h = mix(h, Math.max(h, crown), smooth(p.wide ? p.wide + 24 : 26, p.wide || 10, v) * smooth(-0.5, -7.5, u) * smooth(-deep - 41, -deep, u));
      if (p.yard) h = mix(h, this.yardHeight(p, u) + 0.10 * noise.value(x * 0.09, z * 0.09), smooth(17, 0, this.yardDistance(p, x, z)));
      return mix(h, p.h, smooth(20, 7.5, v) * smooth(-4.5, 0.5, u) * smooth(34, 13, u));
    }
    yardHeight(p, u) { return p.h - Math.max(0, u - 6) * p.yard.fall; }
    /** Metres to the level ground of a settlement, 0 on it. */
    yardDistance(p, x, z) {
      var dx = x - p.x, dz = z - p.z, u = dx * p.ux + dz * p.uz, v = dx * p.uz - dz * p.ux, y = p.yard;
      return Math.hypot(Math.max(0, y.u0 - u, u - y.u1), Math.max(0, y.v0 - v, v - y.v1));
    }
    /** Works the late sites into the finished height grid and keeps them free from now on; returns the changed grid points. */
    open() {
      var self = this, model = this.model, row = model.terrainSegments + 1, step = model.terrainStep, half = model.terrainSize / 2, changed = [];
      this.opened = true;
      this.list.forEach(function (p) {
        if (!p.late || !p.range) return;
        for (var k = Math.ceil((p.z - p.range + half) / step); k <= (p.z + p.range + half) / step; k++) {
          for (var i = Math.ceil((p.x - p.range + half) / step); i <= (p.x + p.range + half) / step; i++) {
            var at = k * row + i, h = self.shapeSite(p, i * step - half, k * step - half, model.heights[at]);
            if (Math.abs(h - model.heights[at]) > 0.005) { model.heights[at] = h; changed.push(at); }
          }
        }
      });
      return changed;
    }
    /** On one of the late sites? */
    late(x, z, margin) {
      var self = this;
      return this.list.some(function (p) { return p.late && self.taken(p, x, z, margin || 0); });
    }

    nearLate(x, z) { return this.list.some(function (p) { return p.late && p.range && Math.abs(x - p.x) < p.range && Math.abs(z - p.z) < p.range; }); }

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
    /** Does this place need the spot? */
    taken(p, x, z, margin) {
      if (p.spots) {
        /* Palms may stand between the huts. */
        var lx = (x - p.x) * p.uz - (z - p.z) * p.ux, lz = (x - p.x) * p.ux + (z - p.z) * p.uz;
        return p.spots.some(function (s) { return Math.hypot(lx - s[0], lz - s[1]) < s[2] + margin; });
      }
      /* What stands in the woods can be seen from the front. */
      if (p.form && Math.hypot(x - p.x - p.ux * 5, z - p.z - p.uz * 5) < 3.6 + margin) return true;
      if (p.yard && Math.abs(x - p.x) < 150 && Math.abs(z - p.z) < 150 && this.yardDistance(p, x, z) < margin + 0.01) return true;
      if (p.late && p.face) {
        /* The new rock face is too steep for anything to stand on. */
        var dx = x - p.x, dz = z - p.z, u = dx * p.ux + dz * p.uz;
        if (u > -10 - margin && u < 2 + margin && Math.abs(dx * p.uz - dz * p.ux) < p.wide + 20) return true;
      }
      return !!p.clear && Math.hypot(x - p.x - (p.face ? p.ux * 4 : 0), z - p.z - (p.face ? p.uz * 4 : 0)) < p.clear + margin;
    }
    /** True where nothing may grow or lie about. */
    reserved(x, z, margin) {
      for (var i = 0; i < this.list.length; i++) {
        if (this.list[i].late && !this.opened) continue;
        if (this.taken(this.list[i], x, z, margin || 0)) return true;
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
  TerrainPlaces.YARD = YARD;
  TerrainPlaces.COURT = COURT;
  TerrainPlaces.FOREST = FOREST;

  InselAdventure.TerrainPlaces = TerrainPlaces;
  if (typeof module !== "undefined" && module.exports) module.exports = { TerrainPlaces: TerrainPlaces };
})(typeof globalThis !== "undefined" ? globalThis : this);
