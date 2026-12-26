/**
 * Insel Adventure - rocks in and by the sea.
 *
 * Sea stacks, rock arches, reefs that just break the surface, and big rocks
 * on the beach. Everything is placed once from its own random sequence, so
 * the shared world sequence stays untouched, and drawn as instances in
 * sectors around the island. A foam ring marks where each rock meets the sea.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MeshTools = InselAdventure.MeshTools, MathUtils = InselAdventure.MathUtils, clamp01 = MathUtils.clamp01, mix = MathUtils.lerp, smooth = MathUtils.smooth;
  var Models = InselAdventure.NatureModels, tools = Models.textureTools;
  /** Beyond this distance (m) a sector shows its rocks with a quarter of the triangles. */
  var FAR = 260;
  /** Blocks, reefs and foam are only a few pixels beyond this distance (m). */
  var SMALL_FAR = 750;
  var SECTORS = 12, noise = new InselAdventure.NoiseField();

  /** Seamless noise around a rock: angle a, height y. */
  function around(seed, a, y, turns, layers) {
    return noise.value(
      Math.cos(a) * turns + seed * 7.3, Math.sin(a) * turns + y * layers + seed * 3.1);
  }

  /**
   * Sea stack: radius 1 at the waterline (y = 0), top at y = 1, and a foot
   * below the water. Stacked blocks in angular sectors and height bands,
   * some jutting over the ones below, hard and soft strata, deep fissures,
   * a notch cut by the waves and a broken flat top - no smooth cone.
   */
  function stackRadius(seed, a, y) {
    var lobes = 1 + 0.18 * around(seed, a, y, 0.9, 0.5) + 0.07 * around(seed + 9, a, y, 2.6, 0.8);
    var crack = 1 - 0.20 * Math.pow(1 - Math.abs(around(seed + 4, a, y, 2.1, 0.25)), 7);
    var layer = y * 7 + 1.1 * around(seed + 2, a, y, 1, 1.4), step = layer - Math.floor(layer);
    var bench = 1 + 0.055 * (smooth(0.08, 0.42, step) - smooth(0.68, 1, step)) * (0.5 + around(seed + 6, 0, Math.floor(layer), 0, 1.7));
    /* Block sectors: sharp steps across, bounded steps up, fissured seams. */
    var sectors = 6 + (seed % 3), u = (((a / 6.28319) % 1) + 1) % 1 * sectors;
    var sector = Math.floor(u), fu = u - sector;
    var band = Math.floor(y * 5.5 + 0.4 * around(seed + 2, a, y, 1, 1.2));
    var here = around(seed + 61, sector * 1.37, band * 0.83, 0, 1);
    var next = around(seed + 61, (sector + 1) % sectors * 1.37, band * 0.83, 0, 1);
    var above = around(seed + 61, sector * 1.37, (band + 1) * 0.83, 0, 1);
    var block = 1 + 0.13 * mix(mix(here, next, smooth(0.88, 1, fu)), above, smooth(0.78, 1, y * 5.5 - band));
    var edge = Math.min(fu, 1 - fu) * 6.28319 / sectors;
    block *= 1 - 0.09 * smooth(0.12, 0.0, edge);
    var taper = y < 0 ? 1 - y * 0.8 : mix(1, 0.68 + 0.10 * Math.sin(seed), Math.pow(y, 0.9));
    var notch = 1 - 0.13 * smooth(0.09, 0.02, Math.abs(y - 0.035));
    var flake = 0.045 * around(seed + 21, a, y, 4.6, 3.1) + 0.02 * Math.sign(around(seed + 23, a, y, 3.4, 2.3));
    return lobes * crack * bench * taper * notch * block * (1 + flake);
  }
  function stackGeometry(THREE, seed, coarse) {
    var around_ = coarse ? 23 : 46, up = coarse ? 22 : 44, pos = [], idx = [], i, k;
    for (i = 0; i <= up + 3; i++) {
      for (k = 0; k < around_; k++) {
        var a = k / around_ * 6.28319, y = Math.min(1, -0.35 + 1.35 * i / up), r = stackRadius(seed, a, y);
        /* The last rings close the uneven top. */
        if (i > up) r *= [0.84, 0.58, 0.001][i - up - 1];
        var top = y > 0.8 ? (y - 0.8) * 5 : 0;
        y += top * 0.16 * around(seed + 12, a, r * 2, r * 1.6 + 0.2, 1) + (i > up ? 0.02 * (i - up) : 0);
        pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
        if (i) {
          var p = i * around_ + k, q = i * around_ + (k + 1) % around_;
          idx.push(p, q, p - around_, q, q - around_, p - around_);
        }
      }
    }
    return finish(THREE, pos, idx, seed);
  }
  /** Arch: span 2 (legs at x = -1 and 1), about 1.25 high, thick legs. */
  function archGeometry(THREE, seed, coarse) {
    var ring = coarse ? 11 : 22, along = coarse ? 28 : 56, pos = [], idx = [], i, k;
    for (i = 0; i <= along; i++) {
      var t = i / along, side = t * 2 - 1, a = Math.PI * (1.12 - 1.24 * t);
      var cx = Math.cos(a) * 1.02, cy = Math.sin(a) * 0.92 - 0.02, leg = Math.pow(Math.abs(side), 2.2);
      var nx = Math.cos(a), ny = Math.sin(a), thick = mix(0.25, 0.50, leg);
      for (k = 0; k < ring; k++) {
        var b = k / ring * 6.28319, bump = 1 + 0.34 * around(seed, b, t * 9, 1.1, 1) + 0.13 * around(seed + 3, b, t * 26, 2.4, 1) +
          0.07 * Math.sign(around(seed + 8, b, t * 17, 2.9, 1)) + 0.05 * around(seed + 11, b, t * 60, 6, 1);
        var out = Math.cos(b) * thick * bump, wide = Math.sin(b) * thick * bump * 1.15;
        /* Flat top like the cliff it once belonged to. */
        pos.push(cx + nx * out, Math.min(cy + ny * out, 1.10 + 0.10 * around(seed + 5, b, t * 7, 1, 1)), wide);
        if (i) {
          var p = i * ring + k, q = i * ring + (k + 1) % ring;
          idx.push(p, p - ring, q, q, p - ring, q - ring);
        }
      }
    }
    return finish(THREE, pos, idx, seed);
  }
  /** Tint by height: weed and wet stone at the water, layers, pale top. */
  function paint(THREE, g, seed) {
    var p = g.attributes.position, nor = g.attributes.normal, col = new Float32Array(p.count * 3);
    for (var i = 0; i < p.count; i++) {
      var y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), wave = 0.02 * around(seed + 31, a, y, 4, 2);
      var layer = 0.5 + 0.5 * Math.sin(y * 25 + 7 * around(seed + 33, a, y, 1.3, 3)), stain = around(seed + 35, a, y * 0.3, 6, 1);
      var tone = 0.92 + 0.07 * layer + 0.14 * stain + 0.22 * Math.max(0, nor.getY(i)) * smooth(0.4, 0.9, y);
      var wet = smooth(0.115, 0.045, y + wave), weed = smooth(0.06, 0.02, y + wave * 1.5);
      /* Moss on the top and ledges, pale lichen on bare faces. */
      var moss = smooth(0.45, 0.85, nor.getY(i)) * smooth(0.25, 0.8, y) *
        (0.65 + 0.35 * around(seed + 37, a, y * 2, 5, 1));
      var lichen = smooth(0.55, 0.85, around(seed + 41, a, y * 3, 6, 1.6)) * (1 - moss) * (1 - wet);
      col[i * 3] = tone * mix(mix(1.04, 0.46, wet) * mix(1, 0.72, weed), 0.48, moss) + lichen * 0.20;
      col[i * 3 + 1] = tone * mix(mix(1.00, 0.44, wet) * mix(1, 0.94, weed), 0.68, moss) + lichen * 0.22;
      col[i * 3 + 2] = tone * mix(mix(0.94, 0.42, wet) * mix(1, 0.60, weed), 0.32, moss) + lichen * 0.14;
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  }
  function finish(THREE, pos, idx, seed) {
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g = g.toNonIndexed();
    Models.creaseNormals(THREE, g, 0.72);
    return paint(THREE, g, seed);
  }

  function foamTexture(THREE) {
    var n = 128, data = new Uint8Array(n * n * 4);
    for (var i = 0; i < n * n; i++) {
      var u = (i % n) / n, v = Math.floor(i / n) / n;
      var cells = 1 - Math.abs(tools.tileFbm(u, v, 9, 9, 3, 1301) - 0.5) * 5, spray = tools.tileFbm(u, v, 24, 24, 2, 1311);
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = 255;
      data[i * 4 + 3] = 255 * clamp01(cells * 0.75 + spray * 0.55 - 0.18);
    }
    return tools.dataTexture(THREE, data, n, n, false);
  }

  /**
   * Decide what stands where. world: { terrain, clearOf(x, z) } where
   * clearOf keeps beaches, wrecks and landmarks free.
   * Returns [{ kind, x, y, z, r, h, turn, tilt }].
   */
  function plan(world) {
    var terrain = world.terrain, scale = terrain.config.scale, r = tools.randomSource(9173), rocks = [];
    var spawnAngle = Math.atan2(terrain.spawn.z, terrain.spawn.x);
    function at(angle, out) {
      var d = terrain.coastRadius(angle) + out;
      return { x: Math.cos(angle) * d, z: Math.sin(angle) * d };
    }
    function put(kind, p, size, height, more) {
      if (!world.clearOf(p.x, p.z, size)) return;
      var river = terrain.riverInfo(p.x, p.z);
      if (river && river.dist < 34 + size) return;
      rocks.push(Object.assign({ kind: kind, x: p.x, z: p.z, r: size, h: height, turn: r() * 6.283, tilt: 0 }, more));
    }
    function reef(angle, out, count, spread, big) {
      /* Long ridges of rock, roughly along the coast. */
      var run = (r() - 0.5) * 0.9, length = spread;
      for (var i = 0; i < count; i++) {
        var t = (r() - 0.5) * 2, side = (r() + r() - 1) * spread * 0.16;
        var a = angle + (t * length * Math.cos(run)) / terrain.coastRadius(angle);
        var s = (1.1 + Math.pow(r(), 2.2) * big) * (1 - 0.45 * Math.abs(t));
        put("reef", at(a, out + t * length * Math.sin(run) + side), s, s * (0.30 + r() * 0.42), { tilt: (r() - 0.5) * 0.5 });
      }
    }
    function group(angle, out, count, size, height) {
      for (var i = 0; i < count; i++) {
        var f = i ? 0.25 + r() * 0.45 : 1, away = i ? size * (1.6 + r() * 3.2) : 0, a = r() * 6.283, p = at(angle, out);
        p.x += Math.cos(a) * away; p.z += Math.sin(a) * away;
        put(!i && r() < 0.24 ? "arch" : "stack", p, size * f, height * f * (0.8 + r() * 0.4));
      }
      reef(angle, out - size, 5 + Math.floor(r() * 6), size * 4, size * 0.4);
    }
    var around_ = Math.round(26 * Math.sqrt(scale)), i, angle;
    for (i = 0; i < around_; i++) {
      angle = (i + r() * 0.8) / around_ * 6.283;
      /* Off the coast, within swimming distance or just beyond. */
      if (r() < 0.62) group(angle, 45 + r() * 130, 2 + Math.floor(r() * 4), 5 + r() * 8, 11 + r() * 24);
      if (r() < 0.75) reef(angle + 0.09, 16 + r() * 60, 12 + Math.floor(r() * 14), 22 + r() * 34, 3.4);
      /* Big rocks on the beach and in the surf. */
      if (r() < 0.8) {
        var place = angle + 0.16 * r(), count = 3 + Math.floor(r() * 6);
        for (var k = 0; k < count; k++) {
          var s = 1.2 + Math.pow(r(), 1.8) * 4.2;
          put("shore", at(place + (r() - 0.5) * 38 / terrain.coastRadius(place), -26 + r() * 40), s, s * (0.7 + r() * 0.4), { tilt: (r() - 0.5) * 0.4 });
        }
      }
    }
    /* Far out: large lonely rocks on the way to the horizon. */
    for (i = 0; i < Math.round(15 * Math.sqrt(scale)); i++) {
      group(r() * 6.283, (260 + Math.pow(r(), 1.3) * 900) * Math.max(0.7, scale), 1 + Math.floor(r() * 4), 12 + r() * 20, 26 + r() * 44);
    }
    /* A landmark for the first look at the sea from the starting beach. */
    var first = at(spawnAngle + 0.115, 150);
    put("arch", first, 13, 24, { turn: -spawnAngle + 0.5 });
    put("stack", at(spawnAngle + 0.135, 175), 9, 31);
    put("stack", at(spawnAngle + 0.095, 190), 5, 17);
    /* The "Albatros" lies against this one, see shipwreck() in terrain-places.js. */
    put("stack", at(spawnAngle - 0.17, 330), 14, 42);
    reef(spawnAngle + 0.085, 95, 16, 34, 3);
    reef(spawnAngle - 0.075, 70, 18, 40, 3.4);
    return rocks;
  }

  /**
   * Build all rocks. options: world (see plan), boulders and rock
   * (geometries), rockMaterial, and
   * addSolid(ax, az, bx, bz, radius) for those the player can reach; surf:
   * more places with foam.
   */
  function create(THREE, options) {
    var terrain = options.world.terrain, group = new THREE.Group();
    var stacks = [1, 2, 3, 4].map(function (seed) { return stackGeometry(THREE, seed); }), arch = archGeometry(THREE, 5);
    stacks.forEach(function (g, i) { g.userData.far = stackGeometry(THREE, i + 1, true); });
    arch.userData.far = archGeometry(THREE, 5, true);
    var detailed = [], small = [];
    function gap(ball, x, z) { return Math.hypot(ball.center.x - x, ball.center.z - z) - ball.radius; }
    var blocks = options.boulders.map(function (g, i) { return paint(THREE, g.clone(), 40 + i); }), low = paint(THREE, options.rock.clone(), 50);
    var material = options.rockMaterial;
    material.vertexColors = true;
    var foamMap = foamTexture(THREE), buckets = {}, foams = {}, triangles = 0;
    var foamMaterial = new THREE.MeshLambertMaterial({ map: foamMap, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    var tints = [0xffffff, 0xe9e4da, 0xdadfe2, 0xf0e4d0, 0xcfd2d0].map(function (c) { return new THREE.Color(c); });
    var rocks = plan(options.world), matrix = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();

    function foamRing(sector, x, z, turn, width, edge) {
      var soup = foams[sector] = foams[sector] || { pos: [], uv: [], col: [], nor: [], idx: [] }, n = 26, first = soup.pos.length / 3;
      for (var k = 0; k <= n; k++) {
        var a = k / n * 6.28319, r = edge(a), c = Math.cos(a - turn), s = Math.sin(a - turn);
        [[0.80, 1], [1.04, 0.95], [1 + width / r, 0]].forEach(function (band) {
          var d = r * band[0];
          soup.pos.push(x + c * d, 0.05, z + s * d); soup.nor.push(0, 1, 0);
          soup.uv.push((x + c * d) / 7, (z + s * d) / 7); soup.col.push(1, 1, 1, band[1]);
        });
        if (k < n) for (var b = 0; b < 2; b++) {
          var p = first + k * 3 + b;
          soup.idx.push(p, p + 3, p + 1, p + 1, p + 3, p + 4);
        }
      }
    }
    rocks.forEach(function (rock, i) {
      var sector = Math.floor((Math.atan2(rock.z, rock.x) / 6.28319 + 0.5) * SECTORS) % SECTORS;
      var ground = terrain.groundHeightAt(rock.x, rock.z), wet = ground < 0.1, shape, sx = rock.r, sy = rock.h, sz = rock.r, y = 0, name;
      var reach = Math.hypot(rock.x, rock.z) - terrain.coastRadius(Math.atan2(rock.z, rock.x)) < 110 + rock.r;
      var cos = Math.cos(rock.turn), sin = Math.sin(rock.turn);
      if (rock.kind === "stack") {
        name = "stack" + i % stacks.length; shape = stacks[i % stacks.length];
        /* On land the foot goes into the ground. */
        y = Math.max(0, ground);
        if (reach) options.addSolid(rock.x, rock.z, rock.x, rock.z, rock.r * 1.02);
        if (wet) foamRing(sector, rock.x, rock.z, rock.turn, 1.6 + rock.r * 0.22, function (a) { return rock.r * stackRadius(i % stacks.length + 1, a, 0); });
      } else if (rock.kind === "arch") {
        name = "arch"; shape = arch; sz = rock.r * 0.9;
        [-1, 1].forEach(function (side) {
          var x = rock.x + side * cos * rock.r * 1.02, z = rock.z - side * sin * rock.r * 1.02;
          if (reach) options.addSolid(x, z, x, z, rock.r * 0.50);
          foamRing(sector, x, z, rock.turn, 1.8 + rock.r * 0.12, function () { return rock.r * 0.50; });
        });
      } else {
        /* Rounded blocks: reefs lie flat at the surface, others on the sand. */
        var big = rock.kind === "shore" && rock.r > 2.2, pick = i % blocks.length;
        name = big ? "block" + pick : "rock"; shape = big ? blocks[pick] : low;
        sx = rock.r * 1.15; sz = rock.r * 0.86;
        if (rock.kind === "reef") y = rock.h * 0.15 + 0.1 * Math.sin(i * 7) - Math.max(0, -ground - 2.5) * 0.04;
        else y = Math.max(ground, -0.6) + rock.h * 0.20;
        /* Deep water: pull the block down instead of letting it float. */
        if (rock.kind === "reef" && ground < y - sy) { var top = y + sy; sy = (top - ground + 0.5) / 2; y = top - sy; }
        if (reach && y + sy > 0.35) options.addSolid(rock.x - cos * (sx - sz), rock.z + sin * (sx - sz), rock.x + cos * (sx - sz), rock.z - sin * (sx - sz), sz * 0.82);
        if (wet) foamRing(sector, rock.x, rock.z, rock.turn, 0.9 + rock.r * 0.25, function (a) {
          return 0.92 / Math.sqrt(Math.pow(Math.cos(a) / sx, 2) + Math.pow(Math.sin(a) / sz, 2));
        });
      }
      e.set(rock.tilt, rock.turn, rock.tilt * 0.6, "YXZ");
      matrix.compose(new THREE.Vector3(rock.x, y, rock.z), q.setFromEuler(e), new THREE.Vector3(sx, sy, sz));
      var key = sector + "|" + name + "|" + (rock.r > 11 ? "far" : "near"), bucket = buckets[key] = buckets[key] || { shape: shape, list: [] };
      bucket.list.push({ m: matrix.clone(), c: tints[(i * 7) % tints.length] });
    });
    /* Foam around other things out there: { x, z, turn, long, wide } (half axes). */
    (options.surf || []).forEach(function (s) {
      foamRing(Math.floor((Math.atan2(s.z, s.x) / 6.28319 + 0.5) * SECTORS) % SECTORS, s.x, s.z, s.turn, 4, function (a) { return 1 / Math.hypot(Math.cos(a) / s.long, Math.sin(a) / s.wide); });
    });
    Object.keys(buckets).forEach(function (key) {
      var bucket = buckets[key], mesh = new THREE.InstancedMesh(bucket.shape, material, bucket.list.length);
      bucket.list.forEach(function (item, i) { mesh.setMatrixAt(i, item.m); mesh.setColorAt(i, item.c); });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      if (bucket.shape.userData.far) detailed.push({ mesh: mesh, near: bucket.shape, far: bucket.shape.userData.far });
      else small.push(mesh);
      triangles += bucket.shape.attributes.position.count / 3 * bucket.list.length;
      group.add(mesh);
    });
    Object.keys(foams).forEach(function (key) {
      var soup = foams[key], g = MeshTools.bufferGeometry(THREE, { position: soup.pos, normal: soup.nor, uv: soup.uv, color: soup.col }, soup.idx, { color: 4 });
      var mesh = new THREE.Mesh(g, foamMaterial);
      mesh.renderOrder = 3;
      g.computeBoundingSphere();
      small.push(mesh);
      group.add(mesh);
    });
    group.userData.rocks = rocks;
    group.userData.triangles = triangles;
    /** Choose the detail of every sector for a viewer at (x, z). */
    group.userData.look = function (x, z) {
      detailed.forEach(function (d) {
        d.mesh.geometry = gap(d.mesh.boundingSphere, x, z) > FAR ? d.far : d.near;
      });
      small.forEach(function (mesh) { mesh.visible = gap(mesh.boundingSphere || mesh.geometry.boundingSphere, x, z) < SMALL_FAR; });
    };
    group.userData.update = function (time) {
      foamMap.offset.set(Math.sin(time * 0.23) * 0.10 + time * 0.006, Math.cos(time * 0.19) * 0.10);
      foamMaterial.opacity = 0.78 + 0.16 * Math.sin(time * 0.9);
    };
    return group;
  }

  InselAdventure.SeaRocks = { plan: plan, create: create };
})(typeof window !== "undefined" ? window : globalThis);
