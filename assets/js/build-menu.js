/**
 * Insel Adventure - the build and craft menu (B): the list and the chosen entry.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(game) {
        const {
            S, nearSea, craftContext, BUILDINGS, BUILD_ORDER, TOOLS, TOOL_ORDER, ICONS, costName, canAfford, nearCampfire, queuedCraft,
            craftTool, craftVessel, craftItem, buildCount, costText, fuelText, sfx, fillPartTiers, choosePart, chooseSite, toggleBuild
        } = game;
        const $ = function (id) {
            return document.getElementById(id);
        };

        function costHtml(cost) {
            const parts = [];
            Object.keys(cost || {}).forEach(function (type) {
                if (!cost[type]) {
                    return;
                }
                parts.push('<span class="' + ((S.inv[type] || 0) >= cost[type] ? "" : "lack") + '">' +
          (S.inv[type] || 0) + "/" + cost[type] + " " + costName(type, 2) + "</span>");
            });
            return parts.join(" · ");
        }
        /* The field book for building: slips on top for the chapters, on the left page
           the list, on the right the drawing and all details of what is chosen there.
           Rebuilt only when its data signature changes, as refreshHUD runs several
           times per second. */
        const BUILD_TABS = [
            { id: "tools", label: phrase("buildMenu.tools"), intro: phrase("buildMenu.whatHaveHangsBelt") },
            { id: "parts", label: phrase("buildMenu.parts"), intro: phrase("buildMenu.piecePieceEverythingSnaps") },
            { id: "furniture", label: phrase("buildMenu.furniture"), intro: phrase("buildMenu.pickSpotOutsideAfterward") },
            { id: "supplies", label: phrase("buildMenu.supplies"), intro: phrase("buildMenu.fireFurnacesEverythingMade") }
        ];
        let buildTab = "tools";
        let buildPanelSignature = "";
        const buildPicked = {};   // what is chosen in each chapter
        function openBuildTab(tabId) {
            toggleBuild(true);
            buildTab = tabId;
            refreshBuildPanel(true);
        }
        function buildTabDef() {
            for (let i = 0; i < BUILD_TABS.length; i++) {
                if (BUILD_TABS[i].id === buildTab) {
                    return BUILD_TABS[i];
                }
            }
            return BUILD_TABS[0];
        }
        /* An entry of the book: { id, icon, name, cost, extra (cost in words), state (note in
           the list), have (it is there already), desc, facts (lines below the costs),
           need (what is missing besides material), act (name of the button), able, run }. */
        function toolEntry(type) {
            const t = TOOLS[type], owned = !!S.tools[type], queued = queuedCraft("tool", type), worn = S.tools.equipped === type;
            return { id: type, icon: ICONS[type], name: t.label, cost: t.cost, have: owned, desc: t.desc,
                state: worn ? phrase("buildMenu.hand") : owned ? phrase("buildMenu.belt") : queued ? phrase("buildMenu.progress") : "",
                facts: [phrase("buildMenu.craftTimeSecondsWork", { craftTime: t.craftTime })], act: worn ? phrase("buildMenu.alreadyHand") : owned ? phrase("buildMenu.takeHand") : queued ? phrase("buildMenu.progress2") : phrase("buildMenu.make"),
                able: owned ? !worn : !queued && canAfford(t.cost), run: function () {
                    craftTool(type);
                } };
        }
        function vesselEntry() {
            const owned = S.vessel.owned, queued = queuedCraft("vessel", "vessel"), cost = InselAdventure.Catalogs.vessel.cost;
            return { id: "vessel", icon: ICONS.vessel, name: phrase("buildMenu.drinkingVessel"), cost: cost, have: owned, state: owned ? phrase("buildMenu.water3Sips", { water: S.vessel.water }) : queued ? phrase("buildMenu.progress") : "",
                desc: phrase("buildMenu.madeCoconutFillRiver"),
                facts: [phrase("buildMenu.noToolsNeeded"), phrase("buildMenu.vesselCraftTimeSeconds", { vesselCraftTime: InselAdventure.Catalogs.vessel.craftTime })], act: owned ? phrase("buildMenu.fillDrink") : queued ? phrase("buildMenu.progress2") : phrase("buildMenu.make"),
                able: owned || !queued && canAfford(cost), run: function () {
                    craftVessel();
                } };
        }
        function recipeEntry(type) {
            const recipe = InselAdventure.Catalogs.recipes[type], option = InselAdventure.BirchRules.recipeOption(type, craftContext()), have = S.inv[type] || 0;
            const queued = game.craftQueue.filter(function (j) {
                return j.kind === "item" && j.type === type;
            }).length;
            const place = InselAdventure.Catalogs.places[option.reason];
            let need = "";
            const facts = [phrase("buildMenu.craftTimeSecondsWork", { craftTime: recipe.craftTime })];
            if (place) {
                need = place.need;
            } else if (option.reason === "fuel") {
                need = phrase("buildMenu.fuelNeededFuel", { fuel: fuelText(recipe) });
            } else if (option.reason === "material") {
                need = recipe.need || "";
            } else if (option.reason) {
                need = InselAdventure.Catalogs.items[recipe.using].need;
            }
            if (recipe.extra) {
                facts.unshift(recipe.extra);
            }
            if (recipe.altCost && !option.cost) {
                facts.unshift(phrase("buildMenu.cost", { cost: costText(recipe.altCost) }));
            }
            if (recipe.fuel && !option.cost) {
                facts.unshift(phrase("buildMenu.plusFuel", { fuel: fuelText(recipe) }));
            }
            if (queued) {
                facts.push(phrase("buildMenu.queuedQueue", { queued }));
            }
            return { id: type, icon: ICONS[type], name: recipe.label + (recipe.yield > 1 ? " ×" + recipe.yield : ""), cost: option.cost || recipe.cost, have: have > 0,
                state: have ? phrase("buildMenu.haveHave", { have }) : "", desc: recipe.desc, facts: facts, need: need, act: phrase("buildMenu.make"), able: option.enabled, run: function () {
                    craftItem(type);
                } };
        }
        function buildingEntry(key) {
            const b = BUILDINGS[key], built = buildCount(key), /** @type {string[]} */ missing = [];
            (b.tools || []).forEach(function (/** @type {string} */ type) {
                if (!S.tools[type]) {
                    missing.push(InselAdventure.inside(TOOLS[type].label));
                }
            });
            const underWay = game.activeBuild && game.activeBuild.key === key;
            return { id: key, icon: ICONS[key], name: b.label, cost: b.cost, have: built > 0, state: underWay ? phrase("buildMenu.underConstruction") : built ? phrase("buildMenu.builtBuilt", { built }) : "", desc: b.desc,
                facts: [phrase("buildMenu.buildTimeSecondsBuild", { buildTime: b.buildTime })], need: missing.length ? phrase("buildMenu.toolsNeededList", { list: InselAdventure.listed(missing) }) : "", act: phrase("buildMenu.chooseSpot"),
                able: !missing.length && !game.activeBuild && canAfford(b.cost), run: function () {
                    chooseSite(key);
                } };
        }
        function partEntry(type) {
            const piece = InselAdventure.Catalogs.pieces[type], cost = piece.cost[game.partTier];
            return { id: type, icon: game.partIcon(type), name: piece.label, cost: cost, state: "", desc: piece.desc,
                facts: [phrase("buildMenu.timeSecondsBuild", { time: piece.time }), phrase("buildMenu.outsideLookPlaceWhere")], act: phrase("buildMenu.chooseSpot"), able: true, run: function () {
                    choosePart(type);
                } };
        }
        function buildEntries() {
            if (buildTab === "tools") {
                return TOOL_ORDER.map(toolEntry);
            }
            if (buildTab === "parts") {
                return Object.keys(InselAdventure.Catalogs.pieces).map(partEntry);
            }
            const places = BUILD_ORDER.filter(function (key) {
                return BUILDINGS[key].page === buildTab;
            }).map(buildingEntry);
            return buildTab === "supplies" ? places.concat(vesselEntry(), InselAdventure.Catalogs.recipeOrder.map(recipeEntry)) : places;
        }
        function pickedEntry(entries) {
            return entries.find(function (e) {
                return e.id === buildPicked[buildTab];
            }) || entries[0];
        }
        /** Chooses the entry with this number in the list. */
        function pickBuildEntry(index) {
            const entry = buildEntries()[index];
            if (entry) {
                buildPicked[buildTab] = entry.id; refreshBuildPanel(true);
            }
        }
        function runBuildEntry() {
            const entry = pickedEntry(buildEntries());
            if (entry.able) {
                entry.run();
            } else {
                sfx.denied();
            }
        }
        function buildRow(entry, chosen) {
            const row = document.createElement("button"), short = !canAfford(entry.cost);
            row.type = "button";
            row.className = "buildCard" + (chosen ? " chosen" : "") + (entry.have ? " built" : "") + (!entry.able && !entry.have ? " locked" : "");
            row.setAttribute("aria-pressed", chosen ? "true" : "false");
            row.innerHTML = entry.icon + "<b>" + entry.name + '</b><span class="cost' + (entry.state ? " state" : short ? " lack" : "") + '">' + (entry.state || costText(entry.cost)) + "</span>";
            row.addEventListener("click", function () {
                buildPicked[buildTab] = entry.id; refreshBuildPanel(true);
            });
            row.addEventListener("dblclick", runBuildEntry);
            return row;
        }
        function buildDetail(entry) {
            const lines = Object.keys(entry.cost || {}).filter(function (type) {
                return entry.cost[type];
            }).map(function (type) {
                const one = {}, have = S.inv[type] || 0;
                one[type] = entry.cost[type];
                return '<li class="' + (have >= entry.cost[type] ? "" : "lack") + '"><span>' + costText(one) + "</span><span>" + (phrase("buildMenu.haveHave2", { have })) + "</span></li>";
            });
            $("buildDrawing").innerHTML = entry.icon;
            $("buildName").textContent = entry.name;
            $("buildDesc").textContent = entry.desc + (/[.!]$/.test(entry.desc) ? "" : ".");
            $("buildCosts").innerHTML = lines.join("");
            $("buildFacts").textContent = entry.facts.join(" · ");
            $("buildNeed").textContent = entry.need || "";
            const act = $("btnBuildDo");
            act.textContent = entry.act;
            act.disabled = !entry.able;
        }
        function refreshBuildPanel(force) {
            const sig = buildTab + game.partTier + "|" + Object.keys(InselAdventure.Catalogs.items).map(function (type) {
                return S.inv[type] || 0;
            }).join() + "," +
        (nearCampfire() ? 1 : 0) + InselAdventure.Abilities.Workshop.here(game.entities).map(function (/** @type {any} */ e) {
                return e.kind;
            }).join(",") +
        (nearSea() ? 64 : 0) +
        "|" + TOOL_ORDER.map(function (t) {
                return S.tools[t] ? 1 : 0;
            }).join("") +
        S.tools.equipped +
        "|" + (S.vessel.owned ? S.vessel.water : -1) +
        "|" + game.craftQueue.map(function (j) {
                return j.kind + ":" + j.type;
            }).join(",") +
        "|" + (game.activeBuild ? game.activeBuild.key : "") +
        "|" + BUILD_ORDER.map(buildCount).join(",");
            if (!force && sig === buildPanelSignature) {
                return;
            }
            buildPanelSignature = sig;
            const tabsWrap = $("buildTabs");
            tabsWrap.innerHTML = "";
            BUILD_TABS.forEach(function (tab) {
                const b = document.createElement("button");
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
            const entries = buildEntries(), chosen = pickedEntry(entries), wrap = $("buildCards"), list = document.createDocumentFragment();
            $("buildTiers").hidden = buildTab !== "parts";
            if (buildTab === "parts") {
                fillPartTiers();
            }
            entries.forEach(function (entry) {
                list.appendChild(buildRow(entry, entry === chosen));
            });
            /* The list stays where it was scrolled to. */
            const top = wrap.scrollTop;
            wrap.replaceChildren(list);
            wrap.scrollTop = buildShownTab === buildTab ? top : 0;
            buildShownTab = buildTab;
            buildDetail(chosen);
        }
        let buildShownTab = "";

        return {
            costHtml, get buildTab() {
                return buildTab;
            }, set buildTab(value) {
                buildTab = value;
            }, openBuildTab, refreshBuildPanel, pickBuildEntry, runBuildEntry
        };
    }

    InselAdventure.BuildMenu = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.BuildMenu;
    }
})(typeof window !== "undefined" ? window : globalThis);
