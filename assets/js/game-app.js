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
 * - The parts of the running game: from workshops.js to the last script before
 *   this one in index.html. Each is a create(game) that names what it needs.
 * - This file: the order in which the island is built, the wiring of all parts,
 *   what E starts, winning, losing, starting over, and the main loop.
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
var errBox = document.getElementById("errBox");
function showErr(msg) { errBox.style.display = "block"; errBox.textContent = phrase("game.errorMsg", { msg }); }
window.addEventListener("error", function (e) { showErr(e.message || "unbekannt"); });
window.addEventListener("unhandledrejection", function (e) { showErr(String(e.reason)); });

var IA = window.InselAdventure;
var phrase = IA.phrase;
var $ = function (id) { return document.getElementById(id); };
/* Loading screen: real steps of the island generation below call
   loadStep(pct, label) before their block of work; the bar only ever
   moves forward. showLoading also covers restarts and the reloads for
   another island size, so no half-ready menu is ever clickable. */
var islandReady = false;
var loadShownPct = 0;
function setLoad(pct, label) {
  loadShownPct = Math.max(loadShownPct, Math.min(100, pct));
  var fill = $("loadFill"), pctEl = $("loadPct"), bar = $("loadBar");
  if (fill) fill.style.width = loadShownPct + "%";
  if (pctEl) pctEl.textContent = Math.round(loadShownPct) + " %";
  if (bar) bar.setAttribute("aria-valuenow", String(Math.round(loadShownPct)));
  if (label && $("loadStep")) $("loadStep").textContent = label;
}
function showLoading(pct, label) {
  loadShownPct = 0;
  setLoad(pct, label);
  $("loadingOverlay").classList.add("open");
}
function hideLoading() { $("loadingOverlay").classList.remove("open"); }
/* The papers of closed dialogs: a browser only fetches a CSS picture once its
   box is shown, so a dialog would open as bare writing over the game. */
var paperPictures = ["sheet", "sheet-wear", "note", "note-wear", "book", "book-wear", "map", "map-wear",
  "planks", "scrap", "strip", "tab0", "tab1", "tab2", "tab3", "slip", "label", "chip", "belt", "patch"].map(function (name) {
  var picture = new Image();
  picture.src = "assets/ui/" + name + ".webp";
  return picture;
});
/** Wait until the papers can be shown, but never longer than a few seconds. */
function papersReady() {
  return Promise.race([
    Promise.all(paperPictures.map(function (picture) { return picture.decode().catch(function () {}); })),
    new Promise(function (resolve) { setTimeout(resolve, 4000); })
  ]);
}
/** Paint the bar, then let the next block of generation run. */
function loadStep(pct, label) {
  setLoad(pct, label);
  return new Promise(function (resolve) {
    var done = false;
    function finish() { if (!done) { done = true; resolve(); } }
    requestAnimationFrame(function () { requestAnimationFrame(finish); });
    /* A hidden tab gets no animation frames; never stall the build. */
    setTimeout(finish, 150);
  });
}
var clamp = IA.MathUtils.clamp;
var lerp = IA.MathUtils.lerp;
var smooth = IA.MathUtils.smooth;
// The deterministic random source as a plain function.
var mulberry = IA.SeededRandom.source;
var rng = mulberry(20261212);
var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ================= Configuration and terrain (domain model) =================
   There is one island, the same for everybody (GameConfig.ISLAND). */
var saveRepository = new IA.SaveGameRepository();
var existingSave = saveRepository.load();
var config = new IA.GameConfig(IA.GameConfig.ISLAND);
await loadStep(6, phrase("game.shapingLand"));
var terrain = new IA.TerrainModel(config);
function D(value) { return config.distance(value); }  // authored distance
function H(value) { return config.height(value); }    // authored height
var WALK_SPEED = config.walkSpeed;
var SPRINT_SPEED = config.sprintSpeed;
var PEAKS = terrain.peaks;
var LAKES = terrain.lakes;
var VOLCANO = terrain.volcano;
var RIVERS = terrain.rivers;
var SPAWN = terrain.spawn;
var LIGHTHOUSE = terrain.lighthouse;
var NW_WRECK = terrain.northWestWreck;
var LANDMARKS = terrain.landmarks;
var TERRAIN_SIZE = terrain.terrainSize;
var TERRAIN_SEG = terrain.terrainSegments;
var TERRAIN_STEP = terrain.terrainStep;
var terrainHeights = terrain.heights;
function coastRadius(theta) { return terrain.coastRadius(theta); }
function vnoise(x, z) { return terrain.noise.value(x / config.scale, z / config.scale); }
/** Random point on the island; d runs from the centre (0) to the coast (1). */
function islandPoint(min, span) {
  var a = rng() * Math.PI * 2, d = min + Math.sqrt(rng()) * span;
  return { x: Math.cos(a) * coastRadius(a) * d, z: Math.sin(a) * coastRadius(a) * d, d: d };
}
function moisture(x, z) { return terrain.moistureAt(x, z); }
/** Unit direction of a river path at point i. */
function pathDirection(path, i) {
  var next = path[Math.min(i + 1, path.length - 1)], last = path[Math.max(i - 1, 0)];
  var x = next.x - last.x, z = next.z - last.z, l = Math.hypot(x, z) || 1;
  return { x: x / l, z: z / l };
}
function riverInfo(x, z) { return terrain.riverInfo(x, z); }
function waterLevelAt(x, z) { return terrain.waterLevelAt(x, z); }
function waterDepthAt(x, z) { return terrain.waterDepthAt(x, z); }
function coastDist(x, z) { return terrain.coastDistance(x, z); }
function inLake(x, z, pad) { return terrain.inLake(x, z, pad); }
// Single grounding query: height of the rendered terrain triangle.
function groundH(x, z) { return terrain.groundHeightAt(x, z); }
function groundSlope(x, z) { return terrain.slopeAt(x, z); }
var _gn = null;
function groundNormal(x, z) {
  if (!_gn) _gn = new THREE.Vector3();
  var v = terrain.slopeVectorAt(x, z);
  return _gn.set(-v.x, 1, -v.z).normalize();
}
function groundBaseY(x, z, r) { return terrain.baseYAt(x, z, r); }
/* Metres inland from the sea shoreline (negative out at sea). */
function shoreDistance(x, z) { return terrain.shoreDistance(x, z); }
/**
 * The one palm rule for every placement path: palms only in the low
 * coastal beach band (see PalmHabitatRules), never inland among the
 * other trees, never on lake or river shores deep inland.
 */
function palmHabitatAt(x, z) {
  var ri = riverInfo(x, z);
  return IA.PalmHabitatRules.isHabitat({
    shoreDistance: shoreDistance(x, z), height: groundH(x, z),
    slope: groundSlope(x, z), inLake: inLake(x, z),
    riverDistance: ri ? ri.dist : 9999
  });
}
/* Low coastal strip where other trees keep out of the palm groves. */
function coastalPalmBandAt(x, z) {
  return IA.PalmHabitatRules.isCoastalBand(shoreDistance(x, z), groundH(x, z));
}

IA.ViewCulling.install(THREE);
IA.Atmosphere.install(THREE);   // before any material exists
var scene = new THREE.Scene();
var camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.5, Math.max(9000, D(6200)));
/* From medium quality on the scene is smoothed in its own target (atmosphere.js). */
/* A canvas without alpha: soft leaf edges must not let the page shine through.
   Three.js always asks for one with alpha, so the context is made here. */
var renderer = IA.WebGpu.renderer || (function () {
  var canvas = document.createElement("canvas"), antialias = /[?&]graphics=low\b/.test(window.location.search);
  return new THREE.WebGLRenderer({ canvas: canvas, antialias: antialias, context: canvas.getContext("webgl2", { alpha: false, antialias: antialias, stencil: false }) || undefined });
})();
renderer.setSize(window.innerWidth, window.innerHeight);
/* A small screen, not merely a narrow window. */
var phone = Math.min(screen.width, screen.height) < 700;
renderer.setPixelRatio(IA.FrameGovernor.pixelRatio(devicePixelRatio, window.innerWidth, window.innerHeight));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
/* Software rendering (preview environments without a GPU) is extremely slow: fewer pixels, no shadows, coarser terrain mesh, shorter part view distances and thinner meadow cards there. Tree completeness, density and crowns are unchanged; real GPU devices keep full quality. */
var softwareRenderer = false;
try {
  var glCtx = renderer.getContext();
  var dbgExt = glCtx.getExtension("WEBGL_debug_renderer_info");
  var rendererName = dbgExt ? String(glCtx.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL)) : "";
  if (/swiftshader|llvmpipe|software/i.test(rendererName)) {
    softwareRenderer = true;
    renderer.setPixelRatio(0.08);
    renderer.shadowMap.enabled = false;
  }
} catch (e) { /* Without debug info, simply use full quality. */ }
if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
$("game").appendChild(renderer.domElement);

/* Light, sky, haze, grading and post-processing live in atmosphere.js.
   ?graphics=low|medium|high pins the quality; otherwise it starts by
   device and steps down when frames stay slow. */
var requestedQuality = new URLSearchParams(window.location.search).get("graphics");
if (["low", "medium", "high"].indexOf(requestedQuality) < 0) requestedQuality = null;
/* Player settings (gear button): graphics quality and key bindings,
   kept in their own storage key so a restart never loses them. The
   ?graphics= parameter still wins for one visit. */
var gameSettings = IA.GameSettings.load();
if (gameSettings.debug) IA.ClaudeLink.watchScene(scene);
function saveSettings() { return IA.GameSettings.store(gameSettings); }
function boundCode(id) { return gameSettings.bindings[id] || null; }
function isBound(id, code) { return !!code && boundCode(id) === code; }
function held(id) { var code = boundCode(id); return !!(code && input.keys[code]); }
function sprintHeld() {
  var code = boundCode("sprint");
  if (code === "ShiftLeft" || code === "ShiftRight") return !!(input.keys.ShiftLeft || input.keys.ShiftRight);
  return !!(code && input.keys[code]);
}
var pinnedQuality = requestedQuality ||
  (gameSettings.quality !== "auto" ? gameSettings.quality : null);
var atmosphere = new IA.Atmosphere(THREE, renderer, scene, {
  quality: pinnedQuality || (softwareRenderer ? "low" : phone ? "medium" : "high"),
  phone: phone, fixedQuality: !!pinnedQuality,
  radius: Math.max(4300, D(4300))
});
if (!softwareRenderer) atmosphere.applyScale();

function mat(color, rough, flat) {
  return new THREE.MeshStandardMaterial({ color: color, roughness: rough == null ? 0.9 : rough, metalness: 0, flatShading: !!flat });
}

/* Everything that costs strength or makes hungry goes through these two;
   how much of it counts is set in SurvivalSystem. */
function tire(amount) { S.stamina = clamp(S.stamina - amount * IA.SurvivalSystem.EFFORT, 0, 100); }
function hungerBy(amount) { S.hunger = clamp(S.hunger - amount * IA.SurvivalSystem.NEED, 0, 100); }

/** Names the scan a plain material gets when the thing is set up, see Surfaces.dress. */
function clad(kind, material) { material.userData.surface = kind; return material; }

