/**
 * Insel Adventure - the places something is made at: furnace, charcoal kiln,
 * forge, smokehouse and salt pan.
 *
 * Numbers and names are in Catalogs.workshops (core.js). A new place needs a line
 * there and in Catalogs.buildings, and here a model and a function for its glow;
 * building, finding, saving, loading and the map follow from the table.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  /**
   * game: { S, groundH, groundBaseY, mat, clad, waterLook, builtStoneMaterial, isNight,
   * raise(made, list, radius) }. Returns the workshops of one game.
   */
  function create(THREE, game) {
    var TABLE = InselAdventure.Catalogs.workshops, KINDS = Object.keys(TABLE), Rules = InselAdventure.FurnaceRules;
    var S = game.S, groundH = game.groundH, groundBaseY = game.groundBaseY, mat = game.mat, clad = game.clad;
    var waterLook = game.waterLook, builtStoneMaterial = game.builtStoneMaterial, isNight = game.isNight;
    var lists = {};
    KINDS.forEach(function (kind) { lists[kind] = []; });

    /**
     * Stone furnace ("Schmelzofen"): a squat stone dome with a clay-lined
     * mouth, chimney and a stack of fired bricks beside it. While bricks
     * fire (and for a while after) the mouth glows, flames lick out and
     * the light flickers; cold, it is dark stone. The front (+z) faces
     * the player who built it.
     */
    function furnaceModel(x, z, rotY, heat) {
      var gy = groundH(x, z);
      var baseY = groundBaseY(x, z, 1.5);
      var g = new THREE.Group();
      g.position.set(x, gy, z);
      g.rotation.y = rotY;
      var stoneMat = builtStoneMaterial(0x8d8578, 0.6),
        stoneDark = builtStoneMaterial(0x6e675c, 0.6),
        clayMat = clad("clay", mat(0xa9714b, 1, true)),
        brickMat = clad("clay", mat(0xb3552e, 0.95, true)),
        brickDark = clad("clay", mat(0x9a4526, 0.95, true));
      var foundH = Math.max(0.5, gy - baseY + 0.5);
      var found = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.75, foundH, 14), stoneDark);
      found.position.y = (baseY - gy) + foundH / 2 - 0.28;
      found.castShadow = true; found.receiveShadow = true;
      g.add(found);
      /* Stone dome of stacked rings, narrowing to the chimney. */
      var rings = [[1.28, 0.42, 0.30], [1.22, 0.44, 0.74], [1.08, 0.42, 1.16],
        [0.88, 0.40, 1.56], [0.64, 0.38, 1.94]];
      rings.forEach(function (ring, ri) {
        var n = 11 - ri;
        for (var k = 0; k < n; k++) {
          var a = (k / n) * Math.PI * 2 + ri * 0.3;
          var st = new THREE.Mesh(new THREE.BoxGeometry(0.62, ring[1], 0.5),
            (k + ri) % 3 ? stoneMat : stoneDark);
          st.position.set(Math.cos(a) * ring[0], ring[2], Math.sin(a) * ring[0]);
          st.rotation.y = -a + Math.PI / 2;
          st.castShadow = true; st.receiveShadow = true;
          g.add(st);
        }
      });
      var cap = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.58, 0.5, 12), stoneDark);
      cap.position.y = 2.32; cap.castShadow = true;
      g.add(cap);
      var chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.75, 10), clayMat);
      chimney.position.y = 2.85; chimney.castShadow = true;
      g.add(chimney);
      /* Clay-lined mouth on the front, dark inside until it glows. */
      var mouth = new THREE.Mesh(new THREE.CircleGeometry(0.52, 18),
        new THREE.MeshStandardMaterial({ color: 0x1c130c, roughness: 1,
          emissive: 0xff5a14, emissiveIntensity: 0 }));
      mouth.position.set(0, 0.72, 1.24);
      g.add(mouth);
      var arch = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.13, 8, 18, Math.PI), clayMat);
      arch.position.set(0, 0.72, 1.26);
      arch.castShadow = true;
      g.add(arch);
      [-0.56, 0.56].forEach(function (px) {
        var jamb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.85, 0.3), clayMat);
        jamb.position.set(px, 0.42, 1.22);
        jamb.castShadow = true;
        g.add(jamb);
      });
      var sill = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 0.55), stoneDark);
      sill.position.set(0, 0.09, 1.35);
      sill.castShadow = true; sill.receiveShadow = true;
      g.add(sill);
      /* Embers and flame cones inside the mouth, shown while hot. */
      var embers = new THREE.Mesh(new THREE.CircleGeometry(0.4, 14),
        new THREE.MeshStandardMaterial({ color: 0x2a1408, roughness: 1,
          emissive: 0xff7a1e, emissiveIntensity: 0 }));
      embers.rotation.x = -Math.PI / 2;
      embers.position.set(0, 0.3, 1.05);
      g.add(embers);
      var flames = new THREE.Group();
      [[0, 0.62, 1.08, 0.34, 0.85, 0xf59a23], [-0.2, 0.52, 1.12, 0.22, 0.6, 0xff7a1e],
       [0.2, 0.55, 1.1, 0.24, 0.66, 0xffd23e]].forEach(function (f) {
        var cone = new THREE.Mesh(new THREE.ConeGeometry(f[3], f[4], 9),
          new THREE.MeshStandardMaterial({ color: f[5], roughness: 1,
            emissive: f[5], emissiveIntensity: 1.6, transparent: true, opacity: 0.9 }));
        cone.position.set(f[0], f[1], f[2]);
        flames.add(cone);
      });
      flames.visible = false;
      g.add(flames);
      /* A neat stack of fired bricks cooling beside the furnace. */
      for (var row = 0; row < 3; row++) {
        for (var col = 0; col < 2; col++) {
          var brick = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.2, 0.26),
            (row + col) % 2 ? brickMat : brickDark);
          brick.position.set(1.55 + (row % 2) * 0.06, 0.12 + row * 0.22,
            0.55 + col * 0.3);
          brick.rotation.y = (row % 2) * 0.12;
          brick.castShadow = true; brick.receiveShadow = true;
          g.add(brick);
        }
      }
      var light = new THREE.PointLight(0xff8c3a, 0, 18, 1.7);
      light.position.set(0, 1.1, 1.7);
      g.add(light);
      var furnace = { x: x, z: z, rot: rotY, group: g, kind: "furnace",
        mouth: mouth, embers: embers, flames: flames, light: light,
        heatUntil: heat > 0 ? S.playTime + heat : 0 };
      return furnace;
    }
    /** The glow, smoke and flames of one place in step with its heat. */
    function glowFurnace(f) {
      var hot = S.playTime < f.heatUntil;
      var dx = f.x - S.px, dz = f.z - S.pz;
      if (!hot || dx * dx + dz * dz > 160 * 160) {
        f.flames.visible = false;
        f.light.intensity = 0;
        f.mouth.material.emissiveIntensity = hot ? 0.55 : 0;
        f.embers.material.emissiveIntensity = hot ? 0.8 : 0;
        return;
      }
      var flicker = 0.82 + 0.18 * Math.sin(S.playTime * 11 + f.x) *
        Math.sin(S.playTime * 7.3 + f.z);
      f.flames.visible = true;
      f.flames.scale.set(1, flicker, 1);
      f.mouth.material.emissiveIntensity = 1.15 * flicker;
      f.embers.material.emissiveIntensity = 1.7 * flicker;
      f.light.intensity = (isNight() ? 20 : 11) * flicker;
    }

    /**
     * Charcoal kiln ("Köhlerei"): a wood stack under an earth mound with
     * a stone ring and a smoke hole on top. While wood carbonises, thick
     * smoke rises and the vents glow; the heat state persists.
     */
    function kilnModel(x, z, rotY, heat) {
      var gy = groundH(x, z);
      var baseY = groundBaseY(x, z, 1.9);
      var g = new THREE.Group();
      g.position.set(x, gy, z);
      g.rotation.y = rotY;
      var earthMat = clad("soil", mat(0x5d4a33, 1, true)), earthDark = clad("soil", mat(0x4a3a28, 1, true)),
        stoneMat = builtStoneMaterial(0x8d8578, 0.6),
        logMat = clad("wood", mat(0x7c4a26, 1, true)), logDark = clad("wood", mat(0x2e2118, 1, true));
      var foundH = Math.max(0.5, gy - baseY + 0.5);
      var found = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.25, foundH, 16), earthDark);
      found.position.y = (baseY - gy) + foundH / 2 - 0.28;
      found.castShadow = true; found.receiveShadow = true;
      g.add(found);
      /* Earth mound over the wood stack. */
      var mound = new THREE.Mesh(new THREE.SphereGeometry(1.75, 18, 12), earthMat);
      mound.scale.set(1, 0.72, 1);
      mound.position.y = 0.25;
      mound.castShadow = true; mound.receiveShadow = true;
      g.add(mound);
      var moundTop = new THREE.Mesh(new THREE.SphereGeometry(1.15, 16, 10), earthDark);
      moundTop.scale.set(1, 0.62, 1);
      moundTop.position.y = 0.95;
      moundTop.castShadow = true;
      g.add(moundTop);
      /* Stone ring and stacked logs at the front opening. */
      for (var k = 0; k < 13; k++) {
        var a = (k / 13) * Math.PI * 2;
        var st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3, 0), stoneMat);
        st.position.set(Math.cos(a) * 1.85, 0.22, Math.sin(a) * 1.85);
        st.rotation.set(k, k * 2.1, k * 0.7);
        st.castShadow = true;
        g.add(st);
      }
      for (var row = 0; row < 3; row++) {
        for (var col = 0; col < 3 - (row === 2 ? 1 : 0); col++) {
          var log = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 1.1, 8),
            row === 2 ? logDark : logMat);
          log.rotation.x = Math.PI / 2;
          log.position.set(-0.32 + col * 0.32 + row * 0.08, 0.2 + row * 0.27, 1.62);
          log.castShadow = true;
          g.add(log);
        }
      }
      var vent = new THREE.Mesh(new THREE.CircleGeometry(0.34, 14),
        new THREE.MeshStandardMaterial({ color: 0x1c130c, roughness: 1,
          emissive: 0xff5a14, emissiveIntensity: 0 }));
      vent.rotation.x = -Math.PI / 2;
      vent.position.y = 1.68;
      g.add(vent);
      /* Smoke puffs, shown and risen while the kiln works. */
      var smoke = new THREE.Group();
      for (var s = 0; s < 7; s++) {
        var puff = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8),
          new THREE.MeshStandardMaterial({ color: 0xb8b4ac, roughness: 1,
            transparent: true, opacity: 0.4 }));
        puff.position.set(0, 1.9 + s * 0.55, 0);
        smoke.add(puff);
      }
      smoke.visible = false;
      g.add(smoke);
      var light = new THREE.PointLight(0xff8c3a, 0, 14, 1.7);
      light.position.set(0, 1.2, 1.9);
      g.add(light);
      var kiln = { x: x, z: z, rot: rotY, group: g, kind: "kiln",
        vent: vent, smoke: smoke, light: light,
        heatUntil: heat > 0 ? S.playTime + heat : 0 };
      return kiln;
    }
    function glowKiln(f) {
      var hot = S.playTime < f.heatUntil;
      var dx = f.x - S.px, dz = f.z - S.pz;
      var near = dx * dx + dz * dz <= 160 * 160;
      f.smoke.visible = hot && near;
      f.vent.material.emissiveIntensity = hot ? 0.9 : 0;
      f.light.intensity = hot && near ? (isNight() ? 9 : 5) : 0;
      if (!f.smoke.visible) return;
      f.smoke.children.forEach(function (puff, i) {
        var phase = (S.playTime * 0.16 + i / 7) % 1;
        puff.position.set(Math.sin(phase * 5 + f.x) * 0.35 * phase,
          1.9 + phase * 3.6, Math.cos(phase * 4 + f.z) * 0.3 * phase);
        var scale = 0.7 + phase * 1.7;
        puff.scale.set(scale, scale * 0.8, scale);
        puff.material.opacity = 0.42 * (1 - phase);
      });
    }

    /**
     * Forge ("Schmiede"): stone hearth with glowing coals under a hood,
     * bellows beside it, anvil on a stump and a quench barrel. While
     * smelting or forging, the coals glow, flames show and the bellows
     * pump; the heat state persists.
     */
    function forgeModel(x, z, rotY, heat) {
      var gy = groundH(x, z);
      var baseY = groundBaseY(x, z, 1.9);
      var g = new THREE.Group();
      g.position.set(x, gy, z);
      g.rotation.y = rotY;
      var stoneMat = builtStoneMaterial(0x8d8578, 0.55),
        stoneDark = builtStoneMaterial(0x6e675c, 0.55),
        clayMat = clad("clay", mat(0xa9714b, 1, true)),
        woodMat = clad("wood", mat(0x7c4a26, 0.95, true)), woodDark = clad("wood", mat(0x5f4128, 0.95, true)),
        ironMat = clad("iron", mat(0x4a4f55, 0.55, true)), ironLight = clad("iron", mat(0x9aa2ab, 0.4, true));
      var foundH = Math.max(0.5, gy - baseY + 0.5);
      var found = new THREE.Mesh(new THREE.BoxGeometry(4.4, foundH, 3.6), stoneDark);
      found.position.y = (baseY - gy) + foundH / 2 - 0.28;
      found.castShadow = true; found.receiveShadow = true;
      g.add(found);
      /* Hearth: stone block with a coal bed on top, hood and chimney. */
      var hearth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.15, 1.7), stoneMat);
      hearth.position.set(-0.7, 0.58, -0.5);
      hearth.castShadow = true; hearth.receiveShadow = true;
      g.add(hearth);
      var coals = new THREE.Mesh(new THREE.CircleGeometry(0.72, 16),
        new THREE.MeshStandardMaterial({ color: 0x1c130c, roughness: 1,
          emissive: 0xff6a16, emissiveIntensity: 0.12 }));
      coals.rotation.x = -Math.PI / 2;
      coals.position.set(-0.7, 1.17, -0.5);
      g.add(coals);
      for (var k = 0; k < 9; k++) {
        var lump = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0),
          k % 3 ? mat(0x24201c, 1, true) : clayMat);
        lump.position.set(-0.7 + Math.cos(k * 2.4) * 0.45, 1.22,
          -0.5 + Math.sin(k * 2.4) * 0.4);
        g.add(lump);
      }
      var flames = new THREE.Group();
      [[-0.7, 1.55, -0.5, 0.34, 0.8, 0xf59a23], [-0.95, 1.45, -0.35, 0.22, 0.55, 0xffd23e],
       [-0.45, 1.48, -0.65, 0.24, 0.6, 0xff7a1e]].forEach(function (f) {
        var cone = new THREE.Mesh(new THREE.ConeGeometry(f[3], f[4], 9),
          new THREE.MeshStandardMaterial({ color: f[5], roughness: 1,
            emissive: f[5], emissiveIntensity: 1.6, transparent: true, opacity: 0.9 }));
        cone.position.set(f[0], f[1], f[2]);
        flames.add(cone);
      });
      flames.visible = false;
      g.add(flames);
      [-1.65, 0.25].forEach(function (px) {
        var post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 2.9, 8), woodMat);
        post.position.set(px, 1.45, -0.5);
        post.castShadow = true;
        g.add(post);
      });
      var hood = new THREE.Mesh(new THREE.ConeGeometry(1.55, 1.15, 4), clayMat);
      hood.rotation.y = Math.PI / 4;
      hood.position.set(-0.7, 3.15, -0.5);
      hood.castShadow = true;
      g.add(hood);
      var chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 1.1, 10), stoneDark);
      chimney.position.set(-0.7, 4.05, -0.5);
      chimney.castShadow = true;
      g.add(chimney);
      /* Bellows beside the hearth; they pump while the forge is hot. */
      var bellows = new THREE.Group();
      bellows.position.set(0.75, 0.95, -0.9);
      bellows.rotation.y = -0.5;
      var bag = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 9),
        clad("wood", mat(0x9a6a44, 1, true)));
      bag.scale.set(1.25, 0.55, 0.8);
      bag.castShadow = true;
      bellows.add(bag);
      [-0.34, 0.34].forEach(function (py) {
        var board = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 0.85), woodMat);
        board.position.y = py;
        board.castShadow = true;
        bellows.add(board);
      });
      var nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 0.7, 8), ironMat);
      nozzle.rotation.z = Math.PI / 2;
      nozzle.position.x = -1.0;
      bellows.add(nozzle);
      var handle = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.14), woodDark);
      handle.position.set(1.05, 0.34, 0);
      bellows.add(handle);
      g.add(bellows);
      var bellowsStand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.95, 0.18), woodDark);
      bellowsStand.position.set(0.75, 0.48, -0.9);
      bellowsStand.castShadow = true;
      g.add(bellowsStand);
      /* Anvil on a stump, hammer resting on it. */
      var stump = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.72, 12), woodDark);
      stump.position.set(1.15, 0.36, 0.85);
      stump.castShadow = true; stump.receiveShadow = true;
      g.add(stump);
      var anvilBase = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.4), ironMat);
      anvilBase.position.set(1.15, 0.83, 0.85);
      anvilBase.castShadow = true;
      g.add(anvilBase);
      var anvilTop = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.24, 0.34), ironLight);
      anvilTop.position.set(1.15, 1.06, 0.85);
      anvilTop.castShadow = true;
      g.add(anvilTop);
      var horn = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.55, 10), ironLight);
      horn.rotation.z = Math.PI / 2;
      horn.position.set(1.95, 1.06, 0.85);
      horn.castShadow = true;
      g.add(horn);
      var hammerHead = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.16), ironMat);
      hammerHead.position.set(0.95, 1.26, 0.85);
      g.add(hammerHead);
      var hammerGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.62, 7), woodMat);
      hammerGrip.rotation.z = 1.1;
      hammerGrip.position.set(1.22, 1.32, 0.85);
      g.add(hammerGrip);
      /* Quench barrel with water. */
      var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.85, 12, 1, true),
        clad("wood", new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.95,
          side: THREE.DoubleSide })));
      barrel.position.set(-1.7, 0.43, 0.95);
      barrel.castShadow = true;
      g.add(barrel);
      var barrelWater = new THREE.Mesh(new THREE.CircleGeometry(0.38, 14), waterLook.basin);
      barrelWater.rotation.x = -Math.PI / 2;
      barrelWater.position.set(-1.7, 0.78, 0.95);
      barrelWater.renderOrder = 2;
      g.add(barrelWater);
      var light = new THREE.PointLight(0xff8c3a, 0, 20, 1.7);
      light.position.set(-0.7, 1.9, -0.2);
      g.add(light);
      var forge = { x: x, z: z, rot: rotY, group: g, kind: "forge",
        coals: coals, flames: flames, bellows: bellows, light: light,
        heatUntil: heat > 0 ? S.playTime + heat : 0 };
      return forge;
    }
    function glowForge(f) {
      var hot = S.playTime < f.heatUntil;
      var dx = f.x - S.px, dz = f.z - S.pz;
      var near = dx * dx + dz * dz <= 160 * 160;
      var flicker = 0.82 + 0.18 * Math.sin(S.playTime * 12 + f.x) *
        Math.sin(S.playTime * 8.1 + f.z);
      f.flames.visible = hot && near;
      if (f.flames.visible) f.flames.scale.set(1, flicker, 1);
      f.coals.material.emissiveIntensity = hot ? 1.8 * flicker : 0.12;
      f.light.intensity = hot && near ? (isNight() ? 22 : 12) * flicker : 0;
      /* The bellows pump while the forge works. */
      var pump = hot && near ? 1 + 0.28 * Math.sin(S.playTime * 3.4) : 1;
      f.bellows.scale.set(1, pump, 1);
    }

    /**
     * Smokehouse ("Räucherofen"): a stone firebox under a wooden smoking
     * chamber with slatted walls, a pitched roof and a chimney. Fish,
     * meat and crab hang from a rod in the open front. While smoking,
     * thick smoke rises from the chimney, the firebox glows and flames
     * show; the heat state persists like the furnace's.
     */
    function smokehouseModel(x, z, rotY, heat) {
      var gy = groundH(x, z);
      var baseY = groundBaseY(x, z, 1.6);
      var g = new THREE.Group();
      g.position.set(x, gy, z);
      g.rotation.y = rotY;
      var stoneMat = builtStoneMaterial(0x8d8578, 0.6),
        stoneDark = builtStoneMaterial(0x6e675c, 0.6),
        clayMat = clad("clay", mat(0xa9714b, 1, true)),
        woodMat = clad("wood", mat(0x7c4a26, 0.95, true)), woodDark = clad("wood", mat(0x5f4128, 0.95, true)),
        woodLight = clad("wood", mat(0x9a6b3f, 0.95, true));
      var foundH = Math.max(0.5, gy - baseY + 0.5);
      var found = new THREE.Mesh(new THREE.BoxGeometry(2.9, foundH, 2.5), stoneDark);
      found.position.y = (baseY - gy) + foundH / 2 - 0.28;
      found.castShadow = true; found.receiveShadow = true;
      g.add(found);
      /* Stone firebox with a clay-lined mouth on the front. */
      var firebox = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.95, 1.9), stoneMat);
      firebox.position.y = 0.48;
      firebox.castShadow = true; firebox.receiveShadow = true;
      g.add(firebox);
      var mouth = new THREE.Mesh(new THREE.CircleGeometry(0.36, 16),
        new THREE.MeshStandardMaterial({ color: 0x1c130c, roughness: 1,
          emissive: 0xff5a14, emissiveIntensity: 0 }));
      mouth.position.set(0, 0.46, 0.96);
      g.add(mouth);
      var arch = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.1, 8, 16, Math.PI), clayMat);
      arch.position.set(0, 0.46, 0.97);
      arch.castShadow = true;
      g.add(arch);
      var embers = new THREE.Mesh(new THREE.CircleGeometry(0.28, 12),
        new THREE.MeshStandardMaterial({ color: 0x2a1408, roughness: 1,
          emissive: 0xff7a1e, emissiveIntensity: 0 }));
      embers.rotation.x = -Math.PI / 2;
      embers.position.set(0, 0.22, 0.82);
      g.add(embers);
      var flames = new THREE.Group();
      [[0, 0.48, 0.86, 0.22, 0.58, 0xf59a23], [-0.16, 0.4, 0.9, 0.15, 0.42, 0xff7a1e],
       [0.16, 0.42, 0.88, 0.16, 0.46, 0xffd23e]].forEach(function (f) {
        var cone = new THREE.Mesh(new THREE.ConeGeometry(f[3], f[4], 9),
          new THREE.MeshStandardMaterial({ color: f[5], roughness: 1,
            emissive: f[5], emissiveIntensity: 1.6, transparent: true, opacity: 0.9 }));
        cone.position.set(f[0], f[1], f[2]);
        flames.add(cone);
      });
      flames.visible = false;
      g.add(flames);
      /* Log pile beside the firebox. */
      for (var row = 0; row < 2; row++) {
        for (var col = 0; col < 3 - row; col++) {
          var log = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.85, 8),
            row ? woodDark : woodMat);
          log.rotation.x = Math.PI / 2;
          log.position.set(1.55, 0.13 + row * 0.21, -0.25 + col * 0.25 + row * 0.1);
          log.castShadow = true;
          g.add(log);
        }
      }
      /* Smoking chamber: corner posts, slatted side and back walls,
         an open front so the hanging goods stay visible. */
      [[-1.05, -0.85], [1.05, -0.85], [-1.05, 0.85], [1.05, 0.85]].forEach(function (p) {
        var post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.9, 0.16), woodDark);
        post.position.set(p[0], 1.9, p[1]);
        post.castShadow = true;
        g.add(post);
      });
      for (var slat = 0; slat < 6; slat++) {
        var sy = 1.12 + slat * 0.3;
        [-1.05, 1.05].forEach(function (px) {
          var side = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.2, 1.75),
            slat % 2 ? woodMat : woodLight);
          side.position.set(px, sy, 0);
          side.castShadow = true; side.receiveShadow = true;
          g.add(side);
        });
        var back = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.2, 0.07),
          slat % 2 ? woodLight : woodMat);
        back.position.set(0, sy, -0.85);
        back.castShadow = true; back.receiveShadow = true;
        g.add(back);
      }
      var chamberFloor = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.12, 1.85), woodDark);
      chamberFloor.position.y = 1.0;
      chamberFloor.castShadow = true; chamberFloor.receiveShadow = true;
      g.add(chamberFloor);
      var lintel = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.18, 0.14), woodDark);
      lintel.position.set(0, 2.82, 0.85);
      lintel.castShadow = true;
      g.add(lintel);
      /* Pitched roof and clay chimney. */
      [-1, 1].forEach(function (s) {
        var roof = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.1, 2.35), clayMat);
        roof.position.set(s * 0.62, 3.22, 0);
        roof.rotation.z = -s * 0.62;
        roof.castShadow = true;
        g.add(roof);
      });
      var ridge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 2.35), woodDark);
      ridge.position.y = 3.62;
      ridge.castShadow = true;
      g.add(ridge);
      var chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.85, 10), clayMat);
      chimney.position.set(0.55, 3.65, -0.45);
      chimney.castShadow = true;
      g.add(chimney);
      /* Hanging rod with fish, meat and crab in the smoke. */
      var hanging = new THREE.Group();
      var rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.9, 8), woodDark);
      rod.rotation.z = Math.PI / 2;
      rod.position.set(0, 2.62, 0.35);
      hanging.add(rod);
      var fishMat = mat(0xb5763a, 0.8, true), meatMat = mat(0x9a4a34, 0.85, true),
        crabMat = mat(0xc47a45, 0.85, true), stringMat = mat(0xd9c9a8, 1, true);
      [[-0.62, fishMat, 0.34], [-0.05, meatMat, 0.4], [0.55, crabMat, 0.3]].forEach(function (h) {
        var string = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 5), stringMat);
        string.position.set(h[0], 2.45, 0.35);
        hanging.add(string);
        var piece = new THREE.Mesh(new THREE.SphereGeometry(h[2], 10, 8), h[1]);
        piece.scale.set(0.55, 1.25, 0.32);
        piece.position.set(h[0], 1.98, 0.35);
        piece.castShadow = true;
        hanging.add(piece);
      });
      g.add(hanging);
      /* Smoke puffs from the chimney, shown and risen while smoking. */
      var smoke = new THREE.Group();
      for (var s = 0; s < 7; s++) {
        var puff = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8),
          new THREE.MeshStandardMaterial({ color: 0xcac4ba, roughness: 1,
            transparent: true, opacity: 0.4 }));
        puff.position.set(0.55, 4.15 + s * 0.5, -0.45);
        smoke.add(puff);
      }
      smoke.visible = false;
      g.add(smoke);
      var light = new THREE.PointLight(0xff8c3a, 0, 15, 1.7);
      light.position.set(0, 1.0, 1.5);
      g.add(light);
      var smokehouse = { x: x, z: z, rot: rotY, group: g, kind: "smokehouse",
        mouth: mouth, embers: embers, flames: flames, smoke: smoke,
        hanging: hanging, light: light,
        heatUntil: heat > 0 ? S.playTime + heat : 0 };
      return smokehouse;
    }
    function glowSmokehouse(f) {
      var hot = S.playTime < f.heatUntil;
      var dx = f.x - S.px, dz = f.z - S.pz;
      var near = dx * dx + dz * dz <= 160 * 160;
      var flicker = 0.82 + 0.18 * Math.sin(S.playTime * 10 + f.x) *
        Math.sin(S.playTime * 6.7 + f.z);
      f.smoke.visible = hot && near;
      f.flames.visible = hot && near;
      if (f.flames.visible) f.flames.scale.set(1, flicker, 1);
      f.mouth.material.emissiveIntensity = hot ? 1.0 * flicker : 0;
      f.embers.material.emissiveIntensity = hot ? 1.5 * flicker : 0;
      f.light.intensity = hot && near ? (isNight() ? 14 : 7) * flicker : 0;
      /* The goods sway gently in the rising smoke. */
      f.hanging.rotation.z = hot && near ? 0.03 * Math.sin(S.playTime * 1.7 + f.x) : 0;
      if (!f.smoke.visible) return;
      f.smoke.children.forEach(function (puff, i) {
        var phase = (S.playTime * 0.14 + i / 7) % 1;
        puff.position.set(0.55 + Math.sin(phase * 5 + f.x) * 0.4 * phase,
          4.15 + phase * 3.4, -0.45 + Math.cos(phase * 4 + f.z) * 0.32 * phase);
        var scale = 0.7 + phase * 1.8;
        puff.scale.set(scale, scale * 0.8, scale);
        puff.material.opacity = 0.42 * (1 - phase);
      });
    }

    /**
     * Salt pan ("Salzsiedepfanne"): a wide, shallow clay-lined pan on
     * a stone firebox with its own fire mouth. Seawater boiled in it
     * leaves a white salt crust; while boiling, steam rises, the
     * mouth glows and flames show. Heat persists like the furnace's.
     * Build it near the sea - inland there is no seawater to boil.
     */
    function saltPanModel(x, z, rotY, heat) {
      var gy = groundH(x, z);
      var baseY = groundBaseY(x, z, 1.6);
      var g = new THREE.Group();
      g.position.set(x, gy, z);
      g.rotation.y = rotY;
      var stoneMat = builtStoneMaterial(0x8d8578, 0.6),
        stoneDark = builtStoneMaterial(0x6e675c, 0.6),
        clayMat = clad("clay", mat(0xa9714b, 1, true)),
        woodMat = clad("wood", mat(0x7c4a26, 0.95, true)), woodDark = clad("wood", mat(0x5f4128, 0.95, true));
      var foundH = Math.max(0.5, gy - baseY + 0.5);
      var found = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.9, foundH, 14), stoneDark);
      found.position.y = (baseY - gy) + foundH / 2 - 0.28;
      found.castShadow = true; found.receiveShadow = true;
      g.add(found);
      /* Stone firebox ring with a clay-lined mouth on the front. */
      for (var k = 0; k < 12; k++) {
        var a = (k / 12) * Math.PI * 2;
        if (Math.abs(Math.sin(a)) < 0.28 && Math.cos(a) > 0.9) continue;
        var st = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.85, 0.45),
          k % 3 ? stoneMat : stoneDark);
        st.position.set(Math.sin(a) * 1.28, 0.44, Math.cos(a) * 1.28);
        st.rotation.y = a;
        st.castShadow = true; st.receiveShadow = true;
        g.add(st);
      }
      var mouth = new THREE.Mesh(new THREE.CircleGeometry(0.4, 16),
        new THREE.MeshStandardMaterial({ color: 0x1c130c, roughness: 1,
          emissive: 0xff5a14, emissiveIntensity: 0 }));
      mouth.position.set(0, 0.44, 1.32);
      g.add(mouth);
      var arch = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.11, 8, 16, Math.PI), clayMat);
      arch.position.set(0, 0.44, 1.34);
      arch.castShadow = true;
      g.add(arch);
      var embers = new THREE.Mesh(new THREE.CircleGeometry(0.32, 12),
        new THREE.MeshStandardMaterial({ color: 0x2a1408, roughness: 1,
          emissive: 0xff7a1e, emissiveIntensity: 0 }));
      embers.rotation.x = -Math.PI / 2;
      embers.position.set(0, 0.2, 1.05);
      g.add(embers);
      var flames = new THREE.Group();
      [[0, 0.46, 1.12, 0.24, 0.62, 0xf59a23], [-0.18, 0.38, 1.16, 0.16, 0.44, 0xff7a1e],
       [0.18, 0.4, 1.14, 0.17, 0.5, 0xffd23e]].forEach(function (f) {
        var cone = new THREE.Mesh(new THREE.ConeGeometry(f[3], f[4], 9),
          new THREE.MeshStandardMaterial({ color: f[5], roughness: 1,
            emissive: f[5], emissiveIntensity: 1.6, transparent: true, opacity: 0.9 }));
        cone.position.set(f[0], f[1], f[2]);
        flames.add(cone);
      });
      flames.visible = false;
      g.add(flames);
      /* The wide shallow pan: clay rim, brine surface, salt crust. */
      var pan = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.3, 0.34, 18, 1, true),
        new THREE.MeshStandardMaterial({ color: 0xa9714b, roughness: 1,
          side: THREE.DoubleSide }));
      pan.position.y = 1.02;
      pan.castShadow = true; pan.receiveShadow = true;
      g.add(pan);
      var rim = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.09, 8, 22), clayMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 1.19;
      rim.castShadow = true;
      g.add(rim);
      var brine = new THREE.Mesh(new THREE.CircleGeometry(1.46, 20), waterLook.basin);
      brine.rotation.x = -Math.PI / 2;
      brine.position.y = 1.13;
      brine.renderOrder = 2;
      g.add(brine);
      var crustMat = mat(0xf7f3e8, 0.9, true);
      [[-0.8, 0.4, 0.5], [0.65, -0.55, 0.62], [0.15, 0.85, 0.42],
       [-0.45, -0.8, 0.46], [0.95, 0.35, 0.38]].forEach(function (c) {
        var crust = new THREE.Mesh(new THREE.CylinderGeometry(c[2], c[2] * 1.15, 0.07, 9), crustMat);
        crust.position.set(c[0], 1.16, c[1]);
        crust.receiveShadow = true;
        g.add(crust);
      });
      var saltHeap = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.3, 10), crustMat);
      saltHeap.position.set(1.75, 0.15, 0.75);
      saltHeap.castShadow = true;
      g.add(saltHeap);
      /* Bucket for fetching seawater, log pile beside the firebox. */
      var bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.23, 0.42, 10, 1, true),
        clad("wood", new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.95, side: THREE.DoubleSide })));
      bucket.position.set(-1.7, 0.21, 0.85);
      bucket.castShadow = true;
      g.add(bucket);
      for (var row = 0; row < 2; row++) {
        for (var col = 0; col < 3 - row; col++) {
          var log = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.85, 8),
            row ? woodDark : woodMat);
          log.rotation.x = Math.PI / 2;
          log.position.set(-1.65, 0.13 + row * 0.21, -0.55 + col * 0.25 + row * 0.1);
          log.castShadow = true;
          g.add(log);
        }
      }
      /* Steam puffs over the brine, shown and risen while boiling. */
      var steam = new THREE.Group();
      for (var s2 = 0; s2 < 6; s2++) {
        var puff = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8),
          new THREE.MeshStandardMaterial({ color: 0xeef4f2, roughness: 1,
            transparent: true, opacity: 0.35 }));
        puff.position.set(0, 1.55 + s2 * 0.45, 0);
        steam.add(puff);
      }
      steam.visible = false;
      g.add(steam);
      var light = new THREE.PointLight(0xff8c3a, 0, 15, 1.7);
      light.position.set(0, 0.9, 1.7);
      g.add(light);
      var saltPan = { x: x, z: z, rot: rotY, group: g, kind: "saltPan",
        mouth: mouth, embers: embers, flames: flames, steam: steam,
        light: light, heatUntil: heat > 0 ? S.playTime + heat : 0 };
      return saltPan;
    }
    function glowSaltPan(f) {
      var hot = S.playTime < f.heatUntil;
      var dx = f.x - S.px, dz = f.z - S.pz;
      var near = dx * dx + dz * dz <= 160 * 160;
      var flicker = 0.82 + 0.18 * Math.sin(S.playTime * 10.5 + f.x) *
        Math.sin(S.playTime * 7.1 + f.z);
      f.steam.visible = hot && near;
      f.flames.visible = hot && near;
      if (f.flames.visible) f.flames.scale.set(1, flicker, 1);
      f.mouth.material.emissiveIntensity = hot ? 1.0 * flicker : 0;
      f.embers.material.emissiveIntensity = hot ? 1.5 * flicker : 0;
      f.light.intensity = hot && near ? (isNight() ? 13 : 6) * flicker : 0;
      if (!f.steam.visible) return;
      f.steam.children.forEach(function (puff, i) {
        var phase = (S.playTime * 0.16 + i / 6) % 1;
        puff.position.set(Math.sin(phase * 4.5 + f.x + i) * 0.55 * phase,
          1.55 + phase * 2.6, Math.cos(phase * 3.8 + f.z + i) * 0.45 * phase);
        var scale = 0.7 + phase * 1.7;
        puff.scale.set(scale, scale * 0.75, scale);
        puff.material.opacity = 0.38 * (1 - phase);
      });
    }

    var MODELS = { furnace: furnaceModel, kiln: kilnModel, forge: forgeModel, smokehouse: smokehouseModel, saltPan: saltPanModel };
    var GLOWS = { furnace: glowFurnace, kiln: glowKiln, forge: glowForge, smokehouse: glowSmokehouse, saltPan: glowSaltPan };

    function build(kind, x, z, rot, heat) {
      return game.raise(MODELS[kind](x, z, rot, heat || 0), lists[kind], TABLE[kind].collider);
    }
    function each(work) {
      KINDS.forEach(function (kind) { lists[kind].forEach(function (place) { work(place, TABLE[kind], kind); }); });
    }
    /** The nearest place of a kind within reach of the player, or null. */
    function near(kind) {
      var best = null, bestD = TABLE[kind].reach;
      lists[kind].forEach(function (f) {
        var d = Math.hypot(f.x - S.px, f.z - S.pz);
        if (d < bestD) { bestD = d; best = f; }
      });
      return best;
    }
    return {
      KINDS: KINDS,
      TABLE: TABLE,
      lists: lists,
      model: function (kind, x, z, rot) { return MODELS[kind](x, z, rot, 0); },
      build: build,
      each: each,
      near: near,
      all: function () { return [].concat.apply([], KINDS.map(function (kind) { return lists[kind]; })); },
      count: function () { return KINDS.reduce(function (n, kind) { return n + lists[kind].length; }, 0); },
      /** Work heats the place it is done at; it stays hot a while after. */
      heat: function (product) {
        KINDS.forEach(function (kind) {
          var place = TABLE[kind].makes.indexOf(product) >= 0 && near(kind);
          if (place) place.heatUntil = S.playTime + Rules.HEAT_SECONDS;
        });
      },
      /** Is a hot one that gives warmth this close to the player? */
      warms: function (reach) {
        return KINDS.some(function (kind) {
          return TABLE[kind].warms && lists[kind].some(function (f) {
            return S.playTime < f.heatUntil && Math.hypot(f.x - S.px, f.z - S.pz) < reach;
          });
        });
      },
      update: function () { KINDS.forEach(function (kind) { lists[kind].forEach(GLOWS[kind]); }); },
      /** { furnaces: [[x, z, rotation, seconds of heat left]], kilns: ... } */
      serialize: function () {
        var saved = {};
        KINDS.forEach(function (kind) {
          saved[TABLE[kind].list] = lists[kind].map(function (f) {
            var entry = Rules.serializeFurnace(f, S.playTime);
            return [Math.round(entry[0] * 10) / 10, Math.round(entry[1] * 10) / 10, Math.round(entry[2] * 1000) / 1000, entry[3]];
          });
        });
        return saved;
      },
      /** Builds what a save holds; raiseOne(kind, x, z, rot, heat) decides about each. */
      restore: function (saved, raiseOne) {
        KINDS.forEach(function (kind) {
          Rules.normalizeFurnaces(saved[TABLE[kind].list]).forEach(function (f) { raiseOne(kind, f.x, f.z, f.rot, f.heat); });
        });
      },
      reset: function (remove) { each(remove); KINDS.forEach(function (kind) { lists[kind].length = 0; }); }
    };
  }

  InselAdventure.Workshops = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.Workshops;
})(typeof window !== "undefined" ? window : globalThis);
