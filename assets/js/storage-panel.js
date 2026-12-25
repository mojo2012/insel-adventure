/**
 * Insel Adventure - the panel of chests and cabinets.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(game) {
    var {
      ITEMS, S, sameLevel, STORAGE_WORDS, initAudio, sfx, ICONS, knownItems, closeOtherDialogs, dialogsChanged, toast, refreshHUD
    } = game;
    var $ = function (id) { return document.getElementById(id); };


    /* ================= Cabinet storage UI =================
       One panel for the cabinet the player opened. Deposit/withdraw go
       through CabinetStorage, which computes the movable amount first
       (carried/stored amount and free capacity), so a full cabinet can
       never swallow or duplicate items. Every transfer saves at once. */
    var openCabinet = null;
    function nearestCabinet(maxDist) {
      var best = null, bestD = maxDist || 3.4;
      for (var i = 0; i < game.cabinets.length; i++) {
        var d = sameLevel(game.cabinets[i]) ? Math.hypot(game.cabinets[i].x - S.px, game.cabinets[i].z - S.pz) : 1e9;
        if (d < bestD) { bestD = d; best = game.cabinets[i]; }
      }
      return best;
    }
    function openStorage(cabinet) {
      if (!cabinet || S.mode !== "playing" || S.sleeping) return;
      closeOtherDialogs("storage");
      openCabinet = cabinet;
      var word = STORAGE_WORDS[cabinet.kind];
      $("storageTitle").textContent = word.name;
      $("storagePanel").setAttribute("aria-label", word.name);
      $("btnStorageClose").setAttribute("aria-label", word.name + " schließen");
      /* Face the cabinet while rummaging in it. */
      S.face = Math.atan2(cabinet.x - S.px, cabinet.z - S.pz);
      $("storagePanel").classList.add("open");
      dialogsChanged();
      refreshStoragePanel();
      sfx.pickup();
    }
    function closeStorage() {
      if (!openCabinet) return;
      openCabinet = null;
      $("storagePanel").classList.remove("open");
      dialogsChanged();
      game.saving.saveGame("action");
    }
    function storageTransfer(type, direction, amount) {
      if (!openCabinet) return;
      var storage = openCabinet.storage;
      var label = ITEMS[type].plural, word = STORAGE_WORDS[openCabinet.kind];
      var moved = direction === "in"
        ? storage.deposit(S.inv, type, amount)
        : storage.withdraw(S.inv, type, amount);
      if (moved <= 0) {
        if (direction === "in" && S.inv[type] > 0) {
          toast("D" + word.the.slice(1) + " ist voll — für " + label + " ist kein Fach mehr frei.");
        } else if (direction === "in") {
          toast("Du hast keine " + label + " zum Einlagern dabei.");
        } else {
          toast(word.in + " sind keine " + label + ".");
        }
        sfx.denied();
        refreshStoragePanel();
        return;
      }
      sfx.pickup();
      toast(direction === "in"
        ? moved + " × " + label + " " + word.into + " gelegt."
        : moved + " × " + label + " " + word.from + " genommen.");
      refreshHUD();
      refreshStoragePanel();
      game.saving.saveGame("action");
    }
    function refreshStoragePanel() {
      if (!openCabinet) return;
      var storage = openCabinet.storage;
      var used = storage.usedSlots(), word = STORAGE_WORDS[openCabinet.kind];
      $("storageCapacity").textContent = "Belegt: " + used + " von " +
        storage.slots + " Fächern" +
        (used >= storage.slots ? " — " + word.the + " ist voll!" : ".");
      var wrap = $("storageRows");
      wrap.innerHTML = "";
      InselAdventure.CabinetStorage.ITEMS.forEach(function (type) {
        if (!InselAdventure.ItemCatalog.isKnown(knownItems(), type)) return;
        var carried = S.inv[type];
        var stored = storage.contents[type];
        var fits = storage.freeCapacityFor(type);
        var row = document.createElement("div");
        row.className = "storageRow";
        var info = document.createElement("div");
        info.className = "storageItem";
        info.innerHTML = ICONS[type] + "<span><b>" + ITEMS[type].plural + "</b>" +
          "<span>" + word.in + ": " + stored + " · Dabei: " + carried + "</span></span>";
        row.appendChild(info);
        function makeBtns(direction, available) {
          var box = document.createElement("div");
          box.className = "storageBtns";
          [[1, "+1"], [10, "+10"], [Infinity, "Alle"]].forEach(function (cfg) {
            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "storageBtn" + (direction === "out" ? " withdraw" : "");
            btn.textContent = direction === "in" ? cfg[1] : cfg[1].replace("+", "−");
            var amount = cfg[0];
            btn.disabled = available <= 0 || (direction === "in" && fits <= 0);
            btn.setAttribute("aria-label",
              (direction === "in" ? "Einlagern: " : "Entnehmen: ") +
              (amount === Infinity ? "alle " : amount + " ") + ITEMS[type].plural);
            btn.addEventListener("click", function () {
              initAudio();
              storageTransfer(type, direction,
                amount === Infinity ? 100000 : amount);
            });
            box.appendChild(btn);
          });
          return box;
        }
        row.appendChild(makeBtns("in", carried));
        row.appendChild(makeBtns("out", stored));
        wrap.appendChild(row);
      });
    }

    return {
      get openCabinet() { return openCabinet; }, set openCabinet(value) { openCabinet = value; }, nearestCabinet, openStorage, closeStorage
    };
  }

  InselAdventure.StoragePanel = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.StoragePanel;
})(typeof window !== "undefined" ? window : globalThis);