/* Stars */
var starMat, starPoints;
(function stars() {
  var n = 900, pos = new Float32Array(n * 3);
  for (var i = 0; i < n; i++) {
    var th = rng() * Math.PI * 2, ph = Math.acos(rng() * 0.95);
    var r = Math.max(4100, D(4100));
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.cos(ph) + 40;
    pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  }
  var g = new THREE.BufferGeometry();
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

/* Island-wide environment for the rock shader, baked once over the terrain:
   R moisture, G forest shade, B river/lake/shore wetness, A dry exposure
   (coast, volcano, high dry ground). Moss and lichen placement in
   nature-models.js reads this, so gorge and forest rocks grow moss while
   exposed coastal and high rocks stay mostly bare. */
function rockEnvironmentTexture() {
  var size = softwareRenderer ? 128 : 256;
  var data = new Uint8Array(size * size * 4);
  for (var y = 0; y < size; y++) {
    for (var x = 0; x < size; x++) {
      var wx = (x / (size - 1) - 0.5) * TERRAIN_SIZE;
      var wz = (y / (size - 1) - 0.5) * TERRAIN_SIZE;
      var h = groundH(wx, wz);
      var d = coastDist(wx, wz);
      var moist = moisture(wx, wz);
      var slope = groundSlope(wx, wz);
      var volcanoDist = Math.hypot(wx - VOLCANO.x, wz - VOLCANO.z);

      var forest = smooth(2.2, 6, h) * (1 - smooth(H(112), H(155), h)) *
        Math.max(smooth(-0.65, 0.30, moist),
          clamp(smooth(H(48), H(82), h) + (wz < D(-650) ? 0.35 : 0), 0, 1)) *
        (1 - smooth(0.62, 1.12, slope)) *
        (1 - smooth(0.94, 0.995, d)) *
        smooth(VOLCANO.r * 0.58, VOLCANO.r * 1.02, volcanoDist);

      var wet = 0;
      var ri = riverInfo(wx, wz);
      if (ri) {
        wet = Math.max(wet, Math.exp(-Math.max(0, ri.dist - D(18)) / D(58)) *
          (ri.dry ? 0.45 : 1));
      }
      LAKES.forEach(function (lake) {
        var lakeDist = Math.hypot(wx - lake.x, wz - lake.z) - lake.r * 0.72;
        wet = Math.max(wet, Math.exp(-Math.max(0, lakeDist) / D(70)));
      });
      wet = Math.max(wet, smooth(0.90, 0.985, d) * (1 - smooth(2, 7, h)) * 0.8);

      var exposure = clamp(
        smooth(0.88, 0.99, d) * 0.55 +
        smooth(VOLCANO.r * 1.02, VOLCANO.r * 0.58, volcanoDist) * 0.9 +
        smooth(H(82), H(135), h) * 0.55 +
        smooth(-0.15, -0.75, moist) * 0.35, 0, 1);

      var i = (y * size + x) * 4;
      data[i] = 255 * clamp((moist + 0.62) / 1.24, 0, 1);
      data[i + 1] = 255 * clamp(forest, 0, 1);
      data[i + 2] = 255 * clamp(wet, 0, 1);
      data[i + 3] = 255 * exposure;
    }
  }
  var texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/* Shared tree and rock parts with their textures (nature-models.js). */
var photoScans = await IA.PhotoScans.load(softwareRenderer || atmosphere.quality === "low" ? 512 : 1024);
var [models, scenes] = await Promise.all([IA.ModelStore.load(THREE), IA.ModelStore.loadScenes()]);
var nature = IA.NatureModels.create(THREE, renderer, {
  scans: photoScans,
  quality: atmosphere.quality,
  rockEnvironment: rockEnvironmentTexture(),
  rockWorldSize: TERRAIN_SIZE
});

await loadStep(20, phrase("game.coastMountainsRivers"));
var ground = IA.IslandGround.create(THREE, {
  clamp, lerp, smooth, terrain, H, VOLCANO, TERRAIN_SIZE, TERRAIN_SEG, TERRAIN_STEP, terrainHeights, vnoise, moisture, riverInfo, scene,
  get softwareRenderer() { return softwareRenderer; }, photoScans, nature
});

await loadStep(32, phrase("game.seaLakesWaterfalls"));
var waters = IA.IslandWater.create(THREE, {
  clamp, smooth, D, LAKES, RIVERS, TERRAIN_SIZE, TERRAIN_SEG, terrainHeights, pathDirection, groundH, scene
});

await loadStep(38, phrase("game.treesGrowing"));
var shapes = IA.TreeShapes.create(THREE, {
  lerp, nature, models
});

/* Distant islands on the horizon: real coarse terrain with irregular
   coastlines, beaches and cliffs, ridges, forest masses and sea stacks
   (distant-islands.js), merged into two draw calls. The built-in
   material picks up the atmosphere haze and day/night light, so the
   islands fade into the horizon like real land across the sea. */
var distantIslands = IA.DistantIslands.create(THREE, {
  quality: atmosphere.quality, distance: D, height: H
});
scene.add(distantIslands);

/* Clouds are part of the sky shader now. World generation shares one random
   sequence, so the draws of the former cloud meshes must still happen:
   otherwise every tree would move and old save games would break. */
(function skipCloudDraws() {
  for (var i = 0; i < 34; i++) {
    var puffs = 3 + Math.floor(rng() * 3);
    for (var j = 0; j < puffs * 3 + 3; j++) rng();
  }
})();

/* Birds. */
var birds = [];
(function makeBirds() {
  var bm = mat(0x2c3e46, 1, true);
  for (var i = 0; i < 7; i++) {
    var b = new THREE.Group();
    var wl = new THREE.Mesh(new THREE.ConeGeometry(0.22, 2.1, 4), bm);
    wl.rotation.z = Math.PI / 2; wl.position.x = -1.05;
    var wr = wl.clone(); wr.rotation.z = -Math.PI / 2; wr.position.x = 1.05;
    var body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), bm);
    body.scale.set(1, 0.8, 1.7);
    var lp = new THREE.Group(); lp.add(wl);
    var rp = new THREE.Group(); rp.add(wr);
    b.add(lp, rp, body);
    scene.add(b);
    birds.push({ g: b, lp: lp, rp: rp, r: 55 + rng() * 55, h: 27 + rng() * 20, sp: 0.028 + rng() * 0.022, ph: rng() * 9 });
  }
})();
var instancing = IA.Instancing.create(THREE, {
  clamp, smooth, D, H, LAKES, vnoise, moisture, riverInfo, groundH, groundSlope, scene, phone, get softwareRenderer() { return softwareRenderer; },
  atmosphere, photoScans, nature, updateGroundTiles: ground.updateGroundTiles, treeTex: shapes.treeTex, treeGeo: shapes.treeGeo,
  get forest() { return forest; }, get fading() { return fading; }
});
var forest = IA.ForestStreaming.create(THREE, {
  limbWidth: shapes.limbWidth, moundAt: shapes.moundAt, config, terrain, D, H, scene, phone, get softwareRenderer() { return softwareRenderer; }, TREE_LOD: instancing.TREE_LOD,
  lodNeeded: instancing.lodNeeded, get PARTS() { return instancing.PARTS; }, qEuler: instancing.qEuler, qDir: instancing.qDir,
  setTint: instancing.setTint, tinted: instancing.tinted, treeFormAt: instancing.treeFormAt, rockWithin: instancing.rockWithin,
  get planting() { return planting; }, get fading() { return fading; }, get riverside() { return riverside; }, get cliffs() { return cliffs; },
  get oldPaths() { return oldPaths; }, get felling() { return felling; }, get lava() { return sights && sights.lava; }
});

await loadStep(46, phrase("game.plantingForest"));
var planting = IA.TreePlanting.create(THREE, {
  smooth, mulberry, get rng() { return rng; }, config, D, H, LAKES, VOLCANO, RIVERS, SPAWN, LANDMARKS, coastRadius, vnoise, islandPoint, moisture,
  pathDirection, riverInfo, inLake, groundH, groundSlope, groundBaseY, shoreDistance, palmHabitatAt, coastalPalmBandAt, siteTaken: ground.siteTaken,
  TRUNK_SHAPES: shapes.TRUNK_SHAPES, limbWidth: shapes.limbWidth, moundAt: shapes.moundAt, treeGeo: shapes.treeGeo, qEuler: instancing.qEuler, qDir: instancing.qDir, tinted: instancing.tinted,
  treeFormAt: instancing.treeFormAt, RIPE_NUT: instancing.RIPE_NUT, GREEN_NUT: instancing.GREEN_NUT, instanceBatcher: instancing.instanceBatcher,
  addInstance: instancing.addInstance, collisionGrid: instancing.collisionGrid, addCollider: instancing.addCollider,
  rockWithin: instancing.rockWithin, get stones() { return stones; }
});

await loadStep(58, phrase("game.rocksStones"));
var stones = IA.StonePlanting.create(THREE, {
  smooth, mulberry, get rng() { return rng; }, set rng(value) { rng = value; }, config, terrain, D, H, PEAKS, VOLCANO, RIVERS, SPAWN, LANDMARKS,
  coastRadius, vnoise, moisture, riverInfo, coastDist, inLake, groundH, groundSlope, groundBaseY, scene, phone,
  get softwareRenderer() { return softwareRenderer; }, nature, siteTaken: ground.siteTaken, qEuler: instancing.qEuler,
  addInstance: instancing.addInstance, collisionGrid: instancing.collisionGrid, stoneTop: instancing.stoneTop, forestStreamer: forest.forestStreamer,
  ROCK_COLS: planting.ROCK_COLS, BASALT_COLS: planting.BASALT_COLS, pick: planting.pick, addRock: planting.addRock, get sights() { return sights; },
  get seaRocks() { return seaRocks; }, get vineRocks() { return vineRocks; }, get rockArches() { return rockArches; }
});
var fading = IA.TreeFading.create(THREE, {
  clamp, smooth, mulberry, reducedMotion, groundH, camera, TREE_LOD: instancing.TREE_LOD, get PARTS() { return instancing.PARTS; },
  sharedGeometry: instancing.sharedGeometry, forestStreamer: forest.forestStreamer, treeGrid: planting.treeGrid, scene, get S() { return S; },
  get climbing() { return climbing; }
});
await loadStep(66, phrase("game.meadowsFlowersTallGrass"));
var meadow = IA.Meadow.create(THREE, {
  clamp, lerp, smooth, reducedMotion, D, H, LAKES, VOLCANO, SPAWN, TERRAIN_SIZE, TERRAIN_SEG, TERRAIN_STEP, vnoise, moisture, riverInfo,
  waterLevelAt, waterDepthAt, groundH, groundSlope, scene, get softwareRenderer() { return softwareRenderer; }, atmosphere,
  siteTaken: ground.siteTaken, get groundColors() { return ground.groundColors; }, get groundAttrs() { return ground.groundAttrs; },
  leafSheet: instancing.leafSheet, sheetMaterial: instancing.sheetMaterial, _dummy: instancing._dummy, _tmpColor: instancing._tmpColor,
  trailDist: stones.trailDist, meadowRng: fading.meadowRng, windTime: fading.windTime, addWind: fading.addWind, get sights() { return sights; },
  get forage() { return forage; }, get resources() { return resources; }, rockNear, get riverside() { return riverside; },
  get shore() { return shore; }, get cliffs() { return cliffs; }, get places() { return places; }, get oldPaths() { return oldPaths; },
  get S() { return S; }, get campfires() { return campfires; }, get huts() { return huts; }, get mats() { return mats; },
  get beds() { return beds; }, get holes() { return holes; }, get wells() { return wells; }, get cabinets() { return cabinets; },
  get workshops() { return workshops; }, everyBuilding, get parts() { return parts; }, get home() { return home; }, absHours,
  get fields() { return fields; }
});
var butterflyLife = IA.ButterflyMeadows.create(THREE, {
  clamp, mulberry, reducedMotion, terrain, D, H, VOLCANO, vnoise, moisture, riverInfo, inLake, groundH, groundSlope, scene,
  meadowRng: fading.meadowRng, plantCanvas: meadow.plantCanvas, finishPlantTex: meadow.finishPlantTex, get S() { return S; }, isNight
});

await loadStep(74, phrase("game.wrecksSpecialPlaces"));
var sights = IA.Landmarks.create(THREE, {
  get rng() { return rng; }, PEAKS, VOLCANO, SPAWN, LIGHTHOUSE, NW_WRECK, LANDMARKS, groundH, groundBaseY, scene, mat, nature,
  groundTex: ground.groundTex, glowTexture: waters.glowTexture, treeTex: shapes.treeTex, treeGeo: shapes.treeGeo,
  collisionGrid: instancing.collisionGrid, addCollider: instancing.addCollider, LEAF_COLS: planting.LEAF_COLS, pick: planting.pick,
  boulderMaterials: stones.boulderMaterials, addTreeFade: fading.addTreeFade, registerFadeUniformTree: fading.registerFadeUniformTree
});

/* ================= Player character =================
   Sculpted and skinned in player-model.js; this file only poses the joints.
   Feet stand exactly on the rendered ground, including on slopes. */
var playerModel = IA.PlayerModel.create(THREE, {
  models,
  detail: softwareRenderer || phone ? 1.6 : 1.2
});
var player = playerModel.root;
var pParts = playerModel.parts;
scene.add(player);
atmosphere.shadow.figure = player;
/* Show hand/belt tools by ownership and selection. */
function refreshToolVisibility() {
  if (typeof S === "undefined" || !S) return;
  TOOL_ORDER.forEach(function (type) {
    var owned = !!S.tools[type];
    var equipped = owned && S.tools.equipped === type &&
      !(type === "spear" && hunting && hunting.thrownSpear);
    if (pParts.handTools[type]) pParts.handTools[type].visible = equipped;
    if (pParts.beltTools[type]) pParts.beltTools[type].visible = owned && !equipped;
  });
  /* A hand closes only around a tool or the torch. */
  var holding = S.tools.equipped !== "hand" && !!S.tools[S.tools.equipped];
  pParts.rightFistMesh.visible = holding;
  pParts.rightOpenMesh.visible = !holding;
}

/* ================= Sea life =================
   Fish schools, crabs, starfish and shells at life size (sea-life.js).
   Created before the resource nodes; it streams around the player. */
var seaLife = IA.SeaLife.create(THREE, {
  scene: scene,
  groundH: groundH,
  waterLevelAt: waterLevelAt,
  /* Animals and shells keep out of the rocks. */
  waterDepthAt: function (x, z) { return instancing.rockWithin(x, z, 0.3) ? 0 : waterDepthAt(x, z); },
  coastDist: coastDist,
  riverInfo: riverInfo,
  inLake: inLake,
  slopeAt: function (x, z) { return instancing.rockWithin(x, z, 0.3) ? 9 : groundSlope(x, z); },
  spawn: SPAWN,
  quality: atmosphere.quality,
  software: softwareRenderer
});
/* Water lilies and frogs on calm fresh water (pond-life.js). */
var pondLife = IA.PondLife.create(THREE, {
  scene: scene, leafSheet: instancing.leafSheet,
  software: softwareRenderer,
  world: {
    levelAt: waterLevelAt, depthAt: waterDepthAt, groundAt: groundH,
    flowAt: function (x, z) {
      if (inLake(x, z)) return 0;
      var river = riverInfo(x, z);
      return river ? river.grad + river.ford * 0.02 : 0;
    },
    blocked: function (x, z) { return instancing.rockWithin(x, z, 0.3) || riverside.bridgeNear(x, z, 1.5); }
  },
  onSplash: function (x, y, z, distance) {
    if (S.mode !== "playing" || distance > 25) return;
    chipBurst(x, y + 0.04, z, 0xd8ecf2, 9, 0.9, 1.5);
    sound.noiseBurst(0.14, 1500, 0.16 * (1 - distance / 25));
  },
  onCroak: function (distance, tone) { if (S.mode === "playing" && distance < 35) sound.sfx.croak(1 - distance / 35, tone); }
});
/* Pickable mushrooms (dense forest only) and flower clumps. */
var forage = IA.Forage.create(THREE, {
  scene: scene,
  groundH: groundH,
  forestMaskAt: function (x, z) { return sights.lava.plan.bare(x, z) ? 0 : terrain.forestMaskAt(x, z); },
  flowerHabitatAt: function (x, z) { return sights.lava.plan.bare(x, z) ? 0 : butterflyLife.flowerHabitatAt(x, z); },
  moisture: moisture,
  slopeAt: groundSlope,
  inLake: inLake,
  riverInfo: riverInfo,
  coastDist: coastDist,
  builtOver: function (x, z) { return !!parts && parts.near(x, z, 0.3); },
  maxMushroomH: H(95)
});

await loadStep(80, phrase("game.handingOutSupplies"));
var resources = IA.ResourceNodes.create({
  mulberry, get rng() { return rng; }, config, terrain, D, H, LAKES, VOLCANO, SPAWN, LANDMARKS, coastRadius, islandPoint, moisture, riverInfo,
  coastDist, inLake, groundH, groundSlope, groundBaseY, siteTaken: ground.siteTaken, qEuler: instancing.qEuler, addInstance: instancing.addInstance,
  writeEntry: instancing.writeEntry, LEAF_COLS: planting.LEAF_COLS, ROCK_COLS: planting.ROCK_COLS, pick: planting.pick,
  treeRegistry: planting.treeRegistry, pruneInlandPalms: planting.pruneInlandPalms, thinTrees: planting.thinTrees, fruitTrees: planting.fruitTrees,
  boulders: stones.boulders, stoneFields: stones.stoneFields, stoneStats: stones.stoneStats, stoneRng: stones.stoneRng,
  stoneFieldPoint: stones.stoneFieldPoint, withStoneRng: stones.withStoneRng, trailDist: stones.trailDist, landmarkDist: stones.landmarkDist
});

/* Stacks, arches and reefs in the sea, big rocks on the beaches. */
var seaRocks = IA.SeaRocks.create(THREE, {
  world: { terrain: terrain, clearOf: function (x, z, r) {
    return Math.hypot(x - SPAWN.x, z - SPAWN.z) > 52 + r &&
      Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z) > 14 + r && !ground.siteTaken(x, z, r) && terrain.places.seaFree(x, z, r) &&
      sights.wrecks.every(function (w) { return Math.hypot(x - w.x, z - w.z) > 13 + r; }) &&
      resources.nodes.every(function (n) { return Math.abs(n.x - x) > r + 1.5 || Math.abs(n.z - z) > r + 1.5; }) &&
      stones.boulders.every(function (b) { return Math.hypot(b.x - x, b.z - z) > r + b.s; });
  } },
  boulders: nature.geo.boulders, rock: nature.geo.rock,
  rockMaterial: nature.rockMaterial(0x8b867c, H(118), { mossScale: 0.45 }),
  surf: terrain.places.find("capsized").map(function (p) { return { x: p.x, z: p.z, turn: p.rot, long: 36, wide: 9 }; }),
  addSolid: function (ax, az, bx, bz, r) { instancing.collisionGrid.addCapsule(ax, az, bx, bz, r, { rock: true }); }
});
scene.add(seaRocks);
/* Tall rocks overgrown with vines, to be climbed (vine-rocks.js). Placed last:
   they only take ground where nothing else stands. */
var vineRocks = IA.VineRocks.create(THREE, {
  world: {
    ground: groundH, spawn: SPAWN, count: Math.max(5, Math.min(26, config.areaCount(14))),
    coastRadius: coastRadius,
    free: function (x, z, radius) {
      var h = groundH(x, z), ri = riverInfo(x, z), free = true;
      if (h < 3 || h > H(80) || groundSlope(x, z) > 0.5 || inLake(x, z, 20 + radius) || ri && ri.dist < 26 + radius ||
          stones.trailDist(x, z) < 6 + radius || stones.landmarkDist(x, z) < 40 || ground.siteTaken(x, z, 12 + radius) ||
          Math.hypot(x - SPAWN.x, z - SPAWN.z) < 70 || Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < D(380)) return false;
      instancing.collisionGrid.near(x, z, function (c) { if (!c.soft && IA.CollisionGrid.distance(c, x, z) < radius + 1.4) free = false; });
      return free && resources.nodes.every(function (n) { return Math.hypot(n.x - x, n.z - z) > radius + 1.5; });
    }
  },
  rockMaterial: nature.rockMaterial(0x958f84, H(118), { mossScale: 0.8 })
});
scene.add(vineRocks.group);
vineRocks.rocks.forEach(function (rock) { forest.forestStreamer.exclusions.push({ x: rock.x, z: rock.z, r: rock.reach + 3.5 }); });
/* Natural arches in the mountains to walk through (rock-arches.js). */
var rockArches = IA.RockArches.create(THREE, {
  world: {
    ground: groundH, slope: groundSlope, peaks: PEAKS, trails: terrain.trails, least: H(24), count: Math.max(4, Math.min(10, config.areaCount(6))),
    free: function (x, z, radius, foot) {
      var ri = riverInfo(x, z), free = true;
      if (inLake(x, z, 8 + radius) || ri && ri.dist < 14 + radius || foot && stones.trailDist(x, z) < 1.2 + radius || stones.landmarkDist(x, z) < 45 ||
          ground.siteTaken(x, z, 8 + radius) || vineRocks.near(x, z, 10) || Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < D(330)) return false;
      instancing.collisionGrid.near(x, z, function (c) { if (IA.CollisionGrid.distance(c, x, z) < radius + 0.8) free = false; });
      return free && resources.nodes.every(function (n) { return Math.hypot(n.x - x, n.z - z) > radius + 0.8; });
    }
  },
  rockMaterial: nature.rockMaterial(0x9a9184, H(118), { mossScale: 0.8 })
});
scene.add(rockArches.group);
rockArches.arches.forEach(function (a) {
  /* No tree in the feet, in the way through or in front of it. */
  for (var u = -1; u <= 1; u += 0.5) forest.forestStreamer.exclusions.push({ x: a.x + a.c * a.reach * u, z: a.z + a.s * a.reach * u, r: 5 });
  for (var v = -9; v <= 9; v += 6) forest.forestStreamer.exclusions.push({ x: a.x - a.s * v, z: a.z + a.c * v, r: 4.5 });
});
/** Does a tall rock or the foot of an arch stand here? */
function rockNear(x, z, margin) { return !!vineRocks && !!(vineRocks.near(x, z, margin) || rockArches && rockArches.near(x, z, margin)); }
var riverside = IA.RiverScenery.create(THREE, {
  smooth, mulberry, reducedMotion, terrain, H, LAKES, RIVERS, TERRAIN_SIZE, TERRAIN_SEG, terrainHeights, pathDirection, riverInfo, waterLevelAt,
  waterDepthAt, groundH, groundSlope, scene, get softwareRenderer() { return softwareRenderer; }, atmosphere, nature, siteTaken: ground.siteTaken,
  waterLook: waters.waterLook, treeTex: shapes.treeTex, qEuler: instancing.qEuler, addInstance: instancing.addInstance,
  collisionGrid: instancing.collisionGrid, stepStones: instancing.stepStones, forestStreamer: forest.forestStreamer,
  WET_STONE_COLS: planting.WET_STONE_COLS, addReedCluster: planting.addReedCluster, addRock: planting.addRock, trailDist: stones.trailDist,
  vineRocks, rockArches, rockNear, get cliffs() { return cliffs; }, get parts() { return parts; }
});

await loadStep(86, phrase("game.shoresReedsRockArches"));
var shore = IA.ShorePlanting.create({
  clamp, smooth, mulberry, get rng() { return rng; }, set rng(value) { rng = value; }, terrain, H, LAKES, VOLCANO, SPAWN, TERRAIN_SIZE, TERRAIN_SEG,
  TERRAIN_STEP, terrainHeights, coastRadius, vnoise, moisture, riverInfo, waterDepthAt, inLake, groundH, groundSlope, groundBaseY,
  get softwareRenderer() { return softwareRenderer; }, siteTaken: ground.siteTaken, qEuler: instancing.qEuler,
  instanceBatcher: instancing.instanceBatcher, addInstance: instancing.addInstance, collisionGrid: instancing.collisionGrid,
  WET_STONE_COLS: planting.WET_STONE_COLS, ROCK_COLS: planting.ROCK_COLS, BASALT_COLS: planting.BASALT_COLS, pick: planting.pick,
  treeRegistry: planting.treeRegistry, treeGrid: planting.treeGrid, addPine: planting.addPine, REED_COLS: planting.REED_COLS,
  reedBeds: planting.reedBeds, addReedCluster: planting.addReedCluster, addRock: planting.addRock, boulders: stones.boulders,
  addBoulder: stones.addBoulder, trailDist: stones.trailDist, landmarkDist: stones.landmarkDist, nodes: resources.nodes, addNode: resources.addNode,
  nodeCovers: resources.nodeCovers, rockNear, bridgeNear: riverside.bridgeNear
});
var cliffs = IA.CragScenery.create(THREE, {
  lava: sights.lava, lerp, smooth, mulberry, get rng() { return rng; }, set rng(value) { rng = value; }, config, terrain, VOLCANO, SPAWN, TERRAIN_SIZE, TERRAIN_SEG,
  terrainHeights, vnoise, riverInfo, coastDist, inLake, groundH, groundSlope, groundBaseY, siteTaken: ground.siteTaken, waterLook: waters.waterLook,
  get PARTS() { return instancing.PARTS; }, qEuler: instancing.qEuler, qDir: instancing.qDir, limbWidth: shapes.limbWidth, instanceBatcher: instancing.instanceBatcher,
  writeEntry: instancing.writeEntry, collisionGrid: instancing.collisionGrid, forestStreamer: forest.forestStreamer, LEAF_COLS: planting.LEAF_COLS,
  PINE_COLS: planting.PINE_COLS, pick: planting.pick, moundAt: shapes.moundAt, rockWithin: instancing.rockWithin,
  treeRegistry: planting.treeRegistry, treeGrid: planting.treeGrid, addLeafy: planting.addLeafy, addPine: planting.addPine,
  addRock: planting.addRock, boulders: stones.boulders, trailDist: stones.trailDist, landmarkDist: stones.landmarkDist,
  groundSkin: meadow.groundSkin, nodes: resources.nodes, nodeCells: resources.nodeCells, nodeCovers: resources.nodeCovers, vineRocks, rockArches,
  filledPits: riverside.filledPits, trenches: riverside.trenches, get fixtures() { return riverside.fixtures; },
  set fixtures(value) { riverside.fixtures = value; }, bridgeNear: riverside.bridgeNear
});
await loadStep(90, phrase("game.finishingIsland"));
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
var aiming = IA.AimView.create(THREE, {
  waterLevelAt, groundH, groundNormal, scene, get S() { return S; }, get parts() { return parts; }, get mining() { return mining; },
  get hunting() { return hunting; }, get angling() { return angling; }, get fields() { return fields; }, get pits() { return pits; },
  get climbing() { return climbing; }
});

