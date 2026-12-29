/**
 * Insel Adventure - the running day: time, discoveries, hunger, thirst, cold and heat.
 *
 * The rules are in TimeSystem and SurvivalSystem (core.js); this tells the player about them.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    /**
     * Whether somebody looking through the camera sees a sight that shows from
     * afar: it is on the screen, near enough for the air, and neither a hill
     * nor the forest stands in between. ground(x, z) is the terrain height.
     */
    function sees(camera, sight, ground, clearAir) {
        const from = camera.position, dx = sight.x - from.x, dy = sight.seen.top - from.y, dz = sight.z - from.z, far = Math.hypot(dx, dz);
        if (far > sight.seen.from || far > clearAir) {
            return false;
        }
        const v = camera.matrixWorldInverse.elements, p = camera.projectionMatrix.elements;
        function row(i) {
            return v[i] * sight.x + v[i + 4] * sight.seen.top + v[i + 8] * sight.z + v[i + 12];
        }
        const ahead = -row(2);
        if (ahead <= 0 || Math.abs(row(0) * p[0]) > ahead * 0.95 || Math.abs(row(1) * p[5]) > ahead * 0.95) {
            return false;
        }
        for (let d = 4; d < far; d += 8) {
            const k = d / far, h = ground(from.x + dx * k, from.z + dz * k);
            /* Behind the beach the forest begins; only what is close by leaves gaps. */
            if (from.y + dy * k < h + (d > 40 && h > 4 ? 15 : 0)) {
                return false;
            }
        }
        return true;
    }

    function create(game) {
        const {
            S, SIGHTS, parts, hud, logbook, pits, treeWork, round, sound, saving, places, sights, home, resting, prompt,
            camera, atmosphere, groundH
        } = game;
        const { Fire, Hearth } = InselAdventure.Abilities;
        const $ = function (id) {
            return document.getElementById(id);
        };

        let landmarkTimer = 0;
        const NEEDS = InselAdventure.GameData.needs;
        /** Time runs: one day takes 20 minutes. */
        function advanceDay(dt) {
            const timeEvents = InselAdventure.TimeSystem.advance(S, dt);
            if (timeEvents.newDay) {
                pits.updatePlanted();
                treeWork.regrowCheck();
            }
            if (timeEvents.survivedNight) {
                logbook.recordDiscovery("milestone", "night", phrase("logbook.milestones.night"));
                if (S.announced.won) {
                    hud.toast(phrase("game.goodMorningDayDay", { day: S.day }));
                } else if (game.entities.with(Fire).length && (game.entities.with(InselAdventure.Abilities.House).length || parts.hasRoof())) {
                    round.winGame();
                } else {
                    hud.toast((!game.entities.with(Fire).length ? phrase("game.survivedNightNowBuild") : phrase("game.survivedNightNowBuildHouse")));
                }
            }
            if (!S.announced.dusk && S.hour >= NEEDS.day.night[0] - 1 && S.hour < NEEDS.day.night[0]) {
                S.announced.dusk = true;
                hud.toast(game.entities.with(Fire).length
                    ? phrase("game.gettingDarkStayNear")
                    : phrase("game.gettingDarkStillHave"));
            }
            if (S.hour < 12) {
                S.announced.dusk = false;
            }
        }
        function reached(lm) {
            return Math.abs((lm.y == null ? S.py : lm.y) - S.py) < 14 && Math.hypot(lm.x - S.px, lm.z - S.pz) < lm.r;
        }
        /** Everything worth seeing goes on the map once the player is close, or sees it from afar. */
        function discoverSights(dt) {
            landmarkTimer -= dt;
            if (landmarkTimer <= 0) {
                landmarkTimer = 0.5;
                SIGHTS.forEach(function (lm) {
                    if (!lm.found && (reached(lm) || lm.seen && sees(camera, lm, groundH, atmosphere.sightRange(camera) * 0.4))) {
                        lm.found = true;
                        logbook.recordDiscovery("place", lm.id, lm.name);
                        hud.toast(phrase("game.discoveredNameFoundLandmarks", { name: lm.name, foundLandmarks: hud.foundLandmarks(), count: SIGHTS.length }));
                        sound.sfx.fanfare();
                        hud.refreshHUD();
                        saving.saveGame("action");
                    }
                });
            }
        }
        /** Hunger, thirst, cold and what the player is told about it. */
        function survive(dt, sprint) {
            // Survival rules live in SurvivalSystem; this layer only presents them.
            const nearFire = Fire.warms(game.entities) || Hearth.warms(game.entities) || places.log.can(InselAdventure.RelicAbilities.Warms);
            /* Lava heat: the crater lake and its streams, and the lakes in the
               hall of the fire temple. Nearer is hotter; touching is death. */
            const lavaHeat = sights.lava.plan.heatAt(S.px, S.pz, S.py);
            const templeHeat = places.lavaHeat(S.px, S.py, S.pz);
            const survivalFlags = InselAdventure.SurvivalSystem.tick(S, dt, {
                sprinting: sprint,
                nearFire: nearFire,
                heat: Math.max(lavaHeat.heat, templeHeat.heat),
                lavaTouch: lavaHeat.touch || templeHeat.touch,
                undying: !!game.debug,
                climbing: !!game.climbing.climb && !game.climbing.climb.resting,
                sheltered: !!home.playerInHut() || !!parts.roofed(S.px, S.pz, S.py) || !!places.inside(S.px, S.pz, S.py) || S.torch > 0
            });
            if (survivalFlags.heat) {
                hud.toast(phrase("game.lavaGlowingHotMove"));
            }
            if (survivalFlags.starving) {
                hud.toast(phrase("game.starvingEatSomethingQuick"));
            }
            if (survivalFlags.thirsty) {
                hud.toast(phrase("game.dyingThirstDrinkRiver"));
            }
            if (survivalFlags.mustStandUp && S.resting && !S.sleeping && !(resting.restMove && resting.restMove.leaving)) {
                resting.standUp();
                hud.toast(phrase("game.getUpAgainCant"));
            }
        }
        /** The most urgent need as a line on the screen. */
        let /** @type {number | null} */ lastHealth = null, hurtGlow = 0;
        function showWarning() {
            /* Taking damage flashes the same frame as heat and cold, in red. */
            if (lastHealth !== null && S.health < lastHealth) {
                hurtGlow = Math.min(1, 0.35 + (lastHealth - S.health) * 0.08);
            }
            lastHealth = S.health;
            hurtGlow = Math.max(0, hurtGlow - 0.03);
            $("hurtVin").style.opacity = hurtGlow;
            $("coldVin").style.opacity = S.cold ? 1 : 0;
            /* A gentle glow in the pleasant band, the warning glow only above it. */
            $("heatVin").style.opacity = S.heat > NEEDS.heat.hurts ? Math.min(1, 0.25 + S.heat) :
                S.heat >= NEEDS.heat.warms ? 0.12 : 0;
            const warn = $("warn"), text =
        S.diving && S.breath < NEEDS.low.breath ? phrase("game.airRunningLowSurface") :
            S.heat > NEEDS.heat.warns ? phrase("game.lavaGlowingHotMove") :
                S.cold ? phrase("game.coldBuildCampfireGet") :
                    S.thirst < NEEDS.low.thirst ? phrase("game.veryThirstyDrinkRiver") :
                        S.hunger < NEEDS.low.hunger ? phrase("game.ravenous") :
                            S.stamina < NEEDS.low.stamina ? phrase("game.exhaustedRestSitDown") : "";
            if (text) {
                prompt.setHtml(warn, text);
            }
            warn.classList.toggle("show", !!text);
        }
        function deathReason(fell) {
            if (S.lavaTouch) {
                return phrase("game.lavaGotStayFew");
            }
            if (S.heat > NEEDS.heat.warns) {
                return phrase("game.heatLavaWasToo");
            }
            if (fell) {
                return phrase("game.fallWasTooDeep");
            }
            if (S.hunger <= 0) {
                return phrase("game.hungerGotBetterNext");
            }
            if (S.thirst <= 0) {
                return phrase("game.thirstGotBetterDrink");
            }
            if (S.breath <= 0 && S.diving) {
                return phrase("game.ranOutAirUnderwater");
            }
            return phrase("game.coldNightGotCampfire");
        }
        return {
            advanceDay, discoverSights, survive, showWarning, deathReason
        };
    }

    InselAdventure.DayAndNeeds = { create: create, sees: sees };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.DayAndNeeds;
    }
})(typeof window !== "undefined" ? window : globalThis);
