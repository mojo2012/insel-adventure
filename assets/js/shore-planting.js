/**
 * Insel Adventure - reeds, stones and plants on banks, slopes and in the mire.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(game) {
        const {
            clamp, smooth, mulberry, terrain, H, LAKES, VOLCANO, SPAWN, TERRAIN_SIZE, TERRAIN_SEG, TERRAIN_STEP, terrainHeights, coastRadius, vnoise,
            moisture, riverInfo, waterDepthAt, inLake, groundH, groundSlope, groundBaseY, siteTaken, qEuler, instanceBatcher, addInstance, collisionGrid,
            within, countOf, WET_STONE_COLS, ROCK_COLS, BASALT_COLS, pick, treeRegistry, treeGrid, addPine, reedAt, reedBeds, addReedCluster, addRock, boulders,
            addBoulder, trailDist, landmarkDist, nodes, addNode, nodeCovers, rockNear, bridgeNear
        } = game;

        /* Dense reeds in the shallows of calm rivers and on the shores of the lakes.
           They come last because saved games know a clump by its number. */
        (function plantReedBelts() {
            const rrng = mulberry(77002);
            function plant(x, z, level) {
                const y = groundH(x, z);
                if (y > level + 0.5 || y < level - 0.95 || y < 0.5) {
                    return;
                }
                if (siteTaken(x, z, 1) || bridgeNear(x, z, 3.5) || trailDist(x, z) < 4 || nodeCovers(x, z) || rockNear(x, z, 0)) {
                    return;
                }
                const reed = reedAt(x, z), wide = 1.7 + rrng() * 1.0;
                reedBeds.add(x, z, reed.kind, [addInstance(reed.part, x, y - 0.1, z,
                    qEuler((rrng() - 0.5) * 0.18, rrng() * 6, (rrng() - 0.5) * 0.18),
                    wide, 1.15 + rrng() * 0.85, wide, reed.colours[Math.floor(rrng() * reed.colours.length)])]);
            }
            /** Belts have gaps to drink, fish and swim. */
            function dense(x, z) {
                return smooth(-0.12, 0.25, vnoise(x * 0.03 + 71, z * 0.03 + 13));
            }
            terrain.riverSurface.rivers.forEach(function (river) {
                river.stations.forEach(function (p, i, list) {
                    const next = list[Math.min(i + 1, list.length - 1)];
                    if (p.level < 0.4 || p.level - next.level > 0.12) {
                        return;
                    }
                    ["left", "right"].forEach(function (name) {
                        const side = name === "left" ? -1 : 1;
                        for (let row = 0; row < 4; row++) {
                            const off = side * (p[name].d + 0.9 - row * 0.85 + (rrng() - 0.5)), along = (rrng() - 0.5) * 2;
                            if (off * side < 2.2) {
                                continue;
                            }   // the middle of a brook stays open
                            const x = p.x - p.tz * off + p.tx * along, z = p.z + p.tx * off + p.tz * along;
                            if (rrng() < dense(x, z) * 0.85) {
                                plant(x, z, p.level);
                            }
                        }
                    });
                });
            });
            LAKES.forEach(function (lk) {
                for (let a = 0; a < Math.PI * 2; a += 1.1 / lk.r) {
                    const dx = Math.cos(a), dz = Math.sin(a);
                    let d = lk.r * 0.5;
                    while (d < lk.r * 1.4 && groundH(lk.x + dx * d, lk.z + dz * d) < lk.level - 0.9) {
                        d += 0.7;
                    }
                    if (d >= lk.r * 1.4) {
                        continue;
                    }
                    for (let row = 0; row < 6; row++) {
                        const x = lk.x + dx * (d + row * 1.05) + (rrng() - 0.5) * 1.5, z = lk.z + dz * (d + row * 1.05) + (rrng() - 0.5) * 1.5;
                        if (rrng() < dense(x, z) * 0.8) {
                            plant(x, z, lk.level);
                        }
                    }
                }
            });
        })();

        /* More stone and reeds along both banks of every river and tributary,
           following the meandering course station by station: reed clumps in the
           shallows and on the wet bank edge where the water is calm, scree and
           medium rocks at the waterline, hammer-smashable boulders and gatherable
           stone piles on the dry bank above. Cluster noise leaves open stretches
           to drink, fish and swim, and fords, bridges, trails, the spawn and
           landmark clearings stay free. Appended after the reed belts, the
           boulders and the resource nodes, with its own seeded RNG swapped in,
           so reed-clump, boulder and node numbers in old saves stay valid.
           Scree, rocks and reeds are instanced in the chunk batcher; boulder
           groups are distance-culled like the others. */
        const bankStats = { reeds: 0, scree: 0, mediumRocks: 0, boulders: 0, stoneNodes: 0 };
        (function plantRiverBanks() {
            const bankRng = mulberry(20261226);
            const mainRng = game.rng;
            game.rng = bankRng;
            try {
                const rand = bankRng, rule = InselAdventure.GameData.planting.riverside;
                const density = game.softwareRenderer ? 0.55 : 1;
                const bankNodes = [];
                function clear(x, z, margin, fordLimit) {
                    if (siteTaken(x, z, 1) || bridgeNear(x, z, margin) ||
              trailDist(x, z) < margin || nodeCovers(x, z) ||
              rockNear(x, z, 0) || landmarkDist(x, z) < 26 ||
              Math.hypot(x - SPAWN.x, z - SPAWN.z) < 42) {
                        return false;
                    }
                    const ri = riverInfo(x, z);
                    return !(ri && ri.ford > fordLimit);
                }
                terrain.riverSurface.rivers.forEach(function (river) {
                    river.stations.forEach(function (p) {
                        if (p.level < 0.35) {
                            return;
                        }   // the mouth is sea, not bank
                        const calm = 1 - clamp(p.fall * 1.7 + p.steep * 0.55, 0, 1);
                        const rocky = 0.45 + 0.55 * clamp(p.fall * 2 + p.steep, 0, 1);
                        ["left", "right"].forEach(function (name) {
                            const side = name === "left" ? -1 : 1;
                            const shore = p[name].d;
                            if (shore < 1.1) {
                                return;
                            }
                            /* Stretches of bank that grow thick, and open ones between. */
                            const cluster = smooth(-0.05, 0.45,
                                vnoise(p.x * rule.patch + side * 17.3, p.z * rule.patch - 9.1));
                            function at(off) {
                                const along = (rand() - 0.5) * 2.4;
                                return { x: p.x - p.tz * side * off + p.tx * along,
                                    z: p.z + p.tx * side * off + p.tz * along };
                            }
                            /* Reed clumps on the wet bank edge, behind the reed belt. */
                            if (rand() < (rule.reeds.chance + rule.reeds.thick * cluster) * calm * density) {
                                const rp = at(shore + 1.7 + rand() * 1.7), rh = groundH(rp.x, rp.z);
                                if (rh > p.level - 0.55 && rh < p.level + 1.15 && rh > 0.35 &&
                    waterDepthAt(rp.x, rp.z) < 0.75 && clear(rp.x, rp.z, 4, 0.6)) {
                                    addReedCluster(rp.x, rp.z);
                                    bankStats.reeds++;
                                }
                            }
                            /* And in the shallows, filling the belt where it is thick. */
                            if (rand() < rule.shallows.thick * cluster * calm * density) {
                                const sp = at(Math.max(1.5, shore - 0.1 + rand() * 0.9));
                                const sh = groundH(sp.x, sp.z);
                                if (sh > p.level - 0.85 && sh < p.level + 0.45 && sh > 0.3 &&
                    waterDepthAt(sp.x, sp.z) < 1.0 && clear(sp.x, sp.z, 4, 0.6)) {
                                    addReedCluster(sp.x, sp.z);
                                    bankStats.reeds++;
                                }
                            }
                            /* Scree at the waterline, wet and dark. */
                            if (rand() < rule.scree.chance * rocky * (0.35 + 0.65 * cluster) * density) {
                                const count = countOf(rule.scree.count);
                                for (let k = 0; k < count; k++) {
                                    const kp = at(Math.max(1.2, shore - 0.4 + rand() * 3.6));
                                    const kh = groundH(kp.x, kp.z), ks = 0.16 + rand() * rand() * 0.55;
                                    if (kh < p.level - 0.5 || waterDepthAt(kp.x, kp.z) > 0.45 ||
                      !clear(kp.x, kp.z, 3, 0.55)) {
                                        continue;
                                    }
                                    addInstance("rock", kp.x, groundBaseY(kp.x, kp.z, ks * 0.6) + ks * 0.14,
                                        kp.z, qEuler(rand() * 3, rand() * 3, rand() * 3),
                                        ks * (0.85 + rand() * 0.6), ks * (0.55 + rand() * 0.45),
                                        ks * (0.85 + rand() * 0.6),
                                        Math.hypot(kp.x - VOLCANO.x, kp.z - VOLCANO.z) < VOLCANO.r
                                            ? pick(BASALT_COLS) : pick(WET_STONE_COLS));
                                    bankStats.scree++;
                                }
                            }
                            /* Medium rocks on the bank above the water. */
                            if (rand() < rule.rocks.chance * rocky * density) {
                                const mp = at(shore + 0.8 + rand() * 3.2), ms = within(rule.rocks.size);
                                const mh = groundH(mp.x, mp.z);
                                if (mh > p.level - 0.25 && mh < p.level + 3 && groundSlope(mp.x, mp.z) < 1.05 &&
                    waterDepthAt(mp.x, mp.z) < 0.3 && clear(mp.x, mp.z, ms + 5, 0.35)) {
                                    addRock(mp.x, mp.z, ms);
                                    bankStats.mediumRocks++;
                                }
                            }
                            /* A smashable boulder now and then, clear of every crossing. */
                            if (rand() < rule.boulders.chance * (0.5 + rocky) * density) {
                                const bs = within(rule.boulders.size);
                                const bp = at(shore + bs + 1.6 + rand() * 3), bh = groundH(bp.x, bp.z);
                                const spaced = boulders.every(function (b) {
                                    return Math.hypot(b.x - bp.x, b.z - bp.z) > bs + b.s + 4.5;
                                });
                                if (spaced && bh > 0.8 && bh < p.level + 4.5 &&
                    groundSlope(bp.x, bp.z) < 0.95 && waterDepthAt(bp.x, bp.z) < 0.2 &&
                    Math.hypot(bp.x - SPAWN.x, bp.z - SPAWN.z) > 64 &&
                    landmarkDist(bp.x, bp.z) > 32 &&
                    clear(bp.x, bp.z, bs + 8, 0.3) && !bridgeNear(bp.x, bp.z, bs + 6)) {
                                    addBoulder(bp.x, bp.z, bs);
                                    bankStats.boulders++;
                                }
                            }
                            /* Gatherable stone piles along the bank. */
                            if (rand() < rule.piles.chance * density) {
                                const np = at(shore + 1.2 + rand() * 2.6), nh = groundH(np.x, np.z);
                                const nodeSpaced = bankNodes.every(function (n) {
                                    return Math.hypot(n.x - np.x, n.z - np.z) > rule.piles.apart;
                                }) && nodes.every(function (n) {
                                    return Math.hypot(n.x - np.x, n.z - np.z) > 7;
                                }) && boulders.every(function (b) {
                                    return Math.hypot(b.x - np.x, b.z - np.z) > b.s + 2.5;
                                });
                                if (nodeSpaced && nh > p.level - 0.1 && groundSlope(np.x, np.z) < 0.9 &&
                    waterDepthAt(np.x, np.z) < 0.2 && clear(np.x, np.z, 8, 0.35)) {
                                    addNode(rule.piles.what, np.x, np.z);
                                    bankNodes.push(np);
                                    bankStats.stoneNodes++;
                                }
                            }
                        });
                    });
                });
            } finally {
                game.rng = mainRng;
            }
        })();

        /* Mountain slope dressing: patchy alpine shrubs, embedded rock
           outcrops, scree and small wind-bent pines on ledges and gentler
           pockets. Clustered by noise, never on cliffs, trails or in water;
           chunked instancing keeps it cheap, rocks carry real collision. */
        (function dressSlopes() {
            const srng = mulberry(20261225);
            const ALPINE_COLS = [0x5d7a44, 0x6d8a4c, 0x7d9455, 0x4f6e3e, 0x8a9a58];
            const caps = game.softwareRenderer
                ? { shrub: 260, rock: 200, pine: 34 }
                : { shrub: 720, rock: 520, pine: 84 };
            const placed = { shrub: 0, rock: 0, pine: 0 };
            for (let i = 0; i < 16000; i++) {
                if (placed.shrub >= caps.shrub && placed.rock >= caps.rock && placed.pine >= caps.pine) {
                    break;
                }
                const a = srng() * Math.PI * 2;
                const d = Math.sqrt(srng()) * 0.985;
                const x = Math.cos(a) * coastRadius(a) * d;
                const z = Math.sin(a) * coastRadius(a) * d;
                const h = groundH(x, z);
                if (h < H(36) || h > H(168)) {
                    continue;
                }
                const slope = groundSlope(x, z);
                if (slope < 0.10 || slope > 0.82) {
                    continue;
                }
                if (trailDist(x, z) < 7 || inLake(x, z, 6)) {
                    continue;
                }
                const ri = riverInfo(x, z);
                if (ri && !ri.dry && ri.dist < 15) {
                    continue;
                }
                const cluster = 0.5 + 0.5 * vnoise(x * 0.008 + 19.0, z * 0.008 + 41.0);
                const roll = srng();
                if (roll < 0.46 && placed.shrub < caps.shrub) {
                    /* Shrubs in sheltered pockets: gentler, moister, clustered. */
                    if (slope > 0.58 || srng() > cluster * 0.95 + moisture(x, z) * 0.25) {
                        continue;
                    }
                    const rad = 0.5 + srng() * 0.75;
                    if (siteTaken(x, z)) {
                        continue;
                    }
                    addInstance("shrub", x, groundBaseY(x, z, rad * 0.7) + rad * 0.4, z,
                        qEuler((srng() - 0.5) * 0.35, srng() * 3, (srng() - 0.5) * 0.35),
                        rad, rad * 0.62, rad, ALPINE_COLS[Math.floor(srng() * ALPINE_COLS.length)]);
                    placed.shrub++;
                } else if (roll < 0.88 && placed.rock < caps.rock) {
                    /* Outcrops and scree, embedded in the slope. */
                    if (srng() > 0.35 + slope * 0.7) {
                        continue;
                    }
                    const rs = srng() < 0.3 ? 1.1 + srng() * 1.5 : 0.35 + srng() * 0.8;
                    if (siteTaken(x, z, rs)) {
                        continue;
                    }
                    addInstance("rock", x, groundBaseY(x, z, rs * 0.7) + rs * 0.05, z,
                        qEuler(srng() * 3, srng() * 3, srng() * 3),
                        rs * (0.85 + srng() * 0.7), rs * (0.5 + srng() * 0.55), rs * (0.85 + srng() * 0.7),
                        Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r ? pick(BASALT_COLS) : pick(ROCK_COLS));
                    placed.rock++;
                } else if (placed.pine < caps.pine) {
                    /* Small pines only on ledges below the tree line. */
                    if (slope > 0.48 || h > H(118) || srng() > cluster) {
                        continue;
                    }
                    if (siteTaken(x, z, 2)) {
                        continue;
                    }
                    if (addPine(x, z, 0.5 + srng() * 0.42)) {
                        placed.pine++;
                    }
                }
            }
        })();

        /* Mud, morass, bog and gravel (soft-ground.js): only the surface changes, so
           everything planted so far keeps its place. */
        const softGround = InselAdventure.SoftGround.onIsland(terrain, function (x, z) {
            return bridgeNear(x, z, 3) || rockNear(x, z, 1) ? 0 : 1;
        });
        /* Reeds stand in the morass too; last again, see plantReedBelts. */
        (function plantMireReeds() {
            const mrng = mulberry(77003), soft = {};
            for (let i = 0; i < terrainHeights.length; i++) {
                if (softGround.data[i * 4 + 1] < 150 || mrng() > 0.22) {
                    continue;
                }
                const x = -TERRAIN_SIZE / 2 + i % (TERRAIN_SEG + 1) * TERRAIN_STEP, z = -TERRAIN_SIZE / 2 + Math.floor(i / (TERRAIN_SEG + 1)) * TERRAIN_STEP;
                for (let k = 0; k < 2; k++) {
                    const rx = x + (mrng() - 0.5) * 5, rz = z + (mrng() - 0.5) * 5, wide = 1.5 + mrng() * 0.9, tall = 0.95 + mrng() * 0.7, turn = mrng() * 6;
                    if (softGround.at(rx, rz, soft).mire < 0.45 || nodeCovers(rx, rz) || groundSlope(rx, rz) > 0.4) {
                        continue;
                    }
                    const reed = reedAt(rx, rz);
                    reedBeds.add(rx, rz, reed.kind, [addInstance(reed.part, rx, groundH(rx, rz) - 0.1, rz, qEuler(0.06, turn, -0.05), wide, tall, wide, reed.colours[i % reed.colours.length])]);
                }
            }
        })();

        /* The rivers got their real banks after everything was planted: nothing that
           belongs on land may stand in their pools. */
        (function clearDrowned() {
            function drowned(x, z) {
                return waterDepthAt(x, z) > 0.15;
            }
            const owned = new Set();
            treeRegistry.forEach(function (tree) {
                if (tree.removed) {
                    return;
                }
                tree.entries.forEach(function (e) {
                    owned.add(e);
                });
                if (!drowned(tree.x, tree.z)) {
                    return;
                }
                tree.removed = true;
                instanceBatcher.drop(tree.entries);
                collisionGrid.remove(tree.collider);
            });
            Object.keys(treeGrid).forEach(function (key) {
                treeGrid[key] = treeGrid[key].filter(function (tree) {
                    return !tree.removed;
                });
            });
            nodes.forEach(function (n) {
                if (n.tree && n.tree.removed) {
                    n.gone = true; n.available = false;
                }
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
            bankStats, softGround
        };
    }

    InselAdventure.ShorePlanting = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.ShorePlanting;
    }
})(typeof window !== "undefined" ? window : globalThis);
