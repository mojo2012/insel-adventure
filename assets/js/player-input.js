/**
 * Insel Adventure - keyboard, mouse, touch and gamepad, looking around, crouching
 * and jumping, and the buttons of the page.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    /** What kind of element an event met, like "INPUT"; undefined for the page itself. */
    function tagOf(/** @type {any} */ e) {
        return e.target && e.target.tagName;
    }

    function create(game) {
        const {
            holdState, holdPress, holdRelease, armHold, clamp, camera, renderer, isBound, gameSettings, atmosphere, hungerBy, updateChunkVisibility, refreshLocalGround, player, setInputMode, places, S, parts,
            TOOLS, TOOL_ORDER, initAudio, noiseBurst, sfx, toggleHelp, captureBinding, toggleSettings, toggleInventory, toggleLogbook,
            costText, inDeepWater, equipTool, toast, openBuildTab, pickBuildEntry, runBuildEntry, stopPlacing, takeTool, drawMinimap, toggleMap, zoomMap, setWaypoint, mapClick, teleportToWaypoint, teleportTo,
            refreshHUD, bowAim, bowDrawing, cancelBowDraw,
            canAim, startAim, releaseClick, workAct, releaseAim, eat, closeFind, findOpen, toggleTorch, endFishing,
            MOVES, toggleBuild, closeStorage, footing, choiceMenuOpen, openActionMenu, closeChoiceMenu, interact, collect, startGame, togglePerf, openRestartDialog,
            closeRestartDialog, vesselAction, toggleRest, standUp
        } = game;
        const $ = function (id) {
            return document.getElementById(id);
        };

        /* ================= Input ================= */
        let keys = {};
        /** Esc: closes what is open, puts away the piece being placed, and with nothing left opens the settings. */
        function stepBack() {
            if (S.buildOpen) {
                toggleBuild(false);
            } else if ($("minimap").classList.contains("expanded")) {
                toggleMap(false);
            } else if (parts.chosen || game.siting) {
                stopPlacing();
            } else {
                initAudio(); toggleSettings(true);
            }
        }
        /* While the mouse is captured, browsers keep Esc to themselves and only let the mouse go.
           Should one send the key as well, it must not count twice. */
        const ESC_ECHO = 300;   // milliseconds
        let mouseLostAt = -Infinity;
        window.addEventListener("keydown", function (e) {
            if (game.bindingCapture) {
                e.preventDefault();
                if (!e.repeat) {
                    captureBinding(e.code);
                }
                return;
            }
            if (e.code === "Escape" && performance.now() - mouseLostAt < ESC_ECHO) {
                return;
            }
            /* F12, for testing: straight to the red cross on the map - but
               only in the debug mode from the settings. Without it the key
               stays the browser's own. No cross means nothing happens. From
               the open map it works - that is where the cross was just set -
               behind any other dialog it does not. */
            if (e.code === "F12" && gameSettings.debug) {
                e.preventDefault();
                if (e.repeat || S.mode !== "playing" || game.siting) {
                    return;
                }
                const f12Tag = tagOf(e);
                if (f12Tag === "SELECT" || f12Tag === "INPUT" || f12Tag === "TEXTAREA") {
                    return;
                }
                const openDialog = document.body.dataset.dialog;
                if (openDialog && openDialog !== "map") {
                    return;
                }
                keys[e.code] = false;
                teleportToWaypoint();
                return;
            }
            if (game.settingsOpen) {
                keys[e.code] = false;
                if (e.code === "Escape") {
                    toggleSettings(false);
                }
                return;
            }
            if (game.restartDialogOpen) {
                if (e.code === "Escape") {
                    closeRestartDialog();
                }
                return;
            }
            if (game.helpOpen) {
                /* Movement and shortcuts stay inert while reading the help. */
                keys[e.code] = false;
                if (e.code === "Escape" || e.key === "?") {
                    toggleHelp(false);
                }
                return;
            }
            const tag = tagOf(e);
            /* Esc leaves the logbook even from the notes field; every other
               key typed into the notes is just text, never a game shortcut. */
            if (S.logbookOpen && e.code === "Escape") {
                toggleLogbook(false); return;
            }
            if (tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA") {
                return;
            }
            if (e.key === "?") {
                toggleHelp(true); return;
            }
            if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].indexOf(e.code) >= 0) {
                e.preventDefault();
            }
            if (e.repeat) {
                return;
            }
            /* For testing: the plate with the frame times - unless P has been given to an action. */
            if (e.code === "KeyP" && e.shiftKey && !InselAdventure.GameSettings.ACTIONS.some(function (a) {
                return isBound(a.id, "KeyP");
            })) {
                togglePerf();
                return;
            }
            keys[e.code] = true;
            /* Moving by keys alone autofocuses; while the mouse is captured
               the keys are half of mouse steering and change nothing. */
            if (!mouseCaptured() && (isBound("forward", e.code) || isBound("back", e.code) ||
          isBound("left", e.code) || isBound("right", e.code) ||
          ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].indexOf(e.code) >= 0)) {
                setInputMode("keyboardMove");
            }
            if (S.mode === "menu" && (e.code === "Enter" || e.code === "Space")) {
                startGame(); return;
            }
            if (S.mode !== "playing") {
                return;
            }
            if (e.code === "Escape" && typeof bowAim !== "undefined" && bowDrawing()) {
                cancelBowDraw();
                return;
            }
            if (findOpen()) {
                if (e.code === "Escape" || e.code === "Enter" || e.code === "Space" ||
            isBound("interact", e.code)) {
                    closeFind();
                }
                return;
            }
            if (game.openCabinet) {
                if (e.code === "Escape" || isBound("interact", e.code)) {
                    closeStorage();
                }
                return;
            }
            if (S.inventoryOpen) {
                if (e.code === "Escape" || isBound("inventory", e.code)) {
                    toggleInventory(false);
                }
                return;
            }
            if (S.logbookOpen) {
                keys[e.code] = false;
                if (e.code === "Escape" || isBound("logbook", e.code)) {
                    toggleLogbook(false);
                }
                return;
            }
            if (choiceMenuOpen()) {
                /* Movement and tool keys stay inert while choosing; Esc/E
                   leaves the hole, number keys pick an enabled choice. */
                keys[e.code] = false;
                if (e.code === "Escape" || isBound("interact", e.code)) {
                    closeChoiceMenu();
                } else if (/^Digit[1-9]$/.test(e.code)) {
                    const run = game.menuChoices[Number(e.code.slice(5)) - 1];
                    if (run) {
                        closeChoiceMenu(); run();
                    }
                }
                return;
            }
            if (S.buildOpen && (isBound("interact", e.code) || e.code === "Enter")) {
                e.preventDefault(); runBuildEntry();
            } else if (isBound("interact", e.code)) {
                holdPress("key"); interact(); armHold();
            } else if (isBound("collect", e.code)) {
                /* Collecting has its own key (F), apart from interacting (E). */
                holdPress("collectKey"); collect(); armHold();
            } else if (isBound("choice", e.code)) {
                openActionMenu();
            } else if (isBound("drink", e.code)) {
                if (parts.chosen) {
                    parts.turn();
                } else {
                    vesselAction();
                }
            } else if (isBound("rest", e.code)) {
                toggleRest();
            } else if (isBound("crouch", e.code) && !S.swimming) {
                lowerStance(1);
            } else if (isBound("prone", e.code)) {
                lowerStance(2);
            } else if (isBound("view", e.code)) {
                game.ownEyes.toggle();
            } else if (isBound("torch", e.code)) {
                toggleTorch();
            } else if (isBound("build", e.code)) {
                toggleBuild();
            } else if (isBound("inventory", e.code)) {
                toggleInventory(true);
            } else if (isBound("logbook", e.code)) {
                toggleLogbook();
            } else if (isBound("map", e.code)) {
                toggleMap();
            } else if (e.code === "Digit0") {
                equipTool("hand", true);
            } else if (S.buildOpen && /^Digit[1-9]$/.test(e.code)) {
                pickBuildEntry(Number(e.code.slice(5)) - 1);
            } else if (/^Digit[1-9]$/.test(e.code) && TOOL_ORDER[Number(e.code.slice(5)) - 1]) {
                const toolType = TOOL_ORDER[Number(e.code.slice(5)) - 1];
                if (S.tools[toolType]) {
                    takeTool(toolType);
                } else {
                    toast(phrase("playerInput.labelDontHaveOne", { label: TOOLS[toolType].label, cost: costText(TOOLS[toolType].cost) }));
                }
            } else if (isBound("toolCycle", e.code)) {
                const owned = TOOL_ORDER.filter(function (t) {
                    return S.tools[t];
                });
                if (owned.length > 1) {
                    const current = inDeepWater() && S.tools.stowed ? S.tools.stowed : S.tools.equipped;
                    const next = owned[(owned.indexOf(current) + 1) % owned.length];
                    equipTool(next, true);
                }
            } else if (isBound("jump", e.code)) {
                jump();
            } else if (e.code === "Escape") {
                stepBack();
            }
        });
        window.addEventListener("keyup", function (e) {
            keys[e.code] = false;
            if (isBound("interact", e.code)) {
                holdRelease("key");
            }
            if (isBound("collect", e.code)) {
                holdRelease("collectKey");
            }
            if (isBound("interact", e.code) && typeof bowAim !== "undefined" &&
          bowDrawing() && bowAim.source === "key") {
                releaseAim();
            }
        });
        /* Without focus no keyup arrives; release everything. */
        window.addEventListener("blur", function () {
            keys = {};
            endPress();
            InselAdventure.HoldAction.releaseAll(holdState);
            if (typeof bowAim !== "undefined") {
                cancelBowDraw(true);
            }
        });

        /* ================= Crouching and lying ================= */
        const MOVE = InselAdventure.GameData.movement;
        const stance = new InselAdventure.Stance();
        /** 1 crouches, 2 lies down; the same again gets up. */
        function lowerStance(want) {
            if (S.mode !== "playing" || S.sleeping || game.climbing.climb || S.skid || S.swimming || !S.grounded) {
                return;
            }
            if (S.resting) {
                standUp(); return;
            }
            if (stance.want === want) {
                getUp(); return;
            }
            if (S.waterDepth > (want === 2 ? MOVE.stance.water.lying : MOVE.stance.water.crouched)) {
                toast(phrase("playerInput.waterTooDeep")); return;
            }
            if (game.playerAction && !MOVES[game.playerAction.type].upper) {
                game.playerAction = null;
            }
            if (want === 2) {
                endFishing(); if (typeof bowAim !== "undefined") {
                    cancelBowDraw(true);
                }
            }
            stance.set(want);
            noiseBurst(0.12, 700, 0.05);
            refreshHUD();
        }
        function getUp() {
            stance.set(0);
            if (InselAdventure.Stance.needed(roomAbove()) > 0) {
                toast(phrase("playerInput.ceilingTooLowStand"));
            }
            refreshHUD();
        }
        /** Free height above the feet. */
        function roomAbove() {
            const above = places.boxes.ceilingAt(S.px, S.pz, S.py + 0.3);
            const top = S.py + stance.height + InselAdventure.Capsule.HAIR, rock = InselAdventure.Capsule.rise(game.crags, S.px, top, S.pz) - InselAdventure.Capsule.HAIR;
            return Math.min(above === null ? Infinity : above, rock) - S.py;
        }
        function stepStance(dt) {
            if (S.swimming || game.climbing.climb || S.resting) {
                if (stance.low) {
                    stance.reset(); refreshHUD();
                } return;
            }
            if (S.waterDepth > MOVE.stance.water.crouched) {
                stance.set(0);
            } else if (S.waterDepth > MOVE.stance.water.lying) {
                stance.set(Math.min(stance.want, 1));
            }
            if (stance.want || stance.low) {
                stance.step(dt, roomAbove());
            }
        }

        function jump() {
            if (typeof bowAim !== "undefined") {
                cancelBowDraw(true);
            }
            if (game.climbing.climb || S.skid) {
                return;
            }
            if (S.resting) {
                standUp(); return;
            }
            if (S.mode !== "playing" || S.sleeping) {
                return;
            }
            if (S.swimming) {
                S.risePulse = 0.7; return;
            }   // Space: surface
            if (stance.low > 0) {
                getUp(); return;
            }
            if (!S.grounded || (game.playerAction && !MOVES[game.playerAction.type].upper && game.playerAction.t < MOVES[game.playerAction.type].free)) {
                return;
            }
            /* Deep in the bog the feet are stuck: no jump, and so no grabbing
               a ledge or pulling up onto a stone from there either. */
            if (!footing.canJump) {
                if (!S.announced.stuckJump) {
                    S.announced.stuckJump = true;
                    setTimeout(function () {
                        S.announced.stuckJump = false;
                    }, 9000);
                    toast(phrase("playerInput.feetStuckSoftGround"));
                    sfx.denied();
                }
                return;
            }
            S.vy = MOVE.jump.up * footing.jump; S.grounded = false; S.pulled = false;
            S.hopsOff = !!S.onStone;
            hungerBy(InselAdventure.GameData.needs.hunger.jump);
            sfx.jump();
        }

        /* Look around by dragging, or without holding a button while the mouse is
           captured (middle click). */
        let lookPointer = null, lookLast = { x: 0, y: 0 };
        const cvs = renderer.domElement;
        let turnToView = false;   // looked aside: the figure turns after the camera
        const MOUSE = InselAdventure.GameData.camera.mouse, soft = new InselAdventure.SmoothLook(MOUSE);
        /** Follows the mouse and the finger, once for every picture. @param {number} dt */
        function followLook(dt) {
            if (mouseNeeded()) {
                soft.stop(); return;
            }
            const go = soft.step(dt);
            if (go.x || go.y) {
                look(go.x, go.y);
            }
        }
        function look(dx, dy) {
            S.yaw -= dx * MOUSE.turn;
            if (dx) {
                turnToView = true;
            }
            /* Aiming bow or spear: up/down raises and lowers the shot along
               its white line; the camera stays behind the figure. */
            if (typeof bowAim !== "undefined" && bowDrawing()) {
                bowAim.elevation = clamp(bowAim.elevation - dy * MOUSE.tilt, -0.6, 1.0);
                return;
            }
            const eyes = game.ownEyes.on;
            S.pitch = clamp(S.pitch + dy * MOUSE.tilt, eyes ? -1.25 : -0.55, eyes ? 1.25 : 1.15);
        }
        /* The player's wish; dialogs only suspend it. */
        let mouseWanted = false;
        function mouseCaptured() {
            return document.pointerLockElement === cvs;
        }
        function captureMouse() {
            if (!cvs.requestPointerLock) {
                return;
            }
            const asked = cvs.requestPointerLock();
            /* Browsers refuse for a moment after Esc; dragging still works then. */
            if (asked && asked.catch) {
                asked.catch(function () {
                    mouseWanted = false;
                });
            }
        }
        function mouseNeeded() {
            return S.mode !== "playing" || document.body.classList.contains("dialogOpen");
        }
        /** Dialogs get the mouse back; the last one closed returns it to looking. */
        function mouseFollowsDialogs() {
            if (!mouseWanted) {
                return;
            }
            /* Later, because one dialog may close only for the next to open. */
            setTimeout(function () {
                if (mouseNeeded()) {
                    if (mouseCaptured()) {
                        document.exitPointerLock();
                    }
                } else if (mouseWanted && !mouseCaptured()) {
                    captureMouse();
                }
            }, 0);
        }
        /* ================= The left button does what E does =================
           It interacts and never collects; collecting is F, the collect
           button on touch and LT on a gamepad.
           Weapons draw and loose; everything else works from where the player
           stands (see act() in work-moves.js). While the mouse is captured the
           press counts at once. Otherwise the same button also looks around by
           dragging: a click counts when let go, and kept still it starts the
           work that goes on while held. */
        const CLICK_REACH = 6, CLICK_HOLD = 260;   // pixels it may move, milliseconds
        let press = null, lastPointer = "mouse";
        function mouseAct() {
            initAudio();
            if (S.mode !== "playing" || document.body.classList.contains("dialogOpen")) {
                return;
            }
            holdPress("mouse");
            workAct("mouse");
            armHold();
        }
        function startPress(e) {
            if (mouseCaptured()) {
                mouseAct(); return;
            }
            endPress();
            press = { x: e.clientX, y: e.clientY, timer: setTimeout(function () {
                press = null; mouseAct();
            }, CLICK_HOLD) };
        }
        /** Forgets a press that has not counted yet; returns whether there was one. */
        function endPress() {
            if (!press) {
                return false;
            }
            clearTimeout(press.timer); press = null;
            return true;
        }
        /* mousedown, unlike pointerdown, also comes while another button is held. */
        cvs.addEventListener("mousedown", function (e) {
            if (typeof bowAim !== "undefined" && bowDrawing() && e.button === 2) {
                cancelBowDraw();
                return;
            }
            if (e.button === 0 && lastPointer === "mouse" && typeof bowAim !== "undefined" &&
          canAim(S.tools.equipped) &&
          !(S.nearAction && S.nearAction.kind === "thrustSpear")) {
                setInputMode("mouseLook");
                startAim(S.tools.equipped, "mouse");
                return;
            }
            if (e.button === 0 && lastPointer === "mouse" && S.mode === "playing") {
                startPress(e); return;
            }
            if (e.button !== 1) {
                return;
            }
            e.preventDefault();   // no scrolling mode of the browser
            if (mouseCaptured()) {
                mouseWanted = false; document.exitPointerLock();
            } else if (!mouseNeeded()) {
                mouseWanted = true; lookPointer = null; captureMouse();
            }
        });
        document.addEventListener("mouseup", function (e) {
            if (e.button === 0 && typeof bowAim !== "undefined" &&
          bowDrawing() && bowAim.source === "mouse") {
                releaseClick();
            }
            if (e.button !== 0) {
                return;
            }
            if (endPress()) {
                mouseAct();
            }
            holdRelease("mouse");
        });
        document.addEventListener("pointerlockchange", function () {
            if (!mouseCaptured()) {
                if (mouseNeeded()) {
                    return;
                }
                /* Taken by Esc, or by another window, which has the focus then. */
                if (mouseWanted && document.hasFocus()) {
                    mouseLostAt = performance.now();
                    if (typeof bowAim !== "undefined" && bowDrawing()) {
                        cancelBowDraw();
                    } else {
                        stepBack();
                    }
                }
                mouseWanted = mouseWanted && mouseNeeded();   // the settings give it back when they close
            } else if (mouseNeeded()) {
                document.exitPointerLock();
            }
        });
        document.addEventListener("mousemove", function (e) {
            if (!mouseCaptured() || mouseNeeded()) {
                return;
            }
            setInputMode("mouseLook");
            /* Some browsers report one wild jump now and then. */
            if (Math.abs(e.movementX) < 300 && Math.abs(e.movementY) < 300) {
                soft.addMouse(e.movementX, e.movementY, gameSettings.mouseSpeed);
            }
        });
        cvs.addEventListener("pointerdown", function (e) {
            if (S.mode !== "playing" || mouseCaptured() || e.pointerType === "mouse" && e.button === 1) {
                return;
            }
            /* A click acts on the marked target; only looking around changes how it is chosen. */
            if (e.pointerType !== "mouse") {
                setInputMode("touch");
            }
            lookPointer = e.pointerId;
            lookLast = { x: e.clientX, y: e.clientY };
            cvs.setPointerCapture(e.pointerId);
        });
        cvs.addEventListener("pointermove", function (e) {
            if (e.pointerId !== lookPointer || S.mode !== "playing") {
                return;
            }
            if (press) {
                if (Math.hypot(e.clientX - press.x, e.clientY - press.y) <= CLICK_REACH) {
                    return;
                }
                endPress();
            }
            setInputMode(e.pointerType === "mouse" ? "mouseLook" : "touch");
            const raw = InselAdventure.Landscape.delta(e.clientX - lookLast.x, e.clientY - lookLast.y);
            lookLast = { x: e.clientX, y: e.clientY };
            if (e.pointerType === "mouse") {
                soft.addMouse(raw.x, raw.y, gameSettings.mouseSpeed);
            } else {
                soft.add(raw.x, raw.y);
            }
        });
        function endLook(e) {
            if (e.pointerId === lookPointer) {
                lookPointer = null;
            }
        }
        cvs.addEventListener("pointerup", endLook);
        cvs.addEventListener("pointercancel", endLook);
        cvs.addEventListener("wheel", function (e) {
            setInputMode("mouseWheel");
            if (!e.deltaY) {
                return;
            }
            /* All the way in one looks through the eyes of the figure; scrolling out
               leaves them again, also where a tight place chose them itself. */
            if (game.ownEyes.wanted || game.ownEyes.on) {
                if (e.deltaY > 0) {
                    game.ownEyes.toggle();
                } return;
            }
            if (e.deltaY < 0 && game.camDist <= InselAdventure.CameraDistance.NEAREST) {
                game.ownEyes.want(true); return;
            }
            game.camDist = InselAdventure.CameraDistance.zoom(game.camDist, Math.sign(e.deltaY));
        }, { passive: true });
        /* Any touch anywhere (buttons included) is touch steering. */
        document.addEventListener("pointerdown", function (e) {
            lastPointer = e.pointerType || "mouse";
            if (e.pointerType === "touch") {
                setInputMode("touch");
            }
        }, true);
        document.addEventListener("contextmenu", function (e) {
            e.preventDefault();
        });

        /* Gamepad: left stick and the pad walk, right stick looks, A acts
           (E), LT collects (F), B jumps, X opens the choice (G), Y eats,
           LB/RB cycle the tools, Start is Esc.
           Any gamepad activity switches to autofocus, like keys and touch. */
        const padVec = { x: 0, y: 0 };
        let padButtons = [];
        function pollGamepad(dt) {
            padVec.x = 0; padVec.y = 0;
            if (!navigator.getGamepads || S.mode !== "playing") {
                holdRelease("pad"); holdRelease("collectPad"); return;
            }
            let pad = null;
            /** @type {any} */
            const pads = navigator.getGamepads();
            for (let i = 0; i < pads.length; i++) {
                if (pads[i] && pads[i].connected) {
                    pad = pads[i]; break;
                }
            }
            if (!pad) {
                holdRelease("pad"); holdRelease("collectPad"); return;
            }
            function axis(n) {
                const v = pad.axes[n] || 0;
                return Math.abs(v) < 0.18 ? 0 : v;
            }
            const lx = axis(0), ly = axis(1), rx = axis(2), ry = axis(3);
            const pressed = pad.buttons.map(function (b) {
                return !!(b && b.pressed);
            });
            if (lx || ly || rx || ry || pressed.some(Boolean)) {
                setInputMode("gamepad");
            }
            const PAD = InselAdventure.GameData.display.pad;
            function tapped(n) {
                return pressed[n] && !padButtons[n];
            }
            /* Start goes through the very same key handling as Esc: it
               closes what is open and otherwise opens the settings. */
            if (tapped(PAD.start)) {
                window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape" }));
            }
            if (document.body.classList.contains("dialogOpen")) {
                holdRelease("pad"); holdRelease("collectPad"); padButtons = pressed; return;
            }
            /* The pad feeds the same vector as the left stick. */
            padVec.x = clamp(lx + (pressed[PAD.right] ? 1 : 0) - (pressed[PAD.left] ? 1 : 0), -1, 1);
            padVec.y = clamp(ly + (pressed[PAD.down] ? 1 : 0) - (pressed[PAD.up] ? 1 : 0), -1, 1);
            if (rx || ry) {
                look(rx * dt * 430, ry * dt * 300);
            }
            if (typeof bowAim !== "undefined" && pressed[7] && !bowDrawing() &&
          canAim(S.tools.equipped) &&
          !(S.nearAction && S.nearAction.kind === "thrustSpear")) {
                startAim(S.tools.equipped, "pad");
            } else if (typeof bowAim !== "undefined" && !pressed[7] && bowDrawing() &&
          bowAim.source === "pad") {
                releaseAim();
            }
            if (typeof bowAim !== "undefined" && !pressed[0] && bowDrawing() &&
          bowAim.source === "padKey") {
                releaseAim();
            }
            if (pressed[0]) {
                holdPress("pad");
            } else {
                holdRelease("pad");
            }
            if (pressed[6]) {
                holdPress("collectPad");
            } else {
                holdRelease("collectPad");
            }
            if (tapped(0)) {
                interact("padKey"); armHold();
            } else if (tapped(6)) {
                collect(); armHold();
            } else if (tapped(1)) {
                if (typeof bowAim !== "undefined" && bowDrawing()) {
                    cancelBowDraw();
                } else {
                    jump();
                }
            } else if (tapped(2)) {
                openActionMenu();
            } else if (tapped(3)) {
                eat();
            } else if (tapped(11)) {
                game.ownEyes.toggle();
            } else if (tapped(4) || tapped(5)) {
                const owned = TOOL_ORDER.filter(function (t) {
                    return S.tools[t];
                });
                if (owned.length > 1) {
                    const current = inDeepWater() && S.tools.stowed ? S.tools.stowed : S.tools.equipped;
                    const step = tapped(5) ? 1 : owned.length - 1;
                    equipTool(owned[(owned.indexOf(current) + step) % owned.length], true);
                }
            }
            padButtons = pressed;
        }

        /* Joystick. */
        const joyVec = { x: 0, y: 0 };
        let joyPointer = null;
        const joyEl = $("joy"), knobEl = $("joyKnob");
        function joyUpdate(e) {
            const r = joyEl.getBoundingClientRect();
            const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
            const turnedDelta = InselAdventure.Landscape.delta(e.clientX - cx, e.clientY - cy);
            let dx = turnedDelta.x, dy = turnedDelta.y;
            const max = r.width / 2 - 8;
            const len = Math.hypot(dx, dy);
            if (len > max) {
                dx = dx / len * max; dy = dy / len * max;
            }
            knobEl.style.transform = "translate(calc(-50% + " + dx + "px), calc(-50% + " + dy + "px))";
            joyVec.x = dx / max; joyVec.y = dy / max;
        }
        joyEl.addEventListener("pointerdown", function (e) {
            setInputMode("touch");
            joyPointer = e.pointerId;
            joyEl.setPointerCapture(e.pointerId);
            joyUpdate(e);
            e.preventDefault();
        });
        joyEl.addEventListener("pointermove", function (e) {
            if (e.pointerId === joyPointer) {
                joyUpdate(e);
            }
        });
        function joyEnd(e) {
            if (e.pointerId !== joyPointer) {
                return;
            }
            joyPointer = null; joyVec.x = 0; joyVec.y = 0;
            knobEl.style.transform = "translate(-50%,-50%)";
        }
        joyEl.addEventListener("pointerup", joyEnd);
        joyEl.addEventListener("pointercancel", joyEnd);

        $("btnStart").addEventListener("click", startGame);
        $("btnMenuSettings").addEventListener("click", function () {
            initAudio(); toggleSettings(true);
        });
        $("btnContinue").addEventListener("click", function () {
            initAudio();
            $("endOverlay").classList.remove("open");
            document.body.classList.remove("menuOpen");
            S.mode = "playing";
            player.position.set(S.px, S.py, S.pz);
            updateChunkVisibility(S.px, S.pz);
            refreshLocalGround(S.px, S.pz);
            refreshHUD();
            standUp();
            toast(phrase("playerInput.backIslandLife"));
        });
        $("btnAgain").addEventListener("click", function () {
            openRestartDialog();
            initAudio();
        });
        let btnActHandled = false;   // pointerdown acted; the click is spent
        $("btnAct").addEventListener("pointerdown", function (e) {
            initAudio();
            btnActHandled = true;
            holdPress("touch");
            if (S.nearAction && (S.nearAction.kind === "shoot" ||
            S.nearAction.kind === "throwSpear") &&
          canAim(S.tools.equipped)) {
                startAim(S.tools.equipped, "touch");   // hold to aim, release to loose
                InselAdventure.HoldAction.stop(holdState);
            } else {
                interact();
                armHold();   // keeping the button down repeats the work
            }
            e.preventDefault();
        });
        ["pointerup", "pointercancel", "pointerleave"].forEach(function (ev) {
            $("btnAct").addEventListener(ev, function () {
                holdRelease("touch");
                if (typeof bowAim !== "undefined" && bowDrawing() &&
            bowAim.source === "touch") {
                    releaseAim();
                }
            });
        });
        $("btnAct").addEventListener("click", function () {
            initAudio();
            if (btnActHandled) {
                btnActHandled = false; return;
            }
            /* The hold already drew and loosed; the click after it is spent. */
            if (typeof bowAim !== "undefined" &&
          performance.now() - bowAim.releasedAt < 350) {
                return;
            }
            interact();
        });
        $("btnTurn").addEventListener("click", function () {
            initAudio(); parts.turn();
        });
        $("btnPart").addEventListener("click", function () {
            initAudio(); openBuildTab("parts");
        });
        $("btnPartDone").addEventListener("click", function () {
            initAudio(); stopPlacing();
        });
        $("btnDescend").addEventListener("click", function () {
            initAudio(); game.climbing.descendTree();
        });
        let diveTouch = false, riseTouch = false;
        [["btnDive", function (v) {
            diveTouch = v;
        }],
        ["btnRise", function (v) {
            riseTouch = v;
        }]].forEach(function (/** @type {any} */ cfg) {
            const el = $(cfg[0]);
            if (!el) {
                return;
            }
            el.addEventListener("pointerdown", function (e) {
                initAudio(); cfg[1](true); e.preventDefault();
            });
            ["pointerup", "pointercancel", "pointerleave"].forEach(function (ev) {
                el.addEventListener(ev, function () {
                    cfg[1](false);
                });
            });
        });
        $("btnPitClose").addEventListener("click", function () {
            closeChoiceMenu();
        });
        $("pitOverlay").addEventListener("click", /** @this {any} */ function (e) {
            if (e.target === this) {
                closeChoiceMenu();
            }
        });
        $("btnBuildDo").addEventListener("click", function () {
            initAudio(); runBuildEntry();
        });
        $("dim").addEventListener("click", function () {
            if (S.buildOpen) {
                toggleBuild(false);
            }
        });
        $("btnBuildClose").addEventListener("click", function () {
            toggleBuild(false);
        });
        $("btnStorageClose").addEventListener("click", function () {
            closeStorage();
        });
        $("minimap").addEventListener("click", function (e) {
            if (e.target.closest(".mapBtn, #mapJump")) {
                return;
            }
            if (game.minimap.mapDragged) {
                game.minimap.mapDragged = false; return;
            }
            mapClick(e);
        });
        $("btnMapClose").addEventListener("click", function (e) {
            e.stopPropagation();
            toggleMap(false);
        });
        $("btnMapIn").addEventListener("click", function (e) {
            e.stopPropagation(); zoomMap(1.6);
        });
        $("btnMapOut").addEventListener("click", function (e) {
            e.stopPropagation(); zoomMap(1 / 1.6);
        });
        /* Same test teleport as F12, for fingers: straight to the red cross.
           Both only exist in the debug mode; the buttons hide without it,
           and the handlers refuse as well. */
        $("btnWaypointGo").addEventListener("click", function (e) {
            e.stopPropagation();
            if (gameSettings.debug) {
                teleportToWaypoint();
            }
        });
        /* Any place by its numbers. */
        $("mapJump").addEventListener("submit", function (e) {
            e.preventDefault();
            if (!gameSettings.debug) {
                return;
            }
            const place = InselAdventure.MapRules.parsePlace($("mapPlace").value);
            if (!place) {
                toast(phrase("playerInput.typeTwoNumbersExample")); return;
            }
            $("mapPlace").blur();   // the keys belong to the game again
            teleportTo(place, phrase("playerInput.placeText", { placeText: InselAdventure.MapRules.placeText(place) }));
        });
        $("mapPlace").addEventListener("keydown", /** @this {any} */ function (e) {
            if (e.key === "Escape") {
                this.blur();
            }
        });
        $("btnWaypointClear").addEventListener("click", function (e) {
            e.stopPropagation();
            setWaypoint(null);
            toast(phrase("playerInput.waypointDeleted"));
        });

        window.addEventListener("resize", function () {
            InselAdventure.Landscape.check();
            const view = InselAdventure.Landscape.size();
            camera.aspect = view.w / view.h;
            camera.updateProjectionMatrix();
            renderer.setSize(view.w, view.h);
            if (!game.softwareRenderer) {
                atmosphere.setPixelRatio(InselAdventure.FrameGovernor.pixelRatio(devicePixelRatio, view.w, view.h));
            }
            drawMinimap();
        });

        return {
            get turnToView() {
                return turnToView;
            }, set turnToView(v) {
                turnToView = v;
            },
            get keys() {
                return keys;
            }, stance, getUp, stepStance, mouseFollowsDialogs, padVec, pollGamepad, followLook, joyVec,
            get joyPointer() {
                return joyPointer;
            }, get diveTouch() {
                return diveTouch;
            }, get riseTouch() {
                return riseTouch;
            }
        };
    }

    InselAdventure.PlayerInput = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.PlayerInput;
    }
})(typeof window !== "undefined" ? window : globalThis);
