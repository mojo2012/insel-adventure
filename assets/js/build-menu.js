/**
 * Insel Adventure - the build and craft menu (B): the list and the chosen entry.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(game) {
    var {
      S, workshops, nearSea, craftContext, BUILDINGS, BUILD_ORDER, TOOLS, TOOL_ORDER, ICONS, COST_LABELS, canAfford, nearCampfire, queuedCraft,
      craftTool, craftVessel, craftItem, buildCount, costText, sfx, fillPartTiers, choosePart, chooseSite, toggleBuild
    } = game;
    var $ = function (id) { return document.getElementById(id); };

    function costHtml(cost) {
      var parts = [];
      Object.keys(cost || {}).forEach(function (type) {
        if (!cost[type]) return;
        parts.push('<span class="' + ((S.inv[type] || 0) >= cost[type] ? "" : "lack") + '">' +
          (S.inv[type] || 0) + "/" + cost[type] + " " + (COST_LABELS[type] || type) + "</span>");
      });
      return parts.join(" · ");
    }
    /* The field book for building: slips on top for the chapters, on the left page
       the list, on the right the drawing and all details of what is chosen there.
       Rebuilt only when its data signature changes, as refreshHUD runs several
       times per second. */
    var BUILD_TABS = [
      { id: "tools", label: "Werkzeuge", intro: "Steckt am Gürtel, was du hast. Ersatz stellst du hier her." },
      { id: "parts", label: "Bauen", intro: "Stück für Stück: Alles rastet am ersten Fundament ein." },
      { id: "furniture", label: "Möbel", buildings: ["mat", "bed", "chest", "cabinet"], intro: "Den Platz suchst du danach draußen aus." },
      { id: "supplies", label: "Versorgung", buildings: ["fire", "well", "furnace", "kiln", "forge", "smokehouse", "saltPan"],
        intro: "Feuer, Öfen und alles, was daraus entsteht." }
    ];
    var buildTab = "tools";
    var buildPanelSignature = "", buildPicked = {};   // what is chosen in each chapter
    function openBuildTab(tabId) {
      toggleBuild(true);
      buildTab = tabId;
      refreshBuildPanel(true);
    }
    function buildTabDef() {
      for (var i = 0; i < BUILD_TABS.length; i++) {
        if (BUILD_TABS[i].id === buildTab) return BUILD_TABS[i];
      }
      return BUILD_TABS[0];
    }
    /* An entry of the book: { id, icon, name, cost, extra (cost in words), state (note in
       the list), have (it is there already), desc, facts (lines below the costs),
       need (what is missing besides material), act (name of the button), able, run }. */
    function toolEntry(type) {
      var t = TOOLS[type], owned = !!S.tools[type], queued = queuedCraft("tool", type), worn = S.tools.equipped === type;
      return { id: type, icon: ICONS[type], name: t.label, cost: t.cost, have: owned, desc: t.desc,
        state: worn ? "in der Hand" : owned ? "am Gürtel" : queued ? "in Arbeit" : "",
        facts: [t.craftTime + " Sekunden Arbeit"], act: worn ? "Schon in der Hand" : owned ? "In die Hand nehmen" : queued ? "In Arbeit" : "Herstellen",
        able: owned ? !worn : !queued && canAfford(t.cost), run: function () { craftTool(type); } };
    }
    function vesselEntry() {
      var owned = S.vessel.owned, queued = queuedCraft("vessel", "vessel"), cost = { coconut: 1 };
      return { id: "vessel", icon: ICONS.vessel, name: "Trinkgefäß", cost: cost, have: owned, state: owned ? S.vessel.water + " von 3 Schluck" : queued ? "in Arbeit" : "",
        desc: "Aus einer Kokosnuss gebastelt. An Fluss, See oder Brunnen füllen, unterwegs daraus trinken (Taste R).",
        facts: ["ohne Werkzeug", InselAdventure.Catalogs.vesselCraftTime + " Sekunden Arbeit"], act: owned ? "Füllen oder trinken" : queued ? "In Arbeit" : "Herstellen",
        able: owned || !queued && S.inv.coconut >= 1, run: function () { craftVessel(); } };
    }
    var RECIPE_NEEDS = {
      fire: "Nur am Lagerfeuer — geh zu einem Feuer", furnace: "Nur am Schmelzofen — geh zu einem Ofen", kiln: "Nur an der Köhlerei — geh zu einem Meiler",
      forge: "Nur an der Schmiede — geh zu einer Schmiede", smokehouse: "Nur am Räucherofen — geh zu einer Räucherkammer",
      saltPan: "Nur an der Salzsiedepfanne — geh zu einer Pfanne", sea: "Meerwasser nötig — die Pfanne muss nahe am Meer stehen",
      pan: "Pfanne nötig (Schmiede)", vessel: "Tongefäß nötig (3 Lehm)"
    };
    function recipeEntry(type) {
      var recipe = InselAdventure.Catalogs.recipes[type], option = InselAdventure.BirchRules.recipeOption(type, craftContext()), have = S.inv[type] || 0;
      var queued = game.craftQueue.filter(function (j) { return j.kind === "item" && j.type === type; }).length;
      var light = InselAdventure.SmokeRules.isSmoked(type) || type === "salt", need = RECIPE_NEEDS[option.reason] || "";
      if (option.reason === "fuel") need = "Brennstoff nötig: " + (light ? "1 Holz oder 1 Holzkohle" : "1 Holzkohle oder 1 Kohle");
      if (option.reason === "material" && type === "torch") need = "Dafür brauchst du 1 Birkenkleber und 1 Holz";
      var facts = [recipe.craftTime + " Sekunden Arbeit"];
      if (type === "salt") facts.unshift("dazu Meerwasser");
      if (recipe.altCost && !option.cost) facts.unshift("oder " + costText(recipe.altCost));
      if (recipe.fuel && !option.cost) facts.unshift("dazu " + (type === "brick" ? "1 Holz, Holzkohle oder Kohle" : light ? "1 Holz oder Holzkohle" : "1 Holzkohle oder Kohle"));
      if (queued) facts.push(queued + "× in der Warteschlange");
      return { id: type, icon: ICONS[type], name: recipe.label + (recipe.yield > 1 ? " ×" + recipe.yield : ""), cost: option.cost || recipe.cost, have: have > 0,
        state: have ? have + " dabei" : "", desc: recipe.desc, facts: facts, need: need, act: "Herstellen", able: option.enabled, run: function () { craftItem(type); } };
    }
    function buildingEntry(key) {
      var b = BUILDINGS[key], built = buildCount(key), missing = [];
      if (b.hammer && !S.tools.hammer) missing.push("Hammer");
      if (b.shovel && !S.tools.shovel) missing.push("Schaufel");
      var underWay = game.activeBuild && game.activeBuild.key === key;
      return { id: key, icon: ICONS[key], name: b.label, cost: b.cost, have: built > 0, state: underWay ? "im Bau" : built ? "steht " + built + "×" : "", desc: b.desc,
        facts: [b.buildTime + " Sekunden Bauzeit"], need: missing.length ? missing.join(" und ") + " nötig" : "", act: "Platz aussuchen",
        able: !missing.length && !game.activeBuild && canAfford(b.cost), run: function () { chooseSite(key); } };
    }
    function partEntry(type) {
      var piece = InselAdventure.BuildingGrid.PIECES[type], cost = piece.cost[game.partTier];
      return { id: type, icon: game.PART_ICONS[type], name: piece.label, cost: cost, state: "", desc: piece.desc,
        facts: [piece.time + " Sekunden Bauzeit", "Schau draußen dorthin, wo es hin soll. Grün passt, Rot geht nicht."], act: "Platz aussuchen", able: true, run: function () { choosePart(type); } };
    }
    function buildEntries() {
      if (buildTab === "tools") return TOOL_ORDER.map(toolEntry);
      if (buildTab === "parts") return InselAdventure.BuildingGrid.ORDER.map(partEntry);
      var places = buildTabDef().buildings.map(buildingEntry);
      return buildTab === "supplies" ? places.concat(vesselEntry(), InselAdventure.Catalogs.recipeOrder.map(recipeEntry)) : places;
    }
    function pickedEntry(entries) {
      return entries.find(function (e) { return e.id === buildPicked[buildTab]; }) || entries[0];
    }
    /** Chooses the entry with this number in the list. */
    function pickBuildEntry(index) {
      var entry = buildEntries()[index];
      if (entry) { buildPicked[buildTab] = entry.id; refreshBuildPanel(true); }
    }
    function runBuildEntry() {
      var entry = pickedEntry(buildEntries());
      if (entry.able) entry.run(); else sfx.denied();
    }
    function buildRow(entry, chosen) {
      var row = document.createElement("button"), short = !canAfford(entry.cost);
      row.type = "button";
      row.className = "buildCard" + (chosen ? " chosen" : "") + (entry.have ? " built" : "") + (!entry.able && !entry.have ? " locked" : "");
      row.setAttribute("aria-pressed", chosen ? "true" : "false");
      row.innerHTML = entry.icon + "<b>" + entry.name + '</b><span class="cost' + (entry.state ? " state" : short ? " lack" : "") + '">' + (entry.state || costText(entry.cost)) + "</span>";
      row.addEventListener("click", function () { buildPicked[buildTab] = entry.id; refreshBuildPanel(true); });
      row.addEventListener("dblclick", runBuildEntry);
      return row;
    }
    function buildDetail(entry) {
      var lines = Object.keys(entry.cost || {}).filter(function (type) { return entry.cost[type]; }).map(function (type) {
        var one = {}, have = S.inv[type] || 0;
        one[type] = entry.cost[type];
        return '<li class="' + (have >= entry.cost[type] ? "" : "lack") + '"><span>' + costText(one) + "</span><span>habe " + have + "</span></li>";
      });
      $("buildDrawing").innerHTML = entry.icon;
      $("buildName").textContent = entry.name;
      $("buildDesc").textContent = entry.desc + (/[.!]$/.test(entry.desc) ? "" : ".");
      $("buildCosts").innerHTML = lines.join("");
      $("buildFacts").textContent = entry.facts.join(" · ");
      $("buildNeed").textContent = entry.need || "";
      var act = $("btnBuildDo");
      act.textContent = entry.act;
      act.disabled = !entry.able;
    }
    function refreshBuildPanel(force) {
      var sig = buildTab + game.partTier + "|" + S.inv.wood + "," + S.inv.stone + "," + S.inv.coconut +
        "," + (S.inv.clay || 0) + "," + (S.inv.birchBark || 0) + "," + (S.inv.reed || 0) + "," +
        (S.inv.clayPot || 0) + "," + (S.inv.birchGlue || 0) + "," + (S.inv.torch || 0) + "," +
        (S.inv.branch || 0) + "," + (S.inv.grassTuft || 0) + "," + (S.inv.arrow || 0) + "," +
        (S.inv.brick || 0) + "," + (S.inv.coal || 0) + "," + (S.inv.charcoal || 0) + "," +
        (S.inv.ironOre || 0) + "," + (S.inv.copperOre || 0) + "," +
        (S.inv.ironBar || 0) + "," + (S.inv.copperBar || 0) + "," + (S.inv.metalParts || 0) + "," +
        (S.inv.fish || 0) + "," + (S.inv.meat || 0) + "," + (S.inv.crab || 0) + "," + (S.inv.frog || 0) + "," +
        (S.inv.smokedFish || 0) + "," + (S.inv.smokedMeat || 0) + "," + (S.inv.smokedCrab || 0) + "," +
        (S.inv.grain || 0) + "," + (S.inv.flour || 0) + "," + (S.inv.bread || 0) + "," +
        (S.inv.fishTrap || 0) + "," + (S.inv.salt || 0) + "," +
        (S.inv.saltedFish || 0) + "," + (S.inv.saltedMeat || 0) + "," + (S.inv.porcini || 0) + "," + (S.inv.pan || 0) + "," + (S.inv.rope || 0) + "," + (S.inv.ladder || 0) + "," +
        InselAdventure.CookRules.TYPES.map(function (type) { return S.inv[type] || 0; }).join() + "," +
        (nearCampfire() ? 1 : 0) + workshops.KINDS.map(function (kind) { return workshops.near(kind) ? kind : ""; }).join(",") +
        (nearSea() ? 64 : 0) +
        "|" + TOOL_ORDER.map(function (t) { return S.tools[t] ? 1 : 0; }).join("") +
        S.tools.equipped +
        "|" + (S.vessel.owned ? S.vessel.water : -1) +
        "|" + game.craftQueue.map(function (j) { return j.kind + ":" + j.type; }).join(",") +
        "|" + (game.activeBuild ? game.activeBuild.key : "") +
        "|" + BUILD_ORDER.map(buildCount).join(",");
      if (!force && sig === buildPanelSignature) return;
      buildPanelSignature = sig;
      var tabsWrap = $("buildTabs");
      tabsWrap.innerHTML = "";
      BUILD_TABS.forEach(function (tab) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "buildTab" + (tab.id === buildTab ? " active" : "");
        b.textContent = tab.label;
        b.setAttribute("role", "tab");
        b.setAttribute("aria-selected", tab.id === buildTab ? "true" : "false");
        b.addEventListener("click", function () {
          buildTab = tab.id;
          refreshBuildPanel(true);
        });
        tabsWrap.appendChild(b);
      });
      $("buildIntro").textContent = buildTabDef().intro;
      var entries = buildEntries(), chosen = pickedEntry(entries), wrap = $("buildCards"), list = document.createDocumentFragment();
      $("buildTiers").hidden = buildTab !== "parts";
      if (buildTab === "parts") fillPartTiers();
      entries.forEach(function (entry) { list.appendChild(buildRow(entry, entry === chosen)); });
      /* The list stays where it was scrolled to. */
      var top = wrap.scrollTop;
      wrap.replaceChildren(list);
      wrap.scrollTop = buildShownTab === buildTab ? top : 0;
      buildShownTab = buildTab;
      buildDetail(chosen);
    }
    var buildShownTab = "";

    return {
      costHtml, get buildTab() { return buildTab; }, set buildTab(value) { buildTab = value; }, openBuildTab, refreshBuildPanel, pickBuildEntry, runBuildEntry
    };
  }

  InselAdventure.BuildMenu = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.BuildMenu;
})(typeof window !== "undefined" ? window : globalThis);
