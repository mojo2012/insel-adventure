/**
 * Insel Adventure - the panel of chests and cabinets, tools included.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

  function create(game) {
    var {
      ITEMS, TOOLS, TOOL_ORDER, S, sameLevel, storageText, initAudio, sfx, ICONS, knownItems, closeOtherDialogs, dialogsChanged, toast, refreshHUD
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
      var name = storageText(cabinet.kind, "name");
      $("storageTitle").textContent = name;
      $("storagePanel").setAttribute("aria-label", name);
      $("btnStorageClose").setAttribute("aria-label", storageText(cabinet.kind, "close"));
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
      var label = ITEMS[type].plural, kind = openCabinet.kind;
      var moved = direction === "in"
        ? storage.deposit(S.inv, type, amount)
        : storage.withdraw(S.inv, type, amount);
      if (moved <= 0) {
        if (direction === "in" && S.inv[type] > 0) {
          toast(storageText(kind, "full", { label }));
        } else if (direction === "in") {
          toast(phrase("storagePanel.haveNoLabelStore", { label }));
        } else {
          toast(storageText(kind, "none", { label }));
        }
        sfx.denied();
        refreshStoragePanel();
        return;
      }
      sfx.pickup();
      toast(direction === "in"
        ? storageText(kind, "put", { moved, label })
        : storageText(kind, "taken", { moved, label }));
      refreshHUD();
      refreshStoragePanel();
      game.saving.saveGame("action");
    }
    /** A tool or weapon: off the belt into storage, or back onto it. */
    function storageToolTransfer(type, direction) {
      if (!openCabinet) return;
      var storage = openCabinet.storage;
      var label = TOOLS[type].label, kind = openCabinet.kind;
      if (direction === "in" && type === "spear" && game.thrownSpear) {
        toast(phrase("storagePanel.spearStillStuckOut"));
        sfx.denied();
        return;
      }
      var moved = direction === "in"
        ? storage.depositTool(S.tools, type)
        : storage.withdrawTool(S.tools, type);
      if (moved <= 0) {
        if (direction === "in" && S.tools[type]) {
          toast(storageText(kind, "full", { label }));
        } else if (direction === "in") {
          toast(phrase("storagePanel.labelNotBelt", { label }));
        } else if (S.tools[type]) {
          toast(phrase("storagePanel.labelAlreadyBelt", { label }));
        } else {
          toast(storageText(kind, "noTool", { label }));
        }
        sfx.denied();
        refreshStoragePanel();
        return;
      }
      sfx.pickup();
      toast(direction === "in"
        ? storageText(kind, "toolPut", { label })
        : storageText(kind, "toolTaken", { label }));
      refreshHUD();
      refreshStoragePanel();
      game.saving.saveGame("action");
    }
    function refreshStoragePanel() {
      if (!openCabinet) return;
      var storage = openCabinet.storage;
      var used = storage.usedSlots(), kind = openCabinet.kind;
      $("storageCapacity").textContent = storageText(kind, used >= storage.slots ? "allUsed" : "used", { used, slots: storage.slots });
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
          "<span>" + storageText(kind, "count", { stored, carried }) + "</span></span>";
        row.appendChild(info);
        function makeBtns(direction, available) {
          var box = document.createElement("div");
          box.className = "storageBtns";
          [[1, "+1"], [10, "+10"], [Infinity, phrase("storagePanel.all")]].forEach(function (cfg) {
            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "storageBtn" + (direction === "out" ? " withdraw" : "");
            btn.textContent = direction === "in" ? cfg[1] : cfg[1].replace("+", "−");
            var amount = cfg[0];
            btn.disabled = available <= 0 || (direction === "in" && fits <= 0);
            btn.setAttribute("aria-label",
              amount === Infinity
                ? direction === "in" ? phrase("storagePanel.storeAllPlural", { plural: ITEMS[type].plural }) : phrase("storagePanel.takeOutAllPlural", { plural: ITEMS[type].plural })
                : direction === "in" ? phrase("storagePanel.storeAmountPlural", { amount, plural: ITEMS[type].plural }) : phrase("storagePanel.takeOutAmountPlural", { amount, plural: ITEMS[type].plural }));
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
      /* Tools and weapons: one compartment each, off the belt and back. */
      TOOL_ORDER.forEach(function (type) {
        var carried = !!S.tools[type];
        var stored = storage.contents[type];
        if (!carried && !stored) return;
        var row = document.createElement("div");
        row.className = "storageRow";
        var info = document.createElement("div");
        info.className = "storageItem";
        info.innerHTML = ICONS[type] + "<span><b>" + TOOLS[type].label + "</b>" +
          "<span>" + storageText(kind, carried ? "toolOnBelt" : "toolNotOnBelt", { stored }) + "</span></span>";
        row.appendChild(info);
        [["in", phrase("storagePanel.store"), carried && storage.freeCapacityFor(type) > 0],
         ["out", phrase("storagePanel.takeOut"), stored > 0 && !carried]].forEach(function (cfg) {
          var box = document.createElement("div");
          box.className = "storageBtns";
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "storageBtn" + (cfg[0] === "out" ? " withdraw" : "");
          btn.textContent = cfg[1];
          btn.disabled = !cfg[2];
          btn.setAttribute("aria-label", cfg[1] + ": " + TOOLS[type].label);
          btn.addEventListener("click", function () {
            initAudio();
            storageToolTransfer(type, cfg[0]);
          });
          box.appendChild(btn);
          row.appendChild(box);
        });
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
