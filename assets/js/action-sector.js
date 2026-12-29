/**
 * Insel Adventure - the action sector of the equipped tool.
 *
 * E acts only inside a 120-degree sector in front of the player; with
 * no valid target in it the tool swings into empty air. Whenever a
 * tool is in hand, a barely-there sector on the ground shows where it
 * can act: near-invisible fill and a narrow round-cornered outline.
 * The reach is the tool's own. The sector is greenish while a valid
 * target or context for the tool is inside it and reddish while there
 * is none - a fishing rod on a meadow, say. Empty hand, dialogs,
 * swimming and climbing hide it. So do the pure weapons, bow and
 * spear: they act along their flight path, not on the ground at
 * one's feet, and the white dots while aiming say where they land.
 *
 * Two control modes share the sector. Steering with the mouse shows
 * a small translucent dot in the middle of the picture and the aim
 * heading decides which target in the sector is meant. Steering with
 * keys, a gamepad or touch autofocuses the object nearest the
 * sector's centre line and marks it discreetly. The last input used
 * decides the mode; there is no focus ring any more.
 *
 * Pure rules only: no DOM, no Three.js. The game supplies the context
 * flags (tree, water, animal, ...) for what is actually around.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    if (typeof require === "function" && !InselAdventure.Tools) {
        require("./tool.js");
    }
    const Tools = InselAdventure.Tools;

    const ActionSector = {
    /* Switched off for now: true draws the sector on the ground again. Where
       E acts does not depend on it. */
        DRAWN: false,
        ANGLE: 120,                    // degrees, forward sector, not a circle
        HALF: 60 * Math.PI / 180,      // half of it, in radians
        FEET: 0.9,                     // this close counts, whichever way

        /** How far a tool acts, in metres. @param {string} tool */
        reach: function (tool) {
            const Kind = Tools.get(tool);
            return Kind ? Kind.reach : 0;
        },

        /** The contexts in which a tool can do its work, from its abilities. @param {string} tool @returns {string[]} */
        targets: function (tool) {
            const made = Tools.tool(tool);
            /** @type {string[]} */
            let all = [];
            if (made) {
                made.abilities.forEach(function (/** @type {any} */ skill) {
                    all = all.concat(skill.targets);
                });
            }
            return all;
        },

        /** Smallest signed difference between two headings, in radians. */
        angleDiff: function (a, b) {
            let d = (a - b) % (Math.PI * 2);
            if (d > Math.PI) {
                d -= Math.PI * 2;
            }
            if (d < -Math.PI) {
                d += Math.PI * 2;
            }
            return d;
        },

        /**
         * Is (tx, tz) inside the sector of a player at (px, pz) facing
         * `face` (heading where sin/cos give the forward vector)?
         */
        inSector: function (px, pz, face, tx, tz, reach) {
            const dx = tx - px, dz = tz - pz;
            const d = Math.hypot(dx, dz);
            if (d > reach) {
                return false;
            }
            if (d < 0.4) {
                return true;
            }    // right at the feet counts
            const heading = Math.atan2(dx, dz);
            return Math.abs(ActionSector.angleDiff(heading, face)) <= ActionSector.HALF;
        },

        /**
         * Is (tx, tz) in the forward sector around `heading`, ignoring
         * distance? The reach of the thing itself (a workplace, a bed)
         * is checked where it is found; the sector only says "in front".
         * Right at the feet counts whichever way it lies.
         */
        inForward: function (px, pz, heading, tx, tz) {
            const dx = tx - px, dz = tz - pz;
            if (Math.hypot(dx, dz) < ActionSector.FEET) {
                return true;
            }
            const toward = Math.atan2(dx, dz);
            return Math.abs(ActionSector.angleDiff(toward, heading)) <= ActionSector.HALF;
        },

        /**
         * Like inForward, but for a thing with a body of `radius`: a big
         * boulder beside the player is a valid target as long as part of
         * it reaches into the sector, even when its centre already lies
         * past the side line. `reach` measures to the near edge.
         */
        inSectorRadius: function (px, pz, heading, tx, tz, reach, radius) {
            const dx = tx - px, dz = tz - pz;
            const d = Math.hypot(dx, dz), r = radius || 0;
            if (d - r > reach) {
                return false;
            }
            if (d < ActionSector.FEET + r) {
                return true;
            }
            const toward = Math.atan2(dx, dz);
            const spread = Math.asin(Math.min(1, r / d));
            return Math.abs(ActionSector.angleDiff(toward, heading)) <=
        ActionSector.HALF + spread;
        },

        /**
         * How well a target fits the sector around `heading`: distance
         * plus a penalty for standing away from the centre line, so the
         * autofocus (and the mouse aim) picks what is meant, not merely
         * what is nearest. Infinity outside the sector. A body radius
         * counts towards the player, as in inSectorRadius.
         */
        score: function (px, pz, heading, tx, tz, radius) {
            const dx = tx - px, dz = tz - pz;
            const d = Math.hypot(dx, dz), r = radius || 0;
            if (!ActionSector.inSectorRadius(px, pz, heading, tx, tz, 1e9, r)) {
                return Infinity;
            }
            const off = d < ActionSector.FEET + r ? 0
                : Math.abs(ActionSector.angleDiff(Math.atan2(dx, dz), heading));
            return Math.max(0, d - r) + off * 2.2;
        },

        /** The best of `candidates` ({x, z, r}) for the sector, or null. */
        pick: function (candidates, px, pz, heading) {
            let best = null, bestScore = Infinity;
            (candidates || []).forEach(function (c) {
                if (!c) {
                    return;
                }
                const s = ActionSector.score(px, pz, heading, c.x, c.z, c.r || 0);
                if (s < bestScore) {
                    bestScore = s; best = c;
                }
            });
            return best;
        },

        /**
         * Which heading the sector follows: the mouse aim while steering
         * with the mouse, the figure's own facing otherwise.
         */
        heading: function (mode, face, aim) {
            return mode === "mouse" ? aim : face;
        },

        /**
         * The control mode an input kind switches to, or null when it
         * leaves the mode alone. Mouse looking and zooming steer with
         * the mouse (centre dot); moving by keys, gamepad or touch
         * autofocuses. Action keys such as E are not listed on purpose:
         * pressing E must not switch away from the aim just taken.
         */
        inputMode: function (kind) {
            if (kind === "mouseLook" || kind === "mouseWheel") {
                return "mouse";
            }
            if (kind === "keyboardMove" || kind === "gamepad" || kind === "touch") {
                return "auto";
            }
            return null;
        },

        /**
         * The context that makes the tool applicable, or null. `context`
         * maps context names to truthy values for what is in the sector.
         */
        applicable: function (tool, context) {
            const targets = ActionSector.targets(tool);
            if (!context) {
                return null;
            }
            for (let i = 0; i < targets.length; i++) {
                if (context[targets[i]]) {
                    return targets[i];
                }
            }
            return null;
        },

        /**
         * Whether the sector is shown at all. state: { tool, owned, mode,
         * swimming, diving, climbing, resting, sleeping, dialogOpen }.
         */
        shown: function (state) {
            if (!state || !state.tool || state.tool === "hand" || !state.owned) {
                return false;
            }
            if (Tools.skill(state.tool, InselAdventure.ToolAbilities.Weapon)) {
                return false;
            }
            if (!ActionSector.reach(state.tool)) {
                return false;
            }
            if (state.mode !== "playing") {
                return false;
            }
            return !(state.swimming || state.diving || state.climbing ||
        state.resting || state.sleeping || state.dialogOpen);
        }
    };

    InselAdventure.ActionSector = ActionSector;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = ActionSector;
    }
})(typeof window !== "undefined" ? window : globalThis);
