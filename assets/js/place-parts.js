/**
 * Insel Adventure - building parts for the places on the island.
 *
 * A Kit collects many small pieces (hewn stone, timber, pottery, gold, bones,
 * thatch) and turns them into a handful of meshes, one per material. Also
 * here: the rock surface of caves, wall paintings and carved reliefs.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MeshTools = InselAdventure.MeshTools, MathUtils = InselAdventure.MathUtils, clamp01 = MathUtils.clamp01, mix = MathUtils.lerp, smooth = MathUtils.smooth;
  var Models = InselAdventure.NatureModels, tools = Models.textureTools, Wreck = InselAdventure.WreckModel;

  /* ---------- Carved reliefs ---------- */
  /** Glyph blocks in the manner of old stone calendars, drawn as heights. */
  function drawGlyph(g, x, y, s, r) {
    function ell(cx, cy, rx, ry, shade) {
      g.fillStyle = "rgb(" + shade + "," + shade + "," + shade + ")";
      g.beginPath(); g.ellipse(x + cx * s, y + cy * s, rx * s, ry * s, 0, 0, 7); g.fill();
    }
    function line(points, width, shade) {
      g.strokeStyle = "rgb(" + shade + "," + shade + "," + shade + ")"; g.lineWidth = width * s; g.lineCap = g.lineJoin = "round";
      g.beginPath();
      points.forEach(function (p, i) { g[i ? "lineTo" : "moveTo"](x + p[0] * s, y + p[1] * s); });
      g.stroke();
    }
    g.fillStyle = "rgb(205,205,205)";
    g.beginPath(); g.roundRect(x + s * 0.07, y + s * 0.07, s * 0.86, s * 0.86, s * 0.24); g.fill();
    g.strokeStyle = "rgb(70,70,70)"; g.lineWidth = s * 0.035;
    g.beginPath(); g.roundRect(x + s * 0.15, y + s * 0.15, s * 0.70, s * 0.70, s * 0.18); g.stroke();
    var kind = Math.floor(r() * 6), i, a;
    if (kind === 0) { /* Sun. */
      ell(0.5, 0.5, 0.20, 0.20, 60); ell(0.5, 0.5, 0.15, 0.15, 235); ell(0.5, 0.5, 0.06, 0.06, 60);
      for (i = 0; i < 8; i++) { a = i * 0.785; line([[0.5 + Math.cos(a) * 0.24, 0.5 + Math.sin(a) * 0.24], [0.5 + Math.cos(a) * 0.30, 0.5 + Math.sin(a) * 0.30]], 0.05, 235); }
    } else if (kind === 1) { /* Face in profile. */
      line([[0.34, 0.26], [0.62, 0.26], [0.66, 0.42], [0.76, 0.54], [0.64, 0.58], [0.66, 0.68], [0.56, 0.76], [0.36, 0.74]], 0.05, 55);
      ell(0.50, 0.42, 0.07, 0.05, 55); ell(0.51, 0.42, 0.03, 0.03, 235); ell(0.32, 0.50, 0.06, 0.09, 60); ell(0.32, 0.50, 0.03, 0.05, 230);
    } else if (kind === 2) { /* Bars and dots: numbers. */
      for (i = 0; i < 1 + r() * 3; i++) line([[0.28, 0.72 - i * 0.12], [0.72, 0.72 - i * 0.12]], 0.07, 60);
      for (i = 0; i < 1 + r() * 4; i++) ell(0.30 + i * 0.135, 0.28, 0.045, 0.045, 55);
    } else if (kind === 3) { /* Spiral wave. */
      var pts = [];
      for (i = 0; i < 26; i++) { a = i * 0.42; pts.push([0.5 + Math.cos(a) * (0.03 + i * 0.0095), 0.5 + Math.sin(a) * (0.03 + i * 0.0095)]); }
      line(pts, 0.045, 55);
    } else if (kind === 4) { /* Stepped cross. */
      line([[0.28, 0.70], [0.28, 0.56], [0.40, 0.56], [0.40, 0.42], [0.60, 0.42], [0.60, 0.56], [0.72, 0.56], [0.72, 0.70]], 0.05, 55); ell(0.5, 0.28, 0.06, 0.06, 55);
    } else { /* Bird. */
      line([[0.28, 0.62], [0.42, 0.44], [0.58, 0.40], [0.70, 0.30], [0.76, 0.36], [0.68, 0.42], [0.62, 0.60], [0.42, 0.70], [0.28, 0.62]], 0.05, 55); ell(0.68, 0.35, 0.025, 0.025, 55);
      line([[0.44, 0.56], [0.56, 0.54]], 0.04, 60);
    }
  }
  function photos() { return InselAdventure.PhotoScans && InselAdventure.PhotoScans.surfaces; }
  function heightTextures(THREE, canvas, wear) {
    var rock = photos() && photos().pixels.rock[0], rockSize = rock && Math.sqrt(rock.length / 4);
    var w = canvas.width, h = canvas.height, src = canvas.getContext("2d").getImageData(0, 0, w, h).data;
    var color = new Uint8Array(w * h * 4), bump = new Uint8Array(w * h * 4);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      /* Canvas rows run down, texture rows run up. */
      var i = (y * w + x) * 4, s = ((h - 1 - y) * w + x) * 4, u = x / w, v = y / h;
      var rough = tools.tileFbm(u, v, 12, 12, 4, 611), worn = smooth(0.52, 0.72, tools.tileFbm(u, v, 3, 3, 3, 621)) * wear;
      if (rock) rough = clamp01(0.5 + (rock[(Math.floor(v * 2 % 1 * rockSize) * rockSize + Math.floor(u * 2 % 1 * rockSize)) * 4 + 3] / 255 - 0.5) * 1.6);
      var level = mix(src[s] / 255, 0.62, worn) * 0.8 + rough * 0.2, green = smooth(0.50, 0.70, tools.tileFbm(u, v, 4, 5, 4, 631)) * 0.55;
      var tone = 0.34 + level * 0.62;
      color[i] = 255 * clamp01(tone * mix(0.80, 0.42, green)); color[i + 1] = 255 * clamp01(tone * mix(0.76, 0.50, green)); color[i + 2] = 255 * clamp01(tone * mix(0.66, 0.28, green));
      bump[i] = bump[i + 1] = bump[i + 2] = 255 * clamp01(level); color[i + 3] = bump[i + 3] = 255;
    }
    return { map: tools.dataTexture(THREE, color, w, h, true), bump: tools.dataTexture(THREE, bump, w, h, false) };
  }
  function carvedMaterial(THREE) {
    var n = 512, canvas = document.createElement("canvas"), r = tools.randomSource(4711);
    canvas.width = canvas.height = n;
    var g = canvas.getContext("2d");
    g.fillStyle = "rgb(120,120,120)"; g.fillRect(0, 0, n, n);
    for (var i = 0; i < 16; i++) drawGlyph(g, (i % 4) * n / 4, Math.floor(i / 4) * n / 4, n / 4, r);
    var t = heightTextures(THREE, canvas, 0.7);
    return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 9, roughness: 0.95, vertexColors: true });
  }

  /* ---------- Thatch ---------- */
  function thatchMaterial(THREE) {
    var w = 512, h = 256, canvas = document.createElement("canvas"), r = tools.randomSource(815);
    canvas.width = w; canvas.height = h;
    var g = canvas.getContext("2d");
    g.lineCap = "round";
    for (var i = 0; i < 2600; i++) {
      var x = r() * w, y = r() * h * 0.70 - 30, len = 60 + r() * 120, tone = 0.45 + r() * 0.55, grey = r();
      g.strokeStyle = "rgb(" + [mix(168, 128, grey) * tone, mix(136, 118, grey) * tone, mix(84, 98, grey) * tone].map(Math.round).join(",") + ")";
      g.lineWidth = 1 + r() * 2.4;
      [0, -w, w].forEach(function (o) {
        g.beginPath(); g.moveTo(x + o, y); g.quadraticCurveTo(x + o + (r() - 0.5) * 8, y + len * 0.5, x + o + (r() - 0.5) * 18, Math.min(h - 2, y + len)); g.stroke();
      });
    }
    if (photos()) {
      /* The scan fills the painted, frayed outline. */
      var straw = document.createElement("canvas"), px = photos().pixels.thatch[0];
      straw.width = straw.height = 512;
      straw.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(px.buffer, px.byteOffset, px.length), 512, 512), 0, 0);
      g.globalCompositeOperation = "source-atop"; g.globalAlpha = 0.86;
      g.drawImage(straw, 0, 0, w, h);
    }
    var map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping; map.anisotropy = 4;
    return new THREE.MeshLambertMaterial({ map: map, alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true });
  }

  /* ---------- Kit ---------- */
  var shared = null;
  /** nature: result of NatureModels.create; mossTop: height where moss ends. */
  function materials(THREE, nature, mossTop, sandMap) {
    if (shared) return shared;
    var wreck = Wreck.materials(THREE, sandMap);
    function stone(color, moss) {
      var m = nature.rockMaterial(color, mossTop, { object: false, mossScale: moss, lichenScale: 0.8 });
      m.vertexColors = true;
      return m;
    }
    shared = {
      wood: wreck.wood, iron: wreck.iron, cloth: wreck.cloth,
      stone: stone(0xbdb39a, 0.85), rock: stone(0x8f8a80, 0.35), clay: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide }),
      gold: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.95, envMapIntensity: 1.4 }),
      glow: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: 0x66e8d8, emissiveIntensity: 0.55 }),
      carved: carvedMaterial(THREE), thatch: thatchMaterial(THREE),
      leaf: nature.leafMaterial(0xffffff)
    };
    return shared;
  }

  function Kit(THREE, mats, seed) {
    this.THREE = THREE; this.mats = mats; this.r = tools.randomSource(seed);
    this.builders = {}; this.stoneParts = {}; this.leaves = [];
    this.stone = null;   // material of blocks that name none
  }
  /** Builder for plain pieces of a material (wood, iron, clay, gold, ...). */
  Kit.prototype.of = function (name) {
    return this.builders[name] || (this.builders[name] = new Wreck.Builder(this.THREE, this.r));
  };
  Kit.prototype.part = function (name) {
    return this.stoneParts[name] || (this.stoneParts[name] = { pos: [], nor: [], col: [], uv: [], idx: [] });
  };
  /**
   * Hewn block with worn edges: center, half sizes, turn around y, bevel.
   * lean moves the top edge inward (battered walls); wild shifts corners.
   */
  Kit.prototype.block = function (cx, cy, cz, hx, hy, hz, rot, bevel, o) {
    o = o || {};
    var r = this.r, out = this.part(o.mat || this.stone || "stone"), c = Math.cos(rot || 0), s = Math.sin(rot || 0), wild = o.wild || 0;
    var b = Math.min(bevel == null ? 0.05 : bevel, hx * 0.45, hy * 0.45, hz * 0.45), tone = (o.tone || 1) * (0.84 + r() * 0.30), warm = (r() - 0.5) * 0.08;
    var rx = (o.tiltX || 0) + (r() - 0.5) * wild * 0.4, rz = (o.tiltZ || 0) + (r() - 0.5) * wild * 0.4;
    var crx = Math.cos(rx), srx = Math.sin(rx), crz = Math.cos(rz), srz = Math.sin(rz);
    function turn(p) {
      var y = p[1] * crx - p[2] * srx, z = p[1] * srx + p[2] * crx, x = p[0] * crz - y * srz;
      y = p[0] * srz + y * crz;
      return [x * c + z * s, y, -x * s + z * c];
    }
    /* Three points per corner, one for each face that meets there. */
    var points = [];
    for (var k = 0; k < 8; k++) {
      var sx = k & 1 ? 1 : -1, sy = k & 2 ? 1 : -1, sz = k & 4 ? 1 : -1;
      var jx = (r() - 0.5) * wild * hx, jy = (r() - 0.5) * wild * hy, jz = (r() - 0.5) * wild * hz, lean = sy > 0 ? 1 - (o.lean || 0) : 1;
      var X = sx * hx * lean + jx, Y = sy * hy + jy, Z = sz * hz * lean + jz;
      points.push([[X, Y - sy * b, Z - sz * b], [X - sx * b, Y, Z - sz * b], [X - sx * b, Y - sy * b, Z]]);
    }
    function face(list, shade) {
      var q = list.map(turn), at = out.pos.length / 3, u = [], v = [], i;
      for (i = 0; i < 3; i++) { u.push(q[1][i] - q[0][i]); v.push(q[2][i] - q[0][i]); }
      var n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], mid = [0, 0, 0];
      q.forEach(function (p) { mid[0] += p[0]; mid[1] += p[1]; mid[2] += p[2]; });
      var flip = n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0, l = (Math.hypot(n[0], n[1], n[2]) || 1) * (flip ? -1 : 1);
      q.forEach(function (p, j) {
        out.pos.push(cx + p[0], cy + p[1], cz + p[2]); out.nor.push(n[0] / l, n[1] / l, n[2] / l);
        out.uv.push(j === 1 || j === 2 ? 1 : 0, j > 1 ? 1 : 0);
        out.col.push(tone * shade * (1 + warm), tone * shade, tone * shade * (1 - warm));
      });
      for (i = 1; i + 1 < q.length; i++) out.idx.push(at, at + (flip ? i + 1 : i), at + (flip ? i : i + 1));
    }
    function P(corner, axis) { return points[corner][axis]; }
    var skip = o.skip || "";
    [[0, 0, 2, 6, 4], [0, 1, 3, 7, 5], [1, 0, 1, 5, 4], [1, 2, 3, 7, 6], [2, 0, 1, 3, 2], [2, 4, 5, 7, 6]].forEach(function (f, i) {
      if (skip.indexOf("" + i) < 0) face([P(f[1], f[0]), P(f[2], f[0]), P(f[3], f[0]), P(f[4], f[0])], 1);
    });
    if (b < 0.012 || o.plain) return;
    [[0, 1, 1, 2], [2, 3, 1, 2], [4, 5, 1, 2], [6, 7, 1, 2], [0, 2, 0, 2], [1, 3, 0, 2], [4, 6, 0, 2], [5, 7, 0, 2], [0, 4, 0, 1], [1, 5, 0, 1], [2, 6, 0, 1], [3, 7, 0, 1]].forEach(function (e) {
      face([P(e[0], e[2]), P(e[1], e[2]), P(e[1], e[3]), P(e[0], e[3])], 0.94);
    });
    for (k = 0; k < 8; k++) face([P(k, 0), P(k, 1), P(k, 2)], 0.94);
  };
  /** Panel with reliefs: center of the face, width, height, facing direction. */
  Kit.prototype.relief = function (x, y, z, w, h, rot, cells) {
    var c = Math.cos(rot), s = Math.sin(rot), u = Math.floor(this.r() * 4) / 4, v = Math.floor(this.r() * 4) / 4, n = cells / 4;
    function at(a, b) { return [x + a * c, y + b, z - a * s]; }
    this.of("carved").quad([at(-w / 2, -h / 2), at(w / 2, -h / 2), at(w / 2, h / 2), at(-w / 2, h / 2)],
      [[u, v], [u + n, v], [u + n, v + n * h / w], [u, v + n * h / w]], this.stone === "basalt" ? [0.60, 0.50, 0.41] : this.stone === "mossy" ? [0.92, 0.89, 0.74] : [1.22, 1.13, 0.92]);
  };
  /** Turned vessel: profile [[radius, height], ...]; broken cuts it off. */
  Kit.prototype.pot = function (x, y, z, scale, tint, o) {
    o = o || {};
    var b = this.of(o.mat || "clay"), r = this.r, n = 16, tilt = o.tilt || 0, turn = o.turn != null ? o.turn : r() * 6.28, THREE = this.THREE;
    var profile = o.profile || [[0.02, 0], [0.17, 0.01], [0.27, 0.12], [0.31, 0.27], [0.27, 0.42], [0.15, 0.54], [0.14, 0.60], [0.19, 0.66], [0.17, 0.655], [0.12, 0.60]];
    b.matrix.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, turn, 0, "YXZ")), new THREE.Vector3(scale, scale, scale));
    var ring = [], v = new THREE.Vector3();
    for (var i = 0; i < profile.length; i++) {
      var before = profile[Math.max(0, i - 1)], after = profile[Math.min(profile.length - 1, i + 1)], out = after[1] - before[1], up = before[0] - after[0], l = Math.hypot(out, up) || 1;
      ring.push([out / l, up / l]);
    }
    function corner(i, a, t) {
      var c = Math.cos(a), s = Math.sin(a), p = profile[i];
      v.set(c * p[0], p[1], s * p[0]).applyMatrix4(b.matrix); b.pos.push(v.x, v.y, v.z);
      v.set(c * ring[i][0], ring[i][1], s * ring[i][0]).transformDirection(b.matrix); b.nor.push(v.x, v.y, v.z);
      b.uv.push(0, 0); b.col.push(t[0], t[1], t[2]);
    }
    for (i = 0; i + 1 < profile.length; i++) {
      var band = o.bands !== false && (i === 3 || i === 5), t = band ? [tint[0] * 0.45, tint[1] * 0.38, tint[2] * 0.36] : tint;
      for (var k = 0; k < n; k++) {
        if (o.broken && i >= 3 && Math.sin(k * 0.8 + turn) + i * 0.25 > 1.0) continue;
        var a0 = k / n * 6.2832, a1 = (k + 1) / n * 6.2832;
        corner(i, a1, t); corner(i, a0, t); corner(i + 1, a0, t); corner(i, a1, t); corner(i + 1, a0, t); corner(i + 1, a1, t);
      }
    }
    b.matrix.identity();
  };
  Kit.prototype.crate = function (x, y, z, size, rot, open) {
    var b = this.of("wood"), r = this.r, h = size / 2, THREE = this.THREE, i;
    b.matrix.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rot, 0)), new THREE.Vector3(1, 1, 1));
    for (var side = 0; side < 4; side++) {
      var ca = Math.cos(side * 1.5708), sa = Math.sin(side * 1.5708);
      for (i = 0; i < 4; i++) {
        var py = (i + 0.5) * size / 4, t = 0.62 + r() * 0.25;
        if (open && side === 1 && i === 3) continue;
        b.beam([ca * h - sa * -h, py, sa * h + ca * -h], [ca * h - sa * h, py, sa * h + ca * h], 0.03, size / 4 - 0.015, [t, t * 0.86, t * 0.7]);
      }
      b.beam([ca * h * 1.02 - sa * h, 0, sa * h * 1.02 + ca * h], [ca * h * 1.02 - sa * h, size, sa * h * 1.02 + ca * h], 0.07, 0.07, [0.6, 0.52, 0.42]);
    }
    for (i = 0; !open && i < 4; i++) b.beam([-h, size, (i - 1.5) * size / 4], [h, size, (i - 1.5) * size / 4], size / 4 - 0.015, 0.03, [0.72, 0.62, 0.5]);
    b.matrix.identity();
  };
  Kit.prototype.barrel = function (x, y, z, tilt, rot, broken) {
    var THREE = this.THREE, m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, rot, 0, "YXZ")), new THREE.Vector3(1, 1, 1));
    Wreck.buildBarrel(this.of("wood"), this.of("iron"), m, broken);
    this.of("wood").matrix.identity(); this.of("iron").matrix.identity();
  };
  /** Fire ring with ashes and charred wood. */
  Kit.prototype.hearth = function (x, y, z, radius) {
    var r = this.r, i, a;
    for (i = 0; i < 9; i++) {
      a = i / 9 * 6.283;
      this.block(x + Math.cos(a) * radius, y + 0.06, z + Math.sin(a) * radius, 0.13 + r() * 0.05, 0.10, 0.10, a, 0.05, { mat: "rock", wild: 0.5, tone: 0.55 });
    }
    this.block(x, y + 0.01, z, radius * 0.8, 0.03, radius * 0.8, 0.4, 0.02, { mat: "rock", tone: 0.18 });
    for (i = 0; i < 4; i++) { a = r() * 6.3; this.of("wood").beam([x - Math.cos(a) * 0.3, y + 0.07, z - Math.sin(a) * 0.3], [x + Math.cos(a) * 0.3, y + 0.11, z + Math.sin(a) * 0.3], 0.07, 0.07, [0.10, 0.09, 0.08], 0.1); }
  };
  Kit.prototype.skull = function (x, y, z, rot, s) {
    var b = this.of("clay"), bone = [0.62, 0.55, 0.42], THREE = this.THREE, g = new THREE.SphereGeometry(1, 12, 9), p = g.attributes.position, idx = g.index.array, c = Math.cos(rot), q = Math.sin(rot);
    function at(i) {
      var X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), f = 1;
      /* Narrow jaw, deep eyes. */
      if (Y < -0.1 && Z > 0) { X *= 0.72; }
      if (Z > 0.45 && Math.abs(Math.abs(X) - 0.36) < 0.2 && Math.abs(Y + 0.02) < 0.25) f = 0.72;
      if (Y < -0.5) Y = -0.5 - (Y + 0.5) * -0.55;
      X *= 0.72 * f; Y *= 0.86 * f; Z *= f;
      return { p: [x + (X * c + Z * q) * s, y + (Y + 0.72) * s, z + (-X * q + Z * c) * s], d: f < 1 ? 0.12 : 1 };
    }
    for (var i = 0; i < idx.length; i += 3) {
      var a = at(idx[i]), d = at(idx[i + 1]), e = at(idx[i + 2]), k = Math.min(a.d, d.d, e.d);
      b.quad([a.p, d.p, e.p, e.p], [[0, 0], [0, 0], [0, 0], [0, 0]], [bone[0] * k, bone[1] * k, bone[2] * k]);
    }
  };
  Kit.prototype.bone = function (from, to, width) {
    this.of("clay").pole([from, [mix(from[0], to[0], 0.12), mix(from[1], to[1], 0.12), mix(from[2], to[2], 0.12)], [mix(from[0], to[0], 0.88), mix(from[1], to[1], 0.88), mix(from[2], to[2], 0.88)], to],
      [width * 1.7, width, width, width * 1.6], 6, [0.62, 0.55, 0.42]);
  };
  /** Dripstone: a lumpy cone from its foot to the tip (down with height < 0). */
  Kit.prototype.dripstone = function (x, y, z, radius, height) {
    var out = this.part("rock"), n = 9, m = 7, at = out.pos.length / 3, r = this.r, s = r() * 9;
    for (var i = 0; i <= m; i++) for (var k = 0; k <= n; k++) {
      var f = i / m, a = k / n * 6.2832, w = radius * (Math.pow(1 - f, 0.75) * (1 + 0.18 * Math.sin(f * 21 + s)) + 0.04) * (1 + 0.14 * Math.sin(a * 3 + s + f * 4));
      out.pos.push(x + Math.cos(a) * w, y + f * height, z + Math.sin(a) * w);
      out.nor.push(Math.cos(a) * 0.95, 0.3 * Math.sign(height), Math.sin(a) * 0.95);
      out.uv.push(0, 0); out.col.push(1.25 - f * 0.1, 1.15, 0.95);
      if (i < m && k < n) {
        var o = at + i * (n + 1) + k, q = o + n + 1;
        if (height > 0) out.idx.push(o, q, o + 1, o + 1, q, q + 1); else out.idx.push(o, o + 1, q, o + 1, q + 1, q);
      }
    }
  };
  /** Quartz crystals. */
  Kit.prototype.crystal = function (x, y, z, size, mat, tint) {
    var b = this.of(mat), r = this.r;
    for (var i = 0; i < 5; i++) {
      var a = r() * 6.28, lean = 0.15 + r() * 0.55, h = size * (0.5 + r() * 0.7), w = size * (0.09 + r() * 0.07), dx = Math.cos(a) * lean, dz = Math.sin(a) * lean;
      b.pole([[x, y - 0.1, z], [x + dx * h * 0.8, y + h * 0.8, z + dz * h * 0.8], [x + dx * h, y + h, z + dz * h]], [w, w, 0.004], 6, tint);
    }
  };
  /** Leafy growth: position, size. Drawn as instances of the shared shrub. */
  Kit.prototype.shrub = function (x, y, z, s, tint) { this.leaves.push([x, y, z, s, tint || 0xc2e2a4]); };
  /** Vine hanging down a wall: start point, length, wall direction. */
  Kit.prototype.vine = function (x, y, z, length, rot) {
    var r = this.r, pts = [], n = Math.max(3, Math.round(length / 0.35)), nx = Math.sin(rot), nz = Math.cos(rot), side = 0;
    for (var i = 0; i <= n; i++) {
      side += (r() - 0.5) * 0.12;
      var off = 0.05 + 0.03 * Math.sin(i);
      pts.push([x + nx * off + nz * side, y - i / n * length, z + nz * off - nx * side]);
      if (i && r() < 0.8) {
        var p = pts[i], w = 0.09 + r() * 0.10, a = (r() - 0.5) * 1.2, u = [Math.cos(a) * nz * w, Math.sin(a) * w, -Math.cos(a) * nx * w], t = 0.6 + r() * 0.5;
        this.of("clay").quad([p, [p[0] + u[0] + nx * 0.04, p[1] + u[1] - w * 0.5, p[2] + u[2] + nz * 0.04], [p[0] + u[0] * 1.7, p[1] + u[1] * 1.6 - w, p[2] + u[2] * 1.7], [p[0] + u[0] * 0.6 + nx * 0.03, p[1] + u[1] - w * 1.3, p[2] + u[2] * 0.6 + nz * 0.03]],
          [[0, 0], [0, 0], [0, 0], [0, 0]], [0.10 * t, 0.19 * t, 0.05 * t]);
      }
    }
    this.of("clay").pole(pts, 0.013, 4, [0.13, 0.12, 0.06]);
  };
  Kit.prototype.finish = function (group, shrubGeometry) {
    var THREE = this.THREE, mats = this.mats, self = this;
    Object.keys(this.builders).forEach(function (name) { if (self.builders[name].pos.length) group.add(self.builders[name].mesh(mats[name])); });
    Object.keys(this.stoneParts).forEach(function (name) {
      var part = self.stoneParts[name], g = MeshTools.bufferGeometry(THREE, { position: part.pos, normal: part.nor, color: part.col, uv: part.uv }, part.idx);
      var mesh = new THREE.Mesh(g, mats[name]);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    });
    if (this.leaves.length && shrubGeometry) {
      var bushes = new THREE.InstancedMesh(shrubGeometry, mats.leaf, this.leaves.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
      this.leaves.forEach(function (l, i) {
        q.setFromEuler(new THREE.Euler(self.r() * 0.4, self.r() * 6.28, self.r() * 0.4));
        m.compose(new THREE.Vector3(l[0], l[1], l[2]), q, new THREE.Vector3(l[3], l[3] * (0.6 + self.r() * 0.4), l[3]));
        bushes.setMatrixAt(i, m); bushes.setColorAt(i, c.set(l[4]));
      });
      bushes.castShadow = bushes.receiveShadow = true;
      group.add(bushes);
    }
    this.builders = {}; this.stoneParts = {}; this.leaves = [];
    return group;
  };

  /* ---------- Caves ---------- */
  /** Rock of a cave as a mesh in the cave's local frame, with daylight. */
  function caveGeometry(THREE, field, cell) {
    /* Whole cells of extra depth: the floor dug out for water and lava must not be cut off. */
    var b = field.bounds, m = MeshTools.polygonise(function (x, y, z) { return field.solidLocal(x, y, z); }, [b.x0, b.y0 - cell * 5, b.z0, b.x1, b.y1, b.z1], cell);
    var count = m.pos.length / 3, skin = new Uint8Array(count), day = new Float32Array(count), col = new Float32Array(count * 3), i;
    for (i = 0; i < count; i++) {
      var x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2];
      skin[i] = field.isSkin(x, y, z) || x < b.x0 + cell * 1.5 || x > b.x1 - cell * 1.5 ? 1 : 0;
      day[i] = field.caveLocal(x, y, z) < 0.5 ? field.daylight(x, y, z) : 1;
      /* Trodden earth on the floor, soot-dark ceiling. */
      var up = m.nor[i * 3 + 1], floor = smooth(0.55, 0.9, up) * (z < 0 && day[i] < 0.99 ? 1 : 0), t = 1 - 0.18 * smooth(0.3, 0.9, -up);
      col[i * 3] = t * mix(1, 0.86, floor); col[i * 3 + 1] = t * mix(1, 0.76, floor); col[i * 3 + 2] = t * mix(1, 0.62, floor);
    }
    var idx = [];
    for (i = 0; i < m.idx.length; i += 3) if (!(skin[m.idx[i]] && skin[m.idx[i + 1]] && skin[m.idx[i + 2]])) idx.push(m.idx[i], m.idx[i + 1], m.idx[i + 2]);
    var g = MeshTools.bufferGeometry(THREE, { position: m.pos, normal: m.nor, color: col, aDay: day }, idx);
    return g;
  }
  /** The material reads its daylight per vertex instead of from the scene. */
  function daylit(material) {
    var before = material.onBeforeCompile, key = material.customProgramCacheKey ? material.customProgramCacheKey() : "";
    material.onBeforeCompile = function (shader, renderer) {
      if (before) before.call(material, shader, renderer);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float aDay;\nvarying float vDay;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvDay = aDay;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vDay;");
    };
    material.defines = Object.assign({ CAVE_DAY: "" }, material.defines);
    material.customProgramCacheKey = function () { return key + "-day"; };
    return material;
  }
  /**
   * Painting on the cave wall: triangles of the wall inside a box, seen along
   * the box's z axis, become a thin layer with the picture.
   */
  function decal(THREE, geometry, center, rot, w, h, material) {
    var p = geometry.attributes.position, n = geometry.attributes.normal, d = geometry.attributes.aDay, idx = geometry.index.array;
    var c = Math.cos(rot), s = Math.sin(rot), pos = [], nor = [], uv = [], day = [];
    for (var i = 0; i < idx.length; i += 3) {
      var hits = 0, tri = [];
      for (var k = 0; k < 3; k++) {
        var v = idx[i + k], dx = p.getX(v) - center[0], dy = p.getY(v) - center[1], dz = p.getZ(v) - center[2];
        var x = dx * c - dz * s, z = dx * s + dz * c;
        if (Math.abs(x) < w / 2 + 0.3 && Math.abs(dy) < h / 2 + 0.3 && Math.abs(z) < 2.2 && n.getX(v) * s + n.getZ(v) * c > 0.2) hits++;
        tri.push([v, x / w + 0.5, dy / h + 0.5]);
      }
      if (hits < 3) continue;
      tri.forEach(function (t) {
        var j = t[0];
        pos.push(p.getX(j) + n.getX(j) * 0.02, p.getY(j) + n.getY(j) * 0.02, p.getZ(j) + n.getZ(j) * 0.02);
        nor.push(n.getX(j), n.getY(j), n.getZ(j)); uv.push(t[1], t[2]); day.push(d.getX(j));
      });
    }
    var g = MeshTools.bufferGeometry(THREE, { position: pos, normal: nor, uv: uv, aDay: day });
    var mesh = new THREE.Mesh(g, material);
    mesh.receiveShadow = true;
    return mesh;
  }
  /** Rock paintings: "voyage", "hands", "mountain" or "hunt". */
  function paintingMaterial(THREE, kind) {
    var w = 512, h = 256, canvas = document.createElement("canvas"), g, r = tools.randomSource(kind.length * 77 + kind.charCodeAt(0));
    canvas.width = w; canvas.height = h; g = canvas.getContext("2d");
    var red = "rgba(122,42,20,", black = "rgba(28,20,16,", ochre = "rgba(176,104,30,";
    function stroke(color, width, points) {
      /* Dabbed on with a finger: many soft dots along the line. */
      for (var i = 0; i + 1 < points.length; i++) {
        var a = points[i], b = points[i + 1], n = Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2);
        for (var k = 0; k < n; k++) {
          g.fillStyle = color + (0.35 + r() * 0.5) + ")";
          g.beginPath(); g.arc(mix(a[0], b[0], k / n) + (r() - 0.5) * 2, mix(a[1], b[1], k / n) + (r() - 0.5) * 2, width * (0.7 + r() * 0.5), 0, 7); g.fill();
        }
      }
    }
    function person(x, y, s, color, arms) {
      stroke(color, 2.4 * s, [[x, y], [x, y + 26 * s]]);
      stroke(color, 2 * s, [[x, y + 26 * s], [x - 8 * s, y + 46 * s]]); stroke(color, 2 * s, [[x, y + 26 * s], [x + 9 * s, y + 45 * s]]);
      stroke(color, 1.8 * s, [[x - 13 * s, y + (arms ? -8 : 18) * s], [x, y + 6 * s], [x + 14 * s, y + (arms ? -10 : 14) * s]]);
      g.fillStyle = color + "0.8)"; g.beginPath(); g.arc(x, y - 7 * s, 5.5 * s, 0, 7); g.fill();
    }
    function hand(x, y, s, a, color) {
      /* Blown pigment around a hand laid on the rock. */
      for (var i = 0; i < 260; i++) {
        var q = r() * 6.28, d = (r() * 0.7 + 0.35) * 40 * s;
        g.fillStyle = color + (0.10 + r() * 0.25) + ")"; g.beginPath(); g.arc(x + Math.cos(q) * d, y + Math.sin(q) * d, 1 + r() * 3.4, 0, 7); g.fill();
      }
      g.save(); g.translate(x, y); g.rotate(a); g.globalCompositeOperation = "destination-out"; g.fillStyle = "#000"; g.lineCap = "round";
      g.beginPath(); g.ellipse(0, 6 * s, 11 * s, 13 * s, 0, 0, 7); g.fill();
      [[-9, -8, -14, -20], [-4, -8, -6, -28], [2, -8, 2, -30], [7, -6, 10, -25], [10, 8, 21, -2]].forEach(function (f) {
        g.lineWidth = 6 * s; g.beginPath(); g.moveTo(f[0] * s, f[1] * s); g.lineTo(f[2] * s, f[3] * s); g.stroke();
      });
      g.restore();
    }
    function wave(y) { var p = []; for (var i = 0; i <= 60; i++) p.push([30 + i * 7.5, y + Math.sin(i * 0.9) * 5]); stroke(black, 1.8, p); }
    var i, a;
    if (kind === "voyage") {
      wave(205); wave(222);
      [[130, 178, 1.25], [265, 186, 1.0], [385, 182, 1.1]].forEach(function (b) {
        var x = b[0], y = b[1], s = b[2];
        stroke(red, 3.6 * s, [[x - 46 * s, y - 8 * s], [x - 32 * s, y + 6 * s], [x + 32 * s, y + 6 * s], [x + 48 * s, y - 12 * s]]);
        stroke(red, 2 * s, [[x, y + 4 * s], [x, y - 56 * s]]); stroke(ochre, 2.6 * s, [[x, y - 56 * s], [x + 34 * s, y - 22 * s], [x, y - 14 * s]]);
        for (var k = -2; k < 2; k++) person(x + (k * 13 + 5) * s, y - 14 * s, 0.38 * s, black);
      });
      stroke(ochre, 3, Array.from({ length: 21 }, function (_, k) { return [430 + Math.cos(k * 0.314) * 26, 52 + Math.sin(k * 0.314) * 26]; }));
      for (i = 0; i < 10; i++) { a = i * 0.628; stroke(ochre, 2, [[430 + Math.cos(a) * 34, 52 + Math.sin(a) * 34], [430 + Math.cos(a) * 46, 52 + Math.sin(a) * 46]]); }
    } else if (kind === "hands") {
      for (i = 0; i < 13; i++) hand(45 + (i % 7) * 70 + r() * 18, 60 + Math.floor(i / 7) * 110 + r() * 30, 0.85 + r() * 0.35, (r() - 0.5) * 0.9, [red, ochre, black, red][i % 4]);
    } else if (kind === "mountain") {
      stroke(black, 4, [[90, 215], [190, 92], [214, 98], [236, 90], [340, 215]]);
      for (i = 0; i < 9; i++) stroke(red, 3.4, [[213, 90], [213 + (i - 4) * 14, 46 - Math.abs(i - 4) * -4], [213 + (i - 4) * 26, 58 + Math.abs(i - 4) * 9]]);
      stroke(red, 4, [[214, 98], [226, 140], [252, 176], [262, 214]]);
      for (i = 0; i < 6; i++) person(375 + i * 21, 168 + (i % 2) * 8, 0.75, black, i % 2);
      stroke(red, 3, [[392, 232], [408, 240], [476, 240], [492, 228]]);
    } else {
      [[110, 120, 1], [215, 150, 0.8], [300, 112, 1.1]].forEach(function (d) {
        var x = d[0], y = d[1], s = d[2];
        stroke(red, 8 * s, [[x - 24 * s, y], [x + 22 * s, y - 3 * s]]); stroke(red, 4 * s, [[x + 22 * s, y - 3 * s], [x + 36 * s, y - 20 * s], [x + 46 * s, y - 16 * s]]);
        [-22, -14, 14, 21].forEach(function (l) { stroke(red, 2.2 * s, [[x + l * s, y], [x + (l + 4) * s, y + 30 * s]]); });
        stroke(black, 1.6 * s, [[x + 36 * s, y - 22 * s], [x + 30 * s, y - 40 * s], [x + 36 * s, y - 48 * s]]);
      });
      for (i = 0; i < 4; i++) { person(385 + i * 28, 120 + (i % 2) * 22, 0.9, black, 1); stroke(black, 1.4, [[372 + i * 28, 104 + (i % 2) * 22], [350 + i * 28, 92 + (i % 2) * 22]]); }
      for (i = 0; i < 7; i++) { var fx = 70 + i * 62, fy = 215 + (i % 2) * 14; stroke(ochre, 3, [[fx - 14, fy], [fx, fy - 6], [fx + 13, fy], [fx, fy + 6], [fx - 14, fy], [fx - 22, fy - 7]]); }
    }
    /* Flaked off here and there. */
    g.globalCompositeOperation = "destination-out";
    for (i = 0; i < 150; i++) { g.fillStyle = "rgba(0,0,0," + r() * 0.8 + ")"; g.beginPath(); g.arc(r() * w, r() * h, r() * 5, 0, 7); g.fill(); }
    var map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    return daylit(new THREE.MeshLambertMaterial({ map: map, transparent: true, opacity: 0.88, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  }

  InselAdventure.PlaceParts = {
    Kit: Kit, materials: materials, caveGeometry: caveGeometry, daylit: daylit, decal: decal, paintingMaterial: paintingMaterial
  };
})(typeof window !== "undefined" ? window : globalThis);
