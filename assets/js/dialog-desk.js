/**
 * Insel Adventure - one dialog at a time: which are open, help, settings and back to the menu.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(game) {
    var {
      gameSettings, saveSettings, boundCode, atmosphere, setTreeLod, forestStreamer, grass, tallGrassView, seaLife, S, initAudio,
      refreshInventoryPanel
    } = game;
    var $ = function (id) { return document.getElementById(id); };

    /* ================= One dialog at a time =================
       Whatever opens closes everything else, and the running craft jobs move into
       the build panel or step aside, so nothing ever lies on top of anything. */
    var DIALOGS = {
      inventory: { shown: function () { return S.inventoryOpen; }, close: function () { toggleInventory(false); } },
      build: { shown: function () { return S.buildOpen; }, close: function () { game.work.toggleBuild(false); } },
      storage: { shown: function () { return !!game.storage.openCabinet; }, close: function () { game.storage.closeStorage(); } },
      choice: { shown: function () { return game.menus.choiceMenuOpen(); }, close: function () { game.menus.closeChoiceMenu(); } },
      map: { shown: function () { return $("minimap").classList.contains("expanded"); }, close: function () { game.minimap.toggleMap(false); } },
      find: { shown: function () { return game.finds.findOpen(); }, close: function () { game.finds.closeFind(); } },
      logbook: { shown: function () { return !!S.logbookOpen; }, close: function () { game.logbook.toggleLogbook(false); } },
      help: { shown: function () { return helpOpen; }, close: function () { toggleHelp(false); } },
      settings: { shown: function () { return settingsOpen; }, close: function () { toggleSettings(false); } },
      restart: { shown: function () { return game.restart.restartDialogOpen; }, close: function () { game.restart.closeRestartDialog(); } }
    };
    function closeOtherDialogs(keep) {
      Object.keys(DIALOGS).forEach(function (name) { if (name !== keep && DIALOGS[name].shown()) DIALOGS[name].close(); });
    }
    function dialogsChanged() {
      var open = Object.keys(DIALOGS).filter(function (name) { return S && DIALOGS[name].shown(); });
      if (open.length) InselAdventure.HoldAction.stop(game.work.holdState);   // a dialog ends a held repeat
      document.body.classList.toggle("dialogOpen", open.length > 0);
      document.body.dataset.dialog = open[0] || "";
      var craft = $("craftPanel"), slot = open[0] === "build" ? $("buildJobs") : $("craftHome");
      if (craft.parentNode !== slot) slot.appendChild(craft);
      game.input.mouseFollowsDialogs();
    }
    /* Help ("?" in the top menubar, or the ? key): the full controls list
       that used to overload the start screen. One dialog at a time like
       the others, and it works on the start screen too. */
    var helpOpen = false;
    function toggleHelp(force) {
      var open = force != null ? force : !helpOpen;
      if (open) closeOtherDialogs("help");
      helpOpen = open;
      /* No stuck movement keys while reading. */
      Object.keys(game.input.keys).forEach(function (k) { game.input.keys[k] = false; });
      game.input.joyVec.x = 0; game.input.joyVec.y = 0;
      $("helpOverlay").classList.toggle("open", open);
      $("btnHelp").setAttribute("aria-expanded", open ? "true" : "false");
      dialogsChanged();
      if (open) $("btnHelpClose").focus();
    }
    $("btnHelp").addEventListener("click", function () { initAudio(); toggleHelp(); });
    $("btnHelpClose").addEventListener("click", function () { toggleHelp(false); });
    $("helpOverlay").addEventListener("click", function (e) {
      if (e.target === $("helpOverlay")) toggleHelp(false);
    });
    /* Settings (gear button in the top menubar): graphics quality, key
       bindings, help, restart and quitting back to the start menu. One
       dialog at a time like the others, on the start screen too. */
    var settingsOpen = false;
    var bindingCapture = null;   // action id waiting for its new key
    var QUALITY_LABELS = { auto: "Automatisch", low: "Niedrig", medium: "Mittel", high: "Hoch" };
    function refreshHelpKeys() {
      document.querySelectorAll("#helpPanel [data-bind]").forEach(function (chip) {
        var id = chip.getAttribute("data-bind");
        if (id === "move") {
          chip.textContent = ["forward", "left", "back", "right"]
            .map(function (a) { return InselAdventure.GameSettings.label(boundCode(a)); }).join(" ");
        } else if (id === "climb") {
          chip.textContent = InselAdventure.GameSettings.label(boundCode("forward")) + " " +
            InselAdventure.GameSettings.label(boundCode("back"));
        } else chip.textContent = InselAdventure.GameSettings.label(boundCode(id));
      });
      [["btnRailBuild", "build", "Bauen & Herstellen"],
       ["btnRailInv", "inventory", "Inventar"],
       ["btnRailLogbook", "logbook", "Logbuch"]].forEach(function (rail) {
        var btn = $(rail[0]), key = InselAdventure.GameSettings.label(boundCode(rail[1]));
        var chip = btn.querySelector(".tkey");
        if (chip) chip.textContent = key;
        btn.title = rail[2] + " (" + key + ")";
        btn.setAttribute("aria-label", rail[2] + " (Taste " + key + ")");
      });
    }
    function renderSettings() {
      document.querySelectorAll("#qualityRow .qualityBtn").forEach(function (btn) {
        btn.setAttribute("aria-pressed",
          btn.getAttribute("data-quality") === gameSettings.quality ? "true" : "false");
      });
      $("qualityNow").textContent = "Gerade aktiv: " + QUALITY_LABELS[atmosphere.quality] +
        (gameSettings.quality === "auto" ? " (wird automatisch angepasst)" : " (fest eingestellt)") + ".";
      var active = InselAdventure.WebGpu.active ? "webgpu" : "webgl";
      document.querySelectorAll("#rendererRow .qualityBtn").forEach(function (btn) {
        var id = btn.getAttribute("data-renderer");
        btn.setAttribute("aria-pressed", id === active ? "true" : "false");
        btn.disabled = id === "webgpu" && !InselAdventure.WebGpu.possible;
      });
      $("rendererNote").textContent = !InselAdventure.WebGpu.possible ? "WebGPU geht in diesem Browser oder auf diesem Gerät nicht."
        : "WebGPU ist neu und noch im Test. Beim Umschalten wird gespeichert und das Spiel neu geladen." +
          (game.session && game.session.mp && game.session.mp.role === "host" ? " Dein Raum wird dabei geschlossen." : "");
      document.querySelectorAll("#debugRow .qualityBtn").forEach(function (btn) {
        btn.setAttribute("aria-pressed",
          (btn.getAttribute("data-debug") === "on") === !!gameSettings.debug ? "true" : "false");
      });
      var list = $("keyBindList");
      list.textContent = "";
      var group = null;
      InselAdventure.GameSettings.ACTIONS.forEach(function (action) {
        if (action.group !== group) {
          group = action.group;
          var head = document.createElement("div");
          head.className = "bindGroupHead";
          head.textContent = group;
          list.appendChild(head);
        }
        var row = document.createElement("div");
        row.className = "bindRow";
        var label = document.createElement("span");
        label.className = "bindLabel";
        label.textContent = action.label;
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "bindKey" + (bindingCapture === action.id ? " listening" : "");
        btn.textContent = bindingCapture === action.id
          ? "Taste drücken …" : InselAdventure.GameSettings.label(boundCode(action.id));
        btn.setAttribute("aria-label", action.label + ": Taste " +
          InselAdventure.GameSettings.label(boundCode(action.id)) + ". Antippen und neue Taste drücken.");
        btn.addEventListener("click", function () {
          bindingCapture = bindingCapture === action.id ? null : action.id;
          $("keyBindStatus").textContent = bindingCapture
            ? "Drücke jetzt die neue Taste für „" + action.label + "“ (Esc bricht ab)."
            : "";
          renderSettings();
        });
        row.appendChild(label);
        row.appendChild(btn);
        list.appendChild(row);
      });
      var inGame = S && S.mode === "playing";
      $("btnQuit").disabled = !inGame;
      $("quitNote").textContent = inGame
        ? "„Spiel beenden“ speichert zuerst und bringt dich zurück ins Startmenü. Neu starten löscht den Spielstand und fragt vorher nach."
        : "Du bist im Startmenü. Neu starten löscht den Spielstand und fragt vorher nach.";
    }
    function applyQuality(choice) {
      gameSettings.quality = choice;
      saveSettings();
      if (choice === "auto") {
        atmosphere.fixedQuality = false;   // the frame governor takes over again
      } else {
        atmosphere.fixedQuality = true;
        if (atmosphere.quality !== choice) {
          atmosphere.setQuality(choice);
          seaLife.setQuality(choice);
          grass.setQuality(choice);
          tallGrassView.setQuality(choice);
          setTreeLod(choice);
          forestStreamer.refreshLod();
        }
      }
      renderSettings();
      game.hud.toast("Grafikqualität: " + QUALITY_LABELS[choice] +
        (choice === "auto" ? " (gerade " + QUALITY_LABELS[atmosphere.quality] + ")" : "") + ".");
    }
    /** The debug mode: test teleports and mouse coordinates on the map. */
    function applyDebug(on) {
      gameSettings.debug = on;
      saveSettings();
      renderSettings();
      if (game.minimap) game.minimap.refreshMapNotes();
      game.hud.toast(on
        ? "Debug-Modus an: Auf der Karte siehst du jetzt „Ort“, „Zum Kreuz“, die Koordinaten an der Maus und alle Orte und Ruinen, auch die noch nicht entdeckten (rot geschrieben); F12 springt zum Kreuz."
        : "Debug-Modus aus: „Ort“, „Zum Kreuz“, die Koordinaten und die unentdeckten Orte sind wieder versteckt, F12 gehört dem Browser.");
    }
    /** The other renderer needs a fresh page: save, load again and go on at the same spot. */
    function switchRenderer(choice) {
      if (game.leavingPage || choice === (InselAdventure.WebGpu.active ? "webgpu" : "webgl")) return;
      var guest = !!(game.session && game.session.mp && game.session.mp.role === "guest");
      if (S.mode !== "menu" && !game.saving.saveGame("action") && !guest) return;   // not saved: the toast says why
      gameSettings.renderer = choice;
      var stored = saveSettings();
      game.leavingPage = true;
      game.showLoading(8, "Die Insel wird mit " + (choice === "webgpu" ? "WebGPU" : "WebGL") + " geladen …");
      InselAdventure.WebGpu.change(choice, stored, S.mode === "playing" && !guest);   // a guest joins again by the address
    }
    function captureBinding(code) {
      var id = bindingCapture;
      bindingCapture = null;
      if (code === "Escape") {
        $("keyBindStatus").textContent = "Belegen abgebrochen, nichts geändert.";
        renderSettings();
        return;
      }
      var result = InselAdventure.GameSettings.assign(gameSettings.bindings, id, code);
      if (result.error) {
        $("keyBindStatus").textContent = "Diese Taste ist fest belegt (Esc, Eingabe, Zahlen und F-Tasten gehen nicht). Nichts geändert.";
        renderSettings();
        return;
      }
      gameSettings.bindings = result.bindings;
      saveSettings();
      refreshHelpKeys();
      var action = InselAdventure.GameSettings.actionById(id);
      $("keyBindStatus").textContent = "„" + action.label + "“ liegt jetzt auf " +
        InselAdventure.GameSettings.label(code) + "." + (result.swappedWith
          ? " „" + InselAdventure.GameSettings.actionById(result.swappedWith).label +
            "“ hat dafür die alte Taste " + InselAdventure.GameSettings.label(boundCode(result.swappedWith)) + " bekommen."
          : "");
      renderSettings();
    }
    function quitToMenu() {
      if (!S || S.mode !== "playing") return;
      if (S.sleeping) { game.hud.toast("Du schläfst gerade — erst aufwachen, dann beenden."); return; }
      /* In multiplayer, leaving the room comes first: a guest returns to
         their own island (their save was never touched), the host ends the
         round for everyone and keeps their own world. */
      if (game.session && game.session.mp && game.session.mp.role === "guest") {
        game.session.mp.leaveArmed = true;
        game.session.mpLeave();
        return;
      }
      if (game.session && game.session.mp && game.session.mp.role === "host") game.session.mpLeave();
      game.saving.saveGame("action");
      toggleSettings(false);
      closeOtherDialogs("none");
      if (game.hunting) game.hunting.cancelBowDraw(true);
      Object.keys(game.input.keys).forEach(function (k) { game.input.keys[k] = false; });
      game.input.joyVec.x = 0; game.input.joyVec.y = 0;
      S.mode = "menu";
      document.body.classList.add("menuOpen");
      $("menuOverlay").classList.add("open");
      game.saving.refreshSaveMenu(game.existingSave);
      game.hud.refreshHUD();
      game.saving.flashSaveNote("✓ Spielstand gespeichert");
      try { $("btnStart").focus({ preventScroll: true }); } catch (e) { /* focus is a nicety */ }
    }
    function toggleSettings(force) {
      var open = force != null ? force : !settingsOpen;
      if (open) closeOtherDialogs("settings");
      settingsOpen = open;
      if (!open) bindingCapture = null;
      Object.keys(game.input.keys).forEach(function (k) { game.input.keys[k] = false; });
      game.input.joyVec.x = 0; game.input.joyVec.y = 0;
      $("settingsOverlay").classList.toggle("open", open);
      $("btnSettings").setAttribute("aria-expanded", open ? "true" : "false");
      dialogsChanged();
      if (open) { renderSettings(); $("btnSettingsClose").focus(); }
    }
    $("btnSettings").addEventListener("click", function () { initAudio(); toggleSettings(); });
    $("btnSettingsClose").addEventListener("click", function () { toggleSettings(false); });
    $("settingsOverlay").addEventListener("click", function (e) {
      if (e.target === $("settingsOverlay")) toggleSettings(false);
    });
    document.querySelectorAll("#qualityRow .qualityBtn").forEach(function (btn) {
      btn.addEventListener("click", function () { applyQuality(btn.getAttribute("data-quality")); });
    });
    document.querySelectorAll("#rendererRow .qualityBtn").forEach(function (btn) {
      btn.addEventListener("click", function () { switchRenderer(btn.getAttribute("data-renderer")); });
    });
    document.querySelectorAll("#debugRow .qualityBtn").forEach(function (btn) {
      btn.addEventListener("click", function () { applyDebug(btn.getAttribute("data-debug") === "on"); });
    });
    $("btnKeysReset").addEventListener("click", function () {
      gameSettings.bindings = InselAdventure.GameSettings.defaults();
      bindingCapture = null;
      saveSettings();
      refreshHelpKeys();
      $("keyBindStatus").textContent = "Alle Tasten sind wieder auf Standard.";
      renderSettings();
    });
    $("btnSettingsHelp").addEventListener("click", function () { toggleHelp(true); });
    $("btnQuit").addEventListener("click", quitToMenu);
    refreshHelpKeys();
    function toggleInventory(force) {
      var open = force != null ? force : !S.inventoryOpen;
      if (open && S.mode !== "playing") return;
      if (open) closeOtherDialogs("inventory");
      S.inventoryOpen = open;
      if (open) {
        /* No stuck movement keys while rummaging. */
        Object.keys(game.input.keys).forEach(function (k) { game.input.keys[k] = false; });
        game.input.joyVec.x = 0; game.input.joyVec.y = 0;
        game.invSignature = "";
      }
      $("invOverlay").classList.toggle("open", open);
      if (open) { refreshInventoryPanel(true); game.finds.refreshFinds(); }
      dialogsChanged();
      game.logbook.refreshRail();
    }

    return {
      closeOtherDialogs, dialogsChanged, get helpOpen() { return helpOpen; }, toggleHelp, get settingsOpen() { return settingsOpen; },
      get bindingCapture() { return bindingCapture; }, captureBinding, toggleSettings, toggleInventory
    };
  }

  InselAdventure.DialogDesk = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.DialogDesk;
})(typeof window !== "undefined" ? window : globalThis);
