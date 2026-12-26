/**
 * Insel Adventure - stranded boats and the tools that drew them.
 *
 * What one sees of the boats is in assets/scenes/wreck1.glb and wreck2.glb; here is
 * where one bumps into them and stands in them. Units are meters; the bow points to +X
 * and the boat leans toward -Z, where the side is torn open. Builder makes meshes of
 * beams and poles, for all that is still drawn by code; materials are wood, iron and
 * cloth of all old places.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MeshTools = InselAdventure.MeshTools, MathUtils = InselAdventure.MathUtils, mix = MathUtils.lerp, smooth = MathUtils.smooth;

  var LENGTH = 10.4, STRAKES = 9;

  /* ---------- Hull shape: t runs stern to bow, v from keel to rail ---------- */
  function halfBeam(t) { return 1.72 * Math.pow(Math.max(0, Math.sin(Math.PI * (0.24 + 0.76 * t))), 0.72); }
  function railHeight(t) {
    return 1.42 + (t > 0.4 ? 1.05 * Math.pow((t - 0.4) / 0.6, 2) : 0.42 * Math.pow((0.4 - t) / 0.4, 2));
  }
  function keelHeight(t) { return 0.75 * Math.pow(smooth(0.74, 1.05, t), 1.5) + 0.12 * smooth(0.12, 0, t); }
  /** Point on the hull; side is -1 or 1, out moves away from the surface. */
  function hullPoint(t, v, side, out) {
    var a = v * Math.PI / 2, sharp = smooth(0.55, 1, t);
    var across = halfBeam(t) * mix(Math.pow(Math.sin(a), 0.72), v, sharp);
    var low = keelHeight(t), y = low + (railHeight(t) - low) * mix(Math.pow(1 - Math.cos(a), 0.92), v, sharp * 0.8);
    var x = (t - 0.5) * LENGTH + 0.62 * v * smooth(0.7, 1, t) - 0.25 * v * smooth(0.25, 0, t);
    var lean = Math.sin(a) * 0.8 + 0.2;
    return [x, y - (out || 0) * (1 - lean), side * (across + (out || 0) * lean)];
  }

  /** Half width of the hull at a height. */
  function widthAt(t, y) {
    var lo = 0, hi = 1;
    for (var i = 0; i < 12; i++) {
      var mid = (lo + hi) / 2;
      if (hullPoint(t, mid, 1, 0)[1] < y) lo = mid; else hi = mid;
    }
    return hullPoint(t, lo, 1, 0)[2];
  }

  /* ---------- Mesh building ---------- */
  function Builder(THREE, r) {
    this.THREE = THREE; this.r = r;
    this.pos = []; this.nor = []; this.uv = []; this.col = [];
    this.matrix = new THREE.Matrix4();
    this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); this.c = new THREE.Vector3();
  }
  /** Corners in order; uvs per corner; tint is an rgb triple or one per corner. */
  Builder.prototype.quad = function (p, uv, tint) {
    var a = this.a.fromArray(p[0]), b = this.b.fromArray(p[2]).sub(a), c = this.c.fromArray(p[3]).sub(this.a.fromArray(p[1]));
    var n = b.cross(c).normalize().toArray(), self = this;
    [0, 1, 2, 0, 2, 3].forEach(function (k) {
      var t = Array.isArray(tint[0]) ? tint[k] : tint;
      var v = self.c.fromArray(p[k]).applyMatrix4(self.matrix);
      self.pos.push(v.x, v.y, v.z);
      v.fromArray(n).transformDirection(self.matrix);
      self.nor.push(v.x, v.y, v.z);
      self.uv.push(uv[k][0], uv[k][1]);
      self.col.push(t[0], t[1], t[2]);
    });
  };
  /** Beam between two points; splinter > 0 gives the far end broken teeth. */
  Builder.prototype.beam = function (from, to, width, height, tint, splinter) {
    var THREE = this.THREE, r = this.r;
    var s = new THREE.Vector3().fromArray(from), e = new THREE.Vector3().fromArray(to);
    var along = e.clone().sub(s), len = along.length();
    along.normalize();
    var side = new THREE.Vector3(0, 1, 0).cross(along);
    if (side.lengthSq() < 0.001) side.set(0, 0, 1);
    side.normalize();
    var up = along.clone().cross(side), u0 = r() * 5, v0 = r() * 5;
    var strips = splinter ? 4 : 1, self = this;
    for (var i = 0; i < strips; i++) {
      var w0 = (i / strips - 0.5) * width, w1 = ((i + 1) / strips - 0.5) * width;
      var l = len - (splinter ? r() * splinter : 0);
      var at = function (d, w, h) {
        return s.clone().addScaledVector(along, d).addScaledVector(side, w).addScaledVector(up, h * height / 2).toArray();
      };
      var tip = splinter ? 0.25 : 1, wm = (w0 + w1) / 2;
      var c = [at(0, w0, -1), at(0, w1, -1), at(0, w1, 1), at(0, w0, 1),
        at(l, mix(wm, w0, tip), -tip), at(l, mix(wm, w1, tip), -tip), at(l, mix(wm, w1, tip), tip), at(l, mix(wm, w0, tip), tip)];
      [[3, 2, 6, 7, width], [1, 0, 4, 5, width], [0, 3, 7, 4, height], [2, 1, 5, 6, height]].forEach(function (f, k) {
        var va = v0 + k * 0.37 + i / strips * width;
        self.quad([c[f[0]], c[f[1]], c[f[2]], c[f[3]]],
          [[u0, va], [u0, va + f[4] / strips], [u0 + l / 2, va + f[4] / strips], [u0 + l / 2, va]], tint);
      });
      var dark = [tint[0] * 0.8, tint[1] * 0.8, tint[2] * 0.8], uvEnd = [[0, 0], [0.04, 0], [0.04, 0.08], [0, 0.08]];
      self.quad([c[0], c[1], c[2], c[3]], uvEnd, dark);
      self.quad([c[5], c[4], c[7], c[6]], uvEnd, dark);
    }
  };
  /** Round pole or rope along points; radius may vary per point. */
  Builder.prototype.pole = function (points, radii, sides, tint) {
    var THREE = this.THREE, rings = [], run = 0, u = [], i, k;
    for (i = 0; i < points.length; i++) {
      var p = new THREE.Vector3().fromArray(points[i]);
      var before = new THREE.Vector3().fromArray(points[Math.max(0, i - 1)]);
      var dir = new THREE.Vector3().fromArray(points[Math.min(points.length - 1, i + 1)]).sub(before).normalize();
      var s = new THREE.Vector3(0.31, 0.9, 0.2).cross(dir).normalize(), q = dir.clone().cross(s), ring = [];
      for (k = 0; k <= sides; k++) {
        var a = k / sides * Math.PI * 2, rad = Array.isArray(radii) ? radii[i] : radii;
        ring.push(p.clone().addScaledVector(s, Math.cos(a) * rad).addScaledVector(q, Math.sin(a) * rad).toArray());
      }
      run += i ? p.distanceTo(before) : 0;
      u.push(run / 2); rings.push(ring);
    }
    for (i = 0; i + 1 < rings.length; i++) {
      for (k = 0; k < sides; k++) {
        this.quad([rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]],
          [[u[i], k / sides], [u[i], (k + 1) / sides], [u[i + 1], (k + 1) / sides], [u[i + 1], k / sides]], tint);
      }
    }
    /* Close the ends with fans of flat quads. */
    var self = this;
    [[rings[0], points[0], 1], [rings[rings.length - 1], points[points.length - 1], -1]].forEach(function (end) {
      for (k = 0; k < sides; k += 2) {
        var c = [end[1], end[0][Math.min(sides, k + 2)], end[0][k + 1], end[0][k]];
        if (end[2] < 0) c = [c[0], c[3], c[2], c[1]];
        self.quad(c, [[0, 0], [0.03, 0], [0.03, 0.06], [0, 0.06]], tint.map(function (x) { return x * 0.75; }));
      }
    });
  };
  Builder.prototype.mesh = function (material) {
    var THREE = this.THREE, g = MeshTools.bufferGeometry(THREE, { position: this.pos, normal: this.nor, uv: this.uv, color: this.col });
    var m = new THREE.Mesh(g, material);
    m.castShadow = m.receiveShadow = true;
    return m;
  };

  /* ---------- Textures ---------- */
  function photos() { return InselAdventure.PhotoScans && InselAdventure.PhotoScans.surfaces; }
  function woodTextures(THREE, tools) {
    if (photos()) return photos().get(THREE, "wood");
    return tools.paintSurface(THREE, 512, 512, function (u, v, texel) {
      var wave = (tools.tileFbm(u, v, 3, 5, 3, 301) - 0.5) * 0.07;
      var grain = tools.tileFbm(u, v + wave, 3, 40, 4, 311);
      var broad = tools.tileFbm(u, v + wave, 3, 9, 3, 321);
      /* Drying cracks along the grain. */
      var crack = smooth(0.045, 0.0, Math.abs(tools.tileFbm(u, v + wave, 4, 26, 2, 331) - 0.5)) *
        smooth(0.50, 0.64, tools.tileFbm(u, v, 5, 12, 2, 341));
      var salt = 0.6 * smooth(0.50, 0.90, tools.tileFbm(u, v, 5, 14, 4, 351));
      var tone = 0.70 + grain * 0.28 + (broad - 0.5) * 0.30 - crack * 0.36;
      texel[0] = tone * mix(0.80, 0.86, salt) + salt * 0.06;
      texel[1] = tone * mix(0.70, 0.83, salt) + salt * 0.06;
      texel[2] = tone * mix(0.57, 0.77, salt) + salt * 0.06;
      texel[3] = 0.25 + grain * 0.7 - crack * 0.6;
    });
  }
  /** Sailcloth with seams, stains, holes and frayed edges. */
  function clothTexture(THREE, tools) {
    var n = 512, data = new Uint8Array(n * n * 4), scan = photos() && photos().pixels.cloth[0];
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        var u = x / n, v = y / n, i = (y * n + x) * 4;
        var stain = tools.tileFbm(u, v, 4, 4, 4, 401), rough = tools.tileFbm(u, v, 14, 14, 4, 411);
        var weave = scan ? 0.25 + 1.05 * scan[(((y * 2) & 511) * 512 + ((x * 2) & 511)) * 4 + 1] / 255 : 0.94 + 0.06 * Math.sin(x * 1.6) * Math.sin(y * 1.6);
        var seam = Math.abs((u * 5) % 1 - 0.5) > 0.485 ? 0.80 : 1;
        var tone = (0.62 + 0.34 * stain) * weave * seam;
        var edge = Math.min(u, 1 - u, (1 - v) * 0.8);
        var threads = 0.03 + 0.10 * rough + (v > 0.6 ? 0.22 * smooth(0.45, 0.75, tools.tileFbm(u, v, 9, 3, 3, 421)) : 0);
        var hole = tools.tileFbm(u, v, 5, 5, 4, 431) > 0.665;
        data[i] = 250 * tone; data[i + 1] = 236 * tone; data[i + 2] = 204 * tone;
        data[i + 3] = hole || (edge < threads && v > 0.03) ? 0 : 255;
      }
    }
    return tools.dataTexture(THREE, data, n, n, true);
  }

  var shared = null;
  function materials(THREE, sandMap) {
    if (shared) return shared;
    var tools = InselAdventure.NatureModels.textureTools, wood = woodTextures(THREE, tools), iron = photos() && photos().get(THREE, "iron");
    shared = {
      wood: new THREE.MeshLambertMaterial({ map: wood.map, bumpMap: wood.bump, bumpScale: 4, vertexColors: true, side: THREE.DoubleSide }),
      iron: new THREE.MeshStandardMaterial({ map: (iron || wood).map, bumpMap: iron ? iron.bump : null, bumpScale: 0.6, vertexColors: true, roughness: 0.8, metalness: 0.35 }),
      cloth: new THREE.MeshLambertMaterial({ map: clothTexture(THREE, tools), alphaTest: 0.5, side: THREE.DoubleSide }),
      sand: new THREE.MeshLambertMaterial({ map: sandMap, color: new THREE.Color(0xeed9a3).multiplyScalar(1.45) })
    };
    return shared;
  }

  /* ---------- Parts ---------- */
  /** Half the width of the big hole in every strake, as a share of the length. */
  var HOLE_REACH = [0, 0, 0.035, 0.085, 0.125, 0.14, 0.12, 0.15, 0.19];
  /** Barrel with staves and iron hoops around the local Y axis. */
  function buildBarrel(b, iron, matrix, brokenTop) {
    b.matrix.copy(matrix); iron.matrix.copy(matrix);
    var n = 15, height = 1.0;
    function radius(f) { return 0.31 + 0.09 * Math.sin(Math.PI * f); }
    for (var i = 0; i < n; i++) {
      var a0 = (i + 0.03) / n * Math.PI * 2, a1 = (i + 0.97) / n * Math.PI * 2, shade = 0.72 + b.r() * 0.34;
      var top = brokenTop && (i % 5 === 1 || i % 7 === 3) ? 0.45 + b.r() * 0.3 : 1, u = b.r() * 4;
      for (var k = 0; k < 6; k++) {
        var f0 = k / 6 * top, f1 = (k + 1) / 6 * top, r0 = radius(f0), r1 = radius(f1);
        b.quad([[Math.cos(a1) * r0, f0 * height, Math.sin(a1) * r0], [Math.cos(a0) * r0, f0 * height, Math.sin(a0) * r0],
          [Math.cos(a0) * r1, f1 * height, Math.sin(a0) * r1], [Math.cos(a1) * r1, f1 * height, Math.sin(a1) * r1]],
        [[u + f0 * 0.5, 0.16], [u + f0 * 0.5, 0], [u + f1 * 0.5, 0], [u + f1 * 0.5, 0.16]], [shade, shade * 0.86, shade * 0.70]);
      }
    }
    [0.04, brokenTop ? 0.30 : 0.95].forEach(function (f, end) {
      if (brokenTop && end) return;
      for (var q = -3; q < 3; q++) {
        var z0 = q / 3 * 0.31, z1 = (q + 0.95) / 3 * 0.31;
        var x0 = Math.sqrt(Math.max(0, 0.097 - z0 * z0)), x1 = Math.sqrt(Math.max(0, 0.097 - z1 * z1));
        b.quad([[-x0, f * height, z0], [-x1, f * height, z1], [x1, f * height, z1], [x0, f * height, z0]],
          [[0, 0], [0, 0.1], [0.3, 0.1], [0.3, 0]], [0.86, 0.74, 0.60]);
      }
    });
    [0.07, 0.27, 0.73, 0.93].forEach(function (f) {
      if (brokenTop && f > 0.9) return;
      for (var i = 0; i < 20; i++) {
        var a0 = i / 20 * Math.PI * 2, a1 = (i + 1) / 20 * Math.PI * 2, lo = radius(f - 0.03) + 0.012, hi = radius(f + 0.03) + 0.012;
        iron.quad([[Math.cos(a1) * lo, f - 0.03, Math.sin(a1) * lo], [Math.cos(a0) * lo, f - 0.03, Math.sin(a0) * lo],
          [Math.cos(a0) * hi, f + 0.03, Math.sin(a0) * hi], [Math.cos(a1) * hi, f + 0.03, Math.sin(a1) * hi]],
        [[i / 9, 0], [i / 9 + 0.1, 0], [i / 9 + 0.1, 0.1], [i / 9, 0.1]], [0.42, 0.27, 0.19]);
      }
    });
    b.matrix.identity(); iron.matrix.identity();
  }
  /**
   * What one bumps into and stands on in a stranded boat, in the frame of its scene
   * (assets/scenes/wreck1.glb): { colliders, floorAt(x, z) }. groundAt(x, z): height of
   * the ground there. Hull and mast lie as in the file.
   */
  function outline(THREE, ground) {
    var hull = new THREE.Object3D();
    /* Keel deep in the sand, leaning over, bow pushed up the beach. */
    hull.rotation.set(-0.27, 0, 0.015);
    hull.position.set(0, -0.50, 0.25);
    hull.updateMatrix();
    function toRoot(p) { return new THREE.Vector3().fromArray(p).applyMatrix4(hull.matrix).toArray(); }
    var stump = toRoot([-0.7, 2.25, 0]), butt = [stump[0] + 0.2, stump[1] - 0.12, stump[2] + 0.35], tip = [-3.5, ground(-3.5, -7) + 0.10, -7];
    function onMast(f) { return [mix(butt[0], tip[0], f), mix(butt[1], tip[1], f), mix(butt[2], tip[2], f)]; }
    return { colliders: footprint(toRoot, ground, stump, onMast), floorAt: function (x, z) {
      /* The sand inside the hull, -Infinity outside of it. */
      var t = x / LENGTH + 0.5, sin = Math.sin(-0.27), cos = Math.cos(-0.27), lz = z, level = 0.6;
      if (t < 0.03 || t > 0.87) return -Infinity;
      for (var n = 0; n < 6; n++) {
        lz = (z - 0.25 - level * sin) / cos;
        level = 0.62 - lz * 0.27 - 0.25 * smooth(0.62, 0.9, t) - 0.3 * smooth(0.2, 0, t);
      }
      return Math.abs(lz) > widthAt(t, level) ? -Infinity : level * cos - lz * sin - 0.50;
    } };
  }
  /**
   * What the player bumps into, as capsules in the boat's level frame: the
   * planks between knee and head height, benches, mast and flotsam. The hole
   * in the low side stays open, so the boat can be entered there.
   */
  function footprint(toRoot, ground, stump, onMast) {
    var list = [];
    function bar(a, b, r, more) {
      list.push(Object.assign({ ax: a[0], az: a[2], bx: b[0], bz: b[2], r: r }, more));
    }
    function inReach(p) { var h = p[1] - ground(p[0], p[2]); return h > 0.32 && h < 1.75; }
    [-1, 1].forEach(function (side) {
      [0.24, 0.36, 0.5, 0.64, 0.78, 0.9, 1].forEach(function (v) {
        var reach = side < 0 ? Math.max(v < 0.6 ? 0.10 : 0, HOLE_REACH[Math.min(STRAKES - 1, Math.floor(v * STRAKES))]) : 0;
        for (var i = 0; i < 20; i++) {
          var t0 = i / 20, t1 = (i + 1) / 20, mid = (t0 + t1) / 2;
          if (reach && mid > 0.60 - reach * 0.9 && mid < 0.60 + reach * 0.75) continue;
          var a = toRoot(hullPoint(t0, v, side, 0)), b = toRoot(hullPoint(t1, v, side, 0));
          if (inReach(a) || inReach(b)) bar(a, b, 0.06);
        }
      });
    });
    /* Transom, stem and whole benches; half of the snapped one still stands. */
    [0.4, 0.8].forEach(function (v) { bar(toRoot(hullPoint(0, v, -1, 0)), toRoot(hullPoint(0, v, 1, 0)), 0.08); });
    [[0.20, -0.93], [0.42, -0.93], [0.62, 0.15], [0.80, -0.93]].forEach(function (bench) {
      var t = bench[0], y = keelHeight(t) + (railHeight(t) - keelHeight(t)) * 0.66, x = (t - 0.5) * LENGTH + 0.12;
      bar(toRoot([x, y, halfBeam(t) * bench[1]]), toRoot([x, y, halfBeam(t) * 0.93]), 0.15);
    });
    bar(stump, stump, 0.15);
    /* The mast can be stepped over where it lies near the sand. */
    for (var f = 0; f < 1; f += 0.1) {
      var a = onMast(f), b = onMast(f + 0.1);
      if (b[1] - ground(b[0], b[2]) > 0.4) bar(a, b, 0.12);
    }
    var s0 = onMast(0.32), s1 = onMast(0.72);
    bar([s0[0] - 0.5, 0, s0[2] + 0.2], [s1[0] - 0.4, 0, s1[2] + 0.15], 0.55, { soft: true });
    /* Barrels, crates and the anchor. */
    bar([2.2, 0, -4.7], [2.2, 0, -4.7], 0.40);
    bar([-6.3, 0, -1.9], [-6.3 + 0.62, 0, -1.9 + 0.78], 0.36);
    bar([3.5, 0, -4.2], [3.5, 0, -4.2], 0.55);
    bar([0.9, 0, -5.7], [0.9, 0, -5.7], 0.45);
    bar([6.7, 0, -2.5], [6.7, 0, -2.5], 0.30);
    return list;
  }
  InselAdventure.WreckModel = { outline: outline, Builder: Builder, materials: materials, buildBarrel: buildBarrel };
})(typeof window !== "undefined" ? window : globalThis);
