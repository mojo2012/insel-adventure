/**
 * Insel Adventure - dug pits.
 *
 * A pit is a real hollow: the terrain shader leaves out the ground inside it
 * (see GroundCover.surface) and this model fills the gap with an earth bowl,
 * a crumbly rim, the heap of dug-out soil, clods and torn roots. A planted
 * pit is filled in again and shows a low mound of loose earth; a pit the
 * player filled in without planting leaves a flat brown patch of loose
 * earth with clods, so the spot stays visible for good.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MeshTools = InselAdventure.MeshTools, MathUtils = InselAdventure.MathUtils, clamp01 = MathUtils.clamp01, mix = MathUtils.lerp, smooth = MathUtils.smooth;
  var tools = InselAdventure.NatureModels.textureTools;
  var RADIUS = 0.78, DEPTH = 0.62;

  var shared = null;
  function materials(THREE) {
    if (shared) return shared;
    var soil = tools.paintSurface(THREE, 256, 256, function (u, v, texel) {
      /* Lumps with dark gaps between them, fine crumbs on top. */
      var lumps = Math.abs(tools.tileFbm(u, v, 14, 14, 2, 811) - 0.5) * 2, fine = tools.tileFbm(u, v, 44, 44, 3, 841);
      var broad = tools.tileFbm(u, v, 3, 3, 3, 821), crumbs = clamp01(0.30 + Math.sqrt(lumps) * 0.45 + (fine - 0.5) * 0.9);
      var stone = smooth(0.74, 0.86, tools.tileFbm(u, v, 21, 21, 1, 831)) * 0.6;
      var tone = 0.42 + crumbs * 0.80 + (broad - 0.5) * 0.35;
      texel[0] = mix(tone * 0.78, 0.80, stone * 0.7);
      texel[1] = mix(tone * 0.76, 0.78, stone * 0.7);
      texel[2] = mix(tone * 0.74, 0.74, stone * 0.7);
      texel[3] = crumbs + stone * 0.4;
      /* With the vertex alpha this frays the outer edge into crumbs. */
      texel[4] = 0.55 + (crumbs - 0.5) * 0.9;
    });
    shared = {
      soil: new THREE.MeshLambertMaterial({
        map: soil.map, bumpMap: soil.bump,
        bumpScale: 3, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide
      }),
      leaf: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
    };
    return shared;
  }

  /** Shape of one pit: height above the ground by offset from its middle.
      depthScale > 1 is a pit deepened while digging for water. */
  function shapeOf(seed, depthScale) {
    var depth = DEPTH * (depthScale || 1);
    var r = tools.randomSource(seed), p1 = r() * 6.283, p2 = r() * 6.283, heapAngle = r() * 6.283;
    var hx = Math.cos(heapAngle) * 1.62, hz = Math.sin(heapAngle) * 1.62;
    function edge(a) { return RADIUS * (1 + 0.07 * Math.sin(a * 3 + p1) + 0.05 * Math.sin(a * 5 + p2)); }
    function patchEdge(a) {
      return RADIUS * 1.22 * (1 + 0.13 * Math.sin(a * 3 + p1) +
        0.09 * Math.sin(a * 5 + p2) + 0.05 * Math.sin(a * 8 + p1 * 2));
    }
    function rough(x, z) { return Math.sin(x * 9.1 + p1) * Math.sin(z * 8.3 + p2) + 0.6 * Math.sin(x * 17 - z * 13 + p2); }
    function heap(x, z) {
      /* Steep, slightly long pile along the edge of the pit. */
      var along = (x - hx) * -Math.sin(heapAngle) + (z - hz) * Math.cos(heapAngle), away = (x - hx) * Math.cos(heapAngle) + (z - hz) * Math.sin(heapAngle);
      along += 0.10 * Math.sin(away * 5 + p1); away += 0.07 * Math.sin(along * 6 + p2);
      var d = Math.hypot(along / 1.15, away / 0.78);
      if (d >= 1) return 0;
      /* Shovel by shovel: two rounded tops and a slope of loose soil. */
      var top = 0.40 * smooth(1, 0.12, d) * (0.86 + 0.14 * Math.cos(along * 5 + p1));
      return top + 0.022 * (rough(x * 1.6, z * 1.6) + rough(z * 2.9, x * 2.9)) * smooth(1, 0.7, d);
    }
    return {
      p1: p1, p2: p2, edge: edge, rough: rough, heap: heap,
      open: function (x, z) {
        var d = Math.hypot(x, z) / edge(Math.atan2(z, x));
        var rim = 0.045 * smooth(0.92, 1.08, d) * smooth(1.6, 1.1, d);
        return -depth * (1 - smooth(0.52, 1.0, d)) + rim + Math.max(0, heap(x, z)) + 0.02 * rough(x, z) * smooth(1.7, 1.1, d);
      },
      /* Covered again after planting: a low mound of loose soil. */
      filled: function (x, z) {
        var d = Math.hypot(x, z) / edge(Math.atan2(z, x));
        return 0.17 * smooth(1.25, 0.2, d) + 0.018 * rough(x, z) * smooth(1.25, 0.8, d);
      },
      /* Filled in without planting: a flat, slightly raised patch
         of loose earth over the old footprint, wider and more
         ragged than the pit mouth, with shovel ridges on top. */
      patchEdge: patchEdge,
      patch: function (x, z) {
        var d = Math.hypot(x, z) / patchEdge(Math.atan2(z, x));
        var ridge = 0.016 * Math.sin(x * 6.5 + z * 2.0 + p1) *
          smooth(1.0, 0.35, d);
        return 0.075 * smooth(1.12, 0.22, d) + ridge +
          0.020 * rough(x, z) * smooth(1.12, 0.65, d);
      }
    };
  }

  function Soup() { this.pos = []; this.uv = []; this.col = []; this.idx = []; }
  Soup.prototype.point = function (p, uv, c) {
    this.pos.push(p[0], p[1], p[2]); this.uv.push(uv[0], uv[1]); this.col.push(c[0], c[1], c[2], c[3] == null ? 9 : c[3] * 4);
    return this.pos.length / 3 - 1;
  };
  Soup.prototype.mesh = function (THREE, material) {
    var g = MeshTools.bufferGeometry(THREE, { position: this.pos, uv: this.uv, color: this.col }, this.idx, { color: 4 });
    g.computeVertexNormals();
    var m = new THREE.Mesh(g, material);
    m.receiveShadow = true;
    return m;
  };
  /** Earth disc around the origin that follows the ground and a height map. */
  function earth(soup, rings, segments, ground, height, tone) {
    for (var i = 0; i < rings.length; i++) {
      for (var k = 0; k <= segments; k++) {
        var a = k / segments * 6.28319, d = rings[i](a), x = Math.cos(a) * d, z = Math.sin(a) * d, y = height(x, z);
        /* Bring the texture up steep walls instead of stretching it. */
        soup.point([x, ground(x, z) + y, z], [x * 0.62 + y * 0.35 * Math.cos(a), z * 0.62 + y * 0.35 * Math.sin(a)], tone(x, y, z, i / (rings.length - 1)));
        if (i && k < segments) {
          var n = segments + 1, q = soup.pos.length / 3 - 1;
          soup.idx.push(q, q - n, q - n + 1, q, q - n + 1, q + 1);
        }
      }
    }
  }
  function clod(soup, r, at, size, tone) {
    var base = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(function (d) {
      var s = size * (0.65 + r() * 0.6);
      return [at[0] + d[0] * s, at[1] + d[1] * s * 0.7, at[2] + d[2] * s];
    });
    [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]].forEach(function (f) {
      var light = f[1] === 2 ? 1 : 0.6, u = r();
      soup.idx.push.apply(soup.idx, f.map(function (j, k) {
        return soup.point(base[j], [u + k * 0.05, u * 3 + (k === 1 ? 0.06 : 0)], tone.map(function (c) { return c * light; }));
      }));
    });
  }

  /**
   * options: { seed, groundAt(x, z) } with ground height relative to the
   * pit's origin. The group's userData.heightAt gives the walkable height
   * above the ground.
   */
  function create(THREE, options, filled) {
    var shape = shapeOf(options.seed, options.depthScale), r = tools.randomSource(options.seed + 9), ground = options.groundAt;
    var mats = materials(THREE), group = new THREE.Group(), soup = new Soup();
    var humus = [0.17, 0.115, 0.070], clay = [0.34, 0.225, 0.130], dry = [0.38, 0.28, 0.18];
    /* On the beach the pit is dug into sand, damp further down. */
    if (options.sandy) { humus = [0.52, 0.43, 0.29]; clay = [0.40, 0.31, 0.20]; dry = [0.70, 0.60, 0.42]; }
    var ring = function (f) { return function (a) { return shape.edge(a) * f; }; };
    if (filled && options.patch) {
      /* The brown patch a filled-in pit leaves behind: clearly
         darker and browner than grass or sand around it, ragged
         at the edge, clods of loose earth scattered over it. */
      var patchRing = function (f) {
        return function (a) { return shape.patchEdge(a) * f; };
      };
      var brown = [0.30, 0.195, 0.105], paleBrown = [0.46, 0.33, 0.20];
      earth(soup, [0.001, 0.22, 0.42, 0.62, 0.80, 0.92, 1.02, 1.14].map(patchRing), 40,
        function (x, z) { return ground(x, z) + 0.014; }, shape.patch,
        function (x, y, z, edge) {
          var t = clamp01(0.5 + shape.rough(x * 1.4, z * 1.4) * 0.55);
          return brown.map(function (c, i) {
            return mix(c, paleBrown[i], t);
          }).concat(2 * smooth(1.04, 0.80, edge));
        });
      var patchClods = new Soup();
      for (var ci = 0; ci < 52; ci++) {
        var ca = r() * 6.283, cd = Math.sqrt(r()) * 0.92;
        var px = Math.cos(ca) * shape.patchEdge(ca) * cd;
        var pz = Math.sin(ca) * shape.patchEdge(ca) * cd;
        var size = 0.018 + r() * r() * 0.062;
        var shade = 0.72 + r() * 0.55;
        clod(patchClods, r,
          [px, ground(px, pz) + shape.patch(px, pz) + size * 0.35, pz],
          size, brown.map(function (c, i) {
            return mix(c, paleBrown[i], r() * 0.7) * shade;
          }));
      }
      var patchCrumbs = patchClods.mesh(THREE, mats.soil);
      patchCrumbs.castShadow = true;
      group.add(patchCrumbs);
    } else if (filled) {
      earth(soup, [0.001, 0.25, 0.5, 0.75, 0.95, 1.1, 1.25].map(ring), 30, function (x, z) { return ground(x, z) + 0.012; }, shape.filled, function (x, y, z, edge) {
        var t = clamp01(y / 0.19); return humus.map(function (c, i) { return mix(c * 0.9, dry[i] * 0.8, t); }).concat(2 * smooth(1.05, 0.72, edge));
      });
    } else {
      earth(soup, [0.001, 0.2, 0.38, 0.52, 0.62, 0.71, 0.79, 0.87, 0.94, 1.0, 1.07, 1.16, 1.3, 1.48, 1.68].map(ring), 44, function (x, z) { return ground(x, z) + 0.012 * smooth(1.9, 1, Math.hypot(x, z)); },
        function (x, z) { return Math.min(shape.open(x, z) - Math.max(0, shape.heap(x, z)), 0.2); }, function (x, y, z, edge) {
          /* Dark humus on top, paler clay below, little light at the bottom. */
          var deep = clamp01(-y / (DEPTH * (options.depthScale || 1))), layer = smooth(0.22, 0.40, deep + 0.04 * shape.rough(x, z)), light = mix(1, 0.34, Math.pow(deep, 0.8));
          return humus.map(function (c, i) { return mix(y > 0.03 ? mix(c, dry[i], 0.6) : c, clay[i], layer) * light; }).concat(2 * smooth(1.02, 0.72, edge));
        });
      /* The dug-out heap, pale and dry on top. */
      var heap = new Soup(), n = 40, reach = 2.55, i, k;
      for (i = 0; i <= n; i++) {
        for (k = 0; k <= n; k++) {
          var x = (i / n - 0.5) * 2 * reach, z = (k / n - 0.5) * 2 * reach, y = shape.heap(x, z);
          var tone = mix(0.55, 1.05, smooth(0.0, 0.35, y)) * (0.92 + 0.08 * shape.rough(x * 1.7, z));
          heap.point([x, ground(x, z) + y + 0.02, z], [x * 0.62 + y * 0.3, z * 0.62 + y * 0.3], clay.map(function (c, j) { return mix(c, dry[j], 0.5) * tone; }).concat(2 * smooth(0.0, 0.05, y)));
          if (i < n && k < n) {
            /* Only where the heap is. */
            var cx = x + reach / n, cz = z + reach / n;
            if (shape.heap(cx, cz) > 0 || y > 0) { var q = i * (n + 1) + k; heap.idx.push(q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1); }
          }
        }
      }
      var pile = heap.mesh(THREE, mats.soil);
      pile.castShadow = true;
      group.add(pile);
      /* Clods rolled off the heap, some fell back into the pit. */
      var clods = new Soup();
      for (i = 0; i < 70; i++) {
        var a = r() * 6.283, d = i < 7 ? r() * 0.4 : RADIUS * (1.02 + r() * 1.25), px = Math.cos(a) * d, pz = Math.sin(a) * d, size = 0.012 + r() * r() * r() * 0.055;
        var shade = (i < 7 ? 0.4 : 0.75) + r() * 0.3, pebble = r() < 0.18;
        clod(clods, r, [px, ground(px, pz) + shape.open(px, pz) + size * 0.4 + 0.01, pz], size, (pebble ? [0.44, 0.42, 0.38] : clay).map(function (c) { return c * shade; }));
      }
      var crumbs = clods.mesh(THREE, mats.soil);
      crumbs.castShadow = true;
      group.add(crumbs);
      /* Torn roots sticking out of the wall below the turf. */
      for (i = 0; !options.sandy && i < 6; i++) {
        var ra = r() * 6.283, from = shape.edge(ra) * 0.96, len = 0.12 + r() * 0.16, turn = (r() - 0.5) * 0.9, points = [];
        for (k = 0; k <= 4; k++) {
          var f = k / 4, rd = from - f * len, rr = ra + turn * f * f * 0.4;
          points.push([Math.cos(rr) * rd, ground(0, 0) - 0.13 - f * f * 0.12 - i % 3 * 0.05, Math.sin(rr) * rd]);
        }
        for (k = 0; k < 4; k++) {
          var w0 = 0.011 * (1 - k / 5), w1 = 0.011 * (1 - (k + 1) / 5), p = points[k], s = points[k + 1], c = [0.36, 0.25, 0.15];
          var j = soup.point([p[0], p[1] - w0, p[2]], [0, 0], c); soup.point([p[0], p[1] + w0, p[2]], [0, 0.02], c);
          soup.point([s[0], s[1] + w1, s[2]], [0.1, 0.02], c); soup.point([s[0], s[1] - w1, s[2]], [0.1, 0], c);
          soup.idx.push(j, j + 1, j + 2, j, j + 2, j + 3);
        }
      }
    }
    group.add(soup.mesh(THREE, mats.soil));
    group.userData.heightAt = filled && options.patch ? shape.patch
      : filled ? shape.filled : shape.open;
    /* For the ground shader: outline phases of the hole (see edge()). */
    group.userData.outline = [shape.p1, shape.p2];
    return group;
  }

  /** Young apple shoot with folded leaves. */
  function seedling(THREE) {
    var soup = new Soup(), r = tools.randomSource(771), stem = [0.16, 0.20, 0.07];
    function leaf(y, a, len) {
      var out = [Math.cos(a), 0, Math.sin(a)], side = [-out[2], 0, out[0]], w = len * 0.27, dark = [0.07, 0.15, 0.03], light = [0.17, 0.30, 0.06];
      function at(f, s, lift) { return [out[0] * len * f + side[0] * s, y + lift, out[2] * len * f + side[2] * s]; }
      var b = [at(0.05, 0, 0), at(0.45, -w, len * 0.42), at(0.45, 0, len * 0.33), at(0.45, w, len * 0.42), at(1, 0, len * 0.30)];
      [[0, 1, 2], [0, 2, 3], [1, 4, 2], [2, 4, 3]].forEach(function (f) {
        soup.idx.push.apply(soup.idx, f.map(function (k) { return soup.point(b[k], [0, 0], k === 0 || k === 2 ? dark : light); }));
      });
    }
    for (var k = 0; k < 3; k++) {
      var a = k * 2.094, c = Math.cos(a) * 0.009, s = Math.sin(a) * 0.009, c2 = Math.cos(a + 2.094) * 0.009, s2 = Math.sin(a + 2.094) * 0.009;
      var j = soup.point([c, 0, s], [0, 0], stem); soup.point([c2, 0, s2], [0, 0], stem); soup.point([0.02, 0.36, 0], [0, 0], stem);
      soup.idx.push(j, j + 2, j + 1);
    }
    for (k = 0; k < 8; k++) leaf(0.10 + k * 0.034, k * 2.4, 0.15 - k * 0.008 + r() * 0.02);
    var m = soup.mesh(THREE, materials(THREE).leaf);
    m.castShadow = true;
    m.position.y = 0.08;
    return m;
  }

  /**
   * Water surface of a seep pit: a still disc near the pit bottom
   * that rises and widens with the fill level (0..1). The caller
   * positions it at the pit origin; the disc carries its own height.
   */
  function waterSurface(THREE, level, depthScale) {
    var fill = clamp01(level);
    var bottom = -DEPTH * (depthScale || 1);
    var geo = new THREE.CircleGeometry(0.34 + 0.30 * fill, 26);
    var mat = new THREE.MeshStandardMaterial({
      color: 0x2e7fa8, transparent: true, opacity: 0.55 + 0.35 * fill,
      roughness: 0.15, metalness: 0
    });
    var disc = new THREE.Mesh(geo, mat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = bottom + 0.10 + 0.34 * fill;
    disc.receiveShadow = true;
    return disc;
  }

  InselAdventure.PitModel = {
    RADIUS: RADIUS, DEPTH: DEPTH, create: create, seedling: seedling,
    waterSurface: waterSurface
  };
})(typeof window !== "undefined" ? window : globalThis);
