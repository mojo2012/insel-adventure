/**
 * Insel Adventure - the build and craft menu (B): the list and the chosen entry.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(game) {
    var {
      S, workshops, nearSea, craftContext, BUILDINGS, BUILD_ORDER, TOOLS, TOOL_ORDER, ICONS, costName, canAfford, nearCampfire, queuedCraft,
      craftTool, craftVessel, craftItem, buildCount, costText, fuelText, sfx, fillPartTiers, choosePart, chooseSite, toggleBuild
    } = game;
    var $ = function (id) { return document.getElementById(id); };

    function costHtml(cost) {
      var parts = [];
      Object.keys(cost || {}).forEach(function (type) {
        if (!cost[type]) return;
        parts.push('<span class="' + ((S.inv[type] || 0) >= cost[type] ? "" : "lack") + '">' +
          (S.inv[type] || 0) + "/" + cost[type] + " " + costName(type, 2) + "</span>");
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
      { id: "furniture", label: "Möbel", intro: "Den Platz suchst du danach draußen aus." },
      { id: "supplies", label: "Versorgung", intro: "Feuer, Öfen und alles, was daraus entsteht." }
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
    function recipeEntry(type) {
      var recipe = InselAdventure.Catalogs.recipes[type], option = InselAdventure.BirchRules.recipeOption(type, craftContext()), have = S.inv[type] || 0;
      var queued = game.craftQueue.filter(function (j) { return j.kind === "item" && j.type === type; }).length;
      var place = InselAdventure.Catalogs.places[option.reason], need = "", facts = [recipe.craftTime + " Sekunden Arbeit"];
      if (place) need = place.need;
      else if (option.reason === "fuel") need = "Brennstoff nötig: " + fuelText(recipe);
      else if (option.reason === "material") need = recipe.need || "";
      else if (option.reason) need = InselAdventure.Catalogs.items[recipe.requiresItem].need;
      if (recipe.extra) facts.unshift(recipe.extra);
      if (recipe.altCost && !option.cost) facts.unshift("oder " + costText(recipe.altCost));
      if (recipe.fuel && !option.cost) facts.unshift("dazu " + fuelText(recipe));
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
      var places = BUILD_ORDER.filter(function (key) { return BUILDINGS[key].page === buildTab; }).map(buildingEntry);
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
      var sig = buildTab + game.partTier + "|" + Object.keys(InselAdventure.Catalogs.items).map(function (type) { return S.inv[type] || 0; }).join() + "," +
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
