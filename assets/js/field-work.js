/**
 * Insel Adventure - reeds, tall grass, fields and grain, and soft ground under the feet.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(THREE, game) {
    var {
      lava, mulberry, H, SPAWN, TERRAIN_SIZE, waterDepthAt, groundH, groundSlope, scene, tire, photoScans, groundTex, siteTaken, writeEntry, collisionGrid,
      reedBeds, addWind, sampleGround, tallGrassAt, tallGrass, grassClearings, tallGrassView, raisedFloorAt, softGround, controlHeading, places,
      oldPaths, S, BUILDINGS, tone, noiseBurst, sfx, equipTool, toast, refreshHUD, bumpChip, beginAction, absHours, chipBurst
    } = game;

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
    function cutReed(clump) {
      if (!clump || reedBeds.isCut(clump.id)) return;
      if (!S.tools.knife) {
        toast("Zum Schilfschneiden brauchst du ein Messer (1 Holz, 1 Stein — Taste B).");
        sfx.denied();
        return;
      }
      if (S.stamina < 2) {
        toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
        sfx.denied();
        return;
      }
      if (S.tools.equipped !== "knife") equipTool("knife", false);
      beginAction("cut", { x: clump.x, z: clump.z, r: 0.2 }, function () {
        var got = reedBeds.cut(clump.id, absHours());
        if (!got) return;
        showReeds([clump]);
        tire(2);
        S.inv.reed = (S.inv.reed || 0) + got;
        bumpChip("reed");
        noiseBurst(0.18, 3200, 0.14);
        chipBurst(clump.x, groundH(clump.x, clump.z) + 0.7, clump.z, 0xa8b060, 9, 1.2, 1.4);
        var need = BUILDINGS.mat.cost.reed;
        toast("+" + got + " Schilf" + (S.inv.reed < need ? " — für eine Matte brauchst du " + need + " (du hast " + S.inv.reed + ")."
          : " (" + S.inv.reed + ") — genug für eine Matte, Taste B."));
        refreshHUD();
        game.saving.saveGame("action");
      });
    }
    /* ================= Cutting tall grass ================= */
    /** Where the next stroke of the tool in hand would cut tall grass, or null. */
    function tallGrassAhead() {
      var tool = InselAdventure.TallGrass.TOOLS[S.tools.equipped];
      if (!tool || S.swimming || game.climbing.climb) return null;
      var d = 0.5 + tool.radius, heading = controlHeading();
      var x = S.px + Math.sin(heading) * d, z = S.pz + Math.cos(heading) * d;
      return tallGrass.stands(x, z, absHours()) ? { x: x, z: z, r: tool.radius } : null;
    }
    function cutTallGrass(spot) {
      var tool = InselAdventure.TallGrass.TOOLS[S.tools.equipped];
      if (!tool) return;
      if (S.stamina < tool.stamina) {
        toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
        sfx.denied();
        return;
      }
      var toolName = S.tools.equipped;
      beginAction(toolName === "scythe" ? "mow" : toolName === "knife" ? "cut" : "swing",
          { x: spot.x, z: spot.z, r: 0.3, stay: true }, function () {
        var area = tallGrass.cut(spot.x, spot.z, tool.radius, absHours());
        if (!area) return;
        tallGrassView.replant(spot.x, spot.z, tool.radius);
        tire(tool.stamina);
        noiseBurst(0.18, 3200, 0.14);
        chipBurst(spot.x, groundH(spot.x, spot.z) + 0.6, spot.z, 0xb0a860, 12, 1.4, 1.5);
        var got = Math.max(1, Math.round(area / (toolName === "sickle" ? 2.2 : 3.2)));
        S.inv.grassTuft = (S.inv.grassTuft || 0) + got;
        bumpChip("grassTuft");
        var extra = "";
        if (toolName === "machete" && Math.random() < 0.3) {
          S.inv.branch = (S.inv.branch || 0) + 1;
          bumpChip("branch");
          extra = " und +1 Ast";
        }
        toast("+" + got + " Grasbüschel" + extra +
          " — der Weg durchs hohe Gras ist frei. Es wächst in ein paar Tagen nach.");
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
      farm: farm, heightAt: groundH, map: groundTex.sand, soil: photoScans && photoScans.surfaces.get(THREE, "soil"),
      wind: function (material) { return addWind(material, 0.05, 1.0, true); }
    });
    scene.add(farmView.group);
    /** What can be done with the ground or grain ahead; act: what E would do otherwise. */
    function fieldAction(act) {
      if (S.swimming || game.climbing.climb || S.resting || !S.grounded) return null;
      var now = absHours(), tool = InselAdventure.Farm.TOOLS[S.tools.equipped], hoe = S.tools.equipped === "hoe";
      var yields = ["choose", "climb", "equipAxe", "craftAxe", "equipHammer", "info", "cutGrass", "drink", "fill", "saltDrink"];
      if (tool || hoe) yields.push("foragePickup");   // flowers are ploughed in or mown
      if (act && yields.indexOf(act.kind) < 0) return null;
      var heading = controlHeading(), fx = Math.sin(heading), fz = Math.cos(heading), found;
      if (tool) {
        var d = 0.4 + tool.radius;
        found = farm.ripeNear(S.px + fx * d, S.pz + fz * d, tool.radius, now);
        if (found) return { kind: "reap", found: found, label: "Ernten", prompt: "<b>E</b> — Getreide ernten", x: S.px + fx * d, z: S.pz + fz * d, markerScale: tool.radius };
      }
      var spot = farm.spotAt(S.px + fx * 1.35, S.pz + fz * 1.35), info = { kind: "info", x: spot.x, z: spot.z, markerScale: 0.9 };
      function tell(label, text) { info.label = label; info.prompt = info.info = text; return info; }
      if (spot.cell) {
        var grown = InselAdventure.Farm.growth(spot.cell, now);
        if (grown === null) {
          return S.inv.grain > 0
            ? { kind: "sow", spot: spot, label: "Säen", prompt: "<b>E</b> — Körner säen (du hast " + S.inv.grain + ")", x: spot.x, z: spot.z, markerScale: 0.9 }
            : tell("Feld", "Umgeackert. Zum Säen brauchst du Körner — aus wildem Getreide oder alten Tonkrügen.");
        }
        if (grown < 1) {
          var left = Math.max(1, Math.ceil(InselAdventure.Farm.hoursLeft(spot.cell, now)));
          return tell("Getreide", "Das Getreide wächst — reif in " + (left > 24 ? "etwa " + Math.round(left / 24 * 2) / 2 + " Tagen." : left + (left === 1 ? " Stunde." : " Stunden.")).replace(".5", ",5"));
        }
      }
      if (!tool && (found = farm.ripeNear(S.px + fx, S.pz + fz, 1.2, now))) {
        if (act && act.kind !== "info") return null;
        return { kind: S.tools.scythe ? "equipScythe" : "info", label: S.tools.scythe ? "Sense nehmen" : "Reifes Getreide", x: found.x, z: found.z, markerScale: 0.9,
          prompt: S.tools.scythe ? "<b>E</b> — Sense nehmen und Getreide ernten" : "Reifes Getreide: zum Ernten brauchst du eine Sense (Taste <b>B</b>)",
          info: "Zum Ernten brauchst du eine Sense (3 Holz, 2 Stein — Taste B)." };
      }
      if (!hoe) return null;
      var why = tillBlockReason(spot);
      return why ? tell("Umackern", why)
        : { kind: "till", spot: spot, label: "Umackern", prompt: "<b>E</b> — Boden umackern", x: spot.x, z: spot.z, markerScale: 0.9 };
    }
    function tillBlockReason(spot) {
      if (places.floorAt(S.px, S.pz, S.py) !== null || raisedFloorAt(S.px, S.pz, S.py) !== null) return "Hier ist kein Erdboden.";
      if (groundSlope(spot.x, spot.z) > 0.38) return "Hier ist es zu steil für ein Feld.";
      if (lava.plan.bare(spot.x, spot.z)) return "Hier wächst nichts — der Boden ist nur Asche und Lavagestein.";
      if (groundH(spot.x, spot.z) < 2.4 || groundH(spot.x, spot.z) > H(100)) return "Hier wächst kein Getreide — suche dir eine Wiese.";
      if (farm.cells.size >= InselAdventure.Farm.MOST) return "Mehr Felder kannst du nicht bestellen.";
      var why = game.pits.digBlockReason(spot);
      return why && why.replace("zum Graben", "für ein Feld").replace("graben.", "ackern.");
    }
    function tooTiredFor(cost) {
      if (S.stamina >= cost) return false;
      toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
      sfx.denied();
      return true;
    }
    function tillField(spot) {
      if (tooTiredFor(2.5)) return;
      beginAction("hoe", { x: spot.x, z: spot.z, r: 0, stay: true }, function () {
        if (tillBlockReason(spot) || !farm.till(spot.x, spot.z, absHours())) return;
        tire(2.5);
        sfx.dig();
        chipBurst(spot.x, groundH(spot.x, spot.z) + 0.2, spot.z, 0x5d4226, 14, 1.8, 2.0);
        if (!S.announced.field) {
          S.announced.field = true;
          toast(S.inv.grain > 0 ? "Umgeackert. Mit E säst du jetzt ein Korn." : "Umgeackert. Körner findest du in wildem Getreide auf der Wiese und in alten Tonkrügen.");
        }
        refreshHUD();
        game.saving.saveGame("action");
      });
    }
    function sowField(spot) {
      if (!(S.inv.grain > 0)) return;
      beginAction("plant", { x: spot.x, z: spot.z, r: 0.2, stay: true }, function () {
        if (!(S.inv.grain > 0) || !farm.sow(farm.spotAt(spot.x, spot.z).cell, absHours())) return;
        S.inv.grain--;
        sfx.plant();
        if (!S.announced.sown) {
          S.announced.sown = true;
          toast("Gesät. In etwa " + String(InselAdventure.Farm.GROW_HOURS / 24).replace(".", ",") + " Tagen kannst du ernten.");
        }
        refreshHUD();
        game.saving.saveGame("action");
      });
    }
    function reapGrain(found) {
      var tool = InselAdventure.Farm.TOOLS[S.tools.equipped];
      if (!tool || tooTiredFor(tool.stamina)) return;
      var radius = tool.radius, d = 0.4 + radius, heading = controlHeading();
      var x = S.px + Math.sin(heading) * d, z = S.pz + Math.cos(heading) * d;
      beginAction("mow", { x: x, z: z, r: 0.3, stay: true }, function () {
        var ripe = farm.ripeNear(x, z, radius, absHours()), got = ripe ? farm.harvest(ripe, absHours()) : 0;
        if (!got) return;
        if (tallGrass.cut(x, z, radius, absHours())) tallGrassView.replant(x, z, radius);
        tire(tool.stamina);
        S.inv.grain = (S.inv.grain || 0) + got;
        bumpChip("grain");
        noiseBurst(0.22, 3000, 0.16);
        chipBurst(x, groundH(x, z) + 0.6, z, 0xd9b45a, 16, 1.6, 1.6);
        toast("+" + got + " Körner" + (ripe.cells.length ? "" : " — mit der Hacke (Taste Q oder Inventar) legst du ein eigenes Feld an."));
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
        var above = S.swimming || S.onStone || places.floorAt(S.px, S.pz, S.py) !== null || raisedFloorAt(S.px, S.pz, S.py) !== null;
        grassHold = above ? 0 : tallGrass.resistance(S.px, S.pz, absHours()) * (1 - oldPaths.cover(S.px, S.pz));
        if (grassHold && grassClearings(S.px, S.pz, 0).some(function (c) { return !c.covers || c.covers(S.px, S.pz); })) grassHold = 0;
      }
      if (!grassHold || !moving) return;
      if (S.grounded && (grassRustle -= dt) <= 0) {
        grassRustle = 0.34 + Math.random() * 0.2;
        noiseBurst(0.14 + Math.random() * 0.08, 3000 + Math.random() * 1200, 0.05 * grassHold);
      }
      if (wantSprint && !InselAdventure.TallGrass.canSprint(grassHold) && !S.announced.grass) {
        S.announced.grass = true;
        toast("Im hohen Gras kannst du nicht rennen. Mit Sichel (9) oder Machete (Q) schneidest du dir einen Weg frei.");
        setTimeout(function () { S.announced.grass = false; }, 60000);
      }
    }
    /* Mud, morass and bog: the feet sink in, nobody swims there. */
    var footing = new InselAdventure.Footing(), softHere = {}, softTimer = 0, softFirm = true, softStep = 0;
    var SOFT_HINTS = {
      mud: "Matsch! Hier kommst du nur langsam voran.",
      mire: "Morast! Du sinkst bis über die Knie ein. Wer stehen bleibt, sinkt tiefer.",
      bog: "Ein Moor! Der Boden gibt nach — geh weiter oder such dir einen Weg außen herum."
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
