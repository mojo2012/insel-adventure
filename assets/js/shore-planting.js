/**
 * Insel Adventure - soft ground, and no bush, fern or reed in deep water.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(game) {
        const {
            terrain, waterDepthAt, instanceBatcher, collisionGrid, treeRegistry, reedBeds, rockNear, bridgeNear
        } = game;

        /* Mud, morass, bog and gravel (soft-ground.js). */
        const softGround = InselAdventure.SoftGround.onIsland(terrain, function (x, z) {
            return !bridgeNear(x, z, 3) && !rockNear(x, z, 1);
        });

        /* No bush and no fern that belongs on land may stand in the pools of the rivers; where the list wants a tree there is one. */
        (function clearDrowned() {
            function drowned(x, z) {
                return waterDepthAt(x, z) > 0.15;
            }
            const owned = new Set();
            treeRegistry.forEach(function (tree) {
                tree.entries.forEach(function (e) {
                    owned.add(e);
                });
            });
            const /** @type {Record<string, number>} */ reeds = {};   // parts of what stands in clumps
            reedBeds.clumps.forEach(function (clump) {
                clump.entries.forEach(function (/** @type {any} */ e) {
                    reeds[e.part] = 1;
                });
                if (waterDepthAt(clump.x, clump.z) > 1.15) {
                    clump.gone = true; instanceBatcher.drop(clump.entries);
                }
            });
            instanceBatcher.drop(instanceBatcher.pending(Object.assign({ shrub: 1, frond: 1, berry: 1 }, reeds)).filter(function (e) {
                if (owned.has(e)) {
                    return false;
                }
                return reeds[e.part] ? waterDepthAt(e.x, e.z) > 1.15 : drowned(e.x, e.z);
            }));
            collisionGrid.colliders.filter(function (c) {
                return c.entry && c.entry.dropped;
            }).forEach(function (c) {
                collisionGrid.remove(c);
            });
        })();

        return {
            softGround
        };
    }

    InselAdventure.ShorePlanting = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.ShorePlanting;
    }
})(typeof window !== "undefined" ? window : globalThis);
