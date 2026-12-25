/**
 * Insel Adventure - presentation and orchestration layer.
 *
 * Architecture (logic and presentation are separated):
 * - assets/js/core.js: GameConfig, catalogs and pure game rules
 *   (Inventory, ToolBelt, TimeSystem, SurvivalSystem, GameState).
 * - assets/js/terrain-model.js: TerrainModel and RiverSystem - heights,
 *   cliffs, rivers, trails, landmarks and forest density, with no
 *   Three.js or DOM dependency.
 * - assets/js/save-repository.js: SaveGameRepository - the save game in
 *   browser localStorage under the key "insel-adventure-save-v1".
 * - assets/js/player-model.js: PlayerModel - player character and tools.
 * - assets/js/distant-islands.js: DistantIslands - the horizon
 *   archipelago as merged coarse terrain with foam shorelines.
 * - This file: Three.js scene, instanced vegetation, streamed forest,
 *   player view, HUD, input and wiring between domain state and view.
 *
 * Player-facing text is standard German on purpose; identifiers and
 * comments are English.
 */
(function () {
"use strict";
// Building the island takes a moment. The loading screen is up from the
// first paint; boot yields at real generation steps so its progress bar
// moves, and the menu (name, island size, start) only appears once the
// island is fully built and the first picture is drawn.
async function boot() {
var errBox = document.getElementById("errBox");
function showErr(msg) { errBox.style.display = "block"; errBox.textContent = "Fehler: " + msg; }
window.addEventListener("error", function (e) { showErr(e.message || "unbekannt"); });
window.addEventListener("unhandledrejection", function (e) { showErr(String(e.reason)); });

var IA = window.InselAdventure;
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
await loadStep(6, "Gelände wird geformt …");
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

IA.Atmosphere.install(THREE);   // before any material exists
var scene = new THREE.Scene();
var camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.5, Math.max(9000, D(6200)));
/* From medium quality on the scene is smoothed in its own target (atmosphere.js). */
/* A canvas without alpha: soft leaf edges must not let the page shine through.
   Three.js always asks for one with alpha, so the context is made here. */
var renderer = (function () {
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
var SETTINGS_KEY = "insel-adventure-settings-v1";
var gameSettings = IA.GameSettings.normalize((function () {
  try { return JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || "null"); }
  catch (e) { return null; }
})());
function saveSettings() {
  try { window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(gameSettings)); }
  catch (e) { /* settings simply do not persist on this device */ }
}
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
var nature = IA.NatureModels.create(THREE, renderer, {
  scans: photoScans,
  quality: atmosphere.quality,
  rockEnvironment: rockEnvironmentTexture(),
  rockWorldSize: TERRAIN_SIZE
});

var groundTex = IA.GroundCover.textures(THREE, photoScans);
/* Nearest open pits: x, z and outline phases; unused slots lie far away. */
var pitUniform = { value: [] };
var pitSizes = { value: [1, 1, 1, 1, 1, 1] };   // below 1 while a pit is being dug
for (var pitSlot = 0; pitSlot < 6; pitSlot++) pitUniform.value.push(new THREE.Vector4(1e7, 1e7, 0, 0));
/* Cave mouths and windows: two entries each, see GroundCover.surface. */
var doorUniform = { value: [] };
for (var doorSlot = 0; doorSlot < 16; doorSlot++) doorUniform.value.push(new THREE.Vector4(1e7, 1e7, 1e7 + 1, 1e7));
/** Reserved for a village, temple, cave ...: nothing is planted or strewn. */
function siteTaken(x, z, margin) { return terrain.places.reserved(x, z, margin || 0); }
/* Ground colours and cover per terrain vertex, filled by island(). */
var groundColors, groundAttrs, groundSoft, groundGeo, groundMaterial, groundTiles = [], trenchView = null;
/* Metres from the camera at which the shadows of trees end and painted shade takes over. */
var treeShade = { value: softwareRenderer ? -30 : 52 };

/* Island terrain: a fine mesh so ridges, gorges, cliffs and river banks read as real shapes. */
await loadStep(20, "Küste, Berge und Flüsse …");
(function island() {
  var size = TERRAIN_SIZE, seg = TERRAIN_SEG;
  var heights = terrainHeights;
  var row0 = seg + 1;
  var positions = new Float32Array(row0 * row0 * 3);
  var i, x, z, h;
  for (i = 0; i < row0 * row0; i++) {
    positions[i * 3] = -size / 2 + (i % row0) * TERRAIN_STEP;
    positions[i * 3 + 1] = heights[i];
    positions[i * 3 + 2] = -size / 2 + Math.floor(i / row0) * TERRAIN_STEP;
  }
  var indices = new Uint32Array(seg * seg * 6);
  var ii = 0;
  var stride = softwareRenderer ? 16 : 1;
  var tiles = [], tileSize = 88;
  for (var tz = 0; tz < seg; tz += tileSize) {
    for (var tx = 0; tx < seg; tx += tileSize) {
      var tile = { from: ii, low: 1e9, high: -1e9, cell: { x: tx, z: tz, size: tileSize }, half: tileSize * TERRAIN_STEP / 2 };
      tile.x = -size / 2 + tx * TERRAIN_STEP + tile.half; tile.z = -size / 2 + tz * TERRAIN_STEP + tile.half;
      for (var iz2 = tz; iz2 < Math.min(seg, tz + tileSize); iz2 += stride) {
        for (var ix2 = tx; ix2 < Math.min(seg, tx + tileSize); ix2 += stride) {
          var a2 = iz2 * row0 + ix2, b2 = a2 + stride, c2 = a2 + row0 * stride, d2 = c2 + stride;
          indices[ii++] = a2; indices[ii++] = c2; indices[ii++] = b2;
          indices[ii++] = b2; indices[ii++] = c2; indices[ii++] = d2;
          tile.low = Math.min(tile.low, heights[a2], heights[d2]); tile.high = Math.max(tile.high, heights[a2], heights[d2]);
        }
      }
      tile.to = ii;
      tiles.push(tile);
    }
  }
  var geo = groundGeo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  var p = geo.attributes.position;
  var colors = new Float32Array(p.count * 3);
  groundColors = colors;
  /* aGround: meadow, sand or gravel, and forest-floor amounts. */
  groundAttrs = new Float32Array(p.count * 3);
  var cSand = new THREE.Color(0xeed9a3), cSandWet = new THREE.Color(0xd9bd82);
  var cGrass = new THREE.Color(0x7c9450), cGrassDark = new THREE.Color(0x475f33);
  var cLush = new THREE.Color(0x5c8245), cDry = new THREE.Color(0xa99a62);
  var cRock = new THREE.Color(0x88837a), cRockDark = new THREE.Color(0x605c55);
  var cSnow = new THREE.Color(0xf4f7f7), cSea = new THREE.Color(0xcbb27e);
  var cFoam = new THREE.Color(0xffffff), cGravel = new THREE.Color(0xb8a888);
  var cBasalt = new THREE.Color(0x3a3633), cAsh = new THREE.Color(0x6e6862);
  var cWetBed = new THREE.Color(0x4d5a4a);
  var cMoss = new THREE.Color(0x49683a), cLichen = new THREE.Color(0xa9b189);
  var cScree = new THREE.Color(0x9a8f7a), cSoil = new THREE.Color(0x6b5638);
  var cAlpine = new THREE.Color(0x8f9558);
  var c = new THREE.Color(), cForest = new THREE.Color(0x4d4a2c);
  var step = size / seg, row = seg + 1;
  /* Forest cover on every fourth grid point, interpolated between. */
  var coverStep = 4, coverRow = Math.ceil(seg / coverStep) + 2, cover = new Float32Array(coverRow * coverRow);
  for (i = 0; i < cover.length; i++) {
    cover[i] = terrain.forestMaskAt(-size / 2 + (i % coverRow) * step * coverStep,
      -size / 2 + Math.floor(i / coverRow) * step * coverStep);
  }
  function forestShade(gx, gz) {
    var fx = gx / coverStep, fz = gz / coverStep, x0 = Math.floor(fx), z0 = Math.floor(fz);
    var o = z0 * coverRow + x0;
    fx -= x0; fz -= z0;
    return lerp(lerp(cover[o], cover[o + 1], fx), lerp(cover[o + coverRow], cover[o + coverRow + 1], fx), fz);
  }
  for (i = 0; i < p.count; i++) {
    var gx = i % row, gz = Math.floor(i / row);
    x = -size / 2 + gx * step; z = -size / 2 + gz * step; h = heights[i];
    var hx = heights[i + (gx < seg ? 1 : -1)] - h;
    var hz = heights[i + (gz < seg ? row : -row)] - h;
    var slope = Math.hypot(hx, hz) / step;
    var moist = moisture(x, z);
    var n = 0.5 + 0.5 * vnoise(x * 0.012, z * 0.012);
    var patch = 0.5 + 0.5 * vnoise(x * 0.0035 + 61.0, z * 0.0035 + 17.0);
    var ri = riverInfo(x, z);
    var vdist = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
    if (h < -0.3) c.copy(cSea);
    else if (h < 0.35) c.copy(cSandWet);
    else if (h < 2.3) c.copy(cSand).lerp(cGrass, smooth(1.5, 2.6, h) * 0.5);
    else {
      c.copy(cGrass).lerp(cGrassDark, clamp(moist * 0.9 + 0.25, 0, 1) * 0.85);
      if (moist < -0.18) c.lerp(cDry, clamp((-moist - 0.18) * 1.5, 0, 0.75));
      c.lerp(cGrassDark, n * 0.30);
      c.lerp(cDry, patch * patch * 0.22);
      /* Meadow patches: lush and dry spots alternate over short distances. */
      var meadowPatch = vnoise(x * 0.006 + 7.3, z * 0.006 + 3.1);
      c.lerp(cDry, smooth(0.22, 0.85, meadowPatch) * 0.30 * (moist < 0 ? 1 : 0.45));
      c.lerp(cLush, smooth(0.28, 0.9, -meadowPatch) * 0.32);
      /* Lush green in the river floodplains. */
      if (ri && !ri.dry && ri.dist < ri.valley + 40 && h < ri.bed + 26) {
        c.lerp(cLush, smooth(ri.valley + 40, ri.valley * 0.35, ri.dist) * 0.65);
      }
      /* Tree line: higher ground becomes alpine and sparse. */
      if (h > H(105)) c.lerp(cDry, smooth(H(105), H(150), h) * 0.45);
      /* Mountain slopes: aspect, moisture, gullies and altitude break
         the slope into moss, lichen, scree tongues, soil and dry
         alpine grass instead of one flat tan wash. */
      if (h > H(34)) {
        var alpine = smooth(H(34), H(72), h);
        var aspect = slope > 0.02 ? -(hx * 0.55 + hz * 0.83) / (slope * step) : 0;
        var gully = 0.5 + 0.5 * vnoise(x * 0.017 + 31.0, z * 0.017 + 7.0);
        var streak = 0.5 + 0.5 * vnoise(x * 0.045 + 13.0, z * 0.008 + 3.0);
        var patch2 = 0.5 + 0.5 * vnoise(x * 0.006 + 47.0, z * 0.006 + 23.0);
        c.lerp(cAlpine, alpine * smooth(0.45, 0.85, patch2) * (1 - smooth(0.4, 0.7, slope)) * 0.55);
        c.lerp(cMoss, alpine * smooth(0.05, 0.5, moist + aspect * -0.25) *
          smooth(0.5, 0.85, gully) * (1 - smooth(0.45, 0.75, slope)) * 0.6);
        c.lerp(cSoil, alpine * smooth(0.62, 0.92, gully) * (1 - smooth(0.5, 0.8, slope)) * 0.5);
        c.lerp(cLichen, alpine * smooth(0.35, 0.65, slope) * smooth(0.55, 0.9, patch2) * 0.45);
        c.lerp(cScree, alpine * smooth(0.28, 0.5, slope) * (1 - smooth(0.62, 0.9, slope)) *
          smooth(0.5, 0.88, streak) * 0.65);
        c.lerp(cDry, alpine * smooth(0.3, 0.8, aspect) * 0.28);
      }
    }
    /* Gravel and sand banks along the banks. */
    if (ri && ri.dist < ri.valley * 0.62 && h < ri.bed + 1.6 && h > -0.3) {
      c.lerp(cGravel, 0.75);
      /* Under water: dark wet gravel gives the water depth. */
      if (!ri.dry && h < ri.bed + 0.9) c.lerp(cWetBed, 0.72);
    }
    if (slope > 0.34) {
      c.lerp(cRock, smooth(0.34, 0.72, slope) * 0.94);
      /* Darker and lighter rock on steep faces; the layers are the crags' (crags.js). */
      var strata = 0.5 + 0.5 * vnoise(x * 0.031 + 17.0, z * 0.031 + 5.0);
      c.lerp(cRockDark, strata * smooth(0.45, 0.9, slope) * 0.55);
    }
    if (h > H(120) && vdist > VOLCANO.r) c.lerp(cRock, smooth(H(120), H(160), h) * 0.75);
    if (h > H(150) && vdist > VOLCANO.r * 0.92 && slope < 0.85) {
      /* Snow lies in hollows and on gentle ground; ribs stay bare. */
      var drift = 26 * vnoise(x * 0.018 + 5.0, z * 0.018 + 29.0) + 14 * vnoise(x * 0.055, z * 0.055 + 12.0);
      c.lerp(cSnow, smooth(H(150), H(190), h + H(drift)) * (1 - smooth(0.42, 0.72, slope)) * 0.94);
    }
    /* Volcano: dark basalt, ash at the crater, no snow. */
    if (vdist < VOLCANO.r * 1.04 && h > 2.3) {
      var vf = smooth(VOLCANO.r * 1.04, VOLCANO.r * 0.62, vdist);
      c.lerp(cBasalt, vf * (0.45 + smooth(H(70), H(160), h) * 0.5));
      if (vdist < VOLCANO.crater * 1.7) {
        c.lerp(cAsh, smooth(VOLCANO.crater * 1.7, VOLCANO.crater * 0.5, vdist) * 0.55);
      }
      var ash = 0.5 + 0.5 * Math.sin(Math.atan2(z - VOLCANO.z, x - VOLCANO.x) * 23 + vdist * 0.02);
      c.lerp(cRockDark, vf * ash * 0.30);
    }
    if (h > -0.28 && h < 0.38) c.lerp(cFoam, 0.5);
    var v = 0.92 + n * 0.13;
    /* Streamed trees cast no shadows: darken the forest floor instead. */
    var shade = h > 2.2 ? forestShade(gx, gz) : 0;
    if (shade > 0) {
      if (shade > 0.01) c.lerp(cForest, shade * 0.40);
      v *= 1 - 0.14 * shade;
    }
    /* Scree instead of meadow where the cliff wall meets the ledge. */
    var scree = 0;
    if (terrain.places.cliffFoot(x, z)) {
      var rise = 0;
      for (var nb = 0; nb < 9; nb++) rise = Math.max(rise, heights[i + (nb % 3 - 1) + (Math.floor(nb / 3) - 1) * row] - h);
      scree = smooth(2, 6, rise);
      c.lerp(cRock, scree * 0.9);
    }
    colors[i * 3] = c.r * v; colors[i * 3 + 1] = c.g * v; colors[i * 3 + 2] = c.b * v;
    /* Meadow detail only where grass really grows: not on beaches, cliff faces, volcano or river gravel. */
    /* Alpine grass survives in sheltered pockets well above the tree
       line; only steep faces and the snow zone lose it. */
    var meadowAmt = smooth(1.7, 3.4, h) * (1 - smooth(H(126), H(166), h)) *
      (1 - smooth(0.42, 0.78, slope));
    if (h > H(42)) meadowAmt *= 0.35 + 0.65 * patch;
    if (vdist < VOLCANO.r * 1.05) {
      meadowAmt *= smooth(VOLCANO.r * 1.05, VOLCANO.r * 0.72, vdist);
    }
    if (ri && ri.dist < ri.valley * 0.62 && h < ri.bed + 1.6) meadowAmt *= 0.12;
    var gritAmt = h < 2.3 ? 0.9 : 0;
    gritAmt = Math.max(gritAmt, smooth(0.36, 0.7, slope) * 0.85);
    if (ri && ri.dist < ri.valley * 0.62 && h < ri.bed + 1.6 && h > -0.3) {
      gritAmt = Math.max(gritAmt, 0.9);
    }
    if (vdist < VOLCANO.r * 1.04 && h > 2.3) {
      gritAmt = Math.max(gritAmt, smooth(VOLCANO.r * 1.04, VOLCANO.r * 0.62, vdist) * 0.7);
    }
    meadowAmt *= 1 - scree;
    gritAmt = Math.max(gritAmt, scree * 0.9);
    if (h > H(150)) gritAmt *= 1 - smooth(H(150), H(178), h) * 0.85;
    groundAttrs[i * 3] = meadowAmt;
    groundAttrs[i * 3 + 1] = gritAmt * (1 - meadowAmt);
    groundAttrs[i * 3 + 2] = shade * meadowAmt;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("aGround", new THREE.BufferAttribute(groundAttrs, 3));
  /* Mud, morass, bog and gravel, known once the rivers lie (layered below). */
  groundSoft = new THREE.BufferAttribute(new Uint8Array(p.count * 4), 4, true);
  geo.setAttribute("aSoft", groundSoft);
  geo.setAttribute("normal", new THREE.BufferAttribute(terrainNormals(row, step), 3));
  var terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.98, metalness: 0, envMapIntensity: 0.10
  });
  /* The hillside around a cave mouth is outside, see CAVE_GLSL. */
  terrainMat.defines = Object.assign({ OPEN_GROUND: "" }, terrainMat.defines);
  groundMaterial = terrainMat;
  IA.GroundCover.surface(terrainMat, groundTex, pitUniform, doorUniform, treeShade, pitSizes);
  /* Cliffs get the same rock surface as the boulders. */
  IA.NatureModels.rock(terrainMat, nature.rockTextures,
    "(1.0 - smoothstep(0.80, 0.94, worldN.y)) * (1.0 - smoothstep(0.5, 0.9, vSoft.x))", H(118), { object: false });
  /* Tiles share all vertices; only those in view are drawn. */
  tiles.forEach(function (tile) {
    var g = new THREE.BufferGeometry();
    ["position", "normal", "color", "aGround", "aSoft"].forEach(function (name) { g.setAttribute(name, geo.attributes[name]); });
    g.setIndex(new THREE.BufferAttribute(indices.subarray(tile.from, tile.to), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(tile.x, (tile.low + tile.high) / 2, tile.z),
      Math.hypot(tile.half * 1.4143, (tile.high - tile.low) / 2) + 1);
    var m = new THREE.Mesh(g, terrainMat);
    m.receiveShadow = true;
    /* The dearest surface comes after everything that stands on it and hides it. */
    m.renderOrder = 2;
    scene.add(m);
    if (softwareRenderer) return;
    var levels = [{ from: 0, geo: g }];
    [2, 4].forEach(function (stride) {
      var coarse = new THREE.BufferGeometry();
      Object.keys(g.attributes).forEach(function (name) { coarse.setAttribute(name, g.attributes[name]); });
      coarse.setIndex(new THREE.BufferAttribute(new Uint32Array(IA.TerrainTiles.indices(tile.cell, row, stride)), 1));
      coarse.boundingSphere = g.boundingSphere;
      levels.push({ from: IA.TerrainTiles.reach(IA.TerrainTiles.error(tile.cell, row, stride, heights)), geo: coarse });
    });
    groundTiles.push({ cell: tile.cell, x: tile.x, z: tile.z, half: tile.half, mesh: m, levels: levels });
  });
})();
/** Distant ground gets by with fewer triangles. */
/** Take one cell out of the finest ground, for a finer mesh in its place, or put it back. */
function cutGround(key, open) {
  var gx = key % TERRAIN_SEG, gz = Math.floor(key / TERRAIN_SEG), row = TERRAIN_SEG + 1, a = gz * row + gx;
  var tile = groundTiles.find(function (t) { return gx >= t.cell.x && gx < t.cell.x + t.cell.size && gz >= t.cell.z && gz < t.cell.z + t.cell.size; });
  if (!tile) return;   // the software renderer has no fine ground
  var index = tile.levels[0].geo.index, from = ((gz - tile.cell.z) * tile.cell.size + gx - tile.cell.x) * 6;
  index.array.set(open ? [a, a, a, a, a, a] : [a, a + row, a + 1, a + 1, a + row, a + row + 1], from);
  index.addUpdateRange(from, 6);
  index.needsUpdate = true;
}
function updateGroundTiles(cx, cz) {
  groundTiles.forEach(function (t) {
    var away = Math.hypot(Math.max(0, Math.abs(cx - t.x) - t.half), Math.max(0, Math.abs(cz - t.z) - t.half));
    t.mesh.geometry = t.levels[IA.TerrainTiles.pick(t.levels, away)].geo;
  });
  if (trenchView) trenchView.show(function (tx, tz) {
    var tile = groundTiles.find(function (t) { return t.cell.x === tx * t.cell.size && t.cell.z === tz * t.cell.size; });
    return !!tile && tile.mesh.geometry === tile.levels[0].geo;
  });
}
function terrainNormals(row, step) {
  var normals = new Float32Array(row * row * 3);
  for (var i = 0; i < row * row; i++) {
    var gx = i % row, gz = Math.floor(i / row);
    var l = gx > 0 ? i - 1 : i, r = gx < row - 1 ? i + 1 : i, u = gz > 0 ? i - row : i, d = gz < row - 1 ? i + row : i;
    var nx = (terrainHeights[l] - terrainHeights[r]) / ((r - l) * step), nz = (terrainHeights[u] - terrainHeights[d]) / ((d - u) / row * step);
    var len = Math.hypot(nx, 1, nz);
    normals[i * 3] = nx / len; normals[i * 3 + 1] = 1 / len; normals[i * 3 + 2] = nz / len;
  }
  return normals;
}

await loadStep(32, "Meer, Seen und Wasserfälle …");
/* ================= Water ================= */
/** Soft white dot for smoke and glow; alpha is its opacity at a fraction of the radius. */
function glowTexture(at, alpha) {
  var cv = document.createElement("canvas"); cv.width = cv.height = 64;
  var ctx = cv.getContext("2d"), grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(at, "rgba(255,255,255," + alpha + ")");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}
var waterLook = IA.WaterMaterial.create(THREE, { heights: terrainHeights, segments: TERRAIN_SEG, size: TERRAIN_SIZE });
var water = new THREE.Mesh(new THREE.CircleGeometry(Math.max(7200, D(7200)), 64), waterLook.sea);
water.rotation.x = -Math.PI / 2; water.position.y = 0;
water.renderOrder = 2;
scene.add(water);
LAKES.forEach(function (lk) {
  var lake = new THREE.Mesh(new THREE.CircleGeometry(lk.r * 1.07, 64), waterLook.lake);
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(lk.x, lk.level, lk.z);
  lake.renderOrder = 2;
  scene.add(lake);
});

/* Planned width of the rivers. Reeds, trees and rocks along the banks are
   placed by it; the water itself comes from river-surface.js. */
(function measureRivers() {
  RIVERS.forEach(function (rv) {
    if (rv.dry) return;
    var path = rv.path;
    /* Measure bank width from the terrain and smooth it. */
    var halves = path.map(function (p, i) {
      var dir = pathDirection(path, i), tx = dir.x, tz = dir.z;
      var sum = 0;
      for (var side = -1; side <= 1; side += 2) {
        var found = 26;
        for (var d = 2; d <= 30; d += 2) {
          if (groundH(p.x - tz * side * d, p.z + tx * side * d) > p.bed + 1.05) { found = d; break; }
        }
        sum += found;
      }
      /* A river is a channel, not a sheet: cap the measured width so
         steep reaches and lake shores do not become a white ramp
         tens of metres wide lying over dry banks. */
      var half = clamp(sum / 2, 3.2, 11);
      if (p.bed < 0.4) half = Math.max(half, Math.min(13, 8 + p.prog * 6));
      return half;
    });
    for (var sm = 0; sm < 2; sm++) {
      halves = halves.map(function (h, i) {
        var a = halves[Math.max(0, i - 1)], b = halves[Math.min(halves.length - 1, i + 1)];
        return (a + h * 2 + b) / 4;
      });
    }
    /* Lake transitions: an inflow narrows and its surface settles
       onto the lake level (plunge pool), an outflow leaves at lake
       level - no rectangular sheet overlapping the lake disc. */
    function lakeAt(pt) {
      for (var li = 0; li < LAKES.length; li++) {
        if (Math.hypot(pt.x - LAKES[li].x, pt.z - LAKES[li].z) < LAKES[li].r) return LAKES[li];
      }
      return null;
    }
    var endLake = lakeAt(path[path.length - 1]);
    var startLake = lakeAt(path[0]);
    path.forEach(function (p, i) {
      p.half = halves[i] * (endLake ? 1 - smooth(0.86, 1, p.prog) * 0.42 : 1) * (startLake ? 1 - smooth(0.14, 0, p.prog) * 0.30 : 1);
    });
  });
})();

await loadStep(38, "Bäume wachsen …");
/* ================= Trees: textures and geometry =================
   Bark, leaves, pine needles and palm fronds are procedurally painted and applied to deformed geometry. All parts are unit geometries and instanced; canopies sit exactly on trunk ends. */
var treeTex = {
  bark: nature.bark.map,
  palmBark: nature.palmBark.map
};

/* Average normals at identical positions so seams have no visible edge. */
function smoothNormals(geo) {
  geo.computeVertexNormals();
  var pos = geo.attributes.position, nor = geo.attributes.normal;
  var map = {}, i, key;
  for (i = 0; i < pos.count; i++) {
    key = Math.round(pos.getX(i) * 1e4) + "," + Math.round(pos.getY(i) * 1e4) + "," + Math.round(pos.getZ(i) * 1e4);
    (map[key] = map[key] || []).push(i);
  }
  Object.keys(map).forEach(function (k) {
    var list = map[k];
    if (list.length < 2) return;
    var x = 0, y = 0, z = 0;
    list.forEach(function (j) { x += nor.getX(j); y += nor.getY(j); z += nor.getZ(j); });
    var l = Math.hypot(x, y, z) || 1;
    list.forEach(function (j) { nor.setXYZ(j, x / l, y / l, z / l); });
  });
  nor.needsUpdate = true;
  return geo;
}
/* Trunk shapes: radii at tip and base, root flare, sideways bend of the tip,
   ribs. Unit height, base at y = 0. */
var TRUNK_SHAPES = {
  trunk: { top: 0.082, base: 0.190, flare: 0.42, bend: 0.06, ridge: 0.06, roots: 0.85 },
  pineTrunk: { top: 0.090, base: 0.185, flare: 0.36, bend: 0.06, ridge: 0.03, roots: 0.55 },
  palmTrunk: { top: 0.078, base: 0.112, flare: 0.75, bend: 0.85, ridge: 0.03, palm: true },
  birchTrunk: { top: 0.050, base: 0.235, flare: 0.34, bend: 0.06, ridge: 0.025, roots: 0.45 },
  birchBranch: { top: 0.007, base: 0.052, flare: 0.35, bend: 0.20, ridge: 0.03 },
  branch: { top: 0.022, base: 0.072, flare: 0.3, bend: 0.16, ridge: 0.10 }
};
/* Sideways offset of the trunk axis. Palms lean out low and then grow
   upright; other trunks curve toward the tip. */
function trunkBend(shape, y) {
  return shape.bend * (shape.palm ? y * (1.75 - 0.75 * y) : y * y);
}
/* Trunk/branch between two heights (fractions of the whole). A felled tree's
   stump and trunk are pieces of exactly the shape that stood there.
   rings: their number, or their heights (0..1) from the bottom up. */
function trunkPiece(shape, y0, y1, radial, rings) {
  var segs = rings.length ? rings.length - 1 : rings;
  var g = new THREE.CylinderGeometry(1, 1, 1, radial, segs, true);
  g.translate(0, 0.5, 0);
  var p = g.attributes.position, uv = g.attributes.uv;
  for (var i = 0; i < p.count; i++) {
    var x = p.getX(i), at = p.getY(i), y = lerp(y0, y1, rings.length ? rings[Math.round(at * segs)] : at), z = p.getZ(i), ang = Math.atan2(z, x);
    var f = trunkRadius(shape, y) + lerp(shape.base, shape.top, y) *
      (shape.ridge * Math.sin(ang * 5 + y * 3.1) + shape.ridge * 0.6 * Math.sin(ang * 9 - y * 5.3));
    /* Roots run out from the foot in uneven ridges. */
    if (shape.roots) {
      var low = Math.pow(Math.max(0, 1 - y / 0.16), 2.4);
      f += shape.base * shape.roots * low * (Math.pow(0.5 + 0.5 * Math.sin(ang * 4 + 1.3), 2) + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(ang * 3 - 0.8), 3) - 0.25);
    }
    p.setXYZ(i, x * f + trunkBend(shape, y), y, z * f);
    uv.setY(i, y);
  }
  return smoothNormals(g);
}
/** Limb of a broad tree: it forks on its way into the crown. */
function treeLimb() {
  var shape = TRUNK_SHAPES.branch, parts = [{ geo: trunkPiece(shape, 0, 1, 7, 4) }];
  [[0.42, 0.72, 0.5, 0.44, 0.62], [0.58, -0.66, 2.7, 0.38, 0.54], [0.74, 0.60, 4.6, 0.26, 0.42]].forEach(function (fork) {
    var q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, fork[2], fork[1], "YXZ"));
    parts.push({ geo: trunkPiece(shape, 0, 1, 5, 2), matrix: new THREE.Matrix4().compose(
      new THREE.Vector3(trunkBend(shape, fork[0]), fork[0], 0), q, new THREE.Vector3(fork[4], fork[3], fork[4])) });
  });
  return IA.MeshTools.mergeParts(THREE, parts);
}
/** Limb of a birch: arched, with thin twigs leaving it towards the end. */
function birchLimb(radial, segs, twigs) {
  var shape = TRUNK_SHAPES.birchBranch, parts = [{ geo: trunkPiece(shape, 0, 1, radial, segs) }];
  (twigs ? [[0.40, 0.75, 0.6], [0.55, -0.8, 2.6], [0.68, 0.7, 4.4], [0.80, -0.6, 5.6]] : []).forEach(function (twig) {
    var geo = trunkPiece({ top: 0.004, base: 0.015, flare: 0, bend: 0.10, ridge: 0 }, 0, 1, 3, 2), uv = geo.attributes.uv;
    for (var i = 0; i < uv.count; i++) uv.setY(i, 0.6 + 0.4 * uv.getY(i));
    var q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, twig[2], twig[1], "YXZ"));
    parts.push({ geo: geo, matrix: new THREE.Matrix4().compose(new THREE.Vector3(trunkBend(shape, twig[0]), twig[0], 0), q, new THREE.Vector3(1, 0.34, 1)) });
  });
  return IA.MeshTools.mergeParts(THREE, parts);
}
function trunkRadius(shape, y) {
  return lerp(shape.base, shape.top, y) *
    (1 + shape.flare * Math.pow(Math.max(0, 1 - y * (shape.palm ? 9 : 3)), 2.2));
}
/* Apple with stem; body tinted red per instance, stem brown via vertex colour. */
function makeAppleGeo() {
  var R = 0.095, body = new THREE.SphereGeometry(R, 10, 8);
  var p = body.attributes.position, col = [];
  for (var i = 0; i < p.count; i++) {
    var x = p.getX(i), y = p.getY(i) / R, z = p.getZ(i), a = Math.atan2(z, x);
    /* Dimples at both ends, broad shoulders, five faint lobes below. */
    var out = Math.hypot(x, z) / R, wide = (1.06 + 0.10 * y) * (1 + 0.025 * Math.cos(a * 5) * (1 - y));
    var dip = Math.pow(1 - Math.min(1, out * 1.6), 2);
    p.setXYZ(i, x * wide, R * (y * 0.90 - Math.sign(y) * dip * 0.24), z * wide);
    var streak = 0.90 + 0.10 * Math.sin(a * 13 + y * 3), pale = Math.pow(dip, 0.6) * 0.8;
    col.push(streak, lerp(streak, 3.2, pale), lerp(streak, 1.2, pale));
  }
  smoothNormals(body);
  var stem = new THREE.CylinderGeometry(0.005, 0.008, 0.075, 5);
  stem.rotateZ(0.22);
  stem.translate(0.008, 0.095, 0);
  var g = IA.MeshTools.mergeParts(THREE, [{ geo: body, color: 0xffffff }, { geo: stem, color: 0x5a4028 }]);
  for (i = 0; i < col.length; i++) g.attributes.color.array[i] = col[i];
  return g.scale(0.72, 0.72, 0.72);
}
/* A few ripe berries hanging together, each one the size of a cherry. */
function makeBerryGeo() {
  var parts = [], spots = [[0, 0, 0], [0.034, -0.012, 0.010], [-0.026, -0.020, 0.022], [0.004, -0.030, -0.032], [0.012, -0.050, 0.012], [-0.018, 0.012, -0.024]];
  spots.forEach(function (at, i) {
    var ball = new THREE.SphereGeometry(0.021 - (i % 3) * 0.002, 7, 5);
    parts.push({ geo: ball, matrix: new THREE.Matrix4().makeTranslation(at[0], at[1], at[2]), color: [0xd8283c, 0xb3162c, 0xe04a4c][i % 3] });
  });
  return IA.MeshTools.mergeParts(THREE, parts);
}
/* Fallen branch for the wood piles: crooked, with side twigs, along X. */
function makeBranchwoodGeo() {
  var shape = { top: 0.018, base: 0.046, flare: 0.12, bend: 0.13, ridge: 0.10 };
  var parts = [{ geo: trunkPiece(shape, 0, 1, 7, 5), matrix: new THREE.Matrix4().makeScale(1, 1.25, 1) }];
  [[0.42, 0.9, 0.42], [0.63, -0.8, 0.34], [0.78, 0.7, 0.22]].forEach(function (twig, i) {
    var q = new THREE.Quaternion().setFromEuler(new THREE.Euler(i % 2 ? 0.5 : -0.3, 0, -twig[1]));
    parts.push({ geo: trunkPiece(shape, 0, 1, 5, 2), matrix: new THREE.Matrix4().compose(
      new THREE.Vector3(trunkBend(shape, twig[0]), twig[0] * 1.25, 0), q, new THREE.Vector3(0.45, twig[2], 0.45)) });
  });
  /* Broken end, light wood. */
  var end = new THREE.CircleGeometry(0.048, 7);
  end.rotateX(Math.PI / 2);
  parts.push({ geo: end, color: 0xffe2b4 });
  var g = IA.MeshTools.mergeParts(THREE, parts);
  g.translate(0, -0.6, 0);
  g.rotateZ(Math.PI / 2);
  g.rotateX(Math.PI / 2);   // side twigs spread out flat
  return g;
}
var treeGeo = {
  // Trunks are about 20% slimmer than the previous build, with a much
  // smaller root flare so the base no longer looks bulky. Every tree
  // kind (streamed, detailed, palm, apple, planted, giant, falling)
  // shares these geometries, so all of them slim down together while
  // heights, crown size and crown anchoring stay unchanged.
  trunk: trunkPiece(TRUNK_SHAPES.trunk, 0, 1, 18, [0, 0.03, 0.07, 0.13, 0.24, 0.45, 0.70, 1]),
  pineTrunk: trunkPiece(TRUNK_SHAPES.pineTrunk, 0, 1, 16, [0, 0.03, 0.07, 0.13, 0.24, 0.45, 0.70, 1]),
  palmTrunk: trunkPiece(TRUNK_SHAPES.palmTrunk, 0, 1, 10, 12),
  branch: treeLimb(),
  birchTrunk: trunkPiece(TRUNK_SHAPES.birchTrunk, 0, 1, 12, [0, 0.03, 0.07, 0.13, 0.28, 0.45, 0.64, 0.82, 1]),
  birchTrunkFar: trunkPiece(TRUNK_SHAPES.birchTrunk, 0, 1, 5, 2),
  birchBranch: birchLimb(6, 5, true),
  birchBranchFar: birchLimb(3, 2, false),
  canopyBirch: nature.geo.canopyBirch,
  canopyBirchMid: nature.geo.canopyBirchMid,
  canopyBirchFar: nature.geo.canopyBirchFar,
  canopyWillow: nature.geo.canopyWillow,
  canopyWillowMid: nature.geo.canopyWillowMid,
  canopyWillowFar: nature.geo.canopyWillowFar,
  canopy: nature.geo.canopy,
  canopyBig: nature.geo.canopyBig,
  pine: nature.geo.pine,
  // Far twins with the same bend, flare and outline, fewer triangles.
  trunkFar: trunkPiece(Object.assign({}, TRUNK_SHAPES.trunk, { flare: 0.10, roots: 0 }), 0, 1, 5, 1),
  palmTrunkFar: trunkPiece(TRUNK_SHAPES.palmTrunk, 0, 1, 6, 5),
  branchFar: trunkPiece(TRUNK_SHAPES.branch, 0, 1, 4, 1),
  canopyMid: nature.geo.canopyMid,
  pineMid: nature.geo.pineMid,
  shrub: nature.geo.shrub,
  canopyFar: nature.geo.canopyFar,
  pineFar: nature.geo.pineFar,
  frondFar: nature.geo.frondFar,
  frond: nature.geo.frond,
  palmHeart: nature.geo.palmHeart,
  apple: makeAppleGeo(),
  coconut: nature.geo.coconut,
  berry: makeBerryGeo(),
  log: makeBranchwoodGeo()
};
Object.assign(treeGeo, IA.FruitTrees.geometries(THREE));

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

/* ================= Instanced rendering =================
   Tens of thousands of detailed trees/objects are grouped into chunks;
   only chunks near the camera are rendered. The much denser background
   forest is streamed separately by ForestStreamer below. */
var CHUNK = 288, CRAG_NEAR = 80;
/* Distances from the camera where trees blend from one level of detail to
   the next: full -> simpler (near), simpler -> flat stand-in (far). Every
   tree blends on its own in the shader, so nothing switches visibly. */
var TREE_LOD_RANGES = {
  high: { near: [35, 52], far: [88, 125] }, medium: { near: [28, 44], far: [68, 94] },
  low: { near: [20, 32], far: [48, 66] }, software: { near: [18, 26], far: [30, 38] }
};
var TREE_LOD = { near: { value: new THREE.Vector2() }, far: { value: new THREE.Vector2() } };
function setTreeLod(quality) {
  var range = TREE_LOD_RANGES[softwareRenderer ? "software" : quality];
  TREE_LOD.near.value.fromArray(range.near);
  TREE_LOD.far.value.fromArray(range.far);
}
setTreeLod(atmosphere.quality);
/** Is a level of detail needed anywhere between two distances? */
function lodNeeded(role, minDist, maxDist) {
  var near = TREE_LOD.near.value, far = TREE_LOD.far.value;
  if (role === "near") return minDist < near.y;
  if (role === "mid") return maxDist > near.x && minDist < far.y;
  return maxDist > (role === "far" ? far.x : near.x);
}
/* Photographed leaves and blossoms of the undergrowth and the reeds. */
var leafSheet = photoScans && (function () {
  var texture = new THREE.CanvasTexture(photoScans.leaves.sheet);
  texture.colorSpace = THREE.SRGBColorSpace; texture.flipY = false; texture.anisotropy = 4;
  return texture;
})();
/** Material of plants whose geometry lies on that sheet. */
function sheetMaterial() {
  var material = new THREE.MeshLambertMaterial({ map: leafSheet, alphaTest: 0.42, alphaToCoverage: true, vertexColors: true, side: THREE.DoubleSide });
  return IA.NatureModels.foliage(material);
}
var PARTS = {};
(function defineParts() {
  var reedMat = leafSheet ? sheetMaterial() : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), leafUv = leafSheet && IA.PhotoScans.leafUv;
  var foamGeo = new THREE.CircleGeometry(1, 10);
  foamGeo.rotateX(-Math.PI / 2);
  var barkMat = new THREE.MeshLambertMaterial({ map: treeTex.bark, bumpMap: nature.bark.bump, bumpScale: 3 });
  var barkFarMat = new THREE.MeshLambertMaterial({ map: treeTex.bark });
  var pineMat = new THREE.MeshLambertMaterial({ map: nature.pineBark.map, bumpMap: nature.pineBark.bump, bumpScale: 4 }), pineFarMat = new THREE.MeshLambertMaterial({ map: nature.pineBark.map });
  var birchMat = new THREE.MeshLambertMaterial({ map: nature.birchBark.map, bumpMap: nature.birchBark.bump, bumpScale: 1.2 });
  var birchLimbMat = new THREE.MeshLambertMaterial({ map: nature.birchLimb }), birchLimbFarMat = new THREE.MeshLambertMaterial({ map: nature.birchLimb });
  var birchFarMat = new THREE.MeshLambertMaterial({ map: nature.birchBark.map });
  IA.NatureModels.peeling(THREE, birchMat, photoScans);
  [barkMat, barkFarMat, pineMat, pineFarMat].forEach(function (m) { IA.NatureModels.barkScale(m, 2.0, 0.75); IA.NatureModels.weathered(m); });
  function palmMaterial(bump) {
    return new THREE.MeshLambertMaterial(bump ? { map: treeTex.palmBark, bumpMap: nature.palmBark.bump, bumpScale: 3 } : { map: treeTex.palmBark });
  }
  var crownMidMat = nature.leafMaterial();
  var crownFarMat = nature.farMaterial("canopyFar");
  var rockMat = nature.rockMaterial(0xffffff, H(118));
  /* lods: simpler twins of tree parts that every tree blends into with
     distance (see TREE_LOD). far: twin for whole distant chunks. */
  PARTS = {
    trunk:    { geo: treeGeo.trunk, material: barkMat, cast: true, lods: [{ role: "rest", geo: treeGeo.trunkFar, material: barkFarMat }] },
    pineTrunk:{ geo: treeGeo.pineTrunk, material: pineMat, cast: true, lods: [{ role: "rest", geo: treeGeo.trunkFar, material: pineFarMat }] },
    palmTrunk:{ geo: treeGeo.palmTrunk, material: palmMaterial(true), cast: true, lods: [{ role: "rest", geo: treeGeo.palmTrunkFar, material: palmMaterial() }] },
    birchTrunk:{ geo: treeGeo.birchTrunk, material: birchMat, cast: true, lods: [{ role: "rest", geo: treeGeo.birchTrunkFar, material: birchFarMat }] },
    birchBranch:{ geo: treeGeo.birchBranch, material: birchLimbMat, cast: true, lods: [{ role: "rest", geo: treeGeo.birchBranchFar, material: birchLimbFarMat }] },
    canopyBirch:{ geo: treeGeo.canopyBirch, material: nature.birchLeafMaterial(), cast: true, lods: [
      { role: "mid", geo: treeGeo.canopyBirchMid, material: nature.birchLeafMaterial() }, { role: "far", geo: treeGeo.canopyBirchFar, material: nature.farMaterial("canopyBirchFar") }] },
    canopyWillow:{ geo: treeGeo.canopyWillow, material: nature.willowLeafMaterial(), cast: true, lods: [
      { role: "mid", geo: treeGeo.canopyWillowMid, material: nature.willowLeafMaterial() }, { role: "far", geo: treeGeo.canopyWillowFar, material: nature.farMaterial("canopyWillowFar") }] },
    branch:   { geo: treeGeo.branch, material: barkMat, cast: true, lods: [{ role: "rest", geo: treeGeo.branchFar, material: barkFarMat }] },
    frond:    { geo: treeGeo.frond, material: nature.frondMaterial(), cast: true, lods: [{ role: "rest", geo: treeGeo.frondFar, material: nature.frondMaterial(true) }] },
    palmHeart:{ geo: treeGeo.palmHeart, material: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), cast: true },
    canopy:   { geo: treeGeo.canopy, material: nature.leafMaterial(), cast: true, lods: [
      { role: "mid", geo: treeGeo.canopyMid, material: crownMidMat }, { role: "far", geo: treeGeo.canopyFar, material: crownFarMat }] },
    canopyBig:{ geo: treeGeo.canopyBig, material: nature.leafMaterial(), cast: true, lods: [{ role: "rest", geo: treeGeo.canopy, material: nature.leafMaterial() }] },
    pine:     { geo: treeGeo.pine, material: nature.leafMaterial(), cast: true, lods: [
      { role: "mid", geo: treeGeo.pineMid, material: nature.leafMaterial() }, { role: "far", geo: treeGeo.pineFar, material: nature.farMaterial("pineFar") }] },
    shrub:    { geo: treeGeo.shrub, material: nature.leafMaterial(), lods: [
      { role: "mid", geo: treeGeo.canopyMid, material: crownMidMat }, { role: "far", geo: treeGeo.canopyFar, material: crownFarMat }] },
    rock:     { geo: nature.geo.rock, material: rockMat, cast: true, receive: true, far: { geo: nature.geo.rockFar, material: rockMat } },
    coconut:  { geo: treeGeo.coconut, material: new THREE.MeshLambertMaterial({ vertexColors: true }), cast: true },
    berry:    { geo: treeGeo.berry, material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0 }) },
    log:      { geo: treeGeo.log, material: new THREE.MeshLambertMaterial({ map: treeTex.bark, vertexColors: true, color: 0xc7a87f }), cast: true, receive: true },
    reed:     { geo: IA.GroundCover.reedGeometry(THREE, false, leafUv), material: reedMat, receive: true, far: { geo: IA.GroundCover.reedGeometry(THREE, true, leafUv), material: reedMat } },
    foam:     { geo: foamGeo, material: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72, depthWrite: false }) }
  };
  var fruitMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 });
  /* The same surface as the slopes, so the crags belong to the mountain. */
  function cragMaterial(side) {
    return IA.NatureModels.rock(new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0, envMapIntensity: 0.10, side: side }), nature.rockTextures, "1.0", H(118), { object: false });
  }
  /* The skin for the distance is open behind; where a crag tops a ridge one looks at it from there. */
  var cragMat = cragMaterial(THREE.FrontSide), cragFarMat = cragMaterial(THREE.DoubleSide);
  IA.Crags.build().forEach(function (shape) {
    PARTS["crag:" + shape.kind.id] = { geo: IA.Crags.geometry(THREE, shape, false, IA.NatureModels.creaseNormals), close: IA.Crags.geometry(THREE, shape, true, IA.NatureModels.creaseNormals), material: cragFarMat, closeMaterial: cragMat, cast: true, receive: true };
  });
  IA.FruitTrees.NAMES.forEach(function (kind) { PARTS[kind] = { geo: treeGeo[kind], material: fruitMat }; });
})();
var _up = new THREE.Vector3(0, 1, 0);
function qEuler(x, y, z) { return new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)); }
function qDir(dx, dy, dz) {
  return new THREE.Quaternion().setFromUnitVectors(_up, new THREE.Vector3(dx, dy, dz).normalize());
}

/**
 * Batches static instanced parts into spatial chunks and culls chunks by
 * distance. Entries stay addressable so individual trees/nodes can be
 * hidden, shaken or regrown without rebuilding a chunk.
 */
/**
 * A geometry with attributes of its own beside those of another one, whose
 * vertices exist only once in memory.
 */
function sharedGeometry(base) {
  var geo = new THREE.BufferGeometry(), shared = Object.keys(base.attributes);
  shared.forEach(function (name) { geo.setAttribute(name, base.attributes[name]); });
  geo.setIndex(base.index);
  base.groups.forEach(function (g) { geo.addGroup(g.start, g.count, g.materialIndex); });
  geo.boundingBox = base.boundingBox; geo.boundingSphere = base.boundingSphere;
  /* Disposing frees the buffers of all attributes: let go of the borrowed ones first. */
  geo.dispose = function () {
    shared.forEach(function (name) { geo.deleteAttribute(name); });
    geo.setIndex(null);
    THREE.BufferGeometry.prototype.dispose.call(geo);
  };
  return geo;
}
class InstanceBatcher {
  constructor(sceneRef, parts, software) {
    this.scene = sceneRef;
    this.parts = parts;
    this.software = software;
    this.buckets = {};
    this.chunkMap = {};
    this.chunkList = [];
    this.lastKey = "";
    this.lastBucket = null;
    this.dummy = new THREE.Object3D();
    this.tmpColor = new THREE.Color();
  }
  add(part, x, y, z, quat, sx, sy, sz, color, ref) {
    var cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    var key = cx + "," + cz + "|" + part;
    var bucket;
    if (key === this.lastKey) bucket = this.lastBucket;
    else {
      bucket = this.buckets[key];
      if (!bucket) bucket = this.buckets[key] = { part: part, cx: cx, cz: cz, entries: [] };
      this.lastKey = key; this.lastBucket = bucket;
    }
    var entry = { part: part, x: x, y: y, z: z, q: quat, sx: sx, sy: sy, sz: sz, color: color, mesh: null, index: -1 };
    bucket.entries.push(entry);
    if (ref) ref.entry = entry;
    return entry;
  }
  write(entry, factor) {
    entry.factor = factor;
    this.dummy.position.set(entry.x + (entry.ox || 0), entry.y, entry.z + (entry.oz || 0));
    this.dummy.quaternion.copy(entry.q);
    var f = entry.gone ? 0.0001 : factor == null ? 1 : Math.max(factor, 0.0001);
    this.dummy.scale.set(entry.sx * f, entry.sy * f * (entry.stubble || 1), entry.sz * f);
    this.dummy.updateMatrix();
    entry.mesh.setMatrixAt(entry.index, this.dummy.matrix);
    entry.mesh.instanceMatrix.needsUpdate = true;
    entry.mesh.userData.changed = true;
  }
  /**
   * Draws only those instances of a source mesh that are close enough for a
   * level of detail. A chunk is far wider than the reach of the detailed
   * levels, and folded-up instances would still cost all their vertices.
   */
  addView(chunk, source, geo, material, cast) {
    var n = source.count, view = new THREE.InstancedMesh(sharedGeometry(geo), material, n);
    view.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (source.instanceColor) view.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    if (source.userData.fadeAttr) view.geometry.setAttribute("aFade", new THREE.InstancedBufferAttribute(new Float32Array(n).fill(1), 1));
    view.boundingSphere = source.boundingSphere;
    view.castShadow = cast; view.receiveShadow = source.receiveShadow;
    view.matrixAutoUpdate = view.visible = false;
    view.count = 0;
    view.userData.shadowShare = source.userData.shadowShare;
    view.userData.source = source; view.userData.picked = [];
    this.scene.add(view);
    chunk.views.push(view);
    return view;
  }
  /** Chooses again what a view draws; picked instances are copied to the front. */
  pickView(view, cx, cz) {
    var from = view.userData.source.instanceMatrix.array, role = view.userData.role, reach = view.userData.reach, margin = 14, picked = view.userData.picked, count = 0, same = !view.userData.stale;
    for (var i = 0, n = view.userData.source.count; i < n; i++) {
      var d = Math.hypot(from[i * 16 + 12] - cx, from[i * 16 + 14] - cz);
      if (!(role ? lodNeeded(role, d - margin, d + margin) : reach > 0 ? d < reach : d >= -reach)) continue;
      if (picked[count] !== i) { picked[count] = i; same = false; }
      count++;
    }
    if (picked.length !== count) { picked.length = count; same = false; }
    /* Standing still or walking a few steps mostly changes nothing. */
    if (same) view.visible = count > 0; else this.copyView(view);
  }
  copyView(view) {
    var source = view.userData.source, picked = view.userData.picked;
    view.userData.stale = false;
    view.count = picked.length;
    view.visible = picked.length > 0;
    [[source.instanceMatrix, view.instanceMatrix, 16], [source.instanceColor, view.instanceColor, 3], [source.userData.fadeAttr, view.geometry.attributes.aFade, 1]].forEach(function (pair) {
      if (!pair[0] || !picked.length) return;
      var from = pair[0].array, to = pair[1].array, size = pair[2];
      for (var i = 0; i < picked.length; i++) for (var k = 0, a = picked[i] * size, b = i * size; k < size; k++) to[b + k] = from[a + k];
      pair[1].clearUpdateRanges();
      pair[1].addUpdateRange(0, picked.length * size);
      pair[1].needsUpdate = true;
    });
  }
  /** Call every frame: carry changes of single instances over to what is drawn. */
  flush() {
    for (var i = 0; i < this.chunkList.length; i++) {
      var views = this.chunkList[i].views;
      for (var j = 0; j < views.length; j++) {
        if (!views[j].userData.source.userData.changed) continue;
        if (views[j].visible) this.copyView(views[j]); else views[j].userData.stale = true;
      }
      for (j = 0; j < views.length; j++) views[j].userData.source.userData.changed = false;
    }
  }
  /** All entries of some parts before finalize(). */
  pending(parts) {
    var self = this, list = [];
    Object.keys(this.buckets).forEach(function (key) { if (parts[self.buckets[key].part]) list.push.apply(list, self.buckets[key].entries); });
    return list;
  }
  /** Take entries out before finalize(), e.g. of thinned-out trees. */
  drop(entries) {
    entries.forEach(function (entry) { entry.dropped = true; });
  }
  finalize() {
    var self = this;
    Object.keys(this.buckets).forEach(function (key) {
      var bucket = self.buckets[key];
      bucket.entries = bucket.entries.filter(function (entry) { return !entry.dropped; });
      if (!bucket.entries.length) delete self.buckets[key];
    });
    // View distances grew with the doubled tree size. Every part of a
    // tree (trunk, branches, crown/fronds, fruit) shares one distance,
    // so a tree can never lose its crown while its trunk stays visible.
    var viewDistances = {
      shrub: 520, reed: 480, foam: 580, berry: 260, log: 320, rock: 840,
      trunk: 980, pineTrunk: 980, palmTrunk: 980, birchTrunk: 980, birchBranch: 980, canopyBirch: 980, canopyWillow: 980, branch: 980, canopy: 980, pine: 980,
      canopyBig: 980, frond: 980, palmHeart: 980, coconut: 130
    };
    // One bounding sphere per chunk, shared by every part mesh in it:
    // frustum culling then makes a single coherent decision for the
    // whole chunk instead of culling trunk, branches and canopy
    // independently (which left bare trunks without crowns on screen).
    var chunkSpheres = {};
    Object.keys(this.buckets).forEach(function (key) {
      var bucket = self.buckets[key];
      var ckey = bucket.cx + "," + bucket.cz;
      var range = chunkSpheres[ckey];
      if (!range) range = chunkSpheres[ckey] = { minY: 1e9, maxY: -1e9 };
      bucket.entries.forEach(function (entry) {
        range.minY = Math.min(range.minY, entry.y);
        range.maxY = Math.max(range.maxY, entry.y + Math.abs(entry.sy));
      });
    });
    Object.keys(chunkSpheres).forEach(function (ckey) {
      var parts = ckey.split(",");
      var range = chunkSpheres[ckey];
      var halfY = Math.max((range.maxY - range.minY) / 2, 1);
      range.sphere = new THREE.Sphere(
        new THREE.Vector3((Number(parts[0]) + 0.5) * CHUNK,
          (range.minY + range.maxY) / 2,
          (Number(parts[1]) + 0.5) * CHUNK),
        Math.hypot(CHUNK / 2, CHUNK / 2, halfY) + 48);
    });
    Object.keys(this.buckets).forEach(function (key, share) {
      var bucket = self.buckets[key];
      var def = self.parts[bucket.part];
      var mesh = new THREE.InstancedMesh(def.geo, def.material, bucket.entries.length);
      if (FADE_PARTS[bucket.part]) ensureFadeAttribute(mesh, bucket.entries.length, bucket.part);
      if (def.far) {
        mesh.userData.lods = [{ geo: mesh.geometry, material: mesh.material }, def.far];
      }
      mesh.castShadow = !!def.cast;
      mesh.receiveShadow = !!def.receive;
      mesh.userData.shadowShare = share;
      mesh.boundingSphere =
        chunkSpheres[bucket.cx + "," + bucket.cz].sphere.clone();
      mesh.userData.viewDist = (viewDistances[bucket.part] || 980) *
        (self.software ? 0.07 : (phone ? 0.72 : 1));
      /* Distances count from the chunk centre: what can be picked up must
         show even to a player standing in the chunk's far corner. */
      if (PICKUP_PARTS[bucket.part]) {
        mesh.userData.viewDist = Math.max(mesh.userData.viewDist, CHUNK * 0.71 + 45);
      }
      mesh.matrixAutoUpdate = false;
      bucket.entries.forEach(function (entry, idx) {
        entry.mesh = mesh; entry.index = idx;
        self.dummy.position.set(entry.x, entry.y, entry.z);
        self.dummy.quaternion.copy(entry.q);
        self.dummy.scale.set(entry.sx, entry.sy, entry.sz);
        self.dummy.updateMatrix();
        mesh.setMatrixAt(idx, self.dummy.matrix);
        if (entry.color != null) mesh.setColorAt(idx, setTint(self.tmpColor, entry.color));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.updateMatrix();
      var ckey = bucket.cx + "," + bucket.cz;
      var chunk = self.chunkMap[ckey];
      if (!chunk) {
        chunk = self.chunkMap[ckey] = {
          cx: (bucket.cx + 0.5) * CHUNK, cz: (bucket.cz + 0.5) * CHUNK, meshes: [], views: []
        };
        self.chunkList.push(chunk);
      }
      var reach = SMALL_PARTS[bucket.part];
      if (def.close) {
        /* Detailed next to the viewer, plain beyond (negative reach); a far chunk is drawn as a whole. */
        self.addView(chunk, mesh, def.close, def.closeMaterial, true).userData.reach = CRAG_NEAR;
        self.addView(chunk, mesh, def.geo, def.material, false).userData.reach = -CRAG_NEAR;   // out of reach of the sun's shadow map
        mesh.castShadow = false;
        mesh.userData.farOnly = true;
        self.scene.add(mesh);
        chunk.meshes.push(mesh);
      } else if (def.lods || reach) {
        var view = self.addView(chunk, mesh, def.geo, def.material, mesh.castShadow);
        if (def.lods) view.userData.role = "near"; else view.userData.reach = reach;
      } else {
        self.scene.add(mesh);
        chunk.meshes.push(mesh);
      }
      /* Simpler twins share the matrices, colours and fading. */
      (def.lods || []).forEach(function (lod) {
        if (lod.role === "mid") {
          self.addView(chunk, mesh, lod.geo, lod.material, mesh.castShadow).userData.role = "mid";
          return;
        }
        var twin = new THREE.InstancedMesh(sharedGeometry(lod.geo), lod.material, 1);
        twin.geometry.setAttribute("aFade", mesh.userData.fadeAttr);
        twin.instanceMatrix = mesh.instanceMatrix;
        twin.instanceColor = mesh.instanceColor;
        twin.count = bucket.entries.length;
        twin.boundingSphere = mesh.boundingSphere;
        twin.userData.viewDist = mesh.userData.viewDist;
        twin.userData.role = lod.role;
        twin.userData.shadowShare = share;
        twin.castShadow = mesh.castShadow && lod.role !== "far";
        twin.matrixAutoUpdate = false;
        self.scene.add(twin);
        chunk.meshes.push(twin);
      });
    });
    this.buckets = {};
  }
  updateVisibility(cx, cz) {
    var farDist = phone ? 270 : 330;   // from the chunk centre
    for (var i = 0; i < this.chunkList.length; i++) {
      var chunk = this.chunkList[i];
      var dx = chunk.cx - cx, dz = chunk.cz - cz;
      var d2 = dx * dx + dz * dz, near = d2 < Math.pow(CHUNK * 0.71 + 150, 2);
      for (var v = 0; v < chunk.views.length; v++) {
        if (near) this.pickView(chunk.views[v], cx, cz); else chunk.views[v].visible = false;
      }
      for (var j = 0; j < chunk.meshes.length; j++) {
        var vd = chunk.meshes[j].userData.viewDist || 980;
        chunk.meshes[j].visible = d2 < vd * vd && !(near && chunk.meshes[j].userData.farOnly);
        var role = chunk.meshes[j].userData.role, reach = CHUNK * 0.71 + 14;
        if (role && !lodNeeded(role, Math.sqrt(d2) - reach, Math.sqrt(d2) + reach)) chunk.meshes[j].visible = false;
        var lods = chunk.meshes[j].userData.lods;
        if (lods) {
          var lod = lods[d2 > farDist * farDist ? 1 : 0];
          chunk.meshes[j].geometry = lod.geo;
          chunk.meshes[j].material = lod.material;
        }
      }
    }
    if (typeof forestStreamer !== "undefined" && forestStreamer) {
      forestStreamer.update(cx, cz, false);
    }
  }
}
/** Instance colours are hex values or, where they go beyond white, linear [r, g, b]. */
function setTint(color, value) { return Array.isArray(value) ? color.fromArray(value) : color.setHex(value); }
/** A hex tint times one of a form's colour factors. */
function tinted(hex, factors, roll) {
  if (!factors) return hex;
  var f = factors[Math.min(factors.length - 1, Math.floor(roll * factors.length))], c = new THREE.Color(hex);
  return [c.r * f[0], c.g * f[1], c.b * f[2]];
}
/** Kind of tree that grows at a place; roll 0..1 chooses among those that like it there. */
function treeFormAt(x, z, y, pine, roll) {
  var moist = moisture(x, z);
  /* Fresh water makes its banks moist whatever the noise says:
     birches gather there and on moist forest edges, in groves. */
  var ri = riverInfo(x, z), freshDist = ri && !ri.dry ? ri.dist : 9999;
  for (var i = 0; i < LAKES.length; i++) {
    freshDist = Math.min(freshDist,
      Math.max(0, Math.hypot(LAKES[i].x - x, LAKES[i].z - z) - LAKES[i].r * 0.9));
  }
  var fresh = 1 - smooth(18, 170, freshDist);
  return IA.TreeSpecies[pine ? "pine" : "leafy"](roll, {
    dry: moist < -0.3 && fresh < 0.25 ? 1 : 0,
    wet: Math.max(smooth(-0.1, 0.5, moist), fresh * 0.92),
    bloom: smooth(0.62, 0.80, 0.5 + 0.5 * vnoise(x * 0.0062 + 41.3, z * 0.0062 - 17.9)),
    grove: smooth(0.58, 0.82, 0.5 + 0.5 * vnoise(x * 0.0048 - 23.1, z * 0.0048 + 31.7)),
    high: smooth(H(60), H(120), y),
    upland: smooth(H(16), H(44), y),
    steep: smooth(0.45, 0.85, groundSlope(x, z)),
    warm: smooth(D(-100), D(320), z),
    fresh: fresh,
    /* From the edge of the water: a river is some 6 m wide to either side. */
    bank: 1 - smooth(6, 40, ri && !ri.dry ? Math.min(freshDist, Math.max(0, ri.dist - 6 * ri.width)) : freshDist)
  });
}
/** Is this tree (detailed or streamed) a birch? */
function isBirch(tree) {
  return !!tree &&
    (tree.form ? tree.form.id === "birch" : tree.formId === "birch");
}
/* Ripe and green coconuts in the crown of a palm. */
var RIPE_NUT = 0x9a7348, GREEN_NUT = 0x86a044;
/* Fruit is too small to be seen beyond this many metres. */
var SMALL_PARTS = { coconut: 110, berry: 80, palmHeart: 180 };
IA.FruitTrees.NAMES.forEach(function (kind) { SMALL_PARTS[kind] = 90; });
var PICKUP_PARTS = { coconut: 1, berry: 1, shrub: 1, log: 1, rock: 1 };
var instanceBatcher = new InstanceBatcher(scene, PARTS, softwareRenderer);
var _dummy = new THREE.Object3D();
var _tmpColor = new THREE.Color();
/* Every visible stone of some size is hammer work, not only the big
   registered boulders: the medium rocks and scree of the stone
   fields, river banks and coasts are instanced "rock" parts, so they
   are registered here as they are placed. A registered rock shrinks
   per hammer hit, yields stone (and rarely more) and finally goes;
   its remaining hits persist in the save by registration id, exactly
   like the boulders. */
var hammerRocks = [], hammerRockGrid = {};
function registerHammerRock(entry) {
  var size = Math.max(entry.sx, entry.sz);
  if (size < 0.4) return;
  var maxHits = clamp(Math.round(size * size * 2.2), 2, 14);
  var rock = { id: hammerRocks.length, x: entry.x, z: entry.z, s: size,
    entry: entry, y0: entry.y, maxHits: maxHits, hitsLeft: maxHits,
    shake: 0, colliderR: entry.collider ? entry.collider.r : 0 };
  entry.hammerRock = rock;
  hammerRocks.push(rock);
  var key = Math.floor(entry.x / 8) + "," + Math.floor(entry.z / 8);
  (hammerRockGrid[key] = hammerRockGrid[key] || []).push(rock);
}
/** Shrink a registered rock to its remaining hits, or take it away. */
function updateHammerRock(rock) {
  var entry = rock.entry, scale = IA.BoulderRules.scaleFor(rock.hitsLeft, rock.maxHits);
  entry.gone = rock.hitsLeft <= 0;
  entry.y = rock.y0 - (1 - scale) * rock.s * 0.3;
  if (entry.mesh && !entry.dropped) writeEntry(entry, scale);
  if (entry.collider) {
    entry.collider.dead = rock.hitsLeft <= 0;
    entry.collider.r = rock.colliderR * scale;
  }
}
function addInstance(part, x, y, z, quat, sx, sy, sz, color, ref) {
  var entry = instanceBatcher.add(part, x, y, z, quat, sx, sy, sz, color, ref);
  if (part === "rock") { entry.collider = addRockCollider(entry); registerHammerRock(entry); }
  else if (part === "shrub") addBushCollider(entry);
  return entry;
}
function writeEntry(entry, factor) { instanceBatcher.write(entry, factor); }
function finalizeInstances() { instanceBatcher.finalize(); }
function updateChunkVisibility(cx, cz) { instanceBatcher.updateVisibility(cx, cz); updateGroundTiles(cx, cz); }

/* Everything solid on the ground; see collision.js. */
var collisionGrid = new IA.CollisionGrid(40);
function addCollider(x, z, r, built) { return collisionGrid.add(x, z, r, built); }
/* Stones too low to be in the way: one steps onto them. Kept apart, because
   planting looks at everything in collisionGrid. */
var stepStones = new IA.CollisionGrid(40);
/** Upper side of a drawn stone; matrix() is asked when someone comes near. */
function stoneTop(geo, matrix) {
  return IA.meshTop(function () {
    var at = geo.attributes.position, index = geo.index, m = matrix(), v = new THREE.Vector3(), out = [];
    for (var i = 0, n = index ? index.count : at.count; i < n; i++) {
      v.fromBufferAttribute(at, index ? index.getX(i) : i).applyMatrix4(m);
      out.push(v.x, v.y, v.z);
    }
    return out;
  });
}
/** Rocks are solid when they are too high to step over. */
function addRockCollider(entry) {
  var axes = [[1, 0, 0, entry.sx], [0, 1, 0, entry.sy * 0.9], [0, 0, 1, entry.sz]].map(function (a) {
    return new THREE.Vector3(a[0], a[1], a[2]).applyQuaternion(entry.q).multiplyScalar(a[3] * 0.95).toArray();
  });
  var top = entry.y + 0.9 * Math.hypot(axes[0][1], axes[1][1], axes[2][1]) - groundH(entry.x, entry.z);
  if (top < 0.12) return null;
  var f = IA.ellipsoidFootprint(entry.x, entry.z, axes), low = top < 0.42;
  return (low ? stepStones : collisionGrid).addCapsule(f.ax, f.az, f.bx, f.bz, f.r * 0.92, {
    rock: true, top: low ? IA.ellipsoidTop(entry.x, entry.y, entry.z, axes, null) : stoneTop(nature.geo.rock, function () {
      return new THREE.Matrix4().compose(new THREE.Vector3(entry.x, entry.y, entry.z), entry.q, new THREE.Vector3(entry.sx, entry.sy, entry.sz));
    })
  });
}
/** Bushes give way: the player can wade in, only the middle is solid. */
function addBushCollider(entry) {
  collisionGrid.addShape({ x: entry.x, z: entry.z, r: entry.sx * 0.95, soft: true, core: entry.sx > 0.55 ? 0.40 : 0, entry: entry });
}
/* Trees need room: collects what a spot in the forest has to keep clear of. */
function rockWithin(x, z, r) {
  var hit = false;
  collisionGrid.near(x, z, function (c) {
    if (c.rock && IA.CollisionGrid.distance(c, x, z) < r) hit = true;
  });
  return hit;
}

/**
 * Streamed background forest at the configured density.
 *
 * Detailed registered trees (fellable, with branches and fruit) cannot be
 * multiplied by 50 across a 4 km island as individual scene objects.
 * Instead this streamer generates trees in 144-unit chunks around the
 * camera at config.targetForestDensity (50x the previous core-forest
 * density), disposes far chunks, and keeps entries solid and fellable.
 * Generation is deterministic per chunk, so felled trees and building
 * clearings survive chunk disposal and the save game.
 *
 * Streamed trees are built from exactly the same realistic parts as the
 * detailed trees (see PARTS): the tapered, bent trunk with root flare and
 * bark texture, branches reaching from the trunk into the crown, the
 * leaf-card crowns and the needle-branch pines. There
 * is no separate background tree model. Each chunk holds one InstancedMesh
 * per part type and level of detail (TREE_LOD), and trees blend between the
 * levels one by one in the shader. Every crown is anchored on its
 * trunk end (including
 * the trunk bend), so no crown floats or sits shifted beside its trunk at
 * any distance. Only near trees cast shadows, and only at high quality;
 * that, flat distant crowns, chunk culling and instancing are what keep the dense forest fast.
 */
class ForestStreamer {
  constructor(sceneRef, terrainModel, cfg, software, parts) {
    this.scene = sceneRef;
    this.terrain = terrainModel;
    this.config = cfg;
    this.parts = parts;
    // Trees are prepared this far beyond their blending range, so moving
    // never shows a tree that lacks its next level of detail.
    this.lodMargin = 15;
    this.stale = [];
    this.camX = 0;
    this.camZ = 0;
    this.chunkSize = 144;
    this.spacing = 1 / Math.sqrt(cfg.targetForestDensity);
    this.viewRadius = software ? 35 : (phone ? 250 : 450);
    this.chunks = {};
    // id -> { at: game hours, dir: direction the trunk lies in or null }
    this.felled = new Map();
    this.candidates = new Map();   // forest spots, see candidateAt()
    this.hits = new Map();         // id -> axe hits, survives chunk rebuilds
    this.exclusions = [];          // clearings {x,z,r}: the island's own, then those of buildings
    this.natural = 0;              // how many are the island's own and outlast a new game
    this.visibleTrees = 0;
    this.generatedChunks = 0;
    this.missing = [];
    this.dummy = new THREE.Object3D();
    this.tmpColor = new THREE.Color();
    // Instance colour tints over the bark/leaf/needle textures, matching
    // the detailed trees' palette.
    this.trunkCols = [0xc7a87f, 0xb08a64, 0xbd9a72, 0xa37f5c];
    this.leafCols = [0xe8f4d2, 0xd6ecba, 0xc2e2a4, 0xf2f6d8, 0xbfe0ae];
    this.dryCols = [0xf0df9e, 0xe6d28c, 0xdcc47e];
    this.pineCols = [0xd8ecd2, 0xc4e2c0, 0xe4f0d4];
  }
  /**
   * Expand one streamed tree into realistic part instances (trunk,
   * branches, canopy or pine tiers), appended to the per-part lists.
   * Proportions come from the tree's form (tree-species.js).
   * The trunk geometry bends toward +X with its tip at local x = 0.06,
   * so the crown centre is placed on that bent trunk end, exactly as
   * addLeafy()/addPine() anchor their crowns via axisPoint().
   */
  buildEntryParts(entry, lists) {
    var H = entry.height;
    var cosY = Math.cos(entry.yaw), sinY = Math.sin(entry.yaw);
    var self = this;
    // Rotate a tree-local offset into world space around the trunk base.
    function place(lx, ly, lz) {
      return {
        x: entry.x + lx * cosY + lz * sinY,
        y: entry.y + ly,
        z: entry.z - lx * sinY + lz * cosY
      };
    }
    function push(part, pos, quat, sx, sy, sz, color) {
      lists[part].push({
        entry: entry, x: pos.x, y: pos.y, z: pos.z, quat: quat,
        sx: sx, sy: sy, sz: sz, color: color
      });
    }
    function pickCol(cols, salt) {
      var i = Math.floor(self.hash01(entry.gx, entry.gz, salt) * cols.length);
      return cols[Math.min(i, cols.length - 1)];
    }
    var form = entry.form, shade = IA.TreeSpecies.colourRoll(form, entry.x, entry.z);
    var birch = form.id === "birch";
    var trunkCol = birch ? pickCol([0xffffff, 0xf4efe4, 0xece6d8], 8)
      : tinted(pickCol(this.trunkCols, 8), form.bark, shade);
    /* Age-coherent proportions: saplings have slim stems and small
       crowns, veterans massive trunks and broad crowns - not a
       uniform scale of every part. */
    var age = entry.ageFactor || 1;
    var widthF = IA.TreeAgeRules.trunkWidthFactor(age);
    var crownF = IA.TreeAgeRules.crownFactor(age);
    var trunkH = form.trunkFrac * H, trunkW = form.trunkWidth * H * widthF;
    push(birch ? "birchTrunk" : IA.TreeSpecies.PINE.indexOf(form) >= 0 ? "pineTrunk" : "trunk", { x: entry.x, y: entry.y, z: entry.z },
      qEuler(0, entry.yaw, 0), trunkW, trunkH, trunkW, trunkCol);
    if (form.tiers) {
      // The needle tiers wrap the trunk axis, which bends with the height.
      var along = form.tiers.from / form.trunkFrac, tierRad = form.tiers.rad * H * crownF;
      push("pine", place(0.06 * along * along * trunkW, form.tiers.from * H, 0), qEuler(0, entry.yaw, 0),
        tierRad, form.tiers.height * H, tierRad, tinted(pickCol(this.pineCols, 9), form.leaf, shade));
      return;
    }
    var leafCols = entry.pine ? this.pineCols : entry.dry ? this.dryCols : this.leafCols;
    function leafCol(salt) { return tinted(pickCol(leafCols, salt), form.leaf, shade); }
    // Main crown centred exactly over the bent trunk end.
    var top = place(0.06 * trunkW, trunkH, 0);
    var mainRad = form.mainRad * H * crownF;
    var sink = form.sink || 0.58, cy = top.y + mainRad * form.squash * sink, crownPart = birch ? "canopyBirch" : form.crown || "canopy";
    if (!form.bare) push(crownPart, { x: top.x, y: cy, z: top.z },
      qEuler(form.tilt, entry.yaw + form.spin, -form.tilt * 0.7),
      mainRad, mainRad * form.squash, mainRad, leafCol(9));
    // Side crowns, each carried by a branch from inside the trunk into
    // the underside of its foliage mass.
    /* Young trees carry fewer side crowns; veterans the full set. */
    var sideCount = birch ? form.sides.length : age < 0.42 ? 1 : age < 0.78 ? 2 : form.sides.length;
    var sides = form.sides.slice(0, sideCount);
    sides.forEach(function (side, i) {
      var rad = side.rad * H * crownF;
      var blob = place(
        0.06 * trunkW + Math.cos(side.angle) * side.dist * H,
        trunkH + mainRad * form.squash * sink + side.dy * H,
        Math.sin(side.angle) * side.dist * H);
      var base = place(
        0.06 * side.baseFrac * side.baseFrac * trunkW,
        side.baseFrac * trunkH, 0);
      var dx = blob.x - base.x;
      var dy = blob.y - rad * form.squash * 0.25 - base.y;
      var dz = blob.z - base.z;
      var len = Math.hypot(dx, dy, dz);
      var thick = 0.215 * H * widthF;
      push(birch ? "birchBranch" : "branch", base, qDir(dx, dy, dz), thick, len * 1.18, thick, trunkCol);
      if (!form.bare) push(crownPart, blob,
        qEuler(form.tilt * (i % 2 ? -0.8 : 0.9), entry.yaw + form.spin + i * 1.7,
          form.tilt * 0.6),
        rad, rad * form.squash, rad, leafCol(20 + i));
    });
  }
  hash01(a, b, c) {
    var n = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) +
      Math.imul(c | 0, 974634211);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }
  excluded(x, z) {
    if (riverCourses && riverCourses.streams.length && riverCourses.inStream(x, z, 0.3)) return true;
    if (typeof oldPaths !== "undefined" && oldPaths && oldPaths.keepsFree(x, z)) return true;
    if (typeof crags !== "undefined" && crags && crags.near(x, z, 1.4)) return true;
    for (var i = 0; i < this.exclusions.length; i++) {
      var e = this.exclusions[i];
      var dx = x - e.x, dz = z - e.z;
      if (dx > e.r || dx < -e.r || dz > e.r || dz < -e.r) continue;
      if (dx * dx + dz * dz < e.r * e.r) return true;
    }
    return false;
  }
  /**
   * The tree that wants to grow in one cell of the forest grid, or null.
   * Only depends on the cell, so neighbouring chunks agree about it.
   */
  candidateAt(gx, gz) {
    var key = (gx + 32768) * 65536 + gz + 32768;
    var spot = this.candidates.get(key);
    if (spot !== undefined) return spot;
    spot = this.makeCandidate(gx, gz);
    this.candidates.set(key, spot);
    return spot;
  }
  maskAt(x, z) {
    var mx = Math.round(x / 12), mz = Math.round(z / 12);
    var key = -((mx + 32768) * 65536 + mz + 32768) - 1;
    var mask = this.candidates.get(key);
    if (mask === undefined) {
      mask = this.terrain.forestMaskAt(mx * 12, mz * 12);
      this.candidates.set(key, mask);
    }
    return mask;
  }
  makeCandidate(gx, gz) {
    var steps = Math.floor(this.chunkSize / this.spacing);
    var cx = Math.floor(gx / steps), cz = Math.floor(gz / steps);
    var x = cx * this.chunkSize + (gx - cx * steps + 0.5 + (this.hash01(gx, gz, 1) - 0.5) * 0.92) * this.spacing;
    var z = cz * this.chunkSize + (gz - cz * steps + 0.5 + (this.hash01(gx, gz, 2) - 0.5) * 0.92) * this.spacing;
    var mask = this.maskAt(x, z);
    if (this.hash01(gx, gz, 3) > mask) return null;
    var y = this.terrain.groundHeightAt(x, z);
    if (y < 2.2 || this.terrain.slopeAt(x, z) > 1.05) return null;
    var isPine = y > H(52) || (z < D(-650) && this.hash01(gx, gz, 4) < 0.55);
    /* Organic age distribution: per-tree roll mixed with grove
       noise (age clusters) and a forest-edge bias (saplings near
       clearings/edges where the forest mask is low). */
    var grove = this.terrain.noise.value(
      (x / this.config.scale) * 0.0038 + 13.7,
      (z / this.config.scale) * 0.0038 + 7.1);
    var ageRoll = this.hash01(gx, gz, 12) + grove * 0.22 - (mask < 0.45 ? 0.08 : 0);
    var age = IA.TreeAgeRules.ageFor(ageRoll, this.hash01(gx, gz, 13));
    var height = (isPine ? 14 : 11.5) * age.factor * (0.92 + this.hash01(gx, gz, 5) * 0.16);
    /* An ancient giant's trunk is metres wide: never on a trail. */
    if (age.factor > 2.3 && this.terrain.trailDistanceAt(x, z) < 14) return null;
    var room = IA.TreeSpacingRules.radiusFor(height, isPine ? "pine" : "leafy");
    return {
      gx: gx, gz: gz, x: x, y: y, z: z, pine: isPine, age: age, height: height, room: room,
      grows: treeRoomAt(x, z, room) && !rockWithin(x, z, 0.5 + height * 0.02) ? undefined : false
    };
  }
  /**
   * Does the candidate become a tree? Taller trees claim their ground first;
   * a smaller one only grows where no growing taller tree is too close.
   */
  grows(spot) {
    if (spot.grows !== undefined) return spot.grows;
    var reach = Math.ceil((spot.room + 8.5) / this.spacing) + 1;
    for (var dz = -reach; dz <= reach; dz++) {
      for (var dx = -reach; dx <= reach; dx++) {
        var other = dx || dz ? this.candidateAt(spot.gx + dx, spot.gz + dz) : null;
        if (!other || other.height <= spot.height || other.grows === false) continue;
        var min = spot.room + other.room, ox = other.x - spot.x, oz = other.z - spot.z;
        if (ox * ox + oz * oz < min * min && this.grows(other)) return (spot.grows = false);
      }
    }
    return (spot.grows = true);
  }
  generateChunk(cx, cz) {
    var key = cx + "," + cz;
    if (this.chunks[key]) return this.chunks[key];
    if (this.candidates.size > 150000) this.candidates.clear();
    var size = this.chunkSize;
    var steps = Math.floor(size / this.spacing);
    var self = this;
    var entries = [];
    var partLists = { trunk: [], pineTrunk: [], birchTrunk: [], birchBranch: [], canopyBirch: [], canopyWillow: [], branch: [], canopy: [], pine: [] };
    for (var iz = 0; iz < steps; iz++) {
      for (var ix = 0; ix < steps; ix++) {
        var gx = cx * steps + ix, gz = cz * steps + iz;
        var spot = this.candidateAt(gx, gz);
        if (!spot || !this.grows(spot) || this.excluded(spot.x, spot.z) || this.terrain.waterDepthAt(spot.x, spot.z) > 0.05) continue;
        var id = gx + ":" + gz, isPine = spot.pine, height = spot.height;
        var ageFactor = spot.age.factor, ageClass = spot.age.ageClass;
        var hp = IA.TreeAgeRules.hitsFor(ageFactor, isPine ? 8 : 6);
        var form = treeFormAt(spot.x, spot.z, spot.y, isPine, this.hash01(gx, gz, 7));
        /* Small kinds stay below their neighbours; the room they keep does not change. */
        height *= form.size || 1;
        var entry = {
          id: id, gx: gx, gz: gz, x: spot.x, z: spot.z, y: spot.y - 0.12, height: height,
          ageFactor: ageFactor, ageClass: ageClass,
          pine: isPine,
          r: Math.max(0.10, form.trunkWidth * height * IA.TreeAgeRules.trunkWidthFactor(ageFactor) * 0.25),
          hp: Math.max(1, hp - (this.hits.get(id) || 0)), maxHp: hp,
          wood: IA.TreeAgeRules.woodFor(ageFactor, isPine ? 12 : 10),
          label: IA.TreeSpecies.labelFor(form, isPine, ageClass),
          streamed: true,
          // Felled trees stay in the list: their stump and trunk lie here.
          felled: this.felled.has(id),
          yaw: this.hash01(gx, gz, 6) * Math.PI * 2,
          form: form,
          tint: 0.82 + this.hash01(gx, gz, 11) * 0.36,
          dry: this.terrain.moistureAt(spot.x, spot.z) < -0.3,
          parts: []
        };
        entries.push(entry);
        this.buildEntryParts(entry, partLists);
      }
    }
    var chunk = {
      cx: cx, cz: cz, entries: entries, meshes: [], parts: {}, genCamX: 0, genCamZ: 0
    };
    // One bounding sphere for the whole chunk, shared by every part
    // mesh (near and far LOD alike): trunk, branches and canopy are
    // frustum-culled together, never independently. Per-part spheres
    // dropped the canopy of near chunks while their trunks stayed
    // visible, leaving bare trunks without crowns.
    var minY = 1e9, maxY = -1e9;
    entries.forEach(function (entry) {
      minY = Math.min(minY, entry.y);
      maxY = Math.max(maxY, entry.y + entry.height);
    });
    if (!entries.length) { minY = 0; maxY = 1; }
    chunk.sphere = new THREE.Sphere(
      new THREE.Vector3((cx + 0.5) * size, (minY + maxY) / 2,
        (cz + 0.5) * size),
      Math.hypot(size / 2, size / 2, (maxY - minY) / 2) + 52);
    // Matrices and colours once per tree part; meshes only copy them.
    Object.keys(partLists).forEach(function (part) {
      var list = partLists[part];
      if (!list.length) return;
      var data = chunk.parts[part] = {
        entries: list.map(function (inst) { return inst.entry; }),
        matrix: new Float32Array(list.length * 16), color: new Float32Array(list.length * 3)
      };
      list.forEach(function (inst, idx) {
        self.dummy.position.set(inst.x, inst.y, inst.z);
        self.dummy.quaternion.copy(inst.quat);
        self.dummy.scale.set(inst.sx, inst.sy, inst.sz);
        self.dummy.updateMatrix();
        self.dummy.matrix.toArray(data.matrix, idx * 16);
        setTint(self.tmpColor, inst.color).multiplyScalar(inst.entry.tint).toArray(data.color, idx * 3);
      });
    });
    this.buildMeshes(chunk);
    this.chunks[key] = chunk;
    this.generatedChunks++;
    entries.forEach(function (entry) {
      if (entry.felled) felling.layFelledTree(entry, self.felled.get(entry.id).dir, false);
    });
    return chunk;
  }
  /** Distances of the nearest and farthest tree a chunk can hold. */
  chunkRange(chunk) {
    var half = this.chunkSize / 2;
    var dx = Math.abs(this.camX - (chunk.cx + 0.5) * this.chunkSize), dz = Math.abs(this.camZ - (chunk.cz + 0.5) * this.chunkSize);
    return { min: Math.hypot(Math.max(0, dx - half), Math.max(0, dz - half)), max: Math.hypot(dx + half, dz + half) };
  }
  onlyFar(chunk) {
    return this.chunkRange(chunk).min > TREE_LOD.far.value.y + this.lodMargin;
  }
  /**
   * One InstancedMesh per tree part and level of detail, holding the trees
   * that can need it at the current camera position. The shader blends
   * between the levels by distance.
   */
  buildMeshes(chunk) {
    var self = this, margin = this.lodMargin;
    chunk.genCamX = this.camX; chunk.genCamZ = this.camZ;
    chunk.onlyFar = this.onlyFar(chunk);
    chunk.entries.forEach(function (entry) {
      entry.parts = [];
      entry.camDist = Math.hypot(entry.x - self.camX, entry.z - self.camZ);
    });
    Object.keys(chunk.parts).forEach(function (part, share) {
      var data = chunk.parts[part], def = self.parts[part];
      [{ role: "near", geo: def.geo, material: def.material }].concat(def.lods).forEach(function (lod) {
        var picked = [];
        data.entries.forEach(function (entry, i) {
          if (!entry.felled && lodNeeded(lod.role, entry.camDist - margin, entry.camDist + margin)) picked.push(i);
        });
        if (!picked.length) return;
        var mesh = new THREE.InstancedMesh(lod.geo, lod.material, picked.length);
        var fade = ensureFadeAttribute(mesh, picked.length, part), colors = new Float32Array(picked.length * 3);
        picked.forEach(function (from, to) {
          var entry = data.entries[from], k;
          for (k = 0; k < 16; k++) mesh.instanceMatrix.array[to * 16 + k] = data.matrix[from * 16 + k];
          for (k = 0; k < 3; k++) colors[to * 3 + k] = data.color[from * 3 + k];
          entry.parts.push({ mesh: mesh, index: to });
          if (fadedTrees && fadedTrees.has(entry) && !(entry === climbedTree && mesh.userData.wood)) fade.array[to] = fadedTrees.get(entry);
        });
        mesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
        /* Every tree within the reach of the shadow map casts one, however simply it is drawn. */
        mesh.castShadow = !!def.cast && lod.role !== "far";
        mesh.userData.shadowShare = share + (chunk.cx & 1) + (chunk.cz & 1) * 2;
        // Shared by all parts: a chunk is culled as a whole, so no tree
        // loses its crown while its trunk stays visible.
        mesh.boundingSphere = chunk.sphere;
        mesh.matrixAutoUpdate = false;
        self.scene.add(mesh);
        chunk.meshes.push(mesh);
      });
    });
  }
  removeMeshes(chunk) {
    chunk.meshes.forEach(function (mesh) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();   // per-mesh clone carrying aFade
      mesh.dispose();
    }, this);
    chunk.meshes = [];
  }
  /** Call every frame: grow the next missing chunk or refresh one that is out of date. */
  step() {
    var next = this.missing.shift();
    if (next) { this.generateChunk(next.gx, next.gz); return; }
    var item = this.stale.shift();
    if (!item || this.chunks[item.chunk.cx + "," + item.chunk.cz] !== item.chunk) return;
    this.removeMeshes(item.chunk);
    this.buildMeshes(item.chunk);
  }
  /** The blending distances changed: refresh every chunk step by step. */
  refreshLod() {
    Object.keys(this.chunks).forEach(function (key) { this.chunks[key].genCamX = 1e9; }, this);
  }
  disposeChunk(key) {
    var chunk = this.chunks[key];
    if (!chunk) return;
    this.removeMeshes(chunk);
    chunk.entries.forEach(function (entry) { if (entry.felled) felling.removeFelledTree(entry); });
    delete this.chunks[key];
  }
  /** Queue missing and outdated chunks for step() and dispose far ones; force: do it all now. */
  update(cx, cz, force) {
    this.camX = cx;
    this.camZ = cz;
    var size = this.chunkSize;
    var radius = Math.ceil(this.viewRadius / size);
    var ccx = Math.floor(cx / size), ccz = Math.floor(cz / size);
    var missing = [];
    for (var dz = -radius; dz <= radius; dz++) {
      for (var dx = -radius; dx <= radius; dx++) {
        var gx = ccx + dx, gz = ccz + dz;
        var centerX = (gx + 0.5) * size, centerZ = (gz + 0.5) * size;
        if (Math.hypot(centerX - cx, centerZ - cz) > this.viewRadius + size * 0.72) continue;
        if (!this.chunks[gx + "," + gz]) {
          missing.push({ gx: gx, gz: gz, d: Math.hypot(centerX - cx, centerZ - cz) });
        }
      }
    }
    missing.sort(function (a, b) { return a.d - b.d; });
    this.missing = missing;
    var self = this;
    Object.keys(this.chunks).forEach(function (key) {
      var chunk = self.chunks[key];
      var centerX = (chunk.cx + 0.5) * size, centerZ = (chunk.cz + 0.5) * size;
      if (Math.hypot(centerX - cx, centerZ - cz) > self.viewRadius + size * 1.6) {
        self.disposeChunk(key);
      }
    });
    // Refresh which trees have which level of detail once the camera has
    // moved, nearest chunks first; step() works them off one per frame.
    var stale = [];
    Object.keys(this.chunks).forEach(function (key) {
      var chunk = self.chunks[key];
      if (Math.hypot(cx - chunk.genCamX, cz - chunk.genCamZ) < 5) return;
      if (chunk.genCamX < 1e8 && chunk.onlyFar && self.onlyFar(chunk)) return;
      stale.push({ chunk: chunk, d: self.chunkRange(chunk).min });
    });
    stale.sort(function (a, b) { return a.d - b.d; });
    this.stale = stale;
    while (force && (this.missing.length || this.stale.length)) this.step();
    this.visibleTrees = 0;
    Object.keys(this.chunks).forEach(function (key) {
      self.visibleTrees += self.chunks[key].entries.length;
    });
  }
  entriesNear(x, z, radius) {
    var result = [];
    var size = this.chunkSize;
    var ccx = Math.floor(x / size), ccz = Math.floor(z / size);
    for (var dz = -1; dz <= 1; dz++) {
      for (var dx = -1; dx <= 1; dx++) {
        var chunk = this.chunks[(ccx + dx) + "," + (ccz + dz)];
        if (!chunk) continue;
        chunk.entries.forEach(function (entry) {
          if (!entry.felled && Math.hypot(entry.x - x, entry.z - z) <= radius) {
            result.push(entry);
          }
        });
      }
    }
    return result;
  }
  hasTreeWithin(x, z, radius) {
    return this.entriesNear(x, z, radius).length > 0;
  }
  nearestTree(x, z, heading) {
    var best = null, bestScore = 1e9;
    this.entriesNear(x, z, 7.5).forEach(function (entry) {
      var d = Math.hypot(entry.x - x, entry.z - z);
      /* Reach grows with the trunk: an ancient giant is chopped
         from beside its wide trunk, not from its centre. Only the
         forward sector counts, nearest the centre line first. */
      if (d > Math.max(3.6, entry.r + 1.7)) return;
      var score = IA.ActionSector.score(x, z, heading, entry.x, entry.z, entry.r);
      if (score >= bestScore) return;
      bestScore = score; best = entry;
    });
    return best ? { tree: best, dist: bestScore } : null;
  }
  /** Trunk radius of a tree returned by nearestTree. */
  trunkRadius(tree) {
    var entries = this.entriesNear(tree.x, tree.z, 1);
    for (var i = 0; i < entries.length; i++) if (Math.hypot(entries[i].x - tree.x, entries[i].z - tree.z) < 0.05) return entries[i].r;
    return 0.3;
  }
  /** Push a moving point out of streamed trunks. */
  collide(nx, nz) {
    /* Wide enough for an ancient giant's trunk radius. */
    var entries = this.entriesNear(nx, nz, 6.5);
    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      var dx = nx - entry.x, dz = nz - entry.z;
      var d = Math.hypot(dx, dz), min = entry.r + 0.42;
      if (d < min && d > 0.001) {
        nx = entry.x + dx / d * min;
        nz = entry.z + dz / d * min;
      }
    }
    return { x: nx, z: nz };
  }
  /** Part instances of one tree: [{part, matrix, color}]. */
  partsOf(entry) {
    var chunk = this.chunks[Math.floor(entry.x / this.chunkSize) + "," + Math.floor(entry.z / this.chunkSize)];
    var result = [];
    Object.keys(chunk ? chunk.parts : {}).forEach(function (part) {
      var data = chunk.parts[part];
      data.entries.forEach(function (owner, i) {
        if (owner === entry) result.push({
          part: part, matrix: new THREE.Matrix4().fromArray(data.matrix, i * 16),
          color: new THREE.Color().fromArray(data.color, i * 3)
        });
      });
    });
    return result;
  }
  chop(entry, felledAt) {
    entry.hp--;
    if (entry.hp > 0) {
      this.hits.set(entry.id, entry.maxHp - entry.hp);
      return false;
    }
    this.hits.delete(entry.id);
    entry.felled = true;
    this.felled.set(entry.id, { at: felledAt, dir: null });
    // Hide every part instance of this tree (trunk, branches, crown).
    var self = this;
    (entry.parts || []).forEach(function (part) {
      self.dummy.position.set(entry.x, entry.y, entry.z);
      self.dummy.quaternion.identity();
      self.dummy.scale.setScalar(0.0001);
      self.dummy.updateMatrix();
      part.mesh.setMatrixAt(part.index, self.dummy.matrix);
      part.mesh.instanceMatrix.needsUpdate = true;
    });
    return true;
  }
  /** Regrow due trees and return their ids. */
  regrow(nowHours) {
    var regrown = [], stale = {};
    var steps = Math.floor(this.chunkSize / this.spacing);
    this.felled.forEach(function (info, id) {
      if (nowHours - info.at < 72) return;
      this.felled.delete(id);
      regrown.push(id);
      var g = id.split(":");
      stale[Math.floor(g[0] / steps) + "," + Math.floor(g[1] / steps)] = true;
    }, this);
    this.rebuild(Object.keys(stale));
    return regrown;
  }
  rebuild(keys) {
    keys.forEach(function (key) {
      var chunk = this.chunks[key];
      if (!chunk) return;
      this.disposeChunk(key);
      this.generateChunk(chunk.cx, chunk.cz);
    }, this);
  }
  rebuildLoaded() { this.rebuild(Object.keys(this.chunks)); }
  addExclusion(x, z, r) {
    this.exclusions.push({ x: x, z: z, r: r });
    this.rebuildAround(x, z, r);
  }
  rebuildAround(x, z, r) {
    var affected = [];
    var self = this;
    Object.keys(this.chunks).forEach(function (key) {
      var chunk = self.chunks[key];
      var centerX = (chunk.cx + 0.5) * self.chunkSize;
      var centerZ = (chunk.cz + 0.5) * self.chunkSize;
      if (Math.hypot(centerX - x, centerZ - z) < r + self.chunkSize) affected.push(key);
    });
    this.rebuild(affected);
  }
  serializeFelled() {
    var result = [];
    this.felled.forEach(function (info, id) {
      result.push([id, info.at, info.dir == null ? null : Math.round(info.dir * 100) / 100,
        info.windfall || 0, info.segs == null ? null : info.segs]);
    });
    return result;
  }
  restoreFelled(list) {
    this.felled.clear();
    this.hits.clear();
    if (Array.isArray(list)) {
      list.slice(0, 20000).forEach(function (item) {
        if (Array.isArray(item) && typeof item[0] === "string" && isFinite(item[1])) {
          this.felled.set(item[0], { at: item[1], dir: typeof item[2] === "number" && isFinite(item[2]) ? item[2] : null, windfall: felling.windfallKind(item[3]),
            segs: typeof item[4] === "number" && isFinite(item[4]) ? Math.max(0, Math.floor(item[4])) : null });
        }
      }, this);
    }
    this.rebuildLoaded();
  }
  reset() {
    this.felled.clear();
    this.hits.clear();
    this.exclusions.length = this.natural;
    this.rebuildLoaded();
  }
}
var forestStreamer = new ForestStreamer(scene, terrain, config, softwareRenderer, PARTS);

/* ================= Vegetation ================= */
/* Instance colours are bright tints over the textures. */
var TRUNK_COLS = [0xc7a87f, 0xb08a64, 0xbd9a72, 0xa37f5c];
var PALM_TRUNK_COLS = [0xe6d8c0, 0xd8cab2, 0xf0e4d0];
var FROND_COLS = [0xe2f2c8, 0xd0eab2, 0xc6e4a6];
var LEAF_COLS = [0xe8f4d2, 0xd6ecba, 0xc2e2a4, 0xf2f6d8, 0xbfe0ae];
var PINE_COLS = [0xd8ecd2, 0xc4e2c0, 0xe4f0d4];
var DRY_COLS = [0xf0df9e, 0xe6d28c, 0xdcc47e];
/* Desaturated mineral tints: cool slate, warm grey, brown-grey, ochre and
   pale quartz-rich stone. The rock shader adds per-stone variation on top. */
var WET_STONE_COLS = [0x4f4d47, 0x5a5850, 0x474a49, 0x565046];
var ROCK_COLS = [0x8d8a80, 0x7a776e, 0x99958a, 0x8b9296, 0x968d7d,
  0x8d7d6d, 0x9a8f7c, 0x707b82, 0xa8a294, 0x8d7a68];
var BASALT_COLS = [0x4a4540, 0x3a3633, 0x5d5850, 0x55483e, 0x46484a];
function pick(arr) { return arr[Math.floor(rng() * arr.length)]; }
function gauss() { return rng() + rng() - 1; }
/* Point on the trunk axis: transform local coordinates through the instance transform so the canopy sits exactly on the trunk end. */
var _axisV = new THREE.Vector3();
function axisPoint(x, y, z, quat, sx, sy, sz, lx, ly, lz) {
  _axisV.set(lx * sx, ly * sy, lz * sz).applyQuaternion(quat);
  return { x: x + _axisV.x, y: y + _axisV.y, z: z + _axisV.z };
}
/* Frond orientation: yaw first, then pitch. */
function qYawPitch(yaw, pitch) {
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, "YXZ"));
}
/* Detailed fellable trees live in TreeRegistry; streamed forest in ForestStreamer. */
/** Registry of detailed, fellable trees. The id is the deterministic
 * generation order, which is what the save game stores for felled trees. */
class TreeRegistry {
  constructor() {
    this.trees = [];
    this.grid = {};
  }
  get length() { return this.trees.length; }
  register(type, x, z, s, entries, collider, height) {
  /* Felling effort and wood yield follow the tree's size/age. */
  var sizeRatio = s / (config.treeScale * 1.15);
  var hp = IA.TreeAgeRules.hitsFor(sizeRatio,
    type === "palm" ? 5 : (type === "pine" ? 8 : 6));
  var baseLabel = type === "palm" ? "Palme" : (type === "pine" ? "Fichte" :
    "Baum");
  var tree = {
    id: this.trees.length, type: type, x: x, z: z, s: s,
    entries: entries, collider: collider, height: height,
    hp: hp, maxHp: hp, giant: false, felled: false, felledAt: 0,
    wood: IA.TreeAgeRules.woodFor(sizeRatio,
      type === "palm" ? 6 : (type === "pine" ? 12 : 10)),
    label: sizeRatio < 0.45 && type !== "fruit" && type !== "apple" ? "Junger " + baseLabel
      : sizeRatio > 1.45 && type !== "fruit" && type !== "apple" ? "Alter " + baseLabel
      : baseLabel
  };
  this.trees.push(tree);
  var key = Math.floor(x / 40) + "," + Math.floor(z / 40);
  if (!this.grid[key]) this.grid[key] = [];
  this.grid[key].push(tree);
  return tree;
  }
}
var treeRegistryObject = new TreeRegistry();
var treeRegistry = treeRegistryObject.trees;
var treeGrid = treeRegistryObject.grid;
/* Trees that stood too close to a larger one are taken out again after
   planting. They keep their id, because save games refer to trees by it. */
var plantedRoom = {};
function treeRoomAt(x, z, room) {
  var cx = Math.floor(x / 24), cz = Math.floor(z / 24);
  for (var gx = cx - 1; gx <= cx + 1; gx++) {
    for (var gz = cz - 1; gz <= cz + 1; gz++) {
      var cell = plantedRoom[gx + "," + gz];
      for (var i = 0; cell && i < cell.length; i++) {
        if (Math.hypot(x - cell[i].x, z - cell[i].z) < room + cell[i].room) return false;
      }
    }
  }
  return true;
}
/**
 * Safety net for the palm rule: no registered palm outside the
 * coastal beach band ever reaches the scene, whatever path planted
 * it. Generation already gates every palm through palmHabitatAt(),
 * so this normally removes nothing; it also guarantees that a felled
 * inland palm from an old save can never regrow inland, because the
 * tree it referred to is either a coastal palm or a local tree now.
 */
function pruneInlandPalms() {
  treeRegistry.forEach(function (tree) {
    if (tree.type === "palm" && !tree.removed && !palmHabitatAt(tree.x, tree.z)) {
      tree.removed = true;
      instanceBatcher.drop(tree.entries);
      collisionGrid.remove(tree.collider);
    }
  });
}
/* Which trees stay must not depend on their species: saves know loose wood,
   stones and fruit by their number, and that follows from the trees. plain is
   the size a broad tree or fir would have in the same place. */
function thinTrees() {
  function plain(tree) { return tree.plain || { height: tree.height, r: tree.collider.r }; }
  function rank(tree) { return (tree.giant ? 1000 : tree.type === "fruit" || tree.type === "apple" ? 500 : 0) + plain(tree).height; }
  treeRegistry.slice().sort(function (a, b) { return rank(b) - rank(a) || a.id - b.id; }).forEach(function (tree) {
    var room = IA.TreeSpacingRules.radiusFor(plain(tree).height, tree.type);
    if (siteTaken(tree.x, tree.z, 2) || !treeRoomAt(tree.x, tree.z, room) || rockWithin(tree.x, tree.z, plain(tree).r + 0.2) ||
        ((tree.ageFactor || 0) > 2.3 && trailDist(tree.x, tree.z) < 14)) {
      tree.removed = true;
      instanceBatcher.drop(tree.entries);
      collisionGrid.remove(tree.collider);
      return;
    }
    var key = Math.floor(tree.x / 24) + "," + Math.floor(tree.z / 24);
    (plantedRoom[key] = plantedRoom[key] || []).push({ x: tree.x, z: tree.z, room: room });
  });
  Object.keys(treeGrid).forEach(function (key) {
    treeGrid[key] = treeGrid[key].filter(function (tree) { return !tree.removed; });
  });
}
function registerTree(type, x, z, s, entries, collider, height) {
  return treeRegistryObject.register(type, x, z, s, entries, collider, height);
}
/** part: crowns with hanging twigs have their own and stay upright. */
function crownBlob(x, y, z, rad, squash, col, entries, part) {
  var upright = part ? 0.2 : 1, turn = qEuler(rng() * 0.7 * upright, rng() * 3, rng() * 0.7 * upright);
  if (col === null) return null;   // a dead tree
  var e = addInstance(part || (rad > 7 ? "canopyBig" : "canopy"), x, y, z, turn,
    rad, rad * squash, rad, col);
  if (entries) entries.push(e);
  return e;
}
/* Branch from trunk into canopy: base inside trunk, tip inside foliage. */
function addBranchTo(from, toX, toY, toZ, thick, entries, color, part) {
  var dx = toX - from.x, dy = toY - from.y, dz = toZ - from.z;
  var len = Math.hypot(dx, dy, dz);
  var e = addInstance(part || "branch", from.x, from.y, from.z, qDir(dx, dy, dz),
    thick, len * 1.18, thick, color == null ? pick(TRUNK_COLS) : color);
  if (entries) entries.push(e);
  return e;
}

/* Organic age factor for detailed trees: grove noise clusters age
   classes, the per-tree roll keeps continuous variation. Giant
   trees (large s) keep their authored size. */
function detailedAgeFactor(x, z, s, gentle) {
  if (s > 1.8) return 1;
  var grove = vnoise(x * 0.0038 + 13.7, z * 0.0038 + 7.1);
  var roll = rng() + grove * 0.22;
  var factor = IA.TreeAgeRules.ageFor(roll, rng()).factor;
  /* Palms and apple trees vary more gently and never as seedlings,
     and never become ancient giants. */
  if (gentle) return Math.max(0.68, Math.min(1.3, 0.55 + factor * 0.55));
  /* Ancient detailed trees reach the full doubled maximum too:
     spacing, collision, crown masses and felling all scale with
     the factor, and they are rare enough not to tower everywhere. */
  return factor;
}
function addPalm(x, z, s) {
  /* Palms only near the beach. A spot outside the coastal band gets
     the local tree instead (dry acacia in the dry south/east,
     broadleaf elsewhere), so removing inland palms does not thin
     the forest; a spot in the surf or a lake gets no tree at all. */
  if (!palmHabitatAt(x, z)) {
    if (shoreDistance(x, z) < IA.PalmHabitatRules.MIN_SHORE_DISTANCE ||
        groundH(x, z) < IA.PalmHabitatRules.MIN_HEIGHT || inLake(x, z) ||
        coastalPalmBandAt(x, z)) {
      /* In the surf, in a lake, or in the beach band but too high,
         steep or close to a river mouth for a palm: no replacement
         tree either, so nothing else mixes into the palm groves. */
      return null;
    }
    var dry = moisture(x, z) < -0.25 && (z > D(120) || x > D(480));
    return addLeafy(x, z, s, dry);
  }
  if (groundSlope(x, z) > 0.75) return null;
  s *= config.treeScale * detailedAgeFactor(x, z, s, true);
  /* Base on the lowest ground point in the root area, slightly sunk. */
  var y = groundBaseY(x, z, 0.8 * s) - 0.10;
  var entries = [];
  var hgt = (6.0 + rng() * 2.8) * s;
  var lean = (rng() - 0.5) * 0.16, dir = rng() * Math.PI * 2;
  var tq = qEuler(Math.sin(dir) * lean, rng() * 6.283, -Math.cos(dir) * lean);
  var tsx = 1.22 * s, wide = tsx * (0.75 + 0.25 * hgt / (7.4 * s));
  entries.push(addInstance("palmTrunk", x, y, z, tq, wide, hgt, wide, pick(PALM_TRUNK_COLS)));
  /* Crown anchor exactly at the bent trunk end. */
  var top = axisPoint(x, y, z, tq, wide, hgt, wide, TRUNK_SHAPES.palmTrunk.bend, 1, 0);
  /* The number of rng() draws is part of the world: drawing more or fewer
     would move everything that is placed later. */
  var nuts = 3 + Math.floor(rng() * 3), draws = [], n;
  for (n = 0; n < nuts * 4 + 57; n++) draws.push(rng());
  function draw(i) { return draws[i % draws.length]; }
  var heart = 0.105 * tsx;
  entries.push(addInstance("palmHeart", top.x, top.y + heart, top.z, qEuler(0, draw(1) * 6, 0),
    heart, heart * 2.6, heart, 0xffffff));
  /* Coconuts in a bunch below the heart, green and ripe ones. */
  for (n = 0; n < nuts + 4; n++) {
    var na = n * 2.1 + draw(2 + n) * 0.8, size = (1.15 + draw(9 + n) * 0.35) * s / config.treeScale;
    entries.push(addInstance("coconut",
      top.x + Math.cos(na) * (heart * 1.05 + 0.10 * size), top.y - (0.02 + (n % 3) * 0.085 + draw(5 + n) * 0.05) * s,
      top.z + Math.sin(na) * (heart * 1.05 + 0.10 * size),
      qEuler(Math.sin(na) * 0.5, na, -Math.cos(na) * 0.5), size, size, size,
      draw(n) > 0.55 ? RIPE_NUT : GREEN_NUT));
  }
  /* Fronds from young and upright at the top to old and hanging. */
  for (n = 0; n < 19; n++) {
    var age = n / 18, len = (n < 4 ? 2.7 + age * 5 : 4.35 - age * 0.55 + draw(n * 3) * 0.6) * s;
    entries.push(addInstance("frond", top.x, top.y + heart * (1.9 - age * 1.7), top.z,
      qYawPitch(n * 2.39996 + draw(n * 3 + 1) * 0.55, -0.22 + Math.pow(age, 0.85) * 1.34 + (draw(n * 3 + 2) - 0.5) * 0.22),
      len * 0.46, len, len, FROND_COLS[Math.floor(draw(n * 3 + 4) * FROND_COLS.length)]));
  }
  /* Dry fronds hang down along the trunk. */
  for (n = 0; n < 3; n++) {
    var dlen = (2.1 + draw(n + 40) * 0.9) * s;
    entries.push(addInstance("frond", top.x, top.y - heart * 0.4, top.z,
      qYawPitch(n * 2.1 + draw(n + 44) * 1.2, 1.55 + draw(n + 47) * 0.25),
      dlen * 0.34, dlen, dlen, 0xe0b48c));
  }
  var col = addCollider(x, z, 0.17 * tsx);
  return registerTree("palm", x, z, s, entries, col, hgt + 2.2 * s);
}
var BROAD = IA.TreeSpecies.LEAFY[0], UMBRELLA = IA.TreeSpecies.LEAFY.find(function (form) { return form.id === "umbrella"; });
/** Measures of a form against the plain broadleaf tree that addLeafy draws. */
function formRatio(form) {
  if (form === BROAD) return { trunk: 1, width: 1, crown: 1, spread: 1, side: 1, lift: 1, drop: 0 };
  function mean(of, key) { return of.sides.reduce(function (sum, at) { return sum + at[key]; }, 0) / of.sides.length; }
  var low = 1, high = -1;
  form.sides.forEach(function (at) { low = Math.min(low, at.dy); high = Math.max(high, at.dy); });
  return {
    trunk: form.trunkFrac / BROAD.trunkFrac, width: form.trunkWidth / BROAD.trunkWidth, crown: form.mainRad / BROAD.mainRad,
    spread: mean(form, "dist") / mean(BROAD, "dist"), side: mean(form, "rad") / mean(BROAD, "rad"),
    /* Height of the side crowns: seven units of s are one tree. */
    lift: (high - low) * 7 / 0.75, drop: low * 7 + (high - low) * 7 / 3
  };
}
function addLeafy(x, z, s, dry) {
  if (groundSlope(x, z) > (dry ? 0.9 : 0.95)) return null;
  var age = detailedTreeSize(x, z, s), ageF = age.factor, widthF = age.width, crownF = age.crown;
  s = age.s;
  /* The kind changes proportions and colours only; every random number is
     still drawn, so the rest of the island stays as it is. */
  var roll = IA.TreeSpecies.rollAt(x, z), form = dry || age.giant ? BROAD : treeFormAt(x, z, groundH(x, z), false, roll), like = formRatio(form), size = form.size || 1;
  s *= size;
  function leaf() { return form.bare ? (pick(LEAF_COLS), null) : tinted(pick(LEAF_COLS), form.leaf, IA.TreeSpecies.colourRoll(form, x, z)); }
  var y = groundBaseY(x, z, 0.9 * s) - 0.08;
  var entries = [];
  var th = (dry ? 2.5 + rng() * 1.1 : (2.9 + rng() * 1.5) * like.trunk) * s;
  var tq = qEuler((rng() - 0.5) * 0.10, rng() * 3, (rng() - 0.5) * 0.10);
  var tsx = (dry ? 1.0 : 1.18 * like.width) * s * widthF;
  var birch = form.id === "birch" && !dry, crownPart = birch ? "canopyBirch" : form.crown;
  entries.push(addInstance(birch ? "birchTrunk" : "trunk", x, y, z, tq, tsx, th, tsx,
    birch ? pick([0xffffff, 0xf4efe4, 0xece6d8]) : tinted(pick(TRUNK_COLS), form.bark, roll * 5 % 1)));
  var top = axisPoint(x, y, z, tq, tsx, th, tsx, 0.06, 1, 0);
  var mainRad = (dry ? 2.5 + rng() * 0.8 : (1.75 + rng() * 0.65) * like.crown) * s * crownF;
  var squash = dry ? 0.34 : form.squash;
  var cy = top.y + mainRad * squash * (!dry && form.sink || 0.58);
  crownBlob(top.x, cy, top.z, mainRad, squash, dry ? pick(DRY_COLS) : leaf(), entries, crownPart);
  var sides = dry ? 3 : ageF < 0.42 ? 1 : ageF < 0.78 ? 2
    : ageF > 2.3 ? 5 + Math.floor(rng() * 3) : 2 + Math.floor(rng() * 3);
  for (var i = 0; i < sides && !birch || birch && i < Math.max(sides, form.sides.length); i++) {
    /* A birch has more limbs than the shared random numbers are drawn for. */
    if (birch && i >= sides) { birchLimbAt(i); continue; }
    var a = rng() * Math.PI * 2;
    var dist = (dry ? 1.9 + rng() * 1.1 : (1.25 + rng() * 0.85) * like.spread) * s;
    var rad = (dry ? 1.5 + rng() * 0.7 : (1.05 + rng() * 0.55) * like.side) * s * crownF;
    var bx = top.x + Math.cos(a) * dist, bz = top.z + Math.sin(a) * dist;
    var by = cy + (dry ? (rng() - 0.5) * 0.35 : like.drop + (-0.25 + rng() * 0.75) * like.lift) * s;
    var ly = 0.62 + rng() * 0.24;
    var base = axisPoint(x, y, z, tq, tsx, th, tsx, 0.06 * ly * ly, ly, 0);
    if (birch) { leaf(); rng(); rng(); rng(); birchLimbAt(i); continue; }
    addBranchTo(base, bx, by - rad * squash * 0.25, bz, (dry ? 1.15 : 1.35) * s * widthF, entries, null);
    crownBlob(bx, by, bz, rad, squash, dry ? pick(DRY_COLS) : leaf(), entries, crownPart);
  }
  /** Limb and side crown number i of the form; a tree is 7 s high. */
  function birchLimbAt(i) {
    var at = form.sides[i % form.sides.length], turn = roll * 40 + at.angle + (i >= form.sides.length ? 0.6 : 0), size = 7 * s;
    var from = axisPoint(x, y, z, tq, tsx, th, tsx, 0.06 * at.baseFrac * at.baseFrac, at.baseFrac, 0), r = at.rad * size * crownF;
    var bx = top.x + Math.cos(turn) * at.dist * size, bz = top.z + Math.sin(turn) * at.dist * size, by = cy + at.dy * size;
    addBranchTo(from, bx, by - r * squash * 0.25, bz, 1.5 * s * widthF, entries, 0xffffff, "birchBranch");
    entries.push(addInstance("canopyBirch", bx, by, bz, qEuler(form.tilt * (i % 2 ? -1 : 1), turn + i * 1.7, form.tilt),
      r, r * squash, r, tinted(LEAF_COLS[i % LEAF_COLS.length], form.leaf, roll * 7 % 1)));
  }
  var col = addCollider(x, z, Math.max(0.12, 0.25 * tsx));
  var leafyTree = registerTree(dry ? "acacia" : "leafy", x, z, s / size, entries, col,
    th + mainRad * squash * 1.6);
  leafyTree.ageFactor = ageF;
  leafyTree.formId = dry ? "umbrella" : form.id;
  if (form !== BROAD && !dry) leafyTree.plain = { height: (th / like.trunk + mainRad / like.crown * BROAD.squash * 1.6) / size, r: Math.max(0.12, 0.25 * tsx / like.width / size) };
  leafyTree.label = IA.TreeSpecies.labelFor(dry ? UMBRELLA : form, false, ageF > 2.3 ? "ancient" : "");
  return leafyTree;
}
/** Age of a hand-placed tree and what it does to its measures. */
function detailedTreeSize(x, z, s) {
  var factor = detailedAgeFactor(x, z, s, false), rules = IA.TreeAgeRules;
  return { giant: s > 1.8, factor: factor, s: s * (config.treeScale * factor), width: rules.trunkWidthFactor(factor), crown: rules.crownFactor(factor) };
}
/* Fruit and nut trees (fruit-trees.js): each kind with its own shape, fruit
   hanging on the leaf sprays. An apple tree among them carries only 10 to
   20 visible apples (13 to 19, see apple-trees.js): shaking the trunk
   drops a few of them, never all, and climbing into the crown picks the
   rest. The other kinds are picked at the trunk. The apple count and the
   random draws behind it are part of the generated world, so they stay
   exactly as they are; shaking and climbing only ever hide or show these
   same apple instances. */
var fruitTrees = [];
var appleTrees = [];
function isTreeFruit(type) { return !!IA.FruitTrees.KINDS[type]; }
/** A ball of leaves of a crown, for finding twigs that fruit can hang on. */
function leafBall(geo, position, quaternion, scale) {
  var twigs = geo.userData.twigs, m = new THREE.Matrix4().compose(position, quaternion, scale), back = m.clone().invert(), v = new THREE.Vector3();
  return {
    rad: scale.x, count: twigs.length,
    at: function (i) { return v.fromArray(twigs[i]).applyMatrix4(m).toArray(); },
    inside: function (x, y, z) { return v.set(x, y, z).applyMatrix4(back).length(); }
  };
}
/** Kind of fruit tree that likes it best at a place; whole groves share one. */
function fruitKindAt(x, z) {
  var moist = moisture(x, z);
  return IA.FruitTrees.kindAt(x, z, { dry: moist < -0.1 ? 1 : 0, wet: smooth(-0.1, 0.5, moist), high: smooth(H(18), H(60), groundH(x, z)) }, IA.TreeSpecies.rollAt);
}
function addFruitTree(x, z, s, kind) {
  if (groundSlope(x, z) > 0.8) return null;
  kind = kind || fruitKindAt(x, z);
  var ageF = detailedAgeFactor(x, z, s, true), form = IA.FruitTrees.KINDS[kind], own = mulberry(Math.floor(IA.TreeSpecies.rollAt(x, z) * 1e9));
  var tint = form.leaf[Math.floor(own() * form.leaf.length)];
  function bark() { return tinted(pick(TRUNK_COLS), [form.bark], 0); }
  function leaf() { return tinted(pick(LEAF_COLS), [tint], 0); }
  s *= config.treeScale * ageF;
  var y = groundBaseY(x, z, 0.85 * s) - 0.08;
  var entries = [];
  var plainTh = (2.1 + rng() * 0.8) * s, th = plainTh * form.trunk;
  var tq = qEuler((rng() - 0.5) * 0.12, rng() * 3, (rng() - 0.5) * 0.12);
  var tsx = 1.25 * s * form.width;
  entries.push(addInstance("trunk", x, y, z, tq, tsx, th, tsx, bark()));
  var top = axisPoint(x, y, z, tq, tsx, th, tsx, 0.06, 1, 0);
  var plainRad = (1.85 + rng() * 0.5) * s, mainRad = plainRad * form.crown;
  var cy = top.y + mainRad * form.squash * 0.55;
  var blobs = [crownBlob(top.x, cy, top.z, mainRad, form.squash, leaf(), entries)], reach = mainRad;
  var sides = 3 + Math.floor(rng() * 2);
  for (var i = 0; i < sides; i++) {
    var a = rng() * Math.PI * 2;
    var dist = (1.15 + rng() * 0.7) * s * form.spread;
    var rad = (1.0 + rng() * 0.45) * s * form.side;
    var bx = top.x + Math.cos(a) * dist, bz = top.z + Math.sin(a) * dist;
    var by = cy + (-0.35 + rng() * 0.6) * s * (form.squash > 1 ? 1.5 : 1);
    var ly = 0.6 + rng() * 0.25;
    var base = axisPoint(x, y, z, tq, tsx, th, tsx, 0.06 * ly * ly, ly, 0);
    addBranchTo(base, bx, by - rad * 0.18, bz, 1.3 * s * Math.min(1, form.width), entries, bark());
    blobs.push(crownBlob(bx, by, bz, rad, form.squash, leaf(), entries));
    reach = Math.max(reach, dist + rad);
  }
  for (i = 0; i < (form.stems || 0); i++) {
    var sa = i / form.stems * 6.283 + own(), out = 0.16 * s, wide = (0.7 + own() * 0.7) * s;
    addBranchTo({ x: x + Math.cos(sa) * out, y: y, z: z + Math.sin(sa) * out }, x + Math.cos(sa) * wide, cy + (own() - 0.4) * 0.5 * s, z + Math.sin(sa) * wide,
      1.25 * s, entries, tinted(TRUNK_COLS[i % TRUNK_COLS.length], [form.bark], 0));
  }
  /* These draws belong to the world: without them everything placed later
     would move. The fruit has random numbers of its own. On an apple tree
     the count is its crop: 13 to 19 visible apples. */
  var count = 13 + Math.floor(rng() * 7);
  for (i = count * 9; i > 0; i--) rng();
  var balls = blobs.map(function (e) { return leafBall(treeGeo[e.part], new THREE.Vector3(e.x, e.y, e.z), e.q, new THREE.Vector3(e.sx, e.sy, e.sz)); });
  var fruit = IA.FruitTrees.hang(balls,
    kind === "apple" ? count : Math.round(form.count * ageF), own).map(function (at) {
    var size = 1.05 + own() * 0.3;
    return addInstance(kind, at[0], at[1] - form.drop * size, at[2], qEuler((own() - 0.5) * 0.3, own() * 6.283, (own() - 0.5) * 0.3),
      size, size, size, form.colours[Math.floor(own() * form.colours.length)]);
  });
  var col = addCollider(x, z, 0.25 * tsx);
  var tree = registerTree(kind === "apple" ? "apple" : "fruit", x, z, s, entries.concat(fruit), col, th + mainRad * form.squash * 1.6);
  tree.fruit = kind;
  tree.label = IA.PitRules.fruitInfo(kind).treeLabel;
  tree.crownR = reach;
  tree.plain = { height: plainTh + plainRad * 1.2, r: 0.25 * 1.25 * s };
  fruitTrees.push({ x: x, z: z, entries: fruit, tree: tree });
  if (kind === "apple") appleTrees.push({ x: x, z: z, entries: fruit, tree: tree });
  return tree;
}
var FIR = IA.TreeSpecies.PINE[0];
function addPine(x, z, s) {
  if (groundSlope(x, z) > 1.05) return null;
  var age = detailedTreeSize(x, z, s), ageF = age.factor, widthF = age.width, crownF = age.crown;
  s = age.s;
  var roll = IA.TreeSpecies.rollAt(x, z), form = age.giant ? FIR : treeFormAt(x, z, groundH(x, z), true, roll);
  /* Pines with an open crown: same random numbers, other parts below. */
  var open = form.tiers ? null : form;
  if (open) form = FIR;
  var tiers = form.tiers, trunkK = form.trunkFrac / FIR.trunkFrac, crownK = tiers.height / FIR.tiers.height, radK = tiers.rad / FIR.tiers.rad;
  var y = groundBaseY(x, z, 0.85 * s) - 0.08;
  var entries = [];
  var th = 2.3 * s * trunkK, up = form === FIR ? 0.6 : tiers.from / form.trunkFrac;
  var tq = qEuler((rng() - 0.5) * 0.05, rng() * 3, (rng() - 0.5) * 0.05);
  if (!open) entries.push(addInstance("pineTrunk", x, y, z, tq, 1.05 * s * widthF, th, 1.05 * s * widthF, tinted(0xa37f5c, form.bark, roll * 5 % 1)));
  var base = axisPoint(x, y, z, tq, 1.05 * s * widthF, th, 1.05 * s * widthF, 0.06 * up * up, up, 0);
  var ph = (4.7 + rng() * 1.7) * s * crownK, pr = (1.5 + rng() * 0.45) * s * crownF * radK;
  var needles = pick(PINE_COLS);
  if (!open) entries.push(addInstance("pine", base.x, base.y, base.z, tq, pr, ph, pr, tinted(needles, form.leaf, roll * 7 % 1)));
  if (open) return openPine(open, x, y, z, s, tq, th * 0.6 + ph, age, roll);
  var col = addCollider(x, z, Math.max(0.12, 0.25 * 1.05 * s * widthF));
  var pineTree = registerTree("pine", x, z, s, entries, col, th * 0.6 + ph);
  pineTree.ageFactor = ageF;
  pineTree.formId = form.id;
  if (form !== FIR) pineTree.plain = { height: th / trunkK * 0.6 + ph / crownK, r: col.r };
  pineTree.label = IA.TreeSpecies.labelFor(form, true, ageF > 2.3 ? "ancient" : "");
  return pineTree;
}
/** A pine whose foliage sits on branches instead of around the trunk; full: height of a spruce here. */
function openPine(form, x, y, z, s, tq, full, age, roll) {
  var size = form.size || 1, h = full * size, th = form.trunkFrac * h, wide = form.trunkWidth * h * age.width, entries = [];
  var bark = tinted(0xc7a87f, form.bark, roll * 5 % 1), top = axisPoint(x, y, z, tq, wide, th, wide, 0.06, 1, 0), squash = form.squash;
  function crown(cx, cy, cz, rad, i) {
    entries.push(addInstance("canopy", cx, cy, cz, qEuler(form.tilt * (i % 2 ? -0.8 : 0.9), roll * 40 + i * 1.7, form.tilt * 0.6),
      rad, rad * squash, rad, tinted(PINE_COLS[i % PINE_COLS.length], form.leaf, roll * 7 % 1)));
  }
  entries.push(addInstance("pineTrunk", x, y, z, tq, wide, th, wide, bark));
  var mainRad = form.mainRad * h * age.crown, cy = top.y + mainRad * squash * (form.sink || 0.58);
  crown(top.x, cy, top.z, mainRad, 0);
  form.sides.forEach(function (at, i) {
    var turn = roll * 40 + at.angle, rad = at.rad * h * age.crown, bx = top.x + Math.cos(turn) * at.dist * h, bz = top.z + Math.sin(turn) * at.dist * h, by = cy + at.dy * h;
    addBranchTo(axisPoint(x, y, z, tq, wide, th, wide, 0.06 * at.baseFrac * at.baseFrac, at.baseFrac, 0), bx, by - rad * squash * 0.25, bz, 0.2 * h * age.width, entries, bark);
    crown(bx, by, bz, rad, i + 1);
  });
  var tree = registerTree("pine", x, z, s, entries, addCollider(x, z, Math.max(0.12, 0.25 * wide)), cy + mainRad * squash - y);
  tree.ageFactor = age.factor;
  tree.formId = form.id;
  tree.plain = { height: full, r: Math.max(0.12, 0.25 * 1.05 * s * age.width) };
  tree.label = IA.TreeSpecies.labelFor(form, true, age.factor > 2.3 ? "ancient" : "");
  return tree;
}
/* Giant trees: about five times the new normal tree, massive trunk and canopy. */
function addGiantTree(x, z, kind) {
  // addPine/addLeafy already apply treeScale, so pass the extra giant
  // factor only: final size is twice the previous giant.
  var extra = config.giantTreeScale / config.treeScale;
  var tree = kind === "pine"
    ? addPine(x, z, (4.4 + rng() * 0.7) * extra)
    : addLeafy(x, z, (4.6 + rng() * 0.8) * extra, false);
  if (!tree) return null;
  tree.giant = true;
  tree.hp = tree.maxHp = 30;
  tree.wood = 52;
  tree.label = kind === "pine" ? "Riesenfichte" : "Riesenbaum";
  return tree;
}
function addBush(x, z, s) {
  if (groundSlope(x, z) > 1.0 || siteTaken(x, z)) return;
  var blobs = rng() > 0.4 ? 3 : 2;
  for (var i = 0; i < blobs; i++) {
    var rad = (0.65 + rng() * 0.5) * s;
    var bx = x + (rng() - 0.5) * 0.9, bz = z + (rng() - 0.5) * 0.9;
    addInstance("shrub", bx, groundH(bx, bz) + rad * 0.5 - 0.06, bz,
      qEuler(rng() * 0.2 - 0.1, rng() * 3, rng() * 0.2 - 0.1),
      rad, rad * 0.78, rad, pick(LEAF_COLS));
  }
}
var UNDER_COLS = [0xb9d69c, 0xa8cc8e, 0xc6e0aa, 0x9fc488];
function addUnderstory(x, z, s) {
  if (groundSlope(x, z) > 1.0 || siteTaken(x, z)) return;
  var rad = (0.55 + rng() * 0.6) * s;
  var y = groundBaseY(x, z, rad * 0.7);
  addInstance("shrub", x, y + rad * 0.42, z,
    qEuler(rng() * 0.2 - 0.1, rng() * 3, rng() * 0.2 - 0.1), rad, rad * 0.62, rad, pick(UNDER_COLS));
  if (rng() < 0.6) {
    for (var f = 0; f < 3; f++) {
      var a = rng() * Math.PI * 2;
      var len = (0.95 + rng() * 0.5) * s;
      addInstance("frond", x, y + 0.03, z,
        qYawPitch(a, 0.75 + rng() * 0.35),
        len * 0.5, len, len, pick(FROND_COLS));
    }
  }
}
var REED_COLS = [0xffffff, 0xe6f0d8, 0xffeec4, 0xd2dfc4];
var reedBeds = new IA.ReedBeds();
function addReedCluster(x, z) {
  var entries = [];
  for (var i = 0; i < 4; i++) {
    var rx = x + (rng() - 0.5) * 1.1, rz = z + (rng() - 0.5) * 1.1;
    entries.push(addInstance("reed", rx, groundH(rx, rz) - 0.15, rz,
      qEuler((rng() - 0.5) * 0.22, rng() * 3, (rng() - 0.5) * 0.22),
      1.5 + rng(), 1.15 + rng() * 0.9, 1.5 + rng(), pick(REED_COLS)));
  }
  reedBeds.add(x, z, entries);
}
function addRock(x, z, s) {
  if (siteTaken(x, z, s)) return;
  var y = groundBaseY(x, z, s * 0.7);
  addInstance("rock", x, y + s * 0.08, z,
    qEuler(rng() * 3, rng() * 3, rng() * 3),
    s * (0.8 + rng() * 0.7), s * (0.55 + rng() * 0.6), s * (0.8 + rng() * 0.7),
    Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r ? pick(BASALT_COLS) : pick(ROCK_COLS));
}

await loadStep(46, "Wald wird gepflanzt …");
(function plantIsland() {
  var i, k, a, d, x, z, h, cx, cz, count, at;
  function clearOf(x, z, r) {
    if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < r) return false;
    for (var j = 0; j < LANDMARKS.length - 1; j++) {
      if (Math.hypot(x - LANDMARKS[j].x, z - LANDMARKS[j].z) < 25) return false;
    }
    return true;
  }
  function riverDist(x, z) {
    var ri = riverInfo(x, z);
    return ri ? ri.dist : 9999;
  }
  function volcOK(x, z, pine) {
    var vd = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
    if (pine) {
      if (vd < D(330)) return rng() < 0.05;
      if (vd < D(500)) return rng() < 0.42;
      return true;
    }
    if (vd < D(310)) return rng() < 0.05;
    if (vd < D(470)) return rng() < 0.34;
    return true;
  }
  /* Palm groves along the coast: centres a short walk inland from
     the shoreline, in metres, so the groves hug the beach on every
     island size instead of drifting hundreds of metres inland on
     the big ones. Grove count follows the coastline length.
     addPalm() itself enforces the beach band and plants a local
     tree instead where a grove attempt lands behind the beach. */
  for (i = 0; i < Math.round(150 * config.scale); i++) {
    a = rng() * Math.PI * 2;
    d = coastRadius(a) - (26 + rng() * 30);
    cx = Math.cos(a) * d;
    cz = Math.sin(a) * d;
    count = 18 + Math.floor(rng() * 20);
    for (k = 0; k < count; k++) {
      x = cx + gauss() * 34; z = cz + gauss() * 34;
      h = groundH(x, z);
      if (h > 0.65 && h < 9 && shoreDistance(x, z) > 2 && !inLake(x, z) &&
          riverDist(x, z) > 13 && clearOf(x, z, 44)) {
        addPalm(x, z, 0.88 + rng() * 0.4, h);
      }
    }
  }
  /* Dense broadleaf forests with undergrowth inland. */
  for (i = 0; i < config.areaCount(170); i++) {
    at = islandPoint(0, 0.92); cx = at.x; cz = at.z;
    h = groundH(cx, cz);
    if (h < 3 || h > H(92) || inLake(cx, cz, D(60))) continue;
    if (moisture(cx, cz) < -0.42 && riverDist(cx, cz) > 120) continue;
    if (Math.hypot(cx - VOLCANO.x, cz - VOLCANO.z) < D(430)) continue;
    count = 74 + Math.floor(rng() * 48);
    for (k = 0; k < count; k++) {
      x = cx + gauss() * D(84); z = cz + gauss() * D(84);
      h = groundH(x, z);
      if (h > 2.4 && h < H(102) && !coastalPalmBandAt(x, z) && !inLake(x, z) &&
          riverDist(x, z) > 13 && clearOf(x, z, 46) && volcOK(x, z, false) &&
          (moisture(x, z) > -0.62 || riverDist(x, z) < 110)) {
        addLeafy(x, z, 0.9 + rng() * 0.6, false, h);
      }
    }
    /* Undergrowth: ferns and small shrubs between the trunks. */
    count = 42 + Math.floor(rng() * 36);
    for (k = 0; k < count; k++) {
      x = cx + gauss() * D(92); z = cz + gauss() * D(92);
      h = groundH(x, z);
      if (h > 2.6 && h < H(96) && !inLake(x, z) && riverDist(x, z) > 9 && volcOK(x, z, false)) {
        addUnderstory(x, z, 0.8 + rng() * 0.8, h);
      }
    }
  }
  /* Pine forests on mountains, in the north and sparse at the volcano foot. */
  for (i = 0; i < config.areaCount(175); i++) {
    at = islandPoint(0, 0.9); cx = at.x; cz = at.z;
    h = groundH(cx, cz);
    if (!((h > H(38) && h < H(158)) || (cz < D(-650) && h > H(20) && h < H(120))) || inLake(cx, cz, D(60))) continue;
    count = 54 + Math.floor(rng() * 46);
    for (k = 0; k < count; k++) {
      x = cx + gauss() * D(78); z = cz + gauss() * D(78);
      h = groundH(x, z);
      if (h > H(21) && h < H(168) && !coastalPalmBandAt(x, z) && !inLake(x, z) &&
          riverDist(x, z) > 13 && clearOf(x, z, 46) && volcOK(x, z, true)) {
        addPine(x, z, 0.95 + rng() * 0.65, h);
      }
    }
  }
  /* Dry acacia savanna in the south and east. */
  for (i = 0; i < config.areaCount(95); i++) {
    at = islandPoint(0.35, 0.58); cx = at.x; cz = at.z;
    h = groundH(cx, cz);
    if (h < 3 || h > H(62) || !(cz > D(120) || cx > D(480)) || moisture(cx, cz) > 0.12 || inLake(cx, cz, D(60))) continue;
    count = 16 + Math.floor(rng() * 18);
    for (k = 0; k < count; k++) {
      x = cx + gauss() * D(80); z = cz + gauss() * D(80);
      h = groundH(x, z);
      if (h > 2.4 && h < H(68) && !coastalPalmBandAt(x, z) && !inLake(x, z) &&
          riverDist(x, z) > 13 && clearOf(x, z, 46)) {
        addLeafy(x, z, 1.0 + rng() * 0.5, true, h);
      }
    }
  }
  /* Single trees so meadows do not look empty. */
  for (i = 0; i < config.areaCount(1900); i++) {
    at = islandPoint(0, 0.965); x = at.x; z = at.z;
    h = groundH(x, z);
    if (h < 0.8 || h > H(152) || inLake(x, z) || riverDist(x, z) <= 13 || !clearOf(x, z, 46)) continue;
    if (!volcOK(x, z, h > H(55))) continue;
    if (palmHabitatAt(x, z)) addPalm(x, z, 0.9 + rng() * 0.35, h);
    else if (h > H(55)) addPine(x, z, 0.95 + rng() * 0.5);
    else if (coastalPalmBandAt(x, z)) { /* beach band: palms only */ }
    else if (moisture(x, z) < -0.25 && (z > D(120) || x > D(480)) && riverDist(x, z) > D(110)) addLeafy(x, z, 1.0 + rng() * 0.4, true);
    else addLeafy(x, z, 0.95 + rng() * 0.55, false, h);
  }
  /* Fruit groves on meadows and forest edges. */
  for (i = 0; i < config.areaCount(34); i++) {
    at = islandPoint(0.18, 0.68); cx = at.x; cz = at.z;
    h = groundH(cx, cz);
    if (h < 3 || h > H(52) || inLake(cx, cz, D(70)) || moisture(cx, cz) < -0.30) continue;
    if (Math.hypot(cx - VOLCANO.x, cz - VOLCANO.z) < D(520)) continue;
    count = 5 + Math.floor(rng() * 7);
    for (k = 0; k < count; k++) {
      x = cx + gauss() * D(30); z = cz + gauss() * D(30);
      h = groundH(x, z);
      if (h > 2.6 && h < H(58) && !coastalPalmBandAt(x, z) && !inLake(x, z) &&
          riverDist(x, z) > 14 && clearOf(x, z, 46) && volcOK(x, z, false)) {
        addFruitTree(x, z, 0.95 + rng() * 0.4);
      }
    }
  }
  /* Single fruit trees scattered over the meadows. */
  for (i = 0; i < config.areaCount(750); i++) {
    at = islandPoint(0, 0.94); x = at.x; z = at.z;
    h = groundH(x, z);
    if (h < 2.6 || h > H(60) || inLake(x, z) || riverDist(x, z) <= 14 ||
        coastalPalmBandAt(x, z) ||
        !clearOf(x, z, 46) || !volcOK(x, z, false) || moisture(x, z) < -0.35) continue;
    addFruitTree(x, z, 0.95 + rng() * 0.4);
  }
  /* Giant trees: rare, visible from afar, not at spawn, rivers or landmark paths. */
  var giantSpots = [];
  [[-420, -520], [520, -760]].forEach(function (o) { o = [D(o[0]), D(o[1])];
    var gx2 = SPAWN.x + o[0], gz2 = SPAWN.z + o[1];
    var gh = groundH(gx2, gz2);
    if (gh > 3 && gh < H(90) && riverDist(gx2, gz2) > 30 && groundSlope(gx2, gz2) < 0.6 &&
        !coastalPalmBandAt(gx2, gz2)) {
      addGiantTree(gx2, gz2, "leafy");
      giantSpots.push([gx2, gz2]);
    }
  });
  for (i = 0; i < config.areaCount(1400) && giantSpots.length < Math.max(8, config.areaCount(30)); i++) {
    at = islandPoint(0.15, 0.78); x = at.x; z = at.z;
    h = groundH(x, z);
    if (h < 4 || h > H(92) || inLake(x, z, D(80)) || riverDist(x, z) < 36 || coastalPalmBandAt(x, z)) continue;
    if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < D(300)) continue;
    if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < D(580)) continue;
    if (moisture(x, z) < -0.38 && riverDist(x, z) > D(140)) continue;
    if (groundSlope(x, z) > 0.55) continue;
    var tooClose = false;
    for (var gj = 0; gj < giantSpots.length; gj++) {
      if (Math.hypot(x - giantSpots[gj][0], z - giantSpots[gj][1]) < D(270)) { tooClose = true; break; }
    }
    if (tooClose) continue;
    for (var gl = 0; gl < LANDMARKS.length; gl++) {
      if (Math.hypot(x - LANDMARKS[gl].x, z - LANDMARKS[gl].z) < 100) { tooClose = true; break; }
    }
    if (tooClose) continue;
    addGiantTree(x, z, h > H(50) ? "pine" : "leafy");
    giantSpots.push([x, z]);
  }
  /* Bank vegetation: reeds, rapids foam, bank trees and rocks. */
  RIVERS.forEach(function (rv) {
    if (rv.dry) return;
    var path = rv.path;
    for (var pi = 0; pi < path.length; pi++) {
      var p = path[pi];
      var q = path[Math.min(pi + 1, path.length - 1)];
      var dir = pathDirection(path, pi), tx = dir.x, tz = dir.z;
      var drop = pi < path.length - 1
        ? (p.bed - q.bed) / Math.max(Math.hypot(q.x - p.x, q.z - p.z), 1) : 0;
      if (drop > 0.05 || (p.prog > 0.96 && p.bed > 0.5) || rng() < 0.04) {
        /* Foam used to be a flat disc here; the water draws it now. The numbers
           are still drawn, or everything after them would move. */
        rng(); rng(); rng(); rng(); rng();
      }
      for (var side = -1; side <= 1; side += 2) {
        if (rng() < 0.38) {
          var ro = p.half + 1.2 + rng() * 3.2;
          x = p.x - tz * side * ro; z = p.z + tx * side * ro;
          h = groundH(x, z);
          if (h > p.bed - 0.3 && h < p.bed + 2.6 && h > 0.1) addReedCluster(x, z);
        }
        if (pi % 5 === 0 && rng() < 0.62) {
          var to = p.half + 8 + rng() * 17;
          x = p.x - tz * side * to; z = p.z + tx * side * to;
          h = groundH(x, z);
          if (h > p.bed + 0.8 && h < p.bed + 32 && h < H(105) && !inLake(x, z) &&
              clearOf(x, z, 46) && volcOK(x, z, false)) {
            if (palmHabitatAt(x, z)) addPalm(x, z, 0.9 + rng() * 0.35, h);
            else if (!coastalPalmBandAt(x, z)) addLeafy(x, z, 1.02 + rng() * 0.5, false, h);
          }
        }
        if (rng() < 0.14) {
          var ko = p.half + 3 + rng() * 8;
          x = p.x - tz * side * ko; z = p.z + tx * side * ko;
          if (groundH(x, z) > p.bed - 0.2) addRock(x, z, 0.5 + rng() * 1.2);
        }
      }
    }
  });
  /* Reed belts in the shallows. Own random source: they are only looks and
     must not shift the shared world sequence. */
  var beltRng = mulberry(77001);
  LAKES.forEach(function (lk) {
    for (var ba = 0; ba < Math.PI * 2; ba += 1.5 / lk.r) {
      var dx = Math.cos(ba), dz = Math.sin(ba);
      if (vnoise((lk.x + dx * lk.r) * 0.022 + 5, (lk.z + dz * lk.r) * 0.022 + 9) < 0.02) continue;
      var bd = lk.r * 0.5;
      while (bd < lk.r * 1.4 && groundH(lk.x + dx * bd, lk.z + dz * bd) < lk.level - 0.5) bd += 1;
      if (bd >= lk.r * 1.4) continue;
      for (var row = 0; row < 3; row++) {
        var bx = lk.x + dx * (bd + row * 1.3) + (beltRng() - 0.5) * 1.6, bz = lk.z + dz * (bd + row * 1.3) + (beltRng() - 0.5) * 1.6;
        var by = groundH(bx, bz), wide = 1.5 + beltRng() * 0.9;
        if (by > lk.level + 0.35 || by < lk.level - 1.1) continue;
        reedBeds.add(bx, bz, [addInstance("reed", bx, by - 0.1, bz,
          qEuler((beltRng() - 0.5) * 0.16, beltRng() * 6, (beltRng() - 0.5) * 0.16),
          wide, 1.2 + beltRng() * 0.7, wide, REED_COLS[Math.floor(beltRng() * REED_COLS.length)])]);
      }
    }
  });
  /* Lake shores: reed belts and trees around the water. */
  LAKES.forEach(function (lk) {
    for (var li = 0; li < Math.max(120, Math.round(340 * config.scale)); li++) {
      var la = rng() * Math.PI * 2;
      var lr = lk.r * (0.76 + rng() * 0.34);
      var lx = lk.x + Math.cos(la) * lr, lz = lk.z + Math.sin(la) * lr;
      var lh = groundH(lx, lz);
      if (lh > lk.level - 0.6 && lh < lk.level + 2.3) addReedCluster(lx, lz);
      else if (lh > lk.level + 1.2 && lh < lk.level + 16 && rng() < 0.4 && riverDist(lx, lz) > 13 &&
               !coastalPalmBandAt(lx, lz)) {
        if (lh > H(55)) addPine(lx, lz, 1.0 + rng() * 0.4);
        else addLeafy(lx, lz, 1.0 + rng() * 0.45, false, lh);
      }
    }
  });
  /* Bushes wherever it is not too dry or too high. */
  for (i = 0; i < config.areaCount(9500); i++) {
    at = islandPoint(0, 0.98); x = at.x; z = at.z;
    h = groundH(x, z);
    if (h > 1.4 && h < H(118) && !inLake(x, z) && riverDist(x, z) > 10 &&
        Math.hypot(x - SPAWN.x, z - SPAWN.z) > 28 && volcOK(x, z, false)) {
      addBush(x, z, 0.85 + rng() * 0.95, h);
    }
  }
  /* Extra undergrowth in moist forests. */
  for (i = 0; i < config.areaCount(4600); i++) {
    at = islandPoint(0, 0.95); x = at.x; z = at.z;
    h = groundH(x, z);
    if (h > 2.8 && h < H(95) && moisture(x, z) > -0.05 && !inLake(x, z) &&
        riverDist(x, z) > 9 && volcOK(x, z, false)) {
      addUnderstory(x, z, 0.75 + rng() * 0.8, h);
    }
  }
  /* Rocks, more on mountains, in gorges and on the coast. */
  for (i = 0; i < config.areaCount(3800); i++) {
    at = islandPoint(0, 0.995); x = at.x; z = at.z;
    h = groundH(x, z);
    if (h < -0.5 || inLake(x, z)) continue;
    if (!(h > H(60) || at.d > 0.935 || riverDist(x, z) < D(90) || rng() < 0.3)) continue;
    addRock(x, z, (h > H(82) ? 0.9 : 0.45) + rng() * (h > H(82) ? 2.1 : 1.15));
  }
  /* Palms around the starting beach (path stays clear). Anchored to
     the shoreline in metres - [sideways, metres inland] - so they
     stand in the beach band on every island size; the old spawn
     offsets drifted over 100 m inland on the big islands. If a spot
     is too low or wet, step inland until the habitat fits. */
  [[-64, 44], [-38, 34], [-20, 56], [22, 38],
   [40, 52], [66, 36], [-52, 62], [54, 46]].forEach(function (o) {
    var shoreZ = coastRadius(Math.PI / 2);
    for (var step = 0; step < 4; step++) {
      var inland = o[1] + [0, 12, 24, -10][step];
      if (inland < 18 || inland > 72) continue;
      var px = SPAWN.x + o[0], pz = shoreZ - inland;
      if (palmHabitatAt(px, pz)) {
        addPalm(px, pz, 0.95 + rng() * 0.3);
        break;
      }
    }
  });
  /* Fruit trees inland from the starting beach, visible right away. */
  [[-30, -105, "apple"], [26, -118, "cherry"], [-4, -140, "pear"]].forEach(function (o) {
    var ax = SPAWN.x + o[0], az = SPAWN.z + o[1];
    var ah = groundH(ax, az);
    if (ah > 2 && ah < 42 && riverDist(ax, az) > 14) addFruitTree(ax, az, 1.05 + rng() * 0.25, o[2]);
  });
  [[-18, -26], [20, -44], [-30, -18], [34, -66], [-42, -76]].forEach(function (o) {
    var bx = SPAWN.x + o[0], bz = SPAWN.z + o[1];
    var bh = groundH(bx, bz);
    if (bh > 1.2) addBush(bx, bz, 1.05);
  });
  /* Dark volcanic rocks and scree on the cone. */
  for (i = 0; i < config.areaCount(650); i++) {
    a = rng() * Math.PI * 2;
    d = Math.sqrt(rng()) * VOLCANO.r * 1.06;
    x = VOLCANO.x + Math.cos(a) * d;
    z = VOLCANO.z + Math.sin(a) * d;
    h = groundH(x, z);
    if (h > 4) addRock(x, z, 0.55 + rng() * 2.0, h);
  }
})();

/* ================= Large boulders (hammer-smashable) =================
   Designated boulder objects only - cliffs, mountains and terrain
   stay indestructible. Each boulder has finite material based on
   its size (BoulderRules.maxHits); every hammer hit yields a random
   1-3 stones, cracks and rubble grow, the boulder shrinks (with its
   collider) and finally disappears. Remaining hits persist in the
   save game by deterministic boulder id. */
var boulders = [];
var _boulderGeos = null;
function boulderGeometries() {
  if (_boulderGeos) return _boulderGeos;
  _boulderGeos = nature.geo.boulders;
  return _boulderGeos;
}
var _boulderMats = null;
function boulderMaterials() {
  if (!_boulderMats) {
    _boulderMats = [0x8d8a80, 0x7f7c74, 0x99958a, 0x86817a, 0x8b9296,
      0x968d7d, 0x8d7d6d, 0x9a8f7c].map(function (c) {
      return nature.rockMaterial(c, H(118));
    });
  }
  return _boulderMats;
}
/* Shared rock material for built/landmark stone (well, foundations,
   chimney, ruins), cached so repeated builds share one program. */
var _builtStoneMats = {};
function builtStoneMaterial(color, mossScale) {
  var key = color + "|" + mossScale;
  if (!_builtStoneMats[key]) {
    _builtStoneMats[key] = nature.rockMaterial(color, H(118),
      { mossScale: mossScale, lichenScale: 0.8 });
  }
  return _builtStoneMats[key];
}
function updateBoulderVisual(b) {
  var scale = IA.BoulderRules.scaleFor(b.hitsLeft, b.maxHits);
  b.group.visible = b.nearVisible !== false &&
    (b.hitsLeft > 0 || b.rubble.visible);
  b.main.visible = b.hitsLeft > 0;
  b.main.scale.set(b.s * 1.08 * scale, b.s * 1.06 * scale, b.s * 0.98 * scale);
  /* Sunk to its widest part: a stone resting on its narrow underside
     looks as if it floated above its own shadow. */
  b.main.position.y = b.s * 0.12 * scale;
  var damage = 1 - b.hitsLeft / b.maxHits;
  b.cracks.children.forEach(function (crack, idx) {
    crack.visible = b.hitsLeft > 0 &&
      damage > (idx + 1) / (b.cracks.children.length + 1);
  });
  b.cracks.scale.setScalar(Math.max(scale, 0.001));
  b.cracks.position.y = b.s * 0.12 * scale;
  b.rubble.children.forEach(function (chunk, idx) {
    chunk.visible = damage > idx / b.rubble.children.length;
  });
  b.rubble.visible = damage > 0;
  if (b.collider) {
    b.collider.r = b.s * 0.92 * scale;
    b.collider.dead = b.hitsLeft <= 0;
    b.collider.top = stoneTop(b.main.geometry, function () { b.main.updateWorldMatrix(true, false); return b.main.matrixWorld; });
  }
}
function addBoulder(x, z, s) {
  var geos = boulderGeometries();
  var mats = boulderMaterials();
  var id = boulders.length;
  var g = new THREE.Group();
  g.position.set(x, groundBaseY(x, z, s * 0.72) - 0.12, z);
  g.rotation.y = rng() * Math.PI * 2;
  var main = new THREE.Mesh(geos[id % geos.length], mats[id % mats.length]);
  main.rotation.set((rng() - 0.5) * 0.5, rng() * 3, (rng() - 0.5) * 0.5);
  main.castShadow = true; main.receiveShadow = true;
  g.add(main);
  /* Crack lines on the surface, revealed as damage grows. */
  var cracks = new THREE.Group();
  main.scale.set(s * 1.08, s * 1.06, s * 0.98);
  main.updateMatrix();
  var crackRay = new THREE.Ray(), crackTri = new THREE.Triangle();
  var crackInverse = main.matrix.clone().invert();
  var crackMat = new THREE.MeshBasicMaterial({ color: 0x2e2b27 });
  for (var ci = 0; ci < 7; ci++) {
    var len = s * (0.5 + rng() * 0.8);
    var crack = new THREE.Mesh(new THREE.BoxGeometry(0.045, len, 0.045), crackMat);
    var ca = rng() * Math.PI * 2;
    crack.position.set(Math.cos(ca) * s * 0.92, (rng() - 0.5) * s * 0.7,
      Math.sin(ca) * s * 0.92);
    /* Move the crack onto the real surface in this direction. */
    crackRay.set(main.position, crack.position.clone().normalize());
    crackRay.origin.addScaledVector(crackRay.direction, s * 3);
    crackRay.direction.negate();
    var crackHit = new THREE.Vector3(), nearest = null;
    crackRay.applyMatrix4(crackInverse);
    for (var ti = 0; ti < main.geometry.attributes.position.count && !nearest; ti += 3) {
      nearest = crackRay.intersectTriangle(
        crackTri.a.fromBufferAttribute(main.geometry.attributes.position, ti),
        crackTri.b.fromBufferAttribute(main.geometry.attributes.position, ti + 1),
        crackTri.c.fromBufferAttribute(main.geometry.attributes.position, ti + 2), true, crackHit);
    }
    if (nearest) crack.position.copy(crackHit.applyMatrix4(main.matrix));
    crack.rotation.set((rng() - 0.5) * 1.2, -ca, (rng() - 0.5) * 1.2);
    crack.visible = false;
    cracks.add(crack);
  }
  g.add(cracks);
  /* Rubble chunks around the base, appearing with damage. */
  var rubble = new THREE.Group();
  for (var ri2 = 0; ri2 < 6; ri2++) {
    var ra = rng() * Math.PI * 2;
    var rd = s * (0.95 + rng() * 0.45);
    var rs = 0.16 + rng() * 0.3;
    var chunk = new THREE.Mesh(geos[(id + ri2) % geos.length],
      mats[(id + ri2) % mats.length]);
    chunk.position.set(Math.cos(ra) * rd, rs * 0.4, Math.sin(ra) * rd);
    chunk.scale.setScalar(rs);
    chunk.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    chunk.castShadow = true;
    chunk.visible = false;
    rubble.add(chunk);
  }
  rubble.visible = false;
  g.add(rubble);
  scene.add(g);
  var maxHits = IA.BoulderRules.maxHits(s);
  var b = {
    id: id, x: x, z: z, s: s, group: g, main: main, cracks: cracks,
    rubble: rubble, maxHits: maxHits, hitsLeft: maxHits, shake: 0,
    nearVisible: true,
    collider: collisionGrid.addShape({ x: x, z: z, r: s * 0.92, rock: true })
  };
  boulders.push(b);
  updateBoulderVisual(b);
  if (forestStreamer) {
    forestStreamer.exclusions.push({ x: x, z: z, r: s + 2.2 });
  }
  return b;
}
await loadStep(58, "Felsen und Steine …");
(function plantBoulders() {
  function validSpot(x, z, s) {
    var h = groundH(x, z);
    if (h < 1.2 || inLake(x, z) || groundSlope(x, z) > 1.05) return false;
    if (coastDist(x, z) > 0.985) return false;
    if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < D(320)) return false;
    var ri = riverInfo(x, z);
    if (ri && !ri.dry && ri.dist < 10) return false;
    for (var i = 0; i < boulders.length; i++) {
      if (Math.hypot(x - boulders[i].x, z - boulders[i].z) <
          s + boulders[i].s + 7) return false;
    }
    return true;
  }
  /* A few reachable boulders inland from the starting beach. */
  var nearPlaced = 0;
  for (var t = 0; t < 400 && nearPlaced < 6; t++) {
    var a = rng() * Math.PI * 2;
    var d = 75 + rng() * 130;
    var x = SPAWN.x + Math.cos(a) * d, z = SPAWN.z + Math.sin(a) * d;
    var s = 1.5 + rng() * 1.1;
    if (validSpot(x, z, s)) { addBoulder(x, z, s); nearPlaced++; }
  }
  /* Island-wide, preferring rocky country: mountains, gorges, coast. */
  var target = config.areaCount(170);
  for (var i = 0; i < target * 14 && boulders.length < target; i++) {
    var a2 = rng() * Math.PI * 2;
    var d2 = Math.sqrt(rng()) * 0.98;
    var x2 = Math.cos(a2) * coastRadius(a2) * d2;
    var z2 = Math.sin(a2) * coastRadius(a2) * d2;
    var h2 = groundH(x2, z2);
    var ri2 = riverInfo(x2, z2);
    var rocky = h2 > H(38) || d2 > 0.9 || (ri2 && ri2.dist < D(110));
    if (!rocky && rng() > 0.30) continue;
    if (Math.hypot(x2 - SPAWN.x, z2 - SPAWN.z) < 55) continue;
    var s2 = 1.5 + rng() * 1.9 + (h2 > H(70) ? rng() * 0.7 : 0);
    if (validSpot(x2, z2, s2)) addBoulder(x2, z2, s2);
  }
})();

/* ================= Stone fields (Steinfelder) =================
   Substantially more stone, placed geologically instead of evenly:
   whole scree fields at cliff feet, on mountain slopes, along river
   banks and gorges and on rocky coasts, each mixing small scree,
   medium rocks, hammer-smashable boulders and (added with the other
   resource nodes below) gatherable stone piles. Meadows, trails,
   the spawn beach and landmark clearings stay free, and every new
   collider keeps a clear corridor on the trails so routes through
   cliff country remain traversable.

   Everything here is appended after the original boulder/node
   generation and draws from its own seeded RNG (the main `rng` is
   swapped out and restored), so existing boulder ids and node
   indices - and therefore old save games - stay exactly valid.
   Scree and medium rocks are instanced "rock" parts in the chunk
   batcher; boulders are distance-culled as whole groups. */
var stoneFields = [];
var stoneStats = { fields: 0, fieldBoulders: 0, scatterBoulders: 0,
  scree: 0, mediumRocks: 0, fieldNodes: 0, scatterNodes: 0 };
var stoneRng = mulberry(20261224);
/** Random point in a stone field, shifted downhill; r is 0 in its middle, 1 at the rim. */
function stoneFieldPoint(field) {
  var a = stoneRng() * Math.PI * 2, r = Math.sqrt(stoneRng());
  var lx = Math.cos(a) * r * field.rx, lz = Math.sin(a) * r * field.rz;
  var cos = Math.cos(field.rot), sin = Math.sin(field.rot), apron = r * field.rx * 0.20;
  return { x: field.x + lx * cos - lz * sin + field.downX * apron, z: field.z + lx * sin + lz * cos + field.downZ * apron, r: r };
}
function withStoneRng(fn) {
  var mainRng = rng;
  rng = stoneRng;
  try { return fn(); } finally { rng = mainRng; }
}
function trailDist(x, z) { return terrain.trailDistanceAt(x, z); }
function landmarkDist(x, z) {
  var best = 1e9;
  for (var i = 0; i < LANDMARKS.length; i++) {
    best = Math.min(best, Math.hypot(x - LANDMARKS[i].x, z - LANDMARKS[i].z));
  }
  return best;
}
/* A spot for a new smashable boulder: dry, not too steep, clear of
   trails/spawn/landmarks/river channel and of other boulders. */
function stoneBoulderSpot(x, z, s, minGap) {
  var h = groundH(x, z);
  if (h < 0.9 || inLake(x, z) || groundSlope(x, z) > 1.0) return false;
  if (coastDist(x, z) > 0.988) return false;
  if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 72) return false;
  if (trailDist(x, z) < s + 9) return false;
  if (landmarkDist(x, z) < 34 || siteTaken(x, z, s + 1)) return false;
  var ri = riverInfo(x, z);
  if (ri && !ri.dry && ri.dist < 11) return false;
  for (var i = 0; i < boulders.length; i++) {
    if (Math.hypot(x - boulders[i].x, z - boulders[i].z) <
        s + boulders[i].s + minGap) return false;
  }
  return true;
}
/* Distance-cull whole boulder groups (main rock, cracks, rubble);
   called with the chunk visibility update. */
function updateBoulderVisibility(cx, cz) {
  var viewDist = softwareRenderer ? 300 : (phone ? 420 : 560);
  var view2 = viewDist * viewDist;
  for (var i = 0; i < boulders.length; i++) {
    var b = boulders[i];
    var dx = b.x - cx, dz = b.z - cz;
    var near = dx * dx + dz * dz < view2;
    if (near !== b.nearVisible) {
      b.nearVisible = near;
      updateBoulderVisual(b);
    }
  }
}
/** Large rocks get simpler far away, wrecks are too small to see from there. */
function updateDistantDetail(cx, cz) {
  seaRocks.userData.look(cx, cz);
  vineRocks.look(cx, cz);
  rockArches.look(cx, cz);
  wrecks.forEach(function (w) { w.group.visible = Math.hypot(w.x - cx, w.z - cz) < 700; });
}
(function plantStoneFields() {
  withStoneRng(function () {
    var rand = stoneRng;
    /* Geological score for a field centre; -1 rejects the spot. */
    function fieldScore(x, z, nearSpawn) {
      var h = groundH(x, z);
      var slope = groundSlope(x, z);
      var d = coastDist(x, z);
      if (h < 1.0 || d > 0.99 || slope > 0.95 || inLake(x, z, 26)) return -1;
      if (trailDist(x, z) < 58) return -1;
      if (landmarkDist(x, z) < 85) return -1;
      if (!nearSpawn && Math.hypot(x - SPAWN.x, z - SPAWN.z) < 150) return -1;
      if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < D(430)) return -1;
      var ri = riverInfo(x, z);
      if (ri && !ri.dry && ri.dist < 18) return -1;
      var moistureHere = moisture(x, z);
      var score = smooth(0.10, 0.45, slope) * 2.1 -
        smooth(0.78, 0.98, slope) * 1.2;
      if (h > H(40)) score += 1.1;
      if (h > H(75)) score += 0.8;
      if (d > 0.90 && slope > 0.16) score += 1.5;      // rocky coast
      if (ri && ri.dist >= 18 && ri.dist < 120) {
        score += 1.6 * (1 - ri.dist / 140) + (ri.dry ? 0.7 : 0);
      }
      score -= moistureHere * 0.9;                       // dry = rocky
      if (moistureHere > 0.22 && slope < 0.16 && h < H(38)) score -= 2.4;
      /* Patchy geology bands instead of a uniform sprinkle. */
      score += vnoise(x * 0.0016 + 31.0, z * 0.0016 - 17.0) * 1.15;
      return score;
    }
    function fieldKind(x, z) {
      var ri = riverInfo(x, z);
      if (ri && ri.dist < 120) return ri.dry ? "gorge" : "riverbank";
      if (coastDist(x, z) > 0.90) return "coast";
      if (groundH(x, z) > H(55)) return "mountain";
      return "cliff-foot";
    }
    function makeField(x, z) {
      var rx = 24 + rand() * 22, rz = 16 + rand() * 18;
      /* Talus aprons spread downhill from the field centre. */
      var gx = groundH(x + 9, z) - groundH(x - 9, z);
      var gz = groundH(x, z + 9) - groundH(x, z - 9);
      var gl = Math.hypot(gx, gz) || 1;
      var field = {
        x: x, z: z, rx: rx, rz: rz, rot: rand() * Math.PI,
        downX: -gx / gl, downZ: -gz / gl, kind: fieldKind(x, z)
      };
      stoneFields.push(field);
      /* Streamed forest keeps out of the scree so the field reads
         as open stone ground; detailed trees may still stand in it. */
      if (forestStreamer) {
        forestStreamer.exclusions.push(
          { x: x, z: z, r: Math.min(rx, rz) * 0.95 });
      }
      return field;
    }
    /* One field inland from the starting beach (off to the side, so
       the spawn and the trails stay clear) so stone is findable and
       the hammer useful right away. */
    var starter = null, starterScore = -1;
    for (var t = 0; t < 900; t++) {
      var sx = SPAWN.x + (rand() < 0.5 ? -1 : 1) * (95 + rand() * 175);
      var sz = SPAWN.z - (140 + rand() * 170);
      /* Rocky, but also reasonably close so it is found early. */
      var ss = fieldScore(sx, sz, true) -
        Math.hypot(sx - SPAWN.x, sz - SPAWN.z) / 240;
      if (ss > starterScore) { starterScore = ss; starter = { x: sx, z: sz }; }
    }
    if (starter) makeField(starter.x, starter.z);
    /* Island-wide fields from biased geological candidates. */
    var target = config.areaCount(52);
    var candidates = [];
    var tries = target * 200;
    for (var i = 0; i < tries; i++) {
      var mode = rand(), x, z;
      if (mode < 0.34) {                    // mountain slopes
        var peak = PEAKS[Math.floor(rand() * PEAKS.length)];
        var pa = rand() * Math.PI * 2, pd = D(110) + rand() * D(340);
        x = peak.x + Math.cos(pa) * pd; z = peak.z + Math.sin(pa) * pd;
      } else if (mode < 0.54) {             // rocky coast ring
        var ca = rand() * Math.PI * 2;
        var cd = 0.895 + rand() * 0.09;
        x = Math.cos(ca) * coastRadius(ca) * cd;
        z = Math.sin(ca) * coastRadius(ca) * cd;
      } else if (mode < 0.76) {             // river banks / gorges
        var river = RIVERS[Math.floor(rand() * RIVERS.length)];
        var pt = river.path[Math.floor(rand() * river.path.length)];
        var ra = rand() * Math.PI * 2, rd = 24 + rand() * 78;
        x = pt.x + Math.cos(ra) * rd; z = pt.z + Math.sin(ra) * rd;
      } else {                              // anywhere (score decides)
        var ua = rand() * Math.PI * 2;
        var ud = Math.sqrt(rand()) * 0.985;
        x = Math.cos(ua) * coastRadius(ua) * ud;
        z = Math.sin(ua) * coastRadius(ua) * ud;
      }
      var score = fieldScore(x, z, false);
      if (score > 0.55) candidates.push({ x: x, z: z, score: score });
    }
    candidates.sort(function (a, b) { return b.score - a.score; });
    var spacing = D(185);
    for (var pass = 0; pass < 2 && stoneFields.length < target; pass++) {
      for (var c = 0; c < candidates.length && stoneFields.length < target; c++) {
        var cand = candidates[c];
        var clear = true;
        for (var f = 0; f < stoneFields.length; f++) {
          if (Math.hypot(cand.x - stoneFields[f].x,
              cand.z - stoneFields[f].z) < spacing) { clear = false; break; }
        }
        if (clear) makeField(cand.x, cand.z);
      }
      spacing = D(128);
    }
    stoneStats.fields = stoneFields.length;
    /* Fill every field: boulders, medium rocks and small scree with
       a density falloff towards the rim, biased downhill. */
    stoneFields.forEach(function (field) {
      var i, p, s;
      var boulderCount = 3 + Math.floor(rand() * 4);
      for (i = 0; i < boulderCount * 9 && boulderCount > 0; i++) {
        p = stoneFieldPoint(field);
        s = rand() < 0.18 ? 2.7 + rand() * 0.9 : 1.4 + rand() * 1.25;
        if (stoneBoulderSpot(p.x, p.z, s, 2.2)) {
          addBoulder(p.x, p.z, s);
          stoneStats.fieldBoulders++;
          boulderCount--;
        }
      }
      var mediumCount = 14 + Math.floor(rand() * 16);
      for (i = 0; i < mediumCount * 6 && mediumCount > 0; i++) {
        p = stoneFieldPoint(field);
        if (rand() < p.r * 0.45) continue;
        s = 0.75 + rand() * 0.8;
        var mh = groundH(p.x, p.z);
        var mri = riverInfo(p.x, p.z);
        if (mh < 0.4 || inLake(p.x, p.z) || groundSlope(p.x, p.z) > 1.1 ||
            trailDist(p.x, p.z) < s + 6 ||
            Math.hypot(p.x - SPAWN.x, p.z - SPAWN.z) < 60 ||
            (mri && !mri.dry && mri.dist < 8)) continue;
        addRock(p.x, p.z, s);
        stoneStats.mediumRocks++;
        mediumCount--;
      }
      var screeCount = 42 + Math.floor(rand() * 48);
      for (i = 0; i < screeCount * 5 && screeCount > 0; i++) {
        p = stoneFieldPoint(field);
        if (rand() < p.r * 0.55) continue;
        var sh = groundH(p.x, p.z);
        var sri = riverInfo(p.x, p.z);
        if (sh < 0.25 || inLake(p.x, p.z) || trailDist(p.x, p.z) < 4.5 ||
            Math.hypot(p.x - SPAWN.x, p.z - SPAWN.z) < 42 ||
            (sri && !sri.dry && sri.dist < 6.5)) continue;
        s = 0.16 + rand() * rand() * 0.58;
        if (!siteTaken(p.x, p.z, 1)) addInstance("rock", p.x, groundBaseY(p.x, p.z, s * 0.6) + s * 0.14,
          p.z, qEuler(rand() * 3, rand() * 3, rand() * 3),
          s * (0.85 + rand() * 0.6), s * (0.55 + rand() * 0.45),
          s * (0.85 + rand() * 0.6),
          Math.hypot(p.x - VOLCANO.x, p.z - VOLCANO.z) < VOLCANO.r
            ? pick(BASALT_COLS) : pick(ROCK_COLS));
        stoneStats.scree++;
        screeCount--;
      }
    });
    /* Extra lone boulders in rocky country between the fields. */
    var scatterTarget = config.areaCount(120);
    var placed = 0;
    for (var j = 0; j < scatterTarget * 46 && placed < scatterTarget; j++) {
      var a2 = rand() * Math.PI * 2;
      var d2 = Math.sqrt(rand()) * 0.985;
      var x2 = Math.cos(a2) * coastRadius(a2) * d2;
      var z2 = Math.sin(a2) * coastRadius(a2) * d2;
      var h2 = groundH(x2, z2), slope2 = groundSlope(x2, z2);
      var ri2 = riverInfo(x2, z2);
      var accept = 0.10 + slope2 * 0.55 + (h2 > H(45) ? 0.28 : 0) +
        (d2 > 0.92 && slope2 > 0.16 ? 0.30 : 0) +
        (ri2 && ri2.dist >= 16 && ri2.dist < 110 ? 0.30 : 0) +
        (moisture(x2, z2) < -0.2 ? 0.16 : 0);
      if (rand() > Math.min(0.95, accept)) continue;
      var s2 = 1.45 + rand() * 1.8 + (h2 > H(70) ? rand() * 0.6 : 0);
      if (stoneBoulderSpot(x2, z2, s2, 5)) {
        addBoulder(x2, z2, s2);
        stoneStats.scatterBoulders++;
        placed++;
      }
    }
    /* A little scree on both sides of the starting beach, keeping
       the spawn itself and the trails completely clear. */
    for (var k = 0; k < 240; k++) {
      var side = rand() < 0.5 ? -1 : 1;
      var bx = SPAWN.x + side * (30 + rand() * 52);
      var bz = SPAWN.z - (26 + rand() * 118);
      if (groundH(bx, bz) < 0.5 || trailDist(bx, bz) < 6 ||
          Math.hypot(bx - SPAWN.x, bz - SPAWN.z) < 30) continue;
      var bs = 0.18 + rand() * rand() * 0.62;
      if (!siteTaken(bx, bz, 1)) addInstance("rock", bx, groundBaseY(bx, bz, bs * 0.6) + bs * 0.14, bz,
        qEuler(rand() * 3, rand() * 3, rand() * 3),
        bs * (0.85 + rand() * 0.6), bs * (0.55 + rand() * 0.45),
        bs * (0.85 + rand() * 0.6), pick(ROCK_COLS));
      stoneStats.scree++;
    }
  });
})();

/* ================= Meadow: grass, flowers, plants =================
   Detailed plant cards only around the player, wrapping with movement. Flowers grow in species-specific patches with moisture/height bands. */
var meadowRng = mulberry(20261223);
var windTime = { value: 0 }, windForce = { value: 1 };
/* cards: upright plant cards are lit like the ground on both sides. */
function addWind(material, strength, height, cards) {
  var before = material.onBeforeCompile, beforeKey = material.customProgramCacheKey;
  material.onBeforeCompile = function (shader, renderer) {
    before.call(material, shader, renderer);
    shader.uniforms.uWindTime = windTime;
    shader.uniforms.uWindForce = windForce;
    shader.uniforms.uWindStrength = { value: strength * (reducedMotion ? 0.35 : 1) };
    shader.uniforms.uWindHeight = { value: height };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>",
        "#include <common>\nuniform float uWindTime;\nuniform float uWindForce;\nuniform float uWindStrength;\nuniform float uWindHeight;")
      .replace("#include <begin_vertex>", [
        "#include <begin_vertex>",
        "#ifdef USE_INSTANCING",
        "vec2 windPos = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);",
        "float windSway = sin(uWindTime * 1.9 + windPos.x * 0.32 + windPos.y * 0.26)" +
          " + 0.55 * sin(uWindTime * 3.9 + windPos.x * 0.85 - windPos.y * 0.6);",
        "float windBend = (position.y * position.y) / uWindHeight * uWindStrength * uWindForce;",
        "/* Strong wind also holds them bent to one side. */",
        "windSway += max(uWindForce - 1.0, 0.0) * 0.55;",
        "transformed.x += windSway * windBend;",
        "transformed.z += windSway * windBend * 0.55;",
        "#endif"
      ].join("\n"));
    if (cards) {
      /* Three.js flips normals on back faces, which lit them from below. */
      shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>",
        "#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);");
    }
  };
  material.customProgramCacheKey = function () { return beforeKey.call(material) + "+wind-" + strength + (cards ? "-cards" : ""); };
  return material;
}
/* Canopies, fronds and pines sway slightly in the wind. */
addWind(PARTS.canopy.material, 0.030, 1.0);
addWind(PARTS.canopy.lods[0].material, 0.030, 1.0);
addWind(PARTS.canopy.lods[1].material, 0.030, 1.0);
addWind(PARTS.canopyBirch.material, 0.045, 1.0);
addWind(PARTS.canopyBirch.lods[0].material, 0.045, 1.0);
addWind(PARTS.canopyBirch.lods[1].material, 0.045, 1.0);
addWind(PARTS.canopyWillow.material, 0.050, 1.0);
addWind(PARTS.canopyWillow.lods[0].material, 0.050, 1.0);
addWind(PARTS.canopyWillow.lods[1].material, 0.050, 1.0);
addWind(PARTS.canopyBig.material, 0.012, 1.0);
addWind(PARTS.canopyBig.lods[0].material, 0.012, 1.0);
addWind(PARTS.shrub.material, 0.036, 1.0);
addWind(PARTS.frond.material, 0.055, 0.85);
addWind(PARTS.frond.lods[0].material, 0.055, 0.85);
addWind(PARTS.reed.material, 0.045, 1.7, true);
addWind(PARTS.pine.material, 0.020, 1.0);
addWind(PARTS.pine.lods[0].material, 0.020, 1.0);
addWind(PARTS.pine.lods[1].material, 0.020, 1.0);

/* ================= Tree occlusion fading =================
   Trees between the camera and the player fade to about 30% opacity so
   the player stays visible in dense forest; every other tree stays fully
   opaque. Fading is a per-instance alpha (aFade) rendered as an ordered
   dither discard: the materials stay in the opaque pass with correct
   depth writing, so faded trees never hide the player through the depth
   buffer and there is no transparent sorting to flicker. Non-instanced
   trees (landmark giant, planted apple trees) fade through a uFade
   uniform on their own materials instead. */
var FADE_PARTS = { trunk: 1, pineTrunk: 1, palmTrunk: 1, birchTrunk: 1, birchBranch: 1, canopyBirch: 1, canopyWillow: 1, branch: 1, canopy: 1, canopyBig: 1, pine: 1, frond: 1, shrub: 1 };
var FADE_MIN = 0.30;
/* Which screen-door cells each level of detail keeps: neighbours are exact
   complements, so a blending tree never shows holes. */
var LOD_KEEP = {
  near: "cell >= vLod.x", rest: "cell < vLod.x",
  mid: "cell < vLod.x && cell >= vLod.y", far: "cell < vLod.y"
};
function addTreeFade(material, role) {
  role = role || "near";
  var uniform = { value: 1 };
  material.userData.fadeUniform = uniform;
  var prevCompile = material.onBeforeCompile;
  var prevKey = material.customProgramCacheKey;
  material.onBeforeCompile = function (shader, renderer) {
    if (prevCompile) prevCompile(shader, renderer);
    shader.uniforms.uFade = uniform;
    shader.uniforms.uLodNear = TREE_LOD.near;
    shader.uniforms.uLodFar = TREE_LOD.far;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>",
        "#include <common>\nattribute float aFade;\nuniform float uFade;\nuniform vec2 uLodNear, uLodFar;\nvarying float vFade;\nvarying vec2 vLod;")
      .replace("#include <begin_vertex>", [
        "#include <begin_vertex>",
        "#ifdef USE_INSTANCING",
        "vFade = aFade;",
        "float lodDist = distance(instanceMatrix[3].xz, cameraPosition.xz);",
        "vLod = vec2(smoothstep(uLodNear.x, uLodNear.y, lodDist), smoothstep(uLodFar.x, uLodFar.y, lodDist));",
        "/* Fold up trees that this level does not draw at all. */",
        "{ bool drawn = false; float cell = 0.001;",
        "  drawn = drawn || (" + LOD_KEEP[role] + "); cell = 0.5; drawn = drawn || (" + LOD_KEEP[role] + ");",
        "  cell = 0.999; drawn = drawn || (" + LOD_KEEP[role] + ");",
        "  if (!drawn) transformed *= 0.0; }",
        "#else",
        "vFade = uFade;",
        "#endif"
      ].join("\n"));
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vFade;\nvarying vec2 vLod;")
      .replace("#include <color_fragment>", [
        "#include <color_fragment>",
        "if (vFade < 0.999) {",
        "  vec2 fp = mod(gl_FragCoord.xy, 4.0);",
        "  float fth = (mod(fp.x, 2.0) * 8.0 + mod(fp.y, 2.0) * 4.0",
        "    + floor(fp.x / 2.0) * 2.0 + floor(fp.y / 2.0)) / 16.0;",
        "  if (vFade <= fth) discard;",
        "}",
        "#ifdef USE_INSTANCING",
        "{ float cell = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));",
        "  if (!(" + LOD_KEEP[role] + ")) discard; }",
        "#endif"
      ].join("\n"));
  };
  material.customProgramCacheKey = function () {
    return (prevKey ? prevKey.call(material) : "") + "+tree-fade-" + role;
  };
  return uniform;
}
/* Parts share materials: patch each material once. */
(function () {
  var done = new Set();
  Object.keys(FADE_PARTS).forEach(function (part) {
    [{ role: "near", material: PARTS[part].material }].concat(PARTS[part].lods).forEach(function (lod) {
      if (!done.has(lod.material)) { done.add(lod.material); addTreeFade(lod.material, lod.role); }
    });
  });
})();
/* Give an InstancedMesh its own geometry clone carrying the aFade
   attribute (the shared part geometry cannot hold per-mesh counts). */
function ensureFadeAttribute(mesh, count, part) {
  mesh.userData.wood = /trunk|branch/i.test(part);
  mesh.geometry = sharedGeometry(mesh.geometry);
  var values = new Float32Array(count).fill(1);
  var attr = new THREE.InstancedBufferAttribute(values, 1);
  attr.setUsage(THREE.DynamicDrawUsage);
  mesh.geometry.setAttribute("aFade", attr);
  mesh.userData.fadeAttr = attr;
  attr.owner = mesh;
  return attr;
}
/* Non-instanced fadeable trees: {uniforms, current, fixed|positions}. */
var fadeUniformTrees = [];
function registerFadeUniformTree(uniforms, fixed, positions) {
  fadeUniformTrees.push({
    uniforms: uniforms, current: 1, fixed: fixed || null,
    positions: positions || null
  });
}
/* Closest points between the sight segment A-B and a tree axis C-D. */
function segmentTreeDistance(ax, ay, az, bx, by, bz, cx, cy, cz, dy) {
  var abx = bx - ax, aby = by - ay, abz = bz - az;
  var acx = ax - cx, acy = ay - cy, acz = az - cz;
  var abLen2 = abx * abx + aby * aby + abz * abz || 1e-6;
  var t = 0, u = 0, i;
  for (i = 0; i < 3; i++) {
    // Closest point on the tree axis (vertical, height dy) to sight point.
    u = clamp((ay + aby * t - cy) / dy, 0, 1);
    // Closest point on the sight segment to that axis point.
    t = clamp(-(acx * abx + (acy - u * dy) * aby + acz * abz) / abLen2, 0, 1);
  }
  u = clamp((ay + aby * t - cy) / dy, 0, 1);
  var px = ax + abx * t - cx;
  var py = ay + aby * t - (cy + u * dy);
  var pz = az + abz * t - cz;
  return { dist: Math.hypot(px, py, pz), t: t, u: u };
}
/* Fade target (FADE_MIN..1) for one tree spec against the sight line. */
function treeFadeTarget(spec, ax, ay, az, bx, by, bz) {
  var hit = segmentTreeDistance(ax, ay, az, bx, by, bz,
    spec.x, spec.baseY, spec.z, spec.height);
  var blend = smooth(spec.crownStart - 0.15, spec.crownStart + 0.2, hit.u);
  var radius = spec.trunkR + (spec.crownR - spec.trunkR) * blend;
  if (hit.u > 0.9) radius *= 1 - 0.45 * (hit.u - 0.9) / 0.1;
  radius = Math.max(radius, Math.min(0.85, spec.height * 0.22));
  // A tree right at the camera fills the screen even off the sight line.
  var camDist = Math.hypot(spec.x - ax, spec.z - az);
  if (camDist < 3 && hit.t < 0.5) return FADE_MIN;
  // Behind the player: leave opaque unless the crown covers the player.
  if (hit.t > 0.97 && hit.dist > radius * 0.5) return 1;
  var f = smooth(radius * 0.8, radius * 1.35, hit.dist);
  return FADE_MIN + (1 - FADE_MIN) * f;
}
function detailedTreeFadeSpec(tree) {
  if (tree.fadeSpec) return tree.fadeSpec;
  var s = tree.s;
  var crownR = tree.type === "palm" ? 3.4 * s
    : tree.type === "pine" ? 1.95 * s
    : tree.type === "fruit" || tree.type === "apple" ? tree.crownR : 2.7 * s;
  tree.fadeSpec = {
    x: tree.x, z: tree.z, baseY: groundH(tree.x, tree.z),
    height: Math.max(tree.height, 2), crownR: crownR,
    trunkR: 0.7 * s,
    crownStart: tree.type === "palm" ? 0.78
      : tree.type === "pine" ? 0.16 : 0.48
  };
  return tree.fadeSpec;
}
function streamedTreeFadeSpec(entry) {
  if (entry.fadeSpec) return entry.fadeSpec;
  entry.fadeSpec = {
    x: entry.x, z: entry.z, baseY: entry.y, height: entry.height,
    crownR: (entry.pine ? 0.26 : 0.47) * entry.height,
    trunkR: 0.11 * entry.height,
    crownStart: entry.pine ? 0.16 : 0.48
  };
  return entry.fadeSpec;
}
var fadeDirtyAttrs = new Set();
function applyTreeFade(tree, value) {
  var list = tree.streamed ? (tree.parts || []) : (tree.entries || []);
  list.forEach(function (part) {
    var attr = part.mesh && part.mesh.userData.fadeAttr;
    if (!attr) return;
    /* Whoever climbs a tree must not seem to hang in the air. */
    attr.array[part.index] = tree !== climbedTree ? value : part.mesh.userData.wood ? 1 : Math.max(value, 0.55);
    fadeDirtyAttrs.add(attr);
  });
}
var climbedTree = null;
/** The tree someone is climbing, or null. */
function setClimbedTree(tree) {
  var before = climbedTree;
  if (tree === before) return;
  climbedTree = tree;
  [before, tree].forEach(function (t) { if (t && fadedTrees.has(t)) applyTreeFade(t, fadedTrees.get(t)); });
}
var fadedTrees = new Map();   // tree/entry -> current fade value
var fadeTargets = new Map(), fadeKeys = new Set();
var fadeSearchTimer = 0;
function updateTreeFading(dt) {
  if (!camera || typeof S === "undefined" || !S) return;
  setClimbedTree(climbing.climb && climbing.climb.tree);
  var ax = camera.position.x, ay = camera.position.y, az = camera.position.z;
  var bx = S.px, by = S.py + 1.35, bz = S.pz;
  fadeSearchTimer -= dt;
  var searching = fadeSearchTimer <= 0;
  if (searching) fadeSearchTimer = 0.05;
  var targets = fadeTargets;
  if (searching) targets.clear();
  function consider(tree, spec) {
    if (tree.felled) return;
    var target = treeFadeTarget(spec, ax, ay, az, bx, by, bz);
    if (target < 0.999) targets.set(tree, target);
  }
  if (searching) {
  // Detailed trees near the sight segment (grid cells around its bounds).
  var pad = 30;
  var gx0 = Math.floor((Math.min(ax, bx) - pad) / 40);
  var gx1 = Math.floor((Math.max(ax, bx) + pad) / 40);
  var gz0 = Math.floor((Math.min(az, bz) - pad) / 40);
  var gz1 = Math.floor((Math.max(az, bz) + pad) / 40);
  for (var gx = gx0; gx <= gx1; gx++) {
    for (var gz = gz0; gz <= gz1; gz++) {
      var cell = treeGrid[gx + "," + gz];
      if (!cell) continue;
      for (var i = 0; i < cell.length; i++) {
        consider(cell[i], detailedTreeFadeSpec(cell[i]));
      }
    }
  }
  // Streamed forest trees around the segment midpoint.
  if (typeof forestStreamer !== "undefined" && forestStreamer) {
    var midX = (ax + bx) / 2, midZ = (az + bz) / 2;
    var reach = Math.hypot(bx - ax, bz - az) / 2 + 12;
    forestStreamer.entriesNear(midX, midZ, reach).forEach(function (entry) {
      consider(entry, streamedTreeFadeSpec(entry));
    });
  }
  }
  // Smooth every fading/restoring tree toward its target; no popping.
  var step = 1 - Math.exp(-dt * 6.5);
  fadeKeys.clear();
  fadedTrees.forEach(function (v, tree) { fadeKeys.add(tree); });
  targets.forEach(function (v, tree) { fadeKeys.add(tree); });
  fadeKeys.forEach(function (tree) {
    var current = fadedTrees.has(tree) ? fadedTrees.get(tree) : 1;
    var target = targets.has(tree) ? targets.get(tree) : 1;
    var next = current + (target - current) * step;
    if (Math.abs(next - target) < 0.01) next = target;
    if (next !== current) applyTreeFade(tree, next);
    if (next >= 1) fadedTrees.delete(tree);
    else fadedTrees.set(tree, next);
  });
  // Non-instanced trees fade through their material uniforms.
  fadeUniformTrees.forEach(function (item) {
    var target = 1;
    var specs = item.fixed ? [item.fixed]
      : (item.positions ? item.positions() : []);
    specs.forEach(function (spec) {
      target = Math.min(target, treeFadeTarget(spec, ax, ay, az, bx, by, bz));
    });
    var next = item.current + (target - item.current) * step;
    if (Math.abs(next - target) < 0.01) next = target;
    item.current = next;
    item.uniforms.forEach(function (uniform) { uniform.value = next; });
  });
  fadeDirtyAttrs.forEach(function (attr) { attr.needsUpdate = attr.owner.userData.changed = true; });
  fadeDirtyAttrs.clear();
}
function plantCanvas(w, h) {
  var cv = document.createElement("canvas"); cv.width = w; cv.height = h; return cv;
}
function finishPlantTex(cv) {
  var t = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
var groundSets = [], lastGroundX = 1e9, lastGroundZ = 1e9;
function addGroundSet(cfg) {
  if (softwareRenderer) cfg = Object.assign({}, cfg, { count: Math.ceil(cfg.count * 0.25) });
  var geometry = IA.Undergrowth.geometry(THREE, cfg.kind, leafSheet && IA.PhotoScans.leafUv);
  var material = geometry.attributes.uv ? sheetMaterial() : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  addWind(material, cfg.wind, cfg.h, true);
  /* One mesh for each quarter around the player: what lies behind the camera
     is then not drawn at all. */
  var quarters = [0, 1, 2, 3].map(function () {
    var inst = new THREE.InstancedMesh(geometry, material, cfg.count);
    inst.receiveShadow = true;
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    inst.setColorAt(0, _tmpColor.setRGB(1, 1, 1));
    inst.boundingSphere = new THREE.Sphere();
    inst.count = 0;
    scene.add(inst);
    return { inst: inst, box: new THREE.Box3() };
  });
  var items = [];
  for (var i = 0; i < cfg.count; i++) {
    /* Denser near the player, thinner at the wrap-field edge. */
    var v = 0.86 + meadowRng() * 0.24;
    items.push({
      ox: ((meadowRng() + meadowRng() + meadowRng()) / 1.5 - 1) * cfg.r,
      oz: ((meadowRng() + meadowRng() + meadowRng()) / 1.5 - 1) * cfg.r,
      s: cfg.sMin + meadowRng() * (cfg.sMax - cfg.sMin),
      rot: meadowRng() * Math.PI * 2,
      tint: [v, v * (0.97 + meadowRng() * 0.05), v]
    });
  }
  groundSets.push({ cfg: cfg, quarters: quarters, items: items });
}
await loadStep(66, "Wiesen, Blumen und hohes Gras …");
(function plantMeadow() {
  addGroundSet({ kind: "straw", count: 460, r: 70, h: 1.15,
    wind: 0.13, sMin: 0.8, sMax: 1.3, hMin: 2.6, hMax: H(72), moistMin: -9, moistMax: 0.05,
    patchScale: 0.02, patchThresh: 0.05, patchOff: 11.7, riverMin: 7, volcMin: D(380),
    tintByGround: true, maxSlope: 0.9 });
  addGroundSet({ kind: "daisy", count: 560, r: 64, h: 0.62,
    wind: 0.05, sMin: 0.85, sMax: 1.42, hMin: 2.7, hMax: H(80), moistMin: -0.55, moistMax: 9,
    patchScale: 0.021, patchThresh: 0.12, patchOff: 21.3, riverMin: 7, volcMin: D(380), maxSlope: 0.85 });
  addGroundSet({ kind: "poppy", count: 420, r: 64, h: 0.66,
    wind: 0.05, sMin: 0.85, sMax: 1.42, hMin: 2.7, hMax: H(64), moistMin: -0.75, moistMax: 0.45,
    patchScale: 0.02, patchThresh: 0.18, patchOff: 31.9, riverMin: 7, volcMin: D(380), maxSlope: 0.85 });
  addGroundSet({ kind: "cornflower", count: 460, r: 64, h: 0.62,
    wind: 0.05, sMin: 0.85, sMax: 1.42, hMin: 2.7, hMax: H(76), moistMin: -0.5, moistMax: 0.6,
    patchScale: 0.02, patchThresh: 0.16, patchOff: 41.2, riverMin: 7, volcMin: D(380), maxSlope: 0.85 });
  addGroundSet({ kind: "buttercup", count: 620, r: 64, h: 0.55,
    wind: 0.05, sMin: 0.85, sMax: 1.42, hMin: 2.7, hMax: H(108), moistMin: -0.15, moistMax: 9,
    patchScale: 0.021, patchThresh: 0.05, patchOff: 51.6, riverMin: 5, volcMin: D(380), maxSlope: 0.85 });
  addGroundSet({ kind: "lavender", count: 300, r: 64, h: 0.72,
    wind: 0.06, sMin: 0.85, sMax: 1.42, hMin: 3, hMax: H(70), moistMin: -0.9, moistMax: 0.1,
    patchScale: 0.02, patchThresh: 0.22, patchOff: 61.4, riverMin: 8, volcMin: D(380), maxSlope: 0.85 });
  addGroundSet({ kind: "clover", count: 300, r: 42, h: 0.42,
    wind: 0.03, sMin: 0.8, sMax: 1.3, hMin: 2.6, hMax: H(78), moistMin: -0.2, moistMax: 9,
    patchScale: 0.022, patchThresh: -0.05, patchOff: 71.8, riverMin: 6, volcMin: D(380), maxSlope: 0.9 });
  addGroundSet({ kind: "fern", count: 420, r: 66, h: 0.85,
    wind: 0.07, sMin: 0.8, sMax: 1.35, hMin: 2.6, hMax: H(82), moistMin: 0.05, moistMax: 9,
    patchScale: 0.02, patchThresh: 0.0, patchOff: 81.5, riverMin: 3.5, volcMin: D(380), maxSlope: 1.0 });
  /* Forest floor. */
  addGroundSet({ kind: "fern", count: 620, r: 52, h: 0.85,
    wind: 0.05, sMin: 1.15, sMax: 2.0, hMin: 3, hMax: H(100), moistMin: -0.35, moistMax: 9,
    patchScale: 0.035, patchThresh: -0.15, patchOff: 87.7, riverMin: 3.5, volcMin: D(380), maxSlope: 1.0, forestMin: 0.3 });
  addGroundSet({ kind: "broadleaf", count: 1500, r: 46, h: 0.7,
    wind: 0.05, sMin: 0.9, sMax: 1.9, hMin: 3, hMax: H(92), moistMin: -0.45, moistMax: 9,
    patchScale: 0.041, patchThresh: -0.22, patchOff: 133.1, riverMin: 3.5, volcMin: D(380), maxSlope: 1.0, forestMin: 0.22 });
  addGroundSet({ kind: "sapling", count: 420, r: 56, h: 1.4,
    wind: 0.05, sMin: 0.6, sMax: 1.5, hMin: 3, hMax: H(100), moistMin: -0.6, moistMax: 9,
    patchScale: 0.05, patchThresh: -0.2, patchOff: 151.9, riverMin: 5, volcMin: D(380), maxSlope: 0.9, forestMin: 0.25 });
  /* Under water; s is limited so that nothing sticks out. */
  addGroundSet({ kind: "seagrass", count: 2600, r: 40, h: 1, wind: 0.16, sMin: 0.5, sMax: 1.1, water: [0.7, 9], sea: true,
    patchScale: 0.045, patchThresh: 0.0, patchOff: 171.3, maxSlope: 1.0 });
  addGroundSet({ kind: "kelp", count: 360, r: 46, h: 1, wind: 0.10, sMin: 1.6, sMax: 4.2, water: [2.2, 16], sea: true,
    patchScale: 0.03, patchThresh: 0.12, patchOff: 191.7, maxSlope: 1.6 });
  addGroundSet({ kind: "pondweed", count: 700, r: 38, h: 1, wind: 0.10, sMin: 0.5, sMax: 1.5, water: [0.5, 8], sea: false,
    patchScale: 0.05, patchThresh: -0.12, patchOff: 211.9, maxSlope: 1.0 });
  /* Mushrooms are the pickable forage varieties (dense forest only),
     not decoration - see forage.js. */
  addGroundSet({ kind: "twigs", count: 260, r: 54, h: 0.3,
    wind: 0, sMin: 1.3, sMax: 2.4, hMin: 3, hMax: H(108), moistMin: -9, moistMax: 9,
    patchScale: 0.03, patchThresh: -0.4, patchOff: 97.1, riverMin: 5, volcMin: D(380), maxSlope: 0.7, forestMin: 0.25 });
  addGroundSet({ kind: "dandelion", count: 420, r: 52, h: 0.3,
    wind: 0.03, sMin: 0.9, sMax: 1.4, hMin: 2.7, hMax: H(90), moistMin: -0.4, moistMax: 9,
    patchScale: 0.024, patchThresh: 0.02, patchOff: 233.7, riverMin: 6, volcMin: D(380), maxSlope: 0.8 });
  /* What grows on mud, morass and bog. */
  IA.SoftGround.PLANTS.forEach(addGroundSet);
})();
function refreshLocalGround(px, pz) {
  lastGroundX = px; lastGroundZ = pz;
  groundQueue = null;
  var clearings = buildingClearings(), cover = {};
  groundSets.forEach(function (set) { refreshGroundSet(set, px, pz, clearings, cover); });
}
var groundQueue = null, _softAt = {};
/** The same spread over some frames, kind by kind: plants keep their places, so nobody sees it. */
function followLocalGround(px, pz) {
  var away = Math.hypot(px - lastGroundX, pz - lastGroundZ);
  if (away > 40) { refreshLocalGround(px, pz); return; }
  if (!groundQueue && away > 7) {
    lastGroundX = px; lastGroundZ = pz;
    groundQueue = { sets: groundSets.slice(), x: px, z: pz, clearings: buildingClearings(), cover: {} };
  }
  if (!groundQueue) return;
  var q = groundQueue, until = performance.now() + 1.2;
  while (q.sets.length && performance.now() < until) refreshGroundSet(q.sets.shift(), q.x, q.z, q.clearings, q.cover);
  if (!q.sets.length) groundQueue = null;
}
function refreshGroundSet(set, px, pz, clearings, cover) {
  var cfg = set.cfg, period = cfg.r * 2;
  set.quarters.forEach(function (quarter) { quarter.inst.count = 0; quarter.box.makeEmpty(); });
  for (var i = 0; i < set.items.length; i++) {
    var t = set.items[i];
    var wx = t.ox + Math.round((px - t.ox) / period) * period;
    var wz = t.oz + Math.round((pz - t.oz) / period) * period;
    var dist = Math.hypot(wx - px, wz - pz);
    var s = 0, gy = 0;
    if (dist < cfg.r + 6) {
      var h = groundH(wx, wz), deep = waterDepthAt(wx, wz);
      if (cfg.water) {
        if (deep > cfg.water[0] && deep < cfg.water[1] && cfg.sea === (waterLevelAt(wx, wz) < 0.05) &&
            vnoise(wx * cfg.patchScale + cfg.patchOff, wz * cfg.patchScale + cfg.patchOff * 1.7) > cfg.patchThresh &&
            Math.abs(groundH(wx + 1.2, wz) - h) < cfg.maxSlope) {
          s = Math.min(t.s, deep * 0.8) * clamp((1 - dist / (cfg.r + 6)) * 3.2, 0.0001, 1);
          gy = h - 0.03;
          _tmpColor.fromArray(t.tint);
        }
      } else if (cfg.soft) {
        /* The first of the set stand wherever a little of the ground is theirs. */
        var share = 0;
        if (softGround && deep < 0.12) {
          softGround.at(wx, wz, _softAt);
          for (var id in cfg.soft) share += cfg.soft[id] * smooth(0.25, 0.7, _softAt[id]);
        }
        if ((i + 0.5) / set.items.length < share && Math.abs(groundH(wx + 1.2, wz) - h) < cfg.maxSlope && !(oldPaths && oldPaths.cover(wx, wz) > 0.2) &&
            !clearings.some(function (c) { return c.covers ? c.covers(wx, wz) : Math.hypot(c.x - wx, c.z - wz) < c.r; })) {
          s = t.s * clamp((1 - dist / (cfg.r + 6)) * 3.2, 0.0001, 1);
          gy = h - 0.03;
          _tmpColor.fromArray(t.tint);
        }
      } else if (deep < 0.02 && h > cfg.hMin && h < cfg.hMax) {
        var moist = moisture(wx, wz);
        var ri = riverInfo(wx, wz);
        var volc = Math.hypot(wx - VOLCANO.x, wz - VOLCANO.z);
        var patch = vnoise(wx * cfg.patchScale + cfg.patchOff,
          wz * cfg.patchScale + cfg.patchOff * 1.7);
        var slopeOK = !cfg.maxSlope ||
          Math.abs(groundH(wx + 1.2, wz) - h) < cfg.maxSlope;
        /* Only sparse dune grass patches on the beach. */
        var sandOK = h >= 2.7 || (cfg.sandPatch != null && patch > cfg.sandPatch);
        var inWreck = wrecks.some(function (w) { return Math.hypot(w.x - wx, w.z - wz) < 5.4; });
        var blocked = inWreck || clearings.some(function (c) {
          return c.covers ? c.covers(wx, wz) : Math.hypot(c.x - wx, c.z - wz) < c.r;
        });
        if (!blocked && softGround) { softGround.at(wx, wz, _softAt); blocked = Math.max(_softAt.mud, _softAt.mire, _softAt.bog, _softAt.gravel) > 0.45; }
        if (!blocked && cfg.forestMin) { sampleGround(wx, wz, cover); blocked = cover.forest < cfg.forestMin; }
        if (!blocked && moist > cfg.moistMin && moist < cfg.moistMax && patch > cfg.patchThresh &&
            volc > cfg.volcMin && slopeOK && sandOK &&
            !(ri && ri.dist < cfg.riverMin)) {
          s = t.s * clamp((1 - dist / (cfg.r + 6)) * 3.2, 0.0001, 1);
          if (h < 2.7) s *= 0.75;
          gy = h - 0.03;
          _tmpColor.fromArray(t.tint);
          if (cfg.tintByGround) {
            /* Lush green in moist hollows, straw-like in dry spots. */
            var dryness = clamp(0.5 - moist * 0.75, 0, 1);
            if (h < 2.7) dryness = Math.max(dryness, 0.85);
            if (h > 70) dryness = clamp(dryness + (h - 70) * 0.012, 0, 1);
            _tmpColor.setRGB(
              lerp(0.80, 1.28, dryness),
              lerp(1.02, 1.14, dryness),
              lerp(0.76, 0.60, dryness));
          }
        }
      }
    }
    if (!s) continue;
    _dummy.position.set(wx, gy, wz);
    _dummy.rotation.set(0, t.rot, 0);
    _dummy.scale.set(s, s, s);
    _dummy.updateMatrix();
    var quarter = set.quarters[(wx < px ? 0 : 1) + (wz < pz ? 0 : 2)];
    quarter.box.expandByPoint(_dummy.position);
    quarter.inst.setMatrixAt(quarter.inst.count, _dummy.matrix);
    quarter.inst.setColorAt(quarter.inst.count++, _tmpColor);
  }
  /* Only plants that really grow here are drawn. */
  set.quarters.forEach(function (quarter) {
    var inst = quarter.inst;
    inst.visible = inst.count > 0;
    if (!inst.visible) return;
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
  var gx = clamp((x + TERRAIN_SIZE / 2) / TERRAIN_STEP, 0, TERRAIN_SEG - 0.001), gz = clamp((z + TERRAIN_SIZE / 2) / TERRAIN_STEP, 0, TERRAIN_SEG - 0.001);
  var ix = Math.floor(gx), iz = Math.floor(gz), row = TERRAIN_SEG + 1, a = (iz * row + ix) * 3, b = a + row * 3, out = [];
  [groundColors, groundAttrs].forEach(function (values) {
    for (var k = 0; k < 3; k++) out.push(lerp(lerp(values[a + k], values[a + 3 + k], gx - ix), lerp(values[b + k], values[b + 3 + k], gx - ix), gz - iz));
  });
  return out;
}
/** The ground with the banks of the old paths. */
function bankedGroundH(x, z) { return oldPaths.groundAt(x, z); }
/* ================= Grass blades ================= */
/** Ground colour and cover between the terrain vertices. */
function sampleGround(x, z, out) {
  var fx = clamp((x + TERRAIN_SIZE / 2) / TERRAIN_STEP, 0, TERRAIN_SEG - 0.001);
  var fz = clamp((z + TERRAIN_SIZE / 2) / TERRAIN_STEP, 0, TERRAIN_SEG - 0.001);
  var ix = Math.floor(fx), iz = Math.floor(fz), row = TERRAIN_SEG + 1, a = (iz * row + ix) * 3, b = a + row * 3;
  fx -= ix; fz -= iz;
  function at(values, k) {
    return lerp(lerp(values[a + k], values[a + 3 + k], fx), lerp(values[b + k], values[b + 3 + k], fx), fz);
  }
  out.r = at(groundColors, 0); out.g = at(groundColors, 1); out.b = at(groundColors, 2);
  out.meadow = at(groundAttrs, 0); out.forest = at(groundAttrs, 2);
  /* Knee-high in some patches, short in others. */
  out.tall = smooth(-0.35, 0.6, vnoise(x * 0.045 + 3.1, z * 0.045 + 8.7));
  /* Marram grass in small clumps on the upper beach. */
  out.dune = 0;
  if (waterDepthAt(x, z) > 0.02 || nodeCells && nodeCovers(x, z) || places && places.bare(x, z) || rockNear(x, z, -0.6) || crags && crags.covers(x, z, groundH(x, z), 0.15) || bridgeNear(x, z, 0.1)) { out.meadow = 0; return; }
  if (at(groundAttrs, 1) > 0.3 && out.meadow < 0.6) {
    var h = groundH(x, z), ri = h > 3 ? riverInfo(x, z) : null;
    /* Clumps between the stones, thicker away from the middle of a trail. */
    if (ri) {
      out.dune = ri.dist < 5 || waterDepthAt(x, z) > 0 ? 0
        : smooth(0.35, 0.6, vnoise(x * 0.24 + 20, z * 0.24) + smooth(6, 22, ri.dist) * 0.7) * 0.8;
    } else if (h > 1.3 && h < 3) out.dune = smooth(0.42, 0.62, vnoise(x * 0.30 + 40, z * 0.30)) * smooth(-0.1, 0.4, vnoise(x * 0.03, z * 0.03 + 60));
  }
}
/* ================= Fields of tall grass ================= */
/**
 * How much tall grass belongs to a spot, 0..1: wide patches in open, gentle
 * country below the mountains, most of them near rivers and lakes.
 */
function tallGrassAt(x, z, cover) {
  var patch = vnoise(x * 0.0085 + 91.3, z * 0.0085 + 17.9) + 0.22 * vnoise(x * 0.05 + 5.7, z * 0.05 + 33.1);
  if (patch < -0.2) return 0;
  var h = groundH(x, z);
  if (h < 2.6 || h > H(80)) return 0;
  var ri = riverInfo(x, z), wet = ri && !ri.dry ? smooth(110, 30, ri.dist) : 0;
  LAKES.forEach(function (lk) { wet = Math.max(wet, smooth(80, 10, Math.hypot(x - lk.x, z - lk.z) - lk.r)); });
  var amount = smooth(0.22, 0.36, patch + wet * 0.4);
  if (amount <= 0) return 0;
  amount *= smooth(30, 60, Math.hypot(x - SPAWN.x, z - SPAWN.z)) * smooth(3, 8, trailDist(x, z)) * smooth(0.55, 0.3, groundSlope(x, z));
  if (amount <= 0 || siteTaken(x, z, 3) || Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r * 1.1) return 0;
  sampleGround(x, z, cover || (cover = {}));
  return amount * smooth(0.3, 0.7, cover.meadow) * smooth(0.45, 0.12, cover.forest);
}
/** 0 lush green .. 1 straw. */
function tallGrassDryness(x, z) {
  return clamp(0.55 - moisture(x, z) * 0.7 + 0.35 * vnoise(x * 0.02 + 8, z * 0.02 + 61), 0.05, 1);
}
var tallGrass = new IA.TallGrass(function (x, z) { return tallGrassAt(x, z); });
function buildingClearings() {
  if (!huts) return [];   // first planting happens before any building exists
  var list = huts.map(function (h) {
    return { x: h.x, z: h.z, r: Math.max(h.w, h.d), covers: function (x, z) { return home.hutInside(h, x, z, 0.35); } };
  });
  [[campfires, 1.6], [mats, 1.6], [beds, 1.5], [wells, 1.7], [cabinets, 1.0], [holes, 1.35]].forEach(function (kind) {
    kind[0].forEach(function (b) { list.push({ x: b.x, z: b.z, r: kind[1] }); });
  });
  workshops.each(function (b, kind) { list.push({ x: b.x, z: b.z, r: kind.grass }); });
  farm.cells.forEach(function (c) {
    var half = IA.Farm.CELL / 2 + 0.05;
    list.push({ x: c.x, z: c.z, r: half, covers: function (x, z) { return Math.abs(x - c.x) < half && Math.abs(z - c.z) < half; } });
  });
  if (parts) parts.footprints(function (x, z, covers) { list.push({ x: x, z: z, r: 2.4, covers: covers }); });
  /* Nothing is left standing where a trench runs. */
  if (trenches.size) list.push({ x: 0, z: 0, r: 1e9, covers: function (x, z) { return trenches.depthAt(x, z) > 0.04; } });
  return list;
}
var grassBuildings = 0;
function updateGrass() {
  /* One more building stands next to the player; other changes (loading,
     restarting) can be anywhere. */
  var now = everyBuilding().length + parts.version + farm.changes;
  var built = now === grassBuildings + 1;
  if (built) { grass.refresh(S.px, S.pz, 12); tallGrassView.refresh(S.px, S.pz, 12); }
  else if (now !== grassBuildings) { grass.refresh(); tallGrassView.refresh(); }
  if (now !== grassBuildings) { lastGroundX = 1e9; forage.refresh(); }   // replant the flowers too
  grassBuildings = now;
  /* One of the two plants per frame, so walking never costs both. */
  grass.update(S.px, S.py, S.pz, built);
  if (built || !grass.queued) tallGrassView.update(S.px, S.py, S.pz, built);
  else tallGrassView.follow(S.px, S.py, S.pz);
  farmView.update(S.px, S.pz, absHours());
}
/* No grass inside boats, buildings and camps. */
function grassClearings(x, z, r) {
  return wrecks.map(function (w) { return { x: w.x, z: w.z, r: 4.4 }; })
    .concat(buildingClearings()).filter(function (c) { return Math.hypot(c.x - x, c.z - z) < c.r + r; });
}
var grass = new IA.GroundCover.Grass(THREE, scene, {
  /* Little grows in the shade of tall grass. */
  sample: function (x, z, out) { sampleGround(x, z, out); if (out.meadow > 0) out.meadow *= (1 - 0.72 * tallGrassAt(x, z)) * (1 - 0.8 * oldPaths.cover(x, z)); },
  heightAt: bankedGroundH, wind: windTime, sway: reducedMotion ? 0.3 : 1,
  quality: atmosphere.quality, software: softwareRenderer, clearings: grassClearings
});
var tallGrassView = new IA.GroundCover.Grass(THREE, scene, {
  tallGrass: true, heightAt: bankedGroundH, wind: windTime, sway: reducedMotion ? 0.12 : 0.4,
  quality: atmosphere.quality, software: softwareRenderer, clearings: grassClearings,
  sample: function (x, z, out) {
    out.meadow = out.forest = out.dune = out.tall = 0;
    out.high = tallGrassAt(x, z);
    if (out.high) out.high *= 1 - oldPaths.cover(x, z);
    if (!out.high) return;
    out.grown = typeof S === "undefined" || !S ? 1 : tallGrass.grown(x, z, absHours());
    out.dry = tallGrassDryness(x, z);
  }
});

/* ================= Butterflies =================
   They flutter over meadows by day, seek flower patches and rest occasionally; at night they are gone. */
function wingTexture(hue, sat, light, edgeHue) {
  var cv = plantCanvas(128, 128), ctx = cv.getContext("2d"), i;
  function wingPath() {
    ctx.beginPath();
    ctx.moveTo(6, 64);
    ctx.bezierCurveTo(30, 14, 84, 2, 108, 16);
    ctx.bezierCurveTo(126, 27, 118, 56, 84, 63);
    ctx.bezierCurveTo(58, 68, 26, 68, 6, 64);
    ctx.moveTo(6, 64);
    ctx.bezierCurveTo(44, 62, 96, 68, 101, 92);
    ctx.bezierCurveTo(104, 114, 72, 127, 44, 119);
    ctx.bezierCurveTo(22, 112, 9, 88, 6, 64);
    ctx.closePath();
  }
  var grad = ctx.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, "hsl(" + hue + "," + sat + "%," + Math.max(light - 16, 10) + "%)");
  grad.addColorStop(0.55, "hsl(" + hue + "," + sat + "%," + light + "%)");
  grad.addColorStop(1, "hsl(" + (hue + 14) + "," + sat + "%," + (light + 12) + "%)");
  wingPath(); ctx.fillStyle = grad; ctx.fill();
  ctx.save(); wingPath(); ctx.clip();
  /* Veins from the body outward. */
  ctx.strokeStyle = "hsla(" + edgeHue + ",45%,16%,0.4)"; ctx.lineWidth = 2;
  [[104, 20], [112, 44], [92, 62], [96, 94], [66, 116]].forEach(function (pt) {
    ctx.beginPath(); ctx.moveTo(8, 64); ctx.lineTo(pt[0], pt[1]); ctx.stroke();
  });
  /* Bright patch inside. */
  var glow = ctx.createRadialGradient(38, 58, 2, 38, 58, 42);
  glow.addColorStop(0, "hsla(" + hue + ",90%,82%,0.55)");
  glow.addColorStop(1, "hsla(" + hue + ",90%,82%,0)");
  ctx.fillStyle = glow; ctx.fillRect(0, 0, 128, 128);
  ctx.restore();
  /* Dark rim with bright dots. */
  wingPath();
  ctx.strokeStyle = "hsl(" + edgeHue + ",45%,15%)"; ctx.lineWidth = 8; ctx.stroke();
  ctx.fillStyle = "hsla(48,70%,92%,0.95)";
  [[100, 24], [112, 42], [98, 58], [94, 88], [72, 112], [44, 114]].forEach(function (pt) {
    ctx.beginPath(); ctx.arc(pt[0], pt[1], 3.4, 0, Math.PI * 2); ctx.fill();
  });
  for (i = 0; i < 3; i++) {
    ctx.fillStyle = "hsla(" + edgeHue + ",50%,18%,0.5)";
    ctx.beginPath();
    ctx.arc(56 + i * 18, 34 + (i % 2) * 44, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  return finishPlantTex(cv);
}
var butterflies = [];
/**
 * Butterfly habitats are fixed flower-meadow areas, never the player.
 * A habitat score reuses the flower sets' own distribution rules
 * (species patch noise, moisture and height bands from plantMeadow),
 * so butterflies live exactly where the flowers grow - not in dense
 * forest, on the beach, on cliffs or over water. Habitats are found
 * deterministically per world grid cell and cached; the butterfly
 * pool is only streamed in for habitats near the player, each
 * butterfly stays in its home meadow, and leaving a meadow leaves
 * its butterflies behind.
 */
var FLOWER_PATCHES = [
  /* patchScale, patchThresh, patchOff, moistMin, moistMax, hMax */
  [0.021, 0.12, 21.3, -0.55, 9, 80],     /* daisy */
  [0.020, 0.18, 31.9, -0.75, 0.45, 64],  /* poppy */
  [0.020, 0.16, 41.2, -0.50, 0.60, 76],  /* cornflower */
  [0.021, 0.05, 51.6, -0.15, 9, 108],    /* buttercup */
  [0.020, 0.22, 61.4, -0.90, 0.10, 70],  /* lavender */
  [0.022, -0.05, 71.8, -0.20, 9, 78]     /* clover */
];
function flowerHabitatAt(x, z) {
  var h = groundH(x, z);
  if (h < 2.7 || h > H(82) || inLake(x, z)) return 0;
  if (groundSlope(x, z) > 0.85) return 0;
  if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < D(380)) return 0;
  var ri = riverInfo(x, z);
  if (ri && !ri.dry && ri.dist < 7) return 0;
  /* Dense forest has no flower meadow under the canopy. */
  if (terrain.forestMaskAt(x, z) > 0.55) return 0;
  var moist = moisture(x, z);
  var score = 0;
  for (var i = 0; i < FLOWER_PATCHES.length; i++) {
    var p = FLOWER_PATCHES[i];
    if (h > H(p[5]) || moist < p[3] || moist > p[4]) continue;
    var patch = vnoise(x * p[0] + p[2], z * p[0] + p[2] * 1.7);
    if (patch > p[1]) score += 0.35 + (patch - p[1]);
  }
  return score;
}
var HABITAT_CELL = 110;
var habitatCache = {};
function habitatsInCell(cx, cz) {
  var key = cx + "," + cz;
  if (habitatCache[key]) return habitatCache[key];
  /* Deterministic candidates inside this world cell. */
  var r = mulberry((cx * 374761393 + cz * 668265263) | 0);
  var found = [];
  for (var tries = 0; tries < 26 && found.length < 2; tries++) {
    var x = cx * HABITAT_CELL + r() * HABITAT_CELL;
    var z = cz * HABITAT_CELL + r() * HABITAT_CELL;
    var score = flowerHabitatAt(x, z);
    if (score < 0.55) continue;
    var tooClose = false;
    for (var i = 0; i < found.length; i++) {
      if (Math.hypot(x - found[i].x, z - found[i].z) < 46) tooClose = true;
    }
    if (tooClose) continue;
    found.push({
      key: key + ":" + found.length, x: x, z: z,
      radius: 20 + r() * 12, score: score
    });
  }
  habitatCache[key] = found;
  return found;
}
function habitatsNear(px, pz, radius) {
  var result = [];
  var c0x = Math.floor((px - radius) / HABITAT_CELL);
  var c1x = Math.floor((px + radius) / HABITAT_CELL);
  var c0z = Math.floor((pz - radius) / HABITAT_CELL);
  var c1z = Math.floor((pz + radius) / HABITAT_CELL);
  for (var cx = c0x; cx <= c1x; cx++) {
    for (var cz = c0z; cz <= c1z; cz++) {
      habitatsInCell(cx, cz).forEach(function (hab) {
        var d = Math.hypot(hab.x - px, hab.z - pz);
        if (d < radius) result.push({ hab: hab, dist: d });
      });
    }
  }
  result.sort(function (a, b) { return a.dist - b.dist; });
  return result;
}
/* Next flower spot inside the butterfly's own home meadow. */
function pickButterflyAnchor(b) {
  var hab = b.home;
  if (!hab) return;
  var best = null, bestScore = -1;
  for (var tries = 0; tries < 7; tries++) {
    var a = meadowRng() * Math.PI * 2;
    var r = Math.sqrt(meadowRng()) * hab.radius;
    var x = hab.x + Math.cos(a) * r, z = hab.z + Math.sin(a) * r;
    var score = flowerHabitatAt(x, z) + meadowRng() * 0.25;
    if (score > bestScore) { bestScore = score; best = { x: x, z: z }; }
  }
  var low = meadowRng() < 0.35;
  b.anchor.set(best.x,
    groundH(best.x, best.z) + (low ? 0.45 : 0.85 + meadowRng() * 1.4),
    best.z);
  b.low = low;
}
var butterflyStreamTimer = 0;
function streamButterflies() {
  /* Keep butterflies whose meadow is still in range; release the
     rest instead of letting them follow the player. */
  butterflies.forEach(function (b) {
    if (b.home && Math.hypot(b.home.x - S.px, b.home.z - S.pz) > 300) {
      b.home = null;
      b.g.visible = false;
    }
  });
  var near = habitatsNear(S.px, S.pz, 260);
  var perHabitat = {};
  butterflies.forEach(function (b) {
    if (b.home) perHabitat[b.home.key] = (perHabitat[b.home.key] || 0) + 1;
  });
  var idle = butterflies.filter(function (b) { return !b.home; });
  for (var i = 0; i < near.length && idle.length; i++) {
    var hab = near[i].hab;
    var want = Math.min(5, 2 + Math.round(hab.score * 2));
    while ((perHabitat[hab.key] || 0) < want && idle.length) {
      var b = idle.pop();
      b.home = hab;
      perHabitat[hab.key] = (perHabitat[hab.key] || 0) + 1;
      /* Local butterflies of this meadow: start inside it. Habitats
         stream in from 260 units away, long before the player
         arrives, so this never pops in next to the player. */
      pickButterflyAnchor(b);
      b.g.position.copy(b.anchor);
      b.g.position.x += (meadowRng() - 0.5) * 10;
      b.g.position.z += (meadowRng() - 0.5) * 10;
      b.g.position.y = groundH(b.g.position.x, b.g.position.z) + 1 + meadowRng();
      b.vel.set(0, 0, 0);
      b.rest = 0;
      b.timer = 2 + meadowRng() * 4;
    }
  }
}
(function makeButterflies() {
  var morphs = [
    wingTexture(28, 88, 52, 24),   /* Orange like a red admiral. */
    wingTexture(212, 78, 56, 228), /* Blue. */
    wingTexture(48, 82, 74, 36),   /* Yellow-white. */
    wingTexture(275, 58, 58, 262)  /* Violet. */
  ];
  var bodyMat = new THREE.MeshLambertMaterial({ color: 0x2e241c });
  var wingGeo = new THREE.PlaneGeometry(0.36, 0.36);
  wingGeo.translate(0.18, 0, 0);
  wingGeo.rotateX(-Math.PI / 2);
  var bodyGeo = new THREE.CylinderGeometry(0.02, 0.032, 0.36, 6);
  bodyGeo.rotateX(Math.PI / 2);
  var headGeo = new THREE.SphereGeometry(0.038, 8, 6);
  var antennaGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.17, 4);
  antennaGeo.translate(0, 0.085, 0);
  for (var i = 0; i < 30; i++) {
    var g = new THREE.Group();
    var wingMat = new THREE.MeshLambertMaterial({
      map: morphs[i % morphs.length], alphaTest: 0.45, side: THREE.DoubleSide
    });
    var lp = new THREE.Group(), rp = new THREE.Group();
    lp.add(new THREE.Mesh(wingGeo, wingMat));
    rp.add(new THREE.Mesh(wingGeo, wingMat));
    rp.scale.x = -1;
    var body = new THREE.Mesh(bodyGeo, bodyMat);
    var head = new THREE.Mesh(headGeo, bodyMat);
    head.position.set(0, 0.015, 0.2);
    var antL = new THREE.Mesh(antennaGeo, bodyMat);
    antL.position.set(0.02, 0.03, 0.22); antL.rotation.set(-0.9, 0, -0.45);
    var antR = new THREE.Mesh(antennaGeo, bodyMat);
    antR.position.set(-0.02, 0.03, 0.22); antR.rotation.set(-0.9, 0, 0.45);
    g.add(lp, rp, body, head, antL, antR);
    var scale = (1.3 + meadowRng() * 0.45) * 0.28;   // wingspan about 30 cm
    g.scale.set(scale, scale, scale);
    scene.add(g);
    var b = {
      g: g, lp: lp, rp: rp,
      vel: new THREE.Vector3(),
      anchor: new THREE.Vector3(), home: null, low: false, rest: 0,
      timer: meadowRng() * 4, phase: meadowRng() * 20,
      flapFreq: (16 + meadowRng() * 6) * (reducedMotion ? 0.55 : 1),
      yaw: meadowRng() * Math.PI * 2, bank: 0
    };
    /* No home meadow yet: streamed in by streamButterflies(). */
    g.visible = false;
    butterflies.push(b);
  }
})();
var _bfTarget = new THREE.Vector3(), _bfDesired = new THREE.Vector3();
function updateButterflies(dt, tNow) {
  var night = isNight();
  butterflyStreamTimer -= dt;
  if (butterflyStreamTimer <= 0) {
    butterflyStreamTimer = 1.5;
    streamButterflies();
  }
  for (var i = 0; i < butterflies.length; i++) {
    var b = butterflies[i];
    /* Only butterflies with a home meadow near the player exist;
       they never follow or teleport to the player. */
    b.g.visible = !night && !!b.home;
    if (night || !b.home) continue;
    var pos = b.g.position;
    var distAnchor = pos.distanceTo(b.anchor);
    b.timer -= dt;
    if (b.rest > 0) {
      b.rest -= dt;
      b.vel.multiplyScalar(Math.max(0, 1 - dt * 6));
      pos.y += (b.anchor.y - pos.y) * Math.min(1, dt * 5);
      if (b.rest <= 0) {
        pickButterflyAnchor(b);
        b.timer = 4 + meadowRng() * 5;
      }
    } else {
      if (b.timer <= 0 || distAnchor < 1.3) {
        if (b.low && distAnchor < 1.8) {
          b.rest = 1.1 + meadowRng() * 1.8;
        } else {
          pickButterflyAnchor(b);
          b.timer = 4 + meadowRng() * 5;
        }
      }
      /* Fluttering flight: target wobbles around the anchor. */
      _bfTarget.set(
        b.anchor.x + Math.sin(tNow * 0.9 + b.phase) * 1.7,
        b.anchor.y + Math.sin(tNow * 2.3 + b.phase * 2) * 0.35,
        b.anchor.z + Math.cos(tNow * 0.75 + b.phase * 1.4) * 1.7);
      var speed = clamp(distAnchor * 0.55, 0.9, 3.2);
      _bfDesired.copy(_bfTarget).sub(pos);
      var dl = _bfDesired.length() || 1;
      _bfDesired.multiplyScalar(speed / dl);
      b.vel.lerp(_bfDesired, Math.min(1, dt * 2.2));
      pos.addScaledVector(b.vel, dt);
      var groundY = groundH(pos.x, pos.z) + 0.35;
      if (pos.y < groundY) pos.y = groundY;
    }
    /* Flight direction, banking and wing beats with glides. */
    var hSpeed = Math.hypot(b.vel.x, b.vel.z);
    if (hSpeed > 0.25) {
      var targetYaw = Math.atan2(b.vel.x, b.vel.z);
      var diff = IA.MathUtils.turn(b.yaw, targetYaw);
      b.yaw += diff * Math.min(1, dt * 4.5);
      b.bank += (clamp(-diff * 1.1, -0.6, 0.6) - b.bank) * Math.min(1, dt * 3.5);
    }
    b.g.rotation.set(clamp(-b.vel.y * 0.16, -0.35, 0.35), b.yaw, b.bank);
    var flap;
    if (b.rest > 0) {
      flap = 0.18 + Math.sin(tNow * 3.2 + b.phase) * 0.22;
    } else {
      var glide = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(tNow * 0.55 + b.phase * 3), 1.5);
      flap = Math.sin(tNow * b.flapFreq + b.phase) * 0.95 * glide + 0.12;
    }
    b.lp.rotation.z = flap;
    b.rp.rotation.z = -flap;
  }
}

await loadStep(74, "Wracks und besondere Orte …");
/* ================= Wrecks and landmarks ================= */
var wrecks = [];   // no meadow plants grow through these
function makeWreck(x, z, rotY, seed) {
  var baseY = groundH(x, z), cos = Math.cos(rotY), sin = Math.sin(rotY);
  var g = IA.WreckModel.create(THREE, {
    seed: seed, sandMap: groundTex.sand,
    groundAt: function (lx, lz) {
      return groundH(x + lx * cos + lz * sin, z - lx * sin + lz * cos) - baseY;
    }
  });
  g.position.set(x, baseY, z);
  g.rotation.y = rotY;
  scene.add(g);
  function toWorld(lx, lz) { return { x: x + lx * cos + lz * sin, z: z - lx * sin + lz * cos }; }
  g.userData.colliders.forEach(function (c) {
    var a = toWorld(c.ax, c.az), b = toWorld(c.bx, c.bz);
    collisionGrid.addCapsule(a.x, a.z, b.x, b.z, c.r, { soft: c.soft, core: 0 });
  });
  wrecks.push({ x: x, z: z, group: g, floorAt: function (px, pz) {
    var dx = px - x, dz = pz - z;
    if (dx * dx + dz * dz > 36) return -Infinity;
    return baseY + g.userData.floorAt(dx * cos - dz * sin, dx * sin + dz * cos);
  } });
  return g;
}
/* Bow up the beach, torn side toward the starting point. */
makeWreck(SPAWN.x + 34, SPAWN.z + 20, 1.6, 7101);
(function secondWreck() {
  /* From the landmark straight out to the shore, bow toward the land. */
  var l = Math.hypot(NW_WRECK.x, NW_WRECK.z), dx = NW_WRECK.x / l, dz = NW_WRECK.z / l, d = 0;
  while (d < 110 && groundH(NW_WRECK.x + dx * d, NW_WRECK.z + dz * d) > 1.3) d += 0.5;
  makeWreck(NW_WRECK.x + dx * d, NW_WRECK.z + dz * d, Math.atan2(dz, -dx), 7102);
})();

var lighthouseLamp, lighthouseBeam;
(function landmarks() {
  var i, a, x, z;
  /* Stone circle in the east. */
  var sc = LANDMARKS[2];
  for (i = 0; i < 9; i++) {
    a = (i / 9) * Math.PI * 2;
    x = sc.x + Math.cos(a) * 17; z = sc.z + Math.sin(a) * 17;
    var stone = new THREE.Mesh(new THREE.BoxGeometry(2.6, 6.5 + (i % 3) * 1.3, 1.5),
      boulderMaterials()[i % boulderMaterials().length]);
    stone.position.set(x, groundBaseY(x, z, 1.3) + 2.75, z);
    stone.rotation.y = -a + Math.PI / 2;
    stone.rotation.z = (rng() - 0.5) * 0.1;
    stone.castShadow = true;
    scene.add(stone);
    addCollider(x, z, 1.7);
  }
  var altar = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.4, 3.4), boulderMaterials()[3]);
  altar.position.set(sc.x, groundBaseY(sc.x, sc.z, 2.4) + 0.55, sc.z);
  altar.castShadow = true;
  scene.add(altar);
  addCollider(sc.x, sc.z, 2.9);

  /* Landmark giant tree in the west: same construction as small trees, only huge. */
  var gt = LANDMARKS[4];
  var gy = groundBaseY(gt.x, gt.z, 6.4) - 0.3;
  var gBarkTex = treeTex.bark.clone();
  gBarkTex.repeat.set(4, 9);
  gBarkTex.needsUpdate = true;
  var gBarkMat = new THREE.MeshStandardMaterial({ map: gBarkTex, color: 0xb08a64, roughness: 1 });
  var gFadeUniforms = [addTreeFade(gBarkMat)];
  var gTrunk = new THREE.Mesh(treeGeo.trunk, gBarkMat);
  gTrunk.scale.set(22, 54, 22);
  gTrunk.position.set(gt.x, gy - 0.4, gt.z);
  gTrunk.castShadow = true;
  scene.add(gTrunk);
  addCollider(gt.x, gt.z, 6.7);
  /* Trunk end (with bend) as anchor for the main canopies. */
  var gTopX = gt.x + 0.06 * 22, gTopY = gy - 0.4 + 54;
  for (i = 0; i < 7; i++) {
    a = (i / 7) * Math.PI * 2 + rng() * 0.3;
    var blobRad = 16 + rng() * 8;
    var blobX = gTopX + Math.cos(a) * 17;
    var blobY = gy + 60 + rng() * 8;
    var blobZ = gt.z + Math.sin(a) * 17;
    var gBranch = new THREE.Mesh(treeGeo.branch, gBarkMat);
    var bFrom = new THREE.Vector3(gt.x + 0.06 * 0.49 * 22, gy + 37, gt.z);
    var bDir = new THREE.Vector3(blobX - bFrom.x, blobY - blobRad * 0.2 - bFrom.y, blobZ - bFrom.z);
    gBranch.position.copy(bFrom);
    gBranch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bDir.clone().normalize());
    gBranch.scale.set(22, bDir.length() * 1.15, 22);
    gBranch.castShadow = true;
    scene.add(gBranch);
    var blobMat = nature.leafMaterial(pick(LEAF_COLS));
    gFadeUniforms.push(addTreeFade(blobMat));
    var blob = new THREE.Mesh(treeGeo.canopyBig, blobMat);
    blob.position.set(blobX, blobY, blobZ);
    blob.scale.set(blobRad, blobRad * 0.82, blobRad);
    blob.rotation.set(rng() * 0.7, rng() * 3, rng() * 0.7);
    blob.castShadow = true;
    scene.add(blob);
  }
  var crownMat = nature.leafMaterial(0xd6ecba);
  gFadeUniforms.push(addTreeFade(crownMat));
  var crown = new THREE.Mesh(treeGeo.canopyBig, crownMat);
  crown.position.set(gTopX, gTopY + 23 * 0.82 * 0.55, gt.z);
  crown.scale.set(23, 23 * 0.82, 23);
  crown.castShadow = true;
  scene.add(crown);
  registerFadeUniformTree(gFadeUniforms, {
    x: gt.x, z: gt.z, baseY: gy, height: 80, crownR: 34, trunkR: 9,
    crownStart: 0.55
  });

  /* Summit: cairn and flag. */
  var pk = PEAKS[0];
  var py = groundBaseY(pk.x, pk.z, 1.6);
  for (i = 0; i < 4; i++) {
    var cairn = new THREE.Mesh(nature.geo.rock,
      boulderMaterials()[i % boulderMaterials().length]);
    cairn.scale.setScalar(1.5 - i * 0.28);
    cairn.position.set(pk.x, py + 0.7 + i * 1.15, pk.z);
    cairn.castShadow = true;
    scene.add(cairn);
  }
  var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 7.5, 7), mat(0x75543a, 1, true));
  pole.position.set(pk.x + 2.6, groundH(pk.x + 2.6, pk.z) + 3.55, pk.z);
  scene.add(pole);
  var flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0); flagShape.lineTo(3.4, -0.75); flagShape.lineTo(0, -1.6); flagShape.closePath();
  var flag = new THREE.Mesh(new THREE.ShapeGeometry(flagShape),
    new THREE.MeshStandardMaterial({ color: 0xd9534a, roughness: 0.9, side: THREE.DoubleSide }));
  flag.position.set(pk.x + 2.7, groundH(pk.x + 2.6, pk.z) + 7.15, pk.z);
  scene.add(flag);
  addCollider(pk.x, pk.z, 1.8);

  /* Lighthouse on the north coast. */
  var lh = LIGHTHOUSE;
  var ly = groundBaseY(lh.x, lh.z, 3.6) - 0.3;
  var tower = new THREE.Group();
  for (i = 0; i < 5; i++) {
    var band = new THREE.Mesh(
      new THREE.CylinderGeometry(3.1 - i * 0.28, 3.4 - i * 0.28, 8.6, 14),
      mat(i % 2 ? 0xd9534a : 0xf0e7d3, 0.85, true));
    band.position.y = 4.3 + i * 8.6;
    band.castShadow = true;
    tower.add(band);
  }
  var gallery = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 1.0, 14), mat(0x3a3f44, 0.8, true));
  gallery.position.y = 43.5;
  tower.add(gallery);
  lighthouseLamp = new THREE.Mesh(new THREE.SphereGeometry(1.9, 14, 11),
    new THREE.MeshBasicMaterial({ color: 0xffe9a8 }));
  lighthouseLamp.position.y = 46.2;
  tower.add(lighthouseLamp);
  var roof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 3.6, 12), mat(0x3a3f44, 0.85, true));
  roof.position.y = 49.6;
  roof.castShadow = true;
  tower.add(roof);
  lighthouseBeam = new THREE.Group();
  var beam = new THREE.Mesh(new THREE.ConeGeometry(9, 95, 14, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffedb5, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.rotation.z = Math.PI / 2;
  beam.position.x = 48;
  lighthouseBeam.add(beam);
  lighthouseBeam.position.y = 46.2;
  lighthouseBeam.visible = false;
  tower.add(lighthouseBeam);
  tower.position.set(lh.x, ly, lh.z);
  scene.add(tower);
  addCollider(lh.x, lh.z, 4.2);
})();

/* Volcano: lava lake in the crater, lava flow, smoke plume. */
var lavaMats = [], volcanoSmoke = null, volcanoEmbers = null, craterY = 0;
(function volcanoFX() {
  craterY = groundH(VOLCANO.x, VOLCANO.z);
  var lava = new THREE.Mesh(new THREE.CircleGeometry(VOLCANO.crater * 0.43, 26),
    new THREE.MeshBasicMaterial({ color: 0xff6a1e }));
  lava.rotation.x = -Math.PI / 2;
  lava.position.set(VOLCANO.x, craterY + 0.7, VOLCANO.z);
  scene.add(lava);
  lavaMats.push(lava.material);
  var lavaCore = new THREE.Mesh(new THREE.CircleGeometry(VOLCANO.crater * 0.25, 22),
    new THREE.MeshBasicMaterial({ color: 0xffc93e }));
  lavaCore.rotation.x = -Math.PI / 2;
  lavaCore.position.set(VOLCANO.x + 4, craterY + 0.95, VOLCANO.z - 3);
  scene.add(lavaCore);
  lavaMats.push(lavaCore.material);
  /* Lava flow ribbon following the slope. */
  function lavaRibbon(widthScale, yOff, color) {
    var pos = [], idx = [];
    var ang = 0.92, ca = Math.cos(ang), sa = Math.sin(ang);
    var steps = 26;
    for (var i = 0; i <= steps; i++) {
      var dist = D(92) + (i / steps) * D(345);
      var wig = Math.sin(dist * 0.021 / config.scale) * D(11);
      var cx = VOLCANO.x + ca * dist - sa * wig;
      var cz = VOLCANO.z + sa * dist + ca * wig;
      var w = (9.5 - (i / steps) * 5) * widthScale;
      var y = groundH(cx, cz) + yOff;
      pos.push(cx - sa * w, y, cz + ca * w);
      pos.push(cx + sa * w, y, cz - ca * w);
      if (i > 0) {
        var a = (i - 1) * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    var mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: color, side: THREE.DoubleSide }));
    mesh.renderOrder = 2;
    scene.add(mesh);
    return mesh;
  }
  lavaRibbon(1.9, 0.16, 0x2a2724);
  lavaMats.push(lavaRibbon(1.0, 0.34, 0xff6a1e).material);
  lavaMats.push(lavaRibbon(0.42, 0.48, 0xffd23e).material);
  /* Smoke plume and ember particles above the crater. */
  var sprite = glowTexture(0.55, 0.45);
  function makePoints(n, size, color, opacity, additive, height, way) {
    var geo = new THREE.BufferGeometry(), seeds = new Float32Array(n), uniform = { value: 0 };
    for (var i = 0; i < n; i++) seeds[i] = rng();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(height * 0.31, height / 2, 0), height * 0.85 + size);
    var pts = new THREE.Points(geo, new THREE.PointsMaterial({
      map: sprite, color: color, size: size, transparent: true, opacity: opacity,
      depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
    }));
    /* Every particle rises to its height and starts again below. */
    pts.material.onBeforeCompile = function (shader) {
      shader.uniforms.uTime = uniform;
      shader.vertexShader = "attribute float aSeed;\nuniform float uTime;\n" + shader.vertexShader
        .replace("#include <begin_vertex>", "float up = mod(" + way.time + " + aSeed * " + height.toFixed(1) + ", " + height.toFixed(1) + ");\nvec3 transformed = " + way.at + ";");
    };
    pts.material.customProgramCacheKey = function () { return "volcano-" + height; };
    pts.position.set(VOLCANO.x, craterY + way.from, VOLCANO.z);
    pts.renderOrder = 6;
    scene.add(pts);
    return uniform;
  }
  volcanoSmoke = makePoints(110, 34, 0xb4babe, 0.30, false, 210, { time: "uTime * 6.5", from: 16,
    at: "vec3(up * 0.62 + sin(aSeed * 40.0 + up * 0.05) * (6.0 + up * 0.12), up, cos(aSeed * 31.0 + up * 0.04) * (6.0 + up * 0.10))" });
  volcanoEmbers = makePoints(70, 1.7, 0xffa03e, 0.95, true, 34, { time: "uTime * 9.0", from: 3,
    at: "vec3(sin(aSeed * 80.0 + up * 0.35), 0.0, cos(aSeed * 64.0 + up * 0.3)) * (4.0 + up * 0.55) + vec3(0.0, up, 0.0)" });
})();

/* ================= Player character =================
   Sculpted and skinned in player-model.js; this file only poses the joints.
   Feet stand exactly on the rendered ground, including on slopes. */
var playerModel = IA.PlayerModel.create(THREE, {
  detail: softwareRenderer || phone ? 1.6 : 1.2
});
var player = playerModel.root;
var pParts = playerModel.parts;
scene.add(player);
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
  waterDepthAt: function (x, z) { return rockWithin(x, z, 0.3) ? 0 : waterDepthAt(x, z); },
  coastDist: coastDist,
  riverInfo: riverInfo,
  inLake: inLake,
  slopeAt: function (x, z) { return rockWithin(x, z, 0.3) ? 9 : groundSlope(x, z); },
  spawn: SPAWN,
  quality: atmosphere.quality,
  software: softwareRenderer
});
/* Water lilies and frogs on calm fresh water (pond-life.js). */
var pondLife = IA.PondLife.create(THREE, {
  scene: scene, leafSheet: leafSheet,
  software: softwareRenderer,
  world: {
    levelAt: waterLevelAt, depthAt: waterDepthAt, groundAt: groundH,
    flowAt: function (x, z) {
      if (inLake(x, z)) return 0;
      var river = riverInfo(x, z);
      return river ? river.grad + river.ford * 0.02 : 0;
    },
    blocked: function (x, z) { return rockWithin(x, z, 0.3) || bridgeNear(x, z, 1.5); }
  },
  onSplash: function (x, y, z, distance) {
    if (S.mode !== "playing" || distance > 25) return;
    chipBurst(x, y + 0.04, z, 0xd8ecf2, 9, 0.9, 1.5);
    noiseBurst(0.14, 1500, 0.16 * (1 - distance / 25));
  },
  onCroak: function (distance, tone) { if (S.mode === "playing" && distance < 35) sfx.croak(1 - distance / 35, tone); }
});
/* Pickable mushrooms (dense forest only) and flower clumps. */
var forage = IA.Forage.create(THREE, {
  scene: scene,
  groundH: groundH,
  forestMaskAt: function (x, z) { return terrain.forestMaskAt(x, z); },
  flowerHabitatAt: flowerHabitatAt,
  moisture: moisture,
  slopeAt: groundSlope,
  inLake: inLake,
  riverInfo: riverInfo,
  coastDist: coastDist,
  builtOver: function (x, z) { return !!parts && parts.near(x, z, 0.3); },
  maxMushroomH: H(95)
});

/* ================= Resource nodes =================
   Spread over the whole island so food, wood and stone can be found inland too. */
var ITEMS = IA.Catalogs.items;
var nodes = [], nodeCells = {};
function addNode(type, x, z) {
  if (terrain.waterDepthAt(x, z) > 0.2 || siteTaken(x, z)) return;
  var refs = [], bushes = [];
  var k, ref;
  /* Sizes are close to life; grass keeps off the piles (see nodeCovers). */
  if (type === "coconut") {
    for (k = 0; k < 3; k++) {
      ref = { kind: "all" }; refs.push(ref);
      var cx2 = x + (rng() - 0.5) * 0.9, cz2 = z + (rng() - 0.5) * 0.9;
      addInstance("coconut", cx2, groundH(cx2, cz2) + 0.10, cz2,
        qEuler(1.35, rng() * 6.283, 0.3 * k), 1.05, 1.05, 1.05, k ? 0x8a6a42 : 0x86a044, ref);
    }
  } else if (type === "berry") {
    for (k = 0; k < 2; k++) {
      ref = { kind: "bush" }; refs.push(ref); bushes.push(ref);
      var rad = 0.78 + rng() * 0.3;
      var bx2 = x + (rng() - 0.5) * 0.8, bz2 = z + (rng() - 0.5) * 0.8;
      addInstance("shrub", bx2, groundH(bx2, bz2) + rad * 0.62, bz2,
        qEuler(rng() * 0.2 - 0.1, rng() * 3, rng() * 0.2 - 0.1), rad, rad * 0.85, rad, pick(LEAF_COLS), ref);
    }
    for (k = 0; k < 10; k++) {
      ref = { kind: "berries" }; refs.push(ref);
      var a = rng() * Math.PI * 2, rr = 0.55 + rng() * 0.5;
      /* On the outside of the foliage, in the upper half. */
      var bush = bushes[k % 2].entry, high = rng() * 0.75, flat = Math.sqrt(1 - high * high) * bush.sx * (0.86 + (rr - 0.55) * 0.24);
      addInstance("berry", bush.x + Math.cos(a) * flat, bush.y + high * bush.sy * 0.95, bush.z + Math.sin(a) * flat,
        qEuler(0, a, 0), 1.25, 1.25, 1.25, null, ref);
    }
  } else if (type === "wood") {
    var baseRot = rng() * Math.PI * 2;
    [[0, 0.06, -0.17, 0.10, 1.25], [0.10, 0.06, 0.03, -0.12, 1.2], [-0.05, 0.06, 0.21, 0.16, 1.1], [0.03, 0.15, -0.07, -0.20, 1.2], [0, 0.15, 0.12, 0.24, 1.05], [0.04, 0.23, 0.02, 0.02, 1]].forEach(function (cfg) {
      ref = { kind: "all" }; refs.push(ref);
      var ca = Math.cos(baseRot), sa = Math.sin(baseRot);
      var lx2 = x + cfg[0] * ca - cfg[2] * sa, lz2 = z + cfg[0] * sa + cfg[2] * ca;
      addInstance("log", lx2, groundH(lx2, lz2) + cfg[1], lz2,
        qEuler(cfg[3] * 1.2 + (cfg[4] === 1.2 ? Math.PI : 0), -baseRot - cfg[3], 0), cfg[4], cfg[4], cfg[4], null, ref);
    });
  } else {
    for (k = 0; k < 4; k++) {
      ref = { kind: "all" }; refs.push(ref);
      var s = 0.11 + rng() * 0.11;
      var rx2 = x + (rng() - 0.5) * 0.75, rz2 = z + (rng() - 0.5) * 0.75;
      addInstance("rock", rx2, groundBaseY(rx2, rz2, s * 0.6) + s * 0.34, rz2,
        qEuler(rng() * 3, rng() * 3, rng() * 3), s, s * 0.8, s, pick(ROCK_COLS), ref);
    }
  }
  var cell = Math.floor(x / 4) + "," + Math.floor(z / 4);
  (nodeCells[cell] = nodeCells[cell] || []).push(x, z);
  nodes.push({ type: type, x: x, z: z, refs: refs, available: true, timer: 0 });
}
/** Is this spot covered by a pile of things to gather? */
function nodeCovers(x, z) {
  for (var gx = Math.floor((x - 0.8) / 4); gx <= Math.floor((x + 0.8) / 4); gx++) {
    for (var gz = Math.floor((z - 0.8) / 4); gz <= Math.floor((z + 0.8) / 4); gz++) {
      var cell = nodeCells[gx + "," + gz];
      for (var i = 0; cell && i < cell.length; i += 2) {
        if (Math.hypot(cell[i] - x, cell[i + 1] - z) < 0.75) return true;
      }
    }
  }
  return false;
}
function setNodeScale(node, factor, fruitOnly) {
  node.refs.forEach(function (ref) {
    if (fruitOnly && ref.kind !== "berries" && ref.kind !== "fruit") return;
    if (ref.entry && ref.entry.mesh) writeEntry(ref.entry, factor);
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
  return t.type === "palm" && !t.removed;
});
var looseWoodTrees = treeRegistry.filter(function (t) {
  return t.type !== "palm" && !t.removed;
});
function nearestTreeOf(list, x, z) {
  var best = null, bestD = Infinity;
  list.forEach(function (t) {
    var d = Math.hypot(t.x - x, t.z - z);
    if (d < bestD) { bestD = d; best = t; }
  });
  return best;
}
function nodeSpotOk(x, z) {
  var h = groundH(x, z);
  if (h < 0.45 || inLake(x, z) || groundSlope(x, z) > 0.85) return false;
  var ri = riverInfo(x, z);
  return !(ri && !ri.dry && ri.dist < 8);
}
/* A fallen coconut: under one palm's crown, within its drip radius. */
function coconutSpot(palm) {
  var drip = IA.ForageRules.coconutDripRadius(palm.s);
  for (var i = 0; i < 14; i++) {
    var a = placementRng() * Math.PI * 2;
    var d = 0.65 + placementRng() * Math.max(0.3, drip - 0.65);
    var x = palm.x + Math.cos(a) * d, z = palm.z + Math.sin(a) * d;
    if (nodeSpotOk(x, z)) return { x: x, z: z };
  }
  return { x: palm.x + 0.8, z: palm.z };
}
function addCoconutNodeNear(x, z) {
  var palm = nearestTreeOf(palmTrees, x, z);
  var spot = coconutSpot(palm);
  addNode("coconut", spot.x, spot.z);
}
/* Loose wood: beside a standing tree, on the forest floor. */
function woodSpot(tree) {
  for (var i = 0; i < 16; i++) {
    var a = placementRng() * Math.PI * 2;
    var d = 1.1 + placementRng() * 2.4;
    var x = tree.x + Math.cos(a) * d, z = tree.z + Math.sin(a) * d;
    if (!nodeSpotOk(x, z)) continue;
    if (IA.ForageRules.isWoodSpot(d, terrain.forestMaskAt(x, z))) {
      return { x: x, z: z };
    }
  }
  return { x: tree.x + 1.4, z: tree.z };
}
function addWoodNodeNear(x, z) {
  var tree = nearestTreeOf(looseWoodTrees, x, z);
  var spot = woodSpot(tree);
  addNode("wood", spot.x, spot.z);
}
function scatterCoconutNodes(count) {
  for (var i = 0; i < count; i++) {
    var palm = palmTrees[Math.floor(placementRng() * palmTrees.length)];
    var spot = coconutSpot(palm);
    addNode("coconut", spot.x, spot.z);
  }
}
function scatterWoodNodes(count) {
  /* Weighted by forest density: dense forest floor gets most of the
     loose wood, lone meadow trees only rarely. */
  var placed = 0, guard = count * 40;
  while (placed < count && guard-- > 0) {
    var tree = looseWoodTrees[
      Math.floor(placementRng() * looseWoodTrees.length)];
    var forest = terrain.forestMaskAt(tree.x, tree.z);
    if (placementRng() > 0.12 + forest * 0.88) continue;
    var spot = woodSpot(tree);
    addNode("wood", spot.x, spot.z);
    placed++;
  }
  while (placed < count) {
    var anyTree = looseWoodTrees[
      Math.floor(placementRng() * looseWoodTrees.length)];
    var anySpot = woodSpot(anyTree);
    addNode("wood", anySpot.x, anySpot.z);
    placed++;
  }
}
function scatterNode(type, count, test) {
  var placed = 0, guard = count * 60;
  while (placed < count && guard-- > 0) {
    var at = islandPoint(0, 0.99), x = at.x, z = at.z;
    var h = groundH(x, z);
    if (inLake(x, z)) continue;
    var nri = riverInfo(x, z);
    if (nri && nri.dist < 15) continue;
    if (type !== "stone" && Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < D(380)) continue;
    if (groundSlope(x, z) > 0.95) continue;
    if (!test(x, z, h, at.d)) continue;
    addNode(type, x, z);
    placed++;
  }
}
/* Starting area on the south beach: something to gather right away.
   Coconuts under the starting palms, wood beside the nearest trees. */
addCoconutNodeNear(SPAWN.x + 1.5, SPAWN.z - 7);
addNode("berry", SPAWN.x - 6, SPAWN.z - 14);
addWoodNodeNear(SPAWN.x + 7.5, SPAWN.z - 17);
addNode("stone", SPAWN.x - 9.5, SPAWN.z - 4);
addCoconutNodeNear(SPAWN.x - 14, SPAWN.z - 24);
addNode("berry", SPAWN.x + 13, SPAWN.z - 31);
addWoodNodeNear(SPAWN.x - 19, SPAWN.z - 36);
addNode("stone", SPAWN.x + 17, SPAWN.z - 44);
addCoconutNodeNear(SPAWN.x + 24, SPAWN.z - 12);
addNode("berry", SPAWN.x - 27, SPAWN.z - 52);
/* Then spread over the whole huge island: every fallen coconut
   under a palm crown, loose wood beside trees in the forest. */
await loadStep(80, "Vorräte werden verteilt …");
scatterCoconutNodes(config.areaCount(430));
scatterNode("berry", config.areaCount(620), function (x, z, h) { return h > 2.4 && h < H(108) && moisture(x, z) > -0.45; });
scatterWoodNodes(config.areaCount(500));
scatterNode("stone", config.areaCount(460), function (x, z, h, d) { return h > 0.5 && (h > H(50) || d > 0.92 || rng() < 0.45); });
/* Extra supplies at landmarks and lake shores. */
LANDMARKS.forEach(function (lm) {
  addNode("berry", lm.x + D(26), lm.z + D(14));
  addWoodNodeNear(lm.x - D(30), lm.z + D(20));
  addNode("stone", lm.x + D(18), lm.z - D(28));
});
/* No coconut at the lake: palms (and their fallen nuts) only grow
   at the sea coast, so the lake shore gets loose wood instead. */
addWoodNodeNear(LAKES[0].x + LAKES[0].r * 0.85, LAKES[0].z + LAKES[0].r * 0.33);
addNode("berry", LAKES[0].x - LAKES[0].r * 0.91, LAKES[0].z - LAKES[0].r * 0.22);
addNode("berry", LAKES[1].x + LAKES[1].r * 0.87, LAKES[1].z - LAKES[1].r * 0.37);
/* Every fruit tree is a node: picking removes only the fruit. An apple
   tree is shaken instead, and which apples still hang on it lives in
   the AppleCrop state, not in the node timer. */
fruitTrees.forEach(function (t) {
  nodes.push({
    type: t.tree.fruit, x: t.x, z: t.z, tree: t.tree,
    refs: t.entries.map(function (e) { return { kind: "fruit", entry: e }; }),
    available: true, timer: 0
  });
});

/* Extra gatherable stone, appended after every original node so old
   save indices stay valid: dense piles inside the stone fields plus
   a geologically weighted scatter over the whole island (cliff feet,
   mountain slopes, river banks, rocky coast, dry ground - hardly
   any in moist flat meadows, none on trails or at the spawn). */
withStoneRng(function () {
  var rand = stoneRng;
  var placedHere = [];
  /* Spatial grids keep the spacing checks fast on huge islands. */
  var placedGrid = {}, boulderGrid = {};
  boulders.forEach(function (b) {
    var key = Math.floor(b.x / 24) + "," + Math.floor(b.z / 24);
    if (!boulderGrid[key]) boulderGrid[key] = [];
    boulderGrid[key].push(b);
  });
  function stoneNodeSpot(x, z) {
    var h = groundH(x, z);
    if (h < 0.6 || inLake(x, z) || groundSlope(x, z) > 0.92) return false;
    if (coastDist(x, z) > 0.99) return false;
    if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 40) return false;
    if (trailDist(x, z) < 11) return false;
    if (landmarkDist(x, z) < 28) return false;
    var ri = riverInfo(x, z);
    if (ri && !ri.dry && ri.dist < 12) return false;
    var cx = Math.floor(x / 24), cz = Math.floor(z / 24);
    for (var gx = cx - 1; gx <= cx + 1; gx++) {
      for (var gz = cz - 1; gz <= cz + 1; gz++) {
        var cell = placedGrid[gx + "," + gz];
        if (cell) {
          for (var i = 0; i < cell.length; i++) {
            if (Math.hypot(x - cell[i].x, z - cell[i].z) < 6.5) return false;
          }
        }
        var bcell = boulderGrid[gx + "," + gz];
        if (bcell) {
          for (var b = 0; b < bcell.length; b++) {
            if (Math.hypot(x - bcell[b].x, z - bcell[b].z) <
                bcell[b].s + 2.0) return false;
          }
        }
      }
    }
    return true;
  }
  function addStoneNode(x, z, inField) {
    addNode("stone", x, z);
    var placed = { x: x, z: z };
    placedHere.push(placed);
    var key = Math.floor(x / 24) + "," + Math.floor(z / 24);
    if (!placedGrid[key]) placedGrid[key] = [];
    placedGrid[key].push(placed);
    if (inField) stoneStats.fieldNodes++; else stoneStats.scatterNodes++;
  }
  stoneFields.forEach(function (field) {
    var want = 5 + Math.floor(rand() * 6);
    for (var i = 0; i < want * 14 && want > 0; i++) {
      var p = stoneFieldPoint(field);
      if (stoneNodeSpot(p.x, p.z)) { addStoneNode(p.x, p.z, true); want--; }
    }
  });
  /* A few extra piles on the way inland from the starting beach. */
  [[-25, -32], [27, -60], [-40, -78], [46, -100], [-16, -116],
   [62, -142], [-58, -150]].forEach(function (o) {
    var x = SPAWN.x + o[0], z = SPAWN.z + o[1];
    if (stoneNodeSpot(x, z)) addStoneNode(x, z, false);
  });
  var scatterTarget = config.areaCount(650);
  var placed = 0;
  for (var j = 0; j < scatterTarget * 32 && placed < scatterTarget; j++) {
    var a2 = rand() * Math.PI * 2;
    var d2 = Math.sqrt(rand()) * 0.99;
    var x2 = Math.cos(a2) * coastRadius(a2) * d2;
    var z2 = Math.sin(a2) * coastRadius(a2) * d2;
    var h2 = groundH(x2, z2), slope2 = groundSlope(x2, z2);
    var ri2 = riverInfo(x2, z2);
    var accept = 0.14 + slope2 * 0.60 + (h2 > H(45) ? 0.26 : 0) +
      (d2 > 0.92 && slope2 > 0.15 ? 0.30 : 0) +
      (ri2 && ri2.dist >= 14 && ri2.dist < 105 ? 0.30 : 0) +
      (moisture(x2, z2) < -0.2 ? 0.16 : 0);
    if (moisture(x2, z2) > 0.22 && slope2 < 0.16 && h2 < H(38)) {
      accept -= 0.55;   // flower meadows stay meadows
    }
    if (rand() > Math.max(0.02, Math.min(0.96, accept))) continue;
    if (stoneNodeSpot(x2, z2)) { addStoneNode(x2, z2, false); placed++; }
  }
});

/* Stacks, arches and reefs in the sea, big rocks on the beaches. */
var seaRocks = IA.SeaRocks.create(THREE, {
  world: { terrain: terrain, clearOf: function (x, z, r) {
    return Math.hypot(x - SPAWN.x, z - SPAWN.z) > 52 + r &&
      Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z) > 14 + r && !siteTaken(x, z, r) && terrain.places.seaFree(x, z, r) &&
      wrecks.every(function (w) { return Math.hypot(x - w.x, z - w.z) > 13 + r; }) &&
      nodes.every(function (n) { return Math.abs(n.x - x) > r + 1.5 || Math.abs(n.z - z) > r + 1.5; }) &&
      boulders.every(function (b) { return Math.hypot(b.x - x, b.z - z) > r + b.s; });
  } },
  boulders: nature.geo.boulders, rock: nature.geo.rock,
  rockMaterial: nature.rockMaterial(0x8b867c, H(118), { mossScale: 0.45 }),
  addSolid: function (ax, az, bx, bz, r) { collisionGrid.addCapsule(ax, az, bx, bz, r, { rock: true }); }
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
          trailDist(x, z) < 6 + radius || landmarkDist(x, z) < 40 || siteTaken(x, z, 12 + radius) ||
          Math.hypot(x - SPAWN.x, z - SPAWN.z) < 70 || Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < D(380)) return false;
      collisionGrid.near(x, z, function (c) { if (!c.soft && IA.CollisionGrid.distance(c, x, z) < radius + 1.4) free = false; });
      return free && nodes.every(function (n) { return Math.hypot(n.x - x, n.z - z) > radius + 1.5; });
    }
  },
  rockMaterial: nature.rockMaterial(0x958f84, H(118), { mossScale: 0.8 })
});
scene.add(vineRocks.group);
vineRocks.rocks.forEach(function (rock) { forestStreamer.exclusions.push({ x: rock.x, z: rock.z, r: rock.reach + 3.5 }); });
/* Natural arches in the mountains to walk through (rock-arches.js). */
var rockArches = IA.RockArches.create(THREE, {
  world: {
    ground: groundH, slope: groundSlope, peaks: PEAKS, trails: terrain.trails, least: H(24), count: Math.max(4, Math.min(10, config.areaCount(6))),
    free: function (x, z, radius, foot) {
      var ri = riverInfo(x, z), free = true;
      if (inLake(x, z, 8 + radius) || ri && ri.dist < 14 + radius || foot && trailDist(x, z) < 1.2 + radius || landmarkDist(x, z) < 45 ||
          siteTaken(x, z, 8 + radius) || vineRocks.near(x, z, 10) || Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < D(330)) return false;
      collisionGrid.near(x, z, function (c) { if (IA.CollisionGrid.distance(c, x, z) < radius + 0.8) free = false; });
      return free && nodes.every(function (n) { return Math.hypot(n.x - x, n.z - z) > radius + 0.8; });
    }
  },
  rockMaterial: nature.rockMaterial(0x9a9184, H(118), { mossScale: 0.8 })
});
scene.add(rockArches.group);
rockArches.arches.forEach(function (a) {
  /* No tree in the feet, in the way through or in front of it. */
  for (var u = -1; u <= 1; u += 0.5) forestStreamer.exclusions.push({ x: a.x + a.c * a.reach * u, z: a.z + a.s * a.reach * u, r: 5 });
  for (var v = -9; v <= 9; v += 6) forestStreamer.exclusions.push({ x: a.x - a.s * v, z: a.z + a.c * v, r: 4.5 });
});
/** Does a tall rock or the foot of an arch stand here? */
function rockNear(x, z, margin) { return !!vineRocks && !!(vineRocks.near(x, z, margin) || rockArches && rockArches.near(x, z, margin)); }
var filledPits = terrain.fillRiverPits();
/* The rivers as they really lie in the finished land (river-surface.js). The
   world was laid out with the planned levels; from here on these count. */
terrain.riverSurface = new IA.RiverSurface(RIVERS.map(function (rv) {
  return { path: rv.path, dry: rv.dry, joins: rv.joins, halfAt: function (p) { return terrain.riverChannelHalfWidth(riverInfo(p.x, p.z)); } };
}), { ground: groundH, lakes: LAKES });
/* Trenches dug with the shovel, and the river water that runs into them (trenches.js). */
var trenches = terrain.trenches = new IA.Trenches({
  heights: terrainHeights, segments: TERRAIN_SEG, size: TERRAIN_SIZE,
  water: function (x, z) { return terrain.naturalWaterAt(x, z) || null; }
});
/* Rivers led away through a trench or held back by a dam (river-courses.js). */
var riverCourses = new IA.RiverCourses({
  surface: terrain.riverSurface, trenches: trenches, lakes: LAKES,
  blocked: function (x, z) { return rockNear(x, z, 0.5) || !!crags && crags.near(x, z, 0.5) || siteTaken(x, z, 1.5) || parts.near(x, z, 2.5) || fixtures.apart(x, z) < 1.8; },
  /* Roots and big stones hold the ground: the water washes around them. */
  firm: function (x, z) {
    var key = Math.round(x * 8) * 1e5 + Math.round(z * 8), firm = firmGround.get(key);
    if (firm === undefined) {
      firm = rockNear(x, z, 0.8) || crags.near(x, z, 0.8) || siteTaken(x, z, 1) ? 1 : 1 - smooth(0.5, 2, fixtures.apart(x, z));
      firmGround.set(key, firm);
    }
    return firm || (parts.bases.length && parts.near(x, z, 1.5) ? 1 : 0);
  }
}), riverView = null, fixtures = null, firmGround = new Map();
/* Log bridges at the fords, from bank to bank (log-bridge.js). */
/** End grain: growth rings, drying cracks and a rim of bark. */
function cutWoodTexture() {
  var cv = document.createElement("canvas"), ctx = cv.getContext("2d"), rand = mulberry(4711), i, k;
  cv.width = cv.height = 256;
  ctx.fillStyle = "#6b4e34"; ctx.fillRect(0, 0, 256, 256);
  for (i = 0; i < 26; i++) {
    ctx.fillStyle = "hsl(" + (31 + rand() * 5) + "," + (36 + rand() * 10) + "%," + (i % 2 ? 62 : 52 + rand() * 6) + "%)";
    ctx.beginPath();
    for (k = 0; k <= 40; k++) {
      var a = k / 40 * Math.PI * 2, d = (118 - i * 4.5) * (1 + 0.025 * Math.sin(a * 3 + 1) + 0.02 * Math.sin(a * 5));
      ctx.lineTo(128 + Math.cos(a) * d, 128 + Math.sin(a) * d);
    }
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(70,45,25,.55)";
  for (i = 0; i < 7; i++) {
    var t = rand() * 6.283, from = rand() * 30, to = 60 + rand() * 50;
    ctx.lineWidth = 0.8 + rand() * 1.6;
    ctx.beginPath(); ctx.moveTo(128 + Math.cos(t) * from, 128 + Math.sin(t) * from);
    ctx.lineTo(128 + Math.cos(t + 0.06) * to, 128 + Math.sin(t + 0.06) * to); ctx.stroke();
  }
  var tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
var logBridges = [];
[[365, 1040, 360, -130], [-850, 1180, 380, -50], [1560, -610, 130, -200], [-1240, 620, 360, 140]].forEach(function (ford) {
  var at = terrain.place(ford[0], ford[1]);
  var bridge = IA.LogBridge.plan({ x: at[0], z: at[1] }, ford[2], ford[3], {
    ground: groundH,
    water: function (x, z) { return waterDepthAt(x, z) > 0.02 ? waterLevelAt(x, z) : null; },
    free: function (x, z) {
      var free = groundSlope(x, z) < 0.7;
      collisionGrid.near(x, z, function (c) { if (!c.soft && IA.CollisionGrid.distance(c, x, z) < 1.8) free = false; });
      return free;
    }
  });
  if (!bridge) return;
  logBridges.push(bridge);
  for (var s = -3; s <= bridge.length + 3; s += 3) {
    forestStreamer.exclusions.push({ x: bridge.a.x + bridge.dx * s, z: bridge.a.z + bridge.dz * s, r: 3.2 });
  }
});
logBridges.forEach(function (bridge) {
  scene.add(IA.LogBridgeMesh(THREE, bridge, new THREE.MeshLambertMaterial({ map: treeTex.bark, bumpMap: nature.bark.bump, bumpScale: 3, color: 0xe0c096 }),
    new THREE.MeshLambertMaterial({ map: cutWoodTexture() }), groundH));
});
function bridgeNear(x, z, margin) { return !!logBridges && logBridges.some(function (b) { return b.near(x, z, margin); }); }
/** Bridge deck or top of a tall rock under feet at height y, else null. */
function raisedFloorAt(x, z, y) {
  var floor = vineRocks.floorAt(x, z, y), arch = rockArches.floorAt(x, z, y);
  if (arch !== null && (floor === null || arch > floor)) floor = arch;
  var rock = crags ? crags.floorAt(x, z, y) : null;
  if (rock !== null && rock > groundH(x, z) && (floor === null || rock > floor)) floor = rock;
  logBridges.forEach(function (b) {
    var deck = b.floorAt(x, z, y);
    if (deck !== null && (floor === null || deck > floor)) floor = deck;
  });
  return floor;
}
/** Top of a stone, stump or lying trunk under feet at height y, else null. */
function stoneFloorAt(x, z, y) {
  var a = collisionGrid.floorAt(x, z, y), b = stepStones.floorAt(x, z, y);
  return a === null ? b : b === null ? a : Math.max(a, b);
}
/* Waterfall mouths: where a river drops into a lake, wet boulders along the
   lip and reeds in the shallows. The falling water is below. */
(function dressFalls() {
  var frng = mulberry(20261224);
  RIVERS.forEach(function (rv) {
    if (rv.dry || !rv.path.length) return;
    var path = rv.path, end = path[path.length - 1];
    var lk = null;
    LAKES.forEach(function (cand) {
      if (Math.hypot(end.x - cand.x, end.z - cand.z) < cand.r) lk = cand;
    });
    if (!lk) return;
    var lip = path[Math.max(0, Math.floor(path.length * 0.82))];
    if (lip.bed - end.bed < 3.5) return;
    var dir = pathDirection(path, path.length - 1);
    var half = end.half || 6;
    /* The boulders below keep the places they had when spray was drawn here. */
    for (var skip = (softwareRenderer ? 36 : 90) * 3; skip > 0; skip--) frng();
    /* Boulders along the lip and banks, reeds in the shallows. */
    for (var k = 0; k < 16; k++) {
      var t = 0.78 + frng() * 0.22;
      var pt = path[Math.min(path.length - 1, Math.floor(path.length * t))];
      var pd = pathDirection(path, Math.min(path.length - 1, Math.floor(path.length * t)));
      var side = frng() < 0.5 ? -1 : 1;
      var off = (pt.half || 6) * (0.95 + frng() * 0.45);
      var bx = pt.x - pd.z * side * off, bz = pt.z + pd.x * side * off;
      if (waterDepthAt(bx, bz) < 0.55) addRock(bx, bz, 0.8 + frng() * 1.5);
      if (k % 3 === 0) {
        var rx = end.x - dir.z * side * half * (1.1 + frng() * 0.7) + dir.x * frng() * 8;
        var rz = end.z + dir.x * side * half * (1.1 + frng() * 0.7) + dir.z * frng() * 8;
        var rh = groundH(rx, rz);
        if (rh > lk.level - 0.7 && rh < lk.level + 1.6) addReedCluster(rx, rz);
      }
    }
  });
})();

/* The rivers as they flow and fall (waterfall.js), with their stones. */
var riverStones = {
  ground: groundH,
  free: function (x, z, r) {
    var free = !siteTaken(x, z, r) && !bridgeNear(x, z, r + 2.5) && trailDist(x, z) > 3 + r;
    collisionGrid.near(x, z, function (c) { if (!c.soft && IA.CollisionGrid.distance(c, x, z) < r * 0.6) free = false; });
    return free;
  }
}, riverLook = {
  water: waterLook, ground: groundH, quality: function () { return softwareRenderer ? "low" : atmosphere.quality; },
  reducedMotion: reducedMotion, wind: { value: new THREE.Vector2(1, 0.4) }, rockMaterial: nature.rockMaterial(0x6f6b62, H(118), { mossScale: 0.45 })
}, riverGroup = new THREE.Group();
scene.add(riverGroup);
riverView = IA.RiverCourses.view(THREE, {
  courses: riverCourses, group: riverGroup,
  /* The stones lie where they are, also in a bed that fell dry; a new course has none yet. */
  build: function (stations, isNew) {
    return IA.WaterCourse.create(THREE, IA.WaterCourse.plan([{ stations: stations }], isNew ? { ground: groundH, free: function () { return false; } } : riverStones), Object.assign({ stream: isNew }, riverLook));
  }
});
riverCourses.arrange();
riverView.refresh();
waterLook.cover(terrain.riverSurface.rivers);
var riverbedStones = [];
riverView.shown.forEach(function (made) { riverbedStones = riverbedStones.concat(made.course.plan.stones); });
riverbedStones.forEach(function (q, i) {
  addInstance("rock", q.x, q.y, q.z, qEuler(q.tilt, q.turn, q.tilt * 0.6), q.sx, q.sy, q.sz, WET_STONE_COLS[i % WET_STONE_COLS.length]);
});

/* Dense reeds in the shallows of calm rivers and on the shores of the lakes.
   They come last because saved games know a clump by its number. */
await loadStep(86, "Ufer, Schilf und Felsbögen …");
(function plantReedBelts() {
  var rrng = mulberry(77002);
  function plant(x, z, level) {
    var y = groundH(x, z);
    if (y > level + 0.5 || y < level - 0.95 || y < 0.5) return;
    if (siteTaken(x, z, 1) || bridgeNear(x, z, 3.5) || trailDist(x, z) < 4 || nodeCovers(x, z) || rockNear(x, z, 0)) return;
    var wide = 1.7 + rrng() * 1.0;
    reedBeds.add(x, z, [addInstance("reed", x, y - 0.1, z,
      qEuler((rrng() - 0.5) * 0.18, rrng() * 6, (rrng() - 0.5) * 0.18),
      wide, 1.15 + rrng() * 0.85, wide, REED_COLS[Math.floor(rrng() * REED_COLS.length)])]);
  }
  /** Belts have gaps to drink, fish and swim. */
  function dense(x, z) { return smooth(-0.12, 0.25, vnoise(x * 0.03 + 71, z * 0.03 + 13)); }
  terrain.riverSurface.rivers.forEach(function (river) {
    river.stations.forEach(function (p, i, list) {
      var next = list[Math.min(i + 1, list.length - 1)];
      if (p.level < 0.4 || p.level - next.level > 0.12) return;
      ["left", "right"].forEach(function (name) {
        var side = name === "left" ? -1 : 1;
        for (var row = 0; row < 4; row++) {
          var off = side * (p[name].d + 0.9 - row * 0.85 + (rrng() - 0.5)), along = (rrng() - 0.5) * 2;
          if (off * side < 2.2) continue;   // the middle of a brook stays open
          var x = p.x - p.tz * off + p.tx * along, z = p.z + p.tx * off + p.tz * along;
          if (rrng() < dense(x, z) * 0.85) plant(x, z, p.level);
        }
      });
    });
  });
  LAKES.forEach(function (lk) {
    for (var a = 0; a < Math.PI * 2; a += 1.1 / lk.r) {
      var dx = Math.cos(a), dz = Math.sin(a), d = lk.r * 0.5;
      while (d < lk.r * 1.4 && groundH(lk.x + dx * d, lk.z + dz * d) < lk.level - 0.9) d += 0.7;
      if (d >= lk.r * 1.4) continue;
      for (var row = 0; row < 6; row++) {
        var x = lk.x + dx * (d + row * 1.05) + (rrng() - 0.5) * 1.5, z = lk.z + dz * (d + row * 1.05) + (rrng() - 0.5) * 1.5;
        if (rrng() < dense(x, z) * 0.8) plant(x, z, lk.level);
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
var bankStats = { reeds: 0, scree: 0, mediumRocks: 0, boulders: 0, stoneNodes: 0 };
(function plantRiverBanks() {
  var bankRng = mulberry(20261226);
  var mainRng = rng;
  rng = bankRng;
  try {
    var rand = bankRng;
    var density = softwareRenderer ? 0.55 : 1;
    var bankNodes = [];
    function clear(x, z, margin, fordLimit) {
      if (siteTaken(x, z, 1) || bridgeNear(x, z, margin) ||
          trailDist(x, z) < margin || nodeCovers(x, z) ||
          rockNear(x, z, 0) || landmarkDist(x, z) < 26 ||
          Math.hypot(x - SPAWN.x, z - SPAWN.z) < 42) return false;
      var ri = riverInfo(x, z);
      return !(ri && ri.ford > fordLimit);
    }
    terrain.riverSurface.rivers.forEach(function (river) {
      river.stations.forEach(function (p) {
        if (p.level < 0.35) return;   // the mouth is sea, not bank
        var calm = 1 - clamp(p.fall * 1.7 + p.steep * 0.55, 0, 1);
        var rocky = 0.45 + 0.55 * clamp(p.fall * 2 + p.steep, 0, 1);
        ["left", "right"].forEach(function (name) {
          var side = name === "left" ? -1 : 1;
          var shore = p[name].d;
          if (shore < 1.1) return;
          /* Stretches of bank that grow thick, and open ones between. */
          var cluster = smooth(-0.05, 0.45,
            vnoise(p.x * 0.010 + side * 17.3, p.z * 0.010 - 9.1));
          function at(off) {
            var along = (rand() - 0.5) * 2.4;
            return { x: p.x - p.tz * side * off + p.tx * along,
                     z: p.z + p.tx * side * off + p.tz * along };
          }
          /* Reed clumps on the wet bank edge, behind the reed belt. */
          if (rand() < (0.16 + 0.64 * cluster) * calm * density) {
            var rp = at(shore + 1.7 + rand() * 1.7), rh = groundH(rp.x, rp.z);
            if (rh > p.level - 0.55 && rh < p.level + 1.15 && rh > 0.35 &&
                waterDepthAt(rp.x, rp.z) < 0.75 && clear(rp.x, rp.z, 4, 0.6)) {
              addReedCluster(rp.x, rp.z);
              bankStats.reeds++;
            }
          }
          /* And in the shallows, filling the belt where it is thick. */
          if (rand() < 0.40 * cluster * calm * density) {
            var sp = at(Math.max(1.5, shore - 0.1 + rand() * 0.9));
            var sh = groundH(sp.x, sp.z);
            if (sh > p.level - 0.85 && sh < p.level + 0.45 && sh > 0.3 &&
                waterDepthAt(sp.x, sp.z) < 1.0 && clear(sp.x, sp.z, 4, 0.6)) {
              addReedCluster(sp.x, sp.z);
              bankStats.reeds++;
            }
          }
          /* Scree at the waterline, wet and dark. */
          if (rand() < 0.62 * rocky * (0.35 + 0.65 * cluster) * density) {
            var count = 1 + Math.floor(rand() * 3);
            for (var k = 0; k < count; k++) {
              var kp = at(Math.max(1.2, shore - 0.4 + rand() * 3.6));
              var kh = groundH(kp.x, kp.z), ks = 0.16 + rand() * rand() * 0.55;
              if (kh < p.level - 0.5 || waterDepthAt(kp.x, kp.z) > 0.45 ||
                  !clear(kp.x, kp.z, 3, 0.55)) continue;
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
          if (rand() < 0.20 * rocky * density) {
            var mp = at(shore + 0.8 + rand() * 3.2), ms = 0.65 + rand() * 0.85;
            var mh = groundH(mp.x, mp.z);
            if (mh > p.level - 0.25 && mh < p.level + 3 && groundSlope(mp.x, mp.z) < 1.05 &&
                waterDepthAt(mp.x, mp.z) < 0.3 && clear(mp.x, mp.z, ms + 5, 0.35)) {
              addRock(mp.x, mp.z, ms);
              bankStats.mediumRocks++;
            }
          }
          /* A smashable boulder now and then, clear of every crossing. */
          if (rand() < 0.016 * (0.5 + rocky) * density) {
            var bs = 1.35 + rand() * 1.25;
            var bp = at(shore + bs + 1.6 + rand() * 3), bh = groundH(bp.x, bp.z);
            var spaced = boulders.every(function (b) {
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
          if (rand() < 0.022 * density) {
            var np = at(shore + 1.2 + rand() * 2.6), nh = groundH(np.x, np.z);
            var nodeSpaced = bankNodes.every(function (n) {
              return Math.hypot(n.x - np.x, n.z - np.z) > 16;
            }) && nodes.every(function (n) {
              return Math.hypot(n.x - np.x, n.z - np.z) > 7;
            }) && boulders.every(function (b) {
              return Math.hypot(b.x - np.x, b.z - np.z) > b.s + 2.5;
            });
            if (nodeSpaced && nh > p.level - 0.1 && groundSlope(np.x, np.z) < 0.9 &&
                waterDepthAt(np.x, np.z) < 0.2 && clear(np.x, np.z, 8, 0.35)) {
              addNode("stone", np.x, np.z);
              bankNodes.push(np);
              bankStats.stoneNodes++;
            }
          }
        });
      });
    });
  } finally { rng = mainRng; }
})();

/* Mountain slope dressing: patchy alpine shrubs, embedded rock
   outcrops, scree and small wind-bent pines on ledges and gentler
   pockets. Clustered by noise, never on cliffs, trails or in water;
   chunked instancing keeps it cheap, rocks carry real collision. */
(function dressSlopes() {
  var srng = mulberry(20261225);
  var ALPINE_COLS = [0x5d7a44, 0x6d8a4c, 0x7d9455, 0x4f6e3e, 0x8a9a58];
  var caps = softwareRenderer
    ? { shrub: 260, rock: 200, pine: 34 }
    : { shrub: 720, rock: 520, pine: 84 };
  var placed = { shrub: 0, rock: 0, pine: 0 };
  for (var i = 0; i < 16000; i++) {
    if (placed.shrub >= caps.shrub && placed.rock >= caps.rock && placed.pine >= caps.pine) break;
    var a = srng() * Math.PI * 2;
    var d = Math.sqrt(srng()) * 0.985;
    var x = Math.cos(a) * coastRadius(a) * d;
    var z = Math.sin(a) * coastRadius(a) * d;
    var h = groundH(x, z);
    if (h < H(36) || h > H(168)) continue;
    var slope = groundSlope(x, z);
    if (slope < 0.10 || slope > 0.82) continue;
    if (trailDist(x, z) < 7 || inLake(x, z, 6)) continue;
    var ri = riverInfo(x, z);
    if (ri && !ri.dry && ri.dist < 15) continue;
    var cluster = 0.5 + 0.5 * vnoise(x * 0.008 + 19.0, z * 0.008 + 41.0);
    var roll = srng();
    if (roll < 0.46 && placed.shrub < caps.shrub) {
      /* Shrubs in sheltered pockets: gentler, moister, clustered. */
      if (slope > 0.58 || srng() > cluster * 0.95 + moisture(x, z) * 0.25) continue;
      var rad = 0.5 + srng() * 0.75;
      if (siteTaken(x, z)) continue;
      addInstance("shrub", x, groundBaseY(x, z, rad * 0.7) + rad * 0.4, z,
        qEuler((srng() - 0.5) * 0.35, srng() * 3, (srng() - 0.5) * 0.35),
        rad, rad * 0.62, rad, ALPINE_COLS[Math.floor(srng() * ALPINE_COLS.length)]);
      placed.shrub++;
    } else if (roll < 0.88 && placed.rock < caps.rock) {
      /* Outcrops and scree, embedded in the slope. */
      if (srng() > 0.35 + slope * 0.7) continue;
      var rs = srng() < 0.3 ? 1.1 + srng() * 1.5 : 0.35 + srng() * 0.8;
      if (siteTaken(x, z, rs)) continue;
      addInstance("rock", x, groundBaseY(x, z, rs * 0.7) + rs * 0.05, z,
        qEuler(srng() * 3, srng() * 3, srng() * 3),
        rs * (0.85 + srng() * 0.7), rs * (0.5 + srng() * 0.55), rs * (0.85 + srng() * 0.7),
        Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r ? pick(BASALT_COLS) : pick(ROCK_COLS));
      placed.rock++;
    } else if (placed.pine < caps.pine) {
      /* Small pines only on ledges below the tree line. */
      if (slope > 0.48 || h > H(118) || srng() > cluster) continue;
      if (siteTaken(x, z, 2)) continue;
      if (addPine(x, z, 0.5 + srng() * 0.42)) placed.pine++;
    }
  }
})();

/* Mud, morass, bog and gravel (soft-ground.js): only the surface changes, so
   everything planted so far keeps its place. */
var softGround = IA.SoftGround.onIsland(terrain, function (x, z) { return bridgeNear(x, z, 3) || rockNear(x, z, 1) ? 0 : 1; });
/* Reeds stand in the morass too; last again, see plantReedBelts. */
(function plantMireReeds() {
  var mrng = mulberry(77003), soft = {};
  for (var i = 0; i < terrainHeights.length; i++) {
    if (softGround.data[i * 4 + 1] < 150 || mrng() > 0.22) continue;
    var x = -TERRAIN_SIZE / 2 + i % (TERRAIN_SEG + 1) * TERRAIN_STEP, z = -TERRAIN_SIZE / 2 + Math.floor(i / (TERRAIN_SEG + 1)) * TERRAIN_STEP;
    for (var k = 0; k < 2; k++) {
      var rx = x + (mrng() - 0.5) * 5, rz = z + (mrng() - 0.5) * 5, wide = 1.5 + mrng() * 0.9, tall = 0.95 + mrng() * 0.7, turn = mrng() * 6;
      if (softGround.at(rx, rz, soft).mire < 0.45 || nodeCovers(rx, rz) || groundSlope(rx, rz) > 0.4) continue;
      reedBeds.add(rx, rz, [addInstance("reed", rx, groundH(rx, rz) - 0.1, rz, qEuler(0.06, turn, -0.05), wide, tall, wide, REED_COLS[i % REED_COLS.length])]);
    }
  }
})();

/* The rivers got their real banks after everything was planted: nothing that
   belongs on land may stand in their pools. */
(function clearDrowned() {
  function drowned(x, z) { return waterDepthAt(x, z) > 0.15; }
  var owned = new Set();
  treeRegistry.forEach(function (tree) {
    if (tree.removed) return;
    tree.entries.forEach(function (e) { owned.add(e); });
    if (!drowned(tree.x, tree.z)) return;
    tree.removed = true;
    instanceBatcher.drop(tree.entries);
    collisionGrid.remove(tree.collider);
  });
  Object.keys(treeGrid).forEach(function (key) {
    treeGrid[key] = treeGrid[key].filter(function (tree) { return !tree.removed; });
  });
  nodes.forEach(function (n) { if (n.tree && n.tree.removed) { n.gone = true; n.available = false; } });
  reedBeds.clumps.forEach(function (clump) {
    if (waterDepthAt(clump.x, clump.z) > 1.15) { clump.gone = true; instanceBatcher.drop(clump.entries); }
  });
  instanceBatcher.drop(instanceBatcher.pending({ shrub: 1, frond: 1, berry: 1, reed: 1 }).filter(function (e) {
    if (owned.has(e)) return false;
    return e.part === "reed" ? waterDepthAt(e.x, e.z) > 1.15 : drowned(e.x, e.z);
  }));
  collisionGrid.colliders.filter(function (c) { return c.entry && c.entry.dropped; }).forEach(function (c) { collisionGrid.remove(c); });
})();
/* ================= Crags =================
   Rock breaks through the mountain sides (crags.js), with fallen blocks at its
   foot, dwarf pines on its ledges and trees that found hold around it. Comes
   last and draws its own random numbers, so everything else stays in place. */
var crags = null;
(function raiseCrags() {
  var shapes = IA.Crags.build(), lift = config.heightScale;
  function blocked(x, z, reach) {
    /* The way through a rock arch stays open. */
    if (rockArches.arches.some(function (a) { return Math.hypot(a.x - x, a.z - z) < reach + 14; })) return true;
    if (trailDist(x, z) < reach + 4 || landmarkDist(x, z) < reach + 24 || siteTaken(x, z, reach) || riverNear(x, z, reach + 5) || inLake(x, z, reach + 2) ||
      Math.hypot(x - SPAWN.x, z - SPAWN.z) < 90 || vineRocks.near(x, z, reach) || bridgeNear(x, z, reach) || coastDist(x, z) > 0.97 ||
      Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.crater * 1.5 + reach) return true;
    var far = reach * 0.8;
    for (var i = Math.floor((x - far) / 4); i <= Math.floor((x + far) / 4); i++) {
      for (var j = Math.floor((z - far) / 4); j <= Math.floor((z + far) / 4); j++) if (nodeCells[i + "," + j]) return true;
    }
    return boulders.some(function (b) { return Math.hypot(b.x - x, b.z - z) < far + b.s; }) || treesWithin(x, z, reach * 0.7).length > 3;
  }
  function riverNear(x, z, r) { var river = riverInfo(x, z); return !!river && river.dist < r + terrain.riverChannelHalfWidth(river); }
  /** Bent by the wind, too thin to be worth an axe. */
  function dwarfPine(x, y, z, high) {
    var q = qEuler((random() - 0.5) * 0.3, random() * 6, (random() - 0.5) * 0.3), wide = high * (0.30 + random() * 0.14);
    instanceBatcher.add("pineTrunk", x, y, z, q, high * 0.16, high * 0.5, high * 0.16, 0x8a6f55);
    instanceBatcher.add("pine", x, y + high * 0.2, z, q, wide, high, wide, pick(PINE_COLS));
  }
  function cushion(x, y, z, r) { instanceBatcher.add("shrub", x, y + r * 0.35, z, qEuler(0, random() * 6, 0), r * 1.25, r * 0.8, r * 1.1, pick(LEAF_COLS)); }
  function treesWithin(x, z, r) {
    var out = [];
    for (var i = Math.floor((x - r) / 40) - 1; i <= Math.floor((x + r) / 40) + 1; i++) for (var j = Math.floor((z - r) / 40) - 1; j <= Math.floor((z + r) / 40) + 1; j++) {
      (treeGrid[i + "," + j] || []).forEach(function (tree) { if (!tree.removed && Math.hypot(tree.x - x, tree.z - z) < r) out.push(tree); });
    }
    return out;
  }
  var list = IA.Crags.plan({
    size: TERRAIN_SIZE * 0.86, ground: groundH, low: 14 * lift, count: config.areaCount(2700), seed: 8181,
    noise: function (x, z) { return 0.7 * vnoise(x * 0.006 + 3.7, z * 0.006 + 8.1) + 0.5 * vnoise(x * 0.021 + 1.3, z * 0.021 + 5.9); },
    free: function (x, z, reach) { return !blocked(x, z, reach); }
  });
  crags = new IA.Crags.CragField(list);
  var random = mulberry(77041), main = rng, grey = new THREE.Color(0x8f8a80), lost = new Set();
  rng = random;
  try {
    list.forEach(function (c) {
      var shape = shapes[c.shape], skin = groundSkin(c.x, c.z), basalt = Math.hypot(c.x - VOLCANO.x, c.z - VOLCANO.z) < VOLCANO.r, light = 0.92 + random() * 0.22;
      var tint = [grey.r, grey.g, grey.b].map(function (v, k) { return lerp(skin[k], v, basalt ? 0.12 : 0.5) * light; }), s = c.size;
      c.entry = instanceBatcher.add("crag:" + shape.kind.id, c.x, c.y, c.z, qEuler(0, c.face, 0), s, s, s, tint);
      treesWithin(c.x, c.z, c.reach + 1).forEach(function (tree) { if (crags.covers(tree.x, tree.z, groundH(tree.x, tree.z), 0.8)) lost.add(tree); });
      var alive = smooth(168 * lift, 120 * lift, c.y) * (basalt ? 0.25 : 1);
      shape.ledges.forEach(function (p) {
        var at = IA.Crags.CragField.outOf(c, p.x, p.z), y = c.y + p.y * s;
        if (random() > 0.42 * alive || groundH(at.x, at.z) > y - 0.1) return;
        if (random() < 0.45) dwarfPine(at.x, y - 0.12, at.z, 1.1 + random() * 1.9);
        else cushion(at.x, y, at.z, 0.35 + random() * 0.5);
      });
      /* What broke off lies at the foot. */
      for (var n = 2 + Math.floor(random() * 6); n > 0; n--) {
        var foot = IA.Crags.CragField.outOf(c, (random() - 0.5) * shape.kind.width, 5 + random() * 8);
        if (!crags.covers(foot.x, foot.z, groundH(foot.x, foot.z), 0.5) && !nodeCovers(foot.x, foot.z) && trailDist(foot.x, foot.z) > 4) addRock(foot.x, foot.z, 0.35 + random() * random() * 1.3);
      }
      /* Trees beside and above, where the rock holds water and wind breaks. */
      for (n = Math.floor(random() * 3.4 * alive); n > 0; n--) {
        var side = random() * 6.283, d = shape.spread * s * (0.8 + random() * 0.8), tx = c.x + Math.cos(side) * d, tz = c.z + Math.sin(side) * d;
        if (blocked(tx, tz, 3) || treesWithin(tx, tz, 5).length || groundSlope(tx, tz) > 0.95 || crags.covers(tx, tz, groundH(tx, tz), 1.3)) continue;
        if (groundH(tx, tz) > 48 * lift || random() < 0.5) addPine(tx, tz, 0.45 + random() * 0.6); else addLeafy(tx, tz, 0.5 + random() * 0.5);
      }
    });
    /* Dwarf pines, shrubs and loose stones all over the slopes, in patches. */
    for (var n = config.areaCount(7000); n > 0; n--) {
      var x = (random() - 0.5) * TERRAIN_SIZE * 0.86, z = (random() - 0.5) * TERRAIN_SIZE * 0.86, roll = random(), much = random(), y = groundH(x, z);
      if (y < 20 * lift || y > 165 * lift) continue;
      var steep = groundSlope(x, z), low = smooth(165 * lift, 110 * lift, y);
      if (steep < 0.32 || steep > 1.25 || vnoise(x * 0.019 + 7.1, z * 0.019 + 2.3) < 0.05 - 0.25 * low || blocked(x, z, 1) || crags.covers(x, z, y, 0.6)) continue;
      if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r * 0.8) roll = 1;
      if (roll < 0.40 * low) dwarfPine(x, groundBaseY(x, z, 0.3), z, 0.9 + much * 1.8);
      else if (roll < 0.74) cushion(x, y, z, 0.3 + much * 0.6);
      else if (roll < 0.82 && steep < 0.9) { if (!treesWithin(x, z, 5).length) addPine(x, z, 0.4 + much * 0.6); }
      else addRock(x, z, 0.18 + much * much * 1.1);
    }
  } finally { rng = main; }
  lost.forEach(function (tree) {
    tree.removed = true;
    instanceBatcher.drop(tree.entries);
    collisionGrid.remove(tree.collider);
    nodes.forEach(function (n) { if (n.tree === tree) { n.gone = true; n.available = false; } });
  });
  Object.keys(treeGrid).forEach(function (key) { treeGrid[key] = treeGrid[key].filter(function (tree) { return !tree.removed; }); });
})();
forestStreamer.natural = forestStreamer.exclusions.length;
var newShore = [];   // grid points that were sea floor
/* The banks of the river mouths are mended last of all, so that whatever grows
   there keeps its number in saved games; it only rises with the ground. */
(function mendRiverShores() {
  var before = Float32Array.from(terrainHeights), all = {};
  terrain.mendRiverShores().forEach(function (i) { filledPits.push(i); if (before[i] < 0.3) newShore.push(i); });
  waterLook.landChanged();
  Object.keys(PARTS).forEach(function (part) { all[part] = 1; });
  function lift(x, z) {
    var now = terrain.naturalHeightAt(x, z);
    if (now > 4 || now < -12) return 0;
    terrain.heights = before;
    var by = now - terrain.naturalHeightAt(x, z);
    terrain.heights = terrainHeights;
    return by < 0.01 ? 0 : by;
  }
  instanceBatcher.pending(all).forEach(function (entry) {
    var by = lift(entry.x, entry.z);
    if (!by) return;
    entry.y += by; entry.lifted = by;
    if (entry.collider) entry.collider.sunk = -by;
    if (entry.hammerRock) entry.hammerRock.y0 += by;
  });
  boulders.forEach(function (b) { b.group.position.y += lift(b.x, b.z); });
})();
/* What stands and lies on the ground from the beginning. Rivers on a new course
   run around the trees and big rocks; smaller things sink with the river bed. */
fixtures = (function () {
  var CELL = 8, solid = new Map(), loose = new Map();
  function put(map, x, z, what) {
    var key = Math.floor(z / CELL) * 10000 + Math.floor(x / CELL);
    if (map.has(key)) map.get(key).push(what); else map.set(key, [what]);
  }
  collisionGrid.colliders.forEach(function (c) {
    if (c.soft || c.built || c.rock && c.ax != null && c.r < 1) return;
    /* A copy: what gets felled or smashed later still counts, as in every other game. */
    var kept = { x: c.x, z: c.z, r: c.r, ax: c.ax, az: c.az, bx: c.bx, bz: c.bz }, reach = c.r + (c.ax == null ? 0 : Math.hypot(c.bx - c.ax, c.bz - c.az) / 2) + 2.1;
    for (var x = Math.floor((c.x - reach) / CELL); x <= Math.floor((c.x + reach) / CELL); x++) {
      for (var z = Math.floor((c.z - reach) / CELL); z <= Math.floor((c.z + reach) / CELL); z++) put(solid, x * CELL, z * CELL, kept);
    }
  });
  instanceBatcher.pending({ rock: 1, reed: 1, shrub: 1, berry: 1, log: 1, coconut: 1 }).forEach(function (entry) { if (!entry.dropped) put(loose, entry.x, entry.z, entry); });
  return {
    /** Metres to the nearest of them, 9 where none is near. */
    apart: function (x, z) {
      return (solid.get(Math.floor(z / CELL) * 10000 + Math.floor(x / CELL)) || []).reduce(function (d, c) { return Math.min(d, IA.CollisionGrid.distance(c, x, z)); }, 9);
    },
    /** Let everything in these cells of the ground lie on the bed of the river. */
    settle: function (keys) {
      var size = TERRAIN_SIZE / TERRAIN_SEG, seen = new Set();
      keys.forEach(function (key) {
        var x0 = key % TERRAIN_SEG * size - TERRAIN_SIZE / 2, z0 = Math.floor(key / TERRAIN_SEG) * size - TERRAIN_SIZE / 2;
        for (var x = Math.floor(x0 / CELL); x <= Math.floor((x0 + size) / CELL); x++) for (var z = Math.floor(z0 / CELL); z <= Math.floor((z0 + size) / CELL); z++) seen.add(z * 10000 + x);
      });
      seen.forEach(function (key) {
        (loose.get(key) || []).forEach(function (entry) {
          var sunk = Math.max(0, trenches.depthAt(entry.x, entry.z)), by = sunk - (entry.sunk || 0);
          if (Math.abs(by) < 0.02) return;
          entry.sunk = sunk;
          entry.y -= by;
          if (entry.collider) entry.collider.sunk = sunk - (entry.lifted || 0);
          var rock = entry.hammerRock;
          if (rock) rock.y0 -= by;
          if (entry.mesh) writeEntry(entry, entry.factor);
        });
      });
    }
  };
})();
await loadStep(90, "Insel wird fertiggestellt …");
finalizeInstances();
updateBoulderVisibility(SPAWN.x, SPAWN.z);
updateDistantDetail(SPAWN.x, SPAWN.z);
forestStreamer.update(SPAWN.x, SPAWN.z, true);
updateChunkVisibility(SPAWN.x, SPAWN.z);
refreshLocalGround(SPAWN.x, SPAWN.z);

/* Control mode: steering with the mouse shows a small translucent
   dot in the middle of the picture and the aim heading decides the
   target in the sector; steering with keys, a gamepad or touch
   autofocuses the object nearest the sector's centre line. The last
   input used decides (ActionSector.inputMode). There is no focus
   ring: the autofocus only gets a small, quiet ground marker. */
var inputMode = "auto";
function aimHeading() { return Math.atan2(-Math.sin(S.yaw), -Math.cos(S.yaw)); }
function controlHeading() {
  return IA.ActionSector.heading(inputMode, S.face, aimHeading());
}
function setInputMode(kind) {
  var mode = IA.ActionSector.inputMode(kind);
  if (mode) inputMode = mode;
}
var aimDotState = "";
function updateAimDot() {
  /* While the bow is drawn the centre marker is the aim point for
     every input mode, with a ring filling as the string draws. */
  var aiming = hunting && hunting.bowAim.draw.drawing &&
    S && S.mode === "playing";
  var show = inputMode === "mouse" && S && S.mode === "playing" && !S.sleeping &&
    !document.body.classList.contains("dialogOpen");
  var valid = show && !!(S.nearAction && IA.ActionSector.inForward(
    S.px, S.pz, controlHeading(), S.nearAction.x, S.nearAction.z));
  var state = aiming ? "show bow" : show ? (valid ? "show valid" : "show") : "";
  if (state !== aimDotState) { aimDotState = state; $("aimDot").className = state; }
  if (aiming) {
    $("aimDot").style.setProperty("--draw",
      hunting.bowAim.draw.power.toFixed(3));
  }
}
var focusMarker = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20),
  new THREE.MeshBasicMaterial({ color: 0xfff6d8, transparent: true, opacity: 0,
    depthWrite: false, side: THREE.DoubleSide }));
focusMarker.visible = false; focusMarker.renderOrder = 3;
scene.add(focusMarker);
var markerGoal = { on: false, x: 0, z: 0, y: null };
var markerOpacity = 0;
function fadeMarker(dt, tNow) {
  var on = markerGoal.on && inputMode !== "mouse";
  markerOpacity += ((on ? 1 : 0) - markerOpacity) * (1 - Math.exp(-dt * 9));
  focusMarker.material.opacity = markerOpacity * (0.42 + Math.sin(tNow * 2.2) * 0.08);
  focusMarker.visible = markerOpacity > 0.02;
  if (markerGoal.on) {
    if (markerGoal.y != null) {
      focusMarker.position.set(markerGoal.x, markerGoal.y, markerGoal.z);
      focusMarker.quaternion.setFromUnitVectors(_zAxis, _yAxis);
    } else layFlat(focusMarker, markerGoal.x, markerGoal.z, 0.15);
  }
}
/* Lay a marker exactly on the ground surface (slope). */
var _zAxis = new THREE.Vector3(0, 0, 1), _yAxis = new THREE.Vector3(0, 1, 0);
function layFlat(mesh, x, z, yOff) {
  mesh.position.set(x, groundH(x, z) + (yOff || 0.12), z);
  mesh.quaternion.setFromUnitVectors(_zAxis, groundNormal(x, z).clone());
}

/* Action sector: while a tool is in hand, a 120-degree sector on
   the ground shows where E can act - near-invisible fill and a
   narrow round-cornered outline ribbon, following
   the terrain and the control heading (mouse aim or facing).
   Greenish with a valid target or context inside, reddish without.
   It is a hint at the edge of attention, never the picture itself. */
var SECTOR_RINGS = 12, SECTOR_SEGS = 28;
var sectorGeo = new THREE.BufferGeometry();
sectorGeo.setAttribute("position", new THREE.BufferAttribute(
  new Float32Array((SECTOR_RINGS + 1) * (SECTOR_SEGS + 1) * 3), 3));
(function () {
  var index = [];
  for (var r = 0; r < SECTOR_RINGS; r++) {
    for (var s = 0; s < SECTOR_SEGS; s++) {
      var a = r * (SECTOR_SEGS + 1) + s, b = a + SECTOR_SEGS + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  sectorGeo.setIndex(index);
})();
var sectorFill = new THREE.Mesh(sectorGeo, new THREE.MeshBasicMaterial({
  color: 0x9fe8b0, transparent: true, opacity: 0.02,
  depthWrite: false, side: THREE.DoubleSide }));
sectorFill.visible = false; sectorFill.renderOrder = 2;
sectorFill.frustumCulled = false;
scene.add(sectorFill);
/* The outline is a narrow ribbon on the ground, not a 1px line:
   about a third thicker than a hairline, with rounded joins - a
   small arc around the feet instead of a sharp apex and filleted
   corners where the sides meet the reach arc. */
var SECTOR_EDGE_W = 0.055;
var SECTOR_POINTS = SECTOR_SEGS + 17;
var sectorLineGeo = new THREE.BufferGeometry();
sectorLineGeo.setAttribute("position", new THREE.BufferAttribute(
  new Float32Array(SECTOR_POINTS * 2 * 3), 3));
(function () {
  var index = [];
  for (var i = 0; i < SECTOR_POINTS; i++) {
    var a = i * 2, b = a + 1, c = ((i + 1) % SECTOR_POINTS) * 2, d = c + 1;
    index.push(a, b, c, b, d, c);
  }
  sectorLineGeo.setIndex(index);
})();
var sectorLine = new THREE.Mesh(sectorLineGeo, new THREE.MeshBasicMaterial({
  color: 0xeaffea, transparent: true, opacity: 0.38,
  depthWrite: false, side: THREE.DoubleSide }));
sectorLine.visible = false; sectorLine.renderOrder = 3;
sectorLine.frustumCulled = false;
scene.add(sectorLine);
/* shown: how far the sector is faded in. */
var sectorState = { key: "", valid: false, on: false, reach: 0, shown: 0 };
var SECTOR_LOOK = {
  valid: { fill: new THREE.Color(0x9fe8b0), line: new THREE.Color(0xd8ffd8), opacity: 0.022 },
  idle: { fill: new THREE.Color(0xe86a5a), line: new THREE.Color(0xffc0b0), opacity: 0.017 }
};
function hideActionSector() {
  sectorState.on = false;
  sectorState.key = "";
  sectorState.valid = false;
}
function fadeSector(dt) {
  var st = sectorState, look = st.valid ? SECTOR_LOOK.valid : SECTOR_LOOK.idle;
  var ease = 1 - Math.exp(-dt * 7);
  /* What appears has its right colour at once, later changes flow. */
  var tint = st.shown < 0.02 ? 1 : ease;
  st.shown += ((st.on ? 1 : 0) - st.shown) * ease;
  if (st.on) {
    sectorFill.material.color.lerp(look.fill, tint);
    sectorLine.material.color.lerp(look.line, tint);
  }
  sectorFill.material.opacity = look.opacity * st.shown;
  sectorLine.material.opacity = 0.38 * st.shown;
  sectorFill.visible = sectorLine.visible = st.shown > 0.02;
}
/** What is around that the equipped tool could work on. */
function sectorContext(act, windfall) {
  var tool = S.tools.equipped, reach = IA.ActionSector.reach(tool), ctx = {};
  var heading = controlHeading();
  function inside(x, z, r) {
    return IA.ActionSector.inSectorRadius(S.px, S.pz, heading, x, z, reach, r || 0);
  }
  var tree = S.nearTree;
  if (tree && !tree.felled && inside(tree.x, tree.z)) {
    if (tree.giant) ctx.giantTree = true; else ctx.tree = true;
    if ((tree.form ? tree.form.id : tree.formId) === "birch") ctx.birch = true;
  }
  if (windfall && inside(windfall.x, windfall.z)) ctx.trunk = true;
  if (S.nearBoulder && inside(S.nearBoulder.x, S.nearBoulder.z, S.nearBoulder.s * 0.92)) ctx.boulder = true;
  if (tool === "hammer") {
    /* Stones and rock faces are hammer work: the sector turns green
       for a stone pile and for a cliff wall, not only for boulders. */
    if (S.nearNode && S.nearNode.type === "stone" && inside(S.nearNode.x, S.nearNode.z)) ctx.stone = true;
    if (rockFaceHere()) ctx.rockFace = true;
  }
  if (S.nearReed && inside(S.nearReed.x, S.nearReed.z)) ctx.reed = true;
  if (parts.aimed) ctx.building = true;
  if (act) {
    if (act.kind === "catchFrog") ctx.frog = true;
    if (act.kind === "reap") ctx.grain = true;
    if (act.kind === "till") ctx.fieldGround = true;
    if (act.kind === "trench") ctx.ground = true;
    if (act.kind === "sow") ctx.sowField = true;
    if (act.kind === "butcher") ctx.carcass = true;
    if (act.kind === "cutGrass") ctx.grass = true;
    if (act.kind === "smash") ctx.boulder = true;
    if (act.kind === "mine") ctx.rockFace = true;
    if (act.kind === "smashStonePile") ctx.stone = true;
  }
  if (tool === "rod" && angling.castSpot()) ctx.water = true;
  if (tool === "bow" || tool === "spear") {
    hunting.gameAround().forEach(function (a) {
      if (!a.dead && inside(a.x, a.z)) ctx.animal = true;
    });
  }
  if (tool === "shovel" || tool === "trowel") {
    /* An open pit can be deepened, planted or filled in. */
    if (S.nearHole && inside(S.nearHole.x, S.nearHole.z)) ctx.ground = true;
    else if ((tool === "trowel" || !pits.shovelMode) && !pits.digBlockReason(pits.digSpot())) ctx.ground = true;
  }
  if (!ctx.grass && IA.TallGrass.TOOLS[tool] && tallGrassAhead()) ctx.grass = true;
  return ctx;
}
function updateActionSector(act, windfall) {
  var tool = S.tools.equipped;
  var dialogOpen = document.body.classList.contains("dialogOpen");
  if (hunting && (hunting.bowAim.draw.drawing || hunting.bowAim.share > 0.3)) {
    hideActionSector(); return;
  }
  if (!IA.ActionSector.shown({
    tool: tool, owned: !!S.tools[tool], mode: S.mode,
    swimming: S.swimming, diving: S.diving, climbing: !!climbing.climb,
    resting: S.resting, sleeping: S.sleeping, dialogOpen: dialogOpen
  })) { hideActionSector(); return; }
  var reach = IA.ActionSector.reach(tool);
  var valid = !!IA.ActionSector.applicable(tool, sectorContext(act, windfall));
  sectorState.valid = valid;
  sectorState.on = true;
  sectorState.reach = reach;
  /* Rebuild the terrain-following fan only when something moved. */
  var heading = controlHeading();
  var key = tool + "|" + Math.round(S.px * 100) + "|" + Math.round(S.pz * 100) +
    "|" + Math.round(heading * 200);
  if (key !== sectorState.key) {
    sectorState.key = key;
    var inner = Math.min(0.38, reach * 0.22);
    var pos = sectorGeo.attributes.position.array, i = 0;
    for (var r = 0; r <= SECTOR_RINGS; r++) {
      var dist = inner + (reach - inner) * r / SECTOR_RINGS;
      for (var s = 0; s <= SECTOR_SEGS; s++) {
        var heading2 = heading - IA.ActionSector.HALF +
          IA.ActionSector.HALF * 2 * s / SECTOR_SEGS;
        var x = S.px + Math.sin(heading2) * dist;
        var z = S.pz + Math.cos(heading2) * dist;
        pos[i++] = x;
        pos[i++] = Math.max(groundH(x, z), waterLevelAt(x, z)) + 0.14;
        pos[i++] = z;
      }
    }
    sectorGeo.attributes.position.needsUpdate = true;
    /* Outline path with rounded joins: inner arc, filleted outer
       corners, reach arc. Fixed point count, see SECTOR_POINTS. */
    var fillet = Math.min(0.45, reach * 0.18), pts = [];
    function polar(angle, d) {
      return [S.px + Math.sin(angle) * d, S.pz + Math.cos(angle) * d];
    }
    function bezier(p0, pc, p1) {
      for (var k = 1; k <= 4; k++) {
        var t = k / 4, u = 1 - t;
        pts.push([u * u * p0[0] + 2 * u * t * pc[0] + t * t * p1[0],
          u * u * p0[1] + 2 * u * t * pc[1] + t * t * p1[1]]);
      }
    }
    var a0 = heading - IA.ActionSector.HALF, a1 = heading + IA.ActionSector.HALF;
    var inset = fillet / reach;
    pts.push(polar(a0, inner), polar(a0, reach - fillet));
    bezier(polar(a0, reach - fillet), polar(a0, reach), polar(a0 + inset, reach));
    for (var s2 = 1; s2 < SECTOR_SEGS; s2++) {
      pts.push(polar(a0 + inset + (IA.ActionSector.HALF * 2 - inset * 2) * s2 / SECTOR_SEGS, reach));
    }
    bezier(polar(a1 - inset, reach), polar(a1, reach), polar(a1, reach - fillet));
    pts.push(polar(a1, inner));
    for (var s3 = 1; s3 < 8; s3++) {
      pts.push(polar(a1 - IA.ActionSector.HALF * 2 * s3 / 8, inner));
    }
    var line = sectorLineGeo.attributes.position.array, j = 0;
    for (var n = 0; n < SECTOR_POINTS; n++) {
      var at = pts[n], prev = pts[(n + SECTOR_POINTS - 1) % SECTOR_POINTS];
      var next = pts[(n + 1) % SECTOR_POINTS];
      var tx = next[0] - prev[0], tz = next[1] - prev[1];
      var tl = Math.hypot(tx, tz) || 1, nx = -tz / tl, nz = tx / tl;
      for (var side = -1; side <= 1; side += 2) {
        var vx = at[0] + nx * SECTOR_EDGE_W / 2 * side;
        var vz = at[1] + nz * SECTOR_EDGE_W / 2 * side;
        line[j++] = vx;
        line[j++] = Math.max(groundH(vx, vz), waterLevelAt(vx, vz)) + 0.17;
        line[j++] = vz;
      }
    }
    sectorLineGeo.attributes.position.needsUpdate = true;
  }
}

/* ================= Buildings ================= */
var softSprite = glowTexture(0.5, 0.55);

/* Caves, mine, old buildings and what there is to find in them. */
var places = IA.Places.create(THREE, {
  terrain: terrain, nature: nature, sandMap: groundTex.sand, mossTop: H(118), quality: softwareRenderer ? "low" : atmosphere.quality,
  ground: groundH, doors: doorUniform
});
scene.add(places.group);
/* What is left of the stone paths that once led to the ruins. */
var oldPaths = IA.OldPaths.onIsland(terrain, function (x, z, r) {
  var free = true;
  collisionGrid.near(x, z, function (c) { if (!c.soft && IA.CollisionGrid.distance(c, x, z) < r) free = false; });
  return free && !crags.near(x, z, r);
}, function (x, z) { var c = groundSkin(x, z); return smooth(0.45, 0.75, Math.min(c[0], c[1], c[2])); });
var oldPathsView = IA.OldPathsModel.create(THREE, {
  paths: oldPaths, materials: IA.PlaceParts.materials(THREE, nature, H(118), groundTex.sand), boxes: places.boxes,
  soil: groundMaterial, skin: groundSkin, shrub: nature.geo.shrub, bareAbove: H(95), low: softwareRenderer || atmosphere.quality === "low"
});
scene.add(oldPathsView.group);
(function settleCliffFoot() {
  var position = groundGeo.attributes.position;
  filledPits.concat(terrain.settleCliffFoot()).forEach(function (i) { position.array[i * 3 + 1] = terrainHeights[i]; });
  groundGeo.attributes.normal.array.set(terrainNormals(TERRAIN_SEG + 1, TERRAIN_STEP));
  position.needsUpdate = groundGeo.attributes.normal.needsUpdate = true;
  /* What was sea floor looks like the bank beside it, from the outside in. */
  var row = TERRAIN_SEG + 1, left = new Set(newShore);
  for (var round = 0; round < 6 && left.size; round++) {
    var done = [];
    left.forEach(function (i) {
      var near = [1, -1, row, -row, row + 1, -row - 1, row - 1, 1 - row].map(function (d) { return i + d; }).filter(function (k) { return !left.has(k) && terrainHeights[k] > 0; });
      if (!near.length) return;
      [[groundColors, 3], [groundAttrs, 3], [softGround.data, 4]].forEach(function (one) {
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
    groundAttrs[i * 3] *= 1 - smooth(0, 0.4, deep);
    groundAttrs[i * 3 + 1] = lerp(groundAttrs[i * 3 + 1], 2, smooth(0.1, 0.8, deep));
    groundAttrs[i * 3 + 2] *= 1 - smooth(0, 0.4, deep);
  }
  /* Little grass on mud and in the morass, sedge in the bog, all of it brownish. */
  var SOFT_TONES = [[0.14, 0.10, 0.06, 0.9], [0.11, 0.105, 0.05, 0.85], [0.21, 0.18, 0.075, 0.55], [0.30, 0.28, 0.25, 0.95]];
  for (i = 0; i < terrainHeights.length; i++) {
    for (var s = 0; s < 4; s++) {
      var share = s === 3 ? 1 - softGround.data[i * 4 + 3] / 255 : softGround.data[i * 4 + s] / 255;
      if (!share) continue;
      groundAttrs[i * 3] *= 1 - share * SOFT_TONES[s][3];
      for (var k3 = 0; k3 < 3; k3++) groundColors[i * 3 + k3] = lerp(groundColors[i * 3 + k3], SOFT_TONES[s][k3], share * 0.8);
    }
  }
  groundSoft.array.set(softGround.data);
  groundSoft.needsUpdate = true;
  groundGeo.attributes.aGround.needsUpdate = true;
  trenchView = IA.Trenches.view(THREE, {
    trenches: trenches, material: groundMaterial, water: waterLook.ditch, scene: scene, cut: cutGround,
    ground: { normals: groundGeo.attributes.normal.array, colors: groundColors, cover: groundAttrs, soft: groundSoft.array }
  });
  /* Fields of tall grass are seen from far beyond the drawn blades. */
  var cover = {};
  for (i = 0; i < terrainHeights.length; i++) {
    if (terrainHeights[i] < 2.4) continue;
    var gx = position.array[i * 3], gz = position.array[i * 3 + 2], high = tallGrassAt(gx, gz, cover);
    if (high < 0.02) continue;
    var dry = tallGrassDryness(gx, gz), k = high * 0.6;
    groundColors[i * 3] = lerp(groundColors[i * 3], lerp(0.16, 0.36, dry), k);
    groundColors[i * 3 + 1] = lerp(groundColors[i * 3 + 1], lerp(0.23, 0.29, dry), k);
    groundColors[i * 3 + 2] = lerp(groundColors[i * 3 + 2], lerp(0.07, 0.12, dry), k);
  }
  groundGeo.attributes.color.needsUpdate = true;
})();
places.buildAll();
/* Everything that can be discovered and is then shown on the map. */
var SIGHTS = LANDMARKS.concat(places.sights, vineRocks.rocks.slice(0, 3).map(function (rock, i) {
  /* Only counts for those who stand on top. */
  return { name: ["der Rankenfels", "der Papageienfels", "der Himmelsstein"][i], x: rock.x, z: rock.z, y: rock.y + rock.h + 13, r: rock.reach + 1, found: false };
}), rockArches.arches.map(function (a, i) {
  return { name: ["das Felsentor", "der Windbogen", "das Steinauge", "der Adlerbogen", "das Wolkentor", "der Mondbogen", "das Drachentor", "der Echobogen", "das Himmelstor", "der Riesenbogen"][i], x: a.x, z: a.z, r: 13, found: false };
}));

function freshState() {
  return IA.GameState.create(SPAWN, groundH(SPAWN.x, SPAWN.z));
}
/* The state of the running game; one object for good, resetGame() only refills it. */
var S = freshState();
var inventory = new IA.Inventory(S), toolBelt = new IA.ToolBelt(S);

/* On an island this large you may build repeatedly, e.g. a waystation at the lake. */
var campfires = [], huts = [], mats = [], beds = [], holes = [], wells = [], cabinets = [], fishTraps = [];
var workshops = IA.Workshops.create(THREE, {
  S: S, groundH: groundH, groundBaseY: groundBaseY, mat: mat, clad: clad, waterLook: waterLook,
  builtStoneMaterial: builtStoneMaterial, isNight: isNight, raise: (...args) => home.raise(...args)
});
/** Everything that was built or dug, without the pieces of modular bases. */
function everyBuilding() { return [].concat(huts, mats, beds, wells, cabinets, campfires, holes, workshops.all()); }
/* Bases built piece by piece; their boxes lie with those of the old places,
   so walking, camera, animals and shelter know them already. */
var parts = IA.BuildingMode.create(THREE, {
  scene: scene, boxes: places.boxes, materials: IA.PlaceParts.materials(THREE, nature, H(118), groundTex.sand),
  ground: groundH, water: waterLevelAt, blocked: partBlocked, player: function () { return S; }
});
/** What stands in the way of a piece at this height, or null. */
function partBlocked(x, z, y, radius) {
  if (forestStreamer.hasTreeWithin(x, z, radius + 0.3)) return "Ein Baum steht im Weg. Fälle ihn zuerst.";
  var spot = { x: x, z: z }, why = null;
  if (bridgeNear(x, z, radius) || rockNear(x, z, radius + 0.4) || crags.near(x, z, radius + 0.4)) return "Hier ist kein Platz.";
  collisionGrid.near(x, z, function (c) {
    if (!c.soft && !c.fallen && IA.CollisionGrid.distance(c, x, z) < radius) why = "Hier steht etwas im Weg.";
  });
  if (!why && nodes.some(function (n) { return n.available && !n.tree && Math.hypot(n.x - x, n.z - z) < radius + 0.4; })) why = "Hier liegt noch etwas. Sammle es zuerst ein.";
  if (why || y > groundH(x, z) + 3.5) return why;
  if (wrecks.some(function (w) { return Math.hypot(w.x - x, w.z - z) < radius + 4.8; })) return "Zu nah am Bootswrack.";
  if (huts.some(function (h) { return Math.hypot(h.x - x, h.z - z) < radius + Math.max(h.w, h.d) * 0.62; }) ||
      pits.anyNear(campfires, spot, radius + 1.6) || pits.anyNear(wells, spot, radius + 1.6) || pits.anyNear(workshops.all(), spot, radius + 1.6)) return "Zu nah an einem anderen Bauwerk.";
  if (pits.anyNear(mats.concat(beds, cabinets).filter(function (f) { return f.y == null; }), spot, radius + 1.4)) return "Hier stehen Möbel im Weg.";
  if (pits.anyNear(holes.filter(function (h) { return !IA.PitRules.isPatch(h); }), spot, radius + 1.2)) return "Hier ist eine Grube im Weg.";
  for (var n = 0; n < 9; n++) {
    var old = places.boxes.some(x + (n % 3 - 1) * 1.4, z + (Math.floor(n / 3) - 1) * 1.4, function (b, lx, lz) { return !b.piece && Math.abs(lx) < b.hx && Math.abs(lz) < b.hz; });
    if (old) return "Zu nah an altem Gemäuer.";
  }
  return null;
}
/** Furniture on the ground or on this storey of a base? */
function sameLevel(f) { return f.y == null ? S.py - groundH(f.x, f.z) < 2.4 : Math.abs(f.y - S.py) < 1.6; }

await loadStep(94, "Tiere ziehen ein …");
/* ================= Wildlife =================
   Deer, boars, monkeys, iguanas and macaws on land, sharks, mantas and
   turtles in the sea (wildlife.js). They are only there to be met. */
var animalVoices = {
  deerAlarm: function (v) { tone(520, 0.22, "sawtooth", 260, 0.10 * v); noiseBurst(0.12, 900, 0.10 * v); },
  boar: function (v) { [0, 160, 300].forEach(function (at) { setTimeout(function () { noiseBurst(0.10, 240, 0.35 * v); tone(95, 0.09, "sawtooth", 70, 0.09 * v); }, at); }); },
  boarAlarm: function (v) { tone(420, 0.35, "sawtooth", 180, 0.09 * v); noiseBurst(0.3, 500, 0.2 * v); },
  monkey: function (v) { [0, 130, 250].forEach(function (at) { setTimeout(function () { tone(880, 0.10, "sine", 1250, 0.07 * v); }, at); }); },
  monkeyAlarm: function (v) { [0, 90, 180, 270, 360].forEach(function (at) { setTimeout(function () { tone(1300, 0.08, "triangle", 900, 0.09 * v); }, at); }); },
  iguanaAlarm: function (v) { noiseBurst(0.25, 2600, 0.12 * v); },
  macaw: function (v) { [0, 260].forEach(function (at) { setTimeout(function () { tone(760, 0.2, "sawtooth", 540, 0.045 * v); noiseBurst(0.18, 1700, 0.12 * v); }, at); }); }
};
var hunt = new IA.Hunt();
var wildlife = IA.Wildlife.create(THREE, {
  ground: groundH,
  depth: function (x, z) {
    var ship = terrain.places.find("ship")[0];
    if (ship && Math.hypot(x - ship.x, z - ship.z) < 15 || rockWithin(x, z, 1.4)) return 0;
    return waterDepthAt(x, z);
  },
  spot: function (x, z) {
    return {
      height: groundH(x, z), slope: groundSlope(x, z), shore: terrain.shoreDistance(x, z), forest: terrain.forestMaskAt(x, z),
      water: waterDepthAt(x, z) > 0.05
    };
  },
  passable: function (x, z, animal) {
    var rules = animal.rules, free = true, h = groundH(x, z);
    if (h < 0.5 || waterDepthAt(x, z) > 0.25 || groundSlope(x, z) > rules.slope && Math.abs(h - groundH(animal.x, animal.z)) > 0.02) return false;
    if (!places.boxes.open(x, h + 0.75, z, rules.radius) || rockNear(x, z, rules.radius) || crags.covers(x, z, h, rules.radius)) return false;
    if (huts.some(function (hut) { return Math.hypot(hut.x - x, hut.z - z) < 5.5; })) return false;
    /* Something solid is only in the way when the step leads further into it. */
    collisionGrid.near(x, z, function (c) {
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

/** Puts a finished model into the world: what stands of its kind, and how wide it is in the way. */
var home = IA.HomeBuildings.create(THREE, {
  clamp, mulberry, reducedMotion, waterLevelAt, waterDepthAt, groundH, groundNormal, groundBaseY, shoreDistance, scene,
  get softwareRenderer() { return softwareRenderer; }, atmosphere, mat, clad, photoScans, waterLook, addCollider, boulderMaterials,
  builtStoneMaterial, bankedGroundH, wrecks, seaLife, raisedFloorAt, stoneFloorAt, controlHeading, softSprite, places, S,
  get campfires() { return campfires; }, get huts() { return huts; }, get mats() { return mats; }, get beds() { return beds; },
  get holes() { return holes; }, get wells() { return wells; }, get cabinets() { return cabinets; }, get fishTraps() { return fishTraps; },
  workshops, get sfx() { return sfx; }, recordDiscovery, canAfford, payCost, get crafting() { return crafting; }, toast, refreshHUD, bumpChip,
  absHours, get saving() { return saving; }
});
/** Cabinets and chests share one list; this is one kind of it. */
function saveStorage(c) { return [saving.r2(c.x), saving.r2(c.z), saving.r3(c.rot), c.storage.serialize()].concat(c.y != null ? saving.r2(c.y) : []); }
function storagesOf(kind) { return cabinets.filter(function (c) { return c.kind === kind; }); }
/** What the open or near storage is called: der Schrank, die Kiste. */
var STORAGE_WORDS = {
  cabinet: { name: "Schrank", the: "der Schrank", in: "Im Schrank", into: "in den Schrank", from: "aus dem Schrank", it: "ihn" },
  chest: { name: "Kiste", the: "die Kiste", in: "In der Kiste", into: "in die Kiste", from: "aus der Kiste", it: "sie" }
};
var BUILDINGS = IA.Catalogs.buildings;
var BUILD_ORDER = IA.Catalogs.buildOrder;
var TOOLS = IA.Catalogs.tools;
var TOOL_ORDER = IA.Catalogs.toolOrder;
/* ================= Game state ================= */

/* ================= Sound ================= */
var AC = null, masterGain = null, weatherSound = null;
function initAudio() {
  if (AC) { if (AC.resume) AC.resume(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = AC.createGain(); masterGain.gain.value = 0.5;
    masterGain.connect(AC.destination);
    /* Wave noise. */
    var len = AC.sampleRate * 3;
    var buf = AC.createBuffer(1, len, AC.sampleRate);
    var data = buf.getChannelData(0);
    var last = 0;
    for (var k = 0; k < len; k++) { var w = Math.random() * 2 - 1; last = (last + 0.03 * w) / 1.03; data[k] = last * 3.2; }
    var src = AC.createBufferSource(); src.buffer = buf; src.loop = true;
    var lp = AC.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 520;
    var wg = AC.createGain(); wg.gain.value = 0.16;
    var lfo = AC.createOscillator(); lfo.frequency.value = 0.09;
    var lfoG = AC.createGain(); lfoG.gain.value = 0.07;
    lfo.connect(lfoG); lfoG.connect(wg.gain);
    src.connect(lp); lp.connect(wg); wg.connect(masterGain);
    src.start(); lfo.start();
    /* Rain is bright noise, wind the same noise much lower. */
    var hiss = AC.createBuffer(1, len, AC.sampleRate), hissData = hiss.getChannelData(0);
    for (k = 0; k < len; k++) hissData[k] = (Math.random() * 2 - 1) * 0.5;
    var hissSource = AC.createBufferSource(); hissSource.buffer = hiss; hissSource.loop = true;
    var high = AC.createBiquadFilter(); high.type = "highpass"; high.frequency.value = 750;
    var tone = AC.createBiquadFilter(); tone.type = "lowpass"; tone.frequency.value = 5200;
    var band = AC.createBiquadFilter(); band.type = "bandpass"; band.frequency.value = 330; band.Q.value = 0.8;
    var rainGain = AC.createGain(), windGain = AC.createGain(), gust = AC.createOscillator(), gustDepth = AC.createGain();
    rainGain.gain.value = windGain.gain.value = 0;
    gust.frequency.value = 0.16; gustDepth.gain.value = 130;
    gust.connect(gustDepth); gustDepth.connect(band.frequency);
    hissSource.connect(high); high.connect(tone); tone.connect(rainGain); rainGain.connect(masterGain);
    hissSource.connect(band); band.connect(windGain); windGain.connect(masterGain);
    hissSource.start(); gust.start();
    weatherSound = { rain: rainGain, tone: tone, wind: windGain };
  } catch (e) { AC = null; }
}
function tone(freq, dur, type, slideTo, vol) {
  if (!AC) return;
  var o = AC.createOscillator(), g = AC.createGain();
  o.type = type || "sine"; o.frequency.value = freq;
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, AC.currentTime + dur);
  g.gain.setValueAtTime(vol || 0.22, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
  o.connect(g); g.connect(masterGain);
  o.start(); o.stop(AC.currentTime + dur + 0.02);
}
function noiseBurst(dur, freq, vol) {
  if (!AC) return;
  var len = Math.floor(AC.sampleRate * dur);
  var buf = AC.createBuffer(1, len, AC.sampleRate);
  var d = buf.getChannelData(0);
  for (var k = 0; k < len; k++) d[k] = (Math.random() * 2 - 1) * (1 - k / len);
  var src = AC.createBufferSource(); src.buffer = buf;
  var f = AC.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq;
  var g = AC.createGain(); g.gain.value = vol || 0.3;
  src.connect(f); f.connect(g); g.connect(masterGain);
  src.start();
}
var sfx = {
  /** Rolling thunder after the delay the distance asks for. */
  thunder: function (delay, strength) {
    if (!AC || S.mode !== "playing") return;
    var dur = 4.5, n = Math.floor(AC.sampleRate * dur), buf = AC.createBuffer(1, n, AC.sampleRate), d = buf.getChannelData(0), low = 0;
    var rolls = [0, 0.35 + Math.random() * 0.4, 0.9 + Math.random() * 0.7, 1.9 + Math.random()];
    for (var i = 0; i < n; i++) {
      var t = i / AC.sampleRate, e = 0;
      for (var r = 0; r < rolls.length; r++) if (t > rolls[r]) e += Math.exp(-(t - rolls[r]) * (r ? 1.7 : 3.2)) * (1 - r * 0.18) * Math.min(1, (t - rolls[r]) * 30);
      low += 0.045 * (Math.random() * 2 - 1 - low);
      d[i] = low * e * 3.4 * Math.min(1, (dur - t) * 2);
    }
    var src = AC.createBufferSource(), g = AC.createGain(), f = AC.createBiquadFilter();
    src.buffer = buf; f.type = "lowpass"; f.frequency.value = 180 + strength * 900; g.gain.value = 0.35 + strength * 0.8;
    src.connect(f); f.connect(g); g.connect(masterGain);
    src.start(AC.currentTime + delay);
    /* Close by it cracks before it rolls. */
    if (strength > 0.95) setTimeout(function () { noiseBurst(0.35, 2400, 0.55); noiseBurst(0.6, 700, 0.5); }, delay * 1000);
  },
  pickup: function () { tone(620, 0.14, "sine", 980, 0.22); noiseBurst(0.08, 1800, 0.10); },
  eat: function () { noiseBurst(0.16, 700, 0.28); setTimeout(function () { noiseBurst(0.16, 600, 0.24); }, 170); tone(340, 0.2, "sine", 520, 0.12); },
  hammer: function () { noiseBurst(0.07, 1100, 0.20); tone(210, 0.07, "triangle", 130, 0.12); },
  build: function () { noiseBurst(0.22, 240, 0.5); tone(120, 0.3, "triangle", 70, 0.35); setTimeout(function () { noiseBurst(0.18, 300, 0.4); }, 180); },
  jump: function () { tone(300, 0.18, "sine", 560, 0.10); },
  denied: function () { tone(190, 0.22, "square", 150, 0.08); },
  fanfare: function () { [523, 659, 784, 1047].forEach(function (f, idx) { setTimeout(function () { tone(f, 0.42, "triangle", null, 0.22); }, idx * 150); }); },
  chirp: function () { tone(2300 + Math.random() * 700, 0.12, "sine", 3100, 0.035); },
  chop: function () { noiseBurst(0.12, 900, 0.42); tone(140, 0.16, "triangle", 80, 0.32); },
  smash: function () { noiseBurst(0.2, 1500, 0.5); tone(220, 0.18, "square", 90, 0.18); setTimeout(function () { noiseBurst(0.14, 700, 0.3); }, 90); },
  dig: function () { noiseBurst(0.28, 420, 0.38); tone(95, 0.22, "triangle", 60, 0.22); },
  plant: function () { tone(520, 0.18, "sine", 780, 0.18); noiseBurst(0.14, 600, 0.16); },
  fell: function () { noiseBurst(0.7, 240, 0.55); tone(90, 0.8, "triangle", 45, 0.4); },
  drink: function () { tone(420, 0.16, "sine", 300, 0.16); setTimeout(function () { tone(480, 0.16, "sine", 320, 0.16); }, 150); setTimeout(function () { tone(560, 0.2, "sine", 380, 0.14); }, 300); },
  croak: function (near, tone01) {
    /* Two or three rattling calls. */
    for (var call = 0; call < 2 + Math.round(tone01); call++) for (var k = 0; k < 5; k++) {
      setTimeout(function () { tone(230 + tone01 * 140, 0.035, "sawtooth", 170 + tone01 * 90, 0.07 * near * near); }, call * 330 + k * 38);
    }
  },
  splash: function () { noiseBurst(0.3, 1200, 0.22); tone(500, 0.2, "sine", 760, 0.10); }
};

/* ================= HUD ================= */
var ICONS = {
  coconut: '<svg width="30" height="30" viewBox="0 0 32 32"><circle cx="16" cy="18" r="10" fill="#7a5a34"/><path d="M16 8c0-3 2-5 5-5-1 3-3 4.6-5 5z" fill="#4da653"/><circle cx="12.5" cy="15" r="1.6" fill="#4a3820"/><circle cx="19.5" cy="15" r="1.6" fill="#4a3820"/><circle cx="16" cy="20" r="1.6" fill="#4a3820"/></svg>',
  apple: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 10c-1.5-2.6-5-3.4-7.8-1.8C4.6 10.3 4 16 6 21.4c1.7 4.6 4.6 7 7 6.4 1-.3 2-.3 3 0 2.4.6 5.3-1.8 7-6.4C25 16 24.4 10.3 20.8 8.2 18 6.6 17.5 7.4 16 10z" fill="#d92323"/><path d="M16 10c-.2-2.6 1-4.6 3-6" stroke="#6d4c2f" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M17.5 6.5c1.8-1.8 4.4-2 6.4-1-.6 2.2-2.6 3.6-5 3.4-1.2-.1-1.8-1.2-1.4-2.4z" fill="#4da653"/><ellipse cx="11" cy="15" rx="2.2" ry="3.4" fill="#ff8a7a" opacity=".75" transform="rotate(-18 11 15)"/></svg>',
  pear: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 10c0-3 .6-5 2-7" stroke="#6d4c2f" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M17 7c2-3 5-4 8-3-1 3-4 5-8 3z" fill="#4da653"/><path d="M16 8c3 0 4 3 4.5 6 .7 3 4.5 5 4.5 9 0 4-4 6-9 6s-9-2-9-6c0-4 3.8-6 4.5-9C12 11 13 8 16 8z" fill="#c9c23a"/><ellipse cx="12" cy="21" rx="2" ry="3.6" fill="#eee98a" opacity=".8"/></svg>',
  plum: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 10c0-3 .6-5 2-7" stroke="#6d4c2f" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M17 7c2-3 5-4 8-3-1 3-4 5-8 3z" fill="#4da653"/><ellipse cx="16" cy="19" rx="8.5" ry="10" fill="#5a3286"/><path d="M17 9.5c2.5 5 2.5 13 0 19" stroke="#3e2062" stroke-width="1.6" fill="none"/><ellipse cx="11.5" cy="16" rx="2" ry="4" fill="#a68acb" opacity=".8"/></svg>',
  cherry: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M10 21C11 13 14 7 21 4c1 6 1 11 1 15" stroke="#6b8a3a" stroke-width="1.8" fill="none"/><path d="M20 4c3-2 6-1 8 1-2 3-6 3-8-1z" fill="#4da653"/><circle cx="10" cy="23" r="6" fill="#c01424"/><circle cx="22" cy="22" r="6" fill="#d42434"/><circle cx="8" cy="21" r="1.7" fill="#ff9aa2"/><circle cx="20" cy="20" r="1.7" fill="#ff9aa2"/></svg>',
  orange: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M17 7c2-3 5-4 8-3-1 3-4 5-8 3z" fill="#4da653"/><circle cx="16" cy="18" r="10.5" fill="#f08a1c"/><circle cx="16" cy="9" r="1.5" fill="#6b8a3a"/><circle cx="12" cy="14" r="2.6" fill="#ffc070" opacity=".85"/><circle cx="19" cy="21" r=".8" fill="#c96a0c"/><circle cx="15" cy="24" r=".8" fill="#c96a0c"/><circle cx="21" cy="16" r=".8" fill="#c96a0c"/></svg>',
  walnut: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 5c7 2 10 8 9.5 13S21 28 16 28 7 23 6.5 18 9 7 16 5z" fill="#b98a54"/><path d="M16 5v23M11 11c2 2-1 4 1 6s-1 4 1 6M21 11c-2 2 1 4-1 6s1 4-1 6" stroke="#7d5830" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>',
  chestnut: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 5c2 4 10 6 10 14 0 6-5 8-10 8S6 25 6 19C6 11 14 9 16 5z" fill="#6e3318"/><path d="M7 21c3 3 15 3 18 0-1 4-5 6-9 6s-8-2-9-6z" fill="#d8b48a"/><path d="M10 17c.5-3 2-5 4-6" stroke="#c07a50" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  hazelnut: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M7 14c0-6 4-9 9-9s9 3 9 9l-3-2-3 3-3-3-3 3-3-3z" fill="#8aa24a"/><path d="M8 14c2-1 14-1 16 0 1 7-4 13-8 14-4-1-9-7-8-14z" fill="#b87a40"/><path d="M12 17c0 3 1 6 3 8" stroke="#e0b080" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M7 14c0-6 4-9 9-9s9 3 9 9l-3-1.5-3 2.5-3-2.5-3 2.5-3-2.5z" fill="#8aa24a"/></svg>',
  berry: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 12c-1-4 1-7 5-8 0 4-2 7-5 8z" fill="#4da653"/><circle cx="11" cy="17" r="6" fill="#d93a4e"/><circle cx="21" cy="17" r="6" fill="#c22e42"/><circle cx="16" cy="24" r="6" fill="#e84a5e"/><circle cx="9" cy="15" r="1.7" fill="#ffb3bc"/><circle cx="19" cy="15" r="1.7" fill="#ffb3bc"/><circle cx="14" cy="22" r="1.7" fill="#ffc9cf"/></svg>',
  wood: '<svg width="30" height="30" viewBox="0 0 32 32"><rect x="3" y="11" width="24" height="10" rx="5" fill="#8a6544"/><circle cx="27" cy="16" r="5" fill="#d9b98a"/><circle cx="27" cy="16" r="2.6" fill="none" stroke="#b08d57" stroke-width="1.4"/><path d="M6 14.5h15M6 18h13" stroke="#6d4c2f" stroke-width="1.6" stroke-linecap="round"/></svg>',
  stone: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 24 9 12l8-5 9 6 1 11z" fill="#8d8a80"/><path d="M9 12l8 4 9-3M17 16l-1 8" stroke="#6d6a61" stroke-width="1.6" fill="none"/><path d="M9 12l8-5 3 6-8 3z" fill="#a5a29a"/></svg>',
  fire: '<svg width="38" height="38" viewBox="0 0 32 32"><path d="M16 2c2 5 8 8.5 8 15a8 8 0 1 1-16 0c0-4 2.4-6.6 4.4-9.4.7 2 1.8 3.2 3.6 4C15.4 8.4 15.2 5 16 2z" fill="#f59a23"/><path d="M16 13c1.2 2.6 4 4.2 4 7.4a4 4 0 1 1-8 0c0-3.2 2.8-4.8 4-7.4z" fill="#ffd23e"/></svg>',
  hut: '<svg width="38" height="38" viewBox="0 0 32 32"><path d="M3 15 16 4l13 11-2.4 2.6L16 8.4 5.4 17.6z" fill="#c2a15a"/><rect x="8" y="16" width="16" height="11" fill="#9a7448"/><rect x="13.5" y="19" width="5" height="8" fill="#4a3820"/><path d="M8 20h16M8 23.5h16" stroke="#75543a" stroke-width="1.3"/></svg>',
  house: '<svg width="38" height="38" viewBox="0 0 32 32"><path d="M2 14 16 3l14 11-2.4 2.6L16 7.4 4.4 16.6z" fill="#9a4a38"/><rect x="6" y="15" width="20" height="13" fill="#e6d9bd"/><rect x="13.5" y="19" width="5" height="9" fill="#5f4128"/><rect x="8" y="18" width="4" height="4" fill="#ffd98a"/><rect x="20" y="18" width="4" height="4" fill="#ffd98a"/><rect x="22" y="5" width="3.4" height="6" fill="#8d7a6a"/></svg>',
  mat: '<svg width="38" height="38" viewBox="0 0 32 32"><path d="M9 7h20l-6 19H3z" fill="#c9a862"/><path d="M8.2 9.6h20M7.4 12.2h20M6.6 14.8h20M5.8 17.4h20M5 20h20M4.2 22.6h20" stroke="#a07f42" stroke-width="1"/><path d="m13 7-6 19M19 7l-6 19M25 7l-6 19" stroke="#6b4f2a" stroke-width="1.1"/><rect x="8" y="4" width="22" height="5" rx="2.5" fill="#dcbf7c" stroke="#8a6a35" stroke-width=".8"/></svg>',
  sleepMat: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M8 9h17v14H8z" fill="#c9a862"/><path d="M8 11.8h17M8 14.6h17M8 17.4h17M8 20.2h17" stroke="#a07f42" stroke-width="1"/><ellipse cx="25" cy="16" rx="3.6" ry="7" fill="#dcbf7c"/><path d="M25 11.4c2.6 1.4 2.6 7.6 0 9.2-2-1-2-6 0-6.4 1 .4 1 3 0 3.6" fill="none" stroke="#7d5f30" stroke-width="1.1"/><path d="M8 9c-3 2-3 12 0 14" fill="#b8954f"/><path d="M12 8.6v14.8M19.5 8.6v14.8" stroke="#6b4f2a" stroke-width="1.8"/></svg>',
  reed: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M11 29C10 20 9 14 7 8M16 29V6M21 29c1-9 2-14 4-19" stroke="#7f9a4c" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M15 28C13 20 10 17 5 16c4 3 7 7 8 12zM18 28c1-9 4-12 9-14-4 4-6 8-7 14z" fill="#94ad5a"/><rect x="14" y="4" width="4" height="9" rx="2" fill="#7a4a26"/><rect x="5" y="6" width="3.6" height="7.5" rx="1.8" fill="#8a552d" transform="rotate(-12 7 10)"/></svg>',
  well: '<svg width="38" height="38" viewBox="0 0 32 32"><rect x="6" y="7" width="2.8" height="17" fill="#7c4a26"/><rect x="23.2" y="7" width="2.8" height="17" fill="#7c4a26"/><path d="M4 9 16 2.5 28 9" fill="none" stroke="#8a4f35" stroke-width="3" stroke-linecap="round"/><rect x="8.8" y="10.5" width="14.4" height="2.4" fill="#9a6b3f"/><path d="M16 13v4.5" stroke="#5f4128" stroke-width="1.5"/><path d="M13.8 17.5h4.4l-.8 3.6h-2.8z" fill="#6b4a2c"/><ellipse cx="16" cy="26.5" rx="11" ry="3.8" fill="#8d979f"/><ellipse cx="16" cy="25.5" rx="8.6" ry="2.7" fill="#3f9ec9"/></svg>',
  rope: '<svg width="30" height="30" viewBox="0 0 32 32"><g fill="none" stroke="#b99a5c" stroke-width="3.4"><ellipse cx="15" cy="20" rx="11" ry="6.5"/><ellipse cx="15" cy="16" rx="10" ry="6"/><ellipse cx="15" cy="12" rx="9" ry="5.4"/><path d="M24 13c4 3 4 9 2 15"/></g><path d="M5 18l2 3M10 24l1 3M18 24l0 3M6 13l2 3M12 16l0 3M19 15l1 3" stroke="#8a6f3c" stroke-width="1.2"/></svg>',
  ladder: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M10 30L13 2M24 30L21 2" stroke="#8b6239" stroke-width="3" stroke-linecap="round"/><path d="M12 7h10M11.5 12h11M11 17h12M10.5 22h13M10 27h14" stroke="#b98a55" stroke-width="2.4" stroke-linecap="round"/></svg>',
  chest: '<svg width="38" height="38" viewBox="0 0 32 32"><path d="M4 8h24l1.5 6h-27z" fill="#a06a3a"/><path d="M4 8h24l.6 2.4H3.4z" fill="#8a5a33"/><rect x="3.5" y="14" width="25" height="12" fill="#8a5a33"/><path d="M3.5 18h25M3.5 22h25" stroke="#6d4423" stroke-width="1.2"/><path d="M8 8v18M24 8v18" stroke="#5f3d1e" stroke-width="2.6"/><rect x="13.5" y="12.5" width="5" height="5.5" rx="1" fill="#3b3a3a"/><circle cx="16" cy="15.2" r="1" fill="#d9b04a"/></svg>',
  cabinet: '<svg width="38" height="38" viewBox="0 0 32 32"><rect x="4" y="3" width="24" height="3" rx="1" fill="#6d4423"/><rect x="6" y="6" width="20" height="21" fill="#8a5a33"/><rect x="8" y="8.5" width="7" height="7.5" fill="#a06a3a"/><rect x="17" y="8.5" width="7" height="7.5" fill="#96622f"/><rect x="8" y="17.5" width="7" height="7" fill="#96622f"/><rect x="17" y="17.5" width="7" height="7" fill="#a06a3a"/><path d="M16 6v21" stroke="#5f3d1e" stroke-width="1.6"/><circle cx="14.2" cy="16.5" r="1.3" fill="#3d2c1a"/><circle cx="17.8" cy="16.5" r="1.3" fill="#3d2c1a"/><rect x="5" y="27" width="22" height="2.4" fill="#6d4423"/></svg>',
  vessel: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 11h20c0 8-4.4 14-10 14S6 19 6 11z" fill="#6b4a2c"/><ellipse cx="16" cy="11" rx="10" ry="3.2" fill="#f3ead8"/><ellipse cx="16" cy="11" rx="8.2" ry="2.3" fill="#4fc3e8"/><path d="M9 17c1.6 2.6 4 4 7 4" stroke="#8a6238" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  bed: '<svg width="38" height="38" viewBox="0 0 32 32"><rect x="3" y="9" width="4" height="15" fill="#75543a"/><rect x="3" y="17" width="26" height="5" fill="#8a6544"/><rect x="7" y="13.5" width="22" height="4.5" rx="1.6" fill="#e8e0cc"/><rect x="15" y="14.5" width="14" height="4" rx="1.4" fill="#3e7a8a"/><rect x="7.5" y="11.5" width="7" height="3.6" rx="1.6" fill="#ffffff"/><path d="M5 22v5M27 22v5" stroke="#75543a" stroke-width="2.6"/></svg>',
  axe: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M13 29 21 9" stroke="#9a6b3f" stroke-width="3.4" stroke-linecap="round"/><path d="M17 3c5-1 9 2 10 7-3.6.4-6.4-.6-8.6-3L16 12l-3.4-3.4L16 5.2C16.3 4.3 16.6 3.6 17 3z" fill="#b9c2c9"/><path d="M23.6 5.4c1.9 1.2 3 2.8 3.4 4.6-1.6.2-3.1-.1-4.4-.9z" fill="#e3eaef"/></svg>',
  shovel: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M20 4l-8.5 13" stroke="#9a6b3f" stroke-width="3.2" stroke-linecap="round"/><path d="M17.5 2.5h6l1 4.5-4.2 1.6-3.8-2.4z" fill="#5f4128"/><path d="M11.5 16.5c-3.4 2-5 6-4.6 10.6 4.4.6 8.4-1.2 10.4-4.6l-3-4z" fill="#b9c2c9"/><path d="M9 25.5c2.4.2 4.8-.8 6.4-2.8" stroke="#e3eaef" stroke-width="1.8" fill="none"/></svg>',
  hammer: '<svg width="30" height="30" viewBox="0 0 32 32"><g transform="rotate(28 16 16)"><path d="M16 9v20" stroke="#9a6b3f" stroke-width="3.6" stroke-linecap="round"/><path d="M7 4.6h5.4l1.2 1.2h4.8l1.2-1.2H25v8.2h-5.4l-1.2-1.2h-4.8l-1.2 1.2H7z" fill="#b9c2c9"/><path d="M7 10h5.8l1 1h4.4l1-1H25v2.8h-5.4l-1.2-1.2h-4.8l-1.2 1.2H7zM7 4.6h2v8.2H7zM23 4.6h2v8.2h-2z" fill="#8d979f"/></g></svg>',
  hand: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M10 27V13.5a2.2 2.2 0 0 1 4.4 0V9a2.2 2.2 0 0 1 4.4 0v4.2a2.2 2.2 0 0 1 4.4 0v2.6a2.2 2.2 0 0 1 4.4.6c.4 5.6-1.2 9.4-4.4 11.6-3.4 2.3-8.6 1.8-11.2-1z" fill="#e8b98a"/><path d="M10 20c-2-1-4.4.4-4.2 2.6.2 2.6 2.6 4.4 5.2 4.8" fill="#d9a06b"/></svg>',
  backpack: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M11 9a5 5 0 0 1 10 0" fill="none" stroke="#5f4128" stroke-width="2.6"/><rect x="6" y="9" width="20" height="19" rx="5" fill="#3e7a8a"/><rect x="10" y="17" width="12" height="8" rx="3" fill="#2f5f6d"/><path d="M6 14h20" stroke="#2f5f6d" stroke-width="2.4"/><rect x="13.6" y="12.2" width="4.8" height="3.6" rx="1" fill="#ffd97a"/></svg>',
  fish: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M3 16c4-6 9-9 15-9 5 0 9 3.4 11 9-2 5.6-6 9-11 9-6 0-11-3-15-9z" fill="#3d8a96"/><path d="M5 16 1.5 9.5c2.4.4 4.6 1.8 6 4L6 16l1.5 2.5c-1.4 2.2-3.6 3.6-6 4z" fill="#2e6f7e"/><path d="M8 13.5c5-2 11-2 16 0" stroke="#e8b34b" stroke-width="2.2" fill="none"/><circle cx="23.5" cy="13.5" r="1.9" fill="#10181c"/><circle cx="24.2" cy="12.8" r=".6" fill="#fff"/><path d="M14 9c1.5-2.4 4-3.4 6.4-3-0.8 2.2-2.4 3.8-4.6 4.6z" fill="#4d8b96"/></svg>',
  crab: '<svg width="30" height="30" viewBox="0 0 32 32"><ellipse cx="16" cy="18" rx="8.5" ry="6" fill="#a3542f"/><path d="M9 15c2.4-1.6 11.6-1.6 14 0" stroke="#6e3b26" stroke-width="1.8" fill="none"/><circle cx="12.5" cy="10.5" r="1.8" fill="#14100c"/><circle cx="19.5" cy="10.5" r="1.8" fill="#14100c"/><path d="M12.8 12.2 13.4 14M19.2 12.2 18.6 14" stroke="#7a4a2e" stroke-width="1.8"/><path d="M8 13C5 11 3.4 8.6 3.8 5.6c2.8.2 5 1.8 6 4.4zM24 13c3-2 4.6-4.4 4.2-7.4-2.8.2-5 1.8-6 4.4z" fill="#c47a45"/><path d="M8 21 3 25M9.5 23.5 6 28M24 21l5 4M22.5 23.5 26 28" stroke="#7a452a" stroke-width="2.2" stroke-linecap="round"/></svg>',
  frog: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M5 25c-2-5 1-9 4-10 1-4 4-6 7-6s6 2 7 6c3 1 6 5 4 10l-5 1H10z" fill="#5f9a3a"/><ellipse cx="16" cy="21.5" rx="6" ry="4.5" fill="#d9dfa4"/><circle cx="11" cy="9.5" r="3.2" fill="#5f9a3a"/><circle cx="21" cy="9.5" r="3.2" fill="#5f9a3a"/><circle cx="11" cy="9.2" r="1.5" fill="#1c1c12"/><circle cx="21" cy="9.2" r="1.5" fill="#1c1c12"/><path d="M11 15c3 2 7 2 10 0" stroke="#2f5a1e" stroke-width="1.4" fill="none" stroke-linecap="round"/></svg>',
  net: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M5 28 16 15" stroke="#9a6b3f" stroke-width="3" stroke-linecap="round"/><path d="M14 13c-1 7 3 11 10 12 4-5 5-10 3-15" fill="#e9e2c4" fill-opacity=".35" stroke="#cfc39c" stroke-width="1"/><path d="M17 15l8 9M21 14l5 6M15 19l11-6M18 23l9-6" stroke="#cfc39c" stroke-width="1"/><ellipse cx="20.5" cy="10.5" rx="7.5" ry="5" transform="rotate(-20 20.5 10.5)" fill="none" stroke="#9a6b3f" stroke-width="2.2"/></svg>',
  starfish: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 3l3.2 8.2 8.8.6-6.8 5.6 2.2 8.6L16 21.4 8.6 26l2.2-8.6L4 11.8l8.8-.6z" fill="#e8762c"/><circle cx="16" cy="15" r="2" fill="#f6c88a"/><circle cx="16" cy="9" r="1.2" fill="#f6c88a"/><circle cx="10" cy="14" r="1.2" fill="#f6c88a"/><circle cx="22" cy="14" r="1.2" fill="#f6c88a"/><circle cx="12.5" cy="20.5" r="1.2" fill="#f6c88a"/><circle cx="19.5" cy="20.5" r="1.2" fill="#f6c88a"/></svg>',
  shell: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 4c6 0 11 5.4 11 12.4 0 5-3 8.6-6.4 10.6H11.4C8 25 5 21.4 5 16.4 5 9.4 10 4 16 4z" fill="#f2e2cc"/><path d="M16 6v20M10.5 8.5 12.5 26M21.5 8.5 19.5 26M6.5 13h19M7.5 19h17" stroke="#d9a88a" stroke-width="1.7" fill="none"/><rect x="11" y="25.5" width="10" height="3" rx="1.4" fill="#cbb59a"/></svg>',
  rod: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 28 25 4" stroke="#4a5d3a" stroke-width="2.6" stroke-linecap="round"/><path d="M6 28l3.4-4.4" stroke="#c8a06a" stroke-width="4" stroke-linecap="round"/><circle cx="11" cy="19" r="3" fill="none" stroke="#9a7a3c" stroke-width="2"/><path d="M25 4c2.4 4 2.4 8.4 0 12.4" stroke="#e8e4d4" stroke-width="1.4" fill="none"/><circle cx="25" cy="18.5" r="2.4" fill="#d93a2e"/><path d="M22.6 18.5h4.8" stroke="#f4f1e6" stroke-width="1.6"/></svg>',
  porcini: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M5 15c0-6 5-10 11-10s11 4 11 10z" fill="#8a5a33"/><path d="M5 15h22c-1 2-4 3-11 3S6 17 5 15z" fill="#d9b95e"/><path d="M12 18h8l1.6 9c-3.4 1.6-7.8 1.6-11.2 0z" fill="#e8dcc2"/></svg>',
  chanterelle: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M4 8c4 3 8 4.4 12 4.4S24 11 28 8c-.8 5-3.4 8.4-6.6 10.4L19 28h-6l-2.4-9.6C7.4 16.4 4.8 13 4 8z" fill="#f0a92e"/><path d="M9 12c2.4 2.4 4 5 4.6 8M23 12c-2.4 2.4-4 5-4.6 8M16 12.4V26" stroke="#c97e1a" stroke-width="1.7" fill="none"/></svg>',
  parasol: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M3 13C6 6 11 3.4 16 3.4S26 6 29 13c-4 1.8-8.4 2.6-13 2.6S7 14.8 3 13z" fill="#cdb894"/><circle cx="16" cy="8" r="2.4" fill="#8a5a33"/><circle cx="10" cy="10.5" r="1.5" fill="#a07a4a"/><circle cx="22" cy="10.5" r="1.5" fill="#a07a4a"/><path d="M15 15.5h2l.8 13h-3.6z" fill="#e2d4b4"/><ellipse cx="16" cy="20" rx="4" ry="1.6" fill="#f2e8d2"/></svg>',
  russula: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M5 15c0-6.4 5-10.6 11-10.6S27 8.6 27 15z" fill="#c23b4a"/><path d="M5 15h22c-1 2.2-4.4 3.2-11 3.2S6 17.2 5 15z" fill="#f6f0e2"/><path d="M13 18h6l1 9.4c-2.6 1.2-5.4 1.2-8 0z" fill="#ffffff"/></svg>',
  flyAgaric: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M4 16C4 8.6 9.4 4 16 4s12 4.6 12 12z" fill="#d92e22"/><circle cx="11" cy="10" r="1.9" fill="#fff"/><circle cx="19" cy="8.6" r="1.5" fill="#fff"/><circle cx="22.5" cy="13" r="1.7" fill="#fff"/><circle cx="14.5" cy="13.6" r="1.3" fill="#fff"/><path d="M13 16h6l1.2 11.4c-2.8 1.3-5.6 1.3-8.4 0z" fill="#ffffff"/></svg>',
  daisy: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 17v11" stroke="#4da653" stroke-width="2.6"/><g fill="#ffffff"><ellipse cx="16" cy="6" rx="2.6" ry="4.6"/><ellipse cx="16" cy="18" rx="2.6" ry="4.6" transform="rotate(180 16 12)"/><ellipse cx="9" cy="12" rx="4.6" ry="2.6"/><ellipse cx="23" cy="12" rx="4.6" ry="2.6"/><ellipse cx="11" cy="7" rx="4" ry="2.3" transform="rotate(-42 11 7)"/><ellipse cx="21" cy="7" rx="4" ry="2.3" transform="rotate(42 21 7)"/></g><circle cx="16" cy="12" r="3.6" fill="#f5b921"/></svg>',
  poppy: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 17v11" stroke="#4da653" stroke-width="2.6"/><path d="M16 15C10 15 6.4 11 6.8 5.6 10 4 13.6 5.2 16 8c2.4-2.8 6-4 9.2-2.4C25.6 11 22 15 16 15z" fill="#e0332a"/><circle cx="16" cy="11" r="2.6" fill="#2e2430"/></svg>',
  cornflower: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 17v11" stroke="#4da653" stroke-width="2.6"/><path d="M16 3l2 5 4.6-3.4-1 5.4 5.4.6-4 3.8 3.4 4.2-5.4-.6.4 5.4L16 19l-5.4 4.8.4-5.4-5.4.6 3.4-4.2-4-3.8 5.4-.6-1-5.4L14 8z" fill="#4a6fd9"/><circle cx="16" cy="13" r="3" fill="#7a4a9e"/></svg>',
  buttercup: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 17v11" stroke="#4da653" stroke-width="2.6"/><g fill="#ffd23e"><circle cx="16" cy="7" r="4.4"/><circle cx="9.4" cy="12" r="4.4"/><circle cx="22.6" cy="12" r="4.4"/><circle cx="12" cy="17.4" r="4.2"/><circle cx="20" cy="17.4" r="4.2"/></g><circle cx="16" cy="12.6" r="2.8" fill="#e09a1a"/></svg>',
  lavender: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M11 28c0-6 .6-10 2-14M16 28V12M21 28c0-6-.6-10-2-14" stroke="#5d8a4e" stroke-width="2.2" fill="none"/><g fill="#8a6fc9"><ellipse cx="13" cy="10" rx="2.8" ry="4.6"/><ellipse cx="16" cy="7.6" rx="3" ry="5"/><ellipse cx="19" cy="10" rx="2.8" ry="4.6"/></g></svg>',
  clover: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 18v10" stroke="#4da653" stroke-width="2.6"/><circle cx="11" cy="13" r="5" fill="#3f9e4d"/><circle cx="21" cy="13" r="5" fill="#46ad55"/><circle cx="16" cy="8.4" r="5" fill="#54bd64"/><circle cx="16" cy="15.5" r="3.4" fill="#e8a0bc"/></svg>',
  knife: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M7 25 19 13" stroke="#9a6b3f" stroke-width="4" stroke-linecap="round"/><path d="M17 15 28 4c.6 4.6-1.4 9.4-5.4 12.4L19 20z" fill="#c7d0d7"/><path d="M20.5 14.5 27 7.5c0 3.4-1.6 6.6-4.4 8.8z" fill="#e8eef2"/><rect x="15.6" y="15.6" width="4.6" height="2.6" rx="1" transform="rotate(-45 17.9 16.9)" fill="#6d6a61"/></svg>',
  birchBark: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M8 4c5-1.6 11-1.6 16 0v20c-5 1.8-11 1.8-16 0z" fill="#f4efe2"/><path d="M8 4c2 6.4 2 13.6 0 20 2.4.9 5 1.4 7.6 1.4C13.8 18.6 13.6 11 15.4 3.2 12.8 3.2 10.3 3.5 8 4z" fill="#e2d8c2"/><path d="M11 9h5M18 12h6M12 17h6M19 21h5M11 22.5h3.4" stroke="#2c2620" stroke-width="1.9" stroke-linecap="round"/></svg>',
  clay: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M5 23c-1-5 2.4-9 7-9.4C13.4 9.6 17.4 7 21 8.6c4 1.8 5.6 6.4 4 10.4 1.8 1.6 1.4 4.6-.8 5.6H8.4C6.4 24.4 5.4 24 5 23z" fill="#a9714b"/><path d="M10 18c2.4-1.4 5.4-1.6 8-.4M13 22h8" stroke="#8a5636" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="20" cy="13" r="2" fill="#c08a5e"/></svg>',
  clayPot: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M10 6h12l-1 3.4c3 1.8 4.6 4.8 4.6 8.2 0 5-4 8.4-9.6 8.4S6.4 22.6 6.4 17.6c0-3.4 1.6-6.4 4.6-8.2z" fill="#b3552e"/><ellipse cx="16" cy="6.4" rx="6" ry="1.9" fill="#7c3a20"/><ellipse cx="16" cy="6.2" rx="4.6" ry="1.3" fill="#3d2417"/><path d="M9.4 15c1.8 1 4 1.5 6.6 1.5s4.8-.5 6.6-1.5" stroke="#8f4426" stroke-width="2" fill="none"/></svg>',
  brick: '<svg width="30" height="30" viewBox="0 0 32 32"><rect x="3" y="7" width="26" height="8" rx="1.6" fill="#b3552e"/><rect x="3" y="17" width="26" height="8" rx="1.6" fill="#a04a28"/><path d="M11 7v8M21 7v8M6 17v8M16 17v8M26 17v8M3 15h26" stroke="#e8d9c2" stroke-width="1.7"/><path d="M5 10.5h4M23 20.5h4" stroke="#c97a4e" stroke-width="1.6" stroke-linecap="round"/></svg>',
  furnace: '<svg width="38" height="38" viewBox="0 0 32 32"><path d="M6 27c-1-8 1-14 5-17.6C13.4 7 15 6.4 16 6.4s2.6.6 5 3c4 3.6 6 9.6 5 17.6z" fill="#8d8578"/><path d="M13.4 6.6h5.2L17.8 2h-3.6z" fill="#a9714b"/><path d="M7 16.4c5.6-1.4 12.4-1.4 18 0M8 21.6c5-1.2 11-1.2 16 0" stroke="#6e675c" stroke-width="1.7" fill="none"/><path d="M11.6 27v-5.4a4.4 4.4 0 0 1 8.8 0V27z" fill="#2a1408"/><path d="M16 17.6c1 1.8 2.6 2.8 2.6 4.8a2.7 2.7 0 1 1-5.4 0c0-2 1.8-3 2.8-4.8z" fill="#f59a23"/><rect x="4" y="27" width="24" height="2.4" fill="#6e675c"/></svg>',
  charcoal: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 22 9 11l7-3 6 5 3 9z" fill="#2b2723"/><path d="M9 11l7 5 6-3M16 16l-1 6" stroke="#57504a" stroke-width="1.7" fill="none"/><path d="M9 11l7-3 2 4-6 3z" fill="#45403a"/><circle cx="13" cy="20" r="1.4" fill="#ff7a1e"/></svg>',
  ironBar: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M5 20 10 12h14l3 8z" fill="#9aa2ab"/><path d="M10 12h14l-2 4H12z" fill="#c3ccd4"/><path d="M5 20h22v3H5z" fill="#6e767f"/></svg>',
  copperBar: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M5 20 10 12h14l3 8z" fill="#c47a45"/><path d="M10 12h14l-2 4H12z" fill="#e0a06a"/><path d="M5 20h22v3H5z" fill="#9a5a30"/></svg>',
  metalParts: '<svg width="30" height="30" viewBox="0 0 32 32"><circle cx="12" cy="13" r="6.4" fill="none" stroke="#9aa2ab" stroke-width="3.4"/><path d="M12 4v4M12 18v4M3 13h4M17 13h4M6 7l3 3M15 16l3 3M18 7l-3 3" stroke="#9aa2ab" stroke-width="3"/><path d="M19 24h9M23.5 19.5v9" stroke="#c47a45" stroke-width="3.2" stroke-linecap="round"/></svg>',
  kiln: '<svg width="38" height="38" viewBox="0 0 32 32"><path d="M4 27c1-8 5.4-13 12-13s11 5 12 13z" fill="#5d4a33"/><path d="M7 21c5.4-1.6 12.6-1.6 18 0M10 16.4c3.8-1.2 8.2-1.2 12 0" stroke="#4a3a28" stroke-width="1.8" fill="none"/><ellipse cx="16" cy="13.6" rx="3.4" ry="1.5" fill="#2a1408"/><path d="M14 10c-1.4-2.4 1.4-3.4 0-6M19 10.6c-1.4-2.4 1.4-3.4 0-6" stroke="#b8b4ac" stroke-width="2" fill="none" stroke-linecap="round"/><rect x="3" y="27" width="26" height="2.4" fill="#6e675c"/></svg>',
  forge: '<svg width="38" height="38" viewBox="0 0 32 32"><path d="M5 13 16 5l11 8-2 2.4L16 9.4l-9 6z" fill="#a9714b"/><rect x="14.6" y="1.6" width="2.8" height="4.4" fill="#6e675c"/><rect x="7" y="16" width="12" height="9" fill="#8d8578"/><ellipse cx="13" cy="16.4" rx="4.6" ry="1.8" fill="#2a1408"/><path d="M13 10.4c.8 1.8 2.2 2.6 2.2 4.4a2.3 2.3 0 1 1-4.6 0c0-1.8 1.6-2.6 2.4-4.4z" fill="#f59a23"/><path d="M20 25h9l-2.4-3.4h-4z" fill="#9aa2ab"/><rect x="23" y="25" width="3" height="4" fill="#6e767f"/></svg>',
  smokehouse: '<svg width="38" height="38" viewBox="0 0 32 32"><path d="M4 12 16 4l12 8-2 2.4L16 7.4 6 14.4z" fill="#a9714b"/><rect x="21" y="2" width="3" height="6" fill="#8d7a6a"/><path d="M22.5 0c-1 1.4 1 2 0 3.4" stroke="#b8b4ac" stroke-width="1.6" fill="none"/><rect x="7" y="13" width="18" height="10" fill="#7c4a26"/><path d="M7 16.4h18M7 19.8h18" stroke="#5f4128" stroke-width="1.6"/><path d="M12 13v6M16 13v7M20 13v6" stroke="#d9c9a8" stroke-width="1.2"/><ellipse cx="12" cy="20.5" rx="1.8" ry="2.8" fill="#b5763a"/><ellipse cx="16" cy="21.5" rx="2" ry="3" fill="#9a4a34"/><ellipse cx="20" cy="20.5" rx="1.8" ry="2.6" fill="#c47a45"/><rect x="5" y="23" width="22" height="5" fill="#8d8578"/><path d="M16 23.6c.8 1.2 1.8 1.8 1.8 3a1.9 1.9 0 1 1-3.8 0c0-1.2.8-2 2-3z" fill="#f59a23"/></svg>',
  smokedFish: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M3 17c4-6 9-9 15-9 5 0 9 3.4 11 9-2 5.6-6 9-11 9-6 0-11-3-15-9z" fill="#b5763a"/><path d="M5 17 1.5 10.5c2.4.4 4.6 1.8 6 4L6 17l1.5 2.5c-1.4 2.2-3.6 3.6-6 4z" fill="#96602e"/><path d="M9 12c1.6 3.4 1.6 6.6 0 10M15 10.4c1.8 4.4 1.8 8.8 0 13.2" stroke="#7c4a26" stroke-width="1.8" fill="none"/><circle cx="23.5" cy="14.5" r="1.9" fill="#241408"/><path d="M11 7c-1-2 1-3 0-5M17 7c-1-2 1-3 0-5" stroke="#b8b4ac" stroke-width="1.7" fill="none" stroke-linecap="round"/></svg>',
  smokedMeat: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M20.6 6.4c5 1 7.8 5.4 6.6 10.2-1 4.4-5 7.4-9.6 7.6l-3.2 3.2c-1.8 1.8-4.6 1.8-6.2.2S6.4 23.4 8.2 21.6l3.2-3.2c.2-4.6 3.2-8.6 7.6-9.6z" fill="#9a4a34"/><path d="M15 14.4c1.8-2.4 5-3.2 7.6-1.8" stroke="#c97a5a" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="8.6" cy="26" r="2.6" fill="#f4ead2"/><circle cx="12" cy="28.6" r="2.2" fill="#f4ead2"/><path d="M18 5c-1-2 1-3 0-5M24 5c-1-2 1-3 0-5" stroke="#b8b4ac" stroke-width="1.7" fill="none" stroke-linecap="round"/></svg>',
  smokedCrab: '<svg width="30" height="30" viewBox="0 0 32 32"><ellipse cx="16" cy="19" rx="8.5" ry="6" fill="#b5763a"/><path d="M9 16c2.4-1.6 11.6-1.6 14 0" stroke="#7c4a26" stroke-width="1.8" fill="none"/><circle cx="12.5" cy="11.5" r="1.8" fill="#241408"/><circle cx="19.5" cy="11.5" r="1.8" fill="#241408"/><path d="M8 14C5 12 3.4 9.6 3.8 6.6c2.8.2 5 1.8 6 4.4zM24 14c3-2 4.6-4.4 4.2-7.4-2.8.2-5 1.8-6 4.4z" fill="#c98a4e"/><path d="M8 22 3 26M9.5 24.5 6 29M24 22l5 4M22.5 24.5 26 29" stroke="#8a5a30" stroke-width="2.2" stroke-linecap="round"/><path d="M13 6c-1-2 1-3 0-5M19 6c-1-2 1-3 0-5" stroke="#b8b4ac" stroke-width="1.7" fill="none" stroke-linecap="round"/></svg>',
  saltPan: '<svg width="38" height="38" viewBox="0 0 32 32"><ellipse cx="16" cy="11" rx="13" ry="4.4" fill="#a9714b"/><ellipse cx="16" cy="10.4" rx="11.4" ry="3.6" fill="#7fc6dd"/><path d="M8 9.6c2.4-1.4 5-1.6 7.4-.6M18 11.4c2.2 1 4.8.8 6.8-.4" stroke="#f7f3e8" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M6 14h20l-2.4 7H8.4z" fill="#8d8578"/><path d="M13.4 21v-3.6a2.8 2.8 0 0 1 5.6 0V21z" fill="#2a1408"/><path d="M16.2 15.8c.7 1.2 1.7 1.9 1.7 3.2a1.8 1.8 0 1 1-3.6 0c0-1.2.8-2 1.9-3.2z" fill="#f59a23"/><rect x="4" y="23.4" width="24" height="2.6" fill="#6e675c"/><path d="M11 5c-1-1.8 1-2.6 0-4.4M20 5c-1-1.8 1-2.6 0-4.4" stroke="#dfe9e6" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>',
  fishTrap: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M7 27c-1-7 1.4-13 5-16.4C13.6 8.4 15 8 16.4 8s2.8.4 4.4 2.6C24.4 14 26.8 20 25.8 27z" fill="#c9a862"/><path d="M6.4 21.4c6-1.8 13.4-1.8 19.4 0M8 15.8c5.4-1.6 11.6-1.6 17 0M11 10.8c3.6-1.2 7.8-1.2 11.4 0" stroke="#a07f42" stroke-width="1.8" fill="none"/><path d="M16.4 8v19M11.4 10.4 9.8 27M21.4 10.4 23 27" stroke="#7c4a26" stroke-width="1.5" fill="none"/><ellipse cx="16.4" cy="7.6" rx="3.4" ry="1.7" fill="#8a6a35"/><ellipse cx="16.4" cy="7.4" rx="2" ry="1" fill="#3d2c1a"/><path d="M25 6l4-3.4M29 2.6v6" stroke="#7c4a26" stroke-width="1.8" stroke-linecap="round"/><circle cx="29" cy="10.4" r="2.4" fill="#c23b2e"/><path d="M26.8 9.4h4.4" stroke="#f4ead2" stroke-width="1.6"/></svg>',
  salt: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 25c1.4-6 5.4-9.4 10-9.4S24.6 19 26 25z" fill="#f7f3e8"/><path d="M9 21.6c2-3.4 4.6-5 7.6-5M13 25h10" stroke="#d8d2c2" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="13" cy="11" r="1.5" fill="#ffffff"/><circle cx="19" cy="8.6" r="1.2" fill="#ffffff"/><circle cx="22.4" cy="13" r="1.3" fill="#ffffff"/><rect x="3" y="25" width="26" height="3" rx="1.4" fill="#a9714b"/></svg>',
  saltedFish: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M3 18c4-6 9-9 15-9 5 0 9 3.4 11 9-2 5.6-6 9-11 9-6 0-11-3-15-9z" fill="#8fa8b4"/><path d="M5 18 1.5 11.5c2.4.4 4.6 1.8 6 4L6 18l1.5 2.5c-1.4 2.2-3.6 3.6-6 4z" fill="#6e8a96"/><path d="M9 13c1.6 3.4 1.6 6.6 0 10M15 11.4c1.8 4.4 1.8 8.8 0 13.2" stroke="#f7f3e8" stroke-width="1.9" fill="none"/><circle cx="23.5" cy="15.5" r="1.9" fill="#241408"/><circle cx="11" cy="6" r="1.3" fill="#ffffff"/><circle cx="17" cy="4.4" r="1.1" fill="#ffffff"/><circle cx="22" cy="6.4" r="1.2" fill="#ffffff"/></svg>',
  saltedMeat: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M20.6 6.4c5 1 7.8 5.4 6.6 10.2-1 4.4-5 7.4-9.6 7.6l-3.2 3.2c-1.8 1.8-4.6 1.8-6.2.2S6.4 23.4 8.2 21.6l3.2-3.2c.2-4.6 3.2-8.6 7.6-9.6z" fill="#a85a4a"/><path d="M15 14.4c1.8-2.4 5-3.2 7.6-1.8" stroke="#f7f3e8" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="8.6" cy="26" r="2.6" fill="#f4ead2"/><circle cx="12" cy="28.6" r="2.2" fill="#f4ead2"/><circle cx="17" cy="4" r="1.2" fill="#ffffff"/><circle cx="23" cy="5.6" r="1.1" fill="#ffffff"/></svg>',
  birchGlue: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M11 5h10v4l2.4 3.4c.8 1.2 1.2 2.6 1.2 4.2v7c0 2-1.6 3.4-3.6 3.4H11c-2 0-3.6-1.4-3.6-3.4v-7c0-1.6.4-3 1.2-4.2L11 9z" fill="#4a3220"/><path d="M11 5h10v4H11z" fill="#6d4c2f"/><path d="M10 17c2 1.2 4 1.8 6 1.8s4-.6 6-1.8v5.4c0 1.2-1 2.2-2.2 2.2h-7.6C11 24.6 10 23.6 10 22.4z" fill="#2e1f13"/><ellipse cx="13" cy="14" rx="1.7" ry="2.6" fill="#8a6238" opacity=".8"/></svg>',
  torch: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M13 29 18.5 13l3.4 1.2L16.4 30z" fill="#8a6544"/><path d="M17.2 15.5c-1.8-2.4-1.4-5.4.6-8.4.6 1.8 1.6 2.8 3 3.4C20.2 7.6 21 4.6 23 2c.4 3.4 3.4 5.6 3.4 9.4a5.6 5.6 0 1 1-11.2 0c0-1.6.7-3 2-4.1z" fill="#f59a23" transform="translate(-3.4 1)"/><path d="M17.6 13.6c.8-1.8 2.4-2.8 2.4-5 1.4 1.6 2.6 2.8 2.6 4.8a2.9 2.9 0 1 1-5.8 0c0-.8.3-1.6.8-2.2z" fill="#ffd23e" transform="translate(-3.4 1)"/><path d="M17.8 14.8l4.6 1.6-1 2.8-4.6-1.6z" fill="#2e1f13"/></svg>',
  saw: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M4 24 12 16" stroke="#9a6b3f" stroke-width="4.4" stroke-linecap="round"/><path d="M10 18 24 4l4 4-9 9-5 4z" fill="#c7d0d7"/><path d="M14 20l2-2 1.6 1.6L20 17l1.6 1.6L24 16l1.6 1.6L28 15" stroke="#8d979f" stroke-width="1.7" fill="none"/><path d="M15 13l7-7" stroke="#e8eef2" stroke-width="2"/></svg>',
  branch: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M5 27C11 20 18 12 26 5" stroke="#7c4a26" stroke-width="3.4" fill="none" stroke-linecap="round"/><path d="M14 18c-3-1-5-3-6-6 3 0 5.4 1.6 6.8 4.4zM19 13c.4-3.2 2-5.6 4.6-7 .4 3.2-1 6-3.8 7.8z" fill="#5da24e"/><circle cx="9" cy="23" r="2" fill="#a9714b"/></svg>',
  grassTuft: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M8 28C8 19 6.6 12 3.4 6.4M13 28c0-9-.8-16-3.4-22.4M17 28V4M21 28c.6-8.4 2.4-14.6 5.6-19.6M25 28c.4-6.4 1.8-11 4.4-14.6" stroke="#6f9a3e" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M6 28h21" stroke="#8a6238" stroke-width="2.6" stroke-linecap="round"/></svg>',
  arrow: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M5 27 24 8" stroke="#9a6b3f" stroke-width="2.6" stroke-linecap="round"/><path d="M20 4.6 27.4 4.6 27.4 12 23 8.4z" fill="#b9c2c9"/><path d="M5 27l-1.4-6.4 5 2.2zM5 27l6.4 1.4-2.2-5z" fill="#7f9a4c"/></svg>',
  pan: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M22 21l7 7" stroke="#8a5a30" stroke-width="3.4" stroke-linecap="round"/><circle cx="13" cy="14" r="11.5" fill="#2f3135"/><circle cx="13" cy="14" r="9" fill="#494c52"/></svg>',
  grilledFish: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M2 28 30 4" stroke="#8a6544" stroke-width="2.4" stroke-linecap="round"/><g transform="translate(3 2)"><path d="M6 15c3-4 6-5 9-5s5 2 6 5c-1 3-3 5-6 5s-6-1-9-5zM7 15l-3-4v8z" fill="#b8742e"/><path d="M11 12v6M14 11v8" stroke="#6e3f18" stroke-width="1.3"/><circle cx="18.5" cy="14" r="1" fill="#241408"/></g></svg>',
  grilledCrab: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M2 28 30 4" stroke="#8a6544" stroke-width="2.4" stroke-linecap="round"/><g transform="translate(3 2)"><ellipse cx="13" cy="15" rx="5.5" ry="4" fill="#cf5526"/><path d="M8 13 5 9M18 13l3-4M8 17l-3 2M18 17l3 2" stroke="#cf5526" stroke-width="2" stroke-linecap="round"/><circle cx="11" cy="12.4" r=".9" fill="#241408"/><circle cx="15" cy="12.4" r=".9" fill="#241408"/></g></svg>',
  grilledFrog: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M2 28 30 4" stroke="#8a6544" stroke-width="2.4" stroke-linecap="round"/><g transform="translate(3 2)"><path d="M8 9c4 0 5 3 4 6l-4 5M18 9c-4 0-5 3-4 6l4 5" stroke="#c98f3e" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g></svg>',
  panFish: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M22 21l7 7" stroke="#8a5a30" stroke-width="3.4" stroke-linecap="round"/><circle cx="13" cy="14" r="11.5" fill="#2f3135"/><circle cx="13" cy="14" r="9" fill="#494c52"/><path d="M6 15c3-4 6-5 9-5s5 2 6 5c-1 3-3 5-6 5s-6-1-9-5zM7 15l-3-4v8z" fill="#b8742e"/><path d="M11 12v6M14 11v8" stroke="#6e3f18" stroke-width="1.3"/><circle cx="18.5" cy="14" r="1" fill="#241408"/></svg>',
  panMeat: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M22 21l7 7" stroke="#8a5a30" stroke-width="3.4" stroke-linecap="round"/><circle cx="13" cy="14" r="11.5" fill="#2f3135"/><circle cx="13" cy="14" r="9" fill="#494c52"/><path d="M7 13c1-5 6-6 10-4s4 7 1 9-5 0-7 1-5-2-4-6z" fill="#8a4a22"/><path d="M10 12l6 5M13 10l5 4" stroke="#4a2410" stroke-width="1.5"/></svg>',
  panCrab: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M22 21l7 7" stroke="#8a5a30" stroke-width="3.4" stroke-linecap="round"/><circle cx="13" cy="14" r="11.5" fill="#2f3135"/><circle cx="13" cy="14" r="9" fill="#494c52"/><ellipse cx="13" cy="15" rx="5.5" ry="4" fill="#cf5526"/><path d="M8 13 5 9M18 13l3-4M8 17l-3 2M18 17l3 2" stroke="#cf5526" stroke-width="2" stroke-linecap="round"/><circle cx="11" cy="12.4" r=".9" fill="#241408"/><circle cx="15" cy="12.4" r=".9" fill="#241408"/></svg>',
  panFrog: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M22 21l7 7" stroke="#8a5a30" stroke-width="3.4" stroke-linecap="round"/><circle cx="13" cy="14" r="11.5" fill="#2f3135"/><circle cx="13" cy="14" r="9" fill="#494c52"/><path d="M8 9c4 0 5 3 4 6l-4 5M18 9c-4 0-5 3-4 6l4 5" stroke="#c98f3e" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  islandPan: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M22 21l7 7" stroke="#8a5a30" stroke-width="3.4" stroke-linecap="round"/><circle cx="13" cy="14" r="11.5" fill="#2f3135"/><circle cx="13" cy="14" r="9" fill="#494c52"/><path d="M7 11c2-3 5-3 7-1-1 3-5 4-7 1z" fill="#b8742e"/><path d="M12 17c1-3 5-4 7-1s-1 5-3 5-5-1-4-4z" fill="#8a4a22"/><path d="M6 17a3 3 0 0 1 6 0zM8.2 17h1.8v3H8.2z" fill="#d9b98a"/><circle cx="17" cy="11" r="1.2" fill="#5da24e"/></svg>',
  roast: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M20 20l6 6" stroke="#f1e6d2" stroke-width="3.4" stroke-linecap="round"/><circle cx="26.5" cy="24.5" r="2.2" fill="#f1e6d2"/><circle cx="24.5" cy="26.5" r="2.2" fill="#f1e6d2"/><path d="M4 13c0-5 4-8.500 9.500-8.500S24 9 23 15s-5 7.500-9 7S4 18 4 13z" fill="#8a4a22"/><path d="M7.500 11c1.500-2.600 4-3.600 7-3.300" stroke="#c98a4e" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>',
  meat: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M20.6 5.4c5 1 7.8 5.4 6.6 10.2-1 4.4-5 7.4-9.6 7.6l-3.2 3.2c-1.8 1.8-4.6 1.8-6.2.2S6.4 22.4 8.2 20.6l3.2-3.2c.2-4.6 3.2-8.6 7.6-9.6z" fill="#b8433a"/><path d="M15 13.4c1.8-2.4 5-3.2 7.6-1.8" stroke="#e88a7a" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="8.6" cy="25" r="2.6" fill="#f4ead2"/><circle cx="12" cy="27.6" r="2.2" fill="#f4ead2"/></svg>',
  coal: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 24 9 12l8-6 9 7 1 11z" fill="#2c2c30"/><path d="M9 12l8 5 9-4M17 17l-1 7" stroke="#55555e" stroke-width="1.8" fill="none"/><path d="M11 14l4-3 2 4-5 2z" fill="#4a4a52"/></svg>',
  quartz: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 3l5 7v14l-5 5-5-5V10z" fill="#dfe9ee"/><path d="M16 3v26M11 10h10M16 10l-5 14M16 10l5 14" stroke="#9fb6c2" stroke-width="1.6" fill="none"/><path d="M7 27l3-8 3 5zM25 27l-3-8-3 5z" fill="#c8d8e0"/></svg>',
  ironOre: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 24 9 12l8-6 9 7 1 11z" fill="#8d7a6a"/><circle cx="14" cy="15" r="2.6" fill="#c96a3a"/><circle cx="21" cy="19" r="2.2" fill="#b8552e"/><circle cx="12" cy="21" r="1.8" fill="#d97e4a"/><path d="M9 12l8 5 9-4" stroke="#6d5a4a" stroke-width="1.6" fill="none"/></svg>',
  copperOre: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 24 9 12l8-6 9 7 1 11z" fill="#7a6a5e"/><circle cx="14" cy="15" r="2.6" fill="#3fae8a"/><circle cx="21" cy="19" r="2.2" fill="#c97a4a"/><circle cx="12" cy="21" r="1.8" fill="#57c49a"/><path d="M9 12l8 5 9-4" stroke="#5e5044" stroke-width="1.6" fill="none"/></svg>',
  sulfur: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 24 9 12l8-6 9 7 1 11z" fill="#c9b458"/><circle cx="14" cy="15" r="2.8" fill="#f5d921"/><circle cx="21" cy="20" r="2.4" fill="#e8c91a"/><circle cx="11" cy="21" r="1.8" fill="#ffe95e"/><path d="M9 12l8 5 9-4" stroke="#a08a3a" stroke-width="1.6" fill="none"/></svg>',
  goldNugget: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M7 23c-1.4-5 1.6-9.4 6-10.4C14.4 8.4 18.4 6 22 7.6c4 1.8 5.4 6.4 3.8 10.4 1.6 1.8 1 4.6-1.2 5.4H9.4C8.2 23.4 7.4 23.2 7 23z" fill="#e8b921"/><path d="M11 17c2.4-1.6 5.6-1.8 8.4-.6M13 21h8" stroke="#b8891a" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="20" cy="12" r="2" fill="#ffe95e"/></svg>',
  bow: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M10 3c6 4.4 9 8.6 9 13s-3 8.6-9 13" stroke="#7c4a26" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M10 3v26" stroke="#e8e4d4" stroke-width="1.6"/><path d="M4 16h20M20 12.4 24.6 16 20 19.6" stroke="#9a6b3f" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>',
  spear: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 27 22 11" stroke="#9a6b3f" stroke-width="3" stroke-linecap="round"/><path d="M19 4.6 27.4 4.6 27.4 13 21.4 10.6z" fill="#b9c2c9"/><path d="M18.6 13.4l2.8-2.8" stroke="#6d4c2f" stroke-width="2.4"/></svg>',
  sickle: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M9 27l4.6-8.4" stroke="#9a6b3f" stroke-width="3.6" stroke-linecap="round"/><path d="M13.4 19.4C10 12.6 12.6 5.4 20 3c4.6-1.4 8.6.6 10 4-4.6-1.8-9.4-.4-12.4 3.2-2.2 2.6-2.8 6-2 9.4z" fill="#b9c2c9"/></svg>',
  trowel: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M7 25l6.4-6.4" stroke="#9a6b3f" stroke-width="3.8" stroke-linecap="round"/><path d="M13 19 24.6 7.4c1.8 4.4.6 9.4-3 12.6-3.2 2.8-7 3.4-10.6 2.4z" fill="#9aa4ab"/><path d="M16 16l6-6" stroke="#e3eaef" stroke-width="1.8"/></svg>',
  machete: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M6 26l5-5" stroke="#5f4128" stroke-width="4" stroke-linecap="round"/><path d="M11 21 24 8c2.4-2.4 5-3.4 7-3.2-.2 2.4-1.4 5-3.8 7.4L15 24.4z" fill="#c7d0d7"/><path d="M15 19l9.4-9.4" stroke="#eef3f6" stroke-width="1.8"/></svg>',
  bandsaw: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M8 28V5h13" stroke="#7c4a26" stroke-width="3.4" fill="none" stroke-linecap="round"/><path d="M8 28h13" stroke="#7c4a26" stroke-width="3.4" stroke-linecap="round"/><path d="M21 5v23" stroke="#b9c2c9" stroke-width="2.4"/><circle cx="21" cy="7" r="3.4" fill="none" stroke="#8b9094" stroke-width="2"/><circle cx="21" cy="26" r="3.4" fill="none" stroke="#8b9094" stroke-width="2"/><path d="M11 16h7" stroke="#9a6b3f" stroke-width="2.4" stroke-linecap="round"/></svg>',
  hoe: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M7 28 22 6" stroke="#9a6b3f" stroke-width="3.2" stroke-linecap="round"/><path d="M19.5 3.5 26 8l-1.6 2.4-6-4z" fill="#8d979f"/><path d="M24.4 7.4c3 2.4 4.4 6 4 10l-6.6-4.6c1.4-1.4 2.2-3.2 2.6-5.4z" fill="#c7d0d7"/></svg>',
  scythe: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M21 29C19 21 17 13 11 5" stroke="#9a6b3f" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M18 17l4-2" stroke="#9a6b3f" stroke-width="2.6" stroke-linecap="round"/><path d="M9.6 5.4C17 1.6 25 4 29.4 12 23.4 7.6 17.400 6.800 11.800 8.800z" fill="#c7d0d7"/></svg>',
  grain: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M16 29V12" stroke="#b88a34" stroke-width="2"/><g fill="#e0b24a"><ellipse cx="16" cy="6" rx="2.4" ry="4"/><ellipse cx="11.600" cy="10.5" rx="2.2" ry="4" transform="rotate(-28 11.600 10.500)"/><ellipse cx="20.4" cy="10.5" rx="2.2" ry="4" transform="rotate(28 20.400 10.500)"/><ellipse cx="11.600" cy="16.5" rx="2.2" ry="4" transform="rotate(-28 11.600 16.500)"/><ellipse cx="20.4" cy="16.5" rx="2.2" ry="4" transform="rotate(28 20.400 16.500)"/></g></svg>',
  flour: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M9 10h14c3 5 4 10 3 16-6 2.4-14 2.4-20 0-1-6 0-11 3-16z" fill="#c9a87a"/><path d="M8.600 5.500c4-1.400 10.800-1.400 14.800 0L22 10H10z" fill="#b08d5e"/><ellipse cx="16" cy="6" rx="6" ry="2" fill="#fbf6ea"/><path d="M10 10h12" stroke="#7a5a34" stroke-width="2"/><path d="M16 23v-7M13 17l3 2.500 3-2.5" stroke="#8a6a3e" stroke-width="1.700" fill="none"/></svg>',
  bread: '<svg width="30" height="30" viewBox="0 0 32 32"><path d="M3 18C3 11 9 7 16 7s13 4 13 11c0 4.500-3 7-6 7H9c-3 0-6-2.500-6-7z" fill="#b8743a"/><path d="M5 17c.6-5 5.400-8 11-8s10.400 3 11 8c-6-2-16-2-22 0z" fill="#d99a55"/><path d="M10 10.500l3 4.500M15.500 9.500l3 4.700M21 10.500l3 4.5" stroke="#f3dcb0" stroke-width="1.900" stroke-linecap="round"/></svg>',
  logbook: '<svg width="30" height="30" viewBox="0 0 32 32"><rect x="8" y="3" width="19" height="26" rx="3" fill="#f4ead2"/><path d="M8 3h4v26H8z" fill="#b3552e"/><circle cx="10" cy="8" r="1.5" fill="#5c4630"/><circle cx="10" cy="14" r="1.5" fill="#5c4630"/><circle cx="10" cy="20" r="1.5" fill="#5c4630"/><circle cx="10" cy="26" r="1.5" fill="#5c4630"/><path d="M15.5 10h8M15.5 15h8M15.5 20h5.5" stroke="#8a6a45" stroke-width="2" stroke-linecap="round"/><path d="M20.5 26.5 27 20l2.4 2.4-6.5 6.5-3.2.8z" fill="#f5b921"/></svg>'
};

/* Slim tool belt: hand + tools only. Food and resources live in the
   inventory overlay (key I), not permanently on screen. */
var toolSlots = {};
var handSlot = null;
(function buildToolBelt() {
  var belt = $("toolbelt");
  var hb = document.createElement("button");
  hb.type = "button";
  hb.className = "toolSlot";
  hb.id = "tool-hand";
  hb.innerHTML = '<span class="tkey">0</span>' + ICONS.hand;
  hb.setAttribute("aria-label", "Hand (kein Werkzeug)");
  hb.title = "Hand — kein Werkzeug (Taste 0)";
  hb.addEventListener("click", function () {
    initAudio();
    equipTool("hand", true);
  });
  belt.appendChild(hb);
  handSlot = hb;
  TOOL_ORDER.forEach(function (type, idx) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "toolSlot";
    b.id = "tool-" + type;
    b.innerHTML = '<span class="tkey">' + (idx < 9 ? idx + 1 : "Q") + "</span>" + ICONS[type];
    b.setAttribute("aria-label", TOOLS[type].label);
    b.addEventListener("click", function () {
      initAudio();
      if (S.tools[type]) takeTool(type);
      else {
        buildMenu.openBuildTab("tools");
        toast(TOOLS[type].label + " hast du noch nicht — stelle das Werkzeug im Bau-Menü her (" +
          costText(TOOLS[type].cost) + ").");
      }
    });
    belt.appendChild(b);
    toolSlots[type] = b;
  });
})();
function refreshToolBelt() {
  if (handSlot) {
    handSlot.classList.toggle("equipped", S.tools.equipped === "hand");
  }
  TOOL_ORDER.forEach(function (type) {
    var el = toolSlots[type];
    if (!el) return;
    el.classList.toggle("equipped", !!S.tools[type] && S.tools.equipped === type);
    el.classList.toggle("locked", !S.tools[type]);
    var keyHint = TOOL_ORDER.indexOf(type) < 9
      ? "Taste " + (TOOL_ORDER.indexOf(type) + 1)
      : "Taste Q (durchwechseln) oder Inventar";
    el.title = S.tools[type]
      ? TOOLS[type].label + " (" + keyHint + ")" + (S.tools.equipped === type ? " — ausgerüstet"
        : S.tools.stowed === type ? " — im Wasser weggesteckt, an Land wieder in der Hand"
        : " — antippen zum Ausrüsten")
      : TOOLS[type].label + " herstellen: " + costText(TOOLS[type].cost);
    if (S.tools.equipped === type && el.scrollIntoView) {
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  });
}

/* ================= Inventory overlay + logbook + icon rail =================
   Factorio-style grid with every carried item. The panel is rebuilt
   only when its data signature changes (refreshHUD runs several
   times per second; rebuilding constantly made frames flicker). */
/* Category tabs (Alle / Nahrung / Materialien / Werkzeuge /
   Baustoffe / Sonstiges). Unknown items - rare bonus materials
   and hunted meat - have no slot at all until first found. */
var INV_SLOTS = 48;
var invTab = "all";
var invSelected = "coconut";
function knownItems() {
  if (!Array.isArray(S.knownItems)) {
    S.knownItems = IA.ItemCatalog.normalizeKnown(null, S.inv, []);
  }
  return S.knownItems;
}
/**
 * First time an item is obtained: it becomes permanently visible
 * in the inventory, with a toast and a logbook entry. Returns
 * true when this was the discovery.
 */
function discoverItem(type) {
  if (!IA.ItemCatalog.discover(knownItems(), type)) return false;
  recordDiscovery("find", "item-" + type,
    ITEMS[type].label + " entdeckt");
  toast("Neu entdeckt: " + ITEMS[type].label +
    "! Ab jetzt im Inventar (Taste I) und im Logbuch eingetragen.");
  sfx.fanfare();
  return true;
}
/** Bank a rare bonus material: count, discovery, clear message. */
function gainRare(type) {
  S.inv[type] = (S.inv[type] || 0) + 1;
  var isNew = discoverItem(type);
  if (!isNew) {
    toast("Seltener Fund: +1 " + ITEMS[type].label +
      " (" + S.inv[type] + " dabei).");
  }
  bumpChip(type);
}
var invSignature = "";
var invSlotEls = {};
function invItemInfo(type) {
  if (type === "vessel") {
    return {
      name: "Trinkgefäß",
      count: S.vessel.owned ? S.vessel.water + "/3" : "0",
      owned: S.vessel.owned,
      desc: S.vessel.owned
        ? "Wasser: " + S.vessel.water + "/3 Schluck. An Fluss, See oder Brunnen füllen, unterwegs daraus trinken (Taste R)."
        : "Noch nicht gebastelt. Aus 1 Kokosnuss, ganz ohne Werkzeuge.",
      action: S.vessel.owned ? "Trinken / Füllen" : "Herstellen",
      actionKind: S.vessel.owned ? "vessel" : "craftVessel"
    };
  }
  if (TOOLS[type]) {
    var t = TOOLS[type];
    var owned = !!S.tools[type];
    var equipped = owned && S.tools.equipped === type;
    return {
      name: t.label, count: owned ? "1" : "0", owned: owned,
      desc: t.desc + (owned
        ? (equipped ? " — gerade ausgerüstet."
          : S.tools.stowed === type ? " — im Wasser weggesteckt, wird an Land wieder ausgerüstet."
          : " — am Werkzeuggürtel.")
        : " — noch nicht hergestellt. Kosten: " + costText(t.cost) + "."),
      action: owned ? (equipped ? "Ausgerüstet" : "Ausrüsten") : "Herstellen",
      actionKind: owned ? (equipped ? "none" : "equip") : "craftTool"
    };
  }
  var item = ITEMS[type];
  var food = isTreeFruit(type) || IA.CookRules.isCooked(type) || ["coconut", "berry", "fish", "crab", "meat", "roast", "bread",
    "smokedFish", "smokedMeat", "smokedCrab", "saltedFish", "saltedMeat", "frog",
    "porcini", "chanterelle", "parasol", "russula"].indexOf(type) >= 0;
  var desc;
  if (type === "fish") desc = "Frisch gefangen. Essen gegen Hunger — am besten dort angeln, wo du Fische im Wasser siehst. Am Lagerfeuer kannst du ihn grillen oder in der Pfanne braten. Im Räucherofen wird daraus besonders sättigender geräucherter Fisch. Im Schrank einlagerbar.";
  else if (type === "crab") desc = "Am Strand oder im Flachwasser gefangen. Essen gegen Hunger — am Lagerfeuer gegrillt oder gebraten macht er satter, im Räucherofen wird daraus besonders sättigender geräucherter Krebs. Im Schrank einlagerbar.";
  else if (type === "frog") desc = "Mit dem Kescher am ruhigen Ufer gefangen, wo Seerosen wachsen. Froschschenkel stillen etwas Hunger, am Lagerfeuer gegrillt oder gebraten mehr. Im Schrank einlagerbar.";
  else if (type === "starfish") desc = "Am Strand oder tauchend am Meeresgrund gefunden. Ein hübsches Fundstück — im Schrank einlagerbar.";
  else if (type === "shell") desc = "Kleine Muschel vom Strand oder vom Meeresgrund. Sammelstück — im Schrank einlagerbar.";
  else if (type === "flyAgaric") desc = "Giftig! Der Fliegenpilz ist kein Essen — nur ein hübsches, gefährliches Fundstück aus dem dichten Wald. Im Schrank einlagerbar.";
  else if (IA.ForageRules.isMushroom(type)) desc = "Im dichten Wald gepflückt. Essen gegen Hunger. Im Schrank einlagerbar.";
  else if (IA.ForageRules.isFlower(type)) desc = "Auf der Blumenwiese gepflückt. Ein hübsches Fundstück — im Schrank einlagerbar.";
  else if (type === "birchBark") desc = "Von einer lebenden Birke geschnitten. Im Tongefäß über dem Lagerfeuer wird daraus Birkenkleber. Im Schrank einlagerbar.";
  else if (type === "clay") desc = "Beim Graben gefunden, am häufigsten in feuchter Erde nahe Fluss oder See. Aus 3 Lehm formst du ein Tongefäß, im Schmelzofen brennst du daraus Ziegel. Im Schrank einlagerbar.";
  else if (type === "clayPot") desc = "Arbeitsgefäß aus Lehm zum Birkenkleber-Herstellen am Lagerfeuer — kein Trinkgefäß, es wird dabei nicht verbraucht. Im Schrank einlagerbar.";
  else if (type === "birchGlue") desc = "Werkstoff aus Birkenrinde, im Tongefäß über dem Lagerfeuer ausgeschmolzen — daraus machst du mit Holz Fackeln (Taste B, Versorgung). Im Schrank einlagerbar.";
  else if (type === "torch") desc = "Aus 1 Birkenkleber und 1 Holz hergestellt (ergibt 2 Stück). Mit T anzünden — jede Fackel brennt fünf Minuten und wird dabei verbraucht. Im Schrank einlagerbar.";
  else if (type === "reed") desc = "Am Ufer von Seen und Flüssen mit dem Messer geschnitten. Baumaterial: Aus 6 Schilf bindest du eine Matte. Im Schrank einlagerbar.";
  else if (type === "grain") desc = "Aus wildem Getreide auf der Wiese, von deinem Feld oder aus alten Tonkrügen. Mit der Hacke ein Feld umackern, dann säen: Aus 1 Korn werden " + IA.Farm.YIELD + ". 3 Körner ergeben 1 Mehl für Brot. Im Schrank einlagerbar.";
  else if (type === "flour") desc = "Aus 3 Körnern gemahlen (Taste B, Versorgung). Am Lagerfeuer backst du aus 2 Mehl ein Brot. Im Schrank einlagerbar.";
  else if (type === "bread") desc = "Am Lagerfeuer gebacken. Macht richtig satt. Im Schrank einlagerbar.";
  else if (type === "sleepMat") desc = "Eingerollte Schilfmatte. Auslegen, darauf schlafen und wieder mitnehmen. Im Schrank einlagerbar.";
  else if (type === "branch") desc = "Ast von einem lebenden Baum (Machete, Taste Q) oder aus hohem Gras. Material für Bogen, Speer, Sichel, Handschaufel, Machete und Pfeile. Im Schrank einlagerbar.";
  else if (type === "grassTuft") desc = "Mit Sichel (9) oder Machete (Q) aus hohem Gras geschnitten. Befiederung für Pfeile und Material für den Bogen. Im Schrank einlagerbar.";
  else if (type === "arrow") desc = "Pfeil für den Bogen (Taste 7, E gedrückt halten zum Zielen in Egoperspektive, Loslassen schießt). Herstellen aus 1 Ast, 1 Stein und 1 Grasbüschel ergibt 3 Pfeile. Im Schrank einlagerbar.";
  else if (type === "meat") desc = "Rohes Fleisch von der Jagd mit Bogen oder Speer, mit dem Messer aus der Beute zerlegt. Am Lagerfeuer wird daraus ein Braten, im Räucherofen besonders sättigendes geräuchertes Fleisch. Essen gegen Hunger. Im Schrank einlagerbar.";
  else if (type === "rope") desc = "Aus 4 Grasbüscheln oder 3 Schilf gedreht. Klettere in eine Baumkrone und binde es dort mit G fest: Am Seil geht es schnell hinauf und noch schneller hinunter. Auch für Leiter und Brunnen. Im Schrank einlagerbar.";
  else if (type === "ladder") desc = "Gut fünf Meter lang. An einen Baum oder eine Felswand anlehnen, dann steigst du doppelt so schnell hinauf, sicher und fast ohne Anstrengung. Ist der Fels höher, setzt du oben mit G die nächste Leiter an. Mit G am Fuß nimmst du sie wieder mit. Im Schrank einlagerbar.";
  else if (type === "pan") desc = "Eiserne Bratpfanne. Am Lagerfeuer (E) brätst du darin Fisch, Fleisch, Krebse und Froschschenkel, immer zwei auf einmal, oder kochst eine Inselpfanne aus Fisch, Fleisch und Steinpilz. Macht satter als am Stock gegrillt. Die Pfanne wird nicht verbraucht; eine neue machst du in der Schmiede aus 1 Eisenbarren und 1 Ast.";
  else if (IA.CookRules.isCooked(type)) desc = (IA.CookRules.needsPan(type) ? "In der Pfanne am Lagerfeuer gemacht." : "Am Stock über dem Lagerfeuer gegrillt.") + " Macht deutlich satter als roh und gibt Kraft (Hunger +" + IA.CookRules.hunger(type) + "). Im Schrank einlagerbar.";
  else if (type === "smokedFish") desc = "Im Räucherofen über Holz- oder Holzkohlerauch geräuchert. Macht deutlich satter als roher Fisch und hält als Vorrat im Schrank. Essen gegen Hunger.";
  else if (type === "smokedMeat") desc = "Im Räucherofen über Holz- oder Holzkohlerauch geräuchert. Macht deutlich satter als rohes Fleisch und hält als Vorrat im Schrank. Essen gegen Hunger.";
  else if (type === "smokedCrab") desc = "Im Räucherofen über Holz- oder Holzkohlerauch geräuchert. Macht deutlich satter als roher Krebs und hält als Vorrat im Schrank. Essen gegen Hunger.";
  else if (type === "fishTrap") desc = "Geflochtene Reuse aus Ästen und Schilf. Im Flachwasser von Meer, Fluss oder See auslegen — sie fängt von selbst Fische (im Meer auch Krebse), Schwimmer und Stange markieren die Stelle. Mit E leeren, mit G reparieren oder wieder einpacken. Im Schrank einlagerbar.";
  else if (type === "salt") desc = "Aus Meerwasser in der Salzsiedepfanne eingekocht. Mit 1 Salz salzt du 2 Fische oder 2-mal Fleisch — gesalzen macht es deutlich satter als roh und hält als Vorrat im Schrank. Im Schrank einlagerbar.";
  else if (type === "saltedFish") desc = "Mit Salz haltbar gemacht. Macht deutlich satter als roher Fisch und hält als Vorrat im Schrank — macht aber durstig. Essen gegen Hunger.";
  else if (type === "saltedMeat") desc = "Mit Salz haltbar gemacht. Macht deutlich satter als rohes Fleisch und hält als Vorrat im Schrank — macht aber durstig. Essen gegen Hunger.";
  else if (type === "coal") desc = "Seltenes Bonusmaterial aus Felsen und Felswänden. Schwarze Kohle — Brennstoff für Schmelzofen und Schmiede. Im Schrank einlagerbar.";
  else if (type === "brick") desc = "Im Schmelzofen aus Lehm gebrannt (2 Lehm + 1 Holz, Holzkohle oder Kohle = 2 Ziegel, mit Holzkohle 3). Baustoff für Fundamente und Wände aus Stein (Taste B, Bauen). Im Schrank einlagerbar.";
  else if (type === "charcoal") desc = "In der Köhlerei aus Holz verkohlt (3 Holz = 2 Holzkohle). Heißer Brennstoff: im Schmelzofen gibt er einen Ziegel mehr, in der Schmiede schmilzt er Erz. Im Schrank einlagerbar.";
  else if (type === "ironBar") desc = "In der Schmiede aus 2 Eisenerz geschmolzen. Mit einem Kupferbarren schmiedest du daraus 4 Metallteile. Im Schrank einlagerbar.";
  else if (type === "copperBar") desc = "In der Schmiede aus 2 Kupfererz geschmolzen. Mit einem Eisenbarren schmiedest du daraus 4 Metallteile. Im Schrank einlagerbar.";
  else if (type === "metalParts") desc = "Am Amboss der Schmiede aus Eisen- und Kupferbarren geschmiedet (ergibt 4). Beschläge für Türen, Böden und Treppen aus Stein (Taste B, Bauen). Im Schrank einlagerbar.";
  else if (type === "quartz") desc = "Seltenes Bonusmaterial aus Felsen und Felswänden. Ein klarer Quarzkristall. Im Schrank einlagerbar.";
  else if (type === "ironOre") desc = "Seltenes Bonusmaterial aus Felsen und Felswänden. Rostrotes Eisenerz. Im Schrank einlagerbar.";
  else if (type === "copperOre") desc = "Seltenes Bonusmaterial aus Felsen und Felswänden. Kupfererz mit grünen Adern. Im Schrank einlagerbar.";
  else if (type === "sulfur") desc = "Seltenes Bonusmaterial aus Felsen und Felswänden. Gelber Schwefel, riecht nach faulen Eiern. Im Schrank einlagerbar.";
  else if (type === "goldNugget") desc = "Sehr seltenes Bonusmaterial aus Felsen und Felswänden. Ein echter Goldklumpen! Im Schrank einlagerbar.";
  else if (isTreeFruit(type)) desc = "Vom " + IA.PitRules.fruitInfo(type).treeLabel + ". Essen gegen Hunger" + (IA.Catalogs.treeFruit[type].thirst > 0 ? " und etwas Durst" : "") +
    " — oder in ein Loch einsetzen, dann wächst dein eigener. Im Schrank einlagerbar.";
  else if (food) desc = "Essen gegen Hunger" +
    (type === "coconut" ? " und Durst" : "") + ". Im Schrank einlagerbar.";
  else desc = "Baumaterial für Werkzeuge und Bauwerke. Im Schrank einlagerbar.";
  return {
    name: item.plural, count: String(S.inv[type] || 0), owned: true,
    desc: desc,
    action: food ? "Essen" : type === "ladder" ? (S.inv.ladder > 0 ? "Anlehnen" : "Herstellen") : type === "rope" ? "Herstellen" : type === "brick" ? "Ziegel brennen" : type === "charcoal" ? "Holzkohle machen" : ["ironBar", "copperBar", "metalParts"].indexOf(type) >= 0 ? "Zur Schmiede" : type === "pan" ? (S.inv.pan > 0 ? "" : "Zur Schmiede") : type === "sleepMat" ? (S.inv.sleepMat > 0 ? "Auslegen" : "Herstellen") : type === "fishTrap" ? (S.inv.fishTrap > 0 ? "Im Flachwasser auslegen" : "Herstellen") : type === "salt" ? "Fisch / Fleisch salzen" : type === "torch" ? (S.inv.torch > 0 ? "Anzünden (T)" : "Herstellen") : type === "arrow" ? "Pfeile herstellen" : (type === "flyAgaric" ? "Nicht essen — giftig!" : ""),
    actionKind: food ? "eat" : type === "ladder" ? (S.inv.ladder > 0 ? "leanLadder" : "craftTrap") : type === "rope" ? "craftTrap" : ["brick", "charcoal", "ironBar", "copperBar", "metalParts", "salt"].indexOf(type) >= 0 ? "craftBrick" : type === "pan" && !(S.inv.pan > 0) ? "craftBrick" : type === "sleepMat" ? (S.inv.sleepMat > 0 ? "layMat" : "craftMat") : type === "fishTrap" ? (S.inv.fishTrap > 0 ? "placeTrap" : "craftTrap") : type === "torch" ? (S.inv.torch > 0 ? "lightTorch" : "craftTorch") : type === "arrow" ? "craftArrow" : "none"
  };
}
function refreshInventoryPanel(force) {
  if (!S.inventoryOpen) return;
  var visible = IA.ItemCatalog.visible(knownItems(), invTab);
  if (visible.indexOf(invSelected) < 0) invSelected = visible[0] || "coconut";
  var sig = invTab + "|" + visible.map(function (type) {
    return type + ":" + invItemInfo(type).count;
  }).join(",") + "|" + S.tools.equipped + "|" + invSelected;
  if (!force && sig === invSignature) return;
  invSignature = sig;
  var tabsWrap = $("invTabs");
  tabsWrap.innerHTML = "";
  IA.ItemCatalog.CATEGORIES.forEach(function (cat) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "invTab" + (cat.id === invTab ? " active" : "");
    b.textContent = cat.label;
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", cat.id === invTab ? "true" : "false");
    b.addEventListener("click", function () {
      invTab = cat.id;
      refreshInventoryPanel(true);
    });
    tabsWrap.appendChild(b);
  });
  var grid = $("invGrid");
  grid.innerHTML = "";
  invSlotEls = {};
  visible.forEach(function (type) {
    var info = invItemInfo(type);
    var b = document.createElement("button");
    b.type = "button";
    b.className = "invSlot" + (type === invSelected ? " selected" : "") +
      (info.owned ? "" : " notOwned");
    b.id = "inv-" + type;
    b.innerHTML = ICONS[type] + '<span class="cnt">' + info.count + "</span>";
    b.title = info.name;
    b.setAttribute("aria-label", info.name + ": " + info.count);
    b.addEventListener("click", function () {
      invSelected = type;
      refreshInventoryPanel(true);
    });
    grid.appendChild(b);
    invSlotEls[type] = b;
  });
  for (var i = visible.length; i < INV_SLOTS; i++) {
    var empty = document.createElement("div");
    empty.className = "invSlot empty";
    empty.setAttribute("aria-hidden", "true");
    grid.appendChild(empty);
  }
  var sel = invItemInfo(invSelected);
  var detail = $("invDetail");
  detail.innerHTML = '<span class="dIcon">' + ICONS[invSelected] + "</span>" +
    '<span class="dText"><b>' + sel.name + " · " + sel.count + "</b><span>" +
    sel.desc + "</span></span>";
  if (sel.action) {
    var act = document.createElement("button");
    act.type = "button";
    act.id = "invAction";
    act.textContent = sel.action;
    act.disabled = sel.actionKind === "none" ||
      (sel.actionKind === "eat" && S.inv[invSelected] <= 0);
    act.addEventListener("click", function () { inventoryAction(invSelected); });
    detail.appendChild(act);
  }
}
function inventoryAction(type) {
  initAudio();
  var kind = invItemInfo(type).actionKind;
  if (kind === "eat") { eat(type); refreshInventoryPanel(true); }
  else if (kind === "equip") { equipTool(type, true); refreshInventoryPanel(true); }
  else if (kind === "vessel") { vesselAction(); refreshInventoryPanel(true); }
  else if (kind === "layMat") { toggleInventory(false); layMat(); }
  else if (kind === "craftMat") { toggleInventory(false); buildMenu.openBuildTab("furniture"); }
  else if (kind === "craftTool") { toggleInventory(false); buildMenu.openBuildTab("tools"); }
  else if (kind === "craftVessel") { toggleInventory(false); buildMenu.openBuildTab("supplies"); }
  else if (kind === "lightTorch") { toggleInventory(false); toggleTorch(); }
  else if (kind === "craftTorch") { toggleInventory(false); buildMenu.openBuildTab("supplies"); }
  else if (kind === "craftArrow") { toggleInventory(false); buildMenu.openBuildTab("supplies"); }
  else if (kind === "craftBrick") { toggleInventory(false); buildMenu.openBuildTab("supplies"); }
  else if (kind === "placeTrap") { toggleInventory(false); home.placeFishTrap(); }
  else if (kind === "leanLadder") {
    toggleInventory(false);
    var leanTree = S.nearTree, leanSpot = leanTree && climbing.treeClimbSpot(leanTree);
    if (leanSpot && !leanSpot.surface.gear && climbing.ladderPlace(leanTree, leanSpot.surface.trunk)) climbing.leanLadder(leanTree, leanSpot.surface.trunk);
    else {
      var leanWall = leanTree ? null : climbing.climbSpot();
      if (!leanWall || leanWall.down || leanWall.surface.ladder || !climbing.leanOnRock(leanWall)) {
        toast("Stell dich dafür vor einen Baum oder eine Felswand, an der noch keine Leiter lehnt."); sfx.denied();
      }
    }
  }
  else if (kind === "craftTrap") { toggleInventory(false); buildMenu.openBuildTab("supplies"); }
}
/* ================= One dialog at a time =================
   Whatever opens closes everything else, and the running craft jobs move into
   the build panel or step aside, so nothing ever lies on top of anything. */
var DIALOGS = {
  inventory: { shown: function () { return S.inventoryOpen; }, close: function () { toggleInventory(false); } },
  build: { shown: function () { return S.buildOpen; }, close: function () { toggleBuild(false); } },
  storage: { shown: function () { return !!openCabinet; }, close: function () { closeStorage(); } },
  choice: { shown: function () { return menus.choiceMenuOpen(); }, close: function () { menus.closeChoiceMenu(); } },
  map: { shown: function () { return $("minimap").classList.contains("expanded"); }, close: function () { minimap.toggleMap(false); } },
  find: { shown: function () { return findOpen(); }, close: function () { closeFind(); } },
  logbook: { shown: function () { return !!S.logbookOpen; }, close: function () { toggleLogbook(false); } },
  help: { shown: function () { return helpOpen; }, close: function () { toggleHelp(false); } },
  settings: { shown: function () { return settingsOpen; }, close: function () { toggleSettings(false); } },
  restart: { shown: function () { return restartDialogOpen; }, close: function () { closeRestartDialog(); } }
};
function closeOtherDialogs(keep) {
  Object.keys(DIALOGS).forEach(function (name) { if (name !== keep && DIALOGS[name].shown()) DIALOGS[name].close(); });
}
function dialogsChanged() {
  var open = Object.keys(DIALOGS).filter(function (name) { return S && DIALOGS[name].shown(); });
  if (open.length) IA.HoldAction.stop(holdState);   // a dialog ends a held repeat
  document.body.classList.toggle("dialogOpen", open.length > 0);
  document.body.dataset.dialog = open[0] || "";
  var craft = $("craftPanel"), slot = open[0] === "build" ? $("buildJobs") : $("craftHome");
  if (craft.parentNode !== slot) slot.appendChild(craft);
  input.mouseFollowsDialogs();
}
/* Help ("?" in the top menubar, or the ? key): the full controls list
   that used to overload the start screen. One dialog at a time like
   the others, and it works on the start screen too. */
var helpOpen = false;
function toggleHelp(force) {
  var open = force != null ? force : !helpOpen;
  if (open) closeOtherDialogs("help");
  helpOpen = open;
  /* No stuck movement keys while reading. */
  Object.keys(input.keys).forEach(function (k) { input.keys[k] = false; });
  input.joyVec.x = 0; input.joyVec.y = 0;
  $("helpOverlay").classList.toggle("open", open);
  $("btnHelp").setAttribute("aria-expanded", open ? "true" : "false");
  dialogsChanged();
  if (open) $("btnHelpClose").focus();
}
$("btnHelp").addEventListener("click", function () { initAudio(); toggleHelp(); });
$("btnHelpClose").addEventListener("click", function () { toggleHelp(false); });
$("helpOverlay").addEventListener("click", function (e) {
  if (e.target === $("helpOverlay")) toggleHelp(false);
});
/* Settings (gear button in the top menubar): graphics quality, key
   bindings, help, restart and quitting back to the start menu. One
   dialog at a time like the others, on the start screen too. */
var settingsOpen = false;
var bindingCapture = null;   // action id waiting for its new key
var QUALITY_LABELS = { auto: "Automatisch", low: "Niedrig", medium: "Mittel", high: "Hoch" };
function refreshHelpKeys() {
  document.querySelectorAll("#helpPanel [data-bind]").forEach(function (chip) {
    var id = chip.getAttribute("data-bind");
    if (id === "move") {
      chip.textContent = ["forward", "left", "back", "right"]
        .map(function (a) { return IA.GameSettings.label(boundCode(a)); }).join(" ");
    } else if (id === "climb") {
      chip.textContent = IA.GameSettings.label(boundCode("forward")) + " " +
        IA.GameSettings.label(boundCode("back"));
    } else chip.textContent = IA.GameSettings.label(boundCode(id));
  });
  [["btnRailBuild", "build", "Bauen & Herstellen"],
   ["btnRailInv", "inventory", "Inventar"],
   ["btnRailLogbook", "logbook", "Logbuch"]].forEach(function (rail) {
    var btn = $(rail[0]), key = IA.GameSettings.label(boundCode(rail[1]));
    var chip = btn.querySelector(".tkey");
    if (chip) chip.textContent = key;
    btn.title = rail[2] + " (" + key + ")";
    btn.setAttribute("aria-label", rail[2] + " (Taste " + key + ")");
  });
}
function renderSettings() {
  document.querySelectorAll("#qualityRow .qualityBtn").forEach(function (btn) {
    btn.setAttribute("aria-pressed",
      btn.getAttribute("data-quality") === gameSettings.quality ? "true" : "false");
  });
  $("qualityNow").textContent = "Gerade aktiv: " + QUALITY_LABELS[atmosphere.quality] +
    (gameSettings.quality === "auto" ? " (wird automatisch angepasst)" : " (fest eingestellt)") + ".";
  var list = $("keyBindList");
  list.textContent = "";
  var group = null;
  IA.GameSettings.ACTIONS.forEach(function (action) {
    if (action.group !== group) {
      group = action.group;
      var head = document.createElement("div");
      head.className = "bindGroupHead";
      head.textContent = group;
      list.appendChild(head);
    }
    var row = document.createElement("div");
    row.className = "bindRow";
    var label = document.createElement("span");
    label.className = "bindLabel";
    label.textContent = action.label;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "bindKey" + (bindingCapture === action.id ? " listening" : "");
    btn.textContent = bindingCapture === action.id
      ? "Taste drücken …" : IA.GameSettings.label(boundCode(action.id));
    btn.setAttribute("aria-label", action.label + ": Taste " +
      IA.GameSettings.label(boundCode(action.id)) + ". Antippen und neue Taste drücken.");
    btn.addEventListener("click", function () {
      bindingCapture = bindingCapture === action.id ? null : action.id;
      $("keyBindStatus").textContent = bindingCapture
        ? "Drücke jetzt die neue Taste für „" + action.label + "“ (Esc bricht ab)."
        : "";
      renderSettings();
    });
    row.appendChild(label);
    row.appendChild(btn);
    list.appendChild(row);
  });
  var inGame = S && S.mode === "playing";
  $("btnQuit").disabled = !inGame;
  $("quitNote").textContent = inGame
    ? "„Spiel beenden“ speichert zuerst und bringt dich zurück ins Startmenü. Neu starten löscht den Spielstand und fragt vorher nach."
    : "Du bist im Startmenü. Neu starten löscht den Spielstand und fragt vorher nach.";
}
function applyQuality(choice) {
  gameSettings.quality = choice;
  saveSettings();
  if (choice === "auto") {
    atmosphere.fixedQuality = false;   // the frame governor takes over again
  } else {
    atmosphere.fixedQuality = true;
    if (atmosphere.quality !== choice) {
      atmosphere.setQuality(choice);
      seaLife.setQuality(choice);
      grass.setQuality(choice);
      tallGrassView.setQuality(choice);
      setTreeLod(choice);
      forestStreamer.refreshLod();
    }
  }
  renderSettings();
  toast("Grafikqualität: " + QUALITY_LABELS[choice] +
    (choice === "auto" ? " (gerade " + QUALITY_LABELS[atmosphere.quality] + ")" : "") + ".");
}
function captureBinding(code) {
  var id = bindingCapture;
  bindingCapture = null;
  if (code === "Escape") {
    $("keyBindStatus").textContent = "Belegen abgebrochen, nichts geändert.";
    renderSettings();
    return;
  }
  var result = IA.GameSettings.assign(gameSettings.bindings, id, code);
  if (result.error) {
    $("keyBindStatus").textContent = "Diese Taste ist fest belegt (Esc, Eingabe, Zahlen und F-Tasten gehen nicht). Nichts geändert.";
    renderSettings();
    return;
  }
  gameSettings.bindings = result.bindings;
  saveSettings();
  refreshHelpKeys();
  var action = IA.GameSettings.actionById(id);
  $("keyBindStatus").textContent = "„" + action.label + "“ liegt jetzt auf " +
    IA.GameSettings.label(code) + "." + (result.swappedWith
      ? " „" + IA.GameSettings.actionById(result.swappedWith).label +
        "“ hat dafür die alte Taste " + IA.GameSettings.label(boundCode(result.swappedWith)) + " bekommen."
      : "");
  renderSettings();
}
function quitToMenu() {
  if (!S || S.mode !== "playing") return;
  if (S.sleeping) { toast("Du schläfst gerade — erst aufwachen, dann beenden."); return; }
  /* In multiplayer, leaving the room comes first: a guest returns to
     their own island (their save was never touched), the host ends the
     round for everyone and keeps their own world. */
  if (session && session.mp && session.mp.role === "guest") {
    session.mp.leaveArmed = true;
    session.mpLeave();
    return;
  }
  if (session && session.mp && session.mp.role === "host") session.mpLeave();
  saving.saveGame("action");
  toggleSettings(false);
  closeOtherDialogs("none");
  if (hunting) hunting.cancelBowDraw(true);
  Object.keys(input.keys).forEach(function (k) { input.keys[k] = false; });
  input.joyVec.x = 0; input.joyVec.y = 0;
  S.mode = "menu";
  document.body.classList.add("menuOpen");
  $("menuOverlay").classList.add("open");
  saving.refreshSaveMenu(existingSave);
  refreshHUD();
  saving.flashSaveNote("✓ Spielstand gespeichert");
  try { $("btnStart").focus({ preventScroll: true }); } catch (e) { /* focus is a nicety */ }
}
function toggleSettings(force) {
  var open = force != null ? force : !settingsOpen;
  if (open) closeOtherDialogs("settings");
  settingsOpen = open;
  if (!open) bindingCapture = null;
  Object.keys(input.keys).forEach(function (k) { input.keys[k] = false; });
  input.joyVec.x = 0; input.joyVec.y = 0;
  $("settingsOverlay").classList.toggle("open", open);
  $("btnSettings").setAttribute("aria-expanded", open ? "true" : "false");
  dialogsChanged();
  if (open) { renderSettings(); $("btnSettingsClose").focus(); }
}
$("btnSettings").addEventListener("click", function () { initAudio(); toggleSettings(); });
$("btnSettingsClose").addEventListener("click", function () { toggleSettings(false); });
$("settingsOverlay").addEventListener("click", function (e) {
  if (e.target === $("settingsOverlay")) toggleSettings(false);
});
document.querySelectorAll("#qualityRow .qualityBtn").forEach(function (btn) {
  btn.addEventListener("click", function () { applyQuality(btn.getAttribute("data-quality")); });
});
$("btnKeysReset").addEventListener("click", function () {
  gameSettings.bindings = IA.GameSettings.defaults();
  bindingCapture = null;
  saveSettings();
  refreshHelpKeys();
  $("keyBindStatus").textContent = "Alle Tasten sind wieder auf Standard.";
  renderSettings();
});
$("btnSettingsHelp").addEventListener("click", function () { toggleHelp(true); });
$("btnQuit").addEventListener("click", quitToMenu);
refreshHelpKeys();
function toggleInventory(force) {
  var open = force != null ? force : !S.inventoryOpen;
  if (open && S.mode !== "playing") return;
  if (open) closeOtherDialogs("inventory");
  S.inventoryOpen = open;
  if (open) {
    /* No stuck movement keys while rummaging. */
    Object.keys(input.keys).forEach(function (k) { input.keys[k] = false; });
    input.joyVec.x = 0; input.joyVec.y = 0;
    invSignature = "";
  }
  $("invOverlay").classList.toggle("open", open);
  if (open) { refreshInventoryPanel(true); refreshFinds(); }
  dialogsChanged();
  refreshRail();
}
/* ================= Logbook =================
   The notebook (key L, notebook button in the rail) replaces the old
   side task list: Aufgaben (objectives with progress), Entdeckungen
   (places, finds, recipes and milestones with day and season) and
   Notizen (the player's own text). Notes and discoveries persist in
   the autosave; objective progress is derived from the game state,
   exactly as the old plan computed it. */
var logTab = "tasks";
var logSignature = "";
function recordDiscovery(kind, key, title, day) {
  var added = IA.LogbookRules.addDiscovery(S.discoveries, {
    kind: kind, key: key, title: title,
    day: day === undefined ? S.day : day
  });
  if (added && S.mode === "playing") saving.saveGame();
  return added;
}
/** Backfill discoveries an older save already earned (day unknown). */
function syncDiscoveries(day) {
  SIGHTS.forEach(function (lm) {
    if (lm.found) recordDiscovery("place", lm.name, lm.name, day);
  });
  IA.RelicLog.FINDS.forEach(function (f) {
    if (places.log.has(f.id)) recordDiscovery("find", f.id, f.title, day);
  });
  if (S.vessel.owned) recordDiscovery("recipe", "vessel", "Trinkgefäß gebastelt", day);
  if (S.tools.rod) recordDiscovery("recipe", "rod", "Angel hergestellt", day);
  if (S.tools.knife) recordDiscovery("recipe", "knife", "Messer hergestellt", day);
  if ((S.inv.clayPot || 0) > 0) recordDiscovery("recipe", "clayPot", "Tongefäß geformt", day);
  if ((S.inv.birchGlue || 0) > 0 || (S.inv.torch || 0) > 0) {
    recordDiscovery("recipe", "birchGlue", "Birkenkleber ausgeschmolzen", day);
  }
  if ((S.inv.torch || 0) > 0) recordDiscovery("recipe", "torch", "Fackeln hergestellt", day);
  if (campfires.length) recordDiscovery("milestone", "fire", "Erstes Lagerfeuer gebaut", day);
  if (mats.length || (S.inv.sleepMat || 0) > 0) recordDiscovery("milestone", "mat", "Schilfmatte gebunden", day);
  if (beds.length) recordDiscovery("milestone", "bed", "Bett gebaut", day);
  if (storagesOf("cabinet").length) recordDiscovery("milestone", "cabinet", "Schrank gebaut", day);
  if (storagesOf("chest").length) recordDiscovery("milestone", "chest", "Kiste gebaut", day);
  if (huts.some(function (h) { return h.kind === "hut"; })) recordDiscovery("milestone", "hut", "Hütte gebaut", day);
  if (huts.some(function (h) { return h.kind === "house"; })) recordDiscovery("milestone", "house", "Haus gebaut", day);
  if (parts.hasRoof()) recordDiscovery("milestone", "ownHouse", "Eigenes Haus gebaut", day);
  if (wells.length) recordDiscovery("milestone", "well", BUILDINGS.well.built, day);
  workshops.each(function (place, kind, key) { recordDiscovery("milestone", key, BUILDINGS[key].built, day); });
  if ((S.inv.brick || 0) > 0) recordDiscovery("recipe", "brick", "Ziegel gebrannt", day);
  IA.CookRules.TYPES.forEach(function (type) {
    if ((S.inv[type] || 0) > 0) recordDiscovery("recipe", type, IA.CookRules.DISHES[type].done, day);
  });
  if ((S.inv.smokedFish || 0) > 0) recordDiscovery("recipe", "smokedFish", "Fisch geräuchert", day);
  if ((S.inv.smokedMeat || 0) > 0) recordDiscovery("recipe", "smokedMeat", "Fleisch geräuchert", day);
  if ((S.inv.smokedCrab || 0) > 0) recordDiscovery("recipe", "smokedCrab", "Krebs geräuchert", day);
  if (fishTraps.length) recordDiscovery("milestone", "fishTrap", "Fischreuse ausgelegt", day);
  if ((S.inv.salt || 0) > 0) recordDiscovery("recipe", "salt", "Salz gesiedet", day);
  if ((S.inv.saltedFish || 0) > 0) recordDiscovery("recipe", "saltedFish", "Fisch gesalzen", day);
  if ((S.inv.saltedMeat || 0) > 0) recordDiscovery("recipe", "saltedMeat", "Fleisch gesalzen", day);
  if ((S.inv.charcoal || 0) > 0) recordDiscovery("recipe", "charcoal", "Holzkohle geköhlert", day);
  if ((S.inv.ironBar || 0) > 0) recordDiscovery("recipe", "ironBar", "Eisenbarren geschmolzen", day);
  if ((S.inv.copperBar || 0) > 0) recordDiscovery("recipe", "copperBar", "Kupferbarren geschmolzen", day);
  if ((S.inv.metalParts || 0) > 0) recordDiscovery("recipe", "metalParts", "Metallteile geschmiedet", day);
  if (S.day > 1) recordDiscovery("milestone", "night", "Erste Nacht überlebt", day);
}
function toggleLogbook(force) {
  var open = force != null ? force : !S.logbookOpen;
  if (open && S.mode !== "playing") return;
  if (open) closeOtherDialogs("logbook");
  S.logbookOpen = open;
  /* No stuck movement keys while reading or writing. */
  Object.keys(input.keys).forEach(function (k) { input.keys[k] = false; });
  input.joyVec.x = 0; input.joyVec.y = 0;
  if (!open && document.activeElement === $("logNotesText")) {
    $("logNotesText").blur();
  }
  $("logOverlay").classList.toggle("open", open);
  if (open) { logSignature = ""; renderLogbook(true); }
  dialogsChanged();
  refreshRail();
}
function renderLogbook(force) {
  if (!S.logbookOpen) return;
  document.querySelectorAll(".logTab").forEach(function (b) {
    var active = b.dataset.logtab === logTab;
    b.classList.toggle("active", active);
    b.setAttribute("aria-selected", active ? "true" : "false");
  });
  $("logTasks").hidden = logTab !== "tasks";
  $("logDiscoveries").hidden = logTab !== "discoveries";
  $("logNotes").hidden = logTab !== "notes";
  var objs = objectives();
  var sig = logTab + "|" + objs.map(function (o) {
    return (o.done ? 1 : 0) + o.prog;
  }).join(",") + "|" + S.discoveries.length;
  if (!force && sig === logSignature) return;
  logSignature = sig;
  if (logTab === "tasks") {
    var doneCount = objs.filter(function (o) { return o.done; }).length;
    $("logTasksIntro").textContent = "Tag " + S.day + " · " +
      IA.TimeSystem.seasonForDay(S.day) + " — " + doneCount + " von " +
      objs.length + " Aufgaben geschafft. Die nächste Aufgabe ist fett markiert.";
    var currentSet = false;
    $("objList").innerHTML = objs.map(function (o) {
      var cls = "obj";
      if (o.done) cls += " done";
      else if (!currentSet) { cls += " current"; currentSet = true; }
      return '<div class="' + cls + '"><span class="box">' + (o.done ? "✓" : "") +
        "</span><span>" + o.text +
        (o.prog ? ' <span class="prog">' + o.prog + "</span>" : "") +
        "</span></div>";
    }).join("");
  } else if (logTab === "discoveries") {
    var kinds = { place: "Ort", find: "Fundstück", recipe: "Rezept", milestone: "Meilenstein" };
    $("logDiscIntro").textContent = S.discoveries.length
      ? "Orte: " + foundLandmarks() + "/" + SIGHTS.length +
        " · Fundstücke: " + places.log.count() + "/" + places.log.total() +
        ". Eingetragen wird, was du entdeckst, findest, herstellst und erreichst."
      : "Noch nichts eingetragen. Entdecke Orte, finde Fundstücke, stelle Rezepte her — alles landet hier mit Tag und Jahreszeit.";
    $("logDiscList").innerHTML = S.discoveries.map(function (e) {
      var when = IA.LogbookRules.dayLabel(e);
      return '<div class="logEntry"><span class="logKind">' + kinds[e.kind] +
        "</span><span>" + e.title + "</span>" +
        (when ? '<span class="logWhen">' + when + "</span>" : "") + "</div>";
    }).join("");
  } else {
    var ta = $("logNotesText");
    if (document.activeElement !== ta && ta.value !== S.notes) ta.value = S.notes;
    $("logNotesCount").textContent = S.notes.length + " / " +
      IA.LogbookRules.NOTE_LIMIT + " Zeichen";
  }
}
function refreshRail() {
  var build = $("btnRailBuild"), inv = $("btnRailInv"), log = $("btnRailLogbook");
  if (!build) return;
  build.classList.toggle("active", !!S.buildOpen);
  inv.classList.toggle("active", !!S.inventoryOpen);
  if (log) log.classList.toggle("active", !!S.logbookOpen);
}
(function buildRail() {
  $("btnRailBuild").innerHTML = '<span class="tkey">' + IA.GameSettings.label(boundCode("build")) + '</span>' + ICONS.hammer;
  $("btnRailInv").innerHTML = '<span class="tkey">' + IA.GameSettings.label(boundCode("inventory")) + '</span>' + ICONS.backpack;
  $("btnRailLogbook").innerHTML = '<span class="tkey">' + IA.GameSettings.label(boundCode("logbook")) + '</span>' + ICONS.logbook;
  $("btnRailBuild").addEventListener("click", function () {
    initAudio();
    if (S.mode === "playing") toggleBuild();
  });
  $("btnRailInv").addEventListener("click", function () {
    initAudio();
    toggleInventory();
  });
  $("btnRailLogbook").addEventListener("click", function () {
    initAudio();
    if (S.mode === "playing") toggleLogbook();
  });
  $("btnLogClose").addEventListener("click", function () { toggleLogbook(false); });
  $("logOverlay").addEventListener("click", function (e) {
    if (e.target === $("logOverlay")) toggleLogbook(false);
  });
  document.querySelectorAll(".logTab").forEach(function (b) {
    b.addEventListener("click", function () {
      logTab = b.dataset.logtab;
      logSignature = "";
      renderLogbook(true);
    });
  });
  /* Notes save as you type; the game keys never see this text. */
  $("logNotesText").addEventListener("input", function () {
    S.notes = IA.LogbookRules.sanitizeNotes(this.value);
    if (this.value !== S.notes) this.value = S.notes;
    $("logNotesCount").textContent = S.notes.length + " / " +
      IA.LogbookRules.NOTE_LIMIT + " Zeichen";
    saving.saveGame();
  });
  $("btnInvClose").addEventListener("click", function () { toggleInventory(false); });
  $("invOverlay").addEventListener("click", function (e) {
    if (e.target === $("invOverlay")) toggleInventory(false);
  });
})();

var COST_LABELS = { wood: "Holz", stone: "Stein", coconut: "Kokosnuss",
  clay: "Lehm", birchBark: "Birkenrinde", birchGlue: "Birkenkleber", reed: "Schilf",
  branch: "Äste", grassTuft: "Grasbüschel", arrow: "Pfeile", brick: "Ziegel", coal: "Kohle", charcoal: "Holzkohle", ironBar: "Eisenbarren", copperBar: "Kupferbarren", metalParts: "Metallteile", ironOre: "Eisenerz", copperOre: "Kupfererz", fish: "Fische", meat: "rohes Fleisch", roast: "Braten", crab: "Krebse", frog: "Frösche", porcini: "Steinpilz", grain: "Körner", flour: "Mehl", salt: "Salz", rope: "Seile" };
function costText(cost) {
  var parts = [];
  Object.keys(cost || {}).forEach(function (type) {
    if (cost[type]) parts.push(cost[type] + " " + (type === "rope" && cost[type] === 1 ? "Seil" : COST_LABELS[type] || type));
  });
  return parts.join(", ") || "kostenlos";
}
function canAfford(cost) { return inventory.canAfford(cost); }
function payCost(cost) { return inventory.pay(cost); }
function inDeepWater() { return !!(S.swimming || S.diving); }
function equipTool(type, announce) {
  if (type !== "bow" && hunting) hunting.cancelBowDraw(true);
  /* In deep water no tool is held or usable: a deliberate choice is
     only remembered and takes effect back on land (see ToolBelt). */
  if (!toolBelt.select(type, inDeepWater())) return false;
  IA.HoldAction.stop(holdState);   // switching tools ends a held repeat
  if (type !== "hammer") stopPlacing();
  if (playerAction && !MOVES[playerAction.type].upper && playerAction.type !== "build") playerAction = null;
  refreshToolBelt();
  refreshToolVisibility();
  if (announce) toast(inDeepWater()
    ? (type === "hand"
      ? "Hand — an Land bleibt die Hand leer."
      : TOOLS[type].label + " wird an Land wieder ausgerüstet — im Wasser bleibt die Hand leer.")
    : type === "hand"
      ? "Hand — kein Werkzeug ausgerüstet."
      : TOOLS[type].label + " ausgerüstet.");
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
      toast("Angel eingeholt — im Wasser bleibt die Hand leer.");
    }
  } else {
    toolBelt.restoreAfterSwim();
  }
  refreshToolBelt();
  refreshToolVisibility();
}
var crafting = IA.Crafting.create(THREE, {
  clamp, scene, addCollider, softSprite, S, toolBelt, get campfires() { return campfires; }, workshops, campfireModel: home.campfireModel,
  buildCampfire: home.buildCampfire, hutModel: home.hutModel, buildHut: home.buildHut, matModel: home.matModel, buildMat: home.buildMat,
  bedModel: home.bedModel, buildBed: home.buildBed, wellModel: home.wellModel, buildWell: home.buildWell, nearSea: home.nearSea,
  craftContext: home.craftContext, cabinetModel: home.cabinetModel, buildCabinet: home.buildCabinet, chestModel: home.chestModel,
  buildChest: home.buildChest, BUILDINGS, TOOLS, noiseBurst, sfx, ICONS, discoverItem, recordDiscovery, costText, canAfford, payCost, inDeepWater,
  equipTool, toast, buildCount, get buildMenu() { return buildMenu; }, refreshHUD, bumpChip, get BUILD_RADIUS() { return BUILD_RADIUS; },
  get saving() { return saving; }, vesselAction
});
(function buildCompass() {
  var strip = $("compassStrip");
  var dirs = ["N", "NO", "O", "SO", "S", "SW", "W", "NW"];
  var html = "";
  for (var rep = 0; rep < 3; rep++) {
    dirs.forEach(function (d) { html += '<span class="' + (d.length === 1 ? "cardinal" : "") + '">' + d + "</span>"; });
  }
  strip.innerHTML = html;
})();

var toastTimer = null;
function toast(msg) {
  var t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2400);
}

function foundLandmarks() {
  return SIGHTS.filter(function (lm) { return lm.found; }).length;
}
function objectives() {
  return [
    { text: "Sammle Essen (Kokosnüsse, Äpfel und Beeren)", prog: Math.min(S.totals.food, 3) + "/3", done: S.totals.food >= 3 },
    { text: "Sammle Holz und Stein — Axt (Taste 1) fällt Bäume, Hammer (Taste 3) zertrümmert Felsen in den Steinfeldern", prog: Math.min(S.totals.wood, 5) + "/5 · " + Math.min(S.totals.stone, 3) + "/3", done: S.totals.wood >= 5 && S.totals.stone >= 3 },
    { text: "Baue ein Lagerfeuer (5 Holz, 3 Stein)", prog: "", done: campfires.length > 0 },
    { text: "Grabe mit der Schaufel (Taste 2) ein Loch und pflanze eine Frucht", prog: Math.min(holes.filter(function (h) { return h.plantedAt != null; }).length, 1) + "/1", done: holes.some(function (h) { return h.plantedAt != null; }) },
    { text: "Bastle ein Trinkgefäß aus einer Kokosnuss (Taste B)", prog: "", done: S.vessel.owned },
    { text: "Stelle Birkenkleber her: Messer (Taste B) für Birkenrinde, Lehm beim Graben nahe Fluss oder See, Tongefäß formen, am Lagerfeuer ausschmelzen", prog: "", done: (S.inv.birchGlue || 0) > 0 || (S.inv.torch || 0) > 0 },
    { text: "Mache Fackeln aus Birkenkleber und Holz (1 Birkenkleber + 1 Holz = 2 Fackeln, Taste B, Versorgung) und zünde eine mit T an", prog: "", done: (S.inv.torch || 0) > 0 || S.torch > 0 },
    { text: "Ernte Getreide mit der Sense, mahle Mehl (Taste B, Versorgung) und backe am Lagerfeuer ein Brot", prog: "", done: S.discoveries.some(function (d) { return d.kind === "recipe" && d.key === "bread"; }) },
    { text: "Fange einen Fisch mit der Angel (4 Holz, Taste B) oder sammle Krebs, Seestern und Muschel am Strand — tauchen geht mit C", prog: Math.min(S.totals.sea || 0, 1) + "/1", done: (S.totals.sea || 0) >= 1 },
    { text: "Pflücke Blumen auf der Wiese oder Schwammerl im dichten Wald — Vorsicht vor dem giftigen Fliegenpilz", prog: Math.min(S.totals.forage || 0, 1) + "/1", done: (S.totals.forage || 0) >= 1 },
    { text: "Grabe einen Brunnen (12 Stein, 1 Seil, Hammer und Schaufel nötig)", prog: "", done: wells.length > 0 },
    { text: "Baue einen Schmelzofen (10 Stein, 2 Lehm, Hammer nötig) und brenne Ziegel aus Lehm mit Holz, Holzkohle oder Kohle — Baustoff für Stein-Fundamente und -Wände", prog: "", done: (S.inv.brick || 0) > 0 },
    { text: "Baue eine Köhlerei und eine Schmiede: Holzkohle aus Holz, dann Eisenerz und Kupfererz zu Barren schmelzen und Metallteile schmieden", prog: "", done: (S.inv.metalParts || 0) > 0 },
    { text: "Baue einen Räucherofen (6 Stein, 6 Holz, 3 Lehm, Hammer nötig) und räuchere Fisch, Fleisch oder Krebse über Holz- oder Holzkohlerauch — geräuchert macht deutlich satter und hält als Vorrat im Schrank", prog: "", done: (S.inv.smokedFish || 0) + (S.inv.smokedMeat || 0) + (S.inv.smokedCrab || 0) > 0 },
    { text: "Flechte eine Fischreuse (4 Äste, 4 Schilf — Taste B, Versorgung), lege sie im Flachwasser aus und leere sie später mit E; baue nahe am Meer eine Salzsiedepfanne (6 Stein, 4 Lehm, 2 Holz) und siede Salz, um Fisch und Fleisch zu salzen", prog: "", done: (S.inv.saltedFish || 0) + (S.inv.saltedMeat || 0) > 0 },
    { text: "Lege ein Feld an: Hacke mit Q wählen, mit E umackern, Körner säen und reifes Getreide mit der Sense (Q) ernten", prog: "", done: (S.inv.grain || 0) > 5 || farm.cells.size > 0 },
    { text: "Baue dein eigenes Haus aus Bauteilen: Fundament, Wände und ein Dach (Hammer nötig, Taste B, Bauen)", prog: "", done: huts.length > 0 || parts.hasRoof() },
    { text: "Überlebe die Nacht — schlafe im Bett oder auf der Matte, am besten unter deinem Dach", prog: "", done: S.day > 1 },
    { text: "Baue mit dem Hammer (3) an einer steilen Felswand Felsen ab — selten gibt es Kohle, Erze oder sogar Gold", prog: "", done: IA.ItemCatalog.RARE.some(function (t) { return (S.inv[t] || 0) > 0; }) },
    { text: "Schleiche dich geduckt (C) an und jage mit Speer (8) oder Bogen (7) einen Hirsch, ein Wildschwein oder einen Leguan; zerlege die Beute mit dem Messer und brate das Fleisch am Lagerfeuer", prog: "", done: (S.inv.roast || 0) > 0 || S.discoveries.some(function (d) { return d.kind === "recipe" && d.key === "roast"; }) },
    { text: "Grille am Lagerfeuer einen Fang am Stock oder brate ihn in der Pfanne — aus Fisch, Fleisch und Steinpilz wird die Inselpfanne", prog: "", done: S.discoveries.some(function (d) { return d.kind === "recipe" && IA.CookRules.isCooked(d.key); }) },
    { text: "Erkunde die Insel: See, Berge, Vulkan, Leuchtturm …", prog: foundLandmarks() + "/" + SIGHTS.length, done: foundLandmarks() >= SIGHTS.length },
    { text: "Finde heraus, was hier geschah: Suche Fundstücke in Höhlen, Ruinen und verlassenen Orten", prog: places.log.count() + "/" + places.log.total(), done: places.log.count() >= places.log.total() }
  ];
}
function buildCount(key) {
  return key === "fire" ? campfires.length
    : key === "mat" ? mats.length
    : key === "bed" ? beds.length
    : key === "cabinet" || key === "chest" ? storagesOf(key).length
    : key === "well" ? wells.length
    : workshops.lists[key] ? workshops.lists[key].length
    : key === "hut" ? huts.filter(function (h) { return h.kind === "hut"; }).length
    : huts.filter(function (h) { return h.kind === "house"; }).length;
}
var buildMenu = IA.BuildMenu.create({
  S, workshops, nearSea: home.nearSea, craftContext: home.craftContext, BUILDINGS, BUILD_ORDER, TOOLS, TOOL_ORDER, ICONS, COST_LABELS, canAfford,
  get craftQueue() { return crafting.craftQueue; }, get activeBuild() { return crafting.activeBuild; }, nearCampfire: crafting.nearCampfire,
  queuedCraft: crafting.queuedCraft, craftTool: crafting.craftTool, craftVessel: crafting.craftVessel, craftItem: crafting.craftItem, buildCount,
  get partTier() { return partTier; }, get PART_ICONS() { return PART_ICONS; }, fillPartTiers, choosePart, chooseSite, costText,
  get sfx() { return sfx; }, toggleBuild
});
/* ================= Building piece by piece =================
   Rules, prices and snapping live in building-grid.js, preview and meshes in
   building-mode.js. Here: the choice of pieces, paying, hammering, the menu
   of a finished piece. */
var PARTS_OF = IA.BuildingGrid, partTier = 0;
var PART_ICONS = (function () {
  /* Simple line drawings on a common ground line. */
  var shapes = {
    foundation: "M3 15h26v5H3zM6 20v7M16 20v7M26 20v7", wall: "M5 5h22v22H5zM12.3 5v22M19.6 5v22", window: "M5 5h22v22H5zM11 11h10v8H11zM16 11v8",
    doorway: "M5 27V5h22v22h-6V12H11v15z", door: "M9 4h14v24H9zM9 10h14M9 22h14M19.5 16v2", halfwall: "M4 15h24v12H4zM12 15v12M20 15v12",
    floor: "M3 19 16 12l13 7-13 7zM9.5 15.5l13 7M16 12v0", stairs: "M4 27h24V6h-6v5h-6v5h-6v5H4z", steps: "M4 27h24V15h-8v4h-8v4H4z",
    roof: "M3 24 27 8v16zM11 18.7V24M19 13.3V24", corner: "M3 25 16 7l13 18zM16 7v18", gable: "M3 25 16 9l13 16zM10 17v8M16 9v16M22 17v8"
  }, icons = {};
  Object.keys(shapes).forEach(function (type) {
    icons[type] = '<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><path d="' + shapes[type] + '" fill="rgba(201,160,106,.35)" stroke="#e3c08a" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>';
  });
  return icons;
})();
function partName(p) { return PARTS_OF.PIECES[p.type].label + " (" + PARTS_OF.TIERS[p.tier].short + ")"; }
/** Choice of the material above the list of pieces. */
function fillPartTiers() {
  $("buildTiers").replaceChildren.apply($("buildTiers"), PARTS_OF.TIERS.map(function (tier, i) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "tierBtn" + (i === partTier ? " active" : "");
    b.textContent = tier.label;
    b.setAttribute("aria-pressed", i === partTier ? "true" : "false");
    b.addEventListener("click", function () { partTier = i; buildMenu.refreshBuildPanel(true); });
    return b;
  }));
}
function choosePart(type) {
  if (!type || S.mode !== "playing" || S.sleeping) return;
  if (S.swimming || climbing.climb) { toast("Zum Bauen brauchst du festen Stand."); sfx.denied(); return; }
  equipTool("hammer", false);
  toggleBuild(false);
  parts.choose(type, partTier);
  document.body.classList.add("placing");
}
function stopPlacing() {
  if (parts.chosen) parts.stop();
  siting = null;
  document.body.classList.remove("placing", "siting");
}
/* Furniture, fires and ovens: the book closes and a see-through picture shows
   where the thing would stand, until E sets it down or Esc gives up. */
var siting = null;
function chooseSite(key) {
  if (S.mode !== "playing" || S.sleeping) return;
  if (S.swimming || climbing.climb) { toast("Zum Bauen brauchst du festen Stand."); sfx.denied(); return; }
  toggleBuild(false);
  stopPlacing();
  siting = key;
  document.body.classList.add("placing", "siting");
}
function sitingAction() {
  var b = BUILDINGS[siting], fits = spotValid(buildSpot(siting), siting), paid = canAfford(b.cost);
  var why = !fits ? "Hier passt es nicht. Geh ein Stück weiter oder dreh dich um." : paid ? "" : "Dir fehlt Material.";
  return { kind: "site", label: "Bauen", x: S.px, z: S.pz, markerScale: 1,
    prompt: "<b>" + b.label + "</b> · " + buildMenu.costHtml(b.cost) + (why ? ' · <span class="lack">' + why + "</span>"
      : window.matchMedia("(pointer: fine)").matches ? " · <b>E</b> hier bauen · <b>B</b> etwas anderes · <b>Esc</b> aufhören" : "") };
}
/** The hammer already in hand opens the choice of pieces. */
function takeTool(type) {
  if (type === "hammer" && S.tools.equipped === "hammer" && S.mode === "playing") buildMenu.openBuildTab("parts");
  else {
    if (type === "shovel" && S.tools.equipped === "shovel") pits.shovelMode = (pits.shovelMode + 1) % pits.SHOVEL_MODES.length;
    equipTool(type, true);
    if (type === "shovel") toast(pits.SHOVEL_MODES[pits.shovelMode].told + " Noch einmal Taste 2 oder antippen: " + pits.SHOVEL_MODES[(pits.shovelMode + 1) % pits.SHOVEL_MODES.length].name + ".");
    if (type === "hammer") toast("Hammer ausgerüstet. Noch einmal Taste 3 oder antippen: Bauteile wählen.");
  }
}
var sightLine = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, reach: 6.5 };
/** Preview and aimed piece follow the line of sight. */
function lookAtParts(dt) {
  var flat = Math.cos(S.pitch), idle = S.mode === "playing" && !S.sleeping && !climbing.climb && !S.resting && !S.swimming && !document.body.classList.contains("dialogOpen");
  sightLine.x = S.px; sightLine.y = S.py + 1.55; sightLine.z = S.pz;
  sightLine.dx = -Math.sin(S.yaw) * flat; sightLine.dy = -Math.sin(S.pitch); sightLine.dz = -Math.cos(S.yaw) * flat;
  if (!idle && !parts.job) { parts.hide(); return; }
  parts.update(dt, sightLine, S.yaw + Math.PI, S.tools.equipped === "hammer");
}
/** Prompt and button while a piece is being placed. */
function placingAction() {
  var chosen = parts.chosen, piece = PARTS_OF.PIECES[chosen.type], cost = piece.cost[chosen.tier], target = parts.target;
  var why = parts.job ? "wird gebaut …" : !target ? (parts.bases.length ? "Schau auf einen freien Platz an deinem Bauwerk." : PARTS_OF.REASONS.noBase) : target.reason || (canAfford(cost) ? "" : "Dir fehlt Material.");
  var keysToo = window.matchMedia("(pointer: fine)").matches ? " · <b>E</b> bauen · <b>R</b> drehen · <b>B</b> anderes Teil · <b>Esc</b> fertig" : "";
  return { kind: "place", label: "Bauen", x: S.px, z: S.pz, markerScale: 1,
    prompt: "<b>" + piece.label + "</b> · " + buildMenu.costHtml(cost) + (why ? ' · <span class="' + (parts.job ? "" : "lack") + '">' + why + "</span>" : keysToo) };
}
/** Hammer strokes for a while, then done(). */
function workOnPart(base, piece, seconds, done) {
  var at = base.centre(piece), far = Math.hypot(at.x - S.px, at.z - S.pz) > 0.3;
  equipTool("hammer", false);
  beginAction("build", { x: far ? at.x : S.px + Math.sin(S.face), z: far ? at.z : S.pz + Math.cos(S.face), r: 0.4, stay: true });
  parts.begin(base, piece, seconds, done);
}
function placePart() {
  var chosen = parts.chosen, target = parts.target;
  if (!chosen || parts.job) return;
  var cost = PARTS_OF.PIECES[chosen.type].cost[chosen.tier];
  var why = !target ? "Hier passt das Teil nirgends an. Schau auf den Rand deines Bauwerks." : target.reason ||
    (canAfford(cost) ? "" : "Dir fehlt Material: " + PARTS_OF.PIECES[chosen.type].label + " kostet " + costText(cost) + ".");
  if (why) { toast(why); sfx.denied(); return; }
  workOnPart(target.base, target.piece, PARTS_OF.PIECES[chosen.type].time, function (job) {
    /* Paid when it stands, so nothing is lost by leaving in between. */
    var reason = parts.check(job.base, job.piece) || (canAfford(cost) ? "" : "Dir fehlt Material.");
    if (reason) { toast(reason); sfx.denied(); return; }
    payCost(cost);
    tire(1);
    if (job.piece.type === "foundation" || job.piece.type === "steps") {
      var at = job.base.centre(job.piece);
      felling.clearFelledTrees(at.x, at.z, 2.0);
      forestStreamer.addExclusion(at.x, at.z, 2.9);
    }
    parts.add(job.base, job.piece);
    finishPart();
  });
}
function finishPart() {
  sfx.build();
  refreshHUD();
  saving.saveGame("action");
}
function toggleDoor(door) {
  parts.toggleDoor(door.base, door.piece);
  noiseBurst(0.12, door.piece.open ? 700 : 420, 0.14); tone(door.piece.open ? 190 : 150, 0.10, "triangle", 110, 0.07);
  saving.saveGame("action");
}
/** Furniture standing on a foundation or floor. */
function furnitureOn(base, piece) {
  return mats.concat(beds, cabinets).filter(function (f) {
    var c = base.cellAt(f.x, f.z), dx = Math.abs(c.i - piece.i), dz = Math.abs(c.k - piece.k);
    return f.y != null && Math.abs(f.y - base.y - piece.l * PARTS_OF.STOREY) < 0.3 && dx <= 1 && dz <= 1 && (dx + dz === 0 || furnitureReaches(base, piece, f));
  });
}
function furnitureReaches(base, piece, f) {
  var l = base.toLocal(f.x, f.z), half = PARTS_OF.CELL / 2 + (f.kind === "bed" ? 1.4 : 0.9);
  return Math.abs(l.x - piece.i * PARTS_OF.CELL) < half && Math.abs(l.z - piece.k * PARTS_OF.CELL) < half;
}
/** Takes bed or cabinet on a floor apart; half of the wood comes back. */
function removeFurniture(f) {
  var list = f.kind === "bed" ? beds : cabinets, at = list.indexOf(f);
  if (at < 0 || f.storage && f.storage.usedSlots()) return;
  list.splice(at, 1);
  scene.remove(f.group);
  if (f.box) places.boxes.remove(f.box);
  S.inv.wood += Math.round(BUILDINGS[f.kind].cost.wood / 2);
  finishPart();
}
/** Upgrade or demolish a finished piece. */
function openPartMenu(hit) {
  var base = hit.base, piece = hit.piece, info = PARTS_OF.PIECES[piece.type], at = base.centre(piece);
  if (parts.job) return;
  var flat = piece.type === "foundation" || piece.type === "floor", things = flat ? furnitureOn(base, piece) : [];
  var held = {}, resting = base.dependents(piece), next = PARTS_OF.upgradeCost(piece.type, piece.tier), back = PARTS_OF.refund(piece.type, piece.tier);
  resting.forEach(function (p) { var name = PARTS_OF.PIECES[p.type].label; held[name] = (held[name] || 0) + 1; });
  var load = Object.keys(held).map(function (name) { return held[name] + "× " + name; }).join(", ");
  menus.openChoiceMenu(at, function (wrap) {
    $("pitTitle").textContent = info.label;
    $("pitSub").textContent = "Material: " + PARTS_OF.TIERS[piece.tier].label + ". " + info.desc;
    if (next) wrap.appendChild(menus.menuChoiceButton({ icon: ICONS.hammer, title: "Ausbauen: " + PARTS_OF.TIERS[piece.tier + 1].label,
      desc: (canAfford(next) ? "Kostet " : "Dir fehlt Material. Kostet ") + costText(next) + ".", enabled: canAfford(next),
      run: function () {
        workOnPart(base, piece, info.time, function () {
          if (base.pieces.get(PARTS_OF.keyOf(piece)) !== piece || !canAfford(next)) return;
          payCost(next);
          parts.upgrade(base, piece);
          toast(partName(piece) + " fertig.");
          finishPart();
        });
      } }));
    wrap.appendChild(menus.menuChoiceButton({ icon: ICONS.axe, title: "Abreißen",
      desc: load ? "Geht noch nicht: Darauf ruht " + load + ". Reiße das zuerst ab." : things.length ? "Geht noch nicht: Räume zuerst die Möbel weg." : "Du bekommst " + costText(back) + " zurück.",
      enabled: !load && !things.length,
      run: function () {
        workOnPart(base, piece, 0.9, function () {
          if (base.pieces.get(PARTS_OF.keyOf(piece)) !== piece || base.dependents(piece).length) return;
          parts.remove(base, piece);
          crafting.refundCost(back);
          toast(info.label + " abgerissen: " + costText(back) + " zurück.");
          finishPart();
        });
      } }));
    things.forEach(function (f) {
      if (f.kind === "mat") { wrap.appendChild(menus.menuChoiceButton(takeMatChoice(f))); return; }
      var full = !!(f.storage && f.storage.usedSlots());
      wrap.appendChild(menus.menuChoiceButton({ icon: ICONS[f.kind], title: BUILDINGS[f.kind].label + " abbauen", desc: full ? "Räume " + (f.kind === "chest" ? "die Kiste" : "den Schrank") + " zuerst aus." : "Du bekommst die Hälfte des Holzes zurück.", enabled: !full, run: function () { removeFurniture(f); } }));
    });
    wrap.appendChild(menus.menuChoiceButton({ icon: PART_ICONS.wall, title: "Weiterbauen", desc: "Bauteil auswählen.", enabled: true, run: function () { buildMenu.openBuildTab("parts"); } }));
    wrap.appendChild(menus.menuChoiceButton({ icon: "", title: "Abbrechen", desc: "Alles so lassen.", enabled: true, run: function () {} }));
  });
}

/* Island map rendered from real height data with relief, cliffs, rivers
   and volcano. Rendered well above the largest display size so the
   expanded map stays crisp on high-density screens instead of being
   an upscaled thumbnail; overlays are drawn per frame at the canvas
   backing-store resolution. */
var minimap = IA.Minimap.create({
  clamp, D, LAKES, RIVERS, SPAWN, treeRegistry, groundH, riverCourses, softGround, SIGHTS, S,
  get campfires() { return campfires; }, get huts() { return huts; }, get mats() { return mats; }, get beds() { return beds; },
  get holes() { return holes; }, get wells() { return wells; }, get cabinets() { return cabinets; }, get fishTraps() { return fishTraps; },
  workshops, parts, closeOtherDialogs, dialogsChanged, toast, get saving() { return saving; }
});

function refreshHUD() {
  $("healthFill").style.width = clamp(S.health, 0, 100) + "%";
  $("hungerFill").style.width = clamp(S.hunger, 0, 100) + "%";
  $("healthNum").textContent = Math.round(S.health);
  $("hungerNum").textContent = Math.round(S.hunger);
  $("healthRow").classList.toggle("low", S.health < 30);
  $("hungerRow").classList.toggle("low", S.hunger < 22);
  $("thirstFill").style.width = clamp(S.thirst, 0, 100) + "%";
  $("staminaFill").style.width = clamp(S.stamina, 0, 100) + "%";
  $("thirstNum").textContent = Math.round(S.thirst);
  $("staminaNum").textContent = Math.round(S.stamina);
  $("thirstRow").classList.toggle("low", S.thirst < 22);
  $("staminaRow").classList.toggle("low", S.stamina < 20);
  $("btnTorch").innerHTML = S.torch > 0 ? "Löschen <small>T</small>"
    : "Fackel" + ((S.inv.torch || 0) > 0 ? " ×" + S.inv.torch : "") + " <small>T</small>";
  $("btnTorch").title = S.torch > 0 ? "Fackel löschen"
    : (S.inv.torch || 0) > 0 ? "Fackel anzünden (verbraucht 1, brennt fünf Minuten)"
    : "Keine Fackel dabei — aus 1 Birkenkleber und 1 Holz herstellen (Taste B, Versorgung)";
  $("btnTorch").style.display = S.torch > 0 || places.daylight() < 0.4 || isNight() ? "" : "none";
  $("btnRest").innerHTML = S.resting ? "Aufstehen <small>X</small>" : "Hinsetzen <small>X</small>";
  if (input && input.stance) {
    $("btnLow").textContent = ["Ducken", "Hinlegen", "Aufstehen"][input.stance.want];
    $("btnLow").style.display = S.swimming || S.resting || climbing.climb ? "none" : "";
  }
  var hh = Math.floor(S.hour), mm = Math.floor((S.hour - hh) * 60);
  $("clockTxt").textContent = "Tag " + S.day + " · " +
    IA.TimeSystem.seasonForDay(S.day) + " · " +
    (hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm +
    " · " + weatherNow.label;
  $("clock").classList.toggle("night", isNight());
  $("btnEat").disabled = S.inv.coconut + S.inv.berry + IA.FruitTrees.NAMES.reduce(function (sum, kind) { return sum + (S.inv[kind] || 0); }, 0) +
    S.inv.fish + S.inv.crab + (S.inv.meat || 0) + (S.inv.frog || 0) + (S.inv.bread || 0) +
    IA.CookRules.TYPES.reduce(function (sum, type) { return sum + (S.inv[type] || 0); }, 0) +
    (S.inv.smokedFish || 0) + (S.inv.smokedMeat || 0) + (S.inv.smokedCrab || 0) +
    (S.inv.saltedFish || 0) + (S.inv.saltedMeat || 0) === 0;
  var breathRow = $("breathRow");
  if (breathRow) {
    breathRow.style.display = S.swimming || S.diving ? "flex" : "none";
    $("breathFill").style.width = clamp(S.breath, 0, 100) + "%";
    $("breathNum").textContent = Math.round(S.breath);
    breathRow.classList.toggle("low", S.breath < 35);
  }
  ["btnDive", "btnRise"].forEach(function (id) {
    var el = $(id);
    if (el) el.style.display = S.swimming ? "flex" : "none";
  });
  refreshToolBelt();
  refreshToolVisibility();
  if (S.inventoryOpen) refreshInventoryPanel(false);
  if (S.logbookOpen) renderLogbook(false);
  minimap.drawMinimap();
  if (S.buildOpen) buildMenu.refreshBuildPanel();
  minimap.updateWaypointHud();
}
function bumpChip(type) {
  /* Feedback pulse on the inventory slot when the grid is open;
     the toast already announces gains while it is closed. */
  var c = invSlotEls[type];
  if (!c || !S.inventoryOpen) return;
  c.classList.remove("bump");
  void c.offsetWidth;
  c.classList.add("bump");
}

/* ================= Rare finds, rock mining, new tools =================
   Rare bonus materials drop from smashed boulders and mined rock
   faces (about 8% per hammer hit). Rock faces never deform: crack
   marks deepen per spot, a worked-out spot yields little until it
   regenerates over game days. Bow, spear, sickle, trowel and
   machete join the belt (7/8/9, then Q cycles to trowel/machete);
   tall grass slows walking until cut, branches prune off living
   trees without felling them. */
var mineSpots = [];
var crackMeshes = new Map();
var mineCooldownUntil = 0;
function crackGeometry(spot) {
  var hits = Math.max(1, Math.min(10, spot.hits || 1));
  var rnd = IA.SeededRandom.source(Math.floor((spot.seed || 0.5) * 1e6) + 7);
  var pos = [];
  var branches = 2 + hits;
  for (var b = 0; b < branches; b++) {
    var ang = (b / branches) * Math.PI * 2 + rnd() * 0.7;
    var len = 0.25 + hits * 0.09 + rnd() * 0.2;
    var x = 0, y = 0, steps = 3 + Math.floor(rnd() * 3);
    for (var i = 0; i < steps; i++) {
      var nx = x + Math.cos(ang) * len / steps;
      var ny = y + Math.sin(ang) * len / steps;
      pos.push(x, y, 0, nx, ny, 0);
      if (hits >= 4 && rnd() < 0.55) {
        var bang = ang + (rnd() < 0.5 ? 0.8 : -0.8);
        pos.push(nx, ny, 0, nx + Math.cos(bang) * len * 0.35,
          ny + Math.sin(bang) * len * 0.35, 0);
      }
      x = nx; y = ny;
      ang += (rnd() - 0.5) * 0.55;
    }
  }
  var geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return geo;
}
function refreshCrack(spot) {
  var old = crackMeshes.get(spot);
  if (old) {
    scene.remove(old);
    old.geometry.dispose();
    old.material.dispose();
  }
  var mesh = new THREE.LineSegments(crackGeometry(spot),
    new THREE.LineBasicMaterial({ color: 0x1e1a16, transparent: true, opacity: 0.88 }));
  mesh.position.set(spot.x + (spot.nx || 0) * 0.07, spot.y,
    spot.z + (spot.nz || 0) * 0.07);
  mesh.rotation.y = Math.atan2(spot.nx || 0, spot.nz || 1);
  scene.add(mesh);
  crackMeshes.set(spot, mesh);
}
function refreshAllCracks() {
  crackMeshes.forEach(function (mesh) {
    scene.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
  });
  crackMeshes.clear();
  mineSpots.forEach(refreshCrack);
}
/**
 * Exposed steep rock face in front of the player, or null.
 * Buildings, caves, ruins, wrecks, decks and vine rocks are
 * excluded, as are gentle slopes; swimming/climbing never mine.
 */
function rockFaceHere() {
  if (S.swimming || S.diving || climbing.climb || S.resting || !S.grounded) return null;
  if (!S.tools.hammer || S.tools.equipped !== "hammer") return null;
  if (places.floorAt(S.px, S.pz, S.py + 0.2) !== null ||
      raisedFloorAt(S.px, S.pz, S.py + 0.2) !== null) return null;
  if (places.caveAt(S.px, S.pz, S.py) || parts.near(S.px, S.pz, 2.2)) return null;
  if (rockNear(S.px, S.pz, 2.0)) return null;
  if (waterDepthAt(S.px, S.pz) > 0.25) return null;
  var heading = controlHeading(), fx = Math.sin(heading), fz = Math.cos(heading);
  var h0 = groundH(S.px, S.pz);
  var hNear = groundH(S.px + fx * 1.6, S.pz + fz * 1.6);
  var hFar = groundH(S.px + fx * 4.2, S.pz + fz * 4.2);
  var grad = terrain.slopeVectorAt(S.px + fx * 2.2, S.pz + fz * 2.2);
  var gl = Math.hypot(grad.x, grad.z) || 1;
  var sample = {
    slopeAhead: (hFar - hNear) / 2.6,
    rise: hFar - h0,
    facing: (grad.x * fx + grad.z * fz) / gl,
    blocked: false, swimming: false, climbing: false, hammer: true
  };
  if (!IA.MiningRules.isRockFace(sample)) return null;
  return {
    x: S.px + fx * 1.7, y: S.py + 1.25, z: S.pz + fz * 1.7,
    nx: -fx, nz: -fz
  };
}
function mineRock(face) {
  if (!face) return;
  if (performance.now() < mineCooldownUntil) return;
  if (S.stamina < 4) {
    toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
    sfx.denied();
    return;
  }
  mineCooldownUntil = performance.now() + 900;
  beginAction("smash", { x: face.x, z: face.z, r: 0.4, stay: true }, function () {
    var now = absHours();
    var spot = IA.MiningRules.spotNear(mineSpots, face.x, face.y, face.z);
    var result = IA.MiningRules.yieldFor(spot, now, Math.random(), Math.random());
    spot = IA.MiningRules.recordHit(mineSpots, face, now);
    refreshCrack(spot);
    tire(2.2);
    sfx.smash();
    chipBurst(face.x, face.y, face.z, 0x8d8a80, 16, 3.2, 2.6);
    chipBurst(face.x, face.y, face.z, 0xcbbfa8, 8, 1.6, 1.2);
    if (result.stone > 0) {
      S.inv.stone += result.stone;
      S.totals.stone += result.stone;
      bumpChip("stone");
    }
    var tired = IA.MiningRules.exhausted(spot, now);
    if (result.rare) {
      gainRare(result.rare);
      if (result.stone > 0) {
        setTimeout(function () {
          toast("Dazu +" + result.stone + " Stein aus der Felswand.");
        }, 2600);
      }
    } else if (result.exhausted || tired) {
      toast((result.stone > 0 ? "+" + result.stone + " Stein — " : "") +
        "diese Stelle ist ausgelaugt. Die Risse zeigen es: Hier gibt es " +
        "kaum noch etwas, bis sich der Fels in ein paar Tagen erholt. " +
        "Suche dir eine andere Felswand.");
    } else {
      toast("+" + result.stone + " Stein — Felsen abgebaut. " +
        "Die Risse an der Wand werden tiefer.");
    }
    refreshHUD();
    saving.saveGame("action");
  });
}

/* Tall grass itself lives in tall-grass.js (fields that can be
   mown, cut state and regrowth); sickle and machete are registered
   in TallGrass.TOOLS and yield grass tufts when cutting. */
/* ---------- Pruning branches ---------- */
var pruneCuts = {};
function pruneLeft(tree) {
  return IA.GrowthRules.pruneLeft(pruneCuts[felling.felledKey(tree)], absHours());
}
function refreshPruneVisual(tree) {
  if (!tree || tree.streamed || !tree.entries) return;
  var active = IA.GrowthRules.PRUNE_MAX - pruneLeft(tree);
  var factor = 1 - 0.08 * active;
  tree.entries.forEach(function (e) {
    if (!/canopy|frond|pine/i.test(e.part)) return;
    if (!e._pruneOrig) e._pruneOrig = [e.sx, e.sy, e.sz];
    e.sx = e._pruneOrig[0] * factor;
    e.sy = e._pruneOrig[1] * (1 - 0.04 * active);
    e.sz = e._pruneOrig[2] * factor;
    if (e.mesh && !tree.felled) writeEntry(e, 1);
  });
}
function pruneBranches(tree) {
  if (!tree || tree.felled) return;
  if (pruneLeft(tree) < 1) {
    toast(tree.label + " ist schon ausgelichtet — die Äste wachsen in ein paar Tagen nach.");
    sfx.denied();
    return;
  }
  if (S.stamina < 3) {
    toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
    sfx.denied();
    return;
  }
  beginAction("swing", { x: tree.x, z: tree.z, r: felling.trunkRadiusOf(tree) }, function () {
    if (tree.felled || pruneLeft(tree) < 1) return;
    var key = felling.felledKey(tree);
    (pruneCuts[key] = pruneCuts[key] || []).push(absHours());
    refreshPruneVisual(tree);
    tire(2);
    S.inv.branch = (S.inv.branch || 0) + 2;
    bumpChip("branch");
    noiseBurst(0.18, 2400, 0.16);
    chipBurst(tree.x, groundH(tree.x, tree.z) + 2.2, tree.z, 0x6fae4e, 14, 2.0, 1.4);
    var left = pruneLeft(tree);
    toast("+2 Äste von " + tree.label + " abgeschnitten, ohne ihn zu fällen" +
      (left > 0 ? " — noch " + left + (left === 1 ? " Mal" : " Mal") + " möglich."
        : " — jetzt ist er ausgelichtet, die Äste wachsen nach."));
    refreshHUD();
    saving.saveGame("action");
  });
}

var hunting = IA.HuntingActions.create(THREE, {
  clamp, lerp, smooth, waterLevelAt, groundH, scene, camera, mat, tire, forestStreamer, treeRegistry, boulders, refreshToolVisibility, seaLife,
  ITEMS, get inputMode() { return inputMode; }, controlHeading, S, hunt, wildlife, noiseBurst, sfx, discoverItem, recordDiscovery, equipTool, toast,
  refreshHUD, bumpChip, get MOVES() { return MOVES; }, get playerAction() { return playerAction; },
  set playerAction(value) { playerAction = value; }, beginAction, get openCabinet() { return openCabinet; }, absHours, chipBurst,
  get footing() { return footing; }, get menus() { return menus; }, get saving() { return saving; }, get input() { return input; },
  get climbing() { return climbing; }, get session() { return session; }
});

/* ---------- Sickle, trowel ---------- */
function cutReedWith(clump, tool) {
  if (tool === "sickle") {
    if (!clump || reedBeds.isCut(clump.id)) return;
    if (S.stamina < 2) {
      toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
      sfx.denied();
      return;
    }
    beginAction("swing", { x: clump.x, z: clump.z, r: 0.2 }, function () {
      var got = reedBeds.cut(clump.id, absHours());
      if (!got) return;
      showReeds([clump]);
      tire(1);
      S.inv.reed = (S.inv.reed || 0) + got + 1;
      S.inv.grassTuft = (S.inv.grassTuft || 0) + 1;
      bumpChip("reed");
      bumpChip("grassTuft");
      noiseBurst(0.18, 3200, 0.14);
      chipBurst(clump.x, groundH(clump.x, clump.z) + 0.7, clump.z, 0xa8b060, 10, 1.4, 1.4);
      toast("+" + (got + 1) + " Schilf und +1 Grasbüschel — die Sichel schneidet schneller und gibt mehr.");
      refreshHUD();
      saving.saveGame("action");
    });
    return;
  }
  cutReed(clump);
}
function trowelDig() {
  if (!S.tools.trowel || S.tools.equipped !== "trowel") return;
  if (S.swimming || climbing.climb) {
    toast("Hier kannst du nicht graben.");
    sfx.denied();
    return;
  }
  if (S.stamina < 2) {
    toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
    sfx.denied();
    return;
  }
  var spot = pits.digSpot("trowel");
  beginAction("trowel", { x: spot.x, z: spot.z, r: 0 }, function () {
    tire(1.2);
    chipBurst(spot.x, groundH(spot.x, spot.z) + 0.3, spot.z, 0x5d4226, 12, 2.0, 1.8);
    var clay = pits.findClay(spot.x, spot.z, false);
    if (clay > 0) {
      toast("Lehm gefunden! +" + clay + " Lehm — mit der Handschaufel ganz ohne großes Loch.");
    } else if (Math.random() < 0.3) {
      S.inv.grassTuft = (S.inv.grassTuft || 0) + 1;
      bumpChip("grassTuft");
      toast("+1 Grasbüschel ausgegraben.");
    } else {
      toast("Nur Erde. Für ein richtiges Loch oder einen Brunnen brauchst du die große Schaufel (Taste 2).");
    }
    refreshHUD();
    saving.saveGame("action");
  });
}

/* ================= Actions ================= */
function isNight() { return IA.TimeSystem.isNight(S); }

/** Height above the feet at which something is picked. */
function nodeHeight(node) {
  var ground = groundH(node.x, node.z) - S.py;
  return ground + (isTreeFruit(node.type) ? 1.75 : node.type === "berry" ? 0.75 : 0.08);
}
function collect(node) {
  /* Apples are never picked wholesale from the ground: shaking the
     trunk drops a few, climbing harvests the rest. */
  if (node.type === "apple") { apples.shakeAppleTree(node.tree); return; }
  beginAction("pick", { x: node.x, z: node.z, r: isTreeFruit(node.type) ? 0.3 : 0, height: nodeHeight(node) }, function () {
    if (!node.available) return;
    var item = ITEMS[node.type];
    node.available = false;
    node.timer = item.respawn;
    setNodeScale(node, 0.0001, node.type === "berry" || isTreeFruit(node.type));
    gainItem(node.type, item.give);
  });
}
/** A stone pile under the hammer: smashed apart, a little more stone. */
function smashStonePile(node) {
  if (!node || node.type !== "stone" || !node.available) return;
  if (S.stamina < 3) {
    toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
    sfx.denied();
    return;
  }
  beginAction("smash", { x: node.x, z: node.z, r: 0.35 }, function () {
    if (!node.available) return;
    node.available = false;
    node.timer = ITEMS.stone.respawn;
    setNodeScale(node, 0.0001, false);
    tire(2);
    sfx.smash();
    chipBurst(playerAction.hitX, S.py + 0.6, playerAction.hitZ, 0x8d8a80, 12, 2.6, 2.2);
    gainItem("stone", ITEMS.stone.give + (Math.random() < 0.5 ? 1 : 0));
  });
}
/** Gathered: into the inventory, with sound and message. */
function gainItem(type, give) {
  var item = ITEMS[type];
  S.inv[type] += give;
  if (type === "coconut" || type === "berry" || isTreeFruit(type)) S.totals.food += give;
  if (type === "wood") S.totals.wood += give;
  if (type === "stone") S.totals.stone += give;
  sfx.pickup();
  bumpChip(type);
  toast("+" + give + " " + (give > 1 ? item.plural : item.label));
  if (S.totals.food >= 3 && !S.announced.food) {
    S.announced.food = true;
    setTimeout(function () { toast("Gut! Jetzt Holz und Stein für das Lagerfeuer — Bäume mit der Axt (1), Felsen in den Steinfeldern mit dem Hammer (3)."); }, 1300);
  }
  refreshHUD();
  saving.saveGame("action");
}

/* Ripe (brown) coconuts in the crowns, for those who climb up there. */
var palmNuts = new IA.PalmNuts();
function ripeNutsOf(palm) { return palm.entries.filter(function (e) { return e.part === "coconut" && e.color === RIPE_NUT; }); }
function nutsLeft(palm) { return palm.type === "palm" ? palmNuts.left(palm.id, ripeNutsOf(palm).length, absHours()) : 0; }
/** Shows only the nuts that have not been picked. */
function showNuts(palm) {
  var missing = palmNuts.missing(palm.id, absHours());
  ripeNutsOf(palm).forEach(function (e, i) {
    var gone = i < missing;
    if (!!e.gone === gone) return;
    e.gone = gone;
    if (e.mesh && !palm.felled) writeEntry(e, 1);
  });
}
function pickNut(palm) {
  if (!palmNuts.take(palm.id, ripeNutsOf(palm).length, absHours())) return false;
  showNuts(palm);
  gainItem("coconut", ITEMS.coconut.give);
  return true;
}

/* Apples on wild and planted apple trees (rules in apple-trees.js).
   A target is either a registered wild tree or the pseudo-tree of a
   planted one; both carry 10 to 20 visible apples at their original
   size. Shaking drops a diminishing few as pickable fallen apples and
   never the reserve; climbing into the crown and pressing E picks
   every apple that is still hanging. */
var apples = IA.AppleHarvest.create(THREE, {
  config, waterDepthAt, groundH, scene, tire, treeGeo, get PARTS() { return PARTS; }, writeEntry, appleTrees, S, noiseBurst, sfx, recordDiscovery,
  toast, refreshHUD, gainItem, beginAction, absHours, chipBurst, get pits() { return pits; }, get saving() { return saving; },
  get shakingTrees() { return shakingTrees; }
});

function eat(type) {
  if (S.mode !== "playing" || S.sleeping) return;
  if (type && !IA.ForageRules.isEdible(type) && !isTreeFruit(type) && !IA.CookRules.isCooked(type) &&
      ["coconut", "berry", "fish", "crab", "meat", "roast", "bread",
       "smokedFish", "smokedMeat", "smokedCrab",
       "saltedFish", "saltedMeat", "frog"].indexOf(type) < 0) {
    toast("Den Fliegenpilz isst du lieber nicht — er ist giftig!");
    sfx.denied();
    return;
  }
  if (!type) type = S.inv.smokedMeat > 0 ? "smokedMeat" : S.inv.saltedMeat > 0 ? "saltedMeat" : IA.CookRules.best(S.inv) ? IA.CookRules.best(S.inv) : S.inv.smokedFish > 0 ? "smokedFish"
    : S.inv.saltedFish > 0 ? "saltedFish" : S.inv.smokedCrab > 0 ? "smokedCrab"
    : S.inv.meat > 0 ? "meat" : S.inv.fish > 0 ? "fish" : S.inv.coconut > 0 ? "coconut"
    : S.inv.crab > 0 ? "crab" : S.inv.porcini > 0 ? "porcini"
    : S.inv.parasol > 0 ? "parasol" : S.inv.chanterelle > 0 ? "chanterelle"
    : S.inv.russula > 0 ? "russula" : IA.FruitTrees.NAMES.filter(function (kind) { return S.inv[kind] > 0; })[0] || (S.inv.berry > 0 ? "berry" : S.inv.bread > 0 ? "bread" : S.inv.frog > 0 ? "frog" : null);
  if (!type || S.inv[type] <= 0) { toast("Du hast nichts zu essen. Sammle Kokosnüsse, Obst, Nüsse oder Beeren — oder fange einen Fisch!"); sfx.denied(); return; }
  if (S.hunger > 96) { toast("Du bist pappsatt."); return; }
  S.inv[type]--;
  S.totals.eaten++;
  var fruit = IA.Catalogs.treeFruit[type];
  /* Smoked and salted food is far more filling than the same piece raw. */
  var gain = fruit ? fruit.hunger : IA.CookRules.hunger(type) || IA.SmokeRules.hunger(type) || IA.SaltRules.hunger(type) || (type === "bread" ? 45 : type === "coconut" ? 30
    : type === "porcini" ? 22
    : type === "parasol" ? 20 : type === "chanterelle" ? 18
    : type === "russula" ? 14 : 16);
  S.hunger = clamp(S.hunger + gain, 0, 100);
  S.thirst = clamp(S.thirst + (fruit ? fruit.thirst : IA.SaltRules.isSalted(type) ? -6 : type === "bread" || IA.CookRules.isCooked(type) ? 0 : type === "coconut" ? 14 : 5), 0, 100);
  S.health = clamp(S.health + (fruit ? fruit.health : IA.CookRules.health(type) ? IA.CookRules.health(type) : IA.SmokeRules.isSmoked(type) || IA.SaltRules.isSalted(type) ? 12
    : type === "fish" || type === "bread" ? 8 : type === "coconut" ? 7
    : type === "crab" ? 6 : 4), 0, 100);
  sfx.eat();
  beginAction("eat");
  toast(fruit ? fruit.eaten
    : type === "bread" ? "Brot gegessen. Frisch gebacken und richtig sättigend!"
    : type === "smokedMeat" ? "Geräuchertes Fleisch gegessen. Deutlich sättigender als roh!"
    : type === "smokedFish" ? "Geräucherter Fisch gegessen. Deutlich sättigender als roh!"
    : type === "smokedCrab" ? "Geräucherter Krebs gegessen. Deutlich sättigender als roh!"
    : type === "saltedMeat" ? "Gesalzenes Fleisch gegessen. Kräftig und sättigend — das macht durstig!"
    : type === "saltedFish" ? "Gesalzener Fisch gegessen. Sättigend und haltbar — das macht durstig!"
    : IA.CookRules.isCooked(type) ? IA.CookRules.DISHES[type].eaten
    : type === "meat" ? "Rohes Fleisch gegessen. Kräftig und gut — gebraten wäre es besser!"
    : type === "fish" ? "Fisch gegessen. Frisch aus dem Meer!"
    : type === "crab" ? "Krebs gegessen. Knackig und gut."
    : type === "frog" ? "Froschschenkel gegessen. Zart, aber nicht viel dran."
    : type === "coconut" ? "Kokosnuss gegessen. Schmeckt nach Urlaub."
    : IA.ForageRules.isMushroom(type)
      ? ITEMS[type].label + " gegessen. Waldfrisch und gut."
      : "Beeren gegessen. Süß!");
  refreshHUD();
  saving.saveGame();
}

/* ================= Sea finds, fishing and diving search =================
   Beach and seabed finds are picked up with the normal action (E).
   Fishing: cast from a shore, rock or wreck edge facing water; the
   bite chance per waiting window comes from SeaLifeRules and depends
   on the fish actually visible near the bobber - a visible school
   makes a bite much more likely, empty water keeps a small chance.
   Diving search: a visible find in reach is very likely collected,
   searching bare seabed only rarely turns something up. */
function collectSea(type, quiet) {
  S.inv[type] = (S.inv[type] || 0) + 1;
  S.totals.sea = (S.totals.sea || 0) + 1;
  if (type === "fish" || type === "crab") S.totals.food += 1;
  sfx.pickup();
  bumpChip(type);
  if (!quiet) {
    toast(type === "fish" ? "+1 Fisch — frisch gefangen!"
      : type === "crab" ? "+1 Krebs aufgenommen. Vorsicht, die Scheren!"
      : type === "starfish" ? "+1 Seestern aufgenommen."
      : "+1 Muschel aufgenommen.");
  }
  refreshHUD();
  saving.saveGame("action");
}
function pickupSea(pickup) {
  function take() {
    var type = seaLife.collect(pickup, absHours(), performance.now() / 1000);
    if (type) collectSea(type);
  }
  /* Swimming hands need no bending down, and fast animals do not wait. */
  if (S.swimming) { take(); return; }
  beginAction("pick", { x: pickup.x, z: pickup.z, r: 0, height: pickup.y - S.py }, take);
}
/* ================= Frogs ================= */
/** Catch a frog within reach of the net, or a hint what one needs for it. */
function frogAction(act, forward) {
  if (S.swimming || S.diving || climbing.climb) return null;
  var frog = pondLife.pond.nearest(S.px, S.pz, IA.PondLife.REACH, forward);
  if (!frog) return null;
  if (S.tools.net && S.tools.equipped === "net") {
    return { kind: "catchFrog", frog: frog, label: "Frosch fangen", prompt: "<b>E</b> — Frosch mit dem Kescher fangen", x: frog.x, z: frog.z, markerScale: 0.45 };
  }
  if (act && act.kind !== "fill" && act.kind !== "drink") return null;
  if (act) { act.prompt += S.tools.net ? " · <b>Q</b> — Kescher wählen und Frosch fangen" : " · Frosch: zum Fangen brauchst du einen Kescher (Taste <b>B</b>)"; return act; }
  return { kind: S.tools.net ? "equipNet" : "craftKnife", label: S.tools.net ? "Kescher nehmen" : "Kescher herstellen",
    prompt: S.tools.net ? "<b>E</b> — Kescher nehmen und Frosch fangen" : "Frosch: zum Fangen brauchst du einen Kescher (Taste <b>B</b>)", x: frog.x, z: frog.z, markerScale: 0.45 };
}
function catchFrog(frog) {
  if (S.stamina < 2) { toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X)."); sfx.denied(); return; }
  /* The net comes down where the frog sat when the stroke began. */
  var x = frog.x, z = frog.z;
  beginAction("net", { x: x, z: z, r: 0 }, function () {
    var got = pondLife.pond.net(x, z), wet = waterDepthAt(x, z) > 0.05;
    tire(2);
    noiseBurst(0.12, wet ? 1300 : 2400, 0.2);
    if (wet) chipBurst(x, waterLevelAt(x, z) + 0.05, z, 0xd8ecf2, 12, 1.1, 1.6);
    pondLife.pond.startle(x, z, 3.5);
    if (!got) {
      toast("Daneben — der Frosch war schneller. Schleich dich geduckt an (C).");
      refreshHUD();
      return;
    }
    S.inv.frog = (S.inv.frog || 0) + 1;
    S.totals.food += 1;
    sfx.pickup();
    sfx.croak(0.8, got.home.tone);
    bumpChip("frog");
    toast("+1 Frosch gefangen!");
    recordDiscovery("milestone", "frog", "Ersten Frosch gefangen");
    refreshHUD();
    saving.saveGame("action");
  });
}
/* ================= Finds and torch ================= */
function showFind(relic) {
  $("findKicker").textContent = relic.loot ? "Gefunden" : "Fundstück " + places.log.count() + "/" + places.log.total();
  $("findName").textContent = relic.title;
  $("findText").textContent = relic.text;
  closeOtherDialogs("find");
  $("findOverlay").classList.add("open");
  dialogsChanged();
  Object.keys(input.keys).forEach(function (k) { input.keys[k] = false; });
}
function closeFind() { $("findOverlay").classList.remove("open"); dialogsChanged(); }
function findOpen() { return $("findOverlay").classList.contains("open"); }
function takeFind(find) {
  var relic = find.relic;
  if (places.log.has(relic.id)) return;
  if (find.gate) {
    var discs = places.log.discs(), all = IA.RelicLog.DISCS;
    if (discs < all) { sfx.denied(); toast("Drei runde Vertiefungen, so groß wie Teller. Du hast " + discs + " von " + all + " Sonnenscheiben."); return; }
    places.log.add(relic.id);
    sfx.fanfare(); noiseBurst(3.2, 180, 0.35);
    toast("Die Scheiben rasten ein. Das Tor versinkt knirschend im Boden!");
    saving.saveGame("action");
    return;
  }
  function done() {
    places.take(find);
    recordDiscovery("find", relic.id, relic.title);
    if (relic.loot) {
      var got = Object.keys(relic.loot).map(function (type) {
        S.inv[type] = (S.inv[type] || 0) + relic.loot[type];
        bumpChip(type);
        return relic.loot[type] + " " + ITEMS[type].label;
      });
      sfx.pickup();
      toast(relic.title + ": " + got.join(", ") + " gefunden.");
    } else {
      sfx.fanfare();
      showFind(relic);
    }
    refreshHUD();
    saving.saveGame("action");
  }
  /* Swimming hands need no bending down. */
  if (relic.stays || S.swimming) done();
  else beginAction("pick", { x: find.x, z: find.z, r: 0, height: find.y - S.py + 0.05 }, done);
}
function refreshFinds() {
  var log = places.log, list = $("findsList");
  $("findsTitle").textContent = "Fundstücke " + log.count() + "/" + log.total();
  list.innerHTML = log.count() ? "" : "Noch nichts gefunden. Alte Dinge liegen in Höhlen, Ruinen und verlassenen Orten.";
  IA.RelicLog.FINDS.forEach(function (relic) {
    if (!log.has(relic.id)) return;
    var b = document.createElement("button");
    b.type = "button"; b.className = "findItem"; b.textContent = relic.title;
    b.addEventListener("click", function () { showFind(relic); });
    list.appendChild(b);
  });
}
$("btnFindClose").addEventListener("click", closeFind);

/* A crafted torch in the left hand burns for five minutes. */
var TORCH_SECONDS = 300, torchModel = (function () {
  var g = new THREE.Group();
  var stick = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.013, 0.52, 7), mat(0x5a3d26, 1, true));
  var head = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.024, 0.13, 9), mat(0x1e1712, 1, true));
  stick.position.y = 0.12; head.position.y = 0.40;
  var cv = document.createElement("canvas"); cv.width = 64; cv.height = 128;
  var c = cv.getContext("2d");
  for (var i = 0; i < 40; i++) {
    var f = i / 40, grad = c.createRadialGradient(32, 96 - f * 78, 0, 32, 96 - f * 78, 26 * (1 - f) + 3);
    grad.addColorStop(0, "rgba(255," + Math.round(235 - f * 130) + "," + Math.round(150 - f * 130) + ",.22)"); grad.addColorStop(1, "rgba(255,90,10,0)");
    c.fillStyle = grad; c.fillRect(0, 0, 64, 128);
  }
  var flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  flame.position.y = 0.56; flame.scale.set(0.24, 0.44, 1);
  g.add(stick, head, flame);
  g.position.set(-0.022, -0.108, 0);   // in the fist
  g.visible = false;
  g.userData.flame = flame;
  pParts.handL.add(g);
  return g;
})();
function setTorch(on) {
  S.torch = on ? TORCH_SECONDS : 0;
  torchModel.visible = pParts.leftFistMesh.visible = !!on;
  pParts.leftOpenMesh.visible = !on;
}
function toggleTorch() {
  if (S.mode !== "playing" || S.sleeping) return;
  if (S.torch > 0) { setTorch(false); return; }
  if (S.swimming) { toast("Im Wasser brennt keine Fackel."); return; }
  if (!((S.inv.torch || 0) > 0)) {
    sfx.denied();
    toast("Du hast keine Fackel dabei. Stelle Fackeln aus 1 Birkenkleber und 1 Holz her (Taste B, Versorgung) — das ergibt 2 Stück.");
    return;
  }
  S.inv.torch -= 1;
  setTorch(true);
  noiseBurst(0.35, 1400, 0.10);
  refreshHUD();
}
$("btnTorch").addEventListener("click", function () { initAudio(); toggleTorch(); });
var torchAt = new THREE.Vector3(), darkHint = false;
var TORCH_LEAN = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.10, 0, -0.14)), torchHand = new THREE.Quaternion(), torchBody = new THREE.Quaternion();
/** Whatever the arm does, the torch points up, leaning a little away from the face. */
function holdTorchUpright() {
  torchModel.parent.updateWorldMatrix(true, false);
  torchModel.parent.getWorldQuaternion(torchHand).invert();
  torchModel.quaternion.copy(torchHand).multiply(torchBody.setFromAxisAngle(_up, S.face)).multiply(TORCH_LEAN);
}
function updateTorch(dt, tNow) {
  var out = IA.Atmosphere.torch;
  if (S.torch > 0) {
    S.torch -= dt;
    if (S.swimming || S.torch <= 0) {
      setTorch(false);
      toast(S.swimming ? "Deine Fackel ist im Wasser erloschen." : "Deine Fackel ist abgebrannt.");
    }
  }
  if (S.torch > 0) {
    var flicker = reducedMotion ? 1 : 0.90 + 0.07 * Math.sin(tNow * 11.3) + 0.05 * Math.sin(tNow * 23.7 + 1);
    holdTorchUpright();
    torchModel.userData.flame.getWorldPosition(torchAt);
    torchModel.userData.flame.scale.set(0.24 * flicker, 0.44 * (2 - flicker), 1);
    out[0] = torchAt.x; out[1] = torchAt.y + 0.1; out[2] = torchAt.z; out[3] = 3.4 * flicker * Math.min(1, S.torch / 20 + 0.35);
  } else out[3] = 0;
  var dark = places.daylight() < 0.16;
  if (dark && !darkHint && !(S.torch > 0)) toast((S.inv.torch || 0) > 0
    ? "Hier ist es stockdunkel. Mit T zündest du eine deiner Fackeln an (" + S.inv.torch + " dabei)."
    : "Hier ist es stockdunkel und du hast keine Fackel dabei. Fackeln machst du aus 1 Birkenkleber und 1 Holz (Taste B, Versorgung).");
  darkHint = dark;
}

function pickupForage(pickup) {
  beginAction("pick", { x: pickup.x, z: pickup.z, r: 0, height: groundH(pickup.x, pickup.z) - S.py + 0.05 }, function () {
    var type = forage.collect(pickup, absHours());
    if (!type) return;
    S.inv[type] = (S.inv[type] || 0) + 1;
    S.totals.forage = (S.totals.forage || 0) + 1;
    if (IA.ForageRules.isEdible(type)) S.totals.food += 1;
    sfx.pickup();
    bumpChip(type);
    toast(type === "flyAgaric"
      ? "+1 Fliegenpilz gepflückt — giftig, nicht essen!"
      : "+1 " + ITEMS[type].label + " gepflückt.");
    refreshHUD();
    saving.saveGame("action");
  });
}
var angling = IA.Fishing.create(THREE, {
  clamp, lerp, riverInfo, waterLevelAt, waterDepthAt, coastDist, inLake, scene, tire, pParts, seaLife, riverCourses, controlHeading, S, tone,
  noiseBurst, sfx, toast, refreshHUD, collectSea, pickupSea, beginAction, chipBurst
});

var BUILD_DIST = { fire: 4.6, mat: 3.4, bed: 4.4, cabinet: 4.2, chest: 2.8, well: 5.4, furnace: 5.0, kiln: 5.6, forge: 5.8, smokehouse: 5.4, saltPan: 5.2 };
var BUILD_RADIUS = { fire: 1.6, mat: 1.7, bed: 2.0, cabinet: 1.6, chest: 1.0, hut: 5.6, house: 7.2, well: 2.1, furnace: 1.9, kiln: 2.2, forge: 2.4, smokehouse: 2.1, saltPan: 2.0 };
function buildSpot(key) {
  var inside = IA.Catalogs.buildings[key] && ["mat", "bed", "chest", "cabinet"].indexOf(key) >= 0 && floorSpot(key);
  if (inside) return inside;
  var fx = Math.sin(S.face), fz = Math.cos(S.face);
  var dist = BUILD_DIST[key] || 4.6;
  return { x: S.px + fx * dist, z: S.pz + fz * dist };
}
/** Place for furniture on the floor of a base, in line with its walls; null outside. */
function floorSpot(key) {
  var deck = parts.deckAt(S.px, S.pz, S.py);
  if (!deck) return null;
  var quarter = Math.PI / 2, size = key === "mat" ? [0.7, 1.25] : key === "bed" ? [0.9, 1.5] : key === "chest" ? [0.65, 0.42] : [1.0, 0.5];
  var rot = deck.base.rot + Math.round((S.face + Math.PI - deck.base.rot) / quarter) * quarter, c = Math.cos(rot), sn = Math.sin(rot), spot = null;
  for (var d = 2.2; d >= (key === "cabinet" || key === "chest" ? 1.1 : 0); d -= 0.2) {
    spot = { x: S.px + Math.sin(S.face) * d, z: S.pz + Math.cos(S.face) * d, y: deck.y, rot: rot, free: true };
    for (var n = 0; n < 9 && spot.free; n++) {
      var lx = (n % 3 - 1) * size[0], lz = (Math.floor(n / 3) - 1) * size[1], x = spot.x + lx * c + lz * sn, z = spot.z - lx * sn + lz * c, there = parts.deckAt(x, z, deck.y);
      spot.free = !!there && there.base === deck.base && places.boxes.open(x, deck.y + 0.3, z, 0.02) && places.boxes.open(x, deck.y + 1.2, z, 0.02);
    }
    spot.free = spot.free && !pits.anyNear(mats.concat(beds, cabinets).filter(function (f) { return f.y != null && Math.abs(f.y - deck.y) < 1; }), spot, key === "chest" ? 1.35 : key === "cabinet" ? 1.5 : 1.8);
    if (spot.free) return spot;
  }
  return spot;
}
function spotValid(spot, key) {
  if (spot.y != null) return spot.free;
  if (parts.near(spot.x, spot.z, (BUILD_RADIUS[key] || 2) + 0.3)) return false;
  if (coastDist(spot.x, spot.z) > 0.995) return false;
  var radius = BUILD_RADIUS[key] || 2;
  var h = groundH(spot.x, spot.z);
  if (h < waterLevelAt(spot.x, spot.z) + 0.45) return false;
  var ri = riverInfo(spot.x, spot.z);
  if (ri && !ri.dry && ri.dist < radius + 4) return false;
  /* Footprint: level enough and on land everywhere. */
  var minH = h, maxH = h;
  for (var a = 0; a < 8; a++) {
    var sx = spot.x + Math.cos(a * Math.PI / 4) * radius * 0.85;
    var sz = spot.z + Math.sin(a * Math.PI / 4) * radius * 0.85;
    var sh = groundH(sx, sz);
    if (sh < waterLevelAt(sx, sz) + 0.4) return false;
    if (sh < minH) minH = sh;
    if (sh > maxH) maxH = sh;
  }
  if (maxH - minH > 1.5) return false;
  if (groundSlope(spot.x, spot.z) > 0.72) return false;
  if (forestStreamer.hasTreeWithin(spot.x, spot.z, radius + 1.1)) return false;
  /* Do not build into other buildings, holes, rocks or trees. */
  if (rockNear(spot.x, spot.z, radius + 0.6) || crags.near(spot.x, spot.z, radius + 0.6) || rockArches.at(spot.x, spot.z, radius) || bridgeNear(spot.x, spot.z, radius)) return false;
  var i;
  if (pits.anyNear(campfires, spot, radius + 2.2)) return false;
  for (i = 0; i < huts.length; i++) {
    if (Math.hypot(spot.x - huts[i].x, spot.z - huts[i].z) < radius + Math.max(huts[i].w, huts[i].d) * 0.62) return false;
  }
  if (pits.anyNear(mats, spot, radius + 1.8)) return false;
  if (pits.anyNear(beds, spot, radius + 2.2)) return false;
  /* A filled-in patch is just loose earth, no obstacle to build on. */
  if (pits.anyNear(holes.filter(function (h) {
    return !IA.PitRules.isPatch(h);
  }), spot, radius + 1.6)) return false;
  if (pits.anyNear(wells, spot, radius + 2.1)) return false;
  if (workshops.KINDS.some(function (kind) { return pits.anyNear(workshops.lists[kind], spot, radius + workshops.TABLE[kind].room); })) return false;
  if (pits.anyNear(cabinets, spot, radius + 1.9)) return false;
  for (i = 0; i < boulders.length; i++) {
    if (boulders[i].hitsLeft > 0 &&
        Math.hypot(spot.x - boulders[i].x, spot.z - boulders[i].z) <
          radius + boulders[i].s + 0.6) return false;
  }
  if (crafting.activeBuild &&
      Math.hypot(spot.x - crafting.activeBuild.x, spot.z - crafting.activeBuild.z) <
        radius + (BUILD_RADIUS[crafting.activeBuild.key] || 2)) return false;
  /* Lying trees do not count: building clears them away. */
  var blocked = wrecks.some(function (w) { return Math.hypot(spot.x - w.x, spot.z - w.z) < radius + 4.8; });
  collisionGrid.near(spot.x, spot.z, function (c) {
    if (!c.built && !c.soft && !c.fallen &&
        IA.CollisionGrid.distance(c, spot.x, spot.z) < radius - c.r * 0.3) blocked = true;
  });
  return !blocked;
}
function tryBuild(key) {
  if (S.mode !== "playing" || S.sleeping) return;
  var b = BUILDINGS[key];
  if (crafting.activeBuild) {
    toast("Es wird schon gebaut: " + BUILDINGS[crafting.activeBuild.key].label +
      ". Große Bauten gehen nur einzeln — warte, bis die Baustelle fertig ist, oder brich sie links ab.");
    sfx.denied();
    return;
  }
  var missingTools = [];
  if (b.hammer && !S.tools.hammer) missingTools.push("Hammer (" + costText(TOOLS.hammer.cost) + ")");
  if (b.shovel && !S.tools.shovel) missingTools.push("Schaufel (" + costText(TOOLS.shovel.cost) + ")");
  if (missingTools.length) {
    toast("Für " + b.one +
      " brauchst du noch: " + missingTools.join(" und ") +
      ". Stelle die Werkzeuge im Reiter „Werkzeuge“ her.");
    sfx.denied();
    buildMenu.refreshBuildPanel();
    return;
  }
  if (!canAfford(b.cost)) {
    toast("Dir fehlt noch Material für " + b.label + " (" + costText(b.cost) + ").");
    sfx.denied();
    return;
  }
  var spot = buildSpot(key);
  if (!spotValid(spot, key)) {
    toast(spot.y != null ? "Hier ist zu wenig Platz auf dem Boden. Ein Bett braucht zwei Felder." : "Hier geht es nicht — suche dir einen ebeneren Platz an Land, ohne Kliffwand und ohne Bäume im Weg.");
    sfx.denied();
    return;
  }
  payCost(b.cost);
  felling.clearFelledTrees(spot.x, spot.z, (BUILD_RADIUS[key] || 2) + 0.4);
  forestStreamer.addExclusion(spot.x, spot.z,
    b.clear);
  var rotToPlayer = spot.y != null ? spot.rot : Math.atan2(S.px - spot.x, S.pz - spot.z);
  crafting.startLargeBuild(key, spot, rotToPlayer);
  if (b.hammer) {
    equipTool("hammer", false);
    beginAction("build", { x: spot.x, z: spot.z, r: Math.max(0.9, (BUILD_RADIUS[key] || 2) * 0.82) });
    tire(4);
  }
  sfx.build();
  toast("Baustelle begonnen: " + b.label + " (" + b.buildTime +
    " Sekunden). Fortschritt links über dem Werkzeuggürtel — abbrechen geht dort auch.");
  stopPlacing();
  refreshHUD();
  saving.saveGame("action");
}
/* ================= Work movements =================
   beginAction walks the player to the target, turns to it and plays a
   movement of player-animation.js; onImpact runs when the tool or hand does
   its work. target: { x, z, r radius, height above the feet, stay }. */
var MOVES = IA.PlayerAnimation.ACTIONS;
var playerAction = null;
function beginAction(type, target, onImpact) {
  if (MOVES[type].upper) {
    if (playerAction && !MOVES[playerAction.type].upper) return;
    playerAction = { type: type, t: 0, left: S.tools.equipped !== "hand", done: true };
    return;
  }
  endResting();
  if (input && input.stance && input.stance.want === 2) input.stance.set(1);   // nobody works lying down
  var reach = IA.PlayerAnimation.reachFor(type, target && target.r || 0);
  playerAction = {
    type: type, t: 0, target: target, reach: reach, onImpact: onImpact, done: false, again: false,
    walk: target && !target.stay ? 2.2 : 0, turned: 0, stuck: 0, distance: reach.distance,
    height: target && target.height, hitX: target ? target.x : S.px, hitZ: target ? target.z : S.pz
  };
}
/** A movement that has to be finished first; asks for one more of the kind. */
function actionBusy() {
  if (!playerAction || MOVES[playerAction.type].upper) return false;
  if (playerAction.type === "build") { playerAction = null; return false; }
  if (playerAction.done) playerAction.again = true;
  return true;
}
/* Holding E (touch button, gamepad A) repeats the work it started -
   sawing, chopping, hammering, gathering - once the running movement
   is free again, while the same kind of target stays in reach with
   the same tool. Release, tool switch, dialog and walking stop it;
   a denied repeat (exhausted, target gone) latches off until the
   next press, so stamina and target checks stay the actions' own.
   The bow keeps its hold-draw and never repeats. See hold-action.js. */
var holdState = IA.HoldAction.create();
function holdPress(source) { IA.HoldAction.press(holdState, source); }
function holdRelease(source) { IA.HoldAction.release(holdState, source); }
/** After a fresh press: remember repeatable work, latch the rest off. */
function armHold() {
  IA.HoldAction.arm(holdState,
    playerAction && playerAction.kind, S.tools.equipped);
}
function stepHoldAction(wanting) {
  if (!holdState.latched) return;
  var blocked = S.mode !== "playing" || S.sleeping || !!climbing.climb || S.resting ||
    document.body.classList.contains("dialogOpen") || menus.choiceMenuOpen() ||
    !!openCabinet || findOpen() || wanting ||
    hunting.bowDrawing();
  if (blocked || S.tools.equipped !== holdState.tool) {
    IA.HoldAction.stop(holdState);
    return;
  }
  if (playerAction) {
    var move = MOVES[playerAction.type];
    /* The movement's own pace is the cooldown: chain at its free
       point, exactly like tapping E again would. */
    if (move.upper || playerAction.type === "build" ||
        !playerAction.done || playerAction.t < move.free) return;
    playerAction = null;
    prompt.nearestInteract();
  }
  if (!IA.HoldAction.canRepeat(holdState, {
    kind: S.nearAction && S.nearAction.kind, tool: S.tools.equipped,
    busy: false, blocked: false
  })) { IA.HoldAction.stop(holdState); return; }
  var kind = holdState.kind;
  interact();
  /* Denied (stamina, target spent) or turned into something else:
     stop instead of retrying every frame. */
  if (!playerAction || playerAction.kind !== kind) IA.HoldAction.stop(holdState);
}
/** Advances the movement; wanting: the player wants to walk. */
function stepAction(dt, wanting) {
  var a = playerAction;
  if (!a) return;
  var move = MOVES[a.type];
  if (S.swimming || (!S.grounded && !move.upper) || (wanting && !move.upper && a.t >= move.free) ||
      (wanting && a.walk > 0 && a.t === 0)) { playerAction = null; return; }
  if (a.target) {
    var dx = a.target.x - S.px, dz = a.target.z - S.pz, d = Math.hypot(dx, dz) || 1, need = a.reach.distance;
    var walking = a.walk > 0 && Math.abs(d - need) > (a.reach.slack || 0.10);
    var face = Math.atan2(dx, dz) - (walking && d > need ? 0 : a.reach.turn), diff = IA.MathUtils.turn(S.face, face);
    if (d > 0.05) S.face += diff * Math.min(1, dt * 9);
    if (walking) {
      /* Step up to it (or back), but not longer than it can take. */
      var step = Math.min(Math.abs(d - need), 2.6 * dt) * (d > need ? 1 : -1);
      var at = movePlayer(S.px + dx / d * step, S.pz + dz / d * step, dt), gone = Math.hypot(at.x - S.px, at.z - S.pz);
      a.stuck = gone < Math.abs(step) * 0.35 ? a.stuck + dt : 0;
      if (Math.abs(terrain.slopeAt(at.x, at.z)) < 1.6) { S.px = at.x; S.pz = at.z; } else a.stuck = 1;
      S.speedNow = 2.0;
      a.walk -= dt;
      if (a.stuck > 0.15) a.walk = 0;
      return;
    }
    a.walk = 0;
    a.turned += dt;
    if (Math.abs(diff) > 0.35 && a.turned < 0.5) return;
    a.distance = d - (a.target.r || 0);
    /* Point the tool or hand meets the target. */
    var near = (a.target.r || 0) * 0.95, side = a.type === "chop" ? a.reach.turn : 0;
    a.hitX = a.target.x - Math.sin(face + side + side * 0.9) * near; a.hitZ = a.target.z - Math.cos(face + side + side * 0.9) * near;
  }
  a.t += dt;
  if (!a.done && a.t >= move.impact) {
    a.done = true;
    if (a.type === "build") sfx.hammer();
    if (a.onImpact) a.onImpact();
  }
  if (playerAction !== a) return;
  if (a.type === "build" && a.t >= 0.6 && (crafting.activeBuild || parts.job)) { a.t -= 0.6; a.done = false; }
  else if (a.again && a.t >= move.free) { playerAction = null; prompt.nearestInteract(); if (S.nearAction && S.nearAction.kind === a.kind) interact(); }
  else if (a.t >= move.duration) playerAction = null;
}
function toggleBuild(force) {
  S.buildOpen = force != null ? force : !S.buildOpen;
  if (S.buildOpen) {
    closeOtherDialogs("build");
    stopPlacing();
    if (buildMenu.buildTab === "tools" && S.tools.equipped === "hammer") buildMenu.buildTab = "parts";
  }
  $("buildPanel").classList.toggle("open", S.buildOpen);
  dialogsChanged();
  if (S.buildOpen) buildMenu.refreshBuildPanel(true);
  refreshRail();
}

/* ================= Cabinet storage UI =================
   One panel for the cabinet the player opened. Deposit/withdraw go
   through CabinetStorage, which computes the movable amount first
   (carried/stored amount and free capacity), so a full cabinet can
   never swallow or duplicate items. Every transfer saves at once. */
var openCabinet = null;
function nearestCabinet(maxDist) {
  var best = null, bestD = maxDist || 3.4;
  for (var i = 0; i < cabinets.length; i++) {
    var d = sameLevel(cabinets[i]) ? Math.hypot(cabinets[i].x - S.px, cabinets[i].z - S.pz) : 1e9;
    if (d < bestD) { bestD = d; best = cabinets[i]; }
  }
  return best;
}
function openStorage(cabinet) {
  if (!cabinet || S.mode !== "playing" || S.sleeping) return;
  closeOtherDialogs("storage");
  openCabinet = cabinet;
  var word = STORAGE_WORDS[cabinet.kind];
  $("storageTitle").textContent = word.name;
  $("storagePanel").setAttribute("aria-label", word.name);
  $("btnStorageClose").setAttribute("aria-label", word.name + " schließen");
  /* Face the cabinet while rummaging in it. */
  S.face = Math.atan2(cabinet.x - S.px, cabinet.z - S.pz);
  $("storagePanel").classList.add("open");
  dialogsChanged();
  refreshStoragePanel();
  sfx.pickup();
}
function closeStorage() {
  if (!openCabinet) return;
  openCabinet = null;
  $("storagePanel").classList.remove("open");
  dialogsChanged();
  saving.saveGame("action");
}
function storageTransfer(type, direction, amount) {
  if (!openCabinet) return;
  var storage = openCabinet.storage;
  var label = ITEMS[type].plural, word = STORAGE_WORDS[openCabinet.kind];
  var moved = direction === "in"
    ? storage.deposit(S.inv, type, amount)
    : storage.withdraw(S.inv, type, amount);
  if (moved <= 0) {
    if (direction === "in" && S.inv[type] > 0) {
      toast("D" + word.the.slice(1) + " ist voll — für " + label + " ist kein Fach mehr frei.");
    } else if (direction === "in") {
      toast("Du hast keine " + label + " zum Einlagern dabei.");
    } else {
      toast(word.in + " sind keine " + label + ".");
    }
    sfx.denied();
    refreshStoragePanel();
    return;
  }
  sfx.pickup();
  toast(direction === "in"
    ? moved + " × " + label + " " + word.into + " gelegt."
    : moved + " × " + label + " " + word.from + " genommen.");
  refreshHUD();
  refreshStoragePanel();
  saving.saveGame("action");
}
function refreshStoragePanel() {
  if (!openCabinet) return;
  var storage = openCabinet.storage;
  var used = storage.usedSlots(), word = STORAGE_WORDS[openCabinet.kind];
  $("storageCapacity").textContent = "Belegt: " + used + " von " +
    storage.slots + " Fächern" +
    (used >= storage.slots ? " — " + word.the + " ist voll!" : ".");
  var wrap = $("storageRows");
  wrap.innerHTML = "";
  IA.CabinetStorage.ITEMS.forEach(function (type) {
    if (!IA.ItemCatalog.isKnown(knownItems(), type)) return;
    var carried = S.inv[type];
    var stored = storage.contents[type];
    var fits = storage.freeCapacityFor(type);
    var row = document.createElement("div");
    row.className = "storageRow";
    var info = document.createElement("div");
    info.className = "storageItem";
    info.innerHTML = ICONS[type] + "<span><b>" + ITEMS[type].plural + "</b>" +
      "<span>" + word.in + ": " + stored + " · Dabei: " + carried + "</span></span>";
    row.appendChild(info);
    function makeBtns(direction, available) {
      var box = document.createElement("div");
      box.className = "storageBtns";
      [[1, "+1"], [10, "+10"], [Infinity, "Alle"]].forEach(function (cfg) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "storageBtn" + (direction === "out" ? " withdraw" : "");
        btn.textContent = direction === "in" ? cfg[1] : cfg[1].replace("+", "−");
        var amount = cfg[0];
        btn.disabled = available <= 0 || (direction === "in" && fits <= 0);
        btn.setAttribute("aria-label",
          (direction === "in" ? "Einlagern: " : "Entnehmen: ") +
          (amount === Infinity ? "alle " : amount + " ") + ITEMS[type].plural);
        btn.addEventListener("click", function () {
          initAudio();
          storageTransfer(type, direction,
            amount === Infinity ? 100000 : amount);
        });
        box.appendChild(btn);
      });
      return box;
    }
    row.appendChild(makeBtns("in", carried));
    row.appendChild(makeBtns("out", stored));
    wrap.appendChild(row);
  });
}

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
  cutWoodTexture, clamp, lerp, smooth, mulberry, terrain, groundH, scene, camera, get softwareRenderer() { return softwareRenderer; }, tire,
  photoScans, nature, siteTaken, treeTex, smoothNormals, TRUNK_SHAPES, trunkBend, trunkPiece, trunkRadius, get PARTS() { return PARTS; }, isBirch,
  hammerRockGrid, updateHammerRock, writeEntry, collisionGrid, rockWithin, forestStreamer, treeRegistry, treeGrid, isTreeFruit, boulders,
  updateBoulderVisual, FADE_PARTS, ITEMS, nodes, palmTrees, controlHeading, S, everyBuilding, noiseBurst, sfx, gainRare, toast, refreshHUD, bumpChip,
  appleCrop: apples.appleCrop, appleKeyOf: apples.appleKeyOf, appleCapacity: apples.appleCapacity, showApples: apples.showApples,
  get playerAction() { return playerAction; }, beginAction, absHours, chipBurst, get farm() { return farm; }, chopSpot,
  get saving() { return saving; }, get weatherNow() { return weatherNow; }, get weatherView() { return weatherView; },
  get shakingBoulders() { return shakingBoulders; }, get climbing() { return climbing; }
});
/* ================= Reeds and the mat made of them ================= */
var REED_REACH = 2.4;
/** Shows clumps as they are: full grown, or cut down to the stubble. */
function showReeds(clumps) {
  clumps.forEach(function (clump) {
    clump.entries.forEach(function (entry) {
      entry.stubble = reedBeds.isCut(clump.id) ? 0.15 : 1;
      if (entry.mesh) writeEntry(entry);
    });
  });
}
function cutReed(clump) {
  if (!clump || reedBeds.isCut(clump.id)) return;
  if (!S.tools.knife) {
    toast("Zum Schilfschneiden brauchst du ein Messer (1 Holz, 1 Stein — Taste B).");
    sfx.denied();
    return;
  }
  if (S.stamina < 2) {
    toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
    sfx.denied();
    return;
  }
  if (S.tools.equipped !== "knife") equipTool("knife", false);
  beginAction("cut", { x: clump.x, z: clump.z, r: 0.2 }, function () {
    var got = reedBeds.cut(clump.id, absHours());
    if (!got) return;
    showReeds([clump]);
    tire(2);
    S.inv.reed = (S.inv.reed || 0) + got;
    bumpChip("reed");
    noiseBurst(0.18, 3200, 0.14);
    chipBurst(clump.x, groundH(clump.x, clump.z) + 0.7, clump.z, 0xa8b060, 9, 1.2, 1.4);
    var need = BUILDINGS.mat.cost.reed;
    toast("+" + got + " Schilf" + (S.inv.reed < need ? " — für eine Matte brauchst du " + need + " (du hast " + S.inv.reed + ")."
      : " (" + S.inv.reed + ") — genug für eine Matte, Taste B."));
    refreshHUD();
    saving.saveGame("action");
  });
}
/* ================= Cutting tall grass ================= */
/** Where the next stroke of the tool in hand would cut tall grass, or null. */
function tallGrassAhead() {
  var tool = IA.TallGrass.TOOLS[S.tools.equipped];
  if (!tool || S.swimming || climbing.climb) return null;
  var d = 0.5 + tool.radius, heading = controlHeading();
  var x = S.px + Math.sin(heading) * d, z = S.pz + Math.cos(heading) * d;
  return tallGrass.stands(x, z, absHours()) ? { x: x, z: z, r: tool.radius } : null;
}
function cutTallGrass(spot) {
  var tool = IA.TallGrass.TOOLS[S.tools.equipped];
  if (!tool) return;
  if (S.stamina < tool.stamina) {
    toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
    sfx.denied();
    return;
  }
  var toolName = S.tools.equipped;
  beginAction(toolName === "scythe" ? "mow" : toolName === "knife" ? "cut" : "swing",
      { x: spot.x, z: spot.z, r: 0.3, stay: true }, function () {
    var area = tallGrass.cut(spot.x, spot.z, tool.radius, absHours());
    if (!area) return;
    tallGrassView.replant(spot.x, spot.z, tool.radius);
    tire(tool.stamina);
    noiseBurst(0.18, 3200, 0.14);
    chipBurst(spot.x, groundH(spot.x, spot.z) + 0.6, spot.z, 0xb0a860, 12, 1.4, 1.5);
    var got = Math.max(1, Math.round(area / (toolName === "sickle" ? 2.2 : 3.2)));
    S.inv.grassTuft = (S.inv.grassTuft || 0) + got;
    bumpChip("grassTuft");
    var extra = "";
    if (toolName === "machete" && Math.random() < 0.3) {
      S.inv.branch = (S.inv.branch || 0) + 1;
      bumpChip("branch");
      extra = " und +1 Ast";
    }
    toast("+" + got + " Grasbüschel" + extra +
      " — der Weg durchs hohe Gras ist frei. Es wächst in ein paar Tagen nach.");
    refreshHUD();
    saving.saveGame("action");
  });
}
/* ================= Fields and grain ================= */
/** Wild grain in small patches on open meadows; the same on every start. */
var farm = new IA.Farm((function wildGrain() {
  var random = mulberry(20261224), list = [], patches = 0, cover = {};
  for (var i = 0; i < 6000 && patches < 26; i++) {
    /* The first patches grow within a walk of the beach. */
    var a = random() * 6.283, close = patches < 3, d = close ? 70 + random() * 190 : Math.sqrt(random()) * TERRAIN_SIZE * 0.42;
    var x = (close ? SPAWN.x : 0) + Math.cos(a) * d, z = (close ? SPAWN.z : 0) + Math.sin(a) * d;
    if (!open(x, z) || list.some(function (w) { return Math.hypot(w.x - x, w.z - z) < 60; })) continue;
    patches++;
    var r = 2 + random() * 1.8;
    for (var k = 0; k < 24; k++) {
      var b = random() * 6.283, e = Math.sqrt(random()) * r, wx = x + Math.cos(b) * e, wz = z + Math.sin(b) * e;
      if (open(wx, wz)) list.push({ x: wx, z: wz });
    }
  }
  function open(x, z) {
    if (groundH(x, z) < 3 || groundH(x, z) > H(60) || groundSlope(x, z) > 0.3 || siteTaken(x, z, 4) || tallGrassAt(x, z) > 0.1) return false;
    sampleGround(x, z, cover);
    if (cover.meadow < 0.6 || cover.forest > 0.3 || waterDepthAt(x, z) > 0) return false;
    var free = true;
    collisionGrid.near(x, z, function (c) { if (Math.hypot(c.x - x, c.z - z) < c.r + 0.6) free = false; });
    return free;
  }
  return list;
})());
var farmView = IA.Farming.create(THREE, {
  farm: farm, heightAt: groundH, map: groundTex.sand, soil: photoScans && photoScans.surfaces.get(THREE, "soil"),
  wind: function (material) { return addWind(material, 0.05, 1.0, true); }
});
scene.add(farmView.group);
/** What can be done with the ground or grain ahead; act: what E would do otherwise. */
function fieldAction(act) {
  if (S.swimming || climbing.climb || S.resting || !S.grounded) return null;
  var now = absHours(), tool = IA.Farm.TOOLS[S.tools.equipped], hoe = S.tools.equipped === "hoe";
  var yields = ["choose", "climb", "equipAxe", "craftAxe", "equipHammer", "info", "cutGrass", "drink", "fill", "saltDrink"];
  if (tool || hoe) yields.push("foragePickup");   // flowers are ploughed in or mown
  if (act && yields.indexOf(act.kind) < 0) return null;
  var heading = controlHeading(), fx = Math.sin(heading), fz = Math.cos(heading), found;
  if (tool) {
    var d = 0.4 + tool.radius;
    found = farm.ripeNear(S.px + fx * d, S.pz + fz * d, tool.radius, now);
    if (found) return { kind: "reap", found: found, label: "Ernten", prompt: "<b>E</b> — Getreide ernten", x: S.px + fx * d, z: S.pz + fz * d, markerScale: tool.radius };
  }
  var spot = farm.spotAt(S.px + fx * 1.35, S.pz + fz * 1.35), info = { kind: "info", x: spot.x, z: spot.z, markerScale: 0.9 };
  function tell(label, text) { info.label = label; info.prompt = info.info = text; return info; }
  if (spot.cell) {
    var grown = IA.Farm.growth(spot.cell, now);
    if (grown === null) {
      return S.inv.grain > 0
        ? { kind: "sow", spot: spot, label: "Säen", prompt: "<b>E</b> — Körner säen (du hast " + S.inv.grain + ")", x: spot.x, z: spot.z, markerScale: 0.9 }
        : tell("Feld", "Umgeackert. Zum Säen brauchst du Körner — aus wildem Getreide oder alten Tonkrügen.");
    }
    if (grown < 1) {
      var left = Math.max(1, Math.ceil(IA.Farm.hoursLeft(spot.cell, now)));
      return tell("Getreide", "Das Getreide wächst — reif in " + (left > 24 ? "etwa " + Math.round(left / 24 * 2) / 2 + " Tagen." : left + (left === 1 ? " Stunde." : " Stunden.")).replace(".5", ",5"));
    }
  }
  if (!tool && (found = farm.ripeNear(S.px + fx, S.pz + fz, 1.2, now))) {
    if (act && act.kind !== "info") return null;
    return { kind: S.tools.scythe ? "equipScythe" : "info", label: S.tools.scythe ? "Sense nehmen" : "Reifes Getreide", x: found.x, z: found.z, markerScale: 0.9,
      prompt: S.tools.scythe ? "<b>E</b> — Sense nehmen und Getreide ernten" : "Reifes Getreide: zum Ernten brauchst du eine Sense (Taste <b>B</b>)",
      info: "Zum Ernten brauchst du eine Sense (3 Holz, 2 Stein — Taste B)." };
  }
  if (!hoe) return null;
  var why = tillBlockReason(spot);
  return why ? tell("Umackern", why)
    : { kind: "till", spot: spot, label: "Umackern", prompt: "<b>E</b> — Boden umackern", x: spot.x, z: spot.z, markerScale: 0.9 };
}
function tillBlockReason(spot) {
  if (places.floorAt(S.px, S.pz, S.py) !== null || raisedFloorAt(S.px, S.pz, S.py) !== null) return "Hier ist kein Erdboden.";
  if (groundSlope(spot.x, spot.z) > 0.38) return "Hier ist es zu steil für ein Feld.";
  if (groundH(spot.x, spot.z) < 2.4 || groundH(spot.x, spot.z) > H(100)) return "Hier wächst kein Getreide — suche dir eine Wiese.";
  if (farm.cells.size >= IA.Farm.MOST) return "Mehr Felder kannst du nicht bestellen.";
  var why = pits.digBlockReason(spot);
  return why && why.replace("zum Graben", "für ein Feld").replace("graben.", "ackern.");
}
function tooTiredFor(cost) {
  if (S.stamina >= cost) return false;
  toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
  sfx.denied();
  return true;
}
function tillField(spot) {
  if (tooTiredFor(2.5)) return;
  beginAction("hoe", { x: spot.x, z: spot.z, r: 0, stay: true }, function () {
    if (tillBlockReason(spot) || !farm.till(spot.x, spot.z, absHours())) return;
    tire(2.5);
    sfx.dig();
    chipBurst(spot.x, groundH(spot.x, spot.z) + 0.2, spot.z, 0x5d4226, 14, 1.8, 2.0);
    if (!S.announced.field) {
      S.announced.field = true;
      toast(S.inv.grain > 0 ? "Umgeackert. Mit E säst du jetzt ein Korn." : "Umgeackert. Körner findest du in wildem Getreide auf der Wiese und in alten Tonkrügen.");
    }
    refreshHUD();
    saving.saveGame("action");
  });
}
function sowField(spot) {
  if (!(S.inv.grain > 0)) return;
  beginAction("plant", { x: spot.x, z: spot.z, r: 0.2, stay: true }, function () {
    if (!(S.inv.grain > 0) || !farm.sow(farm.spotAt(spot.x, spot.z).cell, absHours())) return;
    S.inv.grain--;
    sfx.plant();
    if (!S.announced.sown) {
      S.announced.sown = true;
      toast("Gesät. In etwa " + String(IA.Farm.GROW_HOURS / 24).replace(".", ",") + " Tagen kannst du ernten.");
    }
    refreshHUD();
    saving.saveGame("action");
  });
}
function reapGrain(found) {
  var tool = IA.Farm.TOOLS[S.tools.equipped];
  if (!tool || tooTiredFor(tool.stamina)) return;
  var radius = tool.radius, d = 0.4 + radius, heading = controlHeading();
  var x = S.px + Math.sin(heading) * d, z = S.pz + Math.cos(heading) * d;
  beginAction("mow", { x: x, z: z, r: 0.3, stay: true }, function () {
    var ripe = farm.ripeNear(x, z, radius, absHours()), got = ripe ? farm.harvest(ripe, absHours()) : 0;
    if (!got) return;
    if (tallGrass.cut(x, z, radius, absHours())) tallGrassView.replant(x, z, radius);
    tire(tool.stamina);
    S.inv.grain = (S.inv.grain || 0) + got;
    bumpChip("grain");
    noiseBurst(0.22, 3000, 0.16);
    chipBurst(x, groundH(x, z) + 0.6, z, 0xd9b45a, 16, 1.6, 1.6);
    toast("+" + got + " Körner" + (ripe.cells.length ? "" : " — mit der Hacke (Taste Q oder Inventar) legst du ein eigenes Feld an."));
    refreshHUD();
    saving.saveGame("action");
  });
}
/* Tall grass holds back whoever wades through it; looked up a few times a second. */
var grassHold = 0, grassHoldTimer = 0, grassRustle = 0;
function wadeThroughGrass(dt, moving, wantSprint) {
  grassHoldTimer -= dt;
  if (grassHoldTimer <= 0) {
    grassHoldTimer = 0.1;
    var above = S.swimming || S.onStone || places.floorAt(S.px, S.pz, S.py) !== null || raisedFloorAt(S.px, S.pz, S.py) !== null;
    grassHold = above ? 0 : tallGrass.resistance(S.px, S.pz, absHours()) * (1 - oldPaths.cover(S.px, S.pz));
    if (grassHold && grassClearings(S.px, S.pz, 0).some(function (c) { return !c.covers || c.covers(S.px, S.pz); })) grassHold = 0;
  }
  if (!grassHold || !moving) return;
  if (S.grounded && (grassRustle -= dt) <= 0) {
    grassRustle = 0.34 + Math.random() * 0.2;
    noiseBurst(0.14 + Math.random() * 0.08, 3000 + Math.random() * 1200, 0.05 * grassHold);
  }
  if (wantSprint && !IA.TallGrass.canSprint(grassHold) && !S.announced.grass) {
    S.announced.grass = true;
    toast("Im hohen Gras kannst du nicht rennen. Mit Sichel (9) oder Machete (Q) schneidest du dir einen Weg frei.");
    setTimeout(function () { S.announced.grass = false; }, 60000);
  }
}
/* Mud, morass and bog: the feet sink in, nobody swims there. */
var footing = new IA.Footing(), softHere = {}, softTimer = 0, softFirm = true, softStep = 0;
var SOFT_HINTS = {
  mud: "Matsch! Hier kommst du nur langsam voran.",
  mire: "Morast! Du sinkst bis über die Knie ein. Wer stehen bleibt, sinkt tiefer.",
  bog: "Ein Moor! Der Boden gibt nach — geh weiter oder such dir einen Weg außen herum."
};
function sinkIn(dt, moving) {
  softTimer -= dt;
  if (softTimer <= 0) {
    softTimer = 0.1;
    softFirm = S.swimming || !!climbing.climb || !S.grounded || S.onStone || !!S.restingOn && S.restingOn !== "ground" || S.waterDepth > 0.25 ||
      places.floorAt(S.px, S.pz, S.py) !== null || raisedFloorAt(S.px, S.pz, S.py) !== null || oldPaths.cover(S.px, S.pz) > 0.4;
    softGround.at(S.px, S.pz, softHere);
    if (!softFirm && IA.SoftGround.kind(softHere)) {
      softFirm = grassClearings(S.px, S.pz, 0).some(function (c) { return !c.covers || c.covers(S.px, S.pz); });
    }
  }
  footing.step(dt, softFirm ? null : softHere, { moving: moving, low: input.stance.low, rain: weatherNow.wet });
  var kind = footing.kind;
  if (!kind || !moving || !S.grounded) return;
  if ((softStep -= dt * (0.35 + 0.65 * footing.pace)) <= 0) {
    softStep = 0.36 + Math.random() * 0.06;
    if (kind.id === "gravel") noiseBurst(0.08 + Math.random() * 0.04, 2300 + Math.random() * 900, 0.07 * input.stance.noise);
    else { noiseBurst(0.16 + Math.random() * 0.08, 340 + Math.random() * 160, 0.16 * input.stance.noise); tone(150, 0.12, "sine", 85 + Math.random() * 40, 0.05 * input.stance.noise); }
  }
  if (SOFT_HINTS[kind.id] && !S.announced[kind.id]) {
    S.announced[kind.id] = true;
    toast(SOFT_HINTS[kind.id]);
  }
}
/** Cut grass gets taller step by step. */
var tallGrassStage = 0;
function regrowTallGrass() {
  var stage = Math.floor(absHours() / 6);
  if (stage === tallGrassStage) return;
  tallGrassStage = stage;
  tallGrass.cuts.forEach(function (c) { tallGrassView.refresh(c.x, c.z, c.r); });
  tallGrass.prune(absHours());
}
function clearForMat(spot) {
  felling.clearFelledTrees(spot.x, spot.z, BUILD_RADIUS.mat + 0.4);
  forestStreamer.addExclusion(spot.x, spot.z, 3.0);
}
/** Unroll a mat from the inventory right in front of the player. */
function layMat() {
  if (S.mode !== "playing" || S.sleeping || climbing.climb || S.swimming || !(S.inv.sleepMat > 0)) return;
  var spot = floorSpot("mat") || { x: S.px + Math.sin(S.face) * 2.1, z: S.pz + Math.cos(S.face) * 2.1 };
  if (!spotValid(spot, "mat")) {
    toast("Hier ist kein Platz für die Matte — suche dir eine freie, ebene Stelle an Land.");
    sfx.denied();
    return;
  }
  endResting();
  S.inv.sleepMat--;
  clearForMat(spot);
  home.buildMat(spot.x, spot.z, spot.y != null ? spot.rot : Math.atan2(S.px - spot.x, S.pz - spot.z), spot.y);
  sfx.build();
  toast("Matte ausgerollt. Hier kannst du schlafen.");
  refreshHUD();
  saving.saveGame("action");
}
/** Roll a mat up again and carry it along. */
function takeMat(m) {
  if (mats.indexOf(m) < 0 || S.sleeping) return;
  beginAction("pick", { x: m.x, z: m.z, r: 0.35 }, function () {
    var at = mats.indexOf(m);
    if (at < 0) return;
    mats.splice(at, 1);
    scene.remove(m.group);
    m.group.geometry.dispose();
    S.inv.sleepMat = (S.inv.sleepMat || 0) + 1;
    bumpChip("sleepMat");
    sfx.pickup();
    toast("Matte eingerollt und eingepackt. Auslegen im Inventar (Taste I).");
    refreshHUD();
    saving.saveGame("action");
  });
}
function takeMatChoice(m) {
  return { icon: ICONS.sleepMat, title: "Matte einrollen", desc: "Nimmt die Matte ins Inventar. Du kannst sie woanders wieder auslegen.", enabled: true, run: function () { takeMat(m); } };
}
/** Cut one strip of bark from a living birch with the knife. */
function cutBark(tree) {
  if (!tree || tree.felled || !isBirch(tree)) return;
  if (!S.tools.knife) {
    toast("Für Birkenrinde brauchst du ein Messer (1 Holz, 1 Stein — Taste B).");
    sfx.denied();
    return;
  }
  if (S.stamina < 3) {
    toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
    sfx.denied();
    return;
  }
  if (felling.barkStripsLeft(tree) < 1) {
    toast(tree.label + " ist schon abgeschält — die Rinde wächst in wenigen Tagen nach.");
    sfx.denied();
    return;
  }
  if (S.tools.equipped !== "knife") equipTool("knife", false);
  beginAction("cut", { x: tree.x, z: tree.z, r: felling.trunkRadiusOf(tree) }, function () {
    var key = felling.felledKey(tree);
    var state = felling.barkCuts[key] || (felling.barkCuts[key] = {
      cuts: [], x: tree.x, z: tree.z, r: felling.trunkRadiusOf(tree),
      angle: Math.atan2(S.px - tree.x, S.pz - tree.z)
    });
    var result = IA.BirchRules.cutBark({
      birch: isBirch(tree), felled: tree.felled,
      ageFactor: tree.ageFactor || 1, cuts: state.cuts
    }, { knife: S.tools.knife, stamina: S.stamina, now: absHours() });
    if (!result.ok) return;
    tire(result.stamina);
    S.inv.birchBark = (S.inv.birchBark || 0) + result.bark;
    bumpChip("birchBark");
    noiseBurst(0.16, 2400, 0.16);
    chipBurst(tree.x, groundH(tree.x, tree.z) + 1.3, tree.z, 0xf4efe2, 10, 1.4, 1.2);
    felling.refreshBarkPatch(key);
    toast("+1 Birkenrinde" + (result.left > 0
      ? " — an dieser Birke geht noch " + result.left +
        (result.left === 1 ? " Streifen." : " Streifen.")
      : " — diese Birke ist jetzt abgeschält, die Rinde wächst nach."));
    refreshHUD();
    saving.saveGame("action");
  });
}
function isGiantTree(tree) { return IA.GiantTreeRules.isGiant(tree); }
function giantReject(tree) {
  toast(tree.label + " ist ein uralter Riese — der Stamm ist viel zu dick " +
    "für Axt, normale Säge oder Machete. Nur die Bandsäge kommt da durch " +
    "(Taste Q durchwechseln oder Inventar; herstellen aus 3 Holz, 2 Ästen " +
    "und 2 Eisenerz, Taste B).");
  sfx.denied();
}
/** Visible saw notch in a giant trunk, deepening with progress. */
function refreshGiantNotch(tree) {
  if (!tree || tree.felled) return;
  var done = 1 - Math.max(0, tree.hp) / Math.max(1, tree.maxHp || tree.hp);
  if (!tree._notch) {
    tree._notch = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.3),
      new THREE.MeshLambertMaterial({ color: 0x2e2015 }));
    scene.add(tree._notch);
  }
  var fx = S.px - tree.x, fz = S.pz - tree.z;
  var fl = Math.hypot(fx, fz) || 1;
  var r = felling.trunkRadiusOf(tree);
  tree._notch.position.set(tree.x + fx / fl * r * 0.92,
    groundH(tree.x, tree.z) + 1.05, tree.z + fz / fl * r * 0.92);
  tree._notch.rotation.y = Math.atan2(fx, fz);
  tree._notch.scale.set(1 + done * 2.2, 1, 0.4 + done * 1.6);
}
function clearGiantNotch(tree) {
  if (tree && tree._notch) {
    scene.remove(tree._notch);
    tree._notch.geometry.dispose();
    tree._notch.material.dispose();
    tree._notch = null;
  }
}
function chopTree(tree) {
  if (tree && !tree.felled && isGiantTree(tree) &&
      S.tools.equipped !== "bandsaw") { giantReject(tree); return; }
  if (tree && !tree.felled && S.tools.equipped === "bandsaw") {
    bandsawTree(tree);
    return;
  }
  if (!tree || tree.felled) return;
  if (tree.streamed) { chopStreamedTree(tree); return; }
  if (S.stamina < 4) {
    toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
    sfx.denied();
    return;
  }
  beginAction("chop", chopSpot(tree, tree.collider ? tree.collider.r : 0.3), function () {
    if (tree.felled) return;
    tire(2.2);
    sfx.chop();
    tree.hp--;
    tree.shake = 1;
    shakingTrees.add(tree);
    chipBurst(playerAction.hitX, S.py + 1.08, playerAction.hitZ, 0xb08a64, 12, 2.4, 2.2);
    if (tree.hp <= 0) felling.fellTree(tree, false);
    else felling.toastBlowsLeft(tree);
  });
}
/** Target of an axe blow at a trunk of radius r. */
function chopSpot(tree, r) { return { x: tree.x, z: tree.z, r: clamp(r, 0.08, 3.2) }; }
function bandsawTree(tree) {
  if (!S.tools.bandsaw) { giantReject(tree); return; }
  if (S.stamina < 8) {
    toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
    sfx.denied();
    return;
  }
  var spot = chopSpot(tree, tree.streamed
    ? forestStreamer.trunkRadius(tree)
    : (tree.collider ? tree.collider.r : 0.3));
  beginAction("bandsaw", spot, function () {
    if (tree.felled) return;
    tire(4.5);
    noiseBurst(0.5, 2600, 0.16);
    tone(180, 0.4, "sawtooth", 140, 0.05);
    var gy = groundH(tree.x, tree.z);
    chipBurst(playerAction.hitX, gy + 1.05, playerAction.hitZ, 0xd8b878, 22, 2.0, 1.6);
    refreshGiantNotch(tree);
    if (tree.streamed) {
      tree.hp -= IA.GiantTreeRules.BANDSAW_DAMAGE - 1;
      if (forestStreamer.chop(tree, absHours())) {
        clearGiantNotch(tree);
        var dir = felling.fallDirection(tree);
        forestStreamer.felled.get(tree.id).dir = dir;
        felling.initLogSegments(tree);
        felling.layFelledTree(tree, dir, true);
        chipBurst(tree.x, gy + tree.height * 0.5, tree.z, 0x5da24e, 24, 5, 1.5);
        sfx.fell();
        toast(tree.label + " fällt! Der Riesenstamm liegt — zerlege ihn " +
          "Stück für Stück, mit der Bandsäge gibt es am meisten Holz.");
        recordDiscovery("milestone", "giant", "Riesenbaum mit der Bandsäge gefällt");
        refreshHUD();
        saving.saveGame("action");
      } else {
        toast("Die Bandsäge frisst sich durch den Riesenstamm — noch " +
          Math.max(1, Math.ceil(tree.hp / IA.GiantTreeRules.BANDSAW_DAMAGE)) +
          " Durchgänge.");
      }
      return;
    }
    tree.hp -= IA.GiantTreeRules.BANDSAW_DAMAGE;
    tree.shake = 1;
    shakingTrees.add(tree);
    if (tree.hp <= 0) {
      clearGiantNotch(tree);
      felling.fellTree(tree, false);
      toast(tree.label + " fällt! Der Riesenstamm liegt — zerlege ihn " +
        "Stück für Stück, mit der Bandsäge gibt es am meisten Holz.");
      recordDiscovery("milestone", "giant", "Riesenbaum mit der Bandsäge gefällt");
    } else {
      refreshGiantNotch(tree);
      toast("Die Bandsäge frisst sich durch den Riesenstamm — die Kerbe " +
        "wird tiefer, noch " +
        Math.max(1, Math.ceil(tree.hp / IA.GiantTreeRules.BANDSAW_DAMAGE)) +
        " Durchgänge.");
    }
  });
}
function chopStreamedTree(tree) {
  if (S.stamina < 4) {
    toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
    sfx.denied();
    return;
  }
  beginAction("chop", chopSpot(tree, forestStreamer.trunkRadius(tree)), function () {
    if (tree.felled || forestStreamer.felled.has(tree.id)) return;
    tire(2.2);
    sfx.chop();
    var gy = groundH(tree.x, tree.z);
    chipBurst(playerAction.hitX, S.py + 1.08, playerAction.hitZ, 0xb08a64, 12, 2.4, 2.2);
    if (forestStreamer.chop(tree, absHours())) {
      var dir = felling.fallDirection(tree);
      forestStreamer.felled.get(tree.id).dir = dir;
      felling.initLogSegments(tree);
      felling.layFelledTree(tree, dir, true);
      chipBurst(tree.x, gy + tree.height * 0.5, tree.z, 0x5da24e, 20, 5, 1.5);
      sfx.fell();
      felling.gainFelledWood(tree, "");
    } else felling.toastBlowsLeft(tree);
  });
}
/* Felled trees regrow after three game days. */
function regrowCheck() {
  var now = absHours();
  felling.pruneBark();
  showReeds(reedBeds.regrown(absHours()));
  regrowTallGrass();
  forestStreamer.regrow(now);
  palmTrees.forEach(showNuts);
  treeRegistry.forEach(function (tree) {
    if (tree.felled && now - tree.felledAt >= 72) {
      tree.felled = false;
      tree.windfall = 0;
      /* A palm outside the beach band never regrows, whatever the save says. */
      if (tree.type === "palm" && !palmHabitatAt(tree.x, tree.z)) {
        tree.removed = true;
        felling.removeFelledTree(tree);
        return;
      }
      tree.hp = tree.maxHp;
      tree.logLeft = null;
      felling.setTreeVisible(tree, true);
      felling.removeFelledTree(tree);
      nodes.forEach(function (n) {
        if (n.tree === tree) { n.available = true; n.timer = 0; setNodeScale(n, 1, false); }
      });
    }
  });
  /* Picked apples ripen again one after another over the days. */
  apples.showAllWildApples();
}

var pits = IA.PitWork.create(THREE, {
  clamp, smooth, mulberry, config, terrain, LAKES, moisture, riverInfo, waterLevelAt, waterDepthAt, coastDist, groundH, groundSlope, shoreDistance,
  palmHabitatAt, scene, camera, tire, nature, groundTex, pitUniform, pitSizes, siteTaken, get groundMaterial() { return groundMaterial; },
  get trenchView() { return trenchView; }, updateGroundTiles, waterLook, treeTex, TRUNK_SHAPES, treeGeo, get PARTS() { return PARTS; }, _up, qEuler,
  collisionGrid, addCollider, forestStreamer, axisPoint, qYawPitch, treeRegistry, isTreeFruit, leafBall, boulders, addTreeFade,
  registerFadeUniformTree, get lastGroundX() { return lastGroundX; }, set lastGroundX(value) { lastGroundX = value; }, groundSkin, grass,
  tallGrassView, forage, ITEMS, nodeCovers, rockNear, trenches, riverCourses, get riverView() { return riverView; },
  get fixtures() { return fixtures; }, bridgeNear, raisedFloorAt, softGround, get crags() { return crags; }, controlHeading, places, S,
  get campfires() { return campfires; }, get huts() { return huts; }, get mats() { return mats; }, get beds() { return beds; },
  get holes() { return holes; }, get wells() { return wells; }, get cabinets() { return cabinets; }, workshops, parts, sfx, equipTool, toast,
  refreshHUD, bumpChip, isPlantedAppleHole: apples.isPlantedAppleHole, plantedAppleTree: apples.plantedAppleTree, applesLeft: apples.applesLeft,
  showApples: apples.showApples, shakeAppleTree: apples.shakeAppleTree, get playerAction() { return playerAction; }, beginAction, absHours,
  chipBurst, farm, tooTiredFor, get saving() { return saving; }, get climbing() { return climbing; }
});
var menus = IA.ActionMenu.create({
  palmHabitatAt, isBirch, isTreeFruit, tallGrass, ITEMS, S, workshops, parts, craftContext: home.craftContext,
  refreshFishTrapVisual: home.refreshFishTrapVisual, nearFishTrap: home.nearFishTrap, fishTrapSpot: home.fishTrapSpot,
  placeFishTrap: home.placeFishTrap, collectFishTrap: home.collectFishTrap, repairFishTrap: home.repairFishTrap, takeFishTrap: home.takeFishTrap,
  initAudio, ICONS, closeOtherDialogs, dialogsChanged, costText, canAfford, equipTool, nearCampfire: crafting.nearCampfire,
  craftItem: crafting.craftItem, PAN_NEEDED: crafting.PAN_NEEDED, toast, openBuildTab: buildMenu.openBuildTab, partName, toggleDoor, openPartMenu,
  rockFaceHere, mineRock, pruneLeft, pruneBranches, collect, isPlantedAppleHole: apples.isPlantedAppleHole,
  plantedAppleTree: apples.plantedAppleTree, applesLeft: apples.applesLeft, appleReserve: apples.appleReserve, shakeAppleTree: apples.shakeAppleTree,
  fishing: angling.fishing, actionBusy, get openCabinet() { return openCabinet; }, absHours, barkStripsLeft: felling.barkStripsLeft, cutReed,
  tallGrassAhead, cutTallGrass, takeMatChoice, cutBark, isGiantTree, chopTree, holeAgeDays: pits.holeAgeDays, pitWaterAmount: pits.pitWaterAmount,
  digSpot: pits.digSpot, digBlockReason: pits.digBlockReason, digHole: pits.digHole, pitSite: pits.pitSite, plantFruit: pits.plantFruit,
  digForWater: pits.digForWater, fillInPit: pits.fillInPit, openSleepMenu, get input() { return input; }, drinkDirect, fillVessel,
  get climbing() { return climbing; }
});

/* ================= Sleeping ================= */
function nearestSleepSpot() {
  var i, d;
  for (i = 0; i < mats.length; i++) {
    d = Math.hypot(mats[i].x - S.px, mats[i].z - S.pz);
    if (d < 2.9 && sameLevel(mats[i])) return { kind: "mat", label: "auf der Matte", x: mats[i].x, z: mats[i].z, ref: mats[i] };
  }
  for (i = 0; i < beds.length; i++) {
    d = Math.hypot(beds[i].x - S.px, beds[i].z - S.pz);
    if (d < 3.4 && sameLevel(beds[i])) return { kind: "bed", label: "im Bett", x: beds[i].x, z: beds[i].z, ref: beds[i] };
  }
  for (i = 0; i < huts.length; i++) {
    var h = huts[i];
    if (home.hutInside(h, S.px, S.pz, 0.6) ||
        Math.hypot(h.x - S.px, h.z - S.pz) < Math.max(h.w, h.d) * 0.72) {
      return {
        kind: h.kind,
        label: h.kind === "house" ? "im Haus" : "in der Hütte",
        x: h.x, z: h.z, ref: h
      };
    }
  }
  return null;
}
function formatClock(hour) {
  var total = Math.round(hour * 60) % 1440;
  var hh = Math.floor(total / 60), mm = total % 60;
  return (hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm;
}
function formatSleepDuration(hours) {
  var total = Math.round(hours * 60);
  var hh = Math.floor(total / 60), mm = total % 60;
  if (hh && mm) return hh + " Std. " + mm + " Min.";
  if (hh) return hh + (hh === 1 ? " Stunde" : " Stunden");
  return mm + " Min.";
}
/** Sleep is possible by day and night; first choose how long. */
function openSleepMenu(spot) {
  if (!spot || S.mode !== "playing" || S.sleeping || climbing.climb ||
      S.swimming || S.diving || angling.fishing.phase !== "idle" && angling.fishing.phase) return;
  menus.openChoiceMenu(spot, function (wrap) {
    $("pitTitle").textContent = "Wie lange möchtest du schlafen?";
    $("pitSub").textContent = "Du schläfst " + spot.label +
      ". Jetzt ist Tag " + S.day + " · " +
      IA.TimeSystem.seasonForDay(S.day) + ", " +
      formatClock(S.hour) + " Uhr.";
    IA.SleepRules.plans(S).forEach(function (plan) {
      wrap.appendChild(menus.menuChoiceButton({
        icon: ICONS[spot.kind] || ICONS.bed,
        title: plan.label,
        desc: "Aufwachen: Tag " + plan.wakeDay + " · " +
          IA.TimeSystem.seasonForDay(plan.wakeDay) + ", " +
          formatClock(plan.wakeHour) + " Uhr · Schlafdauer " +
          formatSleepDuration(plan.hours),
        enabled: true,
        run: function () { sleepAt(spot, plan); }
      }));
    });
    if (spot.kind === "mat" && spot.ref) wrap.appendChild(menus.menuChoiceButton(takeMatChoice(spot.ref)));
    wrap.appendChild(menus.menuChoiceButton({
      icon: "",
      title: "Abbrechen",
      desc: "Doch nicht schlafen.",
      enabled: true,
      run: function () {}
    }));
  });
}
/** Timers that run in real seconds, advanced by the slept game time. */
function advanceCraftingForSleep(seconds) {
  var remaining = seconds;
  while (remaining > 0 && (crafting.craftQueue.length || crafting.activeBuild)) {
    var step = remaining, canProgress = false;
    if (crafting.craftQueue.length) {
      var job = crafting.craftQueue[0];
      var jobCanProgress = job.kind !== "item" ||
        IA.BirchRules.jobCanProgress(job.type,
          home.craftContext());
      if (jobCanProgress) {
        canProgress = true;
        step = Math.min(step, Math.max(0, job.duration - job.progress));
      }
    }
    if (crafting.activeBuild) {
      canProgress = true;
      step = Math.min(step,
        Math.max(0, crafting.activeBuild.duration - crafting.activeBuild.progress));
    }
    if (!canProgress) break;
    if (step <= 0) step = Math.min(remaining, 0.01);
    crafting.updateCrafting(step);
    remaining -= step;
  }
  crafting.refreshCraftPanel(true);
}
/**
 * Everything that keeps living while the player sleeps: plants, trees,
 * bark, palm nuts, forage and sea finds, seeps, gathered nodes, weather,
 * crafting/build timers and the torch. Absolute-hour systems only need
 * the new time; real-second timers get the slept span (one game day is
 * 20 real minutes, so one game hour is 50 real seconds).
 */
function advanceWorldForSleep(plan) {
  var seconds = plan.hours * 50;
  holes.forEach(function (hole) {
    if (hole.water != null) pits.pitWaterAmount(hole);
  });
  pits.updatePlanted();
  regrowCheck();
  regrowNodes(seconds);
  seaLife.setNowHours(absHours());
  forage.setNowHours(absHours());
  advanceCraftingForSleep(seconds);
  if (S.torch > 0) {
    S.torch -= seconds;
    if (S.torch <= 0) setTorch(false);
  }
  updateWeather(0);
  updateSky();
}
function sleepAt(spot, plan) {
  if (!spot || !plan || S.mode !== "playing" || S.sleeping || climbing.climb ||
      S.swimming || S.diving) return;
  /* Recompute from now: time kept running while the dialog was open. */
  plan = IA.SleepRules.plan(S, plan.id) || plan;
  var start = absHours();
  var crossedNight = IA.SleepRules.nightHours(start, plan.hours) > 0;
  if (!S.resting) sitDownAt(spot);
  S.sleeping = true;
  /* Sit down and nod off before the picture fades. */
  setTimeout(function () { if (S.sleeping) $("fade").classList.add("on"); }, 1700);
  setTimeout(function () {
    if (!S.sleeping) return;
    IA.SleepRules.apply(S, plan, spot.kind, {
      nearFire: !!crafting.nearCampfire(),
      sheltered: spot.kind === "hut" || spot.kind === "house" ||
        !!home.playerInHut() || !!parts.roofed(S.px, S.pz, S.py)
    });
    advanceWorldForSleep(plan);
    standUp();
    $("fade").classList.remove("on");
    S.sleeping = false;
    refreshHUD();
    if (crossedNight && !isNight() && campfires.length && (huts.length || parts.hasRoof()) &&
        !S.announced.won) {
      winGame();
    } else {
      toast((S.hour >= 5 && S.hour < 10.5 ? "Guten Morgen! " : "") +
        "Du hast " + formatSleepDuration(plan.hours) +
        " geschlafen und wachst auf: Tag " + S.day + " · " +
        IA.TimeSystem.seasonForDay(S.day) + ", " +
        formatClock(S.hour) + " Uhr.");
      saving.saveGame("action");
    }
  }, 3100);
}

function interact() {
  if (S.mode !== "playing" || S.sleeping) return;
  if (menus.choiceMenuOpen()) { menus.closeChoiceMenu(); return; }
  if (openCabinet) { closeStorage(); return; }
  if (S.resting) { standUp(); return; }
  if (climbing.climb) {
    if (climbing.climb.pick || climbing.climb.done) return;
    /* On a fruit tree E only ever means the fruit, never sliding down. */
    if (climbing.climb.tree && climbing.climb.tree.type === "palm") climbing.harvestPalmNuts();
    else if (climbing.climb.tree && climbing.climb.tree.type === "apple") climbing.harvestTreeApples();
    else if (climbing.climb.surface.tree || climbing.climb.surface.ladder) climbing.climb.slide = !climbing.climb.slide;
    else if (!climbing.climb.fall) climbing.letGo("");
    return;
  }
  if (actionBusy()) return;
  var act = S.nearAction;
  if (!act) {
    /* Ground work carries its kind, so holding E can repeat it. */
    if (S.tools.equipped === "shovel" && S.tools.shovel) {
      if (pits.shovelMode) pits.digTrench(); else pits.digHole();
      if (playerAction) playerAction.kind = pits.shovelMode ? "trench" : "dig";
    }
    else if (S.tools.equipped === "rod" && S.tools.rod) angling.startCast();
    else if (S.tools.equipped === "bow" && S.tools.bow) hunting.startBowDraw("key");
    else if (S.tools.equipped === "spear" && S.tools.spear && !hunting.thrownSpear) hunting.throwSpear();
    else if (S.tools.equipped === "trowel" && S.tools.trowel) {
      trowelDig();
      if (playerAction) playerAction.kind = "trowelDig";
    }
    else if (tallGrassAhead()) {
      cutTallGrass(tallGrassAhead());
      if (playerAction) playerAction.kind = "cutGrass";
    }
    else if (S.tools.equipped !== "hand" && S.tools[S.tools.equipped] && !S.swimming) {
      /* No valid target in the sector: the tool swings into empty
         air, forward - towards the aim with the mouse, along the
         facing otherwise. It never reaches behind the player. */
      var heading = controlHeading();
      S.face = heading;
      beginAction("swing", { x: S.px + Math.sin(heading) * 1.2,
        z: S.pz + Math.cos(heading) * 1.2, r: 0.3, stay: true }, null);
      if (playerAction) playerAction.kind = "emptySwing";
      noiseBurst(0.10, 900, 0.05);
    }
    return;
  }
  if (act.kind === "place") placePart();
  else if (act.kind === "site") tryBuild(siting);
  else if (act.kind === "door") toggleDoor(act.door);
  else if (act.kind === "part") openPartMenu(act.hit);
  else if (act.kind === "find") takeFind(act.find);
  else if (act.kind === "seaPickup") pickupSea(act.pickup);
  else if (act.kind === "foragePickup") pickupForage(act.pickup);
  else if (act.kind === "cast") angling.startCast();
  else if (act.kind === "reel") angling.reelIn();
  else if (act.kind === "diveSearch") angling.diveSearch();
  else if (act.kind === "cabinet") openStorage(act.cabinet);
  else if (act.kind === "smash") felling.smashBoulder(act.boulder);
  else if (act.kind === "smashStonePile") smashStonePile(act.node);
  else if (act.kind === "mine") mineRock(act.face);
  else if (act.kind === "shoot") hunting.startBowDraw("key");
  else if (act.kind === "retrieveArrow") hunting.retrieveArrow(act.arrow);
  else if (act.kind === "throwSpear") hunting.throwSpear();
  else if (act.kind === "thrustSpear") hunting.thrustSpear(act.animal);
  else if (act.kind === "butcher") hunting.butcher(act.animal);
  else if (act.kind === "retrieveSpear") hunting.retrieveSpear();
  else if (act.kind === "cutGrass") cutTallGrass(act.spot);
  else if (act.kind === "prune") pruneBranches(act.tree);
  else if (act.kind === "trowelDig") trowelDig();
  else if (act.kind === "equipHammer") equipTool("hammer", true);
  else if (act.kind === "sleep") openSleepMenu(act.spot);
  else if (act.kind === "collect") collect(act.node);
  else if (act.kind === "shakeApples") apples.shakeAppleTree(act.tree);
  else if (act.kind === "fallenApple") apples.pickupFallenApple(act.apple);
  else if (act.kind === "chop") chopTree(act.tree);
  else if (act.kind === "giantInfo") giantReject(act.tree);
  else if (act.kind === "cutBark") cutBark(act.tree);
  else if (act.kind === "cutReed") cutReedWith(act.clump, S.tools.equipped);
  else if (act.kind === "till") tillField(act.spot);
  else if (act.kind === "sow") sowField(act.spot);
  else if (act.kind === "reap") reapGrain(act.found);
  else if (act.kind === "catchFrog") catchFrog(act.frog);
  else if (act.kind === "equipNet") equipTool("net", true);
  else if (act.kind === "equipScythe") equipTool("scythe", true);
  else if (act.kind === "equipKnife") equipTool("knife", true);
  else if (act.kind === "craftKnife") buildMenu.openBuildTab("tools");
  else if (act.kind === "glue") buildMenu.openBuildTab("supplies");
  else if (act.kind === "furnace") crafting.craftItem("brick");
  else if (act.kind === "kiln") crafting.craftItem("charcoal");
  else if (act.kind === "forge") buildMenu.openBuildTab("supplies");
  else if (act.kind === "smokehouse") buildMenu.openBuildTab("supplies");
  else if (act.kind === "saltPan") crafting.craftItem("salt");
  else if (act.kind === "fishTrap") home.collectFishTrap(act.trap);
  else if (act.kind === "placeFishTrap") home.placeFishTrap();
  else if (act.kind === "bake") crafting.craftItem(act.meal || "bread");
  else if (act.kind === "cutUp") felling.cutWindfall(act.windfall);
  else if (act.kind === "equipSaw") equipTool("saw", true);
  else if (act.kind === "pitMenu") menus.openPitMenu(act.hole);
  else if (act.kind === "harvest") pits.harvestHole(act.hole);
  else if (act.kind === "dig") pits.digHole();
  else if (act.kind === "trench") pits.digTrench();
  else if (act.kind === "drink") drinkDirect(act.src);
  else if (act.kind === "saltDrink") saltWaterHint();
  else if (act.kind === "fill") fillVessel(act.src);
  else if (act.kind === "stand") standUp();
  else if (act.kind === "equipAxe") equipTool("axe", true);
  else if (act.kind === "craftAxe") { toggleBuild(true); }
  else if (act.kind === "climb") climbing.startClimb(act.spot);
  else if (act.kind === "choose") menus.openActionMenu();
  else if (act.kind === "info") toast(act.info);
  if (playerAction && !playerAction.kind) playerAction.kind = act.kind;
}

function endStatsHtml() {
  var mins = Math.floor(S.playTime / 60), secs = Math.floor(S.playTime % 60);
  return "<div><b>" + S.day + "</b><span>Tag</span></div>" +
    "<div><b>" + (S.totals.food + S.totals.wood + S.totals.stone) + "</b><span>Gesammelt</span></div>" +
    "<div><b>" + S.totals.eaten + "</b><span>Gegessen</span></div>" +
    "<div><b>" + foundLandmarks() + "/" + SIGHTS.length + "</b><span>Orte</span></div>" +
    "<div><b>" + places.log.count() + "/" + places.log.total() + "</b><span>Fundstücke</span></div>" +
    "<div><b>" + mins + ":" + (secs < 10 ? "0" : "") + secs + "</b><span>Spielzeit</span></div>";
}
function winGame() {
  if (S.mode !== "playing") return;
  S.mode = "win";
  input.mouseFollowsDialogs();
  S.announced.won = true;   // shown once per game, asleep or awake
  saving.saveGame("action");
  document.body.classList.add("menuOpen");
  toggleBuild(false);
  $("endKicker").textContent = "Erste Nacht überlebt";
  $("endTitle").innerHTML = "Du hast es <span class=\"accent\">geschafft!</span>";
  $("endStory").textContent = "Feuer, ein Dach über dem Kopf, voller Bauch — und die Insel ist so groß, dass du noch lange nicht alles gesehen hast. Du bist kein Schiffbrüchiger mehr, du bist Inselbewohner. Vielleicht kommt irgendwann ein Schiff. Vielleicht bleibst du auch einfach.";
  $("endStats").innerHTML = endStatsHtml();
  $("btnContinue").hidden = false;
  $("endOverlay").classList.add("open");
  sfx.fanfare();
}
function loseGame(reason) {
  if (S.mode !== "playing") return;
  S.mode = "over";
  input.mouseFollowsDialogs();
  /* No restart from zero: wake at the nearest house, bed, mat or the starting beach; items and buildings remain. */
  var wake = { x: SPAWN.x, z: SPAWN.z }, wakeName = "am Startstrand";
  var bestD = Infinity;
  huts.forEach(function (h) {
    var d = Math.hypot(h.x - S.px, h.z - S.pz);
    if (d < bestD) {
      bestD = d; wake = h;
      wakeName = h.kind === "house" ? "in deinem Haus" : "bei deiner Hütte";
    }
  });
  var refuge = parts.refuge(S.px, S.pz);
  if (refuge && Math.hypot(refuge.x - S.px, refuge.z - S.pz) < bestD) {
    bestD = Math.hypot(refuge.x - S.px, refuge.z - S.pz); wake = refuge; wakeName = "in deinem Haus";
  }
  beds.forEach(function (b) {
    var d = Math.hypot(b.x - S.px, b.z - S.pz);
    if (d < bestD) { bestD = d; wake = b; wakeName = "bei deinem Bett"; }
  });
  mats.forEach(function (m) {
    var d = Math.hypot(m.x - S.px, m.z - S.pz);
    if (d < bestD) { bestD = d; wake = m; wakeName = "bei deiner Matte"; }
  });
  S.px = wake.x; S.pz = wake.z;
  S.py = home.standingHeight(S.px, S.pz, wake.y != null ? wake.y + 0.1 : 0);
  S.vy = 0; S.grounded = true;
  climbing.climb = climbing.fallFrom = null;
  S.health = 60;
  S.hunger = Math.max(S.hunger, 45);
  S.thirst = Math.max(S.thirst, 45);
  S.stamina = Math.max(S.stamina, 70);
  S.resting = false; S.restingOn = null;
  if (input && input.stance) input.stance.reset();
  S.diving = false; S.swimming = false; S.breath = 100;
  syncSwimTool();
  angling.endFishing();
  if (isNight()) IA.TimeSystem.skipToMorning(S, 7.0);
  saving.saveGame("action");
  document.body.classList.add("menuOpen");
  toggleBuild(false);
  $("endKicker").textContent = "Vorbei";
  $("endTitle").innerHTML = "Das war es <span class=\"accent\">leider</span>";
  $("endStory").textContent = reason +
    " Keine Sorge: Du wachst " + wakeName + " wieder auf — deine Sachen, Bauwerke und entdeckten Orte bleiben da.";
  $("endStats").innerHTML = endStatsHtml();
  $("btnContinue").hidden = false;
  $("endOverlay").classList.add("open");
  tone(320, 0.7, "triangle", 140, 0.25);
}

function resetGame() {
  climbing.climb = climbing.fallFrom = null;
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
  openCabinet = null;
  $("storagePanel").classList.remove("open");
  boulders.forEach(function (b) {
    b.hitsLeft = b.maxHits;
    b.shake = 0;
    updateBoulderVisual(b);
  });
  hammerRocks.forEach(function (rock) {
    rock.hitsLeft = rock.maxHits;
    rock.shake = 0;
    updateHammerRock(rock);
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
  palmNuts.reset();
  apples.appleCrop.reset();
  apples.clearFallenApples();
  apples.shakingHoles.clear();
  showReeds(reedBeds.reset());
  tallGrass.reset();
  farm.reset();
  pits.forgetRivers();
  trenchView.reset();
  tallGrassView.refresh();
  palmTrees.forEach(showNuts);
  crafting.removeConstructionSite();
  crafting.activeBuild = null;
  crafting.refreshCraftPanel(true);
  felling.deadwoodCut = {};
  felling.deadwood.rebuild();
  mineSpots = [];
  refreshAllCracks();
  pruneCuts = {};
  hunting.projectiles.forEach(function (pr) { scene.remove(pr.mesh); });
  hunting.projectiles = [];
  hunting.thrownSpear = null;
  treeRegistry.forEach(function (tree) {
    if (tree.felled) {
      tree.felled = false;
      tree.windfall = 0;
      tree.logLeft = null;
      tree.hp = tree.maxHp;
      felling.setTreeVisible(tree, true);
    }
  });
  collisionGrid.retainWorldColliders();
  forestStreamer.reset();
  SIGHTS.forEach(function (lm) { lm.found = false; });
  places.log.restore([]);
  places.refresh();
  setTorch(false);
  nodes.forEach(function (n) {
    n.available = !n.gone; n.timer = 0;
    setNodeScale(n, 1, false);
  });
  apples.showAllWildApples();
  var mode = S.mode;
  Object.keys(S).forEach(function (key) { delete S[key]; });
  Object.assign(S, freshState());
  refreshToolBelt();
  refreshToolVisibility();
  S.mode = mode === "menu" ? "menu" : "playing";
  toggleBuild(false);
  minimap.toggleMap(false);
  document.body.classList.remove("menuOpen");
  $("endOverlay").classList.remove("open");
  $("coldVin").style.opacity = 0;
  $("warn").classList.remove("show");
  forestStreamer.update(S.px, S.pz, true);
  felling.deadwood.update(S.px, S.pz, true);
  updateChunkVisibility(S.px, S.pz);
  refreshLocalGround(S.px, S.pz);
  refreshHUD();
}

var leavingPage = false;   // blocks the unload autosave after a restart
function startGame() {
  if (!islandReady) return;
  initAudio();
  if (typeof (session && session.mpSetName) === "function") {
    var nameInput = $("playerNameInput");
    if (nameInput && nameInput.value.trim()) session.mpSetName(nameInput.value, true);
  }
  if (S.mode === "menu") {
    S.mode = "playing";
    document.body.classList.remove("menuOpen");
    $("menuOverlay").classList.remove("open");
    toast(saving.saveLoaded
      ? "Willkommen zurück! Dein Spielstand ist geladen — Tag " + S.day + " auf der Insel."
      : "Willkommen! Zum Testen hast du alle Werkzeuge am Gürtel (Axt 1, Schaufel 2, Hammer 3, Angel 4, Messer 5, Säge 6, Bogen 7, Speer 8, Sichel 9, Handschaufel, Machete, Bandsäge, Hacke und Sense mit Q) und je 5 Stück von den bekannten Sachen im Inventar (Taste I). Seltene Funde musst du erst entdecken. Mit M öffnest du die Inselkarte, mit L dein Logbuch.");
    saving.saveGame("action");
    if (saving.saveLoaded) saving.flashSaveNote("✓ Spielstand geladen");
  }
  refreshHUD();
}

var saving = IA.SaveGame.create({
  clamp, saveRepository, get existingSave() { return existingSave; }, set existingSave(value) { existingSave = value; }, config, terrain,
  waterDepthAt, groundH, scene, get trenchView() { return trenchView; }, waterLook, hammerRocks, updateHammerRock, writeEntry, updateChunkVisibility,
  forestStreamer, treeRegistry, isTreeFruit, reedBeds, boulders, updateBoulderVisual, refreshLocalGround, tallGrass, tallGrassView,
  refreshToolVisibility, seaLife, pondLife, forage, ITEMS, nodes, setNodeScale, vineRocks, rockArches, trenches, riverCourses,
  get riverView() { return riverView; }, raisedFloorAt, get crags() { return crags; }, places, SIGHTS, S, get campfires() { return campfires; },
  get huts() { return huts; }, get mats() { return mats; }, get beds() { return beds; }, get holes() { return holes; },
  get wells() { return wells; }, get cabinets() { return cabinets; }, get fishTraps() { return fishTraps; }, workshops, everyBuilding, parts, hunt,
  buildCampfire: home.buildCampfire, buildHut: home.buildHut, hutGroundAt: home.hutGroundAt, standingHeight: home.standingHeight,
  buildMat: home.buildMat, buildBed: home.buildBed, buildWell: home.buildWell, buildFishTrap: home.buildFishTrap,
  refreshFishTrapVisual: home.refreshFishTrapVisual, buildCabinet: home.buildCabinet, buildChest: home.buildChest, saveStorage, storagesOf,
  BUILDINGS, TOOLS, TOOL_ORDER, refreshToolBelt, knownItems, syncDiscoveries, syncSwimTool, get craftQueue() { return crafting.craftQueue; },
  set craftQueue(value) { crafting.craftQueue = value; }, get activeBuild() { return crafting.activeBuild; }, queuedCraft: crafting.queuedCraft,
  refundCost: crafting.refundCost, updateConstructionVisual: crafting.updateConstructionVisual, startLargeBuild: crafting.startLargeBuild,
  refreshCraftPanel: crafting.refreshCraftPanel, toast, MAP_RANGE: minimap.MAP_RANGE, get mineSpots() { return mineSpots; },
  set mineSpots(value) { mineSpots = value; }, refreshAllCracks, get pruneCuts() { return pruneCuts; }, set pruneCuts(value) { pruneCuts = value; },
  get projectiles() { return hunting.projectiles; }, set projectiles(value) { hunting.projectiles = value; },
  get thrownSpear() { return hunting.thrownSpear; }, set thrownSpear(value) { hunting.thrownSpear = value; }, projectileMesh: hunting.projectileMesh,
  isNight, palmNuts, appleCrop: apples.appleCrop, isPlantedAppleHole: apples.isPlantedAppleHole, plantedAppleTree: apples.plantedAppleTree,
  appleKeyOf: apples.appleKeyOf, appleCapacity: apples.appleCapacity, showApples: apples.showApples, showAllWildApples: apples.showAllWildApples,
  serializeFallenApples: apples.serializeFallenApples, restoreFallenApples: apples.restoreFallenApples, TORCH_SECONDS, setTorch, absHours,
  barkCuts: felling.barkCuts, get deadwoodCut() { return felling.deadwoodCut; }, set deadwoodCut(value) { felling.deadwoodCut = value; },
  deadwood: felling.deadwood, setTreeVisible: felling.setTreeVisible, layFelledTree: felling.layFelledTree, windfallKind: felling.windfallKind,
  refreshBarkPatch: felling.refreshBarkPatch, showReeds, farm, regrowCheck, pitWaterAmount: pits.pitWaterAmount, buildHole: pits.buildHole,
  updatePlanted: pits.updatePlanted, clearStreamBeds: pits.clearStreamBeds, leadRivers: pits.leadRivers, forgetRivers: pits.forgetRivers,
  showTrenches: pits.showTrenches, cleanupOverlappingPits: pits.cleanupOverlappingPits, resetGame, get leavingPage() { return leavingPage; },
  set leavingPage(value) { leavingPage = value; }, get input() { return input; }, get camDist() { return camDist; },
  set camDist(value) { camDist = value; }, get SWIM_ENTER_DEPTH() { return SWIM_ENTER_DEPTH; }, get climbing() { return climbing; },
  get ownEyes() { return ownEyes; }, get session() { return session; }
});
/* ================= Restart =================
   The restart button sits at the top right. It always asks for
   confirmation first; cancelling leaves the running game untouched. */
var restartDialogOpen = false;
function openRestartDialog() {
  /* Restarting would delete the save or desync the shared world;
     in multiplayer, leave the room first. */
  if (session && session.mp && session.mp.role) {
    toast(session.mp.role === "guest"
      ? "Als Gast kannst du nicht neu starten — dein eigener Spielstand bleibt, wie er ist. Trenne die Verbindung im Multiplayer-Dialog, um zurückzukehren."
      : "Im Multiplayer kannst du nicht neu starten. Beende zuerst das Multiplayer-Spiel im Multiplayer-Dialog.");
    return;
  }
  /* Show the confirmation first: closing the other dialogs must never
     be able to keep it from appearing. */
  restartDialogOpen = true;
  $("restartOverlay").classList.add("open");
  closeOtherDialogs("restart");
  dialogsChanged();
  $("btnRestartCancel").focus();
}
function closeRestartDialog() {
  restartDialogOpen = false;
  $("restartOverlay").classList.remove("open");
  dialogsChanged();
}
async function confirmRestart() {
  closeRestartDialog();
  saving.clearSave();
  showLoading(35, "Neue Insel wird aufgebaut …");
  await loadStep(55, "Alles wird zurückgesetzt …");
  resetGame();
  await loadStep(100, "Bereit!");
  hideLoading();
  S.mode = "playing";
  document.body.classList.remove("menuOpen");
  $("menuOverlay").classList.remove("open");
  $("endOverlay").classList.remove("open");
  saving.refreshSaveMenu(null);
  saving.saveGame("action");
  toast("Neuer Versuch. Die Kokosnuss wartet schon — und deine Axt ist am Gürtel.");
  saving.flashSaveNote("Spielstand gelöscht");
}
$("btnRestart").addEventListener("click", function () { openRestartDialog(); initAudio(); });
$("btnRestartCancel").addEventListener("click", closeRestartDialog);
$("btnRestartConfirm").addEventListener("click", confirmRestart);
$("restartOverlay").addEventListener("click", function (e) {
  if (e.target === $("restartOverlay")) closeRestartDialog();
});
$("btnResetSave").addEventListener("click", openRestartDialog);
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
  holdState, holdPress, holdRelease, armHold, clamp, camera, renderer, get softwareRenderer() { return softwareRenderer; }, isBound, atmosphere,
  hungerBy, updateChunkVisibility, refreshLocalGround, player, setInputMode, places, S, parts, TOOLS, TOOL_ORDER, initAudio, noiseBurst,
  sfx, get helpOpen() { return helpOpen; }, toggleHelp, get settingsOpen() { return settingsOpen; }, get bindingCapture() { return bindingCapture; },
  captureBinding, toggleSettings, toggleInventory, toggleLogbook, costText, inDeepWater, equipTool, toast,
  openBuildTab: buildMenu.openBuildTab, pickBuildEntry: buildMenu.pickBuildEntry, runBuildEntry: buildMenu.runBuildEntry,
  get siting() { return siting; }, stopPlacing, takeTool,
  drawMinimap: minimap.drawMinimap, toggleMap: minimap.toggleMap, zoomMap: minimap.zoomMap, get minimap() { return minimap; }, setWaypoint: minimap.setWaypoint, mapClick: minimap.mapClick, refreshHUD,
  bowAim: hunting.bowAim, bowDrawing: hunting.bowDrawing, canBowAim: hunting.canBowAim, startBowDraw: hunting.startBowDraw,
  cancelBowDraw: hunting.cancelBowDraw, releaseBowDraw: hunting.releaseBowDraw, eat, closeFind, findOpen, toggleTorch,
  endFishing: angling.endFishing, MOVES, get playerAction() { return playerAction; }, set playerAction(value) { playerAction = value; },
  toggleBuild, get openCabinet() { return openCabinet; }, closeStorage, footing, get menuChoices() { return menus.menuChoices; },
  choiceMenuOpen: menus.choiceMenuOpen, openActionMenu: menus.openActionMenu, closeChoiceMenu: menus.closeChoiceMenu, interact, startGame,
  get restartDialogOpen() { return restartDialogOpen; }, openRestartDialog, closeRestartDialog, get camDist() { return camDist; },
  set camDist(value) { camDist = value; }, vesselAction, toggleRest, standUp, get climbing() { return climbing; }, get ownEyes() { return ownEyes; }
});
/* ================= Day / night ================= */
/* ================= Weather ================= */
var weatherModel = new IA.WeatherModel(), weatherNow = weatherModel.at(0);
var weatherView = IA.Weather.create(THREE, {
  quality: atmosphere.quality, ground: groundH, water: waterLevelAt,
  height: function () { return renderer.domElement.height; },
  thunder: function (delay, strength) { sfx.thunder(delay, strength); }
});
scene.add(weatherView.group);
var rainLight = new THREE.Color();
var windDir = { x: 0.92, z: 0.39 }, gustClock = 0;   // where the wind blows, like the rain
function updateWeather(dt) {
  weatherNow = weatherModel.at(absHours());
  if (S.mode === "playing") gustClock += dt;
  weatherNow.gust = IA.WindRules.gust(weatherNow, gustClock);
  if (!weatherNow.storm) S.announced.wind = false;
  var wind = weatherNow.wind, blow = wind + weatherNow.gust * 0.6, hut = home.playerInHut();
  windTime.value += dt * (0.75 + blow * 1.1);
  windForce.value = 0.55 + blow * 1.9;
  rainLight.copy(atmosphere.hemi.color).multiplyScalar(0.32 + atmosphere.hemi.intensity * 0.42);
  var room = !hut && places.inside(S.px, S.pz, S.py), cover = null;
  if (room && room.place) {
    var rock = room.field.bounds, half = -rock.z0 / 2 + 0.5, mid = room.field.toWorld(0, -half);
    cover = { x: mid.x, z: mid.z, rot: room.place.rot, w: Math.max(rock.x1, -rock.x0), d: half, top: room.place.h + rock.y1 };
  } else if (room) cover = parts.dryBox(S.px, S.pz, S.py) || { x: S.px, z: S.pz, rot: 0, w: 3, d: 3, top: room.roof + 2.5 };
  weatherView.update(dt, weatherNow, camera, rainLight, cover || hut && {
    x: hut.x, z: hut.z, rot: hut.rot, w: hut.w / 2 + 0.5, d: hut.d / 2 + 0.5, top: hut.floorY + hut.wallH + hut.roofRise
  });
  weatherNow.flash = reducedMotion ? 0 : weatherView.flash;
  atmosphere.weather = weatherNow;
  if (weatherSound) {
    var t = AC.currentTime, inside = room && room.place ? 0.05 + 0.3 * places.daylight() : hut || room || S.diving ? 0.35 : 1;
    weatherSound.rain.gain.setTargetAtTime(S.mode === "playing" ? weatherNow.rain * 0.34 * inside : 0, t, 0.6);
    weatherSound.tone.frequency.setTargetAtTime(hut || room ? 900 : S.diving ? 260 : 5200, t, 0.3);
    weatherSound.wind.gain.setTargetAtTime(S.mode === "playing" ? Math.max(0, blow - 0.3) * 0.34 * inside : 0, t, 0.5);
  }
}

var skyFrame = 0, canopyHere = 0;
function updateSky() {
  if (terrain.forestMaskAt && !((skyFrame = (skyFrame + 1) % 20))) canopyHere = S.diving ? 0 : terrain.forestMaskAt(S.px, S.pz);
  atmosphere.canopy += (canopyHere - atmosphere.canopy) * 0.02;
  atmosphere.update(S.hour, S.px, S.py, S.pz, camera, performance.now() / 1000);
  starPoints.position.copy(camera.position);
  starMat.opacity = Math.max(0, atmosphere.night * 1.4 - 0.5) * (1 - weatherNow.cloud);
  if (lighthouseBeam) {
    lighthouseBeam.visible = isNight();
    lighthouseBeam.rotation.y = performance.now() * 0.00035;
    lighthouseLamp.material.color.setHex(isNight() ? 0xfff3c0 : 0xffe9a8);
  }
}

/* ================= Update ================= */
/* Default camera distance: the next closer zoom step (11.5 - 1.4)
   is the default now; the 1.4 m wheel steps and the saved distance
   of an existing game stay as they were. */
var camDist = 10.1;
var hudTimer = 0, chirpTimer = 4, chunkTimer = 0, landmarkTimer = 0, saveTimer = 8, plantedTimer = 2;

/* ================= Swimming and wading =================
   The state depends only on the actual water depth at the player's
   feet, never on mere proximity to a river: below chest depth
   (about 1.3 m for this character) the player wades upright, and
   only chest-deep water switches to swimming. A small hysteresis
   band keeps the state from flickering at the threshold. */
var SWIM_ENTER_DEPTH = 1.32;
var SWIM_EXIT_DEPTH = 1.18;
function updateSwimState(depth) {
  var wasSwimming = !!S.swimming;
  S.swimming = S.swimming ? depth > SWIM_EXIT_DEPTH
                           : depth > SWIM_ENTER_DEPTH;
  S.wading = !S.swimming && depth > 0.25;
  S.waterDepth = depth;
  /* Deep water stows the tool, wading out re-equips it. Diving only
     happens while swimming, so this one transition covers both. */
  if (S.swimming !== wasSwimming) syncSwimTool();
}

/* ================= Drinking and vessel =================
   Fresh water: river, lake and well. Seawater does not quench thirst,
   but the hint about that is attempt-only (IA.DrinkRules): approaching,
   wading, swimming or diving in the sea never shows it. It appears
   once per explicit drink attempt - selecting the neutral context
   "Trinken" action (E / action button) or trying to drink/fill via
   the vessel action (R, inventory, build panel) with an empty vessel. */
function freshWaterNear() {
  var i, d;
  var pool = places.poolNear(S.px, S.pz, S.py);
  if (pool) return { kind: "water", label: "am Höhlensee", x: S.px, z: S.pz };
  if (places.caveAt(S.px, S.pz, S.py) || logBridges.some(function (b) { return b.floorAt(S.px, S.pz, S.py) !== null; })) return null;
  for (i = 0; i < wells.length; i++) {
    d = Math.hypot(wells[i].x - S.px, wells[i].z - S.pz);
    if (d < 3.6) return { kind: "well", label: "am Brunnen", x: wells[i].x, z: wells[i].z };
  }
  /* A seep pit is fresh water too, but only a few sips (see
     drinkDirect/fillVessel); a built well stays unlimited. */
  for (i = 0; i < holes.length; i++) {
    if (holes[i].water == null) continue;
    d = Math.hypot(holes[i].x - S.px, holes[i].z - S.pz);
    if (d < 3.4) return { kind: "seep", label: "am Wasserloch",
      hole: holes[i], x: holes[i].x, z: holes[i].z };
  }
  var gH = groundH(S.px, S.pz);
  var wl = waterLevelAt(S.px, S.pz);
  if (wl > 0.3 && wl - gH > 0.18) {
    return { kind: "water", label: "im Wasser", x: S.px, z: S.pz };
  }
  if (trenches.wetNear(S.px, S.pz, 1.8) || riverCourses.inStream(S.px, S.pz, 1.5)) return { kind: "water", label: "am Graben", x: S.px, z: S.pz };
  var ri = riverInfo(S.px, S.pz);
  if (ri && !ri.dry && ri.bed > 0.35 && ri.dist < 15 && gH < ri.bed + 2.7 && (!riverCourses.changed || terrain.riverSurface.flowsNear(S.px, S.pz, 6))) {
    return { kind: "river", label: "am Fluss", x: S.px, z: S.pz };
  }
  for (i = 0; i < LAKES.length; i++) {
    var lk = LAKES[i];
    d = Math.hypot(lk.x - S.px, lk.z - S.pz);
    if (d < lk.r * 0.97 + 8 && gH < lk.level + 2.6) {
      return { kind: "lake", label: "am See", x: S.px, z: S.pz };
    }
  }
  return null;
}
function saltWaterHere() {
  var gH = groundH(S.px, S.pz);
  /* Only when really in the sea (wading, swimming or diving), not
     just walking along the beach. Fresh water nearby (river mouth)
     is not excluded here; DrinkRules gives it precedence. */
  return waterLevelAt(S.px, S.pz) - gH > 0.15;
}
/* Measured drinking context for IA.DrinkRules. Pass the fresh-water
   source nearestInteract() already found to avoid measuring twice. */
function drinkContext(fresh) {
  return {
    fresh: fresh === undefined ? !!freshWaterNear() : !!fresh,
    salt: saltWaterHere(),
    swimming: !!S.swimming,
    diving: !!S.diving,
    resting: !!S.resting,
    vesselOwned: !!S.vessel.owned,
    vesselWater: S.vessel.water,
    thirst: S.thirst
  };
}
/* The seawater hint, shown once per explicit drink/fill attempt. */
function saltWaterHint() {
  toast("Salzwasser kannst du nicht trinken. Suche Fluss, See oder Brunnen.");
  sfx.denied();
}
function drinkDirect(src) {
  if (S.thirst > 96) { toast("Du bist nicht durstig."); return; }
  if (src && src.kind === "seep" && pits.pitWaterAmount(src.hole) < 1) {
    toast("Das Wasserloch ist fast leer — es füllt sich langsam wieder.");
    sfx.denied();
    return;
  }
  beginAction("scoop", src && (src.kind === "well" || src.kind === "seep")
    ? { x: src.x, z: src.z, r: 1.0, height: 0.75 } : null, function () {
    if (src && src.kind === "seep") {
      if (pits.pitWaterAmount(src.hole) < 1) return;
      src.hole.water -= 1;
      src.hole.visualKey = "";
      pits.refreshHoleVisual(src.hole);
    }
    S.thirst = clamp(S.thirst + 58, 0, 100);
    sfx.drink();
    toast(src && src.kind === "well"
      ? "Frisches Brunnenwasser — der Durst ist gelöscht."
      : src && src.kind === "seep"
        ? "Du trinkst aus dem Wasserloch. Der Durst ist gelöscht."
        : "Du trinkst kühles Frischwasser. Der Durst ist gelöscht.");
    refreshHUD();
    saving.saveGame("action");
  });
}
function fillVessel(src) {
  if (!S.vessel.owned) {
    toast("Du hast noch kein Trinkgefäß. Bastle eines aus 1 Kokosnuss (Taste B).");
    sfx.denied();
    return;
  }
  if (S.vessel.water >= 3) { toast("Dein Trinkgefäß ist schon voll (3/3)."); return; }
  if (src && src.kind === "seep" && pits.pitWaterAmount(src.hole) < 1) {
    toast("Das Wasserloch ist fast leer — es füllt sich langsam wieder.");
    sfx.denied();
    return;
  }
  beginAction("fill", null, function () {
    if (src && src.kind === "seep") {
      /* Only as many whole sips as the seep currently holds. */
      var sips = Math.min(3 - S.vessel.water,
        Math.floor(pits.pitWaterAmount(src.hole)));
      if (sips < 1) return;
      src.hole.water -= sips;
      src.hole.visualKey = "";
      pits.refreshHoleVisual(src.hole);
      S.vessel.water += sips;
    } else {
      S.vessel.water = 3;
    }
    sfx.splash();
    toast("Trinkgefäß gefüllt (" + S.vessel.water +
      "/3 Schluck). Unterwegs mit Taste R daraus trinken.");
    refreshHUD();
    saving.saveGame("action");
  });
}
function drinkFromVessel() {
  if (!S.vessel.owned) {
    toast("Du hast noch kein Trinkgefäß. Bastle eines aus 1 Kokosnuss (Taste B).");
    sfx.denied();
    return;
  }
  if (S.vessel.water <= 0) {
    toast("Dein Trinkgefäß ist leer. Fülle es an Fluss, See oder Brunnen (Taste R).");
    sfx.denied();
    return;
  }
  if (S.thirst > 96) { toast("Du bist nicht durstig."); return; }
  S.vessel.water--;
  S.thirst = clamp(S.thirst + 44, 0, 100);
  beginAction("drink");
  sfx.drink();
  toast("Ein Schluck aus dem Trinkgefäß. Noch " + S.vessel.water + "/3 übrig.");
  refreshHUD();
  saving.saveGame("action");
}
function vesselAction() {
  if (S.mode !== "playing" || S.sleeping) return;
  var outcome = IA.DrinkRules.vesselOutcome(drinkContext());
  if (outcome === "standUp") { standUp(); return; }
  if (outcome === "craftVessel") {
    if (S.inv.coconut >= 1) crafting.craftVessel();
    else {
      toggleBuild(true);
      toast("Für das Trinkgefäß brauchst du 1 Kokosnuss — ganz ohne Werkzeuge.");
    }
    return;
  }
  if (outcome === "fill") fillVessel(freshWaterNear());
  else if (outcome === "saltWater") saltWaterHint();
  else drinkFromVessel();
}

/* ================= Sitting down and resting ================= */
/* The way down or up: { t, leaving, asleep, from, to } or null. */
var restMove = null;
function sitDownAt(spot) {
  var on = spot && spot.ref && (spot.kind === "mat" || spot.kind === "bed"), x = S.px, z = S.pz;
  playerAction = null;
  if (input && input.stance) input.stance.reset();
  if (on) { x = spot.x; z = spot.z; }
  S.restingOn = spot ? spot.kind : "ground";
  S.restY = on ? (spot.ref.y != null ? spot.ref.y : groundH(x, z)) + (spot.kind === "bed" ? 0.88 : 0.09)
    : home.standingHeight(x, z, S.py);
  restMove = { t: 0, leaving: false, asleep: 0, fromX: S.px, fromZ: S.pz, fromY: S.py, x: x, z: z,
    face: S.face, turn: on ? IA.MathUtils.turn(S.face, spot.ref.rot) : 0 };
  S.resting = true;
  S.vy = 0; S.grounded = true; S.speedNow = 0;
  refreshHUD();
}
/** Player position while sitting down, sitting and getting up. */
function stepResting(dt) {
  var m = restMove;
  if (!S.resting) { restMove = null; return; }
  if (!m) m = restMove = { t: IA.PlayerAnimation.SIT_TIME, leaving: false, asleep: 0, fromX: S.px, fromZ: S.pz, fromY: S.py, x: S.px, z: S.pz, face: S.face, turn: 0 };
  m.t += dt;
  m.asleep = clamp(m.asleep + (S.sleeping ? dt / 1.2 : -dt * 4), 0, 1);
  var f = smooth(0.05, 1.05, m.t);
  if (m.leaving) f = smooth(0.35, IA.PlayerAnimation.STAND_TIME, m.t);
  S.px = lerp(m.fromX, m.x, f); S.pz = lerp(m.fromZ, m.z, f);
  S.py = lerp(m.fromY, m.leaving ? home.standingHeight(m.x, m.z, m.fromY) : S.restY, f);
  if (!m.leaving) S.face = m.face + m.turn * smooth(0, 0.9, m.t);
  if (m.leaving && m.t >= IA.PlayerAnimation.STAND_TIME) endResting();
}
function endResting() {
  if (!S.resting) return;
  S.resting = false; S.restingOn = null; restMove = null;
  S.py = home.standingHeight(S.px, S.pz, S.restY || 0);
  S.vy = 0; S.grounded = true;
  refreshHUD();
}
function toggleRest() {
  if (S.mode !== "playing" || S.sleeping || climbing.climb) return;
  if (S.resting) { standUp(); return; }
  if (S.swimming) { toast("Im Wasser kannst du dich nicht hinsetzen."); return; }
  if (!S.grounded) return;
  var spot = nearestSleepSpot();
  if (!(spot && (spot.kind === "mat" || spot.kind === "bed")) && groundSlope(S.px, S.pz) > 0.9 && !parts.deckAt(S.px, S.pz, S.py)) {
    toast("Hier ist es zu steil zum Hinsetzen. Suche dir einen flacheren Platz.");
    sfx.denied();
    return;
  }
  sitDownAt(spot);
  toast(S.restingOn === "bed" ? "Du sitzt auf dem Bett und erholst dich schnell."
    : S.restingOn === "mat" ? "Du sitzt auf der Matte und erholst dich."
    : "Du setzt dich hin und ruhst dich aus. Aufstehen mit Taste X.");
}
function standUp() {
  if (!S.resting || (restMove && restMove.leaving)) return;
  var x = S.px, z = S.pz;
  if (S.restingOn === "bed" || S.restingOn === "mat") {
    /* Stand up beside the mat/bed, not inside it. */
    var side = S.restingOn === "bed" ? 1.9 : 1.5;
    x += Math.cos(S.face) * side;
    z -= Math.sin(S.face) * side;
  }
  var early = restMove ? Math.max(0, 1 - restMove.t / IA.PlayerAnimation.SIT_TIME) : 0;
  restMove = { t: early * IA.PlayerAnimation.STAND_TIME, leaving: true, asleep: restMove ? restMove.asleep : 0, fromX: S.px, fromZ: S.pz, fromY: S.py, x: x, z: z };
}

/** Write markup only when it changed: the browser lays out every write again. */
var prompt = IA.InteractionPrompt.create({
  waterLevelAt, isBirch, forestStreamer, treeGrid, reedBeds, seaLife, forage, ITEMS, nodes, controlHeading, markerGoal, hideActionSector,
  updateActionSector, places, S, get holes() { return holes; }, workshops, parts, craftContext: home.craftContext,
  refreshFishTrapVisual: home.refreshFishTrapVisual, nearFishTrap: home.nearFishTrap, fishTrapSpot: home.fishTrapSpot, STORAGE_WORDS, TOOLS,
  nearCampfire: crafting.nearCampfire, partName, placingAction, sitingAction, get siting() { return siting; }, get mineSpots() { return mineSpots; }, rockFaceHere, pruneLeft,
  get thrownSpear() { return hunting.thrownSpear; }, bowAim: hunting.bowAim, nearestAnimal: hunting.nearestAnimal, GAME_NAMES: hunting.GAME_NAMES,
  gameAround: hunting.gameAround, huntAction: hunting.huntAction, stuckArrowNear: hunting.stuckArrowNear, nutsLeft,
  isPlantedAppleHole: apples.isPlantedAppleHole, plantedAppleTree: apples.plantedAppleTree, applesLeft: apples.applesLeft,
  appleReserve: apples.appleReserve, nearestFallenApple: apples.nearestFallenApple, frogAction, fishing: angling.fishing, castSpot: angling.castSpot,
  get openCabinet() { return openCabinet; }, nearestCabinet, absHours, nearestWindfall: felling.nearestWindfall,
  nearestBoulder: felling.nearestBoulder, barkStripsLeft: felling.barkStripsLeft, REED_REACH, tallGrassAhead, fieldAction, isGiantTree,
  holeAgeDays: pits.holeAgeDays, holeFruitInfo: pits.holeFruitInfo, holeFruitReady: pits.holeFruitReady, digSpot: pits.digSpot,
  digBlockReason: pits.digBlockReason, trenchAction: pits.trenchAction, choiceMenuOpen: menus.choiceMenuOpen, actionsHere: menus.actionsHere,
  nearestSleepSpot, freshWaterNear, drinkContext, get climbing() { return climbing; }
});
/* Trees and stones on the hill above do not matter down here. */
/* Walk to a spot in short steps, so no thin wall is ever jumped over. */
function moveInCave(toX, toZ) {
  var x = S.px, z = S.pz, steps = Math.max(1, Math.ceil(Math.hypot(toX - x, toZ - z) / 0.15)), dx = (toX - x) / steps, dz = (toZ - z) / steps;
  for (var i = 0; i < steps; i++) {
    var at = places.resolve(x + dx, z + dz, S.py, 0.42, input.stance.height);
    x = at.x; z = at.z;
  }
  return { x: x, z: z };
}
function movePlayer(toX, toZ, dt) {
  var x = S.px, z = S.pz, soft = null, depth = 0;
  /* Branches hold the player back the deeper they push into a bush. */
  if (places.inside(x, z, S.py) && places.caveAt(x, z, S.py)) return moveInCave(toX, toZ);
  var start = collisionGrid.resolve(x, z, 0.42, S.py), drag = 1 - 0.68 * start.depth;
  var dx = (toX - x) * drag, dz = (toZ - z) * drag;
  S.speedNow *= drag;
  var steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.18));
  for (var i = 0; i < steps; i++) {
    var at = collisionGrid.resolve(x + dx / steps, z + dz / steps, 0.42, S.py);
    if (at.depth > depth) { depth = at.depth; soft = at.soft; }
    at = forestStreamer.collide(at.x, at.z);
    at = home.collideHutWalls(at.x, at.z);
    at = places.resolve(at.x, at.z, S.py, 0.42, input.stance.height);
    at = vineRocks.resolve(at.x, at.z, S.py, 0.42);
    at = rockArches.resolve(at.x, at.z, S.py, 0.42, input.stance.height);
    at = crags.resolve(at.x, at.z, S.py, 0.42, input.stance.height, { x: x, z: z });
    logBridges.forEach(function (b) { at = b.resolve(at.x, at.z, S.py, 0.35, S.swimming ? 1.2 : 1.7); });
    x = at.x; z = at.z;
  }
  if (soft) brushBush(soft, depth, dt);
  return { x: x, z: z };
}
/* A bush the player pushes through shakes and rustles. */
var shakingBushes = new Set(), rustleTimer = 0;
function brushBush(bush, depth, dt) {
  bush.shake = Math.max(bush.shake || 0, 0.35 + 0.65 * depth);
  if (bush.entry) shakingBushes.add(bush);
  rustleTimer -= dt;
  if (rustleTimer <= 0) {
    rustleTimer = 0.20 + Math.random() * 0.16;
    noiseBurst(0.10 + Math.random() * 0.08, 2600 + Math.random() * 1400, 0.05 + 0.09 * depth);
  }
}
function updateBushes(dt, tNow) {
  shakingBushes.forEach(function (bush) {
    bush.shake = Math.max(0, bush.shake - dt * 2.2);
    var e = bush.entry, away = Math.atan2(e.x - S.px, e.z - S.pz);
    var push = bush.shake * e.sx * (0.10 + 0.05 * Math.sin(tNow * 23 + e.x));
    e.ox = Math.sin(away) * push; e.oz = Math.cos(away) * push;
    if (e.mesh) writeEntry(e, 1);
    if (!bush.shake) shakingBushes.delete(bush);
  });
}

/** Water, lava, weather, plants and animals: alive in the menu too. */
function animateWorld(dt, tNow) {
  waterLook.update(tNow, atmosphere);
  riverLook.wind.value.copy(weatherView.uniforms.uWind.value);
  riverView.update(tNow, camera, renderer.domElement.height);
  var lavaPulse = 0.86 + Math.sin(tNow * 2.3) * 0.14;
  lavaMats.forEach(function (m, idx) {
    m.color.setHex(idx % 2 ? 0xffc93e : 0xff6a1e).multiplyScalar(lavaPulse);
  });
  if (volcanoSmoke) volcanoSmoke.value = volcanoEmbers.value = tNow;
  birds.forEach(function (b) {
    var a = tNow * b.sp * Math.PI * 2 + b.ph;
    b.g.position.set(S.px + Math.cos(a) * b.r, S.py + b.h + Math.sin(tNow * 0.8 + b.ph) * 1.8, S.pz + Math.sin(a) * b.r);
    b.g.rotation.y = -a;
    var flap = Math.sin(tNow * 9 + b.ph * 3) * 0.65;
    b.lp.rotation.z = flap; b.rp.rotation.z = -flap;
    b.g.visible = !isNight();
  });
  updateWeather(dt);
  seaRocks.userData.update(tNow);
  updateButterflies(dt, tNow);
  seaLife.setNowHours(absHours());
  forage.setNowHours(absHours());
  forage.update(dt, tNow, { x: S.px, z: S.pz });
  seaLife.update(dt, tNow, {
    x: S.px, y: S.py, z: S.pz, face: S.face,
    swimming: S.swimming, diving: S.diving
  });
  pondLife.update(dt, { x: S.px, z: S.pz, speed: S.speedNow, noise: input.stance.noise }, S.hour, absHours());
  wildlife.update(dt, tNow, {
    x: S.px, y: S.py, z: S.pz, speed: S.speedNow, swimming: S.swimming,
    /* Tall grass hides whoever keeps low in it. */
    noise: input.stance.noise * (input.stance.low > 0.8 && grassHold > 0.3 ? 0.65 : 1)
  });
}
var shakingTrees = new Set(), shakingBoulders = new Set();
/** Trees shake briefly after an axe hit. */
function shakeTrees(dt, tNow) {
  shakingTrees.forEach(function (shTree) {
    if (!shTree.shake || shTree.felled) { shakingTrees.delete(shTree); return; }
    /* An axe hit shudders briefly; a shaken apple tree (shakeAmp)
       sways longer and stronger, crown and apples most, trunk least,
       so the whole tree moves as one piece. */
    var amp = shTree.shakeAmp || 1;
    shTree.shake = Math.max(0, shTree.shake - dt * (amp > 1 ? 1.5 : 2.4));
    var sway = Math.min(1, shTree.shake) * amp;
    var shakeOff = Math.sin(tNow * 34 + shTree.id) * 0.055 * shTree.s * sway;
    var shakeOffZ = Math.cos(tNow * 29 + shTree.id * 1.7) * 0.04 * shTree.s * sway;
    shTree.entries.forEach(function (e) {
      var part = e.part === "trunk" || e.part === "palmTrunk" ? 0.35
        : e.part === "branch" ? 0.7 : 1;
      e.ox = shakeOff * part;
      e.oz = shakeOffZ * part;
      if (e.mesh) writeEntry(e, 1);
    });
    if (shTree.shake === 0) {
      shTree.shakeAmp = 0;
      shTree.entries.forEach(function (e) {
        e.ox = 0; e.oz = 0;
        if (e.mesh) writeEntry(e, 1);
      });
      shakingTrees.delete(shTree);
    }
  });
  /* A shaken planted apple tree sways around its root. */
  apples.shakingHoles.forEach(function (hole) {
    if (!hole.shake || !hole.stageGroup) {
      if (hole.stageGroup) hole.stageGroup.rotation.set(0, 0, 0);
      apples.shakingHoles.delete(hole);
      return;
    }
    hole.shake = Math.max(0, hole.shake - dt * 1.5);
    var sway = Math.min(1, hole.shake);
    hole.stageGroup.rotation.z = Math.sin(tNow * 30 + hole.x) * 0.035 * sway;
    hole.stageGroup.rotation.x = Math.cos(tNow * 26 + hole.z) * 0.025 * sway;
    if (hole.shake === 0) {
      hole.stageGroup.rotation.set(0, 0, 0);
      apples.shakingHoles.delete(hole);
    }
  });
}
/** Roofs, cabinet doors and fires; boulders shudder after a hammer hit. */
function animateBuildings(dt, tNow) {
  /* Roof fades when standing inside a hut so the camera stays clear. */
  var insideHut = home.playerInHut();
  huts.forEach(function (h) {
    var target = h === insideHut ? 0.16 : 1;
    if (Math.abs(h.roofFade - target) > 0.01) {
      h.roofFade += (target - h.roofFade) * Math.min(1, dt * 7);
      h.roofMats.forEach(function (m) {
        m.opacity = h.roofFade;
        m.depthWrite = h.roofFade > 0.6;
      });
    }
  });
  /* Boulders shudder briefly after a hammer hit. */
  shakingBoulders.forEach(function (b) {
    if (!b.shake) { shakingBoulders.delete(b); return; }
    b.shake = Math.max(0, b.shake - dt * 3.2);
    var off = Math.sin(tNow * 46 + b.id) * 0.05 * b.shake;
    b.main.position.x = off;
    b.main.rotation.z = off * 0.35;
    if (b.shake === 0) { b.main.position.x = 0; b.main.rotation.z = 0; }
  });
  /* Cabinet doors swing open while its storage panel is shown. */
  cabinets.forEach(function (cab) {
    var target = cab === openCabinet ? 1 : 0;
    if (Math.abs(cab.doorOpen - target) > 0.005) {
      cab.doorOpen += (target - cab.doorOpen) * Math.min(1, dt * 6);
      if (cab.lid) { cab.lid.rotation.x = -cab.doorOpen * 1.75; return; }
      cab.doors[0].rotation.y = -cab.doorOpen * 1.85;
      cab.doors[1].rotation.y = cab.doorOpen * 1.85;
    }
  });
  /* Campfires: shader flames lean with the weather wind, sparks
     and smoke drift downwind, and the light flickers with the
     flames. Far fires are culled whole; sparks and smoke only
     burn near the player (see campfire-model.js). */
  var fireWeather = typeof weatherNow !== "undefined" && weatherNow
    ? weatherNow : { wind: 0.2, rain: 0 };
  var firePixelScale = renderer.domElement.height /
    (2 * Math.tan(camera.fov * Math.PI / 360));
  campfires.forEach(function (fire) {
    var fdx = fire.x - S.px, fdz = fire.z - S.pz;
    var dist2 = fdx * fdx + fdz * fdz;
    if (dist2 > 200 * 200) {
      fire.light.intensity = 0;
      fire.fire.group.visible = false;
      return;
    }
    fire.fire.group.visible = true;
    var flicker = fire.fire.update(dt, {
      wind: fireWeather.wind,
      windDir: { x: 0.87, z: 0.49 },
      night: atmosphere.night || 0,
      rain: fireWeather.rain,
      distance: Math.sqrt(dist2),
      pixelScale: firePixelScale
    });
    var nightBoost = isNight() ? 1.0 : 0.45;
    fire.light.intensity = 29 * flicker * nightBoost;
  });
  crafting.updateCooking(dt);
  workshops.update();
  home.updateFishTraps(dt);
}
/** Gathered things grow back after a while. */
var regrowWait = 0;
function regrowNodes(dt) {
  regrowWait += dt;
  if (regrowWait < 0.5) return;
  dt = regrowWait; regrowWait = 0;
  nodes.forEach(function (n) {
    if (n.available || n.tree && (n.tree.felled || n.tree.removed)) return;
    n.timer -= dt;
    /* Nothing grows through the floor of a house. */
    if (n.timer <= 0 && parts.near(n.x, n.z, 0.4)) n.timer = 60;
    else if (n.timer <= 0) {
      n.available = true;
      setNodeScale(n, 1, false);
    }
  });
}
/** Render only what is near the player; grass and forest follow. */
function refreshSurroundings(dt) {
  chunkTimer -= dt;
  if (chunkTimer <= 0) {
    chunkTimer = 0.45;
    updateChunkVisibility(camera.position.x, camera.position.z);
    updateBoulderVisibility(camera.position.x, camera.position.z);
    updateDistantDetail(camera.position.x, camera.position.z);
    felling.updateFelledVisibility(camera.position.x, camera.position.z);
    felling.deadwood.update(S.px, S.pz, false);
  }
  updateGrass();
  pits.updatePitCutouts(false);
  pits.runTrenches(dt);
  forestStreamer.step();
  followLocalGround(S.px, S.pz);
}
/** The chosen building, to see through, where it would stand; red where it cannot. */
var preview = null;
function showBuildSpot(dt) {
  if (!siting || S.mode !== "playing" || S.swimming || document.body.classList.contains("dialogOpen")) {
    if (preview) preview.ghost.dispose();
    preview = null;
    return;
  }
  var key = siting, spot = buildSpot(key), rot = spot.y != null ? spot.rot : Math.atan2(S.px - spot.x, S.pz - spot.z);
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
  preview.ghost.show(0.5, !spotValid(spot, key));
}
/** Time runs: one day takes 20 minutes. */
function advanceDay(dt) {
  var timeEvents = IA.TimeSystem.advance(S, dt);
  if (timeEvents.newDay) {
    pits.updatePlanted();
    regrowCheck();
  }
  if (timeEvents.survivedNight) {
    recordDiscovery("milestone", "night", "Erste Nacht überlebt");
    if (S.announced.won) toast("Guten Morgen! Tag " + S.day + " auf der Insel.");
    else if (campfires.length && (huts.length || parts.hasRoof())) winGame();
    else toast("Du hast die Nacht überlebt! Baue noch " + (!campfires.length ? "ein Lagerfeuer" : "ein Haus mit Dach") + ".");
  }
  if (!S.announced.dusk && S.hour >= 18.2 && S.hour < 19.2) {
    S.announced.dusk = true;
    toast(campfires.length
      ? "Es wird dunkel. Bleibe in der Nähe eines Feuers — oder baue dir gleich noch eines."
      : "Es wird dunkel — und du hast noch kein Lagerfeuer! Schnell Holz und Stein sammeln.");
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
        recordDiscovery("place", lm.name, lm.name);
        toast("Entdeckt: " + lm.name + "! (" + foundLandmarks() + "/" + SIGHTS.length + ") — im Logbuch eingetragen (L).");
        sfx.fanfare();
        refreshHUD();
        saving.saveGame("action");
      }
    });
  }
}
/** Where keys and joystick point: x to the right, z ahead. */
function wishedDirection() {
  var x = 0, z = 0;
  if (!S.sleeping && !openCabinet && !S.inventoryOpen && !S.logbookOpen && !findOpen() && !menus.choiceMenuOpen()) {
    if (held("forward") || input.keys.ArrowUp) z += 1;
    if (held("back") || input.keys.ArrowDown) z -= 1;
    if (held("right") || input.keys.ArrowRight) x += 1;
    if (held("left") || input.keys.ArrowLeft) x -= 1;
    x += input.joyVec.x + input.padVec.x; z -= input.joyVec.y + input.padVec.y;
  }
  return { x: x, z: z };
}
/** Jumping at a stone or trunk that is higher than the jump: the hands reach
    its edge once and pull the body up. */
var PULL_REACH = 1.35;
function pullUp(dirX, dirZ) {
  if (S.pulled || S.vy > 2.5) return;
  var edge = Math.max(-Infinity, collisionGrid.floorAt(S.px + dirX * 0.65, S.pz + dirZ * 0.65, Infinity) || -Infinity), rise = edge - S.py;
  if (rise < 0.4 || rise > PULL_REACH) return;
  S.vy = Math.sqrt(2 * 19 * (rise - 0.15));
  S.pulled = true;
  tire(3);
}
/** Movement by keys and joystick; tells what the player was up to. */
function walk(dt) {
  var wish = wishedDirection(), ix = wish.x, iz = wish.z;
  var ilen = Math.hypot(ix, iz);
  /* Work movements hold the player until they may be broken off. */
  var wantsToWalk = ilen > 0.05;
  if (playerAction && !MOVES[playerAction.type].upper) { stepAction(0, wantsToWalk); }
  if (playerAction && !MOVES[playerAction.type].upper) { ix = 0; iz = 0; ilen = 0; }
  if (ilen > 1) { ix /= ilen; iz /= ilen; ilen = 1; }
  if (S.resting && ilen > 0.05) { standUp(); ix = 0; iz = 0; ilen = 0; }
  input.stepStance(dt);
  /* Whoever starts to run gets up from a crouch; on the belly there is no running. */
  if (input.stance.want === 1 && ilen > 0.05 && sprintHeld()) input.getUp();
  var wantSprint = !(hunting && hunting.bowAim.draw.drawing) &&
    input.stance.low < 0.3 && (sprintHeld() || ilen > 0.92 && (input.joyPointer != null || Math.hypot(input.padVec.x, input.padVec.y) > 0.92));
  wadeThroughGrass(dt, ilen > 0.05, wantSprint);
  sinkIn(dt, ilen > 0.05);
  var sprint = wantSprint && !S.resting && S.stamina > 16 && S.thirst > 8 && IA.TallGrass.canSprint(grassHold) && footing.canSprint;
  if (wantSprint && ilen > 0.05 && !sprint && S.stamina <= 16 && !S.announced.stamina) {
    S.announced.stamina = true;
    toast("Du bist erschöpft und kannst nicht rennen. Ruhe dich aus oder setze dich hin (Taste X).");
  }
  if (S.stamina > 42) S.announced.stamina = false;
  /* On cave floors, stairs and decks the terrain does not count. */
  var onFloor = places.floorAt(S.px, S.pz, S.py) !== null || raisedFloorAt(S.px, S.pz, S.py) !== null || S.onStone;
  var gHeight = onFloor ? home.standingHeight(S.px, S.pz, S.py) : groundH(S.px, S.pz);
  var wLevel = waterLevelAt(S.px, S.pz);
  var depth = onFloor ? Math.min(waterDepthAt(S.px, S.pz), wLevel - gHeight) : waterDepthAt(S.px, S.pz);
  updateSwimState(depth);
  var speed = (sprint ? SPRINT_SPEED : WALK_SPEED) * ilen;
  if (S.resting) speed = 0;
  if (S.stamina < 18) speed *= 0.62;
  else if (S.thirst < 12) speed *= 0.85;
  if (S.swimming) speed *= S.diving ? 0.38 : 0.42;
  else if (S.wading) speed *= 0.58;
  /* The grass holds back in proportion to how thick it stands; mown paths are free. */
  speed *= IA.TallGrass.pace(grassHold) * input.stance.pace * footing.pace;
  /* A drawn bow is carried slowly and carefully. */
  if (hunting && hunting.bowAim.draw.drawing) speed *= 0.35;
  var force = S.resting ? 0 : windHold();
  S.speedNow = speed;

  if (ilen > 0.05) {
    var fwdX = -Math.sin(S.yaw), fwdZ = -Math.cos(S.yaw);
    var rightX = Math.cos(S.yaw), rightZ = -Math.sin(S.yaw);
    var mx = fwdX * iz + rightX * ix;
    var mz = fwdZ * iz + rightZ * ix;
    var ml = Math.hypot(mx, mz) || 1;
    mx /= ml; mz /= ml;
    if (force) S.speedNow = speed *= IA.WindRules.pace(force, mx * windDir.x + mz * windDir.z);
    /* Steep slopes slow the player. */
    var slopeAhead = 0;
    /* The hill above a cave mouth is no slope to climb: one walks into it. */
    if (!S.swimming && !onFloor && !places.caveAt(S.px + mx * 3, S.pz + mz * 3, S.py)) {
      slopeAhead = (groundH(S.px + mx * 3, S.pz + mz * 3) - gHeight) / 3;
      if (slopeAhead > 0.35) speed *= clamp(1 - (slopeAhead - 0.35) * 0.85, 0.18, 1);
      S.speedNow = speed;
    }
    /* A jump at walking pace ends on the stone or trunk below, a sprint
       carries across; from one stone to the next nothing holds back. */
    if (!S.grounded && !S.swimming && !sprint && !S.hopsOff && stoneFloorAt(S.px, S.pz, S.py) !== null) speed *= 0.12;
    var nx = S.px + mx * speed * dt;
    var nz = S.pz + mz * speed * dt;
    if (!S.swimming && S.grounded && slopeAhead > 1.55) {
      // Slide along the cliff contour: keep only the movement component
      // that does not climb the face, so ramps and ledges stay usable.
      var slopeVector = terrain.slopeVectorAt(S.px, S.pz);
      var gradientLength = Math.hypot(slopeVector.x, slopeVector.z) || 1;
      var uphillX = slopeVector.x / gradientLength;
      var uphillZ = slopeVector.z / gradientLength;
      var intoCliff = mx * uphillX + mz * uphillZ;
      if (intoCliff > 0) {
        var slideX = mx - uphillX * intoCliff;
        var slideZ = mz - uphillZ * intoCliff;
        var slideLength = Math.hypot(slideX, slideZ);
        if (slideLength < 0.18) {
          nx = S.px; nz = S.pz; speed = 0; S.speedNow = 0;
        } else {
          nx = S.px + slideX * speed * dt;
          nz = S.pz + slideZ * speed * dt;
        }
        if (!S.announced.cliff) {
          S.announced.cliff = true;
          toast("Zu steil zum Gehen. Suche einen Weg — oder klettere mit E, aber an nacktem Fels stürzt man leicht ab.");
          setTimeout(function () { S.announced.cliff = false; }, 9000);
        }
      }
    }
    var moved = movePlayer(nx, nz, dt);
    nx = moved.x; nz = moved.z;
    if (!S.grounded && !S.swimming) pullUp(mx, mz);
    /* The sea ends eventually: at most 85 units from the coast. */
    var rr = Math.hypot(nx, nz);
    var maxR = coastRadius(Math.atan2(nz, nx)) + 85;
    if (rr > maxR) { nx = nx / rr * maxR; nz = nz / rr * maxR; }
    S.px = nx; S.pz = nz;
    var targetFace = Math.atan2(mx, mz);
    var diff = IA.MathUtils.turn(S.face, targetFace);
    S.face += diff * Math.min(1, dt * 11);
    hungerBy(dt * (sprint ? 0.085 : 0.024));
    /* Stamina: walking drains slowly; sprinting, uphill and swimming faster. */
    var stamRate = sprint ? 2.7 : S.diving ? 2.6 : S.swimming ? 1.9 : 0.55;
    if (slopeAhead > 0.35) stamRate += 0.85;
    stamRate += footing.effort;
    tire(dt * stamRate);
  }
  if (force) blowAlong(IA.WindRules.drift(force, ilen > 0.05 || !S.grounded) * dt, dt);
  return { wants: wantsToWalk, sprint: sprint };
}
/** Force of the wind on the player, 0..1. */
function windHold() {
  if (!weatherNow.gust) return 0;
  return weatherNow.gust * input.stance.wind * IA.WindRules.exposure({
    inside: !!home.playerInHut() || !!places.inside(S.px, S.pz, S.py),
    diving: S.diving, swimming: S.swimming, woods: canopyHere
  });
}
/** The wind shoves the player, but never over an edge or up a slope:
    on terrain the uphill part of the gust is projected out, so only
    the contour and downhill share remains. On a built floor or stone
    the hillside underneath does not count, and in water there is no
    uphill to begin with. */
function blowAlong(way, dt) {
  if (way <= 0 || S.sleeping) return;
  var onFloor = places.floorAt(S.px, S.pz, S.py) !== null || raisedFloorAt(S.px, S.pz, S.py) !== null || S.onStone;
  var push = IA.WindRules.shove(way, windDir,
    S.swimming || onFloor ? null : terrain.slopeVectorAt(S.px, S.pz));
  if (!push.x && !push.z) return;   // blowing straight uphill: nobody moves
  var x = S.px + push.x, z = S.pz + push.z;
  if (S.grounded && !S.swimming) {
    var len = Math.hypot(push.x, push.z);
    var ahead = home.standingHeight(S.px + push.x / len * 0.8, S.pz + push.z / len * 0.8, S.py) - S.py;
    if (Math.abs(ahead) > 0.7 || waterDepthAt(x, z) > waterDepthAt(S.px, S.pz) && waterDepthAt(x, z) > 0.4) return;
  }
  var pace = S.speedNow, to = movePlayer(x, z, dt);
  S.speedNow = pace;
  S.px = to.x; S.pz = to.z;
  if (!S.announced.wind) {
    S.announced.wind = true;
    toast("Sturmböen! Gegen den Wind kommst du langsamer voran. Im Wald und unter einem Dach bist du geschützt.");
  }
}
/** Gravity, ground, swimming and diving. True after a deadly fall. */
function settleBody(dt, tNow) {
  var fatalFall = false;
  landedWith = 0;
  var gHeight = home.standingHeight(S.px, S.pz, S.py), stoneTop = stoneFloorAt(S.px, S.pz, S.py);
  var wLevel = waterLevelAt(S.px, S.pz);
  // A hut floor above the water keeps the player dry inside.
  var depth = Math.min(waterDepthAt(S.px, S.pz), wLevel - gHeight);
  updateSwimState(depth);
  var floorY = S.swimming ? wLevel - 0.95 : gHeight;
  if (S.grounded || S.swimming) climbing.fallFrom = null;
  if (S.resting) {
    S.vy = 0; S.grounded = true; S.swimming = false; S.wading = false;
    S.diving = false; S.breath = 100;
    if (S.tools.stowed) syncSwimTool();
  } else if (!S.grounded) {
    S.vy -= 19 * dt;
    S.py += S.vy * dt;
    /* Sliding down the side of a stone or trunk, not into it. */
    if (S.vy < 0 && !S.swimming) {
      var beside = movePlayer(S.px, S.pz, dt);
      S.px = beside.x; S.pz = beside.z;
    }
    var ceiling = S.vy > 0 ? places.boxes.ceilingAt(S.px, S.pz, S.py + 0.9) : null;
    if (ceiling !== null && S.py + 1.72 > ceiling) { S.py = ceiling - 1.72; S.vy = 0; }
    if (S.py <= floorY) {
      var impact = -S.vy;
      S.py = floorY; S.vy = 0; S.grounded = true;
      landedWith = impact;
      noiseBurst(0.07, 320, 0.12);
      if (!S.swimming && climbing.fallFrom !== null) fatalFall = climbing.climbHurt(climbing.fallFrom - S.py);
      else if (!S.swimming && impact > 14) {
        var fallDamage = Math.min(45, (impact - 14) * 2.6);
        S.health = clamp(S.health - fallDamage, 0, 100);
        fatalFall = S.health <= 0;
        toast("Harter Sturz! Du hast dir wehgetan — Kliffs sind gefährlich.");
        sfx.denied();
        refreshHUD();
      }
    }
  } else if (S.swimming) {
    /* Diving: C / Ctrl (or the touch button) swims down, Space (or
       the rise button) swims up; otherwise gentle buoyancy returns
       the player to the surface. Breath drains while the head is
       under water and refills at the surface; empty breath forces
       surfacing and hurts until the player can breathe again. */
    var diveHeld = !!(held("crouch") || input.keys.ControlLeft || input.keys.ControlRight || input.diveTouch);
    var riseHeld = !!(held("jump") || input.riseTouch || S.risePulse > 0);
    if (S.risePulse > 0) S.risePulse -= dt;
    var minY = gHeight + 0.35;
    var targetVy;
    if (S.breath <= 0) targetVy = 2.3;
    else if (diveHeld && depth > 1.55) targetVy = -1.75;
    else if (riseHeld) targetVy = 2.05;
    else if (S.diving) targetVy = 0.38;
    else targetVy = 0;
    S.vy += (targetVy - S.vy) * Math.min(1, dt * 5);
    S.py += S.vy * dt;
    if (!diveHeld && S.py >= floorY - 0.03) {
      S.py = floorY + Math.sin(tNow * 2.1) * 0.07;
      S.vy = 0;
    }
    /* Never clamp above the surface: in the exit band the bed is
       closer than minY, and the old clamp lifted the body into the
       air over the bank while still in the swim pose. */
    S.py = Math.min(Math.max(S.py, Math.min(minY, floorY + 0.05)), floorY + 0.05);
    /* Decks and piers are a ceiling for a diver below. */
    var above = places.boxes.ceilingAt(S.px, S.pz, S.py + 0.5);
    if (above !== null && above < wLevel + 0.6) S.py = Math.max(minY, Math.min(S.py, above - 1.6));
    var wasDiving = S.diving;
    S.diving = S.py < wLevel - 1.28 && depth > 1.55;
    if (S.diving && !wasDiving) sfx.splash();
    if (S.diving) {
      S.breath = clamp(S.breath - dt * 100 / IA.SeaLifeRules.breathSeconds(), 0, 100);
      if (S.breath <= 0) {
        S.health = clamp(S.health - dt * 2.4, 0, 100);
        if (!S.announced.breath) {
          S.announced.breath = true;
          toast("Dir geht die Luft aus! Schnell auftauchen!");
        }
      }
    } else {
      S.breath = clamp(S.breath + dt * 34, 0, 100);
      if (S.breath > 40) S.announced.breath = false;
    }
  } else if (gHeight < S.py - (S.onStone ? 0.3 : 1.35) && !home.playerInHut()) {
    // Walked off a ledge or cliff edge: fall instead of snapping down.
    S.grounded = false;
    S.vy = Math.min(S.vy, -0.5);
    S.onStone = false;
  } else {
    /* Stepping onto a stone takes a moment. */
    var onStone = !S.swimming && stoneTop !== null && stoneTop >= gHeight - 0.01 && stoneTop > groundH(S.px, S.pz) + 0.05;
    S.py = onStone ? Math.min(gHeight, S.py + dt * 3.6) : gHeight;
    S.onStone = onStone;
    S.diving = false;
    S.breath = clamp(S.breath + dt * 40, 0, 100);
  }
  return fatalFall;
}
/** Hunger, thirst, cold and what the player is told about it. */
function survive(dt, sprint) {
  // Survival rules live in SurvivalSystem; this layer only presents them.
  var nearFire = false;
  for (var fi = 0; fi < campfires.length; fi++) {
    if (Math.hypot(campfires[fi].x - S.px, campfires[fi].z - S.pz) < 9) { nearFire = true; break; }
  }
  nearFire = nearFire || workshops.warms(7);
  var survivalFlags = IA.SurvivalSystem.tick(S, dt, {
    sprinting: sprint,
    nearFire: nearFire,
    climbing: !!climbing.climb && !climbing.climb.resting,
    sheltered: !!home.playerInHut() || !!parts.roofed(S.px, S.pz, S.py) || !!places.inside(S.px, S.pz, S.py) || S.torch > 0
  });
  if (survivalFlags.starving) toast("Du verhungerst! Iss etwas, schnell!");
  if (survivalFlags.thirsty) toast("Du verdurstest! Trinke an Fluss, See oder Brunnen!");
  if (survivalFlags.mustStandUp && S.resting && !S.sleeping && !(restMove && restMove.leaving)) {
    standUp();
    toast("Du stehst wieder auf — so kannst du dich nicht erholen.");
  }
}
/** The most urgent need as a line on the screen. */
function showWarning() {
  $("coldVin").style.opacity = S.cold ? 1 : 0;
  var warn = $("warn"), text =
    S.diving && S.breath < 38 ? "Luft wird knapp — mit Leertaste auftauchen!" :
    S.cold ? "Dir ist kalt! Baue ein Lagerfeuer (B) oder gehe unter ein Dach." :
    S.thirst < 18 ? "Du hast großen Durst! Trinke an Fluss, See oder Brunnen." :
    S.hunger < 18 ? "Du hast einen Riesenhunger!" :
    S.stamina < 15 ? "Du bist erschöpft — ruhe dich aus oder setze dich hin (X)." : "";
  if (text) prompt.setHtml(warn, text);
  warn.classList.toggle("show", !!text);
}
function deathReason(fell) {
  if (fell) return "Der Sturz war zu tief. Suche an Kliffs lieber einen Weg oder eine Rampe, statt zu springen.";
  if (S.hunger <= 0) return "Der Hunger war stärker. Sammle beim nächsten Mal gleich am Anfang genug Kokosnüsse und Beeren — und iss rechtzeitig.";
  if (S.thirst <= 0) return "Der Durst war stärker. Trinke an Flüssen, Seen oder an deinem Brunnen — und nimm ein gefülltes Trinkgefäß mit.";
  if (S.breath <= 0 && S.diving) return "Unter Wasser ist dir die Luft ausgegangen. Tauche rechtzeitig mit der Leertaste auf.";
  return "Die kalte Nacht hat dich erwischt. Ein Lagerfeuer hält dich warm, und unter einem Dach schläfst du sicher bis zum Morgen.";
}
var climbing = IA.PlayerClimbing.create(THREE, {
  clamp, lerp, smooth, config, waterDepthAt, groundH, scene, tire, hungerBy, TRUNK_SHAPES, trunkBend, trunkRadius, forestStreamer, treeRegistry,
  player, vineRocks, raisedFloorAt, get crags() { return crags; }, controlHeading, places, S, get holes() { return holes; },
  standingHeight: home.standingHeight, noiseBurst, sfx, ICONS, syncSwimTool, toast, refreshHUD, bumpChip, nutsLeft, pickNut,
  isPlantedAppleHole: apples.isPlantedAppleHole, plantedAppleTree: apples.plantedAppleTree, appleKeyOf: apples.appleKeyOf,
  applesLeft: apples.applesLeft, pickAllApples: apples.pickAllApples, get playerAction() { return playerAction; },
  set playerAction(value) { playerAction = value; }, absHours, felledKey: felling.felledKey, treePartsOf: felling.treePartsOf,
  choiceMenuOpen: menus.choiceMenuOpen, openChoiceMenu: menus.openChoiceMenu, menuChoiceButton: menus.menuChoiceButton, saveGame: saving.saveGame,
  get weatherNow() { return weatherNow; }, movePlayer, wishedDirection, get landedWith() { return landedWith; },
  set landedWith(value) { landedWith = value; }, get session() { return session; }
});
/** Puts the figure where the player is; on a wall it leans with the rock. */
function showPlayer() {
  var lean = 0;
  if (climbing.climb) footing.reset();
  player.position.set(S.px, S.py - footing.sink, S.pz);
  if (climbing.climb && !climbing.climb.fall) {
    lean = climbing.climb.surface.at().lean * (climbing.climb.done ? 1 - smooth(0.2, 0.8, climbing.climb.done.t) : 1);
    if (climbing.climb.t < climbing.climb.reach) player.position.lerpVectors(climbing.climb.from, player.position, smooth(0, climbing.climb.reach, climbing.climb.t));
  }
  player.rotation.set(lean, S.face, 0, "YXZ");
}
function update(dt, tNow) {
  input.pollGamepad(dt);
  /* The environment is always alive. */
  animateWorld(dt, tNow);
  session.mpTick(dt, tNow);
  if (S.mode === "playing") angling.updateFishing(dt, tNow);
  felling.updateStorm(dt);
  felling.updateFelledTrees(dt);
  hunting.updateBowAim(dt, tNow);
  hunting.updateProjectiles(dt);
  updateBushes(dt, tNow);
  updateBursts(dt);
  shakeTrees(dt, tNow);
  apples.updateFallenApples(dt);
  plantedTimer -= dt;
  if (plantedTimer <= 0) {
    plantedTimer = 2.5;
    pits.updatePlanted();
    regrowCheck();
    climbing.checkTreeGear();
  }
  animateBuildings(dt, tNow);
  regrowNodes(dt);
  refreshSurroundings(dt);
  pits.growPit(dt);
  fadeMarker(dt, tNow); fadeSector(dt); updateAimDot();
  showBuildSpot(dt);
  if (S.mode === "menu") {
    if (!reducedMotion) S.menuAngle += dt * 0.045;
    var view = menuView(), eye = IA.MenuView.place(view, view.at, Math.sin(S.menuAngle), menuTop);
    camera.position.set(eye.x, eye.y, eye.z);
    camera.lookAt(view.at.x - view.x * 60, view.at.y + 4.5, view.at.z - view.z * 60);
    player.position.set(S.px, S.py, S.pz);
    player.rotation.y = S.face;
    animatePlayer(dt, tNow);
    updateSky();
    return;
  }
  if (S.mode !== "playing") {
    orbitCam(dt, tNow, true);
    updateSky();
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
  else {
    moving = walk(dt);
    stepAction(dt, moving.wants);
    stepResting(dt);
    fatalFall = settleBody(dt, tNow);
  }
  showPlayer();
  animatePlayer(dt, tNow);

  if (!S.sleeping) survive(dt, moving.sprint);
  showWarning();
  if (!S.sleeping && S.health <= 0) {
    S.health = 0;
    loseGame(deathReason(fatalFall));
  }

  /* Birds. */
  chirpTimer -= dt;
  if (chirpTimer <= 0) {
    chirpTimer = 3 + Math.random() * 7;
    if (!isNight() && AC) sfx.chirp();
  }

  places.update(S.px, S.py, S.pz, dt);
  oldPathsView.update(S.px, S.pz);
  lookAtParts(dt);
  updateTorch(dt, tNow);
  prompt.nearestInteract();
  stepHoldAction(moving.wants);
  orbitCam(dt, tNow, false);
  updateSky();
  var camWater = waterLevelAt(camera.position.x, camera.position.z);
  var underF = clamp((camWater - camera.position.y) / 1.4, 0, 1);
  var underEl = $("underwater");
  /* Only a stand-in where the water is not drawn (Atmosphere.setDive). */
  if (underEl) underEl.style.opacity = atmosphere.quality === "low" ? underF * 0.92 : 0;
  atmosphere.setDive(waterDepthAt(camera.position.x, camera.position.z) > 0 ? camWater - camera.position.y : 0, camWater > 0.05);

  hudTimer -= dt;
  if (hudTimer <= 0) { hudTimer = 0.18; refreshHUD(); }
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

var landedWith = 0;   // fall speed at the moment of landing, else 0
var playerAnimation = IA.PlayerAnimation.create(THREE, pParts, { reducedMotion: reducedMotion });
/** Height of the ground below a point of the body frame. */
function groundBelow(x, z) {
  if (S.swimming || S.restingOn === "bed" || S.restingOn === "mat") return 0;
  var c = Math.cos(S.face), s = Math.sin(S.face);
  return home.standingHeight(S.px + c * x + s * z, S.pz - s * x + c * z, S.py) - S.py;
}
function animatePlayer(dt, tNow) {
  playerAnimation.update(dt, {
    time: tNow, speed: S.speedNow, face: S.face, grounded: S.grounded, vy: S.vy, landed: landedWith,
    wading: S.wading, swimming: S.swimming, diving: S.diving,
    torch: S.torch > 0,
    climb: climbing.climb && !climbing.climb.fall ? climbing.climb : null,
    carrying: !climbing.climb && S.tools.equipped !== "hand" && S.tools[S.tools.equipped] ? S.tools.equipped : null,
    ground: groundBelow, rest: S.resting ? restMove : null, low: input.stance.low,
    action: hunting && hunting.bowAim.draw.drawing
      ? { type: "shoot", t: 0.15 + hunting.bowAim.draw.power * 0.55, walk: 0 }
      : playerAction && (playerAction.t > 0 || !playerAction.walk) ? playerAction : null,
    fishing: angling.fishing.phase !== "idle", reeling: angling.fishing.phase === "reeling", bite: angling.fishing.phase === "bite"
  });
}

var camReach = 20;   // how far the camera currently is, where walls limit it
/* In tight rooms one looks through the eyes of the figure. share runs from the
   camera behind (0) to the eyes (1); pitch is the outside view to return to. */
var ownEyes = { on: false, wait: 0, share: 0, pitch: 0 };
function tightRoom() {
  if (S.mode === "menu" || climbing.climb || S.diving || S.swimming) return false;
  if (home.playerInHut() || parts.roofed(S.px, S.pz, S.py)) return true;
  var room = places.inside(S.px, S.pz, S.py);
  return !!room && (!room.roof || room.roof - S.py < 4.5);
}
function updateOwnEyes(dt) {
  /* Bow aiming owns the eyes; tight-room switching waits. */
  if (hunting && (hunting.bowAim.draw.drawing || hunting.bowAim.share > 0)) return;
  var tight = tightRoom();
  /* A step through a gate or out for a moment does not flip the view. */
  ownEyes.wait = tight === ownEyes.on ? 0 : ownEyes.wait + dt;
  if (ownEyes.wait > (tight ? 0.15 : 0.35)) {
    ownEyes.on = tight; ownEyes.wait = 0;
    if (tight) { ownEyes.pitch = S.pitch; S.pitch = 0.08; } else S.pitch = ownEyes.pitch;
  }
  ownEyes.share = clamp(ownEyes.share + (ownEyes.on ? dt : -dt) / 0.4, 0, 1);
}
function orbitCam(dt, tNow, slowOrbit) {
  if (!slowOrbit) updateOwnEyes(dt);
  else if (ownEyes.on) { S.pitch = ownEyes.pitch; ownEyes.on = false; ownEyes.share = 0; }
  chaseCam(dt, slowOrbit);
  var bowShare = hunting ? hunting.bowAim.share : 0;
  if (slowOrbit || (!ownEyes.share && !bowShare)) return;
  var share = smooth(0, 1, Math.max(ownEyes.share, bowShare)), eye = S.py - footing.sink + (S.resting ? 1.0 : input.stance.eye), flat = Math.cos(S.pitch);
  var stride = S.grounded && !S.resting && S.speedNow > 0.1 ? Math.sin(tNow * 9) * 0.025 : 0;
  camera.position.set(lerp(camera.position.x, S.px, share), lerp(camera.position.y, eye + stride, share), lerp(camera.position.z, S.pz, share));
  camera.lookAt(camera.position.x - Math.sin(S.yaw) * flat, camera.position.y - Math.sin(S.pitch), camera.position.z - Math.cos(S.yaw) * flat);
  if (camera.near !== 0.12) { camera.near = 0.12; camera.updateProjectionMatrix(); }
  if (share > 0.55) { player.visible = false; S.face = S.yaw + Math.PI; }
}
/* The view behind the main menu (menu-view.js), chosen anew when the player stands elsewhere. */
var menuSeen = null;
function menuTop(x, z) { return Math.max(groundH(x, z), waterLevelAt(x, z)); }
function menuView() {
  if (menuSeen && menuSeen.px === S.px && menuSeen.pz === S.pz && menuSeen.py === S.py) return menuSeen;
  var at = { x: S.px, y: Math.max(S.py, menuTop(S.px, S.pz)), z: S.pz };
  menuSeen = Object.assign(IA.MenuView.choose(at, {
    top: menuTop,
    free: function (from, to) {
      var x = to.x - from.x, y = to.y - from.y, z = to.z - from.z, way = Math.hypot(x, y, z);
      return [places, vineRocks, rockArches, crags].every(function (rock) {
        return rock.sight(from.x, from.y, from.z, x / way, y / way, z / way, way) >= way - 0.01;
      });
    },
    crowded: function (x, y, z) {
      function near(t) { return !t.felled && Math.hypot(t.x - x, t.z - z) < 13 && groundH(t.x, t.z) + (t.height || 12) > y - 2; }
      return treeRegistry.some(near) || forestStreamer.entriesNear(x, z, 13).length > 0;
    }
  }), { at: at, px: S.px, py: S.py, pz: S.pz });
  return menuSeen;
}
function chaseCam(dt, slowOrbit) {
  if (slowOrbit && !reducedMotion) S.yaw += dt * 0.12;
  /* Inside a hut the camera moves closer; while diving it follows
     under water, closer and above the seabed instead of the surface. */
  var down = (S.diving || S.resting ? 0 : IA.Stance.at([0, 0.42, 1.05], input.stance.low)) + footing.sink * 0.6;
  var d = home.playerInHut() ? Math.min(camDist, 4.2)
    : S.diving ? Math.min(camDist, 8.5) : camDist;
  var cx = S.px + Math.sin(S.yaw) * Math.cos(S.pitch) * d;
  var cz = S.pz + Math.cos(S.yaw) * Math.cos(S.pitch) * d;
  var cy = S.py + 1.7 - down + Math.sin(S.pitch) * d;
  var room = !S.diving && places.inside(S.px, S.pz, S.py), near = room ? 0.12 : 0.5;
  if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix(); }
  if (room || !slowOrbit) {
    /* Never behind a wall: come closer instead. */
    var eyeY = S.py + 1.55 - down, vx = cx - S.px, vy = S.py + 1.7 - down + Math.sin(S.pitch) * d - eyeY, vz = cz - S.pz, reach = Math.hypot(vx, vy, vz);
    var free = places.sight(S.px, eyeY, S.pz, vx / reach, vy / reach, vz / reach, Math.min(reach, room ? 5.2 : reach));
    free = vineRocks.sight(S.px, eyeY, S.pz, vx / reach, vy / reach, vz / reach, free);
    free = rockArches.sight(S.px, eyeY, S.pz, vx / reach, vy / reach, vz / reach, free);
    free = crags.sight(S.px, eyeY, S.pz, vx / reach, vy / reach, vz / reach, free);
    camReach = free < camReach ? free : Math.min(free, camReach + dt * 7);
    if (camReach < reach - 0.01) {
      camera.position.set(S.px + vx / reach * camReach, eyeY + vy / reach * camReach, S.pz + vz / reach * camReach);
      camera.position.y = Math.max(camera.position.y, waterLevelAt(camera.position.x, camera.position.z) + 0.3);
      camera.lookAt(S.px, S.py + 1.55 - down, S.pz);
      player.visible = camReach > 0.75;
      return;
    }
  }
  player.visible = true;
  var minY = S.diving
    ? groundH(cx, cz) + 0.45
    : Math.max(groundH(cx, cz), waterLevelAt(cx, cz)) + 0.7;
  if (cy < minY) cy = minY;
  /* Whoever dives keeps the view under water. */
  var deepest = waterLevelAt(cx, cz) - 0.35;
  if (S.diving && S.py + 1.2 < deepest && minY < deepest) cy = Math.min(cy, deepest);
  camera.position.set(cx, cy, cz);
  camera.lookAt(S.px, S.py + (S.diving ? 1.15 : 1.55 - down), S.pz);
}

var session = IA.MultiplayerSession.create(THREE, {
  showLoading, reducedMotion, config, terrain, groundH, scene, hammerRocks, updateHammerRock, forestStreamer, treeRegistry, isTreeFruit, reedBeds,
  boulders, updateBoulderVisual, tallGrass, tallGrassView, pParts, refreshToolVisibility, seaLife, pondLife, forage, ITEMS, nodes, setNodeScale,
  palmTrees, trenches, S, get campfires() { return campfires; }, get huts() { return huts; }, get mats() { return mats; },
  get beds() { return beds; }, get holes() { return holes; }, get wells() { return wells; }, get cabinets() { return cabinets; }, workshops, parts,
  buildCampfire: home.buildCampfire, buildHut: home.buildHut, buildMat: home.buildMat, buildBed: home.buildBed, buildWell: home.buildWell,
  buildCabinet: home.buildCabinet, buildChest: home.buildChest, initAudio, refreshToolBelt, toast, refreshHUD, bowAim: hunting.bowAim,
  bowDrawing: hunting.bowDrawing, remoteShot: hunting.remoteShot, palmNuts, showNuts, appleCrop: apples.appleCrop,
  isPlantedAppleHole: apples.isPlantedAppleHole, plantedAppleTree: apples.plantedAppleTree, showApples: apples.showApples,
  showAllWildApples: apples.showAllWildApples, get playerAction() { return playerAction; }, absHours,
  get deadwoodCut() { return felling.deadwoodCut; }, set deadwoodCut(value) { felling.deadwoodCut = value; }, deadwood: felling.deadwood,
  setTreeVisible: felling.setTreeVisible, layFelledTree: felling.layFelledTree, windfallKind: felling.windfallKind, showReeds, farm,
  buildHole: pits.buildHole, leadRivers: pits.leadRivers, showTrenches: pits.showTrenches, get leavingPage() { return leavingPage; },
  set leavingPage(value) { leavingPage = value; }, startGame, saveGame: saving.saveGame, saveNum: saving.saveNum, applySave: saving.applySave,
  stance: input.stance, gearBook: climbing.gearBook
});
/* ================= Main loop ================= */
await loadStep(97, "Spielstand wird geladen …");
saving.initSave();
var estimatedForestTrees = Math.round(terrain.estimateForestTrees(36) * config.forestGrowthShare);
IA.diagnostics = {
  islandSize: config.islandSize,
  coastRadius: Math.round(config.coastRadius),
  crossingMinutes: Math.round(config.crossingSeconds / 60 * 10) / 10,
  registeredTrees: treeRegistry.length,
  estimatedStreamedForestTrees: estimatedForestTrees,
  targetForestDensity: config.targetForestDensity,
  forestDensityMultiplier: config.forestDensityMultiplier,
  visibleStreamedTrees: function () { return forestStreamer.visibleTrees; },
  fadedTrees: function () { return fadedTrees.size; },
  stoneFields: stoneStats.fields,
  riverBanks: bankStats,
  boulders: boulders.length,
  stoneNodes: nodes.filter(function (n) { return n.type === "stone"; }).length,
  seaLife: function () { return seaLife.counts(); },
  forage: function () { return forage.counts(); },
  /* Tree census: detailed trees island-wide, streamed trees in the
     generated chunks - counts, tallest per species, ancient giants. */
  trees: function () {
    var byType = {}, ancient = 0, detailed = 0;
    treeRegistry.forEach(function (t) {
      if (t.removed) return;
      detailed++;
      var row = byType[t.type] || (byType[t.type] = { count: 0, maxHeight: 0 });
      row.count++;
      if (t.height > row.maxHeight) row.maxHeight = Math.round(t.height * 10) / 10;
      if ((t.ageFactor || 0) > 2.3) ancient++;
    });
    var streamed = { count: 0, maxLeafy: 0, maxPine: 0, ancient: 0 };
    Object.keys(forestStreamer.chunks).forEach(function (key) {
      forestStreamer.chunks[key].entries.forEach(function (e) {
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
    palmTrees.forEach(function (t) {
      var shore = shoreDistance(t.x, t.z), height = groundH(t.x, t.z);
      if (shore > palmMaxShore) palmMaxShore = shore;
      if (height > palmMaxHeight) palmMaxHeight = height;
      if (palmHabitatAt(t.x, t.z)) palmsInBand++;
    });
    nodes.forEach(function (n) {
      if (n.type === "coconut") {
        coconut++;
        var palm = nearestTreeOf(palmTrees, n.x, n.z);
        if (palm && IA.ForageRules.isUnderPalm(
            Math.hypot(palm.x - n.x, palm.z - n.z), palm.s)) {
          coconutUnderPalm++;
        }
      } else if (n.type === "wood") {
        wood++;
        var tree = nearestTreeOf(looseWoodTrees, n.x, n.z);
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
      palms: palmTrees.length,
      palmsInCoastalBand: palmsInBand,
      palmsInland: palmTrees.length - palmsInBand,
      palmMaxShoreDistance: Math.round(palmMaxShore * 10) / 10,
      palmMaxHeight: Math.round(palmMaxHeight * 10) / 10
    };
  },
  stoneStats: stoneStats,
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
refreshHUD();
updateSky();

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
/* ?perf=1 shows where the time goes; its test leaves out one part after the other. */
var perfMeter = null, perfRuns = false, leftOut = null;
if (new URLSearchParams(window.location.search).get("perf")) (function () {
  function without(name, unwanted) {
    return { name: name, off: function () { leftOut = unwanted; }, on: function () { leftOut = null; } };
  }
  function shadows(name, mode) {
    return { name: name, off: function () { atmosphere.shadow.mode = mode; }, on: function () { atmosphere.shadow.mode = "shared"; } };
  }
  var info = renderer.info, cost = { calls: 0, triangles: 0 }, ratio = 1;
  info.autoReset = false;
  perfMeter = new IA.PerfMeter({
    host: document.body, gl: renderer.getContext(),
    hold: function (running) { perfRuns = running; },
    cases: [
      shadows("Schatten", "none"),
      shadows("Schatten wie früher (Vergleich)", "whole"),
      without("Bäume, Pflanzen und Felsen", function (o) { return o.userData.shadowShare != null; }),
      without("Gras", function (o) { return o.material && (o.material === grass.material || o.material === tallGrassView.material); }),
      without("Wasser", function (o) { return o === riverGroup || o.material && (o.material === waterLook.sea || o.material === waterLook.lake); }),
      { name: "Nachbearbeitung", off: function () { atmosphere.plain = true; }, on: function () { atmosphere.plain = false; } },
      { name: "ein Drittel der Bildpunkte", off: function () { ratio = renderer.getPixelRatio(); renderer.setPixelRatio(ratio * 0.816); }, on: function () { renderer.setPixelRatio(ratio); } }
    ],
    facts: function () {
      var c = renderer.domElement;
      return [cost.calls + " Zeichenaufrufe, " + (cost.triangles / 1e6).toFixed(2).replace(".", ",") + " Mio. Dreiecke",
        c.width + " × " + c.height + " Punkte, Qualität: " + ({ low: "niedrig", medium: "mittel", high: "hoch" })[atmosphere.quality],
        "Ort " + Math.round(S.px) + " / " + Math.round(S.pz) + ", " + $("buildInfo").textContent, rendererName];
    }
  });
  perfMeter.draw = function () {
    info.reset(); renderView();
    cost.calls = info.render.calls; cost.triangles = info.render.triangles;
  };
})();
/** Draws the picture, without the world outside where nobody can see it. */
function renderView() {
  atmosphere.sheltered = outsideUnseen();
  hiddenOutside.length = 0;
  if (atmosphere.sheltered || leftOut) scene.children.forEach(function (o) { if (o.visible && (atmosphere.sheltered && isOutside(o) || leftOut && leftOut(o))) { o.visible = false; hiddenOutside.push(o); } });
  try { atmosphere.render(camera); }
  finally { hiddenOutside.forEach(function (o) { o.visible = true; }); }
}
function frame(now) {
  requestAnimationFrame(frame);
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
    if (restartDialogOpen && (stillFrames = (stillFrames + 1) % 20)) { lastRenderT = now; return; }
    if (!restartDialogOpen) update(dt, now / 1000);
    updateTreeFading(dt);
    instanceBatcher.flush();
    /* End screens and the large map do with half the pictures; a machine
       slower than that draws every one. They say nothing about its speed. */
    var calm = S.mode === "over" || S.mode === "win" || minimap.mapExpanded();
    var sinceLast = now - lastRenderT;
    if (!calm && !perfRuns && atmosphere.monitor((now - lastRenderT) / 1000)) {
      seaLife.setQuality(atmosphere.quality);
      grass.setQuality(atmosphere.quality);
      tallGrassView.setQuality(atmosphere.quality);
      setTreeLod(atmosphere.quality);
      forestStreamer.refreshLod();
    }
    lastRenderT = now;
    if (calm && now - lastPicture < STILL_STEP) return;
    lastPicture = now;
    if (perfMeter) perfMeter.measure(perfMeter.draw, performance.now() - begun, sinceLast); else renderView();
  } catch (err) {
    showErr(err && err.message ? err.message : String(err));
  }
}
requestAnimationFrame(frame);
await papersReady();
await loadStep(100, "Bereit!");
islandReady = true;
hideLoading();
$("menuOverlay").classList.add("open");
try { $("btnStart").focus({ preventScroll: true }); } catch (e) { /* focus is a nicety */ }
/* Small debug/test handle: lets automated checks and the browser
   console inspect live state without reaching into the closure. */
window.InselAdventureGame = {
  get state() { return S; },
  get cabinets() { return cabinets; },
  get boulders() { return boulders; },
  get hammerRocks() { return hammerRocks; },
  get inputMode() { return inputMode; },
  get camDist() { return camDist; },
  get nodes() { return nodes; },
  get stoneFields() { return stoneFields; },
  get stoneStats() { return stoneStats; },
  get bankStats() { return bankStats; },
  get craftQueue() { return crafting.craftQueue; },
  get activeBuild() { return crafting.activeBuild; },
  get parts() { return parts; },
  get openCabinet() { return openCabinet; },
  get seaLife() { return seaLife; },
  get forage() { return forage; },
  get palmTrees() { return palmTrees; },
  get appleTrees() { return appleTrees; },
  get appleCrop() { return apples.appleCrop; },
  get fallenApples() { return apples.fallenApples; },
  get holes() { return holes; },
  get trees() { return treeRegistry; },
  get climb() { return climbing.climb; },
  get multiplayer() { return session.mp; },
  get bowAim() { return hunting.bowAim; },
  get projectiles() { return hunting.projectiles; },
  startBowDraw: hunting.startBowDraw,
  releaseBowDraw: hunting.releaseBowDraw,
  cancelBowDraw: hunting.cancelBowDraw,
  shoreDistance: shoreDistance,
  palmHabitatAt: palmHabitatAt,
  groundH: groundH,
  get fishing() { return angling.fishing; },
  castRod: angling.startCast,
  reelRod: angling.reelIn,
  interact: interact,
  toggleBuild: toggleBuild,
  toggleInventory: toggleInventory,
  toggleLogbook: toggleLogbook
};
}
function bootSafely() {
  boot().catch(function (err) {
    var box = document.getElementById("errBox");
    if (box) {
      box.style.display = "block";
      box.textContent = "Fehler: " + (err && err.message ? err.message : String(err));
    }
  });
}
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", function () { setTimeout(bootSafely, 30); });
} else {
  setTimeout(bootSafely, 30);
}
})();

