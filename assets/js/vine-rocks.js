/**
 * Insel Adventure - tall rocks overgrown with vines.
 *
 * A formation of stacked sandstone blocks, not a cone: angular block
 * sectors in height bands, some jutting out over the ones below, deep
 * fissures between them, sedimentary strata with ledges, subsidiary
 * shoulders that step in partway up, a broken flat crest and scree at
 * the foot. TowerRock is the shape: a table of radii by direction and
 * height. The mesh, the collision, the ground on top and the climbing
 * all read the same table, overhangs included.
 * TowerRock and plan() need no Three.js; create() builds the meshes.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp, smooth = MathUtils.smooth, turn = MathUtils.turn;
  var noise = new InselAdventure.NoiseField(), TAU = Math.PI * 2;

  /** Seamless noise around the rock. */
  function around(seed, a, y, turns, layers) {
    return noise.value(Math.cos(a) * turns + seed * 7.3, Math.sin(a) * turns + y * layers + seed * 3.1);
  }

  var SIDES = 96, FOOT = 2.2;   // directions in the table; metres the rock reaches into the ground

  class TowerRock {
    /** spec: { x, z, y (ground at its foot), r, h, seed, vine (direction), spread } */
    constructor(spec) {
      /** @type {Float32Array} */ this.table;
      this.x = spec.x; this.z = spec.z; this.y = spec.y; this.r = spec.r; this.h = spec.h;
      this.seed = spec.seed; this.vine = spec.vine; this.spread = spec.spread;
      this.rows = Math.ceil((this.h + FOOT) / 0.45);
      this.cuts = this.fracture();
      /* The blocks the tower is stacked from: sectors around it, bands
         up it. Each block has its own reach; the walk from band to band
         is bounded, so a block may jut out over the one below (an
         overhang) but never floats. Some sectors are shoulders that
         step in partway up, like a smaller tower against the main one. */
      var r = InselAdventure.SeededRandom.source(3100 + this.seed * 7);
      this.sectors = 6 + Math.floor(r() * 3);
      this.bandH = 1.8 + r() * 0.9;
      this.shade = r() * TAU;   // the side moss likes best
      var bands = Math.ceil((this.h + FOOT) / this.bandH) + 2;
      this.blocks = [];
      this.shoulders = [];
      for (var sector = 0; sector < this.sectors; sector++) {
        var factor = 0.94 + r() * 0.12, column = [];
        for (var band = 0; band < bands; band++) {
          factor = clamp(factor + (r() - 0.5) * 0.23, 0.74, 1.20);
          column.push(factor);
        }
        this.blocks.push(column);
        this.shoulders.push(r() < 0.45 ? 0.42 + r() * 0.42 : 1.2);
      }
      this.table = new Float32Array(SIDES * (this.rows + 1));
      for (var k = 0; k < SIDES; k++) {
        for (var i = 0; i <= this.rows; i++) {
          this.table[i * SIDES + k] =
            this.sculpt(k / SIDES * TAU, i / this.rows * (this.h + FOOT) - FOOT);
        }
      }
      this.reach = this.table.reduce(function (most, r) { return Math.max(most, r); });
    }
    /** Reach factor of the block at a direction and height, steps kept sharp. */
    blockAt(a, y) {
      var u = (((a / TAU) % 1) + 1) % 1 * this.sectors;
      var sector = Math.floor(u) % this.sectors, next = (sector + 1) % this.sectors;
      var fu = u - Math.floor(u);
      /* Strata dip a little, so the bands are not level rings. */
      var v = (y + FOOT + 0.55 * around(this.seed + 2, a, y * 0.08, 1, 1.2)) / this.bandH;
      var band = clamp(Math.floor(v), 0, this.blocks[0].length - 2), fv = clamp(v - band, 0, 1);
      var across = smooth(0.90, 1, fu), up = smooth(0.80, 1, fv);
      var low = mix(this.blocks[sector][band], this.blocks[next][band], across);
      var high = mix(this.blocks[sector][band + 1], this.blocks[next][band + 1], across);
      var factor = mix(low, high, up);
      /* A shoulder sector steps in above its own top. */
      var shoulder = mix(this.shoulders[sector], this.shoulders[next], across);
      if (shoulder < 1) factor *= mix(1, 0.68, smooth(shoulder * this.h, shoulder * this.h + 1.3, y));
      /* The fissure between two block columns. */
      var edge = Math.min(fu, 1 - fu) * TAU / this.sectors;
      factor *= 1 - 0.14 * smooth(0.11, 0.0, edge) *
        (0.45 + 0.55 * Math.abs(around(this.seed + 17, a, y * 0.16, 2.2, 1)));
      return factor;
    }
    /** Planes along which the rock once broke: direction, distance, how much they lean in. */
    fracture() {
      var r = InselAdventure.SeededRandom.source(900 + this.seed), cuts = [];
      for (var i = 0; i < 26; i++) {
        /* The first ones shape the whole tower, the others take corners off the top. */
        var top = i > 13 ? 0.35 + r() * 0.5 : 0;
        cuts.push({ a: (i < 9 ? i / 9 + r() * 0.08 : r()) * TAU, d: this.r * (0.66 + r() * 0.36), lean: 0.01 + r() * 0.10 + top * 0.4, from: top * this.h });
      }
      return cuts;
    }
    sculpt(a, y) {
      var t = clamp(y / this.h, 0, 1), s = this.seed;
      var lobes = 1 + 0.10 * around(s, a, y * 0.06, 0.9, 0.5) + 0.05 * around(s + 9, a, y * 0.1, 2.6, 0.8);
      /* Deep vertical fissures, not surface scratches. */
      var crack = 1 - 0.24 * Math.pow(1 - Math.abs(around(s + 4, a, y * 0.05, 2.1, 0.3)), 7);
      /* Sedimentary strata: hard bands jut, soft bands cave in, and the
         ledge between them catches moss. */
      var layer = y * 0.42 + 0.9 * around(s + 2, a, y * 0.1, 1, 1.4), step = layer - Math.floor(layer);
      var bench = 1 + 0.07 * (smooth(0.08, 0.42, step) - smooth(0.68, 1, step)) +
        0.03 * around(s + 31, Math.floor(layer) * 0.7, 0, 0, 1);
      var flake = 0.028 * around(s + 21, a, y * 0.12, 4.6, 3.1) +
        0.016 * Math.sign(around(s + 23, a, y * 0.12, 3.4, 2.3));
      /* Nearly straight walls with a scree flare at the foot: the taper
         is small, the blocks and strata make the silhouette. */
      var profile = 1.10 - 0.05 * smooth(0, 0.18, t) - 0.07 * smooth(0.55, 1, t) +
        0.17 * smooth(1.2, -FOOT, y);
      var r = this.r * profile * lobes * this.blockAt(a, y);
      for (var i = 0; i < this.cuts.length; i++) {
        var cut = this.cuts[i], c = Math.cos(a - cut.a);
        if (c > 0.2) r = Math.min(r, (cut.d - (y - cut.from) * cut.lean) / c);
      }
      return Math.max(this.r * 0.42, r) * crack * bench * (1 + flake);
    }
    /** Distance of the wall from the axis; y in metres above the foot. */
    radiusAt(a, y) {
      var u = ((a / TAU) % 1 + 1) % 1 * SIDES, k = Math.floor(u) % SIDES, k1 = (k + 1) % SIDES, fu = u - Math.floor(u);
      var v = clamp((y + FOOT) / (this.h + FOOT), 0, 1) * this.rows, i = Math.min(this.rows - 1, Math.floor(v)), fv = v - i, t = this.table;
      return mix(mix(t[i * SIDES + k], t[i * SIDES + k1], fu), mix(t[(i + 1) * SIDES + k], t[(i + 1) * SIDES + k1], fu), fv);
    }
    /** Broken flat top, block by block; share: 0 in the middle, 1 at the edge. */
    crest(a, share) {
      var block = this.blockAt(a, this.h);
      return this.h + (block - 0.98) * 1.1 +
        (1 - share * share) * (0.16 + 0.20 * around(this.seed + 40, a, share * 2, share * 1.4, 1)) +
        0.10 * around(this.seed + 43, a, share * 3, 3.2, 1);
    }
    /** World height of the rock over a point, or null beside it. */
    heightAt(x, z) {
      var dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz);
      if (d > this.reach) return null;
      var a = Math.atan2(dz, dx), top = this.topAt(a, d);
      if (top !== null) return top;
      /* Overhangs: the highest ledge over the point is its height. */
      for (var y = this.h; y >= -FOOT; y -= 0.225) {
        if (this.radiusAt(a, y) >= d) return this.y + y;
      }
      return null;
    }
    /** Height of the top at a distance from the axis, null beside it. */
    topAt(a, d) {
      var rim = this.radiusAt(a, this.h);
      return d <= rim ? this.y + this.crest(a, d / rim) : null;
    }
    /** Do vines grow in this direction? */
    overgrown(a) { return Math.abs(turn(this.vine, a)) < this.spread; }
  }

  /** The wall of a rock as a surface to climb (see climbing.js). */
  class TowerSurface {
    constructor(rock, a, y, ground) { this.rock = rock; this.a = a; this.y = y; this.ground = ground; this.drops = true; }
    /**
     * How good the holds are: vines hold outright; bare rock holds
     * where moss grows on its shaded side, where fissures open and
     * where the stacked blocks step in and out. Smooth, sun-baked
     * stretches between them are the dangerous ones.
     */
    grip() {
      var rock = this.rock;
      if (rock.overgrown(this.a)) return 1;
      var y = clamp(this.y + 0.9, 0, rock.h);
      var moss = 0.5 + 0.5 * Math.cos(this.a - rock.shade);
      var fissure = Math.pow(1 - Math.abs(around(rock.seed + 4, this.a, y * 0.05, 2.1, 0.3)), 7);
      var steps = Math.abs(rock.radiusAt(this.a, Math.min(rock.h, y + 0.8)) - rock.radiusAt(this.a, Math.max(0, y - 0.8)))
        + Math.abs(rock.radiusAt(this.a + 0.16, y) - rock.radiusAt(this.a - 0.16, y));
      return clamp(0.30 + 0.26 * moss + 0.30 * fissure + 0.55 * Math.min(0.5, steps), 0.08, 0.88);
    }
    /** Metres of rock still above the climber. */
    wallRise() { return Math.max(0, this.rock.h - this.y); }
    at() {
      var rock = this.rock, y = clamp(this.y + 0.9, 0, rock.h), r = rock.radiusAt(this.a, y), c = Math.cos(this.a), s = Math.sin(this.a);
      var back = Math.atan2(rock.radiusAt(this.a, y - 0.7) - rock.radiusAt(this.a, Math.min(rock.h, y + 0.7)), 1.4);
      return { x: rock.x + c * r, y: rock.y + this.y, z: rock.z + s * r, nx: c, nz: s, lean: back, safe: rock.overgrown(this.a), grip: this.grip() };
    }
    floor() {
      var r = this.rock.radiusAt(this.a, 0.9) + 0.4;
      return this.ground(this.rock.x + Math.cos(this.a) * r, this.rock.z + Math.sin(this.a) * r) - this.rock.y;
    }
    move(up, side) {
      this.y += up;
      /* Facing the rock, right is where the angle falls. */
      this.a -= side / this.rock.radiusAt(this.a, clamp(this.y, 0, this.rock.h));
      if (this.y > this.rock.h - 0.9) return up > 0 ? "top" : null;
      var floor = this.floor();
      if (this.y <= floor) { this.y = floor; return up < 0 ? "bottom" : null; }
      return null;
    }
    /** Can someone at the end of a ladder reach the edge? */
    get atTop() { return this.y > this.rock.h - 2.6; }
    /** The rim once the hands reach it, as RockFace.edge(). */
    edge() {
      var rock = this.rock, c = Math.cos(this.a), s = Math.sin(this.a), r = rock.radiusAt(this.a, rock.h);
      function on(d) { var x = rock.x + c * (r - d), z = rock.z + s * (r - d); return { x: x, y: rock.heightAt(x, z), z: z }; }
      var rim = on(0.12), to = on(0.62);
      if (rim.y - rock.y - this.y > 1.45) return null;
      return { x: rim.x, y: rim.y, z: rim.z, nx: -c, nz: -s, to: to };
    }
    exit(end) {
      var rock = this.rock, d = end === "top" ? rock.radiusAt(this.a, rock.h) - 0.9 : rock.radiusAt(this.a, 0.9 + this.y) + 0.55;
      var x = rock.x + Math.cos(this.a) * d, z = rock.z + Math.sin(this.a) * d;
      return { x: x, y: end === "top" ? rock.heightAt(x, z) : this.ground(x, z), z: z };
    }
  }

  /** All rocks of the island with the questions the game asks about them. */
  class VineRockField {
    constructor(rocks, ground) { this.rocks = rocks; this.ground = ground; this.group = null; this.look = null; }
    /** Takes away rocks that stand where something was built before they existed. */
    giveWay(built, margin) {
      this.rocks = this.rocks.filter(function (rock) {
        var blocked = built.some(function (b) { return Math.hypot(b.x - rock.x, b.z - rock.z) < rock.reach + margin; });
        if (blocked && rock.meshes) rock.meshes.forEach(function (mesh) { mesh.visible = false; });
        return !blocked;
      });
    }
    /** The rock a point is on or beside, margin metres around it. */
    near(x, z, margin) {
      for (var i = 0; i < this.rocks.length; i++) {
        var r = this.rocks[i], reach = r.reach + margin;
        if (Math.abs(x - r.x) < reach && Math.abs(z - r.z) < reach && Math.hypot(x - r.x, z - r.z) < reach) return r;
      }
      return null;
    }
    /** Top of a rock under someone at height y, or null. Its walls carry nobody. */
    floorAt(x, z, y) {
      var rock = this.near(x, z, 0), h = rock ? rock.topAt(Math.atan2(z - rock.z, x - rock.x), Math.hypot(x - rock.x, z - rock.z)) : null;
      return h !== null && y > h - 0.9 ? h : null;
    }
    /** Pushes a body of a radius at height y out of the rock. */
    resolve(x, z, y, radius) {
      var rock = this.near(x, z, radius);
      if (!rock || this.floorAt(x, z, y) !== null) return { x: x, z: z };
      var dx = x - rock.x, dz = z - rock.z, d = Math.hypot(dx, dz) || 0.01, r = rock.radiusAt(Math.atan2(dz, dx), y - rock.y + 0.9) + radius;
      if (y > rock.y + rock.h || d >= r) return { x: x, z: z };
      return { x: rock.x + dx / d * r, z: rock.z + dz / d * r };
    }
    /** Free way of a ray in metres, at most limit. */
    sight(x, y, z, dx, dy, dz, limit) {
      var rock = this.near(x, z, limit);
      if (!rock) return limit;
      for (var s = 0.4; s < limit; s += 0.4) {
        var h = rock.heightAt(x + dx * s, z + dz * s);
        if (h !== null && y + dy * s < h + 0.15) return Math.max(0.3, s - 0.5);
      }
      return limit;
    }
    /** Climb from where someone stands and looks: up from the foot or down from the top. */
    climbFrom(x, y, z, fx, fz) {
      var rock = this.near(x, z, 1.5);
      if (!rock) return null;
      var dx = x - rock.x, dz = z - rock.z, d = Math.hypot(dx, dz) || 0.01, a = Math.atan2(dz, dx), out = (dx * fx + dz * fz) / d;
      if (y > rock.y + rock.h - 0.9) {
        return rock.overgrown(a) && out > 0.3 && d > rock.radiusAt(a, rock.h) - 1.7 ? { surface: new TowerSurface(rock, a, rock.h - 1.0, this.ground), down: true, safe: true } : null;
      }
      if (out > -0.35 || d > rock.radiusAt(a, y - rock.y + 0.9) + 1.3) return null;
      return { surface: new TowerSurface(rock, a, y - rock.y, this.ground), down: false, safe: rock.overgrown(a) };
    }
  }

  /**
   * Chooses the places. world: { coastRadius(a), ground(x, z), spawn, count,
   * free(x, z, radius) }. The first one stands within reach of the start.
   */
  function plan(world) {
    var r = InselAdventure.SeededRandom.source(50417), list = [];
    function tryAt(x, z) {
      var i = list.length, radius = 4.2 + r() * 2.6, h = 9 + r() * 7, low = 1e9, high = -1e9;
      if (list.some(function (o) { return Math.hypot(o.x - x, o.z - z) < 170; }) || !world.free(x, z, radius * 1.35)) return;
      for (var k = 0; k < 8; k++) {
        var y = world.ground(x + Math.cos(k * 0.785) * radius, z + Math.sin(k * 0.785) * radius);
        low = Math.min(low, y); high = Math.max(high, y);
      }
      if (high - low > radius * 0.45) return;
      /* The vines hang on the side towards the start of the game. */
      var side = Math.atan2(world.spawn.z - z, world.spawn.x - x) + (r() - 0.5) * 0.8;
      list.push(new TowerRock({ x: x, z: z, y: low, r: radius, h: h + high - low, seed: 60 + i * 3, vine: side, spread: 1.5 / radius + 0.16 }));
    }
    for (var n = 0; n < 900 && !list.length; n++) {
      var a0 = r() * TAU, d0 = 90 + r() * 260;
      tryAt(world.spawn.x + Math.cos(a0) * d0, world.spawn.z + Math.sin(a0) * d0);
    }
    for (n = 0; n < 6000 && list.length < world.count; n++) {
      var a = r() * TAU, d = Math.sqrt(r()) * 0.93 * world.coastRadius(a);
      tryAt(Math.cos(a) * d, Math.sin(a) * d);
    }
    return list;
  }

  /* ---------- Meshes ---------- */
  /**
   * The tower as stacked blocks with scree at its foot. coarse is the
   * far twin: every second direction and row, no small scree.
   */
  function rockGeometry(THREE, rock, coarse) {
    var pos = [], idx = [], i, k, rows = rock.rows, caps = [0.84, 0.58, 0.30, 0.001];
    var sideStep = coarse ? 2 : 1, rowStep = coarse ? 2 : 1;
    var ringRows = [];
    for (i = 0; i <= rows; i += rowStep) ringRows.push(i);
    if (ringRows[ringRows.length - 1] !== rows) ringRows.push(rows);
    var rings = ringRows.length + caps.length, sides = SIDES / sideStep;
    for (var ring = 0; ring < rings; ring++) {
      var row = ring < ringRows.length ? ringRows[ring] : rows;
      var share = ring < ringRows.length ? 1 : caps[ring - ringRows.length];
      for (k = 0; k < sides; k++) {
        var a = k * sideStep / SIDES * TAU;
        var r = rock.table[row * SIDES + k * sideStep];
        var high = row / rows * (rock.h + FOOT);
        /* Broken flakes on the block faces, too small to climb on. */
        if (ring < ringRows.length) r += 0.13 * around(rock.seed + 51, a, high * 0.9, rock.r * 1.1, 1) +
          0.09 * Math.sign(around(rock.seed + 53, a, high * 1.1, rock.r * 0.8, 1)) +
          0.04 * around(rock.seed + 55, a, high * 2.4, rock.r * 2.6, 1);
        r *= share;
        pos.push(Math.cos(a) * r,
          ring < ringRows.length ? row / rows * (rock.h + FOOT) - FOOT : rock.crest(a, share),
          Math.sin(a) * r);
        if (ring) {
          var at = ring * sides + k, q = ring * sides + (k + 1) % sides;
          idx.push(at, q, at - sides, q, q - sides, at - sides);
        }
      }
    }
    /* Scree: fallen blocks around the foot, angular and half buried. */
    if (!coarse) {
      var sr = InselAdventure.SeededRandom.source(5200 + rock.seed * 13);
      for (var b = 0; b < 30; b++) {
        var ba = sr() * TAU, size = 0.24 + Math.pow(sr(), 1.6) * 0.85;
        var dist = rock.radiusAt(ba, 0) + 0.2 + sr() * 2.0;
        var cx = Math.cos(ba) * dist, cz = Math.sin(ba) * dist, cy = -0.25 + size * 0.35;
        var turnY = sr() * TAU, tilt = (sr() - 0.5) * 0.9, first = pos.length / 3;
        /* A squashed octahedron reads as a broken block, not a ball. */
        var corners = [[1, 0, 0], [-1, 0, 0], [0, 0.72, 0], [0, -0.72, 0], [0, 0, 1], [0, 0, -1]];
        corners.forEach(function (c) {
          var lx = c[0] * size * (0.85 + sr() * 0.4), ly = c[1] * size, lz = c[2] * size * (0.85 + sr() * 0.4);
          var rx = lx * Math.cos(turnY) - lz * Math.sin(turnY);
          var rz = lx * Math.sin(turnY) + lz * Math.cos(turnY);
          pos.push(cx + rx, cy + ly + rx * tilt * 0.4, cz + rz);
        });
        [[2, 0, 4], [2, 4, 1], [2, 1, 5], [2, 5, 0],
         [3, 4, 0], [3, 1, 4], [3, 5, 1], [3, 0, 5]].forEach(function (f) {
          idx.push(first + f[0], first + f[1], first + f[2]);
        });
      }
    }
    var g = InselAdventure.MeshTools.bufferGeometry(THREE, { position: pos }, idx).toNonIndexed();
    InselAdventure.NatureModels.creaseNormals(THREE, g, 0.70);
    /* Strata bands in warm and cool stone, moss on ledges, the top, the
       shaded side and in the fissures, pale lichen on bare faces. */
    var places = g.attributes.position;
    var nor = g.attributes.normal, col = new Float32Array(places.count * 3);
    for (i = 0; i < places.count; i++) {
      var y = places.getY(i), ang = Math.atan2(places.getZ(i), places.getX(i));
      var layer = y * 0.42 + 0.9 * around(rock.seed + 2, ang, y * 0.1, 1, 1.4);
      var band = Math.floor(layer), warm = 0.5 + 0.5 * around(rock.seed + 31, band * 0.7, 0, 0, 1);
      var tone = 0.88 + 0.16 * warm + 0.07 * around(rock.seed + 36, ang, y * 0.5, 3, 1);
      /* Dark streaks where rain runs down a fissure. */
      var fissure = Math.pow(1 - Math.abs(around(rock.seed + 4, ang, y * 0.05, 2.1, 0.3)), 7);
      tone *= 1 - 0.34 * fissure * smooth(-0.1, 0.8, y / rock.h);
      var shaded = 0.5 + 0.5 * Math.cos(ang - rock.shade);
      var moss = clamp(smooth(1.9, -0.2, y) * 0.75 +
        smooth(0.38, 0.82, nor.getY(i)) * 0.95 +
        shaded * 0.34 * smooth(0.1, 0.75, y / rock.h) +
        fissure * 0.45 + (rock.overgrown(ang) ? 0.30 : 0), 0, 1) *
        (0.72 + 0.28 * around(rock.seed + 37, ang, y * 0.4, 5, 1));
      var lichen = smooth(0.55, 0.85, around(rock.seed + 41, ang, y * 0.55, 6, 1.6)) *
        (1 - moss) * smooth(0.25, 0.65, Math.abs(nor.getY(i)) < 0.6 ? 1 : 0.3);
      col[i * 3] = tone * mix(mix(1.04, 0.94, warm), 0.46, moss) + lichen * 0.22;
      col[i * 3 + 1] = tone * mix(mix(0.99, 0.97, warm), 0.68, moss) + lichen * 0.24;
      col[i * 3 + 2] = tone * mix(mix(0.90, 0.98, warm), 0.30, moss) + lichen * 0.16;
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  }

  /** Beyond this distance (m) a leaf is two triangles instead of eight. */
  var VINES_FAR = 110, ROCK_FAR = 300;
  /* Outline of a leaf: along the middle, across. */
  var IVY = [[0, 0], [-0.10, 0.24], [0.16, 0.56], [0.36, 0.27], [1, 0], [0.36, -0.27], [0.16, -0.56], [-0.10, -0.24]];
  /** Strands along the wall and over the edge, with leaves and a few flowers. */
  function vineGeometry(THREE, rock) {
    var r = InselAdventure.SeededRandom.source(700 + rock.seed), pos = [], nor = [], col = [], idx = [], simple = [];
    var up = new THREE.Vector3(), out = new THREE.Vector3(), side = new THREE.Vector3(), p = new THREE.Vector3();
    /** Point s metres up the wall in a direction, lift above the rock. */
    function wall(a, s, lift) {
      var over = s - rock.h, d, y;
      if (over > 0) { var rim = rock.radiusAt(a, rock.h); d = Math.max(0.2, rim - over); y = rock.crest(a, d / rim) + lift; }
      else { d = rock.radiusAt(a, s) + lift; y = s; }
      return p.set(Math.cos(a) * d, y, Math.sin(a) * d).clone();
    }
    function frame(a, s) {
      up.copy(wall(a, s + 0.25, 0)).sub(wall(a, s - 0.25, 0)).normalize();
      side.set(-Math.sin(a), 0, Math.cos(a));
      out.crossVectors(side, up).normalize();
      if (out.x * Math.cos(a) + out.z * Math.sin(a) < 0 && out.y < 0.2) out.negate();
    }
    function vertex(v, n, c) { pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); col.push(c[0], c[1], c[2]); return pos.length / 3 - 1; }
    function leaf(a, s, size) {
      frame(a, s);
      var base = wall(a, s, 0.05 + r() * 0.16), swing = (r() - 0.5) * 2.0, c = Math.cos(swing), sn = Math.sin(swing);
      /* Leaves hang down and stand off the wall like roof tiles. */
      var tip = up.clone().multiplyScalar(-c).addScaledVector(side, sn).addScaledVector(out, 0.25 + r() * 0.5).normalize();
      var wide = new THREE.Vector3().crossVectors(out, tip).normalize(), face = new THREE.Vector3().crossVectors(tip, wide).normalize();
      if (face.dot(out) < 0) face.negate();
      face.lerp(out, 0.35).normalize();
      var tone = 0.55 + r() * 0.55, young = r() < 0.16 ? 1 : 0, green = [mix(0.10, 0.26, young) * tone, mix(0.24, 0.42, young) * tone, mix(0.045, 0.07, young) * tone];
      /* Ivy: three lobes, folded along the middle. */
      var middle = vertex(base.clone().addScaledVector(tip, size * 0.36).addScaledVector(out, size * 0.09), face, green.map(function (g) { return g * 1.3; })), first = middle + 1;
      IVY.forEach(function (v) { vertex(base.clone().addScaledVector(tip, size * v[0]).addScaledVector(wide, size * v[1]).addScaledVector(out, -Math.abs(v[1]) * size * 0.25), face, green); });
      for (var k = 0; k < IVY.length; k++) idx.push(middle, first + k, first + (k + 1) % IVY.length);
      /* From afar: one flat piece through the tips of the lobes. */
      simple.push(first, first + 2, first + 4, first, first + 4, first + 6);
    }
    function flower(a, s) {
      frame(a, s);
      var c = wall(a, s, 0.22), middle = vertex(c, out, [0.9, 0.7, 0.2]), first = pos.length / 3;
      for (var k = 0; k < 10; k++) {
        var t = k / 10 * TAU, d = k % 2 ? 0.045 : 0.10;
        vertex(c.clone().addScaledVector(side, Math.cos(t) * d).addScaledVector(up, Math.sin(t) * d).addScaledVector(out, 0.03), out, [0.85, 0.80, 0.88]);
      }
      for (k = 0; k < 10; k++) idx.push(middle, first + k, first + (k + 1) % 10);
    }
    function strand(a0, from, to, thick, leaves) {
      var ph = r() * 6, last = -1, steps = Math.ceil((to - from) / 0.4), bark = [0.13 + r() * 0.05, 0.10, 0.06];
      for (var i = 0; i <= steps; i++) {
        var s = mix(from, to, i / steps), a = a0 + (0.22 * Math.sin(s * 0.55 + ph) + 0.10 * Math.sin(s * 1.7 + ph * 2)) / rock.r, w = thick * mix(1, 0.45, i / steps);
        frame(a, s);
        var c = wall(a, s, w * 0.8 + 0.02 * Math.sin(s * 3 + ph)), first = pos.length / 3;
        for (var k = 0; k < 4; k++) {
          var n = side.clone().multiplyScalar(Math.cos(k * 1.571)).addScaledVector(out, Math.sin(k * 1.571));
          vertex(c.clone().addScaledVector(n, w), n, bark);
          if (last >= 0) { var q = (k + 1) % 4; idx.push(last + k, last + q, first + k, last + q, first + q, first + k); }
        }
        last = first;
        for (k = 0; k < leaves; k++) if (r() < 0.8) leaf(a + (r() + r() - 1) * 0.62 / rock.r, s + (r() - 0.5) * 0.4, 0.13 + r() * 0.16);
      }
    }
    var strands = Math.round(rock.spread * rock.r * 5.5), i;
    for (i = 0; i < strands; i++) strand(rock.vine + ((i + 0.5) / strands * 2 - 1) * (rock.spread - 0.03), -0.4, rock.h + 0.5 + r() * 1.5, 0.022 + r() * 0.030, 7);
    /* A few stragglers all around, too thin to climb. */
    for (i = 0; i < 9; i++) { var top = rock.h + 0.6, hang = 1.5 + r() * rock.h * 0.45; strand(r() * TAU, top - hang, top, 0.014, 5); }
    for (i = 0; i < 26; i++) flower(rock.vine + (r() - 0.5) * 2 * rock.spread, 1 + r() * (rock.h - 1));
    var geometry = InselAdventure.MeshTools.bufferGeometry(THREE, { position: pos, normal: nor, color: col }, idx);
    geometry.userData.simple = simple;
    return geometry;
  }

  /** options: { world (see plan), rockMaterial } - returns a VineRockField with .group. */
  function create(THREE, options) {
    var rocks = plan(options.world), field = new VineRockField(rocks, options.world.ground), group = field.group = new THREE.Group();
    options.rockMaterial.vertexColors = true;
    var leaves = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    rocks.forEach(function (rock) {
      rock.meshes = [new THREE.Mesh(rockGeometry(THREE, rock), options.rockMaterial), new THREE.Mesh(vineGeometry(THREE, rock), leaves)];
      rock.farRock = rockGeometry(THREE, rock, true);
      rock.farRock.scale(1 / rock.r, 1 / rock.r, 1 / rock.r);
      rock.meshes.forEach(function (mesh) {
        /* The rock surface takes the size of its larger pattern from the scale. */
        mesh.geometry.scale(1 / rock.r, 1 / rock.r, 1 / rock.r);
        mesh.scale.setScalar(rock.r);
        mesh.position.set(rock.x, rock.y, rock.z);
        mesh.castShadow = mesh.receiveShadow = true;
        group.add(mesh);
      });
      rock.nearRock = rock.meshes[0].geometry;
      /* Same vertices, fewer triangles. */
      var near = rock.meshes[1].geometry, far = new THREE.BufferGeometry();
      Object.keys(near.attributes).forEach(function (name) { far.setAttribute(name, near.attributes[name]); });
      far.setIndex(near.userData.simple);
      delete near.userData.simple;
      rock.vines = { near: near, far: far };
    });
    /** Choose the detail of the rock and its vines for a viewer at (x, z). */
    field.look = function (x, z) {
      rocks.forEach(function (rock) {
        var d = Math.hypot(rock.x - x, rock.z - z);
        rock.meshes[1].geometry = d > VINES_FAR ? rock.vines.far : rock.vines.near;
        rock.meshes[0].geometry = d > ROCK_FAR ? rock.farRock : rock.nearRock;
      });
    };
    return field;
  }

  var api = { TowerRock: TowerRock, TowerSurface: TowerSurface, VineRockField: VineRockField, plan: plan, create: create };
  InselAdventure.VineRocks = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
