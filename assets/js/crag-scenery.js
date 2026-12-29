/**
 * Insel Adventure - crags on the mountains, river shores mended after them, and what cannot be dug.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(THREE, game) {
        const {
            lerp, smooth, mulberry, config, terrain, VOLCANO, SPAWN, TERRAIN_SIZE, TERRAIN_SEG, terrainHeights, vnoise, riverInfo, coastDist, inLake,
            groundH, groundSlope, groundBaseY, siteTaken, waterLook, qEuler, qDir, limbWidth, instanceBatcher, writeEntry, collisionGrid, forestStreamer, LEAF_COLS,
            PINE_COLS, pick, moundAt, rockWithin, treeRegistry, treeGrid, addLeafy, addPine, addRock, boulders, trailDist, landmarkDist, groundSkin, nodes, nodeCells, nodeCovers, vineRocks,
            rockArches, cragShapes, filledPits, trenches, bridgeNear, lava
        } = game;
        /** @type {import("./planter.js")} */ const planter = game.planter;
        const { WildAbilities: { OnBeach, treeCan } } = InselAdventure;

        /* ================= Crags =================
           Rock breaks through the mountain sides (crags.js), with fallen blocks at its
           foot, dwarf pines on its ledges and trees that found hold around it. Comes
           last and draws its own random numbers, so everything else stays in place. */
        let crags = null;
        const charred = [];   // charred: { x, y, z, height, r } of burnt trunks at the lava
        (function raiseCrags() {
            const shapes = cragShapes, lift = config.heightScale;
            function blocked(x, z, reach) {
                /* The way through a rock arch stays open. */
                if (rockArches.arches.some(function (a) {
                    return Math.hypot(a.x - x, a.z - z) < reach + 14;
                })) {
                    return true;
                }
                if (trailDist(x, z) < reach + 4 || landmarkDist(x, z) < reach + 24 || siteTaken(x, z, reach) || riverNear(x, z, reach + 5) || inLake(x, z, reach + 2) ||
          Math.hypot(x - SPAWN.x, z - SPAWN.z) < 90 || vineRocks.near(x, z, reach) || bridgeNear(x, z, reach) || coastDist(x, z) > 0.97 ||
          Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.crater * 1.5 + reach) {
                    return true;
                }
                const far = reach * 0.8;
                for (let i = Math.floor((x - far) / 4); i <= Math.floor((x + far) / 4); i++) {
                    for (let j = Math.floor((z - far) / 4); j <= Math.floor((z + far) / 4); j++) {
                        if (nodeCells[i + "," + j]) {
                            return true;
                        }
                    }
                }
                return boulders.some(function (b) {
                    return Math.hypot(b.x - x, b.z - z) < far + b.s;
                }) || treesWithin(x, z, reach * 0.7).length > 3;
            }
            function riverNear(x, z, r) {
                const river = riverInfo(x, z); return !!river && river.dist < r + terrain.riverChannelHalfWidth(river);
            }
            function chance(x, z, salt) {
                const n = Math.sin(x * 12.9898 + z * 78.233 + salt * 37.719) * 43758.5453; return n - Math.floor(n);
            }
            /** What grows on the ledges of a crag is taken away with it. */
            let /** @type {any} */ host = null;
            function grow(/** @type {any[]} */ ...what) {
                const entry = instanceBatcher.add(...what);
                if (host) {
                    host.grown.push(entry);
                }
                return entry;
            }
            /**
             * What joins a tree to rock: earth that gathered around its foot, roots that
             * grip the stone and often a low bush. Draws no random numbers. ground: height
             * at (x, z); room: how wide it may be; returns the entries that belong to the tree.
             */
            function foot(ground, x, z, wide, bark, soil, bushy, room) {
                const m = moundAt(ground, x, z, wide, room || Infinity), out = [], y = ground(x, z), turn = m.q.clone().multiply(qEuler(0, chance(x, z, 1) * 6.283, 0));
                if (soil) {
                    out.push(grow("treeSoil", m.x, m.y, m.z, m.q, m.r, m.r * 1.2, m.r, null));
                }
                if (bark != null) {
                    out.push(grow("treeRoots", x, y, z, turn, m.r * 1.1, m.r * 0.9, m.r * 1.1, bark));
                }
                if (chance(x, z, 2) < bushy) {
                    const a = chance(x, z, 3) * 6.283, r = m.r * (0.42 + 0.25 * chance(x, z, 4)), bx = x + Math.cos(a) * m.r * 0.6, bz = z + Math.sin(a) * m.r * 0.6;
                    grow("shrub", bx, ground(bx, bz) + r * 0.3, bz, qEuler(0, a, 0), r * 1.2, r * 0.8, r * 1.1, LEAF_COLS[Math.floor(chance(x, z, 5) * LEAF_COLS.length)]);
                }
                return out;
            }
            /** Does the lava leave anything of a tree here? Nothing on ash and far inside a stream. @param {number} x @param {number} z */
            function leavesTrunk(x, z) {
                return !lava.plan.ash(x, z) && lava.plan.edge(x, z) >= InselAdventure.LavaContact.SWALLOWED;
            }
            /** A black trunk with bare limbs. @param {number} x @param {number} y @param {number} z @param {number} high */
            function blackTrunk(x, y, z, high) {
                const form = InselAdventure.TreeSpecies.BARE, black = 0x51463f, tall = form.trunkFrac * high, wide = form.trunkWidth * high, turn = chance(x, z, 6) * 6.283;
                grow("trunk", x, y - 0.12, z, qEuler(0, turn, 0), wide, tall, wide, black);
                form.sides.forEach(function (side) {
                    const thick = limbWidth("trunk", wide, side.baseFrac, 0.215 * high, "branch"), dx = Math.cos(side.angle + turn) * side.dist * high, dz = Math.sin(side.angle + turn) * side.dist * high;
                    const dy = tall * (1 - side.baseFrac) + (side.dy + 0.04) * high;
                    grow("branch", x, y - 0.12 + side.baseFrac * tall, z, qDir(dx, dy, dz), thick, Math.hypot(dx, dy, dz) * 1.18, thick, black);
                });
                charred.push({ x: x, y: y, z: z, height: high, r: wide * 0.25 });
            }
            planter.teach("charred", function ({ x, z, size }) {
                blackTrunk(x, groundH(x, z), z, size);
            }, ["x", "z", "size"]);
            /** Bent by the wind, too thin to be worth an axe. */
            function dwarfPine(x, y, z, high, ground, room) {
                const q = qEuler((game.rng() - 0.5) * 0.3, game.rng() * 6, (game.rng() - 0.5) * 0.3), wide = high * (0.30 + game.rng() * 0.14);
                const parts = [grow("pineTrunk", x, y, z, q, high * 0.16, high * 0.5, high * 0.16, 0x8a6f55),
                    grow("pine", x, y + high * 0.2, z, q, wide, high, wide, pick(PINE_COLS))];
                if (lava.plan.scorched(x, z)) {
                    instanceBatcher.drop(parts);
                    if (leavesTrunk(x, z)) {
                        blackTrunk(x, y, z, high * 1.2);
                    }
                    return;
                }
                foot(ground || groundH, x, z, high * 0.16 + 0.35, 0x8a6f55, true, 0.55, room);
            }
            function cushion(x, y, z, r) {
                grow("shrub", x, y + r * 0.35, z, qEuler(0, game.rng() * 6, 0), r * 1.25, r * 0.8, r * 1.1, pick(LEAF_COLS));
            }
            planter.teach("dwarfPine", function ({ x, z, size }) {
                dwarfPine(x, groundBaseY(x, z, 0.3), z, size);
            });
            planter.teach("cushion", function ({ x, z, size }) {
                cushion(x, groundH(x, z), z, size);
            });
            function treesWithin(x, z, r) {
                const out = [];
                for (let i = Math.floor((x - r) / 40) - 1; i <= Math.floor((x + r) / 40) + 1; i++) {
                    for (let j = Math.floor((z - r) / 40) - 1; j <= Math.floor((z + r) / 40) + 1; j++) {
                        (treeGrid[i + "," + j] || []).forEach(function (tree) {
                            if (!tree.removed && Math.hypot(tree.x - x, tree.z - z) < r) {
                                out.push(tree);
                            }
                        });
                    }
                }
                return out;
            }
            const grey = new THREE.Color(0x8f8a80), lost = new Set(), volcanic = InselAdventure.GameData.volcanoGround;
            let raised = 0;
            /** Raises the next crag of the list with what grows on its ledges. */
            planter.teach("crag", function () {
                const c = list[raised++], shape = shapes[c.shape], skin = groundSkin(c.x, c.z), away = Math.hypot(c.x - VOLCANO.x, c.z - VOLCANO.z) / VOLCANO.r, basalt = away < 1;
                let light = 0.92 + game.rng() * 0.22;
                /* As dark as the ground they stand on. */
                light *= lerp(volcanic.crags, 1, smooth(volcanic.reach[0], volcanic.reach[1], away));
                const tint = [grey.r, grey.g, grey.b].map(function (v, k) {
                        return lerp(skin[k], v, basalt ? 0.12 : 0.5) * light;
                    }), s = c.size;
                c.entry = instanceBatcher.add(shape.kind.model, c.x, c.y, c.z, qEuler(0, c.face, 0), s, s, s, tint);
                treesWithin(c.x, c.z, planter.listed ? 0 : c.reach + 1).forEach(function (tree) {
                    if (crags.covers(tree.x, tree.z, groundH(tree.x, tree.z), 0.8)) {
                        lost.add(tree);
                    }
                });
                const alive = aliveOn(c);
                host = c; c.grown = [];
                shape.ledges.forEach(function (p) {
                    const at = InselAdventure.Crags.CragField.outOf(c, p.x, p.z), y = c.y + p.y * s;
                    if (game.rng() > 0.42 * alive || groundH(at.x, at.z) > y - 0.1) {
                        return;
                    }
                    /* On the stone as one sees it, not on the box it was cut from. */
                    const spot = p.spot || { x: p.x, z: p.z, top: p.y - 0.4, fallX: 0, fallZ: 0, room: 0 }, to = InselAdventure.Crags.CragField.outOf(c, spot.x, spot.z);
                    const top = c.y + spot.top * s, fallX = spot.fallX * c.cos + spot.fallZ * c.sin, fallZ = spot.fallZ * c.cos - spot.fallX * c.sin;
                    if (game.rng() < 0.45) {
                        dwarfPine(to.x, top - 0.12, to.z, 1.1 + game.rng() * 1.9, function (x, z) {
                            return top + (x - to.x) * fallX + (z - to.z) * fallZ;
                        }, Math.max(0.3, spot.room * s));
                    } else {
                        cushion(to.x, top, to.z, Math.min(0.35 + game.rng() * 0.5, Math.max(0.25, spot.room * s * 0.8)));
                    }   // no wider than its ledge
                });
                host = null;
            }, ["x", "z", "size", "turn", "look", "seed"]);
            const list = planter.listed ? planter.spots("crag").map(function (/** @type {any} */ c) {
                return { x: c.x, y: groundH(c.x, c.z), z: c.z, face: c.turn, size: c.size, shape: c.look };
            }) : InselAdventure.Crags.plan({
                shapes: shapes, size: TERRAIN_SIZE * 0.86, ground: groundH, low: 14 * lift, count: config.areaCount(2700), seed: 8181,
                noise: function (x, z) {
                    return 0.7 * vnoise(x * 0.006 + 3.7, z * 0.006 + 8.1) + 0.5 * vnoise(x * 0.021 + 1.3, z * 0.021 + 5.9);
                },
                free: function (x, z, reach) {
                    return !blocked(x, z, reach);
                }
            });
            crags = new InselAdventure.Crags.CragField(list, shapes);
            /* Bushes and ferns that grew here before the rock came. */
            const kept = new Set();
            treeRegistry.forEach(function (tree) {
                tree.entries.forEach(function (e) {
                    kept.add(e);
                });
            });
            nodes.forEach(function (n) {
                (n.entries || []).concat(n.entry || []).forEach(function (e) {
                    kept.add(e);
                });
            });
            const undergrowth = instanceBatcher.pending({ shrub: 1, frond: 1 }).filter(function (e) {
                return !kept.has(e);
            });
            /** How much grows on a crag, 0 to 1: less high up and on the volcano. @param {any} c */
            function aliveOn(c) {
                return smooth(168 * lift, 120 * lift, c.y) * (Math.hypot(c.x - VOLCANO.x, c.z - VOLCANO.z) < VOLCANO.r ? 0.25 : 1);
            }
            /** All crags with what lies and grows around them, by the rules. */
            function plantCrags() {
                const random = game.rng;
                list.forEach(function (c) {
                    const shape = shapes[c.shape], s = c.size, alive = aliveOn(c);
                    planter.plant("crag", { x: c.x, z: c.z, size: s, turn: c.face, look: c.shape });
                    /* What broke off lies at the foot. */
                    for (let n = 2 + Math.floor(random() * 6); n > 0; n--) {
                        const foot = InselAdventure.Crags.CragField.outOf(c, (random() - 0.5) * shape.kind.wide, 5 + random() * 8);
                        if (!crags.covers(foot.x, foot.z, groundH(foot.x, foot.z), 0.5) && !nodeCovers(foot.x, foot.z) && trailDist(foot.x, foot.z) > 4) {
                            addRock(foot.x, foot.z, 0.35 + random() * random() * 1.3);
                        }
                    }
                    /* Trees beside and above, where the rock holds water and wind breaks. */
                    for (let n = Math.floor(random() * 3.4 * alive); n > 0; n--) {
                        const side = random() * 6.283, d = shape.spread * s * (0.8 + random() * 0.8), tx = c.x + Math.cos(side) * d, tz = c.z + Math.sin(side) * d;
                        if (blocked(tx, tz, 3) || treesWithin(tx, tz, 5).length || groundSlope(tx, tz) > 0.95 || crags.covers(tx, tz, groundH(tx, tz), 1.3)) {
                            continue;
                        }
                        if (groundH(tx, tz) > 48 * lift || random() < 0.5) {
                            addPine(tx, tz, 0.45 + random() * 0.6);
                        } else {
                            addLeafy(tx, tz, 0.5 + random() * 0.5);
                        }
                    }
                });
                /* Dwarf pines, shrubs and loose stones all over the slopes, in patches. */
                for (let n = config.areaCount(7000); n > 0; n--) {
                    const x = (random() - 0.5) * TERRAIN_SIZE * 0.86, z = (random() - 0.5) * TERRAIN_SIZE * 0.86;
                    let roll = random();
                    const much = random(), y = groundH(x, z);
                    if (y < 20 * lift || y > 165 * lift) {
                        continue;
                    }
                    const steep = groundSlope(x, z), low = smooth(165 * lift, 110 * lift, y);
                    if (steep < 0.32 || steep > 1.25 || vnoise(x * 0.019 + 7.1, z * 0.019 + 2.3) < 0.05 - 0.25 * low || blocked(x, z, 1) || crags.covers(x, z, y, 0.6)) {
                        continue;
                    }
                    if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r * 0.8) {
                        roll = 1;
                    }
                    if (roll < 0.40 * low) {
                        planter.plant("dwarfPine", { x, z, size: 0.9 + much * 1.8 });
                    } else if (roll < 0.74) {
                        planter.plant("cushion", { x, z, size: 0.3 + much * 0.6 });
                    } else if (roll < 0.82 && steep < 0.9) {
                        if (!treesWithin(x, z, 5).length) {
                            addPine(x, z, 0.4 + much * 0.6);
                        }
                    } else {
                        addRock(x, z, 0.18 + much * much * 1.1);
                    }
                }
            }
            if (planter.listed) {
                planter.sow();
            } else {
                planter.drawing(mulberry(77041), plantCrags);
            }
            /* Those inside a block would stick out of the stone. */
            undergrowth.forEach(function (e) {
                const low = e.y - e.sy * 0.5, high = e.y + e.sy;
                if (!crags.touching(e.x, e.z, Math.max(e.sx, e.sz) * 0.6, function (c, b) {
                    return c.y + b.y1 * c.size > low + 0.2 && c.y + b.y0 * c.size < high;
                })) {
                    return;
                }
                instanceBatcher.drop([e]);
            });
            /* Nothing grows on the ash of the volcano or in the lava; trees at its edge are burnt black. */
            treeRegistry.forEach(function (tree) {
                if (planter.listed || !lava.plan.scorched(tree.x, tree.z)) {
                    return;
                }
                if (!lost.has(tree) && !tree.removed && leavesTrunk(tree.x, tree.z)) {
                    planter.plant("charred", { x: tree.x, z: tree.z, size: tree.height || 8 });
                }
                lost.add(tree);
            });
            instanceBatcher.drop(instanceBatcher.pending({ shrub: 1, reed: 1, berry: 1, frond: 1 }).filter(function (e) {
                return lava.plan.scorched(e.x, e.z);
            }));
            nodes.forEach(function (n) {
                const burns = n.tree ? { dry: false } : InselAdventure.Wilds.settings(n.type, InselAdventure.WildAbilities.Burns);
                if (!burns || !(burns.dry ? lava.plan.edge(n.x, n.z) < InselAdventure.VolcanoLava.SCORCH : lava.plan.scorched(n.x, n.z))) {
                    return;
                }
                n.gone = true; n.available = false;
                instanceBatcher.drop(n.refs.map(function (ref) {
                    return ref.entry;
                }).filter(Boolean));
            });
            collisionGrid.colliders.filter(function (c) {
                return c.soft && c.entry && c.entry.dropped;
            }).forEach(function (c) {
                collisionGrid.remove(c);
            });
            lost.forEach(function (tree) {
                tree.removed = true;
                instanceBatcher.drop(tree.entries);
                collisionGrid.remove(tree.collider);
                nodes.forEach(function (n) {
                    if (n.tree === tree) {
                        n.gone = true; n.available = false;
                    }
                });
            });
            Object.keys(treeGrid).forEach(function (key) {
                treeGrid[key] = treeGrid[key].filter(function (tree) {
                    return !tree.removed;
                });
            });
            /* Every other tree that stands at a rock. */
            treeRegistry.forEach(function (tree) {
                if (tree.removed || !tree.collider) {
                    return;
                }
                const x = tree.x, z = tree.z, reach = tree.collider.r + 1.1;
                if (!crags.near(x, z, reach) && !rockWithin(x, z, reach) && !vineRocks.near(x, z, reach) && !rockArches.near(x, z, reach) &&
          !boulders.some(function (b) {
              return Math.hypot(b.x - x, b.z - z) < b.s + reach;
          })) {
                    return;
                }
                const trunk = tree.entries.find(function (e) {
                    return e && /trunk/i.test(e.part);
                });
                if (!trunk) {
                    return;
                }
                const soil = !tree.entries.some(function (e) {
                    return e && e.part === "treeSoil";
                });
                foot(groundH, trunk.x, trunk.z, trunk.sx, treeCan(tree, OnBeach) ? null : trunk.color, soil, 0.5).forEach(function (e) {
                    tree.entries.push(e);
                });
            });
        })();
        forestStreamer.natural = forestStreamer.exclusions.length;
        const newShore = [];   // grid points that were sea floor
        /* The banks of the river mouths are mended last of all, so that whatever grows
           there keeps its number in saved games; it only rises with the ground. */
        (function mendRiverShores() {
            const before = Float32Array.from(terrainHeights), all = {};
            terrain.mendRiverShores().forEach(function (i) {
                filledPits.push(i); if (before[i] < 0.3) {
                    newShore.push(i);
                }
            });
            waterLook.landChanged();
            Object.keys(game.PARTS).forEach(function (part) {
                all[part] = 1;
            });
            function lift(x, z) {
                const now = terrain.naturalHeightAt(x, z);
                if (now > 4 || now < -12) {
                    return 0;
                }
                terrain.heights = before;
                const by = now - terrain.naturalHeightAt(x, z);
                terrain.heights = terrainHeights;
                return by < 0.01 ? 0 : by;
            }
            instanceBatcher.pending(all).forEach(function (entry) {
                const by = lift(entry.x, entry.z);
                if (!by) {
                    return;
                }
                entry.y += by; entry.lifted = by;
                if (entry.collider) {
                    entry.collider.sunk = -by;
                }
                if (entry.hammerRock) {
                    entry.hammerRock.y0 += by;
                }
            });
            boulders.forEach(function (b) {
                b.group.position.y += lift(b.x, b.z);
            });
        })();
        /* What stands and lies on the ground from the beginning. Rivers on a new course
           run around the trees and big rocks; smaller things sink with the river bed. */
        game.fixtures = (function () {
            const CELL = 8, solid = new Map(), loose = new Map();
            function put(map, x, z, what) {
                const key = Math.floor(z / CELL) * 10000 + Math.floor(x / CELL);
                if (map.has(key)) {
                    map.get(key).push(what);
                } else {
                    map.set(key, [what]);
                }
            }
            collisionGrid.colliders.forEach(function (c) {
                if (c.soft || c.built || c.rock && c.ax != null && c.r < 1) {
                    return;
                }
                /* A copy: what gets felled or smashed later still counts, as in every other game. */
                const kept = { x: c.x, z: c.z, r: c.r, ax: c.ax, az: c.az, bx: c.bx, bz: c.bz }, reach = c.r + (c.ax == null ? 0 : Math.hypot(c.bx - c.ax, c.bz - c.az) / 2) + 2.1;
                for (let x = Math.floor((c.x - reach) / CELL); x <= Math.floor((c.x + reach) / CELL); x++) {
                    for (let z = Math.floor((c.z - reach) / CELL); z <= Math.floor((c.z + reach) / CELL); z++) {
                        put(solid, x * CELL, z * CELL, kept);
                    }
                }
            });
            instanceBatcher.pending({ rock: 1, reed: 1, shrub: 1, berry: 1, log: 1, coconut: 1 }).forEach(function (entry) {
                if (!entry.dropped) {
                    put(loose, entry.x, entry.z, entry);
                }
            });
            return {
                /** Metres to the nearest of them, 9 where none is near. */
                apart: function (x, z) {
                    return (solid.get(Math.floor(z / CELL) * 10000 + Math.floor(x / CELL)) || []).reduce(function (d, c) {
                        return Math.min(d, InselAdventure.CollisionGrid.distance(c, x, z));
                    }, 9);
                },
                /** Let everything in these cells of the ground lie on the bed of the river. */
                settle: function (keys) {
                    const size = TERRAIN_SIZE / TERRAIN_SEG, seen = new Set();
                    keys.forEach(function (key) {
                        const x0 = key % TERRAIN_SEG * size - TERRAIN_SIZE / 2, z0 = Math.floor(key / TERRAIN_SEG) * size - TERRAIN_SIZE / 2;
                        for (let x = Math.floor(x0 / CELL); x <= Math.floor((x0 + size) / CELL); x++) {
                            for (let z = Math.floor(z0 / CELL); z <= Math.floor((z0 + size) / CELL); z++) {
                                seen.add(z * 10000 + x);
                            }
                        }
                    });
                    seen.forEach(function (key) {
                        (loose.get(key) || []).forEach(function (entry) {
                            const sunk = Math.max(0, trenches.depthAt(entry.x, entry.z)), by = sunk - (entry.sunk || 0);
                            if (Math.abs(by) < 0.02) {
                                return;
                            }
                            entry.sunk = sunk;
                            entry.y -= by;
                            if (entry.collider) {
                                entry.collider.sunk = sunk - (entry.lifted || 0);
                            }
                            const rock = entry.hammerRock;
                            if (rock) {
                                rock.y0 -= by;
                            }
                            if (entry.mesh) {
                                writeEntry(entry, entry.factor);
                            }
                        });
                    });
                }
            };
        })();

        return {
            get crags() {
                return crags;
            }, charred, newShore
        };
    }

    InselAdventure.CragScenery = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.CragScenery;
    }
})(typeof window !== "undefined" ? window : globalThis);
