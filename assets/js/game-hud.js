/**
 * Insel Adventure - compass, messages, tasks, bars and counters.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(game) {
    var {
      clamp, refreshToolVisibility, places, SIGHTS, S, workshops, parts, storagesOf, refreshToolBelt, refreshInventoryPanel, renderLogbook, isNight
    } = game;
    var $ = function (id) { return document.getElementById(id); };

    (function buildCompass() {
      var strip = $("compassStrip");
      var dirs = ["N", "NO", "O", "SO", "S", "SW", "W", "NW"];
      var html = "";
      for (var rep = 0; rep < 3; rep++) {
        dirs.forEach(function (d) { html += '<span class="' + (d.length === 1 ? "cardinal" : "") + '">' + d + "</span>"; });
      }
      strip.innerHTML = html;
    })();

    var toastTimer = null;
    function toast(msg) {
      var t = $("toast");
      t.textContent = msg;
      t.classList.add("show");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2400);
    }

    function foundLandmarks() {
      return SIGHTS.filter(function (lm) { return lm.found; }).length;
    }
    function objectives() {
      return [
        { text: "Sammle Essen (Kokosnüsse, Äpfel und Beeren)", prog: Math.min(S.totals.food, 3) + "/3", done: S.totals.food >= 3 },
        { text: "Sammle Holz und Stein — Axt (Taste 1) fällt Bäume, Hammer (Taste 3) zertrümmert Felsen in den Steinfeldern", prog: Math.min(S.totals.wood, 5) + "/5 · " + Math.min(S.totals.stone, 3) + "/3", done: S.totals.wood >= 5 && S.totals.stone >= 3 },
        { text: "Baue ein Lagerfeuer (5 Holz, 3 Stein)", prog: "", done: game.campfires.length > 0 },
        { text: "Grabe mit der Schaufel (Taste 2) ein Loch und pflanze eine Frucht", prog: Math.min(game.holes.filter(function (h) { return h.plantedAt != null; }).length, 1) + "/1", done: game.holes.some(function (h) { return h.plantedAt != null; }) },
        { text: "Bastle ein Trinkgefäß aus einer Kokosnuss (Taste B)", prog: "", done: S.vessel.owned },
        { text: "Stelle Birkenkleber her: Messer (Taste B) für Birkenrinde, Lehm beim Graben nahe Fluss oder See, Tongefäß formen, am Lagerfeuer ausschmelzen", prog: "", done: (S.inv.birchGlue || 0) > 0 || (S.inv.torch || 0) > 0 },
        { text: "Mache Fackeln aus Birkenkleber und Holz (1 Birkenkleber + 1 Holz = 2 Fackeln, Taste B, Versorgung) und zünde eine mit T an", prog: "", done: (S.inv.torch || 0) > 0 || S.torch > 0 },
        { text: "Ernte Getreide mit der Sense, mahle Mehl (Taste B, Versorgung) und backe am Lagerfeuer ein Brot", prog: "", done: S.discoveries.some(function (d) { return d.kind === "recipe" && d.key === "bread"; }) },
        { text: "Fange einen Fisch mit der Angel (4 Holz, Taste B) oder sammle Krebs, Seestern und Muschel am Strand — tauchen geht mit C", prog: Math.min(S.totals.sea || 0, 1) + "/1", done: (S.totals.sea || 0) >= 1 },
        { text: "Pflücke Blumen auf der Wiese oder Schwammerl im dichten Wald — Vorsicht vor dem giftigen Fliegenpilz", prog: Math.min(S.totals.forage || 0, 1) + "/1", done: (S.totals.forage || 0) >= 1 },
        { text: "Grabe einen Brunnen (12 Stein, 1 Seil, Hammer und Schaufel nötig)", prog: "", done: game.wells.length > 0 },
        { text: "Baue einen Schmelzofen (10 Stein, 2 Lehm, Hammer nötig) und brenne Ziegel aus Lehm mit Holz, Holzkohle oder Kohle — Baustoff für Stein-Fundamente und -Wände", prog: "", done: (S.inv.brick || 0) > 0 },
        { text: "Baue eine Köhlerei und eine Schmiede: Holzkohle aus Holz, dann Eisenerz und Kupfererz zu Barren schmelzen und Metallteile schmieden", prog: "", done: (S.inv.metalParts || 0) > 0 },
        { text: "Baue einen Räucherofen (6 Stein, 6 Holz, 3 Lehm, Hammer nötig) und räuchere Fisch, Fleisch oder Krebse über Holz- oder Holzkohlerauch — geräuchert macht deutlich satter und hält als Vorrat im Schrank", prog: "", done: (S.inv.smokedFish || 0) + (S.inv.smokedMeat || 0) + (S.inv.smokedCrab || 0) > 0 },
        { text: "Flechte eine Fischreuse (4 Äste, 4 Schilf — Taste B, Versorgung), lege sie im Flachwasser aus und leere sie später mit E; baue nahe am Meer eine Salzsiedepfanne (6 Stein, 4 Lehm, 2 Holz) und siede Salz, um Fisch und Fleisch zu salzen", prog: "", done: (S.inv.saltedFish || 0) + (S.inv.saltedMeat || 0) > 0 },
        { text: "Lege ein Feld an: Hacke mit Q wählen, mit E umackern, Körner säen und reifes Getreide mit der Sense (Q) ernten", prog: "", done: (S.inv.grain || 0) > 5 || game.fields.farm.cells.size > 0 },
        { text: "Baue dein eigenes Haus aus Bauteilen: Fundament, Wände und ein Dach (Hammer nötig, Taste B, Bauen)", prog: "", done: game.huts.length > 0 || parts.hasRoof() },
        { text: "Überlebe die Nacht — schlafe im Bett oder auf der Matte, am besten unter deinem Dach", prog: "", done: S.day > 1 },
        { text: "Baue mit dem Hammer (3) an einer steilen Felswand Felsen ab — selten gibt es Kohle, Erze oder sogar Gold", prog: "", done: InselAdventure.ItemCatalog.RARE.some(function (t) { return (S.inv[t] || 0) > 0; }) },
        { text: "Schleiche dich geduckt (C) an und jage mit Speer (8) oder Bogen (7) einen Hirsch, ein Wildschwein oder einen Leguan; zerlege die Beute mit dem Messer und brate das Fleisch am Lagerfeuer", prog: "", done: (S.inv.roast || 0) > 0 || S.discoveries.some(function (d) { return d.kind === "recipe" && d.key === "roast"; }) },
        { text: "Grille am Lagerfeuer einen Fang am Stock oder brate ihn in der Pfanne — aus Fisch, Fleisch und Steinpilz wird die Inselpfanne", prog: "", done: S.discoveries.some(function (d) { return d.kind === "recipe" && InselAdventure.CookRules.isCooked(d.key); }) },
        { text: "Erkunde die Insel: See, Berge, Vulkan, Leuchtturm …", prog: foundLandmarks() + "/" + SIGHTS.length, done: foundLandmarks() >= SIGHTS.length },
        { text: "Finde heraus, was hier geschah: Suche Fundstücke in Höhlen, Ruinen und verlassenen Orten", prog: places.log.count() + "/" + places.log.total(), done: places.log.count() >= places.log.total() }
      ];
    }
    function buildCount(key) {
      return key === "fire" ? game.campfires.length
        : key === "mat" ? game.mats.length
        : key === "bed" ? game.beds.length
        : key === "cabinet" || key === "chest" ? storagesOf(key).length
        : key === "well" ? game.wells.length
        : workshops.lists[key] ? workshops.lists[key].length
        : key === "hut" ? game.huts.filter(function (h) { return h.kind === "hut"; }).length
        : game.huts.filter(function (h) { return h.kind === "house"; }).length;
    }


    function refreshHUD() {
      $("healthFill").style.width = clamp(S.health, 0, 100) + "%";
      $("hungerFill").style.width = clamp(S.hunger, 0, 100) + "%";
      $("healthNum").textContent = Math.round(S.health);
      $("hungerNum").textContent = Math.round(S.hunger);
      $("healthRow").classList.toggle("low", S.health < 30);
      $("hungerRow").classList.toggle("low", S.hunger < 22);
      $("thirstFill").style.width = clamp(S.thirst, 0, 100) + "%";
      $("staminaFill").style.width = clamp(S.stamina, 0, 100) + "%";
      $("thirstNum").textContent = Math.round(S.thirst);
      $("staminaNum").textContent = Math.round(S.stamina);
      $("thirstRow").classList.toggle("low", S.thirst < 22);
      $("staminaRow").classList.toggle("low", S.stamina < 20);
      $("btnTorch").innerHTML = S.torch > 0 ? "Löschen <small>T</small>"
        : places.log.has("carbide") ? "Lampe <small>T</small>" : "Fackel" + ((S.inv.torch || 0) > 0 ? " ×" + S.inv.torch : "") + " <small>T</small>";
      $("btnTorch").title = S.torch > 0 ? (places.log.has("carbide") ? "Lampe löschen" : "Fackel löschen")
        : places.log.has("carbide") ? "Karbidlampe anzünden (brennt nicht ab)"
        : (S.inv.torch || 0) > 0 ? "Fackel anzünden (verbraucht 1, brennt fünf Minuten)"
        : "Keine Fackel dabei — aus 1 Birkenkleber und 1 Holz herstellen (Taste B, Versorgung)";
      $("btnTorch").style.display = S.torch > 0 || places.daylight() < 0.4 || isNight() ? "" : "none";
      $("btnRest").innerHTML = S.resting ? "Aufstehen <small>X</small>" : "Hinsetzen <small>X</small>";
      if (game.input && game.input.stance) {
        $("btnLow").textContent = ["Ducken", "Hinlegen", "Aufstehen"][game.input.stance.want];
        $("btnLow").style.display = S.swimming || S.resting || game.climbing.climb ? "none" : "";
      }
      var hh = Math.floor(S.hour), mm = Math.floor((S.hour - hh) * 60);
      $("clockTxt").textContent = "Tag " + S.day + " · " +
        InselAdventure.TimeSystem.seasonForDay(S.day) + " · " +
        (hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm +
        " · " + game.sky.weatherNow.label;
      $("clock").classList.toggle("night", isNight());
      $("btnEat").disabled = S.inv.coconut + S.inv.berry + InselAdventure.FruitTrees.NAMES.reduce(function (sum, kind) { return sum + (S.inv[kind] || 0); }, 0) +
        S.inv.fish + S.inv.crab + (S.inv.meat || 0) + (S.inv.frog || 0) + (S.inv.bread || 0) +
        InselAdventure.CookRules.TYPES.reduce(function (sum, type) { return sum + (S.inv[type] || 0); }, 0) +
        (S.inv.smokedFish || 0) + (S.inv.smokedMeat || 0) + (S.inv.smokedCrab || 0) +
        (S.inv.saltedFish || 0) + (S.inv.saltedMeat || 0) === 0;
      var breathRow = $("breathRow");
      if (breathRow) {
        breathRow.style.display = S.swimming || S.diving ? "flex" : "none";
        $("breathFill").style.width = clamp(S.breath, 0, 100) + "%";
        $("breathNum").textContent = Math.round(S.breath);
        breathRow.classList.toggle("low", S.breath < 35);
      }
      ["btnDive", "btnRise"].forEach(function (id) {
        var el = $(id);
        if (el) el.style.display = S.swimming ? "flex" : "none";
      });
      refreshToolBelt();
      refreshToolVisibility();
      if (S.inventoryOpen) refreshInventoryPanel(false);
      if (S.logbookOpen) renderLogbook(false);
      game.minimap.drawMinimap();
      if (S.buildOpen) game.buildMenu.refreshBuildPanel();
      game.minimap.updateWaypointHud();
    }
    function bumpChip(type) {
      /* Feedback pulse on the inventory slot when the grid is open;
         the toast already announces gains while it is closed. */
      var c = game.invSlotEls[type];
      if (!c || !S.inventoryOpen) return;
      c.classList.remove("bump");
      void c.offsetWidth;
      c.classList.add("bump");
    }

    return {
      toast, foundLandmarks, objectives, buildCount, refreshHUD, bumpChip
    };
  }

  InselAdventure.GameHud = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.GameHud;
})(typeof window !== "undefined" ? window : globalThis);
