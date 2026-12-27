/**
 * Insel Adventure - building piece by piece with the hammer, and choosing the place of a building.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

  function create(game) {
    var {
      scene, tire, forestStreamer, places, S, parts, BUILDINGS, tone, noiseBurst, sfx, ICONS, costText, canAfford, payCost, equipTool, crafting,
      toast, buildMenu, refreshHUD
    } = game;
    var $ = function (id) { return document.getElementById(id); };

    /* ================= Building piece by piece =================
       Rules, prices and snapping live in building-grid.js, preview and meshes in
       building-mode.js. Here: the choice of pieces, paying, hammering, the menu
       of a finished piece. */
    var PARTS_OF = InselAdventure.BuildingGrid, partTier = 0;
    var PART_ICONS = (function () {
      /* Simple line drawings on a common ground line. */
      var shapes = {
        foundation: "M3 15h26v5H3zM6 20v7M16 20v7M26 20v7", wall: "M5 5h22v22H5zM12.3 5v22M19.6 5v22", window: "M5 5h22v22H5zM11 11h10v8H11zM16 11v8",
        doorway: "M5 27V5h22v22h-6V12H11v15z", door: "M9 4h14v24H9zM9 10h14M9 22h14M19.5 16v2", halfwall: "M4 15h24v12H4zM12 15v12M20 15v12",
        floor: "M3 19 16 12l13 7-13 7zM9.5 15.5l13 7M16 12v0", stairs: "M4 27h24V6h-6v5h-6v5h-6v5H4z", steps: "M4 27h24V15h-8v4h-8v4H4z",
        roof: "M3 24 27 8v16zM11 18.7V24M19 13.3V24", corner: "M3 25 16 7l13 18zM16 7v18", gable: "M3 25 16 9l13 16zM10 17v8M16 9v16M22 17v8"
      }, icons = {};
      Object.keys(shapes).forEach(function (type) {
        icons[type] = '<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><path d="' + shapes[type] + '" fill="rgba(201,160,106,.35)" stroke="#e3c08a" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>';
      });
      return icons;
    })();
    function partName(p) { return PARTS_OF.PIECES[p.type].label + " (" + PARTS_OF.TIERS[p.tier].short + ")"; }
    /** Choice of the material above the list of pieces. */
    function fillPartTiers() {
      $("buildTiers").replaceChildren.apply($("buildTiers"), PARTS_OF.TIERS.map(function (tier, i) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "tierBtn" + (i === partTier ? " active" : "");
        b.textContent = tier.label;
        b.setAttribute("aria-pressed", i === partTier ? "true" : "false");
        b.addEventListener("click", function () { partTier = i; buildMenu.refreshBuildPanel(true); });
        return b;
      }));
    }
    function choosePart(type) {
      if (!type || S.mode !== "playing" || S.sleeping) return;
      if (S.swimming || game.climbing.climb || S.skid) { toast(phrase("partBuilding.needFirmFootingBuild")); sfx.denied(); return; }
      equipTool("hammer", false);
      game.work.toggleBuild(false);
      parts.choose(type, partTier);
      document.body.classList.add("placing");
    }
    function stopPlacing() {
      if (parts.chosen) parts.stop();
      siting = null;
      document.body.classList.remove("placing", "siting");
    }
    /* Furniture, fires and ovens: the book closes and a see-through picture shows
       where the thing would stand, until E sets it down or Esc gives up. */
    var siting = null;
    function chooseSite(key) {
      if (S.mode !== "playing" || S.sleeping) return;
      if (S.swimming || game.climbing.climb || S.skid) { toast(phrase("partBuilding.needFirmFootingBuild")); sfx.denied(); return; }
      game.work.toggleBuild(false);
      stopPlacing();
      siting = key;
      document.body.classList.add("placing", "siting");
    }
    function sitingAction() {
      var b = BUILDINGS[siting], fits = game.placing.spotValid(game.placing.buildSpot(siting), siting), paid = canAfford(b.cost);
      var why = !fits ? phrase("partBuilding.doesntFitMoveLittle") : paid ? "" : phrase("partBuilding.dontHaveEnoughMaterial");
      return { kind: "site", label: phrase("partBuilding.build"), x: S.px, z: S.pz, markerScale: 1,
        prompt: InselAdventure.hints("<b>" + b.label + "</b> · " + buildMenu.costHtml(b.cost), why ? '<span class="k">' + why + "</span>" : window.matchMedia("(pointer: fine)").matches && phrase("partBuilding.buildSomethingElseStop")) };
    }
    /** The hammer already in hand opens the choice of pieces. */
    function takeTool(type) {
      if (type === "hammer" && S.tools.equipped === "hammer" && S.mode === "playing") buildMenu.openBuildTab("parts");
      else {
        if (type === "shovel" && S.tools.equipped === "shovel") game.pits.shovelMode = (game.pits.shovelMode + 1) % game.pits.SHOVEL_MODES.length;
        equipTool(type, true);
        if (type === "shovel") toast(phrase("partBuilding.toldPressKey2", { told: game.pits.SHOVEL_MODES[game.pits.shovelMode].told, name: game.pits.SHOVEL_MODES[(game.pits.shovelMode + 1) % game.pits.SHOVEL_MODES.length].name }));
        if (type === "hammer") toast(phrase("partBuilding.hammerEquippedPressKey"));
      }
    }
    var sightLine = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, reach: 6.5 };
    /** Preview and aimed piece follow the line of sight. */
    function lookAtParts(dt) {
      var flat = Math.cos(S.pitch), idle = S.mode === "playing" && !S.sleeping && !game.climbing.climb && !S.resting && !S.swimming && !document.body.classList.contains("dialogOpen");
      sightLine.x = S.px; sightLine.y = S.py + 1.55; sightLine.z = S.pz;
      sightLine.dx = -Math.sin(S.yaw) * flat; sightLine.dy = -Math.sin(S.pitch); sightLine.dz = -Math.cos(S.yaw) * flat;
      if (!idle && !parts.job) { parts.hide(); return; }
      parts.update(dt, sightLine, S.yaw + Math.PI, S.tools.equipped === "hammer");
    }
    /** Prompt and button while a piece is being placed. */
    function placingAction() {
      var chosen = parts.chosen, piece = PARTS_OF.PIECES[chosen.type], cost = piece.cost[chosen.tier], target = parts.target;
      var why = parts.job ? phrase("partBuilding.building") : !target ? (parts.bases.length ? phrase("partBuilding.lookFreeSpotBuilding") : PARTS_OF.REASONS.noBase) : target.reason || (canAfford(cost) ? "" : phrase("partBuilding.dontHaveEnoughMaterial"));
      var keysToo = window.matchMedia("(pointer: fine)").matches ? phrase("partBuilding.placingKeys") : "";
      return { kind: "place", label: phrase("partBuilding.build"), x: S.px, z: S.pz, markerScale: 1,
        prompt: InselAdventure.hints("<b>" + piece.label + "</b>", buildMenu.costHtml(cost), why ? '<span class="' + (parts.job ? "" : "lack") + '">' + why + "</span>" : keysToo) };
    }
    /** Hammer strokes for a while, then done(). */
    function workOnPart(base, piece, seconds, done) {
      var at = base.centre(piece), far = Math.hypot(at.x - S.px, at.z - S.pz) > 0.3;
      equipTool("hammer", false);
      game.work.beginAction("build", { x: far ? at.x : S.px + Math.sin(S.face), z: far ? at.z : S.pz + Math.cos(S.face), r: 0.4, stay: true });
      parts.begin(base, piece, seconds, done);
    }
    function placePart() {
      var chosen = parts.chosen, target = parts.target;
      if (!chosen || parts.job) return;
      var cost = PARTS_OF.PIECES[chosen.type].cost[chosen.tier];
      var why = !target ? phrase("partBuilding.partDoesntFitAnywhere") : target.reason ||
        (canAfford(cost) ? "" : phrase("partBuilding.missingMaterialCosts", { part: PARTS_OF.PIECES[chosen.type].label, cost: costText(cost) }));
      if (why) { toast(why); sfx.denied(); return; }
      workOnPart(target.base, target.piece, PARTS_OF.PIECES[chosen.type].time, function (job) {
        /* Paid when it stands, so nothing is lost by leaving in between. */
        var reason = parts.check(job.base, job.piece) || (canAfford(cost) ? "" : phrase("partBuilding.dontHaveEnoughMaterial"));
        if (reason) { toast(reason); sfx.denied(); return; }
        payCost(cost);
        tire(1);
        if (job.piece.type === "foundation" || job.piece.type === "steps") {
          var at = job.base.centre(job.piece);
          game.felling.clearFelledTrees(at.x, at.z, 2.0);
          forestStreamer.addExclusion(at.x, at.z, 2.9);
        }
        parts.add(job.base, job.piece);
        finishPart();
      });
    }
    function finishPart() {
      sfx.build();
      refreshHUD();
      game.saving.saveGame("action");
    }
    function toggleDoor(door) {
      parts.toggleDoor(door.base, door.piece);
      noiseBurst(0.12, door.piece.open ? 700 : 420, 0.14); tone(door.piece.open ? 190 : 150, 0.10, "triangle", 110, 0.07);
      game.saving.saveGame("action");
    }
    /** Furniture standing on a foundation or floor. */
    function furnitureOn(base, piece) {
      return game.entities.all().concat(game.cabinets).filter(function (f) {
        var c = base.cellAt(f.x, f.z), dx = Math.abs(c.i - piece.i), dz = Math.abs(c.k - piece.k);
        return f.y != null && Math.abs(f.y - base.y - piece.l * PARTS_OF.STOREY) < 0.3 && dx <= 1 && dz <= 1 && (dx + dz === 0 || furnitureReaches(base, piece, f));
      });
    }
    function furnitureReaches(base, piece, f) {
      var l = base.toLocal(f.x, f.z), half = PARTS_OF.CELL / 2 + (BUILDINGS[f.kind].floor.reach || 0.9);
      return Math.abs(l.x - piece.i * PARTS_OF.CELL) < half && Math.abs(l.z - piece.k * PARTS_OF.CELL) < half;
    }
    /** Takes bed or cabinet on a floor apart; half of the wood comes back. */
    function removeFurniture(f) {
      if (!game.entities.remove(f)) {
        var at = game.cabinets.indexOf(f);
        if (at < 0 || f.storage.usedSlots()) return;
        game.cabinets.splice(at, 1);
        scene.remove(f.group);
        if (f.box) places.boxes.remove(f.box);
      }
      S.inv.wood += Math.round(BUILDINGS[f.kind].cost.wood / 2);
      finishPart();
    }
    /** Upgrade or demolish a finished piece. */
    function openPartMenu(hit) {
      var base = hit.base, piece = hit.piece, info = PARTS_OF.PIECES[piece.type], at = base.centre(piece);
      if (parts.job) return;
      var flat = piece.type === "foundation" || piece.type === "floor", things = flat ? furnitureOn(base, piece) : [];
      var held = {}, resting = base.dependents(piece), next = PARTS_OF.upgradeCost(piece.type, piece.tier), back = PARTS_OF.refund(piece.type, piece.tier);
      resting.forEach(function (p) { var name = PARTS_OF.PIECES[p.type].label; held[name] = (held[name] || 0) + 1; });
      var load = Object.keys(held).map(function (name) { return held[name] + "× " + name; }).join(", ");
      game.menus.openChoiceMenu(at, function (wrap) {
        $("pitTitle").textContent = info.label;
        $("pitSub").textContent = phrase("partBuilding.materialLabelDesc", { label: PARTS_OF.TIERS[piece.tier].label, desc: info.desc });
        if (next) wrap.appendChild(game.menus.menuChoiceButton({ icon: ICONS.hammer, title: phrase("partBuilding.upgradeLabel", { label: PARTS_OF.TIERS[piece.tier + 1].label }),
          desc: canAfford(next) ? phrase("partBuilding.costsCost", { cost: costText(next) }) : phrase("partBuilding.notEnoughMaterialCosts", { cost: costText(next) }), enabled: canAfford(next),
          run: function () {
            workOnPart(base, piece, info.time, function () {
              if (base.pieces.get(PARTS_OF.keyOf(piece)) !== piece || !canAfford(next)) return;
              payCost(next);
              parts.upgrade(base, piece);
              toast(phrase("partBuilding.partFinished", { part: partName(piece) }));
              finishPart();
            });
          } }));
        wrap.appendChild(game.menus.menuChoiceButton({ icon: ICONS.axe, title: phrase("partBuilding.tearDown"),
          desc: load ? phrase("partBuilding.notYetHoldingUp", { load }) : things.length ? phrase("partBuilding.notYetClearAway") : phrase("partBuilding.getCostBack", { cost: costText(back) }),
          enabled: !load && !things.length,
          run: function () {
            workOnPart(base, piece, 0.9, function () {
              if (base.pieces.get(PARTS_OF.keyOf(piece)) !== piece || base.dependents(piece).length) return;
              parts.remove(base, piece);
              crafting.refundCost(back);
              toast(phrase("partBuilding.labelTornDownCost", { label: info.label, cost: costText(back) }));
              finishPart();
            });
          } }));
        things.forEach(function (f) {
          var own = f.actions ? f.actions() : [];
          if (own.length) { own.forEach(function (/** @type {any} */ choice) { wrap.appendChild(game.menus.menuChoiceButton(choice)); }); return; }
          var full = !!(f.storage && f.storage.usedSlots());
          wrap.appendChild(game.menus.menuChoiceButton({ icon: ICONS[f.kind], title: phrase("partBuilding.dismantleLabel", { label: BUILDINGS[f.kind].label }), desc: full ? phrase("storage." + f.kind + ".emptyFirst") : phrase("partBuilding.getHalfWoodBack"), enabled: !full, run: function () { removeFurniture(f); } }));
        });
        wrap.appendChild(game.menus.menuChoiceButton({ icon: PART_ICONS.wall, title: phrase("partBuilding.keepBuilding"), desc: phrase("partBuilding.choosePart"), enabled: true, run: function () { buildMenu.openBuildTab("parts"); } }));
        wrap.appendChild(game.menus.menuChoiceButton({ icon: "", title: phrase("partBuilding.cancel"), desc: phrase("partBuilding.leaveEverything"), enabled: true, run: function () {} }));
      });
    }

    return {
      get partTier() { return partTier; }, PART_ICONS, partName, fillPartTiers, choosePart, stopPlacing, get siting() { return siting; }, chooseSite,
      sitingAction, takeTool, lookAtParts, placingAction, placePart, toggleDoor, openPartMenu
    };
  }

  InselAdventure.PartBuilding = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.PartBuilding;
})(typeof window !== "undefined" ? window : globalThis);