/* ================= Buildings ================= */
atmosphere.setSurfaces(Object.values(ground.groundTex).concat(nature.rockTextures.surface, nature.rockTextures.mask));
var softSprite = waters.glowTexture(0.5, 0.55);

/* Caves, mine, old buildings and what there is to find in them. */
var places = IA.Places.create(THREE, {
  terrain: terrain, scenes: scenes, models: models, nature: nature, sandMap: ground.groundTex.sand, mossTop: H(118), quality: softwareRenderer ? "low" : atmosphere.quality,
  ground: groundH, doors: ground.doorUniform, reducedMotion: reducedMotion,
  tree: { geo: shapes.treeGeo, bark: shapes.treeTex.bark, leaves: nature.leafMaterial, wind: fading.addWind },
  wind: function () { return { blow: sky.weatherNow.blow || 0, x: sky.windDir.x, z: sky.windDir.z }; }
});
scene.add(places.group);
/* What is left of the stone paths that once led to the ruins. */
var oldPaths = IA.OldPaths.onIsland(terrain, function (x, z, r) {
  var free = true;
  instancing.collisionGrid.near(x, z, function (c) { if (!c.soft && IA.CollisionGrid.distance(c, x, z) < r) free = false; });
  return free && !cliffs.crags.near(x, z, r);
}, function (x, z) { var c = meadow.groundSkin(x, z); return smooth(0.45, 0.75, Math.min(c[0], c[1], c[2])); });
var oldPathsView = IA.OldPathsModel.create(THREE, {
  paths: oldPaths, materials: IA.PlaceParts.materials(THREE, nature, H(118), ground.groundTex.sand), boxes: places.boxes,
  soil: ground.groundMaterial, skin: meadow.groundSkin, shrub: nature.geo.shrub, bareAbove: H(95), low: softwareRenderer || atmosphere.quality === "low"
});
scene.add(oldPathsView.group);
(function settleCliffFoot() {
  var position = ground.groundGeo.attributes.position;
  riverside.filledPits.concat(terrain.settleCliffFoot()).forEach(function (i) { position.array[i * 3 + 1] = terrainHeights[i]; });
  ground.groundGeo.attributes.normal.array.set(ground.terrainNormals(TERRAIN_SEG + 1, TERRAIN_STEP));
  position.needsUpdate = ground.groundGeo.attributes.normal.needsUpdate = true;
  /* What was sea floor looks like the bank beside it, from the outside in. */
  var row = TERRAIN_SEG + 1, left = new Set(cliffs.newShore);
  for (var round = 0; round < 6 && left.size; round++) {
    var done = [];
    left.forEach(function (i) {
      var near = [1, -1, row, -row, row + 1, -row - 1, row - 1, 1 - row].map(function (d) { return i + d; }).filter(function (k) { return !left.has(k) && terrainHeights[k] > 0; });
      if (!near.length) return;
      [[ground.groundColors, 3], [ground.groundAttrs, 3], [shore.softGround.data, 4]].forEach(function (one) {
        for (var c = 0; c < one[1]; c++) one[0][i * one[1] + c] = near.reduce(function (sum, k) { return sum + one[0][k * one[1] + c]; }, 0) / near.length;
      });
      done.push(i);
    });
    done.forEach(function (i) { left.delete(i); });
  }
  /* Beds of lakes and river pools are mud, see GroundCover.surface. */
  for (var i = 0; i < terrainHeights.length; i++) {
    if (terrainHeights[i] < 0.5) continue;
    var deep = waterDepthAt(position.array[i * 3], position.array[i * 3 + 2]);
    if (deep < 0.05) continue;
    ground.groundAttrs[i * 3] *= 1 - smooth(0, 0.4, deep);
    ground.groundAttrs[i * 3 + 1] = lerp(ground.groundAttrs[i * 3 + 1], 2, smooth(0.1, 0.8, deep));
    ground.groundAttrs[i * 3 + 2] *= 1 - smooth(0, 0.4, deep);
  }
  /* Little grass on mud and in the morass, sedge in the bog, all of it brownish. */
  var SOFT_TONES = [[0.14, 0.10, 0.06, 0.9], [0.11, 0.105, 0.05, 0.85], [0.21, 0.18, 0.075, 0.55], [0.30, 0.28, 0.25, 0.95]];
  for (i = 0; i < terrainHeights.length; i++) {
    for (var s = 0; s < 4; s++) {
      var share = s === 3 ? 1 - shore.softGround.data[i * 4 + 3] / 255 : shore.softGround.data[i * 4 + s] / 255;
      if (!share) continue;
      ground.groundAttrs[i * 3] *= 1 - share * SOFT_TONES[s][3];
      for (var k3 = 0; k3 < 3; k3++) ground.groundColors[i * 3 + k3] = lerp(ground.groundColors[i * 3 + k3], SOFT_TONES[s][k3], share * 0.8);
    }
  }
  ground.groundSoft.array.set(shore.softGround.data);
  ground.groundSoft.needsUpdate = true;
  ground.groundGeo.attributes.aGround.needsUpdate = true;
  ground.trenchView = IA.Trenches.view(THREE, {
    trenches: riverside.trenches, material: ground.groundMaterial, water: waters.waterLook.ditch, scene: scene, cut: ground.cutGround,
    ground: { normals: ground.groundGeo.attributes.normal.array, colors: ground.groundColors, cover: ground.groundAttrs, soft: ground.groundSoft.array }
  });
  /* Fields of tall grass are seen from far beyond the drawn blades. */
  var cover = {};
  for (i = 0; i < terrainHeights.length; i++) {
    if (terrainHeights[i] < 2.4) continue;
    var gx = position.array[i * 3], gz = position.array[i * 3 + 2], high = meadow.tallGrassAt(gx, gz, cover);
    if (high < 0.02) continue;
    var dry = meadow.tallGrassDryness(gx, gz), k = high * 0.6;
    ground.groundColors[i * 3] = lerp(ground.groundColors[i * 3], lerp(0.16, 0.36, dry), k);
    ground.groundColors[i * 3 + 1] = lerp(ground.groundColors[i * 3 + 1], lerp(0.23, 0.29, dry), k);
    ground.groundColors[i * 3 + 2] = lerp(ground.groundColors[i * 3 + 2], lerp(0.07, 0.12, dry), k);
  }
  ground.groundGeo.attributes.color.needsUpdate = true;
})();
places.buildAll();
/* Everything that can be discovered and is then shown on the map. */
var SIGHTS = LANDMARKS.concat(places.sights, vineRocks.rocks.slice(0, 3).map(function (rock, i) {
  /* Only counts for those who stand on top. */
  return { id: "rock" + (i + 1), name: phrase("sights.names.rock" + (i + 1)), x: rock.x, z: rock.z, y: rock.y + rock.h + 13, r: rock.reach + 1, found: false };
}), rockArches.arches.map(function (a, i) {
  return { id: "arch" + (i + 1), name: phrase("sights.names.arch" + (i + 1)), x: a.x, z: a.z, r: 13, found: false };
}), places.lateSights);

function freshState() {
  return IA.GameState.create(SPAWN, groundH(SPAWN.x, SPAWN.z));
}
/* The state of the running game; one object for good, resetGame() only refills it. */
var S = freshState();
var inventory = new IA.Inventory(S), toolBelt = new IA.ToolBelt(S);

/* On an island this large you may build repeatedly, e.g. a waystation at the lake. */
var campfires = [], huts = [], mats = [], beds = [], holes = [], wells = [], cabinets = [], fishTraps = [];
/* What stone and water are called in the files of assets/models. */
models.look("stone", (mesh, given) => { mesh.material = stones.builtStoneMaterial(mesh.material.color.getHex(), given.moss == null ? 0.6 : given.moss); });
models.look("water", (mesh) => {
  mesh.material = waters.waterLook.basin;
  mesh.renderOrder = 2;
  mesh.castShadow = mesh.receiveShadow = false;
});
var workshops = IA.Workshops.create(THREE, {
  S: S, groundH: groundH, groundBaseY: groundBaseY, models: models, isNight: isNight, raise: (...args) => home.raise(...args)
});
/** Everything that was built or dug, without the pieces of modular bases. */
function everyBuilding() { return [].concat(huts, mats, beds, wells, cabinets, campfires, holes, workshops.all()); }
/* Bases built piece by piece; their boxes lie with those of the old places,
   so walking, camera, animals and shelter know them already. */
var parts = IA.BuildingMode.create(THREE, {
  scene: scene, boxes: places.boxes, materials: IA.PlaceParts.materials(THREE, nature, H(118), ground.groundTex.sand),
  ground: groundH, water: waterLevelAt, blocked: partBlocked, player: function () { return S; }
});
/** What stands in the way of a piece at this height, or null. */
function partBlocked(x, z, y, radius) {
  if (forest.forestStreamer.hasTreeWithin(x, z, radius + 0.3)) return phrase("game.treeWayCutDown");
  var spot = { x: x, z: z }, why = null;
  if (riverside.bridgeNear(x, z, radius) || rockNear(x, z, radius + 0.4) || cliffs.crags.near(x, z, radius + 0.4)) return phrase("game.noRoom");
  instancing.collisionGrid.near(x, z, function (c) {
    if (!c.soft && !c.fallen && IA.CollisionGrid.distance(c, x, z) < radius) why = phrase("game.somethingWay");
  });
  if (!why && resources.nodes.some(function (n) { return n.available && !n.tree && Math.hypot(n.x - x, n.z - z) < radius + 0.4; })) why = phrase("game.somethingStillLyingPick");
  if (why || y > groundH(x, z) + 3.5) return why;
  if (sights.wrecks.some(function (w) { return Math.hypot(w.x - x, w.z - z) < radius + 4.8; })) return phrase("game.tooCloseBoatWreck");
  if (huts.some(function (h) { return Math.hypot(h.x - x, h.z - z) < radius + Math.max(h.w, h.d) * 0.62; }) ||
      pits.anyNear(campfires, spot, radius + 1.6) || pits.anyNear(wells, spot, radius + 1.6) || pits.anyNear(workshops.all(), spot, radius + 1.6)) return phrase("game.tooCloseAnotherBuilding");
  if (pits.anyNear(mats.concat(beds, cabinets).filter(function (f) { return f.y == null; }), spot, radius + 1.4)) return phrase("game.furnitureWay");
  if (pits.anyNear(holes.filter(function (h) { return !IA.PitRules.isPatch(h); }), spot, radius + 1.2)) return phrase("game.pitWay");
  for (var n = 0; n < 9; n++) {
    var old = places.boxes.some(x + (n % 3 - 1) * 1.4, z + (Math.floor(n / 3) - 1) * 1.4, function (b, lx, lz) { return !b.piece && Math.abs(lx) < b.hx && Math.abs(lz) < b.hz; });
    if (old) return phrase("game.tooCloseOldStonework");
  }
  return null;
}
/** Furniture on the ground or on this storey of a base? */
function sameLevel(f) { return f.y == null ? S.py - groundH(f.x, f.z) < 2.4 : Math.abs(f.y - S.py) < 1.6; }

await loadStep(94, phrase("game.animalsMoving"));
/* ================= Wildlife =================
   Deer, boars, monkeys, iguanas, macaws and wild horse herds on the
   meadows by the rivers, sharks, mantas and turtles in the sea
   (wildlife.js). The horses are only there to be met: very shy, they
   graze, trot to the bank to drink and gallop off when startled. */
var animalVoices = {
  deerAlarm: function (v) { sound.tone(520, 0.22, "sawtooth", 260, 0.10 * v); sound.noiseBurst(0.12, 900, 0.10 * v); },
  boar: function (v) { [0, 160, 300].forEach(function (at) { setTimeout(function () { sound.noiseBurst(0.10, 240, 0.35 * v); sound.tone(95, 0.09, "sawtooth", 70, 0.09 * v); }, at); }); },
  boarAlarm: function (v) { sound.tone(420, 0.35, "sawtooth", 180, 0.09 * v); sound.noiseBurst(0.3, 500, 0.2 * v); },
  monkey: function (v) { [0, 130, 250].forEach(function (at) { setTimeout(function () { sound.tone(880, 0.10, "sine", 1250, 0.07 * v); }, at); }); },
  monkeyAlarm: function (v) { [0, 90, 180, 270, 360].forEach(function (at) { setTimeout(function () { sound.tone(1300, 0.08, "triangle", 900, 0.09 * v); }, at); }); },
  iguanaAlarm: function (v) { sound.noiseBurst(0.25, 2600, 0.12 * v); },
  macaw: function (v) { [0, 260].forEach(function (at) { setTimeout(function () { sound.tone(760, 0.2, "sawtooth", 540, 0.045 * v); sound.noiseBurst(0.18, 1700, 0.12 * v); }, at); }); },
  /* A soft blow through the nostrils now and then. */
  horse: function (v) { sound.noiseBurst(0.28, 700, 0.16 * v); sound.tone(140, 0.2, "triangle", 90, 0.05 * v); },
  /* The alarm whinny when the herd bolts. */
  horseAlarm: function (v) {
    [0, 90, 180, 270, 360, 460].forEach(function (at, i) {
      setTimeout(function () { sound.tone(980 - i * 85, 0.11, "sawtooth", 820 - i * 85, 0.055 * v); }, at);
    });
    sound.noiseBurst(0.3, 900, 0.10 * v);
  },
  hoof: function (v) { sound.noiseBurst(0.07, 320, 0.30 * v); sound.tone(72, 0.07, "sine", 48, 0.16 * v); }
};
var hunt = new IA.Hunt();
var wildlife = IA.Wildlife.create(THREE, {
  ground: groundH,
  depth: function (x, z) {
    var ship = terrain.places.find("ship")[0];
    if (ship && Math.hypot(x - ship.x, z - ship.z) < 15 || instancing.rockWithin(x, z, 1.4)) return 0;
    return waterDepthAt(x, z);
  },
  spot: function (x, z) {
    var river = riverInfo(x, z);
    return {
      height: groundH(x, z), slope: groundSlope(x, z), shore: terrain.shoreDistance(x, z), forest: terrain.forestMaskAt(x, z),
      water: waterDepthAt(x, z) > 0.05,
      /* Metres from the river bank, and how damp the ground is: together
         they say whether a meadow suits a horse herd. */
      river: river && !river.dry ? Math.max(0, river.dist - 6 * river.width) : 999,
      moisture: moisture(x, z)
    };
  },
  /* The place at the bank where a herd drinks: shallow edge, gentle
     ground, no rock in the way, facing the deeper water. */
  drinkSpot: function (pasture) {
    var best = null, bestScore = Infinity;
    /* Shallow and gentle first; if the bank offers nothing like that, a
       second, wider pass takes deeper water further away, so a meadow
       does not stay without its herd over a steep bank. */
    for (var pass = 0; pass < 2 && !best; pass++) {
      var mostRing = pass ? 135 : 100, mostDepth = pass ? 0.55 : 0.30, leastGround = pass ? 0.15 : 0.4;
      for (var ring = 6; ring <= mostRing; ring += 5) {
        for (var i = 0; i < 28; i++) {
          var a = i / 28 * Math.PI * 2 + ring * 0.37, x = pasture.x + Math.cos(a) * ring, z = pasture.z + Math.sin(a) * ring;
          var depth = waterDepthAt(x, z);
          if (depth < 0.02 || depth > mostDepth || groundH(x, z) < leastGround) continue;
          var slope = groundSlope(x, z);
          if (slope > 0.55 || rockNear(x, z, 0.9)) continue;
          var score = ring + depth * 45 + slope * 22;
          if (score < bestScore) { bestScore = score; best = { x: x, z: z, depth: depth }; }
        }
        if (best && ring > bestScore + 12) break;
      }
    }
    if (!best) return null;
    var gx = waterDepthAt(best.x + 2.5, best.z) - waterDepthAt(best.x - 2.5, best.z);
    var gz = waterDepthAt(best.x, best.z + 2.5) - waterDepthAt(best.x, best.z - 2.5);
    best.face = Math.atan2(gx, gz);
    return best;
  },
  onSee: function (kind) {
    if (kind !== "horse" || S.mode !== "playing") return;
    logbook.recordDiscovery("milestone", "horses", phrase("logbook.milestones.horses"));
    hud.toast(phrase("game.wildHorsesMeadowThey"));
  },
  passable: function (x, z, animal) {
    var rules = animal.rules, free = true, h = groundH(x, z);
    if (h < 0.5 || waterDepthAt(x, z) > 0.25 || groundSlope(x, z) > rules.slope && Math.abs(h - groundH(animal.x, animal.z)) > 0.02) return false;
    if (!places.boxes.open(x, h + 0.75, z, rules.radius) || rockNear(x, z, rules.radius) || cliffs.crags.covers(x, z, h, rules.radius)) return false;
    if (huts.some(function (hut) { return Math.hypot(hut.x - x, hut.z - z) < 5.5; })) return false;
    /* Something solid is only in the way when the step leads further into it. */
    instancing.collisionGrid.near(x, z, function (c) {
      if (c.soft || !free) return;
      var d = IA.CollisionGrid.distance(c, x, z);
      if (d < rules.radius && d < IA.CollisionGrid.distance(c, animal.x, animal.z)) free = false;
    });
    return free;
  },
  homes: animalHomes(),
  missing: function (key) { return hunt.missing(key, absHours()); },
  quality: softwareRenderer ? "low" : atmosphere.quality,
  sound: function (voice, distance) {
    if (S.mode === "playing" && distance < 70 && animalVoices[voice]) animalVoices[voice](Math.pow(1 - distance / 70, 1.6));
  }
});
scene.add(wildlife.group);
wildlife.prepare();
/** Some places are never without their animals. */
function animalHomes() {
  var list = [];
  function add(kind, site, x, z, count) {
    var place = terrain.places.find(site)[0];
    if (place) list.push({ kind: kind, x: place.x + x * place.uz + z * place.ux, z: place.z - x * place.ux + z * place.uz, count: count });
  }
  add("monkey", "temple", 14, 24, 5); add("macaw", "temple", -10, 8, 4); add("iguana", "village", 15, 12, 3); add("deer", "temple", -30, 34, 4);
  add("shark", "ship", 26, 24, 3); add("turtle", "village", -34, 78, 2); add("manta", "ship", -46, 38, 2);
  return list;
}

