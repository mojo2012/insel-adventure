/**
 * Insel Adventure - the logbook with its discoveries, and the icon rail.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    /* Older saves know the places in the logbook by their German names. */
    const OLD_PLACE_KEYS = {
        "der große See": "lake",
        "der Berggipfel": "peak",
        "der Steinkreis": "circle",
        "der Leuchtturm an der Nordküste": "lighthouse",
        "der Riesenbaum": "giantTree",
        "der Sonnentempel": "sunTemple",
        "das zweite Wrack im Nordwesten": "secondWreck",
        "der Vulkan mit Krater": "volcano",
        "eine versteckte Höhle": "cave",
        "ein vergessenes Grab": "cave1",
        "der Höhlensee": "cave2",
        "die alte Mine": "mine",
        "die Höhlen im großen Kliff": "cliffCave2",
        "die Bergmannssiedlung St. Barbara": "settlement",
        "der Feuertempel am Vulkan": "firesite",
        "die Halle der Glut": "firetemple",
        "die tiefe Kammer von St. Barbara": "colliery",
        "das verlassene Fischerdorf": "village",
        "die Bergfestung": "fortress",
        "das Wrack der Morgenstern": "ship",
        "das Strandgut der Albatros": "flotsam",
        "der abgestürzte Ballon": "balloon",
        "der Rankenfels": "rock1",
        "der Papageienfels": "rock2",
        "der Himmelsstein": "rock3",
        "das Felsentor": "arch1",
        "der Windbogen": "arch2",
        "das Steinauge": "arch3",
        "der Adlerbogen": "arch4",
        "das Wolkentor": "arch5",
        "der Mondbogen": "arch6",
        "das Drachentor": "arch7",
        "der Echobogen": "arch8",
        "das Himmelstor": "arch9",
        "der Riesenbogen": "arch10"
    };

    function create(game) {
        const {
            boundCode, places, SIGHTS, S, home, BUILDINGS, TOOLS, initAudio, closeOtherDialogs, dialogsChanged, toggleInventory
        } = game;
        const Items = InselAdventure.Items, { Secret } = InselAdventure.ItemAbilities;
        const RECIPES = InselAdventure.Catalogs.recipes;
        const $ = function (id) {
            return document.getElementById(id);
        };

        /* ================= Logbook =================
           The notebook (key L, notebook button in the rail) replaces the old
           side task list: Aufgaben (objectives with progress), Entdeckungen
           (places, finds, recipes and milestones with day and season) and
           Notizen (the player's own text). Notes and discoveries persist in
           the autosave; objective progress is derived from the game state,
           exactly as the old plan computed it. */
        let logTab = "tasks";
        let logSignature = "";
        function recordDiscovery(kind, key, title, day) {
            const added = InselAdventure.LogbookRules.addDiscovery(S.discoveries, {
                kind: kind, key: key, title: title,
                day: day === undefined ? S.day : day
            });
            if (added && S.mode === "playing") {
                game.saving.saveGame();
            }
            return added;
        }
        /** Notes a milestone by its id. @param {string} id @param {number | null} [day] */
        function reached(id, day) {
            recordDiscovery("milestone", id, InselAdventure.Catalogs.milestones[id].text, day);
        }
        /** Something happened that may be a milestone: Happens in goal.js. @param {string} event */
        function happened(event) {
            const { Milestones, GoalAbilities: { Happens } } = InselAdventure;
            Milestones.all().forEach(function (/** @type {any} */ Kind) {
                const happens = Milestones.settings(Kind.id, Happens);
                if (happens && happens.event === event) {
                    reached(Kind.id);
                }
            });
        }
        /** The line of an entry in the language of today; what is not known any more stays as it was written. */
        function titleOf(entry) {
            const key = entry.key, sight = entry.kind === "place" && SIGHTS.find(function (lm) {
                return lm.id === key;
            });
            if (sight) {
                return sight.name;
            }
            if (entry.kind === "find") {
                const item = /^item-/.test(key) && InselAdventure.Catalogs.items[key.slice(5)];
                if (item) {
                    return phrase("logbook.itemFound", { item: item.label });
                }
                const find = InselAdventure.Relics.one(key);
                return find ? find.title : entry.title;
            }
            if (entry.kind === "recipe") {
                return key === "vessel" ? phrase("logbook.vessel") : (RECIPES[key] || TOOLS[key] || {}).made || entry.title;
            }
            if (entry.kind === "milestone") {
                return BUILDINGS[key] ? BUILDINGS[key].built : (InselAdventure.Catalogs.milestones[key] || {}).text || entry.title;
            }
            return entry.title;
        }
        /** Backfill discoveries an older save already earned (day unknown). */
        function syncDiscoveries(day) {
            S.discoveries.forEach(function (e) {
                if (e.kind === "place" && OLD_PLACE_KEYS[e.key]) {
                    e.key = OLD_PLACE_KEYS[e.key];
                }
            });
            SIGHTS.forEach(function (lm) {
                if (lm.found) {
                    recordDiscovery("place", lm.id, lm.name, day);
                }
            });
            InselAdventure.Relics.able(InselAdventure.RelicAbilities.Tells).forEach(function (/** @type {any} */ f) {
                if (places.log.has(f.id)) {
                    recordDiscovery("find", f.id, f.title, day);
                }
            });
            if (S.vessel.owned) {
                recordDiscovery("recipe", "vessel", phrase("logbook.vessel"), day);
            }
            Object.keys(TOOLS).forEach(function (type) {
                if (S.tools[type] && TOOLS[type].made) {
                    recordDiscovery("recipe", type, TOOLS[type].made, day);
                }
            });
            /* What stays hidden until it is found can only have been made, and so has what a recipe
               proves; the rest is also in the kit everybody starts with. */
            Object.keys(RECIPES).forEach(function (type) {
                if (S.inv[type] > 0) {
                    (RECIPES[type].proves || (Items.trait(type, Secret) ? [type] : [])).forEach(function (/** @type {string} */ made) {
                        recordDiscovery("recipe", made, RECIPES[made].made, day);
                    });
                }
            });
            Object.keys(BUILDINGS).forEach(function (key) {
                if (home.KINDS[key].list().length || S.inv[(InselAdventure.Entities.settings(key, InselAdventure.Abilities.Portable) || {}).item] > 0) {
                    recordDiscovery("milestone", key, BUILDINGS[key].built, day);
                }
            });
            game.hud.milestones.forEach(function (/** @type {any} */ milestone) {
                if (milestone.done) {
                    reached(milestone.kind, day);
                }
            });
        }
        function toggleLogbook(force) {
            const open = force != null ? force : !S.logbookOpen;
            if (open && S.mode !== "playing") {
                return;
            }
            if (open) {
                closeOtherDialogs("logbook");
            }
            S.logbookOpen = open;
            /* No stuck movement keys while reading or writing. */
            Object.keys(game.input.keys).forEach(function (k) {
                game.input.keys[k] = false;
            });
            game.input.joyVec.x = 0; game.input.joyVec.y = 0;
            if (!open && document.activeElement === $("logNotesText")) {
                $("logNotesText").blur();
            }
            $("logOverlay").classList.toggle("open", open);
            if (open) {
                logSignature = ""; renderLogbook(true);
            }
            dialogsChanged();
            refreshRail();
        }
        function renderLogbook(force) {
            if (!S.logbookOpen) {
                return;
            }
            document.querySelectorAll(".logTab").forEach(function (b) {
                const active = b.dataset.logtab === logTab;
                b.classList.toggle("active", active);
                b.setAttribute("aria-selected", active ? "true" : "false");
            });
            $("logTasks").hidden = $("logNext").hidden = logTab !== "tasks";
            $("logDiscoveries").hidden = logTab !== "discoveries";
            $("logNotes").hidden = logTab !== "notes";
            const objs = game.hud.goals.list;
            const sig = logTab + "|" + objs.map(function (/** @type {any} */ o) {
                return (o.done ? 1 : 0) + o.progress;
            }).join(",") + "|" + S.discoveries.length;
            if (!force && sig === logSignature) {
                return;
            }
            logSignature = sig;
            if (logTab === "tasks") {
                const doneCount = objs.filter(function (/** @type {any} */ o) {
                    return o.done;
                }).length;
                $("logTasksIntro").textContent = phrase("logbookPanel.dayDaySeasonDone", { day: S.day, season: InselAdventure.TimeSystem.seasonForDay(S.day), doneCount, count: objs.length });
                let currentSet = false;
                $("objList").innerHTML = objs.map(function (/** @type {any} */ o) {
                    let cls = "obj";
                    if (o.done) {
                        cls += " done";
                    } else if (!currentSet) {
                        cls += " current"; currentSet = true;
                    }
                    return '<div class="' + cls + '"><span class="box">' + (o.done ? "✓" : "") +
            "</span><span>" + o.text +
            (o.progress ? ' <span class="prog">' + o.progress + "</span>" : "") +
            "</span></div>";
                }).join("");
                const next = objs.find((/** @type {any} */ o) => !o.done);
                $("logNext").innerHTML = "<h3>" + (next ? phrase("logbookPanel.next") : phrase("logbookPanel.allDone")) + "</h3>" +
                    (next ? "<p>" + next.text + (next.progress ? ' <span class="prog">' + next.progress + "</span>" : "") + "</p>" : "") +
                    '<div class="vBar"><div class="vFill" style="width:calc(100% * ' + doneCount + " / " + objs.length + ')"></div></div><p class="logIntro">' + phrase("logbookPanel.tasksDone", { doneCount, count: objs.length }) + "</p>";
            } else if (logTab === "discoveries") {
                const kinds = { place: phrase("logbookPanel.place"), find: phrase("logbookPanel.find"), recipe: phrase("logbookPanel.recipe"), milestone: phrase("logbookPanel.milestone") };
                $("logDiscIntro").textContent = S.discoveries.length
                    ? phrase("logbookPanel.placesFoundLandmarksCount", { foundLandmarks: game.hud.foundLandmarks(), count: SIGHTS.length, count2: places.log.count(), total: places.log.total() })
                    : phrase("logbookPanel.nothingRecordedYetDiscover");
                $("logDiscList").innerHTML = S.discoveries.map(function (e) {
                    const when = InselAdventure.LogbookRules.dayLabel(e);
                    return '<div class="logEntry"><span class="logKind">' + kinds[e.kind] +
            "</span><span>" + titleOf(e) + "</span>" +
            (when ? '<span class="logWhen">' + when + "</span>" : "") + "</div>";
                }).join("");
            } else {
                const ta = $("logNotesText");
                if (document.activeElement !== ta && ta.value !== S.notes) {
                    ta.value = S.notes;
                }
                $("logNotesCount").textContent = phrase("logbookPanel.countNoteLimitCharacters", { count: S.notes.length, NOTE_LIMIT: InselAdventure.LogbookRules.NOTE_LIMIT });
            }
        }
        function refreshRail() {
            const build = $("btnRailBuild"), inv = $("btnRailInv"), log = $("btnRailLogbook");
            if (!build) {
                return;
            }
            build.classList.toggle("active", !!S.buildOpen);
            inv.classList.toggle("active", !!S.inventoryOpen);
            if (log) {
                log.classList.toggle("active", !!S.logbookOpen);
            }
        }
        (function buildRail() {
            const LEATHER = InselAdventure.LeatherIcons;
            $("btnRailBuild").innerHTML = '<span class="tkey">' + InselAdventure.GameSettings.label(boundCode("build")) + '</span>' + LEATHER.build;
            $("btnRailInv").innerHTML = '<span class="tkey">' + InselAdventure.GameSettings.label(boundCode("inventory")) + '</span>' + LEATHER.inventory;
            $("btnRailLogbook").innerHTML = '<span class="tkey">' + InselAdventure.GameSettings.label(boundCode("logbook")) + '</span>' + LEATHER.logbook;
            $("btnSettings").innerHTML = LEATHER.settings;
            $("btnRailBuild").addEventListener("click", function () {
                initAudio();
                if (S.mode === "playing") {
                    game.work.toggleBuild();
                }
            });
            $("btnRailInv").addEventListener("click", function () {
                initAudio();
                toggleInventory();
            });
            $("btnRailLogbook").addEventListener("click", function () {
                initAudio();
                if (S.mode === "playing") {
                    toggleLogbook();
                }
            });
            $("btnLogClose").addEventListener("click", function () {
                toggleLogbook(false);
            });
            $("logOverlay").addEventListener("click", function (e) {
                if (e.target === $("logOverlay")) {
                    toggleLogbook(false);
                }
            });
            document.querySelectorAll(".logTab").forEach(function (b) {
                b.addEventListener("click", function () {
                    logTab = b.dataset.logtab;
                    logSignature = "";
                    renderLogbook(true);
                });
            });
            /* Notes save as you type; the game keys never see this text. */
            $("logNotesText").addEventListener("input", function () {
                S.notes = InselAdventure.LogbookRules.sanitizeNotes(this.value);
                if (this.value !== S.notes) {
                    this.value = S.notes;
                }
                $("logNotesCount").textContent = phrase("logbookPanel.countNoteLimitCharacters", { count: S.notes.length, NOTE_LIMIT: InselAdventure.LogbookRules.NOTE_LIMIT });
                game.saving.saveGame();
            });
            $("btnInvClose").addEventListener("click", function () {
                toggleInventory(false);
            });
            $("invOverlay").addEventListener("click", function (e) {
                if (e.target === $("invOverlay")) {
                    toggleInventory(false);
                }
            });
        })();

        return {
            recordDiscovery, reached, happened, syncDiscoveries, toggleLogbook, renderLogbook, refreshRail
        };
    }

    InselAdventure.LogbookPanel = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.LogbookPanel;
    }
})(typeof window !== "undefined" ? window : globalThis);
