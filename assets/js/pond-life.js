/**
 * Insel Adventure - water lilies and frogs on calm fresh water.
 *
 * - PondLife.lilySite / colony / frogHomes: where they live. Water lilies need
 *   still, not too deep water near a bank: slow lowland reaches and lakes,
 *   never rapids, fords or salt water. Places depend on the position only.
 * - PondLife.Frog: sits, looks around, hops, swims, and dives away from
 *   whoever comes too near or too loudly.
 * - PondLife.Pond: all frogs around the player, catching and coming back.
 * - PondLife.create: the picture (Three.js). Everything above is free of it.
 *
 * world: levelAt(x, z) height of fresh water or 0, depthAt(x, z), groundAt(x, z),
 * flowAt(x, z) slope of the river bed (0 in a lake), blocked(x, z) optional.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  if (typeof require === "function" && !InselAdventure.SeededRandom) require("./core.js");
  var MathUtils = InselAdventure.MathUtils, clamp01 = MathUtils.clamp01, mix = MathUtils.lerp, smooth = MathUtils.smooth;

  var CELL = 24;            // metres; at most one colony of lilies per cell
  var BACK_HOURS = 24;      // a caught frog is replaced after a day
  var FRESH = 0.35;         // below this height river water is brackish
  var CATCH_REACH = 2.6, HOOP = 0.8;

  /* ---------- Where they live ---------- */
  /** How much a spot suits water lilies, 0..1. */
  function lilySite(site) {
    if (!(site.level > FRESH) || site.blocked) return 0;
    return smooth(0.25, 0.45, site.depth) * (1 - smooth(1.5, 2.2, site.depth)) *
      (1 - smooth(0.008, 0.022, site.flow)) * (1 - smooth(4, 9, site.shore));
  }
  /** Distance to the nearest bank, up to 9 m. */
  function shoreAt(world, x, z) {
    for (var d = 1; d < 9; d += 1.6) {
      for (var k = 0; k < 8; k++) {
        var a = k / 8 * Math.PI * 2;
        if (world.depthAt(x + Math.cos(a) * d, z + Math.sin(a) * d) < 0.05) return d;
      }
    }
    return 9;
  }
  function siteAt(world, x, z) {
    var level = world.levelAt(x, z), depth = level > FRESH ? world.depthAt(x, z) : 0;
    if (depth < 0.25) return { level: level, depth: depth, flow: 0, shore: 0 };
    return { level: level, depth: depth, flow: world.flowAt(x, z), shore: shoreAt(world, x, z), blocked: !!(world.blocked && world.blocked(x, z)) };
  }
  function seedOf(cx, cz) { return (Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663) ^ 0x51ab) >>> 0; }
  /** The colony of a cell or null: { x, z, level, pads: [{ x, z, r, y, turn, flower }] }. */
  function colony(world, cx, cz) {
    var r = InselAdventure.SeededRandom.source(seedOf(cx, cz)), found = null, i;
    for (i = 0; i < 14 && !found; i++) {
      var x = (cx + r()) * CELL, z = (cz + r()) * CELL, want = r();
      if (world.levelAt(x, z) > FRESH && want * 0.8 < lilySite(siteAt(world, x, z))) found = { x: x, z: z, level: world.levelAt(x, z), pads: [] };
    }
    if (!found) return null;
    var most = 10 + Math.floor(r() * 26), spread = 1.3 + most * 0.075, pink = r() < 0.3;
    for (i = 0; i < most * 4 && found.pads.length < most; i++) {
      var a = r() * Math.PI * 2, d = Math.sqrt(r()) * spread, size = mix(0.15, 0.34, r()) * mix(1, 0.75, d / spread);
      var px = found.x + Math.cos(a) * d * 1.25, pz = found.z + Math.sin(a) * d, turn = r() * 6.283, bloom = r();
      if (found.pads.some(function (p) { return Math.hypot(p.x - px, p.z - pz) < (p.r + size) * 0.92; })) continue;
      var level = world.levelAt(px, pz);
      /* The whole leaf has to float, and on the same water. */
      if (Math.abs(level - found.level) > 0.06 || world.depthAt(px, pz) < 0.22 || world.blocked && world.blocked(px, pz)) continue;
      if (![0, 1, 2, 3].every(function (k) { return world.depthAt(px + Math.cos(k * 1.571) * size, pz + Math.sin(k * 1.571) * size) > 0.05; })) continue;
      found.pads.push({ x: px, z: pz, r: size, y: level, turn: turn, flower: bloom < 0.24 && size > 0.2 ? (pink ? 2 : 1) : 0 });
    }
    return found.pads.length > 3 ? found : null;
  }
  /** Frogs of a colony: { id, x, z, refuge, spots } - spots are leaves and places on the bank. */
  function frogHomes(world, cx, cz, home) {
    if (!home) return [];
    var r = InselAdventure.SeededRandom.source(seedOf(cx, cz) + 7), spots = [], out = [], i;
    home.pads.forEach(function (p) { if (p.r > 0.2) spots.push({ x: p.x, z: p.z, pad: p }); });
    for (i = 0; i < 40 && spots.length < 40; i++) {
      var a = r() * Math.PI * 2, d = 1.5 + r() * 8, x = home.x + Math.cos(a) * d, z = home.z + Math.sin(a) * d;
      if (world.depthAt(x, z) > 0.02 || Math.abs(world.groundAt(x, z) - home.level) > 0.7 || world.blocked && world.blocked(x, z)) continue;
      spots.push({ x: x, z: z, pad: null });
    }
    if (!spots.length) return out;
    var many = 1 + Math.floor(r() * 3);
    for (i = 0; i < many; i++) {
      var at = spots[Math.floor(r() * spots.length)];
      out.push({ id: cx + "," + cz + "," + i, x: at.x, z: at.z, spot: at, refuge: { x: home.x, z: home.z }, spots: spots, size: mix(0.85, 1.15, r()), tone: r() });
    }
    return out;
  }

  /* ---------- Frog ---------- */
  var HOP = 0.95, HOP_TIME = 0.42, SWIM = 0.75;
  class Frog {
    constructor(home, world, random) {
      this.home = home; this.world = world; this.random = random || Math.random;
      this.x = home.x; this.z = home.z; this.heading = this.random() * 6.283;
      this.pad = home.spot && home.spot.pad || null;
      this.mode = "sit"; this.wait = 1 + this.random() * 5; this.alarm = 0;
      this.stretch = 0; this.breath = 0; this.goal = null; this.hop = null; this.fleeing = false;
      this.y = this.rest(this.x, this.z);
    }
    /** Height at which it sits or swims. */
    rest(x, z) {
      if (this.pad && Math.hypot(this.pad.x - x, this.pad.z - z) < this.pad.r) return this.pad.y + 0.025;
      return this.inWater(x, z) ? this.world.levelAt(x, z) - 0.045 : this.world.groundAt(x, z);
    }
    inWater(x, z) { return this.world.depthAt(x, z) > 0.08; }
    get hidden() { return this.mode === "under"; }
    /** From how far it notices someone: { x, z, speed, noise }. */
    static alarmAt(player) { return 0.7 + (0.5 + Math.min(player.speed || 0, 6) * 0.62) * (player.noise == null ? 1 : player.noise); }
    /** Returns "splash" when it goes into the water, "croak" when it calls. */
    update(dt, player) {
      var near = player ? Math.hypot(player.x - this.x, player.z - this.z) : 1e9;
      if (this.mode === "under") {
        this.wait -= dt;
        if (this.wait > 0) return null;
        if (near < 4) { this.wait = 1.5; return null; }
        this.mode = "sit"; this.wait = 1 + this.random() * 2; this.fleeing = false; this.goal = null;
        this.y = this.rest(this.x, this.z);
        return null;
      }
      if (!this.fleeing && player && near < Frog.alarmAt(player)) {
        this.alarm += dt;
        if (this.alarm > 0.45) this.flee();
      } else if (!this.fleeing) this.alarm = Math.max(0, this.alarm - dt * 0.5);
      if (this.hop) return this.fly(dt);
      if (this.mode === "swim") return this.swim(dt);
      this.stretch = Math.max(0, this.stretch - dt * 6);
      this.wait -= dt;
      if (this.wait > 0) return null;
      if (this.goal) return this.go();
      if (this.random() < 0.35) { this.wait = 2 + this.random() * 4; return "croak"; }
      this.goal = this.nextSpot();
      return this.go();
    }
    flee() {
      this.fleeing = true; this.alarm = 0; this.wait = 0;
      this.goal = { x: this.home.refuge.x, z: this.home.refuge.z, pad: null };
      if (this.mode === "swim") this.dive();
    }
    dive() {
      this.mode = "under"; this.wait = 7 + this.random() * 7; this.stretch = 0; this.pad = null; this.hop = null;
      this.x = this.home.refuge.x; this.z = this.home.refuge.z;
    }
    /** Mostly a place close by, now and then one across the water. */
    nextSpot() {
      var self = this, far = this.random() < 0.2 ? 9 : 2.2;
      var near = this.home.spots.filter(function (s) { var d = Math.hypot(s.x - self.x, s.z - self.z); return d > 0.25 && d < far; });
      if (!near.length) near = this.home.spots;
      return near[Math.floor(this.random() * near.length)] || null;
    }
    /** Next hop towards the goal. */
    go() {
      var g = this.goal, dx = g.x - this.x, dz = g.z - this.z, d = Math.hypot(dx, dz);
      if (d < 0.08) { this.arrive(); return null; }
      var step = Math.min(d, HOP * (this.fleeing ? 1.15 : 0.75 + this.random() * 0.25)), last = step > d - 0.05;
      this.heading = Math.atan2(dx, dz);
      var tx = this.x + dx / d * step, tz = this.z + dz / d * step;
      this.hop = { t: 0, x: this.x, z: this.z, y: this.y, tx: tx, tz: tz, pad: last ? g.pad : null, high: 0.12 + step * 0.22 };
      return null;
    }
    arrive() {
      this.goal = null; this.mode = "sit"; this.wait = 1.5 + this.random() * 6;
    }
    fly(dt) {
      var h = this.hop;
      h.t = Math.min(1, h.t + dt / HOP_TIME);
      this.x = mix(h.x, h.tx, h.t); this.z = mix(h.z, h.tz, h.t);
      if (h.t < 1) {
        if (h.ty == null) { this.pad = h.pad; h.ty = this.rest(h.tx, h.tz); }
        this.y = mix(h.y, h.ty, h.t) + Math.sin(h.t * Math.PI) * h.high;
        this.stretch = Math.sin(Math.min(1, h.t * 1.25) * Math.PI);
        return null;
      }
      this.pad = h.pad; this.hop = null; this.y = this.rest(this.x, this.z);
      if (!this.pad && this.inWater(this.x, this.z)) {
        if (this.fleeing) this.dive(); else this.mode = "swim";
        return "splash";
      }
      this.mode = "sit"; this.wait = this.fleeing ? 0.06 : 0.25 + this.random() * 0.8;
      if (!this.goal || Math.hypot(this.goal.x - this.x, this.goal.z - this.z) < 0.08) {
        this.arrive();
        if (this.fleeing) this.fleeing = false;
      }
      return null;
    }
    swim(dt) {
      var g = this.goal || (this.goal = this.nextSpot()), dx = g.x - this.x, dz = g.z - this.z, d = Math.hypot(dx, dz);
      this.heading += MathUtils.turn(this.heading, Math.atan2(dx, dz)) * Math.min(1, dt * 5);
      /* Close to a leaf or the bank it jumps out. */
      if (d < 0.75 || !this.inWater(this.x + dx / d * 0.35, this.z + dz / d * 0.35)) { this.mode = "sit"; this.wait = 0; return this.go(); }
      this.breath += dt * 5;
      this.stretch = 0.5 + 0.5 * Math.sin(this.breath);
      var by = SWIM * dt * (0.6 + 0.8 * this.stretch);
      this.x += dx / d * by; this.z += dz / d * by; this.y = this.rest(this.x, this.z);
      return null;
    }
  }

  /* ---------- All of them around the player ---------- */
  class Pond {
    constructor(world, random) { this.world = world; this.random = random || Math.random; this.cells = new Map(); this.caught = new Map(); this.frogs = []; this.now = 0; }
    cell(cx, cz) {
      var key = cx + "," + cz, cell = this.cells.get(key);
      if (!cell) {
        var c = colony(this.world, cx, cz);
        cell = { colony: c, homes: frogHomes(this.world, cx, cz, c), frogs: null };
        this.cells.set(key, cell);
      }
      return cell;
    }
    known(cx, cz) { return this.cells.has(cx + "," + cz); }
    /** Choose which frogs are awake. */
    gather(x, z, reach) {
      var self = this, list = [];
      this.caught.forEach(function (at, id) { if (self.now - at >= BACK_HOURS || at > self.now + 1) self.caught.delete(id); });
      this.cells.forEach(function (cell) {
        if (!cell.colony) return;
        if (Math.hypot(cell.colony.x - x, cell.colony.z - z) > reach) { cell.frogs = null; return; }
        if (!cell.frogs) cell.frogs = cell.homes.map(function (home) { return new Frog(home, self.world, self.random); });
        cell.frogs.forEach(function (frog) { if (!self.caught.has(frog.home.id)) list.push(frog); });
      });
      return (this.frogs = list);
    }
    /** Closest visible frog; accept(x, z) may refuse a direction. */
    nearest(x, z, reach, accept) {
      var best = null, least = reach == null ? CATCH_REACH : reach;
      this.frogs.forEach(function (frog) {
        var d = Math.hypot(frog.x - x, frog.z - z);
        if (!frog.hidden && d < least && (!accept || accept(frog.x, frog.z))) { best = frog; least = d; }
      });
      return best;
    }
    /** The net comes down at a place: the frog under it, or null. */
    net(x, z) {
      var frog = this.nearest(x, z, HOOP);
      if (!frog) return null;
      this.caught.set(frog.home.id, this.now);
      this.frogs.splice(this.frogs.indexOf(frog), 1);
      return frog;
    }
    /** A stroke that missed frightens everyone near. */
    startle(x, z, reach) {
      this.frogs.forEach(function (f) { if (!f.hidden && !f.fleeing && Math.hypot(f.x - x, f.z - z) < reach) f.flee(); });
    }
    serialize() { return Array.from(this.caught, function (e) { return [e[0], Math.round(e[1] * 10) / 10]; }); }
    restore(list, now) {
      var self = this;
      this.caught.clear(); this.now = now;
      (Array.isArray(list) ? list : []).slice(0, 500).forEach(function (e) {
        if (Array.isArray(e) && typeof e[0] === "string" && typeof e[1] === "number" && e[1] <= now + 1 && now - e[1] < BACK_HOURS) self.caught.set(e[0], e[1]);
      });
    }
  }

  /* ---------- Models ---------- */
  /** Floating leaf of radius 1 with its notch, veins and a slightly raised rim. */
  /** leaf: place of a photographed round leaf on its sheet (PhotoScans.leafUv), optional. */
  function padGeometry(THREE, leaf) {
    var pos = [], nor = [], col = [], uv = [], idx = [], n = 30, rings = [0, 0.35, 0.72, 0.95, 1], gap = 0.20;
    rings.forEach(function (f, i) {
      for (var k = 0; k <= n; k++) {
        var a = gap + k / n * (Math.PI * 2 - gap * 2), r = f * (1 + 0.025 * Math.sin(a * 5)), vein = k % 3 === 0 ? 1.22 : 0.96;
        pos.push(Math.cos(a) * r, i === 4 ? 0.055 : 0.012 * Math.sin(a * 3 + 1) * f, Math.sin(a) * r);
        nor.push(-Math.cos(a) * (i > 2 ? 0.35 : 0), 1, -Math.sin(a) * (i > 2 ? 0.35 : 0));
        /* Green in the middle, reddish at the rim. */
        var rim = smooth(0.7, 1, f);
        if (leaf) uv.push(mix(leaf[0], leaf[1], 0.47 + Math.sin(a) * f * 0.36), mix(leaf[3], leaf[2], 0.43 + Math.cos(a) * f * 0.34));
        col.push(mix(0.075, 0.16, rim) * vein, mix(0.205, 0.17, rim) * vein, mix(0.040, 0.045, rim) * vein);
        if (i && k < n) { var q = i * (n + 1) + k, p = q - n - 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
      }
    });
    return InselAdventure.MeshTools.bufferGeometry(THREE, leaf ? { position: pos, normal: nor, color: col.map(function (v) { return v * 3; }), uv: uv } : { position: pos, normal: nor, color: col }, idx);
  }
  /** Flower of radius 1: whorls of pointed petals around yellow stamens. */
  function flowerGeometry(THREE) {
    var pos = [], nor = [], col = [], idx = [];
    function petal(turn, open, length, wide, color) {
      var c = Math.cos(turn), s = Math.sin(turn), base = pos.length / 3;
      [[0.06, 0.4], [0.35, 0.9], [0.68, 1], [0.90, 0.55], [1, 0]].forEach(function (row, i) {
        /* Rises steeply or lies flat, always curling up at the tip. */
        var out = length * row[0] * Math.cos(open), up = length * (row[0] * Math.sin(open) + 0.16 * row[0] * row[0]);
        [-1, 0, 1].forEach(function (k) {
          var w = k * wide * row[1], lift = up + (k ? 0.05 * row[1] : 0), shade = mix(0.82, 1.05, row[0]);
          pos.push(c * out - s * w, lift, s * out + c * w);
          nor.push(-c * Math.sin(open) * 0.6 - s * k * -0.3, 1, -s * Math.sin(open) * 0.6 + c * k * -0.3);
          col.push(color[0] * shade, color[1] * shade, color[2] * shade);
        });
        if (i) for (var q = 0; q < 2; q++) { var b = base + i * 3 + q; idx.push(b - 3, b - 2, b, b - 2, b + 1, b); }
      });
    }
    var i;
    for (i = 0; i < 4; i++) petal(i * 1.571 + 0.4, 0.05, 1, 0.20, [0.12, 0.22, 0.07]);
    for (i = 0; i < 9; i++) petal(i * 0.698, 0.22, 1, 0.19, [0.92, 0.90, 0.86]);
    for (i = 0; i < 8; i++) petal(i * 0.785 + 0.3, 0.62, 0.88, 0.17, [0.96, 0.94, 0.90]);
    for (i = 0; i < 6; i++) petal(i * 1.047 + 0.1, 0.98, 0.72, 0.14, [1, 0.98, 0.95]);
    for (i = 0; i < 12; i++) petal(i * 0.5236, 0.85 + (i % 2) * 0.35, 0.52, 0.04, [0.95, 0.60, 0.05]);
    return InselAdventure.MeshTools.bufferGeometry(THREE, { position: pos, normal: nor, color: col }, idx);
  }
  /**
   * Frog, nose towards +z, about 1 long. leap 0 sits, 1 is stretched out;
   * both have the same vertices, so the shader can blend between them.
   */
  function frogShape(leap) {
    var pos = [], col = [], idx = [];
    function skin(nx, ny, x, z) {
      /* Dark spots and a light line on a green back, pale belly. */
      var up = smooth(-0.35, 0.25, ny), spot = Math.sin(x * 31 + 1.3) * Math.sin(z * 23 + 0.7) > 0.52 ? 0.42 : 1, line = Math.abs(Math.abs(x) - 0.105) < 0.02 ? 1.5 : 1;
      return [mix(0.55, 0.16 * spot * line, up), mix(0.53, 0.30 * spot * line, up), mix(0.36, 0.055 * spot * line, up)];
    }
    /** Tube through rings [x, y, z, rx, ry] with closed ends. */
    function tube(rings, sides, color) {
      var base = pos.length / 3;
      rings.forEach(function (q, i) {
        for (var k = 0; k <= sides; k++) {
          var a = k / sides * Math.PI * 2, nx = Math.cos(a), ny = Math.sin(a), x = q[0] + nx * q[3], y = q[1] + ny * q[4];
          pos.push(x, y, q[2]);
          var c = color || skin(nx, ny, x, q[5] == null ? q[2] : q[5]);
          col.push(c[0], c[1], c[2]);
          if (i && k < sides) { var b = base + i * (sides + 1) + k, p = b - sides - 1; idx.push(p, p + 1, b, p + 1, b + 1, b); }
        }
      });
    }
    /** Limb between joints, round across its own direction. */
    function limb(joints, sides) {
      var base = pos.length / 3;
      joints.forEach(function (j, i) {
        var a = joints[Math.max(0, i - 1)], b = joints[Math.min(joints.length - 1, i + 1)];
        var tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2], l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
        var ux = -ty * tx, uy = 1 - ty * ty, uz = -ty * tz, ul = Math.hypot(ux, uy, uz);
        if (ul < 0.05) { ux = 0; uy = 0; uz = 1; ul = 1; }
        ux /= ul; uy /= ul; uz /= ul;
        var sx = uy * tz - uz * ty, sy = uz * tx - ux * tz, sz = ux * ty - uy * tx;
        for (var k = 0; k <= sides; k++) {
          var w = k / sides * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), flat = j[4] || 1;
          pos.push(j[0] + (sx * c + ux * s * flat) * j[3], j[1] + (sy * c + uy * s * flat) * j[3], j[2] + (sz * c + uz * s * flat) * j[3]);
          var band = i % 2 ? 0.62 : 1; col.push(0.15 * band, 0.27 * band, 0.05 * band);
          if (i && k < sides) { var v = base + i * (sides + 1) + k, p = v - sides - 1; idx.push(p, p + 1, v, p + 1, v + 1, v); }
        }
      });
    }
    /* Sitting it holds the head high, in the leap it is one straight line. */
    function body(y, z) { return [mix(y, 0.20 + (y - 0.2) * 0.25, leap), z * mix(1, 1.12, leap)]; }
    tube([[0.10, -0.42, 0.01, 0.01], [0.12, -0.38, 0.10, 0.07], [0.18, -0.22, 0.20, 0.13], [0.24, -0.02, 0.23, 0.16], [0.30, 0.16, 0.20, 0.14], [0.34, 0.28, 0.185, 0.115], [0.34, 0.40, 0.13, 0.08], [0.33, 0.48, 0.06, 0.04], [0.33, 0.50, 0.005, 0.005]].map(function (q) {
      var at = body(q[0], q[1]);
      return [0, at[0], at[1], q[2], q[3], q[1]];
    }), 12);
    [-1, 1].forEach(function (s) {
      var eye = body(0.435, 0.27);
      tube([[-0.055, 0.005], [-0.035, 0.040], [0, 0.055], [0.035, 0.040], [0.055, 0.005]].map(function (q) { return [s * 0.115, eye[0], eye[1] + q[0], q[1], q[1]]; }), 8, [0.20, 0.17, 0.03]);
      tube([[-0.030, 0.004], [0, 0.032], [0.030, 0.004]].map(function (q) { return [s * 0.150, eye[0] + 0.006, eye[1] + 0.012 + q[0], q[1], q[1]]; }), 6, [0.008, 0.008, 0.006]);
      /* Hind leg: hip, knee, heel, ball of the foot, toes. */
      var sit = [[0.14, 0.13, -0.26, 0.075], [0.24, 0.17, -0.10, 0.085], [0.33, 0.17, 0.06, 0.055], [0.26, 0.10, -0.12, 0.045], [0.24, 0.035, -0.28, 0.030], [0.31, 0.022, -0.08, 0.035, 0.5], [0.38, 0.012, 0.10, 0.075, 0.16]];
      var jump = [[0.11, 0.17, -0.38, 0.075], [0.16, 0.16, -0.54, 0.080], [0.19, 0.14, -0.70, 0.050], [0.17, 0.12, -0.88, 0.045], [0.14, 0.10, -1.04, 0.028], [0.15, 0.09, -1.20, 0.030, 0.5], [0.17, 0.08, -1.36, 0.070, 0.16]];
      function blend(a, b) { return a.map(function (j, i) { return [s * mix(j[0], b[i][0], leap), mix(j[1], b[i][1], leap), mix(j[2], b[i][2], leap), mix(j[3], b[i][3], leap), j[4]]; }); }
      limb(blend(sit, jump), 6);
      limb(blend([[0.15, 0.22, 0.20, 0.050], [0.23, 0.13, 0.20, 0.036], [0.21, 0.035, 0.25, 0.026], [0.25, 0.012, 0.35, 0.050, 0.2]],
        [[0.14, 0.19, 0.22, 0.050], [0.20, 0.12, 0.14, 0.036], [0.21, 0.09, 0.03, 0.026], [0.22, 0.08, -0.07, 0.040, 0.2]]), 6);
    });
    return { pos: pos, col: col, idx: idx };
  }
  function frogGeometry(THREE) {
    var sit = frogShape(0), jump = frogShape(1), g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(sit.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(sit.col, 3));
    g.setAttribute("aLeap", new THREE.Float32BufferAttribute(jump.pos.map(function (v, i) { return v - sit.pos[i]; }), 3));
    g.setIndex(sit.idx);
    g.computeVertexNormals();
    return g;
  }

  /* ---------- Picture ---------- */
  var MAX_PADS = 900, MAX_FLOWERS = 220, MAX_FROGS = 40;
  /**
   * options: scene, world, software, leafSheet (texture of the photographed leaves, optional), onSplash(x, y, z, distance), onCroak(distance).
   * Returns update(dt, player { x, z, speed, noise }, hour), pond, reset().
   */
  function create(THREE, options) {
    var reach = options.software ? 3 : 5, pond = new Pond(options.world), queue = [], lastKey = "", dirty = true, closed = null, awake = 0;
    var group = new THREE.Group();
    options.scene.add(group);
    var padMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    if (options.leafSheet) padMat.map = options.leafSheet;
    var flowerMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    var frogMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 });
    frogMat.onBeforeCompile = function (shader) {
      shader.vertexShader = "attribute vec3 aLeap;\nattribute float aStretch;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed += aLeap * aStretch;");
    };
    function pool(geometry, material, count) {
      var mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.count = 0; mesh.receiveShadow = true; mesh.frustumCulled = false;
      group.add(mesh);
      return mesh;
    }
    var pads = pool(padGeometry(THREE, options.leafSheet && InselAdventure.PhotoScans.leafUv("round", 0)), padMat, MAX_PADS), flowers = pool(flowerGeometry(THREE), flowerMat, MAX_FLOWERS);
    var frogGeo = frogGeometry(THREE), stretch = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FROGS), 1);
    stretch.setUsage(THREE.DynamicDrawUsage);
    frogGeo.setAttribute("aStretch", stretch);
    var frogs = pool(frogGeo, frogMat, MAX_FROGS);
    frogs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    var m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), tint = new THREE.Color();

    function plants(cx, cz) {
      var n = 0, f = 0;
      for (var gx = cx - reach; gx <= cx + reach; gx++) for (var gz = cz - reach; gz <= cz + reach; gz++) {
        var colony = pond.known(gx, gz) && pond.cell(gx, gz).colony;
        if (!colony) continue;
        colony.pads.forEach(function (pad, i) {
          if (n < MAX_PADS) {
            q.setFromEuler(e.set(0, pad.turn, 0));
            pads.setMatrixAt(n, m.compose(p.set(pad.x, pad.y + 0.012, pad.z), q, s.set(pad.r, pad.r, pad.r)));
            var light = 0.8 + (i * 0.37 % 1) * 0.45;
            pads.setColorAt(n++, tint.setRGB(light * (i % 7 === 3 ? 1.5 : 1), light, light));
          }
          if (pad.flower && f < MAX_FLOWERS) {
            /* Beside the leaf; at night the flowers are closed. */
            var size = 0.13 + pad.r * 0.12, off = pad.r * 0.55;
            flowers.setMatrixAt(f, m.compose(p.set(pad.x + Math.cos(pad.turn) * off, pad.y + 0.02, pad.z - Math.sin(pad.turn) * off), q, s.set(closed ? size * 0.42 : size, closed ? size * 1.35 : size, closed ? size * 0.42 : size)));
            flowers.setColorAt(f++, pad.flower === 2 ? tint.setRGB(1, 0.50, 0.66) : tint.setRGB(1, 1, 1));
          }
        });
      }
      pads.count = n; flowers.count = f; pads.visible = n > 0; flowers.visible = f > 0;
      [pads, flowers].forEach(function (mesh) { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; });
    }
    function update(dt, player, hour, now) {
      var cx = Math.floor(player.x / CELL), cz = Math.floor(player.z / CELL), key = cx + "," + cz, night = hour < 6.5 || hour > 19.5;
      pond.now = now;
      if (key !== lastKey) {
        lastKey = key; dirty = true; queue = [];
        for (var gx = cx - reach; gx <= cx + reach; gx++) for (var gz = cz - reach; gz <= cz + reach; gz++) if (!pond.known(gx, gz)) queue.push([gx, gz]);
        queue.sort(function (a, b) { return Math.hypot(b[0] - cx, b[1] - cz) - Math.hypot(a[0] - cx, a[1] - cz); });
      }
      /* Look for new places a little per frame. */
      for (var i = 0; i < 4 && queue.length; i++) { var c = queue.pop(); if (pond.cell(c[0], c[1]).colony) dirty = true; }
      if (night !== closed) { closed = night; dirty = true; }
      if (dirty) { plants(cx, cz); dirty = false; awake = 0; }
      awake -= dt;
      if (awake <= 0) { awake = 1; pond.gather(player.x, player.z, 55); }
      var n = 0;
      pond.frogs.forEach(function (frog) {
        var event = frog.update(Math.min(dt, 0.1), player), d = Math.hypot(frog.x - player.x, frog.z - player.z);
        if (event === "splash" && options.onSplash) options.onSplash(frog.x, options.world.levelAt(frog.x, frog.z), frog.z, d);
        /* By day they only call now and then. */
        if (event === "croak" && options.onCroak && (night || frog.home.tone < 0.3)) options.onCroak(d, frog.home.tone);
        if (frog.hidden || n >= MAX_FROGS) return;
        var size = 0.20 * frog.home.size;
        q.setFromEuler(e.set(frog.hop ? -0.45 * Math.cos(frog.hop.t * Math.PI) : 0, frog.heading, 0, "YXZ"));
        frogs.setMatrixAt(n, m.compose(p.set(frog.x, frog.y, frog.z), q, s.set(size, size, size)));
        frogs.setColorAt(n, tint.setRGB(mix(0.8, 1.9, frog.home.tone), mix(1.05, 0.9, frog.home.tone), 0.9));
        stretch.setX(n++, frog.stretch);
      });
      frogs.count = n; frogs.visible = n > 0;
      frogs.instanceMatrix.needsUpdate = true; stretch.needsUpdate = true;
      if (frogs.instanceColor) frogs.instanceColor.needsUpdate = true;
    }
    return { update: update, pond: pond, reset: function () { pond.caught.clear(); awake = 0; } };
  }

  InselAdventure.PondLife = {
    CELL: CELL, REACH: CATCH_REACH, HOOP: HOOP, BACK_HOURS: BACK_HOURS, lilySite: lilySite, siteAt: siteAt, colony: colony, frogHomes: frogHomes,
    Frog: Frog, Pond: Pond, frogShape: frogShape, create: create
  };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.PondLife;
})(typeof window !== "undefined" ? window : globalThis);