var home = IA.HomeBuildings.create(THREE, {
  clamp, mulberry, reducedMotion, waterLevelAt, waterDepthAt, groundH, groundNormal, groundBaseY, shoreDistance, scene,
  get softwareRenderer() { return softwareRenderer; }, atmosphere, mat, clad, photoScans, models,
  addCollider: instancing.addCollider, collisionGrid: instancing.collisionGrid, boulderMaterials: stones.boulderMaterials, builtStoneMaterial: stones.builtStoneMaterial,
  bankedGroundH: meadow.bankedGroundH, wrecks: sights.wrecks, seaLife, raisedFloorAt: riverside.raisedFloorAt, stoneFloorAt: riverside.stoneFloorAt,
  controlHeading: aiming.controlHeading, softSprite, places, S, get campfires() { return campfires; }, get huts() { return huts; },
  get mats() { return mats; }, get beds() { return beds; }, get holes() { return holes; }, get wells() { return wells; },
  get cabinets() { return cabinets; }, get fishTraps() { return fishTraps; }, workshops, get sfx() { return sound.sfx; },
  recordDiscovery: (...args) => logbook.recordDiscovery(...args), canAfford, payCost, get crafting() { return crafting; },
  toast: (...args) => hud.toast(...args), refreshHUD: (...args) => hud.refreshHUD(...args), bumpChip: (...args) => hud.bumpChip(...args), absHours,
  get saving() { return saving; }
});
/** Cabinets and chests share one list; this is one kind of it. */
function saveStorage(c) { return [saving.r2(c.x), saving.r2(c.z), saving.r3(c.rot), c.storage.serialize()].concat(c.y != null ? saving.r2(c.y) : []); }
function storagesOf(kind) { return cabinets.filter(function (c) { return c.kind === kind; }); }
/** What is said about the open or near storage; whole sentences for each kind, in lang/. */
function storageText(kind, key, values) { return phrase("storage." + kind + "." + key, values); }
var BUILDINGS = IA.Catalogs.buildings;
var BUILD_ORDER = IA.Catalogs.buildOrder;
var TOOLS = IA.Catalogs.tools;
var TOOL_ORDER = IA.Catalogs.toolOrder;
var sound = IA.GameSound.create({
  S
});
var bag = IA.InventoryPanel.create({
  ITEMS: resources.ITEMS, S, home, TOOLS, TOOL_ORDER, initAudio: sound.initAudio, sfx: sound.sfx,
  get dialogs() { return dialogs; }, get logbook() { return logbook; }, costText, equipTool, get hud() { return hud; },
  get buildMenu() { return buildMenu; }, get building() { return building; }, get gathering() { return gathering; }, get finds() { return finds; },
  get cabinets() { return cabinets; },
  get treeWork() { return treeWork; }, get drinking() { return drinking; }, get climbing() { return climbing; }
});
var dialogs = IA.DialogDesk.create({
  get existingSave() { return existingSave; }, gameSettings, saveSettings, boundCode, atmosphere, setTreeLod: instancing.setTreeLod,
  forestStreamer: forest.forestStreamer, grass: meadow.grass, tallGrassView: meadow.tallGrassView, seaLife, S, initAudio: sound.initAudio,
  get invSignature() { return bag.invSignature; }, set invSignature(value) { bag.invSignature = value; },
  refreshInventoryPanel: bag.refreshInventoryPanel, get logbook() { return logbook; }, get hud() { return hud; }, get minimap() { return minimap; },
  get hunting() { return hunting; }, get finds() { return finds; }, get work() { return work; }, get storage() { return storage; },
  get menus() { return menus; }, get saving() { return saving; }, get restart() { return restart; }, get input() { return input; },
  get session() { return session; }, get leavingPage() { return leavingPage; }, set leavingPage(value) { leavingPage = value; }, showLoading
});
var logbook = IA.LogbookPanel.create({
  boundCode, places, SIGHTS, S, home, get fishTraps() { return fishTraps; }, parts, BUILDINGS, TOOLS,
  initAudio: sound.initAudio, ICONS: bag.ICONS, closeOtherDialogs: dialogs.closeOtherDialogs, dialogsChanged: dialogs.dialogsChanged,
  toggleInventory: dialogs.toggleInventory, get hud() { return hud; }, get work() { return work; }, get saving() { return saving; },
  get input() { return input; }
});

