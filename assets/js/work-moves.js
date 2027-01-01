/**
 * Insel Adventure - the movements of work: begin, hit, repeat while E or F is held.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(game) {
        const {
            terrain, S, parts, sfx, closeOtherDialogs, dialogsChanged, refreshRail, crafting, buildMenu, stopPlacing, ranged, findOpen
        } = game;
        const $ = function (id) {
            return document.getElementById(id);
        };

        /* ================= Work movements =================
           beginAction turns the player to the target the way looking around
           with the mouse turns the figure, steps up to it (or back) with a
           natural pace when it stands too far off inside the action range,
           and only then plays a movement of player-animation.js; onImpact
           runs when the tool or hand does its work. Fresh movement input
           before the impact cancels the approach and the swing alike.
           Started by a click (act("mouse")) the player only turns, no step.
           target: { x, z, r radius, height above the feet, stay, beat: called at the
           beats of a movement that has some }. */
        const MOVES = InselAdventure.PlayerAnimation.ACTIONS;
        let playerAction = null;
        /* A click works from where the player stands; E steps up to the target. */
        let stay = false;
        /** One press; source "mouse" never moves the player. @param {string} [source] @param {"use" | "interact" | "pressKey"} [way] the tool, the world, or the key E for both */
        function act(source, way = "use") {
            stay = source === "mouse";
            try {
                game.actions[way](source);
            } finally {
                stay = false;
            }
        }
        /** What can be done now that is work of this kind: with the tool or with what is there; null when neither fits. @param {string | null} kind @returns {any} */
        function sameWork(kind) {
            return [S.toolAction, S.nearAction].find((/** @type {any} */ one) => one && one.kind === kind) || null;
        }
        /** Repeat work of this kind through its own verb: collecting, interacting or using the tool. @param {string | null} kind @param {string} [source] */
        function repeatAct(kind, source) {
            const now = sameWork(kind);
            if (now && now === S.nearAction && now !== S.toolAction) {
                if (game.actions.isCollect(now)) {
                    game.actions.collect(source);
                } else {
                    act(source, "interact");
                }
            } else {
                act(source);
            }
        }
        function beginAction(type, target, onImpact) {
            if (MOVES[type].upper) {
                if (playerAction && !MOVES[playerAction.type].upper) {
                    return;
                }
                playerAction = { type: type, t: 0, left: S.tools.equipped !== "hand", done: true };
                return;
            }
            game.resting.endResting();
            if (game.input && game.input.stance && game.input.stance.want === 2) {
                game.input.stance.set(1);
            }   // nobody works lying down
            const reach = InselAdventure.PlayerAnimation.reachFor(type, target && target.r || 0);
            playerAction = {
                type: type, t: 0, target: target, reach: reach, onImpact: onImpact, done: false, again: false, beats: 0,
                walk: target && !target.stay && !stay ? 2.6 : 0, source: stay ? "mouse" : undefined, turned: 0, stuck: 0, pace: 0, wantHeld: null, distance: reach.distance,
                height: target && target.height, hitX: target ? target.x : S.px, hitZ: target ? target.z : S.pz
            };
        }
        /** A movement that has to be finished first; asks for one more of the kind. Other work (kind) may begin as soon as the blow has landed. @param {string} [kind] */
        function actionBusy(kind) {
            if (!playerAction || MOVES[playerAction.type].upper) {
                return false;
            }
            if (playerAction.type === "build") {
                playerAction = null; return false;
            }
            if (playerAction.done && kind && playerAction.kind !== kind) {
                playerAction = null; return false;
            }
            if (playerAction.done) {
                playerAction.again = true;
            }
            return true;
        }
        /* Holding E or F (the touch action button for E, gamepad B) repeats the work
           it started - sawing, chopping, hammering, gathering - once the running movement
           is free again, while the same kind of target stays in reach with
           the same tool. Release, tool switch, dialog and walking stop it;
           a denied repeat (exhausted, target gone) latches off until the
           next press, so stamina and target checks stay the actions' own.
           The bow keeps its hold-draw and never repeats. See hold-action.js. */
        const holdState = InselAdventure.HoldAction.create();
        function holdPress(source) {
            InselAdventure.HoldAction.press(holdState, source);
        }
        function holdRelease(source) {
            InselAdventure.HoldAction.release(holdState, source);
        }
        /** After a fresh press: remember repeatable work, latch the rest off. */
        function armHold() {
            InselAdventure.HoldAction.arm(holdState,
                playerAction && playerAction.kind, S.tools.equipped);
        }
        function stepHoldAction(wanting) {
            if (!holdState.latched) {
                return;
            }
            const blocked = S.mode !== "playing" || S.sleeping || !!game.climbing.climb || !!S.skid || S.resting ||
        document.body.classList.contains("dialogOpen") || game.menus.choiceMenuOpen() ||
        !!game.storage.openCabinet || findOpen() || wanting ||
        ranged.isAiming();
            if (blocked || S.tools.equipped !== holdState.tool) {
                InselAdventure.HoldAction.stop(holdState);
                return;
            }
            if (playerAction) {
                const move = MOVES[playerAction.type];
                /* The movement's own pace is the cooldown: chain at its free
                   point, exactly like tapping the button again would. */
                if (move.upper || playerAction.type === "build" ||
            !playerAction.done || playerAction.t < move.free) {
                    return;
                }
                playerAction = null;
                game.prompt.nearestInteract();
            }
            /* Work on open ground goes on whatever the world offers beside it. */
            const same = sameWork(holdState.kind), other = InselAdventure.HoldAction.groundWork(holdState.kind) ? S.toolAction : S.toolAction || S.nearAction;
            const nearKind = same ? same.kind : other && other.kind;
            if (!InselAdventure.HoldAction.canRepeat(holdState, {
                kind: nearKind, tool: S.tools.equipped,
                busy: false, blocked: false
            })) {
                InselAdventure.HoldAction.stop(holdState); return;
            }
            const kind = holdState.kind;
            repeatAct(kind, holdState.sources.mouse ? "mouse" : undefined);
            /* Denied (stamina, target spent) or turned into something else:
               stop instead of retrying every frame. */
            if (!playerAction || playerAction.kind !== kind) {
                InselAdventure.HoldAction.stop(holdState);
            }
        }
        /** Advances the movement; wanting: the player wants to walk. */
        function stepAction(dt, wanting) {
            const a = playerAction;
            if (!a) {
                return;
            }
            const move = MOVES[a.type];
            if (S.swimming || (!S.grounded && !move.upper)) {
                playerAction = null; return;
            }
            /* Movement input cancels: fresh input before the impact breaks off
               the approach or the swing, after it the movement's free point
               decides as before. Input already held when the action began
               (walking up to the tree, then E) does not cancel it - only
               letting go and pressing again does. */
            if (!move.upper) {
                if (wanting) {
                    if (a.wantHeld === null) {
                        a.wantHeld = true;
                    } else if ((!a.wantHeld && !a.done) || a.t >= move.free) {
                        playerAction = null; return;
                    }
                } else {
                    a.wantHeld = false;
                }
            }
            if (a.target) {
                const dx = a.target.x - S.px, dz = a.target.z - S.pz, d = Math.hypot(dx, dz) || 1, need = a.reach.distance;
                const gap = d - need, walking = a.walk > 0 && Math.abs(gap) > (a.reach.slack || 0.14);
                const face = Math.atan2(dx, dz) - (walking && gap > 0 ? 0 : a.reach.turn), diff = InselAdventure.MathUtils.turn(S.face, face);
                /* Turn the way looking around turns the figure: quick at first,
                   gently to a stop, never a snap. The feet step after it in
                   player-animation.js, so the turn rate stays human. */
                if (d > 0.05) {
                    const turnStep = diff * (1 - Math.exp(-dt * 6));
                    S.face += Math.max(-3.4 * dt, Math.min(3.4 * dt, turnStep));
                }
                if (walking) {
                    /* Step up to it (or back) with a pace that gathers and eases
                       out at the standing point, slower while still turning to it
                       or backing away, but not longer than it can take. The gait
                       follows the real pace, so the feet do not slide. */
                    let wanted = Math.max(0.5, Math.min(gap > 0 ? 2.3 : 1.1, Math.abs(gap) * 2.4));
                    if (Math.abs(diff) > 0.9) {
                        wanted = Math.min(wanted, 0.7);
                    }
                    a.pace += (wanted - a.pace) * Math.min(1, dt * 7);
                    const step = Math.min(Math.abs(gap), a.pace * dt) * (gap > 0 ? 1 : -1);
                    const at = game.movement.movePlayer(S.px + dx / d * step, S.pz + dz / d * step, dt), gone = Math.hypot(at.x - S.px, at.z - S.pz);
                    a.stuck = gone < Math.abs(step) * 0.35 ? a.stuck + dt : 0;
                    if (Math.abs(terrain.slopeAt(at.x, at.z)) < 1.6) {
                        S.px = at.x; S.pz = at.z;
                    } else {
                        a.stuck = 1;
                    }
                    S.speedNow = dt > 0 ? gone / dt : a.pace;
                    a.walk -= dt;
                    if (a.stuck > 0.15) {
                        a.walk = 0;
                    }
                    return;
                }
                a.walk = 0;
                a.pace = 0;
                a.turned += dt;
                /* The swing waits until the figure really faces its target. */
                if (Math.abs(diff) > 0.14 && a.turned < 0.9) {
                    return;
                }
                a.distance = d - (a.target.r || 0);
                /* Point the tool or hand meets the target. */
                const near = (a.target.r || 0) * 0.95, side = a.type === "chop" ? a.reach.turn : 0;
                a.hitX = a.target.x - Math.sin(face + side + side * 0.9) * near; a.hitZ = a.target.z - Math.cos(face + side + side * 0.9) * near;
            }
            a.t += dt;
            if (move.beats && a.target.beat && a.t >= move.beats[a.beats]) {
                a.beats++; a.target.beat();
            }
            if (!a.done && a.t >= move.impact) {
                a.done = true;
                if (a.type === "build") {
                    sfx.hammer();
                }
                if (a.onImpact) {
                    a.onImpact();
                }
            }
            if (playerAction !== a) {
                return;
            }
            if (a.type === "build" && a.t >= 0.6 && (crafting.activeBuild || parts.job)) {
                a.t -= 0.6; a.done = false;
            } else if (a.again && a.t >= move.free) {
                playerAction = null; game.prompt.nearestInteract(); if (sameWork(a.kind)) {
                    repeatAct(a.kind, a.source);
                }
            } else if (a.t >= move.duration) {
                playerAction = null;
            }
        }
        function toggleBuild(force) {
            S.buildOpen = force != null ? force : !S.buildOpen;
            if (S.buildOpen) {
                closeOtherDialogs("build");
                stopPlacing();
                if (buildMenu.buildTab === "tools" && InselAdventure.Tools.held(S, InselAdventure.ToolAbilities.Builds)) {
                    buildMenu.buildTab = "parts";
                }
            }
            $("buildPanel").classList.toggle("open", S.buildOpen);
            dialogsChanged();
            if (S.buildOpen) {
                buildMenu.refreshBuildPanel(true);
            }
            refreshRail();
        }

        return {
            MOVES, get playerAction() {
                return playerAction;
            }, set playerAction(value) {
                playerAction = value;
            }, beginAction, actionBusy, act, holdState,
            holdPress, holdRelease, armHold, stepHoldAction, stepAction, toggleBuild
        };
    }

    InselAdventure.WorkMoves = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.WorkMoves;
    }
})(typeof window !== "undefined" ? window : globalThis);
