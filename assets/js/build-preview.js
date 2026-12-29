/**
 * Insel Adventure - the chosen building as a ghost where it would stand.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(game) {
        const {
            S, groundH, building, placing, crafting
        } = game;

        /** The chosen building, to see through, where it would stand; red where it cannot. */
        let preview = null;
        function showBuildSpot(dt) {
            if (!building.siting || S.mode !== "playing" || S.swimming || document.body.classList.contains("dialogOpen")) {
                if (preview) {
                    preview.ghost.dispose();
                }
                preview = null;
                return;
            }
            const key = building.siting, spot = placing.buildSpot(key), rot = spot.y != null ? spot.rot : Math.atan2(S.px - spot.x, S.pz - spot.z);
            const moved = preview ? Math.hypot(spot.x - preview.x, spot.z - preview.z) + Math.abs(InselAdventure.MathUtils.turn(preview.rot, rot)) : 0;
            if (preview) {
                preview.rest = moved > 0.01 && Math.hypot(spot.x - preview.lastX, spot.z - preview.lastZ) < 0.005 ? preview.rest + dt : 0;
            }
            /* It is made for the ground below it, so once the player stands still it is made anew. */
            if (!preview || preview.key !== key || preview.floor !== spot.y || preview.rest > 0.12) {
                if (preview) {
                    preview.ghost.dispose();
                }
                const ghost = crafting.buildingGhost(key, spot.x, spot.z, rot, spot.y);
                preview = { key: key, ghost: ghost, x: spot.x, z: spot.z, rot: rot, floor: spot.y, rest: 0,
                    lift: spot.y != null ? 0 : ghost.group.position.y - groundH(spot.x, spot.z) };
            }
            preview.lastX = spot.x; preview.lastZ = spot.z;
            const group = preview.ghost.group;
            group.position.set(spot.x, spot.y != null ? group.position.y : groundH(spot.x, spot.z) + preview.lift, spot.z);
            if (key !== "fire") {
                group.rotation.y = rot;
            }
            preview.ghost.show(0.5, !placing.spotValid(spot, key));
        }
        return {
            showBuildSpot
        };
    }

    InselAdventure.BuildPreview = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
