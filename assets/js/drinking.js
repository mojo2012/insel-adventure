/**
 * Insel Adventure - swimming or wading, and drinking from water and vessel.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(game) {
    var {
      clamp, terrain, LAKES, riverInfo, waterLevelAt, groundH, trenches, riverCourses, logBridges, places, S, sfx, syncSwimTool, crafting, toast,
      refreshHUD, beginAction, toggleBuild, pits, saving
    } = game;


    /* ================= Swimming and wading =================
       The state depends only on the actual water depth at the player's
       feet, never on mere proximity to a river: below chest depth
       (about 1.3 m for this character) the player wades upright, and
       only chest-deep water switches to swimming. A small hysteresis
       band keeps the state from flickering at the threshold. */
    var SWIM_ENTER_DEPTH = 1.32;
    var SWIM_EXIT_DEPTH = 1.18;
    function updateSwimState(depth) {
      var wasSwimming = !!S.swimming;
      S.swimming = S.swimming ? depth > SWIM_EXIT_DEPTH
                               : depth > SWIM_ENTER_DEPTH;
      S.wading = !S.swimming && depth > 0.25;
      S.waterDepth = depth;
      /* Deep water stows the tool, wading out re-equips it. Diving only
         happens while swimming, so this one transition covers both. */
      if (S.swimming !== wasSwimming) syncSwimTool();
    }

    /* ================= Drinking and vessel =================
       Fresh water: river, lake and well. Seawater does not quench thirst,
       but the hint about that is attempt-only (InselAdventure.DrinkRules): approaching,
       wading, swimming or diving in the sea never shows it. It appears
       once per explicit drink attempt - selecting the neutral context
       "Trinken" action (E / action button) or trying to drink/fill via
       the vessel action (R, inventory, build panel) with an empty vessel. */
    function freshWaterNear() {
      var i, d;
      var pool = places.poolNear(S.px, S.pz, S.py);
      if (pool) return { kind: "water", label: "am Höhlensee", x: S.px, z: S.pz };
      if (places.caveAt(S.px, S.pz, S.py) || logBridges.some(function (b) { return b.floorAt(S.px, S.pz, S.py) !== null; })) return null;
      for (i = 0; i < game.wells.length; i++) {
        d = Math.hypot(game.wells[i].x - S.px, game.wells[i].z - S.pz);
        if (d < 3.6) return { kind: "well", label: "am Brunnen", x: game.wells[i].x, z: game.wells[i].z };
      }
      /* A seep pit is fresh water too, but only a few sips (see
         drinkDirect/fillVessel); a built well stays unlimited. */
      for (i = 0; i < game.holes.length; i++) {
        if (game.holes[i].water == null) continue;
        d = Math.hypot(game.holes[i].x - S.px, game.holes[i].z - S.pz);
        if (d < 3.4) return { kind: "seep", label: "am Wasserloch",
          hole: game.holes[i], x: game.holes[i].x, z: game.holes[i].z };
      }
      var gH = groundH(S.px, S.pz);
      var wl = waterLevelAt(S.px, S.pz);
      if (wl > 0.3 && wl - gH > 0.18) {
        return { kind: "water", label: "im Wasser", x: S.px, z: S.pz };
      }
      if (trenches.wetNear(S.px, S.pz, 1.8) || riverCourses.inStream(S.px, S.pz, 1.5)) return { kind: "water", label: "am Graben", x: S.px, z: S.pz };
      var ri = riverInfo(S.px, S.pz);
      if (ri && !ri.dry && ri.bed > 0.35 && ri.dist < 15 && gH < ri.bed + 2.7 && (!riverCourses.changed || terrain.riverSurface.flowsNear(S.px, S.pz, 6))) {
        return { kind: "river", label: "am Fluss", x: S.px, z: S.pz };
      }
      for (i = 0; i < LAKES.length; i++) {
        var lk = LAKES[i];
        d = Math.hypot(lk.x - S.px, lk.z - S.pz);
        if (d < lk.r * 0.97 + 8 && gH < lk.level + 2.6) {
          return { kind: "lake", label: "am See", x: S.px, z: S.pz };
        }
      }
      return null;
    }
    function saltWaterHere() {
      var gH = groundH(S.px, S.pz);
      /* Only when really in the sea (wading, swimming or diving), not
         just walking along the beach. Fresh water nearby (river mouth)
         is not excluded here; DrinkRules gives it precedence. */
      return waterLevelAt(S.px, S.pz) - gH > 0.15;
    }
    /* Measured drinking context for InselAdventure.DrinkRules. Pass the fresh-water
       source nearestInteract() already found to avoid measuring twice. */
    function drinkContext(fresh) {
      return {
        fresh: fresh === undefined ? !!freshWaterNear() : !!fresh,
        salt: saltWaterHere(),
        swimming: !!S.swimming,
        diving: !!S.diving,
        resting: !!S.resting,
        vesselOwned: !!S.vessel.owned,
        vesselWater: S.vessel.water,
        thirst: S.thirst
      };
    }
    /* The seawater hint, shown once per explicit drink/fill attempt. */
    function saltWaterHint() {
      toast("Salzwasser kannst du nicht trinken. Suche Fluss, See oder Brunnen.");
      sfx.denied();
    }
    function drinkDirect(src) {
      if (S.thirst > 96) { toast("Du bist nicht durstig."); return; }
      if (src && src.kind === "seep" && pits.pitWaterAmount(src.hole) < 1) {
        toast("Das Wasserloch ist fast leer — es füllt sich langsam wieder.");
        sfx.denied();
        return;
      }
      beginAction("scoop", src && (src.kind === "well" || src.kind === "seep")
        ? { x: src.x, z: src.z, r: 1.0, height: 0.75 } : null, function () {
        if (src && src.kind === "seep") {
          if (pits.pitWaterAmount(src.hole) < 1) return;
          src.hole.water -= 1;
          src.hole.visualKey = "";
          pits.refreshHoleVisual(src.hole);
        }
        S.thirst = clamp(S.thirst + 58, 0, 100);
        sfx.drink();
        toast(src && src.kind === "well"
          ? "Frisches Brunnenwasser — der Durst ist gelöscht."
          : src && src.kind === "seep"
            ? "Du trinkst aus dem Wasserloch. Der Durst ist gelöscht."
            : "Du trinkst kühles Frischwasser. Der Durst ist gelöscht.");
        refreshHUD();
        saving.saveGame("action");
      });
    }
    function fillVessel(src) {
      if (!S.vessel.owned) {
        toast("Du hast noch kein Trinkgefäß. Bastle eines aus 1 Kokosnuss (Taste B).");
        sfx.denied();
        return;
      }
      if (S.vessel.water >= 3) { toast("Dein Trinkgefäß ist schon voll (3/3)."); return; }
      if (src && src.kind === "seep" && pits.pitWaterAmount(src.hole) < 1) {
        toast("Das Wasserloch ist fast leer — es füllt sich langsam wieder.");
        sfx.denied();
        return;
      }
      beginAction("fill", null, function () {
        if (src && src.kind === "seep") {
          /* Only as many whole sips as the seep currently holds. */
          var sips = Math.min(3 - S.vessel.water,
            Math.floor(pits.pitWaterAmount(src.hole)));
          if (sips < 1) return;
          src.hole.water -= sips;
          src.hole.visualKey = "";
          pits.refreshHoleVisual(src.hole);
          S.vessel.water += sips;
        } else {
          S.vessel.water = 3;
        }
        sfx.splash();
        toast("Trinkgefäß gefüllt (" + S.vessel.water +
          "/3 Schluck). Unterwegs mit Taste R daraus trinken.");
        refreshHUD();
        saving.saveGame("action");
      });
    }
    function drinkFromVessel() {
      if (!S.vessel.owned) {
        toast("Du hast noch kein Trinkgefäß. Bastle eines aus 1 Kokosnuss (Taste B).");
        sfx.denied();
        return;
      }
      if (S.vessel.water <= 0) {
        toast("Dein Trinkgefäß ist leer. Fülle es an Fluss, See oder Brunnen (Taste R).");
        sfx.denied();
        return;
      }
      if (S.thirst > 96) { toast("Du bist nicht durstig."); return; }
      S.vessel.water--;
      S.thirst = clamp(S.thirst + 44, 0, 100);
      beginAction("drink");
      sfx.drink();
      toast("Ein Schluck aus dem Trinkgefäß. Noch " + S.vessel.water + "/3 übrig.");
      refreshHUD();
      saving.saveGame("action");
    }
    function vesselAction() {
      if (S.mode !== "playing" || S.sleeping) return;
      var outcome = InselAdventure.DrinkRules.vesselOutcome(drinkContext());
      if (outcome === "standUp") { game.resting.standUp(); return; }
      if (outcome === "craftVessel") {
        if (S.inv.coconut >= 1) crafting.craftVessel();
        else {
          toggleBuild(true);
          toast("Für das Trinkgefäß brauchst du 1 Kokosnuss — ganz ohne Werkzeuge.");
        }
        return;
      }
      if (outcome === "fill") fillVessel(freshWaterNear());
      else if (outcome === "saltWater") saltWaterHint();
      else drinkFromVessel();
    }

    return {
      SWIM_ENTER_DEPTH, updateSwimState, freshWaterNear, drinkContext, saltWaterHint, drinkDirect, fillVessel, vesselAction
    };
  }

  InselAdventure.Drinking = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.Drinking;
})(typeof window !== "undefined" ? window : globalThis);
