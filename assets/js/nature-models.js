/**
 * Insel Adventure - tree and rock models.
 *
 * Builds the shared unit parts that the instanced world is made of: leafy
 * crowns and pine crowns from leaf-cluster cards, flat stand-ins of the same
 * crowns for the distance, sculpted rocks, and their procedural textures.
 * Every part keeps the unit size game-app.js places and scales: crowns have
 * radius 1 around the origin, pines stand on y = 0 with base radius 1, rocks
 * have a mean radius of about 1.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function randomSource(seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function smooth(a, b, v) { v = clamp01((v - a) / (b - a)); return v * v * (3 - 2 * v); }
  function mix(a, b, t) { return a + (b - a) * t; }
  function hash(x, y, s) {
    var n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 974634211);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  /** Value noise that repeats after px, py lattice cells. */
  function tileNoise(x, y, px, py, seed) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    var x0 = ((ix % px) + px) % px, y0 = ((iy % py) + py) % py, x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
    return mix(mix(hash(x0, y0, seed), hash(x1, y0, seed), fx),
      mix(hash(x0, y1, seed), hash(x1, y1, seed), fx), fy);
  }
  function tileFbm(u, v, px, py, octaves, seed) {
    var sum = 0, amp = 0.5;
    for (var o = 0; o < octaves; o++) {
      sum += amp * tileNoise(u * px, v * py, px, py, seed + o);
      px *= 2; py *= 2; amp *= 0.5;
    }
    return sum / (1 - amp * 2);
  }

  /* ---------- Textures ---------- */
  function dataTexture(THREE, data, w, h, srgb) {
    var t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }
  /** Give see-through pixels the mean colour, else edges get dark halos. */
  function fillTransparent(data) {
    var r = 0, g = 0, b = 0, n = 0, i;
    for (i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 200) { r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; }
    }
    for (i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 60) { data[i] = r / n; data[i + 1] = g / n; data[i + 2] = b / n; }
    }
  }

  function drawLeaf(ctx, x, y, angle, len, width, hue, sat, light) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    for (var side = -1; side <= 1; side += 2) {
      ctx.fillStyle = "hsl(" + hue + "," + sat + "%," + (light + side * 3) + "%)";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(len * 0.25, side * width, len * 0.7, side * width * 0.8, len, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = "hsl(" + (hue - 12) + "," + sat + "%," + (light + 9) + "%)";
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len * 0.85, 0); ctx.stroke();
    ctx.restore();
  }
  /**
   * 2 x 2 atlas: two leaf sprays, dense foliage for crown cores, and one
   * needle branch whose base lies at v = 0.
   */
  function foliageAtlas(THREE) {
    var cell = 512, cv = global.document.createElement("canvas");
    cv.width = cv.height = cell * 2;
    var ctx = cv.getContext("2d", { willReadFrequently: true });
    var r = randomSource(41207);
    ctx.lineCap = "round";
    function leafAt(x, y, a, depth, size) {
      drawLeaf(ctx, x, y, a, size * (0.8 + r() * 0.5), size * (0.26 + r() * 0.10),
        78 + r() * 24, 34 + r() * 16, 20 + depth * 20 + r() * 8);
    }
    function spray(ox, oy) {
      ctx.save();
      ctx.beginPath(); ctx.rect(ox + 6, oy + 6, cell - 12, cell - 12); ctx.clip();
      /* Three layers: dark leaves behind, sunlit ones in front. */
      for (var layer = 0; layer < 3; layer++) {
        var twigs = 11 - layer * 2;
        for (var t = 0; t < twigs; t++) {
          var a = (t + r() * 0.8) / twigs * Math.PI * 2;
          var len = cell * (0.40 - layer * 0.05) * (0.72 + r() * 0.28);
          var bend = (r() - 0.5) * 0.9, x = ox + cell / 2, y = oy + cell / 2;
          var steps = 8;
          for (var s = 1; s <= steps; s++) {
            var dir = a + bend * s / steps;
            var nx = x + Math.cos(dir) * len / steps, ny = y + Math.sin(dir) * len / steps;
            ctx.strokeStyle = "hsl(34,24%," + (16 + layer * 6) + "%)";
            ctx.lineWidth = 4.5 * (1 - s / steps) + 1;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke();
            x = nx; y = ny;
            for (var side = -1; side <= 1; side += 2) {
              leafAt(x, y, dir + side * (0.6 + r() * 0.6), layer / 2, 44);
            }
          }
          leafAt(x, y, a + bend, layer / 2, 46);
        }
      }
      ctx.restore();
    }
    spray(0, 0);
    spray(cell, 0);
    /* Dense foliage, dark, for the inside of crowns. */
    ctx.save();
    ctx.beginPath(); ctx.rect(0, cell, cell, cell); ctx.clip();
    ctx.fillStyle = "hsl(96,34%,11%)"; ctx.fillRect(0, cell, cell, cell);
    for (var i = 0; i < 1500; i++) leafAt(r() * cell, cell + r() * cell, r() * 6.283, i / 1500 * 0.75, 40);
    ctx.restore();
    /* Needle branch: side twigs with needles on both sides. */
    function needles(x0, y0, x1, y1, len, light) {
      var dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      ctx.strokeStyle = "hsl(28,26%,20%)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      for (var d = 0; d < l; d += 2.6) {
        for (var side = -1; side <= 1; side += 2) {
          var na = a + side * (0.55 + r() * 0.5), nl = len * (0.7 + r() * 0.5) * (1 - 0.45 * d / l);
          var sx = x0 + dx * d / l, sy = y0 + dy * d / l;
          ctx.strokeStyle = "hsl(" + (98 + r() * 34) + "," + (24 + r() * 14) + "%," + (light + r() * 13) + "%)";
          ctx.lineWidth = 2.3;
          ctx.beginPath(); ctx.moveTo(sx, sy);
          ctx.lineTo(sx + Math.cos(na) * nl, sy + Math.sin(na) * nl); ctx.stroke();
        }
      }
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(cell + 6, cell, cell - 12, cell - 8); ctx.clip();
    var cx = cell * 1.5, top = cell + 2;
    for (var pass = 0; pass < 2; pass++) {
      for (var k = 0; k < 15; k++) {
        var f = (k + 0.5 + r() * 0.4) / 15, by = top + f * (cell - 60);
        /* Longest twigs in the first half, pointed tip. */
        var tl = cell * 0.42 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.22 + f * 0.75)), 0.8) * (0.8 + r() * 0.25);
        for (var sd = -1; sd <= 1; sd += 2) {
          needles(cx, by, cx + sd * tl * 0.88, by + tl * (0.42 + r() * 0.2), 30, 14 + pass * 9);
        }
      }
    }
    needles(cx, top, cx, top + cell - 40, 34, 24);
    ctx.restore();
    var data = new Uint8Array(ctx.getImageData(0, 0, cell * 2, cell * 2).data.buffer);
    fillTransparent(data);
    return dataTexture(THREE, data, cell * 2, cell * 2, true);
  }

  /** Bark with deep vertical furrows; height in the second texture. */
  function barkTextures(THREE) {
    var w = 256, h = 512, color = new Uint8Array(w * h * 4), bump = new Uint8Array(w * h * 4);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var u = x / w, v = y / h, i = (y * w + x) * 4;
        var warp = tileFbm(u, v, 3, 4, 3, 11) * 0.16;
        /* Long plates: ridged noise stretched along the trunk. */
        var a = Math.abs(tileFbm(u + warp, v, 9, 3, 3, 23) * 2 - 1);
        var b = Math.abs(tileFbm(u + warp, v + warp, 14, 9, 2, 37) * 2 - 1);
        var fine = tileFbm(u, v, 32, 24, 3, 51);
        var height = clamp01(smooth(0.02, 0.32, a) * 0.62 + smooth(0, 0.3, b) * 0.22 + fine * 0.22);
        var moss = smooth(0.56, 0.74, tileFbm(u, v, 4, 3, 4, 71)) * 0.45;
        var tone = 0.52 + height * 0.50 + (fine - 0.5) * 0.20;
        color[i] = 255 * clamp01(mix(0.66, 0.52, moss) * tone);
        color[i + 1] = 255 * clamp01(mix(0.70, 0.66, moss) * tone);
        color[i + 2] = 255 * clamp01(mix(0.74, 0.44, moss) * tone);
        bump[i] = bump[i + 1] = bump[i + 2] = 255 * height;
        color[i + 3] = bump[i + 3] = 255;
      }
    }
    var out = { map: dataTexture(THREE, color, w, h, true), bump: dataTexture(THREE, bump, w, h, false) };
    out.map.repeat.set(2, 3);
    out.bump.repeat.set(2, 3);
    return out;
  }

  /** Rock surface: r = brightness, gb = slope of the relief, a = height. */
  function rockTexture(THREE) {
    var n = 512, heights = new Float32Array(n * n), x, y;
    var cells = 6;
    for (y = 0; y < n; y++) {
      for (x = 0; x < n; x++) {
        var u = x / n, v = y / n;
        var wu = u + (tileFbm(u, v, 5, 5, 3, 101) - 0.5) * 0.20;
        var wv = v + (tileFbm(u, v, 5, 5, 3, 131) - 0.5) * 0.20;
        /* Broken blocks: distance to the border between random cells. */
        var gx = Math.floor(wu * cells), gy = Math.floor(wv * cells), d1 = 9, d2 = 9, id = 0;
        for (var oy = -1; oy <= 1; oy++) {
          for (var ox = -1; ox <= 1; ox++) {
            var cx = gx + ox, cy = gy + oy;
            var mx = ((cx % cells) + cells) % cells, my = ((cy % cells) + cells) % cells;
            var dx = cx + hash(mx, my, 7) - wu * cells, dy = cy + hash(mx, my, 8) - wv * cells;
            var d = Math.sqrt(dx * dx + dy * dy * 1.6);
            if (d < d1) { d2 = d1; d1 = d; id = hash(mx, my, 9); } else if (d < d2) d2 = d;
          }
        }
        var crack = smooth(0.10, 0.0, d2 - d1);
        var rough = tileFbm(u, v, 8, 8, 5, 151);
        var ridge = 1 - Math.abs(tileFbm(wu, wv, 6, 10, 4, 171) * 2 - 1);
        heights[y * n + x] = 0.42 * rough + 0.30 * ridge + 0.22 * id - 0.30 * crack;
      }
    }
    var data = new Uint8Array(n * n * 4);
    for (y = 0; y < n; y++) {
      for (x = 0; x < n; x++) {
        var h = heights[y * n + x], i = (y * n + x) * 4;
        var sx = h - heights[y * n + (x + 1) % n], sy = h - heights[((y + 1) % n) * n + x];
        /* Low parts are darker, exposed grains lighter. */
        data[i] = 255 * clamp01(0.10 + h * 0.85 + (hash(x, y, 5) - 0.5) * 0.08);
        data[i + 1] = 255 * clamp01(0.5 + sx * 7);
        data[i + 2] = 255 * clamp01(0.5 + sy * 7);
        data[i + 3] = 255 * clamp01(h);
      }
    }
    return dataTexture(THREE, data, n, n, false);
  }

  /* ---------- Geometry ---------- */
  function Builder() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.idx = []; }
  Builder.prototype.vertex = function (p, n, u, v, shade) {
    var l = Math.hypot(n[0], n[1], n[2]) || 1;
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0] / l, n[1] / l, n[2] / l);
    this.uv.push(u, v);
    this.col.push(shade, shade, shade);
    return this.pos.length / 3 - 1;
  };
  Builder.prototype.quad = function (a, b, c, d) { this.idx.push(a, b, c, a, c, d); };
  Builder.prototype.build = function (THREE) {
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    return g;
  };

  /** Crown darkness by depth inside the crown and by height. */
  function crownShade(p) {
    var depth = Math.hypot(p[0], p[1] / 0.86, p[2]);
    return mix(0.40, 1.0, smooth(0.45, 1.0, depth)) * mix(0.62, 1.05, smooth(-0.8, 0.6, p[1]));
  }
  /**
   * Leafy crown: leaf sprays on an uneven ball around a dark core. Normals
   * point away from the crown centre, so many flat cards shade as one mass.
   */
  function crownGeometry(THREE, cards, cardSize, coreDetail, seed) {
    var b = new Builder(), r = randomSource(seed);
    var core = new THREE.IcosahedronGeometry(1, coreDetail), cp = core.attributes.position, i;
    function radiusAt(x, y, z) {
      return 1 + 0.10 * Math.sin(x * 3.1 + 1.7) * Math.sin(z * 3.7 - 0.6) + 0.07 * Math.sin(y * 5.3 + x * 2.9 + 0.4);
    }
    for (i = 0; i < cp.count; i++) {
      var n = [cp.getX(i), cp.getY(i), cp.getZ(i)], k = 0.70 * radiusAt(n[0], n[1], n[2]);
      var cuv = core.attributes.uv;
      var cu = 0.02 + 0.46 * (Math.abs(cuv.getX(i) * 2 % 1)), cv = 0.52 + 0.46 * clamp01(cuv.getY(i));
      b.idx.push(b.vertex([n[0] * k, n[1] * k * 0.86, n[2] * k], n, cu, cv, 0.42 + 0.22 * n[1]));
    }
    for (i = 0; i < cards; i++) {
      /* Even spread over the ball with a little jitter. */
      var y = 1 - (i + 0.5) / cards * 2, ring = Math.sqrt(1 - y * y), a = i * 2.39996 + (r() - 0.5) * 0.5;
      var dir = new THREE.Vector3(Math.cos(a) * ring, y, Math.sin(a) * ring);
      var rad = radiusAt(dir.x, dir.y, dir.z) * (0.98 - cardSize * 0.30 - r() * 0.12);
      var face = dir.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.5)).normalize();
      var side = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).cross(face).normalize();
      var up = new THREE.Vector3().crossVectors(face, side);
      var half = cardSize * (0.8 + r() * 0.4) / 2, u0 = r() < 0.5 ? 0 : 0.5, ids = [];
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) {
        var p = dir.clone().multiplyScalar(rad).addScaledVector(side, c[0] * half).addScaledVector(up, c[1] * half);
        var at = [p.x, p.y * 0.86, p.z];
        ids.push(b.vertex(at, [p.x, p.y + 0.25, p.z], u0 + (c[0] + 1) / 4, (c[1] + 1) / 4, crownShade(at)));
      });
      b.quad(ids[0], ids[1], ids[2], ids[3]);
    }
    return b.build(THREE);
  }
  /** Pine: needle branches winding up the trunk, each folded like a roof. */
  /**
   * Bush: upright leaf sprays in uneven lobes, flat below, so it reads as a
   * plant growing from the ground and not as a ball.
   */
  function shrubGeometry(THREE, cards, seed) {
    var b = new Builder(), r = randomSource(seed), lobes = [], i;
    for (i = 0; i < 5; i++) {
      var la = i * 1.257 + r() * 0.8, lr = i ? 0.42 + r() * 0.2 : 0;
      lobes.push([Math.cos(la) * lr, i ? -0.18 + r() * 0.35 : 0.22, Math.sin(la) * lr, i ? 0.44 + r() * 0.16 : 0.62]);
    }
    for (i = 0; i < cards; i++) {
      var lobe = lobes[i % lobes.length], a = i * 2.39996 + r() * 0.8, y = 1 - r() * 1.55, ring = Math.sqrt(Math.max(0, 1 - y * y));
      var dir = new THREE.Vector3(Math.cos(a) * ring, y, Math.sin(a) * ring), rad = lobe[3] * (0.62 + r() * 0.38);
      var at = new THREE.Vector3(lobe[0], lobe[1], lobe[2]).addScaledVector(dir, rad);
      if (at.y < -0.55) at.y = -0.55;
      var up = dir.clone().multiplyScalar(0.7).add(new THREE.Vector3((r() - 0.5) * 0.7, 0.9, (r() - 0.5) * 0.7)).normalize();
      var side = new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.3, r() - 0.5).cross(up).normalize();
      var half = 0.23 + r() * 0.13, u0 = r() < 0.5 ? 0 : 0.5, ids = [];
      var shade = mix(0.42, 1.08, smooth(-0.55, 0.75, at.y)) * mix(0.6, 1, smooth(0.25, 0.9, at.length()));
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) {
        var p = at.clone().addScaledVector(side, c[0] * half).addScaledVector(up, c[1] * half);
        ids.push(b.vertex([p.x, p.y, p.z], [p.x, p.y + 0.45, p.z], u0 + (c[0] + 1) / 4, (c[1] + 1) / 4, shade));
      });
      b.quad(ids[0], ids[1], ids[2], ids[3]);
    }
    return b.build(THREE);
  }
  function pineGeometry(THREE, branches, seed, widen) {
    var b = new Builder(), r = randomSource(seed);
    /* Heights are stretched about threefold in the world: keep drops small. */
    for (var s = 0; s < 6; s++) {
      /* Plain dark core (one texel) so the sky does not shine through. */
      var a0 = s / 6 * Math.PI * 2, a1 = (s + 1) / 6 * Math.PI * 2;
      var i0 = b.vertex([Math.cos(a0) * 0.22, 0.08, Math.sin(a0) * 0.22], [Math.cos(a0), 0.2, Math.sin(a0)], 0.25, 0.75, 0.16);
      var i1 = b.vertex([Math.cos(a1) * 0.22, 0.08, Math.sin(a1) * 0.22], [Math.cos(a1), 0.2, Math.sin(a1)], 0.25, 0.75, 0.16);
      var i2 = b.vertex([0, 0.95, 0], [Math.cos(a0), 0.6, Math.sin(a0)], 0.25, 0.75, 0.22);
      b.idx.push(i0, i2, i1);
    }
    for (var n = 0; n < branches; n++) {
      var f = n / (branches - 1), y = 0.07 + f * 0.90 + (r() - 0.5) * 0.03;
      var l = (Math.pow(1 - f, 0.8) * 0.92 + 0.10) * (0.72 + r() * 0.34);
      var a = n * 2.39996 + (r() - 0.5) * 0.7, cos = Math.cos(a), sin = Math.sin(a), hw = (l * 0.38 + 0.05) * (widen || 1);
      /* Low branches hang, the top ones reach upward. */
      var drop = 0.02 + 0.10 * l + r() * 0.03 - f * 0.10, roll = (r() - 0.5) * 0.05 * l, rows = [];
      for (var e = 0; e < 2; e++) {
        for (var q = -1; q <= 1; q++) {
          var dist = e * l, py = y - e * drop - Math.abs(q) * 0.055 * l + q * roll;
          var shade = mix(0.45, 1.12, e) * mix(0.80, 1.08, f);
          rows.push(b.vertex([cos * dist - sin * q * hw, py, sin * dist + cos * q * hw],
            [cos * (0.6 + e * 0.4) - sin * q * 0.7, 0.55, sin * (0.6 + e * 0.4) + cos * q * 0.7],
            0.75 + q * 0.245, 0.5 + e * 0.495, shade));
        }
      }
      b.quad(rows[0], rows[1], rows[4], rows[3]);
      b.quad(rows[1], rows[2], rows[5], rows[4]);
    }
    return b.build(THREE);
  }
  /** Upright crossed planes (plus one flat plane for crowns). */
  function standInGeometry(THREE, minY, maxY, flat) {
    var b = new Builder(), mid = (minY + maxY) / 2;
    for (var i = 0; i < 3; i++) {
      var a = i / 3 * Math.PI, c = Math.cos(a), s = Math.sin(a), ids = [];
      [[-1, 0], [1, 0], [1, 1], [-1, 1]].forEach(function (k) {
        var y = mix(minY, maxY, k[1]), p = [c * k[0] * 1.12, y, s * k[0] * 1.12];
        ids.push(b.vertex(p, [p[0], flat ? y - mid + 0.35 : 0.75, p[2]], (k[0] + 1) / 2, k[1], 1));
      });
      b.quad(ids[0], ids[1], ids[2], ids[3]);
    }
    if (flat) {
      var f = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (k) {
        return b.vertex([k[0], 0.12, k[1]], [k[0] * 0.4, 1, k[1] * 0.4], (k[0] + 1) / 2, (k[1] + 1) / 2, 1);
      });
      b.quad(f[0], f[1], f[2], f[3]);
    }
    return b.build(THREE);
  }
  /** Photograph a crown from the side: the picture for its stand-in. */
  function bakeStandIn(THREE, renderer, geometry, map, minY, maxY) {
    var size = 256, target = new THREE.WebGLRenderTarget(size, size, { samples: 4 });
    var scene = new THREE.Scene();
    var material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, vertexColors: true, uniforms: { tMap: { value: map } },
      vertexShader: "varying vec2 vUv; varying vec3 vCol; void main() { vUv = uv; vCol = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform sampler2D tMap; varying vec2 vUv; varying vec3 vCol; void main() {" +
        "vec4 c = texture2D(tMap, vUv); if (c.a < 0.4) discard; gl_FragColor = vec4(pow(c.rgb * vCol, vec3(1.0 / 2.2)), 1.0); }"
    });
    scene.add(new THREE.Mesh(geometry, material));
    var camera = new THREE.OrthographicCamera(-1.12, 1.12, maxY, minY, 0.1, 10);
    camera.position.set(0, 0, 5);
    var clear = renderer.getClearColor(new THREE.Color()).clone(), alpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    var data = new Uint8Array(size * size * 4);
    renderer.readRenderTargetPixels(target, 0, 0, size, size, data);
    renderer.setRenderTarget(null);
    renderer.setClearColor(clear, alpha);
    target.dispose(); material.dispose();
    fillTransparent(data);
    var t = dataTexture(THREE, data, size, size, true);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  }

  /**
   * Rock: a ball cut by random planes, roughened, with hard edges where the
   * cuts meet. The same seed gives the same rock at every detail level.
   */
  function rockGeometry(THREE, detail, seed, meanRadius, flatten) {
    var r = randomSource(seed), cuts = [], i, k;
    for (i = 0; i < 15; i++) {
      var y = r() * 2 - 1, a = r() * 6.283, ring = Math.sqrt(1 - y * y);
      cuts.push([Math.cos(a) * ring, y, Math.sin(a) * ring, 0.58 + r() * 0.30]);
    }
    var g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, sum = 0;
    for (i = 0; i < p.count; i++) {
      var x = p.getX(i), yy = p.getY(i), z = p.getZ(i), dx = x, dy = yy, dz = z;
      for (k = 0; k < cuts.length; k++) {
        var c = cuts[k], over = x * c[0] + yy * c[1] + z * c[2] - c[3];
        if (over > 0) { x -= c[0] * over * 0.94; yy -= c[1] * over * 0.94; z -= c[2] * over * 0.94; }
      }
      var bump = 1 + 0.035 * Math.sin(dx * 7.1 + dy * 4.3 + seed) + 0.03 * Math.sin(dz * 9.7 - dy * 8.9 + seed * 2);
      p.setXYZ(i, x * bump, yy * bump * flatten, z * bump);
      sum += Math.hypot(x, yy, z);
    }
    g.scale(meanRadius * p.count / sum, meanRadius * p.count / sum, meanRadius * p.count / sum);
    /* Smooth only across shallow angles, so broken edges stay crisp. */
    var faces = [], at = {}, va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
    function key(j) { return Math.round(p.getX(j) * 1e3) + "," + Math.round(p.getY(j) * 1e3) + "," + Math.round(p.getZ(j) * 1e3); }
    for (i = 0; i < p.count; i += 3) {
      va.fromBufferAttribute(p, i); vb.fromBufferAttribute(p, i + 1); vc.fromBufferAttribute(p, i + 2);
      var n = vb.sub(va).cross(vc.sub(va)).clone();
      faces.push({ n: n, u: n.clone().normalize() });
      for (k = 0; k < 3; k++) (at[key(i + k)] = at[key(i + k)] || []).push(i / 3);
    }
    var nor = new Float32Array(p.count * 3);
    for (i = 0; i < p.count; i++) {
      var own = faces[Math.floor(i / 3)], total = new THREE.Vector3();
      at[key(i)].forEach(function (f) { if (faces[f].u.dot(own.u) > 0.80) total.add(faces[f].n); });
      total.normalize().toArray(nor, i * 3);
    }
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.deleteAttribute("uv");
    return g;
  }

  /* ---------- Shader patches (chained onto a material) ---------- */
  function patch(material, key, change) {
    var before = material.onBeforeCompile, beforeKey = material.customProgramCacheKey;
    var hadKey = Object.prototype.hasOwnProperty.call(material, "customProgramCacheKey");
    material.onBeforeCompile = function (shader, renderer) {
      if (before) before.call(material, shader, renderer);
      change(shader);
    };
    material.customProgramCacheKey = function () { return (hadKey ? beforeKey.call(material) : "") + "+" + key; };
    return material;
  }
  /**
   * Leaves: both card sides share the crown normal, sun shines through, and
   * leaves keep their coverage in small mipmaps instead of thinning out.
   */
  function foliage(material, faceUp) {
    return patch(material, "foliage" + (faceUp ? "-up" : ""), function (shader) {
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <map_fragment>", [
          "#include <map_fragment>",
          "{",
          "  vec2 texels = vMapUv * vec2(textureSize(map, 0));",
          "  float level = 0.5 * log2(max(dot(dFdx(texels), dFdx(texels)), dot(dFdy(texels), dFdy(texels))));",
          "  diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + max(level, 0.0) * 0.28));",
          "}"].join("\n"))
        .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n" + (faceUp
          ? "normal = dot(normal, viewMatrix[1].xyz) < 0.0 ? -normal : normal;"
          : "normal = normalize(vNormal);"))
        .replace("#include <opaque_fragment>", [
          "#if NUM_DIR_LIGHTS > 0",
          "{",
          "  float through = pow(max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0), 3.0);",
          "  outgoingLight += diffuseColor.rgb * directionalLights[0].color * through * vec3(0.34, 0.30, 0.10);",
          "}",
          "#endif",
          "#include <opaque_fragment>"].join("\n"));
    });
  }
  var ROCK_GLSL = [
    "uniform sampler2D uRock;",
    "varying vec3 vRockPos;",
    "/* Rock texture from three sides; relief returns the world normal change. */",
    "vec4 rockSample(vec3 p, vec3 n, out vec3 relief) {",
    "  vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;",
    "  vec4 x = texture2D(uRock, p.zy), y = texture2D(uRock, p.xz), z = texture2D(uRock, p.xy);",
    "  vec2 bx = x.gb - 0.5, by = y.gb - 0.5, bz = z.gb - 0.5;",
    "  relief = w.x * vec3(0.0, bx.y, bx.x) + w.y * vec3(by.x, 0.0, by.y) + w.z * vec3(bz.x, bz.y, 0.0);",
    "  return x * w.x + y * w.y + z * w.z;",
    "}"].join("\n");
  /** amount: GLSL expression 0..1 for how much of the surface is bare rock. */
  function rock(material, texture, amount, mossTop) {
    return patch(material, "rock" + amount, function (shader) {
      shader.uniforms.uRock = { value: texture };
      shader.uniforms.uMossTop = { value: mossTop };
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vRockPos;")
        .replace("#include <project_vertex>", [
          "#include <project_vertex>",
          "vec4 rockWorld = vec4(transformed, 1.0);",
          "#ifdef USE_INSTANCING",
          "rockWorld = instanceMatrix * rockWorld;",
          "#endif",
          "vRockPos = (modelMatrix * rockWorld).xyz;"].join("\n"));
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uMossTop;\n" + ROCK_GLSL)
        .replace("#include <normal_fragment_maps>", [
          "#include <normal_fragment_maps>",
          "{",
          "  vec3 worldN = inverseTransformDirection(normal, viewMatrix);",
          "  float bare = " + amount + ";",
          "  if (bare > 0.01) {",
          "    vec3 fineRelief, wideRelief;",
          "    vec4 fine = rockSample(vRockPos / 3.1, worldN, fineRelief);",
          "    vec4 wide = rockSample(vRockPos.yzx / 17.0 + 0.3, worldN.yzx, wideRelief);",
          "    float tone = (0.30 + 1.45 * fine.r) * (0.55 + 0.95 * wide.r);",
          "    float basalt = smoothstep(0.03, 0.10, dot(diffuseColor.rgb, vec3(0.333)));",
          "    diffuseColor.rgb *= mix(1.0, tone, bare) * mix(vec3(1.0), mix(vec3(0.95, 0.98, 1.05), vec3(1.10, 1.0, 0.86), wide.a), bare);",
          "    /* Moss and lichen on top, not on the shore, on peaks or on lava rock. */",
          "    float moss = smoothstep(0.50, 0.85, worldN.y + (wide.r - 0.5) * 1.1 + (0.5 - fine.r) * 0.5);",
          "    moss *= bare * basalt * smoothstep(1.5, 5.0, vRockPos.y) * (1.0 - smoothstep(uMossTop * 0.7, uMossTop, vRockPos.y));",
          "    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.125, 0.038) * (0.5 + fine.r), moss * 0.72);",
          "    worldN = normalize(worldN + (fineRelief * 1.5 + wideRelief.zxy * 1.1) * bare);",
          "    normal = normalize((viewMatrix * vec4(worldN, 0.0)).xyz);",
          "  }",
          "}"].join("\n"));
    });
  }

  /** Create all shared parts once. The renderer is needed for stand-ins. */
  function create(THREE, renderer) {
    var atlas = foliageAtlas(THREE), bark = barkTextures(THREE), rockTex = rockTexture(THREE);
    var geo = {
      canopy: crownGeometry(THREE, 60, 0.74, 0, 501),
      canopyBig: crownGeometry(THREE, 420, 0.30, 2, 502),
      canopyMid: crownGeometry(THREE, 13, 1.34, 0, 501),
      canopyFar: standInGeometry(THREE, -1.02, 1.02, true),
      pine: pineGeometry(THREE, 84, 503),
      pineMid: pineGeometry(THREE, 30, 503, 1.6),
      shrub: shrubGeometry(THREE, 58, 504),
      pineFar: standInGeometry(THREE, -0.08, 1.12, false),
      rock: rockGeometry(THREE, 2, 21, 0.95, 0.9),
      rockFar: rockGeometry(THREE, 0, 21, 0.95, 0.9),
      boulders: [31, 32, 33, 34].map(function (seed) { return rockGeometry(THREE, 5, seed, 1, 0.88); })
    };
    var maps = {
      foliage: atlas,
      canopyFar: bakeStandIn(THREE, renderer, geo.canopy, atlas, -1.02, 1.02),
      pineFar: bakeStandIn(THREE, renderer, geo.pine, atlas, -0.08, 1.12)
    };
    function leaves(map, options, Kind) {
      return foliage(new (Kind || THREE.MeshLambertMaterial)(Object.assign({
        map: map, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true
      }, options)));
    }
    return {
      geo: geo, maps: maps, bark: bark, rockTexture: rockTex,
      leafMaterial: function (color) { return leaves(atlas, { color: color == null ? 0xffffff : color }); },
      farMaterial: function (kind) { return leaves(maps[kind]); },
      rockMaterial: function (color, mossTop) {
        return rock(new THREE.MeshLambertMaterial({ color: color == null ? 0xffffff : color }), rockTex, "1.0", mossTop);
      }
    };
  }

  InselAdventure.NatureModels = {
    create: create, foliage: foliage, rock: rock,
    textureTools: { randomSource: randomSource, tileFbm: tileFbm, dataTexture: dataTexture, drawLeaf: drawLeaf }
  };
})(typeof window !== "undefined" ? window : globalThis);
