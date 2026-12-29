/**
 * Insel Adventure - where and how long to sleep, and what the world does meanwhile.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(game) {
        const {
            seaLife, forage, S, places, parts, sameLevel, home, ICONS, crafting, toast, refreshHUD, isNight, setTorch, angling, absHours,
            regrowCheck, pits, menus, winGame
        } = game;
        const { SleepingPlace, House } = InselAdventure.Abilities;
        const $ = function (id) {
            return document.getElementById(id);
        };


        /* ================= Sleeping ================= */
        function nearestSleepSpot() {
            let nearest = null, away = Infinity;
            game.entities.with(SleepingPlace).forEach(function (/** @type {any} */ e) {
                const d = Math.hypot(e.x - S.px, e.z - S.pz);
                if (d < away && d < e.get(SleepingPlace).settings.reach && sameLevel(e)) {
                    nearest = { kind: e.kind, x: e.x, z: e.z, ref: e }; away = d;
                }
            });
            if (nearest) {
                return nearest;
            }
            const house = House.near(game.entities), at = house && house.entity;
            if (at) {
                return { kind: at.kind, x: at.x, z: at.z, ref: at };
            }
            return null;
        }
        function formatClock(hour) {
            const total = Math.round(hour * 60) % 1440;
            const hh = Math.floor(total / 60), mm = total % 60;
            return (hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm;
        }
        function formatSleepDuration(hours) {
            const total = Math.round(hours * 60);
            const hh = Math.floor(total / 60), mm = total % 60;
            if (hh && mm) {
                return phrase("sleeping.hhMmMin", { hh, mm });
            }
            if (hh) {
                return phrase("sleeping.hhHh", { hh });
            }
            return phrase("sleeping.mmMin", { mm });
        }
        /** Sleep is possible by day and night; first choose how long. */
        function openSleepMenu(spot) {
            if (!spot || S.mode !== "playing" || S.sleeping || game.climbing.climb || S.skid ||
          S.swimming || S.diving || angling.fishing.phase !== "idle" && angling.fishing.phase) {
                return;
            }
            menus.openChoiceMenu(spot, function (wrap) {
                $("pitTitle").textContent = phrase("sleeping.howLongWouldLike");
                $("pitSub").textContent = InselAdventure.sentences(InselAdventure.Catalogs.buildings[spot.kind].sleeping, phrase("sleeping.dayDaySeasonClock", { day: S.day, season: InselAdventure.TimeSystem.seasonForDay(S.day), clock: formatClock(S.hour) }));
                InselAdventure.SleepRules.plans(S).forEach(function (plan) {
                    wrap.appendChild(menus.menuChoiceButton({
                        icon: ICONS[spot.kind] || ICONS.bed,
                        title: plan.label,
                        desc: phrase("sleeping.wakeUpDayWake", { wakeDay: plan.wakeDay, season: InselAdventure.TimeSystem.seasonForDay(plan.wakeDay), clock: formatClock(plan.wakeHour), duration: formatSleepDuration(plan.hours) }),
                        enabled: true,
                        run: function () {
                            sleepAt(spot, plan);
                        }
                    }));
                });
                if (spot.ref && spot.ref.actions) {
                    spot.ref.actions().forEach(function (/** @type {any} */ choice) {
                        wrap.appendChild(menus.menuChoiceButton(choice));
                    });
                }
                wrap.appendChild(menus.menuChoiceButton({
                    icon: "",
                    title: phrase("sleeping.cancel"),
                    desc: phrase("sleeping.dontSleepAfterAll"),
                    enabled: true,
                    run: function () {}
                }));
            });
        }
        /** Timers that run in real seconds, advanced by the slept game time. */
        function advanceCraftingForSleep(seconds) {
            let remaining = seconds;
            while (remaining > 0 && (crafting.craftQueue.length || crafting.activeBuild)) {
                let step = remaining, canProgress = false;
                if (crafting.craftQueue.length) {
                    const job = crafting.craftQueue[0];
                    const jobCanProgress = job.kind !== "item" ||
            InselAdventure.BirchRules.jobCanProgress(job.type,
                home.craftContext());
                    if (jobCanProgress) {
                        canProgress = true;
                        step = Math.min(step, Math.max(0, job.duration - job.progress));
                    }
                }
                if (crafting.activeBuild) {
                    canProgress = true;
                    step = Math.min(step,
                        Math.max(0, crafting.activeBuild.duration - crafting.activeBuild.progress));
                }
                if (!canProgress) {
                    break;
                }
                if (step <= 0) {
                    step = Math.min(remaining, 0.01);
                }
                crafting.updateCrafting(step);
                remaining -= step;
            }
            crafting.refreshCraftPanel(true);
        }
        /**
         * Everything that keeps living while the player sleeps: plants, trees,
         * bark, palm nuts, forage and sea finds, seeps, gathered nodes, weather,
         * crafting/build timers and the torch. Absolute-hour systems only need
         * the new time; real-second timers get the slept span (one game day is
         * 20 real minutes, so one game hour is 50 real seconds).
         */
        function advanceWorldForSleep(plan) {
            const seconds = plan.hours * 50;
            pits.updatePlanted();
            regrowCheck();
            game.motion.regrowNodes(seconds);
            seaLife.setNowHours(absHours());
            forage.setNowHours(absHours());
            advanceCraftingForSleep(seconds);
            if (S.torch > 0) {
                S.torch -= seconds;
                if (S.torch <= 0) {
                    setTorch(false);
                }
            }
            game.sky.updateWeather(0);
            game.sky.updateSky();
        }
        function sleepAt(spot, plan) {
            if (!spot || !plan || S.mode !== "playing" || S.sleeping || game.climbing.climb || S.skid ||
          S.swimming || S.diving) {
                return;
            }
            /* Recompute from now: time kept running while the dialog was open. */
            plan = InselAdventure.SleepRules.plan(S, plan.id) || plan;
            const start = absHours();
            const crossedNight = InselAdventure.SleepRules.nightHours(start, plan.hours) > 0;
            if (!S.resting || game.resting.restMove && game.resting.restMove.leaving) {
                game.resting.sitDownAt(spot);
            }
            S.sleeping = true;
            /* Lie down and nod off before the picture fades; a page in the background does not wait for that. */
            const began = Date.now(), watch = setInterval(function () {
                if (S.sleeping && !game.resting.noddedOff() && Date.now() - began < 12000) {
                    return;
                }
                clearInterval(watch);
                if (!S.sleeping) {
                    return;
                }
                $("fade").classList.add("on");
                setTimeout(function () {
                    wakeUp(spot, plan, crossedNight);
                }, 1400);
            }, 60);
        }
        /** While the screen is dark the world moves on; then one gets up. */
        function wakeUp(spot, plan, crossedNight) {
            if (!S.sleeping) {
                return;
            }
            InselAdventure.SleepRules.apply(S, plan, spot.kind, {
                nearFire: !!crafting.nearCampfire() || places.log.can(InselAdventure.RelicAbilities.Warms),
                sheltered: spot.ref.has(House) ||
          !!home.playerInHut() || !!parts.roofed(S.px, S.pz, S.py)
            });
            advanceWorldForSleep(plan);
            game.resting.settle();
            game.resting.standUp();
            $("fade").classList.remove("on");
            S.sleeping = false;
            refreshHUD();
            if (crossedNight && !isNight() && game.entities.with(InselAdventure.Abilities.Fire).length && (game.entities.with(House).length || parts.hasRoof()) &&
          !S.announced.won) {
                winGame();
            } else {
                toast((S.hour >= 5 && S.hour < 10.5 ? phrase("sleeping.goodMorningSleptDuration", { duration: formatSleepDuration(plan.hours), day: S.day, season: InselAdventure.TimeSystem.seasonForDay(S.day), clock: formatClock(S.hour) }) : phrase("sleeping.sleptDurationWakeUp", { duration: formatSleepDuration(plan.hours), day: S.day, season: InselAdventure.TimeSystem.seasonForDay(S.day), clock: formatClock(S.hour) })));
                game.saving.saveGame("action");
            }
        }

        return {
            nearestSleepSpot, openSleepMenu
        };
    }

    InselAdventure.Sleeping = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Sleeping;
    }
})(typeof window !== "undefined" ? window : globalThis);
