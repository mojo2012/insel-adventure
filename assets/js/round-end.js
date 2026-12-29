/**
 * Insel Adventure - how a game is won, and how one wakes up again after dying.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(game) {
        const {
            S, SIGHTS, spawn, places, parts, home, hud, saving, work, sound, angling, syncSwimTool, isNight
        } = game;
        const $ = function (id) {
            return document.getElementById(id);
        };

        function endStatsHtml() {
            const mins = Math.floor(S.playTime / 60), secs = Math.floor(S.playTime % 60);
            function stat(value, label) {
                return "<div><b>" + value + "</b><span>" + label + "</span></div>";
            }
            return stat(S.day, phrase("game.day")) + stat(S.totals.food + S.totals.wood + S.totals.stone, phrase("game.gathered")) + stat(S.totals.eaten, phrase("game.eaten")) +
        stat(hud.foundLandmarks() + "/" + SIGHTS.length, phrase("game.places")) + stat(places.log.count() + "/" + places.log.total(), phrase("game.finds")) +
        stat(mins + ":" + (secs < 10 ? "0" : "") + secs, phrase("game.playTime"));
        }
        /** A morning the player lives to see: shows the end screen when the aim of the game is reached, once in a game. True when it is. */
        function winAtDawn() {
            const aim = hud.goals.aim;
            if (!aim || S.announced.won || aim.missing !== null) {
                return false;
            }
            if (S.mode === "playing") {
                winGame(aim.words);
            }
            return true;
        }
        function winGame(/** @type {{ kicker: string, title: string, story: string }} */ words) {
            S.mode = "win";
            game.input.mouseFollowsDialogs();
            S.announced.won = true;   // shown once per game, asleep or awake
            saving.saveGame("action");
            document.body.classList.add("menuOpen");
            work.toggleBuild(false);
            $("endKicker").textContent = words.kicker;
            $("endTitle").innerHTML = words.title;
            $("endStory").textContent = words.story;
            $("endStats").innerHTML = endStatsHtml();
            $("btnContinue").hidden = false;
            $("endOverlay").classList.add("open");
            sound.sfx.fanfare();
        }
        /** Upright and on the feet again: no climbing, sliding, sitting or crouching. */
        function freeBody() {
            game.climbing.climb = game.climbing.fallFrom = S.skid = null;
            S.resting = false; S.restingOn = null;
            if (game.input && game.input.stance) {
                game.input.stance.reset();
            }
        }
        function loseGame(reason) {
            if (S.mode !== "playing") {
                return;
            }
            S.mode = "over";
            game.input.mouseFollowsDialogs();
            /* No restart from zero: wake in the nearest bed or on the nearest mat, else in a house or on the starting beach; items and buildings remain. */
            let wake = { x: spawn.x, z: spawn.z }, wakePlace = "";
            let bestD = Infinity;
            game.entities.with(InselAdventure.Abilities.House).forEach(function (/** @type {any} */ h) {
                const d = Math.hypot(h.x - S.px, h.z - S.pz);
                if (d < bestD) {
                    bestD = d; wake = h; wakePlace = h.kind;
                }
            });
            const refuge = parts.refuge(S.px, S.pz);
            if (refuge && Math.hypot(refuge.x - S.px, refuge.z - S.pz) < bestD) {
                bestD = Math.hypot(refuge.x - S.px, refuge.z - S.pz); wake = refuge; wakePlace = "house";
            }
            /* The bed in a house comes before its bare floor. */
            let bedD = bestD + 8, bedSpot = null;
            game.entities.with(InselAdventure.Abilities.SleepingPlace).forEach(function (b) {
                const d = Math.hypot(b.x - S.px, b.z - S.pz);
                if (d < bedD) {
                    bedD = d; wake = b; bedSpot = { kind: b.kind, x: b.x, z: b.z, ref: b }; wakePlace = b.kind;
                }
            });
            S.px = wake.x; S.pz = wake.z;
            S.py = home.standingHeight(S.px, S.pz, wake.y != null ? wake.y + 0.1 : 0);
            S.vy = 0; S.grounded = true;
            freeBody();
            if (bedSpot) {
                game.resting.wakeIn(bedSpot);
            } else {
                game.resting.freeFromBed();
            }
            S.health = 60;
            S.hunger = Math.max(S.hunger, 45);
            S.thirst = Math.max(S.thirst, 45);
            S.stamina = Math.max(S.stamina, 70);
            S.diving = false; S.swimming = false; S.breath = 100;
            syncSwimTool();
            angling.endFishing();
            if (isNight()) {
                InselAdventure.TimeSystem.skipToMorning(S, 7.0);
            }
            saving.saveGame("action");
            document.body.classList.add("menuOpen");
            work.toggleBuild(false);
            $("endKicker").textContent = phrase("game.over");
            $("endTitle").innerHTML = phrase("game.wasSadly");
            $("endStory").textContent = InselAdventure.sentences(reason, wakePlace ? InselAdventure.Catalogs.buildings[wakePlace].wake : phrase("game.wakeBeach"));
            $("endStats").innerHTML = endStatsHtml();
            $("btnContinue").hidden = false;
            $("endOverlay").classList.add("open");
            sound.tone(320, 0.7, "triangle", 140, 0.25);
        }
        return {
            winAtDawn, loseGame, freeBody
        };
    }

    InselAdventure.RoundEnd = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