/** An item in a list of costs: "3 Steine", "1 Seil". */
function costName(type, count) {
  var item = IA.Catalogs.items[type];
  return IA.inside(item.amount || (count === 1 ? item.label : item.plural));
}
function costText(cost) {
  var parts = [];
  Object.keys(cost || {}).forEach(function (type) {
    if (cost[type]) parts.push(cost[type] + " " + costName(type, cost[type]));
  });
  return parts.join(", ") || "kostenlos";
}
function canAfford(cost) { return inventory.canAfford(cost); }
function payCost(cost) { return inventory.pay(cost); }
function inDeepWater() { return !!(S.swimming || S.diving); }
function equipTool(type, announce) {
  if (hunting && hunting.bowAim.kind !== type) hunting.cancelAim(true);
  /* In deep water no tool is held or usable: a deliberate choice is
     only remembered and takes effect back on land (see ToolBelt). */
  if (!toolBelt.select(type, inDeepWater())) return false;
  IA.HoldAction.stop(work.holdState);   // switching tools ends a held repeat
  if (type !== "hammer") building.stopPlacing();
  if (work.playerAction && !work.MOVES[work.playerAction.type].upper && work.playerAction.type !== "build") work.playerAction = null;
  bag.refreshToolBelt();
  refreshToolVisibility();
  if (announce) hud.toast(inDeepWater()
    ? (type === "hand"
      ? phrase("game.handLandHandStays")
      : phrase("game.labelWillEquippedAgain", { label: TOOLS[type].label }))
    : type === "hand"
      ? phrase("game.handNoToolEquipped")
      : phrase("game.labelEquipped", { label: TOOLS[type].label }));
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
    var before = S.tools.equipped;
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
var crafting = IA.Crafting.create(THREE, {
  clamp, scene, addCollider: instancing.addCollider, softSprite, S, toolBelt, get campfires() { return campfires; }, workshops,
  home, nearSea: home.nearSea, craftContext: home.craftContext, BUILDINGS, TOOLS, ITEMS: resources.ITEMS, noiseBurst: sound.noiseBurst,
  sfx: sound.sfx, ICONS: bag.ICONS,
  discoverItem: bag.discoverItem, recordDiscovery: logbook.recordDiscovery, costText, canAfford, payCost, inDeepWater, equipTool,
  toast: (...args) => hud.toast(...args), buildCount: (...args) => hud.buildCount(...args), get buildMenu() { return buildMenu; },
  refreshHUD: (...args) => hud.refreshHUD(...args), bumpChip: (...args) => hud.bumpChip(...args),
  get saving() { return saving; }, vesselAction: (...args) => drinking.vesselAction(...args)
});
var hud = IA.GameHud.create({
  clamp, refreshToolVisibility, places, SIGHTS, S, get campfires() { return campfires; }, get huts() { return huts; },
  get holes() { return holes; }, get wells() { return wells; }, home, parts,
  refreshToolBelt: bag.refreshToolBelt, get invSlotEls() { return bag.invSlotEls; }, refreshInventoryPanel: bag.refreshInventoryPanel,
  renderLogbook: logbook.renderLogbook, get buildMenu() { return buildMenu; }, get minimap() { return minimap; }, isNight,
  get fields() { return fields; }, get input() { return input; }, get sky() { return sky; }, get climbing() { return climbing; }
});
var buildMenu = IA.BuildMenu.create({
  S, workshops, nearSea: home.nearSea, craftContext: home.craftContext, BUILDINGS, BUILD_ORDER, TOOLS, TOOL_ORDER, ICONS: bag.ICONS, costName,
  canAfford, get craftQueue() { return crafting.craftQueue; }, get activeBuild() { return crafting.activeBuild; },
  nearCampfire: crafting.nearCampfire, queuedCraft: crafting.queuedCraft, craftTool: crafting.craftTool, craftVessel: crafting.craftVessel,
  craftItem: crafting.craftItem, buildCount: hud.buildCount, get partTier() { return building.partTier; },
  get PART_ICONS() { return building.PART_ICONS; }, fillPartTiers: (...args) => building.fillPartTiers(...args),
  choosePart: (...args) => building.choosePart(...args), chooseSite: (...args) => building.chooseSite(...args), costText, fuelText: crafting.fuelText,
  get sfx() { return sound.sfx; }, toggleBuild: (...args) => work.toggleBuild(...args)
});
var building = IA.PartBuilding.create({
  scene, tire, collisionGrid: instancing.collisionGrid, forestStreamer: forest.forestStreamer, places, S, get mats() { return mats; }, get beds() { return beds; },
  get cabinets() { return cabinets; }, parts, BUILDINGS, tone: sound.tone, noiseBurst: sound.noiseBurst, sfx: sound.sfx, ICONS: bag.ICONS, costText,
  canAfford, payCost, equipTool, crafting, toast: hud.toast, buildMenu, refreshHUD: hud.refreshHUD, get placing() { return placing; },
  get work() { return work; }, get felling() { return felling; }, get treeWork() { return treeWork; }, get pits() { return pits; },
  get menus() { return menus; }, get saving() { return saving; }, get climbing() { return climbing; }
});

var minimap = IA.Minimap.create({
  clamp, D, LAKES, RIVERS, SPAWN, treeRegistry: planting.treeRegistry, groundH, riverCourses: riverside.riverCourses, softGround: shore.softGround,
  SIGHTS, S, get campfires() { return campfires; }, get huts() { return huts; }, get mats() { return mats; }, get beds() { return beds; },
  get holes() { return holes; }, get wells() { return wells; }, get cabinets() { return cabinets; }, get fishTraps() { return fishTraps; },
  workshops, parts, closeOtherDialogs: dialogs.closeOtherDialogs, dialogsChanged: dialogs.dialogsChanged, toast: hud.toast,
  gameSettings, get saving() { return saving; }
});
var mining = IA.RockWork.create(THREE, {
  terrain, waterDepthAt, groundH, scene, tire, writeEntry: instancing.writeEntry, rockNear, raisedFloorAt: riverside.raisedFloorAt,
  controlHeading: aiming.controlHeading, places, S, parts, noiseBurst: sound.noiseBurst, sfx: sound.sfx, gainRare: bag.gainRare, toast: hud.toast,
  refreshHUD: hud.refreshHUD, bumpChip: hud.bumpChip, get work() { return work; }, absHours, chipBurst, get felling() { return felling; },
  get saving() { return saving; }, get climbing() { return climbing; }
});

var hunting = IA.HuntingActions.create(THREE, {
  clamp, models, waterLevelAt, groundH, scene, camera, mat, tire, forestStreamer: forest.forestStreamer, treeRegistry: planting.treeRegistry,
  boulders: stones.boulders, refreshToolVisibility, seaLife, ITEMS: resources.ITEMS, get inputMode() { return aiming.inputMode; },
  controlHeading: aiming.controlHeading, S, hunt, wildlife, noiseBurst: sound.noiseBurst, sfx: sound.sfx, discoverItem: bag.discoverItem,
  recordDiscovery: logbook.recordDiscovery, equipTool, toast: hud.toast, refreshHUD: hud.refreshHUD, bumpChip: hud.bumpChip,
  get MOVES() { return work.MOVES; }, get playerAction() { return work.playerAction; }, set playerAction(value) { work.playerAction = value; },
  beginAction: (...args) => work.beginAction(...args), get openCabinet() { return storage.openCabinet; }, absHours, chipBurst,
  get footing() { return fields.footing; }, get menus() { return menus; }, get saving() { return saving; }, get input() { return input; },
  get climbing() { return climbing; }, get session() { return session; }
});
var gathering = IA.Gathering.create({
  clamp, waterLevelAt, waterDepthAt, groundH, tire, RIPE_NUT: instancing.RIPE_NUT, writeEntry: instancing.writeEntry,
  isTreeFruit: planting.isTreeFruit, reedBeds: planting.reedBeds, seaLife, pondLife, forage, ITEMS: resources.ITEMS,
  setNodeScale: resources.setNodeScale, S, noiseBurst: sound.noiseBurst, sfx: sound.sfx, recordDiscovery: logbook.recordDiscovery,
  discoverItem: bag.discoverItem, butterflyLife, toast: hud.toast,
  refreshHUD: hud.refreshHUD, bumpChip: hud.bumpChip, get apples() { return apples; }, get work() { return work; }, absHours, chipBurst,
  get fields() { return fields; }, get pits() { return pits; }, get saving() { return saving; }, get climbing() { return climbing; }
});

/* ================= Actions ================= */
function isNight() { return IA.TimeSystem.isNight(S); }

var apples = IA.AppleHarvest.create(THREE, {
  config, waterDepthAt, groundH, scene, tire, treeGeo: shapes.treeGeo, get PARTS() { return instancing.PARTS; }, writeEntry: instancing.writeEntry,
  appleTrees: planting.appleTrees, S, noiseBurst: sound.noiseBurst, sfx: sound.sfx, recordDiscovery: logbook.recordDiscovery, toast: hud.toast,
  refreshHUD: hud.refreshHUD, gainItem: gathering.gainItem, beginAction: (...args) => work.beginAction(...args), absHours, chipBurst,
  get pits() { return pits; }, get saving() { return saving; }, get shakingTrees() { return motion.shakingTrees; }
});
var finds = IA.FindsAndTorch.create(THREE, {
  reducedMotion, models, _up: instancing._up, pParts, ITEMS: resources.ITEMS, places, S, initAudio: sound.initAudio, noiseBurst: sound.noiseBurst,
  sfx: sound.sfx, closeOtherDialogs: dialogs.closeOtherDialogs, dialogsChanged: dialogs.dialogsChanged, recordDiscovery: logbook.recordDiscovery,
  toast: hud.toast, refreshHUD: hud.refreshHUD, bumpChip: hud.bumpChip, get work() { return work; }, get saving() { return saving; },
  get input() { return input; }, get sky() { return sky; }, isNight, equipTool
});
var angling = IA.Fishing.create(THREE, {
  clamp, lerp, models, riverInfo, waterLevelAt, waterDepthAt, coastDist, inLake, scene, tire, pParts, seaLife, riverCourses: riverside.riverCourses,
  controlHeading: aiming.controlHeading, S, tone: sound.tone, noiseBurst: sound.noiseBurst, sfx: sound.sfx, toast: hud.toast,
  refreshHUD: hud.refreshHUD, collectSea: gathering.collectSea, pickupSea: gathering.pickupSea, beginAction: (...args) => work.beginAction(...args),
  chipBurst, get saving() { return saving; }
});
var placing = IA.BuildPlacing.create({
  riverInfo, waterLevelAt, coastDist, groundH, groundSlope, tire, collisionGrid: instancing.collisionGrid, forestStreamer: forest.forestStreamer,
  boulders: stones.boulders, wrecks: sights.wrecks, rockArches, rockNear, bridgeNear: riverside.bridgeNear, get crags() { return cliffs.crags; },
  places, S, get campfires() { return campfires; }, get huts() { return huts; }, get mats() { return mats; }, get beds() { return beds; },
  get holes() { return holes; }, get wells() { return wells; }, get cabinets() { return cabinets; }, workshops, parts, BUILDINGS, TOOLS,
  sfx: sound.sfx, costText, canAfford, payCost, equipTool, crafting, toast: hud.toast, buildMenu, stopPlacing: building.stopPlacing,
  refreshHUD: hud.refreshHUD, get work() { return work; }, get felling() { return felling; }, get pits() { return pits; },
  get saving() { return saving; }, get resting() { return resting; }
});
var work = IA.WorkMoves.create({
  terrain, S, parts, sfx: sound.sfx, closeOtherDialogs: dialogs.closeOtherDialogs, dialogsChanged: dialogs.dialogsChanged,
  refreshRail: logbook.refreshRail, crafting, buildMenu, stopPlacing: building.stopPlacing, hunting, findOpen: finds.findOpen,
  get storage() { return storage; }, get menus() { return menus; }, get actions() { return actions; }, get input() { return input; }, get resting() { return resting; },
  get prompt() { return prompt; }, get movement() { return movement; }, get climbing() { return climbing; }
});
var storage = IA.StoragePanel.create({
  ITEMS: resources.ITEMS, TOOLS, TOOL_ORDER, S, get cabinets() { return cabinets; }, sameLevel, storageText, initAudio: sound.initAudio, sfx: sound.sfx,
  get thrownSpear() { return hunting.thrownSpear; },
  ICONS: bag.ICONS, knownItems: bag.knownItems, closeOtherDialogs: dialogs.closeOtherDialogs, dialogsChanged: dialogs.dialogsChanged,
  toast: hud.toast, refreshHUD: hud.refreshHUD, get saving() { return saving; }
});

/* Game time in hours since day 1, 00:00 - basis for growth and regrowth. */
function absHours() { return IA.TimeSystem.absoluteHours(S); }

/* Small particle puffs (wood chips, earth, leaves). */
var bursts = [];
function chipBurst(x, y, z, color, n, spread, up) {
  var pos = new Float32Array(n * 3), vel = [];
  for (var i = 0; i < n; i++) {
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    vel.push([(Math.random() - 0.5) * spread, Math.random() * up,
      (Math.random() - 0.5) * spread]);
  }
  var geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  var pts = new THREE.Points(geo, new THREE.PointsMaterial({
    color: color, size: 0.16, transparent: true, opacity: 0.95, depthWrite: false }));
  pts.renderOrder = 5;
  pts.frustumCulled = false;
  scene.add(pts);
  bursts.push({ pts: pts, vel: vel, life: 0.85 });
}
function updateBursts(dt) {
  for (var i = bursts.length - 1; i >= 0; i--) {
    var b = bursts[i];
    b.life -= dt;
    var pos = b.pts.geometry.attributes.position;
    for (var k = 0; k < pos.count; k++) {
      b.vel[k][1] -= 9.5 * dt;
      pos.setXYZ(k,
        pos.getX(k) + b.vel[k][0] * dt,
        Math.max(pos.getY(k) + b.vel[k][1] * dt, groundH(pos.getX(k), pos.getZ(k)) + 0.05),
        pos.getZ(k) + b.vel[k][2] * dt);
    }
    pos.needsUpdate = true;
    b.pts.material.opacity = clamp(b.life / 0.85, 0, 1) * 0.95;
    if (b.life <= 0) {
      scene.remove(b.pts);
      b.pts.geometry.dispose();
      b.pts.material.dispose();
      bursts.splice(i, 1);
    }
  }
}

var felling = IA.FelledTrees.create(THREE, {
  cutWoodTexture: riverside.cutWoodTexture, clamp, lerp, smooth, mulberry, terrain, groundH, scene, camera,
  get softwareRenderer() { return softwareRenderer; }, tire, photoScans, nature, siteTaken: ground.siteTaken, treeTex: shapes.treeTex,
  smoothNormals: shapes.smoothNormals, TRUNK_SHAPES: shapes.TRUNK_SHAPES, stumpPiece: shapes.stumpPiece, trunkBend: shapes.trunkBend, trunkPiece: shapes.trunkPiece,
  trunkRadius: shapes.trunkRadius, get PARTS() { return instancing.PARTS; }, isBirch: instancing.isBirch, hammerRockGrid: instancing.hammerRockGrid,
  updateHammerRock: instancing.updateHammerRock, writeEntry: instancing.writeEntry, collisionGrid: instancing.collisionGrid,
  rockWithin: instancing.rockWithin, forestStreamer: forest.forestStreamer, treeRegistry: planting.treeRegistry, treeGrid: planting.treeGrid,
  isTreeFruit: planting.isTreeFruit, boulders: stones.boulders, updateBoulderVisual: stones.updateBoulderVisual, FADE_PARTS: fading.FADE_PARTS,
  ITEMS: resources.ITEMS, nodes: resources.nodes, palmTrees: resources.palmTrees, controlHeading: aiming.controlHeading, S, everyBuilding,
  noiseBurst: sound.noiseBurst, sfx: sound.sfx, gainRare: bag.gainRare, toast: hud.toast, refreshHUD: hud.refreshHUD, bumpChip: hud.bumpChip,
  appleCrop: apples.appleCrop, appleKeyOf: apples.appleKeyOf, appleCapacity: apples.appleCapacity, showApples: apples.showApples,
  get playerAction() { return work.playerAction; }, beginAction: work.beginAction, absHours, chipBurst, get farm() { return fields.farm; },
  chopSpot: (...args) => treeWork.chopSpot(...args), grassClearings: (...args) => meadow.grassClearings(...args),
  get saving() { return saving; }, get weatherNow() { return sky.weatherNow; },
  get weatherView() { return sky.weatherView; }, get shakingBoulders() { return motion.shakingBoulders; }, get climbing() { return climbing; }
});
var fields = IA.FieldWork.create(THREE, {
  lava: sights.lava, mulberry, H, SPAWN, TERRAIN_SIZE, waterDepthAt, groundH, groundSlope, scene, tire, photoScans, groundTex: ground.groundTex,
  siteTaken: ground.siteTaken, writeEntry: instancing.writeEntry, collisionGrid: instancing.collisionGrid, reedBeds: planting.reedBeds,
  addWind: fading.addWind, sampleGround: meadow.sampleGround, tallGrassAt: meadow.tallGrassAt, tallGrass: meadow.tallGrass,
  grassClearings: meadow.grassClearings, tallGrassView: meadow.tallGrassView, raisedFloorAt: riverside.raisedFloorAt, softGround: shore.softGround,
  controlHeading: aiming.controlHeading, places, oldPaths, S, BUILDINGS, tone: sound.tone, noiseBurst: sound.noiseBurst, sfx: sound.sfx, equipTool,
  toast: hud.toast, refreshHUD: hud.refreshHUD, bumpChip: hud.bumpChip, beginAction: work.beginAction, absHours, chipBurst,
  get pits() { return pits; }, get saving() { return saving; }, get input() { return input; }, get sky() { return sky; },
  get climbing() { return climbing; }
});
var treeWork = IA.TreeWork.create(THREE, {
  clamp, groundH, palmHabitatAt, scene, tire, isBirch: instancing.isBirch, forestStreamer: forest.forestStreamer,
  treeRegistry: planting.treeRegistry, reedBeds: planting.reedBeds, nodes: resources.nodes, setNodeScale: resources.setNodeScale,
  palmTrees: resources.palmTrees, S, get mats() { return mats; }, home, tone: sound.tone, noiseBurst: sound.noiseBurst, sfx: sound.sfx,
  ICONS: bag.ICONS, recordDiscovery: logbook.recordDiscovery, equipTool, toast: hud.toast, refreshHUD: hud.refreshHUD, bumpChip: hud.bumpChip,
  showNuts: gathering.showNuts, apples, floorSpot: placing.floorSpot, spotValid: placing.spotValid,
  get playerAction() { return work.playerAction; }, beginAction: work.beginAction, absHours, chipBurst, felling, showReeds: fields.showReeds,
  regrowTallGrass: fields.regrowTallGrass, get saving() { return saving; }, get resting() { return resting; }, get motion() { return motion; },
  get climbing() { return climbing; }
});

var pits = IA.PitWork.create(THREE, {
  lava: sights.lava, clamp, smooth, mulberry, config, terrain, LAKES, moisture, riverInfo, waterLevelAt, waterDepthAt, coastDist, groundH, groundSlope, shoreDistance,
  palmHabitatAt, scene, camera, tire, nature, groundTex: ground.groundTex, pitUniform: ground.pitUniform, pitSizes: ground.pitSizes,
  siteTaken: ground.siteTaken, get groundMaterial() { return ground.groundMaterial; }, get trenchView() { return ground.trenchView; },
  updateGroundTiles: ground.updateGroundTiles, waterLook: waters.waterLook, treeTex: shapes.treeTex, TRUNK_SHAPES: shapes.TRUNK_SHAPES,
  treeGeo: shapes.treeGeo, get PARTS() { return instancing.PARTS; }, _up: instancing._up, qEuler: instancing.qEuler,
  collisionGrid: instancing.collisionGrid, addCollider: instancing.addCollider, forestStreamer: forest.forestStreamer, axisPoint: planting.axisPoint,
  qYawPitch: planting.qYawPitch, treeRegistry: planting.treeRegistry, isTreeFruit: planting.isTreeFruit, leafBall: planting.leafBall,
  boulders: stones.boulders, addTreeFade: fading.addTreeFade, registerFadeUniformTree: fading.registerFadeUniformTree,
  get lastGroundX() { return meadow.lastGroundX; }, set lastGroundX(value) { meadow.lastGroundX = value; }, groundSkin: meadow.groundSkin,
  grass: meadow.grass, tallGrassView: meadow.tallGrassView, forage, ITEMS: resources.ITEMS, nodeCovers: resources.nodeCovers, rockNear,
  trenches: riverside.trenches, riverCourses: riverside.riverCourses, get riverView() { return riverside.riverView; },
  get fixtures() { return riverside.fixtures; }, bridgeNear: riverside.bridgeNear, raisedFloorAt: riverside.raisedFloorAt,
  softGround: shore.softGround, get crags() { return cliffs.crags; }, controlHeading: aiming.controlHeading, places, S,
  get campfires() { return campfires; }, get huts() { return huts; }, get mats() { return mats; }, get beds() { return beds; },
  get holes() { return holes; }, get wells() { return wells; }, get cabinets() { return cabinets; }, workshops, parts, sfx: sound.sfx, equipTool,
  toast: hud.toast, refreshHUD: hud.refreshHUD, bumpChip: hud.bumpChip, isPlantedAppleHole: apples.isPlantedAppleHole,
  plantedAppleTree: apples.plantedAppleTree, applesLeft: apples.applesLeft, showApples: apples.showApples, shakeAppleTree: apples.shakeAppleTree,
  get playerAction() { return work.playerAction; }, beginAction: work.beginAction, absHours, chipBurst, farm: fields.farm,
  tooTiredFor: fields.tooTiredFor, discoverItem: bag.discoverItem, get saving() { return saving; }, get climbing() { return climbing; }
});
var menus = IA.ActionMenu.create({
  palmHabitatAt, isBirch: instancing.isBirch, isTreeFruit: planting.isTreeFruit, tallGrass: meadow.tallGrass, ITEMS: resources.ITEMS, S, workshops,
  parts, craftContext: home.craftContext, refreshFishTrapVisual: home.refreshFishTrapVisual, nearFishTrap: home.nearFishTrap,
  fishTrapSpot: home.fishTrapSpot, placeFishTrap: home.placeFishTrap, collectFishTrap: home.collectFishTrap, repairFishTrap: home.repairFishTrap,
  takeFishTrap: home.takeFishTrap, initAudio: sound.initAudio, ICONS: bag.ICONS, closeOtherDialogs: dialogs.closeOtherDialogs,
  dialogsChanged: dialogs.dialogsChanged, costText, canAfford, equipTool, nearCampfire: crafting.nearCampfire, craftItem: crafting.craftItem,
  fuelText: crafting.fuelText, toast: hud.toast, openBuildTab: buildMenu.openBuildTab, partName: building.partName,
  toggleDoor: building.toggleDoor, openPartMenu: building.openPartMenu, rockFaceHere: mining.rockFaceHere, mineRock: mining.mineRock,
  pruneLeft: mining.pruneLeft, pruneBranches: mining.pruneBranches, collect: gathering.collect, isPlantedAppleHole: apples.isPlantedAppleHole,
  plantedAppleTree: apples.plantedAppleTree, applesLeft: apples.applesLeft, appleReserve: apples.appleReserve, shakeAppleTree: apples.shakeAppleTree,
  fishing: angling.fishing, actionBusy: work.actionBusy, get openCabinet() { return storage.openCabinet; }, absHours,
  barkStripsLeft: felling.barkStripsLeft, cutReed: fields.cutReed, tallGrassAhead: fields.tallGrassAhead, cutTallGrass: fields.cutTallGrass,
  takeMatChoice: treeWork.takeMatChoice, cutBark: treeWork.cutBark, isGiantTree: treeWork.isGiantTree, chopTree: treeWork.chopTree,
  holeAgeDays: pits.holeAgeDays, pitWaterAmount: pits.pitWaterAmount, digSpot: pits.digSpot, digBlockReason: pits.digBlockReason,
  digHole: pits.digHole, pitSite: pits.pitSite, plantFruit: pits.plantFruit, digForWater: pits.digForWater, fillInPit: pits.fillInPit,
  openSleepMenu: (...args) => sleeping.openSleepMenu(...args), get input() { return input; },
  drinkDirect: (...args) => drinking.drinkDirect(...args), fillVessel: (...args) => drinking.fillVessel(...args), get climbing() { return climbing; }
});
var sleeping = IA.Sleeping.create({
  seaLife, forage, S, get campfires() { return campfires; }, get huts() { return huts; }, get mats() { return mats; }, get beds() { return beds; },
  get holes() { return holes; }, places, parts, sameLevel, home, ICONS: bag.ICONS, crafting, toast: hud.toast, refreshHUD: hud.refreshHUD, isNight,
  setTorch: finds.setTorch, angling, absHours, takeMatChoice: treeWork.takeMatChoice, regrowCheck: treeWork.regrowCheck, pits, menus, winGame,
  get saving() { return saving; }, get sky() { return sky; }, get resting() { return resting; }, get motion() { return motion; },
  get climbing() { return climbing; }
});

var actions = IA.PlayerActions.create({
  S, controlHeading: aiming.controlHeading, noiseBurst: sound.noiseBurst, toast: hud.toast, equipTool, crafting, buildMenu, building, placing,
  hunting, gathering, apples, finds, angling, mining, storage, felling, fields, treeWork, pits, home, menus, sleeping, work,
  get mineCart() { return mineCart; }, get drinking() { return drinking; }, get resting() { return resting; }, get climbing() { return climbing; }
});

function endStatsHtml() {
  var mins = Math.floor(S.playTime / 60), secs = Math.floor(S.playTime % 60);
  function stat(value, label) { return "<div><b>" + value + "</b><span>" + label + "</span></div>"; }
  return stat(S.day, phrase("game.day")) + stat(S.totals.food + S.totals.wood + S.totals.stone, phrase("game.gathered")) + stat(S.totals.eaten, phrase("game.eaten")) +
    stat(hud.foundLandmarks() + "/" + SIGHTS.length, phrase("game.places")) + stat(places.log.count() + "/" + places.log.total(), phrase("game.finds")) +
    stat(mins + ":" + (secs < 10 ? "0" : "") + secs, phrase("game.playTime"));
}
function winGame() {
  if (S.mode !== "playing") return;
  S.mode = "win";
  input.mouseFollowsDialogs();
  S.announced.won = true;   // shown once per game, asleep or awake
  saving.saveGame("action");
  document.body.classList.add("menuOpen");
  work.toggleBuild(false);
  $("endKicker").textContent = phrase("game.survivedFirstNight");
  $("endTitle").innerHTML = phrase("game.made");
  $("endStory").textContent = phrase("game.fireRoofOverHead");
  $("endStats").innerHTML = endStatsHtml();
  $("btnContinue").hidden = false;
  $("endOverlay").classList.add("open");
  sound.sfx.fanfare();
}
/** Upright and on the feet again: no climbing, sliding, sitting or crouching. */
function freeBody() {
  climbing.climb = climbing.fallFrom = S.skid = null;
  S.resting = false; S.restingOn = null;
  if (input && input.stance) input.stance.reset();
}
function loseGame(reason) {
  if (S.mode !== "playing") return;
  S.mode = "over";
  input.mouseFollowsDialogs();
  /* No restart from zero: wake in the nearest bed or on the nearest mat, else in a house or on the starting beach; items and buildings remain. */
  var wake = { x: SPAWN.x, z: SPAWN.z }, wakePlace = "beach";
  var bestD = Infinity;
  huts.forEach(function (h) {
    var d = Math.hypot(h.x - S.px, h.z - S.pz);
    if (d < bestD) {
      bestD = d; wake = h;
      wakePlace = h.kind === "house" ? "house" : "hut";
    }
  });
  var refuge = parts.refuge(S.px, S.pz);
  if (refuge && Math.hypot(refuge.x - S.px, refuge.z - S.pz) < bestD) {
    bestD = Math.hypot(refuge.x - S.px, refuge.z - S.pz); wake = refuge; wakePlace = "house";
  }
  /* The bed in a house comes before its bare floor. */
  var bedD = bestD + 8, bedSpot = null;
  beds.concat(mats).forEach(function (b) {
    var d = Math.hypot(b.x - S.px, b.z - S.pz);
    if (d < bedD) { bedD = d; wake = b; bedSpot = { kind: b.kind, x: b.x, z: b.z, ref: b }; wakePlace = b.kind === "bed" ? "bed" : "mat"; }
  });
  S.px = wake.x; S.pz = wake.z;
  S.py = home.standingHeight(S.px, S.pz, wake.y != null ? wake.y + 0.1 : 0);
  S.vy = 0; S.grounded = true;
  freeBody();
  if (bedSpot) resting.wakeIn(bedSpot); else resting.freeFromBed();
  S.health = 60;
  S.hunger = Math.max(S.hunger, 45);
  S.thirst = Math.max(S.thirst, 45);
  S.stamina = Math.max(S.stamina, 70);
  S.diving = false; S.swimming = false; S.breath = 100;
  syncSwimTool();
  angling.endFishing();
  if (isNight()) IA.TimeSystem.skipToMorning(S, 7.0);
  saving.saveGame("action");
  document.body.classList.add("menuOpen");
  work.toggleBuild(false);
  $("endKicker").textContent = phrase("game.over");
  $("endTitle").innerHTML = phrase("game.wasSadly");
  $("endStory").textContent = IA.sentences(reason, phrase("game.wake." + wakePlace));
  $("endStats").innerHTML = endStatsHtml();
  $("btnContinue").hidden = false;
  $("endOverlay").classList.add("open");
  sound.tone(320, 0.7, "triangle", 140, 0.25);
}

function resetGame() {
  worldEdits.resetCleared();
  climbing.climb = climbing.fallFrom = S.skid = null;
  menus.closeChoiceMenu();
  campfires.forEach(function (f) { scene.remove(f.group); });
  huts.forEach(function (h) { scene.remove(h.group); });
  mats.forEach(function (m) { scene.remove(m.group); });
  beds.forEach(function (b) { scene.remove(b.group); });
  holes.forEach(function (h) { scene.remove(h.group); });
  wells.forEach(function (w) { scene.remove(w.group); });
  fishTraps.forEach(function (f) { scene.remove(f.group); });
  cabinets.forEach(function (c) { scene.remove(c.group); });
  cabinets.forEach(function (c) { if (c.box) places.boxes.remove(c.box); });
  parts.reset();
  Array.from(felling.felledTrees.values()).forEach(function (rec) { felling.removeFelledTree(rec.tree); });
  campfires = []; huts = []; mats = []; beds = []; holes = []; wells = []; cabinets = []; fishTraps = [];
  workshops.reset(function (place) { scene.remove(place.group); });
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
  if (input && input.stance) input.stance.reset();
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
  hunting.projectiles.forEach(function (pr) { scene.remove(pr.mesh); });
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
  SIGHTS.forEach(function (lm) { lm.found = false; });
  places.log.restore([]);
  places.reset();
  finds.setTorch(false);
  if (mineCart) mineCart.reset();
  resources.nodes.forEach(function (n) {
    n.available = !n.gone; n.timer = 0;
    resources.setNodeScale(n, 1, false);
  });
  apples.showAllWildApples();
  var mode = S.mode;
  Object.keys(S).forEach(function (key) { delete S[key]; });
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

var leavingPage = false;   // blocks the unload autosave after a restart
/**
 * F12, for testing: straight to the red cross on the map, feet on the
 * ground there - or swimming at the surface where the cross lies in
 * deep water. Whatever was going on at the old place ends: no climb,
 * rest, work, cast or drawn bow travels along. The map closes so the
 * new place is in view, the surroundings are built around it at once,
 * and the position is saved like any other. In multiplayer the usual
 * state broadcast carries the new place to the others (their figures
 * jump, they do not glide: see the interpolator), and a guest's own
 * save stays untouched, as everywhere. Without a cross, nothing
 * happens and nothing is said.
 */
function teleportToWaypoint() {
  if (!S.waypoint) return false;
  return teleportTo(S.waypoint, phrase("game.redCross"));
}
/** The same to any place { x, z }; where: how the message begins. */
function teleportTo(place, where) {
  if (S.mode !== "playing" || S.sleeping) return false;
  var wp = IA.MapRules.normalizeWaypoint(place, minimap.MAP_RANGE);
  if (!wp) return false;
  if (hunting) hunting.cancelAim(true);
  angling.endFishing();
  work.playerAction = null;
  IA.HoldAction.stop(work.holdState);
  freeBody();
  S.px = wp.x; S.pz = wp.z;
  /* Ground level at the cross: terrain, pit and hut floor count, a
     roof or deck above it does not. */
  var ground = home.standingHeight(wp.x, wp.z);
  var landing = IA.MapRules.teleportLanding(ground,
    waterLevelAt(wp.x, wp.z), waterDepthAt(wp.x, wp.z),
    drinking.SWIM_ENTER_DEPTH);
  S.py = landing.y;
  S.vy = 0; S.grounded = true; S.onStone = false;
  S.pulled = false; S.hopsOff = false; S.speedNow = 0;
  S.diving = false; S.breath = 100;
  /* Fresh eyes on the water: the swim threshold counts from standing,
     not from wherever the player was before. */
  S.swimming = false;
  drinking.updateSwimState(landing.depth);
  syncSwimTool();
  minimap.toggleMap(false);
  forest.forestStreamer.update(S.px, S.pz, true);
  felling.deadwood.update(S.px, S.pz, true);
  instancing.updateChunkVisibility(S.px, S.pz);
  meadow.refreshLocalGround(S.px, S.pz);
  minimap.drawMinimap();
  minimap.updateWaypointHud();
  hud.refreshHUD();
  saving.saveGame("action");
  hud.toast(landing.swimming
    ? phrase("game.whereHaveBeenTeleported", { where })
    : phrase("game.whereHaveBeenTeleported2", { where }));
  return true;
}
function startGame() {
  if (!islandReady) return;
  sound.initAudio();
  if (session) {
    var nameInput = $("playerNameInput");
    if (nameInput && nameInput.value.trim()) session.mpSetName(nameInput.value, true);
  }
  if (S.mode === "menu") {
    S.mode = "playing";
    if (atmosphere.steady) atmosphere.steady.prepared();
    document.body.classList.remove("menuOpen");
    $("menuOverlay").classList.remove("open");
    hud.toast(saving.saveLoaded
      ? phrase("game.welcomeBackSavedGame", { day: S.day })
      : phrase("game.welcomeTestingHaveAll"));
    saving.saveGame("action");
    if (saving.saveLoaded) saving.flashSaveNote(phrase("game.savedGameLoaded"));
  }
  hud.refreshHUD();
}

var saving = IA.SaveGame.create({
  get worldEdits() { return worldEdits; },
  clamp, saveRepository, get existingSave() { return existingSave; }, set existingSave(value) { existingSave = value; }, config, terrain,
  waterDepthAt, groundH, scene, get trenchView() { return ground.trenchView; }, waterLook: waters.waterLook, hammerRocks: instancing.hammerRocks,
  updateHammerRock: instancing.updateHammerRock, writeEntry: instancing.writeEntry, updateChunkVisibility: instancing.updateChunkVisibility,
  forestStreamer: forest.forestStreamer, treeRegistry: planting.treeRegistry, isTreeFruit: planting.isTreeFruit, reedBeds: planting.reedBeds,
  boulders: stones.boulders, updateBoulderVisual: stones.updateBoulderVisual, refreshLocalGround: meadow.refreshLocalGround,
  tallGrass: meadow.tallGrass, tallGrassView: meadow.tallGrassView, refreshToolVisibility, seaLife, pondLife, forage, ITEMS: resources.ITEMS,
  nodes: resources.nodes, setNodeScale: resources.setNodeScale, vineRocks, rockArches, trenches: riverside.trenches,
  riverCourses: riverside.riverCourses, get riverView() { return riverside.riverView; }, raisedFloorAt: riverside.raisedFloorAt,
  get crags() { return cliffs.crags; }, places, SIGHTS, S, get campfires() { return campfires; }, get huts() { return huts; },
  get mats() { return mats; }, get beds() { return beds; }, get holes() { return holes; }, get wells() { return wells; },
  get cabinets() { return cabinets; }, get fishTraps() { return fishTraps; }, workshops, everyBuilding, parts, hunt,
  buildCampfire: home.buildCampfire, buildHut: home.buildHut, hutGroundAt: home.hutGroundAt, standingHeight: home.standingHeight,
  buildMat: home.buildMat, buildBed: home.buildBed, buildWell: home.buildWell, buildFishTrap: home.buildFishTrap,
  refreshFishTrapVisual: home.refreshFishTrapVisual, buildCabinet: home.buildCabinet, buildChest: home.buildChest, saveStorage, storagesOf,
  BUILDINGS, TOOLS, TOOL_ORDER, refreshToolBelt: bag.refreshToolBelt, knownItems: bag.knownItems, syncDiscoveries: logbook.syncDiscoveries,
  syncSwimTool, get craftQueue() { return crafting.craftQueue; }, set craftQueue(value) { crafting.craftQueue = value; },
  get activeBuild() { return crafting.activeBuild; }, queuedCraft: crafting.queuedCraft, refundCost: crafting.refundCost,
  updateConstructionVisual: crafting.updateConstructionVisual, startLargeBuild: crafting.startLargeBuild,
  refreshCraftPanel: crafting.refreshCraftPanel, toast: hud.toast, MAP_RANGE: minimap.MAP_RANGE, get mineSpots() { return mining.mineSpots; },
  set mineSpots(value) { mining.mineSpots = value; }, refreshAllCracks: mining.refreshAllCracks, get pruneCuts() { return mining.pruneCuts; },
  set pruneCuts(value) { mining.pruneCuts = value; }, get projectiles() { return hunting.projectiles; },
  set projectiles(value) { hunting.projectiles = value; }, get thrownSpear() { return hunting.thrownSpear; },
  set thrownSpear(value) { hunting.thrownSpear = value; }, projectileMesh: hunting.projectileMesh, isNight, palmNuts: gathering.palmNuts,
  appleCrop: apples.appleCrop, isPlantedAppleHole: apples.isPlantedAppleHole, plantedAppleTree: apples.plantedAppleTree,
  appleKeyOf: apples.appleKeyOf, appleCapacity: apples.appleCapacity, showApples: apples.showApples, showAllWildApples: apples.showAllWildApples,
  serializeFallenApples: apples.serializeFallenApples, restoreFallenApples: apples.restoreFallenApples, TORCH_SECONDS: finds.TORCH_SECONDS,
  setTorch: finds.setTorch, absHours, barkCuts: felling.barkCuts, get deadwoodCut() { return felling.deadwoodCut; },
  set deadwoodCut(value) { felling.deadwoodCut = value; }, deadwood: felling.deadwood, setTreeVisible: felling.setTreeVisible,
  restoreFelled: felling.restoreFelled, refreshBarkPatch: felling.refreshBarkPatch, showReeds: fields.showReeds,
  farm: fields.farm, regrowCheck: treeWork.regrowCheck, pitWaterAmount: pits.pitWaterAmount, buildHole: pits.buildHole,
  updatePlanted: pits.updatePlanted, clearStreamBeds: pits.clearStreamBeds, leadRivers: pits.leadRivers, forgetRivers: pits.forgetRivers,
  showTrenches: pits.showTrenches, cleanupOverlappingPits: pits.cleanupOverlappingPits, resetGame, get leavingPage() { return leavingPage; },
  set leavingPage(value) { leavingPage = value; }, get input() { return input; }, get camDist() { return camDist; },
  set camDist(value) { camDist = value; }, get SWIM_ENTER_DEPTH() { return drinking.SWIM_ENTER_DEPTH; }, get climbing() { return climbing; },
  get ownEyes() { return playerView.ownEyes; }, get session() { return session; },
  get resting() { return resting; }
});
var restart = IA.RestartDialog.create({
  showLoading, hideLoading, loadStep, S, initAudio: sound.initAudio, closeOtherDialogs: dialogs.closeOtherDialogs,
  dialogsChanged: dialogs.dialogsChanged, toast: hud.toast, resetGame, saving, get session() { return session; }
});
$("btnResetSave").addEventListener("click", restart.openRestartDialog);
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState === "hidden") saving.saveGame();
});
window.addEventListener("pagehide", function () { saving.saveGame(); });
window.addEventListener("beforeunload", function () { saving.saveGame(); });
/* Browser "back" may revive the abandoned game from cache: start clean. */
window.addEventListener("pageshow", function (e) {
  if (e.persisted && leavingPage) window.location.reload();
});

