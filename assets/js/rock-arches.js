/**
 * Insel Adventure - natural rock arches in the mountains, open to walk through.
 *
 * RockArch is one solid shape: a bent limb of rock from one foot to the other,
 * worn along its strata. The mesh, the collision, the camera and the ground on
 * top all ask the same field, so what looks open is open.
 * The span lies up and down the slope, so the way through is nearly level.
 * RockArch and plan() need no Three.js; create() builds the meshes.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp, smooth = MathUtils.smooth;
  var noise = new InselAdventure.NoiseField(), TAU = Math.PI * 2;

  /* Limbs of the bow; metres its feet reach into the ground; least free width
     and height of the way through; height of a step onto the rock. */
  var LIMBS = 12, DEEP = 3, WIDE = 4.6, HIGH = 4.4, STEP = 0.35;

  class RockArch {
    /**
     * spec: { x, z, turn (direction of the span), half (middle to a foot),
     * rise (of the bow over the higher foot), thick, seed, low, high: ground at
     * the feet on the side -span and +span }
     */
    constructor(spec) {
      this.x = spec.x; this.z = spec.z; this.turn = spec.turn; this.half = spec.half; this.rise = spec.rise;
      this.thick = spec.thick; this.seed = spec.seed; this.low = spec.low; this.high = spec.high;
      var r = InselAdventure.SeededRandom.source(7700 + this.seed * 11), i;
      this.c = Math.cos(this.turn); this.s = Math.sin(this.turn);
      this.y = Math.min(this.low, this.high);
      var lean = (r() - 0.5) * 0.22, crown = Math.max(this.low, this.high) - this.y + this.rise, a = this.low - this.y, b = this.high - this.y;
      /* The bow: steep limbs, a broad back, never quite even. */
      this.bow = [];
      for (i = 0; i <= LIMBS; i++) {
        var phi = i / LIMBS * Math.PI, up = Math.pow(Math.sin(phi), 0.72), side = -Math.cos(phi), foot = side < 0 ? a : b;
        var u = Math.sign(side) * Math.pow(Math.abs(side), 0.86) * this.half + lean * this.half * up;
        this.bow.push({ u: u, v: (r() - 0.5) * 0.7 * up, y: mix(foot - 0.6, crown, up), r: this.thick * (mix(1.32, 0.86, up) + (r() - 0.5) * 0.16) });
      }
      var first = this.bow[0], last = this.bow[LIMBS];
      this.bow.unshift({ u: first.u - 0.4, v: 0, y: a - DEEP, r: first.r * 1.15 });
      this.bow.push({ u: last.u + 0.4, v: 0, y: b - DEEP, r: last.r * 1.15 });
      /* One foot leans on a broken buttress outside the opening. */
      var out = r() < 0.5 ? -1 : 1, base = out < 0 ? a : b, reach = this.half + this.thick * (1.1 + r() * 0.5);
      this.buttress = { u0: out * reach, y0: base - 1.5, r0: this.thick * 1.15, u1: out * (this.half + 0.2), y1: base + this.rise * (0.35 + r() * 0.2), r1: this.thick * 0.6 };
      this.top = crown + this.thick * 1.5;
      this.reach = reach + this.thick * 1.7;
    }
    /** Distance to the rock at a place in the arch's own frame: u along the span, v through it, y above this.y. */
    local(u, y, v) {
      var d = 1e9, b = this.bow, best = this.buttress;
      for (var i = 0; i < b.length - 1; i++) {
        var p = b[i], q = b[i + 1], du = q.u - p.u, dy = q.y - p.y, dv = q.v - p.v;
        var t = clamp(((u - p.u) * du + (y - p.y) * dy + (v - p.v) * dv) / (du * du + dy * dy + dv * dv), 0, 1);
        var k = Math.sqrt(sq(u - p.u - du * t) + sq(y - p.y - dy * t) + sq((v - p.v - dv * t) * 0.86)) - mix(p.r, q.r, t);
        if (k < d) d = k;
      }
      var bu = best.u1 - best.u0, by = best.y1 - best.y0, s = clamp(((u - best.u0) * bu + (y - best.y0) * by) / (bu * bu + by * by), 0, 1);
      var m = Math.sqrt(sq(u - best.u0 - bu * s) + sq(y - best.y0 - by * s) + sq(v)) - mix(best.r0, best.r1, s), h = Math.max(1.1 - Math.abs(d - m), 0) / 1.1;
      d = Math.min(d, m) - h * h * 0.275;
      if (d > 1.6 || d < -1.6) return d;
      /* Hard and soft beds, joints that split the rock into blocks. */
      var e = this.seed * 3.7, bed = y * 0.62 + 0.10 * u + 0.8 * noise.value(u * 0.16 + e, v * 0.16 + y * 0.1), step = bed - Math.floor(bed);
      var worn = 0.03 + 0.24 * smooth(-0.2, 0.6, noise.value(Math.floor(bed) * 1.9 + e, u * 0.22 + v * 0.2));
      d += worn * (0.75 - smooth(0.02, 0.2, step) + smooth(0.6, 1, step));
      d -= 0.55 * noise.value(u * 0.36 + e, y * 0.40 + v * 0.31) + 0.30 * noise.value(v * 0.55 - e, y * 0.35 + u * 0.24);
      d += 0.24 * Math.pow(1 - Math.abs(noise.value(u * 0.34 + v * 0.3 + e * 2, Math.floor(bed) * 5.3 + v * 0.22)), 6);
      return d;
    }
    /** Distance to the rock in world coordinates, negative inside. */
    field(x, y, z) {
      var dx = x - this.x, dz = z - this.z;
      return this.local(dx * this.c + dz * this.s, y - this.y, dz * this.c - dx * this.s);
    }
    /** Is a point within margin of the ground the whole arch covers? */
    covers(x, z, margin) {
      var dx = x - this.x, dz = z - this.z, u = dx * this.c + dz * this.s, v = dz * this.c - dx * this.s;
      return Math.hypot(Math.max(0, Math.abs(u) - this.reach + this.thick), v) < this.thick + 0.6 + margin;
    }
    /** Upper side of the rock over a point, or null beside it. */
    heightAt(x, z) {
      if (!this.covers(x, z, 0.8)) return null;
      for (var y = this.y + this.top; y > this.y - 1; y -= 0.3) {
        if (this.field(x, y, z) >= 0) continue;
        for (var lo = y, hi = y + 0.3, i = 0; i < 5; i++) { var m = (lo + hi) / 2; if (this.field(x, m, z) < 0) lo = m; else hi = m; }
        return hi;
      }
      return null;
    }
  }
  function sq(n) { return n * n; }

  /** All arches of the island with the questions the game asks about them. */
  class RockArchField {
    constructor(arches, ground) { this.arches = arches; this.ground = ground; this.group = null; this.look = null; }
    at(x, z, margin) {
      for (var i = 0; i < this.arches.length; i++) {
        var a = this.arches[i], reach = a.reach + margin + 1;
        if (Math.abs(x - a.x) < reach && Math.abs(z - a.z) < reach && a.covers(x, z, margin)) return a;
      }
      return null;
    }
    /** Does rock stand here at the height of a body, margin metres around it? Free in the way through. */
    near(x, z, margin) {
      var a = this.at(x, z, Math.max(0, margin) + 1);
      if (!a) return false;
      var y = this.ground(x, z);
      return a.field(x, y + 0.4, z) < margin || a.field(x, y + 1.5, z) < margin;
    }
    /** Top of the rock under feet at height y where it is flat enough to stand on, or null. */
    floorAt(x, z, y) {
      var a = this.at(x, z, 0);
      if (!a || y < a.y - 1) return null;
      var h = a.heightAt(x, z);
      if (h === null || y < h - STEP) return null;
      var e = 0.25, gx = a.field(x + e, h, z) - a.field(x - e, h, z), gy = a.field(x, h + e, z) - a.field(x, h - e, z), gz = a.field(x, h, z + e) - a.field(x, h, z - e);
      return gy > 0.62 * Math.hypot(gx, gy, gz) ? h : null;
    }
    /** Pushes a body of a radius and height, feet at y, out of the rock. */
    resolve(x, z, y, radius, tall) {
      var a = this.at(x, z, radius + 0.5);
      if (!a || y > a.y + a.top || this.floorAt(x, z, y) !== null) return { x: x, z: z };
      for (var pass = 0; pass < 4; pass++) {
        var moved = false;
        for (var k = 0; k < 3; k++) {
          var h = y + mix(0.45, Math.max(0.5, (tall || 1.7) - 0.15), k / 2), d = a.field(x, h, z);
          if (d >= radius) continue;
          var e = 0.15, gx = a.field(x + e, h, z) - a.field(x - e, h, z), gz = a.field(x, h, z + e) - a.field(x, h, z - e), l = Math.hypot(gx, gz);
          if (l < 0.02) continue;
          var push = Math.min(0.5, radius - d);
          x += gx / l * push; z += gz / l * push; moved = true;
        }
        if (!moved) break;
      }
      return { x: x, z: z };
    }
    /** Free way of a ray in metres, at most limit. */
    sight(x, y, z, dx, dy, dz, limit) {
      var a = this.at(x, z, limit);
      if (!a) return limit;
      for (var s = 0.3; s < limit;) {
        var d = a.field(x + dx * s, y + dy * s, z + dz * s) - 0.22;
        if (d < 0) return Math.max(0.3, s - 0.15);
        s += Math.max(0.15, d * 0.6);
      }
      return limit;
    }
    /** Takes away arches that would stand in something built before they existed. */
    giveWay(built, margin) {
      this.arches = this.arches.filter(function (a) {
        var blocked = built.some(function (b) { return a.covers(b.x, b.z, margin); });
        if (blocked && a.mesh) a.mesh.visible = false;
        return !blocked;
      });
    }
  }

  /** Is there room to walk through from one side to the other? */
  function open(arch, ground) {
    for (var v = -5; v <= 5; v += 0.5) {
      var left = 0, right = 0;
      var x = arch.x - arch.s * v, z = arch.z + arch.c * v, y = ground(x, z);
      if (arch.field(x, y + HIGH, z) < 0 || arch.field(x, y + 1, z) < WIDE * 0.3) return false;
      for (; left < 12 && arch.field(x - arch.c * left, y + 1.2, z - arch.s * left) > 0;) left += 0.3;
      for (; right < 12 && arch.field(x + arch.c * right, y + 1.2, z + arch.s * right) > 0;) right += 0.3;
      if (left + right < WIDE) return false;
    }
    return true;
  }

  /** Ground steeper than this shows bare rock; share of it around an arch. */
  var CLIFF = 0.95, ROCKY = 0.32;
  /**
   * An arch is what is left of a wall of rock: cliffs all around it and one of
   * its feet right at a face, never out in a meadow.
   */
  function amongCliffs(world, x, z, c, s, half) {
    var rock = 0, side, k;
    for (k = 0; k < 48; k++) {
      var d = [11, 21, 30][k % 3], w = k / 48 * TAU;
      if (world.slope(x + Math.cos(w) * d, z + Math.sin(w) * d) > CLIFF) rock++;
    }
    if (rock < ROCKY * 48) return false;
    for (side = -1; side <= 1; side += 2) for (k = 0; k < 16; k++) {
      if (world.slope(x + c * half * side + Math.cos(k * TAU / 16) * 6, z + s * half * side + Math.sin(k * TAU / 16) * 6) > CLIFF) return true;
    }
    return false;
  }

  /**
   * Chooses the places. world: { peaks [{ x, z, s }], trails [[[x, z], ...]],
   * ground(x, z), slope(x, z), least (height), count, free(x, z, radius, foot) }. The first
   * ones are tried where a trail crosses the mountains, so it leads through.
   */
  function plan(world) {
    var r = InselAdventure.SeededRandom.source(88123), list = [], seed = 1;
    function tryAt(x, z, along) {
      if (world.ground(x, z) < world.least || list.some(function (o) { return Math.hypot(o.x - x, o.z - z) < 260; })) return false;
      var e = 4, gx = world.ground(x + e, z) - world.ground(x - e, z), gz = world.ground(x, z + e) - world.ground(x, z - e);
      if (Math.hypot(gx, gz) / (2 * e) > 0.75) return false;
      /* Up the slope, or across the trail. */
      var turn = along == null ? (Math.hypot(gx, gz) > 0.4 ? Math.atan2(gz, gx) : r() * TAU) + (r() - 0.5) * 0.4 : along + Math.PI / 2;
      var thick = 1.35 + r() * 0.75, half = 4.3 + thick * 0.9 + r() * 1.7, c = Math.cos(turn), s = Math.sin(turn);
      var low = world.ground(x - c * half, z - s * half), high = world.ground(x + c * half, z + s * half);
      if (Math.abs(high - low) > 4.2) return false;
      if (!amongCliffs(world, x, z, c, s, half)) return false;
      for (var side = -1; side <= 1; side += 2) if (!world.free(x + c * half * side, z + s * half * side, thick * 1.7, true)) return false;
      for (var v = -7; v <= 7; v += 3.5) if (!world.free(x - s * v, z + c * v, 1.6, false)) return false;
      /* The way through climbs no more than a walker can. */
      for (v = -6; v < 6; v += 2) if (Math.abs(world.ground(x - s * (v + 2), z + c * (v + 2)) - world.ground(x - s * v, z + c * v)) > 1.5) return false;
      var arch = new RockArch({ x: x, z: z, turn: turn, half: half, rise: 6.4 + thick + r() * 2.6, thick: thick, seed: seed++, low: low, high: high });
      if (!open(arch, world.ground)) return false;
      list.push(arch);
      return true;
    }
    var spots = [];
    (world.trails || []).forEach(function (trail) {
      for (var i = 0; i < trail.length - 1; i++) {
        var a = trail[i], b = trail[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (var s = 10; s < l - 10; s += 14) spots.push([mix(a[0], b[0], s / l), mix(a[1], b[1], s / l), Math.atan2(b[1] - a[1], b[0] - a[0])]);
      }
    });
    for (var n = spots.length; n > 0 && list.length < Math.min(2, world.count); n--) {
      var pick = Math.floor(r() * n), spot = spots[pick];
      spots[pick] = spots[n - 1];
      if (inMountains(spot[0], spot[1])) tryAt(spot[0], spot[1], spot[2]);
    }
    function inMountains(x, z) { return world.peaks.some(function (p) { return Math.hypot(p.x - x, p.z - z) < p.s * 0.95; }); }
    for (n = 0; n < 24000 && list.length < world.count; n++) {
      var peak = world.peaks[Math.floor(r() * world.peaks.length)], w = r() * TAU, d = Math.sqrt(r()) * peak.s * 0.95;
      tryAt(peak.x + Math.cos(w) * d, peak.z + Math.sin(w) * d, null);
    }
    return list;
  }

  /* ---------- Meshes ---------- */
  var SCALE = 5, FAR = 220;
  function archGeometry(THREE, arch, cell) {
    var wide = arch.thick * 1.7 + 1.2, deep = Math.min(arch.low, arch.high) - arch.y - 2.4;
    var m = InselAdventure.MeshTools.polygonise(function (u, y, v) { return arch.local(u, y, v); }, [-arch.reach - 0.8, deep, -wide, arch.reach + 0.8, arch.top + 0.6, wide], cell);
    var g = InselAdventure.MeshTools.bufferGeometry(THREE, { position: m.pos }, m.idx).toNonIndexed();
    InselAdventure.NatureModels.creaseNormals(THREE, g, 0.62);
    var at = g.attributes.position, nor = g.attributes.normal, col = new Float32Array(at.count * 3), e = arch.seed * 3.7;
    for (var i = 0; i < at.count; i++) {
      var u = at.getX(i), y = at.getY(i), v = at.getZ(i), ny = nor.getY(i);
      var bed = y * 0.62 + 0.10 * u + 0.8 * noise.value(u * 0.16 + e, v * 0.16 + y * 0.1), warm = 0.5 + 0.5 * noise.value(Math.floor(bed) * 3.7 + e, 1.3);
      var tone = 0.90 + 0.15 * warm + 0.08 * noise.value(u * 0.9 + e, y * 0.9 + v * 0.7);
      /* Shaded and stained below the bow, moss on ledges and at the feet. */
      tone *= 1 - 0.22 * smooth(-0.2, -0.9, ny);
      var ground = mix(arch.low, arch.high, clamp(u / arch.half / 2 + 0.5, 0, 1)) - arch.y;
      var moss = clamp(smooth(0.45, 0.9, ny) * 0.8 + smooth(1.6, -0.2, y - ground) * 0.6, 0, 1) * (0.6 + 0.4 * noise.value(u * 0.5 - e, v * 0.6 + y * 0.3));
      moss = clamp(moss, 0, 1);
      col[i * 3] = tone * mix(mix(1.05, 0.93, warm), 0.48, moss);
      col[i * 3 + 1] = tone * mix(mix(0.99, 0.97, warm), 0.68, moss);
      col[i * 3 + 2] = tone * mix(mix(0.89, 0.99, warm), 0.32, moss);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    /* The rock surface takes the size of its larger pattern from the scale. */
    g.scale(1 / SCALE, 1 / SCALE, 1 / SCALE);
    return g;
  }

  /** options: { world (see plan), rockMaterial } - returns a RockArchField with .group. */
  function create(THREE, options) {
    var field = new RockArchField(plan(options.world), options.world.ground), group = field.group = new THREE.Group();
    options.rockMaterial.vertexColors = true;
    field.arches.forEach(function (arch) {
      arch.near = archGeometry(THREE, arch, 0.42);
      arch.far = archGeometry(THREE, arch, 0.95);
      arch.mesh = new THREE.Mesh(arch.far, options.rockMaterial);
      arch.mesh.scale.setScalar(SCALE);
      arch.mesh.position.set(arch.x, arch.y, arch.z);
      arch.mesh.rotation.y = -arch.turn;
      arch.mesh.castShadow = arch.mesh.receiveShadow = true;
      group.add(arch.mesh);
    });
    /** Choose the detail for a viewer at (x, z). */
    field.look = function (x, z) {
      field.arches.forEach(function (a) { a.mesh.geometry = Math.hypot(a.x - x, a.z - z) > FAR ? a.far : a.near; });
    };
    return field;
  }

  var api = { RockArch: RockArch, RockArchField: RockArchField, plan: plan, create: create, WIDE: WIDE, HIGH: HIGH };
  InselAdventure.RockArches = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
