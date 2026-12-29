/**
 * Insel Adventure - from one place to another at once, for testing.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(game) {
        const {
            S, terrain, hunting, angling, work, home, minimap, forest, felling, instancing, meadow, hud, saving, freeBody, syncSwimTool
        } = game;

        /**
         * F12, for testing: straight to the red cross on the map, feet on the
         * ground there - or swimming at the surface where the cross lies in
         * deep water. Whatever was going on at the old place ends: no climb,
         * rest, work, cast or drawn bow travels along. The map closes so the
         * new place is in view, the surroundings are built around it at once,
         * and the position is saved like any other. In multiplayer the usual
         * state broadcast carries the new place to the others (their figures
         * jump, they do not glide: see the interpolator), and a guest's own
         * save stays untouched, as everywhere. Without a cross, nothing
         * happens and nothing is said.
         */
        function teleportToWaypoint() {
            if (!S.waypoint) {
                return false;
            }
            return teleportTo(S.waypoint, phrase("game.redCross"));
        }
        /** The same to any place { x, z }; where: how the message begins. */
        function teleportTo(place, where) {
            if (S.mode !== "playing" || S.sleeping) {
                return false;
            }
            const wp = InselAdventure.MapRules.normalizeWaypoint(place, minimap.MAP_RANGE);
            if (!wp) {
                return false;
            }
            if (hunting) {
                hunting.cancelAim(true);
            }
            angling.endFishing();
            work.playerAction = null;
            InselAdventure.HoldAction.stop(work.holdState);
            freeBody();
            S.px = wp.x; S.pz = wp.z;
            /* Ground level at the cross: terrain, pit and hut floor count, a
               roof or deck above it does not. */
            const ground = home.standingHeight(wp.x, wp.z);
            const landing = InselAdventure.MapRules.teleportLanding(ground,
                terrain.waterLevelAt(wp.x, wp.z), terrain.waterDepthAt(wp.x, wp.z),
                game.drinking.SWIM_ENTER_DEPTH);
            S.py = landing.y;
            S.vy = 0; S.grounded = true; S.onStone = false;
            S.pulled = false; S.hopsOff = false; S.speedNow = 0;
            S.diving = false; S.breath = 100;
            /* Fresh eyes on the water: the swim threshold counts from standing,
               not from wherever the player was before. */
            S.swimming = false;
            game.drinking.updateSwimState(landing.depth);
            syncSwimTool();
            minimap.toggleMap(false);
            forest.forestStreamer.update(S.px, S.pz, true);
            felling.deadwood.update(S.px, S.pz, true);
            instancing.updateChunkVisibility(S.px, S.pz);
            meadow.refreshLocalGround(S.px, S.pz);
            minimap.drawMinimap();
            minimap.updateWaypointHud();
            hud.refreshHUD();
            saving.saveGame("action");
            hud.toast(landing.swimming
                ? phrase("game.whereHaveBeenTeleported", { where })
                : phrase("game.whereHaveBeenTeleported2", { where }));
            return true;
        }
        return {
            teleportToWaypoint, teleportTo
        };
    }

    InselAdventure.Teleport = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
