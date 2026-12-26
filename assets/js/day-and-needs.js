/**
 * Insel Adventure - the running day: time, discoveries, hunger, thirst, cold and heat.
 *
 * The rules are in TimeSystem and SurvivalSystem (core.js); this tells the player about them.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

  function create(game) {
    var {
      S, SIGHTS, parts, hud, logbook, pits, treeWork, round, sound, saving, workshops, places, sights, home, resting, prompt
    } = game;
    var $ = function (id) { return document.getElementById(id); };

    var landmarkTimer = 0;
    /** Time runs: one day takes 20 minutes. */
    function advanceDay(dt) {
      var timeEvents = InselAdventure.TimeSystem.advance(S, dt);
      if (timeEvents.newDay) {
        pits.updatePlanted();
        treeWork.regrowCheck();
      }
      if (timeEvents.survivedNight) {
        logbook.recordDiscovery("milestone", "night", phrase("logbook.milestones.night"));
        if (S.announced.won) hud.toast(phrase("game.goodMorningDayDay", { day: S.day }));
        else if (game.campfires.length && (game.huts.length || parts.hasRoof())) round.winGame();
        else hud.toast((!game.campfires.length ? phrase("game.survivedNightNowBuild") : phrase("game.survivedNightNowBuildHouse")));
      }
      if (!S.announced.dusk && S.hour >= 18.2 && S.hour < 19.2) {
        S.announced.dusk = true;
        hud.toast(game.campfires.length
          ? phrase("game.gettingDarkStayNear")
          : phrase("game.gettingDarkStillHave"));
      }
      if (S.hour < 12) S.announced.dusk = false;
    }
    /** Everything worth seeing goes on the map once the player is close. */
    function discoverSights(dt) {
      landmarkTimer -= dt;
      if (landmarkTimer <= 0) {
        landmarkTimer = 0.5;
        SIGHTS.forEach(function (lm) {
          if (!lm.found && Math.abs((lm.y == null ? S.py : lm.y) - S.py) < 14 && Math.hypot(lm.x - S.px, lm.z - S.pz) < lm.r) {
            lm.found = true;
            logbook.recordDiscovery("place", lm.id, lm.name);
            hud.toast(phrase("game.discoveredNameFoundLandmarks", { name: lm.name, foundLandmarks: hud.foundLandmarks(), count: SIGHTS.length }));
            sound.sfx.fanfare();
            hud.refreshHUD();
            saving.saveGame("action");
          }
        });
      }
    }
    /** Hunger, thirst, cold and what the player is told about it. */
    function survive(dt, sprint) {
      // Survival rules live in SurvivalSystem; this layer only presents them.
      var nearFire = false;
      for (var fi = 0; fi < game.campfires.length; fi++) {
        if (Math.hypot(game.campfires[fi].x - S.px, game.campfires[fi].z - S.pz) < 9) { nearFire = true; break; }
      }
      nearFire = nearFire || workshops.warms(7) || places.log.has("heart");
      /* Lava heat: the crater lake and its streams, and the lakes in the
         hall of the fire temple. Nearer is hotter; touching is death. */
      var lavaHeat = sights.lava.plan.heatAt(S.px, S.pz, S.py);
      var templeHeat = places.lavaHeat(S.px, S.py, S.pz);
      var survivalFlags = InselAdventure.SurvivalSystem.tick(S, dt, {
        sprinting: sprint,
        nearFire: nearFire,
        heat: Math.max(lavaHeat.heat, templeHeat.heat),
        lavaTouch: lavaHeat.touch || templeHeat.touch,
        climbing: !!game.climbing.climb && !game.climbing.climb.resting,
        sheltered: !!home.playerInHut() || !!parts.roofed(S.px, S.pz, S.py) || !!places.inside(S.px, S.pz, S.py) || S.torch > 0
      });
      if (survivalFlags.heat) hud.toast(phrase("game.lavaGlowingHotMove"));
      if (survivalFlags.starving) hud.toast(phrase("game.starvingEatSomethingQuick"));
      if (survivalFlags.thirsty) hud.toast(phrase("game.dyingThirstDrinkRiver"));
      if (survivalFlags.mustStandUp && S.resting && !S.sleeping && !(resting.restMove && resting.restMove.leaving)) {
        resting.standUp();
        hud.toast(phrase("game.getUpAgainCant"));
      }
    }
    /** The most urgent need as a line on the screen. */
    function showWarning() {
      $("coldVin").style.opacity = S.cold ? 1 : 0;
      $("heatVin").style.opacity = S.heat ? Math.min(1, 0.25 + S.heat) : 0;
      var warn = $("warn"), text =
        S.diving && S.breath < 38 ? phrase("game.airRunningLowSurface") :
        S.heat > 0.45 ? phrase("game.lavaGlowingHotMove") :
        S.cold ? phrase("game.coldBuildCampfireGet") :
        S.thirst < 18 ? phrase("game.veryThirstyDrinkRiver") :
        S.hunger < 18 ? phrase("game.ravenous") :
        S.stamina < 15 ? phrase("game.exhaustedRestSitDown") : "";
      if (text) prompt.setHtml(warn, text);
      warn.classList.toggle("show", !!text);
    }
    function deathReason(fell) {
      if (S.lavaTouch) return phrase("game.lavaGotStayFew");
      if (S.heat > 0.45) return phrase("game.heatLavaWasToo");
      if (fell) return phrase("game.fallWasTooDeep");
      if (S.hunger <= 0) return phrase("game.hungerGotBetterNext");
      if (S.thirst <= 0) return phrase("game.thirstGotBetterDrink");
      if (S.breath <= 0 && S.diving) return phrase("game.ranOutAirUnderwater");
      return phrase("game.coldNightGotCampfire");
    }
    return {
      advanceDay, discoverSights, survive, showWarning, deathReason
    };
  }

  InselAdventure.DayAndNeeds = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
