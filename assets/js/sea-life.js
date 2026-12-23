/**
 * Insel Adventure - sea life presentation.
 *
 * Small fish schools, sideways-walking crabs, starfish and shells at
 * real-world size (see SeaLifeRules.SIZES in core.js: all clearly
 * smaller than a coconut gatherable). Fish and the static beach /
 * seabed finds are instanced; crabs are a small pooled set with
 * animated legs near the player. Animals live in habitats sampled
 * around the player (sea, lake and river for fish; beach, rocky
 * shore and shallow seabed for crabs, starfish and shells), stream
 * in and out with distance, and collected static finds respawn after
 * a few game hours, persisted through serializeCollected().
 */
(function (global) {
  "use strict";
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hash2(x, z) {
    var h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  /* ---------- small geometry helpers (vertex-coloured merges) ---------- */
  function colorize(THREE, geo, fn) {
    var p = geo.attributes.position, col = new Float32Array(p.count * 3);
    for (var i = 0; i < p.count; i++) {
      var c = fn(p.getX(i), p.getY(i), p.getZ(i), i);
      col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return geo;
  }
  function solid(THREE, geo, hex) {
    var c = new THREE.Color(hex);
    return colorize(THREE, geo, function () { return [c.r, c.g, c.b]; });
  }
  function mat4(THREE, x, y, z, rx, ry, rz, sx, sy, sz) {
    return new THREE.Matrix4().compose(
      new THREE.Vector3(x || 0, y || 0, z || 0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)),
      new THREE.Vector3(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz));
  }
  /** Merge indexed/non-indexed parts ({geo, matrix}) keeping vertex colours. */
  function mergeParts(THREE, parts) {
    var pos = [], nor = [], col = [], idx = [], base = 0;
    var v = new THREE.Vector3(), nm = new THREE.Matrix3();
    parts.forEach(function (part) {
      var g = part.geo.index ? part.geo : part.geo.toNonIndexed();
      var m = part.matrix || new THREE.Matrix4();
      nm.getNormalMatrix(m);
      var p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color;
      for (var i = 0; i < p.count; i++) {
        v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(m);
        pos.push(v.x, v.y, v.z);
        v.set(n.getX(i), n.getY(i), n.getZ(i)).applyMatrix3(nm).normalize();
        nor.push(v.x, v.y, v.z);
        if (c) col.push(c.getX(i), c.getY(i), c.getZ(i));
        else col.push(1, 1, 1);
      }
      if (g.index) {
        for (var j = 0; j < g.index.count; j++) idx.push(base + g.index.getX(j));
      } else {
        for (var k = 0; k < p.count; k++) idx.push(base + k);
      }
      base += p.count;
    });
    var out = new THREE.BufferGeometry();
    out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    out.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    out.setIndex(idx);
    return out;
  }
  /** Flat fin membrane from 2D points in the Z/Y plane (x = 0). */
  function finGeo(THREE, points, hex) {
    var pos = [], nor = [], idx = [];
    points.forEach(function (pt) { pos.push(0, pt[1], pt[0]); nor.push(1, 0, 0); });
    for (var i = 1; i < points.length - 1; i++) idx.push(0, i, i + 1);
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    return solid(THREE, g, hex);
  }

  /* ---------- animal / find models, unit sized, scaled per instance ---------- */

  /* Fish, length 1 along +Z (head at +0.5). Scaled to 0.12-0.30 m. */
  function fishGeometry(THREE) {
    var body = new THREE.SphereGeometry(0.5, 14, 10);
    var p = body.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      var t = z + 0.5;                       // 0 tail .. 1 head
      var profile = Math.sin(Math.PI * clamp(0.12 + t * 0.82, 0, 1));
      var width = 0.30 * (0.35 + 0.65 * profile) * (t > 0.86 ? 1 - (t - 0.86) * 2.2 : 1);
      var height = 0.52 * (0.30 + 0.70 * profile);
      p.setXYZ(i, x * width * 2, y * height * 2, z);
    }
    body.computeVertexNormals();
    var back = new THREE.Color(0x2e6f7e), belly = new THREE.Color(0xd9e4dd);
    var stripe = new THREE.Color(0xe8b34b), c = new THREE.Color();
    colorize(THREE, body, function (x, y, z) {
      var f = clamp((y + 0.16) / 0.34, 0, 1);
      c.copy(belly).lerp(back, f);
      if (Math.abs(y - 0.01) < 0.035 && z > -0.42 && z < 0.34) c.lerp(stripe, 0.75);
      /* Scale speckle: overlapping arcs along the flank. */
      var sc = 0.90 + 0.14 * Math.sin(z * 46 + Math.abs(y) * 30) *
        Math.sin(Math.atan2(y, x + 0.0001) * 7 + z * 20);
      return [c.r * sc, c.g * sc, c.b * sc];
    });
    var parts = [{ geo: body }];
    /* Forked tail fin. */
    parts.push({ geo: finGeo(THREE,
      [[-0.46, 0], [-0.74, 0.24], [-0.66, 0.03], [-0.66, -0.03], [-0.74, -0.24]], 0x7fb3ad) });
    /* Dorsal and anal fins. */
    parts.push({ geo: finGeo(THREE, [[0.16, 0.20], [-0.05, 0.34], [-0.30, 0.13]], 0x4d8b96) });
    parts.push({ geo: finGeo(THREE, [[-0.08, -0.20], [-0.30, -0.30], [-0.38, -0.10]], 0x9fc4bd) });
    /* Pectoral fins, angled out from behind the gills. */
    [-1, 1].forEach(function (side) {
      var fin = finGeo(THREE, [[0, 0], [-0.20, -0.05], [-0.24, -0.16]], 0xa8cbc2);
      parts.push({ geo: fin, matrix: mat4(THREE, side * 0.10, -0.06, 0.24, 0, side * 0.85, side * 0.35) });
      /* Eye with a pale glint. */
      var eye = solid(THREE, new THREE.SphereGeometry(0.042, 8, 6), 0x10181c);
      parts.push({ geo: eye, matrix: mat4(THREE, side * 0.105, 0.07, 0.36) });
      var glint = solid(THREE, new THREE.SphereGeometry(0.014, 6, 5), 0xf4fbff);
      parts.push({ geo: glint, matrix: mat4(THREE, side * 0.135, 0.095, 0.385) });
    });
    return mergeParts(THREE, parts);
  }

  /* Crab body, shell width 1 along X, facing +Z. Claws and legs are
     separate pivoted meshes so they can move. */
  function crabBodyGeometry(THREE) {
    var shell = new THREE.SphereGeometry(0.5, 16, 10);
    var p = shell.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      var flat = y < 0 ? y * 0.35 : y * 0.62;
      /* Slightly heart-shaped carapace, wider at the front. */
      var widen = 1 + 0.10 * clamp(z * 2, -1, 1);
      p.setXYZ(i, x * widen, flat + 0.10, z * 0.74);
    }
    shell.computeVertexNormals();
    var dark = new THREE.Color(0x6e3b26), sand = new THREE.Color(0xb98a5a);
    var rust = new THREE.Color(0xa3542f), c = new THREE.Color();
    colorize(THREE, shell, function (x, y, z) {
      var mottle = 0.5 + 0.5 * Math.sin(x * 26 + z * 18) * Math.sin(z * 34 - x * 12);
      c.copy(dark).lerp(sand, mottle * 0.55);
      if (y > 0.20) c.lerp(rust, 0.45);
      /* Carapace grooves. */
      var groove = Math.abs(Math.sin(z * 16 + Math.abs(x) * 6));
      var f = 0.86 + 0.14 * groove;
      return [c.r * f, c.g * f, c.b * f];
    });
    var parts = [{ geo: shell }];
    /* Front teeth along the carapace rim. */
    for (var t = -3; t <= 3; t++) {
      var tooth = solid(THREE, new THREE.ConeGeometry(0.028, 0.09, 5), 0x8a5a38);
      parts.push({ geo: tooth, matrix: mat4(THREE, t * 0.11, 0.10, 0.38 - Math.abs(t) * 0.018, Math.PI / 2.3, 0, 0) });
    }
    /* Eye stalks with dark eyes. */
    [-1, 1].forEach(function (side) {
      var stalk = solid(THREE, new THREE.CylinderGeometry(0.016, 0.022, 0.16, 6), 0x7a4a2e);
      parts.push({ geo: stalk, matrix: mat4(THREE, side * 0.10, 0.24, 0.34, -0.5, 0, side * -0.25) });
      var eye = solid(THREE, new THREE.SphereGeometry(0.038, 8, 6), 0x14100c);
      parts.push({ geo: eye, matrix: mat4(THREE, side * 0.13, 0.32, 0.40) });
      /* Mouthparts. */
      var mouth = solid(THREE, new THREE.ConeGeometry(0.05, 0.14, 6), 0x9a6a42);
      parts.push({ geo: mouth, matrix: mat4(THREE, side * 0.07, 0.02, 0.38, Math.PI / 1.8, 0, side * 0.3) });
    });
    return mergeParts(THREE, parts);
  }
  /* One claw, pivot at the shoulder, reaching forward (+Z) and out. */
  function crabClawGeometry(THREE, side) {
    var arm = solid(THREE, new THREE.CylinderGeometry(0.055, 0.075, 0.34, 7), 0x8a4f30);
    var palm = new THREE.SphereGeometry(0.13, 10, 8);
    var pp = palm.attributes.position;
    for (var i = 0; i < pp.count; i++) {
      pp.setXYZ(i, pp.getX(i) * 0.72, pp.getY(i) * 0.62, pp.getZ(i) * 1.25);
    }
    palm.computeVertexNormals();
    solid(THREE, palm, 0xb05c33);
    var fixed = solid(THREE, new THREE.ConeGeometry(0.055, 0.30, 7), 0xc47a45);
    var movable = solid(THREE, new THREE.ConeGeometry(0.045, 0.26, 7), 0xd08a50);
    return mergeParts(THREE, [
      { geo: arm, matrix: mat4(THREE, side * 0.10, 0.02, 0.14, Math.PI / 2.4, 0, side * -0.5) },
      { geo: palm, matrix: mat4(THREE, side * 0.22, 0.06, 0.34, 0, side * -0.25, 0) },
      { geo: fixed, matrix: mat4(THREE, side * 0.20, 0.03, 0.58, Math.PI / 2, 0, 0, 1, 1, 0.55) },
      { geo: movable, matrix: mat4(THREE, side * 0.27, 0.10, 0.56, Math.PI / 2.15, side * -0.30, 0, 1, 1, 0.55) }
    ]);
  }
  /* One walking leg, pivot at the hip, reaching out along +X (mirrored
     by negative scale for the left side). Two segments and a point. */
  function crabLegGeometry(THREE) {
    var upper = solid(THREE, new THREE.CylinderGeometry(0.026, 0.036, 0.42, 6), 0x7a452a);
    var lower = solid(THREE, new THREE.CylinderGeometry(0.014, 0.026, 0.44, 6), 0x96603a);
    var tip = solid(THREE, new THREE.ConeGeometry(0.016, 0.14, 5), 0x5f3820);
    return mergeParts(THREE, [
      { geo: upper, matrix: mat4(THREE, 0.19, 0.10, 0, 0, 0, -1.05) },
      { geo: lower, matrix: mat4(THREE, 0.47, -0.02, 0, 0, 0, 0.55) },
      { geo: tip, matrix: mat4(THREE, 0.60, -0.20, 0, 0, 0, 2.75) }
    ]);
  }

  /* Starfish, diameter 1, lying in the XZ plane. Pale vertex colours;
     the instance tint gives orange / red / purple variants. */
  function starfishGeometry(THREE) {
    var shape = new THREE.Shape();
    var steps = 100;
    for (var i = 0; i <= steps; i++) {
      var a = i / steps * Math.PI * 2;
      var arm = Math.pow(Math.abs(Math.cos(a * 2.5)), 0.62);
      var r = 0.16 + 0.34 * arm;
      var x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
    var geo = new THREE.ExtrudeGeometry(shape,
      { depth: 0.07, bevelEnabled: true, bevelThickness: 0.055, bevelSize: 0.045, bevelSegments: 2, steps: 1 });
    geo.rotateX(-Math.PI / 2);
    var p = geo.attributes.position;
    for (var j = 0; j < p.count; j++) {
      var px = p.getX(j), pz = p.getZ(j);
      var d = Math.hypot(px, pz);
      /* Arms taper and droop slightly at the tips. */
      p.setY(j, p.getY(j) * (1 - clamp(d * 1.1, 0, 0.55)) + 0.02);
    }
    geo.computeVertexNormals();
    colorize(THREE, geo, function (x, y, z) {
      var speckle = 0.82 + 0.18 * Math.sin(x * 60) * Math.sin(z * 54);
      var centre = clamp(1 - Math.hypot(x, z) * 1.6, 0, 1);
      var f = speckle * (0.88 + centre * 0.20);
      return [f, f * 0.94, f * 0.86];
    });
    var parts = [{ geo: geo }];
    /* Tubercles along each arm and the central disc. */
    for (var armI = 0; armI < 5; armI++) {
      var ang = armI / 5 * Math.PI * 2;
      for (var k = 1; k <= 4; k++) {
        var rr = 0.10 + k * 0.085;
        var bump = solid(THREE, new THREE.SphereGeometry(0.030 - k * 0.004, 7, 5), 0xf6ead8);
        parts.push({ geo: bump, matrix: mat4(THREE,
          Math.cos(ang) * rr, 0.085 - k * 0.012, Math.sin(ang) * rr, 0, 0, 0, 1, 0.62, 1) });
      }
    }
    var centreBump = solid(THREE, new THREE.SphereGeometry(0.045, 8, 6), 0xf6ead8);
    parts.push({ geo: centreBump, matrix: mat4(THREE, 0, 0.10, 0, 0, 0, 0, 1, 0.6, 1) });
    return mergeParts(THREE, parts);
  }

  /* Spiral shell (conch-like), length 1 along Z. */
  function spiralShellGeometry(THREE) {
    var parts = [];
    var turns = 16;
    for (var i = 0; i < turns; i++) {
      var t = i / (turns - 1);
      var a = t * Math.PI * 4.6;
      var rad = 0.30 * (1 - t * 0.82);
      var ball = new THREE.SphereGeometry(0.30 * (1 - t * 0.72) + 0.03, 9, 7);
      var band = 0.78 + 0.22 * Math.sin(t * 34);
      colorize(THREE, ball, function () { return [band, band * 0.92, band * 0.82]; });
      parts.push({ geo: ball, matrix: mat4(THREE,
        Math.cos(a) * rad * 0.55, 0.16 + Math.sin(a) * rad * 0.30,
        -0.42 + t * 0.78, 0, 0, 0, 1, 0.88, 1.18) });
    }
    /* Aperture: dark opening at the wide end. */
    var mouth = solid(THREE, new THREE.CircleGeometry(0.20, 12), 0x4a3226);
    parts.push({ geo: mouth, matrix: mat4(THREE, 0.02, 0.15, -0.60, 0.25, Math.PI, 0, 0.78, 1.15, 1) });
    var lip = solid(THREE, new THREE.TorusGeometry(0.20, 0.035, 7, 14), 0xf2e2cc);
    parts.push({ geo: lip, matrix: mat4(THREE, 0.02, 0.15, -0.59, 0.25, 0, 0, 0.78, 1.15, 1) });
    return mergeParts(THREE, parts);
  }
  /* Bivalve shell, width 1, ridged fan lying in the XZ plane. */
  function bivalveShellGeometry(THREE) {
    var geo = new THREE.SphereGeometry(0.5, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
    var p = geo.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      var ang = Math.atan2(z, x);
      var ridge = 1 + 0.055 * Math.sin(ang * 22);
      p.setXYZ(i, x * ridge, y * 0.42, z * 0.86 * ridge);
    }
    geo.computeVertexNormals();
    colorize(THREE, geo, function (x, y, z) {
      var ring = 0.80 + 0.20 * Math.sin(Math.hypot(x, z) * 42);
      return [ring, ring * 0.93, ring * 0.85];
    });
    var hinge = solid(THREE, new THREE.BoxGeometry(0.20, 0.07, 0.10), 0xcbb59a);
    return mergeParts(THREE, [
      { geo: geo },
      { geo: hinge, matrix: mat4(THREE, 0, 0.03, -0.40) }
    ]);
  }

  /* ---------- the living system ---------- */
  function create(THREE, opts) {
    var scene = opts.scene;
    var groundH = opts.groundH, waterLevelAt = opts.waterLevelAt;
    var waterDepthAt = opts.waterDepthAt, coastDist = opts.coastDist;
    var riverInfo = opts.riverInfo, inLake = opts.inLake, slopeAt = opts.slopeAt;
    var spawn = opts.spawn;
    var quality = opts.software ? "low" : (opts.quality || "medium");
    var rngState = 987654321;
    function rnd() {
      rngState = rngState + 0x6D2B79F5 | 0;
      var t = Math.imul(rngState ^ rngState >>> 15, 1 | rngState);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }
    function range(a, b) { return a + rnd() * (b - a); }

    var root = new THREE.Group();
    scene.add(root);
    var nowHours = 0;
    var collected = {};        // static find id -> respawn time (abs. game hours)

    /* ----- fish: one InstancedMesh, tail bend in the vertex shader ----- */
    var MAX_FISH = 110;
    var fishUniforms = { uTime: { value: 0 } };
    var fishGeo = fishGeometry(THREE);
    var fishPhase = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FISH), 1);
    fishGeo.setAttribute("aPhase", fishPhase);
    var fishMat = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.38, metalness: 0.35, side: THREE.DoubleSide
    });
    fishMat.onBeforeCompile = function (shader) {
      shader.uniforms.uTime = fishUniforms.uTime;
      shader.vertexShader = "attribute float aPhase;\nuniform float uTime;\n" +
        shader.vertexShader.replace("#include <begin_vertex>",
          "#include <begin_vertex>\n" +
          "float tailAmt = 1.0 - smoothstep(-0.55, 0.25, position.z);\n" +
          "transformed.x += sin(uTime * 8.5 + aPhase - position.z * 4.5) * 0.085 * tailAmt;\n" +
          "transformed.x += sin(uTime * 8.5 + aPhase) * 0.012;");
    };
    var fishMesh = new THREE.InstancedMesh(fishGeo, fishMat, MAX_FISH);
    fishMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    fishMesh.frustumCulled = false;
    root.add(fishMesh);
    var fishTints = [0xffffff, 0xbfe3e0, 0xf2d8a0, 0xa9c8e8, 0xf0b8a0, 0xcfe8b8];
    var schools = [];
    function schoolCounts() {
      return quality === "low" ? { schools: 6, singles: 4, crabs: 7 }
        : quality === "high" ? { schools: 12, singles: 8, crabs: 13 }
        : { schools: 9, singles: 6, crabs: 10 };
    }
    function waterPointNear(cx, cz, minR, maxR, minDepth, maxDepth) {
      for (var i = 0; i < 42; i++) {
        var a = rnd() * Math.PI * 2;
        var r = minR + Math.sqrt(rnd()) * (maxR - minR);
        var x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        var depth = waterDepthAt(x, z);
        if (depth >= minDepth && depth <= maxDepth) return { x: x, z: z, depth: depth };
      }
      return null;
    }
    function makeSchool(cx, cz, single) {
      var spot = waterPointNear(cx, cz, 6, 78, single ? 0.35 : 0.5, 11);
      if (!spot) return null;
      var n = single ? 1 : 5 + Math.floor(rnd() * 5);
      var fish = [];
      for (var i = 0; i < n; i++) {
        fish.push({
          angle: rnd() * Math.PI * 2,
          radius: single ? 0 : range(0.5, 2.6),
          yOff: range(-0.5, 0.25),
          length: range(0.12, 0.30),
          phase: rnd() * Math.PI * 2,
          tint: fishTints[Math.floor(rnd() * fishTints.length)],
          hiddenUntil: 0, x: spot.x, y: -1, z: spot.z, heading: 0
        });
      }
      return {
        x: spot.x, z: spot.z, heading: rnd() * Math.PI * 2,
        speed: range(0.32, 0.55), turnSeed: rnd() * 100,
        fleeX: 0, fleeZ: 0, fleeUntil: 0, fish: fish, single: !!single
      };
    }
    function rebuildSchools(cx, cz) {
      schools = [];
      var counts = schoolCounts();
      var i, s;
      for (i = 0; i < counts.schools; i++) {
        s = makeSchool(cx, cz, false); if (s) schools.push(s);
      }
      for (i = 0; i < counts.singles; i++) {
        s = makeSchool(cx, cz, true); if (s) schools.push(s);
      }
    }
    rebuildSchools(spawn.x, spawn.z);

    /* ----- crabs: pooled groups with animated legs and claws ----- */
    var crabMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05 });
    var crabBodyGeo = crabBodyGeometry(THREE);
    var crabClawGeoL = crabClawGeometry(THREE, -1);
    var crabClawGeoR = crabClawGeometry(THREE, 1);
    var crabLegGeo = crabLegGeometry(THREE);
    var crabs = [];
    function shorePointNear(cx, cz, minR, maxR) {
      for (var i = 0; i < 46; i++) {
        var a = rnd() * Math.PI * 2;
        var r = minR + Math.sqrt(rnd()) * (maxR - minR);
        var x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        var h = groundH(x, z), depth = waterDepthAt(x, z);
        var coastal = coastDist(x, z) > 0.90 && coastDist(x, z) < 1.05;
        var lakeShore = inLake(x, z, 26);
        if ((coastal || lakeShore) && h > -1.6 && h < 1.9 &&
            depth < 2.6 && slopeAt(x, z) < 0.75) return { x: x, z: z };
      }
      return null;
    }
    function makeCrab(cx, cz) {
      var spot = shorePointNear(cx, cz, 4, 66);
      var group = new THREE.Group();
      var body = new THREE.Mesh(crabBodyGeo, crabMat);
      body.castShadow = true;
      group.add(body);
      var clawL = new THREE.Mesh(crabClawGeoL, crabMat);
      var clawR = new THREE.Mesh(crabClawGeoR, crabMat);
      clawL.position.set(-0.34, 0.06, 0.26);
      clawR.position.set(0.34, 0.06, 0.26);
      group.add(clawL); group.add(clawR);
      var legs = [];
      [-1, 1].forEach(function (side) {
        for (var i = 0; i < 4; i++) {
          var leg = new THREE.Mesh(crabLegGeo, crabMat);
          leg.position.set(side * 0.42, 0.10, 0.24 - i * 0.17);
          leg.scale.x = side;
          leg.rotation.y = side * (0.55 - i * 0.36);
          group.add(leg);
          legs.push({ mesh: leg, side: side, index: i, baseYaw: leg.rotation.y });
        }
      });
      var width = range(0.08, 0.16);
      group.scale.setScalar(width);
      root.add(group);
      return {
        group: group, clawL: clawL, clawR: clawR, legs: legs,
        x: spot ? spot.x : cx, z: spot ? spot.z : cz,
        active: !!spot, heading: rnd() * Math.PI * 2,
        state: "pause", stateUntil: range(0.5, 3), phase: rnd() * 10,
        width: width, respawnAt: 0, speedNow: 0
      };
    }
    function rebuildCrabs(cx, cz) {
      crabs.forEach(function (c) { root.remove(c.group); });
      crabs = [];
      var n = schoolCounts().crabs;
      for (var i = 0; i < n; i++) crabs.push(makeCrab(cx, cz));
    }
    rebuildCrabs(spawn.x, spawn.z);

    /* ----- static finds: starfish and shells, instanced ----- */
    var findMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.08 });
    var shellMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.12 });
    var starMesh = new THREE.InstancedMesh(starfishGeometry(THREE), findMat, 110);
    var spiralMesh = new THREE.InstancedMesh(spiralShellGeometry(THREE), shellMat, 80);
    var bivalveMesh = new THREE.InstancedMesh(bivalveShellGeometry(THREE), shellMat, 80);
    [starMesh, spiralMesh, bivalveMesh].forEach(function (m) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.castShadow = true;
      root.add(m);
    });
    var starTints = [0xe8762c, 0xd94f30, 0x9a5aa8, 0xe8a13a, 0xc24a6a];
    var shellTints = [0xf2e2cc, 0xe8c8b0, 0xd9a88a, 0xf0d8d8, 0xc8b8e0, 0xe8dcc0];
    var CELL = 26;
    var cellCache = {};
    var activeFinds = [];
    var findsDirty = true;
    var lastCellKey = "";

    function classifyFind(x, z) {
      var h = groundH(x, z);
      var depth = waterDepthAt(x, z);
      var cd = coastDist(x, z);
      var lake = inLake(x, z, 30);
      var slope = slopeAt(x, z);
      if (depth > 0.25 && depth < 7.5 && (cd > 0.90 || lake)) {
        return slope > 0.4 ? "rocky" : "shallow";
      }
      if (h >= 0.10 && h < 1.8 && slope < 0.42 && (cd > 0.93 && cd < 1.012 || lake)) {
        return "beach";
      }
      if (h >= -0.6 && h < 1.3 && slope >= 0.42 && slope < 0.9 && cd > 0.93) {
        return "rocky";
      }
      return null;
    }
    function generateCell(cx, cz) {
      var key = cx + "," + cz;
      if (cellCache[key]) return cellCache[key];
      var items = [];
      var centreX = (cx + 0.5) * CELL, centreZ = (cz + 0.5) * CELL;
      var cd = coastDist(centreX, centreZ);
      var nearWater = (cd > 0.86 && cd < 1.10) || inLake(centreX, centreZ, 70);
      if (!nearWater) {
        var ri = riverInfo(centreX, centreZ);
        nearWater = !!(ri && !ri.dry && ri.dist < 70);
      }
      if (nearWater) {
        var seed = (cx * 73856093) ^ (cz * 19349663) ^ 0x51ab;
        var local = seed | 0;
        function lrnd() {
          local = local + 0x6D2B79F5 | 0;
          var t = Math.imul(local ^ local >>> 15, 1 | local);
          t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
          return ((t ^ t >>> 14) >>> 0) / 4294967296;
        }
        for (var i = 0; i < 16 && items.length < 6; i++) {
          var x = cx * CELL + lrnd() * CELL;
          var z = cz * CELL + lrnd() * CELL;
          var habitat = classifyFind(x, z);
          if (!habitat) continue;
          var accept = habitat === "beach" ? 0.62 : habitat === "shallow" ? 0.5 : 0.42;
          if (lrnd() > accept) continue;
          var roll = lrnd();
          var type = habitat === "beach"
            ? (roll < 0.62 ? "shell" : "starfish")
            : habitat === "rocky"
              ? (roll < 0.55 ? "starfish" : "shell")
              : (roll < 0.48 ? "starfish" : "shell");
          items.push({
            id: "c" + cx + "," + cz + "," + i,
            type: type,
            variant: lrnd() < 0.5 ? "spiral" : "bivalve",
            x: x, z: z, y: groundH(x, z),
            rot: lrnd() * Math.PI * 2,
            size: type === "starfish" ? 0.08 + lrnd() * 0.07 : 0.03 + lrnd() * 0.06,
            tint: type === "starfish"
              ? starTints[Math.floor(lrnd() * starTints.length)]
              : shellTints[Math.floor(lrnd() * shellTints.length)],
            habitat: habitat
          });
        }
      }
      cellCache[key] = items;
      return items;
    }
    /* Guaranteed finds on the starting beach so the first shore walk
       already shows shells, a starfish and shallow-water life. */
    var spawnFinds = [];
    (function seedSpawnFinds() {
      var wanted = [
        { type: "shell", habitat: "beach" }, { type: "shell", habitat: "beach" },
        { type: "starfish", habitat: "beach" }, { type: "shell", habitat: "beach" },
        { type: "starfish", habitat: "shallow" }, { type: "shell", habitat: "shallow" },
        { type: "starfish", habitat: "shallow" }
      ];
      var placed = [];
      wanted.forEach(function (want, idx) {
        for (var i = 0; i < 260; i++) {
          var a = range(-0.9, 0.9) + Math.PI / 2;      // toward the sea (+Z)
          var r = range(5, want.habitat === "beach" ? 34 : 52);
          var x = spawn.x + Math.cos(a) * r + range(-9, 9);
          var z = spawn.z + Math.sin(a) * r;
          if (classifyFind(x, z) !== want.habitat) continue;
          var tooClose = placed.some(function (p) {
            return Math.hypot(p.x - x, p.z - z) < 3.2;
          });
          if (tooClose) continue;
          var item = {
            id: "spawn" + idx, type: want.type,
            variant: idx % 2 ? "bivalve" : "spiral",
            x: x, z: z, y: groundH(x, z), rot: rnd() * Math.PI * 2,
            size: want.type === "starfish" ? range(0.10, 0.14) : range(0.05, 0.085),
            tint: want.type === "starfish"
              ? starTints[idx % starTints.length]
              : shellTints[idx % shellTints.length],
            habitat: want.habitat
          };
          placed.push(item);
          spawnFinds.push(item);
          break;
        }
      });
    })();

    var _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
    var _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
    var _col = new THREE.Color();
    function refreshFinds(px, pz) {
      var cellX = Math.floor(px / CELL), cellZ = Math.floor(pz / CELL);
      var key = cellX + "," + cellZ;
      if (!findsDirty && key === lastCellKey) return;
      lastCellKey = key;
      findsDirty = false;
      activeFinds = [];
      for (var gx = cellX - 2; gx <= cellX + 2; gx++) {
        for (var gz = cellZ - 2; gz <= cellZ + 2; gz++) {
          generateCell(gx, gz).forEach(function (item) { activeFinds.push(item); });
        }
      }
      spawnFinds.forEach(function (item) {
        if (Math.hypot(item.x - px, item.z - pz) < 85) activeFinds.push(item);
      });
      var counts = { starfish: 0, spiral: 0, bivalve: 0 };
      activeFinds.forEach(function (item) {
        item.available = !(collected[item.id] > nowHours);
        if (!item.available) return;
        var mesh, slot;
        if (item.type === "starfish") { mesh = starMesh; slot = counts.starfish++; }
        else if (item.variant === "spiral") { mesh = spiralMesh; slot = counts.spiral++; }
        else { mesh = bivalveMesh; slot = counts.bivalve++; }
        if (slot >= mesh.instanceMatrix.count) return;
        var sink = item.type === "shell" && item.variant === "bivalve" ? 0.004 : 0.008;
        _e.set(0, item.rot, 0);
        _q.setFromEuler(_e);
        _v.set(item.x, item.y + sink, item.z);
        _s.setScalar(item.size);
        _m.compose(_v, _q, _s);
        mesh.setMatrixAt(slot, _m);
        mesh.setColorAt(slot, _col.setHex(item.tint));
        item.slot = slot;
      });
      starMesh.count = Math.min(counts.starfish, 110);
      spiralMesh.count = Math.min(counts.spiral, 80);
      bivalveMesh.count = Math.min(counts.bivalve, 80);
      [starMesh, spiralMesh, bivalveMesh].forEach(function (m) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      });
    }

    /* ----- bubbles and light rays while diving ----- */
    var BUBBLES = 90;
    var bubblePos = new Float32Array(BUBBLES * 3);
    var bubbleVel = new Float32Array(BUBBLES);
    for (var bi = 0; bi < BUBBLES; bi++) {
      bubblePos[bi * 3 + 1] = -50;
      bubbleVel[bi] = range(0.5, 1.1);
    }
    var bubbleGeo = new THREE.BufferGeometry();
    bubbleGeo.setAttribute("position", new THREE.BufferAttribute(bubblePos, 3));
    var bubbles = new THREE.Points(bubbleGeo, new THREE.PointsMaterial({
      color: 0xdff4ff, size: 0.055, transparent: true, opacity: 0.75,
      depthWrite: false
    }));
    bubbles.frustumCulled = false;
    bubbles.visible = false;
    root.add(bubbles);
    var rays = new THREE.Group();
    var rayMat = new THREE.MeshBasicMaterial({
      color: 0xbfe8d8, transparent: true, opacity: 0.10,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    for (var ri2 = 0; ri2 < 6; ri2++) {
      var ray = new THREE.Mesh(new THREE.PlaneGeometry(range(0.8, 1.8), 14), rayMat);
      ray.position.set(range(-9, 9), 3, range(-9, 9));
      ray.rotation.set(0.32, rnd() * Math.PI, 0.18);
      rays.add(ray);
    }
    rays.visible = false;
    root.add(rays);

    /* ---------- behaviour ---------- */
    var streamTimer = 0;
    var lastPlayer = { x: spawn.x, z: spawn.z };

    function steerSchool(school, dt, t, player) {
      var fleeing = t < school.fleeUntil;
      var dx = school.x - school.fleeX, dz = school.z - school.fleeZ;
      var playerDist = Math.hypot(school.x - player.x, school.z - player.z);
      if (!fleeing && player.swimming && playerDist < 3.4) {
        school.fleeX = player.x; school.fleeZ = player.z;
        school.fleeUntil = t + 1.6;
        fleeing = true;
        dx = school.x - player.x; dz = school.z - player.z;
      }
      var desired = school.heading + Math.sin(t * 0.35 + school.turnSeed) * 0.35 * dt * 3;
      if (fleeing) desired = Math.atan2(dx, dz);
      /* Stay in swimmable water: probe ahead, steer to the deepest
         of the sampled headings when it gets too shallow, and back
         toward the shallows when it gets very deep. */
      var aheadX = school.x + Math.sin(desired) * 4.5;
      var aheadZ = school.z + Math.cos(desired) * 4.5;
      var aheadDepth = waterDepthAt(aheadX, aheadZ);
      if (aheadDepth < 0.7 || aheadDepth > 13) {
        var best = null, bestScore = -1e9;
        for (var k = 0; k < 8; k++) {
          var h = k / 8 * Math.PI * 2;
          var px = school.x + Math.sin(h) * 5, pz = school.z + Math.cos(h) * 5;
          var d = waterDepthAt(px, pz);
          var score = -Math.abs(d - 2.6) - Math.abs(((h - desired + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * 0.4;
          if (d > 0.7 && score > bestScore) { bestScore = score; best = h; }
        }
        if (best != null) desired = best;
      }
      var diff = ((desired - school.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      school.heading += clamp(diff, -1.6 * dt, 1.6 * dt);
      school.turnRate = diff;
      var speed = fleeing ? 2.3 : school.speed;
      school.x += Math.sin(school.heading) * speed * dt;
      school.z += Math.cos(school.heading) * speed * dt;
      school.speedNow = speed;
    }

    function updateFish(dt, t, player) {
      fishUniforms.uTime.value = t;
      var slot = 0;
      schools.forEach(function (school) {
        var distToPlayer = Math.hypot(school.x - player.x, school.z - player.z);
        if (distToPlayer > 95) return;
        steerSchool(school, dt, t, player);
        var wl = waterLevelAt(school.x, school.z);
        school.fish.forEach(function (fish) {
          if (slot >= MAX_FISH) return;
          fish.angle += dt * 0.22;
          var ox = Math.cos(fish.angle) * fish.radius;
          var oz = Math.sin(fish.angle) * fish.radius;
          var fx = school.x + ox, fz = school.z + oz;
          var ground = groundH(fx, fz);
          var surface = waterLevelAt(fx, fz);
          var fy = surface - 0.38 + fish.yOff +
            Math.sin(t * 1.7 + fish.phase) * 0.08;
          fy = clamp(fy, ground + 0.16, surface - 0.14);
          if (surface - ground < 0.35) fy = Math.min(ground + 0.14, surface - 0.10);
          fish.x = fx; fish.y = fy; fish.z = fz;
          fish.heading = school.heading +
            Math.atan2(Math.cos(fish.angle), -Math.sin(fish.angle)) * 0.18;
          var hidden = t < fish.hiddenUntil;
          _e.set(clamp((school.speedNow - 0.5) * 0.05, -0.1, 0.22),
            fish.heading, clamp(-(school.turnRate || 0) * 0.35, -0.5, 0.5), "YXZ");
          _q.setFromEuler(_e);
          _v.set(fx, fy, fz);
          _s.setScalar(hidden ? 0.0001 : fish.length);
          _m.compose(_v, _q, _s);
          fishMesh.setMatrixAt(slot, _m);
          fishMesh.setColorAt(slot, _col.setHex(fish.tint));
          fishPhase.setX(slot, fish.phase);
          fish.slot = slot;
          slot++;
        });
      });
      fishMesh.count = slot;
      fishMesh.instanceMatrix.needsUpdate = true;
      if (fishMesh.instanceColor) fishMesh.instanceColor.needsUpdate = true;
      fishPhase.needsUpdate = true;
    }

    function updateCrabs(dt, t, player) {
      crabs.forEach(function (crab) {
        if (!crab.active) {
          crab.group.visible = false;
          if (t > crab.respawnAt) {
            var spot = shorePointNear(player.x, player.z, 14, 60);
            if (spot) {
              crab.x = spot.x; crab.z = spot.z; crab.active = true;
              crab.state = "pause"; crab.stateUntil = t + range(0.5, 2.5);
            } else crab.respawnAt = t + 4;
          }
          return;
        }
        var dist = Math.hypot(crab.x - player.x, crab.z - player.z);
        if (dist > 92) {
          var near = shorePointNear(player.x, player.z, 18, 62);
          if (near) { crab.x = near.x; crab.z = near.z; }
          else { crab.active = false; crab.respawnAt = t + 3; crab.group.visible = false; return; }
          dist = Math.hypot(crab.x - player.x, crab.z - player.z);
        }
        var fleeing = dist < 2.3;
        if (fleeing) {
          crab.state = "flee";
          crab.stateUntil = t + 0.9;
        } else if (t > crab.stateUntil) {
          crab.state = crab.state === "walk" ? "pause" : "walk";
          crab.stateUntil = t + (crab.state === "walk" ? range(1.2, 3.4) : range(0.6, 2.6));
          if (crab.state === "walk") crab.heading += range(-1.1, 1.1);
        }
        var speed = crab.state === "flee" ? 0.85 : crab.state === "walk" ? 0.22 : 0;
        crab.speedNow = speed;
        if (speed > 0) {
          /* Crabs scuttle sideways: movement is perpendicular to the
             way the carapace and claws face. */
          var moveHeading = crab.heading + Math.PI / 2;
          if (fleeing) {
            var away = Math.atan2(crab.x - player.x, crab.z - player.z);
            var sideA = crab.heading + Math.PI / 2;
            var sideB = crab.heading - Math.PI / 2;
            var diffA = Math.abs(((sideA - away + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
            var diffB = Math.abs(((sideB - away + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
            moveHeading = diffA < diffB ? sideA : sideB;
            crab.heading += clamp(((away - crab.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI,
              -2.2 * dt, 2.2 * dt) * 0.6;
          }
          var nx = crab.x + Math.sin(moveHeading) * speed * dt;
          var nz = crab.z + Math.cos(moveHeading) * speed * dt;
          var nh = groundH(nx, nz), nd = waterDepthAt(nx, nz);
          if (nh < 2.0 && nd < 3.0 && slopeAt(nx, nz) < 0.85) {
            crab.x = nx; crab.z = nz;
          } else {
            crab.heading += Math.PI * 0.7;
            crab.state = "pause"; crab.stateUntil = t + range(0.4, 1.2);
          }
        }
        var ground = groundH(crab.x, crab.z);
        var bob = speed > 0 ? Math.abs(Math.sin(t * 13 + crab.phase)) * 0.012 : 0;
        crab.group.position.set(crab.x, ground + 0.012 + bob, crab.z);
        crab.group.rotation.set(0, crab.heading,
          speed > 0 ? Math.sin(t * 13 + crab.phase) * 0.05 : 0);
        crab.group.visible = true;
        /* Legs step in alternating tetrapods; claws rise when fleeing. */
        var legAmp = clamp(speed * 2.4, 0, 1);
        var detailed = dist < 40;
        crab.legs.forEach(function (leg) {
          leg.mesh.visible = detailed;
          if (!detailed) return;
          var phase = t * (6 + speed * 16) + crab.phase +
            (leg.index % 2 ? Math.PI : 0) + (leg.side > 0 ? Math.PI * 0.5 : 0);
          leg.mesh.rotation.y = leg.baseYaw + Math.sin(phase) * 0.34 * legAmp;
          leg.mesh.rotation.z = Math.max(0, Math.cos(phase)) * 0.20 * legAmp * leg.side;
        });
        var clawRaise = fleeing ? -0.85 : Math.sin(t * 1.4 + crab.phase) * 0.08;
        crab.clawL.rotation.x += (clawRaise - crab.clawL.rotation.x) * Math.min(1, dt * 8);
        crab.clawR.rotation.x = crab.clawL.rotation.x;
      });
    }

    function updateBubbles(dt, t, player) {
      var diving = !!player.diving;
      bubbles.visible = diving;
      rays.visible = diving;
      if (!diving) return;
      rays.position.set(player.x, waterLevelAt(player.x, player.z) - 5, player.z);
      rayMat.opacity = 0.07 + 0.04 * Math.sin(t * 0.8);
      for (var i = 0; i < BUBBLES; i++) {
        var y = bubblePos[i * 3 + 1];
        if (y < -40 || y > waterLevelAt(player.x, player.z) - 0.1) {
          bubblePos[i * 3] = player.x + range(-0.35, 0.35);
          bubblePos[i * 3 + 1] = player.y + range(0.9, 1.5);
          bubblePos[i * 3 + 2] = player.z + range(-0.35, 0.35);
        } else {
          bubblePos[i * 3 + 1] = y + bubbleVel[i] * dt;
          bubblePos[i * 3] += Math.sin(t * 6 + i) * dt * 0.12;
        }
      }
      bubbleGeo.attributes.position.needsUpdate = true;
    }

    function update(dt, t, player) {
      lastPlayer = player;
      /* Respawned static finds reappear without a cell change. */
      var anyExpired = false;
      Object.keys(collected).forEach(function (id) {
        if (collected[id] <= nowHours) { delete collected[id]; anyExpired = true; }
      });
      if (anyExpired) findsDirty = true;
      refreshFinds(player.x, player.z);
      streamTimer -= dt;
      if (streamTimer <= 0) {
        streamTimer = 1.6;
        /* Keep life around the player: relocate far schools to water
           near the player when there is any, drop them otherwise. */
        schools.forEach(function (school) {
          if (Math.hypot(school.x - player.x, school.z - player.z) > 95) {
            var spot = waterPointNear(player.x, player.z, 10, 72, 0.5, 11);
            if (spot) { school.x = spot.x; school.z = spot.z; }
          }
        });
        if (!schools.length) rebuildSchools(player.x, player.z);
      }
      updateFish(dt, t, player);
      updateCrabs(dt, t, player);
      updateBubbles(dt, t, player);
    }

    /* ---------- interaction API used by game-app.js ---------- */
    function visibleFishNear(x, z, radius) {
      var count = 0, score = 0, nearest = Infinity;
      schools.forEach(function (school) {
        school.fish.forEach(function (fish) {
          if (fish.y == null || fish.y < -20) return;
          var d = Math.hypot(fish.x - x, fish.z - z);
          if (d > radius) return;
          var surface = waterLevelAt(fish.x, fish.z);
          if (surface - fish.y > 2.4) return;   // too deep to see
          count++;
          score += 1.25 * (1 - d / radius) + 0.25;
          if (d < nearest) nearest = d;
        });
      });
      return { count: count, score: score, nearest: nearest };
    }
    function scatterFish(x, z, radius, deplete, t) {
      var affected = 0;
      schools.forEach(function (school) {
        if (Math.hypot(school.x - x, school.z - z) < radius + 3) {
          school.fleeX = x; school.fleeZ = z;
          school.fleeUntil = (t || 0) + 2.2;
          affected++;
          if (deplete) {
            var hidden = 0;
            school.fish.forEach(function (fish) {
              if (hidden < 2 && Math.hypot(fish.x - x, fish.z - z) < radius) {
                fish.hiddenUntil = (t || 0) + 50;
                hidden++;
              }
            });
          }
        }
      });
      return affected;
    }
    /**
     * Nearest collectible sea animal/find for the pickup action.
     * Static finds and crabs on the beach or seabed, plus a fish the
     * diver can grab. Range is horizontal metres from the player;
     * underwater finds also need the diver near their depth.
     */
    function nearestPickup(px, py, pz, rangeM, diving) {
      var best = null, bestD = rangeM;
      activeFinds.forEach(function (item) {
        if (!item.available) return;
        var d = Math.hypot(item.x - px, item.z - pz);
        if (d >= bestD) return;
        var depth = waterDepthAt(item.x, item.z);
        if (depth > 0.45 && !diving) return;      // must dive for it
        if (diving && Math.abs((py + 0.8) - item.y) > 2.6) return;
        bestD = d;
        best = { type: item.type, item: item, x: item.x, y: item.y, z: item.z, dist: d };
      });
      crabs.forEach(function (crab) {
        if (!crab.active) return;
        var d = Math.hypot(crab.x - px, crab.z - pz);
        if (d >= Math.min(bestD, 1.7)) return;
        var depth = waterDepthAt(crab.x, crab.z);
        if (depth > 0.9 && !diving) return;
        bestD = d;
        best = { type: "crab", crab: crab, x: crab.x, y: groundH(crab.x, crab.z), z: crab.z, dist: d };
      });
      if (diving) {
        schools.forEach(function (school) {
          school.fish.forEach(function (fish) {
            var d = Math.hypot(fish.x - px, fish.z - pz);
            if (d >= Math.min(bestD, 1.55)) return;
            if (Math.abs(fish.y - (py + 0.9)) > 1.3) return;
            bestD = d;
            best = { type: "fish", fish: fish, school: school, x: fish.x, y: fish.y, z: fish.z, dist: d };
          });
        });
      }
      return best;
    }
    function collect(pickup, absHours, t) {
      if (!pickup) return null;
      var respawn = (InselAdventure.SeaLifeRules &&
        InselAdventure.SeaLifeRules.RESPAWN_HOURS[pickup.type]) || 3;
      if (pickup.item) {
        collected[pickup.item.id] = absHours + respawn;
        pickup.item.available = false;
        findsDirty = true;
        refreshFinds(lastPlayer.x, lastPlayer.z);
      } else if (pickup.crab) {
        pickup.crab.active = false;
        pickup.crab.group.visible = false;
        pickup.crab.respawnAt = (t || 0) + 100;
      } else if (pickup.fish) {
        pickup.fish.hiddenUntil = (t || 0) + 55;
        if (pickup.school) {
          pickup.school.fleeX = pickup.x; pickup.school.fleeZ = pickup.z;
          pickup.school.fleeUntil = (t || 0) + 2;
        }
      }
      return pickup.type;
    }
    /** Hidden seabed find type for a successful blind search. */
    function hiddenFindType(x, z) {
      var habitat = classifyFind(x, z);
      if (habitat === "rocky") return rnd() < 0.55 ? "starfish" : "shell";
      return rnd() < 0.62 ? "shell" : "starfish";
    }
    function serializeCollected() {
      return Object.keys(collected)
        .filter(function (id) { return collected[id] > nowHours; })
        .slice(0, 500)
        .map(function (id) { return [id, Math.round(collected[id] * 10) / 10]; });
    }
    function restoreCollected(list, absHours) {
      collected = {};
      nowHours = absHours || 0;
      if (Array.isArray(list)) {
        list.slice(0, 500).forEach(function (entry) {
          if (Array.isArray(entry) && typeof entry[0] === "string" &&
              isFinite(entry[1]) && entry[1] > nowHours) {
            collected[entry[0]] = Math.min(entry[1], nowHours + 48);
          }
        });
      }
      findsDirty = true;
    }
    function reset() {
      collected = {};
      findsDirty = true;
      rebuildSchools(spawn.x, spawn.z);
      rebuildCrabs(spawn.x, spawn.z);
    }
    function setQuality(next) {
      var q = opts.software ? "low" : next;
      if (q === quality) return;
      quality = q;
      rebuildSchools(lastPlayer.x, lastPlayer.z);
      rebuildCrabs(lastPlayer.x, lastPlayer.z);
    }
    function counts() {
      var fish = 0;
      schools.forEach(function (s) { fish += s.fish.length; });
      return {
        fish: fish,
        schools: schools.length,
        crabs: crabs.filter(function (c) { return c.active; }).length,
        finds: activeFinds.filter(function (i) { return i.available; }).length,
        collected: Object.keys(collected).length
      };
    }

    return {
      update: update,
      setNowHours: function (h) { nowHours = h; },
      visibleFishNear: visibleFishNear,
      scatterFish: scatterFish,
      nearestPickup: nearestPickup,
      collect: collect,
      hiddenFindType: hiddenFindType,
      serializeCollected: serializeCollected,
      restoreCollected: restoreCollected,
      reset: reset,
      setQuality: setQuality,
      counts: counts,
      /* Exposed for automated checks / screenshots. */
      schools: function () { return schools; },
      crabs: function () { return crabs; },
      finds: function () { return activeFinds; }
    };
  }

  InselAdventure.SeaLife = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
