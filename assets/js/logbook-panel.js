/**
 * Insel Adventure - the logbook with its discoveries, and the icon rail.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(game) {
    var {
      boundCode, places, SIGHTS, S, workshops, parts, storagesOf, BUILDINGS, initAudio, ICONS, closeOtherDialogs, dialogsChanged, toggleInventory
    } = game;
    var $ = function (id) { return document.getElementById(id); };

    /* ================= Logbook =================
       The notebook (key L, notebook button in the rail) replaces the old
       side task list: Aufgaben (objectives with progress), Entdeckungen
       (places, finds, recipes and milestones with day and season) and
       Notizen (the player's own text). Notes and discoveries persist in
       the autosave; objective progress is derived from the game state,
       exactly as the old plan computed it. */
    var logTab = "tasks";
    var logSignature = "";
    function recordDiscovery(kind, key, title, day) {
      var added = InselAdventure.LogbookRules.addDiscovery(S.discoveries, {
        kind: kind, key: key, title: title,
        day: day === undefined ? S.day : day
      });
      if (added && S.mode === "playing") game.saving.saveGame();
      return added;
    }
    /** Backfill discoveries an older save already earned (day unknown). */
    function syncDiscoveries(day) {
      SIGHTS.forEach(function (lm) {
        if (lm.found) recordDiscovery("place", lm.name, lm.name, day);
      });
      InselAdventure.RelicLog.FINDS.forEach(function (f) {
        if (places.log.has(f.id)) recordDiscovery("find", f.id, f.title, day);
      });
      if (S.vessel.owned) recordDiscovery("recipe", "vessel", "Trinkgefäß gebastelt", day);
      if (S.tools.rod) recordDiscovery("recipe", "rod", "Angel hergestellt", day);
      if (S.tools.knife) recordDiscovery("recipe", "knife", "Messer hergestellt", day);
      if ((S.inv.clayPot || 0) > 0) recordDiscovery("recipe", "clayPot", "Tongefäß geformt", day);
      if ((S.inv.birchGlue || 0) > 0 || (S.inv.torch || 0) > 0) {
        recordDiscovery("recipe", "birchGlue", "Birkenkleber ausgeschmolzen", day);
      }
      if ((S.inv.torch || 0) > 0) recordDiscovery("recipe", "torch", "Fackeln hergestellt", day);
      if (game.campfires.length) recordDiscovery("milestone", "fire", "Erstes Lagerfeuer gebaut", day);
      if (game.mats.length || (S.inv.sleepMat || 0) > 0) recordDiscovery("milestone", "mat", "Schilfmatte gebunden", day);
      if (game.beds.length) recordDiscovery("milestone", "bed", "Bett gebaut", day);
      if (storagesOf("cabinet").length) recordDiscovery("milestone", "cabinet", "Schrank gebaut", day);
      if (storagesOf("chest").length) recordDiscovery("milestone", "chest", "Kiste gebaut", day);
      if (game.huts.some(function (h) { return h.kind === "hut"; })) recordDiscovery("milestone", "hut", "Hütte gebaut", day);
      if (game.huts.some(function (h) { return h.kind === "house"; })) recordDiscovery("milestone", "house", "Haus gebaut", day);
      if (parts.hasRoof()) recordDiscovery("milestone", "ownHouse", "Eigenes Haus gebaut", day);
      if (game.wells.length) recordDiscovery("milestone", "well", BUILDINGS.well.built, day);
      workshops.each(function (place, kind, key) { recordDiscovery("milestone", key, BUILDINGS[key].built, day); });
      if ((S.inv.brick || 0) > 0) recordDiscovery("recipe", "brick", "Ziegel gebrannt", day);
      InselAdventure.CookRules.TYPES.forEach(function (type) {
        if ((S.inv[type] || 0) > 0) recordDiscovery("recipe", type, InselAdventure.CookRules.DISHES[type].done, day);
      });
      if ((S.inv.smokedFish || 0) > 0) recordDiscovery("recipe", "smokedFish", "Fisch geräuchert", day);
      if ((S.inv.smokedMeat || 0) > 0) recordDiscovery("recipe", "smokedMeat", "Fleisch geräuchert", day);
      if ((S.inv.smokedCrab || 0) > 0) recordDiscovery("recipe", "smokedCrab", "Krebs geräuchert", day);
      if (game.fishTraps.length) recordDiscovery("milestone", "fishTrap", "Fischreuse ausgelegt", day);
      if ((S.inv.salt || 0) > 0) recordDiscovery("recipe", "salt", "Salz gesiedet", day);
      if ((S.inv.saltedFish || 0) > 0) recordDiscovery("recipe", "saltedFish", "Fisch gesalzen", day);
      if ((S.inv.saltedMeat || 0) > 0) recordDiscovery("recipe", "saltedMeat", "Fleisch gesalzen", day);
      if ((S.inv.charcoal || 0) > 0) recordDiscovery("recipe", "charcoal", "Holzkohle geköhlert", day);
      if ((S.inv.ironBar || 0) > 0) recordDiscovery("recipe", "ironBar", "Eisenbarren geschmolzen", day);
      if ((S.inv.copperBar || 0) > 0) recordDiscovery("recipe", "copperBar", "Kupferbarren geschmolzen", day);
      if ((S.inv.metalParts || 0) > 0) recordDiscovery("recipe", "metalParts", "Metallteile geschmiedet", day);
      if (S.day > 1) recordDiscovery("milestone", "night", "Erste Nacht überlebt", day);
    }
    function toggleLogbook(force) {
      var open = force != null ? force : !S.logbookOpen;
      if (open && S.mode !== "playing") return;
      if (open) closeOtherDialogs("logbook");
      S.logbookOpen = open;
      /* No stuck movement keys while reading or writing. */
      Object.keys(game.input.keys).forEach(function (k) { game.input.keys[k] = false; });
      game.input.joyVec.x = 0; game.input.joyVec.y = 0;
      if (!open && document.activeElement === $("logNotesText")) {
        $("logNotesText").blur();
      }
      $("logOverlay").classList.toggle("open", open);
      if (open) { logSignature = ""; renderLogbook(true); }
      dialogsChanged();
      refreshRail();
    }
    function renderLogbook(force) {
      if (!S.logbookOpen) return;
      document.querySelectorAll(".logTab").forEach(function (b) {
        var active = b.dataset.logtab === logTab;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", active ? "true" : "false");
      });
      $("logTasks").hidden = logTab !== "tasks";
      $("logDiscoveries").hidden = logTab !== "discoveries";
      $("logNotes").hidden = logTab !== "notes";
      var objs = game.hud.objectives();
      var sig = logTab + "|" + objs.map(function (o) {
        return (o.done ? 1 : 0) + o.prog;
      }).join(",") + "|" + S.discoveries.length;
      if (!force && sig === logSignature) return;
      logSignature = sig;
      if (logTab === "tasks") {
        var doneCount = objs.filter(function (o) { return o.done; }).length;
        $("logTasksIntro").textContent = "Tag " + S.day + " · " +
          InselAdventure.TimeSystem.seasonForDay(S.day) + " — " + doneCount + " von " +
          objs.length + " Aufgaben geschafft. Die nächste Aufgabe ist fett markiert.";
        var currentSet = false;
        $("objList").innerHTML = objs.map(function (o) {
          var cls = "obj";
          if (o.done) cls += " done";
          else if (!currentSet) { cls += " current"; currentSet = true; }
          return '<div class="' + cls + '"><span class="box">' + (o.done ? "✓" : "") +
            "</span><span>" + o.text +
            (o.prog ? ' <span class="prog">' + o.prog + "</span>" : "") +
            "</span></div>";
        }).join("");
      } else if (logTab === "discoveries") {
        var kinds = { place: "Ort", find: "Fundstück", recipe: "Rezept", milestone: "Meilenstein" };
        $("logDiscIntro").textContent = S.discoveries.length
          ? "Orte: " + game.hud.foundLandmarks() + "/" + SIGHTS.length +
            " · Fundstücke: " + places.log.count() + "/" + places.log.total() +
            ". Eingetragen wird, was du entdeckst, findest, herstellst und erreichst."
          : "Noch nichts eingetragen. Entdecke Orte, finde Fundstücke, stelle Rezepte her — alles landet hier mit Tag und Jahreszeit.";
        $("logDiscList").innerHTML = S.discoveries.map(function (e) {
          var when = InselAdventure.LogbookRules.dayLabel(e);
          return '<div class="logEntry"><span class="logKind">' + kinds[e.kind] +
            "</span><span>" + e.title + "</span>" +
            (when ? '<span class="logWhen">' + when + "</span>" : "") + "</div>";
        }).join("");
      } else {
        var ta = $("logNotesText");
        if (document.activeElement !== ta && ta.value !== S.notes) ta.value = S.notes;
        $("logNotesCount").textContent = S.notes.length + " / " +
          InselAdventure.LogbookRules.NOTE_LIMIT + " Zeichen";
      }
    }
    function refreshRail() {
      var build = $("btnRailBuild"), inv = $("btnRailInv"), log = $("btnRailLogbook");
      if (!build) return;
      build.classList.toggle("active", !!S.buildOpen);
      inv.classList.toggle("active", !!S.inventoryOpen);
      if (log) log.classList.toggle("active", !!S.logbookOpen);
    }
    (function buildRail() {
      $("btnRailBuild").innerHTML = '<span class="tkey">' + InselAdventure.GameSettings.label(boundCode("build")) + '</span>' + ICONS.hammer;
      $("btnRailInv").innerHTML = '<span class="tkey">' + InselAdventure.GameSettings.label(boundCode("inventory")) + '</span>' + ICONS.backpack;
      $("btnRailLogbook").innerHTML = '<span class="tkey">' + InselAdventure.GameSettings.label(boundCode("logbook")) + '</span>' + ICONS.logbook;
      $("btnRailBuild").addEventListener("click", function () {
        initAudio();
        if (S.mode === "playing") game.work.toggleBuild();
      });
      $("btnRailInv").addEventListener("click", function () {
        initAudio();
        toggleInventory();
      });
      $("btnRailLogbook").addEventListener("click", function () {
        initAudio();
        if (S.mode === "playing") toggleLogbook();
      });
      $("btnLogClose").addEventListener("click", function () { toggleLogbook(false); });
      $("logOverlay").addEventListener("click", function (e) {
        if (e.target === $("logOverlay")) toggleLogbook(false);
      });
      document.querySelectorAll(".logTab").forEach(function (b) {
        b.addEventListener("click", function () {
          logTab = b.dataset.logtab;
          logSignature = "";
          renderLogbook(true);
        });
      });
      /* Notes save as you type; the game keys never see this text. */
      $("logNotesText").addEventListener("input", function () {
        S.notes = InselAdventure.LogbookRules.sanitizeNotes(this.value);
        if (this.value !== S.notes) this.value = S.notes;
        $("logNotesCount").textContent = S.notes.length + " / " +
          InselAdventure.LogbookRules.NOTE_LIMIT + " Zeichen";
        game.saving.saveGame();
      });
      $("btnInvClose").addEventListener("click", function () { toggleInventory(false); });
      $("invOverlay").addEventListener("click", function (e) {
        if (e.target === $("invOverlay")) toggleInventory(false);
      });
    })();

    return {
      recordDiscovery, syncDiscoveries, toggleLogbook, renderLogbook, refreshRail
    };
  }

  InselAdventure.LogbookPanel = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.LogbookPanel;
})(typeof window !== "undefined" ? window : globalThis);
