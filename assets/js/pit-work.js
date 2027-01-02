/**
 * Insel Adventure - the shovel: pits, planting, wells of ground water, trenches,
 * dams and what is harvested from a planted pit.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(THREE, game) {
        const {
            lava, config, terrain, LAKES, moisture, riverInfo, waterLevelAt, waterDepthAt, coastDist, groundH, groundSlope,
            shoreDistance, palmHabitatAt, camera, tire, models, groundTex, pitUniform, pitMouths, siteTaken, updateGroundTiles, waterLook,
            collisionGrid, addCollider, forestStreamer, treeRegistry,
            boulders, groundSkin, grass, tallGrassView, forage, ITEMS, nodeCovers, rockNear, trenches, riverCourses,
            bridgeNear, raisedFloorAt, softGround, controlHeading, places, S, parts, sfx, equipTool, toast, refreshHUD, bumpChip,
            isPlantedAppleHole, plantedAppleTree, applesLeft, showApples, shakeAppleTree, beginAction, absHours, chipBurst, farm, tooTiredFor,
            discoverItem
        } = game;

        /* ================= Dug pits: plant, dig for water, fill in =================
           Digging a hole only digs it - no planting prompt follows. Pressing
           the action at an open pit opens its menu (openPitMenu), where
           the player chooses: put a fruit in and cover it with soil (apple
           tree, berry bush, or a palm in the beach band), dig deeper for
           groundwater (a small seep that refills slowly, weaker than a
           built well), fill the pit in again - which leaves a permanent
           brown patch of loose earth where it was - or leave the hole as
           it is. Rules live in InselAdventure.PitRules; this layer measures the site
           and shows the result. */
        const { Growth, Hollow, Seep } = InselAdventure.Abilities;
        /** The young shoot, read when the first fruit is planted. @type {any} */
        let seedlingShape = null;
        /** Everything that was dug. @returns {any[]} */
        function holes() {
            return game.entities.with(Hollow);
        }
        /* ---------- What the abilities of a hole (abilities/hollow.js, growth.js) need of the game ---------- */
        /** How deep the hollow is, 1 for the first stage, as far as the sea allows. @param {any} hollow */
        function depthScale(hollow) {
            return Math.min(wantedDepth(hollow), Math.max(0.5, (hollow.entity.group.position.y - 0.15) / InselAdventure.PitModel.DEPTH));
        }
        /** @param {any} hollow */
        function wantedDepth(hollow) {
            return 1 + (hollow.depth - 1) * 0.45;
        }
        /** @param {any} hollow */
        function reachesSea(hollow) {
            return wantedDepth(hollow) > depthScale(hollow);
        }
        /** The hollow with its heap, the mound over something planted or the flat patch. @param {any} hollow */
        function hollow(hollow) {
            const e = hollow.entity, y = e.group.position.y;
            return InselAdventure.PitModel.create(THREE, {
                shapes: e.shapes,
                seed: Math.round(e.x * 10) * 7919 + Math.round(e.z * 10),
                side: hollow.side,
                origin: { x: e.x, y: y, z: e.z },
                loose: pitInLoose(e) ? { material: game.groundMaterial, skin: groundSkin, soft: function (/** @type {number} */ x, /** @type {number} */ z) {
                    return softGround.at(x, z);
                }, relief: game.reliefAt, textures: groundTex } : null,
                patch: hollow.filled,
                depthScale: depthScale(hollow),
                groundAt: function (/** @type {number} */ dx, /** @type {number} */ dz) {
                    return groundH(e.x + dx, e.z + dz) - y;
                }
            }, !hollow.open);
        }
        /** @param {any} model */
        function dropModel(model) {
            model.children.forEach(function (/** @type {any} */ mesh) {
                mesh.geometry.dispose();
            });
        }
        /** Water in a hollow. @param {number} level 0 to 1 @param {number} scale */
        function pool(level, scale) {
            return InselAdventure.PitModel.waterSurface(THREE, level, scale);
        }
        function shoot() {
            return InselAdventure.PitModel.seedling(THREE, seedlingShape = seedlingShape || models.shape("plants/seedling"));
        }
        const planted = InselAdventure.PlantedModels.create(THREE, game);
        /** What grew from a fruit. @param {any} growth @param {boolean} bears */
        function plant(growth, bears) {
            return planted[growth.info.grows](growth, growth.scale * config.treeScale, bears);
        }
        /** @param {any} hole @param {number} radius */
        function trunk(hole, radius) {
            return addCollider(hole.x, hole.z, radius * config.treeScale, true);
        }
        /** Apples left on the tree in this hole; null where fruit does not hang one by one. @param {any} hole */
        function hanging(hole) {
            return isPlantedAppleHole(hole) ? applesLeft(plantedAppleTree(hole)) : null;
        }
        /** @param {any} hole */
        function showFruit(hole) {
            if (isPlantedAppleHole(hole)) {
                showApples(plantedAppleTree(hole));
            }
        }
        /** A hole is gone. @param {any} hole */
        function forget(hole) {
            if (S.nearHole === hole) {
                S.nearHole = null;
            }
            if (S.nearAction && S.nearAction.hole === hole) {
                S.nearAction = null;
            }
        }
        /** Sand or gravel instead of soil under grass or leaves? */
        function pitInLoose(hole) {
            return groundSkin(hole.x, hole.z)[3] < 0.45 && softGround.at(hole.x, hole.z).mud < 0.3;
        }
        /* Tell the ground shader which open pits are close enough to be seen. */
        let pitCheck = { x: 1e9, z: 1e9, count: -1 };
        function updatePitCutouts(force) {
            if (!force && holes().length === pitCheck.count && Math.hypot(S.px - pitCheck.x, S.pz - pitCheck.z) < 4) {
                return;
            }
            pitCheck = { x: S.px, z: S.pz, count: holes().length };
            const open = holes().filter(function (h) {
                return h.get(Hollow).model && h.get(Hollow).open;
            }).sort(function (a, b) {
                return Math.hypot(a.x - S.px, a.z - S.pz) - Math.hypot(b.x - S.px, b.z - S.pz);
            });
            pitUniform.value.forEach(function (slot, i) {
                const h = open[i];
                if (h) {
                    slot.set(h.x, h.z, h.get(Hollow).model.userData.outline[0], h.get(Hollow).model.userData.outline[1]);
                } else {
                    slot.set(1e7, 1e7, 0, 0);
                }
                const mouth = h ? h.get(Hollow).model.userData.mouth : [0, 0, 1];
                pitMouths.value[i].set(mouth[0], mouth[1], mouth[2], 0);
            });
        }
        /** A stroke of the shovel throws earth out of a new hole. @param {any} hollow */
        function thrown(hollow) {
            const e = hollow.entity, mouth = hollow.model.userData.mouth;
            chipBurst(e.x + mouth[0], groundH(e.x, e.z) + 0.2, e.z + mouth[1], 0x5d4226, 10, 2.2, 2.6);
        }
        /** Time has passed: water rises, plants grow. */
        function updatePlanted() {
            holes().forEach(function (hole) {
                hole.emit("later");
            });
        }
        /** Does anything in a list stand closer to a spot than a distance? */
        function anyNear(list, spot, distance) {
            return list.some(function (o) {
                return Math.hypot(spot.x - o.x, spot.z - o.z) < distance;
            });
        }
        /** Where the tool reaches the ground without taking a step. */
        function digSpot(move) {
            const ahead = InselAdventure.PlayerAnimation.reachFor(move || "dig", 0).distance;
            const heading = controlHeading();
            return { x: S.px + Math.sin(heading) * ahead, z: S.pz + Math.cos(heading) * ahead };
        }
        const DIG_BLOCK_REASONS = {
            stump: phrase("pitWork.treeStumpWay"),
            lying: phrase("pitWork.fallenTreeWay"),
            tree: phrase("pitWork.treeWay"),
            building: phrase("pitWork.buildingWay"),
            rock: phrase("pitWork.rockWay"),
            pit: phrase("pitWork.alreadyHole"),
            patch: phrase("pitWork.digRightPatchBrown"),
            planted: phrase("pitWork.plantedHere")
        };
        /**
         * Everything a new pit must not overlap, as PitRules obstacles. A trench takes pits and
         * patches in (trench), only where something is planted nobody digs.
         * @param {{ x: number, z: number }} spot @param {any} [ignoreHole] @param {boolean} [trench]
         */
        function digObstacles(spot, ignoreHole, trench) {
            const /** @type {any[]} */ list = [];
            holes().forEach(function (hole) {
                const hollow = hole.get(Hollow);
                if (hole === ignoreHole || hollow.level) {
                    return;
                }
                if (hollow.covered) {
                    list.push({ kind: "planted", x: hole.x, z: hole.z, r: 1.25 });
                } else if (hollow.filled && !trench) {
                    list.push({ kind: "patch", x: hole.x, z: hole.z, r: 0.95, allow: 1.25 });
                } else if (!trench) {
                    list.push({ kind: "pit", x: hole.x, z: hole.z, r: 1.25 });
                }
            });
            /* Stumps and lying trunks of felled trees, deadwood, rocks,
               buildings and standing detailed trees all carry colliders. */
            collisionGrid.near(spot.x, spot.z, function (c) {
                if (c.soft) {
                    return;
                }
                if (ignoreHole && c === ignoreHole.get(Growth).collider) {
                    return;
                }
                const kind = c.rock ? "rock" : c.built ? "building"
                    : c.fallen ? (c.ax != null ? "lying" : "stump") : "tree";
                list.push({ kind: kind, x: c.x, z: c.z, r: c.r,
                    ax: c.ax, az: c.az, bx: c.bx, bz: c.bz });
            });
            /* Standing streamed trees (detailed ones came via colliders). */
            forestStreamer.entriesNear(spot.x, spot.z, 10).forEach(function (entry) {
                list.push({ kind: "tree", x: entry.x, z: entry.z, r: entry.r });
            });
            /* Felled streamed trees whose chunk is not loaded still have
               their stump (and lying trunk) in the world. */
            forestStreamer.felled.forEach(function (info, id) {
                if (info._cand === undefined) {
                    const g = id.split(":");
                    info._cand = forestStreamer.candidateAt(Number(g[0]), Number(g[1]));
                }
                const cand = info._cand;
                if (!cand || Math.abs(cand.x - spot.x) > cand.height + 4 ||
            Math.abs(cand.z - spot.z) > cand.height + 4) {
                    return;
                }
                list.push({ kind: "stump", x: cand.x, z: cand.z,
                    r: Math.max(0.18, cand.height * 0.022) });
                if (info.dir != null && info.segs !== 0) {
                    list.push({ kind: "lying", x: cand.x, z: cand.z,
                        r: Math.max(0.14, cand.height * 0.016),
                        ax: cand.x + Math.sin(info.dir) * 0.5,
                        az: cand.z + Math.cos(info.dir) * 0.5,
                        bx: cand.x + Math.sin(info.dir) * cand.height * 0.75,
                        bz: cand.z + Math.cos(info.dir) * cand.height * 0.75 });
                }
            });
            treeRegistry.forEach(function (tree) {
                if (tree.felled && !tree.removed &&
            Math.abs(tree.x - spot.x) < 8 && Math.abs(tree.z - spot.z) < 8) {
                    list.push({ kind: "stump", x: tree.x, z: tree.z,
                        r: tree.collider ? tree.collider.r : 0.3 });
                }
            });
            game.entities.with(InselAdventure.Abilities.Placement).forEach(function (/** @type {any} */ e) {
                const { pit, area } = e.get(InselAdventure.Abilities.Placement).settings;
                list.push(area ? { kind: "building", x: e.x, z: e.z, rot: e.rot, hw: area[0] + pit, hd: area[1] + pit } : { kind: "building", x: e.x, z: e.z, r: pit });
            });
            boulders.forEach(function (b) {
                if (b.hitsLeft > 0) {
                    list.push({ kind: "rock", x: b.x, z: b.z, r: b.s + 0.25 });
                }
            });
            return list;
        }
        /**
         * Why digging here is impossible, in standard German, or null.
         * opts.obstaclesOnly skips terrain (for save cleanup, where the
         * pit was dug legally and only overlaps matter), opts.trench lets
         * pits and patches be: a trench takes them in.
         */
        function digBlockReason(spot, opts) {
            opts = opts || {};
            if (parts.near(spot.x, spot.z, 1.2)) {
                return phrase("pitWork.buildingStands");
            }
            if (farm.spotAt(spot.x, spot.z).cell) {
                return phrase("pitWork.field");
            }
            if (!opts.obstaclesOnly && trenches.near(spot.x, spot.z, 1.5)) {
                return phrase("pitWork.alreadyTrench");
            }
            if (!opts.obstaclesOnly && !opts.field && groundMoved(spot)) {
                return phrase("pitWork.looseHeap");
            }
            if (!opts.obstaclesOnly) {
                if (S.swimming) {
                    return opts.field ? phrase("pitWork.cannotMakeFieldWater") : phrase("pitWork.cantDigWater");
                }
                if (coastDist(spot.x, spot.z) > 0.99 ||
            groundH(spot.x, spot.z) < waterLevelAt(spot.x, spot.z) + 0.5) {
                    return opts.field ? phrase("pitWork.groundTooWetField") : phrase("pitWork.groundTooWetDig");
                }
                if (groundSlope(spot.x, spot.z) > 0.65) {
                    return opts.field ? phrase("pitWork.tooSteepField") : phrase("pitWork.groundTooSteepDig");
                }
                const ri = riverInfo(spot.x, spot.z);
                /* Dry bank inside a lake disc is diggable (and clay-rich); only
                   ground at or below the lake surface is too wet. */
                const lakeWet = LAKES.some(function (lk) {
                    return InselAdventure.MathUtils.inLake(lk, spot.x, spot.z) &&
            groundH(spot.x, spot.z) < lk.level + 0.5;
                });
                if ((ri && !ri.dry && ri.dist < 9) || lakeWet || waterDepthAt(spot.x, spot.z) > 0.02) {
                    return phrase("pitWork.tooCloseWaterLook");
                }
                const soft = softGround.at(spot.x, spot.z);
                if (Math.max(soft.mire, soft.bog) > 0.4) {
                    return phrase("pitWork.swampEveryHoleFills");
                }
                if (rockNear(spot.x, spot.z, 1.4) || game.crags.near(spot.x, spot.z, 1.4)) {
                    return DIG_BLOCK_REASONS.rock;
                }
                if (bridgeNear(spot.x, spot.z, 1)) {
                    return phrase("pitWork.cantDigUnderBridge");
                }
            }
            const kind = InselAdventure.PitRules.digBlock(spot, digObstacles(spot, opts.ignoreHole, opts.trench));
            return kind ? DIG_BLOCK_REASONS[kind] : null;
        }
        /** What the shovel does; G, X or its key pressed again takes the next. */
        const SHOVEL_MODES = [
            { name: phrase("pitWork.digHole"), told: phrase("pitWork.shovelDigHole") },
            { name: phrase("pitWork.digTrench"), told: phrase("pitWork.shovelDigTrenchWater") },
            { name: phrase("pitWork.pileUpEarth"), told: phrase("pitWork.shovelPileUpEarth") }
        ];
        let shovelMode = 0;
        /** How high a dam can grow here: a little above the water, or null where none can stand. */
        function damTop(spot) {
            const surface = terrain.riverSurface, there = surface.locate(spot.x, spot.z, 2.2) || riverCourses.inStream(spot.x, spot.z, 1) && surface.nearest(surface.grid, spot.x, spot.z, 2);
            if (!there || there.level < 0.6 || LAKES.some(function (l) {
                return InselAdventure.MathUtils.inLake(l, spot.x, spot.z) && terrain.naturalHeightAt(spot.x, spot.z) < l.level;
            })) {
                return null;
            }
            return there.level + 0.45;
        }
        function heapUnder(spot) {
            return trenches.depthAt(spot.x, spot.z) < -0.05;
        }
        const { PITS } = InselAdventure.Trenches;
        /** Was the ground under a pit dug away or heaped up? Its model stands on the ground as it was. @param {{ x: number, z: number }} spot */
        function groundMoved(spot) {
            return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(function (to) {
                return Math.abs(trenches.depthAt(spot.x + to[0] * PITS.around, spot.z + to[1] * PITS.around)) > PITS.moved;
            });
        }
        /** Pits with nothing planted that a stroke here reaches, patches too; the nearest first. @param {{ x: number, z: number }} spot @param {number} reach */
        function pitsAt(spot, reach) {
            const far = function (/** @type {any} */ hole) {
                return Math.hypot(hole.x - spot.x, hole.z - spot.z);
            };
            return holes().filter(function (hole) {
                const hollow = hole.get(Hollow); return !hollow.level && !hollow.covered && far(hole) < reach;
            }).sort(function (a, b) {
                return far(a) - far(b);
            });
        }
        /** The open pit that a shovel of earth thrown here falls into, or null. @param {{ x: number, z: number }} spot */
        function pitToFill(spot) {
            return pitsAt(spot, PITS.fills).find(function (hole) {
                return hole.get(Hollow).open;
            }) || null;
        }
        /** A trench is dug into pits: they become part of it, as deep as they were. Returns the cells. @param {{ x: number, z: number }} spot @param {Set<number>} changed */
        function joinPits(spot, changed) {
            let told = "";
            pitsAt(spot, PITS.joins).forEach(function (hole) {
                const hollow = hole.get(Hollow);
                if (hollow.open) {
                    told = hole.get(Seep).sips() !== null ? phrase("pitWork.pitJoinsWater") : told || phrase("pitWork.pitJoins");
                    trenches.sink(hole.x, hole.z, InselAdventure.PitModel.DEPTH * depthScale(hollow)).forEach(function (key) {
                        changed.add(key);
                    });
                }
                hollow.vanish();
            });
            if (told) {
                toast(told);
            }
        }
        /** Where the ground was dug away or heaped up, no pit and no patch is left standing in the air. */
        function clearPits() {
            holes().forEach(function (hole) {
                const hollow = hole.get(Hollow);
                if (!hollow.covered && !hollow.level && groundMoved(hole)) {
                    hollow.vanish();
                }
            });
        }
        /** Earth flies where the shovel strikes. @param {{ x: number, z: number }} spot */
        function crumble(spot) {
            chipBurst(spot.x, groundH(spot.x, spot.z) + 0.35, spot.z, crumbColor(spot.x, spot.z), 18, 2.6, 2.4);
        }
        /** One shovel of earth and the pit is gone: the ground is as it was before. @param {any} hole @param {any} digs */
        function levelPit(hole, digs) {
            const losesWater = hole.get(Seep).sips() !== null;
            tire(digs.settings.trench.stamina);
            hole.get(Hollow).vanish();
            crumble(hole);
            grass.renew(hole.x, hole.z, PITS.grass); tallGrassView.renew(hole.x, hole.z, PITS.grass);
            toast(losesWater ? phrase("pitWork.pitLevelWater") : phrase("pitWork.pitLevel"));
            game.saving.saveGame("action");
        }
        /** Why no trench can be dug or filled in here, or null. */
        function trenchBlockReason(spot, filling) {
            if (filling) {
                if (pitToFill(spot)) {
                    return null;
                }
                if (trenches.near(spot.x, spot.z, InselAdventure.Trenches.BLADE * 0.8) && !riverCourses.inStream(spot.x, spot.z, 0)) {
                    return null;
                }
                if (bridgeNear(spot.x, spot.z, 2)) {
                    return phrase("pitWork.cantPileUpEarth");
                }
                if (S.swimming) {
                    return phrase("pitWork.waterTooDeepDam");
                }
                if (damTop(spot) === null) {
                    return phrase("pitWork.canOnlyPileUp");
                }
                if (trenches.full) {
                    return phrase("pitWork.cantMoveAnyMore");
                }
                if (holes().some(function (hole) {
                    return hole.get(Hollow).covered && Math.hypot(hole.x - spot.x, hole.z - spot.z) < PITS.planted;
                })) {
                    return DIG_BLOCK_REASONS.planted;
                }
                return groundH(spot.x, spot.z) > damTop(spot) - 0.06 ? phrase("pitWork.damWontGetAny") : null;
            }
            if (heapUnder(spot)) {
                return null;
            }
            if (places.floorAt(S.px, S.pz, S.py) !== null || raisedFloorAt(S.px, S.pz, S.py) !== null) {
                return phrase("pitWork.noSoil");
            }
            /* As long as one could stand in the water, one can dig in it, also on where the own trench has let it in: how deep that is dug does not count. */
            if (S.swimming || terrain.waterDepthAt(spot.x, spot.z) - Math.max(0, trenches.depthAt(spot.x, spot.z)) > InselAdventure.GameData.movement.swim.depth.begins) {
                return phrase("pitWork.cantDigWaterDeep");
            }
            if (trenches.full) {
                return phrase("pitWork.cantDigAnyMore");
            }
            if (terrain.naturalHeightAt(spot.x, spot.z) < 0.6) {
                return phrase("pitWork.closeSeaEveryTrench");
            }
            if (trenches.depthAt(spot.x, spot.z) > InselAdventure.Trenches.MAX_DEPTH - 0.08) {
                return phrase("pitWork.cantGoAnyDeeper");
            }
            const e = 1.4, x = spot.x, z = spot.z;
            if (Math.hypot(terrain.naturalHeightAt(x + e, z) - terrain.naturalHeightAt(x - e, z), terrain.naturalHeightAt(x, z + e) - terrain.naturalHeightAt(x, z - e)) > 0.65 * 2 * e) {
                return phrase("pitWork.groundTooSteepDig");
            }
            if (rockNear(x, z, 1.4) || game.crags.near(x, z, 1.4)) {
                return DIG_BLOCK_REASONS.rock;
            }
            if (bridgeNear(x, z, 1)) {
                return phrase("pitWork.cantDigUnderBridge");
            }
            if (siteTaken(x, z, 1)) {
                return phrase("pitWork.oldStonesGround");
            }
            const why = digBlockReason(spot, { obstaclesOnly: true, trench: true });
            if (why) {
                return why;
            }
            let taken = nodeCovers(x, z);
            collisionGrid.near(x, z, function (c) {
                if (InselAdventure.CollisionGrid.distance(c, x, z) < 0.7) {
                    taken = true;
                }
            });
            return taken ? phrase("pitWork.somethingLyingGrowingWay") : null;
        }
        /** To which side the earth of a stroke is thrown: to the right, but where some lies already, on that side; null where it finds no place. @param {{ x: number, z: number }} spot */
        function throwTo(spot) {
            const far = Math.hypot(spot.x - S.px, spot.z - S.pz) || 1, ahead = { x: (spot.x - S.px) / far, z: (spot.z - S.pz) / far };
            const sides = [{ x: -ahead.z, z: ahead.x }, { x: ahead.z, z: -ahead.x }].filter(function (side) {
                return takesEarth(spot.x + side.x * InselAdventure.Trenches.ASIDE, spot.z + side.z * InselAdventure.Trenches.ASIDE);
            });
            return sides.filter(function (side) {
                return trenches.walled(spot.x + side.x * InselAdventure.Trenches.ASIDE, spot.z + side.z * InselAdventure.Trenches.ASIDE, 1);
            })[0] || sides[0] || null;
        }
        /** Can loose earth lie here without burying something? @param {number} x @param {number} z */
        function takesEarth(x, z) {
            if (trenches.near(x, z, 0.7) || terrain.naturalWaterAt(x, z) > 0 || riverCourses.inStream(x, z, 0.5) || terrain.naturalHeightAt(x, z) < 0.3) {
                return false;
            }
            if (rockNear(x, z, 0.9) || game.crags.near(x, z, 0.9) || bridgeNear(x, z, 1.2) || siteTaken(x, z, 1) || nodeCovers(x, z)) {
                return false;
            }
            return !digBlockReason({ x: x, z: z }, { obstaclesOnly: true });
        }
        /** Colour of the crumbs that fly. @param {number} x @param {number} z */
        function crumbColor(x, z) {
            return pitInLoose({ x: x, z: z }) ? 0xb09a6e : 0x5d4226;
        }
        /** The rivers find their way anew; adds the ground they changed to the cells in changed. */
        function leadRivers(changed, tell) {
            const before = riverCourses.streams.length, dams = riverCourses.dams.length;
            riverCourses.solve().forEach(function (key) {
                changed.add(key);
            });
            game.riverView.refresh();
            waterLook.cover(terrain.riverSurface.rivers);
            trenches.rivers.clear();
            trenches.survey();
            if (!tell) {
                return;
            }
            if (riverCourses.streams.length > before) {
                toast(riverCourses.streams.some(function (/** @type {any} */ s) {
                    return s.share > 0;
                }) ? phrase("pitWork.waterBreaksThroughFinds") : phrase("pitWork.rillRuns"));
                sfx.splash();
            } else if (riverCourses.dams.length > dams) {
                toast(riverCourses.dams.some(function (d) {
                    return d.held;
                }) ? phrase("pitWork.damHoldsOldRiverbed") : phrase("pitWork.riverBacksUpTrickles"));
            }
        }
        /** No trenches, no dams: the island as it was. */
        function forgetRivers() {
            const keys = Array.from(trenches.cells.keys());
            riverCourses.reset(); riverCourses.arrange(); game.riverView.refresh();
            waterLook.cover(terrain.riverSurface.rivers);
            trenches.reset();
            game.fixtures.settle(keys);
        }
        /** Everything that follows from changed trenches; gently: the ground sinks instead of being lower at once. @param {any} keys @param {boolean} [everywhere] @param {boolean} [gently] */
        function showTrenches(keys, everywhere, gently) {
            if (!keys.size) {
                return;
            }
            clearPits();
            game.trenchView.refresh(keys, gently);
            game.fixtures.settle(keys);
            updateGroundTiles(camera.position.x, camera.position.z);
            if (everywhere) {
                grass.refresh(); tallGrassView.refresh();
            } else {
                /* Only where the ground changed, and at once: nothing else may blink. */
                const around = InselAdventure.Trenches.spread(trenches, keys);
                grass.renew(around.x, around.z, around.r); tallGrassView.renew(around.x, around.z, around.r);
            }
            game.renewGround(); forage.refresh();
        }
        function digTrench() {
            const spot = digSpot(), filling = shovelMode === 2, why = trenchBlockReason(spot, filling);
            if (why) {
                toast(why); sfx.denied(); return;
            }
            const digs = Tools.held(S, Digs);
            if (!digs || tooTiredFor(digs.settings.trench.needs)) {
                return;
            }
            setTimeout(function () {
                if (game.playerAction && game.playerAction.type === "dig") {
                    sfx.dig();
                }
            }, 720);
            beginAction("dig", { x: spot.x, z: spot.z, r: 0 }, function () {
                if (trenchBlockReason(spot, filling)) {
                    return;
                }
                const pit = filling ? pitToFill(spot) : null;
                if (pit) {
                    levelPit(pit, digs); return;
                }
                const dam = filling && !(trenches.near(spot.x, spot.z, InselAdventure.Trenches.BLADE * 0.8) && !riverCourses.inStream(spot.x, spot.z, 0));
                const aside = filling ? null : throwTo(spot), changed = !filling ? trenches.dig(spot.x, spot.z, aside) : dam ? trenches.heap(spot.x, spot.z, damTop(spot)) : trenches.fill(spot.x, spot.z);
                if (!changed.size) {
                    toast(filling ? phrase("pitWork.everythingAlreadyFilled") : phrase("pitWork.cantGoAnyDeeper")); return;
                }
                if (!filling) {
                    joinPits(spot, changed);
                }
                tire(digs.settings.trench.stamina);
                crumble(spot);
                if (aside) {
                    const ax = spot.x + aside.x * InselAdventure.Trenches.ASIDE, az = spot.z + aside.z * InselAdventure.Trenches.ASIDE;
                    chipBurst(ax, groundH(ax, az) + 0.5, az, crumbColor(ax, az), 14, 1.6, 1);
                }
                leadRivers(changed, true);
                showTrenches(changed, false, true);
                if (!filling && !S.announced.trench) {
                    S.announced.trench = true;
                    toast(phrase("pitWork.keepDiggingBitBit"));
                }
                game.saving.saveGame("action");
            });
        }
        /** With the shovel set to trenches, digging goes before drinking and fishing. */
        function trenchAction() {
            if (!shovelMode || !Tools.held(S, Digs) || S.swimming || game.climbing.climb || S.resting) {
                return null;
            }
            const spot = digSpot(), why = trenchBlockReason(spot, shovelMode === 2), mode = SHOVEL_MODES[shovelMode], hint = phrase("pitWork.name", { name: SHOVEL_MODES[(shovelMode + 1) % 3].name });
            return { kind: why ? "info" : "trench", label: mode.name, prompt: InselAdventure.hints(why || phrase("pitWork.name2", { name: mode.name }), hint), info: why, x: spot.x, z: spot.z, markerScale: 1.05 };
        }
        /** Water runs, and fields beside a full trench grow half as fast again. */
        let irrigatedAt = null;
        let riverWait = 0;
        function runTrenches(dt) {
            game.trenchView.update(dt);
            riverWait += dt;
            if (riverWait > 0.1) {
                const opened = riverCourses.flow(Math.min(riverWait, 0.5));
                riverWait = 0;
                if (opened) {
                    game.riverView.move();
                    if (opened.size) {
                        trenches.rivers.clear(); trenches.survey();
                        showTrenches(opened, false, true);
                    }
                    if (!riverCourses.moving) {
                        trenches.rivers.clear(); trenches.survey(); waterLook.cover(terrain.riverSurface.rivers);
                    }
                }
            }
            const now = absHours();
            if (irrigatedAt === null || now < irrigatedAt || now - irrigatedAt > 24) {
                irrigatedAt = now;
            }
            if (now - irrigatedAt < 0.5) {
                return;
            }
            if (trenches.size) {
                farm.water((now - irrigatedAt) * 0.5, now, function (x, z) {
                    return trenches.wetNear(x, z, 4) || riverCourses.inStream(x, z, 4);
                });
            }
            irrigatedAt = now;
        }
        function digValid(spot) {
            return !digBlockReason(spot);
        }
        /**
         * Old saves can hold a pit dug through a stump or trunk. Such an
         * open pit becomes the brown filled-in patch on load - the stump
         * stands on flat earth again, planted pits and regrowth untouched.
         */
        function cleanupOverlappingPits() {
            let changed = false;
            clearPits();
            holes().forEach(function (hole) {
                if (hole.get(Hollow).level) {
                    game.entities.remove(hole); return;
                }
                if (!hole.get(Hollow).open) {
                    return;
                }
                if (!digBlockReason(hole, { obstaclesOnly: true, ignoreHole: hole })) {
                    return;
                }
                hole.get(Hollow).fillIn();
                changed = true;
            });
            if (changed) {
                updatePitCutouts(true);
                grass.refresh(S.px, S.pz, 40);
                tallGrassView.refresh(S.px, S.pz, 40);
            }
        }
        /**
         * Earthworms turned up while digging here: on a meadow the
         * shovel sometimes finds some, elsewhere none. Banks them and
         * records the first find; returns { count, isNew } so the caller
         * can word its message (the discovery toast already spoke).
         */
        function findWorms(x, z) {
            const site = {
                height: groundH(x, z), slope: groundSlope(x, z),
                forest: terrain.forestMaskAt(x, z), moisture: moisture(x, z),
                shore: shoreDistance(x, z)
            };
            const found = InselAdventure.WormRules.yield(site, Math.random(), Math.random());
            if (found <= 0) {
                return { count: 0, isNew: false };
            }
            S.inv.worm = (S.inv.worm || 0) + found;
            bumpChip("worm");
            return { count: found, isNew: discoverItem("worm") };
        }
        function wormWords(worms) {
            return worms.count === 1
                ? phrase("pitWork.foundEarthworm1Earthworm", { worms: S.inv.worm })
                : phrase("pitWork.foundSomeEarthwormsCount", { count: worms.count, worms: S.inv.worm });
        }
        /** Clay found while digging here, or 0. Toasts and banks it. */
        function findClay(x, z, deepening) {
            const site = pitSite({ x: x, z: z, group: { position: { y: groundH(x, z) } } }, deepening ? 2 : 1);
            site.deepening = !!deepening;
            const found = InselAdventure.BirchRules.clayYield(site, Math.random(), Math.random());
            if (found > 0) {
                S.inv.clay = (S.inv.clay || 0) + found;
                bumpChip("clay");
            }
            return found;
        }
        const Tools = InselAdventure.Tools, { Digs } = InselAdventure.ToolAbilities;
        function digHole() {
            const digs = Tools.held(S, Digs);
            if (!digs) {
                return;
            }
            if (S.stamina < digs.settings.hole.needs) {
                toast(phrase("pitWork.exhaustedTakeRestSit"));
                sfx.denied();
                return;
            }
            const spot = digSpot();
            const blockReason = digBlockReason(spot);
            if (blockReason) {
                toast(blockReason);
                sfx.denied();
                return;
            }
            beginAction("digHole", { x: spot.x, z: spot.z, r: 0, beat: sfx.dig }, function () {
                if (!digValid(spot)) {
                    return;
                }   // blocked meanwhile: no pit, no clay
                tire(digs.settings.hole.stamina);
                /* Digging where a filled-in patch lies replaces the patch. */
                const patch = Hollow.patchNear(game.entities, spot.x, spot.z, 1.6);
                if (patch) {
                    game.entities.remove(patch);
                }
                /* The shovel swings out to the right: there the heap grows, never under
                   the feet. */
                const side = Math.atan2(Math.sin(S.face) + 0.35 * Math.cos(S.face), 0.35 * Math.sin(S.face) - Math.cos(S.face));
                game.entities.place("hole", { x: spot.x, z: spot.z, saved: [null, { side: side }] }).get(Hollow).rise(InselAdventure.PlayerAnimation.ACTIONS.digHole.every);
                /* No message here: what happens with the hole is chosen later
                   in the pit menu, when the player presses the action at it.
                   Clay and worms are the exception: finding them is worth
                   a word. */
                const clay = findClay(spot.x, spot.z, false);
                const worms = findWorms(spot.x, spot.z);
                if (worms.count > 0 && !worms.isNew) {
                    toast(InselAdventure.sentences(wormWords(worms), clay > 0 && phrase("pitWork.plusClayClay", { clay })));
                    refreshHUD();
                } else if (clay > 0) {
                    toast(phrase("pitWork.foundClayClayClay", { clay }));
                    refreshHUD();
                } else if (worms.count > 0) {
                    refreshHUD();
                }
                game.saving.saveGame("action");
            });
        }
        /* Measured site values for the groundwater rule at one pit. */
        function pitSite(hole, depth) {
            const ri = riverInfo(hole.x, hole.z);
            let lakeDist = 9999;
            for (let i = 0; i < LAKES.length; i++) {
                const lk = LAKES[i];
                lakeDist = Math.min(lakeDist,
                    Math.max(0, Math.hypot(lk.x - hole.x, lk.z - hole.z) - lk.r * 0.9));
            }
            return {
                height: hole.group.position.y,
                moisture: moisture(hole.x, hole.z),
                slope: groundSlope(hole.x, hole.z),
                freshDistance: Math.min(ri ? ri.dist : 9999, lakeDist),
                shoreDistance: shoreDistance(hole.x, hole.z),
                depth: depth
            };
        }
        function plantFruit(hole, type) {
            const info = InselAdventure.PitRules.fruitInfo(type);
            if (!info || !hole.get(Hollow).open || hole.get(Seep).sips() !== null) {
                return;
            }
            if (lava.plan.scorched(hole.x, hole.z)) {
                toast(phrase("pitWork.nothingGrowsGroundJust")); sfx.denied(); return;
            }
            beginAction("plant", { x: hole.x, z: hole.z, r: 0.1 }, function () {
                const result = InselAdventure.PitRules.plant(S.inv, type, palmHabitatAt(hole.x, hole.z));
                if (!result.ok) {
                    toast(result.reason === "palmHabitat"
                        ? phrase("pitWork.palmsOnlyGrowBeach")
                        : phrase("pitWork.haveNoFruitPlant"));
                    sfx.denied();
                    return;
                }
                hole.get(Growth).plant(type);
                sfx.plant();
                chipBurst(hole.x, groundH(hole.x, hole.z) + 0.4, hole.z, 0x5dbb63, 12, 1.8, 1.8);
                toast(info.grows === "bush" ? phrase("pitWork.berriesPlantedCoveredEarth")
                    : info.grows === "palm" ? phrase("pitWork.coconutPlantedCoveredEarth")
                        : phrase("pitWork.plantLabelPlantedCovered", { plantLabel: info.plantLabel, treeLabel: info.treeLabel, days: info.matureDays, plural: ITEMS[type].plural }));
                refreshHUD();
                game.saving.saveGame("action");
            });
        }
        function digForWater(hole) {
            if (!hole.get(Hollow).open || hole.get(Seep).sips() !== null) {
                return;
            }
            const digs = Tools.choose(S, Digs);
            if (!digs) {
                toast(phrase("pitWork.needShovelDig"));
                sfx.denied();
                return;
            }
            if (S.stamina < digs.settings.water) {
                toast(phrase("pitWork.exhaustedTakeRestSit"));
                sfx.denied();
                return;
            }
            if (S.tools.equipped !== digs.tool) {
                equipTool(digs.tool, false);
            }
            setTimeout(function () {
                if (game.playerAction && game.playerAction.type === "dig") {
                    sfx.dig();
                }
            }, 720);
            beginAction("dig", { x: hole.x, z: hole.z, r: 0.1 }, function () {
                tire(digs.settings.water);
                const hollow = hole.get(Hollow);
                hollow.deepen();
                const outcome = InselAdventure.PitRules.waterOutcome(
                    pitSite(hole, hollow.depth), Math.random());
                chipBurst(hole.x, groundH(hole.x, hole.z) + 0.35, hole.z,
                    outcome === "fresh" ? 0x4fc3e8 : 0x5d4226, 18, 2.6, 2.4);
                if (outcome === "fresh") {
                    hole.get(Seep).strike();
                    sfx.splash();
                    toast(phrase("pitWork.waterHoleSlowlyFilling"));
                } else if (outcome === "salt") {
                    toast(phrase("pitWork.waterHoleSaltyUndrinkable"));
                    sfx.denied();
                } else {
                    toast(hollow.depth >= hollow.settings.deepest
                        ? phrase("pitWork.stillDryCanTry")
                        : phrase("pitWork.noWaterYetHole"));
                }
                const clay = findClay(hole.x, hole.z, true);
                const worms = findWorms(hole.x, hole.z);
                if (worms.count > 0 && !worms.isNew) {
                    toast(InselAdventure.sentences(wormWords(worms), clay > 0 && phrase("pitWork.plusClayClay", { clay })));
                } else if (clay > 0) {
                    toast(phrase("pitWork.foundClayClayClay", { clay }));
                }
                refreshHUD();
                game.saving.saveGame("action");
            });
        }
        /**
         * Fill an open pit in again with the shovel. The hollow, heap and
         * any seep water go away; a flat brown patch of loose earth stays
         * where the pit was, for good, until digging there replaces it.
         * Planted pits never reach this (see Hollow.filling).
         */
        function fillInPit(hole) {
            const digs = Tools.choose(S, Digs), option = hole.get(Hollow).filling({ shovel: !!digs, stamina: S.stamina });
            if (!option.enabled) {
                toast(option.reason === "shovel"
                    ? phrase("pitWork.needShovelFill")
                    : option.reason === "stamina"
                        ? phrase("pitWork.exhaustedTakeRestSit")
                        : phrase("pitWork.cantFillPit"));
                sfx.denied();
                return;
            }
            if (S.tools.equipped !== digs.tool) {
                equipTool(digs.tool, false);
            }
            setTimeout(function () {
                if (game.playerAction && game.playerAction.type === "dig") {
                    sfx.dig();
                }
            }, 720);
            beginAction("dig", { x: hole.x, z: hole.z, r: 0.1 }, function () {
                const hollow = hole.get(Hollow), work = hollow.filling({ shovel: !!Tools.choose(S, Digs), stamina: S.stamina }), losesWater = hole.get(Seep).sips() !== null;
                if (!work.enabled || !game.entities.holds(hole)) {
                    return;
                }
                tire(work.stamina);
                hollow.fillIn();
                chipBurst(hole.x, groundH(hole.x, hole.z) + 0.35, hole.z,
                    0x6b4a2c, 18, 2.6, 2.4);
                updatePitCutouts(true);
                /* The patch keeps its grass clearing: no blades grow through
                   the loose earth, however long it lies there. */
                grass.refresh(hole.x, hole.z, 12);
                tallGrassView.refresh(hole.x, hole.z, 12);
                if (S.nearHole === hole) {
                    S.nearHole = null;
                }
                toast(losesWater
                    ? phrase("pitWork.pitFilledWaterHole")
                    : phrase("pitWork.pitFilledPatchBrown"));
                refreshHUD();
                game.saving.saveGame("action");
            });
        }
        function harvestHole(hole) {
            /* A planted apple tree follows the wild rules: shake from the
               ground, pick the rest from the crown. */
            if (isPlantedAppleHole(hole)) {
                shakeAppleTree(plantedAppleTree(hole)); return;
            }
            const growth = hole.get(Growth), info = growth.info, type = growth.fruit;
            beginAction("pick", { x: hole.x, z: hole.z, r: 0.25, height: 1.5 }, function () {
                growth.harvested();
                S.inv[type] += info.harvest;
                S.totals.food += info.harvest;
                sfx.pickup();
                bumpChip(type);
                toast((info.grows === "tree" ? phrase("pitWork.harvestPluralOwnTree", { harvest: info.harvest, plural: ITEMS[type].plural, treeLabel: info.treeLabel }) : info.grows === "bush" ? phrase("pitWork.harvestPluralBushWill", { harvest: info.harvest, plural: ITEMS[type].plural }) : phrase("pitWork.harvestPluralPalmWill", { harvest: info.harvest, plural: ITEMS[type].plural })));
                refreshHUD();
                game.saving.saveGame("action");
            });
        }

        return {
            depthScale, reachesSea, hollow, dropModel, pool, shoot, plant, trunk, hanging, showFruit, forget, thrown, updatePitCutouts, updatePlanted, anyNear,
            digSpot, digBlockReason, SHOVEL_MODES, get shovelMode() {
                return shovelMode;
            }, set shovelMode(value) {
                shovelMode = value;
            },
            leadRivers, forgetRivers, showTrenches, digTrench, trenchAction, runTrenches, cleanupOverlappingPits, findClay, findWorms, wormWords, digHole, pitSite, plantFruit,
            digForWater, fillInPit, harvestHole
        };
    }

    InselAdventure.PitWork = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.PitWork;
    }
})(typeof window !== "undefined" ? window : globalThis);
