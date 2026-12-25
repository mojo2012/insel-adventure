/**
 * Insel Adventure - the build and craft menu (B) with its cards.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(game) {
    var {
      S, workshops, nearSea, craftContext, BUILDINGS, BUILD_ORDER, TOOLS, TOOL_ORDER, ICONS, COST_LABELS, canAfford, nearCampfire, queuedCraft,
      craftTool, craftVessel, craftItem, buildCount, fillPartCards, tryBuild, toggleBuild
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
    /* Factorio-style build menu with category tabs. Rebuilt only when
       its data signature changes: refreshHUD runs several times per
       second and rebuilding the cards constantly made the hover frame
       flicker. Hover itself only recolors a fixed-width border. */
    var BUILD_TABS = [
      { id: "tools", label: "Werkzeuge",
        intro: "Zum Testen hast du alle Werkzeuge von Anfang an am Werkzeuggürtel — antippen rüstet sie aus: Axt (1) fällt Bäume, Schaufel (2) gräbt, Hammer (3) baut und zertrümmert Felsen, Angel (4) wirfst du am Ufer mit E ins Wasser, Messer (5) schneidet Schilf und Birkenrinde, Säge (6) zerlegt liegende Stämme, Bogen (7) spannt bei gedrücktem E und zielt in Egoperspektive mit Marker in der Bildmitte, Loslassen schießt, Speer (8) stößt und wirft, Sichel (9) schneidet Schilf und Gras; Handschaufel, Machete, Bandsäge, Hacke und Sense wählst du mit Q (durchwechseln), im Inventar oder hier per Antippen. Mit der Hacke ackerst du ein Feld um und säst Körner, mit der Sense erntest du reifes Getreide und mähst hohes Gras. Die ganz großen, uralten Riesenbäume lassen sich nur mit der Bandsäge fällen. Äste schneidest du mit der Machete von lebenden Bäumen. Ersatz kannst du hier herstellen; Material wird beim Einreihen reserviert, Abbrechen gibt es zurück." },
      { id: "parts", label: "Bauen",
        intro: "Baue Stück für Stück. Wähle Material und Bauteil, schau dorthin, wo es hin soll, und setze es mit E oder „Bauen“. Grün passt, Rot geht nicht. Alles rastet am ersten Fundament ein. Was andere Teile trägt, lässt sich erst abreißen, wenn nichts mehr darauf ruht." },
      { id: "furniture", label: "Möbel", buildings: ["mat", "bed", "chest", "cabinet"],
        intro: "Das durchsichtige Möbelstück zeigt, wo es hinkommt; rot heißt, dass es dort nicht geht. Drehe dich, bis die Position passt, und tippe dann darauf. Für Bett und Schrank brauchst du einen Hammer, für die Kiste nicht. Große Bauten gehen nur einzeln als Baustelle — Fortschritt links über dem Werkzeuggürtel." },
      { id: "supplies", label: "Versorgung", buildings: ["fire", "well", "furnace", "kiln", "forge", "smokehouse", "saltPan"],
        intro: "Lagerfeuer und Trinkgefäß für die Nacht und unterwegs, ein Brunnen (Hammer und Schaufel nötig), dazu Werkstoffe: Aus Lehm (beim Graben gefunden, am häufigsten in feuchter Erde nahe Fluss oder See) formst du ein Tongefäß. Birkenkleber schmilzt du aus Birkenrinde im Tongefäß über dem Lagerfeuer aus — dafür musst du am Feuer stehen, das Gefäß bleibt erhalten. Aus 1 Birkenkleber und 1 Holz machst du 2 Fackeln; mit T zündest du eine an, sie brennt fünf Minuten. Pfeile machst du aus 1 Ast, 1 Stein und 1 Grasbüschel (ergibt 3) für den Bogen (Taste 7). Einen Schmelzofen baust du aus 10 Stein und 2 Lehm (Hammer nötig); darin brennst du Ziegel aus 2 Lehm mit 1 Holz, 1 Holzkohle oder 1 Kohle (ergibt 2, mit Holzkohle 3) — Baustoff für Fundamente und Wände aus Stein. In der Köhlerei (8 Holz, 4 Stein, 2 Lehm) verkohlt Holz zu Holzkohle, dem heißen Brennstoff für die Schmiede (8 Stein, 6 Holz, 4 Lehm): Dort schmilzt du Eisenerz und Kupfererz mit Holzkohle oder Kohle zu Barren und schmiedest Metallteile für Türen, Böden und Treppen aus Stein. Im Räucherofen (6 Stein, 6 Holz, 3 Lehm) hängst du je 2 rohe Fische, 2-mal rohes Fleisch oder 2 rohe Krebse mit 1 Holz oder 1 Holzkohle in den Rauch — geräuchert macht es deutlich satter als roh und hält als Vorrat im Schrank. Eine Fischreuse (4 Äste, 4 Schilf) legst du im Flachwasser von Meer, Fluss oder See aus — sie fängt von selbst, Schwimmer und Stange markieren sie, mit E leerst du sie und mit G reparierst oder packst du sie ein. In der Salzsiedepfanne (6 Stein, 4 Lehm, 2 Holz, nahe am Meer bauen) kochst du Meerwasser mit 1 Holz oder 1 Holzkohle zu 2 Salz ein; mit 1 Salz salzt du 2 Fische oder 2-mal Fleisch — gesalzen macht es deutlich satter als roh und hält im Schrank." }
    ];
    var buildTab = "tools";
    var buildPanelSignature = "";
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
    function toolBuildCard(type) {
      var t = TOOLS[type];
      var owned = !!S.tools[type];
      var queued = queuedCraft("tool", type);
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "buildCard" + (owned || queued ? " built" : "");
      btn.disabled = !owned && (queued || !canAfford(t.cost));
      btn.innerHTML = ICONS[type] + "<span><b>" + t.label + "</b> " +
        '<span class="cost">' + (owned
          ? (S.tools.equipped === type ? "✓ ausgerüstet" : "✓ am Gürtel — antippen zum Ausrüsten")
          : queued ? "⏳ in Arbeit"
          : costHtml(t.cost) + " · " + t.craftTime + " s · einreihbar") + "</span><br>" +
        '<span class="cost">' + t.desc + "</span></span>";
      btn.addEventListener("click", function () { craftTool(type); });
      return btn;
    }
    function vesselBuildCard() {
      var vesselQueued = queuedCraft("vessel", "vessel");
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "buildCard" + (S.vessel.owned || vesselQueued ? " built" : "");
      btn.disabled = !S.vessel.owned && (vesselQueued || S.inv.coconut < 1);
      btn.innerHTML = ICONS.vessel + "<span><b>Trinkgefäß</b> " +
        '<span class="cost">' + (S.vessel.owned
          ? "✓ gebastelt — Wasser: " + S.vessel.water + "/3 Schluck (Taste R)"
          : vesselQueued ? "⏳ in Arbeit"
          : '<span class="' + (S.inv.coconut >= 1 ? "" : "lack") + '">' + S.inv.coconut + "/1 Kokosnuss</span> · ohne Werkzeuge · " + InselAdventure.Catalogs.vesselCraftTime + " s · einreihbar") +
        "</span><br>" +
        '<span class="cost">Aus einer Kokosnuss gebastelt. An Fluss, See oder Brunnen füllen, unterwegs daraus trinken.</span></span>';
      btn.addEventListener("click", function () { craftVessel(); });
      return btn;
    }
    function recipeBuildCard(type) {
      var recipe = InselAdventure.Catalogs.recipes[type];
      var option = InselAdventure.BirchRules.recipeOption(type, craftContext());
      var queued = game.craftQueue.filter(function (j) {
        return j.kind === "item" && j.type === type;
      }).length;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "buildCard" + ((S.inv[type] || 0) > 0 ? " built" : "");
      btn.disabled = !option.enabled;
      var reason = option.reason === "fire"
        ? ' · <span class="need">Nur am Lagerfeuer — geh zu einem Feuer</span>'
        : option.reason === "furnace"
          ? ' · <span class="need">Nur am Schmelzofen — geh zu einem Ofen</span>'
          : option.reason === "kiln"
            ? ' · <span class="need">Nur an der Köhlerei — geh zu einem Meiler</span>'
            : option.reason === "forge"
              ? ' · <span class="need">Nur an der Schmiede — geh zu einer Schmiede</span>'
              : option.reason === "smokehouse"
                ? ' · <span class="need">Nur am Räucherofen — geh zu einer Räucherkammer</span>'
                : option.reason === "saltPan"
                  ? ' · <span class="need">Nur an der Salzsiedepfanne — geh zu einer Pfanne</span>'
                  : option.reason === "sea"
                    ? ' · <span class="need">Meerwasser nötig — die Pfanne muss nahe am Meer stehen</span>'
                : option.reason === "fuel"
                  ? ' · <span class="need">Brennstoff nötig: ' + (InselAdventure.SmokeRules.isSmoked(type) || type === "salt" ? "1 Holz oder 1 Holzkohle" : "1 Holzkohle oder 1 Kohle") + '</span>'
                : option.reason === "pan" ? ' · <span class="need">Pfanne nötig (Schmiede)</span>'
                : option.reason === "vessel"
          ? ' · <span class="need">Tongefäß nötig (3 Lehm)</span>'
          : option.reason === "material" && type === "torch"
            ? ' · <span class="need">Dafür brauchst du 1 Birkenkleber und 1 Holz</span>' : "";
      btn.innerHTML = ICONS[type] + "<span><b>" + recipe.label +
        (recipe.yield > 1 ? " ×" + recipe.yield : "") + "</b> " +
        '<span class="cost">' + ((S.inv[type] || 0) > 0
          ? "✓ " + S.inv[type] + " dabei · noch einmal: " : "") +
        (type === "salt" ? "Meerwasser" + (option.cost ? " · " : "") : "") +
        costHtml(option.cost || recipe.cost) + (recipe.altCost && !option.cost ? " oder " + costHtml(recipe.altCost) : "") + (recipe.fuel && !option.cost ? (type === "brick" ? " + 1 Holz, Holzkohle oder Kohle" : InselAdventure.SmokeRules.isSmoked(type) || type === "salt" ? " + 1 Holz oder Holzkohle" : " + 1 Holzkohle oder Kohle") : "") + " · " + recipe.craftTime + " s · einreihbar" +
        (queued ? " · ⏳ " + queued + "× in der Warteschlange" : "") + reason +
        "</span><br>" +
        '<span class="cost">' + recipe.desc + "</span></span>";
      btn.addEventListener("click", function () { craftItem(type); });
      return btn;
    }
    function buildingBuildCard(key) {
      var b = BUILDINGS[key];
      var builtCount = buildCount(key);
      var needsHammer = b.hammer && !S.tools.hammer;
      var needsShovel = b.shovel && !S.tools.shovel;
      var needsTool = needsHammer || needsShovel;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "buildCard" + (builtCount ? " built" : "") + (needsTool ? " locked" : "");
      btn.disabled = !needsTool && !canAfford(b.cost);
      var costLine = (game.activeBuild && game.activeBuild.key === key
          ? "⏳ Baustelle läuft links · "
          : builtCount ? "Steht schon " + builtCount + "× ✓ · noch einmal: " : "") +
        costHtml(b.cost) + " · Bauzeit " + b.buildTime + " s" +
        (needsHammer && needsShovel ? ' · <span class="need">🔨 Hammer und Schaufel nötig</span>'
          : needsHammer ? ' · <span class="need">🔨 Hammer nötig</span>'
          : needsShovel ? ' · <span class="need">Schaufel nötig</span>' : "");
      btn.innerHTML = ICONS[key] + "<span><b>" + b.label + "</b> " +
        '<span class="cost">' + costLine + "</span><br>" +
        '<span class="cost">' + b.desc + "</span></span>";
      btn.addEventListener("mouseenter", function () { S.buildKind = key; });
      btn.addEventListener("focus", function () { S.buildKind = key; });
      btn.addEventListener("click", function () { S.buildKind = key; tryBuild(key); });
      return btn;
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
          var def = buildTabDef();
          if (def.buildings && def.buildings.length) S.buildKind = def.buildings[0];
          refreshBuildPanel(true);
        });
        tabsWrap.appendChild(b);
      });
      var def = buildTabDef();
      $("buildIntro").textContent = def.intro;
      var wrap = $("buildCards");
      wrap.innerHTML = "";
      if (buildTab === "tools") {
        TOOL_ORDER.forEach(function (type) { wrap.appendChild(toolBuildCard(type)); });
      } else if (buildTab === "parts") {
        fillPartCards(wrap);
      } else if (buildTab === "supplies") {
        wrap.appendChild(vesselBuildCard());
        InselAdventure.Catalogs.recipeOrder.forEach(function (type) {
          wrap.appendChild(recipeBuildCard(type));
        });
        def.buildings.forEach(function (key) { wrap.appendChild(buildingBuildCard(key)); });
      } else {
        def.buildings.forEach(function (key) { wrap.appendChild(buildingBuildCard(key)); });
      }
    }

    return {
      costHtml, get buildTab() { return buildTab; }, set buildTab(value) { buildTab = value; }, openBuildTab, refreshBuildPanel
    };
  }

  InselAdventure.BuildMenu = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.BuildMenu;
})(typeof window !== "undefined" ? window : globalThis);
