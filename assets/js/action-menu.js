/**
 * Insel Adventure - the choice menu (G) and the pit menu: everything that can be
 * done at this spot.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(game) {
    var {
      palmHabitatAt, isBirch, isTreeFruit, tallGrass, ITEMS, S, workshops, parts, craftContext, refreshFishTrapVisual, nearFishTrap, fishTrapSpot,
      placeFishTrap, collectFishTrap, repairFishTrap, takeFishTrap, initAudio, ICONS, closeOtherDialogs, dialogsChanged, costText, canAfford,
      equipTool, nearCampfire, craftItem, PAN_NEEDED, toast, openBuildTab, partName, toggleDoor, openPartMenu, rockFaceHere, mineRock, pruneLeft,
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
      return { icon: ICONS.apple, title: "Baum schütteln",
        desc: left > reserve
          ? "Den Stamm schütteln: ein paar Äpfel fallen herunter, jedes Mal " +
            "weniger. Alle bekommst du vom Boden nie (noch " + left +
            " Äpfel oben). Kostet etwas Ausdauer."
          : left > 0
            ? "Die restlichen " + left + " Äpfel sitzen zu fest zum " +
              "Schütteln — die erntest du oben in der Krone."
            : "Keine Äpfel mehr oben — sie wachsen über die nächsten Tage nach.",
        enabled: left > reserve && S.stamina >= 2,
        run: function () { shakeAppleTree(target); } };
    }
    /** Everything that can be done right here, whatever is in the hand. */
    function actionsHere() {
      var list = [], node = S.nearNode, tree = S.nearTree, spot;
      if (game.climbing.climb || S.skid || S.resting || S.swimming || game.openCabinet || fishing.phase !== "idle" && fishing.phase) return list;
      if (node && node.type === "apple") list.push(shakeChoice(node.tree));
      else if (node) list.push({ icon: ICONS[node.type], title: ITEMS[node.type].label + " " + ITEMS[node.type].verb, desc: "Liegt oder hängt in Reichweite.", enabled: true, run: function () { collect(node); } });
      if (isPlantedAppleHole(S.nearHole) && S.nearHole.stage === "tree" &&
          holeAgeDays(S.nearHole) >= InselAdventure.PitRules.fruitInfo("apple").matureDays) {
        var ownTree = plantedAppleTree(S.nearHole);
        list.push(shakeChoice(ownTree));
        var ownSpot = game.climbing.plantedClimbSpot(S.nearHole);
        if (ownSpot) list.push({ icon: ICONS.hand, title: game.climbing.climbTitle(ownTree),
          desc: !ownSpot.surface.gear && S.stamina < 12 ? "Dafür bist du zu erschöpft."
            : "Den Stamm hinauf bis in die Krone und oben mit E alle " +
              "übrigen Äpfel ernten. Kostet Ausdauer.",
          enabled: S.stamina >= (ownSpot.surface.gear ? 3 : 12),
          run: function () { game.climbing.startClimb(ownSpot); } });
        list.push.apply(list, game.climbing.gearChoices(ownTree, ownSpot));
      }
      if (tree) {
        spot = game.climbing.treeClimbSpot(tree);
        if (spot) list.push({ icon: ICONS.hand, title: game.climbing.climbTitle(tree), desc: !spot.surface.gear && S.stamina < 12 ? "Dafür bist du zu erschöpft." : tree.type === "apple" ? "Den Stamm hinauf bis in die Krone und oben mit E alle übrigen Äpfel ernten. Kostet Ausdauer." : "Den Stamm hinauf bis in die Krone. Kostet Ausdauer.", enabled: S.stamina >= (spot.surface.gear ? 3 : 12), run: function () { game.climbing.startClimb(spot); } });
        list.push.apply(list, game.climbing.gearChoices(tree, spot));
        if (isBirch(tree)) {
          var strips = barkStripsLeft(tree);
          list.push({ icon: ICONS.knife, title: "Birkenrinde schneiden",
            desc: !S.tools.knife ? "Dafür brauchst du ein Messer (1 Holz, 1 Stein — Taste B)."
              : strips < 1 ? "Diese Birke ist abgeschält — die Rinde wächst in wenigen Tagen nach."
              : S.stamina < 3 ? "Dafür bist du zu erschöpft."
              : "Mit dem Messer einen Streifen Rinde lösen (noch " + strips +
                (strips === 1 ? " Streifen" : " Streifen") + "). Kostet Ausdauer.",
            enabled: S.tools.knife && strips >= 1 && S.stamina >= 3,
            run: function () { equipTool("knife", false); cutBark(tree); } });
        }
        /* Ancient giants are far too thick for the axe: only the bandsaw
           entry below is offered for them. */
        if (!isGiantTree(tree)) list.push({ icon: ICONS.axe, title: "Fällen", desc: !S.tools.axe ? "Dafür brauchst du eine Axt (Taste B)." : S.stamina < 4 ? "Dafür bist du zu erschöpft."
          : "Mit der Axt, noch " + tree.hp + (tree.hp === 1 ? " Schlag." : " Schläge."), enabled: S.tools.axe && S.stamina >= 4,
          run: function () { equipTool("axe", false); chopTree(tree); } });
      if (tree && isGiantTree(tree)) {
        list.push({ icon: ICONS.bandsaw, title: "Mit Bandsäge fällen",
          desc: S.tools.bandsaw
            ? "Dieser uralte Riese ist zu dick für Axt, Säge und Machete — nur die Bandsäge kommt durch, Durchgang für Durchgang."
            : "Dieser uralte Riese ist zu dick für Axt, Säge und Machete. Stelle eine Bandsäge her (3 Holz, 2 Äste, 2 Eisenerz).",
          enabled: !!S.tools.bandsaw && S.stamina >= 8,
          run: function () { equipTool("bandsaw", false); chopTree(tree); } });
      }
      }
      if (S.nearReed) {
        var clump = S.nearReed;
        list.push({ icon: ICONS.reed, title: "Schilf schneiden",
          desc: !S.tools.knife ? "Dafür brauchst du ein Messer (1 Holz, 1 Stein — Taste B)."
            : S.stamina < 2 ? "Dafür bist du zu erschöpft." : "Mit dem Messer. Baumaterial, zum Beispiel für eine Matte.",
          enabled: S.tools.knife && S.stamina >= 2, run: function () { cutReed(clump); } });
      }
      if (S.nearSleep && S.nearSleep.kind === "mat") {
        var bedroll = S.nearSleep;
        list.push({ icon: ICONS.mat, title: "Auf der Matte schlafen", desc: "Dauer im nächsten Schritt wählen.", enabled: true, run: function () { openSleepMenu(bedroll); } });
        list.push(takeMatChoice(bedroll.ref));
      } else if (S.nearSleep) {
        var sleepSpot = S.nearSleep;
        if (parts.aimed) list.push({ icon: ICONS.bed, title: "Schlafen", desc: "Dauer im nächsten Schritt wählen.", enabled: true, run: function () { openSleepMenu(sleepSpot); } });
      }
      if (parts.aimed) {
        var hit = parts.aimed, near = parts.nearestDoor(S.px, S.py, S.pz, S.face);
        if (near) list.push({ icon: "", title: near.piece.open ? "Tür schließen" : "Tür öffnen", desc: "", enabled: true, run: function () { toggleDoor(near); } });
        list.push({ icon: ICONS.hammer, title: partName(hit.piece) + " bearbeiten", desc: "Mit dem Hammer ausbauen oder abreißen.", enabled: true, run: function () { openPartMenu(hit); } });
      }
      if (nearCampfire()) {
        var glueOption = InselAdventure.BirchRules.recipeOption("birchGlue", {
          inv: S.inv, nearFire: true
        });
        InselAdventure.CookRules.possible(S.inv).forEach(function (type) {
          var inPan = InselAdventure.CookRules.needsPan(type), able = !inPan || S.inv.pan > 0, dish = InselAdventure.Catalogs.recipes[type];
          list.push({ icon: ICONS[type], title: InselAdventure.CookRules.DISHES[type].title,
            desc: able ? Object.keys(dish.cost).map(function (raw) { return dish.cost[raw] + "× " + ITEMS[raw].label; }).join(", ") + (dish.yield ? " für " + dish.yield + " Portionen" : "") + " · Hunger +" + InselAdventure.CookRules.hunger(type) + "."
              : PAN_NEEDED,
            enabled: able, run: function () { craftItem(type); } });
        });
        list.push({ icon: ICONS.bread, title: "Brot backen", desc: S.inv.flour >= 2 ? "Aus 2 Mehl über dem Feuer." : "Dafür brauchst du 2 Mehl (je 3 Körner — Taste B, Versorgung).",
          enabled: S.inv.flour >= 2, run: function () { craftItem("bread"); } });
        list.push({ icon: ICONS.birchGlue, title: "Birkenkleber herstellen",
          desc: glueOption.enabled
            ? "2 Birkenrinde im Tongefäß über dem Feuer ausschmelzen."
            : glueOption.reason === "vessel"
              ? "Dafür brauchst du ein Tongefäß (3 Lehm — Taste B, Versorgung)."
              : "Dafür brauchst du 2 Birkenrinde von einer Birke (Messer, Taste 5).",
          enabled: true,
          run: function () { openBuildTab("supplies"); } });
      }
      if (workshops.near("furnace")) {
        var brickOption = InselAdventure.BirchRules.recipeOption("brick", {
          inv: S.inv, nearFurnace: true
        });
        list.push({ icon: ICONS.brick, title: "Ziegel brennen",
          desc: brickOption.enabled
            ? "2 Lehm mit " + (brickOption.fuel === "coal" ? "1 Kohle" : "1 Holz") +
              " im Schmelzofen zu 2 Ziegeln brennen."
            : brickOption.reason === "fuel"
              ? "Dafür brauchst du 1 Holz oder 1 Kohle als Brennstoff."
              : "Dafür brauchst du 2 Lehm (beim Graben nahe Fluss oder See).",
          enabled: brickOption.enabled,
          run: function () { craftItem("brick"); } });
      }
      if (workshops.near("kiln")) {
        var charcoalOption = InselAdventure.BirchRules.recipeOption("charcoal", {
          inv: S.inv, nearKiln: true
        });
        list.push({ icon: ICONS.charcoal, title: "Holzkohle köhlern",
          desc: charcoalOption.enabled
            ? "3 Holz im Meiler zu 2 Holzkohle verkohlen lassen."
            : "Dafür brauchst du 3 Holz.",
          enabled: charcoalOption.enabled,
          run: function () { craftItem("charcoal"); } });
      }
      if (workshops.near("forge")) {
        ["ironBar", "copperBar", "metalParts", "pan"].forEach(function (type) {
          var forgeOption = InselAdventure.BirchRules.recipeOption(type, {
            inv: S.inv, nearForge: true
          });
          list.push({ icon: ICONS[type],
            title: InselAdventure.Catalogs.recipes[type].label +
              (type === "metalParts" || type === "pan" ? " schmieden" : " schmelzen"),
            desc: forgeOption.enabled
              ? InselAdventure.Catalogs.recipes[type].desc
              : forgeOption.reason === "fuel"
                ? "Dafür brauchst du 1 Holzkohle oder 1 Kohle — Holz wird nicht heiß genug."
                : "Dir fehlt Material: " + costText(InselAdventure.Catalogs.recipes[type].cost) + ".",
            enabled: forgeOption.enabled,
            run: function () { craftItem(type); } });
        });
      }
      if (workshops.near("smokehouse")) {
        ["smokedFish", "smokedMeat", "smokedCrab"].forEach(function (type) {
          var smokeOption = InselAdventure.BirchRules.recipeOption(type, {
            inv: S.inv, nearSmokehouse: true
          });
          list.push({ icon: ICONS[type],
            title: InselAdventure.Catalogs.recipes[type].label + " räuchern",
            desc: smokeOption.enabled
              ? InselAdventure.Catalogs.recipes[type].desc
              : smokeOption.reason === "fuel"
                ? "Dafür brauchst du 1 Holz oder 1 Holzkohle für den Rauch."
                : "Dir fehlt Material: " + costText(InselAdventure.Catalogs.recipes[type].cost) + ".",
            enabled: smokeOption.enabled,
            run: function () { craftItem(type); } });
        });
      }
      if (workshops.near("saltPan")) {
        var saltOption = InselAdventure.BirchRules.recipeOption("salt", craftContext());
        list.push({ icon: ICONS.salt, title: "Salz sieden",
          desc: saltOption.enabled
            ? "Meerwasser mit " + (saltOption.fuel === "charcoal" ? "1 Holzkohle" : "1 Holz") +
              " in der Pfanne zu 2 Salz einkochen."
            : saltOption.reason === "sea"
              ? "Hier gibt es kein Meerwasser — die Pfanne muss nahe am Meer stehen."
              : "Dafür brauchst du 1 Holz oder 1 Holzkohle zum Einkochen.",
          enabled: saltOption.enabled,
          run: function () { craftItem("salt"); } });
        ["saltedFish", "saltedMeat"].forEach(function (type) {
          var saltedOption = InselAdventure.BirchRules.recipeOption(type, { inv: S.inv });
          list.push({ icon: ICONS[type],
            title: InselAdventure.Catalogs.recipes[type].label + " herstellen",
            desc: saltedOption.enabled
              ? InselAdventure.Catalogs.recipes[type].desc
              : "Dir fehlt Material: " + costText(InselAdventure.Catalogs.recipes[type].cost) + ".",
            enabled: saltedOption.enabled,
            run: function () { craftItem(type); } });
        });
      }
      var trapHere = nearFishTrap();
      if (trapHere) {
        InselAdventure.FishTrapRules.advance(trapHere, absHours());
        refreshFishTrapVisual(trapHere);
        var trapCatch = InselAdventure.FishTrapRules.totalCatch(trapHere);
        list.push({ icon: ICONS.fishTrap, title: "Fischreuse leeren",
          desc: InselAdventure.FishTrapRules.isBroken(trapHere)
            ? "Das Geflecht ist abgenutzt — erst reparieren, dann fängt sie wieder."
            : trapCatch > 0
              ? trapCatch + (trapCatch > 1 ? " Stück sind" : " Stück ist") +
                " in der Reuse. Leeren und gleich weiterfischen lassen."
              : "Noch nichts drin. Lass ihr ein paar Stunden Zeit.",
          enabled: trapCatch > 0,
          run: function () { collectFishTrap(trapHere); } });
        list.push({ icon: ICONS.reed, title: "Fischreuse reparieren",
          desc: trapHere.durability >= InselAdventure.FishTrapRules.MAX_DURABILITY
            ? "Das Geflecht ist noch ganz in Ordnung."
            : "Mit 2 Schilf und 1 Ast das Geflecht erneuern (noch " +
              trapHere.durability + " Leerungen haltbar).",
          enabled: trapHere.durability < InselAdventure.FishTrapRules.MAX_DURABILITY &&
            canAfford(InselAdventure.FishTrapRules.REPAIR_COST),
          run: function () { repairFishTrap(trapHere); } });
        list.push({ icon: ICONS.hand, title: "Fischreuse einpacken",
          desc: InselAdventure.FishTrapRules.isBroken(trapHere)
            ? "Abgenutzte Reuse herausholen; die Äste bleiben brauchbar."
            : "Reuse samt Fang herausholen und mitnehmen.",
          enabled: true,
          run: function () { takeFishTrap(trapHere); } });
      } else if ((S.inv.fishTrap || 0) > 0 && fishTrapSpot().valid) {
        list.push({ icon: ICONS.fishTrap, title: "Fischreuse auslegen",
          desc: "Hier im Flachwasser auslegen — sie fängt dann von selbst. Schwimmer und Stange markieren die Stelle.",
          enabled: true,
          run: function () { placeFishTrap(); } });
      }
      var wall = game.climbing.climbSpot();
      if (wall && wall.surface.ladder) list.push({ icon: ICONS.ladder, title: wall.down ? "Leiter hinuntersteigen" : "Leiter hochsteigen", desc: "Sicher und fast ohne Anstrengung.", enabled: S.stamina >= 3, run: function () { game.climbing.startClimb(wall); } });
      else if (wall) list.push({ icon: ICONS.hand, title: wall.safe ? "An den Ranken klettern" : "Felswand hochklettern", desc: wall.safe ? "Die Ranken halten gut. Geht auch von selbst: einfach gegen die Wand drücken." : "Hier: " + InselAdventure.Climbing.ClimbRules.gripName(wall.surface.at().grip, false) + ". Je glatter, desto langsamer und desto eher rutschst du ab. Geht auch von selbst: einfach gegen die Wand drücken.",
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
        if (faceHere) list.push({ icon: ICONS[breaker], title: faceHere.fall ? "Geröll wegräumen" : faceHere.ore ? "Erzader abbauen" : "Felsen abbauen",
          desc: faceHere.fall ? "Mit der Spitzhacke den eingestürzten Stollen öffnen." : faceHere.ore ? "Mit der Spitzhacke Erz aus der Ader schlagen." : "Mit " + (breaker === "pickaxe" ? "der Spitzhacke" : "dem Hammer") + " Stein und seltene Funde aus der Felswand schlagen. Risse bleiben, ausgelaugte Stellen erholen sich über Tage.",
          enabled: S.stamina >= 4,
          run: function () { equipTool(breaker, false); mineRock(faceHere); } });
      }
      if (tree && S.tools.machete) {
        var pruneN2 = pruneLeft(tree);
        list.push({ icon: ICONS.machete, title: "Äste abschneiden",
          desc: pruneN2 < 1 ? "Dieser Baum ist ausgelichtet — die Äste wachsen nach."
            : "Mit der Machete Äste abschneiden, ohne den Baum zu fällen (noch " + pruneN2 + " Mal).",
          enabled: pruneN2 >= 1 && S.stamina >= 3,
          run: function () { equipTool("machete", false); pruneBranches(tree); } });
      }
      if ((S.tools.sickle || S.tools.machete) &&
          tallGrass.stands(S.px + Math.sin(S.face) * 1.6,
            S.pz + Math.cos(S.face) * 1.6, absHours())) {
        list.push({ icon: ICONS.grassTuft, title: "Hohes Gras freischneiden",
          desc: "Mit Sichel oder Machete einen Weg freischneiden und Grasbüschel sammeln.",
          enabled: S.stamina >= 3,
          run: function () {
            equipTool(S.tools.sickle ? "sickle" : "machete", false);
            var spot = tallGrassAhead();
            if (spot) cutTallGrass(spot);
          } });
      }
      if (S.tools.shovel && !tree && !S.nearHole) {
        var digReason = digBlockReason(digSpot());
        list.push({ icon: ICONS.shovel, title: "Loch graben",
          desc: digReason || (S.stamina < 8
            ? "Dafür bist du zu erschöpft." : "Mit der Schaufel. Kostet Ausdauer."),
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
      if (list.length < 2) { toast("Hier gibt es gerade nichts auszuwählen."); return; }
      openChoiceMenu(at || { x: S.px + Math.sin(S.face), z: S.pz + Math.cos(S.face) }, function (wrap) {
        $("pitTitle").textContent = S.nearAction && S.nearAction.cooking ? "Am Lagerfeuer" : S.nearTree ? S.nearTree.label
          : isPlantedAppleHole(S.nearHole) ? "Dein Apfelbaum" : "Aktion wählen";
        $("pitSub").textContent = "Was möchtest du tun?";
        list.concat({ title: "Abbrechen", desc: "Doch nichts davon.", enabled: true, run: function () {} }).forEach(function (choice) { wrap.appendChild(menuChoiceButton(choice)); });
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
        heading("Grube zuschütten");
        wrap.appendChild(menuChoiceButton({
          icon: ICONS.shovel,
          title: "Grube zuschütten",
          desc: option.reason === "shovel"
            ? "Dafür brauchst du eine Schaufel."
            : option.reason === "stamina"
              ? "Du bist zu erschöpft zum Zuschütten — ruhe dich aus."
              : option.losesWater
                ? "Mit der Schaufel zuschütten. Achtung: Das Wasserloch und sein Wasser sind dann weg — eine braune Erdfläche bleibt. Kostet Ausdauer."
                : "Mit der Schaufel zuschütten. Eine braune Erdfläche bleibt, wo das Loch war. Kostet Ausdauer.",
          enabled: option.enabled,
          run: function () { fillInPit(hole); }
        }));
      }
      if (hole.water != null) {
        var amount = pitWaterAmount(hole);
        $("pitTitle").textContent = "Wasserloch";
        $("pitSub").textContent = "Wasserstand: " +
          amount.toFixed(1).replace(".", ",") + " von " +
          InselAdventure.PitRules.WATER_CAPACITY + " Schluck. Es füllt sich langsam " +
          "wieder — ein Brunnen gibt mehr her.";
        heading("Was möchtest du tun?");
        wrap.appendChild(menuChoiceButton({
          icon: ICONS.vessel,
          title: "Trinken",
          desc: amount < 1 ? "Fast leer — warte, bis es sich wieder füllt."
            : S.thirst > 96 ? "Du bist nicht durstig."
            : "Einen Schluck frisches Wasser trinken.",
          enabled: amount >= 1 && S.thirst <= 96,
          run: function () {
            drinkDirect({ kind: "seep", label: "am Wasserloch", hole: hole, x: hole.x, z: hole.z });
          }
        }));
        wrap.appendChild(menuChoiceButton({
          icon: ICONS.vessel,
          title: "Trinkgefäß füllen",
          desc: !S.vessel.owned ? "Du hast noch kein Trinkgefäß (aus 1 Kokosnuss, Taste B)."
            : S.vessel.water >= 3 ? "Dein Trinkgefäß ist schon voll (3/3)."
            : amount < 1 ? "Fast leer — warte, bis es sich wieder füllt."
            : "So viel Wasser ins Gefäß füllen, wie da ist.",
          enabled: S.vessel.owned && S.vessel.water < 3 && amount >= 1,
          run: function () {
            fillVessel({ kind: "seep", label: "am Wasserloch", hole: hole, x: hole.x, z: hole.z });
          }
        }));
      } else {
        $("pitTitle").textContent = "Loch";
        $("pitSub").textContent = "Tiefe: Stufe " + (hole.depth || 1) + " von " +
          InselAdventure.PitRules.MAX_DEPTH + ". Was möchtest du mit dem Loch tun?";
        heading("Frucht einsetzen und zugraben");
        var palmOk = palmHabitatAt(hole.x, hole.z);
        InselAdventure.PitRules.fruitOptions(S.inv, palmOk).filter(function (option) {
          /* Of the many kinds only those at hand; the first shows where to look. */
          return option.count > 0 || !isTreeFruit(option.type) || option.type === "apple";
        }).forEach(function (option) {
          var info = InselAdventure.PitRules.fruitInfo(option.type);
          var desc = option.reason === "none"
            ? "Keine dabei — sammle zuerst " +
              (option.type === "apple" ? "Äpfel, anderes Obst oder Nüsse von einem Baum."
                : option.type === "berry" ? "Beeren von einem Strauch."
                : "Kokosnüsse unter einer Palme.")
            : option.reason === "palmHabitat"
              ? "Eine Palme wächst nur am Strand, nicht hier."
              : isTreeFruit(option.type)
                ? "Wächst zum " + info.treeLabel + ": trägt nach " + info.matureDays + " Tagen " + ITEMS[option.type].plural + "."
                : option.type === "berry"
                  ? "Wächst zum Beerenstrauch: Beeren nach 2 Tagen."
                  : "Wächst zur Palme am Strand: Kokosnüsse nach 6 Tagen.";
          wrap.appendChild(menuChoiceButton({
            icon: ICONS[option.type],
            title: info.plantLabel + " einsetzen und zugraben (" + option.count + " dabei)",
            desc: desc,
            enabled: option.enabled,
            run: function () { plantFruit(hole, option.type); }
          }));
        });
        heading("Nach Wasser graben");
        var site = pitSite(hole, Math.min(InselAdventure.PitRules.MAX_DEPTH, (hole.depth || 1) + 1));
        var chance = InselAdventure.PitRules.waterChance(site);
        var hint = InselAdventure.PitRules.isSaltSite(site)
          ? "Am Strand wird das Wasser salzig und nicht trinkbar."
          : chance >= 0.55 ? "Feuchter, tiefer Boden — gute Aussichten auf Grundwasser."
          : chance >= 0.3 ? "Der Boden könnte Wasser hergeben."
          : "Trockener oder hoher Boden — schlechte Aussichten.";
        wrap.appendChild(menuChoiceButton({
          icon: ICONS.shovel,
          title: "Nach Wasser graben",
          desc: !S.tools.shovel ? "Dafür brauchst du eine Schaufel."
            : S.stamina < 8 ? "Du bist zu erschöpft zum Graben — ruhe dich aus."
            : hint + " Kostet Ausdauer.",
          enabled: S.tools.shovel && S.stamina >= 8,
          run: function () { digForWater(hole); }
        }));
      }
      fillInChoice();
      wrap.appendChild(menuChoiceButton({
        icon: "",
        title: "Abbrechen",
        desc: hole.water != null ? "Das Wasserloch lassen, wie es ist."
          : "Das Loch lassen, wie es ist.",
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
