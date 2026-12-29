/**
 * Insel Adventure - flowers, grass and tall grass around the player.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(THREE, game) {
        const {
            clamp, lerp, smooth, reducedMotion, D, H, LAKES, VOLCANO, SPAWN, TERRAIN_SIZE, TERRAIN_SEG, TERRAIN_STEP, vnoise, moisture, riverInfo,
            waterLevelAt, waterDepthAt, groundH, groundSlope, scene, atmosphere, siteTaken, models, sheetMaterial, _dummy, _tmpColor, trailDist,
            meadowRng, windTime, addWind, rockNear, everyBuilding, absHours, groundDetail
        } = game;

        function plantCanvas(w, h) {
            const cv = document.createElement("canvas"); cv.width = w; cv.height = h; return cv;
        }
        function finishPlantTex(cv) {
            const t = new THREE.CanvasTexture(cv);
            if (THREE.SRGBColorSpace) {
                t.colorSpace = THREE.SRGBColorSpace;
            }
            t.anisotropy = 4;
            return t;
        }
        const groundSets = [];
        let lastGroundX = 1e9, lastGroundZ = 1e9;
        function addGroundSet(cfg) {
            if (game.softwareRenderer) {
                cfg = Object.assign({}, cfg, { count: Math.ceil(cfg.count * 0.25) });
            }
            const geometry = models.shape("plants/" + cfg.kind);
            const material = geometry.userData.surface === "leaves" ? sheetMaterial() : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
            addWind(material, cfg.wind, cfg.tall, true);
            /* One mesh for each quarter around the player: what lies behind the camera
               is then not drawn at all. */
            const quarters = [0, 1, 2, 3].map(function () {
                const inst = new THREE.InstancedMesh(geometry, material, cfg.count);
                inst.receiveShadow = true;
                inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
                inst.setColorAt(0, _tmpColor.setRGB(1, 1, 1));
                inst.boundingSphere = new THREE.Sphere();
                inst.count = 0;
                scene.add(inst);
                return { inst: inst, box: new THREE.Box3() };
            });
            const items = [];
            for (let i = 0; i < cfg.count; i++) {
                /* Denser near the player, thinner at the wrap-field edge. */
                const v = 0.86 + meadowRng() * 0.24;
                items.push({
                    ox: ((meadowRng() + meadowRng() + meadowRng()) / 1.5 - 1) * cfg.radius,
                    oz: ((meadowRng() + meadowRng() + meadowRng()) / 1.5 - 1) * cfg.radius,
                    s: cfg.size[0] + meadowRng() * (cfg.size[1] - cfg.size[0]),
                    rot: meadowRng() * Math.PI * 2,
                    tint: [v, v * (0.97 + meadowRng() * 0.05), v]
                });
            }
            groundSets.push({ cfg: cfg, quarters: quarters, items: items });
        }
        /* The kinds are in data/meadow.js; nothing of it grows on the slopes of the volcano. */
        InselAdventure.GameData.meadow.forEach(addGroundSet);
        function refreshLocalGround(px, pz) {
            lastGroundX = px; lastGroundZ = pz;
            groundQueue = null;
            const clearings = buildingClearings(), cover = {};
            groundSets.forEach(function (set) {
                refreshGroundSet(set, px, pz, clearings, cover);
            });
        }
        let groundQueue = null;
        const _softAt = {};
        /** The same spread over some frames, kind by kind: plants keep their places, so nobody sees it. */
        function followLocalGround(px, pz) {
            const away = Math.hypot(px - lastGroundX, pz - lastGroundZ);
            if (away > 40) {
                refreshLocalGround(px, pz); return;
            }
            if (!groundQueue && away > 7) {
                lastGroundX = px; lastGroundZ = pz;
                groundQueue = { sets: groundSets.slice(), x: px, z: pz, clearings: buildingClearings(), cover: {} };
            }
            if (!groundQueue) {
                return;
            }
            const q = groundQueue, until = performance.now() + 1.2;
            while (q.sets.length && performance.now() < until) {
                refreshGroundSet(q.sets.shift(), q.x, q.z, q.clearings, q.cover);
            }
            if (!q.sets.length) {
                groundQueue = null;
            }
        }
        function refreshGroundSet(set, px, pz, clearings, cover) {
            const cfg = set.cfg, water = cfg.sea || cfg.pond, moistRange = cfg.moist || [-Infinity, Infinity], period = cfg.radius * 2;
            set.quarters.forEach(function (quarter) {
                quarter.inst.count = 0; quarter.box.makeEmpty();
            });
            /* The ground-detail slider strews more or less: at its middle the
               old density stands, above it the doubled scatter fills in. */
            const density = groundDetail ? Math.max(0, Math.min(1, groundDetail.value / 2)) : 0.5;
            for (let i = 0; i < set.items.length; i++) {
                if ((i + 0.5) / set.items.length > density) {
                    continue;
                }
                const t = set.items[i];
                const wx = t.ox + Math.round((px - t.ox) / period) * period;
                const wz = t.oz + Math.round((pz - t.oz) / period) * period;
                const dist = Math.hypot(wx - px, wz - pz);
                let s = 0, gy = 0;
                if (dist < cfg.radius + 6) {
                    const h = groundH(wx, wz), deep = waterDepthAt(wx, wz);
                    if (water) {
                        if (deep > water[0] && deep < water[1] && !!cfg.sea === (waterLevelAt(wx, wz) < 0.05) &&
                vnoise(wx * cfg.patch[0] + cfg.patch[2], wz * cfg.patch[0] + cfg.patch[2] * 1.7) > cfg.patch[1] &&
                Math.abs(groundH(wx + 1.2, wz) - h) < cfg.slope) {
                            s = Math.min(t.s, deep * 0.8) * clamp((1 - dist / (cfg.radius + 6)) * 3.2, 0.0001, 1);
                            gy = h - 0.03;
                            _tmpColor.fromArray(t.tint);
                        }
                    } else if (cfg.soft) {
                        /* The first of the set stand wherever a little of the ground is theirs. */
                        let share = 0;
                        if (game.shore.softGround && deep < 0.12) {
                            game.shore.softGround.at(wx, wz, _softAt);
                            for (const id in cfg.soft) {
                                share += cfg.soft[id] * smooth(0.25, 0.7, _softAt[id]);
                            }
                        }
                        if ((i + 0.5) / set.items.length < share && Math.abs(groundH(wx + 1.2, wz) - h) < cfg.slope && !(game.oldPaths && game.oldPaths.cover(wx, wz) > 0.2) &&
                !clearings.some(function (c) {
                    return c.covers ? c.covers(wx, wz) : Math.hypot(c.x - wx, c.z - wz) < c.r;
                })) {
                            s = t.s * clamp((1 - dist / (cfg.radius + 6)) * 3.2, 0.0001, 1);
                            gy = h - 0.03;
                            _tmpColor.fromArray(t.tint);
                        }
                    } else if (deep < 0.02 && h > cfg.height[0] && h < H(cfg.height[1])) {
                        const moist = moisture(wx, wz);
                        const ri = riverInfo(wx, wz);
                        const volc = Math.hypot(wx - VOLCANO.x, wz - VOLCANO.z);
                        const patch = vnoise(wx * cfg.patch[0] + cfg.patch[2],
                            wz * cfg.patch[0] + cfg.patch[2] * 1.7);
                        const slopeOK = !cfg.slope ||
              Math.abs(groundH(wx + 1.2, wz) - h) < cfg.slope;
                        const sandOK = h >= 2.7;
                        const inWreck = game.sights.wrecks.some(function (w) {
                            return Math.hypot(w.x - wx, w.z - wz) < 5.4;
                        });
                        let blocked = inWreck || clearings.some(function (c) {
                            return c.covers ? c.covers(wx, wz) : Math.hypot(c.x - wx, c.z - wz) < c.r;
                        }) || game.sights.lava.plan.scorched(wx, wz);
                        if (!blocked && game.shore.softGround) {
                            game.shore.softGround.at(wx, wz, _softAt); blocked = Math.max(_softAt.mud, _softAt.mire, _softAt.bog, _softAt.gravel) > 0.45;
                        }
                        if (!blocked && cfg.forest) {
                            sampleGround(wx, wz, cover); blocked = cover.forest < cfg.forest;
                        }
                        if (!blocked && moist > moistRange[0] && moist < moistRange[1] && patch > cfg.patch[1] &&
                volc > D(380) && slopeOK && sandOK &&
                !(ri && ri.dist < cfg.river)) {
                            s = t.s * clamp((1 - dist / (cfg.radius + 6)) * 3.2, 0.0001, 1);
                            if (h < 2.7) {
                                s *= 0.75;
                            }
                            gy = h - 0.03;
                            _tmpColor.fromArray(t.tint);
                            if (cfg.tinted) {
                                /* Lush green in moist hollows, straw-like in dry spots. */
                                let dryness = clamp(0.5 - moist * 0.75, 0, 1);
                                if (h < 2.7) {
                                    dryness = Math.max(dryness, 0.85);
                                }
                                if (h > 70) {
                                    dryness = clamp(dryness + (h - 70) * 0.012, 0, 1);
                                }
                                _tmpColor.setRGB(
                                    lerp(0.80, 1.28, dryness),
                                    lerp(1.02, 1.14, dryness),
                                    lerp(0.76, 0.60, dryness));
                            }
                        }
                    }
                }
                if (!s) {
                    continue;
                }
                _dummy.position.set(wx, gy, wz);
                _dummy.rotation.set(0, t.rot, 0);
                _dummy.scale.set(s, s, s);
                _dummy.updateMatrix();
                const quarter = set.quarters[(wx < px ? 0 : 1) + (wz < pz ? 0 : 2)];
                quarter.box.expandByPoint(_dummy.position);
                quarter.inst.setMatrixAt(quarter.inst.count, _dummy.matrix);
                quarter.inst.setColorAt(quarter.inst.count++, _tmpColor);
            }
            /* Only plants that really grow here are drawn. */
            set.quarters.forEach(function (quarter) {
                const inst = quarter.inst;
                inst.visible = inst.count > 0;
                if (!inst.visible) {
                    return;
                }
                quarter.box.getBoundingSphere(inst.boundingSphere);
                inst.boundingSphere.radius += 5;   // height of the largest plants, sway
                /* Only what is used goes to the graphics card. */
                [inst.instanceMatrix, inst.instanceColor].forEach(function (values) {
                    values.clearUpdateRanges();
                    values.addUpdateRange(0, inst.count * values.itemSize);
                    values.needsUpdate = true;
                });
            });
        }

        /** Colour and cover (meadow, grit, forest) of the ground between the vertices. */
        function groundSkin(x, z) {
            const gx = clamp((x + TERRAIN_SIZE / 2) / TERRAIN_STEP, 0, TERRAIN_SEG - 0.001), gz = clamp((z + TERRAIN_SIZE / 2) / TERRAIN_STEP, 0, TERRAIN_SEG - 0.001);
            const ix = Math.floor(gx), iz = Math.floor(gz), row = TERRAIN_SEG + 1, a = (iz * row + ix) * 3, b = a + row * 3, out = [];
            [game.groundColors, game.groundAttrs].forEach(function (values) {
                for (let k = 0; k < 3; k++) {
                    out.push(lerp(lerp(values[a + k], values[a + 3 + k], gx - ix), lerp(values[b + k], values[b + 3 + k], gx - ix), gz - iz));
                }
            });
            return out;
        }
        /** The ground with the banks of the old paths. */
        function bankedGroundH(x, z) {
            return game.oldPaths.groundAt(x, z);
        }
        /* ================= Grass blades ================= */
        /** Ground colour and cover between the terrain vertices. */
        function sampleGround(x, z, out) {
            let fx = clamp((x + TERRAIN_SIZE / 2) / TERRAIN_STEP, 0, TERRAIN_SEG - 0.001);
            let fz = clamp((z + TERRAIN_SIZE / 2) / TERRAIN_STEP, 0, TERRAIN_SEG - 0.001);
            const ix = Math.floor(fx), iz = Math.floor(fz), row = TERRAIN_SEG + 1, a = (iz * row + ix) * 3, b = a + row * 3;
            fx -= ix; fz -= iz;
            function at(values, k) {
                return lerp(lerp(values[a + k], values[a + 3 + k], fx), lerp(values[b + k], values[b + 3 + k], fx), fz);
            }
            out.r = at(game.groundColors, 0); out.g = at(game.groundColors, 1); out.b = at(game.groundColors, 2);
            out.meadow = at(game.groundAttrs, 0); out.forest = at(game.groundAttrs, 2);
            /* Knee-high in some patches, short in others. */
            out.tall = smooth(-0.35, 0.6, vnoise(x * 0.045 + 3.1, z * 0.045 + 8.7));
            /* Marram grass in small clumps on the upper beach. */
            out.dune = 0;
            if (waterDepthAt(x, z) > 0.02 || game.sights && game.sights.lava.plan.singed(x, z) || game.resources.nodeCells && game.resources.nodeCovers(x, z) || game.places && game.places.bare(x, z) || rockNear(x, z, -0.6) || game.cliffs.crags && game.cliffs.crags.covers(x, z, groundH(x, z), 0.15) || game.riverside.bridgeNear(x, z, 0.1)) {
                out.meadow = 0; return;
            }
            if (at(game.groundAttrs, 1) > 0.3 && out.meadow < 0.6) {
                const h = groundH(x, z), ri = h > 3 ? riverInfo(x, z) : null;
                /* Clumps between the stones, thicker away from the middle of a trail. */
                if (ri) {
                    out.dune = ri.dist < 5 || waterDepthAt(x, z) > 0 ? 0
                        : smooth(0.35, 0.6, vnoise(x * 0.24 + 20, z * 0.24) + smooth(6, 22, ri.dist) * 0.7) * 0.8;
                } else if (h > 1.3 && h < 3) {
                    out.dune = smooth(0.42, 0.62, vnoise(x * 0.30 + 40, z * 0.30)) * smooth(-0.1, 0.4, vnoise(x * 0.03, z * 0.03 + 60));
                }
            }
        }
        /* ================= Fields of tall grass ================= */
        const TALL = InselAdventure.GameData.planting.tallGrass;
        /** 0 at the first end of a pair in the data, 1 at the second. */
        function full(pair, value) {
            return smooth(pair[0], pair[1], value);
        }
        /**
         * How much tall grass belongs to a spot, 0..1: wide patches in open, gentle
         * country below the mountains, most of them near rivers and lakes.
         */
        function tallGrassAt(x, z, cover) {
            const patch = vnoise(x * TALL.patch.large + 91.3, z * TALL.patch.large + 17.9) + TALL.patch.share * vnoise(x * TALL.patch.small + 5.7, z * TALL.patch.small + 33.1);
            if (patch + TALL.wet < TALL.patch.from[0]) {
                return 0;
            }
            const h = groundH(x, z);
            if (h < TALL.height[0] || h > H(TALL.height[1])) {
                return 0;
            }
            const ri = riverInfo(x, z);
            let wet = ri && !ri.dry ? full(TALL.river, ri.dist) : 0;
            LAKES.forEach(function (lk) {
                wet = Math.max(wet, full(TALL.lake, Math.hypot(x - lk.x, z - lk.z) - lk.r));
            });
            let amount = full(TALL.patch.from, patch + wet * TALL.wet);
            if (amount <= 0) {
                return 0;
            }
            amount *= full(TALL.start, Math.hypot(x - SPAWN.x, z - SPAWN.z)) * full(TALL.trail, trailDist(x, z)) * full(TALL.slope, groundSlope(x, z));
            if (amount <= 0 || siteTaken(x, z, 3) || Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r * TALL.volcano) {
                return 0;
            }
            sampleGround(x, z, cover || (cover = {}));
            return amount * full(TALL.meadow, cover.meadow) * full(TALL.forest, cover.forest);
        }
        /** 0 lush green .. 1 straw. */
        function tallGrassDryness(x, z) {
            return clamp(0.55 - moisture(x, z) * 0.7 + 0.35 * vnoise(x * 0.02 + 8, z * 0.02 + 61), 0.05, 1);
        }
        /* One grass: the field is the height everywhere. Tall patches stand
           up to its full height, ordinary meadow is the same grass at ankle height,
           so the sickle works wherever grass grows. */
        function grassFieldAt(/** @type {number} */ x, /** @type {number} */ z) {
            const tall = tallGrassAt(x, z), /** @type {any} */ cover = {};
            sampleGround(x, z, cover);
            return Math.max(tall, (cover.meadow || 0) * 0.08);
        }
        const tallGrass = new InselAdventure.TallGrass(grassFieldAt);
        function buildingClearings() {
            if (!game.entities) {
                return [];
            }   // first planting happens before any building exists
            let /** @type {any[]} */ list = [];
            game.entities.with(InselAdventure.Abilities.Hollow).forEach(function (/** @type {any} */ e) {
                list.push({ x: e.x, z: e.z, r: e.get(InselAdventure.Abilities.Hollow).settings.grass });
            });
            game.entities.with(InselAdventure.Abilities.Placement).forEach(function (/** @type {any} */ e) {
                const { grass, area } = e.get(InselAdventure.Abilities.Placement).settings, c = Math.cos(e.rot), s = Math.sin(e.rot);
                list.push(area ? { x: e.x, z: e.z, r: 2 * Math.max(area[0], area[1]), covers: function (/** @type {number} */ x, /** @type {number} */ z) {
                    const dx = x - e.x, dz = z - e.z;
                    return Math.abs(dx * c - dz * s) < area[0] + grass && Math.abs(dx * s + dz * c) < area[1] + grass;
                } } : { x: e.x, z: e.z, r: grass });
            });
            game.fields.farm.cells.forEach(function (c) {
                const half = InselAdventure.Farm.CELL / 2 + 0.05;
                list.push({ x: c.x, z: c.z, r: half, covers: function (x, z) {
                    return Math.abs(x - c.x) < half && Math.abs(z - c.z) < half;
                } });
            });
            if (game.parts) {
                game.parts.footprints(function (x, z, covers) {
                    list.push({ x: x, z: z, r: 2.4, covers: covers });
                });
            }
            /* What lies about at a place is not to vanish under ferns. */
            if (game.places) {
                list = list.concat(game.places.glades);
            }
            /* Nothing is left standing where a trench runs or its earth lies. */
            if (game.riverside.trenches.size) {
                list.push({ x: 0, z: 0, r: 1e9, covers: function (x, z) {
                    return Math.abs(game.riverside.trenches.depthAt(x, z)) > 0.04;
                } });
            }
            return list;
        }
        let grassBuildings = 0;
        function updateGrass() {
            /* One more building stands next to the player; other changes (loading,
               restarting) can be anywhere. */
            const now = everyBuilding().length + game.parts.version + game.fields.farm.changes;
            const built = now === grassBuildings + 1;
            if (built) {
                grass.refresh(game.S.px, game.S.pz, 12); tallGrassView.refresh(game.S.px, game.S.pz, 12);
            } else if (now !== grassBuildings) {
                grass.refresh(); tallGrassView.refresh();
            }
            if (now !== grassBuildings) {
                lastGroundX = 1e9; game.forage.refresh();
            }   // replant the flowers too
            grassBuildings = now;
            /* One of the two plants per frame, so walking never costs both. */
            grass.update(game.S.px, game.S.py, game.S.pz, built);
            if (built || !grass.queued) {
                tallGrassView.update(game.S.px, game.S.py, game.S.pz, built);
            } else {
                tallGrassView.follow(game.S.px, game.S.py, game.S.pz);
            }
            game.fields.farmView.update(game.S.px, game.S.pz, absHours());
        }
        /* No grass inside boats, buildings and camps. */
        function grassClearings(x, z, r) {
            return game.sights.wrecks.map(function (w) {
                return { x: w.x, z: w.z, r: 4.4 };
            })
                .concat(buildingClearings()).filter(function (c) {
                    return Math.hypot(c.x - x, c.z - z) < c.r + r;
                });
        }
        const grass = new InselAdventure.GroundCover.Grass(THREE, scene, {
            /* Little grows in the shade of tall grass. */
            sample: function (x, z, out) {
                sampleGround(x, z, out); if (out.meadow > 0) {
                    out.meadow *= (1 - 0.72 * tallGrassAt(x, z)) * (1 - 0.8 * game.oldPaths.cover(x, z));
                } out.grown = typeof game.S === "undefined" || !game.S ? 1 : tallGrass.grown(x, z, absHours());
            },
            heightAt: bankedGroundH, wind: windTime, sway: reducedMotion ? 0.3 : 1,
            quality: atmosphere.quality, software: game.softwareRenderer, clearings: grassClearings
        });
        const tallGrassView = new InselAdventure.GroundCover.Grass(THREE, scene, {
            tallGrass: true, height: InselAdventure.WildAbilities.CoversMeadows.here.height, heightAt: bankedGroundH, wind: windTime, sway: reducedMotion ? 0.12 : 0.4,
            quality: atmosphere.quality, software: game.softwareRenderer, clearings: grassClearings,
            sample: function (x, z, out) {
                out.meadow = out.forest = out.dune = out.tall = 0;
                out.high = tallGrassAt(x, z);
                if (out.high) {
                    out.high *= 1 - game.oldPaths.cover(x, z);
                }
                if (!out.high) {
                    return;
                }
                out.grown = typeof game.S === "undefined" || !game.S ? 1 : tallGrass.grown(x, z, absHours());
                out.dry = tallGrassDryness(x, z);
            }
        });

        return {
            plantCanvas, finishPlantTex, get lastGroundX() {
                return lastGroundX;
            }, set lastGroundX(value) {
                lastGroundX = value;
            }, refreshLocalGround,
            followLocalGround, groundSkin, bankedGroundH, sampleGround, tallGrassAt, tallGrassDryness, tallGrass, updateGrass, grassClearings, grass,
            tallGrassView
        };
    }

    InselAdventure.Meadow = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Meadow;
    }
})(typeof window !== "undefined" ? window : globalThis);
