/**
 * Insel Adventure - flowers, grass and tall grass around the player.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(THREE, game) {
    var {
      clamp, lerp, smooth, reducedMotion, D, H, LAKES, VOLCANO, SPAWN, TERRAIN_SIZE, TERRAIN_SEG, TERRAIN_STEP, vnoise, moisture, riverInfo,
      waterLevelAt, waterDepthAt, groundH, groundSlope, scene, atmosphere, siteTaken, leafSheet, sheetMaterial, _dummy, _tmpColor, trailDist,
      meadowRng, windTime, addWind, rockNear, everyBuilding, absHours
    } = game;

    function plantCanvas(w, h) {
      var cv = document.createElement("canvas"); cv.width = w; cv.height = h; return cv;
    }
    function finishPlantTex(cv) {
      var t = new THREE.CanvasTexture(cv);
      if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    }
    var groundSets = [], lastGroundX = 1e9, lastGroundZ = 1e9;
    function addGroundSet(cfg) {
      if (game.softwareRenderer) cfg = Object.assign({}, cfg, { count: Math.ceil(cfg.count * 0.25) });
      var geometry = InselAdventure.Undergrowth.geometry(THREE, cfg.kind, leafSheet && InselAdventure.PhotoScans.leafUv);
      var material = geometry.attributes.uv ? sheetMaterial() : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
      addWind(material, cfg.wind, cfg.h, true);
      /* One mesh for each quarter around the player: what lies behind the camera
         is then not drawn at all. */
      var quarters = [0, 1, 2, 3].map(function () {
        var inst = new THREE.InstancedMesh(geometry, material, cfg.count);
        inst.receiveShadow = true;
        inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        inst.setColorAt(0, _tmpColor.setRGB(1, 1, 1));
        inst.boundingSphere = new THREE.Sphere();
        inst.count = 0;
        scene.add(inst);
        return { inst: inst, box: new THREE.Box3() };
      });
      var items = [];
      for (var i = 0; i < cfg.count; i++) {
        /* Denser near the player, thinner at the wrap-field edge. */
        var v = 0.86 + meadowRng() * 0.24;
        items.push({
          ox: ((meadowRng() + meadowRng() + meadowRng()) / 1.5 - 1) * cfg.r,
          oz: ((meadowRng() + meadowRng() + meadowRng()) / 1.5 - 1) * cfg.r,
          s: cfg.sMin + meadowRng() * (cfg.sMax - cfg.sMin),
          rot: meadowRng() * Math.PI * 2,
          tint: [v, v * (0.97 + meadowRng() * 0.05), v]
        });
      }
      groundSets.push({ cfg: cfg, quarters: quarters, items: items });
    }
    (function plantMeadow() {
      addGroundSet({ kind: "straw", count: 460, r: 70, h: 1.15,
        wind: 0.13, sMin: 0.8, sMax: 1.3, hMin: 2.6, hMax: H(72), moistMin: -9, moistMax: 0.05,
        patchScale: 0.02, patchThresh: 0.05, patchOff: 11.7, riverMin: 7, volcMin: D(380),
        tintByGround: true, maxSlope: 0.9 });
      addGroundSet({ kind: "daisy", count: 560, r: 64, h: 0.62,
        wind: 0.05, sMin: 0.85, sMax: 1.42, hMin: 2.7, hMax: H(80), moistMin: -0.55, moistMax: 9,
        patchScale: 0.021, patchThresh: 0.12, patchOff: 21.3, riverMin: 7, volcMin: D(380), maxSlope: 0.85 });
      addGroundSet({ kind: "poppy", count: 420, r: 64, h: 0.66,
        wind: 0.05, sMin: 0.85, sMax: 1.42, hMin: 2.7, hMax: H(64), moistMin: -0.75, moistMax: 0.45,
        patchScale: 0.02, patchThresh: 0.18, patchOff: 31.9, riverMin: 7, volcMin: D(380), maxSlope: 0.85 });
      addGroundSet({ kind: "cornflower", count: 460, r: 64, h: 0.62,
        wind: 0.05, sMin: 0.85, sMax: 1.42, hMin: 2.7, hMax: H(76), moistMin: -0.5, moistMax: 0.6,
        patchScale: 0.02, patchThresh: 0.16, patchOff: 41.2, riverMin: 7, volcMin: D(380), maxSlope: 0.85 });
      addGroundSet({ kind: "buttercup", count: 620, r: 64, h: 0.55,
        wind: 0.05, sMin: 0.85, sMax: 1.42, hMin: 2.7, hMax: H(108), moistMin: -0.15, moistMax: 9,
        patchScale: 0.021, patchThresh: 0.05, patchOff: 51.6, riverMin: 5, volcMin: D(380), maxSlope: 0.85 });
      addGroundSet({ kind: "lavender", count: 300, r: 64, h: 0.72,
        wind: 0.06, sMin: 0.85, sMax: 1.42, hMin: 3, hMax: H(70), moistMin: -0.9, moistMax: 0.1,
        patchScale: 0.02, patchThresh: 0.22, patchOff: 61.4, riverMin: 8, volcMin: D(380), maxSlope: 0.85 });
      addGroundSet({ kind: "clover", count: 300, r: 42, h: 0.42,
        wind: 0.03, sMin: 0.8, sMax: 1.3, hMin: 2.6, hMax: H(78), moistMin: -0.2, moistMax: 9,
        patchScale: 0.022, patchThresh: -0.05, patchOff: 71.8, riverMin: 6, volcMin: D(380), maxSlope: 0.9 });
      addGroundSet({ kind: "fern", count: 420, r: 66, h: 0.85,
        wind: 0.07, sMin: 0.8, sMax: 1.35, hMin: 2.6, hMax: H(82), moistMin: 0.05, moistMax: 9,
        patchScale: 0.02, patchThresh: 0.0, patchOff: 81.5, riverMin: 3.5, volcMin: D(380), maxSlope: 1.0 });
      /* Forest floor. */
      addGroundSet({ kind: "fern", count: 620, r: 52, h: 0.85,
        wind: 0.05, sMin: 1.15, sMax: 2.0, hMin: 3, hMax: H(100), moistMin: -0.35, moistMax: 9,
        patchScale: 0.035, patchThresh: -0.15, patchOff: 87.7, riverMin: 3.5, volcMin: D(380), maxSlope: 1.0, forestMin: 0.3 });
      addGroundSet({ kind: "broadleaf", count: 1500, r: 46, h: 0.7,
        wind: 0.05, sMin: 0.9, sMax: 1.9, hMin: 3, hMax: H(92), moistMin: -0.45, moistMax: 9,
        patchScale: 0.041, patchThresh: -0.22, patchOff: 133.1, riverMin: 3.5, volcMin: D(380), maxSlope: 1.0, forestMin: 0.22 });
      addGroundSet({ kind: "sapling", count: 420, r: 56, h: 1.4,
        wind: 0.05, sMin: 0.6, sMax: 1.5, hMin: 3, hMax: H(100), moistMin: -0.6, moistMax: 9,
        patchScale: 0.05, patchThresh: -0.2, patchOff: 151.9, riverMin: 5, volcMin: D(380), maxSlope: 0.9, forestMin: 0.25 });
      /* Under water; s is limited so that nothing sticks out. */
      addGroundSet({ kind: "seagrass", count: 2600, r: 40, h: 1, wind: 0.16, sMin: 0.5, sMax: 1.1, water: [0.7, 9], sea: true,
        patchScale: 0.045, patchThresh: 0.0, patchOff: 171.3, maxSlope: 1.0 });
      addGroundSet({ kind: "kelp", count: 360, r: 46, h: 1, wind: 0.10, sMin: 1.6, sMax: 4.2, water: [2.2, 16], sea: true,
        patchScale: 0.03, patchThresh: 0.12, patchOff: 191.7, maxSlope: 1.6 });
      addGroundSet({ kind: "pondweed", count: 700, r: 38, h: 1, wind: 0.10, sMin: 0.5, sMax: 1.5, water: [0.5, 8], sea: false,
        patchScale: 0.05, patchThresh: -0.12, patchOff: 211.9, maxSlope: 1.0 });
      /* Mushrooms are the pickable forage varieties (dense forest only),
         not decoration - see forage.js. */
      addGroundSet({ kind: "twigs", count: 260, r: 54, h: 0.3,
        wind: 0, sMin: 1.3, sMax: 2.4, hMin: 3, hMax: H(108), moistMin: -9, moistMax: 9,
        patchScale: 0.03, patchThresh: -0.4, patchOff: 97.1, riverMin: 5, volcMin: D(380), maxSlope: 0.7, forestMin: 0.25 });
      addGroundSet({ kind: "dandelion", count: 420, r: 52, h: 0.3,
        wind: 0.03, sMin: 0.9, sMax: 1.4, hMin: 2.7, hMax: H(90), moistMin: -0.4, moistMax: 9,
        patchScale: 0.024, patchThresh: 0.02, patchOff: 233.7, riverMin: 6, volcMin: D(380), maxSlope: 0.8 });
      /* What grows on mud, morass and bog. */
      InselAdventure.SoftGround.PLANTS.forEach(addGroundSet);
    })();
    function refreshLocalGround(px, pz) {
      lastGroundX = px; lastGroundZ = pz;
      groundQueue = null;
      var clearings = buildingClearings(), cover = {};
      groundSets.forEach(function (set) { refreshGroundSet(set, px, pz, clearings, cover); });
    }
    var groundQueue = null, _softAt = {};
    /** The same spread over some frames, kind by kind: plants keep their places, so nobody sees it. */
    function followLocalGround(px, pz) {
      var away = Math.hypot(px - lastGroundX, pz - lastGroundZ);
      if (away > 40) { refreshLocalGround(px, pz); return; }
      if (!groundQueue && away > 7) {
        lastGroundX = px; lastGroundZ = pz;
        groundQueue = { sets: groundSets.slice(), x: px, z: pz, clearings: buildingClearings(), cover: {} };
      }
      if (!groundQueue) return;
      var q = groundQueue, until = performance.now() + 1.2;
      while (q.sets.length && performance.now() < until) refreshGroundSet(q.sets.shift(), q.x, q.z, q.clearings, q.cover);
      if (!q.sets.length) groundQueue = null;
    }
    function refreshGroundSet(set, px, pz, clearings, cover) {
      var cfg = set.cfg, period = cfg.r * 2;
      set.quarters.forEach(function (quarter) { quarter.inst.count = 0; quarter.box.makeEmpty(); });
      for (var i = 0; i < set.items.length; i++) {
        var t = set.items[i];
        var wx = t.ox + Math.round((px - t.ox) / period) * period;
        var wz = t.oz + Math.round((pz - t.oz) / period) * period;
        var dist = Math.hypot(wx - px, wz - pz);
        var s = 0, gy = 0;
        if (dist < cfg.r + 6) {
          var h = groundH(wx, wz), deep = waterDepthAt(wx, wz);
          if (cfg.water) {
            if (deep > cfg.water[0] && deep < cfg.water[1] && cfg.sea === (waterLevelAt(wx, wz) < 0.05) &&
                vnoise(wx * cfg.patchScale + cfg.patchOff, wz * cfg.patchScale + cfg.patchOff * 1.7) > cfg.patchThresh &&
                Math.abs(groundH(wx + 1.2, wz) - h) < cfg.maxSlope) {
              s = Math.min(t.s, deep * 0.8) * clamp((1 - dist / (cfg.r + 6)) * 3.2, 0.0001, 1);
              gy = h - 0.03;
              _tmpColor.fromArray(t.tint);
            }
          } else if (cfg.soft) {
            /* The first of the set stand wherever a little of the ground is theirs. */
            var share = 0;
            if (game.shore.softGround && deep < 0.12) {
              game.shore.softGround.at(wx, wz, _softAt);
              for (var id in cfg.soft) share += cfg.soft[id] * smooth(0.25, 0.7, _softAt[id]);
            }
            if ((i + 0.5) / set.items.length < share && Math.abs(groundH(wx + 1.2, wz) - h) < cfg.maxSlope && !(game.oldPaths && game.oldPaths.cover(wx, wz) > 0.2) &&
                !clearings.some(function (c) { return c.covers ? c.covers(wx, wz) : Math.hypot(c.x - wx, c.z - wz) < c.r; })) {
              s = t.s * clamp((1 - dist / (cfg.r + 6)) * 3.2, 0.0001, 1);
              gy = h - 0.03;
              _tmpColor.fromArray(t.tint);
            }
          } else if (deep < 0.02 && h > cfg.hMin && h < cfg.hMax) {
            var moist = moisture(wx, wz);
            var ri = riverInfo(wx, wz);
            var volc = Math.hypot(wx - VOLCANO.x, wz - VOLCANO.z);
            var patch = vnoise(wx * cfg.patchScale + cfg.patchOff,
              wz * cfg.patchScale + cfg.patchOff * 1.7);
            var slopeOK = !cfg.maxSlope ||
              Math.abs(groundH(wx + 1.2, wz) - h) < cfg.maxSlope;
            /* Only sparse dune grass patches on the beach. */
            var sandOK = h >= 2.7 || (cfg.sandPatch != null && patch > cfg.sandPatch);
            var inWreck = game.sights.wrecks.some(function (w) { return Math.hypot(w.x - wx, w.z - wz) < 5.4; });
            var blocked = inWreck || clearings.some(function (c) {
              return c.covers ? c.covers(wx, wz) : Math.hypot(c.x - wx, c.z - wz) < c.r;
            }) || game.sights.lava.plan.scorched(wx, wz);
            if (!blocked && game.shore.softGround) { game.shore.softGround.at(wx, wz, _softAt); blocked = Math.max(_softAt.mud, _softAt.mire, _softAt.bog, _softAt.gravel) > 0.45; }
            if (!blocked && cfg.forestMin) { sampleGround(wx, wz, cover); blocked = cover.forest < cfg.forestMin; }
            if (!blocked && moist > cfg.moistMin && moist < cfg.moistMax && patch > cfg.patchThresh &&
                volc > cfg.volcMin && slopeOK && sandOK &&
                !(ri && ri.dist < cfg.riverMin)) {
              s = t.s * clamp((1 - dist / (cfg.r + 6)) * 3.2, 0.0001, 1);
              if (h < 2.7) s *= 0.75;
              gy = h - 0.03;
              _tmpColor.fromArray(t.tint);
              if (cfg.tintByGround) {
                /* Lush green in moist hollows, straw-like in dry spots. */
                var dryness = clamp(0.5 - moist * 0.75, 0, 1);
                if (h < 2.7) dryness = Math.max(dryness, 0.85);
                if (h > 70) dryness = clamp(dryness + (h - 70) * 0.012, 0, 1);
                _tmpColor.setRGB(
                  lerp(0.80, 1.28, dryness),
                  lerp(1.02, 1.14, dryness),
                  lerp(0.76, 0.60, dryness));
              }
            }
          }
        }
        if (!s) continue;
        _dummy.position.set(wx, gy, wz);
        _dummy.rotation.set(0, t.rot, 0);
        _dummy.scale.set(s, s, s);
        _dummy.updateMatrix();
        var quarter = set.quarters[(wx < px ? 0 : 1) + (wz < pz ? 0 : 2)];
        quarter.box.expandByPoint(_dummy.position);
        quarter.inst.setMatrixAt(quarter.inst.count, _dummy.matrix);
        quarter.inst.setColorAt(quarter.inst.count++, _tmpColor);
      }
      /* Only plants that really grow here are drawn. */
      set.quarters.forEach(function (quarter) {
        var inst = quarter.inst;
        inst.visible = inst.count > 0;
        if (!inst.visible) return;
        quarter.box.getBoundingSphere(inst.boundingSphere);
        inst.boundingSphere.radius += 5;   // height of the largest plants, sway
        /* Only what is used goes to the graphics card. */
        [inst.instanceMatrix, inst.instanceColor].forEach(function (values) {
          values.clearUpdateRanges();
          values.addUpdateRange(0, inst.count * values.itemSize);
          values.needsUpdate = true;
        });
      });
    }

    /** Colour and cover (meadow, grit, forest) of the ground between the vertices. */
    function groundSkin(x, z) {
      var gx = clamp((x + TERRAIN_SIZE / 2) / TERRAIN_STEP, 0, TERRAIN_SEG - 0.001), gz = clamp((z + TERRAIN_SIZE / 2) / TERRAIN_STEP, 0, TERRAIN_SEG - 0.001);
      var ix = Math.floor(gx), iz = Math.floor(gz), row = TERRAIN_SEG + 1, a = (iz * row + ix) * 3, b = a + row * 3, out = [];
      [game.groundColors, game.groundAttrs].forEach(function (values) {
        for (var k = 0; k < 3; k++) out.push(lerp(lerp(values[a + k], values[a + 3 + k], gx - ix), lerp(values[b + k], values[b + 3 + k], gx - ix), gz - iz));
      });
      return out;
    }
    /** The ground with the banks of the old paths. */
    function bankedGroundH(x, z) { return game.oldPaths.groundAt(x, z); }
    /* ================= Grass blades ================= */
    /** Ground colour and cover between the terrain vertices. */
    function sampleGround(x, z, out) {
      var fx = clamp((x + TERRAIN_SIZE / 2) / TERRAIN_STEP, 0, TERRAIN_SEG - 0.001);
      var fz = clamp((z + TERRAIN_SIZE / 2) / TERRAIN_STEP, 0, TERRAIN_SEG - 0.001);
      var ix = Math.floor(fx), iz = Math.floor(fz), row = TERRAIN_SEG + 1, a = (iz * row + ix) * 3, b = a + row * 3;
      fx -= ix; fz -= iz;
      function at(values, k) {
        return lerp(lerp(values[a + k], values[a + 3 + k], fx), lerp(values[b + k], values[b + 3 + k], fx), fz);
      }
      out.r = at(game.groundColors, 0); out.g = at(game.groundColors, 1); out.b = at(game.groundColors, 2);
      out.meadow = at(game.groundAttrs, 0); out.forest = at(game.groundAttrs, 2);
      /* Knee-high in some patches, short in others. */
      out.tall = smooth(-0.35, 0.6, vnoise(x * 0.045 + 3.1, z * 0.045 + 8.7));
      /* Marram grass in small clumps on the upper beach. */
      out.dune = 0;
      if (waterDepthAt(x, z) > 0.02 || game.sights && game.sights.lava.plan.bare(x, z) || game.resources.nodeCells && game.resources.nodeCovers(x, z) || game.places && game.places.bare(x, z) || rockNear(x, z, -0.6) || game.cliffs.crags && game.cliffs.crags.covers(x, z, groundH(x, z), 0.15) || game.riverside.bridgeNear(x, z, 0.1)) { out.meadow = 0; return; }
      if (at(game.groundAttrs, 1) > 0.3 && out.meadow < 0.6) {
        var h = groundH(x, z), ri = h > 3 ? riverInfo(x, z) : null;
        /* Clumps between the stones, thicker away from the middle of a trail. */
        if (ri) {
          out.dune = ri.dist < 5 || waterDepthAt(x, z) > 0 ? 0
            : smooth(0.35, 0.6, vnoise(x * 0.24 + 20, z * 0.24) + smooth(6, 22, ri.dist) * 0.7) * 0.8;
        } else if (h > 1.3 && h < 3) out.dune = smooth(0.42, 0.62, vnoise(x * 0.30 + 40, z * 0.30)) * smooth(-0.1, 0.4, vnoise(x * 0.03, z * 0.03 + 60));
      }
    }
    /* ================= Fields of tall grass ================= */
    /**
     * How much tall grass belongs to a spot, 0..1: wide patches in open, gentle
     * country below the mountains, most of them near rivers and lakes.
     */
    function tallGrassAt(x, z, cover) {
      var patch = vnoise(x * 0.0085 + 91.3, z * 0.0085 + 17.9) + 0.22 * vnoise(x * 0.05 + 5.7, z * 0.05 + 33.1);
      if (patch < -0.2) return 0;
      var h = groundH(x, z);
      if (h < 2.6 || h > H(80)) return 0;
      var ri = riverInfo(x, z), wet = ri && !ri.dry ? smooth(110, 30, ri.dist) : 0;
      LAKES.forEach(function (lk) { wet = Math.max(wet, smooth(80, 10, Math.hypot(x - lk.x, z - lk.z) - lk.r)); });
      var amount = smooth(0.22, 0.36, patch + wet * 0.4);
      if (amount <= 0) return 0;
      amount *= smooth(30, 60, Math.hypot(x - SPAWN.x, z - SPAWN.z)) * smooth(3, 8, trailDist(x, z)) * smooth(0.55, 0.3, groundSlope(x, z));
      if (amount <= 0 || siteTaken(x, z, 3) || Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r * 1.1) return 0;
      sampleGround(x, z, cover || (cover = {}));
      return amount * smooth(0.3, 0.7, cover.meadow) * smooth(0.45, 0.12, cover.forest);
    }
    /** 0 lush green .. 1 straw. */
    function tallGrassDryness(x, z) {
      return clamp(0.55 - moisture(x, z) * 0.7 + 0.35 * vnoise(x * 0.02 + 8, z * 0.02 + 61), 0.05, 1);
    }
    var tallGrass = new InselAdventure.TallGrass(function (x, z) { return tallGrassAt(x, z); });
    function buildingClearings() {
      if (!game.huts) return [];   // first planting happens before any building exists
      var list = game.huts.map(function (h) {
        return { x: h.x, z: h.z, r: Math.max(h.w, h.d), covers: function (x, z) { return game.home.hutInside(h, x, z, 0.35); } };
      });
      [[game.campfires, 1.6], [game.mats, 1.6], [game.beds, 1.5], [game.wells, 1.7], [game.cabinets, 1.0], [game.holes, 1.35]].forEach(function (kind) {
        kind[0].forEach(function (b) { list.push({ x: b.x, z: b.z, r: kind[1] }); });
      });
      game.workshops.each(function (b, kind) { list.push({ x: b.x, z: b.z, r: kind.grass }); });
      game.fields.farm.cells.forEach(function (c) {
        var half = InselAdventure.Farm.CELL / 2 + 0.05;
        list.push({ x: c.x, z: c.z, r: half, covers: function (x, z) { return Math.abs(x - c.x) < half && Math.abs(z - c.z) < half; } });
      });
      if (game.parts) game.parts.footprints(function (x, z, covers) { list.push({ x: x, z: z, r: 2.4, covers: covers }); });
      /* What lies about at a place is not to vanish under ferns. */
      if (game.places) list = list.concat(game.places.glades);
      /* Nothing is left standing where a trench runs. */
      if (game.riverside.trenches.size) list.push({ x: 0, z: 0, r: 1e9, covers: function (x, z) { return game.riverside.trenches.depthAt(x, z) > 0.04; } });
      return list;
    }
    var grassBuildings = 0;
    function updateGrass() {
      /* One more building stands next to the player; other changes (loading,
         restarting) can be anywhere. */
      var now = everyBuilding().length + game.parts.version + game.fields.farm.changes;
      var built = now === grassBuildings + 1;
      if (built) { grass.refresh(game.S.px, game.S.pz, 12); tallGrassView.refresh(game.S.px, game.S.pz, 12); }
      else if (now !== grassBuildings) { grass.refresh(); tallGrassView.refresh(); }
      if (now !== grassBuildings) { lastGroundX = 1e9; game.forage.refresh(); }   // replant the flowers too
      grassBuildings = now;
      /* One of the two plants per frame, so walking never costs both. */
      grass.update(game.S.px, game.S.py, game.S.pz, built);
      if (built || !grass.queued) tallGrassView.update(game.S.px, game.S.py, game.S.pz, built);
      else tallGrassView.follow(game.S.px, game.S.py, game.S.pz);
      game.fields.farmView.update(game.S.px, game.S.pz, absHours());
    }
    /* No grass inside boats, buildings and camps. */
    function grassClearings(x, z, r) {
      return game.sights.wrecks.map(function (w) { return { x: w.x, z: w.z, r: 4.4 }; })
        .concat(buildingClearings()).filter(function (c) { return Math.hypot(c.x - x, c.z - z) < c.r + r; });
    }
    var grass = new InselAdventure.GroundCover.Grass(THREE, scene, {
      /* Little grows in the shade of tall grass. */
      sample: function (x, z, out) { sampleGround(x, z, out); if (out.meadow > 0) out.meadow *= (1 - 0.72 * tallGrassAt(x, z)) * (1 - 0.8 * game.oldPaths.cover(x, z)); },
      heightAt: bankedGroundH, wind: windTime, sway: reducedMotion ? 0.3 : 1,
      quality: atmosphere.quality, software: game.softwareRenderer, clearings: grassClearings
    });
    var tallGrassView = new InselAdventure.GroundCover.Grass(THREE, scene, {
      tallGrass: true, heightAt: bankedGroundH, wind: windTime, sway: reducedMotion ? 0.12 : 0.4,
      quality: atmosphere.quality, software: game.softwareRenderer, clearings: grassClearings,
      sample: function (x, z, out) {
        out.meadow = out.forest = out.dune = out.tall = 0;
        out.high = tallGrassAt(x, z);
        if (out.high) out.high *= 1 - game.oldPaths.cover(x, z);
        if (!out.high) return;
        out.grown = typeof game.S === "undefined" || !game.S ? 1 : tallGrass.grown(x, z, absHours());
        out.dry = tallGrassDryness(x, z);
      }
    });

    return {
      plantCanvas, finishPlantTex, get lastGroundX() { return lastGroundX; }, set lastGroundX(value) { lastGroundX = value; }, refreshLocalGround,
      followLocalGround, groundSkin, bankedGroundH, sampleGround, tallGrassAt, tallGrassDryness, tallGrass, updateGrass, grassClearings, grass,
      tallGrassView
    };
  }

  InselAdventure.Meadow = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.Meadow;
})(typeof window !== "undefined" ? window : globalThis);
