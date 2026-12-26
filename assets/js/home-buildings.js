/**
 * Insel Adventure - models and rules in the world of campfire, hut, mat, bed,
 * well, fish trap, cabinet and chest. Workshops are in workshops.js.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(THREE, game) {
    var {
      clamp, mulberry, reducedMotion, waterLevelAt, waterDepthAt, groundH, groundNormal, groundBaseY, shoreDistance, scene, atmosphere, mat, clad,
      photoScans, waterLook, addCollider, collisionGrid, boulderMaterials, builtStoneMaterial, bankedGroundH, wrecks, seaLife, raisedFloorAt, stoneFloorAt,
      controlHeading, softSprite, places, S, workshops, recordDiscovery, canAfford, payCost, toast, refreshHUD, bumpChip, absHours
    } = game;

    /** Puts a finished model into the world: what stands of its kind, and how wide it is in the way. */
    function raise(made, list, radius) {
      if (photoScans) photoScans.surfaces.dress(THREE, made.group);
      scene.add(made.group);
      if (radius) addCollider(made.x, made.z, radius, true);
      list.push(made);
      return made;
    }
    /** Ash, stones and logs of a campfire, without the fire. */
    function campfireModel(x, z) {
      var g = new THREE.Group();
      var y = groundH(x, z), rnd = mulberry(Math.round(x * 10) * 7919 + Math.round(z * 10));
      var ash = new THREE.Mesh(new THREE.CircleGeometry(1.35, 20),
        new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 1 }));
      ash.rotation.x = -Math.PI / 2;
      ash.position.y = 0.045;
      ash.receiveShadow = true;
      g.add(ash);
      for (var k = 0; k < 9; k++) {
        var a = (k / 9) * Math.PI * 2;
        var s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.30 + rnd() * 0.14, 0),
          boulderMaterials()[k % boulderMaterials().length]);
        s.position.set(Math.cos(a) * 1.05, 0.2, Math.sin(a) * 1.05);
        s.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
        s.castShadow = true; g.add(s);
      }
      for (var l = 0; l < 5; l++) {
        var log = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.5, 7), clad("wood", mat(0x5f4128, 1, true)));
        var la = (l / 5) * Math.PI * 2;
        log.position.set(Math.cos(la) * 0.38, 0.30, Math.sin(la) * 0.38);
        log.rotation.set(Math.sin(la) * 0.85, 0, Math.cos(la) * 0.85);
        log.castShadow = true; g.add(log);
      }
      g.position.set(x, y - 0.03, z);
      g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0),
        groundNormal(x, z).clone());
      return { x: x, z: z, group: g };
    }
    function buildCampfire(x, z) {
      var made = campfireModel(x, z), g = made.group;
      /* The fire itself: layered shader flames, ember bed, charred log
         ends, sparks and smoke (campfire-model.js). The seed comes from
         the spot, so a restored fire burns like the one that was saved,
         and two campfires never flicker in step. */
      var fireSeed = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
      var fire = InselAdventure.CampfireModel.create(THREE, {
        quality: atmosphere.quality, software: game.softwareRenderer,
        seed: fireSeed, softTexture: softSprite,
        reducedMotion: reducedMotion
      });
      g.add(fire.group);
      var light = new THREE.PointLight(0xff8c3a, 0, 26, 1.6);
      light.position.y = 1.6; g.add(light);
      made.fire = fire; made.light = light;
      return raise(made, game.campfires, 1.25);
    }

    /* Hut/house: walk-in gabled building, floor on a slope-proof foundation. */
    var HUT = { w: 8.6, d: 7.4, wallH: 3.6, doorW: 2.0, doorH: 2.95 };
    var HOUSE = { w: 11.6, d: 9.8, wallH: 4.4, doorW: 2.4, doorH: 3.5 };
    function hutModel(x, z, rotY, kind) {
      kind = kind === "house" ? "house" : "hut";
      var D = kind === "house" ? HOUSE : HUT;
      var g = new THREE.Group();
      /* Floor height: highest terrain point in the footprint plus a little; foundation stays buried downhill. */
      var maxH = -Infinity, minH = Infinity;
      for (var sx = -2; sx <= 2; sx++) {
        for (var sz = -2; sz <= 2; sz++) {
          var lx = sx * D.w / 4, lz = sz * D.d / 4;
          var wx = x + lx * Math.cos(rotY) + lz * Math.sin(rotY);
          var wz = z - lx * Math.sin(rotY) + lz * Math.cos(rotY);
          var th = groundH(wx, wz);
          if (th > maxH) maxH = th;
          if (th < minH) minH = th;
        }
      }
      var floorY = maxH + 0.12;
      var isHouse = kind === "house";
      var postM = clad("wood", mat(isHouse ? 0x5f4128 : 0x75543a, 1, true));
      var plankM = clad("wood", mat(isHouse ? 0xe6d9bd : 0x9a7448, 1, true));
      var plankM2 = clad("wood", mat(isHouse ? 0xdccdaa : 0x8a6544, 1, true));
      var thatchM = clad(isHouse ? "clay" : "thatch", new THREE.MeshStandardMaterial({ color: isHouse ? 0x9a4a38 : 0xc2a15a, roughness: 1, flatShading: true, transparent: true }));
      var thatchM2 = clad(isHouse ? "clay" : "thatch", new THREE.MeshStandardMaterial({ color: isHouse ? 0x843c2e : 0xae8c48, roughness: 1, flatShading: true, transparent: true }));
      var gableM = clad("wood", new THREE.MeshStandardMaterial({ color: isHouse ? 0xe6d9bd : 0x8a6544, roughness: 1, flatShading: true, transparent: true }));
      var FLOOR = 0.24;               /* Local floor top edge. */
      var wallTop = FLOOR + D.wallH;
      var hw = D.w / 2, hd = D.d / 2;

      /* Foundation and wooden floor. */
      var slabH = (floorY - minH) + 1.6;
      var slab = new THREE.Mesh(new THREE.BoxGeometry(D.w + 0.5, slabH, D.d + 0.5),
        builtStoneMaterial(0x7d7668, 0.35));
      slab.position.y = FLOOR - 0.06 - slabH / 2;
      slab.castShadow = true; slab.receiveShadow = true; g.add(slab);
      for (var fp = 0; fp < 8; fp++) {
        var floorPlank = new THREE.Mesh(new THREE.BoxGeometry(D.w, 0.07, D.d / 8 - 0.04), fp % 2 ? plankM : plankM2);
        floorPlank.position.set(0, FLOOR - 0.035, -hd + (fp + 0.5) * D.d / 8);
        floorPlank.receiveShadow = true; g.add(floorPlank);
      }
      /* Corner posts. */
      [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]].forEach(function (c) {
        var post = new THREE.Mesh(new THREE.BoxGeometry(0.36, D.wallH, 0.36), postM);
        post.position.set(c[0], FLOOR + D.wallH / 2, c[1]);
        post.castShadow = true; g.add(post);
      });
      /* Back wall of planks. */
      var backCount = 10, backW = D.w / backCount;
      for (var b = 0; b < backCount; b++) {
        var back = new THREE.Mesh(new THREE.BoxGeometry(backW - 0.05, D.wallH, 0.16), b % 2 ? plankM : plankM2);
        back.position.set(-hw + (b + 0.5) * backW, FLOOR + D.wallH / 2, -hd);
        back.castShadow = true; g.add(back);
      }
      /* Side walls. */
      [-hw, hw].forEach(function (wx2) {
        var sideCount = 9, sideW = D.d / sideCount;
        for (var b2 = 0; b2 < sideCount; b2++) {
          var side = new THREE.Mesh(new THREE.BoxGeometry(0.16, D.wallH, sideW - 0.05), b2 % 2 ? plankM2 : plankM);
          side.position.set(wx2, FLOOR + D.wallH / 2, -hd + (b2 + 0.5) * sideW);
          side.castShadow = true; g.add(side);
        }
      });
      /* Front wall with door opening in the middle. */
      var frontSeg = (D.w - D.doorW) / 2;
      [-1, 1].forEach(function (s) {
        var count = 4, pw = frontSeg / count;
        for (var b3 = 0; b3 < count; b3++) {
          var front = new THREE.Mesh(new THREE.BoxGeometry(pw - 0.05, D.wallH, 0.16), b3 % 2 ? plankM : plankM2);
          front.position.set(s * (D.doorW / 2 + (b3 + 0.5) * pw), FLOOR + D.wallH / 2, hd);
          front.castShadow = true; g.add(front);
        }
        /* Door posts. */
        var doorPost = new THREE.Mesh(new THREE.BoxGeometry(0.24, D.doorH, 0.28), postM);
        doorPost.position.set(s * (D.doorW / 2 + 0.06), FLOOR + D.doorH / 2, hd);
        doorPost.castShadow = true; g.add(doorPost);
      });
      /* Lintel above the door. */
      var lintelH = D.wallH - D.doorH;
      var lintel = new THREE.Mesh(new THREE.BoxGeometry(D.doorW + 0.36, lintelH, 0.18), postM);
      lintel.position.set(0, FLOOR + D.doorH + lintelH / 2, hd);
      lintel.castShadow = true; g.add(lintel);
      /* Ramp in front of the door down into the terrain. */
      var doorGround = groundH(x + Math.sin(rotY) * (hd + 1.7), z + Math.cos(rotY) * (hd + 1.7));
      var rampDrop = Math.max(0.12, floorY - doorGround);
      var rampLen = 1.7;
      var ramp = new THREE.Mesh(new THREE.BoxGeometry(D.doorW + 0.3, 0.14, Math.hypot(rampLen, rampDrop) + 0.3), plankM2);
      ramp.position.set(0, FLOOR - rampDrop / 2, hd + rampLen / 2);
      ramp.rotation.x = Math.atan2(rampDrop, rampLen);
      ramp.castShadow = true; ramp.receiveShadow = true; g.add(ramp);

      /* Gabled roof: eaves low outside, ridge high in the middle. */
      var eaveY = wallTop + 0.06, eaveZ = hd + 0.6, ridgeY = wallTop + (isHouse ? 2.9 : 2.2);
      var slopeDy = ridgeY - eaveY, slopeDz = eaveZ;
      var slopeLen = Math.hypot(slopeDy, slopeDz);
      var slopeAng = Math.atan2(slopeDy, slopeDz);
      var roofGroup = new THREE.Group();
      [-1, 1].forEach(function (s) {
        var panel = new THREE.Mesh(new THREE.BoxGeometry(D.w + 1.1, 0.22, slopeLen + 0.25), s > 0 ? thatchM : thatchM2);
        panel.position.set(0, (eaveY + ridgeY) / 2, s * eaveZ / 2);
        panel.rotation.x = s * slopeAng;
        panel.castShadow = true;
        panel.renderOrder = 1;
        /* Straw rows lie exactly on the roof face. */
        for (var r2 = 0; r2 < 5; r2++) {
          var strip = new THREE.Mesh(new THREE.BoxGeometry(D.w + 1.12, 0.09, 0.72), r2 % 2 ? thatchM2 : thatchM);
          strip.position.set(0, 0.15, -slopeLen / 2 + 0.55 + r2 * (slopeLen - 0.9) / 4);
          strip.renderOrder = 1;
          panel.add(strip);
        }
        roofGroup.add(panel);
      });
      /* Ridge beam exactly on the roof peak. */
      var ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, D.w + 1.25, 9), postM);
      ridge.rotation.z = Math.PI / 2;
      ridge.position.set(0, ridgeY + 0.10, 0);
      ridge.castShadow = true;
      roofGroup.add(ridge);
      /* Gable triangles close the ends. */
      var gableShape = new THREE.Shape();
      gableShape.moveTo(-hd, 0); gableShape.lineTo(hd, 0); gableShape.lineTo(0, ridgeY - wallTop);
      gableShape.closePath();
      [-1, 1].forEach(function (s) {
        var gable = new THREE.Mesh(new THREE.ExtrudeGeometry(gableShape, { depth: 0.18, bevelEnabled: false }), gableM);
        gable.rotation.y = Math.PI / 2;
        gable.position.set(s * hw - 0.09, wallTop, 0);
        gable.castShadow = true;
        gable.renderOrder = 1;
        roofGroup.add(gable);
      });
      g.add(roofGroup);

      /* Furniture: bed, table, crate, lantern. */
      var bed = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.5, 3.3), clad("cloth", mat(0x4c9448, 1, true)));
      bed.position.set(-hw + 1.25, FLOOR + 0.25, -hd + 2.1); bed.castShadow = true; g.add(bed);
      var pillow = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.28, 0.8), clad("cloth", mat(0xf0e7d3, 1)));
      pillow.position.set(-hw + 1.25, FLOOR + 0.62, -hd + 0.85); g.add(pillow);
      var tableTop = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 1.3), plankM);
      tableTop.position.set(hw - 1.9, FLOOR + 1.15, -hd + 1.6); tableTop.castShadow = true; g.add(tableTop);
      [[-0.95, -0.5], [0.95, -0.5], [-0.95, 0.5], [0.95, 0.5]].forEach(function (c) {
        var leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.1, 0.14), postM);
        leg.position.set(hw - 1.9 + c[0], FLOOR + 0.55, -hd + 1.6 + c[1]); g.add(leg);
      });
      var crate = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 1.05), plankM2);
      crate.position.set(hw - 1.15, FLOOR + 0.53, hd - 1.3);
      crate.rotation.y = 0.4; crate.castShadow = true; g.add(crate);
      var lantern = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xffc95e }));
      lantern.position.set(0, wallTop + 0.9, 0); g.add(lantern);
      var lanternCord = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 5), postM);
      lanternCord.position.set(0, wallTop + 1.55, 0); g.add(lanternCord);

      if (isHouse) {
        /* Windows with warm light and wooden frames. */
        var winM = new THREE.MeshStandardMaterial({
          color: 0xffd98a, emissive: 0xffa63e, emissiveIntensity: 0.85, roughness: 0.4 });
        function windowAt(wx3, wz3, rotY3) {
          var wg = new THREE.Group();
          var frame = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.55, 0.12), postM);
          frame.castShadow = true;
          wg.add(frame);
          var glass = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.32, 0.14), winM);
          wg.add(glass);
          var crossV = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.32, 0.16), postM);
          wg.add(crossV);
          var crossH = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.07, 0.16), postM);
          wg.add(crossH);
          wg.position.set(wx3, FLOOR + 2.35, wz3);
          wg.rotation.y = rotY3;
          g.add(wg);
        }
        windowAt(-hw + 2.2, hd + 0.03, 0);
        windowAt(hw - 2.2, hd + 0.03, 0);
        windowAt(-hw - 0.03, 0, -Math.PI / 2);
        windowAt(hw + 0.03, 0, Math.PI / 2);
        windowAt(0, -hd - 0.03, Math.PI);
        /* Chimney on the roof. */
        var chimney = new THREE.Mesh(new THREE.BoxGeometry(0.95, 3.4, 0.95),
          builtStoneMaterial(0x8d7a6a, 0.18));
        chimney.position.set(hw - 2.4, ridgeY + 0.7, 0);
        chimney.castShadow = true;
        g.add(chimney);
        var chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.28, 1.25),
          builtStoneMaterial(0x6d5a4a, 0.18));
        chimneyCap.position.set(hw - 2.4, ridgeY + 2.5, 0);
        g.add(chimneyCap);
        /* Porch posts and step in front of the door. */
        [-1, 1].forEach(function (sgn) {
          var porchPost = new THREE.Mesh(new THREE.BoxGeometry(0.26, D.doorH + 0.5, 0.26), postM);
          porchPost.position.set(sgn * (D.doorW / 2 + 1.15), FLOOR + (D.doorH + 0.5) / 2, hd + 1.85);
          porchPost.castShadow = true;
          g.add(porchPost);
        });
        var porchRoof = new THREE.Mesh(new THREE.BoxGeometry(D.doorW + 3.1, 0.16, 2.3), thatchM);
        porchRoof.position.set(0, FLOOR + D.doorH + 0.62, hd + 1.0);
        porchRoof.rotation.x = 0.24;
        porchRoof.castShadow = true;
        porchRoof.renderOrder = 1;
        g.add(porchRoof);
        /* Rug inside. */
        var rug = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.05, 2.6), clad("cloth", mat(0xa83a3a, 1)));
        rug.position.set(0.4, FLOOR + 0.03, 0.4);
        rug.receiveShadow = true;
        g.add(rug);
      }
      g.position.set(x, floorY - FLOOR, z);
      g.rotation.y = rotY;
      var shelter = {
        x: x, z: z, rot: rotY, floorY: floorY, group: g, kind: kind,
        w: D.w, d: D.d, wallH: D.wallH, doorW: D.doorW, doorH: D.doorH,
        roofRise: isHouse ? 2.9 : 2.2,
        roofMats: [thatchM, thatchM2, gableM], roofFade: 1
      };
      return shelter;
    }
    function buildHut(x, z, rotY, kind) { return raise(hutModel(x, z, rotY, kind), game.huts, 0); }
    /* World-to-hut coordinates (and back). */
    function hutLocal(h, px, pz) {
      var dx = px - h.x, dz = pz - h.z;
      var c = Math.cos(h.rot), s = Math.sin(h.rot);
      return { lx: dx * c - dz * s, lz: dx * s + dz * c };
    }
    function hutInside(h, px, pz, pad) {
      var p = hutLocal(h, px, pz);
      var m = pad || 0;
      return Math.abs(p.lx) < h.w / 2 + m && Math.abs(p.lz) < h.d / 2 + m;
    }
    function playerInHut() {
      for (var i = 0; i < game.huts.length; i++) {
        if (S.py < game.huts[i].floorY + game.huts[i].wallH - 0.3 && hutInside(game.huts[i], S.px, S.pz, 0.2)) return game.huts[i];
      }
      return null;
    }
    /* Ground height through huts: floor inside, roof surface on top. */
    function hutGroundAt(px, pz, py) {
      var best = -Infinity;
      for (var i = 0; i < game.huts.length; i++) {
        var h = game.huts[i];
        var p = hutLocal(h, px, pz);
        if (Math.abs(p.lx) > h.w / 2 + 0.5 || Math.abs(p.lz) > h.d / 2 + 0.5) continue;
        var eaveAbove = h.wallH + 0.06;
        var roofY = h.floorY + eaveAbove + (1 - Math.min(Math.abs(p.lz), h.d / 2 + 0.6) / (h.d / 2 + 0.6)) * h.roofRise + 0.15;
        var cand = py > roofY - 0.7 ? roofY : h.floorY;
        if (cand > best) best = cand;
      }
      return best;
    }
    /* What the player's feet stand on: ground, pits and their heaps, hut floors
       and the sand inside a stranded boat. */
    function standingHeight(x, z, y) {
      var h = bankedGroundH(x, z), inside = y == null ? null : places.floorAt(x, z, y);
      /* A cave floor lies below the terrain, a deck above it. */
      if (inside !== null && (inside > h || places.caveAt(x, z, y))) return inside;
      var rockTop = y == null ? null : raisedFloorAt(x, z, y);
      if (rockTop !== null) return Math.max(h, rockTop);
      for (var i = 0; i < game.holes.length; i++) {
        var hole = game.holes[i], dx = x - hole.x, dz = z - hole.z;
        if (hole.pit && dx * dx + dz * dz < 6) h += hole.pit.userData.heightAt(dx, dz);
      }
      wrecks.forEach(function (w) { h = Math.max(h, w.floorAt(x, z)); });
      var stone = y == null ? null : stoneFloorAt(x, z, y);
      return Math.max(h, hutGroundAt(x, z, y), stone === null ? h : stone);
    }
    /* Wall collision as segments with a door gap. */
    function hutWalls(h) {
      var hw2 = h.w / 2, hd2 = h.d / 2;
      return [
        [-hw2, -hd2, hw2, -hd2],
        [-hw2, -hd2, -hw2, hd2],
        [hw2, -hd2, hw2, hd2],
        [-hw2, hd2, -h.doorW / 2, hd2],
        [h.doorW / 2, hd2, hw2, hd2]
      ];
    }
    function collideHutWalls(px, pz) {
      for (var i = 0; i < game.huts.length; i++) {
        var h = game.huts[i];
        if (Math.hypot(px - h.x, pz - h.z) > Math.max(h.w, h.d) * 0.85 + 2) continue;
        if (S.py > h.floorY + h.wallH - 0.3) continue;   /* on the roof */
        var p = hutLocal(h, px, pz);
        var lx = p.lx, lz = p.lz, moved = false;
        var walls = hutWalls(h);
        for (var w = 0; w < walls.length; w++) {
          var seg = walls[w];
          var vx = seg[2] - seg[0], vz = seg[3] - seg[1];
          var t = ((lx - seg[0]) * vx + (lz - seg[1]) * vz) / (vx * vx + vz * vz);
          t = clamp(t, 0, 1);
          var cx = seg[0] + vx * t, cz = seg[1] + vz * t;
          var dx = lx - cx, dz = lz - cz;
          var d = Math.hypot(dx, dz), min = 0.52;
          if (d < min) {
            if (d < 0.001) { dx = 0; dz = 1; d = 1; }
            lx = cx + dx / d * min;
            lz = cz + dz / d * min;
            moved = true;
          }
        }
        if (moved) {
          var c = Math.cos(h.rot), s = Math.sin(h.rot);
          px = h.x + lx * c + lz * s;
          pz = h.z - lx * s + lz * c;
        }
      }
      return { x: px, z: pz };
    }
    /* Sleeping mat of bound reeds; every stalk follows the ground. */
    var reedMatMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
    function matModel(x, z, rotY, floor) {
      var y = floor != null ? floor : groundH(x, z), c = Math.cos(rotY), sn = Math.sin(rotY);
      var shape = InselAdventure.ReedMat.build(function (lx, lz) { return floor != null ? 0 : groundH(x + lx * c + lz * sn, z - lx * sn + lz * c) - y; },
        Math.round(Math.abs(x * 13 + z * 7)) + 1);
      var g = new THREE.Mesh(InselAdventure.MeshTools.bufferGeometry(THREE, { position: shape.position, normal: shape.normal, color: shape.color }, shape.index),
        reedMatMaterial);
      g.castShadow = g.receiveShadow = true;
      g.position.set(x, y + 0.015, z);
      g.rotation.y = rotY;
      var m = { x: x, z: z, y: floor, rot: rotY, group: g, kind: "mat" };
      return m;
    }
    function buildMat(x, z, rotY, floor) { return raise(matModel(x, z, rotY, floor), game.mats, 0); }
    /* Bed: frame, mattress, blanket, pillow, headboard; platform levels the slope. */
    function bedModel(x, z, rotY, floor) {
      var g = new THREE.Group();
      var frameM = clad("wood", mat(0x75543a, 1, true));
      var standY = floor != null ? floor : groundH(x, z);
      var baseY = floor != null ? floor + 0.7 : groundBaseY(x, z, 1.5);
      var topY = standY + 0.62;
      var platform = new THREE.Mesh(new THREE.BoxGeometry(1.9, topY - baseY + 0.7, 3.1), clad("wood", mat(0x8a6544, 1, true)));
      platform.position.y = (topY - 0.32 + baseY - 0.7) / 2 - standY;
      platform.castShadow = true; platform.receiveShadow = true;
      g.add(platform);
      var mattress = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.30, 2.9), clad("cloth", mat(0xe8e0cc, 1)));
      mattress.position.y = 0.62;
      mattress.castShadow = true; mattress.receiveShadow = true;
      g.add(mattress);
      var blanket = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.16, 1.95), clad("cloth", mat(0x3e7a8a, 1)));
      blanket.position.set(0, 0.80, 0.42);
      blanket.castShadow = true;
      g.add(blanket);
      var pillow = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.22, 0.62), clad("cloth", mat(0xffffff, 1)));
      pillow.position.set(0, 0.86, -1.02);
      pillow.castShadow = true;
      g.add(pillow);
      var headboard = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.25, 0.16), frameM);
      headboard.position.set(0, 0.95, -1.52);
      headboard.castShadow = true;
      g.add(headboard);
      [[-0.85, -1.45], [0.85, -1.45], [-0.85, 1.45], [0.85, 1.45]].forEach(function (c) {
        var post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.15, 8), frameM);
        post.position.set(c[0], 0.55, c[1]);
        post.castShadow = true;
        g.add(post);
        var knob = new THREE.Mesh(new THREE.SphereGeometry(0.10, 9, 8), frameM);
        knob.position.set(c[0], 1.16, c[1]);
        g.add(knob);
      });
      g.position.set(x, standY, z);
      g.rotation.y = rotY;
      var b = { x: x, z: z, rot: rotY, group: g, kind: "bed", y: floor };
      return b;
    }
    function buildBed(x, z, rotY, floor) { 
      var bed = raise(bedModel(x, z, rotY, floor), game.beds, 0), dx = Math.sin(rotY) * 0.6, dz = Math.cos(rotY) * 0.6;
      bed.collider = collisionGrid.addCapsule(x - dx, z - dz, x + dx, z + dz, 0.95, { built: true, floor: floor });
      return bed;
    }
    function wellModel(x, z, rotY) {
      var gy = groundH(x, z);
      var baseY = groundBaseY(x, z, 1.7);
      var g = new THREE.Group();
      g.position.set(x, gy, z);
      g.rotation.y = rotY;
      var stoneMat = builtStoneMaterial(0x8d979f, 0.75),
        stoneDark = builtStoneMaterial(0x6e7a82, 0.75);
      var woodMat = clad("wood", mat(0x7c4a26)), woodDark = clad("wood", mat(0x5f4128));
      /* Foundation below the lowest point of the footprint. */
      var foundH = Math.max(0.55, gy - baseY + 0.55);
      var found = new THREE.Mesh(new THREE.CylinderGeometry(1.78, 2.0, foundH, 14), stoneDark);
      found.position.y = (baseY - gy) + foundH / 2 - 0.3;
      found.receiveShadow = true;
      g.add(found);
      /* Stone ring of individual stones, two rows. */
      for (var ring = 0; ring < 2; ring++) {
        for (var k = 0; k < 11; k++) {
          var a = (k / 11) * Math.PI * 2 + ring * 0.28;
          var st = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.44, 0.52),
            (k + ring) % 3 ? stoneMat : stoneDark);
          st.position.set(Math.cos(a) * 1.3, 0.26 + ring * 0.45, Math.sin(a) * 1.3);
          st.rotation.y = -a + Math.PI / 2;
          st.castShadow = true; st.receiveShadow = true;
          g.add(st);
        }
      }
      var rim = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.15, 8, 24), stoneMat);
      rim.rotation.x = Math.PI / 2; rim.position.y = 0.95; rim.castShadow = true;
      g.add(rim);
      /* Dark shaft with visible water. */
      var shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.14, 0.95, 18, 1, true),
        new THREE.MeshStandardMaterial({ color: 0x2c2f30, roughness: 1, side: THREE.BackSide }));
      shaft.position.y = 0.5;
      g.add(shaft);
      var water = new THREE.Mesh(new THREE.CircleGeometry(1.14, 24), waterLook.basin);
      water.rotation.x = -Math.PI / 2;
      water.position.y = 0.68;
      water.renderOrder = 2;
      g.add(water);
      /* Posts, winch, roof, rope and bucket. */
      [-1.5, 1.5].forEach(function (px) {
        var post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 2.8, 8), woodMat);
        post.position.set(px, 1.4, 0); post.castShadow = true;
        g.add(post);
      });
      var axle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.2, 8), woodDark);
      axle.rotation.z = Math.PI / 2; axle.position.y = 2.4; axle.castShadow = true;
      g.add(axle);
      var crank = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.08), woodDark);
      crank.position.set(1.72, 2.2, 0); crank.rotation.x = 0.5;
      g.add(crank);
      [-1, 1].forEach(function (side) {
        var roof = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.12, 1.75), clad("wood", mat(0x8a4f35)));
        roof.position.set(0, 3.12, side * 0.66);
        roof.rotation.x = side * -0.62;
        roof.castShadow = true;
        g.add(roof);
      });
      var rope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.0, 5), clad("thatch", mat(0xcbb58a)));
      rope.position.y = 1.9;
      g.add(rope);
      var bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.24, 0.44, 10, 1, true),
        clad("wood", new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.95, side: THREE.DoubleSide })));
      bucket.position.y = 1.18; bucket.castShadow = true;
      g.add(bucket);
      var bucketWater = new THREE.Mesh(new THREE.CircleGeometry(0.28, 12), waterLook.basin);
      bucketWater.rotation.x = -Math.PI / 2; bucketWater.position.y = 1.34; bucketWater.renderOrder = 2;
      g.add(bucketWater);
      var well = { x: x, z: z, rot: rotY, group: g, kind: "well" };
      return well;
    }
    function buildWell(x, z, rotY) { return raise(wellModel(x, z, rotY), game.wells, 1.6); }
    /** Close enough to the sea to fetch seawater for the salt pan. */
    function nearSea() {
      return shoreDistance(S.px, S.pz) < 32;
    }
    /** Where the player stands, for recipes that need a workplace. */
    function craftContext() {
      var context = { inv: S.inv, nearFire: !!game.crafting.nearCampfire(), nearSea: nearSea() };
      workshops.KINDS.forEach(function (kind) { context["near" + kind.charAt(0).toUpperCase() + kind.slice(1)] = !!workshops.near(kind); });
      return context;
    }

    /**
     * Fish trap ("Fischreuse"): a woven basket of branch ribs and reed
     * rings with a funnel mouth, laid on the bed in shallow water. A
     * stake and a red-and-white buoy on a rope mark it at the surface
     * so it can be found again; caught fish show inside the basket.
     * It fishes passively (InselAdventure.FishTrapRules) until emptied with E.
     */
    function buildFishTrap(state) {
      var gy = groundH(state.x, state.z);
      var wl = waterLevelAt(state.x, state.z);
      var g = new THREE.Group();
      g.position.set(state.x, gy, state.z);
      g.rotation.y = state.rot || 0;
      var ribMat = clad("wood", mat(0x7c4a26, 0.95, true)),
        reedMat = clad("thatch", mat(0xc9a862, 1, true)), reedDark = clad("thatch", mat(0xa07f42, 1, true));
      /* Woven basket: reed rings narrowing to the back, branch ribs. */
      var rings = [[0.52, 0.18], [0.5, 0.42], [0.44, 0.66], [0.36, 0.88], [0.26, 1.05]];
      rings.forEach(function (ring, ri) {
        var hoop = new THREE.Mesh(new THREE.TorusGeometry(ring[0], 0.045, 7, 18),
          ri % 2 ? reedDark : reedMat);
        hoop.rotation.x = Math.PI / 2;
        hoop.position.y = ring[1];
        hoop.castShadow = true;
        g.add(hoop);
      });
      for (var rib = 0; rib < 12; rib++) {
        var a = (rib / 12) * Math.PI * 2;
        var stick = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 1.15, 6), ribMat);
        stick.position.set(Math.cos(a) * 0.42, 0.58, Math.sin(a) * 0.42);
        stick.rotation.z = Math.cos(a) * 0.24;
        stick.rotation.x = -Math.sin(a) * 0.24;
        stick.castShadow = true;
        g.add(stick);
      }
      var base = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.58, 0.12, 14), reedDark);
      base.position.y = 0.08;
      base.castShadow = true; base.receiveShadow = true;
      g.add(base);
      /* Funnel mouth on top: fish swim in, the weave keeps them. */
      var funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.3, 0.42, 12, 1, true),
        clad("thatch", new THREE.MeshStandardMaterial({ color: 0xc9a862, roughness: 1,
          side: THREE.DoubleSide })));
      funnel.position.y = 1.12;
      g.add(funnel);
      /* Caught fish inside, shown by count. */
      var catchFish = [];
      var fishMat = mat(0x7fa8b8, 0.55, true), crabMat = mat(0xc47a45, 0.85, true);
      for (var fi = 0; fi < InselAdventure.FishTrapRules.MAX_CATCH; fi++) {
        var fish = new THREE.Mesh(new THREE.SphereGeometry(0.17, 9, 7),
          fi === 3 ? crabMat : fishMat);
        fish.scale.set(1.7, 0.55, 0.5);
        fish.position.set(Math.cos(fi * 1.9) * 0.2, 0.3 + fi * 0.13,
          Math.sin(fi * 1.9) * 0.2);
        fish.rotation.y = fi * 1.9;
        fish.visible = false;
        g.add(fish);
        catchFish.push(fish);
      }
      /* Stake and buoy above the surface: the visible marker. */
      var surfaceY = Math.max(0.9, wl - gy);
      var stake = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, surfaceY + 0.85, 7), ribMat);
      stake.position.set(0.72, (surfaceY + 0.85) / 2 - 0.1, 0.3);
      stake.rotation.z = 0.07;
      stake.castShadow = true;
      g.add(stake);
      var buoy = new THREE.Group();
      var floatLow = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.16, 10),
        mat(0xc23b2e, 0.8, true));
      floatLow.position.y = -0.05;
      buoy.add(floatLow);
      var floatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.18, 10),
        mat(0xf4ead2, 0.85, true));
      floatTop.position.y = 0.12;
      floatTop.castShadow = true;
      buoy.add(floatTop);
      buoy.position.set(0.35, surfaceY + 0.04, 0.15);
      g.add(buoy);
      var rope = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, surfaceY, 5),
        clad("thatch", mat(0xcbb58a, 1, true)));
      rope.position.set(0.3, surfaceY / 2 + 0.35, 0.13);
      rope.rotation.z = 0.1;
      g.add(rope);
      if (photoScans) photoScans.surfaces.dress(THREE, g);
      scene.add(g);
      var trap = Object.assign({}, state, {
        group: g, kind: "fishTrap", buoy: buoy, catchFish: catchFish,
        surfaceY: surfaceY, shownCatch: -1
      });
      game.fishTraps.push(trap);
      refreshFishTrapVisual(trap);
      return trap;
    }
    function refreshFishTrapVisual(trap) {
      var total = InselAdventure.FishTrapRules.totalCatch(trap);
      if (trap.shownCatch === total) return;
      trap.shownCatch = total;
      trap.catchFish.forEach(function (fish, i) { fish.visible = i < total; });
    }
    var fishTrapTimer = 0;
    function updateFishTraps(dt) {
      fishTrapTimer -= dt;
      var advance = fishTrapTimer <= 0;
      if (advance) fishTrapTimer = 0.5;
      game.fishTraps.forEach(function (trap) {
        if (advance) {
          InselAdventure.FishTrapRules.advance(trap, absHours());
          refreshFishTrapVisual(trap);
        }
        var dx = trap.x - S.px, dz = trap.z - S.pz;
        if (dx * dx + dz * dz > 160 * 160) return;
        /* The buoy rides the little waves over the trap. */
        trap.buoy.position.y = trap.surfaceY + 0.04 +
          Math.sin(S.playTime * 1.9 + trap.x * 0.7 + trap.z) * 0.045;
        trap.buoy.rotation.z = Math.sin(S.playTime * 1.4 + trap.z) * 0.14;
        trap.buoy.rotation.x = Math.cos(S.playTime * 1.6 + trap.x) * 0.11;
      });
    }
    /** Nearest laid fish trap within reach, or null. */
    function nearFishTrap() {
      var best = null, bestD = 3.8;
      game.fishTraps.forEach(function (trap) {
        var d = Math.hypot(trap.x - S.px, trap.z - S.pz);
        if (d < bestD) { bestD = d; best = trap; }
      });
      return best;
    }
    /**
     * The spot in front of the player for laying a trap, measured:
     * depth, habitat (sea or fresh) and the fish seen there. Valid
     * only in shallow water, away from other traps.
     */
    function fishTrapSpot() {
      var heading = controlHeading();
      var x = S.px + Math.sin(heading) * 2.4;
      var z = S.pz + Math.cos(heading) * 2.4;
      var depth = waterDepthAt(x, z);
      var wl = waterLevelAt(x, z);
      var habitat = wl > 0.05 ? "fresh" : "sea";
      var spot = { x: x, z: z, rot: S.face, depth: depth, habitat: habitat,
        quality: InselAdventure.FishTrapRules.canPlace(depth)
          ? seaLife.visibleFishNear(x, z, 6.5).score : 0 };
      spot.valid = InselAdventure.FishTrapRules.canPlace(depth) &&
        !game.fishTraps.some(function (trap) {
          return Math.hypot(trap.x - x, trap.z - z) < 4;
        });
      return spot;
    }
    function placeFishTrap() {
      if (S.mode !== "playing" || S.sleeping) return;
      if ((S.inv.fishTrap || 0) < 1) {
        toast("Du hast keine Fischreuse dabei — flechte eine aus 4 Ästen und 4 Schilf (Taste B, Versorgung).");
        game.sfx.denied();
        return;
      }
      var spot = fishTrapSpot();
      if (!spot.valid) {
        toast(InselAdventure.FishTrapRules.canPlace(spot.depth)
          ? "Hier liegt schon eine Reuse — lege sie ein Stück weiter aus."
          : "Eine Fischreuse gehört ins Flachwasser: Stelle dich ans Ufer von Meer, Fluss oder See und schaue aufs Wasser, etwa knie- bis hüfttief.");
        game.sfx.denied();
        return;
      }
      S.inv.fishTrap -= 1;
      var trap = buildFishTrap(InselAdventure.FishTrapRules.lay(spot, absHours()));
      recordDiscovery("milestone", "fishTrap", "Fischreuse ausgelegt");
      game.sfx.splash();
      toast(spot.quality > 1.2
        ? "Fischreuse ausgelegt — hier sind Fische zu sehen, das wird sich lohnen. Schwimmer und Stange markieren die Stelle; mit E leerst du sie später."
        : spot.habitat === "sea"
          ? "Fischreuse im Meer ausgelegt. Sie fängt von selbst Fische und Krebse — Schwimmer und Stange markieren die Stelle, mit E leerst du sie später."
          : "Fischreuse ausgelegt. Sie fängt von selbst Fische — Schwimmer und Stange markieren die Stelle, mit E leerst du sie später.");
      refreshHUD();
      game.saving.saveGame("action");
      return trap;
    }
    function collectFishTrap(trap) {
      var out = InselAdventure.FishTrapRules.collect(trap, absHours());
      refreshFishTrapVisual(trap);
      var total = out.fish + out.crab;
      if (total <= 0) {
        toast(InselAdventure.FishTrapRules.isBroken(trap)
          ? "Die Reuse ist abgenutzt und fängt nichts mehr — repariere sie mit 2 Schilf und 1 Ast (Taste G)."
          : "Die Reuse ist noch leer. Lass ihr ein paar Stunden Zeit — über Nacht füllt sie sich am besten.");
        game.sfx.denied();
        return;
      }
      S.inv.fish = (S.inv.fish || 0) + out.fish;
      S.inv.crab = (S.inv.crab || 0) + out.crab;
      S.totals.sea = (S.totals.sea || 0) + total;
      S.totals.food += total;
      game.sfx.splash();
      setTimeout(function () { game.sfx.pickup(); }, 160);
      if (out.fish) bumpChip("fish");
      if (out.crab) bumpChip("crab");
      toast("Reuse geleert: " +
        [out.fish ? "+" + out.fish + (out.fish > 1 ? " Fische" : " Fisch") : "",
         out.crab ? "+" + out.crab + (out.crab > 1 ? " Krebse" : " Krebs") : ""]
          .filter(Boolean).join(", ") + "." +
        (InselAdventure.FishTrapRules.isBroken(trap)
          ? " Das Geflecht ist jetzt abgenutzt — repariere die Reuse mit 2 Schilf und 1 Ast (Taste G), sonst fängt sie nichts mehr."
          : trap.durability <= 2
            ? " Das Geflecht wird dünn (noch " + trap.durability +
              " Leerungen) — reparieren geht mit 2 Schilf und 1 Ast (Taste G)."
            : " Sie fischt gleich weiter."));
      refreshHUD();
      game.saving.saveGame("action");
    }
    function repairFishTrap(trap) {
      if (trap.durability >= InselAdventure.FishTrapRules.MAX_DURABILITY) {
        toast("Die Reuse ist noch ganz in Ordnung.");
        return;
      }
      if (!canAfford(InselAdventure.FishTrapRules.REPAIR_COST)) {
        toast("Zum Reparieren brauchst du 2 Schilf und 1 Ast.");
        game.sfx.denied();
        return;
      }
      payCost(InselAdventure.FishTrapRules.REPAIR_COST);
      InselAdventure.FishTrapRules.repair(trap);
      game.sfx.build();
      toast("Reuse repariert — das Geflecht hält wieder.");
      refreshHUD();
      game.saving.saveGame("action");
    }
    function takeFishTrap(trap) {
      var index = game.fishTraps.indexOf(trap);
      if (index < 0) return;
      /* Empty whatever is inside before lifting it out. */
      var out = InselAdventure.FishTrapRules.collect(trap, absHours());
      S.inv.fish = (S.inv.fish || 0) + out.fish;
      S.inv.crab = (S.inv.crab || 0) + out.crab;
      S.totals.sea = (S.totals.sea || 0) + out.fish + out.crab;
      S.totals.food += out.fish + out.crab;
      game.fishTraps.splice(index, 1);
      scene.remove(trap.group);
      game.sfx.splash();
      if (InselAdventure.FishTrapRules.isBroken(trap)) {
        S.inv.branch = (S.inv.branch || 0) + 2;
        toast("Abgenutzte Reuse herausgeholt — die Äste kannst du noch brauchen (+2 Äste)." +
          (out.fish + out.crab ? " Fang war auch drin." : ""));
      } else {
        S.inv.fishTrap = (S.inv.fishTrap || 0) + 1;
        toast("Fischreuse wieder eingepackt." +
          (out.fish + out.crab ? " Den Fang hast du gleich mitgenommen." : ""));
      }
      refreshHUD();
      game.saving.saveGame("action");
    }

    /**
     * Wooden wardrobe ("Schrank") with two hinged doors and shelves.
     * The front (+z) faces the player who built it, like the hut door.
     * A buried plinth levels the slope so the cabinet always stands
     * grounded; each cabinet owns its own CabinetStorage contents.
     */
    function cabinetModel(x, z, rotY, contents, floor) {
      var gy = floor != null ? floor : groundH(x, z);
      var baseY = floor != null ? floor : groundBaseY(x, z, 1.35);
      var g = new THREE.Group();
      g.position.set(x, gy, z);
      g.rotation.y = rotY;
      var woodM = clad("wood", mat(0x8a5a33, 0.92, true));
      var woodDarkM = clad("wood", mat(0x6d4423, 0.95, true));
      var woodLightM = clad("wood", mat(0xa06a3a, 0.92, true));
      var innerM = clad("wood", mat(0x7a5230, 1, true));
      var W = 2.3, H = 3.25, D = 1.15, T = 0.13;
      /* Plinth/foundation down below the lowest footprint point. */
      var plinthH = Math.max(0.5, gy - baseY + 0.55);
      var plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.22, plinthH, D + 0.22), woodDarkM);
      plinth.position.y = (baseY - gy) + plinthH / 2 - 0.28;
      plinth.castShadow = true; plinth.receiveShadow = true;
      g.add(plinth);
      /* Carcass: sides, top, bottom and back. */
      [-1, 1].forEach(function (s) {
        var side = new THREE.Mesh(new THREE.BoxGeometry(T, H, D), woodM);
        side.position.set(s * (W / 2 - T / 2), 0.22 + H / 2, 0);
        side.castShadow = true; side.receiveShadow = true;
        g.add(side);
      });
      var bottom = new THREE.Mesh(new THREE.BoxGeometry(W, T, D), woodM);
      bottom.position.y = 0.22 + T / 2;
      bottom.castShadow = true; bottom.receiveShadow = true;
      g.add(bottom);
      var top = new THREE.Mesh(new THREE.BoxGeometry(W, T, D), woodM);
      top.position.y = 0.22 + H - T / 2;
      top.castShadow = true;
      g.add(top);
      var back = new THREE.Mesh(new THREE.BoxGeometry(W - T * 2, H - T * 2, 0.07), innerM);
      back.position.set(0, 0.22 + H / 2, -D / 2 + 0.08);
      back.receiveShadow = true;
      g.add(back);
      /* Cornice on top and a trim strip above the doors. */
      var cornice = new THREE.Mesh(new THREE.BoxGeometry(W + 0.34, 0.2, D + 0.34), woodDarkM);
      cornice.position.y = 0.22 + H + 0.1;
      cornice.castShadow = true;
      g.add(cornice);
      var cornice2 = new THREE.Mesh(new THREE.BoxGeometry(W + 0.16, 0.14, D + 0.16), woodLightM);
      cornice2.position.y = 0.22 + H + 0.27;
      cornice2.castShadow = true;
      g.add(cornice2);
      /* Shelves with a few stored crates and jars for looks. */
      var shelfYs = [0.95, 1.75, 2.55];
      shelfYs.forEach(function (sy) {
        var shelf = new THREE.Mesh(new THREE.BoxGeometry(W - T * 2 - 0.04, 0.09, D - 0.22), woodLightM);
        shelf.position.set(0, sy, -0.03);
        shelf.castShadow = true; shelf.receiveShadow = true;
        g.add(shelf);
      });
      var crateCols = [0x9a7448, 0x8a6544, 0xa8834a];
      [[-0.58, 0.62, 0.72], [0.42, 0.58, 0.66], [-0.45, 1.42, 0.62], [0.55, 2.22, 0.58]].forEach(function (c, idx) {
        var crate = new THREE.Mesh(new THREE.BoxGeometry(c[2], 0.52, 0.62), clad("wood", mat(crateCols[idx % 3], 1, true)));
        crate.position.set(c[0], c[1], -0.08);
        g.add(crate);
        var lid = new THREE.Mesh(new THREE.BoxGeometry(c[2] + 0.05, 0.07, 0.67), woodDarkM);
        lid.position.set(c[0], c[1] + 0.29, -0.08);
        g.add(lid);
      });
      [[0.62, 1.32], [-0.62, 2.12], [0.1, 2.92]].forEach(function (j) {
        var jar = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.44, 10), clad("clay", mat(0xb3552e, 0.85, true)));
        jar.position.set(j[0], j[1], -0.05);
        g.add(jar);
        var jarLid = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.07, 10), woodDarkM);
        jarLid.position.set(j[0], j[1] + 0.25, -0.05);
        g.add(jarLid);
      });
      /* Two hinged doors; pivot groups sit on the outer edges so the
         doors swing open when the storage panel is shown. */
      var doors = [];
      [-1, 1].forEach(function (s) {
        var pivot = new THREE.Group();
        pivot.position.set(s * (W / 2 - T - 0.02), 0, D / 2 - 0.02);
        var doorW = W / 2 - T - 0.04;
        var door = new THREE.Mesh(new THREE.BoxGeometry(doorW, H - 0.34, 0.09),
          s < 0 ? woodM : woodLightM);
        door.position.set(-s * doorW / 2, 0.22 + H / 2, 0);
        door.castShadow = true; door.receiveShadow = true;
        pivot.add(door);
        /* Recessed panel frames on each door. */
        [1.05, 2.35].forEach(function (py) {
          var frame = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.3, 1.05, 0.045), woodDarkM);
          frame.position.set(-s * doorW / 2, py, 0.055);
          pivot.add(frame);
          var panel = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.44, 0.9, 0.05),
            s < 0 ? woodLightM : woodM);
          panel.position.set(-s * doorW / 2, py, 0.06);
          pivot.add(panel);
        });
        /* Vertical plank grooves. */
        for (var pg = 1; pg <= 2; pg++) {
          var groove = new THREE.Mesh(new THREE.BoxGeometry(0.035, H - 0.5, 0.03), woodDarkM);
          groove.position.set(-s * doorW * pg / 3, 0.22 + H / 2, 0.055);
          pivot.add(groove);
        }
        var knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), clad("wood", mat(0x3d2c1a, 0.7)));
        knob.position.set(-s * (doorW - 0.16), 1.72, 0.13);
        knob.castShadow = true;
        pivot.add(knob);
        g.add(pivot);
        doors.push(pivot);
      });
      /* Lower below a ceiling. */
      if (floor != null) g.scale.set(0.85, 0.70, 0.85);
      var cabinet = {
        box: null,
        x: x, z: z, y: floor, rot: rotY, group: g, kind: "cabinet",
        storage: new InselAdventure.CabinetStorage(contents),
        doors: doors, doorOpen: 0
      };
      return cabinet;
    }
    function buildCabinet(x, z, rotY, contents, floor) {
      var cabinet = raise(cabinetModel(x, z, rotY, contents, floor), game.cabinets, floor != null ? 0 : 1.28);
      /* In the way on its own storey only. */
      if (floor != null) cabinet.box = places.boxes.add({ x: x, z: z, hx: 1.0, hz: 0.52, rot: rotY, y0: floor, y1: floor + 2.6 });
      return cabinet;
    }
    /**
     * Wooden chest ("Kiste"): planks between dark battens, rope handles and a
     * lid that opens with the storage panel. Lives in the list of cabinets.
     */
    function chestModel(x, z, rotY, contents, floor) {
      var gy = floor != null ? floor : groundH(x, z), baseY = floor != null ? floor : groundBaseY(x, z, 0.8);
      var g = new THREE.Group(), W = 1.30, D = 0.80, H = 0.62, T = 0.06, FOOT = 0.10;
      g.position.set(x, gy, z);
      g.rotation.y = rotY;
      var planks = [clad("wood", mat(0x8a5a33, 0.92, true)), clad("wood", mat(0x96622f, 0.92, true)), clad("wood", mat(0x7f5230, 0.92, true))], dark = clad("wood", mat(0x5f3d1e, 0.95, true)), iron = clad("iron", mat(0x3b3a3a, 0.6, true)), rope = clad("thatch", mat(0xc2a878, 1, true));
      function box(parent, w, h, d, m, px, py, pz) {
        var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
        mesh.position.set(px, py, pz);
        mesh.castShadow = mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
      }
      /* Runners reach down to the lowest ground under the chest. */
      var deep = Math.max(0, gy - baseY) + 0.12;
      [-1, 1].forEach(function (s) { box(g, 0.14, FOOT + deep, D - 0.06, dark, s * (W / 2 - 0.2), (FOOT - deep) / 2, 0); });
      box(g, W - 0.02, T, D - 0.02, planks[2], 0, FOOT + T / 2, 0);
      for (var row = 0; row < 3; row++) {
        var h = H / 3, y = FOOT + (row + 0.5) * h;
        [-1, 1].forEach(function (s) {
          box(g, W, h - 0.012, T, planks[(row + (s > 0 ? 0 : 1)) % 3], 0, y, s * (D / 2 - T / 2));
          box(g, T, h - 0.012, D - T * 2, planks[(row + 2) % 3], s * (W / 2 - T / 2), y, 0);
        });
      }
      [-1, 1].forEach(function (s) {
        [-1, 1].forEach(function (f) { box(g, 0.10, H, 0.035, dark, s * (W / 2 - 0.13), FOOT + H / 2, f * (D / 2 + 0.012)); });
        var handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 6, 12, Math.PI), rope);
        handle.position.set(s * (W / 2 + 0.018), FOOT + H * 0.66, 0);
        handle.rotation.set(Math.PI, Math.PI / 2, 0);
        g.add(handle);
      });
      /* Something to see inside: a sack and two jars. */
      var sack = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), clad("cloth", mat(0xb59a6a, 1, true)));
      sack.position.set(-0.28, FOOT + 0.24, 0); sack.scale.set(1, 0.85, 0.95);
      g.add(sack);
      [[0.16, -0.12], [0.38, 0.12]].forEach(function (q) {
        var jar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.36, 10), clad("clay", mat(0xb3552e, 0.85, true)));
        jar.position.set(q[0], FOOT + 0.24, q[1]);
        g.add(jar);
      });
      /* Lid on its hinge at the back. */
      var lid = new THREE.Group();
      lid.position.set(0, FOOT + H + 0.005, -D / 2);
      for (var k = 0; k < 4; k++) box(lid, W + 0.08, 0.055, (D + 0.08) / 4 - 0.01, planks[k % 3], 0, 0.028, -0.02 + (k + 0.5) * (D + 0.08) / 4);
      [-1, 1].forEach(function (s) { box(lid, 0.10, 0.04, D + 0.09, dark, s * (W / 2 - 0.13), 0.072, D / 2 + 0.02); });
      box(lid, 0.15, 0.17, 0.03, iron, 0, -0.03, D + 0.075);
      g.add(lid);
      return { box: null, x: x, z: z, y: floor, rot: rotY, group: g, kind: "chest", lid: lid, doorOpen: 0,
        storage: new InselAdventure.CabinetStorage(contents, InselAdventure.CabinetStorage.CHEST_SLOTS) };
    }
    function buildChest(x, z, rotY, contents, floor) {
      var chest = raise(chestModel(x, z, rotY, contents, floor), game.cabinets, floor != null ? 0 : 0.72);
      if (floor != null) chest.box = places.boxes.add({ x: x, z: z, hx: 0.68, hz: 0.44, rot: rotY, y0: floor, y1: floor + 0.8 });
      return chest;
    }
    /* What the code does for the buildings of data/buildings.js. at: { x, z, rot, y },
       y only for furniture on a floor. model: made, but not standing there yet (also
       the preview of a site); build: puts it up; list: all that stand. A new building
       needs a line here; the workshops bring theirs. */
    var KINDS = {
      fire: { model: function (at) { return campfireModel(at.x, at.z); }, build: function (at) { return buildCampfire(at.x, at.z); }, list: function () { return game.campfires; } },
      mat: furniture(matModel, buildMat, function () { return game.mats; }),
      bed: furniture(bedModel, buildBed, function () { return game.beds; }),
      cabinet: storage("cabinet", cabinetModel, buildCabinet),
      chest: storage("chest", chestModel, buildChest),
      well: { model: function (at) { return wellModel(at.x, at.z, at.rot); }, build: function (at) { return buildWell(at.x, at.z, at.rot); }, list: function () { return game.wells; } },
      hut: hut("hut"),
      house: hut("house")
    };
    workshops.KINDS.forEach(function (kind) {
      KINDS[kind] = { model: function (at) { return workshops.model(kind, at.x, at.z, at.rot); },
        build: function (at) { return workshops.build(kind, at.x, at.z, at.rot); }, list: function () { return workshops.lists[kind]; } };
    });
    function furniture(model, build, list) {
      return { model: function (at) { return model(at.x, at.z, at.rot, at.y); }, build: function (at) { return build(at.x, at.z, at.rot, at.y); }, list: list };
    }
    function storage(kind, model, build) {
      return { model: function (at) { return model(at.x, at.z, at.rot, null, at.y); }, build: function (at) { return build(at.x, at.z, at.rot, null, at.y); },
        list: function () { return game.cabinets.filter(function (c) { return c.kind === kind; }); } };
    }
    function hut(kind) {
      return { model: function (at) { return hutModel(at.x, at.z, at.rot, kind); }, build: function (at) { return buildHut(at.x, at.z, at.rot, kind); },
        list: function () { return game.huts.filter(function (h) { return h.kind === kind; }); } };
    }
    return {
      KINDS, raise, campfireModel, buildCampfire, hutModel, buildHut, hutInside, playerInHut, hutGroundAt, standingHeight, collideHutWalls, matModel,
      buildMat, bedModel, buildBed, wellModel, buildWell, nearSea, craftContext, buildFishTrap, refreshFishTrapVisual, updateFishTraps, nearFishTrap,
      fishTrapSpot, placeFishTrap, collectFishTrap, repairFishTrap, takeFishTrap, cabinetModel, buildCabinet, chestModel, buildChest
    };
  }

  InselAdventure.HomeBuildings = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.HomeBuildings;
})(typeof window !== "undefined" ? window : globalThis);
