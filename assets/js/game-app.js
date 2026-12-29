/**
 * Insel Adventure - presentation and orchestration layer.
 *
 * Architecture (logic and presentation are separated):
 * - assets/js/data/, lang/, catalogs.js: items, tools, recipes, buildings and their texts
 * - assets/js/core.js: GameConfig and pure game rules
 *   (Inventory, ToolBelt, TimeSystem, SurvivalSystem, GameState).
 * - assets/js/terrain-model.js: TerrainModel and RiverSystem - heights,
 *   cliffs, rivers, trails, landmarks and forest density, with no
 *   Three.js or DOM dependency.
 * - assets/js/save-repository.js: SaveGameRepository - the save game in
 *   browser localStorage under the key "insel-adventure-save-v1".
 * - assets/js/player-model.js: PlayerModel - player character and tools.
 * - assets/js/distant-islands.js: DistantIslands - the horizon
 *   archipelago as merged coarse terrain with foam shorelines.
 * - The parts of the running game: from debug-commands.js to the last script before
 *   this one in index.html. Each is a create(game) that names what it needs.
 * - This file: the order in which the island is built, the wiring of all parts,
 *   starting over, and the main loop.
 *
 * Everything the player reads is in lang/; identifiers and comments
 * are English.
 */
(function () {
    "use strict";
    // Building the island takes a moment. The loading screen is up from the
    // first paint; boot yields at real generation steps so its progress bar
    // moves, and the menu (name, island size, start) only appears once the
    // island is fully built and the first picture is drawn.
    async function boot() {
        const errBox = document.getElementById("errBox");
        function showErr(msg) {
            errBox.style.display = "block"; errBox.textContent = phrase("game.errorMsg", { msg });
        }
        window.addEventListener("error", function (e) {
            showErr(e.message || phrase("game.unknownError"));
        });
        window.addEventListener("unhandledrejection", function (e) {
            showErr(String(e.reason));
        });

        const IA = window.InselAdventure;
        const phrase = IA.phrase;
        const $ = function (id) {
            return document.getElementById(id);
        };
        const { showLoading, hideLoading, loadStep, papersReady } = IA.LoadingScreen;
        let islandReady = false;   // before that the menu cannot start a game
        const clamp = IA.MathUtils.clamp;
        const lerp = IA.MathUtils.lerp;
        const smooth = IA.MathUtils.smooth;
        // The deterministic random source as a plain function.
        const mulberry = IA.SeededRandom.source;
        let rng = mulberry(20261212);
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        /* ================= Configuration and terrain (domain model) =================
           There is one island, the same for everybody (GameConfig.ISLAND). */
        const saveRepository = new IA.SaveGameRepository();
        let existingSave = saveRepository.load();
        const config = new IA.GameConfig(IA.GameConfig.ISLAND);
        await loadStep(6, phrase("game.shapingLand"));
        const terrain = new IA.TerrainModel(config);
        function D(value) {
            return config.distance(value);
        }  // authored distance
        function H(value) {
            return config.height(value);
        }    // authored height
        const WALK_SPEED = config.walkSpeed;
        const SPRINT_SPEED = config.sprintSpeed;
        const PEAKS = terrain.peaks;
        const LAKES = terrain.lakes;
        const VOLCANO = terrain.volcano;
        const RIVERS = terrain.rivers;
        const SPAWN = terrain.spawn;
        const LIGHTHOUSE = terrain.lighthouse;
        const NW_WRECK = terrain.northWestWreck;
        const LANDMARKS = terrain.landmarks;
        const TERRAIN_SIZE = terrain.terrainSize;
        const TERRAIN_SEG = terrain.terrainSegments;
        const TERRAIN_STEP = terrain.terrainStep;
        const terrainHeights = terrain.heights;
        function coastRadius(theta) {
            return terrain.coastRadius(theta);
        }
        function vnoise(x, z) {
            return terrain.noise.value(x / config.scale, z / config.scale);
        }
        /** Random point on the island; d runs from the centre (0) to the coast (1). */
        function islandPoint(min, span) {
            const a = rng() * Math.PI * 2, d = min + Math.sqrt(rng()) * span;
            return { x: Math.cos(a) * coastRadius(a) * d, z: Math.sin(a) * coastRadius(a) * d, d: d };
        }
        function moisture(x, z) {
            return terrain.moistureAt(x, z);
        }
        /** Unit direction of a river path at point i. */
        function pathDirection(path, i) {
            const next = path[Math.min(i + 1, path.length - 1)], last = path[Math.max(i - 1, 0)];
            const x = next.x - last.x, z = next.z - last.z, l = Math.hypot(x, z) || 1;
            return { x: x / l, z: z / l };
        }
        function riverInfo(x, z) {
            return terrain.riverInfo(x, z);
        }
        function waterLevelAt(x, z) {
            return terrain.waterLevelAt(x, z);
        }
        function waterDepthAt(x, z) {
            return terrain.waterDepthAt(x, z);
        }
        function coastDist(x, z) {
            return terrain.coastDistance(x, z);
        }
        function inLake(x, z, pad) {
            return terrain.inLake(x, z, pad);
        }
        // Single grounding query: height of the rendered terrain triangle.
        function groundH(x, z) {
            return terrain.groundHeightAt(x, z);
        }
        function groundSlope(x, z) {
            return terrain.slopeAt(x, z);
        }
        let _gn = null;
        function groundNormal(x, z) {
            if (!_gn) {
                _gn = new THREE.Vector3();
            }
            const v = terrain.slopeVectorAt(x, z);
            return _gn.set(-v.x, 1, -v.z).normalize();
        }
        function groundBaseY(x, z, r) {
            return terrain.baseYAt(x, z, r);
        }
        /* Metres inland from the sea shoreline (negative out at sea). */
        function shoreDistance(x, z) {
            return terrain.shoreDistance(x, z);
        }
        /**
         * The one palm rule for every placement path: palms only in the low
         * coastal beach band (see PalmHabitatRules), never inland among the
         * other trees, never on lake or river shores deep inland.
         */
        function palmHabitatAt(x, z) {
            const ri = riverInfo(x, z);
            return IA.PalmHabitatRules.isHabitat({
                shoreDistance: shoreDistance(x, z), height: groundH(x, z),
                slope: groundSlope(x, z), inLake: inLake(x, z),
                riverDistance: ri && !ri.dry ? ri.dist : 9999
            });
        }
        /* Low coastal strip where other trees keep out of the palm groves. */
        function coastalPalmBandAt(x, z) {
            return IA.PalmHabitatRules.isCoastalBand(shoreDistance(x, z), groundH(x, z));
        }

        IA.ViewCulling.install(THREE);
        IA.Atmosphere.install(THREE);   // before any material exists
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(58, IA.Landscape.size().w / IA.Landscape.size().h, 0.5, Math.max(9000, D(6200)));
        /* From medium quality on the scene is smoothed in its own target (atmosphere.js). */
        /* A canvas without alpha: soft leaf edges must not let the page shine through.
           Three.js always asks for one with alpha, so the context is made here. */
        const renderer = IA.WebGpu.renderer || (function () {
            const canvas = document.createElement("canvas"), antialias = /[?&]graphics=low\b/.test(window.location.search);
            return new THREE.WebGLRenderer({ canvas: canvas, antialias: antialias, context: canvas.getContext("webgl2", { alpha: false, antialias: antialias, stencil: false }) || undefined });
        })();
        renderer.setSize(IA.Landscape.size().w, IA.Landscape.size().h);
        /* A small screen, not merely a narrow window. */
        const phone = Math.min(screen.width, screen.height) < 700;
        renderer.setPixelRatio(IA.FrameGovernor.pixelRatio(devicePixelRatio, IA.Landscape.size().w, IA.Landscape.size().h));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFShadowMap;
        /* Software rendering (preview environments without a GPU) is extremely slow: fewer pixels, no shadows, coarser terrain mesh, shorter part view distances and thinner meadow cards there. Tree completeness, density and crowns are unchanged; real GPU devices keep full quality. */
        let softwareRenderer = false, rendererName = "";
        try {
            const glCtx = renderer.getContext();
            const dbgExt = glCtx.getExtension("WEBGL_debug_renderer_info");
            if (dbgExt) {
                rendererName = String(glCtx.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL));
            }
            if (/swiftshader|llvmpipe|software/i.test(rendererName)) {
                softwareRenderer = true;
                renderer.setPixelRatio(0.08);
                renderer.shadowMap.enabled = false;
            }
        } catch (e) { /* Without debug info, simply use full quality. */ }
        if (THREE.SRGBColorSpace) {
            renderer.outputColorSpace = THREE.SRGBColorSpace;
        }
        $("game").appendChild(renderer.domElement);

        /* Light, sky, haze, grading and post-processing live in atmosphere.js.
           ?graphics=low|medium|high pins the quality; otherwise it starts by
           device and steps down when frames stay slow. */
        let /** @type {any} */ requestedQuality = new URLSearchParams(window.location.search).get("graphics");
        if (["low", "medium", "high"].indexOf(requestedQuality) < 0) {
            requestedQuality = null;
        }
        /* Player settings (gear button): graphics quality and key bindings,
           kept in their own storage key so a restart never loses them. The
           ?graphics= parameter still wins for one visit. */
        const gameSettings = IA.GameSettings.load();
        if (gameSettings.debug) {
            IA.ClaudeLink.watchScene(scene);
        }
        function saveSettings() {
            return IA.GameSettings.store(gameSettings);
        }
        function boundCode(id) {
            return gameSettings.bindings[id] || null;
        }
        function isBound(id, code) {
            return !!code && boundCode(id) === code;
        }
        function held(id) {
            const code = boundCode(id); return !!(code && input.keys[code]);
        }
        function sprintHeld() {
            const code = boundCode("sprint");
            if (code === "ShiftLeft" || code === "ShiftRight") {
                return !!(input.keys.ShiftLeft || input.keys.ShiftRight);
            }
            return !!(code && input.keys[code]);
        }
        const pinnedQuality = requestedQuality ||
  (gameSettings.quality !== "auto" ? gameSettings.quality : null);
        const atmosphere = new IA.Atmosphere(THREE, renderer, scene, {
            quality: pinnedQuality || (softwareRenderer ? "low" : phone ? "medium" : "high"),
            phone: phone, fixedQuality: !!pinnedQuality, softDistance: gameSettings.softDistance,
            radius: Math.max(4300, D(4300))
        });
        if (!softwareRenderer) {
            atmosphere.applyScale();
        }

        function mat(color, rough, flat) {
            return new THREE.MeshStandardMaterial({ color: color, roughness: rough == null ? 0.9 : rough, metalness: 0, flatShading: !!flat });
        }

        /* Everything that costs strength or makes hungry goes through these two;
           how much of it counts is set in SurvivalSystem. */
        function tire(amount) {
            S.stamina = clamp(S.stamina - amount * IA.SurvivalSystem.EFFORT, 0, 100);
        }
        function hungerBy(amount) {
            S.hunger = clamp(S.hunger - amount * IA.SurvivalSystem.NEED, 0, 100);
        }

        /* Stars */
        let starMat, starPoints;
        (function stars() {
            const n = 900, pos = new Float32Array(n * 3);
            for (let i = 0; i < n; i++) {
                const th = rng() * Math.PI * 2, ph = Math.acos(rng() * 0.95);
                const r = Math.max(4100, D(4100));
                pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
                pos[i * 3 + 1] = r * Math.cos(ph) + 40;
                pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
            }
            const g = new THREE.BufferGeometry();
            g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
            starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
            /* At the very back, however near the far plane is in haze. */
            starMat.onBeforeCompile = function (shader) {
                shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\ngl_Position = gl_Position.xyww;");
            };
            starPoints = new THREE.Points(g, starMat);
            starPoints.frustumCulled = false;
            scene.add(starPoints);
        })();

        /* Parts that others already ask for while the island is still being built: they are
           there from the start, empty, so that the answer is "not yet" and not an error. */
        /** @type {ReturnType<typeof IA.GameState.create>} */ let S;
        /** @type {ReturnType<typeof IA.ForestStreaming.create>} */ let forest;
        /** @type {ReturnType<typeof IA.Landmarks.create>} */ let sights;
        /** @type {ReturnType<typeof IA.VineRocks.create>} */ let vineRocks;
        /** @type {ReturnType<typeof IA.RockArches.create>} */ let rockArches;
        /** @type {ReturnType<typeof IA.CragScenery.create>} */ let cliffs;
        /** @type {ReturnType<typeof IA.Places.create>} */ let places;
        /** @type {ReturnType<typeof IA.OldPaths.onIsland>} */ let oldPaths;
        /** @type {InstanceType<typeof IA.EntityWorld>} */ let entities;
        /** @type {ReturnType<typeof IA.BuildingMode.create>} */ let parts;
        /** @type {ReturnType<typeof IA.Minimap.create>} */ let minimap;
        /** @type {ReturnType<typeof IA.HuntingActions.create>} */ let hunting;
        /** @type {ReturnType<typeof IA.Fishing.create>} */ let angling;
        /** @type {ReturnType<typeof IA.PlayerInput.create>} */ let input;
        /** @type {ReturnType<typeof IA.Resting.create>} */ let resting;
        /** @type {ReturnType<typeof IA.MineCart.create>} */ let mineCart;
        /** @type {ReturnType<typeof IA.MultiplayerSession.create>} */ let session;

        /* Shared tree and rock parts with their textures (nature-models.js). */
        const photoScans = await IA.PhotoScans.load(softwareRenderer || atmosphere.quality === "low" ? 512 : 1024);
        const [models, scenes] = await Promise.all([IA.ModelStore.load(THREE), IA.ModelStore.loadScenes()]);
        IA.NatureModels.setRockDetail(gameSettings.rockDetail * 2);   // 50 % on the slider is the old 100 %
        const nature = IA.NatureModels.create(THREE, renderer, {
            scans: photoScans, models: models,
            quality: atmosphere.quality,
            rockEnvironment: IA.RockEnvironment.texture(THREE, terrain, softwareRenderer ? 128 : 256),
            rockWorldSize: TERRAIN_SIZE
        });

        await loadStep(20, phrase("game.coastMountainsRivers"));
        const ground = IA.IslandGround.create(THREE, {
            clamp, lerp, smooth, terrain, H, VOLCANO, TERRAIN_SIZE, TERRAIN_SEG, TERRAIN_STEP, terrainHeights, vnoise, moisture, riverInfo, scene,
            get softwareRenderer() {
                return softwareRenderer;
            }, photoScans, nature, groundDetail: gameSettings.groundDetail
        });

        await loadStep(32, phrase("game.seaLakesWaterfalls"));
        const waters = IA.IslandWater.create(THREE, {
            clamp, smooth, D, LAKES, RIVERS, TERRAIN_SIZE, TERRAIN_SEG, terrainHeights, pathDirection, groundH, scene
        });

        await loadStep(38, phrase("game.treesGrowing"));
        const shapes = IA.TreeShapes.create(THREE, {
            lerp, nature, models
        });

        /* The islands on the horizon (distant-islands.js). */
        const distantIslands = IA.DistantIslands.create(THREE, { places: IA.GameData.world.horizon, models });
        scene.add(distantIslands);

        /* Clouds are part of the sky shader now. World generation shares one random
           sequence, so the draws of the former cloud meshes must still happen:
           otherwise every tree would move and old save games would break. */
        (function skipCloudDraws() {
            for (let i = 0; i < 34; i++) {
                const puffs = 3 + Math.floor(rng() * 3);
                for (let j = 0; j < puffs * 3 + 3; j++) {
                    rng();
                }
            }
        })();

        const songbirds = IA.Songbirds.create({ scene, models, random: rng, isNight: () => isNight(), chirp: () => {
            if (sound.AC) {
                sound.sfx.chirp();
            }
        } });
        /* Everything planted goes through here: from the list of the island, or by the rules where it has none. */
        const planter = new IA.Planter({
            get rng() {
                return rng;
            }, set rng(value) {
                rng = value;
            }
        }, IA.GameData.planted);
        const instancing = IA.Instancing.create(THREE, {
            planter,
            clamp, smooth, D, H, LAKES, vnoise, moisture, riverInfo, groundH, groundSlope, scene, phone, get softwareRenderer() {
                return softwareRenderer;
            },
            atmosphere, photoScans, nature, models, updateGroundTiles: ground.updateGroundTiles, treeTex: shapes.treeTex, treeGeo: shapes.treeGeo,
            get forest() {
                return forest;
            }, get fading() {
                return fading;
            }
        });
        forest = IA.ForestStreaming.create(THREE, {
            limbWidth: shapes.limbWidth, moundAt: shapes.moundAt, config, terrain, D, H, scene, phone, get softwareRenderer() {
                return softwareRenderer;
            }, TREE_LOD: instancing.TREE_LOD, LARGEST: instancing.LARGEST,
            lodNeeded: instancing.lodNeeded, largeness: instancing.largeness, get PARTS() {
                return instancing.PARTS;
            }, qEuler: instancing.qEuler, qDir: instancing.qDir,
            setTint: instancing.setTint, tinted: instancing.tinted, treeFormAt: instancing.treeFormAt, rockWithin: instancing.rockWithin,
            get planting() {
                return planting;
            }, get fading() {
                return fading;
            }, get riverside() {
                return riverside;
            }, get cliffs() {
                return cliffs;
            },
            get oldPaths() {
                return oldPaths;
            }, get felling() {
                return felling;
            }, get lava() {
                return sights && sights.lava;
            }
        });

        await loadStep(46, phrase("game.plantingForest"));
        /* What a list plants stands on the finished ground. The rules look for places before the river beds are
           mended (river-scenery.js) and would choose others afterwards. */
        const mendedBeds = planter.listed ? terrain.fillRiverPits() : [];
        const planting = IA.TreePlanting.create(THREE, {
            planter,
            smooth, mulberry, get rng() {
                return rng;
            }, config, D, H, LAKES, VOLCANO, RIVERS, SPAWN, LANDMARKS, coastRadius, vnoise, islandPoint, moisture,
            pathDirection, riverInfo, inLake, groundH, groundSlope, groundBaseY, shoreDistance, palmHabitatAt, coastalPalmBandAt, siteTaken: ground.siteTaken,
            TRUNK_SHAPES: shapes.TRUNK_SHAPES, limbWidth: shapes.limbWidth, moundAt: shapes.moundAt, treeGeo: shapes.treeGeo, qEuler: instancing.qEuler, qDir: instancing.qDir, tinted: instancing.tinted,
            treeFormAt: instancing.treeFormAt, RIPE_NUT: instancing.RIPE_NUT, GREEN_NUT: instancing.GREEN_NUT, instanceBatcher: instancing.instanceBatcher,
            addInstance: instancing.addInstance, collisionGrid: instancing.collisionGrid, addCollider: instancing.addCollider,
            rockWithin: instancing.rockWithin, partOf: instancing.partOf, get stones() {
                return stones;
            }
        });

        await loadStep(58, phrase("game.rocksStones"));
        const stones = IA.StonePlanting.create(THREE, {
            planter, WET_STONE_COLS: planting.WET_STONE_COLS,
            smooth, mulberry, get rng() {
                return rng;
            }, set rng(value) {
                rng = value;
            }, config, terrain, D, H, PEAKS, VOLCANO, RIVERS, SPAWN, LANDMARKS,
            coastRadius, vnoise, moisture, riverInfo, coastDist, inLake, groundH, groundSlope, groundBaseY, scene, phone, models,
            get softwareRenderer() {
                return softwareRenderer;
            }, nature, siteTaken: ground.siteTaken, qEuler: instancing.qEuler,
            addInstance: instancing.addInstance, collisionGrid: instancing.collisionGrid, stoneTop: instancing.stoneTop, forestStreamer: forest.forestStreamer,
            within: planting.within, countOf: planting.countOf, ROCK_COLS: planting.ROCK_COLS, BASALT_COLS: planting.BASALT_COLS, pick: planting.pick, addRock: planting.addRock, get sights() {
                return sights;
            },
            get seaRocks() {
                return seaRocks;
            }, get vineRocks() {
                return vineRocks;
            }, get rockArches() {
                return rockArches;
            }
        });
        const fading = IA.TreeFading.create(THREE, {
            clamp, smooth, mulberry, reducedMotion, groundH, camera, TREE_LOD: instancing.TREE_LOD, LARGEST: instancing.LARGEST, get PARTS() {
                return instancing.PARTS;
            },
            sharedGeometry: instancing.sharedGeometry, forestStreamer: forest.forestStreamer, treeGrid: planting.treeGrid, scene, get S() {
                return S;
            }, partOf: instancing.partOf,
            get climbing() {
                return climbing;
            }
        });
        await loadStep(66, phrase("game.meadowsFlowersTallGrass"));
        atmosphere.groundDetail = ground.groundDetail;   // AO and grade follow the ground-detail slider
        const meadow = IA.Meadow.create(THREE, {
            terrain, clamp, lerp, smooth, reducedMotion, D, H, LAKES, VOLCANO, SPAWN, TERRAIN_SIZE, TERRAIN_SEG, TERRAIN_STEP, vnoise, moisture, riverInfo,
            waterLevelAt, waterDepthAt, groundH, groundSlope, scene, get softwareRenderer() {
                return softwareRenderer;
            }, atmosphere,
            siteTaken: ground.siteTaken, get groundColors() {
                return ground.groundColors;
            }, get groundAttrs() {
                return ground.groundAttrs;
            },
            models, sheetMaterial: instancing.sheetMaterial, _dummy: instancing._dummy, _tmpColor: instancing._tmpColor,
            trailDist: stones.trailDist, meadowRng: fading.meadowRng, windTime: fading.windTime, addWind: fading.addWind, get sights() {
                return sights;
            },
            get forage() {
                return forage;
            }, get resources() {
                return resources;
            }, rockNear, get riverside() {
                return riverside;
            },
            get shore() {
                return shore;
            }, get cliffs() {
                return cliffs;
            }, get places() {
                return places;
            }, get oldPaths() {
                return oldPaths;
            },
            get S() {
                return S;
            }, get entities() {
                return entities;
            },
            everyBuilding, get parts() {
                return parts;
            }, get home() {
                return home;
            }, absHours, groundDetail: ground.groundDetail,
            get fields() {
                return fields;
            }
        });
        const butterflyLife = IA.ButterflyMeadows.create(THREE, {
            clamp, mulberry, reducedMotion, terrain, D, H, VOLCANO, vnoise, moisture, riverInfo, inLake, groundH, groundSlope, scene, models,
            meadowRng: fading.meadowRng, plantCanvas: meadow.plantCanvas, finishPlantTex: meadow.finishPlantTex, get S() {
                return S;
            }, isNight
        });

        await loadStep(74, phrase("game.wrecksSpecialPlaces"));
        /* Their own random numbers, or the crown of the giant tree would change with whatever is planted. */
        rng = mulberry(4249787520);
        sights = IA.Landmarks.create(THREE, {
            get rng() {
                return rng;
            }, VOLCANO, SPAWN, LIGHTHOUSE, NW_WRECK, LANDMARKS, groundH, groundBaseY, scene, models, scenes, nature,
            groundTex: ground.groundTex, glowTexture: waters.glowTexture, treeTex: shapes.treeTex, treeGeo: shapes.treeGeo,
            collisionGrid: instancing.collisionGrid, addCollider: instancing.addCollider, LEAF_COLS: planting.LEAF_COLS, pick: planting.pick,
            H, boulderMaterials: stones.boulderMaterials, addTreeFade: fading.addTreeFade, registerFadeUniformTree: fading.registerFadeUniformTree
        });

        /* ================= Player character =================
           The figure is a file, see player-model.js; this file only poses the joints.
           Feet stand exactly on the rendered ground, including on slopes. */
        const playerModel = IA.PlayerModel.create(THREE, {
            models,
            coarse: softwareRenderer
        });
        const player = playerModel.root;
        const pParts = playerModel.parts;
        scene.add(player);
        atmosphere.shadow.figure = player;
        /* Show hand/belt tools by ownership and selection. Climbing takes both hands. */
        let handsOnWall = false;
        function refreshToolVisibility() {
            if (typeof S === "undefined" || !S) {
                return;
            }
            TOOL_ORDER.forEach(function (type) {
                const owned = !!S.tools[type];
                const equipped = owned && S.tools.equipped === type && !handsOnWall &&
      !(hunting && hunting.thrownSpear && hunting.thrownSpear.kind === type);
                if (pParts.handTools[type]) {
                    pParts.handTools[type].visible = equipped;
                }
                if (pParts.beltTools[type]) {
                    pParts.beltTools[type].visible = owned && !equipped;
                }
            });
            /* A hand closes only around a tool or the torch. */
            const holding = !handsOnWall && S.tools.equipped !== "hand" && !!S.tools[S.tools.equipped];
            pParts.rightFistMesh.visible = holding;
            pParts.rightOpenMesh.visible = !holding;
        }

        const puffs = IA.ParticleBursts.create(THREE, {
            clamp, scene, groundH
        });

        /* ================= Sea life =================
           Fish schools, crabs, starfish and shells at life size (sea-life.js).
           Created before the resource nodes; it streams around the player. */
        const seaLife = IA.SeaLife.create(THREE, {
            scene: scene,
            models: models,
            groundH: groundH,
            waterLevelAt: waterLevelAt,
            /* Animals and shells keep out of the rocks. */
            waterDepthAt: function (x, z) {
                return instancing.rockWithin(x, z, 0.3) ? 0 : waterDepthAt(x, z);
            },
            coastDist: coastDist,
            riverInfo: riverInfo,
            inLake: inLake,
            slopeAt: function (x, z) {
                return instancing.rockWithin(x, z, 0.3) ? 9 : groundSlope(x, z);
            },
            spawn: SPAWN,
            quality: atmosphere.quality,
            software: softwareRenderer
        });
        /* Water lilies and frogs on calm fresh water (pond-life.js). */
        const pondLife = IA.PondLife.create(THREE, {
            scene: scene, models: models, leafSheet: instancing.leafSheet,
            software: softwareRenderer,
            world: {
                levelAt: waterLevelAt, depthAt: waterDepthAt, groundAt: groundH,
                flowAt: function (x, z) {
                    if (inLake(x, z)) {
                        return 0;
                    }
                    const river = riverInfo(x, z);
                    return river ? river.grad + river.ford * 0.02 : 0;
                },
                blocked: function (x, z) {
                    return instancing.rockWithin(x, z, 0.3) || riverside.bridgeNear(x, z, 1.5);
                }
            },
            onSplash: function (x, y, z, distance) {
                if (S.mode !== "playing" || distance > 25) {
                    return;
                }
                puffs.chipBurst(x, y + 0.04, z, 0xd8ecf2, 9, 0.9, 1.5);
                sound.noiseBurst(0.14, 1500, 0.16 * (1 - distance / 25));
            },
            onCroak: function (distance, tone) {
                if (S.mode === "playing" && distance < 35) {
                    sound.sfx.croak(1 - distance / 35, tone);
                }
            }
        });
        /* Pickable mushrooms (dense forest only) and flower clumps. */
        const forage = IA.Forage.create(THREE, {
            scene: scene,
            models: models,
            groundH: groundH,
            forestMaskAt: function (x, z) {
                return sights.lava.plan.bare(x, z) ? 0 : terrain.forestMaskAt(x, z);
            },
            flowerHabitatAt: function (x, z) {
                return sights.lava.plan.bare(x, z) ? 0 : butterflyLife.flowerHabitatAt(x, z);
            },
            moisture: moisture,
            slopeAt: groundSlope,
            inLake: inLake,
            riverInfo: riverInfo,
            coastDist: coastDist,
            builtOver: function (x, z) {
                return !!parts && parts.near(x, z, 0.3);
            },
            H: H
        });

        await loadStep(80, phrase("game.handingOutSupplies"));
        const resources = IA.ResourceNodes.create({
            planter,
            mulberry, get rng() {
                return rng;
            }, config, terrain, D, H, LAKES, VOLCANO, SPAWN, LANDMARKS, coastRadius, islandPoint, moisture, riverInfo,
            coastDist, inLake, groundH, groundSlope, groundBaseY, siteTaken: ground.siteTaken, qEuler: instancing.qEuler, addInstance: instancing.addInstance,
            writeEntry: instancing.writeEntry, countOf: planting.countOf, LEAF_COLS: planting.LEAF_COLS, ROCK_COLS: planting.ROCK_COLS, pick: planting.pick,
            treeRegistry: planting.treeRegistry, pruneInlandPalms: planting.pruneInlandPalms, thinTrees: planting.thinTrees, fruitTrees: planting.fruitTrees,
            boulders: stones.boulders, stoneFields: stones.stoneFields, stoneRng: stones.stoneRng,
            stoneFieldPoint: stones.stoneFieldPoint, withStoneRng: stones.withStoneRng, trailDist: stones.trailDist, landmarkDist: stones.landmarkDist, partOf: instancing.partOf
        });

        /* Stacks, arches and reefs in the sea, big rocks on the beaches. */
        const seaRocks = IA.SeaRocks.create(THREE, {
            world: { terrain: terrain, clearOf: function (x, z, r) {
                return Math.hypot(x - SPAWN.x, z - SPAWN.z) > 52 + r &&
      Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z) > 14 + r && !ground.siteTaken(x, z, r) && terrain.places.seaFree(x, z, r) &&
      sights.wrecks.every(function (w) {
          return Math.hypot(x - w.x, z - w.z) > 13 + r;
      }) &&
      resources.nodes.every(function (n) {
          return Math.abs(n.x - x) > r + 1.5 || Math.abs(n.z - z) > r + 1.5;
      }) &&
      stones.boulders.every(function (b) {
          return Math.hypot(b.x - x, b.z - z) > r + b.s;
      });
            } },
            models,
            rockMaterial: nature.rockMaterial(0x8b867c, H(118), { mossScale: 0.45 }),
            surf: terrain.places.able(IA.SiteAbilities.BreaksWaves).map(function (p) {
                const hull = p.get(IA.SiteAbilities.BreaksWaves).settings; return { x: p.x, z: p.z, turn: p.rot, long: hull.long, wide: hull.wide };
            }),
            addSolid: function (ax, az, bx, bz, r) {
                instancing.collisionGrid.addCapsule(ax, az, bx, bz, r, { rock: true });
            }
        });
        scene.add(seaRocks);
        /* Tall rocks overgrown with vines, to be climbed (vine-rocks.js). */
        vineRocks = IA.VineRocks.create(THREE, {
            places: IA.GameData.world.rocks, models, ground: groundH,
            rockMaterial: nature.rockMaterial(0x958f84, H(118), { mossScale: 0.8 })
        });
        scene.add(vineRocks.group);
        vineRocks.rocks.forEach(function (rock) {
            forest.forestStreamer.exclusions.push({ x: rock.x, z: rock.z, r: rock.room + 3.5 });
        });
        /* Natural arches in the mountains to walk through (rock-arches.js). */
        rockArches = IA.RockArches.create(THREE, {
            places: IA.GameData.world.arches, models, ground: groundH,
            rockMaterial: nature.rockMaterial(0x9a9184, H(118), { mossScale: 0.8 })
        });
        scene.add(rockArches.group);
        rockArches.arches.forEach(function (a) {
            /* No tree in the feet, in the way through or in front of it. */
            for (let u = -1; u <= 1; u += 0.5) {
                forest.forestStreamer.exclusions.push({ x: a.x + a.c * a.reach * u, z: a.z + a.s * a.reach * u, r: 5 });
            }
            for (let v = -9; v <= 9; v += 6) {
                forest.forestStreamer.exclusions.push({ x: a.x - a.s * v, z: a.z + a.c * v, r: 4.5 });
            }
        });
        /** Does a tall rock or the foot of an arch stand here? */
        function rockNear(x, z, margin) {
            return !!vineRocks && !!(vineRocks.near(x, z, margin) || rockArches && rockArches.near(x, z, margin));
        }
        const riverside = IA.RiverScenery.create(THREE, {
            planter, mendedBeds,
            models, smooth, mulberry, reducedMotion, terrain, H, LAKES, RIVERS, TERRAIN_SIZE, TERRAIN_SEG, terrainHeights, pathDirection, riverInfo, waterLevelAt,
            waterDepthAt, groundH, groundSlope, scene, get softwareRenderer() {
                return softwareRenderer;
            }, atmosphere, nature, siteTaken: ground.siteTaken,
            waterLook: waters.waterLook, treeTex: shapes.treeTex, qEuler: instancing.qEuler, addInstance: instancing.addInstance,
            collisionGrid: instancing.collisionGrid, stepStones: instancing.stepStones, forestStreamer: forest.forestStreamer,
            WET_STONE_COLS: planting.WET_STONE_COLS, addReedCluster: planting.addReedCluster, addRock: planting.addRock, trailDist: stones.trailDist,
            vineRocks, rockArches, rockNear, get cliffs() {
                return cliffs;
            }, get parts() {
                return parts;
            }
        });

        await loadStep(86, phrase("game.shoresReedsRockArches"));
        const shore = IA.ShorePlanting.create({
            planter,
            clamp, smooth, mulberry, get rng() {
                return rng;
            }, set rng(value) {
                rng = value;
            }, terrain, H, LAKES, VOLCANO, SPAWN, TERRAIN_SIZE, TERRAIN_SEG,
            TERRAIN_STEP, terrainHeights, coastRadius, vnoise, moisture, riverInfo, waterDepthAt, inLake, groundH, groundSlope, groundBaseY,
            get softwareRenderer() {
                return softwareRenderer;
            }, siteTaken: ground.siteTaken, qEuler: instancing.qEuler,
            instanceBatcher: instancing.instanceBatcher, addInstance: instancing.addInstance, collisionGrid: instancing.collisionGrid,
            within: planting.within, countOf: planting.countOf, ROCK_COLS: planting.ROCK_COLS, BASALT_COLS: planting.BASALT_COLS,
            treeRegistry: planting.treeRegistry, treeGrid: planting.treeGrid, addPine: planting.addPine, addReeds: planting.addReeds,
            reedBeds: planting.reedBeds, addReedCluster: planting.addReedCluster, addRock: planting.addRock, boulders: stones.boulders,
            addBoulder: stones.addBoulder, trailDist: stones.trailDist, landmarkDist: stones.landmarkDist, nodes: resources.nodes, addNode: resources.addNode,
            nodeCovers: resources.nodeCovers, rockNear, bridgeNear: riverside.bridgeNear
        });
        cliffs = IA.CragScenery.create(THREE, {
            planter,
            lava: sights.lava, lerp, smooth, mulberry, get rng() {
                return rng;
            }, set rng(value) {
                rng = value;
            }, config, terrain, VOLCANO, SPAWN, TERRAIN_SIZE, TERRAIN_SEG,
            terrainHeights, vnoise, riverInfo, coastDist, inLake, groundH, groundSlope, groundBaseY, siteTaken: ground.siteTaken, waterLook: waters.waterLook,
            get PARTS() {
                return instancing.PARTS;
            }, qEuler: instancing.qEuler, qDir: instancing.qDir, limbWidth: shapes.limbWidth, instanceBatcher: instancing.instanceBatcher,
            writeEntry: instancing.writeEntry, collisionGrid: instancing.collisionGrid, forestStreamer: forest.forestStreamer, LEAF_COLS: planting.LEAF_COLS,
            PINE_COLS: planting.PINE_COLS, pick: planting.pick, moundAt: shapes.moundAt, rockWithin: instancing.rockWithin,
            treeRegistry: planting.treeRegistry, treeGrid: planting.treeGrid, addLeafy: planting.addLeafy, addPine: planting.addPine,
            addRock: planting.addRock, boulders: stones.boulders, trailDist: stones.trailDist, landmarkDist: stones.landmarkDist,
            groundSkin: meadow.groundSkin, nodes: resources.nodes, nodeCells: resources.nodeCells, nodeCovers: resources.nodeCovers, vineRocks, rockArches,
            cragShapes: instancing.cragShapes, filledPits: riverside.filledPits, trenches: riverside.trenches, get fixtures() {
                return riverside.fixtures;
            },
            set fixtures(value) {
                riverside.fixtures = value;
            }, bridgeNear: riverside.bridgeNear
        });
        await loadStep(90, phrase("game.finishingIsland"));
        if (planter.unknown().length) {
            throw new Error("planting: nobody knows how to plant \"" + planter.unknown().join("\", \"") + "\"");
        }
        riverside.filledPits.push.apply(riverside.filledPits, IA.SiteClearing.clear({
            places: terrain.places, treeRegistry: planting.treeRegistry, treeGrid: planting.treeGrid, nodes: resources.nodes, boulders: stones.boulders,
            crags: cliffs.crags, batcher: instancing.instanceBatcher, parts: instancing.PARTS, colliders: [instancing.collisionGrid, instancing.stepStones],
            ground: groundH
        }).points);
        instancing.finalizeInstances();
        stones.updateBoulderVisibility(SPAWN.x, SPAWN.z);
        stones.updateDistantDetail(SPAWN.x, SPAWN.z);
        forest.forestStreamer.update(SPAWN.x, SPAWN.z, true);
        instancing.updateChunkVisibility(SPAWN.x, SPAWN.z);
        meadow.refreshLocalGround(SPAWN.x, SPAWN.z);
        const aiming = IA.AimView.create(THREE, {
            waterLevelAt, groundH, groundNormal, scene, get S() {
                return S;
            }, get parts() {
                return parts;
            }, get mining() {
                return mining;
            },
            get hunting() {
                return hunting;
            }, get angling() {
                return angling;
            }, get fields() {
                return fields;
            }, get pits() {
                return pits;
            },
            get climbing() {
                return climbing;
            }
        });

        /* ================= Buildings ================= */
        atmosphere.setSurfaces(Object.values(ground.groundTex).concat(nature.rockTextures.surface, nature.rockTextures.mask));
        const softSprite = waters.glowTexture(0.5, 0.55);

        /* Caves, mine, old buildings and what there is to find in them. */
        places = IA.Places.create(THREE, {
            terrain: terrain, scenes: scenes, models: models, nature: nature, sandMap: ground.groundTex.sand, mossTop: H(118), quality: softwareRenderer ? "low" : atmosphere.quality,
            ground: groundH, doors: ground.doorUniform, reducedMotion: reducedMotion,
            tree: { geo: shapes.treeGeo, bark: shapes.treeTex.bark, leaves: nature.leafMaterial, wind: fading.addWind },
            wind: function () {
                return { blow: sky.weatherNow.blow || 0, x: sky.windDir.x, z: sky.windDir.z };
            }
        });
        scene.add(places.group);
        /* What is left of the stone paths that once led to the ruins. */
        oldPaths = IA.OldPaths.onIsland(terrain, function (x, z, r) {
            let free = true;
            instancing.collisionGrid.near(x, z, function (c) {
                if (!c.soft && IA.CollisionGrid.distance(c, x, z) < r) {
                    free = false;
                }
            });
            return free && !cliffs.crags.near(x, z, r);
        }, function (x, z) {
            const c = meadow.groundSkin(x, z); return smooth(0.45, 0.75, Math.min(c[0], c[1], c[2]));
        });
        const oldPathsView = IA.OldPathsModel.create(THREE, {
            shapes: models.shapes("parts/path-stones"),
            paths: oldPaths, materials: IA.PlaceParts.materials(THREE, nature, H(118), ground.groundTex.sand), boxes: places.boxes,
            soil: ground.groundMaterial, skin: meadow.groundSkin, shrub: nature.geo.shrub, bareAbove: H(95), low: softwareRenderer || atmosphere.quality === "low"
        });
        scene.add(oldPathsView.group);
        IA.GroundFinish.finish(THREE, { terrain, scene, ground, riverside, cliffs, shore, meadow, waters });
        places.buildAll();
        /* Everything that can be discovered and is then shown on the map. */
        const SIGHTS = LANDMARKS.concat(places.sights, vineRocks.rocks.slice(0, IA.GameData.world.numbered.rocks.first).map(function (rock, i) {
            const id = IA.GameData.world.numbered.rocks.id + (i + 1);
            /* Only counts for those who stand on top. */
            return { id: id, name: phrase("sights.names." + id), x: rock.x, z: rock.z, y: rock.y + rock.h + 13, r: rock.room + 1, found: false };
        }), rockArches.arches.map(function (a, i) {
            const id = IA.GameData.world.numbered.arches.id + (i + 1);
            return { id: id, name: phrase("sights.names." + id), x: a.x, z: a.z, r: 13, found: false };
        }), places.lateSights);

        function freshState() {
            return IA.GameState.create(SPAWN, groundH(SPAWN.x, SPAWN.z));
        }
        /* The state of the running game; one object for good, resetGame() only refills it. */
        S = freshState();
        const inventory = new IA.Inventory(S), toolBelt = new IA.ToolBelt(S);

        /* On an island this large you may build repeatedly, e.g. a waystation at the lake. */
        /* What stone and water are called in the files of assets/models. */
        models.look("stone", (mesh, given) => {
            mesh.material = stones.builtStoneMaterial(mesh.material.color.getHex(), given.moss == null ? 0.6 : given.moss);
        });
        models.look("water", (mesh) => {
            mesh.material = waters.waterLook.basin;
            mesh.renderOrder = 2;
            mesh.castShadow = mesh.receiveShadow = false;
        });
        /** Coals and bed of embers, the same for all fires. */
        let emberShapes = null;
        /* The things of assets/js/entities/ that stand in the world, and what their abilities need of the game. */
        entities = new IA.EntityWorld({
            S, groundH, collisionGrid: instancing.collisionGrid, boxes: places.boxes, get sfx() {
                return sound.sfx;
            }, get ICONS() {
                return bag.ICONS;
            },
            toast: (...args) => hud.toast(...args), refreshHUD: (...args) => hud.refreshHUD(...args), bumpChip: (...args) => hud.bumpChip(...args),
            beginAction: (...args) => work.beginAction(...args), saveGame: (...args) => saving.saveGame(...args), climbs: () => !!climbing.climb,
            endResting: () => resting.endResting(), floorSpot: (...args) => placing.floorSpot(...args), spotValid: (...args) => placing.spotValid(...args),
            dark: isNight, craftItem: (/** @type {string} */ type) => crafting.craftItem(type), openBook: (/** @type {string} */ page) => buildMenu.openBuildTab(page),
            get pits() {
                return pits;
            }, waterLevelAt, waterDepthAt, controlHeading: () => aiming.controlHeading(), absHours, canAfford, payCost, recordDiscovery: (...args) => logbook.recordDiscovery(...args), happened: (/** @type {string} */ event) => logbook.happened(event),
            /** How many fish one sees there, see fishing.seen. */
            fishSeen: (x, z) => seaLife.visibleFishNear(x, z, IA.GameData.fishing.seen).score,
            /** Room for something that is laid down: no felled trees and no new ones. */
            clearSite(spot, radius, clear) {
                felling.clearFelledTrees(spot.x, spot.z, radius); forest.forestStreamer.addExclusion(spot.x, spot.z, clear);
            },
            /** What the flames need to know of wind, rain and night. */
            air() {
                const weather = sky.weatherNow || { wind: 0.2, rain: 0 };
                return { wind: weather.wind, windDir: { x: 0.87, z: 0.49 }, night: atmosphere.night || 0, rain: weather.rain, dark: isNight(), pixelScale: atmosphere.drawnHeight / (2 * Math.tan(camera.fov * Math.PI / 360)) };
            },
            /** Flames, coals and light on a thing (campfire-model.js). */
            kindle(entity, seed) {
                const flames = IA.CampfireModel.create(THREE, { shapes: emberShapes = emberShapes || models.shapes("parts/embers"), quality: atmosphere.quality, software: softwareRenderer,
                    seed: seed, softTexture: softSprite, reducedMotion: reducedMotion, embers: entity.part("embers") });
                const lamp = new THREE.PointLight(0xff8c3a, 0, 26, 1.6);
                lamp.position.y = 1.6;
                entity.group.add(flames.group, lamp);
                return { flames: flames, lamp: lamp };
            },
            /** Glow, flames, smoke and light of a hearth (hearth-model.js). */
            stoke: (entity, settings) => IA.HearthModel.create(THREE, entity, settings),
            /** Leans a thing with the slope and turns its model by its spot; the thing itself keeps its direction. */
            lean(entity, sunk) {
                const x = entity.x, z = entity.z, group = new THREE.Group(), model = entity.group;
                model.position.set(0, 0, 0);
                model.rotation.y = mulberry(Math.round(x * 10) * 7919 + Math.round(z * 10))() * Math.PI * 2;
                group.add(model);
                group.position.set(x, groundH(x, z) - sunk, z);
                group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), groundNormal(x, z).clone());
                entity.group = group;
            },
            shape(entity) {
                const foot = entity.constructor.foot, floor = entity.y, own = floor == null && entity.stands(), y = floor != null ? floor : own ? own.y : groundH(entity.x, entity.z);
                if (entity.constructor.loose) {
                    entity.group = new THREE.Group();
                    entity.group.position.set(entity.x, y, entity.z);
                    entity.group.rotation.y = entity.rot;
                    entity.shapes = models.shapes(entity.constructor.model);
                    return;
                }
                const made = models.make(entity.constructor.model, own ? own.foot : (floor != null ? 0 : Math.max(0, y - groundBaseY(entity.x, entity.z, foot.reach))) + foot.deeper);
                made.group.position.set(entity.x, y, entity.z);
                made.group.rotation.y = entity.rot;
                entity.group = made.group; entity.body = made.collider; entity.part = made.part;
            },
            show(entity) {
                if (photoScans) {
                    photoScans.surfaces.dress(THREE, entity.group);
                } scene.add(entity.group);
            },
            hide(entity) {
                scene.remove(entity.group);
            }
        });
        /** Everything that was built or dug, without the pieces of modular bases. */
        function everyBuilding() {
            return /** @type {any[]} */ ([]).concat(entities.with(IA.Abilities.Placement), entities.with(IA.Abilities.Hollow));
        }
        /* Bases built piece by piece; their boxes lie with those of the old places,
           so walking, camera, animals and shelter know them already. */
        parts = IA.BuildingMode.create(THREE, {
            scene: scene, models: models, boxes: places.boxes, materials: IA.PlaceParts.materials(THREE, nature, H(118), ground.groundTex.sand),
            ground: groundH, water: waterLevelAt, blocked: partBlocked, player: function () {
                return S;
            }
        });
        /** What stands in the way of a piece at this height, or null. */
        function partBlocked(x, z, y, radius) {
            if (forest.forestStreamer.hasTreeWithin(x, z, radius + 0.3)) {
                return phrase("game.treeWayCutDown");
            }
            let why = null;
            if (riverside.bridgeNear(x, z, radius) || rockNear(x, z, radius + 0.4) || cliffs.crags.near(x, z, radius + 0.4)) {
                return phrase("game.noRoom");
            }
            instancing.collisionGrid.near(x, z, function (c) {
                if (!c.soft && !c.fallen && IA.CollisionGrid.distance(c, x, z) < radius) {
                    why = phrase("game.somethingWay");
                }
            });
            if (!why && resources.nodes.some(function (n) {
                return n.available && !n.tree && Math.hypot(n.x - x, n.z - z) < radius + 0.4;
            })) {
                why = phrase("game.somethingStillLyingPick");
            }
            if (why || y > groundH(x, z) + 3.5) {
                return why;
            }
            if (sights.wrecks.some(function (w) {
                return Math.hypot(w.x - x, w.z - z) < radius + 4.8;
            })) {
                return phrase("game.tooCloseBoatWreck");
            }
            const thing = entities.with(IA.Abilities.Placement).find((e) => e.y == null && Math.hypot(e.x - x, e.z - z) < radius + e.get(IA.Abilities.Placement).settings.base);
            if (thing) {
                return BUILDINGS[thing.kind].page === "furniture" ? phrase("game.furnitureWay") : phrase("game.tooCloseAnotherBuilding");
            }
            if (entities.with(IA.Abilities.Hollow).some(function (h) {
                const hollow = h.get(IA.Abilities.Hollow); return !hollow.filled && Math.hypot(h.x - x, h.z - z) < radius + hollow.settings.base;
            })) {
                return phrase("game.pitWay");
            }
            for (let n = 0; n < 9; n++) {
                const old = places.boxes.some(x + (n % 3 - 1) * 1.4, z + (Math.floor(n / 3) - 1) * 1.4, function (b, lx, lz) {
                    return !b.piece && Math.abs(lx) < b.hx && Math.abs(lz) < b.hz;
                });
                if (old) {
                    return phrase("game.tooCloseOldStonework");
                }
            }
            return null;
        }
        /** Furniture on the ground or on this storey of a base? */
        function sameLevel(f) {
            return f.y == null ? S.py - groundH(f.x, f.z) < 2.4 : Math.abs(f.y - S.py) < 1.6;
        }

        await loadStep(94, phrase("game.animalsMoving"));
        const animals = IA.IslandAnimals.create(THREE, {
            entities, scene, models, S, terrain, groundH, instancing, forestStreamer: forest.forestStreamer, rockNear, places, cliffs, quality: softwareRenderer ? "low" : atmosphere.quality,
            get sound() {
                return sound;
            }, get logbook() {
                return logbook;
            }, get hud() {
                return hud;
            }, get absHours() {
                return absHours;
            }
        });
        const wildlife = animals.wildlife, hunt = animals.hunt;

        const home = IA.HomeBuildings.create(THREE, {
            clamp, mulberry, reducedMotion, waterLevelAt, waterDepthAt, groundH, groundNormal, groundBaseY, shoreDistance, scene,
            get softwareRenderer() {
                return softwareRenderer;
            }, atmosphere, photoScans, models,
            addCollider: instancing.addCollider, collisionGrid: instancing.collisionGrid,
            bankedGroundH: meadow.bankedGroundH, wrecks: sights.wrecks, seaLife, raisedFloorAt: riverside.raisedFloorAt, stoneFloorAt: riverside.stoneFloorAt,
            controlHeading: aiming.controlHeading, softSprite, places, S,
            entities,
            get sfx() {
                return sound.sfx;
            },
            recordDiscovery: (...args) => logbook.recordDiscovery(...args), happened: (/** @type {string} */ event) => logbook.happened(event), canAfford, payCost, get crafting() {
                return crafting;
            },
            toast: (...args) => hud.toast(...args), refreshHUD: (...args) => hud.refreshHUD(...args), bumpChip: (...args) => hud.bumpChip(...args), absHours,
            get saving() {
                return saving;
            }
        });
        const BUILDINGS = IA.Catalogs.buildings;
        const BUILD_ORDER = IA.Catalogs.buildOrder;
        const TOOLS = IA.Catalogs.tools;
        const TOOL_ORDER = IA.Catalogs.toolOrder;
        const sound = IA.GameSound.create({
            S
        });
        const bag = IA.InventoryPanel.create({
            entities, ITEMS: resources.ITEMS, S, home, TOOLS, TOOL_ORDER, initAudio: sound.initAudio, sfx: sound.sfx,
            get dialogs() {
                return dialogs;
            }, get logbook() {
                return logbook;
            }, costText, equipTool, get hud() {
                return hud;
            },
            get buildMenu() {
                return buildMenu;
            }, get building() {
                return building;
            }, get gathering() {
                return gathering;
            }, get finds() {
                return finds;
            },
            get treeWork() {
                return treeWork;
            }, get drinking() {
                return drinking;
            }, get climbing() {
                return climbing;
            }
        });
        const dialogs = IA.DialogDesk.create({
            get existingSave() {
                return existingSave;
            }, gameSettings, saveSettings, boundCode, atmosphere, setTreeLod: instancing.setTreeLod,
            forestStreamer: forest.forestStreamer, groundDetail: ground.groundDetail, grass: meadow.grass, tallGrassView: meadow.tallGrassView, seaLife, S, initAudio: sound.initAudio,
            get invSignature() {
                return bag.invSignature;
            }, set invSignature(value) {
                bag.invSignature = value;
            },
            refreshInventoryPanel: bag.refreshInventoryPanel, get logbook() {
                return logbook;
            }, get hud() {
                return hud;
            }, get minimap() {
                return minimap;
            },
            get hunting() {
                return hunting;
            }, get finds() {
                return finds;
            }, get work() {
                return work;
            }, get storage() {
                return storage;
            },
            get menus() {
                return menus;
            }, get saving() {
                return saving;
            }, get restart() {
                return restart;
            }, get input() {
                return input;
            },
            get session() {
                return session;
            }, get leavingPage() {
                return leavingPage;
            }, set leavingPage(value) {
                leavingPage = value;
            }, showLoading
        });
        const logbook = IA.LogbookPanel.create({
            entities, boundCode, places, SIGHTS, S, home, parts, BUILDINGS, TOOLS,
            initAudio: sound.initAudio, ICONS: bag.ICONS, closeOtherDialogs: dialogs.closeOtherDialogs, dialogsChanged: dialogs.dialogsChanged,
            toggleInventory: dialogs.toggleInventory, get hud() {
                return hud;
            }, get work() {
                return work;
            }, get saving() {
                return saving;
            },
            get input() {
                return input;
            }
        });

        /** An item in a list of costs: "3 Steine", "1 Seil". */
        function costName(type, count) {
            const item = IA.Catalogs.items[type];
            return IA.inside(item.amount || (count === 1 ? item.label : item.plural));
        }
        function costText(cost) {
            const parts = [];
            Object.keys(cost || {}).forEach(function (type) {
                if (cost[type]) {
                    parts.push(cost[type] + " " + costName(type, cost[type]));
                }
            });
            return parts.join(", ") || phrase("game.free");
        }
        function canAfford(cost) {
            return inventory.canAfford(cost);
        }
        function payCost(cost) {
            return inventory.pay(cost);
        }
        function inDeepWater() {
            return !!(S.swimming || S.diving);
        }
        function equipTool(type, announce) {
            if (hunting && hunting.bowAim.kind !== type) {
                hunting.cancelAim(true);
            }
            /* In deep water no tool is held or usable: a deliberate choice is
               only remembered and takes effect back on land (see ToolBelt). */
            if (!toolBelt.select(type, inDeepWater())) {
                return false;
            }
            IA.HoldAction.stop(work.holdState);   // switching tools ends a held repeat
            if (!IA.Tools.skill(type, IA.ToolAbilities.Builds)) {
                building.stopPlacing();
            }
            if (work.playerAction && !work.MOVES[work.playerAction.type].upper && work.playerAction.type !== "build") {
                work.playerAction = null;
            }
            bag.refreshToolBelt();
            refreshToolVisibility();
            if (announce) {
                hud.toast(inDeepWater()
                    ? (type === "hand"
                        ? phrase("game.handLandHandStays")
                        : phrase("game.labelWillEquippedAgain", { label: TOOLS[type].label }))
                    : type === "hand"
                        ? phrase("game.handNoToolEquipped")
                        : phrase("game.labelEquipped", { label: TOOLS[type].label }));
            }
            saving.saveGame();
            return true;
        }
        /**
         * Keep hand and belt in step with the water: entering deep water
         * stows the equipped tool (and reels a cast rod in), leaving it
         * re-equips the remembered tool. Called on every swim-state change
         * and wherever the player is put back on land (respawn, load).
         */
        function syncSwimTool() {
            if (inDeepWater()) {
                const before = S.tools.equipped;
                toolBelt.stowForSwim();
                if (before !== "hand" && angling &&
        angling.fishing.phase !== "idle") {
                    angling.endFishing();
                    hud.toast(phrase("game.lineReeledWaterHand"));
                }
            } else {
                toolBelt.restoreAfterSwim();
            }
            bag.refreshToolBelt();
            refreshToolVisibility();
        }
        const crafting = IA.Crafting.create(THREE, {
            entities, clamp, scene, models, addCollider: instancing.addCollider, softSprite, S, toolBelt,
            home, nearSea: home.nearSea, craftContext: home.craftContext, BUILDINGS, TOOLS, ITEMS: resources.ITEMS, noiseBurst: sound.noiseBurst,
            sfx: sound.sfx, ICONS: bag.ICONS,
            discoverItem: bag.discoverItem, recordDiscovery: logbook.recordDiscovery, happened: logbook.happened, reached: logbook.reached, costText, canAfford, payCost, inDeepWater, equipTool,
            toast: (...args) => hud.toast(...args), buildCount: (...args) => hud.buildCount(...args), get buildMenu() {
                return buildMenu;
            },
            refreshHUD: (...args) => hud.refreshHUD(...args), bumpChip: (...args) => hud.bumpChip(...args),
            get saving() {
                return saving;
            }, vesselAction: (...args) => drinking.vesselAction(...args)
        });
        const hud = IA.GameHud.create({
            entities, clamp, refreshToolVisibility, places, SIGHTS, S,
            home, parts,
            refreshToolBelt: bag.refreshToolBelt, get invSlotEls() {
                return bag.invSlotEls;
            }, refreshInventoryPanel: bag.refreshInventoryPanel,
            renderLogbook: logbook.renderLogbook, get buildMenu() {
                return buildMenu;
            }, get minimap() {
                return minimap;
            }, isNight,
            get fields() {
                return fields;
            }, get input() {
                return input;
            }, get sky() {
                return sky;
            }, get climbing() {
                return climbing;
            }
        });
        const buildMenu = IA.BuildMenu.create({
            entities, S, nearSea: home.nearSea, craftContext: home.craftContext, BUILDINGS, BUILD_ORDER, TOOLS, TOOL_ORDER, ICONS: bag.ICONS, costName,
            canAfford, get craftQueue() {
                return crafting.craftQueue;
            }, get activeBuild() {
                return crafting.activeBuild;
            },
            nearCampfire: crafting.nearCampfire, queuedCraft: crafting.queuedCraft, craftTool: crafting.craftTool, craftVessel: crafting.craftVessel,
            craftItem: crafting.craftItem, buildCount: hud.buildCount, get partTier() {
                return building.partTier;
            },
            partIcon: (/** @type {[string]} */ ...args) => building.partIcon(...args), fillPartTiers: (...args) => building.fillPartTiers(...args),
            choosePart: (...args) => building.choosePart(...args), chooseSite: (...args) => building.chooseSite(...args), costText, fuelText: crafting.fuelText,
            get sfx() {
                return sound.sfx;
            }, toggleBuild: (...args) => work.toggleBuild(...args)
        });
        const building = IA.PartBuilding.create({
            tire, collisionGrid: instancing.collisionGrid, forestStreamer: forest.forestStreamer, S, entities,
            parts, BUILDINGS, tone: sound.tone, noiseBurst: sound.noiseBurst, sfx: sound.sfx, ICONS: bag.ICONS, costText,
            canAfford, payCost, equipTool, crafting, toast: hud.toast, buildMenu, refreshHUD: hud.refreshHUD, get placing() {
                return placing;
            },
            get work() {
                return work;
            }, get felling() {
                return felling;
            }, get treeWork() {
                return treeWork;
            }, get pits() {
                return pits;
            },
            get menus() {
                return menus;
            }, get saving() {
                return saving;
            }, get climbing() {
                return climbing;
            }
        });

        minimap = IA.Minimap.create({
            clamp, D, LAKES, RIVERS, SPAWN, treeRegistry: planting.treeRegistry, groundH, riverCourses: riverside.riverCourses, softGround: shore.softGround,
            SIGHTS, S, entities,
            parts, closeOtherDialogs: dialogs.closeOtherDialogs, dialogsChanged: dialogs.dialogsChanged, toast: hud.toast,
            gameSettings, get saving() {
                return saving;
            }
        });
        const mining = IA.RockWork.create(THREE, {
            terrain, waterDepthAt, groundH, scene, tire, writeEntry: instancing.writeEntry, rockNear, raisedFloorAt: riverside.raisedFloorAt,
            controlHeading: aiming.controlHeading, places, S, parts, noiseBurst: sound.noiseBurst, sfx: sound.sfx, gainRare: bag.gainRare, toast: hud.toast,
            refreshHUD: hud.refreshHUD, bumpChip: hud.bumpChip, get work() {
                return work;
            }, absHours, chipBurst: puffs.chipBurst, get felling() {
                return felling;
            },
            get saving() {
                return saving;
            }, get climbing() {
                return climbing;
            }
        });

        hunting = IA.HuntingActions.create(THREE, {
            clamp, models, waterLevelAt, groundH, scene, camera, mat, tire, forestStreamer: forest.forestStreamer, treeRegistry: planting.treeRegistry,
            boulders: stones.boulders, refreshToolVisibility, seaLife, ITEMS: resources.ITEMS, get inputMode() {
                return aiming.inputMode;
            },
            controlHeading: aiming.controlHeading, S, hunt, wildlife, noiseBurst: sound.noiseBurst, sfx: sound.sfx, discoverItem: bag.discoverItem,
            recordDiscovery: logbook.recordDiscovery, happened: logbook.happened, reached: logbook.reached, equipTool, toast: hud.toast, refreshHUD: hud.refreshHUD, bumpChip: hud.bumpChip,
            get MOVES() {
                return work.MOVES;
            }, get playerAction() {
                return work.playerAction;
            }, set playerAction(value) {
                work.playerAction = value;
            },
            beginAction: (...args) => work.beginAction(...args), get openCabinet() {
                return storage.openCabinet;
            }, absHours, chipBurst: puffs.chipBurst,
            get footing() {
                return fields.footing;
            }, get menus() {
                return menus;
            }, get saving() {
                return saving;
            }, get input() {
                return input;
            },
            get climbing() {
                return climbing;
            }, get session() {
                return session;
            }
        });
        const gathering = IA.Gathering.create({
            clamp, waterLevelAt, waterDepthAt, groundH, tire, RIPE_NUT: instancing.RIPE_NUT, writeEntry: instancing.writeEntry,
            reedBeds: planting.reedBeds, seaLife, swarms: [pondLife.swarm, butterflyLife.swarm], forage, ITEMS: resources.ITEMS,
            emptyNode: resources.emptyNode, S, noiseBurst: sound.noiseBurst, sfx: sound.sfx, recordDiscovery: logbook.recordDiscovery, happened: logbook.happened, reached: logbook.reached,
            discoverItem: bag.discoverItem, toast: hud.toast,
            refreshHUD: hud.refreshHUD, bumpChip: hud.bumpChip, get apples() {
                return apples;
            }, get work() {
                return work;
            }, absHours, chipBurst: puffs.chipBurst,
            get fields() {
                return fields;
            }, get pits() {
                return pits;
            }, get saving() {
                return saving;
            }, get climbing() {
                return climbing;
            }
        });

        /* ================= Actions ================= */
        function isNight() {
            return IA.TimeSystem.isNight(S);
        }

        const apples = IA.AppleHarvest.create(THREE, {
            config, waterDepthAt, groundH, scene, tire, treeGeo: shapes.treeGeo, get PARTS() {
                return instancing.PARTS;
            }, writeEntry: instancing.writeEntry,
            appleTrees: planting.appleTrees, S, noiseBurst: sound.noiseBurst, sfx: sound.sfx, recordDiscovery: logbook.recordDiscovery, happened: logbook.happened, reached: logbook.reached, toast: hud.toast,
            refreshHUD: hud.refreshHUD, gainItem: gathering.gainItem, beginAction: (...args) => work.beginAction(...args), absHours, chipBurst: puffs.chipBurst,
            get pits() {
                return pits;
            }, get saving() {
                return saving;
            }, get shakingTrees() {
                return motion.shakingTrees;
            }
        });
        const finds = IA.FindsAndTorch.create(THREE, {
            reducedMotion, models, _up: instancing._up, pParts, ITEMS: resources.ITEMS, places, S, initAudio: sound.initAudio, noiseBurst: sound.noiseBurst,
            sfx: sound.sfx, closeOtherDialogs: dialogs.closeOtherDialogs, dialogsChanged: dialogs.dialogsChanged, recordDiscovery: logbook.recordDiscovery, happened: logbook.happened, reached: logbook.reached,
            toast: hud.toast, refreshHUD: hud.refreshHUD, bumpChip: hud.bumpChip, get work() {
                return work;
            }, get saving() {
                return saving;
            },
            get input() {
                return input;
            }, get sky() {
                return sky;
            }, isNight, equipTool
        });
        angling = IA.Fishing.create(THREE, {
            clamp, lerp, models, riverInfo, waterLevelAt, waterDepthAt, coastDist, inLake, scene, tire, pParts, seaLife, riverCourses: riverside.riverCourses,
            controlHeading: aiming.controlHeading, S, tone: sound.tone, noiseBurst: sound.noiseBurst, sfx: sound.sfx, toast: hud.toast,
            refreshHUD: hud.refreshHUD, collectSea: gathering.collectSea, pickupSea: gathering.pickupSea, beginAction: (...args) => work.beginAction(...args),
            chipBurst: puffs.chipBurst, get saving() {
                return saving;
            }
        });
        const placing = IA.BuildPlacing.create({
            riverInfo, waterLevelAt, coastDist, groundH, groundSlope, tire, collisionGrid: instancing.collisionGrid, forestStreamer: forest.forestStreamer,
            boulders: stones.boulders, wrecks: sights.wrecks, rockArches, rockNear, bridgeNear: riverside.bridgeNear, get crags() {
                return cliffs.crags;
            },
            places, S, entities,
            parts, BUILDINGS, TOOLS,
            sfx: sound.sfx, costText, canAfford, payCost, equipTool, crafting, toast: hud.toast, buildMenu, stopPlacing: building.stopPlacing,
            refreshHUD: hud.refreshHUD, get work() {
                return work;
            }, get felling() {
                return felling;
            }, get pits() {
                return pits;
            },
            get saving() {
                return saving;
            }, get resting() {
                return resting;
            }
        });
        const work = IA.WorkMoves.create({
            terrain, S, parts, sfx: sound.sfx, closeOtherDialogs: dialogs.closeOtherDialogs, dialogsChanged: dialogs.dialogsChanged,
            refreshRail: logbook.refreshRail, crafting, buildMenu, stopPlacing: building.stopPlacing, hunting, findOpen: finds.findOpen,
            get storage() {
                return storage;
            }, get menus() {
                return menus;
            }, get actions() {
                return actions;
            }, get input() {
                return input;
            }, get resting() {
                return resting;
            },
            get prompt() {
                return prompt;
            }, get movement() {
                return movement;
            }, get climbing() {
                return climbing;
            }
        });
        const storage = IA.StoragePanel.create({
            ITEMS: resources.ITEMS, TOOLS, TOOL_ORDER, S, entities, sameLevel, initAudio: sound.initAudio, sfx: sound.sfx,
            get thrownSpear() {
                return hunting.thrownSpear;
            },
            ICONS: bag.ICONS, knownItems: bag.knownItems, closeOtherDialogs: dialogs.closeOtherDialogs, dialogsChanged: dialogs.dialogsChanged,
            toast: hud.toast, refreshHUD: hud.refreshHUD, get saving() {
                return saving;
            }
        });

        /* Game time in hours since day 1, 00:00 - basis for growth and regrowth. */
        function absHours() {
            return IA.TimeSystem.absoluteHours(S);
        }

        const felling = IA.FelledTrees.create(THREE, {
            cutWoodTexture: riverside.cutWoodTexture, clamp, lerp, smooth, mulberry, terrain, groundH, scene, camera,
            get softwareRenderer() {
                return softwareRenderer;
            }, tire, photoScans, nature, siteTaken: ground.siteTaken, treeTex: shapes.treeTex,
            models, TRUNK_SHAPES: shapes.TRUNK_SHAPES, stumpPiece: shapes.stumpPiece, trunkBend: shapes.trunkBend, trunkPiece: shapes.trunkPiece,
            trunkRadius: shapes.trunkRadius, get PARTS() {
                return instancing.PARTS;
            }, hammerRockGrid: instancing.hammerRockGrid,
            updateHammerRock: instancing.updateHammerRock, writeEntry: instancing.writeEntry, collisionGrid: instancing.collisionGrid,
            rockWithin: instancing.rockWithin, forestStreamer: forest.forestStreamer, treeRegistry: planting.treeRegistry, treeGrid: planting.treeGrid,
            isTreeFruit: planting.isTreeFruit, boulders: stones.boulders, updateBoulderVisual: stones.updateBoulderVisual, FADE_PARTS: fading.FADE_PARTS,
            ITEMS: resources.ITEMS, nodes: resources.nodes, palmTrees: resources.palmTrees, controlHeading: aiming.controlHeading, S, everyBuilding,
            noiseBurst: sound.noiseBurst, sfx: sound.sfx, gainRare: bag.gainRare, toast: hud.toast, refreshHUD: hud.refreshHUD, bumpChip: hud.bumpChip,
            appleCrop: apples.appleCrop, appleKeyOf: apples.appleKeyOf, appleCapacity: apples.appleCapacity, showApples: apples.showApples,
            get playerAction() {
                return work.playerAction;
            }, beginAction: work.beginAction, absHours, chipBurst: puffs.chipBurst, get farm() {
                return fields.farm;
            },
            chopSpot: (...args) => treeWork.chopSpot(...args), grassClearings: (...args) => meadow.grassClearings(...args),
            get saving() {
                return saving;
            }, get weatherNow() {
                return sky.weatherNow;
            },
            get weatherView() {
                return sky.weatherView;
            }, get shakingBoulders() {
                return motion.shakingBoulders;
            }, get climbing() {
                return climbing;
            }
        });
        const fields = IA.FieldWork.create(THREE, {
            lava: sights.lava, mulberry, H, SPAWN, TERRAIN_SIZE, waterDepthAt, groundH, groundSlope, scene, models, tire, photoScans, groundTex: ground.groundTex,
            siteTaken: ground.siteTaken, writeEntry: instancing.writeEntry, collisionGrid: instancing.collisionGrid, reedBeds: planting.reedBeds,
            addWind: fading.addWind, sampleGround: meadow.sampleGround, tallGrassAt: meadow.tallGrassAt, tallGrass: meadow.tallGrass,
            grassClearings: meadow.grassClearings, tallGrassView: meadow.tallGrassView, grass: meadow.grass, raisedFloorAt: riverside.raisedFloorAt, softGround: shore.softGround,
            controlHeading: aiming.controlHeading, places, oldPaths, S, BUILDINGS, tone: sound.tone, noiseBurst: sound.noiseBurst, sfx: sound.sfx, equipTool,
            toast: hud.toast, refreshHUD: hud.refreshHUD, bumpChip: hud.bumpChip, beginAction: work.beginAction, absHours, chipBurst: puffs.chipBurst,
            get pits() {
                return pits;
            }, get saving() {
                return saving;
            }, get input() {
                return input;
            }, get sky() {
                return sky;
            },
            get climbing() {
                return climbing;
            }
        });
        const treeWork = IA.TreeWork.create(THREE, {
            clamp, groundH, palmHabitatAt, scene, tire, forestStreamer: forest.forestStreamer,
            treeRegistry: planting.treeRegistry, reedBeds: planting.reedBeds, nodes: resources.nodes, setNodeScale: resources.setNodeScale,
            palmTrees: resources.palmTrees, S, tone: sound.tone, noiseBurst: sound.noiseBurst, sfx: sound.sfx,
            recordDiscovery: logbook.recordDiscovery, happened: logbook.happened, reached: logbook.reached, equipTool, toast: hud.toast, refreshHUD: hud.refreshHUD, bumpChip: hud.bumpChip,
            showNuts: gathering.showNuts, apples,
            get playerAction() {
                return work.playerAction;
            }, beginAction: work.beginAction, absHours, chipBurst: puffs.chipBurst, felling, showReeds: fields.showReeds,
            regrowTallGrass: fields.regrowTallGrass, models, get saving() {
                return saving;
            }, get resting() {
                return resting;
            }, get motion() {
                return motion;
            },
            get climbing() {
                return climbing;
            }
        });

        const pits = IA.PitWork.create(THREE, {
            lava: sights.lava, clamp, smooth, mulberry, config, terrain, LAKES, moisture, riverInfo, waterLevelAt, waterDepthAt, coastDist, groundH, groundSlope, shoreDistance,
            palmHabitatAt, scene, camera, tire, nature, models, groundTex: ground.groundTex, pitUniform: ground.pitUniform, pitMouths: ground.pitMouths,
            siteTaken: ground.siteTaken, reliefAt: ground.reliefAt, get groundMaterial() {
                return ground.groundMaterial;
            }, get trenchView() {
                return ground.trenchView;
            },
            updateGroundTiles: ground.updateGroundTiles, waterLook: waters.waterLook, treeTex: shapes.treeTex, TRUNK_SHAPES: shapes.TRUNK_SHAPES,
            treeGeo: shapes.treeGeo, get PARTS() {
                return instancing.PARTS;
            }, _up: instancing._up, qEuler: instancing.qEuler,
            collisionGrid: instancing.collisionGrid, addCollider: instancing.addCollider, forestStreamer: forest.forestStreamer, axisPoint: planting.axisPoint,
            qYawPitch: planting.qYawPitch, treeRegistry: planting.treeRegistry, isTreeFruit: planting.isTreeFruit, leafBall: planting.leafBall,
            boulders: stones.boulders, addTreeFade: fading.addTreeFade, registerFadeUniformTree: fading.registerFadeUniformTree,
            get lastGroundX() {
                return meadow.lastGroundX;
            }, set lastGroundX(value) {
                meadow.lastGroundX = value;
            }, groundSkin: meadow.groundSkin,
            grass: meadow.grass, tallGrassView: meadow.tallGrassView, forage, ITEMS: resources.ITEMS, nodeCovers: resources.nodeCovers, rockNear,
            trenches: riverside.trenches, riverCourses: riverside.riverCourses, get riverView() {
                return riverside.riverView;
            },
            get fixtures() {
                return riverside.fixtures;
            }, bridgeNear: riverside.bridgeNear, raisedFloorAt: riverside.raisedFloorAt,
            softGround: shore.softGround, get crags() {
                return cliffs.crags;
            }, controlHeading: aiming.controlHeading, places, S,
            entities,
            parts, sfx: sound.sfx, equipTool,
            toast: hud.toast, refreshHUD: hud.refreshHUD, bumpChip: hud.bumpChip, isPlantedAppleHole: apples.isPlantedAppleHole,
            plantedAppleTree: apples.plantedAppleTree, applesLeft: apples.applesLeft, showApples: apples.showApples, shakeAppleTree: apples.shakeAppleTree,
            get playerAction() {
                return work.playerAction;
            }, beginAction: work.beginAction, absHours, chipBurst: puffs.chipBurst, farm: fields.farm,
            tooTiredFor: fields.tooTiredFor, discoverItem: bag.discoverItem, get saving() {
                return saving;
            }, get climbing() {
                return climbing;
            }
        });
        const menus = IA.ActionMenu.create({
            entities, palmHabitatAt, isTreeFruit: planting.isTreeFruit, tallGrass: meadow.tallGrass, ITEMS: resources.ITEMS, S,
            parts, craftContext: home.craftContext,
            initAudio: sound.initAudio, ICONS: bag.ICONS, closeOtherDialogs: dialogs.closeOtherDialogs,
            dialogsChanged: dialogs.dialogsChanged, costText, canAfford, equipTool, nearCampfire: crafting.nearCampfire, craftItem: crafting.craftItem,
            fuelText: crafting.fuelText, toast: hud.toast, openBuildTab: buildMenu.openBuildTab, partName: building.partName,
            toggleDoor: building.toggleDoor, openPartMenu: building.openPartMenu, rockFaceHere: mining.rockFaceHere, mineRock: mining.mineRock,
            pruneLeft: mining.pruneLeft, pruneBranches: mining.pruneBranches, collect: gathering.collect, isPlantedAppleHole: apples.isPlantedAppleHole,
            plantedAppleTree: apples.plantedAppleTree, applesLeft: apples.applesLeft, appleReserve: apples.appleReserve, shakeAppleTree: apples.shakeAppleTree,
            fishing: angling.fishing, actionBusy: work.actionBusy, get openCabinet() {
                return storage.openCabinet;
            }, absHours,
            barkStripsLeft: felling.barkStripsLeft, cutReed: fields.cutReed, tallGrassAhead: fields.tallGrassAhead, cutTallGrass: fields.cutTallGrass,
            cutBark: treeWork.cutBark, isGiantTree: treeWork.isGiantTree, chopTree: treeWork.chopTree,
            digSpot: pits.digSpot, digBlockReason: pits.digBlockReason,
            digHole: pits.digHole, pitSite: pits.pitSite, plantFruit: pits.plantFruit, digForWater: pits.digForWater, fillInPit: pits.fillInPit,
            openSleepMenu: (...args) => sleeping.openSleepMenu(...args), get input() {
                return input;
            },
            drinkDirect: (...args) => drinking.drinkDirect(...args), fillVessel: (...args) => drinking.fillVessel(...args), get climbing() {
                return climbing;
            }
        });
        const sleeping = IA.Sleeping.create({
            seaLife, forage, S, entities,
            places, parts, sameLevel, home, ICONS: bag.ICONS, crafting, toast: hud.toast, refreshHUD: hud.refreshHUD, isNight,
            setTorch: finds.setTorch, angling, absHours, regrowCheck: treeWork.regrowCheck, pits, menus, winAtDawn: () => round.winAtDawn(),
            get saving() {
                return saving;
            }, get sky() {
                return sky;
            }, get resting() {
                return resting;
            }, get motion() {
                return motion;
            },
            get climbing() {
                return climbing;
            }
        });

        const actions = IA.PlayerActions.create({
            S, controlHeading: aiming.controlHeading, noiseBurst: sound.noiseBurst, toast: hud.toast, equipTool, crafting, buildMenu, building, placing,
            hunting, gathering, apples, finds, angling, mining, storage, felling, fields, treeWork, pits, home, menus, sleeping, work,
            get mineCart() {
                return mineCart;
            }, get drinking() {
                return drinking;
            }, get resting() {
                return resting;
            }, get climbing() {
                return climbing;
            }
        });

        function resetGame() {
            worldEdits.resetCleared();
            climbing.climb = climbing.fallFrom = S.skid = null;
            menus.closeChoiceMenu();
            entities.reset();
            parts.reset();
            Array.from(felling.felledTrees.values()).forEach(function (rec) {
                felling.removeFelledTree(rec.tree);
            });
            storage.openCabinet = null;
            $("storagePanel").classList.remove("open");
            stones.boulders.forEach(function (b) {
                b.hitsLeft = b.maxHits;
                b.shake = 0;
                stones.updateBoulderVisual(b);
            });
            instancing.hammerRocks.forEach(function (rock) {
                rock.hitsLeft = rock.maxHits;
                rock.shake = 0;
                instancing.updateHammerRock(rock);
            });
            crafting.craftQueue = [];
            Object.keys(felling.barkCuts).forEach(function (key) {
                delete felling.barkCuts[key];
                felling.refreshBarkPatch(key);
            });
            angling.endFishing();
            seaLife.reset();
            wildlife.reset();
            hunt.reset();
            if (input && input.stance) {
                input.stance.reset();
            }
            forage.reset();
            pondLife.reset();
            climbing.gearBook.clear();
            climbing.gearMine = {};
            gathering.palmNuts.reset();
            apples.appleCrop.reset();
            apples.clearFallenApples();
            apples.shakingHoles.clear();
            fields.showReeds(planting.reedBeds.reset());
            meadow.tallGrass.reset();
            fields.farm.reset();
            pits.forgetRivers();
            ground.trenchView.reset();
            meadow.tallGrassView.refresh();
            resources.palmTrees.forEach(gathering.showNuts);
            crafting.removeConstructionSite();
            crafting.activeBuild = null;
            crafting.refreshCraftPanel(true);
            felling.deadwoodCut = {};
            felling.deadwood.rebuild();
            mining.mineSpots = [];
            mining.refreshAllCracks();
            mining.pruneCuts = {};
            hunting.projectiles.forEach(function (pr) {
                scene.remove(pr.mesh);
            });
            hunting.projectiles = [];
            hunting.thrownSpear = null;
            planting.treeRegistry.forEach(function (tree) {
                if (tree.felled) {
                    tree.felled = false;
                    tree.windfall = 0;
                    tree.logLeft = null;
                    tree.hp = tree.maxHp;
                    felling.setTreeVisible(tree, true);
                }
            });
            instancing.collisionGrid.retainWorldColliders();
            forest.forestStreamer.reset();
            SIGHTS.forEach(function (lm) {
                lm.found = false;
            });
            places.log.restore([]);
            places.reset();
            finds.setTorch(false);
            if (mineCart) {
                mineCart.reset();
            }
            resources.nodes.forEach(function (n) {
                n.available = !n.gone; n.timer = 0;
                resources.setNodeScale(n, 1);
            });
            apples.showAllWildApples();
            const mode = S.mode;
            Object.keys(S).forEach(function (key) {
                delete S[key];
            });
            Object.assign(S, freshState());
            bag.refreshToolBelt();
            refreshToolVisibility();
            S.mode = mode === "menu" ? "menu" : "playing";
            work.toggleBuild(false);
            minimap.toggleMap(false);
            document.body.classList.remove("menuOpen");
            $("endOverlay").classList.remove("open");
            $("coldVin").style.opacity = 0;
            $("heatVin").style.opacity = 0;
            $("warn").classList.remove("show");
            forest.forestStreamer.update(S.px, S.pz, true);
            felling.deadwood.update(S.px, S.pz, true);
            instancing.updateChunkVisibility(S.px, S.pz);
            meadow.refreshLocalGround(S.px, S.pz);
            hud.refreshHUD();
        }

        let leavingPage = false;   // blocks the unload autosave after a restart
        function startGame() {
            if (!islandReady) {
                return;
            }
            sound.initAudio();
            if (session) {
                const nameInput = $("playerNameInput");
                if (nameInput && nameInput.value.trim()) {
                    session.mpSetName(nameInput.value, true);
                }
            }
            if (S.mode === "menu") {
                S.mode = "playing";
                if (atmosphere.steady) {
                    atmosphere.steady.prepared();
                }
                document.body.classList.remove("menuOpen");
                $("menuOverlay").classList.remove("open");
                hud.toast(saving.saveLoaded
                    ? phrase("game.welcomeBackSavedGame", { day: S.day })
                    : phrase("game.welcomeTestingHaveAll"));
                saving.saveGame("action");
                if (saving.saveLoaded) {
                    saving.flashSaveNote(phrase("game.savedGameLoaded"));
                }
            }
            hud.refreshHUD();
        }

        const placeNames = new IA.PlaceNames({
            trees: planting.treeRegistry, boulders: stones.boulders, rocks: instancing.hammerRocks, nodes: resources.nodes, reeds: planting.reedBeds.clumps
        }, SIGHTS);
        const saving = IA.SaveGame.create({
            get worldEdits() {
                return worldEdits;
            },
            clamp, saveRepository, placeNames, get existingSave() {
                return existingSave;
            }, set existingSave(value) {
                existingSave = value;
            }, config, terrain,
            waterDepthAt, groundH, scene, get trenchView() {
                return ground.trenchView;
            }, waterLook: waters.waterLook, hammerRocks: instancing.hammerRocks,
            updateHammerRock: instancing.updateHammerRock, writeEntry: instancing.writeEntry, updateChunkVisibility: instancing.updateChunkVisibility,
            forestStreamer: forest.forestStreamer, treeRegistry: planting.treeRegistry, reedBeds: planting.reedBeds,
            boulders: stones.boulders, updateBoulderVisual: stones.updateBoulderVisual, refreshLocalGround: meadow.refreshLocalGround,
            tallGrass: meadow.tallGrass, tallGrassView: meadow.tallGrassView, refreshToolVisibility, seaLife, pondLife, forage, ITEMS: resources.ITEMS,
            nodes: resources.nodes, emptyNode: resources.emptyNode, vineRocks, rockArches, trenches: riverside.trenches,
            riverCourses: riverside.riverCourses, get riverView() {
                return riverside.riverView;
            }, raisedFloorAt: riverside.raisedFloorAt,
            get crags() {
                return cliffs.crags;
            }, places, SIGHTS, S,
            entities,
            everyBuilding, parts, hunt,
            hutGroundAt: home.hutGroundAt, standingHeight: home.standingHeight,
            BUILDINGS, TOOLS, TOOL_ORDER, refreshToolBelt: bag.refreshToolBelt, knownItems: bag.knownItems, syncDiscoveries: logbook.syncDiscoveries,
            syncSwimTool, get craftQueue() {
                return crafting.craftQueue;
            }, set craftQueue(value) {
                crafting.craftQueue = value;
            },
            get activeBuild() {
                return crafting.activeBuild;
            }, queuedCraft: crafting.queuedCraft, refundCost: crafting.refundCost,
            updateConstructionVisual: crafting.updateConstructionVisual, startLargeBuild: crafting.startLargeBuild,
            refreshCraftPanel: crafting.refreshCraftPanel, toast: hud.toast, MAP_RANGE: minimap.MAP_RANGE, get mineSpots() {
                return mining.mineSpots;
            },
            set mineSpots(value) {
                mining.mineSpots = value;
            }, refreshAllCracks: mining.refreshAllCracks, get pruneCuts() {
                return mining.pruneCuts;
            },
            set pruneCuts(value) {
                mining.pruneCuts = value;
            }, get projectiles() {
                return hunting.projectiles;
            },
            set projectiles(value) {
                hunting.projectiles = value;
            }, get thrownSpear() {
                return hunting.thrownSpear;
            },
            set thrownSpear(value) {
                hunting.thrownSpear = value;
            }, projectileMesh: hunting.projectileMesh, isNight, palmNuts: gathering.palmNuts,
            appleCrop: apples.appleCrop, isPlantedAppleHole: apples.isPlantedAppleHole, plantedAppleTree: apples.plantedAppleTree,
            appleKeyOf: apples.appleKeyOf, appleCapacity: apples.appleCapacity, showApples: apples.showApples, showAllWildApples: apples.showAllWildApples,
            serializeFallenApples: apples.serializeFallenApples, restoreFallenApples: apples.restoreFallenApples, TORCH_SECONDS: finds.TORCH_SECONDS,
            setTorch: finds.setTorch, absHours, barkCuts: felling.barkCuts, get deadwoodCut() {
                return felling.deadwoodCut;
            },
            set deadwoodCut(value) {
                felling.deadwoodCut = value;
            }, deadwood: felling.deadwood, setTreeVisible: felling.setTreeVisible,
            restoreFelled: felling.restoreFelled, refreshBarkPatch: felling.refreshBarkPatch, showReeds: fields.showReeds,
            farm: fields.farm, regrowCheck: treeWork.regrowCheck,
            updatePlanted: pits.updatePlanted, clearStreamBeds: pits.clearStreamBeds, leadRivers: pits.leadRivers, forgetRivers: pits.forgetRivers,
            showTrenches: pits.showTrenches, cleanupOverlappingPits: pits.cleanupOverlappingPits, resetGame, get leavingPage() {
                return leavingPage;
            },
            set leavingPage(value) {
                leavingPage = value;
            }, get input() {
                return input;
            }, get camDist() {
                return camDist;
            },
            set camDist(value) {
                camDist = value;
            }, get SWIM_ENTER_DEPTH() {
                return drinking.SWIM_ENTER_DEPTH;
            }, get climbing() {
                return climbing;
            },
            get ownEyes() {
                return playerView.ownEyes;
            }, get session() {
                return session;
            },
            get resting() {
                return resting;
            }
        });
        const restart = IA.RestartDialog.create({
            showLoading, hideLoading, loadStep, S, initAudio: sound.initAudio, closeOtherDialogs: dialogs.closeOtherDialogs,
            dialogsChanged: dialogs.dialogsChanged, toast: hud.toast, resetGame, saving, get session() {
                return session;
            }
        });
        const round = IA.RoundEnd.create({
            S, SIGHTS, spawn: SPAWN, places, parts, home, hud, saving, work, sound, angling, syncSwimTool, isNight,
            entities, get climbing() {
                return climbing;
            }, get input() {
                return input;
            }, get resting() {
                return resting;
            }
        });
        const travel = IA.Teleport.create({
            S, terrain, hunting, angling, work, home, minimap, forest, felling, instancing, meadow, hud, saving, freeBody: round.freeBody, syncSwimTool,
            get drinking() {
                return drinking;
            }
        });
        $("btnResetSave").addEventListener("click", restart.openRestartDialog);
        document.addEventListener("visibilitychange", function () {
            if (document.visibilityState === "hidden") {
                saving.saveGame();
            }
        });
        window.addEventListener("pagehide", function () {
            saving.saveGame();
        });
        window.addEventListener("beforeunload", function () {
            saving.saveGame();
        });
        /* Browser "back" may revive the abandoned game from cache: start clean. */
        window.addEventListener("pageshow", function (e) {
            if (e.persisted && leavingPage) {
                window.location.reload();
            }
        });

        input = IA.PlayerInput.create({
            holdState: work.holdState, holdPress: work.holdPress, holdRelease: work.holdRelease, armHold: work.armHold, workAct: work.act, clamp, camera, renderer,
            get softwareRenderer() {
                return softwareRenderer;
            }, isBound, gameSettings, atmosphere, hungerBy, updateChunkVisibility: instancing.updateChunkVisibility,
            refreshLocalGround: meadow.refreshLocalGround, player, setInputMode: aiming.setInputMode, places, get crags() {
                return cliffs.crags;
            }, S, parts, TOOLS, TOOL_ORDER,
            initAudio: sound.initAudio, noiseBurst: sound.noiseBurst, sfx: sound.sfx, get helpOpen() {
                return dialogs.helpOpen;
            },
            toggleHelp: dialogs.toggleHelp, get settingsOpen() {
                return dialogs.settingsOpen;
            }, get bindingCapture() {
                return dialogs.bindingCapture;
            },
            captureBinding: dialogs.captureBinding, toggleSettings: dialogs.toggleSettings, toggleInventory: dialogs.toggleInventory,
            toggleLogbook: logbook.toggleLogbook, costText, inDeepWater, equipTool, toast: hud.toast, openBuildTab: buildMenu.openBuildTab,
            pickBuildEntry: buildMenu.pickBuildEntry, runBuildEntry: buildMenu.runBuildEntry, get siting() {
                return building.siting;
            },
            stopPlacing: building.stopPlacing, takeTool: building.takeTool, drawMinimap: minimap.drawMinimap, toggleMap: minimap.toggleMap,
            zoomMap: minimap.zoomMap, get minimap() {
                return minimap;
            }, setWaypoint: minimap.setWaypoint, mapClick: minimap.mapClick,
            teleportToWaypoint: travel.teleportToWaypoint, teleportTo: travel.teleportTo,
            refreshHUD: hud.refreshHUD, bowAim: hunting.bowAim, bowDrawing: hunting.bowDrawing,
            cancelBowDraw: hunting.cancelBowDraw,
            canAim: hunting.canAim, startAim: hunting.startAim, releaseAim: hunting.releaseAim, releaseClick: hunting.releaseClick, eat: gathering.eat,
            closeFind: finds.closeFind, findOpen: finds.findOpen, toggleTorch: finds.toggleTorch, endFishing: angling.endFishing, MOVES: work.MOVES,
            get playerAction() {
                return work.playerAction;
            }, set playerAction(value) {
                work.playerAction = value;
            }, toggleBuild: work.toggleBuild,
            get openCabinet() {
                return storage.openCabinet;
            }, closeStorage: storage.closeStorage, footing: fields.footing,
            get menuChoices() {
                return menus.menuChoices;
            }, choiceMenuOpen: menus.choiceMenuOpen, openActionMenu: menus.openActionMenu,
            closeChoiceMenu: menus.closeChoiceMenu, interact: actions.interact, collect: actions.collect, startGame, togglePerf: (...args) => picture.togglePerf(...args), get restartDialogOpen() {
                return restart.restartDialogOpen;
            },
            openRestartDialog: restart.openRestartDialog, closeRestartDialog: restart.closeRestartDialog, get camDist() {
                return camDist;
            },
            set camDist(value) {
                camDist = value;
            }, vesselAction: (...args) => drinking.vesselAction(...args),
            toggleRest: (...args) => resting.toggleRest(...args), standUp: (...args) => resting.standUp(...args), get climbing() {
                return climbing;
            },
            get ownEyes() {
                return playerView.ownEyes;
            }
        });
        const sky = IA.WeatherSky.create(THREE, {
            reducedMotion, terrain, waterLevelAt, groundH, scene, camera, atmosphere, get starMat() {
                return starMat;
            },
            get starPoints() {
                return starPoints;
            }, windTime: fading.windTime, windForce: fading.windForce,
            get lighthouseLamp() {
                return sights.lighthouseLamp;
            }, get lighthouseBeam() {
                return sights.lighthouseBeam;
            }, places, S, parts, home,
            get AC() {
                return sound.AC;
            }, get weatherSound() {
                return sound.weatherSound;
            }, sfx: sound.sfx, isNight, absHours
        });

        /* ================= Update ================= */
        let camDist = IA.CameraDistance.START;
        let hudTimer = 0, chunkTimer = 0, saveTimer = 8, plantedTimer = 2;
        const drinking = IA.Drinking.create({
            entities, clamp, terrain, LAKES, riverInfo, waterLevelAt, groundH, trenches: riverside.trenches, riverCourses: riverside.riverCourses,
            logBridges: riverside.logBridges, places, S, sfx: sound.sfx, syncSwimTool, crafting, canAfford,
            toast: hud.toast, refreshHUD: hud.refreshHUD, beginAction: work.beginAction, toggleBuild: work.toggleBuild, pits, saving,
            get resting() {
                return resting;
            }
        });
        resting = IA.Resting.create({
            clamp, lerp, smooth, groundH, groundSlope, S, entities, parts, sameLevel, home, sfx: sound.sfx, toast: hud.toast, refreshHUD: hud.refreshHUD,
            get playerAction() {
                return work.playerAction;
            }, set playerAction(value) {
                work.playerAction = value;
            },
            nearestSleepSpot: sleeping.nearestSleepSpot, input, get climbing() {
                return climbing;
            }, get mineCart() {
                return mineCart;
            }, get movement() {
                return movement;
            }
        });

        const prompt = IA.InteractionPrompt.create({
            entities, waterLevelAt, forestStreamer: forest.forestStreamer, treeGrid: planting.treeGrid, reedBeds: planting.reedBeds,
            seaLife, forage, ITEMS: resources.ITEMS, nodes: resources.nodes, controlHeading: aiming.controlHeading, markerGoal: aiming.markerGoal,
            hideActionSector: aiming.hideActionSector, updateActionSector: aiming.updateActionSector, places, S,
            parts, craftContext: home.craftContext,
            TOOLS, nearCampfire: crafting.nearCampfire, partName: building.partName,
            placingAction: building.placingAction, sitingAction: building.sitingAction, get siting() {
                return building.siting;
            },
            get mineCart() {
                return mineCart;
            }, get mineSpots() {
                return mining.mineSpots;
            }, rockFaceHere: mining.rockFaceHere, pruneLeft: mining.pruneLeft,
            get thrownSpear() {
                return hunting.thrownSpear;
            }, bowAim: hunting.bowAim, nearestAnimal: hunting.nearestAnimal, nameOf: hunting.nameOf,
            gameAround: hunting.gameAround, huntAction: hunting.huntAction, stuckArrowNear: hunting.stuckArrowNear, crownLeft: gathering.crownLeft,
            isPlantedAppleHole: apples.isPlantedAppleHole, plantedAppleTree: apples.plantedAppleTree, applesLeft: apples.applesLeft,
            appleReserve: apples.appleReserve, nearestFallenApple: apples.nearestFallenApple, netAction: gathering.netAction,
            fishing: angling.fishing,
            castSpot: angling.castSpot, get openCabinet() {
                return storage.openCabinet;
            }, nearestCabinet: storage.nearestCabinet, absHours,
            nearestWindfall: felling.nearestWindfall, nearestBoulder: felling.nearestBoulder, barkStripsLeft: felling.barkStripsLeft,
            tallGrassAhead: fields.tallGrassAhead, fieldAction: fields.fieldAction, isGiantTree: treeWork.isGiantTree,
            digSpot: pits.digSpot,
            digBlockReason: pits.digBlockReason, trenchAction: pits.trenchAction, choiceMenuOpen: menus.choiceMenuOpen, actionsHere: menus.actionsHere,
            nearestSleepSpot: sleeping.nearestSleepSpot, freshWaterNear: drinking.freshWaterNear, drinkContext: drinking.drinkContext,
            boundCode, isCollect: actions.isCollect,
            get climbing() {
                return climbing;
            }
        });
        const movement = IA.PlayerMovement.create({
            clamp, terrain, WALK_SPEED, SPRINT_SPEED, coastRadius, waterLevelAt, waterDepthAt, groundH, held, sprintHeld, tire, hungerBy,
            collisionGrid: instancing.collisionGrid, forestStreamer: forest.forestStreamer, vineRocks, rockArches, logBridges: riverside.logBridges,
            raisedFloorAt: riverside.raisedFloorAt, stoneFloorAt: riverside.stoneFloorAt, get crags() {
                return cliffs.crags;
            }, places, S, home,
            noiseBurst: sound.noiseBurst, sfx: sound.sfx, syncSwimTool, toast: hud.toast, refreshHUD: hud.refreshHUD, hunting, findOpen: finds.findOpen,
            MOVES: work.MOVES, get playerAction() {
                return work.playerAction;
            }, stepAction: work.stepAction,
            get openCabinet() {
                return storage.openCabinet;
            }, get grassHold() {
                return fields.grassHold;
            }, wadeThroughGrass: fields.wadeThroughGrass,
            footing: fields.footing, sinkIn: fields.sinkIn, menus, input, get weatherNow() {
                return sky.weatherNow;
            }, windDir: sky.windDir,
            get canopyHere() {
                return sky.canopyHere;
            }, updateSwimState: drinking.updateSwimState, standUp: resting.standUp, get motion() {
                return motion;
            },
            get climbing() {
                return climbing;
            }, get playerView() {
                return playerView;
            }, get angling() {
                return angling;
            }, get lava() {
                return sights.lava;
            },
            get downhill() {
                return downhill;
            }
        });
        const downhill = IA.PlayerDownhill.create({
            S, terrain, groundH, groundSkin: meadow.groundSkin, softGround: shore.softGround, collisionGrid: instancing.collisionGrid,
            forestStreamer: forest.forestStreamer, home, movePlayer: movement.movePlayer, waterDepthAt, noiseBurst: sound.noiseBurst, sfx: sound.sfx,
            toast: hud.toast, refreshHUD: hud.refreshHUD, chipBurst: puffs.chipBurst, input, hunting, holdState: work.holdState, angling,
            set playerAction(value) {
                work.playerAction = value;
            }, get weatherNow() {
                return sky.weatherNow;
            }
        });
        /* What the lava does to plants and water it touches (lava-contact.js). */
        const lavaContact = IA.LavaContact.create(THREE, scene, {
            plan: sights.lava.plan, clock: sights.lava.clock, quality: atmosphere.quality, software: softwareRenderer, tone: sound.tone, noiseBurst: sound.noiseBurst,
            world: {
                ground: groundH, water: waterDepthAt,
                grass: (function () {
                    const cover = {}; return function (x, z) {
                        meadow.sampleGround(x, z, cover); return Math.max(cover.meadow, cover.forest * 0.8);
                    };
                })(),
                trees: function (x, z, reach) {
                    function near(t) {
                        return Math.abs(t.x - x) < reach && Math.abs(t.z - z) < reach;
                    }
                    const list = planting.treeRegistry.filter(function (t) {
                        return !t.removed && near(t);
                    }).map(function (t) {
                        return { x: t.x, y: groundH(t.x, t.z), z: t.z, height: t.height || 8, r: t.collider && t.collider.r, felled: t.felled };
                    });
                    Object.values(forest.forestStreamer.chunks).forEach(function (chunk) {
                        chunk.entries.forEach(function (t) {
                            if (near(t)) {
                                list.push(t);
                            }
                        });
                    });
                    return list.concat(cliffs.charred.filter(near));
                }
            }
        });
        const motion = IA.WorldMotion.create({
            camera, atmosphere, waterLook: waters.waterLook, songbirds, writeEntry: instancing.writeEntry,
            updateButterflies: butterflyLife.updateButterflies, lava: sights.lava, lavaContact, windDir: sky.windDir, get volcanoSmoke() {
                return sights.volcanoSmoke;
            },
            get volcanoEmbers() {
                return sights.volcanoEmbers;
            }, seaLife, pondLife, forage, nodes: resources.nodes, setNodeScale: resources.setNodeScale,
            seaRocks, get riverView() {
                return riverside.riverView;
            }, riverLook: riverside.riverLook, S,
            parts, wildlife, home, noiseBurst: sound.noiseBurst, crafting,
            apples, get openCabinet() {
                return storage.openCabinet;
            }, absHours, get grassHold() {
                return fields.grassHold;
            }, input,
            get weatherNow() {
                return sky.weatherNow;
            }, weatherView: sky.weatherView, updateWeather: sky.updateWeather
        });
        /** Render only what is near the player; grass and forest follow. */
        function refreshSurroundings(dt) {
            chunkTimer -= dt;
            if (chunkTimer <= 0) {
                chunkTimer = 0.45;
                instancing.updateChunkVisibility(camera.position.x, camera.position.z);
                stones.updateBoulderVisibility(camera.position.x, camera.position.z);
                stones.updateDistantDetail(camera.position.x, camera.position.z);
                felling.updateFelledVisibility(camera.position.x, camera.position.z);
                felling.deadwood.update(S.px, S.pz, false);
            }
            meadow.updateGrass();
            pits.updatePitCutouts(false);
            pits.runTrenches(dt);
            forest.forestStreamer.step();
            meadow.followLocalGround(S.px, S.pz);
        }
        const preview = IA.BuildPreview.create({
            S, groundH, building, placing, crafting
        });
        const needs = IA.DayAndNeeds.create({
            entities, S, SIGHTS, parts, hud, logbook, pits, treeWork, round, sound, saving, places, sights, home, resting, prompt, camera, atmosphere, groundH,
            get climbing() {
                return climbing;
            }, get debug() {
                return gameSettings.debug;
            }
        });
        const climbing = IA.PlayerClimbing.create(THREE, {
            entities,
            models, clamp, lerp, smooth, config, waterDepthAt, groundH, scene, tire, hungerBy, TRUNK_SHAPES: shapes.TRUNK_SHAPES, trunkBend: shapes.trunkBend,
            trunkRadius: shapes.trunkRadius, forestStreamer: forest.forestStreamer, treeRegistry: planting.treeRegistry, player, vineRocks,
            raisedFloorAt: riverside.raisedFloorAt, get crags() {
                return cliffs.crags;
            }, controlHeading: aiming.controlHeading, places, S,
            standingHeight: home.standingHeight, noiseBurst: sound.noiseBurst, sfx: sound.sfx, ICONS: bag.ICONS, syncSwimTool,
            toast: hud.toast, refreshHUD: hud.refreshHUD, bumpChip: hud.bumpChip, crownLeft: gathering.crownLeft, pickInCrown: gathering.pickInCrown,
            isPlantedAppleHole: apples.isPlantedAppleHole, plantedAppleTree: apples.plantedAppleTree, appleKeyOf: apples.appleKeyOf,
            get playerAction() {
                return work.playerAction;
            },
            set playerAction(value) {
                work.playerAction = value;
            }, absHours, felledKey: felling.felledKey, treePartsOf: felling.treePartsOf,
            choiceMenuOpen: menus.choiceMenuOpen, openChoiceMenu: menus.openChoiceMenu, menuChoiceButton: menus.menuChoiceButton, saveGame: saving.saveGame,
            get weatherNow() {
                return sky.weatherNow;
            }, movePlayer: movement.movePlayer, wishedDirection: movement.wishedDirection,
            hunting, input,
            get landedWith() {
                return playerView.landedWith;
            }, set landedWith(value) {
                playerView.landedWith = value;
            }, get session() {
                return session;
            }
        });
        /** Puts the figure where the player is; on a wall it leans with the rock. */
        function showPlayer() {
            let lean = 0;
            if (handsOnWall !== !!climbing.climb) {
                handsOnWall = !!climbing.climb; refreshToolVisibility();
            }
            if (climbing.climb) {
                fields.footing.reset();
            }
            player.position.set(S.px, S.py - fields.footing.sink, S.pz);
            if (climbing.climb && !climbing.climb.fall) {
                lean = climbing.climb.surface.at().lean * (climbing.climb.done ? 1 - smooth(0.2, 0.8, climbing.climb.done.t) : 1);
                if (climbing.climb.t < climbing.climb.reach) {
                    player.position.lerpVectors(climbing.climb.from, player.position, smooth(0, climbing.climb.reach, climbing.climb.t));
                }
            }
            player.rotation.set(lean, S.face, 0, "YXZ");
        }
        function update(dt, tNow) {
            input.pollGamepad(dt);
            /* The environment is always alive. */
            motion.animateWorld(dt, tNow);
            session.mpTick(dt, tNow);
            if (S.mode === "playing") {
                angling.updateFishing(dt, tNow);
            }
            felling.updateStorm(dt);
            felling.updateFelledTrees(dt);
            hunting.updateBowAim(dt, tNow);
            hunting.updateProjectiles(dt);
            motion.updateBushes(dt, tNow);
            puffs.updateBursts(dt);
            motion.shakeTrees(dt, tNow);
            apples.updateFallenApples(dt);
            plantedTimer -= dt;
            if (plantedTimer <= 0) {
                plantedTimer = 2.5;
                pits.updatePlanted();
                treeWork.regrowCheck();
                climbing.checkTreeGear();
            }
            motion.animateBuildings(dt, tNow);
            entities.update(dt);
            motion.regrowNodes(dt);
            refreshSurroundings(dt);
            aiming.fadeMarker(dt, tNow); aiming.fadeSector(dt); aiming.updateAimDot();
            preview.showBuildSpot(dt);
            if (S.mode === "menu") {
                if (!reducedMotion) {
                    S.menuAngle += dt * 0.045;
                }
                const view = playerView.menuView(), eye = IA.MenuView.place(view, view.at, Math.sin(S.menuAngle), playerView.menuTop);
                camera.position.set(eye.x, eye.y, eye.z);
                camera.lookAt(view.at.x - view.x * 60, view.at.y + 4.5, view.at.z - view.z * 60);
                player.position.set(S.px, S.py, S.pz);
                player.rotation.y = S.face;
                playerView.animatePlayer(dt, tNow);
                sky.updateSky();
                return;
            }
            if (S.mode !== "playing") {
                /* Who died lies in bed until the player goes on. */
                if (S.mode === "over" && S.resting) {
                    showPlayer(); playerView.animatePlayer(dt, tNow);
                }
                playerView.orbitCam(dt, tNow, true);
                sky.updateSky();
                return;
            }

            S.playTime += dt;
            if (!S.sleeping) {
                crafting.updateCrafting(dt);
            }

            /* While the sleep fade runs, the chosen plan owns time and vitals:
               no clock, discovery or survival tick may race it or kill the sleeper. */
            if (!S.sleeping) {
                needs.advanceDay(dt);
                needs.discoverSights(dt);
            }
            let moving = { sprint: false }, fatalFall;
            if (climbing.climb) {
                fatalFall = climbing.stepClimb(dt);
            } else if (mineCart.riding) {
                mineCart.step(dt);
            } else if (S.skid) {
                downhill.step(dt); fatalFall = movement.settleBody(dt, tNow);
            } else if (!climbing.autoClimb(dt)) {
                /* Pushing straight at a steep, continuous wall grabs hold instead
                   of walking; everything else walks, works and settles as before. */
                moving = movement.walk(dt);
                work.stepAction(dt, moving.wants);
                resting.stepResting(dt);
                fatalFall = movement.settleBody(dt, tNow);
            }
            showPlayer();
            playerView.animatePlayer(dt, tNow);
            tracks.update(dt, {
                parts: pParts, animation: playerView.playerAnimation, low: input.stance.low, wet: sky.weatherNow.rain,
                free: !S.swimming && !climbing.climb && !S.skid && !S.resting && !S.onStone
            });

            if (!S.sleeping) {
                needs.survive(dt, moving.sprint);
            }
            /* Debug mode: falls and the like hurt, but health never reaches zero. */
            if (gameSettings.debug && S.health < 1) {
                S.health = 1;
            }
            needs.showWarning();
            if (!S.sleeping && S.health <= 0) {
                S.health = 0;
                round.loseGame(downhill.takeFatal() || needs.deathReason(fatalFall));
            }

            songbirds.sing(dt);

            places.update(S.px, S.py, S.pz, dt);
            oldPathsView.update(S.px, S.pz);
            building.lookAtParts(dt);
            finds.updateTorch(dt, tNow);
            prompt.nearestInteract();
            work.stepHoldAction(moving.wants);
            playerView.orbitCam(dt, tNow, false);
            sky.updateSky();
            const camWater = waterLevelAt(camera.position.x, camera.position.z);
            const underF = clamp((camWater - camera.position.y) / 1.4, 0, 1);
            const underEl = $("underwater");
            /* Only a stand-in where the water is not drawn (Atmosphere.setDive). */
            if (underEl) {
                underEl.style.opacity = atmosphere.quality === "low" ? underF * 0.92 : 0;
            }
            atmosphere.setDive(waterDepthAt(camera.position.x, camera.position.z) > 0 ? camWater - camera.position.y : 0, camWater > 0.05);

            hudTimer -= dt;
            if (hudTimer <= 0) {
                hudTimer = 0.18; hud.refreshHUD();
            }
            /* Autosave every 8 seconds. */
            saveTimer -= dt;
            if (saveTimer <= 0) {
                saveTimer = 8; saving.saveGame();
            }

            /* Compass. */
            const heading = Math.atan2(-Math.sin(S.yaw), Math.cos(S.yaw));
            const deg = ((heading * 180 / Math.PI) + 360) % 360;
            const stripW = 47.5 * 8;
            minimap.putStyle($("compassStrip"), "transform", "translateX(" + (95 - 23.75 - stripW - deg / 360 * stripW).toFixed(1) + "px)");
            minimap.updateWaypointHud();
        }
        mineCart = IA.MineCart.create(THREE, {
            scene, places, groundH, S, noiseBurst: sound.noiseBurst, tone: sound.tone, toast: hud.toast, refreshHUD: hud.refreshHUD,
            wishedDirection: movement.wishedDirection, resting, input
        });
        const playerView = IA.PlayerView.create(THREE, {
            get downhill() {
                return downhill;
            },
            clamp, lerp, smooth, reducedMotion, waterLevelAt, groundH, camera, fading,
            player, pParts, vineRocks, rockArches, get crags() {
                return cliffs.crags;
            }, places, S, parts, home, hunting, angling,
            get playerAction() {
                return work.playerAction;
            }, footing: fields.footing, input, get camDist() {
                return camDist;
            },
            get restMove() {
                return resting.restMove;
            }, climbing
        });

        const tracks = IA.Tracks.create(THREE, {
            S, scene, groundHeight: meadow.bankedGroundH, skinAt: meadow.groundSkin, softGround: shore.softGround, absHours,
            low: softwareRenderer || atmosphere.quality === "low",
            firm: function (x, z, y) {
                return waterDepthAt(x, z) > 0.05 || oldPaths.cover(x, z) > 0.4 || places.floorAt(x, z, y) !== null || riverside.raisedFloorAt(x, z, y) !== null ||
      meadow.grassClearings(x, z, 0).some(function (c) {
          return !c.covers || c.covers(x, z);
      });
            }
        });

        session = IA.MultiplayerSession.create(THREE, {
            showLoading, reducedMotion, config, models, terrain, groundH, scene, hammerRocks: instancing.hammerRocks, updateHammerRock: instancing.updateHammerRock,
            forestStreamer: forest.forestStreamer, reedBeds: planting.reedBeds,
            boulders: stones.boulders, updateBoulderVisual: stones.updateBoulderVisual, tallGrass: meadow.tallGrass, tallGrassView: meadow.tallGrassView,
            pParts, refreshToolVisibility, seaLife, pondLife, forage, ITEMS: resources.ITEMS, nodes: resources.nodes, emptyNode: resources.emptyNode,
            palmTrees: resources.palmTrees, trenches: riverside.trenches, S, get restMove() {
                return resting.restMove;
            },
            entities,
            parts, initAudio: sound.initAudio,
            refreshToolBelt: bag.refreshToolBelt, toast: hud.toast, refreshHUD: hud.refreshHUD, bowAim: hunting.bowAim, bowDrawing: hunting.bowDrawing,
            remoteShot: hunting.remoteShot, palmNuts: gathering.palmNuts, showNuts: gathering.showNuts, appleCrop: apples.appleCrop,
            isPlantedAppleHole: apples.isPlantedAppleHole, plantedAppleTree: apples.plantedAppleTree, showApples: apples.showApples,
            showAllWildApples: apples.showAllWildApples, get playerAction() {
                return work.playerAction;
            }, absHours,
            get deadwoodCut() {
                return felling.deadwoodCut;
            }, set deadwoodCut(value) {
                felling.deadwoodCut = value;
            }, deadwood: felling.deadwood,
            restoreFelled: felling.restoreFelled, showReeds: fields.showReeds,
            farm: fields.farm, leadRivers: pits.leadRivers, showTrenches: pits.showTrenches,
            get leavingPage() {
                return leavingPage;
            }, set leavingPage(value) {
                leavingPage = value;
            }, startGame, saveGame: saving.saveGame,
            saveNum: saving.saveNum, applySave: saving.applySave, stance: input.stance, gearBook: climbing.gearBook, climbing, player, tracks,
            /* The MMO chat line asks these before Enter may open it. */
            get settingsOpen() {
                return dialogs.settingsOpen;
            }, get helpOpen() {
                return dialogs.helpOpen;
            },
            get restartDialogOpen() {
                return restart.restartDialogOpen;
            }, get bindingCapture() {
                return dialogs.bindingCapture;
            },
            choiceMenuOpen: menus.choiceMenuOpen, findOpen: finds.findOpen,
            get openCabinet() {
                return storage.openCabinet;
            }, get debug() {
                return gameSettings.debug;
            },
            debugCommands: IA.DebugCommands.create({ S, sky, toast: hud.toast, refreshHUD: hud.refreshHUD, get debug() {
                return gameSettings.debug;
            } })
        });
        const picture = IA.SceneView.create(THREE, {
            S, scene, camera, renderer, rendererName, atmosphere, places, player, puffs, meadow, riverside, waters
        });
        /* Changes from outside, with copies of the game from before. */
        const worldEdits = IA.WorldEdits.create({
            S, treeRegistry: planting.treeRegistry, forestStreamer: forest.forestStreamer, boulders: stones.boulders, updateBoulderVisual: stones.updateBoulderVisual,
            hammerRocks: instancing.hammerRocks, nodes: resources.nodes, setNodeScale: resources.setNodeScale, writeEntry: instancing.writeEntry,
            standingHeight: home.standingHeight, groundH, waterDepthAt, waterLevelAt, placeNames, saveGame: saving.saveGame, applySave: saving.applySave, resetGame,
            refreshHUD: hud.refreshHUD, refreshToolBelt: bag.refreshToolBelt, refreshToolVisibility, toast: hud.toast, ITEMS: resources.ITEMS, TOOLS,
            get climb() {
                return climbing.climb;
            }, get multiplayer() {
                return session.mp;
            }
        });
        /* For testing: Claude on the same computer can look on and play (docs/claude-link.md). */
        let beginning = true;   // until the start screen shows, or the game goes on by itself
        const claude = IA.ClaudeTools.create(THREE, {
            S, scene, camera, renderer, atmosphere, terrain, places, sights: SIGHTS, wildlife, sky, boundCode, togglePerf: picture.togglePerf, teleportTo: travel.teleportTo, startGame, saveGame: saving.saveGame,
            refreshHUD: hud.refreshHUD, groundH, waterDepthAt, rendererName, get perfMeter() {
                return picture.perfMeter;
            }, get debug() {
                return gameSettings.debug;
            }, get beginning() {
                return beginning;
            },
            get climb() {
                return climbing.climb;
            }, get ownEyes() {
                return playerView.ownEyes;
            }, get playerAction() {
                return work.playerAction;
            },
            get multiplayer() {
                return session.mp;
            }, worldEdits
        });
        /* ================= Main loop ================= */
        await loadStep(97, phrase("game.loadingSavedGame"));
        saving.initSave();
        IA.diagnostics = IA.Diagnostics.collect({
            config, terrain, planting, forest, fading, stones, resources, seaLife, forage, shoreDistance, groundH, palmHabitatAt, distantIslands, atmosphere,
            saveKey: saveRepository.key, fps: function () {
                return fpsValue;
            }
        });
        if (window.console && console.info) {
            console.info("[Insel Adventure]", IA.diagnostics);
        }
        player.position.set(S.px, S.py, S.pz);
        player.rotation.y = S.face;
        hud.refreshHUD();
        sky.updateSky();

        let lastT = performance.now(), lastRenderT = lastT;
        /* Discreet FPS counter, bottom left: frames are counted over a
           half-second window and the label is written only when the rounded
           value changes, so it stays steady and costs no per-frame DOM work. */
        const fpsEl = $("fpsCounter");
        let fpsValue = 0, fpsFrames = 0, fpsWindowStart = lastT;
        const STILL_STEP = 30;   // ms between two pictures where a slow one will do
        let stillFrames = 0, lastPicture = 0;
        picture.openAsBefore();
        /**
         * WebGPU compiles shaders behind the back of the page: the menu would open while
         * the graphics card is still at it, and whoever starts the game sees a frozen
         * picture. So everything around the player and one thing of every kind on the
         * island is drawn once behind the loading screen, and the menu waits until the
         * card is done.
         */
        let warming = false;
        const WARM_VIEWS = 4, WARM_MOST = 120000;   // ms after which the menu opens anyway
        async function warmUp() {
            const yaw = S.yaw;
            let putBack = null;
            warming = true;
            try {
                places.update(S.px, S.py, S.pz, 0);
                for (let i = 0; i < WARM_VIEWS; i++) {
                    await loadStep(97 + i * 0.5, phrase("game.preparingGraphics"));
                    S.yaw = yaw + i * 2 * Math.PI / WARM_VIEWS;
                    playerView.orbitCam(0, 0, false);
                    sky.updateSky();
                    chunkTimer = 0; refreshSurroundings(0);
                    instancing.instanceBatcher.flush();
                    atmosphere.steady.waitForAll();
                    if (!i) {
                        putBack = atmosphere.steady.showAll(wildlife.samples());
                    }
                    picture.renderView();
                    if (putBack) {
                        putBack(); atmosphere.shadow.plan.reset();
                    }   // the samples leave no shadow behind
                    putBack = null;
                }
                await Promise.race([renderer.backend.device.queue.onSubmittedWorkDone(), new Promise(function (resolve) {
                    setTimeout(resolve, WARM_MOST);
                })]);
            } catch (/** @type {any} */ err) {
                showErr(err && err.message ? err.message : String(err));
            } finally {
                if (putBack) {
                    putBack();
                } S.yaw = yaw; warming = false; chunkTimer = 0; lastT = lastRenderT = performance.now();
            }
        }
        function frame(now) {
            requestAnimationFrame(frame);
            /* The card behind must not freeze the game: movement used to crawl and
               snap back after loading while pictures queued up. Only drawing waits. */
            const cardBehind = IA.WebGpu.active && atmosphere.steady.queue.full;
            if (warming) {
                return;
            }
            try {
                const dt = Math.min(0.05, (now - lastT) / 1000);
                lastT = now;
                const begun = performance.now();
                if (!cardBehind) {
                    fpsFrames++;
                }
                const fpsElapsed = now - fpsWindowStart;
                if (fpsElapsed >= 500) {
                    /* A long gap means the tab was hidden; skip that window instead
                       of showing a near-zero value for the pause. */
                    if (fpsElapsed < 2000) {
                        const nextFps = Math.round(fpsFrames * 1000 / fpsElapsed);
                        if (nextFps !== fpsValue) {
                            fpsValue = nextFps;
                            if (fpsEl) {
                                fpsEl.textContent = fpsValue + " FPS";
                            }
                        }
                    }
                    fpsFrames = 0;
                    fpsWindowStart = now;
                }
                /* Everything stands still behind this dialog, so the last picture stays good.
                   The settings pause the game the same way in single player; in a
                   room the world keeps running for the others. */
                /* Pause only while a dialog is visibly open: a stuck flag after the
                   start dialog froze movement to a crawl with the picture snapping back. */
                const paused = (restart.restartDialogOpen && document.getElementById("restartOverlay").classList.contains("open")) ||
      (dialogs.settingsOpen && !session.mp.role && document.getElementById("settingsOverlay").classList.contains("open"));
                if (paused && (stillFrames = (stillFrames + 1) % 20)) {
                    lastRenderT = now; return;
                }
                if (!paused) {
                    update(dt, now / 1000);
                }
                fading.updateTreeFading(dt);
                instancing.instanceBatcher.flush();
                /* Before the time since the last picture is taken: it has to show how slow the card is. */
                if (cardBehind) {
                    return;
                }
                /* End screens and the large map do with half the pictures; a machine
                   slower than that draws every one. They say nothing about its speed. */
                const calm = S.mode === "over" || S.mode === "win" || minimap.mapExpanded();
                const sinceLast = now - lastRenderT;
                if (!calm && !picture.perfRuns && atmosphere.monitor((now - lastRenderT) / 1000)) {
                    seaLife.setQuality(atmosphere.quality);
                    meadow.grass.setQuality(atmosphere.quality);
                    meadow.tallGrassView.setQuality(atmosphere.quality);
                    instancing.setTreeLod(atmosphere.quality);
                    forest.forestStreamer.refreshLod();
                }
                lastRenderT = now;
                if (calm && now - lastPicture < STILL_STEP) {
                    return;
                }
                lastPicture = now;
                const drawn = performance.now();
                if (picture.perfMeter && picture.perfMeter.open) {
                    picture.perfMeter.measure(picture.perfMeter.draw, performance.now() - begun, sinceLast);
                } else {
                    picture.renderView();
                }
                if (claude.link.connected) {
                    claude.frame(sinceLast, drawn - begun, performance.now() - drawn);
                }
                if (IA.WebGpu.active) {
                    atmosphere.steady.queue.add(renderer.backend.device.queue.onSubmittedWorkDone());
                }
            } catch (/** @type {any} */ err) {
                showErr(err && err.message ? err.message : String(err));
            }
        }
        requestAnimationFrame(frame);
        await papersReady();
        if (IA.WebGpu.active) {
            await warmUp();
        }
        await loadStep(100, phrase("game.ready"));
        islandReady = true;
        hideLoading();
        $("menuOverlay").classList.add("open");
        try {
            $("btnStart").focus({ preventScroll: true });
        } catch (e) { /* focus is a nicety */ }
        /* The renderer was switched in the middle of a game: go on right there. */
        if (IA.WebGpu.resuming() && saving.saveLoaded) {
            startGame();
        }
        beginning = false;
        claude.link.look();
        /* Small debug/test handle: lets automated checks and the browser
           console inspect live state without reaching into the closure. */
        window.InselAdventureGame = {
            get state() {
                return S;
            },
            get entities() {
                return entities;
            },
            get buildingKinds() {
                return home.KINDS;
            },
            get caves() {
                return places.caves;
            },
            get boulders() {
                return stones.boulders;
            },
            get hammerRocks() {
                return instancing.hammerRocks;
            },
            get inputMode() {
                return aiming.inputMode;
            },
            get camDist() {
                return camDist;
            },
            get nodes() {
                return resources.nodes;
            },
            planter,
            get craftQueue() {
                return crafting.craftQueue;
            },
            get activeBuild() {
                return crafting.activeBuild;
            },
            get parts() {
                return parts;
            },
            get openCabinet() {
                return storage.openCabinet;
            },
            get seaLife() {
                return seaLife;
            },
            get forage() {
                return forage;
            },
            get palmTrees() {
                return resources.palmTrees;
            },
            get appleTrees() {
                return planting.appleTrees;
            },
            get appleCrop() {
                return apples.appleCrop;
            },
            get fallenApples() {
                return apples.fallenApples;
            },
            get trees() {
                return planting.treeRegistry;
            },
            get climb() {
                return climbing.climb;
            },
            get multiplayer() {
                return session.mp;
            },
            get bowAim() {
                return hunting.bowAim;
            },
            get projectiles() {
                return hunting.projectiles;
            },
            startBowDraw: hunting.startBowDraw,
            releaseBowDraw: hunting.releaseBowDraw,
            cancelBowDraw: hunting.cancelBowDraw,
            startAim: hunting.startAim,
            releaseAim: hunting.releaseAim,
            cancelAim: hunting.cancelAim,
            shoreDistance: shoreDistance,
            palmHabitatAt: palmHabitatAt,
            groundH: groundH,
            get fishing() {
                return angling.fishing;
            },
            castRod: angling.startCast,
            reelRod: angling.reelIn,
            interact: actions.interact,
            toggleBuild: work.toggleBuild,
            toggleInventory: dialogs.toggleInventory,
            toggleLogbook: logbook.toggleLogbook
        };
    }
    function bootSafely() {
        boot().catch(function (err) {
            const box = document.getElementById("errBox");
            if (box) {
                box.style.display = "block";
                box.textContent = window.InselAdventure.phrase("game.errorMsg", { msg: err && err.message ? err.message : String(err) });
            }
        });
    }
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", function () {
            setTimeout(bootSafely, 30);
        });
    } else {
        setTimeout(bootSafely, 30);
    }
})();

