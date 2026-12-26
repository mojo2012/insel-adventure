/**
 * Insel Adventure - what a save game holds: collecting it from the running game
 * and putting it back. Where it is kept is up to save-repository.js.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(game) {
    var {
      clamp, saveRepository, config, terrain, waterDepthAt, groundH, scene, waterLook, hammerRocks, updateHammerRock, writeEntry,
      updateChunkVisibility, forestStreamer, treeRegistry, isTreeFruit, reedBeds, boulders, updateBoulderVisual, refreshLocalGround, tallGrass,
      tallGrassView, refreshToolVisibility, seaLife, pondLife, forage, ITEMS, nodes, setNodeScale, vineRocks, rockArches, trenches, riverCourses,
      raisedFloorAt, places, SIGHTS, S, workshops, everyBuilding, parts, hunt, buildCampfire, buildHut, hutGroundAt, standingHeight, buildMat,
      buildBed, buildWell, buildFishTrap, refreshFishTrapVisual, buildCabinet, buildChest, saveStorage, storagesOf, BUILDINGS, TOOLS, TOOL_ORDER,
      refreshToolBelt, knownItems, syncDiscoveries, syncSwimTool, queuedCraft, refundCost, updateConstructionVisual, startLargeBuild,
      refreshCraftPanel, toast, MAP_RANGE, refreshAllCracks, projectileMesh, isNight, palmNuts, appleCrop, isPlantedAppleHole, plantedAppleTree,
      appleKeyOf, appleCapacity, showApples, showAllWildApples, serializeFallenApples, restoreFallenApples, TORCH_SECONDS, setTorch, absHours,
      barkCuts, deadwood, setTreeVisible, layFelledTree, windfallKind, refreshBarkPatch, showReeds, farm, regrowCheck, pitWaterAmount, buildHole,
      updatePlanted, clearStreamBeds, leadRivers, forgetRivers, showTrenches, cleanupOverlappingPits, resetGame
    } = game;
    var $ = function (id) { return document.getElementById(id); };

    /* ================= Autosave =================
       The save game lives in the browser's localStorage under the key
       "insel-adventure-save-v1" (see SaveGameRepository). It stores position,
       view direction, vitals, inventory, tools, day/time, island size,
       buildings, holes, felled trees, depleted nodes and landmarks. */
    var saveLoaded = false;
    var saveNoteAt = 0;
    var saveFailed = false;   // said once until saving works again
    function r1(v) { return Math.round(v * 10) / 10; }
    function r2(v) { return Math.round(v * 100) / 100; }
    function r3(v) { return Math.round(v * 1000) / 1000; }
    function flashSaveNote(text) {
      var el = $("saveNote");
      el.textContent = text;
      el.classList.add("show");
      clearTimeout(flashSaveNote._t);
      flashSaveNote._t = setTimeout(function () { el.classList.remove("show"); }, 1800);
    }
    /** { axe: true, shovel: false, ... } for every tool there is. */
    function ownedTools(tools) {
      var owned = {};
      TOOL_ORDER.forEach(function (type) { owned[type] = !!tools[type]; });
      return owned;
    }
    function saveGame(reason) {
      if (!S || S.mode === "menu" || game.leavingPage) return false;
      /* A guest never writes the host's world into their own save; their
         actions travel to the host as world deltas instead. "snapshot"
         only serialises (for joining guests and deltas), never persists. */
      if (game.session && game.session.mp && game.session.mp.role === "guest" &&
          reason !== "snapshot") {
        if (reason === "action") game.session.mpQueueWorld();
        return false;
      }
      var depleted = [];
      for (var i = 0; i < nodes.length; i++) {
        /* Apple trees remember their apples in the crop state below. */
        if (!nodes[i].available && nodes[i].type !== "apple") {
          depleted.push([i, Math.ceil(nodes[i].timer)]);
        }
      }
      var data = {
        v: saveRepository.version,
        savedAt: Date.now(),
        islandSize: config.islandSize,
        px: r2(S.px), py: r2(S.py), pz: r2(S.pz), torch: Math.round(S.torch || 0),
        face: r3(S.face), yaw: r3(S.yaw), pitch: r3(game.ownEyes.on ? game.ownEyes.pitch : S.pitch),
        eyes: game.ownEyes.wanted ? 1 : 0,
        health: r1(S.health), hunger: r1(S.hunger),
        thirst: r1(S.thirst), stamina: r1(S.stamina),
        vessel: { owned: !!S.vessel.owned, water: S.vessel.water },
        starterKit: true,
        expansionKit: true,
        bandsawKit: true,
        farmingKit: true,
        netKit: true,
        panKit: true,
        knownItems: knownItems(),
        mineSpots: game.mineSpots.map(function (spot) {
          return { x: r2(spot.x), y: r2(spot.y), z: r2(spot.z),
            nx: r2(spot.nx || 0), nz: r2(spot.nz || 0),
            hits: spot.hits, lastHour: r1(spot.lastHour), seed: r3(spot.seed || 0.5) };
        }),
        pruneCuts: game.pruneCuts,
        thrownSpear: game.thrownSpear && game.thrownSpear.stuck
          ? { x: r2(game.thrownSpear.x), y: r2(game.thrownSpear.y), z: r2(game.thrownSpear.z) } : null,
        hour: r3(S.hour), day: S.day, playTime: Math.round(S.playTime),
        cam: r1(game.camDist),
        inv: InselAdventure.SeaLifeRules.migrateInventory(S.inv).inv,
        totals: { food: S.totals.food, wood: S.totals.wood, stone: S.totals.stone, eaten: S.totals.eaten, sea: S.totals.sea || 0, forage: S.totals.forage || 0 },
        seaCollected: seaLife.serializeCollected(),
        frogs: pondLife.pond.serialize(),
        forageCollected: forage.serializeCollected(),
        palmNuts: palmNuts.serialize(),
        appleCrop: appleCrop.serialize(),
        fallenApples: serializeFallenApples(),
        reeds: reedBeds.serialize(),
        tallGrass: tallGrass.serialize(),
        farm: farm.serialize(),
        trenches: trenches.serialize(),
        hunted: hunt.serialize(),
        announced: { food: !!S.announced.food, dusk: !!S.announced.dusk, won: !!S.announced.won },
        tools: Object.assign(ownedTools(S.tools), { equipped: S.tools.equipped, stowed: S.tools.stowed || null }),
        logbook: { notes: S.notes || "", discoveries: S.discoveries || [] },
        waypoint: S.waypoint ? { x: r1(S.waypoint.x), z: r1(S.waypoint.z) } : null,
        fires: game.campfires.map(function (f) { return [r1(f.x), r1(f.z)]; }),
        huts: game.huts.map(function (h) { return [r1(h.x), r1(h.z), r3(h.rot), h.kind]; }),
        mats: game.mats.map(function (m) { return [r2(m.x), r2(m.z), r3(m.rot)].concat(m.y != null ? r2(m.y) : []); }),
        beds: game.beds.map(function (b) { return [r2(b.x), r2(b.z), r3(b.rot)].concat(b.y != null ? r2(b.y) : []); }),
        wells: game.wells.map(function (w) { return [r1(w.x), r1(w.z), r3(w.rot)]; }),
        fishTraps: game.fishTraps.map(function (trap) {
          InselAdventure.FishTrapRules.advance(trap, absHours());
          var entry = InselAdventure.FishTrapRules.serializeTrap(trap);
          entry[0] = r2(entry[0]); entry[1] = r2(entry[1]); entry[2] = r3(entry[2]);
          return entry;
        }),
        cabinets: storagesOf("cabinet").map(saveStorage),
        chests: storagesOf("chest").map(saveStorage),
        treeGear: game.climbing.gearBook.serialize(),
        bases: parts.serialize(),
        boulders: boulders.filter(function (b) { return b.hitsLeft < b.maxHits; })
          .map(function (b) { return [b.id, b.hitsLeft]; }),
        rocks: hammerRocks.filter(function (r) { return r.hitsLeft < r.maxHits; })
          .map(function (r) { return [r.id, r.hitsLeft]; }),
        craftQueue: game.craftQueue.map(function (job) {
          var entry = [job.kind, job.type, r2(job.progress)];
          /* A firing remembers which fuel was reserved for it. */
          if (job.cost && (job.cost.coal || job.cost.charcoal)) {
            entry.push(job.cost.coal ? "coal" : "charcoal");
          } else if (job.type === "brick" || InselAdventure.SmokeRules.isSmoked(job.type) || job.type === "salt") entry.push("wood");
          return entry;
        }),
        activeBuild: game.activeBuild
          ? [game.activeBuild.key, r1(game.activeBuild.x), r1(game.activeBuild.z),
             r3(game.activeBuild.rot), r2(game.activeBuild.progress)].concat(game.activeBuild.y != null ? r2(game.activeBuild.y) : [])
          : null,
        holes: game.holes.map(function (h) {
          pitWaterAmount(h);
          var entry = InselAdventure.PitRules.serializeHole(h);
          entry[0] = r1(entry[0]); entry[1] = r1(entry[1]);
          if (entry[2] != null) entry[2] = r1(entry[2]);
          entry[3] = r1(entry[3]);
          if (entry[6] != null) entry[6] = r2(entry[6]);
          if (entry[9] != null) entry[9] = r2(entry[9]);
          entry[7] = r1(entry[7]);
          return entry;
        }),
        felled: treeRegistry.filter(function (t) { return t.felled; })
          .map(function (t) { return [t.id, r1(t.felledAt), t.fallDir == null ? null : r2(t.fallDir),
            t.windfall || 0, t.logLeft == null ? null : t.logLeft]; }),
        deadwoodCut: Object.assign({}, game.deadwoodCut),
        forestFelled: forestStreamer.serializeFelled(),
        bark: Object.keys(barkCuts).map(function (key) {
          var state = barkCuts[key];
          return [key, state.cuts.map(r1), r1(state.x), r1(state.z),
            r2(state.r), r2(state.angle)];
        }),
        relics: places.log.serialize(),
        landmarks: SIGHTS.map(function (lm) { return lm.found ? 1 : 0; }),
        nodes: depleted
      };
      Object.assign(data, workshops.serialize());
      if (reason === "snapshot") return data;
      if (!saveRepository.save(data)) {
        if (!saveFailed) toast("Dein Browser kann den Spielstand gerade nicht speichern – der Speicher ist voll oder gesperrt.");
        saveFailed = true;
        return false;
      }
      saveFailed = false;
      game.existingSave = data;
      if (game.session && game.session.mp && game.session.mp.role === "host" &&
          reason === "action") game.session.mpQueueWorld();
      var now = Date.now();
      if (reason === "action" || now - saveNoteAt > 30000) {
        saveNoteAt = now;
        flashSaveNote("✓ Gespeichert");
      }
      return true;
    }
    function clearSave() {
      saveRepository.clear();
      game.existingSave = null;
      saveLoaded = false;
    }
    function saveNum(v, fallback, min, max) {
      v = Number(v);
      return isFinite(v) ? clamp(v, min, max) : fallback;
    }
    function savedFloor(y) { return typeof y === "number" && isFinite(y) ? y : undefined; }
    /** Modular bases and dug trenches: they shape the ground the rest stands on. */
    function restoreBasesAndRivers(d, sameWorld) {
      parts.restore(d.bases);
      /* One rebuild for the whole base, not one for each foundation. */
      parts.footprints(function (x, z) { forestStreamer.exclusions.push({ x: x, z: z, r: 2.9 }); });
      if (parts.bases.length) forestStreamer.rebuildLoaded();
      forgetRivers();
      game.trenchView.reset();
      if (sameWorld) {
        var dug = trenches.restore(d.trenches);
        if (dug.size) {
          leadRivers(dug);
          riverCourses.settle().forEach(function (key) { dug.add(key); });
          game.riverView.refresh();
          waterLook.cover(terrain.riverSurface.rivers);
          trenches.rivers.clear(); trenches.survey();
          showTrenches(dug, true);
          clearStreamBeds();
        }
        trenches.settle();
        game.trenchView.refresh([]);
      }
    }
    /** Where the player stands, what they carry and know. */
    function restorePlayer(d, sameWorld) {
      var safe = terrain.findSafePosition(d.px, d.pz);
      S.px = safe.x; S.pz = safe.z;
      S.py = groundH(S.px, S.pz); S.vy = 0; S.grounded = true;
      game.climbing.climb = game.climbing.fallFrom = S.skid = null;
      /* Saved inside a cave, on a deck or on top of a rock: stay there. */
      if (sameWorld && isFinite(d.py) && (places.floorAt(d.px, d.pz, d.py + 0.2) !== null || raisedFloorAt(d.px, d.pz, d.py + 0.2) !== null)) {
        S.px = d.px; S.pz = d.pz;
        S.py = standingHeight(d.px, d.pz, d.py + 0.2);
      }
      places.log.restore(d.relics);
      places.refresh();
      setTorch(saveNum(d.torch, 0, 0, TORCH_SECONDS) > 0);
      if (S.torch) S.torch = saveNum(d.torch, 0, 0, TORCH_SECONDS);
      S.face = saveNum(d.face, Math.PI, -20, 20);
      S.yaw = saveNum(d.yaw, 0, -20, 20);
      S.pitch = saveNum(d.pitch, 0.34, -0.55, 1.15);
      game.ownEyes.want(d.eyes === 1);
      S.health = saveNum(d.health, 100, 5, 100);
      S.hunger = saveNum(d.hunger, 85, 0, 100);
      S.thirst = saveNum(d.thirst, 85, 0, 100);
      S.stamina = saveNum(d.stamina, 100, 0, 100);
      S.resting = false; S.restingOn = null;
      if (game.input && game.input.stance) game.input.stance.reset();
      if (d.vessel && typeof d.vessel === "object") {
        S.vessel.owned = !!d.vessel.owned;
        S.vessel.water = S.vessel.owned
          ? Math.floor(saveNum(d.vessel.water, 0, 0, 3)) : 0;
      }
      S.hour = saveNum(d.hour, 7.5, 0, 23.999);
      S.day = Math.max(1, Math.floor(saveNum(d.day, 1, 1, 9999)));
      S.playTime = saveNum(d.playTime, 0, 0, 1e7);
      game.camDist = InselAdventure.CameraDistance.restored(d.cam);
      /* Older saves have no sea items yet: migrateInventory fills the
         missing fields with zero and keeps every existing count. */
      var migrated = InselAdventure.SeaLifeRules.migrateInventory(d.inv, d.totals);
      S.inv = migrated.inv;
      S.totals = migrated.totals;
      if (d.announced) {
        S.announced.food = !!d.announced.food;
        S.announced.dusk = !!d.announced.dusk;
        S.announced.won = !!d.announced.won;
      }
      S.wasNight = isNight();
      if (d.tools && typeof d.tools === "object") {
        Object.assign(S.tools, ownedTools(d.tools));
        S.tools.equipped = d.tools.equipped;
        S.tools.stowed = TOOLS[d.tools.stowed] ? d.tools.stowed : null;
      }
      // Test starting kit migration, exactly once: older saves (no
      // starterKit flag) get every missing tool, the vessel and a
      // top-up to five of every stackable item. The flag is written
      // with the next autosave, so reloading never repeats it and
      // larger counts are never reduced.
      InselAdventure.StarterKit.migrate(S, !!d.starterKit);
      /* Expansion kit, exactly once: new tools on the belt and
         branches/grass/arrows topped up; rare finds stay hidden. */
      InselAdventure.StarterKit.migrateExpansion(S, !!d.expansionKit);
      InselAdventure.StarterKit.migrateTool(S, "bandsaw", !!d.bandsawKit);
      /* Farming kit, exactly once: hoe and scythe on the belt and
         grain topped up for saves from before the fields. */
      InselAdventure.StarterKit.migrateFarming(S, !!d.farmingKit);
      InselAdventure.StarterKit.migrateTool(S, "net", !!d.netKit);
      InselAdventure.StarterKit.migratePan(S, !!d.panKit);
      if (S.tools.equipped !== "hand" && !S.tools[S.tools.equipped]) {
        /* The equipped tool may lie in a cabinet: fall back to the
           first tool still on the belt, or the bare hand. */
        S.tools.equipped = TOOL_ORDER.filter(function (type) { return S.tools[type]; })[0] || "hand";
      }
      if (S.tools.stowed && !S.tools[S.tools.stowed]) S.tools.stowed = null;
      /* Loaded in deep water (old save with a tool in hand, or a save made
         while swimming): the hand is empty there. Loaded ashore with a
         stowed tool: it goes straight back into the hand. */
      S.swimming = waterDepthAt(S.px, S.pz) > game.SWIM_ENTER_DEPTH &&
        !(places.floorAt(S.px, S.pz, S.py + 0.2) !== null ||
          raisedFloorAt(S.px, S.pz, S.py + 0.2) !== null);
      S.diving = false;
      syncSwimTool();
      /* Logbook migration: the old save only stored whether the side
         task list was visible - objective progress was always derived
         from the game state, so nothing is lost by dropping it. Notes
         and discoveries load from the logbook entry; discoveries an
         older save earned are backfilled without a day below. */
      S.notes = InselAdventure.LogbookRules.sanitizeNotes(d.logbook && d.logbook.notes);
      S.discoveries = InselAdventure.LogbookRules.normalizeDiscoveries(
        d.logbook && d.logbook.discoveries);
      S.logbookOpen = false;
      S.waypoint = InselAdventure.MapRules.normalizeWaypoint(d.waypoint, MAP_RANGE);
      S.inventoryOpen = false;
      refreshToolBelt();
      refreshToolVisibility();
    }
    /** Everything built, with its contents. */
    function restoreBuildings(d) {
      function restore(list, radius, build) {
        if (!Array.isArray(list)) return;
        list.slice(0, 200).forEach(function (item) {
          if (!Array.isArray(item) || !isFinite(item[0]) || !isFinite(item[1])) return;
          forestStreamer.addExclusion(item[0], item[1], radius);
          build(item);
        });
      }
      restore(d.fires, BUILDINGS.fire.clear, function (f) { buildCampfire(f[0], f[1]); });
      restore(d.huts, BUILDINGS.hut.clear, function (h) {
        buildHut(h[0], h[1], saveNum(h[2], 0, -20, 20), h[3] === "house" ? "house" : "hut");
      });
      restore(d.mats, BUILDINGS.mat.clear, function (m) { buildMat(m[0], m[1], saveNum(m[2], 0, -20, 20), savedFloor(m[3])); });
      restore(d.beds, BUILDINGS.bed.clear, function (b) { buildBed(b[0], b[1], saveNum(b[2], 0, -20, 20), savedFloor(b[3])); });
      restore(d.wells, BUILDINGS.well.clear, function (w) { buildWell(w[0], w[1], saveNum(w[2], 0, -20, 20)); });
      workshops.restore(d, function (kind, x, z, rot, heat) {
        forestStreamer.addExclusion(x, z, BUILDINGS[kind].clear);
        workshops.build(kind, x, z, rot, heat);
      });
      InselAdventure.FishTrapRules.normalizeTraps(d.fishTraps).forEach(function (state) {
        var trap = buildFishTrap(state);
        InselAdventure.FishTrapRules.advance(trap, absHours());
        refreshFishTrapVisual(trap);
      });
      restore(d.cabinets, BUILDINGS.cabinet.clear, function (c) {
        buildCabinet(c[0], c[1], saveNum(c[2], 0, -20, 20), c[3], savedFloor(c[4]));
      });
      restore(d.chests, BUILDINGS.chest.clear, function (c) {
        buildChest(c[0], c[1], saveNum(c[2], 0, -20, 20), c[3], savedFloor(c[4]));
      });
      /* Discovery visibility migrates from what is carried/stored. */
      S.knownItems = InselAdventure.ItemCatalog.normalizeKnown(d.knownItems, S.inv,
        game.cabinets.map(function (c) { return c.storage.contents; }));
    }
    /** Mined rock faces, cut branches and a spear left in the world. */
    function restoreMining(d, sameWorld) {
      game.mineSpots = InselAdventure.MiningRules.normalizeSpots(sameWorld ? d.mineSpots : []);
      refreshAllCracks();
      game.pruneCuts = InselAdventure.GrowthRules.normalizeCutMap(sameWorld ? d.pruneCuts : null, absHours(), InselAdventure.GrowthRules.PRUNE_REGROW_HOURS);
      if (game.thrownSpear) { scene.remove(game.thrownSpear.mesh); game.thrownSpear = null; }
      game.projectiles.forEach(function (pr) { scene.remove(pr.mesh); });
      game.projectiles = [];
      if (sameWorld && d.thrownSpear && isFinite(d.thrownSpear.x)) {
        game.thrownSpear = {
          kind: "spear", x: d.thrownSpear.x, y: d.thrownSpear.y,
          z: d.thrownSpear.z, vx: 0, vy: 0, vz: 1,
          mesh: projectileMesh("spear"), life: 0, stuck: true
        };
        game.thrownSpear.mesh.position.set(game.thrownSpear.x, game.thrownSpear.y, game.thrownSpear.z);
        game.projectiles.push(game.thrownSpear);
      }
    }
    /** Running craft jobs and the building site. */
    function restoreCrafting(d) {
      if (Array.isArray(d.craftQueue)) {
        game.craftQueue = [];
        var refundedTools = {};
        d.craftQueue.slice(0, 12).forEach(function (entry) {
          if (!Array.isArray(entry)) return;
          if (entry[0] === "tool" && TOOLS[entry[1]] && !S.tools[entry[1]] &&
              !queuedCraft("tool", entry[1])) {
            var t = TOOLS[entry[1]];
            game.craftQueue.push({
              kind: "tool", type: entry[1], duration: t.craftTime,
              progress: saveNum(entry[2], 0, 0, t.craftTime),
              cost: Object.assign({}, t.cost)
            });
          } else if (entry[0] === "tool" && TOOLS[entry[1]] &&
              S.tools[entry[1]] && !refundedTools[entry[1]]) {
            /* The starting-tool migration granted this tool, so the
               materials reserved for crafting it are refunded once. */
            refundedTools[entry[1]] = true;
            refundCost(TOOLS[entry[1]].cost);
          } else if (entry[0] === "item" && InselAdventure.Catalogs.recipes[entry[1]]) {
            var recipe = InselAdventure.Catalogs.recipes[entry[1]];
            var itemCost = Object.assign({}, recipe.cost);
            if (recipe.fuel) {
              var savedFuel = recipe.fuel.indexOf(entry[3]) >= 0
                ? entry[3] : recipe.fuel[0];
              itemCost[savedFuel] = (itemCost[savedFuel] || 0) + 1;
            }
            game.craftQueue.push({
              kind: "item", type: entry[1], duration: recipe.craftTime,
              progress: saveNum(entry[2], 0, 0, recipe.craftTime),
              cost: itemCost
            });
          } else if (entry[0] === "vessel" && S.vessel.owned &&
              !refundedTools.vessel) {
            refundedTools.vessel = true;
            refundCost({ coconut: 1 });
          } else if (entry[0] === "vessel" && !S.vessel.owned &&
              !queuedCraft("vessel", "vessel")) {
            game.craftQueue.push({
              kind: "vessel", type: "vessel",
              duration: InselAdventure.Catalogs.vesselCraftTime,
              progress: saveNum(entry[2], 0, 0, InselAdventure.Catalogs.vesselCraftTime),
              cost: { coconut: 1 }
            });
          }
        });
      }
      if (Array.isArray(d.activeBuild) && BUILDINGS[d.activeBuild[0]] &&
          isFinite(d.activeBuild[1]) && isFinite(d.activeBuild[2])) {
        var abKey = d.activeBuild[0];
        forestStreamer.addExclusion(d.activeBuild[1], d.activeBuild[2],
          BUILDINGS[abKey].clear);
        startLargeBuild(abKey,
          { x: d.activeBuild[1], z: d.activeBuild[2], y: savedFloor(d.activeBuild[5]) },
          saveNum(d.activeBuild[3], 0, -20, 20));
        game.activeBuild.progress = saveNum(d.activeBuild[4], 0, 0,
          BUILDINGS[abKey].buildTime);
        updateConstructionVisual();
      }
      refreshCraftPanel(true);
    }
    /** Smashed rocks and dug pits. */
    function restoreRocks(d, sameWorld) {
      if (sameWorld && Array.isArray(d.boulders)) {
        d.boulders.slice(0, 2000).forEach(function (entry) {
          if (!Array.isArray(entry)) return;
          var b = boulders[entry[0]];
          if (!b) return;
          b.hitsLeft = Math.floor(saveNum(entry[1], b.maxHits, 0, b.maxHits));
          updateBoulderVisual(b);
        });
      }
      if (sameWorld && Array.isArray(d.rocks)) {
        d.rocks.slice(0, 4000).forEach(function (entry) {
          if (!Array.isArray(entry)) return;
          var rock = hammerRocks[entry[0]];
          if (!rock) return;
          rock.hitsLeft = Math.floor(saveNum(entry[1], rock.maxHits, 0, rock.maxHits));
          updateHammerRock(rock);
        });
      }
      if (Array.isArray(d.holes)) {
        /* Old entries ([x, z, plantedAt, lastHarvest]) migrate to the
           pit-menu state; new ones also carry fruit, depth, seep water
           and the filled-in patch flag. See InselAdventure.PitRules.migrateHole. */
        d.holes.slice(0, 400).forEach(function (h) {
          var state = InselAdventure.PitRules.migrateHole(h);
          if (state) buildHole(state.x, state.z, state);
        });
      }
    }
    /** Felled trees, what is left of their logs, and cut bark. */
    function restoreTrees(d, sameWorld) {
      if (sameWorld && Array.isArray(d.felled)) {
        d.felled.slice(0, 4000).forEach(function (f) {
          if (!Array.isArray(f)) return;
          var tree = treeRegistry[f[0]];
          if (!tree || tree.felled || tree.removed) return;
          tree.felled = true;
          tree.felledAt = saveNum(f[1], absHours(), 0, 1e7);
          tree.hp = 0;
          tree.fallDir = typeof f[2] === "number" && isFinite(f[2]) ? f[2] : null;
          tree.windfall = windfallKind(f[3]);
          tree.logLeft = typeof f[4] === "number" && isFinite(f[4])
            ? Math.max(0, Math.floor(f[4])) : null;
          layFelledTree(tree, tree.fallDir, false);
          setTreeVisible(tree, false);
          nodes.forEach(function (n) {
            if (n.tree === tree) { n.available = false; n.timer = 72 * 50; }
          });
        });
      }
      if (sameWorld) forestStreamer.restoreFelled(d.forestFelled);
      if (sameWorld) game.climbing.gearBook.merge(d.treeGear);
      game.deadwoodCut = {};
      if (sameWorld && d.deadwoodCut && typeof d.deadwoodCut === "object") {
        Object.keys(d.deadwoodCut).slice(0, 4000).forEach(function (key) {
          var left = Math.floor(Number(d.deadwoodCut[key]));
          if (isFinite(left) && left >= 0) game.deadwoodCut[key] = left;
        });
      }
      deadwood.rebuild();
      if (Array.isArray(d.bark)) {
        d.bark.slice(0, 2000).forEach(function (entry) {
          if (!Array.isArray(entry) || typeof entry[0] !== "string" ||
              !Array.isArray(entry[1])) return;
          var cuts = entry[1].filter(function (at) {
            return isFinite(at) && absHours() - at < InselAdventure.BirchRules.REGROW_HOURS;
          }).slice(0, 3);
          if (!cuts.length || !isFinite(entry[2]) || !isFinite(entry[3])) return;
          barkCuts[entry[0]] = {
            cuts: cuts, x: entry[2], z: entry[3],
            r: saveNum(entry[4], 0.25, 0.05, 2),
            angle: saveNum(entry[5], 0, -20, 20)
          };
          refreshBarkPatch(entry[0]);
        });
      }
    }
    /** What was harvested and when it grows back. */
    function restoreHarvests(d, sameWorld) {
      palmNuts.restore(sameWorld ? d.palmNuts : null, absHours());
      appleCrop.restore(sameWorld ? d.appleCrop : null, absHours());
      restoreFallenApples(sameWorld ? d.fallenApples : null);
      /* Old saves harvested a planted apple tree wholesale: its apples
         come back one by one from when they would have regrown. */
      if (sameWorld && !d.appleCrop) {
        game.holes.forEach(function (hole) {
          if (!isPlantedAppleHole(hole) || !hole.lastHarvest) return;
          var since = absHours() - hole.lastHarvest;
          if (since < 0 || since >= 24) return;
          var target = plantedAppleTree(hole);
          appleCrop.takeAll(appleKeyOf(target), appleCapacity(target),
            hole.lastHarvest + 24 - InselAdventure.AppleCrop.REGROW_HOURS);
        });
      }
      showAllWildApples();
      pondLife.pond.restore(sameWorld ? d.frogs : null, absHours());
      showReeds(reedBeds.restore(sameWorld ? d.reeds : null, absHours()));
      tallGrass.restore(sameWorld ? d.tallGrass : null, absHours());
      farm.restore(sameWorld ? d.farm : null, absHours());
      hunt.restore(sameWorld ? d.hunted : null, absHours());
      tallGrassView.refresh();
      updatePlanted();
      regrowCheck();
      cleanupOverlappingPits();
    }
    /** Nothing natural stands in a building. */
    function makeRoom(d, sameWorld) {
      S.py = Math.max(S.py, hutGroundAt(S.px, S.pz, S.py));
      /* Saves from before the rocks existed may have buildings in their place. */
      vineRocks.giveWay(everyBuilding(), 1);
      rockArches.giveWay(everyBuilding(), 1);
      game.crags.giveWay(everyBuilding(), 1).forEach(function (c) {
        c.entry.gone = true;
        writeEntry(c.entry);
      });
      /* In a world that has changed since, no tree may stand in a building. */
      if (!sameWorld) treeRegistry.forEach(function (tree) {
        if (tree.removed || tree.felled || !game.huts.concat(game.beds, game.wells, game.cabinets, game.campfires, game.mats, workshops.all()).some(function (b) { return Math.hypot(b.x - tree.x, b.z - tree.z) < 4.5; })) return;
        tree.removed = true;
        setTreeVisible(tree, false);
        nodes.forEach(function (n) { if (n.tree === tree) { n.available = false; n.timer = 1e9; } });
      });
    }
    /** Places found and things picked up. */
    function restoreGathered(d, sameWorld) {
      if (Array.isArray(d.landmarks)) {
        SIGHTS.forEach(function (lm, i) { lm.found = !!d.landmarks[i]; });
      }
      if (sameWorld && Array.isArray(d.nodes)) {
        d.nodes.forEach(function (nd) {
          if (!Array.isArray(nd)) return;
          var n = nodes[nd[0]];
          if (!n) return;
          if (n.type === "apple") {
            /* Old saves picked the tree bare: its apples ripen again one
               by one from when the node would have respawned (the timer
               counted real seconds, fifty to a game hour). */
            if (n.tree && !n.tree.felled && !d.appleCrop) {
              var timer = saveNum(nd[1], ITEMS.apple.respawn, 1, 3600);
              appleCrop.takeAll(appleKeyOf(n.tree), appleCapacity(n.tree),
                absHours() + timer / 50 - InselAdventure.AppleCrop.REGROW_HOURS);
              showApples(n.tree);
            }
            return;
          }
          n.available = false;
          n.timer = saveNum(nd[1], ITEMS[n.type].respawn, 1, 3600);
          setNodeScale(n, 0.0001, n.type === "berry" || isTreeFruit(n.type));
        });
      }
      if (sameWorld) {
        seaLife.restoreCollected(d.seaCollected, absHours());
        forage.restoreCollected(d.forageCollected, absHours());
      }
    }
    function applySave(d) {
      /* Ids of trees, boulders and gathered things only fit the same terrain. */
      var sameWorld = d.v >= InselAdventure.SaveGameRepository.SAME_WORLD;
      restoreBasesAndRivers(d, sameWorld);
      restorePlayer(d, sameWorld);
      restoreBuildings(d);
      restoreMining(d, sameWorld);
      restoreCrafting(d);
      restoreRocks(d, sameWorld);
      restoreTrees(d, sameWorld);
      restoreHarvests(d, sameWorld);
      makeRoom(d, sameWorld);
      restoreGathered(d, sameWorld);
      S.diving = false;
      S.breath = 100;
      syncDiscoveries(null);
      forestStreamer.update(S.px, S.pz, true);
      deadwood.update(S.px, S.pz, true);
      updateChunkVisibility(S.px, S.pz);
      refreshLocalGround(S.px, S.pz);
    }
    /* A game that cannot be loaded is set aside (SaveGameRepository.setAside),
       and the start screen says so. */
    var BUILD = (InselAdventure.BuildNotice.newest(window.InselBuilds || []) || { number: 0 }).number;
    var saveTrouble = saveRepository.unreadable;
    var SAVE_TROUBLE = {
      newer: "Dein Spielstand stammt aus einer neueren Version des Spiels. Lade die Seite neu, dann geht er weiter. Er bleibt auch aufgehoben, wenn du hier neu beginnst.",
      broken: "Dein Spielstand ist beschädigt und lässt sich nicht laden. Eine Kopie bleibt aufgehoben, du beginnst neu.",
      failed: "Dein Spielstand konnte nicht geladen werden. Er bleibt aufgehoben und lässt sich zurückholen, sobald eine neue Version des Spiels da ist."
    };
    function refreshSaveMenu(d) {
      var row = $("saveRow");
      var btn = $("btnResetSave");
      btn.textContent = "Neu anfangen";
      btn.classList.remove("confirm");
      var news = saveRepository.discarded
        ? "Alter Spielstand passt nicht mehr zur Insel – du beginnst neu. Mehr unter „Neuigkeiten“."
        : SAVE_TROUBLE[saveTrouble] || "";
      $("saveNews").textContent = news;
      $("saveNews").hidden = !news;
      $("saveBackRow").hidden = !saveRepository.keptGame(BUILD);
      if (!d) {
        row.hidden = true;
        $("btnStart").textContent = "Los geht's!";
        return;
      }
      row.hidden = false;
      $("btnStart").textContent = "Weiter spielen";
      var whenTxt = "";
      if (d.savedAt) {
        var when = new Date(d.savedAt);
        if (isFinite(when.getTime())) {
          whenTxt = " · gespeichert am " + when.toLocaleDateString("de-AT") + " um " +
            when.toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" });
        }
      }
      $("saveInfo").textContent =
        "Spielstand: Tag " + Math.max(1, Math.floor(saveNum(d.day, 1, 1, 9999))) +
        whenTxt;
    }
    function initSave() {
      var d = game.existingSave;
      if (d) {
        try {
          applySave(d);
          saveLoaded = true;
        } catch (e) {
          console.error("[Insel Adventure] save game not loaded:", e);
          saveLoaded = false;
          saveTrouble = "failed";
          saveRepository.setAside("failed", BUILD);
          /* Nothing half loaded may stay behind. */
          resetGame();
        }
      }
      refreshSaveMenu(saveLoaded ? d : null);
    }
    $("btnSaveBack").addEventListener("click", function () {
      if (!saveRepository.bringBack(BUILD)) return;
      game.leavingPage = true;
      window.location.reload();
    });

    return {
      get saveLoaded() { return saveLoaded; }, r2, r3, flashSaveNote, saveGame, clearSave, saveNum, applySave, refreshSaveMenu, initSave
    };
  }

  InselAdventure.SaveGame = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.SaveGame;
})(typeof window !== "undefined" ? window : globalThis);
