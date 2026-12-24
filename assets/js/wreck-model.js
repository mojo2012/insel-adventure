/**
 * Insel Adventure - stranded boat.
 *
 * Builds a wrecked clinker boat plank by plank: overlapping strakes with
 * splintered breaks, frames, keel, benches, a snapped mast with a torn sail,
 * and flotsam lying on the sand. Units are meters; the bow points to +X and
 * the boat leans toward -Z, where the side is torn open.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  var LENGTH = 10.4, STRAKES = 9, BANDS = 3;

  function mix(a, b, t) { return a + (b - a) * t; }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function smooth(a, b, v) { v = clamp01((v - a) / (b - a)); return v * v * (3 - 2 * v); }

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
    var THREE = this.THREE, g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    var m = new THREE.Mesh(g, material);
    m.castShadow = m.receiveShadow = true;
    return m;
  };

  /* ---------- Textures ---------- */
  function woodTextures(THREE, tools) {
    var w = 512, h = 512, color = new Uint8Array(w * h * 4), bump = new Uint8Array(w * h * 4);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var u = x / w, v = y / h, i = (y * w + x) * 4;
        var wave = (tools.tileFbm(u, v, 3, 5, 3, 301) - 0.5) * 0.07;
        var grain = tools.tileFbm(u, v + wave, 3, 40, 4, 311);
        var broad = tools.tileFbm(u, v + wave, 3, 9, 3, 321);
        /* Drying cracks along the grain. */
        var crack = smooth(0.045, 0.0, Math.abs(tools.tileFbm(u, v + wave, 4, 26, 2, 331) - 0.5)) *
          smooth(0.50, 0.64, tools.tileFbm(u, v, 5, 12, 2, 341));
        var salt = 0.6 * smooth(0.50, 0.90, tools.tileFbm(u, v, 5, 14, 4, 351));
        var tone = 0.70 + grain * 0.28 + (broad - 0.5) * 0.30 - crack * 0.36;
        color[i] = 255 * clamp01(tone * mix(0.80, 0.86, salt) + salt * 0.06);
        color[i + 1] = 255 * clamp01(tone * mix(0.70, 0.83, salt) + salt * 0.06);
        color[i + 2] = 255 * clamp01(tone * mix(0.57, 0.77, salt) + salt * 0.06);
        bump[i] = bump[i + 1] = bump[i + 2] = 255 * clamp01(0.25 + grain * 0.7 - crack * 0.6);
        color[i + 3] = bump[i + 3] = 255;
      }
    }
    return { map: tools.dataTexture(THREE, color, w, h, true), bump: tools.dataTexture(THREE, bump, w, h, false) };
  }
  /** Sailcloth with seams, stains, holes and frayed edges. */
  function clothTexture(THREE, tools) {
    var n = 512, data = new Uint8Array(n * n * 4);
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        var u = x / n, v = y / n, i = (y * n + x) * 4;
        var stain = tools.tileFbm(u, v, 4, 4, 4, 401), rough = tools.tileFbm(u, v, 14, 14, 4, 411);
        var weave = 0.94 + 0.06 * Math.sin(x * 1.6) * Math.sin(y * 1.6);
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
    var tools = InselAdventure.NatureModels.textureTools, wood = woodTextures(THREE, tools);
    shared = {
      wood: new THREE.MeshLambertMaterial({ map: wood.map, bumpMap: wood.bump, bumpScale: 4, vertexColors: true, side: THREE.DoubleSide }),
      iron: new THREE.MeshStandardMaterial({ map: wood.map, vertexColors: true, roughness: 0.8, metalness: 0.35 }),
      cloth: new THREE.MeshLambertMaterial({ map: clothTexture(THREE, tools), alphaTest: 0.5, side: THREE.DoubleSide }),
      sand: new THREE.MeshLambertMaterial({ map: sandMap, color: new THREE.Color(0xeed9a3).multiplyScalar(1.45) })
    };
    return shared;
  }

  /* ---------- The boat ---------- */
  /** Intervals of t where one band of a strake is still in place. */
  var HOLE_REACH = [0, 0, 0.035, 0.085, 0.125, 0.14, 0.12, 0.15, 0.19];
  function bandPieces(side, strake, r) {
    var gaps = [], jag = function () { return (r() - 0.5) * 0.045; };
    if (side < 0) {
      /* The big hole: widest in the middle strakes. */
      var reach = HOLE_REACH[strake];
      if (reach) gaps.push([0.60 - reach * 0.9 + jag(), 0.60 + reach * 0.75 + jag()]);
      if (strake === 8) gaps.push([0.20 + jag(), 0.31 + jag()]);
    } else {
      if (strake === 8) gaps.push([0.42 + jag(), 0.66 + jag()]);
      if (strake === 7) gaps.push([0.47 + jag(), 0.56 + jag()]);
      if (strake === 4) gaps.push([0.24 + jag(), 0.33 + jag()]);
    }
    var pieces = [], at = 0;
    gaps.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (g) { pieces.push([at, g[0]]); at = g[1]; });
    pieces.push([at, 1]);
    return pieces;
  }
  function buildHull(b, iron, r) {
    var side, s, i, k, t;
    /* Weathered wood: green and dark near the keel, pale at the rail. */
    function tintAt(v, base) {
      var low = smooth(0.50, 0.15, v);
      return [base * mix(1.02, 0.50, low), base * mix(1.0, 0.60, low), base * mix(0.98, 0.44, low)];
    }
    for (side = -1; side <= 1; side += 2) {
      for (s = 0; s < STRAKES; s++) {
        var base = 0.82 + r() * 0.30, u0 = r() * 4, v0 = r() * 4, painted = s === STRAKES - 2;
        for (k = 0; k < BANDS; k++) {
          bandPieces(side, s, r).forEach(function (piece) {
            var steps = Math.max(1, Math.round((piece[1] - piece[0]) * 34));
            for (i = 0; i < steps; i++) {
              var t0 = mix(piece[0], piece[1], i / steps), t1 = mix(piece[0], piece[1], (i + 1) / steps);
              var at = function (tt, f, out) {
                /* Each strake overlaps the one below: its lower edge stands out. */
                var v = (s + f * 1.10 - 0.10) / STRAKES;
                return hullPoint(tt, Math.max(0, v), side, out + 0.075 * (1 - f));
              };
              var f0 = k / BANDS, f1 = (k + 1) / BANDS;
              var c0 = tintAt((s + f0) / STRAKES, base), c1 = tintAt((s + f1) / STRAKES, base);
              if (painted) [c0, c1].forEach(function (c) { c[0] *= 0.72; c[1] *= 0.88; c[2] *= 0.92; });
              /* Shadow line where the next strake overlaps. */
              if (k === BANDS - 1 && s < STRAKES - 1) c1 = c1.map(function (x) { return x * 0.42; });
              var uv = [[u0 + t0 * 5.2, v0 + f0 * 0.28], [u0 + t1 * 5.2, v0 + f0 * 0.28], [u0 + t1 * 5.2, v0 + f1 * 0.28], [u0 + t0 * 5.2, v0 + f1 * 0.28]];
              var outer = [at(t0, f0, 0.014), at(t1, f0, 0.014), at(t1, f1, 0.014), at(t0, f1, 0.014)];
              var inner = [at(t0, f0, -0.022), at(t1, f0, -0.022), at(t1, f1, -0.022), at(t0, f1, -0.022)];
              var col = [c0, c0, c1, c1], flip = function (q) { return side > 0 ? q : [q[1], q[0], q[3], q[2]]; };
              var dim = function (c) { return [c[0] * 0.72, c[1] * 0.70, c[2] * 0.68]; };
              b.quad(flip(outer), flip(uv), flip(col));
              b.quad(flip([inner[1], inner[0], inner[3], inner[2]]), flip([uv[1], uv[0], uv[3], uv[2]]), col.map(dim));
              if (k === 0) b.quad(flip([inner[0], inner[1], outer[1], outer[0]]), flip([uv[0], uv[1], uv[1], uv[0]]), dim(c0));
              if (k === BANDS - 1) b.quad(flip([outer[3], outer[2], inner[2], inner[3]]), flip([uv[3], uv[2], uv[2], uv[3]]), c1);
              if (i === 0 && piece[0] > 0) b.quad([outer[0], outer[3], inner[3], inner[0]], uv, [1.05, 0.88, 0.66]);
              if (i === steps - 1 && piece[1] < 1) b.quad([outer[1], inner[1], inner[2], outer[2]], uv, [1.05, 0.88, 0.66]);
            }
          });
        }
      }
      /* Frames: some snapped in the hole, others standing free. */
      for (i = 0; i < 13; i++) {
        t = 0.06 + i * 0.072;
        var top = side < 0 && i >= 6 && i <= 8 ? [0.72, 0.16, 0.20][i - 6] : 1.0, last = null;
        for (k = 0; k <= 10; k++) {
          var v = 0.02 + (top - 0.02) * k / 10, p = hullPoint(t, v, side, -0.075);
          if (last) b.beam(last, p, 0.10, 0.10, [0.70, 0.62, 0.54], k === 10 && top < 1 ? 0.16 : 0);
          last = p;
        }
        /* Rivet heads where frame and strake meet. */
        for (s = 1; s < STRAKES; s++) {
          if (side < 0 && s > 1 && t > 0.44 && t < 0.74) continue;
          var n0 = hullPoint(t, (s + 0.16) / STRAKES, side, 0.085), d = 0.020;
          var head = [[-d, -d], [d, -d], [d, d], [-d, d]].map(function (o) { return [n0[0] + o[0] * side, n0[1] + o[1], n0[2]]; });
          iron.quad(head, [[0, 0], [0.02, 0], [0.02, 0.02], [0, 0.02]], [0.34, 0.20, 0.13]);
        }
      }
      /* Rail on top of the uppermost strake, missing where it is torn. */
      bandPieces(side, 8, function () { return 0.5; }).forEach(function (piece) {
        var n = Math.max(1, Math.round((piece[1] - piece[0]) * 26));
        for (i = 0; i < n; i++) {
          var a = hullPoint(mix(piece[0], piece[1], i / n), 1, side, 0.01);
          var c = hullPoint(mix(piece[0], piece[1], (i + 1) / n), 1, side, 0.01);
          b.beam(a, c, 0.17, 0.075, [0.98, 0.90, 0.80], i === n - 1 && piece[1] < 1 ? 0.15 : 0);
        }
      });
    }
    /* Keel, stem and sternpost. */
    var last2 = null;
    for (i = 0; i <= 16; i++) {
      var kp = hullPoint(i / 16, 0, 1, 0);
      kp = [kp[0], kp[1] - 0.06, 0];
      if (last2) b.beam(last2, kp, 0.15, 0.24, [0.46, 0.50, 0.38]);
      last2 = kp;
    }
    for (i = 1; i <= 7; i++) {
      var sp = hullPoint(1, i / 6, 1, 0);
      sp = [sp[0] + 0.05, sp[1], 0];
      b.beam(last2, sp, 0.16, 0.24, [0.74, 0.68, 0.58]);
      last2 = sp;
    }
    /* Transom: boards across the stern, the top one broken. */
    for (s = 0; s < 6; s++) {
      var vb = (s + 0.6) / 6, wide = hullPoint(0, vb, 1, 0), hb = (railHeight(0) - 0.12) / 6;
      b.beam([wide[0] - 0.02, wide[1], -wide[2]], [wide[0] - 0.02, wide[1], wide[2] * (s === 5 ? 0.35 : 1)], 0.06,
        hb * (s < 2 ? 0.75 : 1.12), [0.80 + r() * 0.2, 0.76, 0.68], s === 5 ? 0.35 : 0);
    }
    /* Benches; the one next to the hole is snapped. */
    [[0.20, 0], [0.42, 0], [0.62, 1], [0.80, 0]].forEach(function (bench) {
      for (var e = 0; e < 2; e++) {
        var bt = bench[0] + e * 0.024, z = halfBeam(bt) * 0.93, by = keelHeight(bt) + (railHeight(bt) - keelHeight(bt)) * 0.66;
        var bx = (bt - 0.5) * LENGTH, tint = [0.92, 0.84, 0.74];
        if (!bench[1]) b.beam([bx, by, -z], [bx, by, z], 0.22, 0.05, tint);
        else b.beam([bx, by, z], [bx, by - 0.35, z * (0.05 - e * 0.2)], 0.22, 0.05, tint, 0.4);
      }
    });
  }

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
  /** Crate from boards and corner posts; open ones lack lid and a board. */
  function buildCrate(b, matrix, size, open) {
    b.matrix.copy(matrix);
    var h = size / 2, n = 4, w = size / n;
    for (var side = 0; side < 4; side++) {
      for (var i = 0; i < n; i++) {
        if (open && side === 1 && i === 2) continue;
        var y = w * (i + 0.5), shade = 0.80 + b.r() * 0.30, tint = [shade, shade * 0.88, shade * 0.72], broken = open && side === 0 && i === 3 ? 0.4 : 0;
        if (side < 2) b.beam([-h, y, (side ? h : -h)], [h, y, (side ? h : -h)], 0.035, w * 0.94, tint, broken);
        else b.beam([(side === 2 ? h : -h), y, -h], [(side === 2 ? h : -h), y, h], 0.035, w * 0.94, tint);
      }
      var cx = side & 1 ? h : -h, cz = side & 2 ? h : -h;
      b.beam([cx * 1.03, 0, cz * 1.03], [cx * 1.03, size, cz * 1.03], 0.09, 0.09, [0.72, 0.62, 0.50]);
    }
    for (i = 0; i < n && !open; i++) b.beam([-h, size, -h + w * (i + 0.5)], [h, size, -h + w * (i + 0.5)], w * 0.94, 0.035, [0.95, 0.84, 0.68]);
    b.beam([-h, 0.03, 0], [h, 0.03, 0], size * 0.96, 0.03, [0.6, 0.5, 0.4]);
    b.matrix.identity();
  }

  /**
   * options: { seed, sandMap, groundAt(x, z) } - ground height relative to
   * the boat's origin in its own (unrotated by lean) frame.
   */
  function create(THREE, options) {
    var tools = InselAdventure.NatureModels.textureTools, r = tools.randomSource(options.seed);
    var mats = materials(THREE, options.sandMap), ground = options.groundAt;
    var root = new THREE.Group(), hull = new THREE.Group();
    root.name = "wreck";
    /* Keel deep in the sand, leaning over, bow pushed up the beach. */
    hull.rotation.set(-0.27, 0, 0.015);
    hull.position.set(0, -0.50, 0.25);
    hull.updateMatrix();
    root.add(hull);
    var wood = new Builder(THREE, r), iron = new Builder(THREE, r);
    buildHull(wood, iron, r);
    hull.add(wood.mesh(mats.wood), iron.mesh(mats.iron));

    /* Sand washed into the low side. */
    var sand = new Builder(THREE, r);
    function sandAt(t, q) {
      /* q: -1 low side .. 1 high side; level in the world, so sloped here. */
      var z = q * halfBeam(t), level = 0;
      for (var n = 0; n < 8; n++) {
        level = 0.62 - z * 0.27 + 0.07 * Math.sin(t * 19) * Math.cos(q * 3) - 0.25 * smooth(0.62, 0.9, t) - 0.3 * smooth(0.2, 0, t);
        z = mix(z, q * Math.max(0, widthAt(t, level) - 0.01), 0.7);
      }
      return [(t - 0.5) * LENGTH, level, z];
    }
    for (var i = 0; i < 18; i++) {
      for (var k = 0; k < 8; k++) {
        var t0 = 0.03 + i * 0.047, t1 = t0 + 0.047, q0 = -1 + k / 4, q1 = q0 + 0.25;
        var c = [sandAt(t0, q0), sandAt(t0, q1), sandAt(t1, q1), sandAt(t1, q0)];
        sand.quad(c, c.map(function (p) { return [p[0] / 5, p[2] / 5]; }), [1, 1, 1]);
      }
    }
    var sandMesh = sand.mesh(mats.sand);
    sandMesh.geometry = smoothed(THREE, sandMesh.geometry);
    sandMesh.castShadow = false;
    hull.add(sandMesh);

    /* Everything below lies in the level frame, resting on the ground. */
    var gear = new Builder(THREE, r), metal = new Builder(THREE, r), rope = new Builder(THREE, r);
    function toRoot(p) { return new THREE.Vector3().fromArray(p).applyMatrix4(hull.matrix).toArray(); }
    function place(x, z, lift, rx, ry, rz) {
      return new THREE.Matrix4().compose(new THREE.Vector3(x, ground(x, z) + lift, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    }
    /* Mast: splintered stump, the rest fallen over the low rail. */
    var foot = toRoot([-0.7, 0.25, 0]), stump = toRoot([-0.7, 2.25, 0]);
    gear.pole([foot, stump], [0.15, 0.14], 10, [0.86, 0.76, 0.64]);
    for (i = 0; i < 6; i++) {
      var a = i / 6 * Math.PI * 2, from = toRoot([-0.7 + Math.cos(a) * 0.085, 2.2, Math.sin(a) * 0.085]);
      gear.beam(from, toRoot([-0.7 + Math.cos(a) * 0.07, 2.42 + r() * 0.42, Math.sin(a) * 0.07]), 0.085, 0.06, [1.15, 0.95, 0.70], 0.12);
    }
    var tip = [-3.5, 0, -7.0];
    tip[1] = ground(tip[0], tip[2]) + 0.10;
    var butt = [stump[0] + 0.2, stump[1] - 0.12, stump[2] + 0.35], mast = [], radii = [];
    for (i = 0; i <= 8; i++) {
      var f = i / 8;
      mast.push([mix(butt[0], tip[0], f), mix(butt[1], tip[1], f), mix(butt[2], tip[2], f)]);
      radii.push(mix(0.14, 0.075, f));
    }
    gear.pole(mast, radii, 10, [0.94, 0.84, 0.72]);
    function onMast(f) { return [mix(butt[0], tip[0], f), mix(butt[1], tip[1], f), mix(butt[2], tip[2], f)]; }

    /* Sail: hangs from the fallen mast and spreads over the sand. */
    var nx = 26, ny = 18, cloth = new THREE.PlaneGeometry(1, 1, nx, ny), cp = cloth.attributes.position, cu = cloth.attributes.uv;
    for (i = 0; i < cp.count; i++) {
      var along = cu.getX(i), across = cu.getY(i), m = onMast(0.30 + along * 0.64);
      var reach = across * (3.0 - 0.8 * along);
      var x = m[0] - reach * 0.93 + 0.10 * Math.sin(along * 17 + across * 3), z = m[2] + reach * 0.36 + 0.10 * Math.sin(along * 13);
      var hang = m[1] + 0.10 - 1.45 * Math.pow(reach, 1.1) + 0.10 * Math.sin(along * 21 + 0.6) * Math.min(1, reach);
      var floor = ground(x, z) + 0.05 + 0.07 * Math.abs(Math.sin(along * 15 + across * 5)) + 0.05 * Math.sin(across * 14 + along * 6);
      cp.setXYZ(i, x, Math.max(hang, floor), z);
      cu.setY(i, across);
    }
    cloth.computeVertexNormals();
    var sail = new THREE.Mesh(cloth, mats.cloth);
    sail.castShadow = true;   // no self-shadow: it lies in many folds
    root.add(sail);

    /* Ropes: stays from mast to rail and to the bow, and a coil on the sand. */
    function sagging(p, q, sag) {
      var pts = [];
      for (var j = 0; j <= 12; j++) {
        var g = j / 12, yy = mix(p[1], q[1], g) - sag * 4 * g * (1 - g), xx = mix(p[0], q[0], g), zz = mix(p[2], q[2], g);
        pts.push([xx, Math.max(yy, ground(xx, zz) + 0.03), zz]);
      }
      return pts;
    }
    var hemp = [0.95, 0.80, 0.56];
    rope.pole(sagging(toRoot([5.4, 2.4, 0]), stump, 0.55), 0.022, 5, hemp);
    rope.pole(sagging(onMast(0.62), toRoot(hullPoint(0.16, 1, -1, 0)), 0.5), 0.020, 5, hemp);
    rope.pole(sagging(toRoot([5.3, 2.35, 0]), [6.6, 0, -2.4], 0.3), 0.024, 5, hemp);
    var coil = [];
    for (i = 0; i <= 90; i++) {
      var ca = i * 0.35, cr = 0.20 + 0.26 * Math.abs(Math.sin(i * 0.035)), px = 4.5 + Math.cos(ca) * cr, pz = -3.0 + Math.sin(ca) * cr;
      coil.push([px, ground(px, pz) + 0.03 + i * 0.0018, pz]);
    }
    rope.pole(coil, 0.024, 5, hemp);

    /* Flotsam in front of the torn side. */
    buildBarrel(gear, metal, place(2.2, -4.7, -0.16, 0.10, 0.4, -0.16), false);
    buildBarrel(gear, metal, place(-6.3, -1.9, 0.28, 1.5, 0.9, 0.2), true);
    buildCrate(gear, place(3.5, -4.2, -0.12, 0.06, 0.5, 0.10), 0.92, false);
    buildCrate(gear, place(0.9, -5.7, -0.20, -0.16, 1.1, 0.12), 0.74, true);
    for (i = 0; i < 11; i++) {
      var pa = r() * 6.283, lx = -0.5 + r() * 7.0, lz = -2.9 - r() * 4.2, half = 0.5 + r() * 0.8;
      var ex = Math.cos(pa) * half, ez = Math.sin(pa) * half, tone = 0.75 + r() * 0.35;
      gear.beam([lx - ex, ground(lx - ex, lz - ez) + 0.03, lz - ez], [lx + ex, ground(lx + ex, lz + ez) + r() * 0.10, lz + ez],
        0.20, 0.045, [tone, tone * 0.92, tone * 0.82], 0.25);
    }
    /* Oars: one against the hull, one on the sand. */
    [[[2.6, ground(2.6, -3.0) + 0.02, -3.0], toRoot([3.3, 2.1, -1.25])],
      [[-0.6, ground(-0.6, -7.4) + 0.05, -7.4], [2.7, ground(2.7, -6.7) + 0.05, -6.7]]].forEach(function (o) {
      gear.pole([o[0], o[1]], [0.032, 0.036], 7, [1.0, 0.88, 0.70]);
      var d = o[0].map(function (v, j) { return o[0][j] + (o[1][j] - v) * 0.27; });
      gear.beam(o[0], d, 0.19, 0.035, [1.0, 0.90, 0.74]);
    });
    /* Anchor half sunk in the sand near the bow. */
    metal.matrix.copy(place(6.7, -2.5, 0.10, 0.5, 0.7, 1.15));
    var rust = [0.52, 0.31, 0.20], arc = [];
    metal.pole([[0, 0, 0], [0, 1.15, 0]], [0.045, 0.035], 7, rust);
    metal.pole([[0, 1.02, -0.36], [0, 1.02, 0.36]], 0.028, 6, rust);
    for (i = 0; i <= 10; i++) { var an = -1.15 + i * 0.23; arc.push([Math.sin(an) * 0.46, 0.44 - Math.cos(an) * 0.46, 0]); }
    metal.pole(arc, 0.042, 6, rust);
    arc = [];
    for (i = 0; i <= 12; i++) { var ag = i / 12 * Math.PI * 2; arc.push([Math.sin(ag) * 0.09, 1.24 + Math.cos(ag) * 0.09, 0]); }
    metal.pole(arc, 0.017, 5, rust);
    metal.matrix.identity();

    root.add(gear.mesh(mats.wood), metal.mesh(mats.iron), rope.mesh(mats.wood));
    root.userData.colliders = footprint(toRoot, ground, stump, onMast);
    /** Height of the sand inside the hull, or -Infinity outside of it. */
    root.userData.floorAt = function (x, z) {
      var t = x / LENGTH + 0.5, sin = Math.sin(-0.27), cos = Math.cos(-0.27), lz = z, level = 0.6;
      if (t < 0.03 || t > 0.87) return -Infinity;
      for (var n = 0; n < 6; n++) {
        lz = (z - 0.25 - level * sin) / cos;
        level = 0.62 - lz * 0.27 - 0.25 * smooth(0.62, 0.9, t) - 0.3 * smooth(0.2, 0, t);
      }
      return Math.abs(lz) > widthAt(t, level) ? -Infinity : level * cos - lz * sin - 0.50;
    };
    return root;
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
  /** Shared normals for a triangle soup, for soft surfaces such as sand. */
  function smoothed(THREE, geo) {
    var p = geo.attributes.position, n = geo.attributes.normal, sums = {}, i, key;
    function id(j) { return p.getX(j).toFixed(3) + "," + p.getZ(j).toFixed(3); }
    for (i = 0; i < p.count; i++) {
      key = sums[id(i)] = sums[id(i)] || new THREE.Vector3();
      key.x += n.getX(i); key.y += n.getY(i); key.z += n.getZ(i);
    }
    for (i = 0; i < p.count; i++) { key = sums[id(i)].clone().normalize(); n.setXYZ(i, key.x, key.y, key.z); }
    return geo;
  }

  InselAdventure.WreckModel = { create: create, Builder: Builder, materials: materials, buildBarrel: buildBarrel };
})(typeof window !== "undefined" ? window : globalThis);
