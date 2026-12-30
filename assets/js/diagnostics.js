/**
 * Insel Adventure - what the console says about the island: counts for tests and for looking into a fault.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    const { Wilds } = InselAdventure, { Shatters } = InselAdventure.WildAbilities;

    function collect({
        config, terrain, planting, forest, fading, stones, resources, seaLife, forage,
        distantIslands, atmosphere, saveKey, fps
    }) {
        const estimatedForestTrees = Math.round(terrain.estimateForestTrees(36) * config.forestGrowthShare);
        return {
            islandSize: config.islandSize,
            coastRadius: Math.round(config.coastRadius),
            crossingMinutes: Math.round(config.crossingSeconds / 60 * 10) / 10,
            registeredTrees: planting.treeRegistry.length,
            estimatedStreamedForestTrees: estimatedForestTrees,
            targetForestDensity: config.targetForestDensity,
            forestDensityMultiplier: config.forestDensityMultiplier,
            visibleStreamedTrees: function () {
                return forest.forestStreamer.visibleTrees;
            },
            fadedTrees: function () {
                return fading.fadedTrees.size;
            },
            boulders: stones.boulders.length,
            stoneNodes: resources.nodes.filter(function (n) {
                return Wilds.ability(n.type, Shatters);
            }).length,
            seaLife: function () {
                return seaLife.counts();
            },
            forage: function () {
                return forage.counts();
            },
            /* Tree census: detailed trees island-wide, streamed trees in the
               generated chunks - counts, tallest per species, ancient giants. */
            trees: function () {
                const byType = {};
                let ancient = 0, detailed = 0;
                planting.treeRegistry.forEach(function (t) {
                    if (t.removed) {
                        return;
                    }
                    detailed++;
                    const row = byType[t.kind] || (byType[t.kind] = { count: 0, maxHeight: 0 });
                    row.count++;
                    if (t.height > row.maxHeight) {
                        row.maxHeight = Math.round(t.height * 10) / 10;
                    }
                    if ((t.ageFactor || 0) > 2.3) {
                        ancient++;
                    }
                });
                const streamed = { count: 0, maxLeafy: 0, maxPine: 0, ancient: 0 };
                Object.keys(forest.forestStreamer.chunks).forEach(function (key) {
                    forest.forestStreamer.chunks[key].entries.forEach(function (e) {
                        streamed.count++;
                        if (e.pine) {
                            streamed.maxPine = Math.max(streamed.maxPine, e.height);
                        } else {
                            streamed.maxLeafy = Math.max(streamed.maxLeafy, e.height);
                        }
                        if (e.ageClass === "ancient") {
                            streamed.ancient++;
                        }
                    });
                });
                streamed.maxLeafy = Math.round(streamed.maxLeafy * 10) / 10;
                streamed.maxPine = Math.round(streamed.maxPine * 10) / 10;
                return { detailed: detailed, byType: byType, ancientDetailed: ancient,
                    streamedVisible: streamed };
            },
            distantIslands: distantIslands.userData.islandCount,
            distantIslandTriangles: distantIslands.userData.triangles,
            fps: fps,
            graphicsQuality: function () {
                return atmosphere.quality;
            },
            saveKey: saveKey
        };
    }

    InselAdventure.Diagnostics = { collect: collect };
})(typeof window !== "undefined" ? window : globalThis);
