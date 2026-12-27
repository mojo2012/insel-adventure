/**
 * Insel Adventure - what E and F do right now: finds what the player means and shows
 * the prompt, the buttons and the marker for it. Collectibles (isCollect) light
 * the collect button and name the collect key, everything else the action
 * button and the interact key. PlayerActions carries it out.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

  function create(game) {
    var {
      waterLevelAt, isBirch, forestStreamer, treeGrid, reedBeds, seaLife, forage, ITEMS, nodes, controlHeading, markerGoal, hideActionSector,
      updateActionSector, places, S, workshops, parts, craftContext, refreshFishTrapVisual, nearFishTrap, fishTrapSpot, storageText, TOOLS,
      nearCampfire, partName, placingAction, sitingAction, rockFaceHere, pruneLeft, bowAim, nearestAnimal, GAME_NAMES, gameAround, huntAction, stuckArrowNear,
      nutsLeft, isPlantedAppleHole, plantedAppleTree, applesLeft, appleReserve, nearestFallenApple, frogAction, butterflyAction, fishing, castSpot, nearestCabinet,
      absHours, nearestWindfall, nearestBoulder, barkStripsLeft, REED_REACH, tallGrassAhead, fieldAction, isGiantTree, holeAgeDays, holeFruitInfo,
      holeFruitReady, digSpot, digBlockReason, trenchAction, choiceMenuOpen, actionsHere, nearestSleepSpot, freshWaterNear, drinkContext,
      boundCode, isCollect
    } = game;
    var $ = function (id) { return document.getElementById(id); };

    /** Write markup only when it changed: the browser lays out every write again. */
    function setHtml(el, html) {
      if (el.__html === html) return;
      el.__html = html;
      el.innerHTML = html;
    }
    /** What lies in reach in front of the player: S.nearNode, S.nearTree, S.nearHole, ... */
    function findTargets(heading, forward) {
      S.nearNode = null; S.nearTree = null; S.nearHole = null;
      S.nearCabinet = nearestCabinet(3.4);
      if (S.nearCabinet && !forward(S.nearCabinet.x, S.nearCabinet.z)) S.nearCabinet = null;
      S.nearBoulder = nearestBoulder();
      S.nearSleep = nearestSleepSpot();
      S.nearReed = S.swimming || game.climbing.climb ? null : reedBeds.nearest(S.px, S.pz, REED_REACH);
      if (S.nearReed && !forward(S.nearReed.x, S.nearReed.z)) S.nearReed = null;
      S.nearHut = S.nearSleep && S.nearSleep.ref ? S.nearSleep.ref : null;
      S.nearAction = null;
      var i, dx, dz, d;
      var bestNode = Infinity;
      for (i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        if (!n.available) continue;
        if (n.tree && (n.tree.felled || n.tree.removed)) continue;
        dx = n.x - S.px; dz = n.z - S.pz;
        if (dx > 4 || dx < -4 || dz > 4 || dz < -4) continue;
        /* A bare apple tree is just a tree again: climb or fell it. */
        if (n.type === "apple" && applesLeft(n.tree) <= 0) continue;
        d = Math.hypot(dx, dz);
        if (d > 3.4) continue;
        var nodeScore = InselAdventure.ActionSector.score(S.px, S.pz, heading, n.x, n.z, 0);
        if (nodeScore < bestNode) { bestNode = nodeScore; S.nearNode = n; }
      }
      var bestHole = Infinity;
      for (i = 0; i < game.holes.length; i++) {
        /* A filled-in patch is no pit: no menu, no prompt, and it
           does not block digging a new hole there. */
        if (InselAdventure.PitRules.isPatch(game.holes[i])) continue;
        dx = game.holes[i].x - S.px; dz = game.holes[i].z - S.pz;
        d = Math.hypot(dx, dz);
        if (d > 3.1) continue;
        var holeScore = InselAdventure.ActionSector.score(S.px, S.pz, heading, game.holes[i].x, game.holes[i].z, 0.6);
        if (holeScore < bestHole) { bestHole = holeScore; S.nearHole = game.holes[i]; }
      }
      var cellX = Math.floor(S.px / 40), cellZ = Math.floor(S.pz / 40);
      var bestTree = 1e9;
      for (var gx = cellX - 1; gx <= cellX + 1; gx++) {
        for (var gz = cellZ - 1; gz <= cellZ + 1; gz++) {
          var cell = treeGrid[gx + "," + gz];
          if (!cell) continue;
          for (i = 0; i < cell.length; i++) {
            var tree = cell[i];
            if (tree.felled) continue;
            dx = tree.x - S.px; dz = tree.z - S.pz;
            d = Math.hypot(dx, dz);
            var reach = 3.3 + (tree.collider ? tree.collider.r * 0.55 : 0);
            if (d > reach) continue;
            var treeScore = InselAdventure.ActionSector.score(S.px, S.pz, heading, tree.x, tree.z,
              tree.collider ? tree.collider.r : 0.3);
            if (treeScore >= bestTree) continue;
            bestTree = treeScore;
            S.nearTree = tree;
          }
        }
      }
      var streamed = forestStreamer.nearestTree(S.px, S.pz, heading);
      if (streamed && streamed.dist < bestTree) S.nearTree = streamed.tree;
      /* What grows up on the hill cannot be reached from a cave below. */
      var under = places.inside(S.px, S.pz, S.py);
      if (under && under.field) S.nearNode = S.nearTree = S.nearHole = null;
    }
    /** Something is already going on: aiming, an open chest, resting, climbing. */
    function busyPrompt() {
      var act = null;
      if (bowAim.draw.drawing) {
        var spear = bowAim.kind === "spear";
        act = { kind: spear ? "throwSpear" : "shoot",
          label: spear ? phrase("prompt.throw") : phrase("prompt.shoot"),
          prompt: spear
            ? phrase("prompt.whiteDotsShowFlight")
            : phrase("prompt.whiteDotsShowFlightPath", { arrows: S.inv.arrow || 0 }),
          x: S.px, z: S.pz, markerScale: 1 };
      } else if (game.openCabinet) {
        act = { kind: "cabinet", cabinet: game.openCabinet, label: phrase("prompt.close"),
          prompt: storageText(game.openCabinet.kind, "isOpen"),
          x: game.openCabinet.x, z: game.openCabinet.z, markerScale: 1.8 };
      } else if (S.resting) {
        act = S.restingOn === "cart" ? { kind: "stand", label: phrase("prompt.getOut"), prompt: phrase("prompt.rollGetOut"), x: S.px, z: S.pz, markerScale: 1.6 } : { kind: "stand", label: phrase("prompt.standUp"),
          prompt: phrase("prompt.standUpStaminaRecovers"),
          x: S.px, z: S.pz, markerScale: 1.6 };
      } else if (game.climbing.climb) {
        var palm = game.climbing.climb.tree && game.climbing.climb.tree.type === "palm";
        var appleTree = game.climbing.climb.tree && game.climbing.climb.tree.type === "apple";
        var nuts = palm ? nutsLeft(game.climbing.climb.tree) : 0;
        var hanging = appleTree ? applesLeft(game.climbing.climb.tree) : 0;
        var atCrown = (palm || appleTree) && game.climbing.climb.surface.atCrown;
        act = palm ? { kind: "climbing",
          label: atCrown && nuts === 0 ? phrase("prompt.noRipeNuts") : phrase("prompt.pickCoconuts"),
          x: S.px, z: S.pz, markerScale: 1,
          prompt: game.climbing.climb.done ? "" : atCrown
            ? (nuts > 0
              ? phrase("prompt.pickCoconutsNutsRipe", { nuts })
              : phrase("prompt.noRipeCoconutsClimb"))
            : phrase("prompt.climbCrownPickCoconuts") }
        : appleTree ? { kind: "climbing",
          label: atCrown && hanging === 0 ? phrase("prompt.noApplesLeft") : phrase("prompt.pickApples"),
          x: S.px, z: S.pz, markerScale: 1,
          prompt: game.climbing.climb.done ? "" : atCrown
            ? (hanging > 0
              ? phrase("prompt.pickApplesHangingStill", { hanging })
              : phrase("prompt.noApplesLeftTree"))
            : phrase("prompt.climbCrownPickApples") }
        : game.climbing.climb.surface.ladder ? { kind: "climbing", label: phrase("prompt.slide"), x: S.px, z: S.pz, markerScale: 1,
          prompt: game.climbing.climb.done ? "" : game.climbing.climb.surface.perched ? phrase("prompt.ladderEndsAddAnother")
            : phrase("prompt.upDownLadderSlide") }
        : game.climbing.climb.surface.tree ? { kind: "climbing", label: phrase("prompt.slide"), x: S.px, z: S.pz, markerScale: 1,
          prompt: game.climbing.climb.done ? "" : (game.climbing.climb.surface.perched ? phrase("prompt.canCatchBreathCrown") : phrase("prompt.climbAroundTrunkSlide")) }
        : { kind: "climbing", label: phrase("prompt.letGo"), x: S.px, z: S.pz, markerScale: 1,
          prompt: game.climbing.climb.fall || game.climbing.climb.done ? "" : phrase("prompt.climbSidewaysLetGo") };
      } else return undefined;
      return act;
    }
    /** Finds, doors, ladders and storage right in front. */
    function doorPrompt(here) {
      var { wall, find, door } = here;
      var act = null;
      /* With the pickaxe in hand the fall of rock is work, no sight. */
      if (find && find.relic.id === InselAdventure.RelicLog.FALL && rockFaceHere()) return undefined;
      if (game.mineCart.near() && !find) {
        act = { kind: "cart", label: phrase("prompt.get"), prompt: phrase("prompt.getIntoMineCart"), x: S.px, z: S.pz, markerScale: 1 };
      } else if (find) {
        act = { kind: "find", find: find, label: find.fire && find.fire !== "gate" ? phrase("prompt.light") : find.relic.id === InselAdventure.RelicLog.FALL ? phrase("prompt.view") : find.relic.loot || find.gate ? phrase("prompt.open") : find.relic.stays ? phrase("prompt.view") : phrase("prompt.take"),
          prompt: find.fire && find.fire !== "gate" ? phrase("prompt.lightTitle", { title: find.relic.title }) : find.fire || find.relic.id === InselAdventure.RelicLog.FALL ? phrase("prompt.lookTitle", { title: find.relic.title }) : find.relic.loot || find.gate ? phrase("prompt.openTitle", { title: find.relic.title }) : find.relic.stays ? phrase("prompt.lookTitle", { title: find.relic.title }) : phrase("prompt.takeTitle", { title: find.relic.title }),
          x: S.px, z: S.pz, markerScale: 1 };
      } else if (game.siting && !S.swimming) {
        act = sitingAction();
      } else if (parts.chosen && !S.swimming) {
        act = placingAction();
      } else if (door && !(parts.aimed && parts.aimed.piece.type !== "door")) {
        /* With the hammer the piece looked at comes first, a door only when meant. */
        act = { kind: "door", door: door, label: door.piece.open ? phrase("prompt.closeDoor") : phrase("prompt.openDoor"),
          prompt: door.piece.open ? phrase("prompt.closeDoor2") : phrase("prompt.openDoor2"), x: S.px, z: S.pz, markerScale: 1 };
      } else if (wall && wall.surface.ladder) {
        act = { kind: "climb", spot: wall, label: wall.down ? phrase("prompt.climbDown") : phrase("prompt.climbUp"), x: S.px, z: S.pz, markerScale: 1,
          prompt: wall.down ? phrase("prompt.climbDownLadder") : phrase("prompt.climbUpLadder") };
      } else if (wall && wall.safe) {
        act = { kind: "climb", spot: wall, label: wall.down ? phrase("prompt.climbDown2") : phrase("prompt.climb"), x: S.px, z: S.pz, markerScale: 1,
          prompt: wall.down ? phrase("prompt.climbDownVines") : phrase("prompt.pushAgainstWallPress") };
      } else if (S.nearCabinet) {
        var cabUsed = S.nearCabinet.storage.usedSlots();
        act = { kind: "cabinet", cabinet: S.nearCabinet, label: storageText(S.nearCabinet.kind, "open"),
          prompt: storageText(S.nearCabinet.kind, "openPrompt", { used: cabUsed, slots: S.nearCabinet.storage.slots }),
          x: S.nearCabinet.x, z: S.nearCabinet.z, markerScale: S.nearCabinet.kind === "chest" ? 1.0 : 1.8 };
      } else return undefined;
      return act;
    }
    /** At furnace, kiln, forge, smokehouse and salt pan. */
    function workshopPrompt() {
      var act = null;
      if (workshops.near("furnace") && !S.swimming) {
        var furnaceHere = workshops.near("furnace");
        var brickOpt = InselAdventure.BirchRules.recipeOption("brick", {
          inv: S.inv, nearFurnace: true
        });
        var furnaceHot = S.playTime < furnaceHere.heatUntil;
        act = { kind: "furnace", furnace: furnaceHere, label: phrase("prompt.fireBricks"),
          prompt: InselAdventure.hints(brickOpt.enabled ? (brickOpt.fuel === "coal" ? phrase("prompt.fireBricksFurnace2")
              : brickOpt.fuel === "charcoal" ? phrase("prompt.fireBricksFurnace2Clay")
              : phrase("prompt.fireBricksFurnace2Clay1"))
              : brickOpt.reason === "fuel" ? phrase("prompt.fireBricksFurnaceNeed")
              : phrase("prompt.fireBricksFurnaceNeed2"),
            furnaceHot && phrase("prompt.furnaceStillGlowing")),
          x: furnaceHere.x, z: furnaceHere.z, markerScale: 1.9 };
      } else if (workshops.near("kiln") && !S.swimming) {
        var kilnHere = workshops.near("kiln");
        var charcoalOpt = InselAdventure.BirchRules.recipeOption("charcoal", {
          inv: S.inv, nearKiln: true
        });
        act = { kind: "kiln", kiln: kilnHere, label: phrase("prompt.makeCharcoal"),
          prompt: InselAdventure.hints(charcoalOpt.enabled ? phrase("prompt.makeCharcoalKiln3")
              : phrase("prompt.makeCharcoalKilnNeed"),
            S.playTime < kilnHere.heatUntil && phrase("prompt.kilnStillSmoking")),
          x: kilnHere.x, z: kilnHere.z, markerScale: 2.1 };
      } else if (workshops.near("forge") && !S.swimming) {
        var forgeHere = workshops.near("forge");
        act = { kind: "forge", forge: forgeHere, label: phrase("prompt.openForge"),
          prompt: InselAdventure.hints(phrase("prompt.smeltOreForgeMetal"), S.playTime < forgeHere.heatUntil && phrase("prompt.hearthStillGlowing")),
          x: forgeHere.x, z: forgeHere.z, markerScale: 2.2 };
      } else if (workshops.near("smokehouse") && !S.swimming) {
        var smokeHere = workshops.near("smokehouse");
        act = { kind: "smokehouse", smokehouse: smokeHere, label: phrase("prompt.openSmokehouse"),
          prompt: InselAdventure.hints(phrase("prompt.smokeFishMeatCrabs"), S.playTime < smokeHere.heatUntil && phrase("prompt.chimneyStillSmoking")),
          x: smokeHere.x, z: smokeHere.z, markerScale: 2.0 };
      } else if (workshops.near("saltPan") && !S.swimming) {
        var panHere = workshops.near("saltPan");
        var saltOpt = InselAdventure.BirchRules.recipeOption("salt", craftContext());
        act = { kind: "saltPan", saltPan: panHere, label: phrase("prompt.boilSalt"),
          prompt: InselAdventure.hints(saltOpt.enabled ? (saltOpt.fuel === "charcoal" ? phrase("prompt.boilSaltSaltPan")
              : phrase("prompt.boilSaltSaltPanSeawater"))
              : saltOpt.reason === "sea" ? phrase("prompt.boilSaltSaltPanNo")
              : phrase("prompt.boilSaltSaltPanNeed"),
            S.playTime < panHere.heatUntil && phrase("prompt.panStillSteaming"), phrase("prompt.cureFishMeat")),
          x: panHere.x, z: panHere.z, markerScale: 2.0 };
      } else return undefined;
      return act;
    }
    /** Traps, rocks, arrows, beds and pieces of the base. */
    function workPrompt(here) {
      var { heading } = here;
      var act = null, pickaxe = S.tools.pickaxe && S.tools.equipped === "pickaxe";
      if (nearFishTrap()) {
        var trapNear = nearFishTrap();
        InselAdventure.FishTrapRules.advance(trapNear, absHours());
        refreshFishTrapVisual(trapNear);
        var trapTotal = InselAdventure.FishTrapRules.totalCatch(trapNear);
        act = { kind: "fishTrap", trap: trapNear, trapTotal: trapTotal,
          label: trapTotal > 0 ? phrase("prompt.emptyTrap") : phrase("prompt.fishTrap"),
          prompt: InselAdventure.FishTrapRules.isBroken(trapNear)
            ? phrase("prompt.fishTrapWickerworkWorn")
            : trapTotal > 0
              ? phrase("prompt.emptyFishTrapTrap", { trapTotal })
              : phrase("prompt.fishTrapStillEmpty"),
          x: trapNear.x, z: trapNear.z, markerScale: 1.0 };
      } else if ((pickaxe || S.tools.hammer && S.tools.equipped === "hammer") &&
          S.nearNode && S.nearNode.type === "stone" &&
          (!S.nearBoulder || InselAdventure.ActionSector.score(S.px, S.pz, heading, S.nearNode.x, S.nearNode.z, 0) <=
            InselAdventure.ActionSector.score(S.px, S.pz, heading, S.nearBoulder.x, S.nearBoulder.z, S.nearBoulder.s * 0.92))) {
        act = { kind: "smashStonePile", node: S.nearNode, label: phrase("prompt.smashStonePile"),
          prompt: pickaxe ? phrase("prompt.smashPileStonesPickaxe") : phrase("prompt.smashPileStonesHammer"),
          x: S.nearNode.x, z: S.nearNode.z, markerScale: 0.72 };
      } else if (S.nearBoulder) {
        var bd = S.nearBoulder;
        if (pickaxe || S.tools.hammer && S.tools.equipped === "hammer") {
          act = { kind: "smash", boulder: bd, label: phrase("prompt.smash"),
            prompt: pickaxe ? phrase("prompt.smashRockPickaxeBlows", { blows: bd.hitsLeft }) : phrase("prompt.smashRockHammerBlows", { blows: bd.hitsLeft }),
            x: bd.x, z: bd.z, markerScale: 1.1 + bd.s * 0.75 };
        } else if (S.tools.hammer && !S.swimming) {
          act = { kind: "equipHammer", boulder: bd, label: phrase("prompt.equipHammer"),
            prompt: phrase("prompt.equipHammerThenSmash"),
            x: bd.x, z: bd.z, markerScale: 1.1 + bd.s * 0.75 };
        } else {
          act = { kind: "info", boulder: bd, label: phrase("prompt.rock"),
            prompt: phrase("prompt.equipHammerThenSmash"),
            info: phrase("prompt.equipHammerKey3"),
            x: bd.x, z: bd.z, markerScale: 1.1 + bd.s * 0.75 };
        }
      } else if (game.thrownSpear && game.thrownSpear.stuck &&
          Math.hypot(game.thrownSpear.x - S.px, game.thrownSpear.z - S.pz) < 3.2) {
        act = { kind: "retrieveSpear", label: phrase("prompt.pickUpSpear"),
          prompt: phrase("prompt.pickUpSpearAgain"),
          x: game.thrownSpear.x, z: game.thrownSpear.z, markerScale: 0.8 };
      } else if (stuckArrowNear() && !S.swimming && !game.climbing.climb) {
        var stuckArrow = stuckArrowNear();
        act = { kind: "retrieveArrow", arrow: stuckArrow, label: phrase("prompt.pickUpArrow"),
          prompt: phrase("prompt.pickUpArrowAgain"),
          x: stuckArrow.x, z: stuckArrow.z, markerScale: 0.7 };
      } else if (rockFaceHere()) {
        var face = rockFaceHere();
        var spotHere = InselAdventure.MiningRules.spotNear(game.mineSpots, face.x, face.y, face.z);
        var tiredHere = spotHere && InselAdventure.MiningRules.exhausted(spotHere, absHours());
        act = { kind: "mine", face: face, label: face.fall ? phrase("prompt.clearRubble") : face.ore ? phrase("prompt.mineVein") : phrase("prompt.mineRock"),
          prompt: face.fall ? phrase("prompt.clearRubblePickaxeLeft", { left: face.left })
            : face.ore ? (tiredHere ? phrase("prompt.breakLabelOutVein", { label: ITEMS[face.ore].label }) : phrase("prompt.breakLabelOutVein2", { label: ITEMS[face.ore].label }))
            : tiredHere
            ? phrase("prompt.mineRockSpotExhausted")
            : phrase("prompt.mineRockStoneRare"),
          x: face.x, z: face.z, markerScale: 1.1 };
      } else if (S.nearSleep) {
        act = { kind: "sleep", spot: S.nearSleep,
          label: phrase("prompt.sleep"),
          prompt: InselAdventure.Catalogs.buildings[S.nearSleep.kind].prompt,
          x: S.nearSleep.x, z: S.nearSleep.z, markerScale: 2.2 };
      } else if (parts.aimed) {
        act = { kind: "part", hit: parts.aimed, label: phrase("prompt.buildingPart"),
          prompt: phrase("prompt.partUpgradeTearDown", { part: partName(parts.aimed.piece) }), x: S.px, z: S.pz, markerScale: 1 };
      } else return undefined;
      return act;
    }
    /** Apples in the grass and what grows in planted pits. */
    function plantedPrompt(here) {
      var { hole, fallen } = here;
      var act = null;
      if (fallen) {
        act = { kind: "fallenApple", apple: fallen, label: phrase("prompt.pickUpApple"),
          prompt: phrase("prompt.pickUpApple2"),
          x: fallen.x, z: fallen.z, markerScale: 0.55 };
      } else if (hole && isPlantedAppleHole(hole) && hole.stage === "tree" &&
          holeAgeDays(hole) >= InselAdventure.PitRules.fruitInfo("apple").matureDays) {
        var own = plantedAppleTree(hole);
        var ownLeft = applesLeft(own), ownSpot = game.climbing.plantedClimbSpot(hole);
        if (ownLeft > appleReserve(own)) {
          act = { kind: "shakeApples", tree: own, label: phrase("prompt.shakeTree"),
            prompt: phrase("prompt.shakeAppleTreeOwn", { ownLeft }),
            x: hole.x, z: hole.z, markerScale: 1.5 };
        } else if (ownLeft > 0 && ownSpot && S.tools.equipped === "hand") {
          act = { kind: "climb", spot: ownSpot, label: phrase("prompt.climbUp2"),
            prompt: phrase("prompt.applesLeftOwnLeft", { ownLeft }),
            x: hole.x, z: hole.z, markerScale: 1.5 };
        } else if (ownLeft > 0) {
          act = { kind: "choose", label: phrase("prompt.chooseAction"),
            prompt: phrase("prompt.applesLeftOwnLeftThey", { ownLeft }),
            x: hole.x, z: hole.z, markerScale: 1.5 };
        } else {
          act = { kind: "info", hole: hole, label: phrase("prompt.appleTree"),
            prompt: phrase("prompt.appleTreeHasNo"),
            info: phrase("prompt.appleTreeHasNoApples"),
            x: hole.x, z: hole.z, markerScale: 1.5 };
        }
      } else if (hole && holeFruitReady(hole)) {
        var harvestType = hole.fruit || "apple";
        act = { kind: "harvest", hole: hole,
          label: phrase("prompt.pickPlural", { plural: ITEMS[harvestType].plural }),
          prompt: phrase("prompt.pickPlural2", { plural: ITEMS[harvestType].plural }),
          x: hole.x, z: hole.z, markerScale: 1.5 };
      } else if (hole && hole.plantedAt == null) {
        /* Neutral prompt only: the choices appear in the pit menu. */
        act = { kind: "pitMenu", hole: hole, label: phrase("prompt.chooseAction"),
          prompt: hole.water != null ? phrase("prompt.waterHoleChooseAction") : phrase("prompt.holeChooseAction"),
          x: hole.x, z: hole.z, markerScale: 1.3 };
      } else return undefined;
      return act;
    }
    /** The rod, and what lies about to be picked up or cut. */
    function pickupPrompt(here) {
      var { windfall, seaPickup, foragePickup } = here;
      var act = null;
      if (fishing.phase === "bite") {
        act = { kind: "reel", label: phrase("prompt.reelNow"),
          prompt: phrase("prompt.biteQuickReel"),
          x: fishing.x, z: fishing.z, markerScale: 0.8 };
      } else if (fishing.phase === "waiting" || fishing.phase === "casting") {
        var seenFish = seaLife.visibleFishNear(fishing.x, fishing.z, InselAdventure.GameData.fishing.seen);
        act = { kind: "reel", label: phrase("prompt.reel"),
          prompt: fishing.phase === "casting"
            ? phrase("prompt.castingLine")
            : !(S.inv.worm > 0)
              ? phrase("prompt.noFishBitesWithout")
              : (seenFish.count > 0
                ? phrase("prompt.fishFloatNibblingEarthworm")
                : phrase("prompt.quietWaterAroundFloat")),
          x: fishing.x, z: fishing.z, markerScale: 0.8 };
      } else if (seaPickup) {
        var seaLabel = ITEMS[seaPickup.type].label;
        act = { kind: "seaPickup", pickup: seaPickup,
          label: seaPickup.type === "fish" ? phrase("prompt.catchFish") : phrase("prompt.pickUp"),
          prompt: seaPickup.type === "fish" ? phrase("prompt.catchSeaLabel", { seaLabel }) : phrase("prompt.pickUpSeaLabel", { seaLabel }),
          x: seaPickup.x, z: seaPickup.z, markerScale: 0.55 };
      } else if (foragePickup) {
        var forageLabel = ITEMS[foragePickup.type].label;
        act = { kind: "foragePickup", pickup: foragePickup, label: phrase("prompt.pick"),
          prompt: InselAdventure.ForageRules.isPoisonous(foragePickup.type) ? phrase("prompt.pickForageLabelPoisonous", { forageLabel }) : phrase("prompt.pickForageLabel", { forageLabel }),
          x: foragePickup.x, z: foragePickup.z, markerScale: 0.55 };
      } else if (S.nearReed && ((S.tools.knife && S.tools.equipped === "knife") ||
          (S.tools.sickle && S.tools.equipped === "sickle"))) {
        act = { kind: "cutReed", clump: S.nearReed, label: phrase("prompt.cutReeds"),
          prompt: S.tools.equipped === "sickle"
            ? phrase("prompt.cutReedsSickleYields")
            : phrase("prompt.cutReeds2"),
          x: S.nearReed.x, z: S.nearReed.z, markerScale: 0.9 };
      } else if (S.diving) {
        act = { kind: "diveSearch", label: phrase("prompt.searchBottom"),
          prompt: phrase("prompt.searchBottomShellsStarfish"),
          x: S.px, z: S.pz, markerScale: 1.1 };
      } else if (windfall && (!S.nearTree || windfall.reach < Math.hypot(S.nearTree.x - S.px, S.nearTree.z - S.pz) - 0.6)) {
        var withSaw = S.tools.saw && S.tools.equipped === "saw";
        var withAxe = S.tools.axe && S.tools.equipped === "axe";
        var canCut = withSaw || withAxe;
        act = { kind: canCut ? "cutUp" : "equipSaw", windfall: windfall, tree: windfall.tree,
          label: canCut ? (withSaw ? phrase("prompt.saw") : phrase("prompt.cutUp")) : phrase("prompt.equipSaw"),
          x: windfall.x, z: windfall.z, markerScale: 0.9,
          prompt: canCut
            ? withSaw
              ? phrase("prompt.sawUpLabelLeft", { label: windfall.label, left: windfall.left })
              : phrase("prompt.chopUpLabelLeft", { label: windfall.label, left: windfall.left })
            : phrase("prompt.equipSawAxeThen") };
      } else return undefined;
      return act;
    }
    /** How long until a planted tree or bush bears. */
    function ripensText(hole, days) {
      return phrase("prompt.ownLabelGrowingWill", { ownLabel: holeFruitInfo(hole).ownLabel, days, plural: ITEMS[hole.fruit || "apple"].plural });
    }
    /** Fruit, gathered things, trees and pits. */
    function treePrompt(here) {
      var { hole } = here;
      var act = null;
      if (S.nearNode && S.nearNode.type === "apple") {
        var appleTarget = S.nearNode.tree;
        var hangingLeft = applesLeft(appleTarget);
        var trunkSpot = game.climbing.treeClimbSpot(appleTarget);
        if (hangingLeft > appleReserve(appleTarget)) {
          act = { kind: "shakeApples", tree: appleTarget, label: phrase("prompt.shakeTree"),
            prompt: phrase("prompt.shakeAppleTreeHanging", { hangingLeft }),
            x: S.nearNode.x, z: S.nearNode.z, markerScale: 1.1 };
        } else if (trunkSpot && S.tools.equipped === "hand") {
          act = { kind: "climb", spot: trunkSpot, label: phrase("prompt.climbUp2"),
            prompt: phrase("prompt.applesLeftHangingLeft", { hangingLeft }),
            x: S.nearNode.x, z: S.nearNode.z, markerScale: 1.1 };
        } else {
          act = { kind: "choose", label: phrase("prompt.chooseAction"),
            prompt: phrase("prompt.applesLeftHangingLeftThey", { hangingLeft }),
            x: S.nearNode.x, z: S.nearNode.z, markerScale: 1.1 };
        }
      } else if (S.nearNode) {
        var item = ITEMS[S.nearNode.type];
        act = { kind: "collect", node: S.nearNode,
          label: InselAdventure.capital(item.verb),
          prompt: phrase("prompt.press", { action: phrase("prompt.verbItem", { item: item.label, verb: item.verb }) }),
          x: S.nearNode.x, z: S.nearNode.z,
          markerScale: S.nearNode.type === "berry" ? 1.25 : 0.72 };
      } else if (S.nearTree) {
        /* The hand decides: the axe fells, the empty hand climbs, with any other
           tool one has to choose. */
        var t = S.nearTree, trunk = game.climbing.treeClimbSpot(t);
        if (S.tools.machete && S.tools.equipped === "machete") {
          var pruneN = pruneLeft(t);
          act = pruneN >= 1
            ? { kind: "prune", tree: t, label: phrase("prompt.cutOffBranches"),
                prompt: phrase("prompt.labelCutOffBranches", { label: t.label, pruneN }),
                x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 }
            : { kind: "info", tree: t, label: t.label,
                prompt: phrase("prompt.labelHasBeenPruned", { label: t.label }),
                info: phrase("prompt.treeHasBeenPruned"),
                x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
        } else if (isBirch(t) && S.tools.knife && S.tools.equipped === "knife") {
          var strips = barkStripsLeft(t);
          act = strips >= 1
            ? { kind: "cutBark", tree: t, label: phrase("prompt.cutBark"),
                prompt: phrase("prompt.labelCutBirchBark", { label: t.label, strips }),
                x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 }
            : { kind: "info", tree: t, label: t.label,
                prompt: phrase("prompt.labelHasBeenStripped", { label: t.label }),
                info: phrase("prompt.birchHasBeenStripped"),
                x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
        } else if (isGiantTree(t) && S.tools.bandsaw && S.tools.equipped === "bandsaw") {
          act = { kind: "chop", tree: t, label: phrase("prompt.cutDownBandSaw"),
            prompt: phrase("prompt.labelCutDownBand", { label: t.label, blows: Math.max(1, Math.ceil(t.hp / InselAdventure.GiantTreeRules.BANDSAW_DAMAGE)) }),
            x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
        } else if (isGiantTree(t) &&
            ["axe", "saw", "machete"].indexOf(S.tools.equipped) >= 0) {
          act = { kind: "giantInfo", tree: t, label: t.label,
            prompt: phrase("prompt.labelAncientGiantFar", { label: t.label, tool: TOOLS[S.tools.equipped].label }),
            x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
        } else if (S.tools.axe && S.tools.equipped === "axe") {
          act = { kind: "chop", tree: t, label: phrase("prompt.cutDown"),
            prompt: phrase("prompt.labelCutDownBlows", { label: t.label, blows: t.hp }),
            x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
        } else if (trunk && S.tools.equipped === "hand") {
          act = { kind: "climb", spot: trunk, label: game.climbing.climbTitle(t), prompt: trunk.surface.gear ? phrase("prompt.labelClimbTitle", { label: t.label, climbTitle: game.climbing.climbTitle(t) }) : phrase("prompt.climbLabel", { label: t.label }),
            x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
        } else if (trunk) {
          act = { kind: "choose", label: phrase("prompt.chooseAction"), prompt: phrase("prompt.labelChooseAction", { label: t.label }),
            x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
        } else if (S.tools.axe && !S.swimming) {
          act = { kind: "equipAxe", tree: t, label: phrase("prompt.equipAxe"),
            prompt: phrase("prompt.equipAxeThenCut", { label: t.label }),
            x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
        } else {
          act = { kind: "craftAxe", tree: t, label: phrase("prompt.makeAxe"),
            prompt: phrase("prompt.treeNeedAxeKey"),
            x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
        }
      } else if (hole) {
        var age = holeAgeDays(hole);
        var fruitInfo = holeFruitInfo(hole);
        var info = age < fruitInfo.matureDays
          ? ripensText(hole, Math.max(1, Math.ceil(fruitInfo.matureDays - age)))
          : isPlantedAppleHole(hole)
            ? phrase("prompt.ownLabelHasNo", { ownLabel: fruitInfo.ownLabel })
            : (fruitInfo.regrowHours > 24 ? phrase("prompt.ownLabelWillBear", { ownLabel: fruitInfo.ownLabel, plural: ITEMS[hole.fruit || "apple"].plural }) : phrase("prompt.ownLabelWillBearPlural", { ownLabel: fruitInfo.ownLabel, plural: ITEMS[hole.fruit || "apple"].plural }));
        act = { kind: "info", hole: hole, label: fruitInfo.treeLabel,
          prompt: info, info: info, x: hole.x, z: hole.z, markerScale: 1.5 };
      } else return undefined;
      return act;
    }
    /** The campfire, and everything at the water. */
    function waterPrompt(here) {
      var { wall, fresh, waterAct } = here;
      var act = null;
      if (nearCampfire()) {
        var fire = nearCampfire();
        var glueOpt = InselAdventure.BirchRules.recipeOption("birchGlue", {
          inv: S.inv, nearFire: true
        });
        /* One dish possible: E makes it. Several: E asks which. */
        var meals = InselAdventure.CookRules.possible(S.inv).filter(function (type) { return !InselAdventure.CookRules.needsPan(type) || S.inv.pan > 0; })
          .concat(S.inv.flour >= 2 ? ["bread"] : []);
        if (meals.length > 1) {
          act = { kind: "choose", cooking: true, label: phrase("prompt.cook"), prompt: phrase("prompt.grillCookCampfire"),
            x: fire.x, z: fire.z, markerScale: 1.6 };
        } else if (meals.length) {
          act = { kind: "bake", meal: meals[0], label: InselAdventure.Catalogs.recipes[meals[0]].label,
            prompt: meals[0] === "bread" ? phrase("prompt.bakeBreadCampfire2") : phrase("prompt.campfireTitle", { title: InselAdventure.Catalogs.recipes[meals[0]].title }),
            x: fire.x, z: fire.z, markerScale: 1.6 };
        } else act = { kind: "glue", label: phrase("prompt.birchGlue"),
          prompt: glueOpt.enabled ? phrase("prompt.makeBirchGlueCampfire") : glueOpt.reason === "vessel" ? phrase("prompt.makeBirchGlueCampfireNeed") : phrase("prompt.makeBirchGlueCampfireNeed2"),
          x: fire.x, z: fire.z, markerScale: 1.6 };
      } else if ((S.inv.fishTrap || 0) > 0 && S.tools.equipped === "hand" &&
          !S.swimming && fishTrapSpot().valid) {
        var trapSpotHere = fishTrapSpot();
        act = { kind: "placeFishTrap", label: phrase("prompt.setTrap"),
          prompt: trapSpotHere.quality > 1.2 ? phrase("prompt.setFishTrapShallows") : trapSpotHere.habitat === "sea" ? phrase("prompt.setFishTrapShallowsSea") : phrase("prompt.setFishTrapShallowsThen"),
          x: trapSpotHere.x, z: trapSpotHere.z, markerScale: 0.9 };
      } else if (castSpot()) {
        var castSeen = seaLife.visibleFishNear(
          S.px + Math.sin(controlHeading()) * 10, S.pz + Math.cos(controlHeading()) * 10, 7);
        act = { kind: "cast", label: phrase("prompt.castLine"),
          prompt: !(S.inv.worm > 0) ? phrase("prompt.castFishingRodBut") : (castSeen.count > 0 ? phrase("prompt.castFishingRodEarthworm", { worms: S.inv.worm }) : phrase("prompt.castFishingRodEarthwormBait", { worms: S.inv.worm })),
          x: S.px + Math.sin(controlHeading()) * 9, z: S.pz + Math.cos(controlHeading()) * 9,
          markerScale: 0.9 };
      } else if (waterAct === "fill") {
        act = { kind: "fill", src: fresh, label: phrase("prompt.fillVessel"),
          prompt: phrase("drinking.fill." + fresh.place),
          x: fresh.x, z: fresh.z, markerScale: 1.7 };
      } else if (waterAct === "drink") {
        act = { kind: "drink", src: fresh, label: phrase("prompt.drink"),
          prompt: InselAdventure.hints(phrase("drinking.drink." + fresh.place), S.vessel.owned && S.vessel.water < 3 && phrase("prompt.fillDrinkingVessel")),
          x: fresh.x, z: fresh.z, markerScale: 1.7 };
      } else if (wall) {
        act = { kind: "climb", spot: wall, label: phrase("prompt.climb"), x: S.px, z: S.pz, markerScale: 1, prompt: phrase("prompt.pushAgainstWallPressClimb", { grip: InselAdventure.Climbing.ClimbRules.gripName(wall.surface.at().grip, false) }) };
      } else if (waterAct === "saltDrink") {
        /* Neutral drink action only: no seawater hint until the player
           actually selects it (see saltWaterHint). */
        act = { kind: "saltDrink", label: phrase("prompt.drink"),
          prompt: phrase("prompt.drink2"),
          x: S.px, z: S.pz, markerScale: 1.7 };
      } else if (S.swimming) {
        act = { kind: "info", label: phrase("prompt.dive"),
          prompt: phrase("prompt.holdDiveSearchBottom"),
          info: phrase("prompt.holdDiveWatchAir"),
          x: S.px, z: S.pz, markerScale: 1.4 };
      } else return undefined;
      return act;
    }
    /** Nothing here: what the tool in hand could do. */
    function toolPrompt() {
      var act = null;
      if (S.tools.bow && S.tools.equipped === "bow" && !S.swimming) {
        act = { kind: "shoot", label: phrase("prompt.aim"),
          prompt: phrase("prompt.holdDrawBowCamera", { arrows: S.inv.arrow || 0 }),
          x: S.px, z: S.pz, markerScale: 1 };
      } else if (S.tools.spear && S.tools.equipped === "spear" && !S.swimming && !game.thrownSpear) {
        var prey = nearestAnimal(InselAdventure.GameData.hunting.weapons.spear.thrust.reach, true);
        act = prey
          ? { kind: "thrustSpear", animal: prey, label: phrase("prompt.thrust"),
              prompt: phrase("prompt.thrustSpear"),
              x: (prey.brain || prey).x, z: (prey.brain || prey).z, markerScale: 0.9 }
          : (function () {
              var target = InselAdventure.Hunt.pick({ x: S.px, y: S.py, z: S.pz }, controlHeading(), "spear", gameAround());
              return target
                ? { kind: "throwSpear", label: phrase("prompt.throwSpear"),
                    prompt: phrase("prompt.holdThrowSpearAnimal", { animal: GAME_NAMES[target.kind], meters: Math.round(Math.hypot(target.x - S.px, target.z - S.pz)) }),
                    x: target.x, z: target.z, markerScale: 1.1 }
                : { kind: "throwSpear", label: phrase("prompt.throwSpear"),
                    prompt: phrase("prompt.holdThrowSpearPick"),
                    x: S.px, z: S.pz, markerScale: 1 };
            })();
      } else if (S.tools.trowel && S.tools.equipped === "trowel" && !S.swimming) {
        var small = digSpot("trowel");
        act = { kind: "trowelDig", label: phrase("prompt.digLittle"),
          prompt: phrase("prompt.digLittleTrowelLook"),
          x: small.x, z: small.z, markerScale: 0.45 };
      } else if (S.tools.shovel && S.tools.equipped === "shovel") {
        var spot = digSpot();
        var digReason = digBlockReason(spot);
        act = digReason
          ? { kind: "info", label: phrase("prompt.dig"), prompt: digReason, info: digReason,
              x: spot.x, z: spot.z, markerScale: 1.05 }
          : { kind: "dig", label: phrase("prompt.dig"),
              prompt: phrase("prompt.digHoleDigTrench"),
              x: spot.x, z: spot.z, markerScale: 1.05 };
      } else return undefined;
      return act;
    }
    function nearestInteract() {
      /* One selection rule for every control mode: only what lies in
         the forward sector around the control heading (mouse aim or
         facing) can be meant, nearest the centre line first. Nothing
         behind the player is ever selected. */
      var heading = controlHeading();
      function forward(x, z, r) {
        return InselAdventure.ActionSector.inSectorRadius(S.px, S.pz, heading, x, z, 1e9, r || 0);
      }
      findTargets(heading, forward);
      var prompt = $("prompt"), actBtn = $("btnAct"), collectBtn = $("btnCollect");
      if (S.mode !== "playing" || S.sleeping || S.inventoryOpen || choiceMenuOpen()) {
        prompt.classList.remove("show"); markerGoal.on = false;
        hideActionSector();
        actBtn.classList.remove("ready");
        if (collectBtn) collectBtn.classList.remove("ready");
        $("btnMore").style.display = "none";
        $("btnDescend").style.display = "none";
        return;
      }
      var wall = game.climbing.climbSpot(), windfall = S.swimming || game.climbing.climb ? null : nearestWindfall();
      var hole = S.nearHole, find = S.swimming && !S.diving ? null : places.nearestFind(S.px, S.py, S.pz);
      var door = S.swimming ? null : parts.nearestDoor(S.px, S.py, S.pz, heading);
      var fresh = freshWaterNear();
      var waterAct = InselAdventure.DrinkRules.contextAction(drinkContext(fresh));
      var seaPickup = seaLife.nearestPickup(S.px, S.py, S.pz, S.diving ? 2.1 : 1.9, S.diving);
      if (seaPickup && !forward(seaPickup.x, seaPickup.z)) seaPickup = null;
      var foragePickup = S.swimming ? null : forage.nearestPickup(S.px, S.pz, 2.0);
      if (foragePickup && !forward(foragePickup.x, foragePickup.z)) foragePickup = null;
      var fallen = S.swimming || game.climbing.climb ? null : nearestFallenApple(2.3);
      if (fallen && !forward(fallen.x, fallen.z)) fallen = null;
      var here = { wall, windfall, hole, find, door, fresh, waterAct, seaPickup, foragePickup, fallen, heading };
      /* The first group that knows something to do decides; undefined means: not my business. */
      var /** @type {any} */ act = null;
      [busyPrompt, doorPrompt, workshopPrompt, workPrompt, plantedPrompt, pickupPrompt, treePrompt, waterPrompt, toolPrompt].some(function (prompts) {
        var found = prompts(here);
        if (found !== undefined) act = found;
        return found !== undefined;
      });
      if (S.nearReed && (!act || act.kind === "fill" || act.kind === "drink")) {
        /* Reeds stand where one drinks: mention them, but leave the water first. */
        var reedHint = S.tools.knife ? phrase("prompt.takeKnifeCutReeds") : phrase("prompt.reedsCutThemNeed");
        if (act) act.prompt += " · " + reedHint;
        else act = { kind: S.tools.knife ? "equipKnife" : "craftKnife", label: S.tools.knife ? phrase("prompt.takeKnife") : phrase("prompt.makeKnife"), prompt: reedHint,
          x: S.nearReed.x, z: S.nearReed.z, markerScale: 0.9 };
      }
      /* Whoever mows a path is not stopped by every tree beside it; G still offers the rest. */
      var grassSpot = !act || ["choose", "climb", "equipAxe", "equipHammer", "info"].indexOf(act.kind) >= 0 ? tallGrassAhead() : null;
      if (grassSpot) act = { kind: "cutGrass", spot: grassSpot, label: phrase("prompt.cutGrass"),
        prompt: S.tools.equipped === "sickle" ? phrase("prompt.cutTallGrassSickle") : S.tools.equipped === "machete" ? phrase("prompt.cutTallGrassMachete") : S.tools.equipped === "scythe" ? phrase("prompt.cutTallGrassScythe") : phrase("prompt.cutTallGrassKnife"),
        x: grassSpot.x, z: grassSpot.z, markerScale: grassSpot.r };
      act = huntAction() || fieldAction(act) || act;
      act = trenchAction(act) || act;
      act = frogAction(act, forward) || act;
      act = butterflyAction(act, forward) || act;
      /* The sector is the truth about where E and F act: a target outside
         it is no target, however near it stands. Sleeping where one stands
         and reeling in a cast line stay exempt - both happen here, not
         over there. With no act left, E swings into empty air. */
      if (act && ["sleep", "reel", "climbing", "stand"].indexOf(act.kind) < 0 &&
          !forward(act.x, act.z, act.kind === "smash" && act.boulder ? act.boulder.s * 0.92 : 0)) {
        act = null;
      }
      S.nearAction = act;
      updateActionSector(act, windfall);
      var climbChoice = !!(act && act.kind === "climbing" && game.climbing.climb &&
        (game.climbing.climb.surface.tree || game.climbing.climb.surface.ladder) && !game.climbing.climb.done && !game.climbing.climb.pick);
      var more = climbChoice || act && ["choose", "pitMenu", "climbing"].indexOf(act.kind) < 0 && (S.nearTree || S.nearNode || isPlantedAppleHole(S.nearHole) || wall || S.nearReed || act.kind === "sleep" || act.kind === "bake" || act.kind === "mine" || act.kind === "cutGrass" || act.kind === "fishTrap" || act.kind === "saltPan" || act.kind === "placeFishTrap" || act.kind === "door" && parts.aimed) && actionsHere().length > 1;
      $("btnMore").style.display = more ? "" : "none";
      /* Descending gets its own touch button; jump/rest make room for it. */
      $("btnDescend").style.display = climbChoice ? "flex" : "none";
      $("btnJump").style.display = game.climbing.climb ? "none" : "";
      $("btnRest").style.display = game.climbing.climb ? "none" : "";
      /* The keys as bound, not as printed in the texts: E in a prompt is
         the interact key, F the collect key, wherever they now sit. */
      var interactKey = InselAdventure.GameSettings.label(boundCode && boundCode("interact"));
      var collectKey = InselAdventure.GameSettings.label(boundCode && boundCode("collect"));
      function keyed(text) {
        return text ? text.replace("<b>E</b>", "<b>" + interactKey + "</b>")
          .replace("<b>F</b>", "<b>" + collectKey + "</b>") : text;
      }
      var collectable = isCollect(act);
      /* The stone pile under the hammer: E smashes it, F still collects. */
      var pileCollect = !!(act && act.kind === "smashStonePile");
      if (act) {
        setHtml(prompt, keyed(InselAdventure.hints(act.prompt,
          pileCollect && phrase("prompt.collectStonePile"),
          more && !climbChoice && phrase("prompt.otherAction"))));
        prompt.classList.toggle("show", !!act.prompt);
        setHtml(actBtn, (collectable ? phrase("prompt.action") : act.label) +
          " <small>" + interactKey + "</small>");
        actBtn.classList.toggle("ready", !collectable);
        if (collectBtn) {
          setHtml(collectBtn, (collectable ? act.label
            : pileCollect ? phrase("prompt.collectStone")
            : phrase("prompt.gather")) + " <small>" + collectKey + "</small>");
          collectBtn.classList.toggle("ready", collectable || pileCollect);
        }
        /* Autofocus marker: a small quiet dot at the selected target.
           With the mouse the centre dot aims instead, so no marker.
           Nothing to point at where the player already stands. */
        markerGoal.on = Math.hypot(act.x - S.px, act.z - S.pz) > 0.35;
        markerGoal.x = act.x; markerGoal.z = act.z;
        markerGoal.y = act.kind === "catchButterfly" ? act.y
          : act.kind === "sleep" && act.spot.ref
          ? act.spot.ref.floorY + 0.15
          : act.kind === "reel" || act.kind === "cast"
            ? waterLevelAt(act.x, act.z) + 0.07 : null;
      } else {
        prompt.classList.remove("show");
        setHtml(actBtn, (S.tools.equipped === "shovel" && S.tools.shovel ? phrase("prompt.dig") : phrase("prompt.action")) + " <small>" + interactKey + "</small>");
        actBtn.classList.remove("ready");
        if (collectBtn) {
          setHtml(collectBtn, phrase("prompt.gather") + " <small>" + collectKey + "</small>");
          collectBtn.classList.remove("ready");
        }
        markerGoal.on = false;
      }
    }

    return {
      setHtml, nearestInteract
    };
  }

  InselAdventure.InteractionPrompt = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.InteractionPrompt;
})(typeof window !== "undefined" ? window : globalThis);
