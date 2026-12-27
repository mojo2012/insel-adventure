/**
 * Insel Adventure - bodies of the animals.
 *
 * The bodies are files (assets/models/animals): one skin over a small skeleton, metres,
 * looking along +Z, feet at y = 0. Here is how they walk, and what every animal gets of
 * its own: bones, size, coat. Shape and material of a kind are shared.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var tools = InselAdventure.NatureModels.textureTools;

  /* Bones of the four-legged, in the order of the file: 0 rump, 1 chest, 2 neck, 3 head,
     4 tail, 5 tail tip, then per leg (front left, front right, hind left, hind right)
     upper, lower, foot. gait: metres a step, height and phase of the feet, pitch of neck
     and head while grazing. */
  var KINDS = {
    deer: { gait: { walk: 1.15, run: 3.4, lift: 0.13, bob: 0.02, graze: [1.95, -0.70], alert: -0.10 } },
    boar: { gait: { walk: 0.85, run: 2.2, lift: 0.08, bob: 0.015, graze: [0.42, 0.30], alert: -0.12 } },
    monkey: { gait: { walk: 0.55, run: 1.5, lift: 0.07, bob: 0.012, graze: [0.25, 0.25], alert: -0.15 }, sits: true },
    iguana: { gait: { walk: 0.22, run: 0.6, lift: 0.03, bob: 0.003, graze: [0.05, 0.05], alert: -0.28 }, scales: true },
    horse: { gait: { walk: 1.95, trot: 2.7, run: 5.4, lift: 0.17, bob: 0.028, graze: [1.55, -0.42], alert: -0.14, trotPhase: [0, 0.5, 0.5, 0] } }
  };

  var FAR = 35;   // metres; from there the simpler shape in the file differs by less than a pixel

  /* ---------- Coat ---------- */
  function coatTexture(THREE, seed, stretch, contrast) {
    var n = 128, data = new Uint8Array(n * n * 4);
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var v = tools.tileFbm(x / n, y / n, stretch ? 14 : 18, stretch ? 48 : 18, 3, seed), i = (y * n + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255 * Math.max(0, Math.min(1, 1 - contrast + contrast * 2 * (v - 0.25))); data[i + 3] = 255;
    }
    var t = tools.dataTexture(THREE, data, n, n, false);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  /* ---------- Library ---------- */
  /** options: models, low (graphics). Returns { build(kind), make(kind, variant) }. */
  function create(THREE, options) {
    var low = options.low, built = {}, bumps = {};
    var bump = { fur: function () { return coatTexture(THREE, 71, true, 0.55); }, scales: function () { return coatTexture(THREE, 73, false, 0.6); } };
    /* Mirrored light of the sky: little in fur, much in a wet eye. */
    var SHEEN = { fur: 0.4, scales: 0.4, skin: 0.6, eye: 1.6 };

    function finish(material) {
      var surface = material.userData.surface;
      if (SHEEN[material.name]) material.envMapIntensity = SHEEN[material.name];
      if (!bump[surface]) return;
      material.bumpMap = bumps[surface] = bumps[surface] || bump[surface]();
      material.bumpScale = material.userData.bump;
    }
    function build(kind) {
      if (built[kind]) return built[kind];
      /** @type {any} */
      var made = built[kind] = { coats: {} };
      options.models.file("animals/" + kind).traverse(function (o) {
        if (o.isSkinnedMesh) { made.geometry = o.geometry; made.material = o.material; made.order = o.skeleton.bones.map(function (b) { return b.name; }); made.first = o.skeleton.bones[0]; }
        if (o.isMesh) { finish(o.material); o.castShadow = o.name === "antlers"; }
      });
      var simpler = InselAdventure.FarShapes.of(THREE, made.geometry);
      if (low) made.geometry = simpler;
      made.geometry.computeBoundingSphere();
      made.far = { geometry: simpler, coats: {} };
      return made;
    }
    /** The body in another coat: colours of its own (_COLOR_<coat> in the file), all else shared. */
    function coatGeometry(b, coat) {
      var color = b.geometry.attributes["_color_" + coat];
      if (!b.coats[coat]) {
        var g = b.coats[coat] = new THREE.BufferGeometry();
        g.setIndex(b.geometry.index);
        Object.keys(b.geometry.attributes).forEach(function (name) { if (!/^_color_/.test(name)) g.setAttribute(name, b.geometry.attributes[name]); });
        if (color) g.setAttribute("color", color);
      }
      return b.coats[coat];
    }
    return {
      build: build,
      /** variant: { size, male, coat } */
      make: function (kind, variant) {
        var b = build(kind), root = new THREE.Group(), body = new THREE.Group(), first = b.first.clone(true);
        var bones = b.order.map(function (name) { return first.getObjectByName(name); });
        var near = coatGeometry(b, variant.coat), far = coatGeometry(b.far, variant.coat);
        var mesh = new THREE.SkinnedMesh(near, b.material), antlers = first.getObjectByName("antlers");
        mesh.add(first); mesh.bind(new THREE.Skeleton(bones));
        mesh.castShadow = true; mesh.receiveShadow = !low;
        /* Room for every pose, so that nothing vanishes at the edge of the picture. */
        mesh.boundingSphere = b.geometry.boundingSphere.clone(); mesh.boundingSphere.radius *= 1.9;
        if (antlers && !variant.male) antlers.removeFromParent();
        body.add(mesh); root.add(body); root.scale.setScalar(variant.size || 1);
        return { root: root, body: body, bones: bones, mesh: mesh, rest: bones.map(function (q) { return q.position.clone(); }), spec: KINDS[kind], kind: kind,
          /** Takes the simpler shape when it is that many metres away. */
          look: function (/** @type {number} */ d) { mesh.geometry = d > FAR ? far : near; } };
      }
    };
  }

  InselAdventure.AnimalModels = { create: create, KINDS: KINDS };
})(typeof window !== "undefined" ? window : globalThis);
