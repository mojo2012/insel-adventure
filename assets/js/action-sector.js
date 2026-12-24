/**
 * Insel Adventure - the action sector of the equipped tool.
 *
 * Whenever a tool is in hand, a 120-degree sector on the ground shows
 * where it can act: light fill, dashed side lines and a dashed outer
 * reach arc (Mockup B). The reach is the tool's own. The sector is
 * greenish while a valid target or context for the tool is inside it
 * and reddish while there is none - a fishing rod on a meadow, say.
 * Empty hand, dialogs, swimming and climbing hide it.
 *
 * Pure rules only: no DOM, no Three.js. The game supplies the context
 * flags (tree, water, animal, ...) for what is actually around.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  var ActionSector = {
    ANGLE: 120,                    // degrees, forward sector, not a circle
    HALF: 60 * Math.PI / 180,      // half of it, in radians

    /* How far each tool acts, in metres. */
    REACH: {
      axe: 3.4, bandsaw: 3.4, saw: 2.6,
      shovel: 2.2, trowel: 1.8, hoe: 2.2,
      hammer: 3.2, knife: 2.4, sickle: 2.6,
      machete: 2.8, scythe: 3.0,
      rod: 16, bow: 20, spear: 9
    },

    /* Contexts in which each tool can do its work. */
    TARGETS: {
      axe: ["tree", "trunk"],
      bandsaw: ["tree", "giantTree", "trunk"],
      saw: ["trunk"],
      shovel: ["ground"],
      trowel: ["ground"],
      hoe: ["fieldGround", "sowField"],
      hammer: ["boulder", "building"],
      knife: ["reed", "birch", "carcass", "grass"],
      sickle: ["reed", "grass", "grain"],
      machete: ["grass", "tree"],
      scythe: ["grass", "grain"],
      rod: ["water"],
      bow: ["animal"],
      spear: ["animal"]
    },

    reach: function (tool) {
      return ActionSector.REACH[tool] || 0;
    },

    /** Smallest signed difference between two headings, in radians. */
    angleDiff: function (a, b) {
      var d = (a - b) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      return d;
    },

    /**
     * Is (tx, tz) inside the sector of a player at (px, pz) facing
     * `face` (heading where sin/cos give the forward vector)?
     */
    inSector: function (px, pz, face, tx, tz, reach) {
      var dx = tx - px, dz = tz - pz;
      var d = Math.hypot(dx, dz);
      if (d > reach) return false;
      if (d < 0.4) return true;    // right at the feet counts
      var heading = Math.atan2(dx, dz);
      return Math.abs(ActionSector.angleDiff(heading, face)) <= ActionSector.HALF;
    },

    /**
     * The context that makes the tool applicable, or null. `context`
     * maps context names to truthy values for what is in the sector.
     */
    applicable: function (tool, context) {
      var targets = ActionSector.TARGETS[tool];
      if (!targets || !context) return null;
      for (var i = 0; i < targets.length; i++) {
        if (context[targets[i]]) return targets[i];
      }
      return null;
    },

    /**
     * Whether the sector is shown at all. state: { tool, owned, mode,
     * swimming, diving, climbing, resting, sleeping, dialogOpen }.
     */
    shown: function (state) {
      if (!state || !state.tool || state.tool === "hand" || !state.owned) return false;
      if (!ActionSector.REACH[state.tool]) return false;
      if (state.mode !== "playing") return false;
      return !(state.swimming || state.diving || state.climbing ||
        state.resting || state.sleeping || state.dialogOpen);
    }
  };

  InselAdventure.ActionSector = ActionSector;
  if (typeof module !== "undefined" && module.exports) module.exports = ActionSector;
})(typeof window !== "undefined" ? window : globalThis);
