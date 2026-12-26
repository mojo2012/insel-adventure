/**
 * Insel Adventure - the choice menu (G) and the pit menu: everything that can be
 * done at this spot.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

  function create(game) {
    var {
      palmHabitatAt, isBirch, isTreeFruit, tallGrass, ITEMS, S, workshops, parts, craftContext, refreshFishTrapVisual, nearFishTrap, fishTrapSpot,
      placeFishTrap, collectFishTrap, repairFishTrap, takeFishTrap, initAudio, ICONS, closeOtherDialogs, dialogsChanged, costText, canAfford,
      equipTool, nearCampfire, craftItem, fuelText, toast, openBuildTab, partName, toggleDoor, openPartMenu, rockFaceHere, mineRock, pruneLeft,
      pruneBranches, collect, isPlantedAppleHole, plantedAppleTree, applesLeft, appleReserve, shakeAppleTree, fishing, actionBusy, absHours,
      barkStripsLeft, cutReed, tallGrassAhead, cutTallGrass, takeMatChoice, cutBark, isGiantTree, chopTree, holeAgeDays, pitWaterAmount, digSpot,
      digBlockReason, digHole, pitSite, plantFruit, digForWater, fillInPit, openSleepMenu, drinkDirect, fillVessel
    } = game;
    var $ = function (id) { return document.getElementById(id); };

    /* ================= Choice menu =================
       Several things to do in one place: at a dug pit, at a tree or, with G,
       wherever there is more than one action. While it is open
       the player stands still: movement keys are ignored, Esc/E, the
       close button, tapping outside or "Abbrechen" leave everything as
       it is, and number keys pick an enabled choice on desktop. */
    var choiceMenuIsOpen = false;
    var menuChoices = [];
    /** Making one thing here as a choice, or what is missing for it. */
    function recipeChoice(type) {
      var option = InselAdventure.BirchRules.recipeOption(type, craftContext()), recipe = option.recipe, place = InselAdventure.Catalogs.places[option.reason];
      var fuel = {}, desc;
      if (option.fuel) fuel[option.fuel] = 1;
      if (option.enabled) desc = InselAdventure.fillText(recipe.menu || recipe.desc, { fuel: costText(fuel), count: recipe.yield || 1 });
      else if (place) desc = place.need + ".";
      else if (option.reason === "fuel") desc = InselAdventure.fillText(recipe.fuelNeed || InselAdventure.Catalogs.work.fuelMissing, { fuel: fuelText(recipe) });
      else if (option.reason === "material") desc = recipe.material || phrase("actionMenu.missingMaterialsCost", { cost: costText(recipe.cost) });
      else desc = InselAdventure.fillText(ITEMS[recipe.requiresItem].missing, { name: recipe.label });
      return { icon: ICONS[type], title: recipe.title, desc: desc, enabled: option.enabled, run: function () { craftItem(type); } };
    }
    function choiceMenuOpen() { return choiceMenuIsOpen; }
    /** at: the place to look at; fill(wrap) sets title and text and adds the choices. */
    function openChoiceMenu(at, fill) {
      if (S.mode !== "playing" || S.sleeping) return;
      closeOtherDialogs("choice");
      choiceMenuIsOpen = true;
      Object.keys(game.input.keys).forEach(function (k) { game.input.keys[k] = false; });
      game.input.joyVec.x = 0; game.input.joyVec.y = 0;
      S.face = Math.atan2(at.x - S.px, at.z - S.pz);
      menuChoices = [];
      $("pitOptions").innerHTML = "";
      fill($("pitOptions"));
      $("pitPanel").setAttribute("aria-label", $("pitTitle").textContent);
      $("pitOverlay").classList.add("open");
      dialogsChanged();
    }
    function openPitMenu(hole) {
      if (hole) openChoiceMenu(hole, function (wrap) { fillPitMenu(wrap, hole); });
    }
    /** The shake choice for an apple tree, wild or planted. */
    function shakeChoice(target) {
      var left = applesLeft(target), reserve = appleReserve(target);
      return { icon: ICONS.apple, title: phrase("actionMenu.shakeTree"),
        desc: left > reserve
          ? phrase("actionMenu.shakeTrunkFewApples", { left })
          : left > 0
            ? phrase("actionMenu.applesLeftLeftThey", { left })
            : phrase("actionMenu.noApplesLeftUp"),
        enabled: left > reserve && S.stamina >= 2,
        run: function () { shakeAppleTree(target); } };
    }
    /** Everything that can be done right here, whatever is in the hand. */
    function actionsHere() {
      var list = [], node = S.nearNode, tree = S.nearTree, spot;
      if (game.climbing.climb || S.skid || S.resting || S.swimming || game.openCabinet || fishing.phase !== "idle" && fishing.phase) return list;
      if (node && node.type === "apple") list.push(shakeChoice(node.tree));
      else if (node) list.push({ icon: ICONS[node.type], title: InselAdventure.capital(phrase("prompt.verbItem", { item: ITEMS[node.type].label, verb: ITEMS[node.type].verb })), desc: phrase("actionMenu.lyingHangingWithinReach"), enabled: true, run: function () { collect(node); } });
      if (isPlantedAppleHole(S.nearHole) && S.nearHole.stage === "tree" &&
          holeAgeDays(S.nearHole) >= InselAdventure.PitRules.fruitInfo("apple").matureDays) {
        var ownTree = plantedAppleTree(S.nearHole);
        list.push(shakeChoice(ownTree));
        var ownSpot = game.climbing.plantedClimbSpot(S.nearHole);
        if (ownSpot) list.push({ icon: ICONS.hand, title: game.climbing.climbTitle(ownTree),
          desc: !ownSpot.surface.gear && S.stamina < 12 ? phrase("actionMenu.tooExhausted")
            : phrase("actionMenu.upTrunkIntoCrown"),
          enabled: S.stamina >= (ownSpot.surface.gear ? 3 : 12),
          run: function () { game.climbing.startClimb(ownSpot); } });
        list.push.apply(list, game.climbing.gearChoices(ownTree, ownSpot));
      }
      if (tree) {
        spot = game.climbing.treeClimbSpot(tree);
        if (spot) list.push({ icon: ICONS.hand, title: game.climbing.climbTitle(tree), desc: !spot.surface.gear && S.stamina < 12 ? phrase("actionMenu.tooExhausted") : tree.type === "apple" ? phrase("actionMenu.upTrunkIntoCrown") : phrase("actionMenu.upTrunkIntoCrownCosts"), enabled: S.stamina >= (spot.surface.gear ? 3 : 12), run: function () { game.climbing.startClimb(spot); } });
        list.push.apply(list, game.climbing.gearChoices(tree, spot));
        if (isBirch(tree)) {
          var strips = barkStripsLeft(tree);
          list.push({ icon: ICONS.knife, title: phrase("actionMenu.cutBirchBark"),
            desc: !S.tools.knife ? phrase("actionMenu.needKnife1Wood")
              : strips < 1 ? phrase("actionMenu.birchHasBeenStripped")
              : S.stamina < 3 ? phrase("actionMenu.tooExhausted")
              : phrase("actionMenu.peelOffStripBark", { strips }),
            enabled: S.tools.knife && strips >= 1 && S.stamina >= 3,
            run: function () { equipTool("knife", false); cutBark(tree); } });
        }
        /* Ancient giants are far too thick for the axe: only the bandsaw
           entry below is offered for them. */
        if (!isGiantTree(tree)) list.push({ icon: ICONS.axe, title: phrase("actionMenu.cutDown"), desc: !S.tools.axe ? phrase("actionMenu.needAxeKey") : S.stamina < 4 ? phrase("actionMenu.tooExhausted")
          : phrase("actionMenu.axeBlowsBlowsGo", { blows: tree.hp }), enabled: S.tools.axe && S.stamina >= 4,
          run: function () { equipTool("axe", false); chopTree(tree); } });
      if (tree && isGiantTree(tree)) {
        list.push({ icon: ICONS.bandsaw, title: phrase("actionMenu.cutDownBandSaw"),
          desc: S.tools.bandsaw
            ? phrase("actionMenu.ancientGiantTooThick")
            : phrase("actionMenu.ancientGiantTooThickAxe"),
          enabled: !!S.tools.bandsaw && S.stamina >= 8,
          run: function () { equipTool("bandsaw", false); chopTree(tree); } });
      }
      }
      if (S.nearReed) {
        var clump = S.nearReed;
        list.push({ icon: ICONS.reed, title: phrase("actionMenu.cutReeds"),
          desc: !S.tools.knife ? phrase("actionMenu.needKnife1Wood")
            : S.stamina < 2 ? phrase("actionMenu.tooExhausted") : phrase("actionMenu.knifeBuildingMaterialMat"),
          enabled: S.tools.knife && S.stamina >= 2, run: function () { cutReed(clump); } });
      }
      if (S.nearSleep && S.nearSleep.kind === "mat") {
        var bedroll = S.nearSleep;
        list.push({ icon: ICONS.mat, title: phrase("actionMenu.sleepMat"), desc: phrase("actionMenu.chooseHowLongNext"), enabled: true, run: function () { openSleepMenu(bedroll); } });
        list.push(takeMatChoice(bedroll.ref));
      } else if (S.nearSleep) {
        var sleepSpot = S.nearSleep;
        if (parts.aimed) list.push({ icon: ICONS.bed, title: phrase("actionMenu.sleep"), desc: phrase("actionMenu.chooseHowLongNext"), enabled: true, run: function () { openSleepMenu(sleepSpot); } });
      }
      if (parts.aimed) {
        var hit = parts.aimed, near = parts.nearestDoor(S.px, S.py, S.pz, S.face);
        if (near) list.push({ icon: "", title: near.piece.open ? phrase("actionMenu.closeDoor") : phrase("actionMenu.openDoor"), desc: "", enabled: true, run: function () { toggleDoor(near); } });
        list.push({ icon: ICONS.hammer, title: phrase("actionMenu.partMakeChanges", { part: partName(hit.piece) }), desc: phrase("actionMenu.upgradeTearDownHammer"), enabled: true, run: function () { openPartMenu(hit); } });
      }
      if (nearCampfire()) {
        InselAdventure.CookRules.possible(S.inv).forEach(function (type) {
          var inPan = InselAdventure.CookRules.needsPan(type), able = !inPan || S.inv.pan > 0, dish = InselAdventure.Catalogs.recipes[type];
          list.push({ icon: ICONS[type], title: dish.title,
            desc: able ? (dish.yield ? phrase("actionMenu.listYieldServingsHunger", { list: Object.keys(dish.cost).map(function (raw) { return dish.cost[raw] + "× " + ITEMS[raw].label; }).join(", "), yield: dish.yield, hunger: InselAdventure.CookRules.hunger(type) }) : phrase("actionMenu.listHungerHunger", { list: Object.keys(dish.cost).map(function (raw) { return dish.cost[raw] + "× " + ITEMS[raw].label; }).join(", "), hunger: InselAdventure.CookRules.hunger(type) }))
              : ITEMS.pan.missing,
            enabled: able, run: function () { craftItem(type); } });
        });
        list.push(recipeChoice("bread"));
        /* Glue is not made at once: the page of the book shows what it is for. */
        list.push(Object.assign(recipeChoice("birchGlue"), { enabled: true, run: function () { openBuildTab("supplies"); } }));
      }
      workshops.KINDS.filter(workshops.near).forEach(function (kind) {
        workshops.TABLE[kind].makes.forEach(function (type) { list.push(recipeChoice(type)); });
      });
      if (workshops.near("saltPan")) list.push(recipeChoice("saltedFish"), recipeChoice("saltedMeat"));
      var trapHere = nearFishTrap();
      if (trapHere) {
        InselAdventure.FishTrapRules.advance(trapHere, absHours());
        refreshFishTrapVisual(trapHere);
        var trapCatch = InselAdventure.FishTrapRules.totalCatch(trapHere);
        list.push({ icon: ICONS.fishTrap, title: phrase("actionMenu.emptyFishTrap"),
          desc: InselAdventure.FishTrapRules.isBroken(trapHere)
            ? phrase("actionMenu.wickerworkWornOutRepair")
            : trapCatch > 0
              ? phrase("actionMenu.trapCatchTrapCatch", { trapCatch })
              : phrase("actionMenu.nothingYetGiveFew"),
          enabled: trapCatch > 0,
          run: function () { collectFishTrap(trapHere); } });
        list.push({ icon: ICONS.reed, title: phrase("actionMenu.repairFishTrap"),
          desc: trapHere.durability >= InselAdventure.FishTrapRules.MAX_DURABILITY
            ? phrase("actionMenu.wickerworkStillGoodShape")
            : phrase("actionMenu.renewWickerwork2Reeds", { durability: trapHere.durability }),
          enabled: trapHere.durability < InselAdventure.FishTrapRules.MAX_DURABILITY &&
            canAfford(InselAdventure.FishTrapRules.REPAIR_COST),
          run: function () { repairFishTrap(trapHere); } });
        list.push({ icon: ICONS.hand, title: phrase("actionMenu.packUpFishTrap"),
          desc: InselAdventure.FishTrapRules.isBroken(trapHere)
            ? phrase("actionMenu.pullOutWornTrap")
            : phrase("actionMenu.pullOutTrapAlong"),
          enabled: true,
          run: function () { takeFishTrap(trapHere); } });
      } else if ((S.inv.fishTrap || 0) > 0 && fishTrapSpot().valid) {
        list.push({ icon: ICONS.fishTrap, title: phrase("actionMenu.setFishTrap"),
          desc: phrase("actionMenu.setShallowsThenCatches"),
          enabled: true,
          run: function () { placeFishTrap(); } });
      }
      var wall = game.climbing.climbSpot();
      if (wall && wall.surface.ladder) list.push({ icon: ICONS.ladder, title: wall.down ? phrase("actionMenu.climbDownLadder") : phrase("actionMenu.climbUpLadder"), desc: phrase("actionMenu.safeAlmostEffortless"), enabled: S.stamina >= 3, run: function () { game.climbing.startClimb(wall); } });
      else if (wall) list.push({ icon: ICONS.hand, title: wall.safe ? phrase("actionMenu.climbVines") : phrase("actionMenu.climbRockFace"), desc: wall.safe ? phrase("actionMenu.vinesHoldWellAlso") : phrase("actionMenu.gripSmootherSlowerClimb", { grip: InselAdventure.Climbing.ClimbRules.gripName(wall.surface.at().grip, false) }),
        enabled: S.stamina >= 12, run: function () { game.climbing.startClimb(wall); } });
      if (wall) list.push.apply(list, game.climbing.rockLadderChoices(wall));
      if (S.tools.hammer || S.tools.pickaxe) {
        var breaker = S.tools.pickaxe ? "pickaxe" : "hammer", faceHere = (function () {
          var keep = S.tools.equipped;
          S.tools.equipped = breaker;
          var f = rockFaceHere();
          S.tools.equipped = keep;
          return f;
        })();
        if (faceHere) list.push({ icon: ICONS[breaker], title: faceHere.fall ? phrase("actionMenu.clearRubble") : faceHere.ore ? phrase("actionMenu.mineOreVein") : phrase("actionMenu.mineRock"),
          desc: faceHere.fall ? phrase("actionMenu.openUpCollapsedTunnel") : faceHere.ore ? phrase("actionMenu.breakOreOutVein") : (breaker === "pickaxe" ? phrase("actionMenu.breakStoneRareFinds") : phrase("actionMenu.breakStoneRareFindsOut")),
          enabled: S.stamina >= 4,
          run: function () { equipTool(breaker, false); mineRock(faceHere); } });
      }
      if (tree && S.tools.machete) {
        var pruneN2 = pruneLeft(tree);
        list.push({ icon: ICONS.machete, title: phrase("actionMenu.cutOffBranches"),
          desc: pruneN2 < 1 ? phrase("actionMenu.treeHasBeenPruned")
            : phrase("actionMenu.cutOffBranchesMachete", { pruneN2 }),
          enabled: pruneN2 >= 1 && S.stamina >= 3,
          run: function () { equipTool("machete", false); pruneBranches(tree); } });
      }
      if ((S.tools.sickle || S.tools.machete) &&
          tallGrass.stands(S.px + Math.sin(S.face) * 1.6,
            S.pz + Math.cos(S.face) * 1.6, absHours())) {
        list.push({ icon: ICONS.grassTuft, title: phrase("actionMenu.clearTallGrass"),
          desc: phrase("actionMenu.cutPathSickleMachete"),
          enabled: S.stamina >= 3,
          run: function () {
            equipTool(S.tools.sickle ? "sickle" : "machete", false);
            var spot = tallGrassAhead();
            if (spot) cutTallGrass(spot);
          } });
      }
      if (S.tools.shovel && !tree && !S.nearHole) {
        var digReason = digBlockReason(digSpot());
        list.push({ icon: ICONS.shovel, title: phrase("actionMenu.digHole"),
          desc: digReason || (S.stamina < 8
            ? phrase("actionMenu.tooExhausted") : phrase("actionMenu.shovelCostsStamina")),
          enabled: !digReason && S.stamina >= 8,
          run: function () { equipTool("shovel", false); digHole(); } });
      }
      return list;
    }
    /** The choice of actions; with only one or none there is nothing to choose. */
    function openActionMenu() {
      if (S.mode !== "playing" || S.sleeping || actionBusy()) return;
      if (game.climbing.climb) { game.climbing.openClimbMenu(); return; }
      if (S.nearAction && S.nearAction.kind === "pitMenu") { openPitMenu(S.nearAction.hole); return; }
      var list = actionsHere(), at = S.nearTree || S.nearNode || S.nearHole;
      if (list.length < 2) { toast(phrase("actionMenu.nothingChooseRightNow")); return; }
      openChoiceMenu(at || { x: S.px + Math.sin(S.face), z: S.pz + Math.cos(S.face) }, function (wrap) {
        $("pitTitle").textContent = S.nearAction && S.nearAction.cooking ? phrase("actionMenu.campfire") : S.nearTree ? S.nearTree.label
          : isPlantedAppleHole(S.nearHole) ? phrase("actionMenu.appleTree") : phrase("actionMenu.chooseAction");
        $("pitSub").textContent = phrase("actionMenu.whatWouldLikeDo");
        list.concat({ title: phrase("actionMenu.cancel"), desc: phrase("actionMenu.noneTheseAfterAll"), enabled: true, run: function () {} }).forEach(function (choice) { wrap.appendChild(menuChoiceButton(choice)); });
      });
    }
    function closeChoiceMenu() {
      if (!choiceMenuIsOpen) return;
      choiceMenuIsOpen = false;
      menuChoices = [];
      $("pitOverlay").classList.remove("open");
      dialogsChanged();
    }
    function menuChoiceButton(choice) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pitOption";
      btn.disabled = !choice.enabled;
      var key = choice.enabled && menuChoices.length < 9 ? menuChoices.length + 1 : null;
      btn.innerHTML = (choice.icon || "") +
        '<span class="pitText"><b>' + choice.title + "</b>" +
        '<span class="pitDesc">' + choice.desc + "</span></span>" +
        (key ? '<span class="pitKey">' + key + "</span>" : "");
      if (choice.enabled) {
        menuChoices.push(choice.run);
        btn.addEventListener("click", function () {
          initAudio();
          var run = choice.run;
          closeChoiceMenu();
          run();
        });
      }
      return btn;
    }
    function fillPitMenu(wrap, hole) {
      function heading(text) {
        var h = document.createElement("div");
        h.className = "pitHeading";
        h.textContent = text;
        wrap.appendChild(h);
      }
      /* Every open pit can be filled in again, seep included; what
         stays is the brown patch of loose earth. */
      function fillInChoice() {
        var option = InselAdventure.PitRules.fillInOption(hole, {
          shovel: S.tools.shovel, stamina: S.stamina
        });
        heading(phrase("actionMenu.fillPit"));
        wrap.appendChild(menuChoiceButton({
          icon: ICONS.shovel,
          title: phrase("actionMenu.fillPit"),
          desc: option.reason === "shovel"
            ? phrase("actionMenu.needShovel")
            : option.reason === "stamina"
              ? phrase("actionMenu.tooExhaustedFillGet")
              : option.losesWater
                ? phrase("actionMenu.fillShovelCarefulWater")
                : phrase("actionMenu.fillShovelPatchBrown"),
          enabled: option.enabled,
          run: function () { fillInPit(hole); }
        }));
      }
      if (hole.water != null) {
        var amount = pitWaterAmount(hole);
        $("pitTitle").textContent = phrase("actionMenu.waterHole");
        $("pitSub").textContent = phrase("actionMenu.waterLevelDecimalMost", { decimal: InselAdventure.decimal(amount, 1), most: InselAdventure.PitRules.WATER_CAPACITY });
        heading(phrase("actionMenu.whatWouldLikeDo"));
        wrap.appendChild(menuChoiceButton({
          icon: ICONS.vessel,
          title: phrase("actionMenu.drink"),
          desc: amount < 1 ? phrase("actionMenu.almostEmptyWaitUntil")
            : S.thirst > 96 ? phrase("actionMenu.notThirsty")
            : phrase("actionMenu.takeSipFreshWater"),
          enabled: amount >= 1 && S.thirst <= 96,
          run: function () {
            drinkDirect({ kind: "seep", place: "seep", hole: hole, x: hole.x, z: hole.z });
          }
        }));
        wrap.appendChild(menuChoiceButton({
          icon: ICONS.vessel,
          title: phrase("actionMenu.fillDrinkingVessel"),
          desc: !S.vessel.owned ? phrase("actionMenu.dontHaveDrinkingVessel")
            : S.vessel.water >= 3 ? phrase("actionMenu.drinkingVesselAlreadyFull")
            : amount < 1 ? phrase("actionMenu.almostEmptyWaitUntil")
            : phrase("actionMenu.fillVesselMuchWater"),
          enabled: S.vessel.owned && S.vessel.water < 3 && amount >= 1,
          run: function () {
            fillVessel({ kind: "seep", place: "seep", hole: hole, x: hole.x, z: hole.z });
          }
        }));
      } else {
        $("pitTitle").textContent = phrase("actionMenu.hole");
        $("pitSub").textContent = phrase("actionMenu.depthLevelDepthMost", { depth: hole.depth || 1, most: InselAdventure.PitRules.MAX_DEPTH });
        heading(phrase("actionMenu.plantFruitFillHole"));
        var palmOk = palmHabitatAt(hole.x, hole.z);
        InselAdventure.PitRules.fruitOptions(S.inv, palmOk).filter(function (option) {
          /* Of the many kinds only those at hand; the first shows where to look. */
          return option.count > 0 || !isTreeFruit(option.type) || option.type === "apple";
        }).forEach(function (option) {
          var info = InselAdventure.PitRules.fruitInfo(option.type);
          var desc = option.reason === "none"
            ? (option.type === "apple" ? phrase("actionMenu.noneFirstGatherApples") : option.type === "berry" ? phrase("actionMenu.noneFirstPickBerries") : phrase("actionMenu.noneFirstGatherCoconuts"))
            : option.reason === "palmHabitat"
              ? phrase("actionMenu.palmOnlyGrowsBeach")
              : isTreeFruit(option.type)
                ? phrase("actionMenu.growsIntoOwnTree", { treeLabel: info.treeLabel, days: info.matureDays, plural: ITEMS[option.type].plural })
                : option.type === "berry"
                  ? phrase("actionMenu.growsIntoBerryBush")
                  : phrase("actionMenu.growsIntoPalmBeach");
          wrap.appendChild(menuChoiceButton({
            icon: ICONS[option.type],
            title: phrase("actionMenu.plantLabelPlantFill", { plantLabel: info.plantLabel, count: option.count }),
            desc: desc,
            enabled: option.enabled,
            run: function () { plantFruit(hole, option.type); }
          }));
        });
        heading(phrase("actionMenu.digWater"));
        var site = pitSite(hole, Math.min(InselAdventure.PitRules.MAX_DEPTH, (hole.depth || 1) + 1));
        var chance = InselAdventure.PitRules.waterChance(site);
        var hint = InselAdventure.PitRules.isSaltSite(site)
          ? phrase("actionMenu.beachWaterTurnsSalty")
          : chance >= 0.55 ? phrase("actionMenu.dampDeepSoilGood")
          : chance >= 0.3 ? phrase("actionMenu.groundMightYieldWater")
          : phrase("actionMenu.dryHighGroundPoor");
        wrap.appendChild(menuChoiceButton({
          icon: ICONS.shovel,
          title: phrase("actionMenu.digWater"),
          desc: !S.tools.shovel ? phrase("actionMenu.needShovel")
            : S.stamina < 8 ? phrase("actionMenu.tooExhaustedDigGet")
            : phrase("actionMenu.hintCostsStamina", { hint }),
          enabled: S.tools.shovel && S.stamina >= 8,
          run: function () { digForWater(hole); }
        }));
      }
      fillInChoice();
      wrap.appendChild(menuChoiceButton({
        icon: "",
        title: phrase("actionMenu.cancel"),
        desc: hole.water != null ? phrase("actionMenu.leaveWaterHole")
          : phrase("actionMenu.leaveHole"),
        enabled: true,
        run: function () {}
      }));
    }

    return {
      get menuChoices() { return menuChoices; }, choiceMenuOpen, openChoiceMenu, openPitMenu, actionsHere, openActionMenu, closeChoiceMenu,
      menuChoiceButton
    };
  }

  InselAdventure.ActionMenu = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.ActionMenu;
})(typeof window !== "undefined" ? window : globalThis);
