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
            S, SIGHTS, parts, hud, logbook, pits, treeWork, round, sound, saving, places, sights, home, resting,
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
                logbook.happened("nightSurvived");
                const aim = hud.goals.aim, open = aim && !S.announced.won ? aim.missing : null;
                if (!round.winAtDawn()) {
                    hud.toast(open || phrase("game.goodMorningDayDay", { day: S.day }));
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
        /* Hurt, cold and heat glow at the left and right edge of the
           screen: narrow and strong, one shared shape for all three,
           fading out fast. The bars carry hunger, thirst and stamina,
           the breath row the air. */
        const EDGE = InselAdventure.GameData.display.edgeGlow;
        document.documentElement.style.setProperty("--edge-glow-width", EDGE.widthVmin + "vmin");
        document.documentElement.style.setProperty("--edge-glow-strength", String(EDGE.strength));
        /* Lub-dub, then the pause: the heartbeat factor for cold
           and heat, 1 on the first beat, dipping between beats,
           weaker on the second. Hurt alone simply rises and falls.
           Driven here every frame, not by a CSS animation, because
           a variable inside keyframes did not pulse everywhere. */
        function heartbeat(/** @type {number} */ nowMs) {
            const phase = (nowMs / EDGE.millisPerSecond % EDGE.pulseSeconds) / EDGE.pulseSeconds;
            function beat(/** @type {number} */ centre) {
                const away = Math.min(Math.abs(phase - centre), 1 - Math.abs(phase - centre));
                return Math.exp(-((away / EDGE.beatWidth) ** 2));
            }
            const lift = Math.max(beat(EDGE.firstBeat), EDGE.pulseSecond * beat(EDGE.secondBeat));
            return (1 - EDGE.pulseDepth) + EDGE.pulseDepth * lift;
        }
        /* Hurt: one plain wave up and down, no double beat. */
        function hurtPulse(/** @type {number} */ nowMs) {
            const wave = 0.5 + 0.5 * Math.sin(nowMs / EDGE.millisPerSecond / EDGE.hurtPulseSeconds * Math.PI * 2);
            return (1 - EDGE.pulseDepth) + EDGE.pulseDepth * wave;
        }
        /* The shown level of each glow, eased toward its target so
           it fades in and out instead of switching. */
        const shown = { hurtVin: 0, coldVin: 0, heatVin: 0 };
        let /** @type {number | null} */ lastGlowMs = null;
        function glow(/** @type {keyof typeof shown} */ id, /** @type {number} */ target, /** @type {number} */ pulse, /** @type {number} */ ease) {
            shown[id] += (target - shown[id]) * ease;
            if (target === 0 && shown[id] < EDGE.beatWidth * EDGE.beatWidth) {
                shown[id] = 0;
            }
            $(id).style.opacity = String(shown[id] * pulse);
        }
        let /** @type {number | null} */ lastHealth = null, hurtGlow = 0;
        function showEdgeGlow() {
            /* Taking damage flashes the same frame as heat and cold, in red. */
            if (lastHealth !== null && S.health < lastHealth) {
                hurtGlow = Math.min(1, 0.35 + (lastHealth - S.health) * 0.08);
            }
            lastHealth = S.health;
            hurtGlow = Math.max(0, hurtGlow - 0.03);
            const nowMs = performance.now();
            const dt = lastGlowMs === null ? 0 : (nowMs - lastGlowMs) / EDGE.millisPerSecond;
            lastGlowMs = nowMs;
            const ease = 1 - Math.exp(-dt / EDGE.fadeSeconds), pulse = heartbeat(nowMs);
            glow("hurtVin", hurtGlow, hurtPulse(nowMs), ease);
            glow("coldVin", S.cold ? 1 : 0, pulse, ease);
            /* A gentle glow in the pleasant band, the warning glow only above it. */
            glow("heatVin", S.heat > NEEDS.heat.hurts ? Math.min(1, 0.25 + S.heat) :
                S.heat >= NEEDS.heat.warms ? 0.12 : 0, pulse, ease);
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
            advanceDay, discoverSights, survive, showEdgeGlow, deathReason
        };
    }

    InselAdventure.DayAndNeeds = { create: create, sees: sees };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.DayAndNeeds;
    }
})(typeof window !== "undefined" ? window : globalThis);
