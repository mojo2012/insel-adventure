/**
 * Insel Adventure - the queue of hand crafting, building sites and cooking.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(THREE, game) {
        const {
            clamp, scene, models, addCollider, softSprite, S, toolBelt, home, nearSea, craftContext, BUILDINGS, TOOLS, ITEMS, noiseBurst, sfx,
            ICONS, discoverItem, recordDiscovery, costText, canAfford, payCost, inDeepWater, equipTool, toast, buildCount, refreshHUD, bumpChip,
            vesselAction
        } = game;
        const RECIPES = InselAdventure.Catalogs.recipes, PLACES = InselAdventure.Catalogs.places, WORDS = InselAdventure.Catalogs.work;
        const fillText = InselAdventure.fillText;
        const $ = function (id) {
            return document.getElementById(id);
        };

        /* ================= Hand crafting queue + construction =================
           Factorio-style: small items (tools, drinking vessel) can be queued
           one after another; materials are reserved (deducted) when queued
           and refunded on cancel. Tools are unique on the belt, so a tool
           that is owned or already queued cannot be queued again. Large
           placed builds cannot be queued: only one construction site at a
           time, shown transparent until it becomes usable on
           completion. Queue, progress and the active site persist in the
           autosave, so reloading neither loses nor duplicates work. */
        let craftQueue = [];
        let activeBuild = null;
        let craftPanelTimer = 0;
        function craftJobLabel(job) {
            return job.kind === "vessel" ? phrase("crafting.drinkingVessel")
                : job.kind === "item" ? RECIPES[job.type].label
                    : TOOLS[job.type].label;
        }
        function craftJobIcon(job) {
            return job.kind === "vessel" ? ICONS.vessel : ICONS[job.type];
        }
        /** Nearest fire within reach, or null. Glue is made at the fire. */
        function nearCampfire() {
            return InselAdventure.Abilities.Fire.near(game.entities);
        }
        function queuedCraft(kind, type) {
            return craftQueue.some(function (job) {
                return job.kind === kind && job.type === type;
            });
        }
        function refundCost(cost) {
            Object.keys(cost || {}).forEach(function (type) {
                S.inv[type] = (S.inv[type] || 0) + (cost[type] || 0);
            });
        }
        function enqueueCraft(job) {
            craftQueue.push(job);
            refreshCraftPanel(true);
            if (S.buildOpen) {
                game.buildMenu.refreshBuildPanel();
            }
            refreshHUD();
            game.saving.saveGame("action");
        }
        function craftTool(type) {
            if (S.mode !== "playing" || S.sleeping) {
                return;
            }
            const t = TOOLS[type];
            if (S.tools[type]) {
                equipTool(type, true); return;
            }
            if (queuedCraft("tool", type)) {
                toast(phrase("crafting.labelAlreadyQueueLeft", { label: t.label }));
                sfx.denied();
                return;
            }
            if (!canAfford(t.cost)) {
                toast(phrase("crafting.missingMaterialsLabelCosts", { label: t.label, cost: costText(t.cost) }));
                sfx.denied();
                return;
            }
            payCost(t.cost);
            enqueueCraft({
                kind: "tool", type: type, duration: t.craftTime, progress: 0,
                cost: Object.assign({}, t.cost)
            });
            toast(craftQueue.length > 1
                ? phrase("crafting.labelQueuedWillMade", { label: t.label })
                : phrase("crafting.labelMakingSeeProgress", { label: t.label }));
        }
        function craftVessel() {
            if (S.mode !== "playing" || S.sleeping) {
                return;
            }
            if (S.vessel.owned) {
                vesselAction(); return;
            }
            if (queuedCraft("vessel", "vessel")) {
                toast(phrase("crafting.drinkingVesselAlreadyQueue"));
                sfx.denied();
                return;
            }
            if (!canAfford(InselAdventure.Catalogs.vessel.cost)) {
                toast(phrase("crafting.drinkingVesselNeed1"));
                sfx.denied();
                return;
            }
            payCost(InselAdventure.Catalogs.vessel.cost);
            enqueueCraft({
                kind: "vessel", type: "vessel",
                duration: InselAdventure.Catalogs.vessel.craftTime, progress: 0,
                cost: Object.assign({}, InselAdventure.Catalogs.vessel.cost)
            });
            toast(craftQueue.length > 1
                ? phrase("crafting.drinkingVesselQueuedWill")
                : phrase("crafting.makingDrinkingVesselSee"));
        }
        /** "1 Holz, 1 Holzkohle oder 1 Kohle": the fuels a recipe takes. */
        function fuelText(recipe) {
            const names = recipe.fuel.map(function (fuel) {
                const one = {}; one[fuel] = 1; return costText(one);
            });
            return InselAdventure.listed(names, "disjunction");
        }
        /** Why a recipe cannot be made now, as a sentence. */
        function refusal(option) {
            const recipe = option.recipe, values = { name: recipe.label };
            if (PLACES[option.reason]) {
                return fillText(recipe.missing || PLACES[option.reason].missing, values);
            }
            if (option.reason === "fuel") {
                return fillText(recipe.fuelNeed || WORDS.fuelMissing, { fuel: fuelText(recipe) });
            }
            if (option.reason !== "material") {
                return fillText(ITEMS[recipe.using].missing, values);
            }
            values.cost = InselAdventure.listed([costText(recipe.cost)].concat(recipe.altCost ? costText(recipe.altCost) : []), "disjunction");
            return fillText(WORDS.missing, values);
        }
        /** Queue a recipe: material, food, everything from the workshops. */
        function craftItem(type) {
            if (S.mode !== "playing" || S.sleeping) {
                return;
            }
            const option = InselAdventure.BirchRules.recipeOption(type, craftContext());
            const recipe = option.recipe;
            if (!option.enabled) {
                toast(refusal(option));
                sfx.denied();
                return;
            }
            payCost(option.cost);
            enqueueCraft({
                kind: "item", type: type, duration: recipe.craftTime, progress: 0,
                cost: Object.assign({}, option.cost)
            });
            const fuel = {};
            if (option.fuel) {
                fuel[option.fuel] = 1;
            }
            toast(fillText(craftQueue.length > 1 && (recipe.queued || !recipe.start) ? recipe.queued || WORDS.queued : recipe.start || WORDS.start,
                { name: recipe.label, fuel: costText(fuel), count: InselAdventure.BirchRules.yieldOf(recipe, option.fuel) }));
        }
        function cancelCraftJob(index) {
            const job = craftQueue[index];
            if (!job) {
                return;
            }
            craftQueue.splice(index, 1);
            refundCost(job.cost);
            toast(phrase("crafting.craftJobLabelCanceled", { craftJobLabel: craftJobLabel(job) }));
            refreshCraftPanel(true);
            if (S.buildOpen) {
                game.buildMenu.refreshBuildPanel();
            }
            refreshHUD();
            game.saving.saveGame("action");
        }
        function completeCraftJob(job) {
            sfx.build();
            if (job.kind === "vessel") {
                recordDiscovery("recipe", "vessel", phrase("logbook.vessel"));
                S.vessel.owned = true;
                S.vessel.water = 0;
                toast(phrase("crafting.drinkingVesselFinishedFill"));
            } else if (job.kind === "item") {
                const recipe = RECIPES[job.type];
                recordDiscovery("recipe", job.type, recipe.made);
                const made = InselAdventure.BirchRules.yieldOf(recipe, (recipe.fuel || []).find(function (fuel) {
                    return job.cost[fuel];
                }));
                S.inv[job.type] = (S.inv[job.type] || 0) + made;
                if (InselAdventure.ItemCatalog.HIDDEN_UNTIL_FOUND.indexOf(job.type) >= 0) {
                    discoverItem(job.type);
                }
                bumpChip(job.type);
                const tooFew = recipe.leadsTo && !canAfford(RECIPES[recipe.leadsTo].cost);
                toast(fillText(tooFew ? recipe.tooFew : recipe.finished, { name: recipe.label, count: made }));
            } else {
                if (TOOLS[job.type].made) {
                    recordDiscovery("recipe", job.type, TOOLS[job.type].made);
                }
                toolBelt.grant(job.type, false);
                equipTool(job.type, false);
                toast((inDeepWater() ? phrase("crafting.labelFinishedWillEquipped", { label: TOOLS[job.type].label, desc: TOOLS[job.type].desc }) : phrase("crafting.labelFinishedEquippedDesc", { label: TOOLS[job.type].label, desc: TOOLS[job.type].desc })));
            }
            refreshHUD();
            /* The queue may be empty now: refresh at once, or the panel
               keeps showing the last progress before completion (a rope
               stuck at 97 % / noch 1 s) because updateCrafting only
               refreshes while work remains. */
            refreshCraftPanel(true);
            if (S.buildOpen) {
                game.buildMenu.refreshBuildPanel();
            }
            game.saving.saveGame("action");
        }
        /** The finished look of a large building as something to see through. */
        function buildingGhost(key, x, z, rotY, floor) {
            const made = home.KINDS[key].model({ x: x, z: z, rot: rotY, y: floor });
            const ghost = new InselAdventure.BuildGhost(THREE, made.group);
            scene.add(ghost.group);
            return ghost;
        }
        /** The site gets more solid as the work goes on. */
        function updateConstructionVisual() {
            if (!activeBuild || !activeBuild.site) {
                return;
            }
            activeBuild.site.show(0.35 + 0.5 * clamp(activeBuild.progress / activeBuild.duration, 0, 1), false);
        }
        function startLargeBuild(key, spot, rotY) {
            const b = BUILDINGS[key];
            const site = buildingGhost(key, spot.x, spot.z, rotY, spot.y);
            activeBuild = {
                key: key, x: spot.x, z: spot.z, y: spot.y, rot: rotY,
                duration: b.buildTime, progress: 0,
                cost: Object.assign({}, b.cost),
                site: site,
                collider: spot.y != null ? null : addCollider(spot.x, spot.z,
                    Math.max(0.9, b.radius * 0.82), true)
            };
            updateConstructionVisual();
            refreshCraftPanel(true);
        }
        function removeConstructionSite() {
            if (!activeBuild) {
                return;
            }
            activeBuild.site.dispose();
            if (activeBuild.collider) {
                activeBuild.collider.dead = true;
            }
        }
        function cancelLargeBuild() {
            if (!activeBuild) {
                return;
            }
            const label = BUILDINGS[activeBuild.key].label;
            refundCost(activeBuild.cost);
            removeConstructionSite();
            activeBuild = null;
            toast(phrase("crafting.constructionCanceledLabelMaterials", { label }));
            refreshCraftPanel(true);
            if (S.buildOpen) {
                game.buildMenu.refreshBuildPanel();
            }
            refreshHUD();
            game.saving.saveGame("action");
        }
        function completeLargeBuild() {
            const done = activeBuild;
            removeConstructionSite();
            activeBuild = null;
            const words = BUILDINGS[done.key];
            recordDiscovery("milestone", done.key, words.built);
            home.KINDS[done.key].build(done);
            sfx.build();
            toast(words.finishedAgain && buildCount(done.key) > 1 ? words.finishedAgain : words.finishedInland && !nearSea() ? words.finishedInland : words.finished);
            refreshCraftPanel(true);
            refreshHUD();
            game.saving.saveGame("action");
        }
        /** The dish in work lies over the fire it was begun at. */
        let cookView = null, cookFire = null, cookSizzle = 0;
        function updateCooking(dt) {
            const job = craftQueue[0], cooking = job && job.kind === "item" && InselAdventure.CookRules.isCooked(job.type), near = cooking && nearCampfire();
            if (!cooking || cookFire && !game.entities.holds(cookFire)) {
                cookFire = null;
            }
            if (near && near !== cookFire) {
                cookFire = near;
                if (!cookView) {
                    cookView = InselAdventure.CookingModel.create(THREE, { softTexture: softSprite, models: models });
                }
                near.group.add(cookView.group);
                /* The handle of the pan points to the cook. */
                cookView.group.rotation.y = Math.atan2(S.px - near.x, S.pz - near.z);
            }
            if (!cookFire) {
                if (cookView) {
                    cookView.hide();
                } return;
            }
            const inPan = InselAdventure.CookRules.needsPan(job.type);
            cookView.show(InselAdventure.CookRules.ingredients(job.type), inPan, job.progress / job.duration, S.playTime);
            cookSizzle -= dt;
            if (near && cookSizzle <= 0) {
                cookSizzle = 0.16 + Math.random() * 0.22;
                noiseBurst(0.22, 4200 + Math.random() * 1800, inPan ? 0.05 : 0.022);
            }
        }
        /* Advance hand crafting and construction; called only while playing. */
        function updateCrafting(dt) {
            let changed = false;
            if (craftQueue.length) {
                const job = craftQueue[0];
                /* Birch glue only renders at the fire, in the clay pot: away
                   from either, the job waits instead of finishing by itself. */
                const canProgress = job.kind !== "item" || InselAdventure.BirchRules.jobCanProgress(
                    job.type, craftContext());
                if (canProgress) {
                    job.progress += dt;
                    /* Work heats its workplace; it stays hot a while after. */
                    InselAdventure.Abilities.Workshop.work(game.entities, job.type);
                }
                changed = true;
                if (job.progress >= job.duration) {
                    craftQueue.shift();
                    completeCraftJob(job);
                }
            }
            if (activeBuild) {
                activeBuild.progress += dt;
                changed = true;
                updateConstructionVisual();
                if (activeBuild.progress >= activeBuild.duration) {
                    completeLargeBuild();
                }
            }
            if (changed) {
                craftPanelTimer -= dt;
                if (craftPanelTimer <= 0) {
                    craftPanelTimer = 0.12;
                    refreshCraftPanel(false);
                }
            }
        }
        /** Why the current job waits instead of progressing, or "". */
        function craftWaitLabel(job) {
            if (job.kind !== "item" || !RECIPES[job.type]) {
                return "";
            }
            const recipe = RECIPES[job.type], context = craftContext(), place = InselAdventure.BirchRules.missingPlace(recipe, context);
            if (place) {
                return PLACES[place].wait;
            }
            return InselAdventure.BirchRules.jobCanProgress(job.type, context) ? "" : ITEMS[recipe.using].wait;
        }
        function craftJobRow(job, index, isCurrent) {
            const row = document.createElement("div");
            row.className = isCurrent ? "craftJob" : "craftQueued";
            const pct = isCurrent
                ? Math.min(100, Math.floor(job.progress / job.duration * 100)) : 0;
            const remain = Math.max(0, Math.ceil(job.duration - job.progress));
            const head = document.createElement("div");
            head.className = "craftHead";
            head.style.flex = "1";
            head.innerHTML = craftJobIcon(job) +
        '<span class="craftName">' + craftJobLabel(job) +
        (isCurrent ? '<span class="craftRemain">' + InselAdventure.hints(craftWaitLabel(job), phrase("crafting.remainLeft", { remain })) + "</span>"
            : phrase("crafting.queue")) + "</span>" +
        (isCurrent ? '<span class="craftPct">' + pct + " %</span>" : "");
            row.appendChild(head);
            const cancel = document.createElement("button");
            cancel.type = "button";
            cancel.className = "craftCancel";
            cancel.textContent = "✕";
            cancel.setAttribute("aria-label", phrase("crafting.cancelCraftJobLabel", { craftJobLabel: craftJobLabel(job) }));
            cancel.title = phrase("crafting.cancelMaterialsReturned");
            cancel.addEventListener("click", function () {
                cancelCraftJob(index);
            });
            if (isCurrent) {
                head.appendChild(cancel);
            } else {
                row.appendChild(cancel);
            }
            if (isCurrent) {
                const bar = document.createElement("div");
                bar.className = "craftBar";
                bar.innerHTML = '<div class="craftFill" style="width:' + pct + '%"></div>';
                row.appendChild(bar);
            }
            return row;
        }
        let craftPanelSignature = "";
        function refreshCraftPanel(rebuild) {
            const panel = $("craftPanel");
            if (!panel) {
                return;
            }
            const show = craftQueue.length > 0 || !!activeBuild;
            panel.classList.toggle("open", show && S.mode === "playing");
            if (!show) {
                panel.innerHTML = ""; craftPanelSignature = ""; return;
            }
            /* Rebuild only when the queue/site structure changes; progress
               values update in place so cancel buttons stay stable. */
            const sig = craftQueue.map(function (j) {
                return j.kind + ":" + j.type;
            }).join(",") +
        "|" + (activeBuild ? activeBuild.key : "");
            if (!rebuild && sig === craftPanelSignature) {
                const fills = panel.querySelectorAll(".craftFill");
                const pcts = panel.querySelectorAll(".craftPct");
                const remains = panel.querySelectorAll(".craftRemain");
                const rows = [];
                if (craftQueue.length) {
                    rows.push({ pct: Math.min(100, Math.floor(craftQueue[0].progress / craftQueue[0].duration * 100)),
                        remain: Math.max(0, Math.ceil(craftQueue[0].duration - craftQueue[0].progress)),
                        label: craftWaitLabel(craftQueue[0]) });
                }
                if (activeBuild) {
                    rows.push({ pct: Math.min(100, Math.floor(activeBuild.progress / activeBuild.duration * 100)),
                        remain: Math.max(0, Math.ceil(activeBuild.duration - activeBuild.progress)),
                        label: phrase("crafting.buildingSite") });
                }
                rows.forEach(function (r, i) {
                    if (fills[i]) {
                        fills[i].style.width = r.pct + "%";
                    }
                    if (pcts[i]) {
                        pcts[i].textContent = r.pct + " %";
                    }
                    if (remains[i]) {
                        remains[i].textContent = InselAdventure.hints(r.label, phrase("crafting.remainLeft", { remain: r.remain }));
                    }
                });
                return;
            }
            craftPanelSignature = sig;
            panel.innerHTML = "";
            if (craftQueue.length) {
                panel.appendChild(craftJobRow(craftQueue[0], 0, true));
                if (craftQueue.length > 1) {
                    const queue = document.createElement("div");
                    queue.className = "craftQueue";
                    for (let i = 1; i < craftQueue.length; i++) {
                        queue.appendChild(craftJobRow(craftQueue[i], i, false));
                    }
                    panel.appendChild(queue);
                }
            }
            if (activeBuild) {
                const b = BUILDINGS[activeBuild.key];
                const pct = Math.min(100,
                    Math.floor(activeBuild.progress / activeBuild.duration * 100));
                const remain = Math.max(0,
                    Math.ceil(activeBuild.duration - activeBuild.progress));
                const job = document.createElement("div");
                job.className = "craftJob";
                const head = document.createElement("div");
                head.className = "craftHead";
                head.innerHTML = ICONS[activeBuild.key] +
          '<span class="craftName">' + b.label +
          '<span class="craftRemain">' + (phrase("crafting.buildingSiteReadyRemain", { remain })) + "</span></span>" +
          '<span class="craftPct">' + pct + " %</span>";
                const cancel = document.createElement("button");
                cancel.type = "button";
                cancel.className = "craftCancel";
                cancel.textContent = "✕";
                cancel.setAttribute("aria-label", phrase("crafting.cancelConstructionLabel", { label: b.label }));
                cancel.title = phrase("crafting.cancelConstructionMaterialsReturned");
                cancel.addEventListener("click", function () {
                    cancelLargeBuild();
                });
                head.appendChild(cancel);
                job.appendChild(head);
                const bar = document.createElement("div");
                bar.className = "craftBar";
                bar.innerHTML = '<div class="craftFill build" style="width:' + pct + '%"></div>';
                job.appendChild(bar);
                panel.appendChild(job);
            }
        }

        return {
            get craftQueue() {
                return craftQueue;
            }, set craftQueue(value) {
                craftQueue = value;
            },
            get activeBuild() {
                return activeBuild;
            }, set activeBuild(value) {
                activeBuild = value;
            }, nearCampfire, queuedCraft, refundCost, craftTool,
            craftVessel, craftItem, buildingGhost, updateConstructionVisual, startLargeBuild, removeConstructionSite, fuelText, updateCooking,
            updateCrafting, refreshCraftPanel
        };
    }

    InselAdventure.Crafting = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Crafting;
    }
})(typeof window !== "undefined" ? window : globalThis);
