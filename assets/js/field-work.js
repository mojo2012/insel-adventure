/**
 * Insel Adventure - reeds, tall grass, fields and grain, and soft ground under the feet.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

  function create(THREE, game) {
    var {
      lava, mulberry, H, SPAWN, TERRAIN_SIZE, waterDepthAt, groundH, groundSlope, scene, models, tire, photoScans, groundTex, siteTaken, writeEntry, collisionGrid,
      reedBeds, addWind, sampleGround, tallGrassAt, tallGrass, grassClearings, tallGrassView, grass, raisedFloorAt, softGround, controlHeading, places,
      oldPaths, S, BUILDINGS, tone, noiseBurst, sfx, equipTool, toast, refreshHUD, bumpChip, beginAction, absHours, chipBurst
    } = game;

    var Tools = InselAdventure.Tools, { CutsReed, CutsGrass, Reaps, Tills } = InselAdventure.ToolAbilities;
    var Items = InselAdventure.Items, { Seed } = InselAdventure.ItemAbilities;

    /* ================= Reeds and the mat made of them ================= */
    var REED_REACH = 2.4;
    /** Shows clumps as they are: full grown, or cut down to the stubble. */
    function showReeds(clumps) {
      clumps.forEach(function (clump) {
        clump.entries.forEach(function (entry) {
          entry.stubble = reedBeds.isCut(clump.id) ? 0.15 : 1;
          if (entry.mesh) writeEntry(entry);
        });
      });
    }
    /** Cuts a clump with the tool that can; the hand reaches for it by itself. */
    function cutReed(clump) {
      if (!clump || reedBeds.isCut(clump.id)) return;
      var cuts = Tools.choose(S, CutsReed);
      if (!cuts) {
        toast(phrase("fieldWork.cutReedsNeedKnife"));
        sfx.denied();
        return;
      }
      if (tooTiredFor(2)) return;
      if (S.tools.equipped !== cuts.tool) equipTool(cuts.tool, false);
      beginAction(cuts.settings.move, { x: clump.x, z: clump.z, r: 0.2 }, function () {
        var cut = reedBeds.cut(clump.id, absHours());
        if (!cut) return;
        var got = cuts.yields(cut);
        showReeds([clump]);
        tire(cuts.settings.stamina);
        S.inv.reed = (S.inv.reed || 0) + got.reed;
        bumpChip("reed");
        if (got.grassTuft) {
          S.inv.grassTuft = (S.inv.grassTuft || 0) + got.grassTuft;
          bumpChip("grassTuft");
        }
        noiseBurst(0.18, 3200, 0.14);
        chipBurst(clump.x, groundH(clump.x, clump.z) + 0.7, clump.z, 0xa8b060, 9, 1.2, 1.4);
        toast(cuts.praise(got.reed) || reedWords(got.reed));
        refreshHUD();
        game.saving.saveGame("action");
      });
    }
    /** How far the reeds go: what the first thing made of them needs. */
    function reedWords(/** @type {number} */ got) {
      var thing = BUILDINGS[InselAdventure.Catalogs.buildOrder.find(function (/** @type {string} */ key) { return BUILDINGS[key].cost.reed; })], need = thing.cost.reed, one = thing.one;
      return S.inv.reed < need ? phrase("fieldWork.gotGotNeedNeed", { got, need, one, reed: S.inv.reed }) : phrase("fieldWork.gotGotReedEnough", { got, one, reed: S.inv.reed });
    }
    /* ================= Cutting tall grass ================= */
    /** Where the next stroke of the tool in hand would cut tall grass, or null. */
    function tallGrassAhead() {
      var cuts = Tools.held(S, CutsGrass);
      if (!cuts || S.swimming || game.climbing.climb) return null;
      var radius = cuts.settings.radius, d = 0.5 + radius, heading = controlHeading();
      var x = S.px + Math.sin(heading) * d, z = S.pz + Math.cos(heading) * d;
      return tallGrass.stands(x, z, absHours()) ? { x: x, z: z, r: radius } : null;
    }
    function cutTallGrass(spot) {
      var cuts = Tools.held(S, CutsGrass);
      if (!cuts || tooTiredFor(cuts.settings.stamina)) return;
      var tool = cuts.settings;
      beginAction(tool.move, { x: spot.x, z: spot.z, r: 0.3, stay: true }, function () {
        var area = tallGrass.cut(spot.x, spot.z, tool.radius, absHours());
        if (!area) return;
        tallGrassView.replant(spot.x, spot.z, tool.radius); grass.replant(spot.x, spot.z, tool.radius);
        tire(tool.stamina);
        noiseBurst(0.18, 3200, 0.14);
        chipBurst(spot.x, groundH(spot.x, spot.z) + 0.6, spot.z, 0xb0a860, 12, 1.4, 1.5);
        var got = Math.max(1, Math.round(area / tool.tuft));
        S.inv.grassTuft = (S.inv.grassTuft || 0) + got;
        bumpChip("grassTuft");
        var branch = false;
        if (tool.branch && Math.random() < tool.branch) {
          S.inv.branch = (S.inv.branch || 0) + 1;
          bumpChip("branch");
          branch = true;
        }
        toast((branch ? phrase("fieldWork.gotGrassGot1", { got }) : phrase("fieldWork.gotGrassGotWay", { got })));
        refreshHUD();
        game.saving.saveGame("action");
      });
    }
    /* ================= Fields and grain ================= */
    /** Wild grain in small patches on open meadows; the same on every start. */
    var farm = new InselAdventure.Farm((function wildGrain() {
      var random = mulberry(20261224), list = [], patches = 0, cover = {};
      for (var i = 0; i < 6000 && patches < 26; i++) {
        /* The first patches grow within a walk of the beach. */
        var a = random() * 6.283, close = patches < 3, d = close ? 70 + random() * 190 : Math.sqrt(random()) * TERRAIN_SIZE * 0.42;
        var x = (close ? SPAWN.x : 0) + Math.cos(a) * d, z = (close ? SPAWN.z : 0) + Math.sin(a) * d;
        if (!open(x, z) || list.some(function (w) { return Math.hypot(w.x - x, w.z - z) < 60; })) continue;
        patches++;
        var r = 2 + random() * 1.8;
        for (var k = 0; k < 24; k++) {
          var b = random() * 6.283, e = Math.sqrt(random()) * r, wx = x + Math.cos(b) * e, wz = z + Math.sin(b) * e;
          if (open(wx, wz)) list.push({ x: wx, z: wz });
        }
      }
      function open(x, z) {
        if (groundH(x, z) < 3 || groundH(x, z) > H(60) || groundSlope(x, z) > 0.3 || siteTaken(x, z, 4) || tallGrassAt(x, z) > 0.1) return false;
        sampleGround(x, z, cover);
        if (cover.meadow < 0.6 || cover.forest > 0.3 || waterDepthAt(x, z) > 0) return false;
        var free = true;
        collisionGrid.near(x, z, function (c) { if (Math.hypot(c.x - x, c.z - z) < c.r + 0.6) free = false; });
        return free;
      }
      return list;
    })());
    var farmView = InselAdventure.Farming.create(THREE, {
      farm: farm, models: models, heightAt: groundH, map: groundTex.sand, soil: photoScans && photoScans.surfaces.get(THREE, "soil"),
      wind: function (material) { return addWind(material, 0.05, 1.0, true); }
    });
    scene.add(farmView.group);
    /** What can be done with the ground or grain ahead; act: what E would do otherwise. */
    function fieldAction(act) {
      if (S.swimming || game.climbing.climb || S.resting || !S.grounded) return null;
      var now = absHours(), reaps = Tools.held(S, Reaps), tills = Tools.held(S, Tills);
      var yields = ["choose", "climb", "info", "cutGrass", "drink", "fill", "saltDrink"];
      if (reaps || tills) yields.push("foragePickup");   // flowers are ploughed in or mown
      if (act && !act.aside && yields.indexOf(act.kind) < 0) return null;
      var heading = controlHeading(), fx = Math.sin(heading), fz = Math.cos(heading), found;
      if (reaps) {
        var radius = reaps.settings.radius, d = 0.4 + radius;
        found = farm.ripeNear(S.px + fx * d, S.pz + fz * d, radius, now);
        if (found) return { kind: "reap", found: found, label: phrase("fieldWork.harvest"), prompt: phrase("fieldWork.harvestGrain"), x: S.px + fx * d, z: S.pz + fz * d, markerScale: radius };
      }
      var spot = farm.spotAt(S.px + fx * 1.35, S.pz + fz * 1.35), info = { kind: "info", x: spot.x, z: spot.z, markerScale: 0.9 };
      function tell(label, text) { info.label = label; info.prompt = info.info = text; return info; }
      if (spot.cell) {
        var grown = InselAdventure.Farm.growth(spot.cell, now);
        if (grown === null) {
          return Items.carried(S, Seed)
            ? { kind: "sow", spot: spot, label: phrase("fieldWork.sow"), prompt: phrase("fieldWork.sowGrainHaveGrain", { grain: Items.count(S, Seed) }), x: spot.x, z: spot.z, markerScale: 0.9 }
            : tell(phrase("fieldWork.field"), phrase("fieldWork.tilledSowNeedGrain"));
        }
        if (grown < 1) {
          var left = Math.max(1, Math.ceil(InselAdventure.Farm.hoursLeft(spot.cell, now)));
          return tell(phrase("fieldWork.grain"), (left > 24 ? phrase("fieldWork.grainGrowingRipeAbout", { decimal: InselAdventure.decimal(Math.round(left / 24 * 2) / 2) }) : phrase("fieldWork.grainGrowingRipeLeft", { left })));
        }
      }
      if (!reaps && (found = farm.ripeNear(S.px + fx, S.pz + fz, 1.2, now))) {
        if (act && act.kind !== "info") return null;
        var stowed = Tools.choose(S, Reaps);
        return Object.assign({ x: found.x, z: found.z, markerScale: 0.9 }, stowed
          ? { kind: "equip", tool: stowed.tool, label: stowed.says("take"), prompt: stowed.says("reapTake") }
          : { kind: "info", label: phrase("fieldWork.ripeGrain"), prompt: phrase("fieldWork.ripeGrainHarvestNeed"), info: phrase("fieldWork.harvestNeedScythe3") });
      }
      if (!tills) return null;
      var why = tillBlockReason(spot);
      return why ? tell(phrase("fieldWork.till"), why)
        : { kind: "till", spot: spot, label: phrase("fieldWork.till"), prompt: phrase("fieldWork.tillSoil"), x: spot.x, z: spot.z, markerScale: 0.9 };
    }
    function tillBlockReason(spot) {
      if (places.floorAt(S.px, S.pz, S.py) !== null || raisedFloorAt(S.px, S.pz, S.py) !== null) return phrase("fieldWork.noSoil");
      if (groundSlope(spot.x, spot.z) > 0.38) return phrase("fieldWork.tooSteepField");
      if (lava.plan.scorched(spot.x, spot.z)) return phrase("fieldWork.nothingGrowsGroundJust");
      if (groundH(spot.x, spot.z) < 2.4 || groundH(spot.x, spot.z) > H(100)) return phrase("fieldWork.noGrainGrowsLook");
      if (farm.cells.size >= InselAdventure.Farm.MOST) return phrase("fieldWork.cantTendAnyMore");
      return game.pits.digBlockReason(spot, { field: true });
    }
    function tooTiredFor(cost) {
      if (S.stamina >= cost) return false;
      toast(phrase("fieldWork.exhaustedRestSitDown"));
      sfx.denied();
      return true;
    }
    function tillField(spot) {
      var tills = Tools.held(S, Tills);
      if (!tills || tooTiredFor(tills.settings.stamina)) return;
      beginAction("hoe", { x: spot.x, z: spot.z, r: 0, stay: true }, function () {
        if (tillBlockReason(spot) || !farm.till(spot.x, spot.z, absHours())) return;
        tire(tills.settings.stamina);
        sfx.dig();
        chipBurst(spot.x, groundH(spot.x, spot.z) + 0.2, spot.z, 0x5d4226, 14, 1.8, 2.0);
        if (!S.announced.field) {
          S.announced.field = true;
          toast(Items.carried(S, Seed) ? phrase("fieldWork.tilledPressNowSow") : phrase("fieldWork.tilledFindGrainWild"));
        }
        refreshHUD();
        game.saving.saveGame("action");
      });
    }
    function sowField(spot) {
      if (!Items.carried(S, Seed)) return;
      beginAction("plant", { x: spot.x, z: spot.z, r: 0.2, stay: true }, function () {
        var seed = Items.carried(S, Seed);
        if (!seed || !farm.sow(farm.spotAt(spot.x, spot.z).cell, absHours())) return;
        S.inv[seed.item]--;
        sfx.plant();
        if (!S.announced.sown) {
          S.announced.sown = true;
          toast(phrase("fieldWork.sownCanHarvestAbout", { decimal: InselAdventure.decimal(InselAdventure.Farm.GROW_HOURS / 24) }));
        }
        refreshHUD();
        game.saving.saveGame("action");
      });
    }
    function reapGrain() {
      var reaps = Tools.held(S, Reaps);
      if (!reaps || tooTiredFor(reaps.settings.stamina)) return;
      var radius = reaps.settings.radius, d = 0.4 + radius, heading = controlHeading();
      var x = S.px + Math.sin(heading) * d, z = S.pz + Math.cos(heading) * d;
      beginAction("mow", { x: x, z: z, r: 0.3, stay: true }, function () {
        var ripe = farm.ripeNear(x, z, radius, absHours()), got = ripe ? farm.harvest(ripe, absHours()) : 0;
        if (!got) return;
        if (tallGrass.cut(x, z, radius, absHours())) { tallGrassView.replant(x, z, radius); grass.replant(x, z, radius); }
        tire(reaps.settings.stamina);
        S.inv.grain = (S.inv.grain || 0) + got;
        bumpChip("grain");
        noiseBurst(0.22, 3000, 0.16);
        chipBurst(x, groundH(x, z) + 0.6, z, 0xd9b45a, 16, 1.6, 1.6);
        toast((ripe.cells.length ? phrase("fieldWork.gotGrain", { got }) : phrase("fieldWork.gotGrainHoeKey", { got })));
        refreshHUD();
        game.saving.saveGame("action");
      });
    }
    /* Tall grass holds back whoever wades through it; looked up a few times a second. */
    var grassHold = 0, grassHoldTimer = 0, grassRustle = 0;
    function wadeThroughGrass(dt, moving, wantSprint) {
      grassHoldTimer -= dt;
      if (grassHoldTimer <= 0) {
        grassHoldTimer = 0.1;
        /* Raised floors are stone and decks; grass grows on neither, so
           the height field itself says zero there. No extra gate. */
        var above = S.swimming || S.onStone || places.floorAt(S.px, S.pz, S.py) !== null;
        /* Averaged around the body, so a patch edge does not switch the
           pace in one step while the grass looks the same. */
        var hold = 0;
        [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].forEach(function (o) { hold += tallGrass.resistance(S.px + o[0], S.pz + o[1], absHours()); });
        grassHold = above ? 0 : hold / 5 * (1 - oldPaths.cover(S.px, S.pz));
        if (grassHold && grassClearings(S.px, S.pz, 0).some(function (c) { return !c.covers || c.covers(S.px, S.pz); })) grassHold = 0;
      }
      if (!grassHold || !moving) return;
      if (S.grounded && (grassRustle -= dt) <= 0) {
        grassRustle = 0.34 + Math.random() * 0.2;
        noiseBurst(0.14 + Math.random() * 0.08, 3000 + Math.random() * 1200, 0.05 * grassHold);
      }
      if (wantSprint && !InselAdventure.TallGrass.canSprint(grassHold) && !S.announced.grass) {
        S.announced.grass = true;
        toast(phrase("fieldWork.cantRunTallGrass"));
        setTimeout(function () { S.announced.grass = false; }, 60000);
      }
    }
    /* Mud, morass and bog: the feet sink in, nobody swims there. */
    var footing = new InselAdventure.Footing(), softHere = {}, softTimer = 0, softFirm = true, softStep = 0;
    var SOFT_HINTS = {
      mud: phrase("fieldWork.mudSlowGoing"),
      mire: phrase("fieldWork.mireSinkPastKnees"),
      bog: phrase("fieldWork.bogGroundGivingWay")
    };
    function sinkIn(dt, moving) {
      softTimer -= dt;
      if (softTimer <= 0) {
        softTimer = 0.1;
        softFirm = S.swimming || !!game.climbing.climb || !S.grounded || S.onStone || !!S.restingOn && S.restingOn !== "ground" || S.waterDepth > 0.25 ||
          places.floorAt(S.px, S.pz, S.py) !== null || raisedFloorAt(S.px, S.pz, S.py) !== null || oldPaths.cover(S.px, S.pz) > 0.4;
        softGround.at(S.px, S.pz, softHere);
        if (!softFirm && InselAdventure.SoftGround.kind(softHere)) {
          softFirm = grassClearings(S.px, S.pz, 0).some(function (c) { return !c.covers || c.covers(S.px, S.pz); });
        }
      }
      footing.step(dt, softFirm ? null : softHere, { moving: moving, low: game.input.stance.low, rain: game.sky.weatherNow.wet });
      var kind = footing.kind;
      if (!kind || !moving || !S.grounded) return;
      if ((softStep -= dt * (0.35 + 0.65 * footing.pace)) <= 0) {
        softStep = 0.36 + Math.random() * 0.06;
        if (kind.id === "gravel") noiseBurst(0.08 + Math.random() * 0.04, 2300 + Math.random() * 900, 0.07 * game.input.stance.noise);
        else { noiseBurst(0.16 + Math.random() * 0.08, 340 + Math.random() * 160, 0.16 * game.input.stance.noise); tone(150, 0.12, "sine", 85 + Math.random() * 40, 0.05 * game.input.stance.noise); }
      }
      if (SOFT_HINTS[kind.id] && !S.announced[kind.id]) {
        S.announced[kind.id] = true;
        toast(SOFT_HINTS[kind.id]);
      }
    }
    /** Cut grass gets taller step by step. */
    var tallGrassStage = 0;
    function regrowTallGrass() {
      var stage = Math.floor(absHours() / 6);
      if (stage === tallGrassStage) return;
      tallGrassStage = stage;
      tallGrass.cuts.forEach(function (c) { tallGrassView.refresh(c.x, c.z, c.r); });
      tallGrass.prune(absHours());
    }

    return {
      REED_REACH, showReeds, cutReed, tallGrassAhead, cutTallGrass, farm, farmView, fieldAction, tooTiredFor, tillField, sowField, reapGrain,
      get grassHold() { return grassHold; }, wadeThroughGrass, footing, sinkIn, regrowTallGrass
    };
  }

  InselAdventure.FieldWork = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.FieldWork;
})(typeof window !== "undefined" ? window : globalThis);
