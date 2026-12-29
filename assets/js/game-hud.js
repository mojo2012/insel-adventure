/**
 * Insel Adventure - compass, messages, tasks, bars and counters.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(game) {
        const {
            clamp, refreshToolVisibility, places, SIGHTS, S, home, parts, refreshToolBelt, refreshInventoryPanel, renderLogbook, isNight
        } = game;
        const Items = InselAdventure.Items;
        const $ = function (id) {
            return document.getElementById(id);
        };

        (function buildCompass() {
            const strip = $("compassStrip");
            const dirs = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
            let html = "";
            for (let rep = 0; rep < 3; rep++) {
                dirs.forEach(function (d, i) {
                    html += '<span class="' + (i % 2 ? "" : "cardinal") + '">' + phrase("compass." + d) + "</span>";
                });
            }
            strip.innerHTML = html;
        })();

        let toastTimer = null;
        function toast(msg) {
            const t = $("toast");
            t.textContent = msg;
            t.classList.add("show");
            clearTimeout(toastTimer);
            toastTimer = setTimeout(function () {
                t.classList.remove("show");
            }, 2400);
        }

        function foundLandmarks() {
            return SIGHTS.filter(function (lm) {
                return lm.found;
            }).length;
        }
        /** Did the player ever plant something that still stands? */
        function planted() {
            return game.entities.with(InselAdventure.Abilities.Growth).some(function (/** @type {any} */ e) {
                return e.get(InselAdventure.Abilities.Growth).fruit !== null;
            });
        }
        /** The goals of the start are about certain things, so they ask for them by name. @param {string} item */
        function have(item) {
            return S.inv[item] || 0;
        }
        function objectives() {
            return [
                { text: phrase("gameHud.gatherFoodCoconutsApples"), prog: Math.min(S.totals.food, 3) + "/3", done: S.totals.food >= 3 },
                { text: phrase("gameHud.gatherWoodStoneAxe"), prog: Math.min(S.totals.wood, 5) + "/5 · " + Math.min(S.totals.stone, 3) + "/3", done: S.totals.wood >= 5 && S.totals.stone >= 3 },
                { text: phrase("gameHud.buildCampfire5Wood"), prog: "", done: game.entities.with(InselAdventure.Abilities.Fire).length > 0 },
                { text: phrase("gameHud.digHoleShovelKey"), prog: (planted() ? 1 : 0) + "/1", done: planted() },
                { text: phrase("gameHud.makeDrinkingVesselCoconut"), prog: "", done: S.vessel.owned },
                { text: phrase("gameHud.makeBirchGlueKnife"), prog: "", done: have("birchGlue") > 0 || have("torch") > 0 },
                { text: phrase("gameHud.makeTorchesBirchGlue"), prog: "", done: have("torch") > 0 || S.torch > 0 },
                { text: phrase("gameHud.harvestGrainScytheGrind"), prog: "", done: S.discoveries.some(function (d) {
                    return d.kind === "recipe" && d.key === "bread";
                }) },
                { text: phrase("gameHud.catchFishFishingRod"), prog: Math.min(S.totals.sea || 0, 1) + "/1", done: (S.totals.sea || 0) >= 1 },
                { text: phrase("gameHud.pickFlowersMeadowMushrooms"), prog: Math.min(S.totals.forage || 0, 1) + "/1", done: (S.totals.forage || 0) >= 1 },
                { text: phrase("gameHud.digWell12Stone"), prog: "", done: game.entities.with(InselAdventure.Abilities.WaterSource).some(function (/** @type {any} */ e) {
                    return e.get(InselAdventure.Abilities.WaterSource).endless;
                }) },
                { text: phrase("gameHud.buildFurnace10Stone"), prog: "", done: have("brick") > 0 },
                { text: phrase("gameHud.buildCharcoalKilnForge"), prog: "", done: have("metalParts") > 0 },
                { text: phrase("gameHud.buildSmokehouse6Stone"), prog: "", done: have("smokedFish") + have("smokedMeat") + have("smokedCrab") > 0 },
                { text: phrase("gameHud.weaveFishTrap4"), prog: "", done: have("saltedFish") + have("saltedMeat") > 0 },
                { text: phrase("gameHud.startFieldChooseHoe"), prog: "", done: have("grain") > 5 || game.fields.farm.cells.size > 0 },
                { text: phrase("gameHud.buildOwnHouseParts"), prog: "", done: game.entities.with(InselAdventure.Abilities.House).length > 0 || parts.hasRoof() },
                { text: phrase("gameHud.surviveNightSleepBed"), prog: "", done: S.day > 1 },
                { text: phrase("gameHud.mineSteepRockFace"), prog: "", done: InselAdventure.ItemCatalog.RARE.some(function (t) {
                    return (S.inv[t] || 0) > 0;
                }) },
                { text: phrase("gameHud.sneakUpCrouchedHunt"), prog: "", done: have("roast") > 0 || S.discoveries.some(function (d) {
                    return d.kind === "recipe" && d.key === "roast";
                }) },
                { text: phrase("gameHud.grillCatchStickCampfire"), prog: "", done: S.discoveries.some(function (d) {
                    return d.kind === "recipe" && InselAdventure.CookRules.isCooked(d.key);
                }) },
                { text: phrase("gameHud.exploreIslandLakeMountains"), prog: foundLandmarks() + "/" + SIGHTS.length, done: foundLandmarks() >= SIGHTS.length },
                { text: phrase("gameHud.findOutWhatHappened"), prog: places.log.count() + "/" + places.log.total(), done: places.log.count() >= places.log.total() }
            ];
        }
        function buildCount(key) {
            return home.KINDS[key].list().length;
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
            const torches = Items.count(S, InselAdventure.ItemAbilities.GivesLight);
            $("btnTorch").innerHTML = S.torch > 0 ? phrase("gameHud.putOut")
                : places.log.can(InselAdventure.RelicAbilities.Shines) ? phrase("gameHud.lamp") : torches > 0 ? phrase("gameHud.torchCount", { count: torches }) : phrase("gameHud.torch");
            $("btnTorch").title = S.torch > 0 ? (places.log.can(InselAdventure.RelicAbilities.Shines) ? phrase("gameHud.putOutLamp") : phrase("gameHud.putOutTorch"))
                : places.log.can(InselAdventure.RelicAbilities.Shines) ? phrase("gameHud.lightCarbideLampNever")
                    : torches > 0 ? phrase("gameHud.lightTorchUses1")
                        : phrase("gameHud.noTorchMakeSome");
            $("btnTorch").style.display = S.torch > 0 || places.daylight() < 0.4 || isNight() ? "" : "none";
            $("btnRest").innerHTML = S.resting ? phrase("gameHud.standUp") : phrase("gameHud.sitDown");
            if (game.input && game.input.stance) {
                $("btnLow").textContent = [phrase("gameHud.crouch"), phrase("gameHud.lieDown"), phrase("gameHud.standUp2")][game.input.stance.want];
                $("btnLow").style.display = S.swimming || S.resting || game.climbing.climb ? "none" : "";
            }
            const hh = Math.floor(S.hour), mm = Math.floor((S.hour - hh) * 60);
            $("clockTxt").textContent = phrase("gameHud.dayDaySeasonClock", { day: S.day, season: InselAdventure.TimeSystem.seasonForDay(S.day), clock: String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0"), label: game.sky.weatherNow.label });
            $("clock").classList.toggle("night", isNight());
            $("btnEat").disabled = !Items.carried(S, InselAdventure.ItemAbilities.Food);
            const breathRow = $("breathRow");
            if (breathRow) {
                breathRow.style.display = S.swimming || S.diving ? "flex" : "none";
                $("breathFill").style.width = clamp(S.breath, 0, 100) + "%";
                $("breathNum").textContent = Math.round(S.breath);
                breathRow.classList.toggle("low", S.breath < 35);
            }
            ["btnDive", "btnRise"].forEach(function (id) {
                const el = $(id);
                if (el) {
                    el.style.display = S.swimming ? "flex" : "none";
                }
            });
            refreshToolBelt();
            refreshToolVisibility();
            if (S.inventoryOpen) {
                refreshInventoryPanel(false);
            }
            if (S.logbookOpen) {
                renderLogbook(false);
            }
            game.minimap.drawMinimap();
            if (S.buildOpen) {
                game.buildMenu.refreshBuildPanel();
            }
            game.minimap.updateWaypointHud();
        }
        function bumpChip(type) {
            /* Feedback pulse on the inventory slot when the grid is open;
               the toast already announces gains while it is closed. */
            const c = game.invSlotEls[type];
            if (!c || !S.inventoryOpen) {
                return;
            }
            c.classList.remove("bump");
            void c.offsetWidth;
            c.classList.add("bump");
        }

        return {
            toast, foundLandmarks, objectives, buildCount, refreshHUD, bumpChip
        };
    }

    InselAdventure.GameHud = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.GameHud;
    }
})(typeof window !== "undefined" ? window : globalThis);
