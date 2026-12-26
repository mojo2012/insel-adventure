/**
 * Insel Adventure - the "Aurora", a hot-air balloon caught in a tree.
 *
 * An old oak holds the torn, half empty envelope; the basket hangs from it
 * over the clearing, and part of its load lies below. The wind of the game
 * drags cloth, net and basket about and lets loose cloth flutter.
 * Works in the frame of its place like site-models.js: the tree stands in the
 * middle, the open side is z > 0, heights from the ground. Metres.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MathUtils = InselAdventure.MathUtils, mix = MathUtils.lerp, smooth = MathUtils.smooth;

  var RED = [0.40, 0.040, 0.025], CREAM = [0.58, 0.46, 0.27], NAVY = [0.020, 0.045, 0.12], GOLD = [0.55, 0.32, 0.06];
  var ROPE = [0.26, 0.19, 0.10], WICKER = [0.66, 0.46, 0.25], LEATHER = [0.24, 0.12, 0.06], RUST = [0.32, 0.22, 0.16], SACK = [0.24, 0.18, 0.10];

  /* ---------- Envelope: s runs from the crown to the mouth, a around ---------- */
  var TOP = [-0.5, 22.4, 2.4], MOUTH = [0.7, 9.0, 6.0], WIDE = 5.7, GORES = 16, RING = [0.8, 7.5, 6.2];
  function around(a, b) { return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))); }
  /** How far the cloth has fallen in at a point: 0 full, 1 limp. */
  function limp(s, a) {
    return Math.min(1, 0.95 * smooth(1.25, 0.2, around(a, 0.55)) * smooth(0.02, 0.2, s) * smooth(0.95, 0.5, s) + 0.55 * smooth(0.9, 0.1, around(a, 3.6)) + 0.3 * smooth(0.55, 0.9, s));
  }
  function envelopePoint(s, a) {
    var full = s < 0.38 ? Math.sqrt(Math.max(0, 1 - Math.pow((0.38 - s) / 0.38, 2))) : mix(1, 0.13, Math.pow(smooth(0.30, 1.04, s), 0.95));
    var l = limp(s, a), gore = Math.abs(Math.sin(a * GORES / 2));
    var r = WIDE * full * (0.97 + 0.045 * gore - 0.42 * l + l * (0.075 * Math.sin(a * 11 + s * 5) + 0.05 * Math.sin(a * 23 - s * 9)) + 0.015 * Math.sin(s * 40 + a * 3) * l);
    var sag = l * full * 1.1;
    return [mix(TOP[0], MOUTH[0], s) + Math.sin(a) * r, mix(TOP[1], MOUTH[1], s) - sag + Math.cos(a) * r * 0.16, mix(TOP[2], MOUTH[2], s) + Math.cos(a) * r * 0.94];
  }
  /* ---------- Wind ---------- */
  /**
   * How a point moves: [share of the drag at the ring, looseness of the cloth
   * for flutter]. Told from the place alone, so that net and cloth move alike.
   */
  function give(x, y, z) {
    var s = MathUtils.clamp((TOP[1] - y) / (TOP[1] - MOUTH[1]), 0, 1), a = Math.atan2(x - mix(TOP[0], MOUTH[0], s), z - mix(TOP[2], MOUTH[2], s));
    return [Math.pow(MathUtils.clamp((TOP[1] - y) / (TOP[1] - RING[1]), 0, 1), 1.4), smooth(0.02, 0.2, s) * smooth(1, 0.86, s) * (0.25 + 0.75 * limp(s, a))];
  }
  /**
   * The drag of the wind on the ring and the swing of the basket below it, as
   * two damped springs. blow: 0 calm .. 1.6 gust of a storm; x, z: where to.
   */
  class Swing {
    constructor() { this.time = 0; this.drag = [0, 0]; this.speed = [0, 0]; this.angle = [0, 0]; this.turn = [0, 0]; }
    step(dt, blow, x, z) {
      for (var left = Math.min(dt, 0.25); left > 0; left -= 0.03) this.small(Math.min(left, 0.03), blow, x, z);
    }
    small(dt, blow, x, z) {
      var t = this.time += dt, puff = blow * (0.62 + 0.30 * Math.sin(t * 0.83 + 1.3 * Math.sin(t * 0.31)) + 0.16 * Math.sin(t * 2.1)), across = blow * 0.30 * Math.sin(t * 0.67 + 0.8 * Math.sin(t * 0.23));
      var push = [puff * x - across * z, puff * z + across * x];
      for (var i = 0; i < 2; i++) {
        var pull = 2.6 * (0.62 * push[i] - this.drag[i]) - 0.9 * this.speed[i];
        this.speed[i] += pull * dt; this.drag[i] += this.speed[i] * dt;
        /* The basket hangs back when the ring is dragged on. */
        this.turn[i] += (2.2 * (0.20 * push[i] + 0.010 * Math.sin(t * (1.05 + i * 0.2)) - this.angle[i]) - 0.42 * this.turn[i] - 0.16 * pull) * dt;
        this.angle[i] += this.turn[i] * dt;
      }
    }
  }
  /** Lets a material follow the wind; attribute sway: drag, flutter, flapping. */
  function windy(material, wind) {
    var before = material.onBeforeCompile;
    material.onBeforeCompile = function (shader, renderer) {
      before.call(material, shader, renderer);
      Object.keys(wind).forEach(function (name) { shader.uniforms[name] = wind[name]; });
      shader.vertexShader = shader.vertexShader.replace("#include <common>", [
        "#include <common>",
        "attribute vec3 sway; uniform vec4 uDrag; uniform vec2 uBlow;   // drag x, z, wind direction x, z; strength, time",
        "vec3 balloonOut(vec3 p) { float s = clamp((" + TOP[1].toFixed(1) + " - p.y) / " + (TOP[1] - MOUTH[1]).toFixed(1) + ", 0.0, 1.0);",
        "  return normalize(vec3(p.x - mix(" + TOP[0].toFixed(1) + ", " + MOUTH[0].toFixed(1) + ", s), 0.35, p.z - mix(" + TOP[2].toFixed(1) + ", " + MOUTH[2].toFixed(1) + ", s))); }",
        "vec2 balloonWave(vec3 p) { float a = p.x * 1.1 + p.y * 1.5 - p.z * 0.9 + uBlow.y * 3.1, b = p.y * 2.7 - p.x * 2.1 + p.z * 1.7 + uBlow.y * 5.7;",
        "  return vec2(0.65 * sin(a) + 0.35 * sin(b), 0.65 * 1.5 * cos(a) + 0.35 * 2.7 * cos(b)); }"
      ].join("\n")).replace("#include <beginnormal_vertex>", [
        "#include <beginnormal_vertex>",
        "objectNormal = normalize(objectNormal - vec3(0.0, 1.0, 0.0) * dot(objectNormal, balloonOut(position)) * balloonWave(position).y * sway.y * uBlow.x * 0.17);"
      ].join("\n")).replace("#include <begin_vertex>", [
        "#include <begin_vertex>",
        "transformed.xz += uDrag.xy * sway.x;",
        "transformed += balloonOut(position) * balloonWave(position).x * sway.y * uBlow.x * 0.17;",
        "/* Shreds: blown out to the side, flapping at the free end. */",
        "float flap = sway.z * (0.55 * uBlow.x + 0.16 * uBlow.x * sin(uBlow.y * 7.0 + position.x * 2.0 - sway.z * 2.6) + 0.03 * sin(uBlow.y * 1.7 + position.x));",
        "transformed += vec3(uDrag.z * flap, abs(flap) * 0.38, uDrag.w * flap) + vec3(-uDrag.w, 0.0, uDrag.z) * sway.z * uBlow.x * 0.16 * sin(uBlow.y * 5.3 + position.z * 1.7 - sway.z * 2.0);"
      ].join("\n"));
    };
    material.customProgramCacheKey = function () { return "balloon-wind"; };
    return material;
  }
  /** Mesh in the wind; way(x, y, z, vertex) gives drag, flutter and flapping. */
  function moving(site, geometry, material, wind, way) {
    var THREE = site.THREE, p = geometry.attributes.position, sway = [];
    for (var i = 0; i < p.count; i++) { var w = way(p.getX(i), p.getY(i), p.getZ(i), i); sway.push(w[0], w[1], w[2] || 0); }
    geometry.setAttribute("sway", new THREE.Float32BufferAttribute(sway, 3));
    var mesh = new THREE.Mesh(geometry, windy(material, wind));
    /* The shadow moves along, or the cloth would shade itself. */
    mesh.customDepthMaterial = windy(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), wind);
    mesh.castShadow = mesh.receiveShadow = true;
    geometry.computeBoundingSphere(); geometry.boundingSphere.radius += 3;
    site.root.add(mesh);
    return mesh;
  }

  /** Torn open by a limb, with ragged edges: below 0 there is no cloth. */
  function cloth(s, a) {
    var x = (Math.atan2(Math.sin(a + 0.62), Math.cos(a + 0.62))) / 0.30, y = (s - 0.40) / 0.17, rag = 0.32 * Math.sin(a * 47 + s * 21) + 0.22 * Math.sin(s * 83 - a * 13);
    return Math.min(x * x + y * y - 0.75 - rag, Math.max((around(a, 2.4) - 0.09 - 0.03 * Math.sin(s * 70)) * 9, 0.3 - s, s - 0.7) * 3);
  }
  function torn(s, a) { return cloth(s, a) < 0; }
  function goreColour(gore, s, a) {
    var band = s > 0.375 && s < 0.45, c = band ? NAVY : gore % 2 ? CREAM : RED;
    if (s > 0.355 && s < 0.375 || s > 0.45 && s < 0.47) c = GOLD;
    var dirt = 0.90 + 0.10 * Math.sin(a * 5 + s * 17) - 0.20 * smooth(0.25, 0, s) - 0.22 * limp(s, a) * (0.5 + 0.5 * Math.sin(a * 11 + s * 5 + 2)), moss = 0.35 * smooth(0.22, 0.02, s);
    return [mix(c[0] * dirt, 0.16, moss), mix(c[1] * dirt, 0.20, moss), mix(c[2] * dirt, 0.08, moss)];
  }
  function envelope(site, wind) {
    var THREE = site.THREE, part = { pos: [], nor: [], col: [], idx: [] }, rows = site.low ? 44 : 84, cols = site.low ? 6 : 10, i, k, g;
    for (g = 0; g < GORES; g++) {
      var first = part.pos.length / 3;
      for (i = 0; i <= rows; i++) for (k = 0; k <= cols; k++) {
        var s = 0.004 + i / rows * 0.996, a = (g + k / cols) / GORES * 6.28319, p = envelopePoint(s, a), e = 0.012;
        var u = envelopePoint(s, a + e), v = envelopePoint(s, a - e), m = envelopePoint(Math.max(0.001, s - e), a), n = envelopePoint(Math.min(1, s + e), a);
        var ax = u[0] - v[0], ay = u[1] - v[1], az = u[2] - v[2], bx = n[0] - m[0], by = n[1] - m[1], bz = n[2] - m[2];
        var nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax, l = Math.hypot(nx, ny, nz) || 1, c = goreColour(g, s, a);
        part.pos.push(p[0], p[1], p[2]); part.nor.push(nx / l, ny / l, nz / l); part.col.push(c[0], c[1], c[2], MathUtils.clamp(0.5 + cloth(s, a) * 1.6, 0, 1));
        if (!i || !k) continue;
        var q = first + i * (cols + 1) + k, up = q - cols - 1;
        part.idx.push(up - 1, q - 1, up, up, q - 1, q);
      }
    }
    /* The fourth part of the colour cuts the tear smoothly out of the cloth. */
    var material = site.silk.clone(); material.alphaTest = 0.5;
    moving(site, InselAdventure.MeshTools.bufferGeometry(THREE, { position: part.pos, normal: part.nor, color: part.col }, part.idx, { color: 4 }), material, wind, give);
  }
  /** Torn strip of the cloth hanging down from a point; flaps notes how far each corner is from it. */
  function shred(silk, flaps, x, y, z, length, width, colour, turn) {
    var c = Math.cos(turn), s = Math.sin(turn), last = null, lastFar = 0;
    for (var i = 0; i <= 8; i++) {
      var f = i / 8, w = width * (1 - f * 0.75), bow = 0.22 * Math.sin(f * 5 + x) * length * 0.3, X = x + bow * s, Z = z + bow * c, Y = y - f * length;
      var edge = [[X - c * w, Y, Z + s * w], [X + c * w, Y - 0.08 * f, Z - s * w]], far = f * f * length;
      if (last) {
        silk.quad([last[0], last[1], edge[1], edge[0]], [[0, 0], [1, 0], [1, 1], [0, 1]], [colour[0] * (0.95 - f * 0.25), colour[1] * (0.95 - f * 0.25), colour[2] * (0.95 - f * 0.25)]);
        flaps.push(lastFar, lastFar, far, lastFar, far, far);
      }
      last = edge; lastFar = far;
    }
  }

  /* ---------- The oak: limbs [from height, to x, y, z, thickness], crown [x, y, z, radius] ---------- */
  var LIMBS = [[8.0, -6.6, 13.2, -1.2, 5.2], [9.2, 6.8, 14.4, -1.6, 5.4], [10.4, 0.6, 15.4, -6.6, 5.0], [11.5, -4.6, 18.6, 3.2, 4.4], [12.4, 4.6, 19.6, 2.6, 4.4], [14.5, -2.6, 23.4, 1.6, 3.8], [15.5, 2.4, 24.0, -2.2, 3.6], [6.2, 5.2, 8.6, 2.2, 2.6]];
  var CROWN = [[-7.0, 14.6, -2.0, 4.4], [7.2, 15.6, -2.4, 4.6], [0.4, 16.8, -7.2, 5.0], [-5.8, 20.0, -2.6, 4.2], [5.8, 21.0, -1.8, 4.3], [-0.8, 23.4, -3.6, 5.0], [-3.4, 24.6, 1.0, 2.3], [3.8, 24.4, 0.6, 2.4], [6.6, 9.4, 2.6, 1.5]];
  function oak(site) {
    var THREE = site.THREE, tree = site.tree, bark = new THREE.MeshStandardMaterial({ map: tree.bark.clone(), color: 0xa08a70, roughness: 1 }), high = 19;
    bark.map.repeat.set(3, 6); bark.map.needsUpdate = true;
    function add(geometry, material) { var m = new THREE.Mesh(geometry, material); m.castShadow = m.receiveShadow = true; site.root.add(m); return m; }
    var trunk = add(tree.geo.trunk, bark), up = new THREE.Vector3(0, 1, 0);
    trunk.scale.set(5.2, high, 5.2); trunk.position.set(0, site.ground(0, 0) - 0.3, 0);
    LIMBS.forEach(function (l) {
      var f = l[0] / high, from = new THREE.Vector3(0.06 * 5.2 * f * f, l[0], 0), way = new THREE.Vector3(l[1], l[2], l[3]).sub(from), limb = add(tree.geo.branch, bark);
      limb.position.copy(from); limb.scale.set(l[4], way.length(), l[4]); limb.quaternion.setFromUnitVectors(up, way.normalize());
    });
    /* Instances: only those sway like the crowns of the other trees. */
    var leaves = tree.wind(tree.leaves(0xffffff), 0.030, 1.0), tints = [0xc4d99a, 0xb4cc8a, 0xd0dca0], at = new THREE.Object3D();
    [true, false].forEach(function (big) {
      var list = CROWN.filter(function (c) { return (c[3] > 3 && !site.low) === big; });
      if (!list.length) return;
      var crown = new THREE.InstancedMesh(big ? tree.geo.canopyBig : tree.geo.canopy, leaves, list.length);
      list.forEach(function (c, n) {
        var i = CROWN.indexOf(c);
        at.position.set(c[0], c[1], c[2]); at.scale.set(c[3], c[3] * 0.80, c[3]); at.rotation.set(0.3 * Math.sin(i * 5), i * 2.1, 0.3 * Math.cos(i * 3)); at.updateMatrix();
        crown.setMatrixAt(n, at.matrix); crown.setColorAt(n, new THREE.Color(tints[i % 3]));
      });
      crown.castShadow = crown.receiveShadow = true; crown.computeBoundingSphere(); site.root.add(crown);
    });
    site.solid(0, 0, 0.92, 0.92, 0.4, -1, 17);
  }

  /* ---------- Basket, in the frame of the ring it hangs from ---------- */
  var RIM = -3.75, FLOOR = -4.95;
  function rim(t, out) {
    /* Rectangle with round corners. */
    var c = Math.cos(t), s = Math.sin(t);
    return [Math.sign(c) * Math.pow(Math.abs(c), 0.42) * (0.86 + out), Math.sign(s) * Math.pow(Math.abs(s), 0.42) * (0.64 + out)];
  }
  function basket(kit) {
    var wood = kit.of("wood"), clay = kit.of("clay"), iron = kit.of("iron"), r = kit.r, n = 44, rows = 17, i, k, ring = [], edge = [], foot = [];
    for (i = 0; i <= n; i++) {
      var t = i / n * 6.28319, p = rim(t, 0.03), q = rim(t, -0.04);
      edge.push([p[0], RIM, p[1]]); foot.push([q[0], FLOOR, q[1]]);
      ring.push([Math.cos(t) * 0.5, 0, Math.sin(t) * 0.5]);
    }
    for (k = 0; k < rows; k++) for (i = 0; i < n; i++) {
      var f0 = k / rows, f1 = (k + 1) / rows, bow = (i + k) % 2 ? 0.026 : 0, a = rim(i / n * 6.28319, bow - 0.07 * (1 - f0)), b = rim((i + 1) / n * 6.28319, bow - 0.07 * (1 - f0)), tone = (0.72 + r() * 0.4) * (bow ? 1 : 0.72);
      var y0 = mix(FLOOR, RIM, f0), y1 = mix(FLOOR, RIM, f1) - 0.008;
      wood.quad([[b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]]], [[0, 0], [0.1, 0], [0.1, 0.05], [0, 0.05]], [WICKER[0] * tone, WICKER[1] * tone, WICKER[2] * tone]);
    }
    clay.pole(edge, 0.055, 7, LEATHER); wood.pole(foot, 0.045, 6, [0.35, 0.24, 0.14]);
    for (i = -4; i <= 4; i++) wood.beam([i * 0.175, FLOOR + 0.02, -0.56], [i * 0.175, FLOOR + 0.02, 0.56], 0.17, 0.04, [0.45, 0.33, 0.21]);
    wood.pole(ring, 0.05, 7, [0.40, 0.27, 0.15]);
    /* Ropes to the corners, the little stove under the mouth. */
    [0.62, 2.52, 3.76, 5.66, 0, 3.14159].forEach(function (t) { var p = rim(t, 0.02); clay.pole([[Math.cos(t) * 0.5, 0, Math.sin(t) * 0.5], [p[0], RIM, p[1]]], 0.018, 5, ROPE); });
    kit.pot(0, -0.12, 0, 1, [0.70, 0.46, 0.18], { mat: "gold", bands: false, profile: [[0.001, 0], [0.14, 0.02], [0.24, 0.12], [0.27, 0.26], [0.24, 0.25], [0.16, 0.12], [0.001, 0.10]] });
    [0, 1, 2].forEach(function (j) { var t = j * 2.094 + 0.4; iron.pole([[Math.cos(t) * 0.5, 0, Math.sin(t) * 0.5], [Math.cos(t) * 0.24, 0.02, Math.sin(t) * 0.24]], 0.014, 4, RUST); });
    /* Sandbags over the edge; two have gone. */
    [0.35, 1.2, 2.0, 2.75, 4.3, 5.1].forEach(function (t, j) {
      var p = rim(t, 0.13); clay.pole([[p[0] * 0.9, RIM + 0.03, p[1] * 0.9], [p[0], RIM - 0.05, p[1]], [p[0], RIM - 0.3 - j % 2 * 0.1, p[1]]], 0.012, 4, ROPE);
      sack(kit, p[0], RIM - 0.68 - j % 2 * 0.1, p[1], 0.9);
    });
    /* Blanket over the side, brass plate with the name. */
    var cloth = kit.of("silk"), last = null;
    for (i = 0; i <= 6; i++) { var y = RIM + 0.07 - Math.max(0, i - 1) * 0.12, z = i < 2 ? -0.3 + i * 0.3 : 0.05, row = [[-0.99 - (i > 1 ? 0.03 : -0.06), y, -0.36 + z * 0.1], [-0.99 - (i > 1 ? 0.05 : -0.06), y - 0.02, 0.22 + z * 0.1]]; if (i === 0) row.forEach(function (e) { e[0] += 0.2; e[1] -= 0.25; }); if (last) cloth.quad([last[0], last[1], row[1], row[0]], [[0, 0], [1, 0], [1, 1], [0, 1]], i % 2 ? NAVY : CREAM); last = row; }
    kit.block(0, FLOOR + 0.70, 0.70, 0.34, 0.10, 0.012, 0, 0.004, { mat: "leather", plain: true });
  }
  function sack(kit, x, y, z, s, tilt) {
    kit.pot(x, y, z, s, SACK, { bands: false, tilt: tilt || 0, profile: [[0.001, 0], [0.10, 0.01], [0.145, 0.09], [0.14, 0.22], [0.09, 0.33], [0.035, 0.38], [0.055, 0.43], [0.001, 0.42]] });
  }

  /* ---------- The whole ---------- */
  function balloon(site) {
    var THREE = site.THREE, kit = site.kit, g = site.ground, wood = kit.of("wood"), iron = kit.of("iron"), i, k;
    var wind = { uDrag: { value: new THREE.Vector4(0, 0, 1, 0) }, uBlow: { value: new THREE.Vector2(0, 0) } };
    oak(site);
    envelope(site, wind);
    var clay = kit.mats.clay, net = new InselAdventure.WreckModel.Builder(THREE, kit.r), silk = new InselAdventure.WreckModel.Builder(THREE, kit.r), line = new InselAdventure.WreckModel.Builder(THREE, kit.r), flaps = [];
    /* Net over the cloth, down to the ring. */
    for (i = 0; i < GORES; i++) {
      var a = i / GORES * 6.28319, list = [];
      for (k = 0; k <= 13; k++) { var s = 0.03 + k * 0.05, p = envelopePoint(s, a), c = [mix(TOP[0], MOUTH[0], s), p[1], mix(TOP[2], MOUTH[2], s)]; if (!torn(s, a)) list.push([c[0] + (p[0] - c[0]) * 1.012, p[1] + 0.03, c[2] + (p[2] - c[2]) * 1.012]); }
      list.push([RING[0] + Math.sin(a) * 0.5, RING[1], RING[2] + Math.cos(a) * 0.5]);
      if (i % 5 !== 3) net.pole(list, 0.022, 4, ROPE);
    }
    moving(site, net.mesh(clay).geometry, clay.clone(), wind, give);
    /* Shreds in the branches and round the tear. */
    [[-2.9, 17.0, 7.6, 2.8, 0.5, RED, 0.5], [-4.3, 15.4, 6.8, 2.0, 0.35, CREAM, 0.8], [-6.0, 12.4, -0.2, 2.2, 0.4, RED, 0.3], [5.4, 9.0, 2.6, 1.8, 0.35, CREAM, 0], [6.2, 13.8, 0.4, 2.6, 0.45, RED, 1], [-4.8, 18.0, 3.9, 1.6, 0.3, NAVY, 0.4]].forEach(function (s) { shred.apply(null, [silk, flaps].concat(s)); });
    moving(site, silk.mesh(clay).geometry, site.silk.clone(), wind, function (x, y, z, i) { return [0, 0, flaps[i]]; });
    /* Anchor rope: over a limb, down to the grapnel in the roots. */
    var ay = g(3.4, 3.4); line.pole([RING, [2.6, 7.2, 4.6], [4.4, 8.15, 2.0], [4.5, 7.6, 2.3], [4.2, 4.0, 2.8], [3.7, ay + 0.6, 3.2], [3.4, ay + 0.12, 3.4]], 0.02, 5, ROPE);
    moving(site, line.mesh(clay).geometry, clay.clone(), wind, function (x, y, z) { return [y < 7 ? 0 : smooth(4.4, 0.8, x), 0]; });
    iron.pole([[3.4, ay + 0.14, 3.4], [2.9, ay + 0.10, 2.9]], 0.03, 6, RUST);
    [0, 1, 2, 3].forEach(function (j) { var t = j * 1.571 + 0.5, u = Math.cos(t) * 0.2, v = Math.sin(t) * 0.2; iron.pole([[2.9, ay + 0.10, 2.9], [2.86 + u * 0.7, ay + 0.12 + v * 0.7, 2.86 - u * 0.7], [3.0 + u * 1.2, ay + 0.13 + v * 1.2, 3.0 - u * 1.2]], [0.028, 0.024, 0.004], 5, RUST); });
    /* What fell out: sandbags, chest of the pilot, broken twigs, a hat. */
    [[1.9, 7.9, 1.4], [2.3, 7.3, 0], [-0.5, 8.6, 1.5]].forEach(function (b) { sack(kit, b[0], g(b[0], b[1]) + (b[2] ? 0.13 : -0.03), b[1], 1, b[2]); });
    for (i = 0; i < 11; i++) { var x = -4 + kit.r() * 9, z = 3 + kit.r() * 7, q = kit.r() * 6.28, l = 0.3 + kit.r() * 0.7; wood.pole([[x, g(x, z) + 0.04, z], [x + Math.cos(q) * l, g(x + Math.cos(q) * l, z + Math.sin(q) * l) + 0.09, z + Math.sin(q) * l], [x + Math.cos(q + 0.4) * l * 1.8, g(x + Math.cos(q + 0.4) * l * 1.8, z + Math.sin(q + 0.4) * l * 1.8) + 0.05, z + Math.sin(q + 0.4) * l * 1.8]], [0.045, 0.03, 0.008], 5, [0.34, 0.27, 0.19]); }
    kit.pot(3.5, g(3.5, 6.4) + 0.01, 6.4, 1, [0.30, 0.20, 0.11], { bands: false, profile: [[0.001, 0.01], [0.20, 0], [0.205, 0.015], [0.11, 0.02], [0.105, 0.12], [0.08, 0.145], [0.001, 0.12]] });
    var by = g(-2.9, 6.8); kit.crate(-2.9, by - 0.06, 6.8, 0.62, 0.7, true); site.solid(-2.9, 6.8, 0.3, 0.3, 0.7, by - 1, by + 0.56);
    [[-3.7, 7.4], [-3.4, 7.9], [-2.4, 7.7]].forEach(function (b, j) { kit.pot(b[0], g(b[0], b[1]) + 0.05, b[1], 0.40, [0.07, 0.15, 0.09], { bands: false, tilt: j === 1 ? 0 : 1.5, profile: [[0.001, 0], [0.10, 0], [0.10, 0.36], [0.035, 0.48], [0.035, 0.62], [0.045, 0.63], [0.001, 0.63]] }); });

    site.glade = [0.6, 6.8, 5.0];

    /* The basket hangs from the ring and swings with it. */
    var hang = new THREE.Group(), inside = site.newKit(3107), swing = new Swing(), place = site.place; basket(inside); inside.finish(hang);
    hang.position.fromArray(RING); hang.rotation.set(0.05, 0.25, 0.13, "ZXY"); site.root.add(hang);
    site.signs = [{ text: "AURORA", at: [0, FLOOR + 0.70, 0.716], rot: 0, w: 0.60, h: 0.15, on: hang }];
    /** blow: strength of the wind; dx, dz: where it blows to in the world. */
    site.sway = function (dt, blow, dx, dz) {
      var x = dx * place.uz - dz * place.ux, z = dx * place.ux + dz * place.uz;
      swing.step(dt, blow, x, z);
      wind.uDrag.value.set(swing.drag[0], swing.drag[1], x, z);
      /* The waves run on their own clock: a change of strength must not make them jump. */
      wind.uBlow.value.set(0.12 + blow * 0.85, wind.uBlow.value.y + dt * (0.45 + blow * 0.75));
      hang.position.set(RING[0] + swing.drag[0], RING[1], RING[2] + swing.drag[1]);
      hang.rotation.set(0.05 - swing.angle[1], 0.25 + 0.05 * Math.sin(swing.time * 0.41) * (1 + 2 * blow), 0.13 + swing.angle[0], "ZXY");
    };
  }

  InselAdventure.SiteModels.balloon = balloon;
  InselAdventure.Balloon = { envelopePoint: envelopePoint, torn: torn, give: give, Swing: Swing, FLOOR: RING[1] + FLOOR };
})(typeof window !== "undefined" ? window : globalThis);
