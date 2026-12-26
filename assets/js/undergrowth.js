/**
 * Insel Adventure - flowers and undergrowth.
 *
 * Small plants as real geometry with vertex colors: every blossom, leaf and
 * frond is modelled, nothing is a flat picture. Sizes are meters; plants
 * stand on y = 0.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MathUtils = InselAdventure.MathUtils, mix = MathUtils.lerp;
  var tools = InselAdventure.NatureModels.textureTools;

  function add(p, d, s) { return [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function unit(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }

  /** leafUv: the plant lies on the sheet of photographs, plain parts on its even patch. */
  function Plant(THREE, seed, leafUv) {
    this.THREE = THREE; this.r = tools.randomSource(seed);
    this.leafUv = leafUv; this.uv = []; this.cards = 0; this.foliage = null;
    this.gain = leafUv ? 3 : 1;   // the photographs are 0.6 bright
    if (leafUv) { var even = leafUv("plain", 0); this.plain = [(even[0] + even[1]) / 2, (even[2] + even[3]) / 2]; }
    this.pos = []; this.col = []; this.tmp = new THREE.Color();
  }
  Plant.prototype.hsl = function (h, s, l) {
    var gain = this.gain;
    return this.tmp.setHSL(h / 360, s / 100, l / 100, this.THREE.SRGBColorSpace).toArray().map(function (v) { return v * gain; });
  };
  Plant.prototype.tri = function (a, b, c, ca, cb, cc) {
    this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.col.push.apply(this.col, ca); this.col.push.apply(this.col, cb || ca); this.col.push.apply(this.col, cc || ca);
    if (this.leafUv) this.uv.push(this.plain[0], this.plain[1], this.plain[0], this.plain[1], this.plain[0], this.plain[1]);
  };
  /** Triangle on the sheet of photographs; ua, ub, uc: places on it. */
  Plant.prototype.photoTri = function (a, b, c, ua, ub, uc, ca, cb, cc) {
    this.tri(a, b, c, ca, cb, cc);
    this.uv.splice(-6, 6, ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  };
  /** Photographed leaf as a folded card; the kind of leaf is this.foliage. */
  Plant.prototype.card = function (base, dir, side, len, lift, c0, c1) {
    var kind = this.foliage, at = this.leafUv(kind, this.cards++), up = unit(cross(side, dir)), half = len * CARD_WIDTH[kind] / 2, rows = [], self = this;
    [0, 0.5, 1].forEach(function (t) {
      var p = add(add(base, dir, len * t), up, lift * t * t * 2 + (t === 0.5 ? len * 0.05 : 0)), v = mix(at[2], at[3], t), c = c0.map(function (x, i) { return mix(x, c1[i], t); });
      rows.push([[add(p, side, -half), [at[0], v], c], [add(p, side, half), [at[1], v], c]]);
    });
    [0, 1].forEach(function (k) {
      var a = rows[k][0], b = rows[k][1], c = rows[k + 1][1], d = rows[k + 1][0];
      self.photoTri(a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]);
      self.photoTri(a[0], c[0], d[0], a[1], c[1], d[1], a[2], c[2], d[2]);
    });
  };
  /** Photographed blossom as a shallow bowl; false without photographs. */
  Plant.prototype.blossom = function (kind, at, axis, radius, cup) {
    if (!this.leafUv) return false;
    var f = frame(axis), box = this.leafUv(kind, 0), turn = this.r() * 6.2832, tone = 0.86 + this.r() * 0.24, rim = [], sides = 8, r = radius * (0.88 + this.r() * 0.24);
    var mid = [(box[0] + box[1]) / 2, (box[2] + box[3]) / 2], wide = (box[1] - box[0]) / 2, high = (box[2] - box[3]) / 2, light = [tone, tone, tone], dim = [tone * 0.8, tone * 0.8, tone * 0.8];
    for (var i = 0; i <= sides; i++) {
      var a = i / sides * 6.2832, c = Math.cos(a), s = Math.sin(a), p = add(add(at, f[0], Math.cos(a + turn) * r), f[1], Math.sin(a + turn) * r);
      rim.push([add(p, axis, cup * r * (0.8 + 0.4 * this.r())), [mid[0] + c * wide, mid[1] + s * high]]);
    }
    rim[sides][0] = rim[0][0];
    for (i = 0; i < sides; i++) this.photoTri(at, rim[i][0], rim[i + 1][0], mid, rim[i][1], rim[i + 1][1], dim, light, light);
    return true;
  };
  /** Pointed leaf or petal: widest in the middle, folded along its axis. */
  Plant.prototype.leaf = function (base, dir, side, len, width, lift, c0, c1) {
    if (this.foliage && this.leafUv) { this.card(base, dir, side, len, lift, c0, c1); return; }
    var up = unit(cross(side, dir)), mid = add(add(base, dir, len * 0.55), up, lift * 0.6), tip = add(add(base, dir, len), up, lift);
    var l = add(mid, side, -width / 2), r = add(mid, side, width / 2), cm = c0.map(function (v, i) { return mix(v, c1[i], 0.6); });
    this.tri(base, l, tip, c0, cm, c1);
    this.tri(base, tip, r, c0, c1, cm);
  };
  /** Broad rounded leaf with a point, folded and drooping along its axis. */
  Plant.prototype.blade = function (base, dir, side, len, width, droop, c0, c1) {
    var up = unit(cross(side, dir)), rows = [[0, 0.02], [0.22, 0.42], [0.5, 0.5], [0.78, 0.32], [1, 0]], last = null;
    rows.forEach(function (row, k) {
      var at = add(add(base, dir, len * row[0]), up, -droop * row[0] * row[0]), tone = c0.map(function (v, i) { return mix(v, c1[i], row[0]); });
      var rib = tone.map(function (v) { return v * 1.22; });
      var now = { at: at, l: add(add(at, side, -width * row[1]), up, width * row[1] * 0.35), r: add(add(at, side, width * row[1]), up, width * row[1] * 0.35), tone: tone, rib: rib };
      if (last) {
        this.tri(last.at, last.l, now.at, last.rib, last.tone, now.rib);
        this.tri(last.at, now.at, last.r, last.rib, now.rib, last.tone);
        if (k < rows.length - 1) {
          this.tri(last.l, now.l, now.at, last.tone, now.tone, now.rib);
          this.tri(last.r, now.at, now.r, last.tone, now.rib, now.tone);
        }
      }
      last = now;
    }, this);
  };
  /** Thin stem: two crossed ribbons. */
  Plant.prototype.stem = function (from, to, width, c0, c1) {
    for (var k = 0; k < 2; k++) {
      var s = k ? [0, 0, width / 2] : [width / 2, 0, 0], a = add(from, s, 1), b = add(from, s, -1), c = add(to, s, 0.6), d = add(to, s, -0.6);
      this.tri(a, b, c, c0, c0, c1); this.tri(b, d, c, c0, c1, c1);
    }
  };
  /** Round knob with a flat underside. */
  Plant.prototype.knob = function (at, axis, radius, height, sides, c0, c1) {
    var f = frame(axis), top = add(at, axis, height);
    for (var i = 0; i < sides; i++) {
      var p = [i, i + 1].map(function (k) {
        var a = k / sides * 6.2832;
        return add(add(at, f[0], Math.cos(a) * radius), f[1], Math.sin(a) * radius);
      });
      this.tri(p[0], p[1], top, c0, c0, c1);
    }
  };
  function frame(axis) {
    var u = unit(cross(axis, Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    return [u, cross(axis, u)];
  }
  /** Ring of petals around an axis; cup > 0 closes the blossom. */
  Plant.prototype.petals = function (at, axis, count, len, width, cup, turn, c0, c1) {
    var f = frame(axis);
    for (var i = 0; i < count; i++) {
      var a = turn + (i + (this.r() - 0.5) * 0.25) / count * 6.2832, c = Math.cos(a), s = Math.sin(a);
      var out = [0, 1, 2].map(function (k) { return f[0][k] * c + f[1][k] * s; });
      var dir = unit(add(out, axis, cup)), l = len * (0.88 + this.r() * 0.24);
      this.leaf(add(at, out, len * 0.08), dir, unit(cross(axis, out)), l, width, -len * 0.10, c0, c1);
    }
  };
  /** Stems in a loose clump; head(plant, tip, axis) draws each blossom. */
  Plant.prototype.clump = function (o, head) {
    var foliage = this.leafUv && o.foliage;
    for (var i = 0; i < o.stems; i++) {
      var a = i * 2.4 + this.r(), d = Math.sqrt((i + 0.4) / o.stems) * o.spread, h = o.height * (0.68 + this.r() * 0.38);
      var foot = [Math.cos(a) * d, 0, Math.sin(a) * d], bend = 0.10 + this.r() * 0.16;
      var tip = [foot[0] + Math.cos(a) * bend * h, h, foot[2] + Math.sin(a) * bend * h];
      var mid = [mix(foot[0], tip[0], 0.35), h * 0.55, mix(foot[2], tip[2], 0.35)];
      var c0 = this.hsl(92, 34, 18), c1 = this.hsl(88, 36, 32);
      this.stem(foot, mid, o.thick || 0.009, c0, c1);
      this.stem(mid, tip, (o.thick || 0.009) * 0.8, c1, c1);
      for (var k = 0; k < o.leaves; k++) {
        var la = this.r() * 6.2832, y = h * (0.06 + 0.5 * k / o.leaves), t = y / h;
        var at = [mix(foot[0], tip[0], t * 0.6), y, mix(foot[2], tip[2], t * 0.6)], dir = unit([Math.cos(la), 0.75, Math.sin(la)]);
        this.foliage = foliage;
        this.leaf(at, dir, [-Math.sin(la), 0, Math.cos(la)], o.leafLen * (0.7 + this.r() * 0.6) * (foliage ? 1.25 : 1), o.leafWidth, -0.03, c0, this.hsl(90 + this.r() * 14, 36, 30 + this.r() * 8));
        this.foliage = null;
      }
      head.call(this, tip, unit([Math.cos(a) * 0.45 + (this.r() - 0.5) * 0.5, 1, Math.sin(a) * 0.45 + (this.r() - 0.5) * 0.5]), i);
    }
  };
  Plant.prototype.build = function () {
    var THREE = this.THREE, g = new THREE.BufferGeometry(), up = new Float32Array(this.pos.length);
    for (var i = 1; i < up.length; i += 3) up[i] = 1;   // lit like the meadow around them
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(up, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    if (this.leafUv) g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    return g;
  };

  /**
   * One mushroom fruit body at `at`: tapered stem, domed or funnel cap
   * with a gill/pore underside. Sizes are metres (life-size, roughly
   * 5-20 cm tall). Options carry the variety's colours and shape.
   */
  Plant.prototype.mushroom = function (at, o) {
    var h = o.height, capR = o.capRadius, sides = 11;
    var stemTop = o.funnel ? h * 0.55 : h * 0.72;
    function ring(cx, cz, r, y, m) {
      var t = m / sides * 6.2832;
      return [cx + Math.cos(t) * r, y, cz + Math.sin(t) * r];
    }
    for (var k = 0; k < sides; k++) {
      /* Stem, thicker at the base for porcini-like varieties. */
      var baseR = o.stemRadius * (o.bulbous ? 1.65 : 1.15);
      this.tri(ring(at[0], at[2], baseR, 0, k), ring(at[0], at[2], baseR, 0, k + 1),
        ring(at[0], at[2], o.stemRadius, stemTop, k), o.stemDark, o.stemDark, o.stemLight);
      this.tri(ring(at[0], at[2], baseR, 0, k + 1), ring(at[0], at[2], o.stemRadius, stemTop, k + 1),
        ring(at[0], at[2], o.stemRadius, stemTop, k), o.stemDark, o.stemLight, o.stemLight);
      if (o.funnel) {
        /* Chanterelle: wavy funnel with blunt ridges running down. */
        var wob = 1 + 0.13 * Math.sin(k * 2.7 + at[0] * 40);
        this.tri(ring(at[0], at[2], o.stemRadius * 1.25, stemTop, k),
          ring(at[0], at[2], o.stemRadius * 1.25, stemTop, k + 1),
          ring(at[0], at[2], capR * wob, h, k), o.gill, o.gill, o.capLight);
        this.tri(ring(at[0], at[2], o.stemRadius * 1.25, stemTop, k + 1),
          ring(at[0], at[2], capR * wob, h, k + 1),
          ring(at[0], at[2], capR * wob, h, k), o.gill, o.capLight, o.capLight);
        this.tri(ring(at[0], at[2], capR * wob, h, k),
          ring(at[0], at[2], capR * wob, h, k + 1),
          [at[0], h * 0.86, at[2]], o.cap, o.cap, o.capDark);
      } else {
        /* Cap: rim, dome and crown; underside in gill/pore colour. */
        var rimY = stemTop + h * 0.05;
        var domeY = rimY + (h - rimY) * (o.flat ? 0.45 : 0.72);
        this.tri(ring(at[0], at[2], capR, rimY, k), ring(at[0], at[2], capR, rimY, k + 1),
          [at[0], stemTop, at[2]], o.gill, o.gill, o.gill);
        this.tri(ring(at[0], at[2], capR, rimY, k), ring(at[0], at[2], capR, rimY, k + 1),
          ring(at[0], at[2], capR * 0.72, domeY, k), o.capDark, o.capDark, o.cap);
        this.tri(ring(at[0], at[2], capR, rimY, k + 1), ring(at[0], at[2], capR * 0.72, domeY, k + 1),
          ring(at[0], at[2], capR * 0.72, domeY, k), o.capDark, o.cap, o.cap);
        this.tri(ring(at[0], at[2], capR * 0.72, domeY, k),
          ring(at[0], at[2], capR * 0.72, domeY, k + 1),
          [at[0], h, at[2]], o.cap, o.cap, o.capLight);
      }
    }
    if (o.ring) {
      /* Parasol stem ring (annulus). */
      for (var r2 = 0; r2 < sides; r2++) {
        this.tri(ring(at[0], at[2], o.stemRadius * 2.1, h * 0.52, r2),
          ring(at[0], at[2], o.stemRadius * 2.1, h * 0.52, r2 + 1),
          ring(at[0], at[2], o.stemRadius * 1.1, h * 0.60, r2),
          o.stemLight, o.stemLight, o.stemDark);
      }
    }
    if (o.spots) {
      /* Fly-agaric white warts on the red cap. */
      for (var sp = 0; sp < 9; sp++) {
        var sa = this.r() * 6.2832, sr = capR * (0.18 + this.r() * 0.62);
        var sx = at[0] + Math.cos(sa) * sr, sz = at[2] + Math.sin(sa) * sr;
        var sy = h - (sr / capR) * h * 0.20 + 0.002;
        var spotR = 0.006 + this.r() * 0.007;
        for (var q = 0; q < 5; q++) {
          var a0 = q / 5 * 6.2832, a1 = (q + 1) / 5 * 6.2832;
          this.tri([sx, sy + 0.004, sz],
            [sx + Math.cos(a0) * spotR, sy, sz + Math.sin(a0) * spotR],
            [sx + Math.cos(a1) * spotR, sy, sz + Math.sin(a1) * spotR],
            o.spots, o.spots, o.spots);
        }
      }
    }
    if (o.scales) {
      /* Parasol cap scales: darker flecks toward the centre. */
      for (var sc = 0; sc < 10; sc++) {
        var ca = this.r() * 6.2832, cr = capR * (0.12 + this.r() * 0.66);
        var cx2 = at[0] + Math.cos(ca) * cr, cz2 = at[2] + Math.sin(ca) * cr;
        var cy2 = h - (cr / capR) * h * 0.16 + 0.002;
        this.knob([cx2, cy2, cz2], [0, 1, 0], 0.008 + this.r() * 0.008, 0.005, 5, o.scales, o.scales);
      }
    }
  };
  /** A small cluster/ring of one mushroom variety. */
  Plant.prototype.mushroomCluster = function (make, count, spread) {
    for (var i = 0; i < count; i++) {
      var a = i * 2.4 + this.r() * 1.2;
      var d = i === 0 ? 0 : spread * (0.45 + this.r() * 0.75);
      var at = [Math.cos(a) * d, 0, Math.sin(a) * d];
      make.call(this, at, i === 0 ? 1 : 0.55 + this.r() * 0.5);
    }
  };

  var KINDS = {
    daisy: function (p) {
      p.clump({ stems: 6, spread: 0.17, height: 0.46, leaves: 3, leafLen: 0.13, leafWidth: 0.030, foliage: "lobed" }, function (tip, axis) {
        if (this.blossom("daisy", tip, axis, 0.050, 0.16)) return;
        this.petals(tip, axis, 13, 0.042, 0.014, 0.12, this.r(), this.hsl(50, 14, 74), this.hsl(48, 20, 92));
        this.knob(add(tip, axis, 0.002), axis, 0.015, 0.012, 6, this.hsl(38, 80, 38), this.hsl(46, 88, 54));
      });
    },
    poppy: function (p) {
      p.clump({ stems: 5, spread: 0.19, height: 0.62, leaves: 3, leafLen: 0.17, leafWidth: 0.035, thick: 0.008, foliage: "jagged" }, function (tip, axis, i) {
        if (i === 4) {   // a closed, nodding bud
          this.knob(tip, [0.4, -0.9, 0], 0.014, 0.04, 5, this.hsl(90, 26, 34), this.hsl(88, 24, 24));
          return;
        }
        if (this.blossom("poppy", tip, axis, 0.066, 0.62)) { this.blossom("poppy", add(tip, axis, 0.005), axis, 0.056, 0.95); this.knob(add(tip, axis, 0.006), axis, 0.011, 0.018, 6, this.hsl(280, 14, 10), this.hsl(88, 20, 30)); return; }
        var dark = this.hsl(4, 74, 20), red = this.hsl(6 + this.r() * 6, 76, 44);
        this.petals(tip, axis, 4, 0.062, 0.074, 0.55, i, dark, red);
        this.petals(add(tip, axis, 0.004), axis, 4, 0.052, 0.062, 0.85, i + 0.8, dark, this.hsl(10, 78, 48));
        this.knob(add(tip, axis, 0.006), axis, 0.011, 0.018, 6, this.hsl(280, 14, 10), this.hsl(88, 20, 30));
      });
    },
    cornflower: function (p) {
      p.clump({ stems: 6, spread: 0.17, height: 0.60, leaves: 4, leafLen: 0.15, leafWidth: 0.014, foliage: "willow" }, function (tip, axis) {
        this.knob(add(tip, axis, -0.022), axis, 0.012, 0.03, 5, this.hsl(80, 24, 22), this.hsl(84, 24, 30));
        if (this.blossom("cornflower", tip, axis, 0.044, 0.45)) { this.blossom("cornflower", tip, axis, 0.027, 1.2); return; }
        this.petals(tip, axis, 9, 0.040, 0.019, 0.45, this.r(), this.hsl(226, 48, 34), this.hsl(222 + this.r() * 8, 58, 56));
        this.petals(tip, axis, 6, 0.021, 0.009, 1.4, this.r(), this.hsl(264, 38, 24), this.hsl(274, 42, 44));
      });
    },
    buttercup: function (p) {
      p.clump({ stems: 8, spread: 0.18, height: 0.44, leaves: 3, leafLen: 0.10, leafWidth: 0.040, foliage: "lobed" }, function (tip, axis, i) {
        if (this.blossom(i % 4 === 3 ? "celandine" : "buttercup", tip, axis, 0.030, i % 4 === 3 ? 0.2 : 0.6)) return;
        this.petals(tip, axis, 5, 0.026, 0.026, 0.65, this.r(), this.hsl(44, 82, 38), this.hsl(50, 90, 54));
        this.knob(tip, axis, 0.008, 0.010, 5, this.hsl(52, 60, 34), this.hsl(48, 80, 48));
      });
    },
    /** Dandelion: a rosette of jagged leaves flat on the ground. */
    dandelion: function (p) {
      for (var i = 0; i < 9; i++) {
        var a = i * 2.4 + p.r() * 0.5, out = [Math.cos(a), 0.28 + p.r() * 0.25, Math.sin(a)], len = 0.15 + p.r() * 0.08;
        p.foliage = "jagged"; p.leaf([out[0] * 0.01, 0.01, out[2] * 0.01], unit(out), [-Math.sin(a), 0, Math.cos(a)], len, 0.04, -0.03, p.hsl(96, 36, 20), p.hsl(92, 40, 31)); p.foliage = null;
      }
      p.clump({ stems: 4, spread: 0.07, height: 0.24, leaves: 0, thick: 0.007 }, function (tip, axis) {
        if (this.blossom("dandelion", tip, axis, 0.027, 0.35)) { this.blossom("dandelion", add(tip, axis, 0.003), axis, 0.020, 0.7); return; }
        this.petals(tip, axis, 14, 0.026, 0.008, 0.35, this.r(), this.hsl(44, 90, 42), this.hsl(48, 94, 54));
      });
    },
    lavender: function (p) {
      p.clump({ stems: 9, spread: 0.17, height: 0.44, leaves: 3, leafLen: 0.16, leafWidth: 0.010, thick: 0.006, foliage: "willow" }, function (tip, axis) {
        for (var w = 0; w < 6; w++) {
          var at = add(tip, axis, w * 0.022 + (w ? 0.006 : -0.02)), size = 0.018 * (1 - w * 0.10);
          if (this.leafUv) { this.blossom("violet", at, unit(add(axis, [Math.cos(w * 2.4), 0, Math.sin(w * 2.4)], 0.5)), size * 1.15, 0.5); this.blossom("violet", at, unit(add(axis, [Math.cos(w * 2.4 + 3.1), -0.2, Math.sin(w * 2.4 + 3.1)], 1.1)), size, 0.4); continue; }
          this.petals(at, axis, 4, size, size * 0.75, 0.8, w * 0.8, this.hsl(262, 26, 30), this.hsl(258 + this.r() * 16, 34, 48 + w * 1.5));
        }
      });
    },
    clover: function (p) {
      var i, k, a;
      for (i = 0; i < 13; i++) {
        a = i * 2.4; var d = Math.sqrt(i / 13) * 0.24, at = [Math.cos(a) * d, 0.10 + p.r() * 0.11, Math.sin(a) * d];
        var dark = p.hsl(104, 30, 18), light = p.hsl(100 + p.r() * 12, 34, 30 + p.r() * 9);
        p.stem([at[0] * 0.8, 0, at[2] * 0.8], at, 0.004, dark, light);
        if (p.leafUv) { p.foliage = "trefoil"; p.leaf([at[0] - Math.cos(a) * 0.042, at[1], at[2] - Math.sin(a) * 0.042], unit([Math.cos(a), 0.12, Math.sin(a)]), [-Math.sin(a), 0, Math.cos(a)], 0.084, 0, 0, light, light); p.foliage = null; continue; }
        for (k = 0; k < 3; k++) {
          var b = a + k * 2.0944, dir = [Math.cos(b), 0.22, Math.sin(b)];
          p.leaf(at, unit(dir), [-Math.sin(b), 0, Math.cos(b)], 0.036, 0.034, -0.006, dark, light);
        }
      }
      p.clump({ stems: 5, spread: 0.2, height: 0.27, leaves: 0, thick: 0.006 }, function (tip, axis) {
        if (this.blossom("clover", tip, axis, 0.021, 0.5)) { this.blossom("clover", add(tip, axis, 0.006), axis, 0.018, 1.3); this.blossom("clover", tip, axis, 0.021, -0.2); return; }
        for (var ring = 0; ring < 3; ring++) {
          this.petals(add(tip, axis, ring * 0.008), axis, 7 - ring, 0.021 - ring * 0.003, 0.009, 0.3 + ring * 0.9, ring,
            this.hsl(330, 26, 52), this.hsl(328, 40, 68));
        }
      });
    },
    fern: function (p) {
      for (var i = 0; i < 8; i++) {
        var a = i * 0.7854 + (p.r() - 0.5) * 0.5, L = 0.62 + p.r() * 0.26, out = [Math.cos(a), 0, Math.sin(a)], side = [-out[2], 0, out[0]];
        var rise = 0.62 + p.r() * 0.3, tone = p.r() * 6, last = null;
        for (var k = 0; k <= 12; k++) {
          var s = k / 12, at = [out[0] * L * s * (0.55 + 0.45 * s), rise * Math.sin(s * 2.15) * 0.62 * L / 0.8, out[2] * L * s * (0.55 + 0.45 * s)];
          var c0 = p.hsl(94, 40, 25 + s * 9), c1 = p.hsl(88 + tone, 46, 40 + s * 13);
          if (last) {
            p.tri(add(last, side, 0.005), add(last, side, -0.005), at, c0, c0, c1);
            var fwd = unit([at[0] - last[0], at[1] - last[1], at[2] - last[2]]);
            var len = 0.19 * Math.pow(1 - s, 0.75) * Math.min(1, s * 4.5) + 0.012;
            for (var e = -1; e <= 1; e += 2) {
              var dir = unit(add(add([0, 0, 0], side, e), add(fwd, [0, -0.4, 0], 0.5), 0.55));
              p.leaf(at, dir, fwd, len, 0.052, -0.02, c0, c1);
            }
          }
          last = at;
        }
      }
    },
    /** Eelgrass: a tuft of long, limp ribbons. */
    seagrass: function (p) {
      for (var i = 0; i < 16; i++) {
        var a = i * 2.4 + p.r(), d = Math.sqrt(i / 16) * 0.26, h = 0.55 + p.r() * 0.45, lean = 0.18 + p.r() * 0.42, side = [-Math.sin(a) * 0.013, 0, Math.cos(a) * 0.013], last = null;
        for (var k = 0; k <= 3; k++) {
          var t = k / 3, at = [Math.cos(a) * (d + lean * t * t), h * t, Math.sin(a) * (d + lean * t * t)], w = k === 3 ? 0.2 : 1, c = p.hsl(96 - 22 * t, 34, 15 + 17 * t);
          var now = [add(at, side, w), add(at, side, -w), c];
          if (last) { p.tri(last[0], last[1], now[0], last[2], last[2], now[2]); p.tri(last[1], now[1], now[0], last[2], now[2], now[2]); }
          last = now;
        }
      }
    },
    /** Kelp: ruffled blades along swaying stalks. */
    kelp: function (p) {
      for (var i = 0; i < 4; i++) {
        var a = i * 1.7 + p.r(), foot = [Math.cos(a) * 0.09, 0, Math.sin(a) * 0.09], high = 0.75 + p.r() * 0.28, last = foot, bend = 0.12 + p.r() * 0.16;
        for (var k = 1; k <= 6; k++) {
          var t = k / 6, at = [foot[0] + Math.cos(a) * bend * t * t, high * t, foot[2] + Math.sin(a) * bend * t * t];
          p.stem(last, at, 0.012, p.hsl(46, 48, 16), p.hsl(48, 48, 22));
          for (var e = 0; e < 2; e++) {
            var turn = k * 2.1 + e * 3.1 + i, out = [Math.cos(turn), 0.75, Math.sin(turn)], across = [-Math.sin(turn), 0, Math.cos(turn)];
            p.blade(at, unit(out), across, 0.24 + 0.06 * (1 - t), 0.055, 0.07, p.hsl(50, 46, 17), p.hsl(62, 44, 28));
          }
          last = at;
        }
      }
    },
    /** Pondweed: soft stalks with small leaves, for lakes and river pools. */
    pondweed: function (p) {
      for (var i = 0; i < 6; i++) {
        var a = i * 2.4 + p.r(), d = 0.05 + p.r() * 0.16, last = [Math.cos(a) * d, 0, Math.sin(a) * d], high = 0.55 + p.r() * 0.45;
        for (var k = 1; k <= 6; k++) {
          var t = k / 6, at = [Math.cos(a) * (d + 0.16 * t * t), high * t, Math.sin(a) * (d + 0.16 * t * t)];
          p.stem(last, at, 0.008, p.hsl(74, 30, 18), p.hsl(80, 32, 24));
          for (var e = 0; e < 3; e++) {
            var turn = k * 0.9 + e * 2.094, out = unit([Math.cos(turn), 0.35, Math.sin(turn)]);
            p.leaf(at, out, [-Math.sin(turn), 0, Math.cos(turn)], 0.12, 0.034, -0.02, p.hsl(92, 34, 17), p.hsl(82, 38, 30));
          }
          last = at;
        }
      }
    },
    /** Big soft leaves arching out of one root. */
    broadleaf: function (p) {
      for (var i = 0; i < 11; i++) {
        var a = i * 2.4 + p.r() * 0.5, up = 0.35 + 0.6 * (1 - i / 11) + p.r() * 0.15, out = [Math.cos(a), 0, Math.sin(a)], side = [-out[2], 0, out[0]];
        var L = 0.34 + p.r() * 0.20, tone = p.r() * 10, foot = add([0, 0, 0], out, 0.03), knee = [out[0] * L * 0.45, L * up, out[2] * L * 0.45];
        p.stem(foot, knee, 0.012, p.hsl(80, 30, 22), p.hsl(84, 34, 30));
        p.blade(knee, unit([out[0], 0.30 * up + 0.10, out[2]]), side, L * 1.1, L * 0.62, L * 0.55, p.hsl(100 - tone, 36, 19), p.hsl(90 - tone, 40, 31));
      }
    },
    /** Young tree: a thin stem with leaves in loose whorls. */
    sapling: function (p) {
      var last = [0, 0, 0], drift = p.r() * 6.3;
      for (var k = 1; k <= 6; k++) {
        var at = [Math.cos(drift) * 0.02 * k * k * 0.5, k * 0.235, Math.sin(drift) * 0.02 * k * k * 0.5];
        p.stem(last, at, 0.022 * (1 - k * 0.11), p.hsl(34, 24, 20), p.hsl(48, 26, 26));
        for (var i = 0; k > 1 && i < 6; i++) {
          var a = i * 1.047 + k * 0.6 + p.r() * 0.6, reach = (0.36 - k * 0.03) * (0.7 + p.r() * 0.5), out = unit([Math.cos(a), 0.45, Math.sin(a)]), side = [-Math.sin(a), 0, Math.cos(a)];
          var tip = add(at, out, reach);
          p.stem(at, tip, 0.008, p.hsl(40, 24, 22), p.hsl(80, 30, 26));
          for (var e = -1; e <= 1; e++) p.leaf(add(at, out, reach * (e ? 0.62 : 1)), unit(add(add([0, -0.25, 0], out, 1), side, e * 0.9)), unit(add(add([0, 0, 0], side, 1), out, -e * 0.9)), 0.17, 0.085, -0.02, p.hsl(100 - k * 2, 36, 22), p.hsl(88, 42, 34 + k));
        }
        last = at;
      }
    },
    /** Dry seed-bearing grass above the lawn. */
    straw: function (p) {
      for (var i = 0; i < 12; i++) {
        var a = i * 2.4 + p.r(), d = Math.sqrt(i / 12) * 0.22, h = 0.72 + p.r() * 0.34, b = 0.16 + p.r() * 0.2;
        var foot = [Math.cos(a) * d, 0, Math.sin(a) * d], mid = [foot[0] + Math.cos(a) * b * 0.25, h * 0.62, foot[2] + Math.sin(a) * b * 0.25];
        var tip = [foot[0] + Math.cos(a) * b, h, foot[2] + Math.sin(a) * b], c0 = p.hsl(70, 28, 24), c1 = p.hsl(50, 36, 46);
        p.stem(foot, mid, 0.007, c0, c1); p.stem(mid, tip, 0.005, c1, c1);
        var dir = unit([tip[0] - mid[0], tip[1] - mid[1], tip[2] - mid[2]]), f = frame(dir);
        for (var k = 0; k < 8; k++) {
          var turn = k * 2.4, away = add(add([0, 0, 0], f[0], Math.cos(turn)), f[1], Math.sin(turn));
          p.leaf(add(tip, dir, -0.10 + k * 0.016), unit(add(dir, away, 0.45)), unit(cross(dir, away)), 0.034, 0.011, 0, p.hsl(44, 38, 36), p.hsl(46, 46, 56));
        }
      }
    },
    /* Plants of wet ground, see soft-ground.js. Rush: a dense tuft of round
       dark stems, each with a small brown flower head to one side. */
    rush: function (p) {
      for (var i = 0; i < 20; i++) {
        var a = i * 2.4 + p.r(), d = Math.sqrt(i / 20) * 0.13, h = 0.55 + p.r() * 0.38, b = 0.05 + p.r() * p.r() * 0.34, c = Math.cos(a), s = Math.sin(a);
        var foot = [c * d, 0, s * d], mid = [c * (d + b * 0.3), h * 0.55, s * (d + b * 0.3)], tip = [c * (d + b), h, s * (d + b)];
        var c0 = p.hsl(96, 32, 13), c1 = p.hsl(92 - p.r() * 14, 34, 25 + p.r() * 7);
        p.stem(foot, mid, 0.011, c0, c1); p.stem(mid, tip, 0.008, c1, p.hsl(62, 32, 32));
        if (i % 3 === 0) {
          var at = add(mid, [tip[0] - mid[0], tip[1] - mid[1], tip[2] - mid[2]], 0.6);
          p.knob(at, unit([c, 0.5, s]), 0.017, 0.034, 5, p.hsl(26, 44, 18), p.hsl(30, 42, 32));
        }
      }
    },
    /** Marsh marigold: round glossy leaves and yolk-yellow cups. */
    marigold: function (p) {
      for (var i = 0; i < 12; i++) {
        var a = i * 2.4 + p.r() * 0.4, d = 0.07 + Math.sqrt(i / 12) * 0.20, out = [Math.cos(a), 0, Math.sin(a)], side = [-out[2], 0, out[0]];
        var at = [out[0] * d, 0.10 + p.r() * 0.09, out[2] * d], L = 0.10 + p.r() * 0.05;
        p.stem([out[0] * d * 0.3, 0, out[2] * d * 0.3], at, 0.008, p.hsl(84, 34, 20), p.hsl(92, 36, 28));
        if (p.leafUv) { p.foliage = "round"; p.leaf(add(at, out, -L * 0.35), unit([out[0], 0.12, out[2]]), side, L * 1.5, 0, -0.02, p.hsl(108, 42, 20), p.hsl(100, 44, 29)); p.foliage = null; continue; }
        p.blade(add(at, out, -L * 0.3), unit([out[0], 0.12, out[2]]), side, L * 1.3, L * 1.25, 0.02, p.hsl(112, 42, 17), p.hsl(100, 44, 29));
      }
      p.clump({ stems: 8, spread: 0.18, height: 0.33, leaves: 1, leafLen: 0.06, leafWidth: 0.05, foliage: "round" }, function (tip, axis) {
        if (this.blossom("buttercup", tip, axis, 0.040, 0.45)) return;
        this.petals(tip, axis, 5, 0.036, 0.036, 0.5, this.r(), this.hsl(44, 92, 42), this.hsl(48, 96, 54));
        this.knob(tip, axis, 0.012, 0.010, 6, this.hsl(62, 60, 36), this.hsl(46, 90, 48));
      });
    },
    /** Butterbur: huge round leaves on stout stalks. */
    butterbur: function (p) {
      for (var i = 0; i < 7; i++) {
        var a = i * 2.4 + p.r() * 0.5, d = 0.06 + 0.34 * Math.sqrt(i / 7), high = 0.62 - 0.38 * i / 7 + p.r() * 0.1, R = 0.20 + p.r() * 0.10;
        var at = [Math.cos(a) * d, high, Math.sin(a) * d], tone = p.r() * 8;
        p.stem([Math.cos(a) * d * 0.25, 0, Math.sin(a) * d * 0.25], at, 0.022, p.hsl(350, 18, 26), p.hsl(88, 28, 34));
        var tilt = 0.25 + p.r() * 0.25, rim = [], n = 11;
        for (var k = 0; k <= n; k++) {
          /* A notch where the stalk joins, a wavy rim everywhere else. */
          var b = a + Math.PI + k / n * 6.2832, r = R * (k === 0 || k === n ? 0.45 : 0.92 + 0.10 * Math.sin(k * 2.6 + i)), away = Math.cos(b - a) * r;
          rim.push([at[0] + Math.cos(b) * r, high + 0.05 - tilt * away + 0.02 * Math.sin(k * 2.6), at[2] + Math.sin(b) * r]);
        }
        var rib = p.hsl(82, 36, 40), leaf = p.hsl(100 - tone, 36, 23), edge = p.hsl(94 - tone, 38, 31);
        for (k = 0; k < n; k++) p.tri(at, rim[k + 1], rim[k], rib, k % 2 ? leaf : edge, k % 2 ? edge : leaf);
      }
    },
    /** Horsetail: jointed stems with whorls of fine drooping branches. */
    horsetail: function (p) {
      for (var i = 0; i < 6; i++) {
        var a = i * 2.4 + p.r(), d = Math.sqrt(i / 6) * 0.20, high = 0.5 + p.r() * 0.34, lean = 0.06 * p.r();
        var foot = [Math.cos(a) * d, 0, Math.sin(a) * d], tip = [foot[0] + Math.cos(a) * lean, high, foot[2] + Math.sin(a) * lean];
        p.stem(foot, tip, 0.012, p.hsl(70, 22, 28), p.hsl(98, 34, 36));
        for (var k = 1; k < 9; k++) {
          var t = k / 9, at = [mix(foot[0], tip[0], t), high * t, mix(foot[2], tip[2], t)], reach = 0.17 * Math.sin(0.35 + t * 2.5);
          for (var e = 0; e < 7; e++) {
            var b = e / 7 * 6.2832 + k * 0.5;
            p.leaf(at, unit([Math.cos(b), 0.42, Math.sin(b)]), [-Math.sin(b), 0, Math.cos(b)], reach, 0.016, -0.05, p.hsl(104, 36, 22), p.hsl(96, 42, 38));
          }
        }
      }
    },
    /** Cotton grass: thin stems with white tufts of wool. */
    cottongrass: function (p) {
      p.clump({ stems: 9, spread: 0.20, height: 0.56, leaves: 3, leafLen: 0.24, leafWidth: 0.008, thick: 0.006 }, function (tip, axis) {
        var hang = unit([axis[0] + 0.35, 0.55, axis[2] + 0.1]);
        this.knob(tip, hang, 0.030, 0.052, 6, this.hsl(44, 18, 78), this.hsl(48, 16, 94));
        this.knob(tip, [-hang[0], -hang[1], -hang[2]], 0.030, 0.030, 6, this.hsl(44, 18, 72), this.hsl(34, 26, 46));
      });
    },
    /** Heather: a low woody bush full of small pink bells. */
    heather: function (p) {
      for (var i = 0; i < 17; i++) {
        var a = i * 2.4 + p.r(), d = Math.sqrt(i / 17) * 0.24, h = 0.20 + p.r() * 0.16, c = Math.cos(a), s = Math.sin(a);
        var foot = [c * d * 0.4, 0, s * d * 0.4], tip = [c * d * 1.25, h * (1.15 - d), s * d * 1.25], dir = unit([tip[0] - foot[0], tip[1], tip[2] - foot[2]]);
        p.stem(foot, tip, 0.008, p.hsl(24, 26, 18), p.hsl(40, 26, 24));
        for (var k = 0; k < 7; k++) {
          var t = 0.3 + k * 0.11, at = [mix(foot[0], tip[0], t), mix(0, tip[1], t), mix(foot[2], tip[2], t)], b = k * 2.4 + i, side = [-Math.sin(b), 0, Math.cos(b)];
          var out = unit([Math.cos(b) + dir[0], 0.7, Math.sin(b) + dir[2]]), bloom = k > 2;
          p.leaf(at, out, side, 0.036, bloom ? 0.022 : 0.012, 0, bloom ? p.hsl(318, 30, 34) : p.hsl(88, 28, 20), bloom ? p.hsl(312 + p.r() * 14, 40, 56) : p.hsl(80, 30, 30));
        }
      }
    },
    /** Peat moss: one lumpy carpet of small cushions, green with rusty tips. */
    peatmoss: function (p) {
      for (var i = 0; i < 19; i++) {
        var a = i * 2.4 + p.r() * 0.7, d = Math.sqrt(i / 19) * 0.34, R = 0.085 + p.r() * 0.045, H = 0.11 * (1 - d * 1.9) + p.r() * 0.035, x = Math.cos(a) * d, z = Math.sin(a) * d;
        var rust = p.r() * 26, dark = p.hsl(74 - rust * 0.6, 36, 17), light = p.hsl(66 - rust, 42, 29 + p.r() * 6), n = 6;
        for (var k = 0; k < n; k++) {
          var at = [0, 1].map(function (e) {
            var b = (k + e) / n * 6.2832 + i, c = Math.cos(b) * R, s = Math.sin(b) * R;
            return [[x + c, -0.01, z + s], [x + c * 0.62, H * 0.8, z + s * 0.62]];
          });
          p.tri(at[0][0], at[0][1], at[1][0], dark, light, dark);
          p.tri(at[1][0], at[0][1], at[1][1], dark, light, light);
          p.tri(at[0][1], [x, H, z], at[1][1], light, light, light);
        }
      }
    },
    /* Mushroom varieties - dense forest only (placement in forage.js).
       Steinpilz: thick bulbous stem, brown cap, yellow pore underside. */
    porcini: function (p) {
      p.mushroomCluster(function (at, f) {
        this.mushroom(at, {
          height: 0.15 * f, capRadius: 0.075 * f, stemRadius: 0.030 * f, bulbous: true,
          cap: this.hsl(26, 52, 34), capDark: this.hsl(24, 55, 24), capLight: this.hsl(30, 48, 44),
          gill: this.hsl(46, 52, 58), stemDark: this.hsl(36, 30, 62), stemLight: this.hsl(38, 34, 76)
        });
      }, 4, 0.17);
    },
    /* Pfifferling: egg-yellow funnel with blunt ridges, in troops. */
    chanterelle: function (p) {
      p.mushroomCluster(function (at, f) {
        this.mushroom(at, {
          height: 0.10 * f, capRadius: 0.055 * f, stemRadius: 0.016 * f, funnel: true,
          cap: this.hsl(40, 82, 52), capDark: this.hsl(38, 80, 42), capLight: this.hsl(44, 86, 60),
          gill: this.hsl(42, 78, 48), stemDark: this.hsl(42, 70, 44), stemLight: this.hsl(44, 76, 56)
        });
      }, 7, 0.20);
    },
    /* Parasol: tall slender stem with ring, broad scaly cap. */
    parasol: function (p) {
      p.mushroomCluster(function (at, f) {
        this.mushroom(at, {
          height: 0.20 * f, capRadius: 0.095 * f, stemRadius: 0.011 * f, flat: true, ring: true,
          cap: this.hsl(34, 36, 62), capDark: this.hsl(30, 38, 48), capLight: this.hsl(36, 34, 72),
          gill: this.hsl(40, 30, 82), stemDark: this.hsl(32, 26, 58), stemLight: this.hsl(36, 28, 74),
          scales: this.hsl(26, 42, 36)
        });
      }, 3, 0.19);
    },
    /* Täubling: red cap, white brittle stem and gills. */
    russula: function (p) {
      p.mushroomCluster(function (at, f) {
        this.mushroom(at, {
          height: 0.11 * f, capRadius: 0.062 * f, stemRadius: 0.018 * f,
          cap: this.hsl(356, 62, 42), capDark: this.hsl(352, 60, 32), capLight: this.hsl(8, 64, 54),
          gill: this.hsl(44, 24, 86), stemDark: this.hsl(40, 16, 72), stemLight: this.hsl(44, 20, 88)
        });
      }, 5, 0.18);
    },
    /* Fliegenpilz: unmistakable red cap with white warts - poisonous. */
    flyAgaric: function (p) {
      p.mushroomCluster(function (at, f) {
        this.mushroom(at, {
          height: 0.16 * f, capRadius: 0.085 * f, stemRadius: 0.020 * f, ring: true,
          cap: this.hsl(4, 78, 46), capDark: this.hsl(2, 76, 36), capLight: this.hsl(10, 82, 56),
          gill: this.hsl(44, 26, 88), stemDark: this.hsl(40, 18, 74), stemLight: this.hsl(44, 22, 90),
          spots: this.hsl(44, 30, 92)
        });
      }, 4, 0.19);
    },
    /** Fallen twigs on the forest floor. */
    twigs: function (p) {
      function rod(from, to, r0, r1, c) {
        var dir = unit([to[0] - from[0], to[1] - from[1], to[2] - from[2]]), f = frame(dir), light = c.map(function (v) { return v * 1.5; });
        for (var k = 0; k < 4; k++) {
          var at = function (q, r, m) { var t = (k + m) / 4 * 6.2832; return add(add(q, f[0], Math.cos(t) * r), f[1], Math.sin(t) * r); };
          var tone = at(from, 1, 0.5)[1] > from[1] ? light : c;
          p.tri(at(from, r0, 0), at(from, r0, 1), at(to, r1, 0), tone); p.tri(at(from, r0, 1), at(to, r1, 1), at(to, r1, 0), tone);
        }
      }
      for (var i = 0; i < 3; i++) {
        var a = p.r() * 6.2832, x = (p.r() - 0.5) * 0.5, z = (p.r() - 0.5) * 0.5, l = 0.35 + p.r() * 0.45, bark = p.hsl(28, 24, 30 + p.r() * 12);
        var from = [x, 0.035, z], mid = [x + Math.cos(a) * l * 0.5, 0.06, z + Math.sin(a) * l * 0.5], to = [x + Math.cos(a + 0.2) * l, 0.045, z + Math.sin(a + 0.2) * l];
        rod(from, mid, 0.018, 0.014, bark); rod(mid, to, 0.014, 0.006, bark);
        rod(mid, [mid[0] + Math.cos(a + 0.9) * l * 0.35, 0.11, mid[2] + Math.sin(a + 0.9) * l * 0.35], 0.008, 0.003, bark);
      }
    }
  };

  /**
   * The same plants with photographed leaves. Their texture is the sheet of
   * PhotoScans, whose leaves are grey: the vertex colour gives them theirs.
   */
  function leafCards(THREE, kind, leafUv) {
    var r = tools.randomSource(kind.length * 977), tmp = new THREE.Color(), pos = [], uv = [], col = [], index = [];
    function hsl(h, s, l) { return tmp.setHSL(h / 360, s / 100, l / 100, THREE.SRGBColorSpace).toArray().map(function (v) { return v * 3; }); }
    /** Leaf along the points of a curve, folded a little along its rib. */
    function ribbon(points, side, width, fold, sprite, colours) {
      var start = pos.length / 3, last = points.length - 1;
      points.forEach(function (p, i) {
        var t = i / last, c = colours[0].map(function (v, k) { return mix(v, colours[1][k], t); });
        for (var q = -1; q <= 1; q++) {
          pos.push(p[0] + side[0] * q * width / 2, p[1] - Math.abs(q) * fold, p[2] + side[2] * q * width / 2);
          uv.push(mix(sprite[0], sprite[1], (q + 1) / 2), mix(sprite[2], sprite[3], t));
          col.push(c[0], c[1], c[2]);
        }
        if (!i) return;
        var a = start + (i - 1) * 3, b = a + 3;
        index.push(a, a + 1, b + 1, a, b + 1, b, a + 1, a + 2, b + 2, a + 1, b + 2, b + 1);
      });
    }
    var i, k, s, points;
    if (kind === "fern") {
      for (i = 0; i < 13; i++) {
        var a = i * 2.4 + r() * 0.5, inner = i > 8, L = (inner ? 0.62 : 0.80) + r() * 0.24, out = [Math.cos(a), 0, Math.sin(a)];
        var rise = inner ? 0.80 : 0.52 + r() * 0.16, reach = inner ? 0.42 : 0.92;
        points = [];
        for (k = 0; k <= 5; k++) {
          s = k / 5;
          points.push([out[0] * L * reach * (s * 0.55 + s * s * 0.45), L * rise * Math.sin(s * (inner ? 1.75 : 2.3)), out[2] * L * reach * (s * 0.55 + s * s * 0.45)]);
        }
        ribbon(points, [-out[2], 0, out[0]], L * 0.27, 0.014, leafUv("fern", i), [hsl(88 + r() * 10, 36, 17), hsl(80 + r() * 12, 40, 30 + r() * 5)]);
      }
    } else if (kind === "broadleaf") {
      for (i = 0; i < 12; i++) {
        var b = i * 2.4 + r() * 0.5, up = 0.35 + 0.65 * (1 - i / 12) + r() * 0.15, dir = [Math.cos(b), 0, Math.sin(b)], len = 0.42 + r() * 0.24;
        points = [];
        for (k = 0; k <= 4; k++) {
          s = k / 4;
          points.push([dir[0] * len * (0.05 + s * 0.95), len * up * Math.sin(s * 2.1) * 0.95, dir[2] * len * (0.05 + s * 0.95)]);
        }
        ribbon(points, [-dir[2], 0, dir[0]], len * 0.40, -0.022, leafUv("dock", i), [hsl(88, 32, 16), hsl(78 + r() * 14, 34, 27 + r() * 5)]);
      }
    } else {
      /* Young beech or birch: a stem, made of the stalk of a leaf, and twigs of leaves. */
      var drift = r() * 6.3, sprite = leafUv("broad", 0), rib = [mix(sprite[0], sprite[1], 0.46), mix(sprite[0], sprite[1], 0.54), mix(sprite[2], sprite[3], 0.3), mix(sprite[2], sprite[3], 0.4)];
      var stem = function (h) { return [Math.cos(drift) * 0.16 * h * h, h, Math.sin(drift) * 0.16 * h * h]; };
      [[1, 0, 0], [0, 0, 1]].forEach(function (side) { ribbon([stem(0), stem(0.7), stem(1.4)], side, 0.018, 0, rib, [hsl(32, 22, 18), hsl(40, 24, 24)]); });
      for (k = 0; k < 13; k++) {
        var h = 0.32 + k * 0.085, c = k * 2.4 + r() * 0.6, long = (0.46 - k * 0.022) * (0.75 + r() * 0.4), from = stem(h);
        var away = [Math.cos(c), 0, Math.sin(c)], across = [-away[2], 0, away[0]];
        var along = function (t) { return [from[0] + away[0] * long * t, from[1] + long * (0.55 * t - 0.3 * t * t), from[2] + away[2] * long * t]; };
        ribbon([along(0), along(1)], across, 0.008, 0, rib, [hsl(34, 22, 20), hsl(50, 24, 24)]);
        for (var n = 0; n < 6; n++) {
          var at = along(n === 5 ? 1 : 0.35 + n * 0.14), turn = n === 5 ? 0 : (n % 2 ? 1 : -1) * (0.75 + r() * 0.4), cs = Math.cos(turn), sn = Math.sin(turn), size = 0.12 + r() * 0.06;
          var d = [away[0] * cs + across[0] * sn, 0, away[2] * cs + across[2] * sn];
          ribbon([at, [at[0] + d[0] * size * 0.55, at[1] + 0.01, at[2] + d[2] * size * 0.55], [at[0] + d[0] * size, at[1] - size * 0.35, at[2] + d[2] * size]],
            [-d[2], 0, d[0]], size * 0.62, 0.008, leafUv("birch", n + k), [hsl(84, 34, 22 + h * 5), hsl(78 + r() * 10, 38, 28 + h * 6)]);
        }
      }
    }
    var g = new THREE.BufferGeometry(), normal = new Float32Array(pos.length);
    for (i = 1; i < normal.length; i += 3) normal[i] = 1;
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(index);
    return g;
  }

  /** Width of a photographed leaf as a share of its length. */
  var CARD_WIDTH = { jagged: 0.5, lobed: 0.5, willow: 0.17, trefoil: 1, round: 1 };
  /** Kinds with photographed leaves, blossoms or at least stems lit like them. */
  var PHOTOGRAPHED = ["daisy", "poppy", "cornflower", "buttercup", "lavender", "clover", "dandelion", "marigold"];
  /** leafUv (PhotoScans): use photographed leaves where the kind has some; the geometry then has uv. */
  function geometry(THREE, kind, leafUv) {
    if (leafUv && (kind === "fern" || kind === "broadleaf" || kind === "sapling")) return leafCards(THREE, kind, leafUv);
    var seed = 6100, k;
    for (k = 0; k < kind.length; k++) seed = seed * 31 + kind.charCodeAt(k) | 0;
    var plant = new Plant(THREE, seed, PHOTOGRAPHED.indexOf(kind) >= 0 ? leafUv : null);
    KINDS[kind](plant);
    return plant.build();
  }
  InselAdventure.Undergrowth = { geometry: geometry };
})(typeof window !== "undefined" ? window : globalThis);
