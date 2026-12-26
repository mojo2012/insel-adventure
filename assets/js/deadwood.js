/**
 * Insel Adventure - deadwood and windfall.
 *
 * DeadwoodRules decides where trunks lie that fell long ago: always the same
 * ones, because they only depend on the place. StormRules decides when and
 * in which direction a storm brings down a living tree. Both are pure and
 * run without Three.js. create() draws the old trunks around the player.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp, smooth = MathUtils.smooth;
  var noise = new InselAdventure.NoiseField(), TAU = Math.PI * 2;

  /* length and radius: metres at scale 1; moss: share of the upper side that
     is overgrown; share: how often a kind occurs in the forest. */
  var KINDS = {
    mossy: { length: 8.5, radius: 0.36, moss: 1.0, share: 0.38, fungi: 5, stubs: 2 },
    rooted: { length: 10.5, radius: 0.33, moss: 0.62, share: 0.24, roots: true, stubs: 5 },
    bare: { length: 9.0, radius: 0.25, moss: 0.12, share: 0.20, grey: 0.55, stubs: 9 },
    fresh: { length: 10.0, radius: 0.27, moss: 0, share: 0.18, roots: true, stubs: 4, crown: true },
    palm: { length: 8.5, radius: 0.17, moss: 0.08, share: 0, palm: true, crown: true }
  };

  class DeadwoodRules {
    /** Kind of a trunk in the forest for a roll of 0..1. */
    static kindFor(roll) {
      var sum = 0, last = "mossy";
      Object.keys(KINDS).some(function (kind) {
        if (!KINDS[kind].share) return false;
        last = kind;
        return roll < (sum += KINDS[kind].share);
      });
      return last;
    }
    /**
     * Trunks lying in the square { x, z, size }. site: forest(x, z) 0..1,
     * palms(x, z) whether palms grow there, height(x, z), and
     * free(x, z, room) whether nothing else is within `room` metres.
     * Returns [{ kind, x, z (root end), y, dir, pitch, scale, length, radius }].
     */
    static plan(square, site) {
      var random = InselAdventure.SeededRandom.source(
        Math.imul(Math.round(square.x) + 7919, 73856093) ^ Math.imul(Math.round(square.z) + 104729, 19349663));
      var wanted = Math.floor(random() * 4.4), found = [];
      for (var i = 0; i < DeadwoodRules.TRIES && found.length < wanted; i++) {
        var x = square.x + random() * square.size, z = square.z + random() * square.size;
        var dir = random() * TAU, roll = random(), scale = 0.75 + random() * 0.55;
        var kind = site.palms(x, z) ? "palm" : site.forest(x, z) > 0.3 ? DeadwoodRules.kindFor(roll) : null;
        /* Palms fall more rarely than old forest trees. */
        if (!kind || kind === "palm" && roll > 0.35) continue;
        var log = DeadwoodRules.lay(kind, x, z, dir, scale, square, site);
        if (log && found.every(function (other) { return Math.hypot(other.x - log.x, other.z - log.z) > 22; })) found.push(log);
      }
      return found;
    }
    /** Lay one trunk down, or null if it does not fit. */
    static lay(kind, x, z, dir, scale, square, site) {
      var length = KINDS[kind].length * scale, radius = KINDS[kind].radius * scale;
      var dx = Math.sin(dir), dz = Math.cos(dir), ex = x + dx * length, ez = z + dz * length;
      function inside(a, from) { return a > from + 2 && a < from + square.size - 2; }
      if (!inside(ex, square.x) || !inside(ez, square.z) || !inside(x, square.x) || !inside(z, square.z)) return null;
      var y0 = site.height(x, z), y1 = site.height(ex, ez), steps = Math.ceil(length / 1.2);
      if (Math.abs(y1 - y0) > length * 0.45) return null;
      for (var i = 0; i <= steps; i++) {
        var f = i / steps, px = x + dx * length * f, pz = z + dz * length * f;
        /* Neither buried in a hump nor spanning a hollow. */
        if (Math.abs(site.height(px, pz) - mix(y0, y1, f)) > radius * 0.75) return null;
        if (!site.free(px, pz, radius + (i === 0 ? 0.9 : 0.45))) return null;
      }
      /* Old trunks have sunk in a little. */
      var sunk = radius * (KINDS[kind].moss > 0.5 ? 0.62 : 0.82);
      return { kind: kind, x: x, z: z, y: y0 + sunk, dir: dir, pitch: Math.atan2(y1 - y0, length),
        scale: scale, length: length, radius: radius, ex: ex, ez: ez };
    }
  }
  DeadwoodRules.KINDS = KINDS;
  DeadwoodRules.TRIES = 40;

  class StormRules {
    /** Real seconds until the storm tries to bring down the next tree. */
    static pause(roll) { return 18 + roll * 55; }
    /** Is the storm strong enough? */
    static rages(weather) { return weather.storm > 0.6 && weather.wind > 0.7; }
    /** With the wind, but no two trees quite the same way. */
    static direction(wind, roll) { return wind + (roll - 0.5) * 1.3; }
    /** Struck by lightning rather than blown over? */
    static lightning(roll) { return roll < 0.4; }
    /**
     * May this tree fall that way? It must be big enough and hit nothing in
     * keep: [{ x, z, r }] (player, buildings).
     */
    static mayFall(tree, dir, keep) {
      if (!(tree.height > 4)) return false;
      var dx = Math.sin(dir), dz = Math.cos(dir), length = tree.height * 1.1;
      return keep.every(function (k) {
        var along = clamp((k.x - tree.x) * dx + (k.z - tree.z) * dz, 0, length);
        return Math.hypot(tree.x + dx * along - k.x, tree.z + dz * along - k.z) > k.r;
      });
    }
  }
  StormRules.BLOWS = 3;   // of the axe to cut up what the storm brought down

  /* ---------- Presentation ---------- */

  /** Vertex collector with colours; every part adds its own rings. */
  function Shape() { this.position = []; this.uv = []; this.color = []; this.index = []; }
  Shape.prototype.point = function (p, u, v, c) {
    this.position.push(p[0], p[1], p[2]); this.uv.push(u, v); this.color.push(c[0], c[1], c[2]);
    return this.position.length / 3 - 1;
  };
  /** Tube through rings(i, a) -> { p, c }; closed around. */
  Shape.prototype.tube = function (rings, sides, at, scaleV) {
    var base = this.position.length / 3, i, k;
    for (i = 0; i <= rings; i++) {
      for (k = 0; k <= sides; k++) {
        var s = at(i / rings, k % sides / sides * TAU);
        this.point(s.p, k / sides, i / rings * scaleV, s.c);
      }
    }
    for (i = 0; i < rings; i++) {
      for (k = 0; k < sides; k++) {
        var a = base + i * (sides + 1) + k, b = a + sides + 1;
        this.index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  };
  /** Tapering stick from a to b. */
  Shape.prototype.stick = function (a, b, r0, r1, c, sides) {
    var d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]) || 1;
    d = d.map(function (v) { return v / l; });
    var u = Math.abs(d[1]) < 0.9 ? [d[2], 0, -d[0]] : [0, -d[2], d[1]], ul = Math.hypot(u[0], u[1], u[2]);
    u = u.map(function (v) { return v / ul; });
    var w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    this.tube(3, sides || 5, function (t, ang) {
      var r = mix(r0, r1, t), x = Math.cos(ang) * r, y = Math.sin(ang) * r;
      return { p: [0, 1, 2].map(function (i) { return a[i] + d[i] * l * t + u[i] * x + w[i] * y; }), c: c };
    }, l);
  };

  var WOOD = [0.62, 0.46, 0.30], SOIL = [0.62, 0.42, 0.26], MOSS = [0.40, 0.62, 0.17], FUNGUS = [1.25, 0.95, 0.58];

  /** One lying trunk along +Z, root end at the origin, axis at y = 0. */
  function trunkShape(kind, seed) {
    var K = KINDS[kind], shape = new Shape(), random = InselAdventure.SeededRandom.source(seed);
    var L = K.length, R = K.radius, bow = (random() - 0.5) * 0.5, grey = K.grey || 0;
    var bark = K.palm ? [0.92, 0.86, 0.78] : [mix(0.80, 0.92, grey), mix(0.56, 0.76, grey), mix(0.36, 0.60, grey)];
    function radiusAt(t) { return R * (K.palm ? mix(1.12, 0.78, t) : mix(1.08, 0.60, t)) * (1 + 0.35 * Math.exp(-t * 14)); }
    function axisX(t) { return bow * Math.sin(t * Math.PI); }
    function mossAt(t, ang) {
      var up = Math.sin(ang), patch = noise.value(t * L * 0.9 + seed, Math.cos(ang) * 1.3 + 4.1);
      return smooth(0.62 - K.moss * 0.75, 0.95 - K.moss * 0.6, up * 0.55 + 0.45 + patch * 0.35) * Math.min(1, K.moss * 1.5);
    }
    var sides = K.palm ? 12 : 16, rings = Math.round(L * (K.moss > 0.5 ? 4 : 2.5));
    shape.tube(rings, sides, function (t, ang) {
      var m = mossAt(t, ang), r = radiusAt(t);
      r *= K.palm ? 1 + 0.035 * Math.sin(t * L * 26) : 1 + 0.06 * Math.sin(ang * 5 + t * 5) + 0.05 * noise.value(t * L * 1.4, ang * 1.2 + seed);
      /* Moss is a cushion on the bark. */
      r += m * (0.035 + 0.03 * noise.value(t * L * 5 + 9, ang * 4 + seed));
      /* Splintered at the tip, and at the foot unless the roots came along. */
      var ragged = Math.sin(ang * 3 + seed) * 0.5 + Math.sin(ang * 7 + seed * 2) * 0.5, z = t * L;
      if (t === 1) z += ragged * 0.28; else if (t === 0 && !K.roots) z += ragged * 0.22;
      var shade = 0.86 + 0.2 * noise.value(t * L * 2.2 + 31, ang * 2);
      var tuft = 0.8 + 0.35 * noise.value(t * L * 6, ang * 5 + 17);
      return { p: [axisX(t) + Math.cos(ang) * r, Math.sin(ang) * r, z],
        c: [0, 1, 2].map(function (i) { return mix(bark[i] * shade, MOSS[i] * tuft, m); }) };
    }, K.palm ? 1 : 1.4);
    /* Rotten wood inside both ends. */
    [0, 1].forEach(function (t) {
      if (t === 0 && K.roots) return;
      var flip = t ? 1 : -1, r = radiusAt(t) * 0.97;
      shape.tube(2, sides, function (f, ang) {
        var rr = r * (1 - f), a = flip * ang;
        return { p: [axisX(t) + Math.cos(a) * rr, Math.sin(a) * rr, t * L - flip * (f * 0.16 + 0.02)],
          c: WOOD.map(function (v) { return v * mix(1, 0.45, f); }) };
      }, 0.2);
    });
    for (var i = 0; i < K.stubs; i++) {
      var at = mix(0.35, 0.96, (i + random() * 0.8) / K.stubs), side = random() * Math.PI * 1.1 - 0.17, long = (grey ? 0.7 : 0.25) + random() * (grey ? 1.5 : 0.7);
      var root = [axisX(at), 0, at * L], lean = 0.5 + random() * 0.5;
      shape.stick(root, [root[0] + Math.cos(side) * long, Math.sin(side) * long, root[2] + long * lean], radiusAt(at) * 0.32, 0.02, bark.map(function (v) { return v * 0.9; }));
    }
    for (i = 0; i < (K.fungi || 0); i++) {
      /* Bracket fungi: half discs on the flank. */
      var z = (0.12 + 0.75 * (i + random() * 0.7) / K.fungi) * L, right = random() < 0.5 ? 1 : -1, size = 0.10 + random() * 0.10, y = 0.02 + random() * 0.12;
      (function (z, right, size, y) {
        var x = axisX(z / L) + right * radiusAt(z / L) * 0.9;
        shape.tube(3, 10, function (f, ang) {
          var w = f === 0 ? 0 : f < 0.5 ? 0.75 : f < 1 ? 1 : 0, up = f === 0 ? 0.035 : f < 0.5 ? 0.028 : f < 1 ? 0 : -0.02;
          return { p: [x + right * Math.cos(ang) * size * w, y + up, z + Math.sin(ang) * right * size * w],
            c: FUNGUS.map(function (v) { return v * (f < 0.5 ? 0.6 : 1); }) };
        }, 0.1);
      })(z, right, size, y);
    }
    if (K.roots) {
      var plate = R * 3.4;
      shape.tube(6, 18, function (f, ang) {
        /* Earth between the roots, thick in the middle, crumbled at the rim. */
        var rim = 0.78 + 0.22 * noise.value(Math.cos(ang) * 2 + seed, Math.sin(ang) * 2), around = Math.sin(f * Math.PI) * plate * rim;
        return { p: [Math.cos(ang) * around, Math.sin(ang) * around, -0.42 * (1 - f) + 0.16 * f + 0.10 * noise.value(ang * 3, f * 6 + seed) * Math.sin(f * Math.PI)],
          c: SOIL.map(function (v) { return v * (0.8 + 0.4 * noise.value(ang * 4, f * 7)); }) };
      }, 1.2);
      for (i = 0; i < 15; i++) {
        var a = (i + random() * 0.7) / 15 * TAU, far = plate * (1.0 + random() * 0.5), mid = plate * 0.6, back = -0.2 - random() * 0.35;
        var elbow = [Math.cos(a) * mid, Math.sin(a) * mid, back * 0.5], bent = a + (random() - 0.5) * 0.7;
        shape.stick([0, 0, 0.1], elbow, R * 0.42, R * 0.2, bark, 6);
        shape.stick(elbow, [Math.cos(bent) * far, Math.sin(bent) * far, back], R * 0.2, 0.012, bark.map(function (v) { return v * 0.85; }));
      }
    }
    return shape;
  }

  /**
   * options: bark, palmBark (map, bump), leaf, frond ({ geometry, material }),
   * litter(log, kind or null): what a cut crown leaves on the ground, chunks() -> { key: { cx, cz } } loaded squares, size of a square,
   * site (see DeadwoodRules.plan), grid (collisions), distance.
   */
  function create(THREE, options) {
    var MOST = 48, group = new THREE.Group(), squares = {}, dirty = true, seen = { x: 1e9, z: 1e9 };
    var sets = {}, crowns = {}, up = new THREE.Euler(0, 0, 0, "YXZ");
    var matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), place = new THREE.Vector3(), size = new THREE.Vector3();
    Object.keys(KINDS).forEach(function (kind, i) {
      var shape = trunkShape(kind, 11 + i * 17), skin = KINDS[kind].palm ? options.palmBark : options.bark;
      var geometry = InselAdventure.MeshTools.bufferGeometry(THREE, { position: shape.position, uv: shape.uv, color: shape.color }, shape.index);
      geometry = options.smooth(geometry);
      sets[kind] = instanced(geometry, new THREE.MeshLambertMaterial({ map: skin.map, bumpMap: skin.bump, bumpScale: 3, vertexColors: true }), MOST);
      if (!KINDS[kind].crown) return;
      var from = KINDS[kind].palm ? options.frond : options.leaf;
      crowns[kind] = { parts: crownParts(kind), mesh: null };
      crowns[kind].mesh = instanced(from.geometry, from.material, MOST * crowns[kind].parts.length);
    });
    function instanced(geometry, material, count) {
      var mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.count = 0; mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    }
    /** Withering leaves at the tip, in the space of the trunk. */
    function crownParts(kind) {
      var K = KINDS[kind], random = InselAdventure.SeededRandom.source(97), parts = [], i, m;
      if (K.palm) {
        for (i = 0; i < 13; i++) {
          var yaw = (i / 12 - 0.5) * 4.4, l = 2.3 + random() * 1.1;
          m = new THREE.Matrix4().compose(new THREE.Vector3(0, 0.02 + random() * 0.12, K.length - 0.1),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(0.75 + random() * 0.4, yaw, 0, "YXZ")), new THREE.Vector3(l * 0.42, l, l));
          parts.push({ matrix: m, color: new THREE.Color([0xe0b48c, 0xe8c48e, 0xcfa878][i % 3]) });
        }
        return parts;
      }
      [[0, 0.75, 1.02, 1.9], [1.35, 0.35, 0.86, 1.35], [-1.3, 0.4, 0.80, 1.25], [0.5, 1.1, 0.88, 1.2]].forEach(function (c, n) {
        m = new THREE.Matrix4().compose(new THREE.Vector3(c[0], c[1], c[2] * K.length),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(n, n * 2.1, 0.4)), new THREE.Vector3(c[3], c[3] * 0.72, c[3]));
        parts.push({ matrix: m, color: new THREE.Color([0xd8c987, 0xc9d08c, 0xd9b678, 0xcfd596][n]) });
      });
      return parts;
    }

    function topOf(log) {
      return InselAdventure.trunkTop(log.x, log.y, log.z, log.ex, log.y + Math.tan(log.pitch) * log.length, log.ez, log.radius);
    }
    function drop(key) {
      squares[key].colliders.forEach(function (c) { options.grid.remove(c); });
      squares[key].logs.forEach(function (log) { options.litter(log, null); });
      delete squares[key];
      dirty = true;
    }
    function add(key, chunk) {
      var logs = DeadwoodRules.plan({ x: chunk.cx * options.size, z: chunk.cz * options.size, size: options.size }, options.site), colliders = [];
      logs.forEach(function (log) {
        /* A trunk being cut up keeps only its remaining fraction:
           collider, crown and drawing all follow options.frac. */
        var frac = options.frac ? options.frac(log) : 1;
        if (frac < 1 && KINDS[log.kind].crown) options.litter(log, KINDS[log.kind]);
        if (frac <= 0) return;
        colliders.push(options.grid.addCapsule(log.x, log.z,
          log.x + (log.ex - log.x) * frac, log.z + (log.ez - log.z) * frac,
          log.radius * 0.95, { fallen: true, top: topOf(log) }));
        if (frac === 1 && KINDS[log.kind].crown && !KINDS[log.kind].palm) {
          colliders.push(options.grid.addShape({ x: log.ex, z: log.ez, r: 1.8 * log.scale, soft: true, fallen: true }));
        }
      });
      squares[key] = { chunk: chunk, logs: logs, colliders: colliders };
      dirty = true;
    }
    function redraw(x, z) {
      var count = {}, crownCount = {}, own = new THREE.Matrix4();
      Object.keys(KINDS).forEach(function (kind) { count[kind] = 0; crownCount[kind] = 0; });
      Object.keys(squares).forEach(function (key) {
        squares[key].logs.forEach(function (log) {
          var n = count[log.kind];
          var frac = options.frac ? options.frac(log) : 1;
          if (frac <= 0 || n >= MOST || Math.hypot(log.x - x, log.z - z) > options.distance) return;
          count[log.kind]++;
          up.set(-log.pitch, log.dir, 0);
          /* Shorten along the trunk axis (+Z in trunk space); the
             crown at the tip goes with the first segment. */
          matrix.compose(place.set(log.x, log.y, log.z), turn.setFromEuler(up),
            size.set(log.scale, log.scale, log.scale * frac));
          sets[log.kind].setMatrixAt(n, matrix);
          var crown = frac === 1 ? crowns[log.kind] : null;
          if (crown) crown.parts.forEach(function (part, i) {
            var at = crownCount[log.kind] * crown.parts.length + i;
            crown.mesh.setMatrixAt(at, own.multiplyMatrices(matrix, part.matrix));
            crown.mesh.setColorAt(at, part.color);
          });
          if (crown) crownCount[log.kind]++;
        });
      });
      Object.keys(KINDS).forEach(function (kind) {
        show(sets[kind], count[kind]);
        if (crowns[kind]) show(crowns[kind].mesh, crownCount[kind] * crowns[kind].parts.length);
      });
    }
    function show(mesh, count) {
      mesh.count = count; mesh.visible = count > 0;
      if (!count) return;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }

    return {
      group: group,
      /** Forget every square so colliders and drawings are rebuilt
          (after a trunk was cut shorter). */
      rebuild: function () {
        Object.keys(squares).forEach(drop);
        seen.x = 1e9; seen.z = 1e9;
      },
      /** All trunks known around the player. */
      logs: function () {
        return Object.keys(squares).reduce(function (all, key) { return all.concat(squares[key].logs); }, []);
      },
      /** Follow the loaded squares, a new one per call unless `all`. */
      update: function (x, z, all) {
        var chunks = options.chunks(), size = options.size, near = options.distance + size, done = false;
        Object.keys(squares).forEach(function (key) { if (chunks[key] !== squares[key].chunk) drop(key); });
        Object.keys(chunks).forEach(function (key) {
          var chunk = chunks[key];
          if (squares[key] || done && !all || Math.hypot((chunk.cx + 0.5) * size - x, (chunk.cz + 0.5) * size - z) > near) return;
          add(key, chunk);
          done = true;
        });
        if (!dirty && Math.hypot(seen.x - x, seen.z - z) < 20) return;
        dirty = false; seen.x = x; seen.z = z;
        redraw(x, z);
      }
    };
  }

  InselAdventure.DeadwoodRules = DeadwoodRules;
  InselAdventure.StormRules = StormRules;
  InselAdventure.Deadwood = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = { DeadwoodRules: DeadwoodRules, StormRules: StormRules };
})(typeof window !== "undefined" ? window : globalThis);
