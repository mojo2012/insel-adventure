/**
 * Insel Adventure - what lies about to be gathered, and where it is strewn.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(game) {
        var {
            mulberry, config, terrain, D, H, LAKES, VOLCANO, SPAWN, LANDMARKS, coastRadius, islandPoint, moisture, riverInfo, coastDist, inLake, groundH,
            groundSlope, groundBaseY, siteTaken, qEuler, addInstance, writeEntry, countOf, LEAF_COLS, ROCK_COLS, pick, treeRegistry, pruneInlandPalms, thinTrees,
            fruitTrees, boulders, stoneFields, stoneStats, stoneRng, stoneFieldPoint, withStoneRng, trailDist, landmarkDist, partOf
        } = game;

        /* ================= Resource nodes =================
           Spread over the whole island so food, wood and stone can be found inland too. */
        var PILES = InselAdventure.GameData.finds.piles, ITEMS = InselAdventure.Catalogs.items;
        var Wilds = InselAdventure.Wilds, { Strewn, Pile, OnBeach, treeCan } = InselAdventure.WildAbilities;
        var nodes = [], nodeCells = {};
        /* What a pile needs to lay itself out; entries go to the node that is being made. */
        var /** @type {any[]} */ laid = [];
        var laying = {
            random: function () {
                return game.rng();
            }, height: groundH, base: groundBaseY,
            leaf: function () {
                return pick(LEAF_COLS);
            }, rock: function () {
                return pick(ROCK_COLS);
            },
            add: function (model, at, turned, size, colour, gone) {
                var ref = { stays: gone === false, entry: null };
                laid.push(ref);
                return addInstance(partOf(model), at[0], at[1], at[2], qEuler(turned[0], turned[1], turned[2]), size[0], size[1], size[2], colour, ref);
            }
        };
        /** A pile of this kind (wilds/piles.js); grass keeps off it, see nodeCovers. */
        function addNode(type, x, z) {
            if (terrain.waterDepthAt(x, z) > 0.2 || siteTaken(x, z)) {
                return;
            }
            var pile = Wilds.ability(type, Pile);
            laid = [];
            pile.lay(laying, x, z, Wilds.get(type).models);
            var cell = Math.floor(x / 4) + "," + Math.floor(z / 4);
            (nodeCells[cell] = nodeCells[cell] || []).push(x, z);
            nodes.push({ type: type, x: x, z: z, refs: laid, hand: pile.settings.hand, marker: pile.settings.marker, available: true, timer: 0 });
        }
        /** Is this spot covered by a pile of things to gather? */
        function nodeCovers(x, z) {
            for (var gx = Math.floor((x - 0.8) / 4); gx <= Math.floor((x + 0.8) / 4); gx++) {
                for (var gz = Math.floor((z - 0.8) / 4); gz <= Math.floor((z + 0.8) / 4); gz++) {
                    var cell = nodeCells[gx + "," + gz];
                    for (var i = 0; cell && i < cell.length; i += 2) {
                        if (Math.hypot(cell[i] - x, cell[i + 1] - z) < 0.75) {
                            return true;
                        }
                    }
                }
            }
            return false;
        }
        function setNodeScale(node, factor) {
            node.refs.forEach(function (ref) {
                if (ref.entry && ref.entry.mesh) {
                    writeEntry(ref.entry, factor);
                }
            });
        }
        /** Gathered: only what stays there is still seen, for so many seconds. */
        function emptyNode(node, seconds) {
            node.available = false;
            node.timer = seconds;
            node.refs.forEach(function (ref) {
                if (!ref.stays && ref.entry && ref.entry.mesh) {
                    writeEntry(ref.entry, 0.0001);
                }
            });
        }
        /* Thin crowded trees before placing gatherables, so coconuts and
           wood can anchor to trees that really stand. Node indices and the
           addNode order below are unchanged, so old saves keep their
           depleted nodes - only the positions move to where they belong:
           coconuts directly under palm crowns, loose wood beside trees on
           the forest floor instead of in the middle of meadows. */
        pruneInlandPalms();
        thinTrees();
        var placementRng = mulberry(20261224);
        var palmTrees = treeRegistry.filter(function (t) {
            return treeCan(t, OnBeach) && !t.removed;
        });
        var looseWoodTrees = treeRegistry.filter(function (t) {
            return !treeCan(t, OnBeach) && !t.removed;
        });
        function nearestTreeOf(list, x, z) {
            var best = null, bestD = Infinity;
            list.forEach(function (t) {
                var d = Math.hypot(t.x - x, t.z - z);
                if (d < bestD) {
                    bestD = d; best = t;
                }
            });
            return best;
        }
        function nodeSpotOk(x, z) {
            var h = groundH(x, z);
            if (h < 0.45 || inLake(x, z) || groundSlope(x, z) > 0.85) {
                return false;
            }
            var ri = riverInfo(x, z);
            return !(ri && !ri.dry && ri.dist < 8);
        }
        function openSpot(volcano, fits) {
            var at = islandPoint(0, 0.99), x = at.x, z = at.z;
            var h = groundH(x, z);
            if (inLake(x, z)) {
                return null;
            }
            var river = riverInfo(x, z);
            if (river && river.dist < 15) {
                return null;
            }
            if (volcano && Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < D(volcano)) {
                return null;
            }
            if (groundSlope(x, z) > 0.95) {
                return null;
            }
            return fits({ height: h, coast: at.d, get moisture() {
                return moisture(x, z);
            } }) ? { x: x, z: z } : null;
        }
        /* What a kind has to know to find its places (Strewn). */
        var strewing = "", island = {
            random: placementRng, chance: function () {
                return game.rng();
            }, palms: palmTrees, trees: looseWoodTrees, nearest: nearestTreeOf,
            free: nodeSpotOk, forest: function (x, z) {
                return terrain.forestMaskAt(x, z);
            }, open: openSpot, scaled: H, put: function (at) {
                addNode(strewing, at.x, at.z);
            }
        };
        /** One pile at a place, or where its kind lies near there: coconuts and wood under the nearest tree. */
        function addPile(type, x, z) {
            var spot = Wilds.ability(type, Strewn).near(island, x, z);
            addNode(type, spot.x, spot.z);
        }
        /* Starting area on the south beach: something to gather right away.
           Coconuts under the starting palms, wood beside the nearest trees. */
        PILES.start.forEach(function (o) {
            addPile(o[0], SPAWN.x + o[1], SPAWN.z + o[2]);
        });
        /* Then spread over the whole huge island, one kind after the other. */
        Wilds.able(Strewn).forEach(function (one) {
            strewing = one.kind;
            one.ability.strew(island, config.areaCount(one.ability.settings.number));
        });
        /* Extra supplies at landmarks and lake shores. */
        LANDMARKS.forEach(function (lm) {
            PILES.sights.forEach(function (o) {
                addPile(o[0], lm.x + D(o[1]), lm.z + D(o[2]));
            });
        });
        /* No coconut at the lake: palms (and their fallen nuts) only grow
           at the sea coast, so the lake shore gets loose wood instead. */
        PILES.lakes.forEach(function (o) {
            var lake = LAKES[o[0]];
            addPile(o[1], lake.x + lake.r * o[2], lake.z + lake.r * o[3]);
        });
        /* Every fruit tree is a node: picking removes only the fruit. An apple
           tree is shaken instead, and which apples still hang on it lives in
           the AppleCrop state, not in the node timer. */
        fruitTrees.forEach(function (t) {
            nodes.push({
                type: t.tree.fruit, x: t.x, z: t.z, tree: t.tree,
                refs: t.entries.map(function (e) {
                    return { stays: false, entry: e };
                }),
                hand: 1.75, marker: 0.72, available: true, timer: 0
            });
        });

        /* Extra gatherable stone, appended after every original node so old
           save indices stay valid: dense piles inside the stone fields plus
           a geologically weighted scatter over the whole island (cliff feet,
           mountain slopes, river banks, rocky coast, dry ground - hardly
           any in moist flat meadows, none on trails or at the spawn). */
        withStoneRng(function () {
            var rand = stoneRng, rule = PILES.moreStone, chance = rule.chance;
            var placedHere = [];
            /* Spatial grids keep the spacing checks fast on huge islands. */
            var placedGrid = {}, boulderGrid = {};
            boulders.forEach(function (b) {
                var key = Math.floor(b.x / 24) + "," + Math.floor(b.z / 24);
                if (!boulderGrid[key]) {
                    boulderGrid[key] = [];
                }
                boulderGrid[key].push(b);
            });
            function stoneNodeSpot(x, z) {
                var h = groundH(x, z);
                if (h < 0.6 || inLake(x, z) || groundSlope(x, z) > 0.92) {
                    return false;
                }
                if (coastDist(x, z) > 0.99) {
                    return false;
                }
                if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < rule.start) {
                    return false;
                }
                if (trailDist(x, z) < rule.trail) {
                    return false;
                }
                if (landmarkDist(x, z) < rule.sights) {
                    return false;
                }
                var ri = riverInfo(x, z);
                if (ri && !ri.dry && ri.dist < rule.river) {
                    return false;
                }
                var cx = Math.floor(x / 24), cz = Math.floor(z / 24);
                for (var gx = cx - 1; gx <= cx + 1; gx++) {
                    for (var gz = cz - 1; gz <= cz + 1; gz++) {
                        var cell = placedGrid[gx + "," + gz];
                        if (cell) {
                            for (var i = 0; i < cell.length; i++) {
                                if (Math.hypot(x - cell[i].x, z - cell[i].z) < rule.apart) {
                                    return false;
                                }
                            }
                        }
                        var bcell = boulderGrid[gx + "," + gz];
                        if (bcell) {
                            for (var b = 0; b < bcell.length; b++) {
                                if (Math.hypot(x - bcell[b].x, z - bcell[b].z) <
                    bcell[b].s + 2.0) {
                                    return false;
                                }
                            }
                        }
                    }
                }
                return true;
            }
            function addStoneNode(x, z, inField) {
                addNode(rule.what, x, z);
                var placed = { x: x, z: z };
                placedHere.push(placed);
                var key = Math.floor(x / 24) + "," + Math.floor(z / 24);
                if (!placedGrid[key]) {
                    placedGrid[key] = [];
                }
                placedGrid[key].push(placed);
                if (inField) {
                    stoneStats.fieldNodes++;
                } else {
                    stoneStats.scatterNodes++;
                }
            }
            stoneFields.forEach(function (field) {
                var want = countOf(rule.field);
                for (var i = 0; i < want * 14 && want > 0; i++) {
                    var p = stoneFieldPoint(field);
                    if (stoneNodeSpot(p.x, p.z)) {
                        addStoneNode(p.x, p.z, true); want--;
                    }
                }
            });
            /* A few extra piles on the way inland from the starting beach. */
            rule.onTheWay.forEach(function (o) {
                var x = SPAWN.x + o[0], z = SPAWN.z + o[1];
                if (stoneNodeSpot(x, z)) {
                    addStoneNode(x, z, false);
                }
            });
            var scatterTarget = config.areaCount(rule.number);
            var placed = 0;
            for (var j = 0; j < scatterTarget * 32 && placed < scatterTarget; j++) {
                var a2 = rand() * Math.PI * 2;
                var d2 = Math.sqrt(rand()) * 0.99;
                var x2 = Math.cos(a2) * coastRadius(a2) * d2;
                var z2 = Math.sin(a2) * coastRadius(a2) * d2;
                var h2 = groundH(x2, z2), slope2 = groundSlope(x2, z2);
                var ri2 = riverInfo(x2, z2);
                var accept = chance.always + slope2 * chance.steep + (h2 > H(45) ? chance.mountain : 0) +
          (d2 > 0.92 && slope2 > 0.15 ? chance.coast : 0) +
          (ri2 && ri2.dist >= 14 && ri2.dist < 105 ? chance.river : 0) +
          (moisture(x2, z2) < -0.2 ? chance.dry : 0);
                if (moisture(x2, z2) > 0.22 && slope2 < 0.16 && h2 < H(38)) {
                    accept += chance.meadow;   // flower meadows stay meadows
                }
                if (rand() > Math.max(0.02, Math.min(0.96, accept))) {
                    continue;
                }
                if (stoneNodeSpot(x2, z2)) {
                    addStoneNode(x2, z2, false); placed++;
                }
            }
        });

        return {
            ITEMS, nodes, nodeCells, addNode, nodeCovers, setNodeScale, emptyNode, palmTrees, looseWoodTrees, nearestTreeOf
        };
    }

    InselAdventure.ResourceNodes = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.ResourceNodes;
    }
})(typeof window !== "undefined" ? window : globalThis);
