/**
 * Insel Adventure - what E does right now: finds what the player means and shows
 * the prompt, the button and the marker for it. ActionMenu carries it out.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(game) {
    var {
      waterLevelAt, isBirch, forestStreamer, treeGrid, reedBeds, seaLife, forage, ITEMS, nodes, controlHeading, markerGoal, hideActionSector,
      updateActionSector, places, S, workshops, parts, craftContext, refreshFishTrapVisual, nearFishTrap, fishTrapSpot, STORAGE_WORDS, TOOLS,
      nearCampfire, partName, placingAction, sitingAction, rockFaceHere, pruneLeft, bowAim, nearestAnimal, GAME_NAMES, gameAround, huntAction, stuckArrowNear,
      nutsLeft, isPlantedAppleHole, plantedAppleTree, applesLeft, appleReserve, nearestFallenApple, frogAction, butterflyAction, fishing, castSpot, nearestCabinet,
      absHours, nearestWindfall, nearestBoulder, barkStripsLeft, REED_REACH, tallGrassAhead, fieldAction, isGiantTree, holeAgeDays, holeFruitInfo,
      holeFruitReady, digSpot, digBlockReason, trenchAction, choiceMenuOpen, actionsHere, nearestSleepSpot, freshWaterNear, drinkContext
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
          label: spear ? "Werfen" : "Schießen",
          prompt: "Die weißen Punkte zeigen die Flugbahn, der Ring den Einschlag. " +
            (spear ? "Loslassen — Speer werfen"
              : "Loslassen — Pfeil abfeuern (" + (S.inv.arrow || 0) + " Pfeile)") +
            " · <b>Esc</b> — " + (spear ? "Speer" : "Bogen") + " senken",
          x: S.px, z: S.pz, markerScale: 1 };
      } else if (game.openCabinet) {
        act = { kind: "cabinet", cabinet: game.openCabinet, label: "Schließen",
          prompt: STORAGE_WORDS[game.openCabinet.kind].name + " ist offen — <b>E</b> oder <b>Esc</b> schließt " + STORAGE_WORDS[game.openCabinet.kind].it + " wieder.",
          x: game.openCabinet.x, z: game.openCabinet.z, markerScale: 1.8 };
      } else if (S.resting) {
        act = S.restingOn === "cart" ? { kind: "stand", label: "Aussteigen", prompt: "<b>W</b> / <b>S</b> — rollen · <b>E</b> — aussteigen", x: S.px, z: S.pz, markerScale: 1.6 } : { kind: "stand", label: "Aufstehen",
          prompt: "<b>X</b> — aufstehen (Ausdauer erholt sich im Sitzen am schnellsten)",
          x: S.px, z: S.pz, markerScale: 1.6 };
      } else if (game.climbing.climb) {
        var palm = game.climbing.climb.tree && game.climbing.climb.tree.type === "palm";
        var appleTree = game.climbing.climb.tree && game.climbing.climb.tree.type === "apple";
        var nuts = palm ? nutsLeft(game.climbing.climb.tree) : 0;
        var hanging = appleTree ? applesLeft(game.climbing.climb.tree) : 0;
        var atCrown = (palm || appleTree) && game.climbing.climb.surface.atCrown;
        act = palm ? { kind: "climbing",
          label: atCrown && nuts === 0 ? "Keine reifen Nüsse" : "Kokosnüsse ernten",
          x: S.px, z: S.pz, markerScale: 1,
          prompt: game.climbing.climb.done ? "" : atCrown
            ? (nuts > 0
              ? "<b>E</b>: Kokosnüsse ernten (noch " + nuts + " reife) · <b>S</b>: Hinunterklettern · <b>G</b>: Auswahl"
              : "<b>E</b>: Keine reifen Kokosnüsse · <b>S</b>: Hinunterklettern · <b>G</b>: Auswahl")
            : "<b>W</b>: Zur Krone klettern · <b>E</b>: Kokosnüsse ernten (erst in der Krone) · <b>S</b>: Hinunterklettern · <b>G</b>: Auswahl" }
        : appleTree ? { kind: "climbing",
          label: atCrown && hanging === 0 ? "Keine Äpfel mehr" : "Äpfel ernten",
          x: S.px, z: S.pz, markerScale: 1,
          prompt: game.climbing.climb.done ? "" : atCrown
            ? (hanging > 0
              ? "<b>E</b>: Äpfel ernten (noch " + hanging + " oben, alle auf einmal) · <b>S</b>: Hinunterklettern · <b>G</b>: Auswahl"
              : "<b>E</b>: Keine Äpfel mehr an diesem Baum · <b>S</b>: Hinunterklettern · <b>G</b>: Auswahl")
            : "<b>W</b>: Zur Krone klettern · <b>E</b>: Äpfel ernten (erst ganz oben in der Krone) · <b>S</b>: Hinunterklettern · <b>G</b>: Auswahl" }
        : game.climbing.climb.surface.ladder ? { kind: "climbing", label: "Rutschen", x: S.px, z: S.pz, markerScale: 1,
          prompt: game.climbing.climb.done ? "" : game.climbing.climb.surface.perched ? "Hier endet die Leiter. <b>G</b> — nächste Leiter ansetzen oder weiterklettern · <b>S</b> — hinunter"
            : "<b>W</b>/<b>S</b> — auf der Leiter hinauf und hinunter · <b>E</b> — hinunterrutschen" }
        : game.climbing.climb.surface.tree ? { kind: "climbing", label: "Rutschen", x: S.px, z: S.pz, markerScale: 1,
          prompt: game.climbing.climb.done ? "" : (game.climbing.climb.surface.perched ? "In der Krone kannst du verschnaufen. " : "<b>W</b>/<b>S</b> — klettern, <b>A</b>/<b>D</b> — um den Stamm, ") + "<b>E</b> — hinunterrutschen · <b>G</b> — Auswahl" }
        : { kind: "climbing", label: "Loslassen", x: S.px, z: S.pz, markerScale: 1,
          prompt: game.climbing.climb.fall || game.climbing.climb.done ? "" : "<b>W</b>/<b>S</b> — klettern, <b>A</b>/<b>D</b> — seitlich, <b>E</b> — loslassen" };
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
        act = { kind: "cart", label: "Einsteigen", prompt: "<b>E</b> — in die Lore steigen", x: S.px, z: S.pz, markerScale: 1 };
      } else if (find) {
        act = { kind: "find", find: find, label: find.verb ? find.verb[0].toUpperCase() + find.verb.slice(1) : find.relic.id === InselAdventure.RelicLog.FALL ? "Ansehen" : find.relic.loot || find.gate ? "Öffnen" : find.relic.stays ? "Ansehen" : "Nehmen",
          prompt: "<b>E</b> — " + find.relic.title + (find.verb ? " " + find.verb : find.relic.id === InselAdventure.RelicLog.FALL ? " ansehen" : find.relic.loot || find.gate ? " öffnen" : find.relic.stays ? " ansehen" : " nehmen"),
          x: S.px, z: S.pz, markerScale: 1 };
      } else if (game.siting && !S.swimming) {
        act = sitingAction();
      } else if (parts.chosen && !S.swimming) {
        act = placingAction();
      } else if (door && !(parts.aimed && parts.aimed.piece.type !== "door")) {
        /* With the hammer the piece looked at comes first, a door only when meant. */
        act = { kind: "door", door: door, label: door.piece.open ? "Tür schließen" : "Tür öffnen",
          prompt: "<b>E</b> — Tür " + (door.piece.open ? "schließen" : "öffnen"), x: S.px, z: S.pz, markerScale: 1 };
      } else if (wall && wall.surface.ladder) {
        act = { kind: "climb", spot: wall, label: wall.down ? "Hinuntersteigen" : "Hochsteigen", x: S.px, z: S.pz, markerScale: 1,
          prompt: "<b>E</b> — Leiter " + (wall.down ? "hinuntersteigen" : "hochsteigen") };
      } else if (wall && wall.safe) {
        act = { kind: "climb", spot: wall, label: wall.down ? "Hinunterklettern" : "Klettern", x: S.px, z: S.pz, markerScale: 1,
          prompt: (wall.down ? "<b>E</b> — an den Ranken hinunterklettern" : "<b>Gegen die Wand drücken</b> oder <b>E</b> — an den Ranken hochklettern") };
      } else if (S.nearCabinet) {
        var cabUsed = S.nearCabinet.storage.usedSlots();
        act = { kind: "cabinet", cabinet: S.nearCabinet, label: STORAGE_WORDS[S.nearCabinet.kind].name + " öffnen",
          prompt: "<b>E</b> — " + STORAGE_WORDS[S.nearCabinet.kind].name + " öffnen (" + cabUsed + "/" +
            S.nearCabinet.storage.slots + " Fächer belegt)",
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
        act = { kind: "furnace", furnace: furnaceHere, label: "Ziegel brennen",
          prompt: "<b>E</b> — Am Schmelzofen Ziegel brennen" +
            (brickOpt.enabled
              ? " (2 Lehm + " + (brickOpt.fuel === "coal" ? "1 Kohle = 2 Ziegel" : brickOpt.fuel === "charcoal" ? "1 Holzkohle = 3 Ziegel" : "1 Holz = 2 Ziegel") + ")"
              : brickOpt.reason === "fuel"
                ? " — dafür brauchst du 1 Holz, 1 Holzkohle oder 1 Kohle als Brennstoff"
                : " — dafür brauchst du 2 Lehm (beim Graben nahe Wasser)") +
            (furnaceHot ? " · Der Ofen glüht noch." : ""),
          x: furnaceHere.x, z: furnaceHere.z, markerScale: 1.9 };
      } else if (workshops.near("kiln") && !S.swimming) {
        var kilnHere = workshops.near("kiln");
        var charcoalOpt = InselAdventure.BirchRules.recipeOption("charcoal", {
          inv: S.inv, nearKiln: true
        });
        act = { kind: "kiln", kiln: kilnHere, label: "Holzkohle köhlern",
          prompt: "<b>E</b> — An der Köhlerei Holzkohle machen" +
            (charcoalOpt.enabled
              ? " (3 Holz = 2 Holzkohle, dauert eine Weile)"
              : " — dafür brauchst du 3 Holz") +
            (S.playTime < kilnHere.heatUntil ? " · Der Meiler raucht noch." : ""),
          x: kilnHere.x, z: kilnHere.z, markerScale: 2.1 };
      } else if (workshops.near("forge") && !S.swimming) {
        var forgeHere = workshops.near("forge");
        act = { kind: "forge", forge: forgeHere, label: "Schmiede öffnen",
          prompt: "<b>E</b> — An der Schmiede Erz schmelzen und Metallteile schmieden" +
            (S.playTime < forgeHere.heatUntil ? " · Die Esse glüht noch." : "") +
            " (Rezepte im Menü Versorgung)",
          x: forgeHere.x, z: forgeHere.z, markerScale: 2.2 };
      } else if (workshops.near("smokehouse") && !S.swimming) {
        var smokeHere = workshops.near("smokehouse");
        act = { kind: "smokehouse", smokehouse: smokeHere, label: "Räucherofen öffnen",
          prompt: "<b>E</b> — Am Räucherofen Fisch, Fleisch und Krebse räuchern" +
            (S.playTime < smokeHere.heatUntil ? " · Es raucht noch aus dem Schornstein." : "") +
            " (Rezepte im Menü Versorgung)",
          x: smokeHere.x, z: smokeHere.z, markerScale: 2.0 };
      } else if (workshops.near("saltPan") && !S.swimming) {
        var panHere = workshops.near("saltPan");
        var saltOpt = InselAdventure.BirchRules.recipeOption("salt", craftContext());
        act = { kind: "saltPan", saltPan: panHere, label: "Salz sieden",
          prompt: "<b>E</b> — An der Salzsiedepfanne Salz sieden" +
            (saltOpt.enabled
              ? " (Meerwasser + " + (saltOpt.fuel === "charcoal" ? "1 Holzkohle" : "1 Holz") + " = 2 Salz)"
              : saltOpt.reason === "sea"
                ? " — hier gibt es kein Meerwasser, die Pfanne muss nahe am Meer stehen"
                : " — dafür brauchst du 1 Holz oder 1 Holzkohle") +
            (S.playTime < panHere.heatUntil ? " · Die Pfanne dampft noch." : "") +
            " · <b>G</b> — Fisch und Fleisch salzen",
          x: panHere.x, z: panHere.z, markerScale: 2.0 };
      } else return undefined;
      return act;
    }
    /** Traps, rocks, arrows, beds and pieces of the base. */
    function workPrompt(here) {
      var { heading } = here;
      var act = null, pickaxe = S.tools.pickaxe && S.tools.equipped === "pickaxe", breaker = pickaxe ? "der Spitzhacke" : "dem Hammer";
      if (nearFishTrap()) {
        var trapNear = nearFishTrap();
        InselAdventure.FishTrapRules.advance(trapNear, absHours());
        refreshFishTrapVisual(trapNear);
        var trapTotal = InselAdventure.FishTrapRules.totalCatch(trapNear);
        act = { kind: "fishTrap", trap: trapNear,
          label: trapTotal > 0 ? "Reuse leeren" : "Fischreuse",
          prompt: InselAdventure.FishTrapRules.isBroken(trapNear)
            ? "<b>E</b> — Fischreuse: Das Geflecht ist abgenutzt und fängt nichts mehr. <b>G</b> — mit 2 Schilf und 1 Ast reparieren oder einpacken"
            : trapTotal > 0
              ? "<b>E</b> — Fischreuse leeren (" + trapTotal +
                (trapTotal > 1 ? " Stück drin" : " Stück drin") +
                ") · <b>G</b> — reparieren oder einpacken"
              : "<b>E</b> — Fischreuse: noch leer, sie fischt weiter. <b>G</b> — reparieren oder einpacken",
          x: trapNear.x, z: trapNear.z, markerScale: 1.0 };
      } else if ((pickaxe || S.tools.hammer && S.tools.equipped === "hammer") &&
          S.nearNode && S.nearNode.type === "stone" &&
          (!S.nearBoulder || InselAdventure.ActionSector.score(S.px, S.pz, heading, S.nearNode.x, S.nearNode.z, 0) <=
            InselAdventure.ActionSector.score(S.px, S.pz, heading, S.nearBoulder.x, S.nearBoulder.z, S.nearBoulder.s * 0.92))) {
        act = { kind: "smashStonePile", node: S.nearNode, label: "Steinhaufen zertrümmern",
          prompt: "<b>E</b> — Steinhaufen mit " + breaker + " zertrümmern",
          x: S.nearNode.x, z: S.nearNode.z, markerScale: 0.72 };
      } else if (S.nearBoulder) {
        var bd = S.nearBoulder;
        if (pickaxe || S.tools.hammer && S.tools.equipped === "hammer") {
          act = { kind: "smash", boulder: bd, label: "Zertrümmern",
            prompt: "<b>E</b> — Felsen mit " + breaker + " zertrümmern (noch " +
              bd.hitsLeft + (bd.hitsLeft === 1 ? " Schlag" : " Schläge") +
              ", je 1–3 Stein)",
            x: bd.x, z: bd.z, markerScale: 1.1 + bd.s * 0.75 };
        } else if (S.tools.hammer && !S.swimming) {
          act = { kind: "equipHammer", boulder: bd, label: "Hammer ausrüsten",
            prompt: "<b>3</b> — Hammer ausrüsten, dann den Felsen zertrümmern",
            x: bd.x, z: bd.z, markerScale: 1.1 + bd.s * 0.75 };
        } else {
          act = { kind: "info", boulder: bd, label: "Felsen",
            prompt: "<b>3</b> — Hammer ausrüsten, dann den Felsen zertrümmern",
            info: "Rüste den Hammer aus (Taste 3), dann kannst du große Felsen zertrümmern.",
            x: bd.x, z: bd.z, markerScale: 1.1 + bd.s * 0.75 };
        }
      } else if (game.thrownSpear && game.thrownSpear.stuck &&
          Math.hypot(game.thrownSpear.x - S.px, game.thrownSpear.z - S.pz) < 3.2) {
        act = { kind: "retrieveSpear", label: "Speer aufheben",
          prompt: "<b>E</b> — Speer wieder aufheben",
          x: game.thrownSpear.x, z: game.thrownSpear.z, markerScale: 0.8 };
      } else if (stuckArrowNear() && !S.swimming && !game.climbing.climb) {
        var stuckArrow = stuckArrowNear();
        act = { kind: "retrieveArrow", arrow: stuckArrow, label: "Pfeil aufheben",
          prompt: "<b>E</b> — Pfeil wieder aufheben",
          x: stuckArrow.x, z: stuckArrow.z, markerScale: 0.7 };
      } else if (rockFaceHere()) {
        var face = rockFaceHere();
        var spotHere = InselAdventure.MiningRules.spotNear(game.mineSpots, face.x, face.y, face.z);
        var tiredHere = spotHere && InselAdventure.MiningRules.exhausted(spotHere, absHours());
        act = { kind: "mine", face: face, label: face.fall ? "Geröll wegräumen" : face.ore ? "Ader abbauen" : "Felsen abbauen",
          prompt: face.fall ? "<b>E</b> — Geröll mit der Spitzhacke wegräumen (noch " + face.left + (face.left === 1 ? " Schlag)" : " Schläge)")
            : face.ore ? "<b>E</b> — " + ITEMS[face.ore].label + " aus der Ader schlagen" + (tiredHere ? " (fast leer, erholt sich in ein paar Tagen)" : "")
            : tiredHere
            ? "<b>E</b> — Felsen abbauen (diese Stelle ist ausgelaugt und erholt sich erst in ein paar Tagen) · <b>G</b> — andere Aktion"
            : "<b>E</b> — Felsen abbauen: Stein und seltene Funde aus der Felswand · <b>G</b> — andere Aktion",
          x: face.x, z: face.z, markerScale: 1.1 };
      } else if (S.nearSleep) {
        act = { kind: "sleep", spot: S.nearSleep,
          label: "Schlafen",
          prompt: "<b>E</b> — " + S.nearSleep.label +
            " schlafen: Wie lange möchtest du schlafen?",
          x: S.nearSleep.x, z: S.nearSleep.z, markerScale: 2.2 };
      } else if (parts.aimed) {
        act = { kind: "part", hit: parts.aimed, label: "Bauteil",
          prompt: "<b>E</b> — " + partName(parts.aimed.piece) + ": ausbauen oder abreißen · <b>3</b> — weiterbauen", x: S.px, z: S.pz, markerScale: 1 };
      } else return undefined;
      return act;
    }
    /** Apples in the grass and what grows in planted pits. */
    function plantedPrompt(here) {
      var { hole, fallen } = here;
      var act = null;
      if (fallen) {
        act = { kind: "fallenApple", apple: fallen, label: "Apfel aufheben",
          prompt: "<b>E</b> — Apfel aufheben",
          x: fallen.x, z: fallen.z, markerScale: 0.55 };
      } else if (hole && isPlantedAppleHole(hole) && hole.stage === "tree" &&
          holeAgeDays(hole) >= InselAdventure.PitRules.fruitInfo("apple").matureDays) {
        var own = plantedAppleTree(hole);
        var ownLeft = applesLeft(own), ownSpot = game.climbing.plantedClimbSpot(hole);
        if (ownLeft > appleReserve(own)) {
          act = { kind: "shakeApples", tree: own, label: "Baum schütteln",
            prompt: "<b>E</b> — Deinen Apfelbaum schütteln (noch " + ownLeft +
              " Äpfel oben, ein paar fallen herunter)",
            x: hole.x, z: hole.z, markerScale: 1.5 };
        } else if (ownLeft > 0 && ownSpot && S.tools.equipped === "hand") {
          act = { kind: "climb", spot: ownSpot, label: "Hochklettern",
            prompt: "Die restlichen " + ownLeft + " Äpfel sitzen zu fest zum " +
              "Schütteln — <b>E</b> — hochklettern und oben alle ernten",
            x: hole.x, z: hole.z, markerScale: 1.5 };
        } else if (ownLeft > 0) {
          act = { kind: "choose", label: "Aktion wählen",
            prompt: "Die restlichen " + ownLeft + " Äpfel sitzen zu fest zum " +
              "Schütteln — <b>G</b> — hochklettern und oben alle ernten",
            x: hole.x, z: hole.z, markerScale: 1.5 };
        } else {
          act = { kind: "info", hole: hole, label: "Dein Apfelbaum",
            prompt: "Dein Apfelbaum trägt gerade keine Äpfel — sie wachsen " +
              "über die nächsten Tage nach.",
            info: "Dein Apfelbaum trägt gerade keine Äpfel. Gepflückte Äpfel " +
              "wachsen über die nächsten Tage nach.",
            x: hole.x, z: hole.z, markerScale: 1.5 };
        }
      } else if (hole && holeFruitReady(hole)) {
        var harvestType = hole.fruit || "apple";
        act = { kind: "harvest", hole: hole,
          label: ITEMS[harvestType].plural + " ernten",
          prompt: "<b>E</b> — " + ITEMS[harvestType].plural + " ernten",
          x: hole.x, z: hole.z, markerScale: 1.5 };
      } else if (hole && hole.plantedAt == null) {
        /* Neutral prompt only: the choices appear in the pit menu. */
        act = { kind: "pitMenu", hole: hole, label: "Aktion wählen",
          prompt: "<b>E</b> — " + (hole.water != null ? "Wasserloch" : "Loch") +
            ": Aktion wählen",
          x: hole.x, z: hole.z, markerScale: 1.3 };
      } else return undefined;
      return act;
    }
    /** The rod, and what lies about to be picked up or cut. */
    function pickupPrompt(here) {
      var { windfall, seaPickup, foragePickup } = here;
      var act = null;
      if (fishing.phase === "bite") {
        act = { kind: "reel", label: "Jetzt einholen!",
          prompt: "<b>E</b> — Es beißt! Jetzt schnell einholen!",
          x: fishing.x, z: fishing.z, markerScale: 0.8 };
      } else if (fishing.phase === "waiting" || fishing.phase === "casting") {
        var seenFish = seaLife.visibleFishNear(fishing.x, fishing.z, 6.5);
        act = { kind: "reel", label: "Einholen",
          prompt: fishing.phase === "casting"
            ? "Angel fliegt …"
            : !(S.inv.worm > 0)
              ? "Ohne Köder beißt kein Fisch — grabe mit der Schaufel auf einer Wiese nach Regenwürmern. <b>E</b> holt die Angel ein."
              : (seenFish.count > 0
                ? "Fische sind beim Schwimmer und nibbeln am Regenwurm — warte, bis er tanzt, dann mit <b>E</b> einholen."
                : "Ruhiges Wasser beim Schwimmer, Regenwurm am Haken. <b>E</b> holt die Angel ein — bei sichtbaren Fischen beißt es öfter."),
          x: fishing.x, z: fishing.z, markerScale: 0.8 };
      } else if (seaPickup) {
        var seaLabel = ITEMS[seaPickup.type].label;
        act = { kind: "seaPickup", pickup: seaPickup,
          label: seaPickup.type === "fish" ? "Fisch fangen" : "Aufnehmen",
          prompt: "<b>E</b> — " + seaLabel +
            (seaPickup.type === "fish" ? " fangen" : " aufnehmen"),
          x: seaPickup.x, z: seaPickup.z, markerScale: 0.55 };
      } else if (foragePickup) {
        var forageLabel = ITEMS[foragePickup.type].label;
        act = { kind: "foragePickup", pickup: foragePickup, label: "Pflücken",
          prompt: "<b>E</b> — " + forageLabel + " pflücken" +
            (InselAdventure.ForageRules.isPoisonous(foragePickup.type) ? " (giftig — nicht essen!)" : ""),
          x: foragePickup.x, z: foragePickup.z, markerScale: 0.55 };
      } else if (S.nearReed && ((S.tools.knife && S.tools.equipped === "knife") ||
          (S.tools.sickle && S.tools.equipped === "sickle"))) {
        act = { kind: "cutReed", clump: S.nearReed, label: "Schilf schneiden",
          prompt: S.tools.equipped === "sickle"
            ? "<b>E</b> — Schilf mit der Sichel schneiden (mehr Ertrag)"
            : "<b>E</b> — Schilf schneiden",
          x: S.nearReed.x, z: S.nearReed.z, markerScale: 0.9 };
      } else if (S.diving) {
        act = { kind: "diveSearch", label: "Am Grund suchen",
          prompt: "<b>E</b> — am Grund suchen. Sichtbare Muscheln, Seesterne und Krebse findest du fast sicher, sonst nur selten etwas. <b>Leertaste</b> — auftauchen.",
          x: S.px, z: S.pz, markerScale: 1.1 };
      } else if (windfall && (!S.nearTree || windfall.reach < Math.hypot(S.nearTree.x - S.px, S.nearTree.z - S.pz) - 0.6)) {
        var withSaw = S.tools.saw && S.tools.equipped === "saw";
        var withAxe = S.tools.axe && S.tools.equipped === "axe";
        var canCut = withSaw || withAxe;
        act = { kind: canCut ? "cutUp" : "equipSaw", windfall: windfall, tree: windfall.tree,
          label: canCut ? (withSaw ? "Sägen" : "Zerlegen") : "Säge ausrüsten",
          x: windfall.x, z: windfall.z, markerScale: 0.9,
          prompt: canCut
            ? "<b>E</b> — " + windfall.label + (withSaw ? " sägen" : " zerlegen") +
              " (noch " + windfall.left + (windfall.left === 1 ? " Stück" : " Stücke") +
              (withSaw ? ")" : "; Säge <b>6</b> gibt mehr Holz)")
            : "<b>6</b> — Säge ausrüsten (oder Axt <b>1</b>), dann den liegenden Stamm zerlegen" };
      } else return undefined;
      return act;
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
          act = { kind: "shakeApples", tree: appleTarget, label: "Baum schütteln",
            prompt: "<b>E</b> — Apfelbaum schütteln (noch " + hangingLeft +
              " Äpfel oben, ein paar fallen herunter)",
            x: S.nearNode.x, z: S.nearNode.z, markerScale: 1.1 };
        } else if (trunkSpot && S.tools.equipped === "hand") {
          act = { kind: "climb", spot: trunkSpot, label: "Hochklettern",
            prompt: "Die restlichen " + hangingLeft + " Äpfel sitzen zu fest " +
              "zum Schütteln — <b>E</b> — hochklettern und oben alle ernten",
            x: S.nearNode.x, z: S.nearNode.z, markerScale: 1.1 };
        } else {
          act = { kind: "choose", label: "Aktion wählen",
            prompt: "Die restlichen " + hangingLeft + " Äpfel sitzen zu fest " +
              "zum Schütteln — <b>G</b> — hochklettern und oben alle ernten",
            x: S.nearNode.x, z: S.nearNode.z, markerScale: 1.1 };
        }
      } else if (S.nearNode) {
        var item = ITEMS[S.nearNode.type];
        act = { kind: "collect", node: S.nearNode,
          label: item.verb === "pflücken" ? "Pflücken" : "Sammeln",
          prompt: "<b>E</b> — " + item.label + " " + item.verb,
          x: S.nearNode.x, z: S.nearNode.z,
          markerScale: S.nearNode.type === "berry" ? 1.25 : 0.72 };
      } else if (S.nearTree) {
        /* The hand decides: the axe fells, the empty hand climbs, with any other
           tool one has to choose. */
        var t = S.nearTree, trunk = game.climbing.treeClimbSpot(t);
        if (S.tools.machete && S.tools.equipped === "machete") {
          var pruneN = pruneLeft(t);
          act = pruneN >= 1
            ? { kind: "prune", tree: t, label: "Äste abschneiden",
                prompt: "<b>E</b> — " + t.label + ": Äste mit der Machete abschneiden (noch " +
                  pruneN + " Mal, Baum bleibt stehen)",
                x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 }
            : { kind: "info", tree: t, label: t.label,
                prompt: t.label + " ist ausgelichtet — die Äste wachsen in ein paar Tagen nach.",
                info: "Dieser Baum ist ausgelichtet. Die Äste wachsen in ein paar Tagen nach.",
                x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
        } else if (isBirch(t) && S.tools.knife && S.tools.equipped === "knife") {
          var strips = barkStripsLeft(t);
          act = strips >= 1
            ? { kind: "cutBark", tree: t, label: "Rinde schneiden",
                prompt: "<b>E</b> — " + t.label + ": Birkenrinde schneiden (noch " +
                  strips + (strips === 1 ? " Streifen" : " Streifen") + ")",
                x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 }
            : { kind: "info", tree: t, label: t.label,
                prompt: t.label + " ist abgeschält — die Rinde wächst in wenigen Tagen nach.",
                info: "Diese Birke ist abgeschält. Die Rinde wächst in wenigen Tagen nach.",
                x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
        } else if (isGiantTree(t) && S.tools.bandsaw && S.tools.equipped === "bandsaw") {
          act = { kind: "chop", tree: t, label: "Mit Bandsäge fällen",
            prompt: "<b>E</b> — " + t.label + " mit der Bandsäge fällen (noch " +
              Math.max(1, Math.ceil(t.hp / InselAdventure.GiantTreeRules.BANDSAW_DAMAGE)) +
              " Durchgänge, viel Ausdauer)",
            x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
        } else if (isGiantTree(t) &&
            ["axe", "saw", "machete"].indexOf(S.tools.equipped) >= 0) {
          act = { kind: "giantInfo", tree: t, label: t.label,
            prompt: t.label + " ist ein uralter Riese — viel zu dick für " +
              TOOLS[S.tools.equipped].label + ". Nur die Bandsäge kommt durch " +
              "(<b>Q</b> durchwechseln). <b>E</b> für Details.",
            x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
        } else if (S.tools.axe && S.tools.equipped === "axe") {
          act = { kind: "chop", tree: t, label: "Fällen",
            prompt: "<b>E</b> — " + t.label + " fällen (noch " + t.hp +
              (t.hp === 1 ? " Schlag" : " Schläge") + ")",
            x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
        } else if (trunk && S.tools.equipped === "hand") {
          act = { kind: "climb", spot: trunk, label: game.climbing.climbTitle(t), prompt: "<b>E</b> — " + t.label + (trunk.surface.gear ? ": " + game.climbing.climbTitle(t) : " hochklettern"),
            x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
        } else if (trunk) {
          act = { kind: "choose", label: "Aktion wählen", prompt: "<b>E</b> — " + t.label + ": Aktion wählen",
            x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
        } else if (S.tools.axe && !S.swimming) {
          act = { kind: "equipAxe", tree: t, label: "Axt ausrüsten",
            prompt: "<b>1</b> — Axt ausrüsten, dann " + t.label + " fällen",
            x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
        } else {
          act = { kind: "craftAxe", tree: t, label: "Axt herstellen",
            prompt: "Für diesen Baum brauchst du eine Axt (Taste <b>B</b>).",
            x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
        }
      } else if (hole) {
        var age = holeAgeDays(hole);
        var fruitInfo = holeFruitInfo(hole);
        var info = age < fruitInfo.matureDays
          ? fruitInfo.ownLabel + " wächst. " +
            ITEMS[hole.fruit || "apple"].plural + " trägt " +
            fruitInfo.pronoun +
            " in " + Math.max(1, Math.ceil(fruitInfo.matureDays - age)) + " Tagen."
          : isPlantedAppleHole(hole)
            ? fruitInfo.ownLabel + " trägt gerade keine Äpfel — sie wachsen " +
              "über die nächsten Tage nach. Schütteln bringt ein paar " +
              "herunter, oben in der Krone erntest du alle übrigen."
            : fruitInfo.ownLabel + " trägt " +
              (fruitInfo.regrowHours > 24 ? "in 2 Tagen" : "morgen") +
              " wieder " + ITEMS[hole.fruit || "apple"].plural + ".";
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
          act = { kind: "choose", cooking: true, label: "Kochen", prompt: "<b>E</b> — Am Lagerfeuer grillen und kochen",
            x: fire.x, z: fire.z, markerScale: 1.6 };
        } else if (meals.length) {
          act = { kind: "bake", meal: meals[0], label: InselAdventure.Catalogs.recipes[meals[0]].label,
            prompt: "<b>E</b> — Am Lagerfeuer " + (meals[0] === "bread" ? "Brot backen (2 Mehl)" : InselAdventure.CookRules.DISHES[meals[0]].title),
            x: fire.x, z: fire.z, markerScale: 1.6 };
        } else act = { kind: "glue", label: "Birkenkleber",
          prompt: "<b>E</b> — Am Lagerfeuer Birkenkleber herstellen" +
            (glueOpt.enabled ? " (2 Birkenrinde im Tongefäß)"
              : glueOpt.reason === "vessel" ? " — dafür brauchst du ein Tongefäß aus 3 Lehm"
              : " — dafür brauchst du 2 Birkenrinde"),
          x: fire.x, z: fire.z, markerScale: 1.6 };
      } else if ((S.inv.fishTrap || 0) > 0 && S.tools.equipped === "hand" &&
          !S.swimming && fishTrapSpot().valid) {
        var trapSpotHere = fishTrapSpot();
        act = { kind: "placeFishTrap", label: "Reuse auslegen",
          prompt: "<b>E</b> — Fischreuse hier im Flachwasser auslegen" +
            (trapSpotHere.quality > 1.2
              ? ". Da sind Fische zu sehen — gute Stelle!"
              : trapSpotHere.habitat === "sea"
                ? ". Im Meer fängt sie Fische und Krebse."
                : ". Sie fängt dann von selbst Fische."),
          x: trapSpotHere.x, z: trapSpotHere.z, markerScale: 0.9 };
      } else if (castSpot()) {
        var castSeen = seaLife.visibleFishNear(
          S.px + Math.sin(controlHeading()) * 10, S.pz + Math.cos(controlHeading()) * 10, 7);
        act = { kind: "cast", label: "Angel auswerfen",
          prompt: "<b>E</b> — Angel auswerfen" + (!(S.inv.worm > 0)
            ? ". Aber ohne Köder beißt kein Fisch: Grabe erst mit der Schaufel auf einer Wiese nach Regenwürmern."
            : " (Regenwurm als Köder, " + S.inv.worm + " dabei)" + (castSeen.count > 0
              ? ". Da sind Fische im Wasser — gute Stelle!"
              : ". Keine Fische zu sehen — hier beißt es seltener.")),
          x: S.px + Math.sin(controlHeading()) * 9, z: S.pz + Math.cos(controlHeading()) * 9,
          markerScale: 0.9 };
      } else if (waterAct === "fill") {
        act = { kind: "fill", src: fresh, label: "Gefäß füllen",
          prompt: "<b>E</b> — Trinkgefäß " + fresh.label + " füllen",
          x: fresh.x, z: fresh.z, markerScale: 1.7 };
      } else if (waterAct === "drink") {
        act = { kind: "drink", src: fresh, label: "Trinken",
          prompt: "<b>E</b> — " + fresh.label + " trinken" +
            (S.vessel.owned && S.vessel.water < 3
              ? " · <b>R</b> — Trinkgefäß füllen" : ""),
          x: fresh.x, z: fresh.z, markerScale: 1.7 };
      } else if (wall) {
        act = { kind: "climb", spot: wall, label: "Klettern", x: S.px, z: S.pz, markerScale: 1, prompt: "<b>Gegen die Wand drücken</b> oder <b>E</b> — Felswand hochklettern (" + InselAdventure.Climbing.ClimbRules.gripName(wall.surface.at().grip, false) + ", Absturzgefahr!)" };
      } else if (waterAct === "saltDrink") {
        /* Neutral drink action only: no seawater hint until the player
           actually selects it (see saltWaterHint). */
        act = { kind: "saltDrink", label: "Trinken",
          prompt: "<b>E</b> — trinken",
          x: S.px, z: S.pz, markerScale: 1.7 };
      } else if (S.swimming) {
        act = { kind: "info", label: "Tauchen",
          prompt: "<b>C</b> gedrückt halten — tauchen und am Grund Muscheln, Seesterne und Krebse suchen. <b>Leertaste</b> — auftauchen.",
          info: "Halte C gedrückt, um zu tauchen. Achte auf deine Luft!",
          x: S.px, z: S.pz, markerScale: 1.4 };
      } else return undefined;
      return act;
    }
    /** Nothing here: what the tool in hand could do. */
    function toolPrompt() {
      var act = null;
      if (S.tools.bow && S.tools.equipped === "bow" && !S.swimming) {
        act = { kind: "shoot", label: "Zielen",
          prompt: "<b>E</b> halten — Bogen spannen: die Kamera rückt zur Seite, weiße Punkte zeigen, wo der Pfeil einschlägt (" +
            (S.inv.arrow || 0) + " Pfeile). Loslassen schießt.",
          x: S.px, z: S.pz, markerScale: 1 };
      } else if (S.tools.spear && S.tools.equipped === "spear" && !S.swimming && !game.thrownSpear) {
        var prey = nearestAnimal(2.8, true);
        act = prey
          ? { kind: "thrustSpear", animal: prey, label: "Zustoßen",
              prompt: "<b>E</b> — mit dem Speer zustoßen",
              x: (prey.brain || prey).x, z: (prey.brain || prey).z, markerScale: 0.9 }
          : (function () {
              var target = InselAdventure.Hunt.pick({ x: S.px, y: S.py, z: S.pz }, controlHeading(), "spear", gameAround());
              return target
                ? { kind: "throwSpear", label: "Speer werfen",
                    prompt: "<b>E</b> halten — Speer werfen: " + GAME_NAMES[target.kind] + ", " +
                      Math.round(Math.hypot(target.x - S.px, target.z - S.pz)) +
                      " m. Die Kamera rückt zur Seite, weiße Punkte zeigen, wo er einschlägt; Loslassen wirft.",
                    x: target.x, z: target.z, markerScale: 1.1 }
                : { kind: "throwSpear", label: "Speer werfen",
                    prompt: "<b>E</b> halten — Speer werfen (danach wieder aufheben). Die Kamera rückt zur Seite, weiße Punkte zeigen, wo er einschlägt; Loslassen wirft.",
                    x: S.px, z: S.pz, markerScale: 1 };
            })();
      } else if (S.tools.trowel && S.tools.equipped === "trowel" && !S.swimming) {
        var small = digSpot("trowel");
        act = { kind: "trowelDig", label: "Klein graben",
          prompt: "<b>E</b> — mit der Handschaufel klein graben (Lehm suchen, wenig Ausdauer; großes Loch nur mit Schaufel <b>2</b>)",
          x: small.x, z: small.z, markerScale: 0.45 };
      } else if (S.tools.shovel && S.tools.equipped === "shovel") {
        var spot = digSpot();
        var digReason = digBlockReason(spot);
        act = digReason
          ? { kind: "info", label: "Graben", prompt: digReason, info: digReason,
              x: spot.x, z: spot.z, markerScale: 1.05 }
          : { kind: "dig", label: "Graben",
              prompt: "<b>E</b> — Loch graben · <b>2</b> — Graben ziehen",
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
      var prompt = $("prompt"), actBtn = $("btnAct");
      if (S.mode !== "playing" || S.sleeping || S.inventoryOpen || choiceMenuOpen()) {
        prompt.classList.remove("show"); markerGoal.on = false;
        hideActionSector();
        actBtn.classList.remove("ready");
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
      var act = null;
      [busyPrompt, doorPrompt, workshopPrompt, workPrompt, plantedPrompt, pickupPrompt, treePrompt, waterPrompt, toolPrompt].some(function (prompts) {
        var found = prompts(here);
        if (found !== undefined) act = found;
        return found !== undefined;
      });
      if (S.nearReed && (!act || act.kind === "fill" || act.kind === "drink")) {
        /* Reeds stand where one drinks: mention them, but leave the water first. */
        var reedHint = S.tools.knife ? "<b>5</b> — Messer nehmen und Schilf schneiden" : "Schilf: zum Schneiden brauchst du ein Messer (Taste <b>B</b>)";
        if (act) act.prompt += " · " + reedHint;
        else act = { kind: S.tools.knife ? "equipKnife" : "craftKnife", label: S.tools.knife ? "Messer nehmen" : "Messer herstellen", prompt: reedHint,
          x: S.nearReed.x, z: S.nearReed.z, markerScale: 0.9 };
      }
      /* Whoever mows a path is not stopped by every tree beside it; G still offers the rest. */
      var grassSpot = !act || ["choose", "climb", "equipAxe", "equipHammer", "info"].indexOf(act.kind) >= 0 ? tallGrassAhead() : null;
      if (grassSpot) act = { kind: "cutGrass", spot: grassSpot, label: "Gras schneiden",
        prompt: "<b>E</b> — hohes Gras " +
          (S.tools.equipped === "sickle" ? "mit der Sichel" :
           S.tools.equipped === "machete" ? "mit der Machete" :
           S.tools.equipped === "scythe" ? "mit der Sense" : "mit dem Messer") +
          " schneiden (Grasbüschel sammeln, Weg wird frei)",
        x: grassSpot.x, z: grassSpot.z, markerScale: grassSpot.r };
      act = huntAction() || fieldAction(act) || act;
      act = trenchAction(act) || act;
      act = frogAction(act, forward) || act;
      act = butterflyAction(act, forward) || act;
      /* The sector is the truth about where E acts: a target outside it
         is no target, however near it stands. Sleeping where one stands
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
      if (act) {
        setHtml(prompt, act.prompt + (more && !climbChoice ? " · <b>G</b> — andere Aktion" : ""));
        prompt.classList.toggle("show", !!act.prompt);
        setHtml(actBtn, act.label + " <small>E</small>");
        actBtn.classList.add("ready");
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
        setHtml(actBtn, (S.tools.equipped === "shovel" && S.tools.shovel ? "Graben" : "Sammeln") + " <small>E</small>");
        actBtn.classList.remove("ready");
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
