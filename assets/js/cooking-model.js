/**
 * Insel Adventure - what lies over the campfire while cooking.
 *
 * Grilled food turns on a stick that rests in two forked branches; food from
 * the pan sizzles in an iron pan on a rack of green wood over the edge of it.
 * Everything browns with the progress of the job and steams a little.
 * The caller says which food, how far it is and where the fire is.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  /** Raw and cooked colour of each kind of piece. */
  var TONES = {
    fish: [0x8fa8b4, 0xa8682c], meat: [0xb8433a, 0x6e3a1c], crab: [0x7d5a48, 0xc8481e],
    frog: [0xb9b57c, 0xb07a34], porcini: [0xc9a878, 0x8a5a2a]
  };

  /** options: { softTexture }. Returns { group, show(food, pan, progress, time), hide() }. */
  function create(THREE, options) {
    var group = new THREE.Group(), foods = {};
    group.visible = false;
    function material(color, roughness, metalness) {
      return new THREE.MeshStandardMaterial({ color: color, roughness: roughness == null ? 0.9 : roughness, metalness: metalness || 0 });
    }
    var wood = material(0x6b4a2c), green = material(0x55502c), iron = material(0x2b2c2f, 0.5, 0.55);
    var paint = {}, tones = {};
    Object.keys(TONES).forEach(function (kind) {
      paint[kind] = material(TONES[kind][0], 0.55);
      tones[kind] = TONES[kind].map(function (hex) { return new THREE.Color(hex); });
    });
    function add(parent, geometry, mat, x, y, z, rx, ry, rz) {
      var mesh = new THREE.Mesh(geometry, mat);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx || 0, ry || 0, rz || 0);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    }
    function ball(sx, sy, sz) {
      var g = new THREE.SphereGeometry(1, 14, 10);
      g.scale(sx, sy, sz);
      return g;
    }
    /** One piece of about 0.4 m, lying along x around its own axis. */
    function piece(kind) {
      var g = new THREE.Group(), m = paint[kind], s;
      if (kind === "fish") {
        add(g, ball(0.20, 0.085, 0.05), m, 0, 0, 0);
        add(g, new THREE.ConeGeometry(0.085, 0.12, 3).scale(1, 1, 0.25), m, -0.235, 0, 0, 0, 0, -Math.PI / 2);
        add(g, new THREE.ConeGeometry(0.05, 0.09, 3).scale(1, 1, 0.25), m, 0.01, 0.09, 0, 0, 0, 0.5);
        for (s = -1; s < 2; s += 2) add(g, ball(0.012, 0.012, 0.006), iron, 0.15, 0.02, s * 0.034);
      } else if (kind === "meat") {
        add(g, ball(0.19, 0.115, 0.10), m, 0.02, 0, 0);
        add(g, ball(0.10, 0.085, 0.085), m, -0.10, 0.02, 0.02);
      } else if (kind === "crab") {
        add(g, ball(0.12, 0.05, 0.095), m, 0, 0, 0);
        for (s = -1; s < 2; s += 2) {
          for (var k = 0; k < 3; k++) add(g, new THREE.CylinderGeometry(0.010, 0.016, 0.15, 5), m, s * 0.15, -0.02, -0.05 + k * 0.04, 0, s * (k - 1) * 0.3, s * 1.9);
          add(g, ball(0.055, 0.025, 0.035), m, s * 0.13, 0.01, 0.13, 0, s * 0.5);
        }
      } else if (kind === "frog") {
        for (s = -1; s < 2; s += 2) {
          add(g, ball(0.075, 0.036, 0.036), m, 0.05, 0, s * 0.042, 0, s * 0.35);
          add(g, new THREE.CylinderGeometry(0.014, 0.022, 0.15, 6), m, -0.07, 0, s * 0.05, 0, s * -0.3, Math.PI / 2);
        }
        add(g, ball(0.045, 0.04, 0.05), m, 0.11, 0, 0);
      } else {
        add(g, ball(0.055, 0.03, 0.055), m, 0, 0.012, 0);
        add(g, new THREE.CylinderGeometry(0.018, 0.026, 0.06, 7), m, 0.04, 0, 0, 0, 0, Math.PI / 2);
      }
      return g;
    }

    /* Spit: forked branches left and right, the stick turns with the food. */
    var spit = new THREE.Group(), turning = new THREE.Group(), BAR = 1.22, RACK = 1.0;
    [-1, 1].forEach(function (s) {
      add(spit, new THREE.CylinderGeometry(0.030, 0.042, BAR + 0.1, 7), wood, s * 1.18, BAR / 2 - 0.05, 0);
      add(spit, new THREE.CylinderGeometry(0.018, 0.026, 0.22, 6), wood, s * 1.18, BAR + 0.06, 0.055, 0.5);
      add(spit, new THREE.CylinderGeometry(0.018, 0.026, 0.22, 6), wood, s * 1.18, BAR + 0.06, -0.055, -0.5);
    });
    turning.position.y = BAR + 0.03;
    add(turning, new THREE.CylinderGeometry(0.016, 0.020, 2.75, 7), wood, 0, 0, 0, 0, 0, Math.PI / 2);
    spit.add(turning);
    /* Pan on a rack above the burning logs, its handle towards the cook. */
    var hearth = new THREE.Group(), pan = new THREE.Group();
    [-0.05, 1.30].forEach(function (z) {
      [-1, 1].forEach(function (s) { add(hearth, new THREE.CylinderGeometry(0.030, 0.042, RACK + 0.12, 7), wood, s * 0.62, RACK / 2 - 0.02, z); });
      add(hearth, new THREE.CylinderGeometry(0.028, 0.032, 1.42, 7), green, 0, RACK - 0.09, z, 0, 0, Math.PI / 2);
    });
    [-1, 1].forEach(function (s) { add(hearth, new THREE.CylinderGeometry(0.030, 0.036, 1.6, 8), green, s * 0.21, RACK - 0.035, 0.62, Math.PI / 2); });
    pan.position.set(0, RACK + 0.018, 0.62);
    var profile = [[0, 0], [0.27, 0], [0.36, 0.085], [0.375, 0.088], [0.29, -0.018], [0, -0.018]].map(function (q) { return new THREE.Vector2(q[0], q[1]); });
    var bowl = add(pan, new THREE.LatheGeometry(profile, 30), iron, 0, 0, 0);
    bowl.receiveShadow = true;
    iron.side = THREE.DoubleSide;
    add(pan, new THREE.BoxGeometry(0.045, 0.016, 0.34), iron, 0, 0.115, 0.52, -0.14);
    add(pan, new THREE.CylinderGeometry(0.021, 0.024, 0.32, 8), wood, 0, 0.165, 0.83, Math.PI / 2 - 0.14);
    hearth.add(pan);
    group.add(spit, hearth);

    /** What hangs or lies there, built when it is first cooked. */
    function meal(kinds, inPan) {
      var key = (inPan ? "pan:" : "spit:") + kinds.join("+");
      if (foods[key]) return foods[key];
      var g = new THREE.Group();
      if (inPan) {
        var many = kinds.length > 1 ? kinds : [kinds[0], kinds[0]];
        many.forEach(function (kind, i) {
          var a = i / many.length * Math.PI * 2 + 0.4, p = piece(kind);
          p.position.set(Math.cos(a) * 0.115, 0.045, Math.sin(a) * 0.115);
          p.rotation.set(kind === "fish" ? Math.PI / 2 : 0, 0, kind === "fish" ? a : 0);
          if (kind !== "fish") p.rotation.y = a;
          p.scale.setScalar(kind === "porcini" ? 1.1 : 0.72);
          g.add(p);
        });
        pan.add(g);
      } else {
        g.add(piece(kinds[0]));
        turning.add(g);
      }
      return (foods[key] = g);
    }
    var steam = [];
    for (var i = 0; i < 5; i++) {
      var puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: options.softTexture, color: 0xe6e3dc, transparent: true, opacity: 0, depthWrite: false }));
      steam.push(puff);
      group.add(puff);
    }

    /** kinds: raw pieces, e.g. ["fish"]; progress 0..1; time in seconds. */
    function show(kinds, inPan, progress, time) {
      var now = meal(kinds, inPan);
      Object.keys(foods).forEach(function (key) { foods[key].visible = foods[key] === now; });
      group.visible = true;
      spit.visible = !inPan;
      hearth.visible = inPan;
      kinds.forEach(function (kind) { paint[kind].color.copy(tones[kind][0]).lerp(tones[kind][1], Math.max(0, Math.min(1, progress))); });
      turning.rotation.x = time * 0.9;
      /* The cook shakes the pan now and then. */
      var shake = Math.max(0, Math.sin(time * 1.4) - 0.8) * 5;
      pan.position.z = 0.62 + Math.sin(time * 16) * 0.02 * shake;
      steam.forEach(function (puff, k) {
        var f = (time * 0.42 + k / steam.length) % 1, size = 0.14 + f * 0.36;
        puff.position.set(Math.sin(k * 2.4 + time * 0.6) * 0.10 + f * 0.16, (inPan ? RACK + 0.08 : BAR + 0.1) + f * 0.8, inPan ? 0.62 : 0);
        puff.scale.set(size, size, 1);
        puff.material.opacity = Math.sin(f * Math.PI) * 0.20 * (0.3 + 0.7 * progress);
      });
    }
    return { group: group, show: show, hide: function () { group.visible = false; } };
  }

  InselAdventure.CookingModel = { create: create, TONES: TONES };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.CookingModel;
})(typeof window !== "undefined" ? window : globalThis);
