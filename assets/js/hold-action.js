/**
 * Insel Adventure - holding the action button repeats the work.
 *
 * Pressing E or F (the touch action or collect button, gamepad A or LT)
 * once does the work once, as before. Keeping it held repeats the same kind of work -
 * sawing a trunk piece by piece, chopping, hammering, gathering -
 * as soon as the running movement is free again, for as long as a
 * valid target of the same kind is in reach and the same tool is in
 * hand. The actions themselves keep checking stamina and target, so
 * a denied repeat (exhausted, target gone, kind changed) latches the
 * hold off until the button is released and pressed again; nothing
 * spams toasts or swings at empty air. Releasing, switching the tool
 * or opening a dialog stops the repeat. One-shot actions - dialogs,
 * sleeping, doors, placing, equipping, casting, throwing, and the
 * bow, whose hold already draws - never repeat.
 *
 * Pure rules only: no DOM, no Three.js. The game supplies the input
 * sources ("key", "mouse", "touch", "pad") and the current context.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /* Work that may repeat while held, by nearAction kind. Ground work
       without a nearAction (dig, trench, trowelDig, cutGrass) carries
       its kind on the running action instead. */
    const REPEATABLE = {
        collect: true, shakeApples: true, fallenApple: true,
        foragePickup: true, seaPickup: true, find: true,
        retrieveArrow: true, chop: true, cutUp: true, smash: true,
        smashStonePile: true, mine: true, prune: true, cutBark: true,
        cutReed: true, cutGrass: true, till: true, sow: true,
        reap: true, harvest: true, dig: true, trench: true,
        trowelDig: true, butcher: true, netAnimal: true
    };
    /* Kinds that also work with no nearAction at all (open ground). */
    const GROUND = { dig: true, trench: true, trowelDig: true, cutGrass: true };

    const HoldAction = {
        REPEATABLE: REPEATABLE,

        repeatable: function (kind) {
            return !!REPEATABLE[kind];
        },
        groundWork: function (kind) {
            return !!GROUND[kind];
        },

        create: function () {
            return { sources: {}, kind: null, tool: null, latched: false };
        },

        held: function (state) {
            if (!state) {
                return false;
            }
            for (const source in state.sources) {
                if (state.sources[source]) {
                    return true;
                }
            }
            return false;
        },

        press: function (state, source) {
            if (state) {
                state.sources[source] = true;
            }
        },

        /* Releasing the last source forgets the work entirely. */
        release: function (state, source) {
            if (!state) {
                return;
            }
            state.sources[source] = false;
            if (!HoldAction.held(state)) {
                state.kind = null; state.tool = null; state.latched = false;
            }
        },

        releaseAll: function (state) {
            if (!state) {
                return;
            }
            state.sources = {}; state.kind = null;
            state.tool = null; state.latched = false;
        },

        /**
         * The first press started this work; remember it for repeating.
         * Anything else (denied, dialog, one-shot, bow) latches off, so
         * merely keeping the button down never starts work later.
         */
        arm: function (state, kind, tool) {
            if (!state) {
                return false;
            }
            if (HoldAction.held(state) && HoldAction.repeatable(kind)) {
                state.kind = kind; state.tool = tool; state.latched = true;
                return true;
            }
            state.kind = null; state.tool = null; state.latched = false;
            return false;
        },

        /* Tool switch, dialog, walking off: stop until the next press. */
        stop: function (state) {
            if (!state) {
                return;
            }
            state.kind = null; state.tool = null; state.latched = false;
        },

        /**
         * May the held button repeat now? context: { kind (current
         * nearAction kind or null), tool, busy (a movement still runs),
         * blocked (dialog, menu, sleeping, climbing, resting, walking) }.
         * A kind that no longer matches - target gone or something else
         * in reach - is not a repeat; the caller latches off then.
         */
        canRepeat: function (state, context) {
            if (!state || !state.latched || !HoldAction.held(state)) {
                return false;
            }
            if (!context || context.busy || context.blocked) {
                return false;
            }
            if (context.tool !== state.tool) {
                return false;
            }
            if (context.kind === state.kind) {
                return true;
            }
            return !context.kind && HoldAction.groundWork(state.kind);
        }
    };

    InselAdventure.HoldAction = HoldAction;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = HoldAction;
    }
})(typeof window !== "undefined" ? window : globalThis);
