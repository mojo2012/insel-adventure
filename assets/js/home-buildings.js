/**
 * Insel Adventure - campfire, hut, mat, bed, well, fish trap, cabinet and chest
 * in the world: putting up their models (assets/models) and what one does with
 * them. Workshops are in workshops.js.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

  function create(THREE, game) {
    var {
      clamp, mulberry, reducedMotion, waterLevelAt, waterDepthAt, groundH, groundNormal, groundBaseY, shoreDistance, scene, atmosphere,
      photoScans, models, addCollider, collisionGrid, bankedGroundH, wrecks, seaLife, raisedFloorAt, stoneFloorAt,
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
    /** Ash, stones and logs of a campfire, without the fire; every one is turned another way. */
    function campfireModel(x, z) {
      var made = models.make("campfire", 0), group = new THREE.Group();
      made.group.rotation.y = mulberry(Math.round(x * 10) * 7919 + Math.round(z * 10))() * Math.PI * 2;
      group.add(made.group);
      group.position.set(x, groundH(x, z) - 0.03, z);
      group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), groundNormal(x, z).clone());
      return { x: x, z: z, group: group, embers: made.part("embers") };
    }
    /** Coals and bed of embers, the same for all fires. @type {any} */
    var emberShapes = null;
    function buildCampfire(x, z) {
      var made = campfireModel(x, z), g = made.group;
      /* The fire itself: layered shader flames, ember bed, charred log
         ends, sparks and smoke (campfire-model.js). The seed comes from
         the spot, so a restored fire burns like the one that was saved,
         and two campfires never flicker in step. */
      var fireSeed = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
      var fire = InselAdventure.CampfireModel.create(THREE, {
        shapes: emberShapes = emberShapes || models.shapes("parts/embers"),
        quality: atmosphere.quality, software: game.softwareRenderer,
        seed: fireSeed, softTexture: softSprite,
        reducedMotion: reducedMotion, embers: made.embers
      });
      g.add(fire.group);
      var light = new THREE.PointLight(0xff8c3a, 0, 26, 1.6);
      light.position.y = 1.6; g.add(light);
      made.fire = fire; made.light = light;
      return raise(made, game.campfires, 1.25);
    }

    /* Hut and house stand only in old saves. What one bumps into and stands on goes by these numbers. */
    var HUTS = {
      hut: { w: 8.6, d: 7.4, wallH: 3.6, doorW: 2.0, doorH: 2.95, roofRise: 2.2 },
      house: { w: 11.6, d: 9.8, wallH: 4.4, doorW: 2.4, doorH: 3.5, roofRise: 2.9 }
    };
    var FLOOR = 0.24;   // top of the floor in the file
    function hutModel(x, z, rotY, kind) {
      kind = kind === "house" ? "house" : "hut";
      var D = HUTS[kind], c = Math.cos(rotY), s = Math.sin(rotY), high = -Infinity, low = Infinity;
      for (var i = -2; i <= 2; i++) for (var k = -2; k <= 2; k++) {
        var lx = i * D.w / 4, lz = k * D.d / 4, ground = groundH(x + lx * c + lz * s, z - lx * s + lz * c);
        high = Math.max(high, ground);
        low = Math.min(low, ground);
      }
      /* A little above the highest ground; the foundation reaches down to the lowest. */
      var floorY = high + 0.12, made = models.make(kind, floorY - low), roof = {};
      made.group.position.set(x, floorY - FLOOR, z);
      made.group.rotation.y = rotY;
      /* The ramp leads from the door down to the ground 1.7 m in front of it. */
      var ramp = made.part("ramp"), drop = Math.max(0.12, floorY - groundH(x + s * (D.d / 2 + 1.7), z + c * (D.d / 2 + 1.7)));
      ramp.rotation.x = Math.atan2(drop, 1.7);
      ramp.scale.z = Math.hypot(drop, 1.7) / 1.7;
      /* The roof fades while one is inside, each by itself. */
      made.part("roof").traverse(function (o) {
        if (!o.isMesh) return;
        var id = o.material.uuid;
        if (!roof[id]) { roof[id] = o.material.clone(); roof[id].transparent = true; }
        o.material = roof[id];
        o.renderOrder = 1;
      });
      return Object.assign({ x: x, z: z, rot: rotY, floorY: floorY, group: made.group, kind: kind,
        roofMats: Object.keys(roof).map(function (id) { return roof[id]; }), roofFade: 1 }, D);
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
    /** A model from a file on its spot; margin: how much deeper than the lowest ground its foot goes on a slope. */
    function standing(name, x, z, rotY, floor, reach, margin) {
      var y = floor != null ? floor : groundH(x, z);
      var made = models.make(name, floor != null ? 0 : Math.max(0, y - groundBaseY(x, z, reach)) + margin);
      made.group.position.set(x, y, z);
      made.group.rotation.y = rotY;
      return made;
    }
    /** Sleeping mat of bound reeds; every stalk follows the ground. */
    function matModel(x, z, rotY, floor) {
      var made = standing("mat", x, z, rotY, floor, 0, 0), y = made.group.position.y, c = Math.cos(rotY), s = Math.sin(rotY);
      made.group.position.y += 0.015;
      if (floor == null) made.group.traverse(function (o) {
        if (!o.isMesh) return;
        var at = (o.geometry = o.geometry.clone()).attributes.position;
        for (var i = 0; i < at.count; i++) at.setY(i, at.getY(i) + groundH(x + at.getX(i) * c + at.getZ(i) * s, z - at.getX(i) * s + at.getZ(i) * c) - y);
        o.geometry.computeBoundingSphere();
      });
      return { x: x, z: z, y: floor, rot: rotY, group: made.group, kind: "mat" };
    }
    function buildMat(x, z, rotY, floor) { return raise(matModel(x, z, rotY, floor), game.mats, 0); }
    function bedModel(x, z, rotY, floor) {
      var made = standing("bed", x, z, rotY, floor, 1.5, 0.7);
      return { x: x, z: z, rot: rotY, group: made.group, body: made.collider, kind: "bed", y: floor };
    }
    function buildBed(x, z, rotY, floor) {
      var bed = raise(bedModel(x, z, rotY, floor), game.beds, 0), half = bed.body.hz - bed.body.hx, dx = Math.sin(rotY) * half, dz = Math.cos(rotY) * half;
      bed.collider = collisionGrid.addCapsule(x - dx, z - dz, x + dx, z + dz, bed.body.hx, { built: true, floor: floor });
      return bed;
    }
    function wellModel(x, z, rotY) {
      var made = standing("well", x, z, rotY, null, 1.7, 0);
      return { x: x, z: z, rot: rotY, group: made.group, body: made.collider, kind: "well" };
    }
    function buildWell(x, z, rotY) {
      var well = wellModel(x, z, rotY);
      return raise(well, game.wells, well.body.radius);
    }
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
    var STAKE = 1.85;   // its length in the file; the rope is 1 m
    function buildFishTrap(state) {
      var gy = groundH(state.x, state.z);
      var wl = waterLevelAt(state.x, state.z);
      var made = models.make("fishTrap", 0), g = made.group, surfaceY = Math.max(0.9, wl - gy);
      g.position.set(state.x, gy, state.z);
      g.rotation.y = state.rot || 0;
      /* Caught fish inside, shown by count. */
      var catchFish = [];
      for (var i = 1; i <= InselAdventure.FishTrapRules.MAX_CATCH; i++) catchFish.push(made.part("catch" + i));
      /* Stake and rope reach up to the buoy, the visible marker. */
      made.part("stake").scale.y = (surfaceY + 0.85) / STAKE;
      made.part("rope").scale.y = surfaceY;
      if (photoScans) photoScans.surfaces.dress(THREE, g);
      scene.add(g);
      var trap = Object.assign({}, state, {
        group: g, kind: "fishTrap", buoy: made.part("buoy"), catchFish: catchFish,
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
          ? seaLife.visibleFishNear(x, z, InselAdventure.GameData.fishing.seen).score : 0 };
      spot.valid = InselAdventure.FishTrapRules.canPlace(depth) &&
        !game.fishTraps.some(function (trap) {
          return Math.hypot(trap.x - x, trap.z - z) < 4;
        });
      return spot;
    }
    function placeFishTrap() {
      if (S.mode !== "playing" || S.sleeping) return;
      if ((S.inv.fishTrap || 0) < 1) {
        toast(phrase("homeBuildings.haveNoFishTrap"));
        game.sfx.denied();
        return;
      }
      var spot = fishTrapSpot();
      if (!spot.valid) {
        toast(InselAdventure.FishTrapRules.canPlace(spot.depth)
          ? phrase("homeBuildings.alreadyTrapSetOne")
          : phrase("homeBuildings.fishTrapBelongsShallows"));
        game.sfx.denied();
        return;
      }
      S.inv.fishTrap -= 1;
      var trap = buildFishTrap(InselAdventure.FishTrapRules.lay(spot, absHours()));
      recordDiscovery("milestone", "fishTrap", phrase("logbook.milestones.fishTrap"));
      game.sfx.splash();
      toast(spot.quality > 1.2
        ? phrase("homeBuildings.fishTrapSetCan")
        : spot.habitat === "sea"
          ? phrase("homeBuildings.fishTrapSetSea")
          : phrase("homeBuildings.fishTrapSetCatches"));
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
          ? phrase("homeBuildings.trapWornOutWont")
          : phrase("homeBuildings.trapStillEmptyGive"));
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
      toast(InselAdventure.sentences(phrase("homeBuildings.trapEmptiedList", { list: [out.fish ? phrase("homeBuildings.fishFish", { fish: out.fish }) : "",
         out.crab ? phrase("homeBuildings.crabCrab", { crab: out.crab }) : ""]
          .filter(Boolean).join(", ") }), InselAdventure.FishTrapRules.isBroken(trap) ? phrase("homeBuildings.wickerworkWornOutNow") : trap.durability <= 2 ? phrase("homeBuildings.wickerworkWearingThinTimes", { durability: trap.durability }) : phrase("homeBuildings.goesRightFishing")));
      refreshHUD();
      game.saving.saveGame("action");
    }
    function repairFishTrap(trap) {
      if (trap.durability >= InselAdventure.FishTrapRules.MAX_DURABILITY) {
        toast(phrase("homeBuildings.trapStillGoodShape"));
        return;
      }
      if (!canAfford(InselAdventure.FishTrapRules.REPAIR_COST)) {
        toast(phrase("homeBuildings.repairNeed2Reeds"));
        game.sfx.denied();
        return;
      }
      payCost(InselAdventure.FishTrapRules.REPAIR_COST);
      InselAdventure.FishTrapRules.repair(trap);
      game.sfx.build();
      toast(phrase("homeBuildings.trapRepairedWickerworkHolds"));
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
        toast(InselAdventure.sentences(phrase("homeBuildings.wornOutTrapTaken"), out.fish + out.crab && phrase("homeBuildings.wasCatchInsideToo")));
      } else {
        S.inv.fishTrap = (S.inv.fishTrap || 0) + 1;
        toast(InselAdventure.sentences(phrase("homeBuildings.fishTrapPackedUp"), out.fish + out.crab && phrase("homeBuildings.tookCatchAlongToo")));
      }
      refreshHUD();
      game.saving.saveGame("action");
    }

    /** Furniture that holds things. In the open a round collider, on a floor a box on its own storey only. */
    function putStorage(made, floor) {
      var body = made.body, scale = made.group.scale;
      raise(made, game.cabinets, floor != null ? 0 : body.radius);
      if (floor != null) made.box = places.boxes.add({ x: made.x, z: made.z, hx: body.hx * scale.x, hz: body.hz * scale.z, rot: made.rot, y0: floor, y1: floor + body.height * scale.y });
      return made;
    }
    /**
     * Wooden wardrobe ("Schrank") with two hinged doors and shelves.
     * The front (+z) faces the player who built it, like the hut door.
     * Each cabinet owns its own CabinetStorage contents.
     */
    function cabinetModel(x, z, rotY, contents, floor) {
      var made = standing("cabinet", x, z, rotY, floor, 1.35, 0);
      /* Lower below a ceiling. */
      if (floor != null) made.group.scale.set(0.85, 0.70, 0.85);
      return { box: null, x: x, z: z, y: floor, rot: rotY, group: made.group, body: made.collider, kind: "cabinet",
        storage: new InselAdventure.CabinetStorage(contents), doors: [made.part("doorLeft"), made.part("doorRight")], doorOpen: 0 };
    }
    function buildCabinet(x, z, rotY, contents, floor) { return putStorage(cabinetModel(x, z, rotY, contents, floor), floor); }
    /** Wooden chest ("Kiste") with a lid that opens with the storage panel. Lives in the list of cabinets. */
    function chestModel(x, z, rotY, contents, floor) {
      var made = standing("chest", x, z, rotY, floor, 0.8, 0);
      return { box: null, x: x, z: z, y: floor, rot: rotY, group: made.group, body: made.collider, kind: "chest", lid: made.part("lid"), doorOpen: 0,
        storage: new InselAdventure.CabinetStorage(contents, InselAdventure.CabinetStorage.CHEST_SLOTS) };
    }
    function buildChest(x, z, rotY, contents, floor) { return putStorage(chestModel(x, z, rotY, contents, floor), floor); }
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