var input = IA.PlayerInput.create({
  holdState: work.holdState, holdPress: work.holdPress, holdRelease: work.holdRelease, armHold: work.armHold, workAct: work.act, clamp, camera, renderer,
  get softwareRenderer() { return softwareRenderer; }, isBound, gameSettings, atmosphere, hungerBy, updateChunkVisibility: instancing.updateChunkVisibility,
  refreshLocalGround: meadow.refreshLocalGround, player, setInputMode: aiming.setInputMode, places, S, parts, TOOLS, TOOL_ORDER,
  initAudio: sound.initAudio, noiseBurst: sound.noiseBurst, sfx: sound.sfx, get helpOpen() { return dialogs.helpOpen; },
  toggleHelp: dialogs.toggleHelp, get settingsOpen() { return dialogs.settingsOpen; }, get bindingCapture() { return dialogs.bindingCapture; },
  captureBinding: dialogs.captureBinding, toggleSettings: dialogs.toggleSettings, toggleInventory: dialogs.toggleInventory,
  toggleLogbook: logbook.toggleLogbook, costText, inDeepWater, equipTool, toast: hud.toast, openBuildTab: buildMenu.openBuildTab,
  pickBuildEntry: buildMenu.pickBuildEntry, runBuildEntry: buildMenu.runBuildEntry, get siting() { return building.siting; },
  stopPlacing: building.stopPlacing, takeTool: building.takeTool, drawMinimap: minimap.drawMinimap, toggleMap: minimap.toggleMap,
  zoomMap: minimap.zoomMap, get minimap() { return minimap; }, setWaypoint: minimap.setWaypoint, mapClick: minimap.mapClick,
  teleportToWaypoint, teleportTo,
  refreshHUD: hud.refreshHUD, bowAim: hunting.bowAim, bowDrawing: hunting.bowDrawing,
  cancelBowDraw: hunting.cancelBowDraw,
  canAim: hunting.canAim, startAim: hunting.startAim, releaseAim: hunting.releaseAim, releaseClick: hunting.releaseClick, eat: gathering.eat,
  closeFind: finds.closeFind, findOpen: finds.findOpen, toggleTorch: finds.toggleTorch, endFishing: angling.endFishing, MOVES: work.MOVES,
  get playerAction() { return work.playerAction; }, set playerAction(value) { work.playerAction = value; }, toggleBuild: work.toggleBuild,
  get openCabinet() { return storage.openCabinet; }, closeStorage: storage.closeStorage, footing: fields.footing,
  get menuChoices() { return menus.menuChoices; }, choiceMenuOpen: menus.choiceMenuOpen, openActionMenu: menus.openActionMenu,
  closeChoiceMenu: menus.closeChoiceMenu, interact: actions.interact, collect: actions.collect, startGame, togglePerf, get restartDialogOpen() { return restart.restartDialogOpen; },
  openRestartDialog: restart.openRestartDialog, closeRestartDialog: restart.closeRestartDialog, get camDist() { return camDist; },
  set camDist(value) { camDist = value; }, vesselAction: (...args) => drinking.vesselAction(...args),
  toggleRest: (...args) => resting.toggleRest(...args), standUp: (...args) => resting.standUp(...args), get climbing() { return climbing; },
  get ownEyes() { return playerView.ownEyes; }
});
var sky = IA.WeatherSky.create(THREE, {
  reducedMotion, terrain, waterLevelAt, groundH, scene, camera, atmosphere, get starMat() { return starMat; },
  get starPoints() { return starPoints; }, windTime: fading.windTime, windForce: fading.windForce,
  get lighthouseLamp() { return sights.lighthouseLamp; }, get lighthouseBeam() { return sights.lighthouseBeam; }, places, S, parts, home,
  get AC() { return sound.AC; }, get weatherSound() { return sound.weatherSound; }, sfx: sound.sfx, isNight, absHours
});

/* ================= Update ================= */
var camDist = IA.CameraDistance.START;
var hudTimer = 0, chirpTimer = 4, chunkTimer = 0, landmarkTimer = 0, saveTimer = 8, plantedTimer = 2;
var drinking = IA.Drinking.create({
  clamp, terrain, LAKES, riverInfo, waterLevelAt, groundH, trenches: riverside.trenches, riverCourses: riverside.riverCourses,
  logBridges: riverside.logBridges, places, S, get holes() { return holes; }, get wells() { return wells; }, sfx: sound.sfx, syncSwimTool, crafting,
  toast: hud.toast, refreshHUD: hud.refreshHUD, beginAction: work.beginAction, toggleBuild: work.toggleBuild, pits, saving,
  get resting() { return resting; }
});
var resting = IA.Resting.create({
  clamp, lerp, smooth, groundH, groundSlope, S, get beds() { return beds; }, parts, sameLevel, home, sfx: sound.sfx, toast: hud.toast, refreshHUD: hud.refreshHUD,
  get playerAction() { return work.playerAction; }, set playerAction(value) { work.playerAction = value; },
  nearestSleepSpot: sleeping.nearestSleepSpot, input, get climbing() { return climbing; }, get mineCart() { return mineCart; }, get movement() { return movement; }
});

