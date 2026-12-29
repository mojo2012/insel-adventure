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
        /* What there is to do, and how the game is won. */
        const doings = { S, entities: game.entities, log: places.log, sights: SIGHTS, hasRoof: () => parts.hasRoof(), fields: () => game.fields.farm.cells.size };
        const goals = InselAdventure.Goals.start(doings), milestones = InselAdventure.Milestones.start(doings);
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
            toast, foundLandmarks, goals, milestones, buildCount, refreshHUD, bumpChip
        };
    }

    InselAdventure.GameHud = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.GameHud;
    }
})(typeof window !== "undefined" ? window : globalThis);
