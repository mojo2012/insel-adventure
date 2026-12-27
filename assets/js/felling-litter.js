/**
 * Insel Adventure - what stays on the ground when a lying tree is cut up.
 *
 * With the first cut the crown comes off the trunk: boughs with their leaves
 * (palms: whole fronds) lie where it was, with loose leaves between them, and
 * every cut leaves wood chips behind. All of it follows from the tree, so
 * nothing is saved; it withers and thins out until the tree has grown back.
 *
 * LitterRules decides what lies where (no DOM, tested in node), FellingLitter
 * draws it.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var REGROWN = 72;   // hours until the tree stands again

  function mix(a, b, f) { return a + (b - a) * f; }
  function clamp(v, low, high) { return Math.max(low, Math.min(high, v)); }

  var LitterRules = {
    /** 0 = just cut, 1 = dry and brown. */
    dryness: function (hours) { return clamp((hours - 6) / 42, 0, 1); },
    /** Share of the pieces still there: all of them at first, few before the tree is back. */
    amount: function (hours) { return clamp(1 - (hours - 40) / (REGROWN - 40) * 0.7, 0.3, 1); },
    /** Colour factors for withering leaves. */
    tint: function (hours) {
      var dry = LitterRules.dryness(hours);
      return [mix(1, 1.5, dry), mix(1, 0.92, dry), mix(1, 0.72, dry)];
    },
    /**
     * tree: { kind ("palm" | "leafy" | "pine"), length (of the trunk), crown (radius),
     * leaf (length of a frond), total, left (pieces of trunk), random() }.
     * Places are along the trunk (from its cut end) and beside it, in metres.
     */
    plan: function (tree) {
      var random = tree.random, boughs = [], leaves = [], chips = [], i;
      if (!(tree.left < tree.total)) return { boughs: boughs, leaves: leaves, chips: chips };
      var palm = tree.kind === "palm", crown = clamp(tree.crown, 0.5, 9), L = tree.length;
      var count = palm ? 15 : Math.round(clamp(4 + crown * 1.9, 5, 18));
      for (i = 0; i < count; i++) {
        /* Palms carry everything at the tip, pines nearly down to the foot. */
        var along = palm ? L + (random() - 0.5) * 2.4 : L * mix(tree.kind === "pine" ? 0.35 : 0.55, 1.08, (i + random()) / count);
        var hand = i % 2 ? 1 : -1, out = palm ? random() * 1.1 : 0.3 + random() * crown * 0.5;
        var turn = palm ? hand * mix(0.1, 2.9, (i * 7 % count + random()) / count) : hand * (0.5 + random() * 1.1);
        boughs.push({ along: along, side: hand * out, turn: turn, lift: 0.04 + random() * 0.10 + (palm ? i * 0.012 : 0),
          length: palm ? tree.leaf * (0.95 + random() * 0.25) : clamp(crown * (0.55 + random() * 0.35), 0.8, 2.6), bare: !palm && i % 5 === 4 });
      }
      var patches = palm ? 0 : Math.round(clamp(crown * 2.2, 3, 14));   // fronds stay whole
      for (i = 0; i < patches; i++) {
        leaves.push({ along: L * mix(0.5, 1.12, random()), side: (random() - 0.5) * 1.7 * crown, turn: random() * 6.283, size: 0.8 + random() * 0.7 });
      }
      for (i = tree.left; i < tree.total; i++) {
        chips.push({ along: L * i / tree.total, side: (random() - 0.5) * 0.3, turn: random() * 6.283, size: 0.45 + tree.radius * 1.2 });
      }
      return { boughs: boughs, leaves: leaves, chips: chips };
    }
  };

  /** Many small flat pieces within radius 1; each one a little folded and tilted. */
  function scatter(THREE, count, long, wide, colors, seed) {
    var random = InselAdventure.SeededRandom.source(seed), pos = [], col = [];
    for (var i = 0; i < count; i++) {
      var a = random() * 6.283, r = Math.pow(random(), 0.7), x = Math.cos(a) * r, z = Math.sin(a) * r, y = 0.015 + random() * 0.05;
      var turn = random() * 6.283, l = long * (0.6 + random() * 0.7) / 2, w = wide * (0.7 + random() * 0.6) / 2;
      var c = Math.cos(turn), s = Math.sin(turn), tilt = (random() - 0.5) * 0.9 * l, fold = random() * w * 0.8;
      var color = colors[i % colors.length], tone = 0.75 + random() * 0.4;
      [[-l, 0, -tilt], [0, w, fold], [l, 0, tilt], [-l, 0, -tilt], [l, 0, tilt], [0, -w, fold]].forEach(function (p) {
        pos.push(x + p[0] * c - p[1] * s, y + Math.max(p[2], -0.01), z - p[0] * s - p[1] * c);
        col.push(color[0] * tone, color[1] * tone, color[2] * tone);
      });
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    /* Lit like the ground they lie on, whichever way they are turned. */
    g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map(function (_v, i) { return i % 3 === 1 ? 1 : 0; }), 3));
    return g;
  }

  /**
   * Leafy twigs along a bough of length 1 that lies along +Z: cards with the
   * leaves of the crown, some flat on the ground, some sticking up.
   * tall: how much of the height of the leaf picture one twig takes.
   */
  function twigs(THREE, tall, seed) {
    var random = InselAdventure.SeededRandom.source(seed), pos = [], uv = [], col = [], index = [];
    for (var i = 0; i < 42; i++) {
      var from = 0.22 + 0.74 * i / 41, hand = i % 2 ? 1 : -1, turn = hand * mix(1.15, 0.25, i / 41) + (random() - 0.5) * 0.6;
      var long = mix(0.29, 0.20, i / 41) * (0.8 + random() * 0.4), half = long * 0.42, rise = i % 3 ? random() * 0.25 : 0.35 + random() * 0.5, roll = (random() - 0.5) * 1.1;
      var dx = Math.sin(turn), dz = Math.cos(turn), u0 = random() < 0.5 ? 0 : 0.5, at = pos.length / 3;
      for (var k = 0; k <= 2; k++) {
        /* Rises from the bough and sinks again towards its tip. */
        var f = k / 2, y = 0.03 + long * rise * Math.sin(f * 2.4), tone = mix(0.55, 1, f) * (0.85 + random() * 0.2);
        for (var q = -1; q <= 1; q += 2) {
          pos.push(dx * long * f + dz * half * q, Math.max(0.01, y + q * half * Math.sin(roll) * 0.6), from + dz * long * f - dx * half * q);
          uv.push(u0 + (q + 1) / 4, 0.002 + f * tall);
          col.push(tone, tone, tone);
        }
        if (k) index.push(at + k * 2 - 2, at + k * 2 - 1, at + k * 2 + 1, at + k * 2 - 2, at + k * 2 + 1, at + k * 2);
      }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map(function (_v, i) { return i % 3 === 1 ? 1 : 0; }), 3));
    g.setIndex(index);
    return g;
  }

  /**
   * options: scene, height(x, z), hours(), distance, clearings(x, z, r) (nothing lies there),
   * part(name) -> geometry, material(name) of tree parts.
   */
  function create(THREE, options) {
    var places = new Map(), up = new THREE.Vector3(), side = new THREE.Vector3(), ahead = new THREE.Vector3();
    var loose = {
      leaves: { geometry: scatter(THREE, 70, 0.13, 0.07, [[0.24, 0.33, 0.09], [0.33, 0.36, 0.11], [0.19, 0.28, 0.08]], 31) },
      chips: { geometry: scatter(THREE, 80, 0.075, 0.035, [[0.62, 0.45, 0.26], [0.72, 0.56, 0.35], [0.50, 0.35, 0.19]], 37) }
    };
    /* Birch and willow have twigs over the full height of their picture, the others over half of it. */
    var leafy = { full: twigs(THREE, 0.99, 41), half: twigs(THREE, 0.48, 43) };
    function shapeOf(name) {
      if (name.indexOf("twigs:") === 0) return /Birch|Willow/.test(name) ? leafy.full : leafy.half;
      return options.part(name);
    }
    Object.keys(loose).forEach(function (name) { loose[name].material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); });

    /** Frame on the ground: +Z along yaw for length metres, +Y away from the ground. */
    function lay(x, z, yaw, length, lift) {
      var dx = Math.sin(yaw), dz = Math.cos(yaw), y = options.height(x, z), e = 0.4;
      ahead.set(dx * length, options.height(x + dx * length, z + dz * length) - y, dz * length).normalize();
      side.set(dz * e * 2, options.height(x + dz * e, z - dx * e) - options.height(x - dz * e, z + dx * e), -dx * e * 2).normalize();
      up.crossVectors(ahead, side).normalize();
      side.crossVectors(up, ahead);
      return new THREE.Matrix4().makeBasis(side, up, ahead).setPosition(x, y + lift, z);
    }
    var tipOver = new THREE.Matrix4().makeRotationX(Math.PI / 2), frondDown = new THREE.Matrix4().makeRotationX(Math.PI / 2 - 0.2);
    function scaled(x, y, z) { return new THREE.Matrix4().makeScale(x, y, z); }

    function build(place) {
      var tree = place.tree, hours = Math.max(0, options.hours() - tree.since), sets = {};
      var plan = LitterRules.plan(Object.assign({ random: InselAdventure.SeededRandom.source(tree.seed) }, tree));
      var dx = Math.sin(tree.dir), dz = Math.cos(tree.dir), rate = LitterRules.tint(hours), share = LitterRules.amount(hours);
      var clearings = options.clearings(tree.x + dx * tree.length * 0.7, tree.z + dz * tree.length * 0.7, tree.length + tree.crown);
      var leafColor = new THREE.Color(tree.leafColor), dry = LitterRules.dryness(hours);
      /* Lying flat they catch more light than in the crown. */
      leafColor.multiplyScalar(0.8);
      leafColor.r *= rate[0]; leafColor.g *= rate[1]; leafColor.b *= rate[2];
      var limbColor = new THREE.Color(tree.limbColor), plain = new THREE.Color(1, 1, 1), looseColor = new THREE.Color(1 + dry * 0.7, 1 - dry * 0.1, 1 - dry * 0.1);
      function put(name, matrix, color) {
        var set = sets[name] = sets[name] || { m: [], c: [] };
        set.m.push(matrix); set.c.push(color);
      }
      function each(list, some, draw) {
        list.slice(0, Math.ceil(list.length * some)).forEach(function (p) {
          var x = tree.x + dx * p.along + dz * p.side, z = tree.z + dz * p.along - dx * p.side;
          if (clearings.some(function (c) { return c.covers ? c.covers(x, z) : Math.hypot(c.x - x, c.z - z) < c.r + 0.3; })) return;
          draw(p, x, z);
        });
      }
      each(plan.boughs, share, function (p, x, z) {
        var l = p.length, at = lay(x, z, tree.dir + p.turn, l * 0.75, p.lift);
        if (tree.kind === "palm") {
          /* They fell every which way: the middle lies about where the crown was. */
          at.multiply(new THREE.Matrix4().makeTranslation(0, 0, -l * 0.22));
          put(tree.leafPart, at.multiply(frondDown).multiply(scaled(l * 0.46, l, l * 0.25)), leafColor);
          return;
        }
        if (tree.limbPart) put(tree.limbPart, at.clone().multiply(tipOver).multiply(scaled(l * 0.24, l, l * 0.17)), limbColor);
        if (p.bare) return;
        if (tree.kind === "pine") {
          put(tree.leafPart, at.multiply(new THREE.Matrix4().makeTranslation(0, 0.05, l * 0.15)).multiply(tipOver).multiply(scaled(l * 0.34, l * 0.95, l * 0.14)), leafColor);
          return;
        }
        put("twigs:" + tree.leafPart, at.multiply(scaled(p.side > 0 ? l : -l, l * 0.8, l)), leafColor);
      });
      if (tree.kind !== "pine") each(plan.leaves, share, function (p, x, z) { put("leaves", lay(x, z, p.turn, 0.8, 0.01).multiply(scaled(p.size, 1, p.size)), looseColor); });
      each(plan.chips, 1, function (p, x, z) { put("chips", lay(x, z, p.turn, 0.6, 0.01).multiply(scaled(p.size, 1, p.size)), plain); });
      Object.keys(sets).forEach(function (name) {
        var own = loose[name], set = sets[name];
        var mesh = new THREE.InstancedMesh(own ? own.geometry : shapeOf(name), own ? own.material : options.material(name.replace("twigs:", "")), set.m.length);
        set.m.forEach(function (m, i) { mesh.setMatrixAt(i, m); mesh.setColorAt(i, set.c[i]); });
        mesh.castShadow = !own; mesh.receiveShadow = true;
        mesh.name = "litter:" + name;
        place.group.add(mesh);
      });
    }
    function empty(place) {
      place.group.children.slice().forEach(function (mesh) { place.group.remove(mesh); mesh.dispose(); });   // the shapes are shared
    }
    /** Changes when it has to be laid out anew: it withers, or something was built there. */
    function state(place) {
      var tree = place.tree, reach = tree.length + tree.crown;
      return Math.floor((options.hours() - tree.since) / 6) + ":" + options.clearings(tree.x, tree.z, reach).length;
    }
    function hide(key) {
      var place = places.get(key);
      if (!place) return;
      empty(place);
      options.scene.remove(place.group);
      places.delete(key);
    }
    return {
      places: places, hide: hide,
      /** tree: as for LitterRules.plan, and x, z (cut end), dir, seed, since (hour), leafPart, limbPart, leafColor, limbColor. */
      show: function (key, tree) {
        hide(key);
        if (!(tree.left < tree.total)) return;
        var /** @type {any} */ place = { tree: tree, group: new THREE.Group(), state: null };
        place.group.name = "felling litter";
        options.scene.add(place.group);
        places.set(key, place);
        place.state = state(place);
        build(place);
      },
      update: function (x, z) {
        places.forEach(function (place) {
          place.group.visible = Math.hypot(place.tree.x - x, place.tree.z - z) < options.distance + place.tree.length;
          if (!place.group.visible) return;
          var now = state(place);
          if (now === place.state) return;
          place.state = now;
          empty(place);
          build(place);
        });
      }
    };
  }

  InselAdventure.LitterRules = LitterRules;
  InselAdventure.FellingLitter = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = { LitterRules: LitterRules };
})(typeof window !== "undefined" ? window : globalThis);
