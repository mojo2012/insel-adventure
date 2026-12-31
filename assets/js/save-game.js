/**
 * Insel Adventure - what a save game holds: collecting it from the running game
 * and putting it back. Where it is kept is up to save-repository.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(game) {
        const {
            clamp, saveRepository, placeNames, config, terrain, waterDepthAt, groundH, scene, waterLook, hammerRocks, updateHammerRock, writeEntry,
            updateChunkVisibility, forestStreamer, treeRegistry, reedBeds, boulders, updateBoulderVisual, refreshLocalGround, tallGrass,
            tallGrassView, refreshToolVisibility, seaLife, pondLife, forage, nodes, emptyNode, vineRocks, rockArches, trenches, riverCourses,
            raisedFloorAt, places, SIGHTS, S, everyBuilding, parts, hunt, hutGroundAt, standingHeight, entities,
            BUILDINGS, TOOLS, TOOL_ORDER,
            refreshToolBelt, knownItems, syncDiscoveries, syncSwimTool, queuedCraft, refundCost, updateConstructionVisual, startLargeBuild,
            refreshCraftPanel, toast, MAP_RANGE, refreshAllCracks, projectileMesh, isNight, palmNuts, appleCrop, isPlantedAppleHole, plantedAppleTree,
            appleKeyOf, appleCapacity, showApples, showAllWildApples, serializeFallenApples, restoreFallenApples, TORCH_SECONDS, setTorch, absHours,
            barkCuts, deadwood, setTreeVisible, restoreFelled, refreshBarkPatch, showReeds, farm, regrowCheck,
            updatePlanted, clearStreamBeds, leadRivers, forgetRivers, showTrenches, cleanupOverlappingPits, resetGame
        } = game;
        const { WildAbilities: { Shaken, treeCan } } = InselAdventure;
        const Placement = InselAdventure.Abilities.Placement;
        /** Seconds until something gathered is there again. @param {string} type */
        function respawnOf(type) {
            return InselAdventure.Items.settings(type, InselAdventure.ItemAbilities.Gathered).respawn;
        }
        const $ = function (id) {
            return document.getElementById(id);
        };

        /* ================= Autosave =================
           The save game lives in the browser's localStorage under the key
           "insel-adventure-save-v1" (see SaveGameRepository). It stores position,
           view direction, vitals, inventory, tools, day/time, island size,
           buildings, holes, felled trees, depleted nodes and landmarks. */
        let saveLoaded = false;
        let saveNoteAt = 0;
        let saveFailed = false;   // said once until saving works again
        function r1(v) {
            return Math.round(v * 10) / 10;
        }
        function r2(v) {
            return Math.round(v * 100) / 100;
        }
        function r3(v) {
            return Math.round(v * 1000) / 1000;
        }
        let noteTimer = 0;
        function flashSaveNote(text) {
            const el = $("saveNote");
            el.textContent = text;
            el.classList.add("show");
            clearTimeout(noteTimer);
            noteTimer = setTimeout(function () {
                el.classList.remove("show");
            }, 1800);
        }
        /** { axe: true, shovel: false, ... } for every tool there is. */
        function ownedTools(tools) {
            const owned = {};
            TOOL_ORDER.forEach(function (type) {
                owned[type] = !!tools[type];
            });
            return owned;
        }
        function saveGame(reason) {
            if (!S || S.mode === "menu" || game.leavingPage) {
                return false;
            }
            /* A guest never writes the host's world into their own save; their
               actions travel to the host as world deltas instead. "snapshot"
               only serialises (for joining guests and deltas), never persists. */
            if (game.session && game.session.mp && game.session.mp.role === "guest" &&
          reason !== "snapshot") {
                if (reason === "action") {
                    game.session.mpQueueWorld();
                }
                return false;
            }
            const depleted = [];
            for (let i = 0; i < nodes.length; i++) {
                /* Apple trees remember their apples in the crop state below. */
                if (!nodes[i].available && !treeCan(nodes[i].tree, Shaken)) {
                    depleted.push([i, Math.ceil(nodes[i].timer)]);
                }
            }
            const stands = game.resting ? game.resting.standingPlace() : { x: S.px, y: S.py, z: S.pz };
            const data = {
                v: saveRepository.version,
                savedAt: Date.now(),
                islandSize: config.islandSize,
                px: r2(stands.x), py: r2(stands.y), pz: r2(stands.z), torch: Math.round(S.torch || 0),
                face: r3(S.face), yaw: r3(Math.atan2(Math.sin(S.yaw), Math.cos(S.yaw))), pitch: r3(game.ownEyes.on ? game.ownEyes.pitch : S.pitch),
                eyes: game.ownEyes.wanted ? 1 : 0,
                health: r1(S.health), hunger: r1(S.hunger),
                thirst: r1(S.thirst), stamina: r1(S.stamina),
                vessel: { owned: !!S.vessel.owned, water: S.vessel.water },
                starterKit: true,
                expansionKit: true,
                bandsawKit: true,
                farmingKit: true,
                netKit: true,
                panKit: true,
                knownItems: knownItems(),
                mineSpots: game.mineSpots.map(function (spot) {
                    return { x: r2(spot.x), y: r2(spot.y), z: r2(spot.z),
                        nx: r2(spot.nx || 0), nz: r2(spot.nz || 0),
                        hits: spot.hits, lastHour: r1(spot.lastHour), seed: r3(spot.seed || 0.5) };
                }),
                pruneCuts: game.pruneCuts,
                thrownSpear: game.thrownSpear && game.thrownSpear.stuck
                    ? { kind: game.thrownSpear.kind, x: r2(game.thrownSpear.x), y: r2(game.thrownSpear.y), z: r2(game.thrownSpear.z) } : null,
                hour: r3(S.hour), day: S.day, playTime: Math.round(S.playTime),
                cam: r1(game.camDist),
                inv: InselAdventure.SeaLifeRules.migrateInventory(S.inv).inv,
                totals: { food: S.totals.food, wood: S.totals.wood, stone: S.totals.stone, eaten: S.totals.eaten, sea: S.totals.sea || 0, forage: S.totals.forage || 0 },
                seaCollected: seaLife.serializeCollected(),
                frogs: pondLife.pond.serialize(),
                forageCollected: forage.serializeCollected(),
                palmNuts: palmNuts.serialize(),
                appleCrop: appleCrop.serialize(),
                fallenApples: serializeFallenApples(),
                reeds: reedBeds.serialize(),
                tallGrass: tallGrass.serialize(),
                farm: farm.serialize(),
                trenches: trenches.serialize(),
                hunted: hunt.serialize(),
                announced: { food: !!S.announced.food, dusk: !!S.announced.dusk, won: !!S.announced.won },
                tools: Object.assign(ownedTools(S.tools), { equipped: S.tools.equipped, stowed: S.tools.stowed || null }),
                logbook: { notes: S.notes || "", discoveries: S.discoveries || [] },
                waypoint: S.waypoint ? { x: r1(S.waypoint.x), z: r1(S.waypoint.z) } : null,
                ...entities.save(),
                treeGear: game.climbing.gearBook.serialize(),
                bases: parts.serialize(),
                boulders: boulders.filter(function (b) {
                    return b.hitsLeft < b.maxHits;
                })
                    .map(function (b) {
                        return [b.id, b.hitsLeft];
                    }),
                rocks: hammerRocks.filter(function (r) {
                    return r.hitsLeft < r.maxHits;
                })
                    .map(function (r) {
                        return [r.id, r.hitsLeft];
                    }),
                craftQueue: game.craftQueue.map(function (job) {
                    const entry = [job.kind, job.type, r2(job.progress)];
                    /* A firing remembers which fuel was reserved for it. */
                    const fuels = job.kind === "item" && InselAdventure.Catalogs.recipes[job.type].fuel;
                    if (fuels) {
                        entry.push(fuels.find(function (/** @type {string} */ fuel) {
                            return job.cost[fuel];
                        }) || fuels[0]);
                    }
                    return entry;
                }),
                activeBuild: game.activeBuild
                    ? [game.activeBuild.key, r1(game.activeBuild.x), r1(game.activeBuild.z),
                        r3(game.activeBuild.rot), r2(game.activeBuild.progress)].concat(game.activeBuild.y != null ? r2(game.activeBuild.y) : [])
                    : null,
                felled: treeRegistry.filter(function (t) {
                    return t.felled && !t.cleared;
                })
                    .map(function (t) {
                        return [t.id, r1(t.felledAt), t.fallDir == null ? null : r2(t.fallDir),
                            t.windfall || 0, t.logLeft == null ? null : t.logLeft];
                    }),
                cleared: game.worldEdits.cleared,
                deadwoodCut: Object.assign({}, game.deadwoodCut),
                forestFelled: forestStreamer.serializeFelled(),
                bark: Object.keys(barkCuts).map(function (key) {
                    const state = barkCuts[key];
                    return [key, state.cuts.map(r1), r1(state.x), r1(state.z),
                        r2(state.r), r2(state.angle)];
                }),
                relics: places.log.serialize(),
                landmarks: SIGHTS.map(function (lm) {
                    return lm.found ? 1 : 0;
                }),
                nodes: depleted
            };
            if (reason === "snapshot") {
                return data;
            }
            const named = placeNames.write(data);
            if (!saveRepository.save(named)) {
                if (!saveFailed) {
                    toast(phrase("saveGame.browserCantSaveGame"));
                }
                saveFailed = true;
                return false;
            }
            saveFailed = false;
            game.existingSave = named;
            if (game.session && game.session.mp && game.session.mp.role === "host" &&
          reason === "action") {
                game.session.mpQueueWorld();
            }
            const now = Date.now();
            if (reason === "action" || now - saveNoteAt > 30000) {
                saveNoteAt = now;
                flashSaveNote(phrase("saveGame.saved"));
            }
            return true;
        }
        function clearSave() {
            saveRepository.clear();
            game.existingSave = null;
            saveLoaded = false;
        }
        function saveNum(v, fallback, min, max) {
            v = Number(v);
            return isFinite(v) ? clamp(v, min, max) : fallback;
        }
        function savedFloor(y) {
            return typeof y === "number" && isFinite(y) ? y : undefined;
        }
        /** Modular bases and dug trenches: they shape the ground the rest stands on. */
        function restoreBasesAndRivers(d, sameWorld) {
            parts.restore(d.bases);
            /* One rebuild for the whole base, not one for each foundation. */
            parts.footprints(function (x, z) {
                forestStreamer.exclusions.push({ x: x, z: z, r: 2.9 });
            });
            if (parts.bases.length) {
                forestStreamer.rebuildLoaded();
            }
            forgetRivers();
            game.trenchView.reset();
            if (sameWorld) {
                const dug = trenches.restore(d.trenches);
                if (dug.size) {
                    leadRivers(dug);
                    riverCourses.settle().forEach(function (key) {
                        dug.add(key);
                    });
                    game.riverView.refresh();
                    waterLook.cover(terrain.riverSurface.rivers);
                    trenches.rivers.clear(); trenches.survey();
                    showTrenches(dug, true);
                    clearStreamBeds();
                }
                trenches.settle();
                game.trenchView.refresh([]);
            }
        }
        /** Where the player stands, what they carry and know. */
        function restorePlayer(d, sameWorld) {
            const safe = terrain.findSafePosition(d.px, d.pz);
            S.px = safe.x; S.pz = safe.z;
            S.py = groundH(S.px, S.pz); S.vy = 0; S.grounded = true;
            game.climbing.climb = game.climbing.fallFrom = S.skid = null;
            /* Saved inside a cave, on a deck or on top of a rock: stay there. */
            if (sameWorld && isFinite(d.py) && (places.floorAt(d.px, d.pz, d.py + 0.2) !== null || raisedFloorAt(d.px, d.pz, d.py + 0.2) !== null)) {
                S.px = d.px; S.pz = d.pz;
                S.py = standingHeight(d.px, d.pz, d.py + 0.2);
            }
            places.log.restore(d.relics);
            places.refresh();
            setTorch(saveNum(d.torch, 0, 0, TORCH_SECONDS) > 0);
            if (S.torch) {
                S.torch = saveNum(d.torch, 0, 0, TORCH_SECONDS);
            }
            S.face = saveNum(d.face, Math.PI, -20, 20);
            S.yaw = saveNum(d.yaw, 0, -20, 20);
            S.pitch = saveNum(d.pitch, 0.34, -0.55, 1.15);
            game.ownEyes.want(d.eyes === 1);
            S.health = saveNum(d.health, 100, 5, 100);
            S.hunger = saveNum(d.hunger, 85, 0, 100);
            S.thirst = saveNum(d.thirst, 85, 0, 100);
            S.stamina = saveNum(d.stamina, 100, 0, 100);
            S.resting = false; S.restingOn = null;
            if (game.input && game.input.stance) {
                game.input.stance.reset();
            }
            if (d.vessel && typeof d.vessel === "object") {
                S.vessel.owned = !!d.vessel.owned;
                S.vessel.water = S.vessel.owned
                    ? Math.floor(saveNum(d.vessel.water, 0, 0, 3)) : 0;
            }
            S.hour = saveNum(d.hour, 7.5, 0, 23.999);
            S.day = Math.max(1, Math.floor(saveNum(d.day, 1, 1, 9999)));
            S.playTime = saveNum(d.playTime, 0, 0, 1e7);
            game.camDist = InselAdventure.CameraDistance.restored(d.cam);
            /* Older saves have no sea items yet: migrateInventory fills the
               missing fields with zero and keeps every existing count. */
            const migrated = InselAdventure.SeaLifeRules.migrateInventory(d.inv, d.totals);
            S.inv = migrated.inv;
            S.totals = migrated.totals;
            if (d.announced) {
                S.announced.food = !!d.announced.food;
                S.announced.dusk = !!d.announced.dusk;
                S.announced.won = !!d.announced.won;
            }
            S.wasNight = isNight();
            if (d.tools && typeof d.tools === "object") {
                Object.assign(S.tools, ownedTools(d.tools));
                S.tools.equipped = d.tools.equipped;
                S.tools.stowed = TOOLS[d.tools.stowed] ? d.tools.stowed : null;
            }
            // Test starting kit migration, exactly once: older saves (no
            // starterKit flag) get every missing tool, the vessel and a
            // top-up to five of every stackable item. The flag is written
            // with the next autosave, so reloading never repeats it and
            // larger counts are never reduced.
            InselAdventure.StarterKit.migrate(S, !!d.starterKit);
            /* Expansion kit, exactly once: new tools on the belt and
               branches/grass/arrows topped up; rare finds stay hidden. */
            InselAdventure.StarterKit.migrateExpansion(S, !!d.expansionKit);
            InselAdventure.StarterKit.migrateTool(S, "bandsaw", !!d.bandsawKit);
            /* Farming kit, exactly once: hoe and scythe on the belt and
               grain topped up for saves from before the fields. */
            InselAdventure.StarterKit.migrateFarming(S, !!d.farmingKit);
            InselAdventure.StarterKit.migrateTool(S, "net", !!d.netKit);
            InselAdventure.StarterKit.migratePan(S, !!d.panKit);
            if (S.tools.equipped !== "hand" && !S.tools[S.tools.equipped]) {
                /* The equipped tool may lie in a cabinet: fall back to the
                   first tool still on the belt, or the bare hand. */
                S.tools.equipped = TOOL_ORDER.filter(function (type) {
                    return S.tools[type];
                })[0] || "hand";
            }
            if (S.tools.stowed && !S.tools[S.tools.stowed]) {
                S.tools.stowed = null;
            }
            /* Loaded in deep water (old save with a tool in hand, or a save made
               while swimming): the hand is empty there. Loaded ashore with a
               stowed tool: it goes straight back into the hand. */
            S.swimming = waterDepthAt(S.px, S.pz) > game.SWIM_ENTER_DEPTH &&
        !(places.floorAt(S.px, S.pz, S.py + 0.2) !== null ||
          raisedFloorAt(S.px, S.pz, S.py + 0.2) !== null);
            S.diving = false;
            syncSwimTool();
            /* Logbook migration: the old save only stored whether the side
               task list was visible - objective progress was always derived
               from the game state, so nothing is lost by dropping it. Notes
               and discoveries load from the logbook entry; discoveries an
               older save earned are backfilled without a day below. */
            S.notes = InselAdventure.LogbookRules.sanitizeNotes(d.logbook && d.logbook.notes);
            S.discoveries = InselAdventure.LogbookRules.normalizeDiscoveries(
                d.logbook && d.logbook.discoveries);
            S.logbookOpen = false;
            S.waypoint = InselAdventure.MapRules.normalizeWaypoint(d.waypoint, MAP_RANGE);
            S.inventoryOpen = false;
            refreshToolBelt();
            refreshToolVisibility();
        }
        /** Everything built, with its contents. */
        function restoreBuildings(d) {
            function restore(list, radius, build) {
                if (!Array.isArray(list)) {
                    return;
                }
                list.slice(0, 400).forEach(function (item) {
                    if (!Array.isArray(item) || !isFinite(item[0]) || !isFinite(item[1])) {
                        return;
                    }
                    if (radius) {
                        forestStreamer.addExclusion(item[0], item[1], radius);
                    }
                    build(item);
                });
            }
            InselAdventure.EntityWorld.upgrade(d);
            InselAdventure.Entities.all().forEach(function (/** @type {any} */ Kind) {
                restore(d[Kind.saveAs], (InselAdventure.Entities.settings(Kind.id, Placement) || {}).clear, function (entry) {
                    entities.place(Kind.id, InselAdventure.EntityWorld.read(Kind, entry));
                });
            });
            const Container = InselAdventure.Abilities.Container;
            /* Discovery visibility migrates from what is carried/stored. */
            S.knownItems = InselAdventure.ItemCatalog.normalizeKnown(d.knownItems, S.inv,
                entities.with(Container).map(function (/** @type {any} */ e) {
                    return e.get(Container).storage.contents;
                }));
        }
        /** Mined rock faces, cut branches and a spear left in the world. */
        function restoreMining(d, sameWorld) {
            game.mineSpots = InselAdventure.MiningRules.normalizeSpots(sameWorld ? d.mineSpots : []);
            refreshAllCracks();
            game.pruneCuts = InselAdventure.GrowthRules.normalizeCutMap(sameWorld ? d.pruneCuts : null, absHours(), InselAdventure.GrowthRules.PRUNE_REGROW_HOURS);
            if (game.thrownSpear) {
                scene.remove(game.thrownSpear.mesh); game.thrownSpear = null;
            }
            game.projectiles.forEach(function (pr) {
                scene.remove(pr.mesh);
            });
            game.projectiles = [];
            if (sameWorld && d.thrownSpear && isFinite(d.thrownSpear.x)) {
                const { Throws } = InselAdventure.ToolAbilities, thrown = (InselAdventure.Tools.skill(d.thrownSpear.kind, Throws) || InselAdventure.Tools.able(Throws)[0]).tool;
                game.thrownSpear = {
                    kind: thrown, x: d.thrownSpear.x, y: d.thrownSpear.y,
                    z: d.thrownSpear.z, vx: 0, vy: 0, vz: 1,
                    mesh: projectileMesh(thrown), life: 0, stuck: true
                };
                game.thrownSpear.mesh.position.set(game.thrownSpear.x, game.thrownSpear.y, game.thrownSpear.z);
                game.projectiles.push(game.thrownSpear);
            }
        }
        /** Running craft jobs and the building site. */
        function restoreCrafting(d) {
            if (Array.isArray(d.craftQueue)) {
                game.craftQueue = [];
                const refundedTools = {};
                d.craftQueue.slice(0, 12).forEach(function (entry) {
                    if (!Array.isArray(entry)) {
                        return;
                    }
                    if (entry[0] === "tool" && TOOLS[entry[1]] && !S.tools[entry[1]] &&
              !queuedCraft("tool", entry[1])) {
                        const t = TOOLS[entry[1]];
                        game.craftQueue.push({
                            kind: "tool", type: entry[1], duration: t.craftTime,
                            progress: saveNum(entry[2], 0, 0, t.craftTime),
                            cost: Object.assign({}, t.cost)
                        });
                    } else if (entry[0] === "tool" && TOOLS[entry[1]] &&
              S.tools[entry[1]] && !refundedTools[entry[1]]) {
                        /* The starting-tool migration granted this tool, so the
                           materials reserved for crafting it are refunded once. */
                        refundedTools[entry[1]] = true;
                        refundCost(TOOLS[entry[1]].cost);
                    } else if (entry[0] === "item" && InselAdventure.Catalogs.recipes[entry[1]]) {
                        const recipe = InselAdventure.Catalogs.recipes[entry[1]];
                        const itemCost = Object.assign({}, recipe.cost);
                        if (recipe.fuel) {
                            const savedFuel = recipe.fuel.indexOf(entry[3]) >= 0
                                ? entry[3] : recipe.fuel[0];
                            itemCost[savedFuel] = (itemCost[savedFuel] || 0) + 1;
                        }
                        game.craftQueue.push({
                            kind: "item", type: entry[1], duration: recipe.craftTime,
                            progress: saveNum(entry[2], 0, 0, recipe.craftTime),
                            cost: itemCost
                        });
                    } else if (entry[0] === "vessel" && S.vessel.owned &&
              !refundedTools.vessel) {
                        refundedTools.vessel = true;
                        refundCost({ coconut: 1 });
                    } else if (entry[0] === "vessel" && !S.vessel.owned &&
              !queuedCraft("vessel", "vessel")) {
                        game.craftQueue.push({
                            kind: "vessel", type: "vessel",
                            duration: InselAdventure.Catalogs.vessel.craftTime,
                            progress: saveNum(entry[2], 0, 0, InselAdventure.Catalogs.vessel.craftTime),
                            cost: { coconut: 1 }
                        });
                    }
                });
            }
            if (Array.isArray(d.activeBuild) && BUILDINGS[d.activeBuild[0]] &&
          isFinite(d.activeBuild[1]) && isFinite(d.activeBuild[2])) {
                const abKey = d.activeBuild[0];
                forestStreamer.addExclusion(d.activeBuild[1], d.activeBuild[2],
                    BUILDINGS[abKey].clear);
                startLargeBuild(abKey,
                    { x: d.activeBuild[1], z: d.activeBuild[2], y: savedFloor(d.activeBuild[5]) },
                    saveNum(d.activeBuild[3], 0, -20, 20));
                game.activeBuild.progress = saveNum(d.activeBuild[4], 0, 0,
                    BUILDINGS[abKey].buildTime);
                updateConstructionVisual();
            }
            refreshCraftPanel(true);
        }
        /** Smashed rocks. */
        function restoreRocks(d, sameWorld) {
            if (sameWorld && Array.isArray(d.boulders)) {
                d.boulders.slice(0, 2000).forEach(function (entry) {
                    if (!Array.isArray(entry)) {
                        return;
                    }
                    const b = boulders[entry[0]];
                    if (!b) {
                        return;
                    }
                    b.hitsLeft = Math.floor(saveNum(entry[1], b.maxHits, 0, b.maxHits));
                    updateBoulderVisual(b);
                });
            }
            if (sameWorld && Array.isArray(d.rocks)) {
                d.rocks.slice(0, 4000).forEach(function (entry) {
                    if (!Array.isArray(entry)) {
                        return;
                    }
                    const rock = hammerRocks[entry[0]];
                    if (!rock) {
                        return;
                    }
                    rock.hitsLeft = Math.floor(saveNum(entry[1], rock.maxHits, 0, rock.maxHits));
                    updateHammerRock(rock);
                });
            }
        }
        /** Felled trees, what is left of their logs, and cut bark. */
        function restoreTrees(d, sameWorld) {
            if (sameWorld) {
                game.worldEdits.restoreCleared(d);
            }
            if (sameWorld) {
                restoreFelled(d.felled);
            }
            if (sameWorld) {
                forestStreamer.restoreFelled(d.forestFelled);
            }
            if (sameWorld) {
                game.climbing.gearBook.merge(d.treeGear);
            }
            game.deadwoodCut = {};
            if (sameWorld && d.deadwoodCut && typeof d.deadwoodCut === "object") {
                Object.keys(d.deadwoodCut).slice(0, 4000).forEach(function (key) {
                    const left = Math.floor(Number(d.deadwoodCut[key]));
                    if (isFinite(left) && left >= 0) {
                        game.deadwoodCut[key] = left;
                    }
                });
            }
            deadwood.rebuild();
            if (sameWorld && Array.isArray(d.bark)) {
                d.bark.slice(0, 2000).forEach(function (entry) {
                    if (!Array.isArray(entry) || typeof entry[0] !== "string" ||
              !Array.isArray(entry[1])) {
                        return;
                    }
                    const cuts = entry[1].filter(function (at) {
                        return isFinite(at) && absHours() - at < InselAdventure.BirchRules.REGROW_HOURS;
                    }).slice(0, 3);
                    if (!cuts.length || !isFinite(entry[2]) || !isFinite(entry[3])) {
                        return;
                    }
                    barkCuts[entry[0]] = {
                        cuts: cuts, x: entry[2], z: entry[3],
                        r: saveNum(entry[4], 0.25, 0.05, 2),
                        angle: saveNum(entry[5], 0, -20, 20)
                    };
                    refreshBarkPatch(entry[0]);
                });
            }
        }
        /** What was harvested and when it grows back. */
        function restoreHarvests(d, sameWorld) {
            palmNuts.restore(sameWorld ? d.palmNuts : null, absHours());
            appleCrop.restore(sameWorld ? d.appleCrop : null, absHours());
            restoreFallenApples(sameWorld ? d.fallenApples : null);
            /* Old saves harvested a planted apple tree wholesale: its apples
               come back one by one from when they would have regrown. */
            if (sameWorld && !d.appleCrop) {
                entities.with(InselAdventure.Abilities.Growth).forEach(function (/** @type {any} */ hole) {
                    const { lastHarvest } = hole.get(InselAdventure.Abilities.Growth);
                    if (!isPlantedAppleHole(hole) || !lastHarvest) {
                        return;
                    }
                    const since = absHours() - lastHarvest;
                    if (since < 0 || since >= 24) {
                        return;
                    }
                    const target = plantedAppleTree(hole);
                    appleCrop.takeAll(appleKeyOf(target), appleCapacity(target),
                        lastHarvest + 24 - InselAdventure.AppleCrop.REGROW_HOURS);
                });
            }
            showAllWildApples();
            pondLife.pond.restore(sameWorld ? d.frogs : null, absHours());
            showReeds(reedBeds.restore(sameWorld ? d.reeds : null, absHours()));
            tallGrass.restore(sameWorld ? d.tallGrass : null, absHours());
            farm.restore(sameWorld ? d.farm : null, absHours());
            hunt.restore(sameWorld ? d.hunted : null, absHours());
            tallGrassView.refresh();
            updatePlanted();
            regrowCheck();
            cleanupOverlappingPits();
        }
        /** Nothing natural stands in a building. */
        function makeRoom(_d, sameWorld) {
            S.py = Math.max(S.py, hutGroundAt(S.px, S.pz, S.py));
            /* Saves from before the rocks existed may have buildings in their place. */
            vineRocks.giveWay(everyBuilding(), 1);
            rockArches.giveWay(everyBuilding(), 1);
            game.crags.giveWay(everyBuilding(), 1).forEach(function (c) {
                [c.entry].concat(c.grown).filter(function (entry) {
                    return entry.mesh;
                }).forEach(function (entry) {
                    entry.gone = true;
                    writeEntry(entry);
                });
            });
            /* In a world that has changed since, no tree may stand in a building. */
            if (!sameWorld) {
                treeRegistry.forEach(function (tree) {
                    if (tree.removed || tree.felled || !entities.with(Placement).some(function (/** @type {any} */ b) {
                        return Math.hypot(b.x - tree.x, b.z - tree.z) < 4.5;
                    })) {
                        return;
                    }
                    tree.removed = true;
                    setTreeVisible(tree, false);
                    nodes.forEach(function (n) {
                        if (n.tree === tree) {
                            n.available = false; n.timer = 1e9;
                        }
                    });
                });
            }
        }
        /** Places found and things picked up. */
        function restoreGathered(d, sameWorld) {
            if (Array.isArray(d.landmarks)) {
                SIGHTS.forEach(function (lm, i) {
                    lm.found = !!d.landmarks[i];
                });
            }
            if (sameWorld && Array.isArray(d.nodes)) {
                d.nodes.forEach(function (nd) {
                    if (!Array.isArray(nd)) {
                        return;
                    }
                    const n = nodes[nd[0]];
                    if (!n) {
                        return;
                    }
                    if (treeCan(n.tree, Shaken)) {
                        /* Old saves picked the tree bare: its apples ripen again one
                           by one from when the node would have respawned (the timer
                           counted real seconds, fifty to a game hour). */
                        if (n.tree && !n.tree.felled && !d.appleCrop) {
                            const timer = saveNum(nd[1], respawnOf(n.type), 1, 3600);
                            appleCrop.takeAll(appleKeyOf(n.tree), appleCapacity(n.tree),
                                absHours() + timer / 50 - InselAdventure.AppleCrop.REGROW_HOURS);
                            showApples(n.tree);
                        }
                        return;
                    }
                    emptyNode(n, saveNum(nd[1], respawnOf(n.type), 1, 3600));
                });
            }
            if (sameWorld) {
                seaLife.restoreCollected(d.seaCollected, absHours());
                forage.restoreCollected(d.forageCollected, absHours());
            }
        }
        /** Takes a saved game or a snapshot. */
        function applySave(saved) {
            const d = placeNames.read(saved);
            /* Trees, boulders and gathered things of older games only fit the same terrain. */
            const sameWorld = d.v >= InselAdventure.SaveGameRepository.SAME_WORLD;
            restoreBasesAndRivers(d, sameWorld);
            restorePlayer(d, sameWorld);
            restoreBuildings(d);
            restoreMining(d, sameWorld);
            restoreCrafting(d);
            restoreRocks(d, sameWorld);
            restoreTrees(d, sameWorld);
            restoreHarvests(d, sameWorld);
            makeRoom(d, sameWorld);
            restoreGathered(d, sameWorld);
            if (game.resting) {
                game.resting.freeFromBed();
            }
            S.diving = false;
            S.breath = 100;
            syncDiscoveries(null);
            forestStreamer.update(S.px, S.pz, true);
            deadwood.update(S.px, S.pz, true);
            updateChunkVisibility(S.px, S.pz);
            refreshLocalGround(S.px, S.pz);
        }
        /* A game that cannot be loaded is set aside (SaveGameRepository.setAside),
           and the start screen says so. */
        const BUILD = (InselAdventure.BuildNotice.newest(window.InselBuilds || []) || { number: 0 }).number;
        let saveTrouble = saveRepository.unreadable;
        const SAVE_TROUBLE = {
            newer: phrase("saveGame.savedGameComesNewer"),
            broken: phrase("saveGame.savedGameDamagedCant"),
            failed: phrase("saveGame.savedGameCouldNot")
        };
        function refreshSaveMenu(d) {
            const row = $("saveRow");
            const btn = $("btnResetSave");
            btn.textContent = phrase("saveGame.startOver");
            btn.classList.remove("confirm");
            const news = saveRepository.discarded
                ? phrase("saveGame.oldSavedGameNo")
                : SAVE_TROUBLE[saveTrouble] || "";
            $("saveNews").textContent = news;
            $("saveNews").hidden = !news;
            $("saveBackRow").hidden = !saveRepository.keptGame(BUILD);
            if (!d) {
                row.hidden = true;
                $("btnStart").textContent = phrase("saveGame.letsGo");
                return;
            }
            row.hidden = false;
            $("btnStart").textContent = phrase("saveGame.continue");
            let whenTxt = "";
            if (d.savedAt) {
                const when = new Date(d.savedAt);
                if (isFinite(when.getTime())) {
                    whenTxt = phrase("saveGame.savedDateTime", { date: when.toLocaleDateString(InselAdventure.Texts.words.locale), time: when.toLocaleTimeString(InselAdventure.Texts.words.locale, { hour: "2-digit", minute: "2-digit" }) });
                }
            }
            $("saveInfo").textContent =
        InselAdventure.hints(phrase("saveGame.savedGameDayDay", { day: Math.max(1, Math.floor(saveNum(d.day, 1, 1, 9999))) }), whenTxt);
        }
        function initSave() {
            const d = game.existingSave;
            if (d) {
                try {
                    applySave(d);
                    saveLoaded = true;
                } catch (e) {
                    console.error("[Insel Adventure] save game not loaded:", e);
                    saveLoaded = false;
                    saveTrouble = "failed";
                    saveRepository.setAside("failed", BUILD);
                    /* Nothing half loaded may stay behind. */
                    resetGame();
                }
            }
            refreshSaveMenu(saveLoaded ? d : null);
        }
        $("btnSaveBack").addEventListener("click", function () {
            if (!saveRepository.bringBack(BUILD)) {
                return;
            }
            game.leavingPage = true;
            window.location.reload();
        });

        return {
            get saveLoaded() {
                return saveLoaded;
            }, r2, r3, flashSaveNote, saveGame, clearSave, saveNum, applySave, refreshSaveMenu, initSave
        };
    }

    InselAdventure.SaveGame = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.SaveGame;
    }
})(typeof window !== "undefined" ? window : globalThis);
