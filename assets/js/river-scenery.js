/**
 * Insel Adventure - river beds, courses, log bridges and falls, and the floors above the ground.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(THREE, game) {
        const {
            models, smooth, mulberry, reducedMotion, terrain, H, LAKES, RIVERS, TERRAIN_SIZE, TERRAIN_SEG, terrainHeights, pathDirection, riverInfo, waterLevelAt,
            waterDepthAt, groundH, groundSlope, scene, atmosphere, nature, siteTaken, waterLook, treeTex, qEuler, addInstance, collisionGrid, stepStones,
            forestStreamer, WET_STONE_COLS, addReedCluster, addRock, trailDist, vineRocks, rockArches, rockNear, planter
        } = game;

        const filledPits = game.mendedBeds.concat(terrain.fillRiverPits());
        /* The rivers as they really lie in the finished land (river-surface.js). The
           world was laid out with the planned levels; from here on these count. */
        terrain.riverSurface = new InselAdventure.RiverSurface(RIVERS.map(function (rv) {
            return { path: rv.path, dry: rv.dry, joins: rv.joins, halfAt: function (p) {
                return terrain.riverChannelHalfWidth(riverInfo(p.x, p.z));
            } };
        }), { ground: groundH, lakes: LAKES });
        /* Trenches dug with the shovel, and the river water that runs into them (trenches.js). */
        const trenches = terrain.trenches = new InselAdventure.Trenches({
            heights: terrainHeights, segments: TERRAIN_SEG, size: TERRAIN_SIZE,
            water: function (x, z) {
                return terrain.naturalWaterAt(x, z) || null;
            }
        });
        /* Rivers led away through a trench or held back by a dam (river-courses.js). */
        const riverCourses = new InselAdventure.RiverCourses({
            surface: terrain.riverSurface, trenches: trenches, lakes: LAKES,
            blocked: function (x, z) {
                return rockNear(x, z, 0.5) || !!game.cliffs.crags && game.cliffs.crags.near(x, z, 0.5) || siteTaken(x, z, 1.5) || game.parts.near(x, z, 2.5) || fixtures.apart(x, z) < 1.8;
            },
            /* Roots and big stones hold the ground: the water washes around them. */
            firm: function (x, z) {
                const key = Math.round(x * 8) * 1e5 + Math.round(z * 8);
                let firm = firmGround.get(key);
                if (firm === undefined) {
                    firm = rockNear(x, z, 0.8) || game.cliffs.crags.near(x, z, 0.8) || siteTaken(x, z, 1) ? 1 : 1 - smooth(0.5, 2, fixtures.apart(x, z));
                    firmGround.set(key, firm);
                }
                return firm || (game.parts.bases.length && game.parts.near(x, z, 1.5) ? 1 : 0);
            }
        });
        let riverView = null, fixtures = null;
        const firmGround = new Map();
        /* Log bridges at the fords, from bank to bank (log-bridge.js). */
        /** End grain: growth rings, drying cracks and a rim of bark. */
        function cutWoodTexture() {
            const cv = document.createElement("canvas"), ctx = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d")), rand = mulberry(4711);
            let i, k;
            cv.width = cv.height = 256;
            ctx.fillStyle = "#6b4e34"; ctx.fillRect(0, 0, 256, 256);
            for (i = 0; i < 26; i++) {
                ctx.fillStyle = "hsl(" + (31 + rand() * 5) + "," + (36 + rand() * 10) + "%," + (i % 2 ? 62 : 52 + rand() * 6) + "%)";
                ctx.beginPath();
                for (k = 0; k <= 40; k++) {
                    const a = k / 40 * Math.PI * 2, d = (118 - i * 4.5) * (1 + 0.025 * Math.sin(a * 3 + 1) + 0.02 * Math.sin(a * 5));
                    ctx.lineTo(128 + Math.cos(a) * d, 128 + Math.sin(a) * d);
                }
                ctx.fill();
            }
            ctx.strokeStyle = "rgba(70,45,25,.55)";
            for (i = 0; i < 7; i++) {
                const t = rand() * 6.283, from = rand() * 30, to = 60 + rand() * 50;
                ctx.lineWidth = 0.8 + rand() * 1.6;
                ctx.beginPath(); ctx.moveTo(128 + Math.cos(t) * from, 128 + Math.sin(t) * from);
                ctx.lineTo(128 + Math.cos(t + 0.06) * to, 128 + Math.sin(t + 0.06) * to); ctx.stroke();
            }
            const tex = new THREE.CanvasTexture(cv);
            tex.colorSpace = THREE.SRGBColorSpace;
            return tex;
        }
        const logBridges = [];
        [[365, 1040, 360, -130], [-850, 1180, 380, -50], [1560, -610, 130, -200], [-1240, 620, 360, 140]].forEach(function (ford) {
            const at = terrain.place(ford[0], ford[1]);
            const bridge = InselAdventure.LogBridge.plan({ x: at[0], z: at[1] }, ford[2], ford[3], {
                ground: groundH,
                water: function (x, z) {
                    return waterDepthAt(x, z) > 0.02 ? waterLevelAt(x, z) : null;
                },
                free: function (x, z) {
                    let free = groundSlope(x, z) < 0.7;
                    collisionGrid.near(x, z, function (c) {
                        if (!c.soft && InselAdventure.CollisionGrid.distance(c, x, z) < 1.8) {
                            free = false;
                        }
                    });
                    return free;
                }
            });
            if (!bridge) {
                return;
            }
            logBridges.push(bridge);
            for (let s = -3; s <= bridge.length + 3; s += 3) {
                forestStreamer.exclusions.push({ x: bridge.a.x + bridge.dx * s, z: bridge.a.z + bridge.dz * s, r: 3.2 });
            }
        });
        const logShapes = models.shapes("parts/bridge-log");
        logBridges.forEach(function (bridge) {
            scene.add(InselAdventure.LogBridgeMesh(THREE, bridge, logShapes, new THREE.MeshLambertMaterial({ map: treeTex.bark, bumpMap: nature.bark.bump, bumpScale: 3, color: 0xe0c096 }),
                new THREE.MeshLambertMaterial({ map: cutWoodTexture() }), groundH));
        });
        function bridgeNear(x, z, margin) {
            return !!logBridges && logBridges.some(function (b) {
                return b.near(x, z, margin);
            });
        }
        /** Bridge deck or top of a tall rock under feet at height y, else null. */
        function raisedFloorAt(x, z, y) {
            let floor = vineRocks.floorAt(x, z, y);
            const arch = rockArches.floorAt(x, z, y);
            if (arch !== null && (floor === null || arch > floor)) {
                floor = arch;
            }
            const rock = game.cliffs.crags ? game.cliffs.crags.standAt(x, z, y) : null;
            if (rock !== null && rock > groundH(x, z) && (floor === null || rock > floor)) {
                floor = rock;
            }
            logBridges.forEach(function (b) {
                const deck = b.floorAt(x, z, y);
                if (deck !== null && (floor === null || deck > floor)) {
                    floor = deck;
                }
            });
            return floor;
        }
        /** Top of a stone, stump or lying trunk under feet at height y, else null. */
        function stoneFloorAt(x, z, y) {
            const a = collisionGrid.floorAt(x, z, y), b = stepStones.floorAt(x, z, y);
            return a === null ? b : b === null ? a : Math.max(a, b);
        }
        /* Waterfall mouths: where a river drops into a lake, wet boulders along the
           lip and reeds in the shallows. The falling water is below. */
        function dressFalls() {
            const frng = mulberry(20261224);
            RIVERS.forEach(function (rv) {
                if (rv.dry || !rv.path.length) {
                    return;
                }
                const path = rv.path, end = path[path.length - 1];
                let /** @type {any} */ lk = null;
                LAKES.forEach(function (cand) {
                    if (Math.hypot(end.x - cand.x, end.z - cand.z) < cand.r) {
                        lk = cand;
                    }
                });
                if (!lk) {
                    return;
                }
                const lip = path[Math.max(0, Math.floor(path.length * 0.82))];
                if (lip.bed - end.bed < 3.5) {
                    return;
                }
                const dir = pathDirection(path, path.length - 1);
                const half = end.half || 6;
                /* The boulders below keep the places they had when spray was drawn here. */
                for (let skip = 270; skip > 0; skip--) {
                    frng();
                }
                /* Boulders along the lip and banks, reeds in the shallows. */
                for (let k = 0; k < 16; k++) {
                    const t = 0.78 + frng() * 0.22;
                    const pt = path[Math.min(path.length - 1, Math.floor(path.length * t))];
                    const pd = pathDirection(path, Math.min(path.length - 1, Math.floor(path.length * t)));
                    const side = frng() < 0.5 ? -1 : 1;
                    const off = (pt.half || 6) * (0.95 + frng() * 0.45);
                    const bx = pt.x - pd.z * side * off, bz = pt.z + pd.x * side * off;
                    if (waterDepthAt(bx, bz) < 0.55) {
                        addRock(bx, bz, 0.8 + frng() * 1.5);
                    }
                    if (k % 3 === 0) {
                        const rx = end.x - dir.z * side * half * (1.1 + frng() * 0.7) + dir.x * frng() * 8;
                        const rz = end.z + dir.x * side * half * (1.1 + frng() * 0.7) + dir.z * frng() * 8;
                        const rh = groundH(rx, rz);
                        if (rh > lk.level - 0.7 && rh < lk.level + 1.6) {
                            addReedCluster(rx, rz);
                        }
                    }
                }
            });
        }
        if (!planter.listed) {
            dressFalls();
        }

        /* The rivers as they flow and fall (waterfall.js), with their stones. */
        const riverStones = {
                ground: groundH,
                free: function (x, z, r) {
                    let free = !siteTaken(x, z, r) && !bridgeNear(x, z, r + 2.5) && trailDist(x, z) > 3 + r;
                    collisionGrid.near(x, z, function (c) {
                        if (!c.soft && InselAdventure.CollisionGrid.distance(c, x, z) < r * 0.6) {
                            free = false;
                        }
                    });
                    return free;
                }
            }, riverLook = {
                water: waterLook, ground: groundH, quality: function () {
                    return game.softwareRenderer ? "low" : atmosphere.quality;
                },
                reducedMotion: reducedMotion, wind: { value: new THREE.Vector2(1, 0.4) }, rockMaterial: nature.rockMaterial(0x6f6b62, H(118), { mossScale: 0.45 })
            }, riverGroup = new THREE.Group();
        scene.add(riverGroup);
        riverView = InselAdventure.RiverCourses.view(THREE, {
            courses: riverCourses, group: riverGroup,
            /* The stones lie where they are, also in a bed that fell dry; a new course has none yet. */
            build: function (stations, isNew) {
                return InselAdventure.WaterCourse.create(THREE, InselAdventure.WaterCourse.plan([{ stations: stations }], isNew ? { ground: groundH, free: function () {
                    return false;
                } } : riverStones), Object.assign({ stream: isNew }, riverLook));
            }
        });
        riverCourses.arrange();
        riverView.refresh();
        waterLook.cover(terrain.riverSurface.rivers);
        let riverbedStones = [];
        riverView.shown.forEach(function (made) {
            riverbedStones = riverbedStones.concat(made.course.plan.stones);
        });
        riverbedStones.forEach(function (q, i) {
            addInstance("rock", q.x, q.y, q.z, qEuler(q.tilt, q.turn, q.tilt * 0.6), q.sx, q.sy, q.sz, WET_STONE_COLS[i % WET_STONE_COLS.length]);
        });

        return {
            filledPits, trenches, riverCourses, get riverView() {
                return riverView;
            },
            get fixtures() {
                return fixtures;
            }, set fixtures(value) {
                fixtures = value;
            }, cutWoodTexture, logBridges, bridgeNear, raisedFloorAt,
            stoneFloorAt, riverLook, riverGroup
        };
    }

    InselAdventure.RiverScenery = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.RiverScenery;
    }
})(typeof window !== "undefined" ? window : globalThis);
