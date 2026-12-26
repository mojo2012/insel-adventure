/**
 * Insel Adventure - the shovel: pits, planting, wells of ground water, trenches,
 * dams and what is harvested from a planted pit.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(THREE, game) {
    var {
      lava, clamp, smooth, mulberry, config, terrain, LAKES, moisture, riverInfo, waterLevelAt, waterDepthAt, coastDist, groundH, groundSlope,
      shoreDistance, palmHabitatAt, scene, camera, tire, nature, groundTex, pitUniform, pitSizes, siteTaken, updateGroundTiles, waterLook, treeTex,
      TRUNK_SHAPES, treeGeo, _up, qEuler, collisionGrid, addCollider, forestStreamer, axisPoint, qYawPitch, treeRegistry, isTreeFruit, leafBall,
      boulders, addTreeFade, registerFadeUniformTree, groundSkin, grass, tallGrassView, forage, ITEMS, nodeCovers, rockNear, trenches, riverCourses,
      bridgeNear, raisedFloorAt, softGround, controlHeading, places, S, workshops, parts, sfx, equipTool, toast, refreshHUD, bumpChip,
      isPlantedAppleHole, plantedAppleTree, applesLeft, showApples, shakeAppleTree, beginAction, absHours, chipBurst, farm, tooTiredFor,
      discoverItem
    } = game;

    /* ================= Dug pits: plant, dig for water, fill in =================
       Digging a hole only digs it - no planting prompt follows. Pressing
       the action at an open pit opens its menu (openPitMenu), where
       the player chooses: put a fruit in and cover it with soil (apple
       tree, berry bush, or a palm in the beach band), dig deeper for
       groundwater (a small seep that refills slowly, weaker than a
       built well), fill the pit in again - which leaves a permanent
       brown patch of loose earth where it was - or leave the hole as
       it is. Rules live in InselAdventure.PitRules; this layer measures the site
       and shows the result. */
    var plantedLeafMat = null, plantedBarkMat = null;
    function holeAgeDays(hole) {
      if (hole.plantedAt == null) return -1;
      return Math.max(0, (absHours() - hole.plantedAt) / 24);
    }
    function holeFruitInfo(hole) {
      return InselAdventure.PitRules.fruitInfo(hole.fruit || "apple");
    }
    function holeFruitReady(hole) {
      var info = holeFruitInfo(hole);
      if (hole.plantedAt == null || !info ||
          holeAgeDays(hole) < info.matureDays) return false;
      /* Apples hang one by one: ready while any are still on the tree.
         Shaking and crown picking decide how they come down. */
      if (isPlantedAppleHole(hole)) return applesLeft(plantedAppleTree(hole)) > 0;
      return absHours() - (hole.lastHarvest || 0) >= info.regrowHours;
    }
    /* Pit depth stage 1-3 as a model scale for the hollow. */
    function pitDepthScale(hole) {
      return Math.min(wantedPitDepth(hole), Math.max(0.5, (hole.y - 0.15) / InselAdventure.PitModel.DEPTH));
    }
    function wantedPitDepth(hole) { return 1 + ((hole.depth || 1) - 1) * 0.45; }
    /* Current seep water in sips, refilled lazily by elapsed game time. */
    function pitWaterAmount(hole) {
      if (hole.water == null) return 0;
      var now = absHours();
      if (hole.waterAt && now > hole.waterAt) {
        hole.water = InselAdventure.PitRules.refill(hole.water, now - hole.waterAt);
      }
      hole.waterAt = now;
      return hole.water;
    }
    function ensurePlantedMats() {
      if (!plantedLeafMat) {
        plantedLeafMat = nature.leafMaterial(0xd6ecba);
        plantedBarkMat = new THREE.MeshStandardMaterial({ map: treeTex.bark, color: 0xb08a64, roughness: 1 });
        registerFadeUniformTree(
          [addTreeFade(plantedLeafMat), addTreeFade(plantedBarkMat)], null,
          function () {
            return game.holes.filter(function (h) {
              return h.stage === "tree" && (!h.fruit || isTreeFruit(h.fruit));
            })
              .map(function (h) {
                var sc = (h.scale || 1) * config.treeScale;
                return {
                  x: h.x, z: h.z, baseY: groundH(h.x, h.z),
                  height: 5.2 * sc, crownR: 2.9 * sc, trunkR: 0.7 * sc,
                  crownStart: 0.48
                };
              });
          });
      }
    }
    /** Leaf balls of a planted tree or bush. */
    function addPlantedCrown(g, blobs, flat, rnd) {
      blobs.forEach(function (b) {
        var blob = new THREE.Mesh(treeGeo.canopy, plantedLeafMat);
        blob.position.set(b.x, b.y, b.z);
        blob.scale.set(b.rad, b.rad * flat, b.rad);
        blob.rotation.set(rnd() * 0.6, rnd() * 3, rnd() * 0.6);
        blob.castShadow = true;
        b.ball = leafBall(treeGeo.canopy, blob.position, blob.quaternion, blob.scale);
        g.add(blob);
      });
    }
    /**
     * Fruit on the leaf balls of a planted tree or bush. The group carries
     * config.treeScale for the tree, so the fruit is counter-scaled to its
     * real size (the growth scale still applies).
     */
    function hangFruit(g, blobs, rnd, part, count, look) {
      var spots = InselAdventure.FruitTrees.hang(blobs.map(function (b) { return b.ball; }), count, rnd), at = new THREE.Object3D(), tint = new THREE.Color();
      var fruit = new THREE.InstancedMesh(treeGeo[part], game.PARTS[part].material, spots.length);
      spots.forEach(function (spot, i) {
        var size = look.size * (1.05 + rnd() * 0.3) / config.treeScale;
        at.position.set(spot[0], spot[1] - look.drop * size, spot[2]);
        at.rotation.set((rnd() - 0.5) * 0.3, rnd() * 6.283, (rnd() - 0.5) * 0.3);
        at.scale.setScalar(size);
        at.updateMatrix();
        fruit.setMatrixAt(i, at.matrix);
        fruit.setColorAt(i, tint.setHex(look.colours[Math.floor(rnd() * look.colours.length)]));
      });
      g.add(fruit);
    }
    /**
     * The apples of a planted apple tree, one mesh each on the leaf sprays,
     * so the AppleCrop state can show exactly the ones still hanging.
     */
    function hangPlantedApples(g, blobs, rnd, form) {
      var spots = InselAdventure.FruitTrees.hang(blobs.map(function (b) { return b.ball; }),
        InselAdventure.AppleCrop.PLANTED, rnd);
      var appleM = new THREE.MeshStandardMaterial({
        color: 0xd92323, vertexColors: true, roughness: 0.38, metalness: 0 });
      return spots.map(function (spot) {
        var size = (1.05 + rnd() * 0.3) / config.treeScale;
        var mesh = new THREE.Mesh(treeGeo.apple, appleM);
        mesh.position.set(spot[0], spot[1] - form.drop * size, spot[2]);
        mesh.rotation.set((rnd() - 0.5) * 0.3, rnd() * 6.283, (rnd() - 0.5) * 0.3);
        mesh.scale.setScalar(size);
        mesh.castShadow = true;
        g.add(mesh);
        return mesh;
      });
    }
    function makePlantedTree(hole, scale, fruit) {
      ensurePlantedMats();
      var g = new THREE.Group();
      var rnd = mulberry(9000 + hole.seed * 131), kind = hole.fruit || "apple", form = InselAdventure.FruitTrees.KINDS[kind];
      var high = 2.6 * form.trunk, wide = 1.2 * form.width;
      var trunk = new THREE.Mesh(treeGeo.trunk, plantedBarkMat);
      trunk.scale.set(wide, high, wide);
      trunk.castShadow = true;
      g.add(trunk);
      function limb(from, to, thick) {
        var branch = new THREE.Mesh(treeGeo.branch, plantedBarkMat), dir = to.clone().sub(from);
        branch.position.copy(from);
        branch.quaternion.setFromUnitVectors(_up, dir.clone().normalize());
        branch.scale.set(thick, dir.length() * 1.15, thick);
        branch.castShadow = true;
        g.add(branch);
      }
      var mainRad = 1.95 * form.crown, cy = high + mainRad * form.squash * 0.62;
      var blobs = [{ x: 0.06 * wide, y: cy, z: 0, rad: mainRad }];
      for (var i = 0; i < 4; i++) {
        var a = (i + rnd() * 0.8) * Math.PI / 2, out = 1.35 * form.spread;
        var at = new THREE.Vector3(0.06 * wide + Math.cos(a) * out, cy - 0.45 + rnd() * 0.8, Math.sin(a) * out);
        blobs.push({ x: at.x, y: at.y, z: at.z, rad: (1.15 + rnd() * 0.4) * form.side });
        at.y -= 0.3;
        limb(new THREE.Vector3(0.06 * 0.53 * wide, high * 0.73, 0), at, 0.85 * Math.min(1, form.width));
      }
      for (i = 0; i < (form.stems || 0); i++) {
        var sa = i / form.stems * 6.283;
        limb(new THREE.Vector3(Math.cos(sa) * 0.16, 0, Math.sin(sa) * 0.16), new THREE.Vector3(Math.cos(sa) * 1.1, cy + rnd() * 0.3, Math.sin(sa) * 1.1), 1.2);
      }
      addPlantedCrown(g, blobs, form.squash, rnd);
      /* A planted apple tree carries 16 apples at their original size,
         one mesh each; which of them hang is the AppleCrop state. */
      hole.appleMeshes = [];
      if (fruit && kind === "apple") hole.appleMeshes = hangPlantedApples(g, blobs, rnd, form);
      else if (fruit) hangFruit(g, blobs, rnd, kind, form.count, { size: 1, drop: form.drop, colours: form.colours });
      g.scale.setScalar(scale);
      return g;
    }
    /* A palm grown from a planted coconut: same parts and proportions
       as the wild beach palms, scaled by the growth stage. */
    var plantedPalmMats = null;
    function makePlantedPalm(hole, scale, fruit) {
      if (!plantedPalmMats) {
        plantedPalmMats = {
          trunk: game.PARTS.palmTrunk.material.clone(),
          frond: game.PARTS.frond.material.clone(),
          heart: game.PARTS.palmHeart.material,
          coconut: game.PARTS.coconut.material
        };
        plantedPalmMats.trunk.color.setHex(0xe6d8c0);
        plantedPalmMats.frond.color.setHex(0xd0eab2);
      }
      var g = new THREE.Group();
      var rnd = mulberry(12000 + hole.seed * 131);
      var hgt = 7.2, wide = 1.22;
      var lean = (rnd() - 0.5) * 0.16, dir = rnd() * Math.PI * 2;
      var trunk = new THREE.Mesh(treeGeo.palmTrunk, plantedPalmMats.trunk);
      trunk.scale.set(wide, hgt, wide);
      trunk.quaternion.copy(qEuler(Math.sin(dir) * lean, rnd() * 6.283, -Math.cos(dir) * lean));
      trunk.castShadow = true;
      g.add(trunk);
      var top = axisPoint(0, 0, 0, trunk.quaternion, wide, hgt, wide,
        TRUNK_SHAPES.palmTrunk.bend, 1, 0);
      var heart = 0.105 * wide;
      var heartMesh = new THREE.Mesh(treeGeo.palmHeart, plantedPalmMats.heart);
      heartMesh.position.set(top.x, top.y + heart, top.z);
      heartMesh.scale.set(heart, heart * 2.6, heart);
      heartMesh.castShadow = true;
      g.add(heartMesh);
      if (fruit) {
        for (var n = 0; n < 6; n++) {
          var na = n * 2.1 + rnd() * 0.8, size = 1.15 + rnd() * 0.35;
          var nut = new THREE.Mesh(treeGeo.coconut, plantedPalmMats.coconut);
          nut.position.set(
            top.x + Math.cos(na) * (heart * 1.05 + 0.10 * size),
            top.y - (0.02 + (n % 3) * 0.085) ,
            top.z + Math.sin(na) * (heart * 1.05 + 0.10 * size));
          nut.scale.setScalar(size / config.treeScale);
          nut.castShadow = true;
          g.add(nut);
        }
      }
      for (var f = 0; f < 17; f++) {
        var age = f / 16, len = (f < 4 ? 2.7 + age * 5 : 4.35 - age * 0.55 + rnd() * 0.6);
        var frond = new THREE.Mesh(treeGeo.frond, plantedPalmMats.frond);
        frond.position.set(top.x, top.y + heart * (1.9 - age * 1.7), top.z);
        frond.quaternion.copy(qYawPitch(
          f * 2.39996 + rnd() * 0.55,
          -0.22 + Math.pow(age, 0.85) * 1.34 + (rnd() - 0.5) * 0.22));
        frond.scale.set(len * 0.46, len, len);
        frond.castShadow = true;
        g.add(frond);
      }
      g.scale.setScalar(scale);
      return g;
    }
    /* A berry bush grown from planted berries. */
    function makeBerryBush(hole, scale, fruit) {
      ensurePlantedMats();
      var g = new THREE.Group();
      var rnd = mulberry(15000 + hole.seed * 131);
      var blobs = [
        { x: 0, y: 0.85, z: 0, rad: 1.05 },
        { x: 0.75, y: 0.62, z: 0.3, rad: 0.72 },
        { x: -0.7, y: 0.66, z: -0.25, rad: 0.76 },
        { x: 0.1, y: 0.58, z: 0.78, rad: 0.66 }
      ];
      addPlantedCrown(g, blobs, 0.78, rnd);
      if (fruit) {
        hangFruit(g, blobs, rnd, "berry", 30, { size: 1.6, drop: 0.02, colours: [0xffffff] });
      }
      g.scale.setScalar(scale);
      return g;
    }
    function refreshHoleVisual(hole) {
      var age = holeAgeDays(hole);
      var info = holeFruitInfo(hole);
      var stage, scale = 0, fruit = false, waterLevel = 0;
      if (hole.plantedAt != null) {
        if (age < info.sproutDays) stage = "sprout";
        else {
          stage = "tree";
          var g = clamp(age / info.matureDays, 0, 1);
          scale = 0.15 + 0.85 * Math.pow(g, 1.3);
          /* Apple meshes exist from maturity on; the crop state decides
             which of them hang, so regrowing apples reappear one by one
             without rebuilding the tree. */
          fruit = isPlantedAppleHole(hole)
            ? age >= info.matureDays : holeFruitReady(hole);
        }
      } else if (InselAdventure.PitRules.isPatch(hole)) {
        stage = "patch";
      } else if (hole.water != null) {
        stage = "water";
        waterLevel = pitWaterAmount(hole) / InselAdventure.PitRules.WATER_CAPACITY;
      } else if ((hole.depth || 1) > 1 && wantedPitDepth(hole) > pitDepthScale(hole)) {
        /* Down to the level of the sea: salt water stands at the bottom. */
        stage = "salt";
        waterLevel = 0.2;
      } else stage = "hole";
      var key = stage + "|" + (hole.fruit || "") + "|" + (hole.depth || 1) +
        "|" + Math.round(scale * 12) + "|" + (fruit ? 1 : 0) +
        "|" + Math.round(waterLevel * 6);
      if (hole.visualKey === key) {
        if (stage === "tree" && isPlantedAppleHole(hole) && hole.appleMeshes) {
          showApples(plantedAppleTree(hole));
        }
        return;
      }
      hole.visualKey = key;
      var prevStage = hole.stage;
      hole.stage = stage;
      hole.scale = scale;
      if (hole.stageGroup) {
        hole.group.remove(hole.stageGroup);
        /* The seep's water disc owns its geometry and material. */
        if (prevStage === "water" || prevStage === "salt") {
          hole.stageGroup.geometry.dispose();
          hole.stageGroup.material.dispose();
        }
        hole.stageGroup = null;
      }
      /* Open or deepened pit, a seep with its water surface, a soil
         mound once a fruit is planted, or the flat brown patch a
         filled-in pit leaves behind. The pit model is rebuilt when
         the filled state or the depth stage changes; a patch counts
         as filled, so the ground shader stops cutting the terrain
         open there and no heap or hollow remains. */
      var filled = hole.plantedAt != null || InselAdventure.PitRules.isPatch(hole);
      if (hole.pitFilled !== filled || hole.pitDepth !== (hole.depth || 1)) {
        if (hole.pit) removePit(hole);
        hole.pitFilled = filled;
        hole.pitDepth = hole.depth || 1;
        hole.pit = InselAdventure.PitModel.create(THREE, {
          seed: Math.round(hole.x * 10) * 7919 + Math.round(hole.z * 10),
          side: hole.side,
          origin: hole,
          loose: pitInLoose(hole) ? { material: game.groundMaterial, skin: groundSkin, soft: function (x, z) { return softGround.at(x, z); }, textures: groundTex } : null,
          patch: InselAdventure.PitRules.isPatch(hole),
          depthScale: pitDepthScale(hole),
          groundAt: function (dx, dz) { return groundH(hole.x + dx, hole.z + dz) - hole.y; }
        }, filled);
        hole.pit.position.set(hole.x, hole.y, hole.z);
        hole.group.add(hole.pit);
        updatePitCutouts(true);
      }
      if (stage === "sprout") {
        hole.stageGroup = InselAdventure.PitModel.seedling(THREE);
        hole.stageGroup.position.set(hole.x, hole.y + 0.14, hole.z);
        hole.group.add(hole.stageGroup);
      } else if (stage === "tree") {
        hole.stageGroup = hole.fruit === "coconut"
          ? makePlantedPalm(hole, scale * config.treeScale, fruit)
          : hole.fruit === "berry"
            ? makeBerryBush(hole, scale * config.treeScale, fruit)
            : makePlantedTree(hole, scale * config.treeScale, fruit);
        hole.stageGroup.position.set(hole.x, hole.y, hole.z);
        hole.group.add(hole.stageGroup);
        if (isPlantedAppleHole(hole)) showApples(plantedAppleTree(hole));
        if (scale > 0.4 && !hole.collider) {
          hole.collider = addCollider(hole.x, hole.z,
            (hole.fruit === "berry" ? 0.34 : 0.44) * config.treeScale, true);
        }
      } else if (stage === "water" || stage === "salt") {
        hole.stageGroup = InselAdventure.PitModel.waterSurface(
          THREE, waterLevel, pitDepthScale(hole));
        hole.stageGroup.position.x = hole.x;
        hole.stageGroup.position.z = hole.z;
        hole.stageGroup.position.y += hole.y;
        hole.group.add(hole.stageGroup);
      }
    }
    function buildHole(x, z, state) {
      state = state || {};
      var hole = {
        x: x, z: z,
        plantedAt: state.plantedAt == null ? null : state.plantedAt,
        lastHarvest: state.lastHarvest || 0,
        fruit: state.fruit || null,
        depth: state.depth || 1,
        water: state.water == null ? null : state.water,
        waterAt: state.waterAt || 0,
        filledIn: state.filledIn === true,
        side: state.side == null ? null : state.side,
        seed: game.holes.length + 1,
        group: new THREE.Group(),
        stageGroup: null, visualKey: "", stage: "hole", scale: 0, collider: null,
        y: groundH(x, z), pit: null, pitFilled: null, pitDepth: null
      };
      scene.add(hole.group);
      game.holes.push(hole);
      refreshHoleVisual(hole);
      return hole;
    }
    /** Sand or gravel instead of soil under grass or leaves? */
    function pitInLoose(hole) { return groundSkin(hole.x, hole.z)[3] < 0.45 && softGround.at(hole.x, hole.z).mud < 0.3; }
    /** A new pit opens and its heap rises while the shovel still moves. */
    var growingPit = null;
    function growPit(dt) {
      if (!growingPit) return;
      var hole = growingPit;
      hole.grown = Math.min(1, hole.grown + dt / 0.8);
      if (!hole.pit || hole.grown >= 1) growingPit = null;
      if (hole.pit) hole.pit.scale.setScalar(pitSize(hole));
      updatePitCutouts(true);
    }
    function pitSize(hole) { return hole.grown == null ? 1 : 0.35 + 0.65 * smooth(0, 1, hole.grown); }
    function removePit(hole) {
      hole.group.remove(hole.pit);
      hole.pit.children.forEach(function (mesh) { mesh.geometry.dispose(); });
      hole.pit = null;
    }
    /** Take one hole (pit, planted tree or patch) out of the world. */
    function removeHoleVisual(hole) {
      scene.remove(hole.group);
      if (hole.pit) {
        hole.pit.children.forEach(function (mesh) { mesh.geometry.dispose(); });
        hole.pit = null;
      }
      if (hole.stageGroup && (hole.stage === "water" || hole.stage === "salt")) {
        hole.stageGroup.geometry.dispose();
        hole.stageGroup.material.dispose();
      }
      hole.stageGroup = null;
      if (hole.collider) {
        collisionGrid.remove(hole.collider);
        hole.collider = null;
      }
      if (S.nearHole === hole) S.nearHole = null;
      if (S.nearAction && S.nearAction.hole === hole) S.nearAction = null;
    }
    /* Tell the ground shader which open pits are close enough to be seen. */
    var pitCheck = { x: 1e9, z: 1e9, count: -1 };
    function updatePitCutouts(force) {
      if (!force && game.holes.length === pitCheck.count && Math.hypot(S.px - pitCheck.x, S.pz - pitCheck.z) < 4) return;
      pitCheck = { x: S.px, z: S.pz, count: game.holes.length };
      var open = game.holes.filter(function (h) { return h.pit && !h.pitFilled; }).sort(function (a, b) {
        return Math.hypot(a.x - S.px, a.z - S.pz) - Math.hypot(b.x - S.px, b.z - S.pz);
      });
      pitUniform.value.forEach(function (slot, i) {
        var h = open[i];
        if (h) slot.set(h.x, h.z, h.pit.userData.outline[0], h.pit.userData.outline[1]);
        else slot.set(1e7, 1e7, 0, 0);
        pitSizes.value[i] = h ? pitSize(h) : 1;
      });
    }
    function updatePlanted() {
      game.holes.forEach(refreshHoleVisual);
    }
    /** Does anything in a list stand closer to a spot than a distance? */
    function anyNear(list, spot, distance) {
      return list.some(function (o) { return Math.hypot(spot.x - o.x, spot.z - o.z) < distance; });
    }
    /** Where the tool reaches the ground without taking a step. */
    function digSpot(move) {
      var ahead = InselAdventure.PlayerAnimation.reachFor(move || "dig", 0).distance;
      var heading = controlHeading();
      return { x: S.px + Math.sin(heading) * ahead, z: S.pz + Math.cos(heading) * ahead };
    }
    var DIG_BLOCK_REASONS = {
      stump: "Hier ist ein Baumstumpf im Weg.",
      lying: "Hier liegt ein umgestürzter Baum im Weg.",
      tree: "Hier ist ein Baum im Weg.",
      building: "Hier steht ein Bauwerk im Weg.",
      rock: "Hier ist ein Felsen im Weg.",
      pit: "Hier ist schon ein Loch.",
      patch: "Grabe direkt auf der braunen Erdfläche, wenn du sie ersetzen willst."
    };
    /** Everything a new pit must not overlap, as PitRules obstacles. */
    function digObstacles(spot, ignoreHole) {
      var list = [];
      game.holes.forEach(function (hole) {
        if (hole === ignoreHole) return;
        if (InselAdventure.PitRules.isPatch(hole)) {
          list.push({ kind: "patch", x: hole.x, z: hole.z, r: 0.95, allow: 1.25 });
        } else {
          list.push({ kind: "pit", x: hole.x, z: hole.z, r: 1.25 });
        }
      });
      /* Stumps and lying trunks of felled trees, deadwood, rocks,
         buildings and standing detailed trees all carry colliders. */
      collisionGrid.near(spot.x, spot.z, function (c) {
        if (c.soft) return;
        if (ignoreHole && c === ignoreHole.collider) return;
        var kind = c.rock ? "rock" : c.built ? "building"
          : c.fallen ? (c.ax != null ? "lying" : "stump") : "tree";
        list.push({ kind: kind, x: c.x, z: c.z, r: c.r,
          ax: c.ax, az: c.az, bx: c.bx, bz: c.bz });
      });
      /* Standing streamed trees (detailed ones came via colliders). */
      forestStreamer.entriesNear(spot.x, spot.z, 10).forEach(function (entry) {
        list.push({ kind: "tree", x: entry.x, z: entry.z, r: entry.r });
      });
      /* Felled streamed trees whose chunk is not loaded still have
         their stump (and lying trunk) in the world. */
      forestStreamer.felled.forEach(function (info, id) {
        if (info._cand === undefined) {
          var g = id.split(":");
          info._cand = forestStreamer.candidateAt(Number(g[0]), Number(g[1]));
        }
        var cand = info._cand;
        if (!cand || Math.abs(cand.x - spot.x) > cand.height + 4 ||
            Math.abs(cand.z - spot.z) > cand.height + 4) return;
        list.push({ kind: "stump", x: cand.x, z: cand.z,
          r: Math.max(0.18, cand.height * 0.022) });
        if (info.dir != null && info.segs !== 0) {
          list.push({ kind: "lying", x: cand.x, z: cand.z,
            r: Math.max(0.14, cand.height * 0.016),
            ax: cand.x + Math.sin(info.dir) * 0.5,
            az: cand.z + Math.cos(info.dir) * 0.5,
            bx: cand.x + Math.sin(info.dir) * cand.height * 0.75,
            bz: cand.z + Math.cos(info.dir) * cand.height * 0.75 });
        }
      });
      treeRegistry.forEach(function (tree) {
        if (tree.felled && !tree.removed &&
            Math.abs(tree.x - spot.x) < 8 && Math.abs(tree.z - spot.z) < 8) {
          list.push({ kind: "stump", x: tree.x, z: tree.z,
            r: tree.collider ? tree.collider.r : 0.3 });
        }
      });
      game.campfires.forEach(function (f) {
        list.push({ kind: "building", x: f.x, z: f.z, r: 1.6 });
      });
      game.mats.forEach(function (m) {
        list.push({ kind: "building", x: m.x, z: m.z, r: 1.3 });
      });
      game.beds.forEach(function (b) {
        list.push({ kind: "building", x: b.x, z: b.z, r: 1.5 });
      });
      game.cabinets.forEach(function (c) {
        list.push({ kind: "building", x: c.x, z: c.z, r: 1.28 });
      });
      game.wells.forEach(function (w) {
        list.push({ kind: "building", x: w.x, z: w.z, r: 1.7 });
      });
      workshops.each(function (f, kind) { list.push({ kind: "building", x: f.x, z: f.z, r: kind.pit }); });
      game.huts.forEach(function (h) {
        list.push({ kind: "building", x: h.x, z: h.z, rot: h.rot || 0,
          hw: (h.w || 8) / 2, hd: (h.d || 7) / 2 });
      });
      boulders.forEach(function (b) {
        if (b.hitsLeft > 0) list.push({ kind: "rock", x: b.x, z: b.z, r: b.s + 0.25 });
      });
      return list;
    }
    /**
     * Why digging here is impossible, in standard German, or null.
     * opts.obstaclesOnly skips terrain (for save cleanup, where the
     * pit was dug legally and only overlaps matter).
     */
    function digBlockReason(spot, opts) {
      opts = opts || {};
      if (parts.near(spot.x, spot.z, 1.2)) return "Hier steht dein Bauwerk.";
      if (farm.spotAt(spot.x, spot.z).cell) return "Hier ist dein Feld.";
      if (!opts.obstaclesOnly && trenches.near(spot.x, spot.z, 1.5)) return "Hier ist schon ein Graben.";
      if (!opts.obstaclesOnly) {
        if (S.swimming) return "Im Wasser kannst du nicht graben.";
        if (coastDist(spot.x, spot.z) > 0.99 ||
            groundH(spot.x, spot.z) < waterLevelAt(spot.x, spot.z) + 0.5) {
          return "Hier ist der Boden zu nass zum Graben.";
        }
        if (groundSlope(spot.x, spot.z) > 0.65) {
          return "Hier ist der Boden zu steil zum Graben.";
        }
        var ri = riverInfo(spot.x, spot.z);
        /* Dry bank inside a lake disc is diggable (and clay-rich); only
           ground at or below the lake surface is too wet. */
        var lakeWet = LAKES.some(function (lk) {
          return Math.hypot(spot.x - lk.x, spot.z - lk.z) < lk.r + 3 &&
            groundH(spot.x, spot.z) < lk.level + 0.5;
        });
        if ((ri && !ri.dry && ri.dist < 9) || lakeWet || waterDepthAt(spot.x, spot.z) > 0.02) {
          return "Zu nah am Wasser — suche dir trockene Erde.";
        }
        var soft = softGround.at(spot.x, spot.z);
        if (Math.max(soft.mire, soft.bog) > 0.4) return "Im Sumpf läuft jedes Loch sofort zu — suche dir festen Boden.";
        if (rockNear(spot.x, spot.z, 1.4) || game.crags.near(spot.x, spot.z, 1.4)) return DIG_BLOCK_REASONS.rock;
        if (bridgeNear(spot.x, spot.z, 1)) return "Unter der Brücke kannst du nicht graben.";
      }
      var kind = InselAdventure.PitRules.digBlock(spot, digObstacles(spot, opts.ignoreHole));
      return kind ? DIG_BLOCK_REASONS[kind] : null;
    }
    /** Forest trees in the way are carried off. */
    function clearStreamBeds() {
      riverCourses.streams.forEach(function (s) {
        var step = InselAdventure.RiverCourses.STEP, from = s.cleared || 0, to = s.front >= s.length ? s.length : Math.floor(s.front / 45) * 45;
        if (to <= from) return;
        s.cleared = to;
        if (to - from > 150) { forestStreamer.rebuildLoaded(); return; }
        var p = s.path[Math.min(s.path.length - 1, Math.round((from + to) / 2 / step))];
        forestStreamer.rebuildAround(p.x, p.z, (to - from) / 2);
      });
    }
    /** What the shovel does; pressing its key again takes the next. */
    var SHOVEL_MODES = [
      { name: "Loch graben", told: "Schaufel: Loch graben." },
      { name: "Graben ziehen", told: "Schaufel: Graben ziehen. Vom Fluss oder See aus läuft Wasser hinein." },
      { name: "Erde aufschütten", told: "Schaufel: Erde aufschütten. Schließt Gräben und staut im Fluss das Wasser." }
    ];
    var shovelMode = 0;
    /** How high a dam can grow here: a little above the water, or null where none can stand. */
    function damTop(spot) {
      var surface = terrain.riverSurface, there = surface.locate(spot.x, spot.z, 2.2) || riverCourses.inStream(spot.x, spot.z, 1) && surface.nearest(surface.grid, spot.x, spot.z, 2);
      if (!there || there.level < 0.6 || LAKES.some(function (l) { return Math.hypot(l.x - spot.x, l.z - spot.z) < l.r && terrain.naturalHeightAt(spot.x, spot.z) < l.level; })) return null;
      return there.level + 0.45;
    }
    function heapUnder(spot) { return trenches.depthAt(spot.x, spot.z) < -0.05; }
    /** Why no trench can be dug or filled in here, or null. */
    function trenchBlockReason(spot, filling) {
      if (filling) {
        if (trenches.near(spot.x, spot.z, InselAdventure.Trenches.BLADE * 0.8) && !riverCourses.inStream(spot.x, spot.z, 0)) return null;
        if (bridgeNear(spot.x, spot.z, 2)) return "Unter der Brücke kannst du nichts aufschütten.";
        if (S.swimming) return "Hier ist das Wasser zu tief für einen Damm.";
        if (damTop(spot) === null) return "Aufschütten kannst du nur in einem Graben oder im Fluss.";
        if (trenches.full) return "Mehr Erde kannst du nicht bewegen. Mach zuerst einen Graben oder Damm rückgängig.";
        return groundH(spot.x, spot.z) > damTop(spot) - 0.06 ? "Höher wird der Damm hier nicht. Schütte daneben weiter auf." : null;
      }
      if (heapUnder(spot)) return null;
      if (places.floorAt(S.px, S.pz, S.py) !== null || raisedFloorAt(S.px, S.pz, S.py) !== null) return "Hier ist kein Erdboden.";
      if (S.swimming || terrain.naturalWaterAt(spot.x, spot.z) > 0) return "Im Wasser kannst du nicht graben. Beginne am Ufer.";
      if (trenches.full) return "Mehr Gräben kannst du nicht ziehen. Schütte zuerst einen zu.";
      if (terrain.naturalHeightAt(spot.x, spot.z) < 0.6) return "So nah am Meer fällt jeder Graben wieder zusammen.";
      if (trenches.depthAt(spot.x, spot.z) > InselAdventure.Trenches.MAX_DEPTH - 0.08) return "Tiefer geht es hier nicht. Grabe ein Stück weiter vorne.";
      var e = 1.4, x = spot.x, z = spot.z;
      if (Math.hypot(terrain.naturalHeightAt(x + e, z) - terrain.naturalHeightAt(x - e, z), terrain.naturalHeightAt(x, z + e) - terrain.naturalHeightAt(x, z - e)) > 0.65 * 2 * e) return "Hier ist der Boden zu steil zum Graben.";
      if (rockNear(x, z, 1.4) || game.crags.near(x, z, 1.4)) return DIG_BLOCK_REASONS.rock;
      if (bridgeNear(x, z, 1)) return "Unter der Brücke kannst du nicht graben.";
      if (siteTaken(x, z, 1)) return "Hier liegen alte Steine im Boden.";
      var why = digBlockReason(spot, { obstaclesOnly: true });
      if (why) return why;
      var taken = nodeCovers(x, z);
      collisionGrid.near(x, z, function (c) { if (InselAdventure.CollisionGrid.distance(c, x, z) < 0.7) taken = true; });
      return taken ? "Hier liegt oder wächst etwas im Weg." : null;
    }
    /** The rivers find their way anew; adds the ground they changed to the cells in changed. */
    function leadRivers(changed, tell) {
      var before = riverCourses.streams.length, dams = riverCourses.dams.length;
      riverCourses.solve().forEach(function (key) { changed.add(key); });
      game.riverView.refresh();
      waterLook.cover(terrain.riverSurface.rivers);
      trenches.rivers.clear();
      trenches.survey();
      if (!tell) return;
      if (riverCourses.streams.length > before) { toast("Das Wasser bricht durch und sucht sich einen neuen Weg!"); sfx.splash(); }
      else if (riverCourses.dams.length > dams) toast(riverCourses.dams.some(function (d) { return d.held; }) ? "Der Damm hält. Das alte Flussbett fällt trocken." : "Der Fluss staut sich und rinnt über den Damm. Mit einem Graben oberhalb leitest du ihn um.");
    }
    /** No trenches, no dams: the island as it was. */
    function forgetRivers() {
      var keys = Array.from(trenches.cells.keys());
      riverCourses.reset(); riverCourses.arrange(); game.riverView.refresh();
      waterLook.cover(terrain.riverSurface.rivers);
      trenches.reset();
      game.fixtures.settle(keys);
    }
    /** Everything that follows from changed trenches. */
    function showTrenches(keys, everywhere) {
      if (!keys.size) return;
      game.trenchView.refresh(keys);
      game.fixtures.settle(keys);
      updateGroundTiles(camera.position.x, camera.position.z);
      if (everywhere) { grass.refresh(); tallGrassView.refresh(); }
      else { grass.refresh(S.px, S.pz, 6); tallGrassView.refresh(S.px, S.pz, 6); }
      game.lastGroundX = 1e9; forage.refresh();
    }
    function digTrench() {
      var spot = digSpot(), filling = shovelMode === 2, why = trenchBlockReason(spot, filling);
      if (why) { toast(why); sfx.denied(); return; }
      if (tooTiredFor(4)) return;
      setTimeout(function () { if (game.playerAction && game.playerAction.type === "dig") sfx.dig(); }, 720);
      beginAction("dig", { x: spot.x, z: spot.z, r: 0 }, function () {
        if (trenchBlockReason(spot, filling)) return;
        var dam = filling && !(trenches.near(spot.x, spot.z, InselAdventure.Trenches.BLADE * 0.8) && !riverCourses.inStream(spot.x, spot.z, 0));
        var changed = !filling ? trenches.dig(spot.x, spot.z) : dam ? trenches.heap(spot.x, spot.z, damTop(spot)) : trenches.fill(spot.x, spot.z);
        if (!changed.size) { toast(filling ? "Hier ist schon alles zu." : "Tiefer geht es hier nicht. Grabe ein Stück weiter vorne."); return; }
        tire(2);
        chipBurst(spot.x, groundH(spot.x, spot.z) + 0.35, spot.z, 0x5d4226, 18, 2.6, 2.4);
        leadRivers(changed, true);
        showTrenches(changed);
        if (!filling && !S.announced.trench) {
          S.announced.trench = true;
          toast("Grabe Stück für Stück weiter. Wo der Graben an Fluss oder See stößt und tiefer liegt als das Wasser, läuft er voll.");
        }
        game.saving.saveGame("action");
      });
    }
    /** With the shovel set to trenches, digging goes before drinking and fishing. */
    function trenchAction(act) {
      if (!shovelMode || !S.tools.shovel || S.tools.equipped !== "shovel" || S.swimming || game.climbing.climb || S.resting) return null;
      if (act && ["fill", "drink", "saltDrink", "dig", "info", "climb", "placeFishTrap", "cutGrass"].indexOf(act.kind) < 0) return null;
      var spot = digSpot(), why = trenchBlockReason(spot, shovelMode === 2), mode = SHOVEL_MODES[shovelMode], hint = " · <b>2</b> — " + SHOVEL_MODES[(shovelMode + 1) % 3].name;
      return { kind: why ? "info" : "trench", label: mode.name, prompt: (why || "<b>E</b> — " + mode.name) + hint, info: why, x: spot.x, z: spot.z, markerScale: 1.05 };
    }
    /** Water runs, and fields beside a full trench grow half as fast again. */
    var irrigatedAt = null;
    var riverWait = 0;
    function runTrenches(dt) {
      game.trenchView.update(dt);
      riverWait += dt;
      if (riverWait > 0.1) {
        var opened = riverCourses.flow(Math.min(riverWait, 0.5));
        riverWait = 0;
        if (opened) {
          game.riverView.move();
          if (opened.size) {
            trenches.rivers.clear(); trenches.survey();
            showTrenches(opened, riverCourses.streams.some(function (s) {
              var p = s.path[Math.min(s.path.length - 1, Math.round(s.front / InselAdventure.RiverCourses.STEP))];
              return s.front < s.length && Math.hypot(p.x - S.px, p.z - S.pz) < 90;
            }));
            clearStreamBeds();
          }
          if (!riverCourses.moving) { trenches.rivers.clear(); trenches.survey(); waterLook.cover(terrain.riverSurface.rivers); }
        }
      }
      var now = absHours();
      if (irrigatedAt === null || now < irrigatedAt || now - irrigatedAt > 24) irrigatedAt = now;
      if (now - irrigatedAt < 0.5) return;
      if (trenches.size) farm.water((now - irrigatedAt) * 0.5, now, function (x, z) { return trenches.wetNear(x, z, 4) || riverCourses.inStream(x, z, 4); });
      irrigatedAt = now;
    }
    function digValid(spot) {
      return !digBlockReason(spot);
    }
    /**
     * Old saves can hold a pit dug through a stump or trunk. Such an
     * open pit becomes the brown filled-in patch on load - the stump
     * stands on flat earth again, planted pits and regrowth untouched.
     */
    function cleanupOverlappingPits() {
      var changed = false;
      game.holes.forEach(function (hole) {
        if (hole.plantedAt != null || InselAdventure.PitRules.isPatch(hole)) return;
        if (!digBlockReason(hole, { obstaclesOnly: true, ignoreHole: hole })) return;
        hole.filledIn = true;
        hole.water = null;
        hole.waterAt = null;
        hole.visualKey = "";
        refreshHoleVisual(hole);
        changed = true;
      });
      if (changed) {
        updatePitCutouts(true);
        grass.refresh(S.px, S.pz, 40);
        tallGrassView.refresh(S.px, S.pz, 40);
      }
    }
    /**
     * Earthworms turned up while digging here: on a meadow the
     * shovel sometimes finds some, elsewhere none. Banks them and
     * records the first find; returns { count, isNew } so the caller
     * can word its message (the discovery toast already spoke).
     */
    function findWorms(x, z) {
      var site = {
        height: groundH(x, z), slope: groundSlope(x, z),
        forest: terrain.forestMaskAt(x, z), moisture: moisture(x, z),
        shore: shoreDistance(x, z)
      };
      var found = InselAdventure.WormRules.yield(site, Math.random(), Math.random());
      if (found <= 0) return { count: 0, isNew: false };
      S.inv.worm = (S.inv.worm || 0) + found;
      bumpChip("worm");
      return { count: found, isNew: discoverItem("worm") };
    }
    function wormWords(worms) {
      return worms.count === 1
        ? "Regenwurm gefunden! +1 Regenwurm als Angelköder"
        : "Regenwürmer gefunden! +" + worms.count + " Regenwürmer als Angelköder";
    }
    /** Clay found while digging here, or 0. Toasts and banks it. */
    function findClay(x, z, deepening) {
      var site = pitSite({ x: x, z: z, y: groundH(x, z) }, deepening ? 2 : 1);
      site.deepening = !!deepening;
      var found = InselAdventure.BirchRules.clayYield(site, Math.random(), Math.random());
      if (found > 0) {
        S.inv.clay = (S.inv.clay || 0) + found;
        bumpChip("clay");
      }
      return found;
    }
    function digHole() {
      if (S.stamina < 5) {
        toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
        sfx.denied();
        return;
      }
      var spot = digSpot();
      var blockReason = digBlockReason(spot);
      if (blockReason) {
        toast(blockReason);
        sfx.denied();
        return;
      }
      setTimeout(function () { if (game.playerAction && game.playerAction.type === "dig") sfx.dig(); }, 720);
      beginAction("dig", { x: spot.x, z: spot.z, r: 0 }, function () {
        if (!digValid(spot)) return;   // blocked meanwhile: no pit, no clay
        tire(3);
        chipBurst(spot.x, groundH(spot.x, spot.z) + 0.35, spot.z, 0x5d4226, 18, 2.6, 2.4);
        /* Digging where a filled-in patch lies replaces the patch. */
        var patch = InselAdventure.PitRules.clearPatch(game.holes, spot.x, spot.z, 1.6);
        if (patch) removeHoleVisual(patch);
        /* The shovel swings out to the right: there the heap grows, never under
           the feet. */
        var side = Math.atan2(Math.sin(S.face) + 0.35 * Math.cos(S.face), 0.35 * Math.sin(S.face) - Math.cos(S.face));
        growingPit = buildHole(spot.x, spot.z, { side: side });
        growingPit.grown = 0;
        growPit(0);
        /* No message here: what happens with the hole is chosen later
           in the pit menu, when the player presses the action at it.
           Clay and worms are the exception: finding them is worth
           a word. */
        var clay = findClay(spot.x, spot.z, false);
        var worms = findWorms(spot.x, spot.z);
        if (worms.count > 0 && !worms.isNew) {
          toast(wormWords(worms) + " (" + S.inv.worm + " dabei)" +
            (clay > 0 ? " · +" + clay + " Lehm." : "."));
          refreshHUD();
        } else if (clay > 0) {
          toast("Lehm gefunden! +" + clay + " Lehm — aus 3 Lehm formst du ein Tongefäß (Taste B).");
          refreshHUD();
        } else if (worms.count > 0) refreshHUD();
        game.saving.saveGame("action");
      });
    }
    /* Measured site values for the groundwater rule at one pit. */
    function pitSite(hole, depth) {
      var ri = riverInfo(hole.x, hole.z);
      var lakeDist = 9999;
      for (var i = 0; i < LAKES.length; i++) {
        var lk = LAKES[i];
        lakeDist = Math.min(lakeDist,
          Math.max(0, Math.hypot(lk.x - hole.x, lk.z - hole.z) - lk.r * 0.9));
      }
      return {
        height: hole.y,
        moisture: moisture(hole.x, hole.z),
        slope: groundSlope(hole.x, hole.z),
        freshDistance: Math.min(ri ? ri.dist : 9999, lakeDist),
        shoreDistance: shoreDistance(hole.x, hole.z),
        depth: depth
      };
    }
    function plantFruit(hole, type) {
      var info = InselAdventure.PitRules.fruitInfo(type);
      if (!info || hole.plantedAt != null || hole.water != null ||
          InselAdventure.PitRules.isPatch(hole)) return;
      if (lava.plan.scorched(hole.x, hole.z)) { toast("Hier wächst nichts — der Boden ist nur Asche und Lavagestein."); sfx.denied(); return; }
      beginAction("plant", { x: hole.x, z: hole.z, r: 0.1 }, function () {
        var result = InselAdventure.PitRules.plant(S.inv, type, palmHabitatAt(hole.x, hole.z));
        if (!result.ok) {
          toast(result.reason === "palmHabitat"
            ? "Eine Palme wächst nur am Strand — hier würde die Kokosnuss nicht keimen."
            : "Du hast keine Frucht zum Einsetzen dabei.");
          sfx.denied();
          return;
        }
        hole.fruit = type;
        hole.plantedAt = absHours();
        hole.lastHarvest = 0;
        hole.visualKey = "";
        refreshHoleVisual(hole);
        sfx.plant();
        chipBurst(hole.x, groundH(hole.x, hole.z) + 0.4, hole.z, 0x5dbb63, 12, 1.8, 1.8);
        toast(type === "berry" ? "Beeren eingesetzt und zugegraben! In 2 Tagen trägt der Strauch Beeren."
          : type === "coconut" ? "Kokosnuss eingesetzt und zugegraben! In 6 Tagen trägt die Palme Kokosnüsse."
          : info.plantLabel + " eingesetzt und zugegraben! Zuerst wächst ein kleiner " + info.treeLabel + ", nach " + info.matureDays + " Tagen trägt er " + ITEMS[type].plural + ".");
        refreshHUD();
        game.saving.saveGame("action");
      });
    }
    function digForWater(hole) {
      if (hole.plantedAt != null || hole.water != null ||
          InselAdventure.PitRules.isPatch(hole)) return;
      if (!S.tools.shovel) {
        toast("Zum Graben brauchst du eine Schaufel.");
        sfx.denied();
        return;
      }
      if (S.stamina < 8) {
        toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
        sfx.denied();
        return;
      }
      if (S.tools.equipped !== "shovel") equipTool("shovel", false);
      setTimeout(function () { if (game.playerAction && game.playerAction.type === "dig") sfx.dig(); }, 720);
      beginAction("dig", { x: hole.x, z: hole.z, r: 0.1 }, function () {
        tire(8);
        hole.depth = Math.min(InselAdventure.PitRules.MAX_DEPTH, (hole.depth || 1) + 1);
        var outcome = InselAdventure.PitRules.waterOutcome(
          pitSite(hole, hole.depth), Math.random());
        chipBurst(hole.x, groundH(hole.x, hole.z) + 0.35, hole.z,
          outcome === "fresh" ? 0x4fc3e8 : 0x5d4226, 18, 2.6, 2.4);
        if (outcome === "fresh") {
          hole.water = 2;
          hole.waterAt = absHours();
          sfx.splash();
          toast("Wasser! Das Loch füllt sich langsam — hier kannst du trinken und dein Trinkgefäß füllen. Ein Brunnen gibt mehr her.");
        } else if (outcome === "salt") {
          toast("Das Wasser im Loch ist salzig und nicht trinkbar. Suche dir einen Platz weiter weg vom Meer.");
          sfx.denied();
        } else {
          toast(hole.depth >= InselAdventure.PitRules.MAX_DEPTH
            ? "Immer noch trocken. Du kannst es noch einmal versuchen oder eine Frucht einsetzen."
            : "Noch kein Wasser — das Loch ist jetzt tiefer. Du kannst weiter graben oder eine Frucht einsetzen.");
        }
        var clay = findClay(hole.x, hole.z, true);
        var worms = findWorms(hole.x, hole.z);
        if (worms.count > 0 && !worms.isNew) {
          toast(wormWords(worms) + " (" + S.inv.worm + " dabei)" +
            (clay > 0 ? " · +" + clay + " Lehm." : "."));
        } else if (clay > 0) {
          toast("Lehm gefunden! +" + clay + " Lehm — aus 3 Lehm formst du ein Tongefäß (Taste B).");
        }
        hole.visualKey = "";
        refreshHoleVisual(hole);
        refreshHUD();
        game.saving.saveGame("action");
      });
    }
    /**
     * Fill an open pit in again with the shovel. The hollow, heap and
     * any seep water go away; a flat brown patch of loose earth stays
     * where the pit was, for good, until digging there replaces it.
     * Planted pits never reach this (see InselAdventure.PitRules.canFillIn).
     */
    function fillInPit(hole) {
      var option = InselAdventure.PitRules.fillInOption(hole, {
        shovel: S.tools.shovel, stamina: S.stamina
      });
      if (!option.enabled) {
        toast(option.reason === "shovel"
          ? "Zum Zuschütten brauchst du eine Schaufel."
          : option.reason === "stamina"
            ? "Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X)."
            : "Diese Grube kannst du nicht zuschütten.");
        sfx.denied();
        return;
      }
      if (S.tools.equipped !== "shovel") equipTool("shovel", false);
      setTimeout(function () { if (game.playerAction && game.playerAction.type === "dig") sfx.dig(); }, 720);
      beginAction("dig", { x: hole.x, z: hole.z, r: 0.1 }, function () {
        var result = InselAdventure.PitRules.fillIn(game.holes, hole, {
          shovel: S.tools.shovel, stamina: S.stamina
        });
        if (!result.ok) return;
        tire(result.stamina);
        chipBurst(hole.x, groundH(hole.x, hole.z) + 0.35, hole.z,
          0x6b4a2c, 18, 2.6, 2.4);
        hole.visualKey = "";
        refreshHoleVisual(hole);
        updatePitCutouts(true);
        /* The patch keeps its grass clearing: no blades grow through
           the loose earth, however long it lies there. */
        grass.refresh(hole.x, hole.z, 12);
        tallGrassView.refresh(hole.x, hole.z, 12);
        if (S.nearHole === hole) S.nearHole = null;
        toast(result.losesWater
          ? "Grube zugeschüttet — das Wasserloch ist weg. Eine braune Erdfläche bleibt, wo es war."
          : "Grube zugeschüttet. Eine braune Erdfläche bleibt, wo das Loch war.");
        refreshHUD();
        game.saving.saveGame("action");
      });
    }
    function harvestHole(hole) {
      /* A planted apple tree follows the wild rules: shake from the
         ground, pick the rest from the crown. */
      if (isPlantedAppleHole(hole)) { shakeAppleTree(plantedAppleTree(hole)); return; }
      var info = holeFruitInfo(hole);
      var type = hole.fruit || "apple";
      beginAction("pick", { x: hole.x, z: hole.z, r: 0.25, height: 1.5 }, function () {
        hole.lastHarvest = absHours();
        hole.visualKey = "";
        refreshHoleVisual(hole);
        S.inv[type] += info.harvest;
        S.totals.food += info.harvest;
        sfx.pickup();
        bumpChip(type);
        toast("+" + info.harvest + " " + ITEMS[type].plural +
          (isTreeFruit(type) ? " von deinem eigenen " + info.treeLabel + "! Morgen trägt er wieder."
            : type === "berry" ? " von deinem Strauch! Morgen trägt er wieder."
            : " von deiner Palme! In 2 Tagen trägt sie wieder."));
        refreshHUD();
        game.saving.saveGame("action");
      });
    }

    return {
      holeAgeDays, holeFruitInfo, holeFruitReady, pitWaterAmount, refreshHoleVisual, buildHole, growPit, updatePitCutouts, updatePlanted, anyNear,
      digSpot, digBlockReason, clearStreamBeds, SHOVEL_MODES, get shovelMode() { return shovelMode; }, set shovelMode(value) { shovelMode = value; },
      leadRivers, forgetRivers, showTrenches, digTrench, trenchAction, runTrenches, cleanupOverlappingPits, findClay, findWorms, wormWords, digHole, pitSite, plantFruit,
      digForWater, fillInPit, harvestHole
    };
  }

  InselAdventure.PitWork = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.PitWork;
})(typeof window !== "undefined" ? window : globalThis);