var prompt = IA.InteractionPrompt.create({
  waterLevelAt, isBirch: instancing.isBirch, forestStreamer: forest.forestStreamer, treeGrid: planting.treeGrid, reedBeds: planting.reedBeds,
  seaLife, forage, ITEMS: resources.ITEMS, nodes: resources.nodes, controlHeading: aiming.controlHeading, markerGoal: aiming.markerGoal,
  hideActionSector: aiming.hideActionSector, updateActionSector: aiming.updateActionSector, places, S, get holes() { return holes; }, workshops,
  parts, craftContext: home.craftContext, refreshFishTrapVisual: home.refreshFishTrapVisual, nearFishTrap: home.nearFishTrap,
  fishTrapSpot: home.fishTrapSpot, storageText, TOOLS, nearCampfire: crafting.nearCampfire, partName: building.partName,
  placingAction: building.placingAction, sitingAction: building.sitingAction, get siting() { return building.siting; },
  get mineCart() { return mineCart; }, get mineSpots() { return mining.mineSpots; }, rockFaceHere: mining.rockFaceHere, pruneLeft: mining.pruneLeft,
  get thrownSpear() { return hunting.thrownSpear; }, bowAim: hunting.bowAim, nearestAnimal: hunting.nearestAnimal, GAME_NAMES: hunting.GAME_NAMES,
  gameAround: hunting.gameAround, huntAction: hunting.huntAction, stuckArrowNear: hunting.stuckArrowNear, nutsLeft: gathering.nutsLeft,
  isPlantedAppleHole: apples.isPlantedAppleHole, plantedAppleTree: apples.plantedAppleTree, applesLeft: apples.applesLeft,
  appleReserve: apples.appleReserve, nearestFallenApple: apples.nearestFallenApple, frogAction: gathering.frogAction,
  butterflyAction: gathering.butterflyAction, fishing: angling.fishing,
  castSpot: angling.castSpot, get openCabinet() { return storage.openCabinet; }, nearestCabinet: storage.nearestCabinet, absHours,
  nearestWindfall: felling.nearestWindfall, nearestBoulder: felling.nearestBoulder, barkStripsLeft: felling.barkStripsLeft,
  REED_REACH: fields.REED_REACH, tallGrassAhead: fields.tallGrassAhead, fieldAction: fields.fieldAction, isGiantTree: treeWork.isGiantTree,
  holeAgeDays: pits.holeAgeDays, holeFruitInfo: pits.holeFruitInfo, holeFruitReady: pits.holeFruitReady, digSpot: pits.digSpot,
  digBlockReason: pits.digBlockReason, trenchAction: pits.trenchAction, choiceMenuOpen: menus.choiceMenuOpen, actionsHere: menus.actionsHere,
  nearestSleepSpot: sleeping.nearestSleepSpot, freshWaterNear: drinking.freshWaterNear, drinkContext: drinking.drinkContext,
  boundCode, isCollect: actions.isCollect,
  get climbing() { return climbing; }
});
var movement = IA.PlayerMovement.create({
  clamp, terrain, WALK_SPEED, SPRINT_SPEED, coastRadius, waterLevelAt, waterDepthAt, groundH, held, sprintHeld, tire, hungerBy,
  collisionGrid: instancing.collisionGrid, forestStreamer: forest.forestStreamer, vineRocks, rockArches, logBridges: riverside.logBridges,
  raisedFloorAt: riverside.raisedFloorAt, stoneFloorAt: riverside.stoneFloorAt, get crags() { return cliffs.crags; }, places, S, home,
  noiseBurst: sound.noiseBurst, sfx: sound.sfx, syncSwimTool, toast: hud.toast, refreshHUD: hud.refreshHUD, hunting, findOpen: finds.findOpen,
  MOVES: work.MOVES, get playerAction() { return work.playerAction; }, stepAction: work.stepAction,
  get openCabinet() { return storage.openCabinet; }, get grassHold() { return fields.grassHold; }, wadeThroughGrass: fields.wadeThroughGrass,
  footing: fields.footing, sinkIn: fields.sinkIn, menus, input, get weatherNow() { return sky.weatherNow; }, windDir: sky.windDir,
  get canopyHere() { return sky.canopyHere; }, updateSwimState: drinking.updateSwimState, standUp: resting.standUp, get motion() { return motion; },
  get climbing() { return climbing; }, get playerView() { return playerView; }, get angling() { return angling; }, get lava() { return sights.lava; },
  get downhill() { return downhill; }
});
var downhill = IA.PlayerDownhill.create({
  S, terrain, groundH, groundSkin: meadow.groundSkin, softGround: shore.softGround, collisionGrid: instancing.collisionGrid,
  forestStreamer: forest.forestStreamer, home, movePlayer: movement.movePlayer, waterDepthAt, noiseBurst: sound.noiseBurst, sfx: sound.sfx,
  toast: hud.toast, refreshHUD: hud.refreshHUD, chipBurst, input, hunting, holdState: work.holdState, angling,
  set playerAction(value) { work.playerAction = value; }, get weatherNow() { return sky.weatherNow; }
});
/* What the lava does to plants and water it touches (lava-contact.js). */
var lavaContact = IA.LavaContact.create(THREE, scene, {
  plan: sights.lava.plan, clock: sights.lava.clock, quality: atmosphere.quality, software: softwareRenderer, tone: sound.tone, noiseBurst: sound.noiseBurst,
  world: {
    ground: groundH, water: waterDepthAt,
    grass: (function () { var cover = {}; return function (x, z) { meadow.sampleGround(x, z, cover); return Math.max(cover.meadow, cover.forest * 0.8); }; })(),
    trees: function (x, z, reach) {
      function near(t) { return Math.abs(t.x - x) < reach && Math.abs(t.z - z) < reach; }
      var list = planting.treeRegistry.filter(function (t) { return !t.removed && near(t); }).map(function (t) {
        return { x: t.x, y: groundH(t.x, t.z), z: t.z, height: t.height || 8, r: t.collider && t.collider.r, felled: t.felled };
      });
      Object.values(forest.forestStreamer.chunks).forEach(function (chunk) { chunk.entries.forEach(function (t) { if (near(t)) list.push(t); }); });
      return list.concat(cliffs.charred.filter(near));
    }
  }
});
var motion = IA.WorldMotion.create({
  camera, atmosphere, waterLook: waters.waterLook, birds, writeEntry: instancing.writeEntry,
  updateButterflies: butterflyLife.updateButterflies, lava: sights.lava, lavaContact, windDir: sky.windDir, get volcanoSmoke() { return sights.volcanoSmoke; },
  get volcanoEmbers() { return sights.volcanoEmbers; }, seaLife, pondLife, forage, nodes: resources.nodes, setNodeScale: resources.setNodeScale,
  seaRocks, get riverView() { return riverside.riverView; }, riverLook: riverside.riverLook, S, get campfires() { return campfires; },
  get huts() { return huts; }, get cabinets() { return cabinets; }, workshops, parts, wildlife, home, noiseBurst: sound.noiseBurst, crafting,
  isNight, apples, get openCabinet() { return storage.openCabinet; }, absHours, get grassHold() { return fields.grassHold; }, input,
  get weatherNow() { return sky.weatherNow; }, weatherView: sky.weatherView, updateWeather: sky.updateWeather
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
/** The chosen building, to see through, where it would stand; red where it cannot. */
var preview = null;
function showBuildSpot(dt) {
  if (!building.siting || S.mode !== "playing" || S.swimming || document.body.classList.contains("dialogOpen")) {
    if (preview) preview.ghost.dispose();
    preview = null;
    return;
  }
  var key = building.siting, spot = placing.buildSpot(key), rot = spot.y != null ? spot.rot : Math.atan2(S.px - spot.x, S.pz - spot.z);
  var moved = preview ? Math.hypot(spot.x - preview.x, spot.z - preview.z) + Math.abs(IA.MathUtils.turn(preview.rot, rot)) : 0;
  if (preview) preview.rest = moved > 0.01 && Math.hypot(spot.x - preview.lastX, spot.z - preview.lastZ) < 0.005 ? preview.rest + dt : 0;
  /* It is made for the ground below it, so once the player stands still it is made anew. */
  if (!preview || preview.key !== key || preview.floor !== spot.y || preview.rest > 0.12) {
    if (preview) preview.ghost.dispose();
    var ghost = crafting.buildingGhost(key, spot.x, spot.z, rot, spot.y);
    preview = { key: key, ghost: ghost, x: spot.x, z: spot.z, rot: rot, floor: spot.y, rest: 0,
      lift: spot.y != null ? 0 : ghost.group.position.y - groundH(spot.x, spot.z) };
  }
  preview.lastX = spot.x; preview.lastZ = spot.z;
  var group = preview.ghost.group;
  group.position.set(spot.x, spot.y != null ? group.position.y : groundH(spot.x, spot.z) + preview.lift, spot.z);
  if (key !== "fire") group.rotation.y = rot;
  preview.ghost.show(0.5, !placing.spotValid(spot, key));
}
/** Time runs: one day takes 20 minutes. */
function advanceDay(dt) {
  var timeEvents = IA.TimeSystem.advance(S, dt);
  if (timeEvents.newDay) {
    pits.updatePlanted();
    treeWork.regrowCheck();
  }
  if (timeEvents.survivedNight) {
    logbook.recordDiscovery("milestone", "night", phrase("logbook.milestones.night"));
    if (S.announced.won) hud.toast(phrase("game.goodMorningDayDay", { day: S.day }));
    else if (campfires.length && (huts.length || parts.hasRoof())) winGame();
    else hud.toast((!campfires.length ? phrase("game.survivedNightNowBuild") : phrase("game.survivedNightNowBuildHouse")));
  }
  if (!S.announced.dusk && S.hour >= 18.2 && S.hour < 19.2) {
    S.announced.dusk = true;
    hud.toast(campfires.length
      ? phrase("game.gettingDarkStayNear")
      : phrase("game.gettingDarkStillHave"));
  }
  if (S.hour < 12) S.announced.dusk = false;
}
/** Everything worth seeing goes on the map once the player is close. */
function discoverSights(dt) {
  landmarkTimer -= dt;
  if (landmarkTimer <= 0) {
    landmarkTimer = 0.5;
    SIGHTS.forEach(function (lm) {
      if (!lm.found && Math.abs((lm.y == null ? S.py : lm.y) - S.py) < 14 && Math.hypot(lm.x - S.px, lm.z - S.pz) < lm.r) {
        lm.found = true;
        logbook.recordDiscovery("place", lm.id, lm.name);
        hud.toast(phrase("game.discoveredNameFoundLandmarks", { name: lm.name, foundLandmarks: hud.foundLandmarks(), count: SIGHTS.length }));
        sound.sfx.fanfare();
        hud.refreshHUD();
        saving.saveGame("action");
      }
    });
  }
}
/** Hunger, thirst, cold and what the player is told about it. */
function survive(dt, sprint) {
  // Survival rules live in SurvivalSystem; this layer only presents them.
  var nearFire = false;
  for (var fi = 0; fi < campfires.length; fi++) {
    if (Math.hypot(campfires[fi].x - S.px, campfires[fi].z - S.pz) < 9) { nearFire = true; break; }
  }
  nearFire = nearFire || workshops.warms(7) || places.log.has("heart");
  /* Lava heat: the crater lake and its streams, and the lakes in the
     hall of the fire temple. Nearer is hotter; touching is death. */
  var lavaHeat = sights.lava.plan.heatAt(S.px, S.pz, S.py);
  var templeHeat = places.lavaHeat(S.px, S.py, S.pz);
  var survivalFlags = IA.SurvivalSystem.tick(S, dt, {
    sprinting: sprint,
    nearFire: nearFire,
    heat: Math.max(lavaHeat.heat, templeHeat.heat),
    lavaTouch: lavaHeat.touch || templeHeat.touch,
    climbing: !!climbing.climb && !climbing.climb.resting,
    sheltered: !!home.playerInHut() || !!parts.roofed(S.px, S.pz, S.py) || !!places.inside(S.px, S.pz, S.py) || S.torch > 0
  });
  if (survivalFlags.heat) hud.toast(phrase("game.lavaGlowingHotMove"));
  if (survivalFlags.starving) hud.toast(phrase("game.starvingEatSomethingQuick"));
  if (survivalFlags.thirsty) hud.toast(phrase("game.dyingThirstDrinkRiver"));
  if (survivalFlags.mustStandUp && S.resting && !S.sleeping && !(resting.restMove && resting.restMove.leaving)) {
    resting.standUp();
    hud.toast(phrase("game.getUpAgainCant"));
  }
}
/** The most urgent need as a line on the screen. */
function showWarning() {
  $("coldVin").style.opacity = S.cold ? 1 : 0;
  $("heatVin").style.opacity = S.heat ? Math.min(1, 0.25 + S.heat) : 0;
  var warn = $("warn"), text =
    S.diving && S.breath < 38 ? phrase("game.airRunningLowSurface") :
    S.heat > 0.45 ? phrase("game.lavaGlowingHotMove") :
    S.cold ? phrase("game.coldBuildCampfireGet") :
    S.thirst < 18 ? phrase("game.veryThirstyDrinkRiver") :
    S.hunger < 18 ? phrase("game.ravenous") :
    S.stamina < 15 ? phrase("game.exhaustedRestSitDown") : "";
  if (text) prompt.setHtml(warn, text);
  warn.classList.toggle("show", !!text);
}
function deathReason(fell) {
  if (S.lavaTouch) return phrase("game.lavaGotStayFew");
  if (S.heat > 0.45) return phrase("game.heatLavaWasToo");
  if (fell) return phrase("game.fallWasTooDeep");
  if (S.hunger <= 0) return phrase("game.hungerGotBetterNext");
  if (S.thirst <= 0) return phrase("game.thirstGotBetterDrink");
  if (S.breath <= 0 && S.diving) return phrase("game.ranOutAirUnderwater");
  return phrase("game.coldNightGotCampfire");
}
var climbing = IA.PlayerClimbing.create(THREE, {
  clamp, lerp, smooth, config, waterDepthAt, groundH, scene, tire, hungerBy, TRUNK_SHAPES: shapes.TRUNK_SHAPES, trunkBend: shapes.trunkBend,
  trunkRadius: shapes.trunkRadius, forestStreamer: forest.forestStreamer, treeRegistry: planting.treeRegistry, player, vineRocks,
  raisedFloorAt: riverside.raisedFloorAt, get crags() { return cliffs.crags; }, controlHeading: aiming.controlHeading, places, S,
  get holes() { return holes; }, standingHeight: home.standingHeight, noiseBurst: sound.noiseBurst, sfx: sound.sfx, ICONS: bag.ICONS, syncSwimTool,
  toast: hud.toast, refreshHUD: hud.refreshHUD, bumpChip: hud.bumpChip, nutsLeft: gathering.nutsLeft, pickNut: gathering.pickNut,
  isPlantedAppleHole: apples.isPlantedAppleHole, plantedAppleTree: apples.plantedAppleTree, appleKeyOf: apples.appleKeyOf,
  applesLeft: apples.applesLeft, pickAllApples: apples.pickAllApples, get playerAction() { return work.playerAction; },
  set playerAction(value) { work.playerAction = value; }, absHours, felledKey: felling.felledKey, treePartsOf: felling.treePartsOf,
  choiceMenuOpen: menus.choiceMenuOpen, openChoiceMenu: menus.openChoiceMenu, menuChoiceButton: menus.menuChoiceButton, saveGame: saving.saveGame,
  get weatherNow() { return sky.weatherNow; }, movePlayer: movement.movePlayer, wishedDirection: movement.wishedDirection,
  hunting, input,
  get landedWith() { return playerView.landedWith; }, set landedWith(value) { playerView.landedWith = value; }, get session() { return session; }
});
/** Puts the figure where the player is; on a wall it leans with the rock. */
function showPlayer() {
  var lean = 0;
  if (climbing.climb) fields.footing.reset();
  player.position.set(S.px, S.py - fields.footing.sink, S.pz);
  if (climbing.climb && !climbing.climb.fall) {
    lean = climbing.climb.surface.at().lean * (climbing.climb.done ? 1 - smooth(0.2, 0.8, climbing.climb.done.t) : 1);
    if (climbing.climb.t < climbing.climb.reach) player.position.lerpVectors(climbing.climb.from, player.position, smooth(0, climbing.climb.reach, climbing.climb.t));
  }
  player.rotation.set(lean, S.face, 0, "YXZ");
}
function update(dt, tNow) {
  input.pollGamepad(dt);
  /* The environment is always alive. */
  motion.animateWorld(dt, tNow);
  session.mpTick(dt, tNow);
  if (S.mode === "playing") angling.updateFishing(dt, tNow);
  felling.updateStorm(dt);
  felling.updateFelledTrees(dt);
  hunting.updateBowAim(dt, tNow);
  hunting.updateProjectiles(dt);
  motion.updateBushes(dt, tNow);
  updateBursts(dt);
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
  motion.regrowNodes(dt);
  refreshSurroundings(dt);
  pits.growPit(dt);
  aiming.fadeMarker(dt, tNow); aiming.fadeSector(dt); aiming.updateAimDot();
  showBuildSpot(dt);
  if (S.mode === "menu") {
    if (!reducedMotion) S.menuAngle += dt * 0.045;
    var view = playerView.menuView(), eye = IA.MenuView.place(view, view.at, Math.sin(S.menuAngle), playerView.menuTop);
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
    if (S.mode === "over" && S.resting) { showPlayer(); playerView.animatePlayer(dt, tNow); }
    playerView.orbitCam(dt, tNow, true);
    sky.updateSky();
    return;
  }

  S.playTime += dt;
  if (!S.sleeping) crafting.updateCrafting(dt);

  /* While the sleep fade runs, the chosen plan owns time and vitals:
     no clock, discovery or survival tick may race it or kill the sleeper. */
  if (!S.sleeping) {
    advanceDay(dt);
    discoverSights(dt);
  }
  var moving = { sprint: false }, fatalFall;
  if (climbing.climb) fatalFall = climbing.stepClimb(dt);
  else if (mineCart.riding) mineCart.step(dt);
  else if (S.skid) { downhill.step(dt); fatalFall = movement.settleBody(dt, tNow); }
  else if (!climbing.autoClimb(dt)) {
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

  if (!S.sleeping) survive(dt, moving.sprint);
  showWarning();
  if (!S.sleeping && S.health <= 0) {
    S.health = 0;
    loseGame(downhill.takeFatal() || deathReason(fatalFall));
  }

  /* Birds. */
  chirpTimer -= dt;
  if (chirpTimer <= 0) {
    chirpTimer = 3 + Math.random() * 7;
    if (!isNight() && sound.AC) sound.sfx.chirp();
  }

  places.update(S.px, S.py, S.pz, dt);
  oldPathsView.update(S.px, S.pz);
  building.lookAtParts(dt);
  finds.updateTorch(dt, tNow);
  prompt.nearestInteract();
  work.stepHoldAction(moving.wants);
  playerView.orbitCam(dt, tNow, false);
  sky.updateSky();
  var camWater = waterLevelAt(camera.position.x, camera.position.z);
  var underF = clamp((camWater - camera.position.y) / 1.4, 0, 1);
  var underEl = $("underwater");
  /* Only a stand-in where the water is not drawn (Atmosphere.setDive). */
  if (underEl) underEl.style.opacity = atmosphere.quality === "low" ? underF * 0.92 : 0;
  atmosphere.setDive(waterDepthAt(camera.position.x, camera.position.z) > 0 ? camWater - camera.position.y : 0, camWater > 0.05);

  hudTimer -= dt;
  if (hudTimer <= 0) { hudTimer = 0.18; hud.refreshHUD(); }
  /* Autosave every 8 seconds. */
  saveTimer -= dt;
  if (saveTimer <= 0) { saveTimer = 8; saving.saveGame(); }

  /* Compass. */
  var heading = Math.atan2(-Math.sin(S.yaw), Math.cos(S.yaw));
  var deg = ((heading * 180 / Math.PI) + 360) % 360;
  var stripW = 47.5 * 8;
  minimap.putStyle($("compassStrip"), "transform", "translateX(" + (95 - 23.75 - stripW - deg / 360 * stripW).toFixed(1) + "px)");
  minimap.updateWaypointHud();
}
var mineCart = IA.MineCart.create(THREE, {
  scene, places, groundH, S, noiseBurst: sound.noiseBurst, tone: sound.tone, toast: hud.toast, refreshHUD: hud.refreshHUD,
  wishedDirection: movement.wishedDirection, resting, input
});
var playerView = IA.PlayerView.create(THREE, {
  get downhill() { return downhill; },
  clamp, lerp, smooth, reducedMotion, waterLevelAt, groundH, camera, forestStreamer: forest.forestStreamer, treeRegistry: planting.treeRegistry,
  player, pParts, vineRocks, rockArches, get crags() { return cliffs.crags; }, places, S, parts, home, hunting, angling,
  get playerAction() { return work.playerAction; }, footing: fields.footing, input, get camDist() { return camDist; },
  get restMove() { return resting.restMove; }, climbing
});

var tracks = IA.Tracks.create(THREE, {
  S, scene, groundHeight: meadow.bankedGroundH, skinAt: meadow.groundSkin, softGround: shore.softGround, absHours,
  low: softwareRenderer || atmosphere.quality === "low",
  firm: function (x, z, y) {
    return waterDepthAt(x, z) > 0.05 || oldPaths.cover(x, z) > 0.4 || places.floorAt(x, z, y) !== null || riverside.raisedFloorAt(x, z, y) !== null ||
      meadow.grassClearings(x, z, 0).some(function (c) { return !c.covers || c.covers(x, z); });
  }
});

var session = IA.MultiplayerSession.create(THREE, {
  showLoading, reducedMotion, config, models, terrain, groundH, scene, hammerRocks: instancing.hammerRocks, updateHammerRock: instancing.updateHammerRock,
  forestStreamer: forest.forestStreamer, isTreeFruit: planting.isTreeFruit, reedBeds: planting.reedBeds,
  boulders: stones.boulders, updateBoulderVisual: stones.updateBoulderVisual, tallGrass: meadow.tallGrass, tallGrassView: meadow.tallGrassView,
  pParts, refreshToolVisibility, seaLife, pondLife, forage, ITEMS: resources.ITEMS, nodes: resources.nodes, setNodeScale: resources.setNodeScale,
  palmTrees: resources.palmTrees, trenches: riverside.trenches, S, get restMove() { return resting.restMove; }, get campfires() { return campfires; }, get huts() { return huts; },
  get mats() { return mats; }, get beds() { return beds; }, get holes() { return holes; }, get wells() { return wells; },
  get cabinets() { return cabinets; }, workshops, parts, buildCampfire: home.buildCampfire, buildHut: home.buildHut, buildMat: home.buildMat,
  buildBed: home.buildBed, buildWell: home.buildWell, buildCabinet: home.buildCabinet, buildChest: home.buildChest, initAudio: sound.initAudio,
  refreshToolBelt: bag.refreshToolBelt, toast: hud.toast, refreshHUD: hud.refreshHUD, bowAim: hunting.bowAim, bowDrawing: hunting.bowDrawing,
  remoteShot: hunting.remoteShot, palmNuts: gathering.palmNuts, showNuts: gathering.showNuts, appleCrop: apples.appleCrop,
  isPlantedAppleHole: apples.isPlantedAppleHole, plantedAppleTree: apples.plantedAppleTree, showApples: apples.showApples,
  showAllWildApples: apples.showAllWildApples, get playerAction() { return work.playerAction; }, absHours,
  get deadwoodCut() { return felling.deadwoodCut; }, set deadwoodCut(value) { felling.deadwoodCut = value; }, deadwood: felling.deadwood,
  restoreFelled: felling.restoreFelled, showReeds: fields.showReeds,
  farm: fields.farm, buildHole: pits.buildHole, leadRivers: pits.leadRivers, showTrenches: pits.showTrenches,
  get leavingPage() { return leavingPage; }, set leavingPage(value) { leavingPage = value; }, startGame, saveGame: saving.saveGame,
  saveNum: saving.saveNum, applySave: saving.applySave, stance: input.stance, gearBook: climbing.gearBook, tracks,
  /* The MMO chat line asks these before Enter may open it. */
  get settingsOpen() { return dialogs.settingsOpen; }, get helpOpen() { return dialogs.helpOpen; },
  get restartDialogOpen() { return restart.restartDialogOpen; }, get bindingCapture() { return dialogs.bindingCapture; },
  choiceMenuOpen: menus.choiceMenuOpen, findOpen: finds.findOpen,
  get openCabinet() { return storage.openCabinet; }
});
/* Changes from outside, with copies of the game from before. */
var worldEdits = IA.WorldEdits.create({
  S, treeRegistry: planting.treeRegistry, forestStreamer: forest.forestStreamer, boulders: stones.boulders, updateBoulderVisual: stones.updateBoulderVisual,
  hammerRocks: instancing.hammerRocks, nodes: resources.nodes, setNodeScale: resources.setNodeScale, writeEntry: instancing.writeEntry,
  standingHeight: home.standingHeight, groundH, waterDepthAt, waterLevelAt, saveGame: saving.saveGame, applySave: saving.applySave, resetGame,
  refreshHUD: hud.refreshHUD, refreshToolBelt: bag.refreshToolBelt, refreshToolVisibility, toast: hud.toast, ITEMS: resources.ITEMS, TOOLS,
  get climb() { return climbing.climb; }, get multiplayer() { return session.mp; }
});
/* For testing: Claude on the same computer can look on and play (docs/claude-link.md). */
var beginning = true;   // until the start screen shows, or the game goes on by itself
var claude = IA.ClaudeTools.create(THREE, {
  S, scene, camera, renderer, atmosphere, terrain, places, sights: SIGHTS, wildlife, sky, boundCode, togglePerf, teleportTo, startGame, saveGame: saving.saveGame,
  refreshHUD: hud.refreshHUD, groundH, waterDepthAt, rendererName, get perfMeter() { return perfMeter; }, get debug() { return gameSettings.debug; }, get beginning() { return beginning; },
  get climb() { return climbing.climb; }, get ownEyes() { return playerView.ownEyes; }, get playerAction() { return work.playerAction; },
  get multiplayer() { return session.mp; }, worldEdits
});
/* ================= Main loop ================= */
await loadStep(97, phrase("game.loadingSavedGame"));
saving.initSave();
var estimatedForestTrees = Math.round(terrain.estimateForestTrees(36) * config.forestGrowthShare);
IA.diagnostics = {
  islandSize: config.islandSize,
  coastRadius: Math.round(config.coastRadius),
  crossingMinutes: Math.round(config.crossingSeconds / 60 * 10) / 10,
  registeredTrees: planting.treeRegistry.length,
  estimatedStreamedForestTrees: estimatedForestTrees,
  targetForestDensity: config.targetForestDensity,
  forestDensityMultiplier: config.forestDensityMultiplier,
  visibleStreamedTrees: function () { return forest.forestStreamer.visibleTrees; },
  fadedTrees: function () { return fading.fadedTrees.size; },
  stoneFields: stones.stoneStats.fields,
  riverBanks: shore.bankStats,
  boulders: stones.boulders.length,
  stoneNodes: resources.nodes.filter(function (n) { return n.type === "stone"; }).length,
  seaLife: function () { return seaLife.counts(); },
  forage: function () { return forage.counts(); },
  /* Tree census: detailed trees island-wide, streamed trees in the
     generated chunks - counts, tallest per species, ancient giants. */
  trees: function () {
    var byType = {}, ancient = 0, detailed = 0;
    planting.treeRegistry.forEach(function (t) {
      if (t.removed) return;
      detailed++;
      var row = byType[t.type] || (byType[t.type] = { count: 0, maxHeight: 0 });
      row.count++;
      if (t.height > row.maxHeight) row.maxHeight = Math.round(t.height * 10) / 10;
      if ((t.ageFactor || 0) > 2.3) ancient++;
    });
    var streamed = { count: 0, maxLeafy: 0, maxPine: 0, ancient: 0 };
    Object.keys(forest.forestStreamer.chunks).forEach(function (key) {
      forest.forestStreamer.chunks[key].entries.forEach(function (e) {
        streamed.count++;
        if (e.pine) streamed.maxPine = Math.max(streamed.maxPine, e.height);
        else streamed.maxLeafy = Math.max(streamed.maxLeafy, e.height);
        if (e.ageClass === "ancient") streamed.ancient++;
      });
    });
    streamed.maxLeafy = Math.round(streamed.maxLeafy * 10) / 10;
    streamed.maxPine = Math.round(streamed.maxPine * 10) / 10;
    return { detailed: detailed, byType: byType, ancientDetailed: ancient,
      streamedVisible: streamed };
  },
  /* Placement proof: coconuts under palms, wood beside trees, and
     the palm census - every palm in the coastal beach band. */
  placement: function () {
    var coconut = 0, coconutUnderPalm = 0, wood = 0, woodNearTree = 0;
    var woodInMeadow = 0, woodForest = 0;
    var palmMaxShore = 0, palmMaxHeight = 0, palmsInBand = 0;
    resources.palmTrees.forEach(function (t) {
      var shore = shoreDistance(t.x, t.z), height = groundH(t.x, t.z);
      if (shore > palmMaxShore) palmMaxShore = shore;
      if (height > palmMaxHeight) palmMaxHeight = height;
      if (palmHabitatAt(t.x, t.z)) palmsInBand++;
    });
    resources.nodes.forEach(function (n) {
      if (n.type === "coconut") {
        coconut++;
        var palm = resources.nearestTreeOf(resources.palmTrees, n.x, n.z);
        if (palm && IA.ForageRules.isUnderPalm(
            Math.hypot(palm.x - n.x, palm.z - n.z), palm.s)) {
          coconutUnderPalm++;
        }
      } else if (n.type === "wood") {
        wood++;
        var tree = resources.nearestTreeOf(resources.looseWoodTrees, n.x, n.z);
        var dist = tree ? Math.hypot(tree.x - n.x, tree.z - n.z) : 999;
        var forest = terrain.forestMaskAt(n.x, n.z);
        if (dist <= 4.0) woodNearTree++;
        if (forest >= 0.3) woodForest++;
        if (forest < 0.15 && dist > 12) woodInMeadow++;
      }
    });
    return {
      coconutNodes: coconut, coconutUnderPalm: coconutUnderPalm,
      woodNodes: wood, woodNearTree: woodNearTree,
      woodInForest: woodForest, woodInMeadow: woodInMeadow,
      palms: resources.palmTrees.length,
      palmsInCoastalBand: palmsInBand,
      palmsInland: resources.palmTrees.length - palmsInBand,
      palmMaxShoreDistance: Math.round(palmMaxShore * 10) / 10,
      palmMaxHeight: Math.round(palmMaxHeight * 10) / 10
    };
  },
  stoneStats: stones.stoneStats,
  distantIslands: distantIslands.userData.islandCount,
  distantIslandTriangles: distantIslands.userData.triangles,
  fps: function () { return fpsValue; },
  graphicsQuality: function () { return atmosphere.quality; },
  saveKey: saveRepository.key
};
if (window.console && console.info) {
  console.info("[Insel Adventure]", IA.diagnostics);
}
player.position.set(S.px, S.py, S.pz);
player.rotation.y = S.face;
hud.refreshHUD();
sky.updateSky();

var lastT = performance.now(), lastRenderT = lastT;
/* Discreet FPS counter, bottom left: frames are counted over a
   half-second window and the label is written only when the rounded
   value changes, so it stays steady and costs no per-frame DOM work. */
var fpsEl = $("fpsCounter");
var fpsValue = 0, fpsFrames = 0, fpsWindowStart = lastT;
var STILL_STEP = 30;   // ms between two pictures where a slow one will do
var stillFrames = 0, lastPicture = 0, shelterFrame = 0, hiddenOutside = [], caveExits = null;
var _viewFrustum = new THREE.Frustum(), _viewMatrix = new THREE.Matrix4(), _exitSphere = new THREE.Sphere();
/** Is this part of the outside world, or something a player in a cave may have around? */
function isOutside(o) {
  if (o.isLight || !o.visible || o === places.group || o === player || o === camera) return false;
  if (o.isPoints && bursts.some(function (b) { return b.pts === o; })) return false;
  var p = o.position;
  if (p.x === 0 && p.z === 0) return !!(o.isInstancedMesh || o.isGroup || o.geometry && o.geometry.boundingSphere && o.geometry.boundingSphere.radius > 40);
  return Math.hypot(p.x - S.px, p.z - S.pz) > 90;
}
/** Is the camera deep in a cave with no opening in the picture? */
function outsideUnseen() {
  if (S.mode !== "playing") return false;
  if (!(shelterFrame = (shelterFrame + 1) % 6)) caveExits = places.exitsFrom(camera.position.x, camera.position.y, camera.position.z);
  if (!caveExits) return false;
  if (!caveExits.length) return true;
  camera.updateMatrixWorld();
  _viewFrustum.setFromProjectionMatrix(_viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  return !caveExits.some(function (e) {
    _exitSphere.center.set(e.x, e.y, e.z); _exitSphere.radius = e.r;
    return _viewFrustum.intersectsSphere(_exitSphere);
  });
}
/* Shift + P or ?perf=1 shows where the time goes; its test leaves out one part after the other. */
var perfMeter = null, perfRuns = false, leftOut = null, PERF_KEY = "insel-adventure-perf";
/** Shows or hides the plate; it stays that way in this tab, also when the page loads again. */
function togglePerf() {
  var open = !(perfMeter && perfMeter.open);
  if (!perfMeter) buildPerfMeter(); else perfMeter.toggle(open);
  renderer.info.autoReset = !open;   // the plate counts whole pictures, not single passes
  try { window.sessionStorage.setItem(PERF_KEY, open ? "1" : "0"); } catch (e) { /* not remembered */ }
}
function buildPerfMeter() {
  function without(name, unwanted) {
    return { name: name, off: function () { leftOut = unwanted; }, on: function () { leftOut = null; } };
  }
  function shadows(name, mode) {
    return { name: name, off: function () { atmosphere.shadow.mode = mode; }, on: function () { atmosphere.shadow.mode = "shared"; } };
  }
  function pixels(name, change) {
    function set(to) { atmosphere.testShare = to; atmosphere.applyScale(); }
    return { name: name, off: function () { set(change); }, on: function () { set(function (wanted) { return wanted; }); } };
  }
  var info = renderer.info, cost = { calls: 0, triangles: 0 }, onePixel = new Uint8Array(4);
  perfMeter = new IA.PerfMeter({
    host: document.body,
    finished: function () {
      if (IA.WebGpu.active) return renderer.backend.device.queue.onSubmittedWorkDone();
      var gl = renderer.getContext();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, onePixel);   // comes back only when all is drawn
    },
    hold: function (running) { perfRuns = running; },
    cases: [
      shadows(phrase("game.shadows"), "none"),
      shadows(phrase("game.shadowsBeforeComparison"), "whole"),
      without(phrase("game.treesPlantsRocks"), function (o) { return o.userData.shadowShare != null; }),
      without(phrase("game.grass"), function (o) { return o.material && (o.material === meadow.grass.material || o.material === meadow.tallGrassView.material); }),
      without(phrase("game.water"), function (o) { return o === riverside.riverGroup || o.material && (o.material === waters.waterLook.sea || o.material === waters.waterLook.lake); }),
      { name: phrase("game.postProcessing"), off: function () { atmosphere.plain = true; }, on: function () { atmosphere.plain = false; } },
      pixels(phrase("game.thirdPixels"), function (wanted) { return wanted * 0.816; }),
      pixels(phrase("game.upscalingButAllPixels"), function () { return 1; })
    ].concat(IA.WebGpu.active ? [
      { name: phrase("game.skippingHiddenTreesComparison"), off: function () { atmosphere.culling.on = false; }, on: function () { atmosphere.culling.on = true; } }
    ] : []),
    facts: function () {
      var c = renderer.domElement;
      return [phrase("game.callsDrawCallsDecimal", { calls: cost.calls, decimal: IA.decimal(cost.triangles / 1e6, 2) }),
        phrase("game.listPixelsUpscaledWidth", { list: atmosphere.drawnSize().toArray().join(" × "), width: c.width, height: c.height, quality: phrase("game.quality." + atmosphere.quality) }),
        phrase("game.placePxPzText", { px: Math.round(S.px), pz: Math.round(S.pz), textContent: $("buildInfo").textContent }), IA.WebGpu.active ? phrase("game.webGpuRoomTrees", { treeRoom: treeRoom() }) : rendererName];
    }
  });
  function treeRoom() {
    var room = atmosphere.culling.room;
    return phrase("game.usedUsedWithoutGroups", { used: Math.round(room.used / room.of * 100), without: room.without });
  }
  perfMeter.draw = function () {
    info.reset(); renderView();
    cost.calls = IA.WebGpu.active ? info.render.drawCalls : info.render.calls; cost.triangles = info.render.triangles;
  };
}
if ((function () {
  var kept = null;
  try { kept = window.sessionStorage.getItem(PERF_KEY); } catch (e) { /* not remembered */ }
  return kept ? kept === "1" : new URLSearchParams(window.location.search).get("perf");
})()) togglePerf();
/** Draws the picture, without the world outside where nobody can see it. */
function renderView() {
  atmosphere.sheltered = outsideUnseen();
  hiddenOutside.length = 0;
  if (atmosphere.sheltered || leftOut) scene.children.forEach(function (o) { if (o.visible && (atmosphere.sheltered && isOutside(o) || leftOut && leftOut(o))) { o.visible = false; hiddenOutside.push(o); } });
  try { atmosphere.render(camera); }
  finally { hiddenOutside.forEach(function (o) { o.visible = true; }); }
}
/**
 * WebGPU compiles shaders behind the back of the page: the menu would open while
 * the graphics card is still at it, and whoever starts the game sees a frozen
 * picture. So everything around the player and one thing of every kind on the
 * island is drawn once behind the loading screen, and the menu waits until the
 * card is done.
 */
var warming = false, WARM_VIEWS = 4, WARM_MOST = 120000;   // ms after which the menu opens anyway
async function warmUp() {
  var yaw = S.yaw, putBack = null;
  warming = true;
  try {
    places.update(S.px, S.py, S.pz, 0);
    for (var i = 0; i < WARM_VIEWS; i++) {
      await loadStep(97 + i * 0.5, phrase("game.preparingGraphics"));
      S.yaw = yaw + i * 2 * Math.PI / WARM_VIEWS;
      playerView.orbitCam(0, 0, false);
      sky.updateSky();
      chunkTimer = 0; refreshSurroundings(0);
      instancing.instanceBatcher.flush();
      atmosphere.steady.waitForAll();
      if (!i) putBack = atmosphere.steady.showAll(wildlife.samples());
      renderView();
      if (putBack) { putBack(); atmosphere.shadow.plan.reset(); }   // the samples leave no shadow behind
      putBack = null;
    }
    await Promise.race([renderer.backend.device.queue.onSubmittedWorkDone(), new Promise(function (resolve) { setTimeout(resolve, WARM_MOST); })]);
  } catch (err) {
    showErr(err && err.message ? err.message : String(err));
  } finally { if (putBack) putBack(); S.yaw = yaw; warming = false; chunkTimer = 0; lastT = lastRenderT = performance.now(); }
}
function frame(now) {
  requestAnimationFrame(frame);
  if (warming || IA.WebGpu.active && atmosphere.steady.queue.full) return;   // the card is behind: the game waits with it
  try {
    var dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    var begun = performance.now();
    fpsFrames++;
    var fpsElapsed = now - fpsWindowStart;
    if (fpsElapsed >= 500) {
      /* A long gap means the tab was hidden; skip that window instead
         of showing a near-zero value for the pause. */
      if (fpsElapsed < 2000) {
        var nextFps = Math.round(fpsFrames * 1000 / fpsElapsed);
        if (nextFps !== fpsValue) {
          fpsValue = nextFps;
          if (fpsEl) fpsEl.textContent = fpsValue + " FPS";
        }
      }
      fpsFrames = 0;
      fpsWindowStart = now;
    }
    /* Everything stands still behind this dialog, so the last picture stays good. */
    if (restart.restartDialogOpen && (stillFrames = (stillFrames + 1) % 20)) { lastRenderT = now; return; }
    if (!restart.restartDialogOpen) update(dt, now / 1000);
    fading.updateTreeFading(dt);
    instancing.instanceBatcher.flush();
    /* End screens and the large map do with half the pictures; a machine
       slower than that draws every one. They say nothing about its speed. */
    var calm = S.mode === "over" || S.mode === "win" || minimap.mapExpanded();
    var sinceLast = now - lastRenderT;
    if (!calm && !perfRuns && atmosphere.monitor((now - lastRenderT) / 1000)) {
      seaLife.setQuality(atmosphere.quality);
      meadow.grass.setQuality(atmosphere.quality);
      meadow.tallGrassView.setQuality(atmosphere.quality);
      instancing.setTreeLod(atmosphere.quality);
      forest.forestStreamer.refreshLod();
    }
    lastRenderT = now;
    if (calm && now - lastPicture < STILL_STEP) return;
    lastPicture = now;
    var drawn = performance.now();
    if (perfMeter && perfMeter.open) perfMeter.measure(perfMeter.draw, performance.now() - begun, sinceLast); else renderView();
    if (claude.link.connected) claude.frame(sinceLast, drawn - begun, performance.now() - drawn);
    if (IA.WebGpu.active) atmosphere.steady.queue.add(renderer.backend.device.queue.onSubmittedWorkDone());
  } catch (err) {
    showErr(err && err.message ? err.message : String(err));
  }
}
requestAnimationFrame(frame);
await papersReady();
if (IA.WebGpu.active) await warmUp();
await loadStep(100, phrase("game.ready"));
islandReady = true;
hideLoading();
$("menuOverlay").classList.add("open");
try { $("btnStart").focus({ preventScroll: true }); } catch (e) { /* focus is a nicety */ }
/* The renderer was switched in the middle of a game: go on right there. */
if (IA.WebGpu.resuming() && saving.saveLoaded) startGame();
beginning = false;
claude.link.look();
/* Small debug/test handle: lets automated checks and the browser
   console inspect live state without reaching into the closure. */
window.InselAdventureGame = {
  get state() { return S; },
  get cabinets() { return cabinets; },
  get buildingKinds() { return home.KINDS; },
  get caves() { return places.caves; },
  get boulders() { return stones.boulders; },
  get hammerRocks() { return instancing.hammerRocks; },
  get inputMode() { return aiming.inputMode; },
  get camDist() { return camDist; },
  get nodes() { return resources.nodes; },
  get stoneFields() { return stones.stoneFields; },
  get stoneStats() { return stones.stoneStats; },
  get bankStats() { return shore.bankStats; },
  get craftQueue() { return crafting.craftQueue; },
  get activeBuild() { return crafting.activeBuild; },
  get parts() { return parts; },
  get openCabinet() { return storage.openCabinet; },
  get seaLife() { return seaLife; },
  get forage() { return forage; },
  get palmTrees() { return resources.palmTrees; },
  get appleTrees() { return planting.appleTrees; },
  get appleCrop() { return apples.appleCrop; },
  get fallenApples() { return apples.fallenApples; },
  get holes() { return holes; },
  get trees() { return planting.treeRegistry; },
  get climb() { return climbing.climb; },
  get multiplayer() { return session.mp; },
  get bowAim() { return hunting.bowAim; },
  get projectiles() { return hunting.projectiles; },
  startBowDraw: hunting.startBowDraw,
  releaseBowDraw: hunting.releaseBowDraw,
  cancelBowDraw: hunting.cancelBowDraw,
  startAim: hunting.startAim,
  releaseAim: hunting.releaseAim,
  cancelAim: hunting.cancelAim,
  shoreDistance: shoreDistance,
  palmHabitatAt: palmHabitatAt,
  groundH: groundH,
  get fishing() { return angling.fishing; },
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
    var box = document.getElementById("errBox");
    if (box) {
      box.style.display = "block";
      box.textContent = window.InselAdventure.phrase("game.errorMsg", { msg: err && err.message ? err.message : String(err) });
    }
  });
}
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", function () { setTimeout(bootSafely, 30); });
} else {
  setTimeout(bootSafely, 30);
}
})();

