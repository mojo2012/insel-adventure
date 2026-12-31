/**
 * Insel Adventure - one dialog at a time: which are open, help, settings and back to the menu.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(game) {
        const {
            gameSettings, saveSettings, boundCode, atmosphere, setTreeLod, forestStreamer, groundDetail, grass, tallGrassView, seaLife, S, initAudio,
            refreshInventoryPanel
        } = game;
        const $ = function (id) {
            return document.getElementById(id);
        };

        /* ================= One dialog at a time =================
           Whatever opens closes everything else, and the running craft jobs move into
           the build panel or step aside, so nothing ever lies on top of anything. */
        const DIALOGS = {
            inventory: { shown: function () {
                return S.inventoryOpen;
            }, close: function () {
                toggleInventory(false);
            } },
            build: { shown: function () {
                return S.buildOpen;
            }, close: function () {
                game.work.toggleBuild(false);
            } },
            storage: { shown: function () {
                return !!game.storage.openCabinet;
            }, close: function () {
                game.storage.closeStorage();
            } },
            choice: { shown: function () {
                return game.menus.choiceMenuOpen();
            }, close: function () {
                game.menus.closeChoiceMenu();
            } },
            map: { shown: function () {
                return $("minimap").classList.contains("expanded");
            }, close: function () {
                game.minimap.toggleMap(false);
            } },
            find: { shown: function () {
                return game.finds.findOpen();
            }, close: function () {
                game.finds.closeFind();
            } },
            logbook: { shown: function () {
                return !!S.logbookOpen;
            }, close: function () {
                game.logbook.toggleLogbook(false);
            } },
            help: { shown: function () {
                return helpOpen;
            }, close: function () {
                toggleHelp(false);
            } },
            settings: { shown: function () {
                return settingsOpen;
            }, close: function () {
                toggleSettings(false);
            } },
            restart: { shown: function () {
                return game.restart.restartDialogOpen;
            }, close: function () {
                game.restart.closeRestartDialog();
            } }
        };
        const pages = InselAdventure.DialogCase.create({ S, initAudio, boundCode, open: {
            inventory: () => toggleInventory(true), build: () => game.work.toggleBuild(true), logbook: () => game.logbook.toggleLogbook(true),
            map: () => game.minimap.toggleMap(true), settings: () => toggleSettings(true), help: () => toggleHelp(true)
        } });
        function closeOtherDialogs(keep) {
            Object.keys(DIALOGS).forEach(function (name) {
                if (name !== keep && DIALOGS[name].shown()) {
                    DIALOGS[name].close();
                }
            });
        }
        function dialogsChanged() {
            const open = Object.keys(DIALOGS).filter(function (name) {
                return S && DIALOGS[name].shown();
            });
            if (open.length) {
                InselAdventure.HoldAction.stop(game.work.holdState);
            }   // a dialog ends a held repeat
            if (game.menus.buttonChoice) {
                open.length = 0;   // a choice on the four buttons covers nothing
            }
            document.body.classList.toggle("dialogOpen", open.length > 0);
            document.body.dataset.dialog = open[0] || "";
            pages.refresh(open[0] || "");
            const craft = $("craftPanel"), slot = open[0] === "build" ? $("buildJobs") : $("craftHome");
            if (craft.parentNode !== slot) {
                slot.appendChild(craft);
            }
            game.input.mouseFollowsDialogs();
        }
        /* Help (a page of the leather dialog, or the ? key): the full controls list
           that used to overload the start screen. One dialog at a time like
           the others, and it works on the start screen too. */
        let helpOpen = false;
        function toggleHelp(force) {
            const open = force != null ? force : !helpOpen;
            if (open) {
                closeOtherDialogs("help");
            }
            helpOpen = open;
            /* No stuck movement keys while reading. */
            Object.keys(game.input.keys).forEach(function (k) {
                game.input.keys[k] = false;
            });
            game.input.joyVec.x = 0; game.input.joyVec.y = 0;
            $("helpOverlay").classList.toggle("open", open);
            dialogsChanged();
            if (open) {
                $("btnHelpClose").focus();
            }
        }
        $("btnHelpClose").addEventListener("click", function () {
            toggleHelp(false);
        });
        $("helpOverlay").addEventListener("click", function (e) {
            if (e.target === $("helpOverlay")) {
                toggleHelp(false);
            }
        });
        /* Settings (Esc, or the gear on touch screens): graphics quality, key
           bindings, restart and quitting back to the start menu. One
           dialog at a time like the others, on the start screen too. */
        let settingsOpen = false;
        let bindingCapture = null;   // action id waiting for its new key
        const QUALITY_LABELS = { auto: phrase("dialogDesk.automatic"), low: phrase("dialogDesk.low"), medium: phrase("dialogDesk.medium"), high: phrase("dialogDesk.high") };
        function refreshHelpKeys() {
            document.querySelectorAll("#helpPanel [data-bind]").forEach(function (chip) {
                const id = chip.getAttribute("data-bind");
                if (id === "move") {
                    chip.textContent = ["forward", "left", "back", "right"]
                        .map(function (a) {
                            return InselAdventure.GameSettings.label(boundCode(a));
                        }).join(" ");
                } else if (id === "climb") {
                    chip.textContent = InselAdventure.GameSettings.label(boundCode("forward")) + " " +
            InselAdventure.GameSettings.label(boundCode("back"));
                } else {
                    chip.textContent = InselAdventure.GameSettings.label(boundCode(id));
                }
            });
            [["btnRailBuild", "build", phrase("dialogDesk.buildCraft")],
                ["btnRailInv", "inventory", phrase("dialogDesk.inventory")],
                ["btnRailLogbook", "logbook", phrase("dialogDesk.logbook")]].forEach(function (rail) {
                const btn = $(rail[0]), key = InselAdventure.GameSettings.label(boundCode(rail[1]));
                const chip = btn.querySelector(".tkey");
                if (chip) {
                    chip.textContent = key;
                }
                btn.title = rail[2] + " (" + key + ")";
                btn.setAttribute("aria-label", phrase("dialogDesk.railKeyKey", { rail: rail[2], key }));
            });
        }
        function renderSettings() {
            document.querySelectorAll("#qualityRow .qualityBtn").forEach(function (btn) {
                btn.setAttribute("aria-pressed",
                    btn.getAttribute("data-quality") === gameSettings.quality ? "true" : "false");
            });
            $("qualityNow").textContent = (gameSettings.quality === "auto" ? phrase("dialogDesk.activeRightNowQuality", { quality: QUALITY_LABELS[atmosphere.quality] }) : phrase("dialogDesk.activeRightNowQualityFixed", { quality: QUALITY_LABELS[atmosphere.quality] }));
            document.querySelectorAll("#languageRow .qualityBtn").forEach(function (btn) {
                btn.setAttribute("aria-pressed", btn.getAttribute("data-language") === (gameSettings.language || "auto") ? "true" : "false");
            });
            const active = InselAdventure.WebGpu.active ? "webgpu" : "webgl";
            document.querySelectorAll("#rendererRow .qualityBtn").forEach(function (btn) {
                const id = btn.getAttribute("data-renderer");
                btn.setAttribute("aria-pressed", id === active ? "true" : "false");
                btn.disabled = id === "webgpu" && !InselAdventure.WebGpu.possible;
            });
            $("rendererNote").textContent = !InselAdventure.WebGpu.possible ? phrase("dialogDesk.webGpuDoesNot")
                : InselAdventure.sentences(phrase("dialogDesk.webGpuInTest"), game.session && game.session.mp && game.session.mp.role === "host" && phrase("dialogDesk.roomWillClose"));
            document.querySelectorAll("#softRow .qualityBtn").forEach(function (btn) {
                btn.setAttribute("aria-pressed",
                    (btn.getAttribute("data-soft") === "on") === (gameSettings.softDistance !== false) ? "true" : "false");
            });
            [["ground", gameSettings.groundDetail], ["rock", gameSettings.rockDetail], ["mouse", gameSettings.mouseSpeed]].forEach(function (pair) {
                const slider = document.getElementById(pair[0] + "Strength");
                if (slider) {
                    slider.value = Math.round((typeof pair[1] === "number" ? pair[1] : 1) * 100);
                }
                const label = document.getElementById(pair[0] + "StrengthValue");
                if (label) {
                    label.textContent = Math.round((typeof pair[1] === "number" ? pair[1] : 1) * 100) + " %";
                }
            });
            document.querySelectorAll("#debugRow .qualityBtn").forEach(function (btn) {
                btn.setAttribute("aria-pressed",
                    (btn.getAttribute("data-debug") === "on") === !!gameSettings.debug ? "true" : "false");
            });
            const list = $("keyBindList");
            list.textContent = "";
            let group = null;
            InselAdventure.GameSettings.ACTIONS.forEach(function (action) {
                if (action.group !== group) {
                    group = action.group;
                    const head = document.createElement("div");
                    head.className = "bindGroupHead";
                    head.textContent = group;
                    list.appendChild(head);
                }
                const row = document.createElement("div");
                row.className = "bindRow";
                const label = document.createElement("span");
                label.className = "bindLabel";
                label.textContent = action.label;
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "bindKey" + (bindingCapture === action.id ? " listening" : "");
                btn.textContent = bindingCapture === action.id
                    ? phrase("dialogDesk.pressKey") : InselAdventure.GameSettings.label(boundCode(action.id));
                btn.setAttribute("aria-label", phrase("dialogDesk.labelKeyLabel2", { label: action.label, key: InselAdventure.GameSettings.label(boundCode(action.id)) }));
                btn.addEventListener("click", function () {
                    bindingCapture = bindingCapture === action.id ? null : action.id;
                    $("keyBindStatus").textContent = bindingCapture
                        ? phrase("dialogDesk.nowPressNewKey", { label: action.label })
                        : "";
                    renderSettings();
                });
                row.appendChild(label);
                row.appendChild(btn);
                list.appendChild(row);
            });
            const inGame = S && S.mode === "playing";
            $("btnQuit").disabled = !inGame;
            $("quitNote").textContent = inGame
                ? phrase("dialogDesk.quitGameSavesFirst")
                : phrase("dialogDesk.startMenuRestartDeletes");
        }
        function applyQuality(choice) {
            gameSettings.quality = choice;
            saveSettings();
            if (choice === "auto") {
                atmosphere.fixedQuality = false;   // the frame governor takes over again
            } else {
                atmosphere.fixedQuality = true;
                if (atmosphere.quality !== choice) {
                    atmosphere.setQuality(choice);
                    seaLife.setQuality(choice);
                    grass.setQuality(choice);
                    tallGrassView.setQuality(choice);
                    setTreeLod(choice);
                    forestStreamer.refreshLod();
                }
            }
            renderSettings();
            game.hud.toast((choice === "auto" ? phrase("dialogDesk.graphicsQualityQualityCurrently", { quality: QUALITY_LABELS[choice], quality2: QUALITY_LABELS[atmosphere.quality] }) : phrase("dialogDesk.graphicsQualityQuality", { quality: QUALITY_LABELS[choice] })));
        }
        /** The debug mode: test teleports and mouse coordinates on the map. */
        function applyDebug(on) {
            gameSettings.debug = on;
            saveSettings();
            renderSettings();
            if (game.minimap) {
                game.minimap.refreshMapNotes();
            }
            game.hud.toast(on
                ? phrase("dialogDesk.debugModeMapNow")
                : phrase("dialogDesk.debugModeOffPlace"));
        }
        /** The softened far distance, on or off at once. @param {boolean} on */
        function applySoft(on) {
            gameSettings.softDistance = on;
            atmosphere.softDistance = on;
            saveSettings();
            renderSettings();
        }
        /** The richer ground detail, on or off at once, to compare. */
        function applyGround(/** @type {number} */ strength) {
            gameSettings.groundDetail = strength;
            if (groundDetail) {
                groundDetail.value = strength * 2;
            }   // 50 % on the slider is the old 100 %
            saveSettings();
            renderSettings();
        }
        /** Worn rock edges, stronger or weaker at once, to compare. */
        function applyRock(/** @type {number} */ strength) {
            gameSettings.rockDetail = strength;
            InselAdventure.NatureModels.setRockDetail(strength * 2);   // 50 % on the slider is the old 100 %
            saveSettings();
            renderSettings();
        }
        /** How far the mouse turns the view. */
        function applyMouse(/** @type {number} */ speed) {
            gameSettings.mouseSpeed = speed;
            saveSettings();
            renderSettings();
        }
        /** The other renderer needs a fresh page: save, load again and go on at the same spot. */
        function switchRenderer(choice) {
            if (game.leavingPage || choice === (InselAdventure.WebGpu.active ? "webgpu" : "webgl")) {
                return;
            }
            const guest = !!(game.session && game.session.mp && game.session.mp.role === "guest");
            if (S.mode !== "menu" && !game.saving.saveGame("action") && !guest) {
                return;
            }   // not saved: the toast says why
            gameSettings.renderer = choice;
            const stored = saveSettings();
            game.leavingPage = true;
            game.showLoading(8, (choice === "webgpu" ? phrase("dialogDesk.loadingIslandWebGpu") : phrase("dialogDesk.loadingIslandWebGl")));
            InselAdventure.WebGpu.change(choice, stored, S.mode === "playing" && !guest);   // a guest joins again by the address
        }
        /** So does another language: "auto" or a code of texts.js. */
        function switchLanguage(choice) {
            const guest = !!(game.session && game.session.mp && game.session.mp.role === "guest");
            if (game.leavingPage || choice === (gameSettings.language || "auto")) {
                return;
            }
            if (S.mode !== "menu" && !game.saving.saveGame("action") && !guest) {
                return;
            }
            gameSettings.language = choice === "auto" ? null : choice;
            saveSettings();
            game.leavingPage = true;
            InselAdventure.WebGpu.reload(S.mode === "playing" && !guest);
        }
        function captureBinding(code) {
            const id = bindingCapture;
            bindingCapture = null;
            if (code === "Escape") {
                $("keyBindStatus").textContent = phrase("dialogDesk.keyChangeCanceledNothing");
                renderSettings();
                return;
            }
            const result = InselAdventure.GameSettings.assign(gameSettings.bindings, id, code);
            if (result.error) {
                $("keyBindStatus").textContent = phrase("dialogDesk.keyReservedEscEnter");
                renderSettings();
                return;
            }
            gameSettings.bindings = result.bindings;
            saveSettings();
            refreshHelpKeys();
            const action = InselAdventure.GameSettings.actionById(id);
            $("keyBindStatus").textContent = InselAdventure.sentences(phrase("dialogDesk.labelNowLabel2", { label: action.label, key: InselAdventure.GameSettings.label(code) }), result.swappedWith && phrase("dialogDesk.labelGotOldKey", { label: InselAdventure.GameSettings.actionById(result.swappedWith).label, key: InselAdventure.GameSettings.label(boundCode(result.swappedWith)) }));
            renderSettings();
        }
        function quitToMenu() {
            if (!S || S.mode !== "playing") {
                return;
            }
            if (S.sleeping) {
                game.hud.toast(phrase("dialogDesk.asleepWakeUpFirst")); return;
            }
            /* In multiplayer, leaving the room comes first: a guest returns to
               their own island (their save was never touched), the host ends the
               round for everyone and keeps their own world. */
            if (game.session && game.session.mp && game.session.mp.role === "guest") {
                game.session.mp.leaveArmed = true;
                game.session.mpLeave();
                return;
            }
            if (game.session && game.session.mp && game.session.mp.role === "host") {
                game.session.mpLeave();
            }
            game.saving.saveGame("action");
            toggleSettings(false);
            closeOtherDialogs("none");
            if (game.hunting) {
                game.hunting.cancelBowDraw(true);
            }
            Object.keys(game.input.keys).forEach(function (k) {
                game.input.keys[k] = false;
            });
            game.input.joyVec.x = 0; game.input.joyVec.y = 0;
            S.mode = "menu";
            document.body.classList.add("menuOpen");
            $("menuOverlay").classList.add("open");
            game.saving.refreshSaveMenu(game.existingSave);
            game.hud.refreshHUD();
            game.saving.flashSaveNote(phrase("dialogDesk.gameSaved"));
            try {
                $("btnStart").focus({ preventScroll: true });
            } catch (e) { /* focus is a nicety */ }
        }
        function toggleSettings(force) {
            const open = force != null ? force : !settingsOpen;
            if (open) {
                closeOtherDialogs("settings");
            }
            settingsOpen = open;
            if (!open) {
                bindingCapture = null;
            }
            Object.keys(game.input.keys).forEach(function (k) {
                game.input.keys[k] = false;
            });
            game.input.joyVec.x = 0; game.input.joyVec.y = 0;
            $("settingsOverlay").classList.toggle("open", open);
            $("btnSettings").setAttribute("aria-expanded", open ? "true" : "false");
            dialogsChanged();
            if (open) {
                renderSettings(); $("btnSettingsClose").focus();
            }
        }
        $("btnSettings").addEventListener("click", function () {
            initAudio(); toggleSettings();
        });
        $("btnSettingsClose").addEventListener("click", function () {
            toggleSettings(false);
        });
        $("settingsOverlay").addEventListener("click", function (e) {
            if (e.target === $("settingsOverlay")) {
                toggleSettings(false);
            }
        });
        document.querySelectorAll("#qualityRow .qualityBtn").forEach(function (btn) {
            btn.addEventListener("click", function () {
                applyQuality(btn.getAttribute("data-quality"));
            });
        });
        document.querySelectorAll("#rendererRow .qualityBtn").forEach(function (btn) {
            btn.addEventListener("click", function () {
                switchRenderer(btn.getAttribute("data-renderer"));
            });
        });
        document.querySelectorAll("#languageRow .qualityBtn").forEach(function (btn) {
            btn.addEventListener("click", function () {
                switchLanguage(btn.getAttribute("data-language"));
            });
        });
        document.querySelectorAll("#debugRow .qualityBtn").forEach(function (btn) {
            btn.addEventListener("click", function () {
                applyDebug(btn.getAttribute("data-debug") === "on");
            });
        });
        document.querySelectorAll("#softRow .qualityBtn").forEach(function (btn) {
            btn.addEventListener("click", function () {
                applySoft(btn.getAttribute("data-soft") === "on");
            });
        });
        /** @type {[string, (strength: number) => void][]} */ ([["groundStrength", applyGround], ["rockStrength", applyRock], ["mouseStrength", applyMouse]]).forEach(function (pair) {
            const slider = document.getElementById(pair[0]);
            if (slider) {
                slider.addEventListener("input", function () {
                    pair[1](Number(slider.value) / 100);
                });
            }
        });
        /* Settings tabs: general, graphics, key bindings. */
        let /** @type {string | null} */ settingsTab = "general";
        /** @param {string | null} name */
        function showSettingsTab(name) {
            settingsTab = name;
            document.querySelectorAll("#settingsTabs button").forEach(function (btn) {
                btn.classList.toggle("active", btn.getAttribute("data-tab") === name);
                btn.setAttribute("aria-selected", btn.getAttribute("data-tab") === name ? "true" : "false");
            });
            document.querySelectorAll("#settingsPanel .setGroup").forEach(function (group) {
                group.hidden = group.getAttribute("data-tab") !== name;
            });
        }
        document.querySelectorAll("#settingsTabs button").forEach(function (btn) {
            btn.addEventListener("click", function () {
                showSettingsTab(btn.getAttribute("data-tab"));
            });
        });
        showSettingsTab(settingsTab);
        $("btnKeysReset").addEventListener("click", function () {
            gameSettings.bindings = InselAdventure.GameSettings.defaults();
            bindingCapture = null;
            saveSettings();
            refreshHelpKeys();
            $("keyBindStatus").textContent = phrase("dialogDesk.allKeysBackTheir");
            renderSettings();
        });
        $("btnQuit").addEventListener("click", quitToMenu);
        refreshHelpKeys();
        function toggleInventory(force) {
            const open = force != null ? force : !S.inventoryOpen;
            if (open && S.mode !== "playing") {
                return;
            }
            if (open) {
                closeOtherDialogs("inventory");
            }
            S.inventoryOpen = open;
            if (open) {
                /* No stuck movement keys while rummaging. */
                Object.keys(game.input.keys).forEach(function (k) {
                    game.input.keys[k] = false;
                });
                game.input.joyVec.x = 0; game.input.joyVec.y = 0;
                game.invSignature = "";
            }
            $("invOverlay").classList.toggle("open", open);
            if (open) {
                refreshInventoryPanel(true); game.finds.refreshFinds();
            }
            dialogsChanged();
            game.logbook.refreshRail();
        }

        return {
            closeOtherDialogs, dialogsChanged, get helpOpen() {
                return helpOpen;
            }, toggleHelp, get settingsOpen() {
                return settingsOpen;
            },
            get bindingCapture() {
                return bindingCapture;
            }, captureBinding, toggleSettings, toggleInventory, turnPage: pages.turn, pageKey: pages.key
        };
    }

    InselAdventure.DialogDesk = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.DialogDesk;
    }
})(typeof window !== "undefined" ? window : globalThis);
