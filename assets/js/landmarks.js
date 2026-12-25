/**
 * Insel Adventure - wrecks, lighthouse, stone circle and the volcano with its smoke.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(THREE, game) {
    var {
      config, D, PEAKS, VOLCANO, SPAWN, LIGHTHOUSE, NW_WRECK, LANDMARKS, groundH, groundBaseY, scene, mat, nature, groundTex, glowTexture, treeTex,
      treeGeo, collisionGrid, addCollider, LEAF_COLS, pick, boulderMaterials, addTreeFade, registerFadeUniformTree
    } = game;

    /* ================= Wrecks and landmarks ================= */
    var wrecks = [];   // no meadow plants grow through these
    function makeWreck(x, z, rotY, seed) {
      var baseY = groundH(x, z), cos = Math.cos(rotY), sin = Math.sin(rotY);
      var g = InselAdventure.WreckModel.create(THREE, {
        seed: seed, sandMap: groundTex.sand,
        groundAt: function (lx, lz) {
          return groundH(x + lx * cos + lz * sin, z - lx * sin + lz * cos) - baseY;
        }
      });
      g.position.set(x, baseY, z);
      g.rotation.y = rotY;
      scene.add(g);
      function toWorld(lx, lz) { return { x: x + lx * cos + lz * sin, z: z - lx * sin + lz * cos }; }
      g.userData.colliders.forEach(function (c) {
        var a = toWorld(c.ax, c.az), b = toWorld(c.bx, c.bz);
        collisionGrid.addCapsule(a.x, a.z, b.x, b.z, c.r, { soft: c.soft, core: 0 });
      });
      wrecks.push({ x: x, z: z, group: g, floorAt: function (px, pz) {
        var dx = px - x, dz = pz - z;
        if (dx * dx + dz * dz > 36) return -Infinity;
        return baseY + g.userData.floorAt(dx * cos - dz * sin, dx * sin + dz * cos);
      } });
      return g;
    }
    /* Bow up the beach, torn side toward the starting point. */
    makeWreck(SPAWN.x + 34, SPAWN.z + 20, 1.6, 7101);
    (function secondWreck() {
      /* From the landmark straight out to the shore, bow toward the land. */
      var l = Math.hypot(NW_WRECK.x, NW_WRECK.z), dx = NW_WRECK.x / l, dz = NW_WRECK.z / l, d = 0;
      while (d < 110 && groundH(NW_WRECK.x + dx * d, NW_WRECK.z + dz * d) > 1.3) d += 0.5;
      makeWreck(NW_WRECK.x + dx * d, NW_WRECK.z + dz * d, Math.atan2(dz, -dx), 7102);
    })();

    var lighthouseLamp, lighthouseBeam;
    (function landmarks() {
      var i, a, x, z;
      /* Stone circle in the east. */
      var sc = LANDMARKS[2];
      for (i = 0; i < 9; i++) {
        a = (i / 9) * Math.PI * 2;
        x = sc.x + Math.cos(a) * 17; z = sc.z + Math.sin(a) * 17;
        var stone = new THREE.Mesh(new THREE.BoxGeometry(2.6, 6.5 + (i % 3) * 1.3, 1.5),
          boulderMaterials()[i % boulderMaterials().length]);
        stone.position.set(x, groundBaseY(x, z, 1.3) + 2.75, z);
        stone.rotation.y = -a + Math.PI / 2;
        stone.rotation.z = (game.rng() - 0.5) * 0.1;
        stone.castShadow = true;
        scene.add(stone);
        addCollider(x, z, 1.7);
      }
      var altar = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.4, 3.4), boulderMaterials()[3]);
      altar.position.set(sc.x, groundBaseY(sc.x, sc.z, 2.4) + 0.55, sc.z);
      altar.castShadow = true;
      scene.add(altar);
      addCollider(sc.x, sc.z, 2.9);

      /* Landmark giant tree in the west: same construction as small trees, only huge. */
      var gt = LANDMARKS[4];
      var gy = groundBaseY(gt.x, gt.z, 6.4) - 0.3;
      var gBarkTex = treeTex.bark.clone();
      gBarkTex.repeat.set(4, 9);
      gBarkTex.needsUpdate = true;
      var gBarkMat = new THREE.MeshStandardMaterial({ map: gBarkTex, color: 0xb08a64, roughness: 1 });
      var gFadeUniforms = [addTreeFade(gBarkMat)];
      var gTrunk = new THREE.Mesh(treeGeo.trunk, gBarkMat);
      gTrunk.scale.set(22, 54, 22);
      gTrunk.position.set(gt.x, gy - 0.4, gt.z);
      gTrunk.castShadow = true;
      scene.add(gTrunk);
      addCollider(gt.x, gt.z, 6.7);
      /* Trunk end (with bend) as anchor for the main canopies. */
      var gTopX = gt.x + 0.06 * 22, gTopY = gy - 0.4 + 54;
      for (i = 0; i < 7; i++) {
        a = (i / 7) * Math.PI * 2 + game.rng() * 0.3;
        var blobRad = 16 + game.rng() * 8;
        var blobX = gTopX + Math.cos(a) * 17;
        var blobY = gy + 60 + game.rng() * 8;
        var blobZ = gt.z + Math.sin(a) * 17;
        var gBranch = new THREE.Mesh(treeGeo.branch, gBarkMat);
        var bFrom = new THREE.Vector3(gt.x + 0.06 * 0.49 * 22, gy + 37, gt.z);
        var bDir = new THREE.Vector3(blobX - bFrom.x, blobY - blobRad * 0.2 - bFrom.y, blobZ - bFrom.z);
        gBranch.position.copy(bFrom);
        gBranch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bDir.clone().normalize());
        gBranch.scale.set(16.5, bDir.length() * 1.15, 16.5);
        gBranch.castShadow = true;
        scene.add(gBranch);
        var blobMat = nature.leafMaterial(pick(LEAF_COLS));
        gFadeUniforms.push(addTreeFade(blobMat));
        var blob = new THREE.Mesh(treeGeo.canopyBig, blobMat);
        blob.position.set(blobX, blobY, blobZ);
        blob.scale.set(blobRad, blobRad * 0.82, blobRad);
        blob.rotation.set(game.rng() * 0.7, game.rng() * 3, game.rng() * 0.7);
        blob.castShadow = true;
        scene.add(blob);
      }
      var crownMat = nature.leafMaterial(0xd6ecba);
      gFadeUniforms.push(addTreeFade(crownMat));
      var crown = new THREE.Mesh(treeGeo.canopyBig, crownMat);
      crown.position.set(gTopX, gTopY + 23 * 0.82 * 0.55, gt.z);
      crown.scale.set(23, 23 * 0.82, 23);
      crown.castShadow = true;
      scene.add(crown);
      registerFadeUniformTree(gFadeUniforms, {
        x: gt.x, z: gt.z, baseY: gy, height: 80, crownR: 34, trunkR: 9,
        crownStart: 0.55
      });

      /* Summit: cairn and flag. */
      var pk = PEAKS[0];
      var py = groundBaseY(pk.x, pk.z, 1.6);
      for (i = 0; i < 4; i++) {
        var cairn = new THREE.Mesh(nature.geo.rock,
          boulderMaterials()[i % boulderMaterials().length]);
        cairn.scale.setScalar(1.5 - i * 0.28);
        cairn.position.set(pk.x, py + 0.7 + i * 1.15, pk.z);
        cairn.castShadow = true;
        scene.add(cairn);
      }
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 7.5, 7), mat(0x75543a, 1, true));
      pole.position.set(pk.x + 2.6, groundH(pk.x + 2.6, pk.z) + 3.55, pk.z);
      scene.add(pole);
      var flagShape = new THREE.Shape();
      flagShape.moveTo(0, 0); flagShape.lineTo(3.4, -0.75); flagShape.lineTo(0, -1.6); flagShape.closePath();
      var flag = new THREE.Mesh(new THREE.ShapeGeometry(flagShape),
        new THREE.MeshStandardMaterial({ color: 0xd9534a, roughness: 0.9, side: THREE.DoubleSide }));
      flag.position.set(pk.x + 2.7, groundH(pk.x + 2.6, pk.z) + 7.15, pk.z);
      scene.add(flag);
      addCollider(pk.x, pk.z, 1.8);

      /* Lighthouse on the north coast. */
      var lh = LIGHTHOUSE;
      var ly = groundBaseY(lh.x, lh.z, 3.6) - 0.3;
      var tower = new THREE.Group();
      for (i = 0; i < 5; i++) {
        var band = new THREE.Mesh(
          new THREE.CylinderGeometry(3.1 - i * 0.28, 3.4 - i * 0.28, 8.6, 14),
          mat(i % 2 ? 0xd9534a : 0xf0e7d3, 0.85, true));
        band.position.y = 4.3 + i * 8.6;
        band.castShadow = true;
        tower.add(band);
      }
      var gallery = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 1.0, 14), mat(0x3a3f44, 0.8, true));
      gallery.position.y = 43.5;
      tower.add(gallery);
      lighthouseLamp = new THREE.Mesh(new THREE.SphereGeometry(1.9, 14, 11),
        new THREE.MeshBasicMaterial({ color: 0xffe9a8 }));
      lighthouseLamp.position.y = 46.2;
      tower.add(lighthouseLamp);
      var roof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 3.6, 12), mat(0x3a3f44, 0.85, true));
      roof.position.y = 49.6;
      roof.castShadow = true;
      tower.add(roof);
      lighthouseBeam = new THREE.Group();
      var beam = new THREE.Mesh(new THREE.ConeGeometry(9, 95, 14, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xffedb5, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      beam.rotation.z = Math.PI / 2;
      beam.position.x = 48;
      lighthouseBeam.add(beam);
      lighthouseBeam.position.y = 46.2;
      lighthouseBeam.visible = false;
      tower.add(lighthouseBeam);
      tower.position.set(lh.x, ly, lh.z);
      scene.add(tower);
      addCollider(lh.x, lh.z, 4.2);
    })();

    /* Volcano: lava lake in the crater, lava flow, smoke plume. */
    var lavaMats = [], volcanoSmoke = null, volcanoEmbers = null, craterY = 0;
    (function volcanoFX() {
      craterY = groundH(VOLCANO.x, VOLCANO.z);
      var lava = new THREE.Mesh(new THREE.CircleGeometry(VOLCANO.crater * 0.43, 26),
        new THREE.MeshBasicMaterial({ color: 0xff6a1e }));
      lava.rotation.x = -Math.PI / 2;
      lava.position.set(VOLCANO.x, craterY + 0.7, VOLCANO.z);
      scene.add(lava);
      lavaMats.push(lava.material);
      var lavaCore = new THREE.Mesh(new THREE.CircleGeometry(VOLCANO.crater * 0.25, 22),
        new THREE.MeshBasicMaterial({ color: 0xffc93e }));
      lavaCore.rotation.x = -Math.PI / 2;
      lavaCore.position.set(VOLCANO.x + 4, craterY + 0.95, VOLCANO.z - 3);
      scene.add(lavaCore);
      lavaMats.push(lavaCore.material);
      /* Lava flow ribbon following the slope. */
      function lavaRibbon(widthScale, yOff, color) {
        var pos = [], idx = [];
        var ang = 0.92, ca = Math.cos(ang), sa = Math.sin(ang);
        var steps = 26;
        for (var i = 0; i <= steps; i++) {
          var dist = D(92) + (i / steps) * D(345);
          var wig = Math.sin(dist * 0.021 / config.scale) * D(11);
          var cx = VOLCANO.x + ca * dist - sa * wig;
          var cz = VOLCANO.z + sa * dist + ca * wig;
          var w = (9.5 - (i / steps) * 5) * widthScale;
          var y = groundH(cx, cz) + yOff;
          pos.push(cx - sa * w, y, cz + ca * w);
          pos.push(cx + sa * w, y, cz - ca * w);
          if (i > 0) {
            var a = (i - 1) * 2;
            idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
          }
        }
        var geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        var mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: color, side: THREE.DoubleSide }));
        mesh.renderOrder = 2;
        scene.add(mesh);
        return mesh;
      }
      lavaRibbon(1.9, 0.16, 0x2a2724);
      lavaMats.push(lavaRibbon(1.0, 0.34, 0xff6a1e).material);
      lavaMats.push(lavaRibbon(0.42, 0.48, 0xffd23e).material);
      /* Smoke plume and ember particles above the crater. */
      var sprite = glowTexture(0.55, 0.45);
      function makePoints(n, size, color, opacity, additive, height, way) {
        var geo = new THREE.BufferGeometry(), seeds = new Float32Array(n), uniform = { value: 0 };
        for (var i = 0; i < n; i++) seeds[i] = game.rng();
        geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
        geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
        geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(height * 0.31, height / 2, 0), height * 0.85 + size);
        var pts = new THREE.Points(geo, new THREE.PointsMaterial({
          map: sprite, color: color, size: size, transparent: true, opacity: opacity,
          depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
        }));
        /* Every particle rises to its height and starts again below. */
        pts.material.onBeforeCompile = function (shader) {
          shader.uniforms.uTime = uniform;
          shader.vertexShader = "attribute float aSeed;\nuniform float uTime;\n" + shader.vertexShader
            .replace("#include <begin_vertex>", "float up = mod(" + way.time + " + aSeed * " + height.toFixed(1) + ", " + height.toFixed(1) + ");\nvec3 transformed = " + way.at + ";");
        };
        pts.material.customProgramCacheKey = function () { return "volcano-" + height; };
        pts.position.set(VOLCANO.x, craterY + way.from, VOLCANO.z);
        pts.renderOrder = 6;
        scene.add(pts);
        return uniform;
      }
      volcanoSmoke = makePoints(110, 34, 0xb4babe, 0.30, false, 210, { time: "uTime * 6.5", from: 16,
        at: "vec3(up * 0.62 + sin(aSeed * 40.0 + up * 0.05) * (6.0 + up * 0.12), up, cos(aSeed * 31.0 + up * 0.04) * (6.0 + up * 0.10))" });
      volcanoEmbers = makePoints(70, 1.7, 0xffa03e, 0.95, true, 34, { time: "uTime * 9.0", from: 3,
        at: "vec3(sin(aSeed * 80.0 + up * 0.35), 0.0, cos(aSeed * 64.0 + up * 0.3)) * (4.0 + up * 0.55) + vec3(0.0, up, 0.0)" });
    })();

    return {
      wrecks, get lighthouseLamp() { return lighthouseLamp; }, get lighthouseBeam() { return lighthouseBeam; }, lavaMats,
      get volcanoSmoke() { return volcanoSmoke; }, get volcanoEmbers() { return volcanoEmbers; }
    };
  }

  InselAdventure.Landmarks = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.Landmarks;
})(typeof window !== "undefined" ? window : globalThis);
