/**
 * Insel Adventure - wind in leaves and grass, and trees that fade when they hide the player.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(THREE, game) {
    var {
      clamp, smooth, mulberry, reducedMotion, groundH, camera, TREE_LOD, sharedGeometry, forestStreamer, treeGrid
    } = game;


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
    addWind(game.PARTS.canopy.material, 0.030, 1.0);
    addWind(game.PARTS.canopy.lods[0].material, 0.030, 1.0);
    addWind(game.PARTS.canopy.lods[1].material, 0.030, 1.0);
    addWind(game.PARTS.canopyBirch.material, 0.045, 1.0);
    addWind(game.PARTS.canopyBirch.lods[0].material, 0.045, 1.0);
    addWind(game.PARTS.canopyBirch.lods[1].material, 0.045, 1.0);
    addWind(game.PARTS.canopyWillow.material, 0.050, 1.0);
    addWind(game.PARTS.canopyWillow.lods[0].material, 0.050, 1.0);
    addWind(game.PARTS.canopyWillow.lods[1].material, 0.050, 1.0);
    addWind(game.PARTS.canopyBig.material, 0.012, 1.0);
    addWind(game.PARTS.canopyBig.lods[0].material, 0.012, 1.0);
    addWind(game.PARTS.shrub.material, 0.036, 1.0);
    addWind(game.PARTS.frond.material, 0.055, 0.85);
    addWind(game.PARTS.frond.lods[0].material, 0.055, 0.85);
    addWind(game.PARTS.reed.material, 0.045, 1.7, true);
    addWind(game.PARTS.pine.material, 0.020, 1.0);
    addWind(game.PARTS.pine.lods[0].material, 0.020, 1.0);
    addWind(game.PARTS.pine.lods[1].material, 0.020, 1.0);

    /* ================= Tree occlusion fading =================
       Trees between the camera and the player fade to about 30% opacity so
       the player stays visible in dense forest; every other tree stays fully
       opaque. Fading is a per-instance alpha (aFade) rendered as an ordered
       dither discard: the materials stay in the opaque pass with correct
       depth writing, so faded trees never hide the player through the depth
       buffer and there is no transparent sorting to flicker. Non-instanced
       trees (landmark giant, planted apple trees) fade through a uFade
       uniform on their own materials instead. */
    var FADE_PARTS = { trunk: 1, pineTrunk: 1, palmTrunk: 1, birchTrunk: 1, birchBranch: 1, canopyBirch: 1, canopyWillow: 1, branch: 1, pineBranch: 1, canopy: 1, canopyBig: 1, pine: 1, treeSoil: 1, treeRoots: 1, frond: 1, shrub: 1 };
    var FADE_MIN = 0.30;
    /* A crown somebody climbs in stays dense; only around the figure there is
       a hole to look through: its middle on the screen, radius and distance. */
    var PEEK = 2, peek = { value: new THREE.Vector4(0, 0, 1, 0) }, peekWide = { value: 1 };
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
      material.userData.lod = { role: role, near: TREE_LOD.near, far: TREE_LOD.far };
      var prevCompile = material.onBeforeCompile;
      var prevKey = material.customProgramCacheKey;
      material.onBeforeCompile = function (shader, renderer) {
        if (prevCompile) prevCompile(shader, renderer);
        shader.uniforms.uFade = uniform;
        shader.uniforms.uPeek = peek;
        shader.uniforms.uPeekWide = peekWide;
        shader.uniforms.uLodNear = TREE_LOD.near;
        shader.uniforms.uLodFar = TREE_LOD.far;
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>",
            "#include <common>\nattribute float aFade;\nuniform float uFade;\nuniform vec2 uLodNear, uLodFar;\nvarying float vFade;\nvarying vec2 vLod;\nvarying vec4 vPeekAt;")
          .replace("#include <project_vertex>", "#include <project_vertex>\nvPeekAt = gl_Position;")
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
          .replace("#include <common>", "#include <common>\nvarying float vFade;\nvarying vec2 vLod;\nvarying vec4 vPeekAt;\nuniform vec4 uPeek;\nuniform float uPeekWide;")
          .replace("#include <color_fragment>", [
            "#include <color_fragment>",
            "float shown = vFade;",
            "if (vFade > 1.5) {",
            "  float off = length((vPeekAt.xy / vPeekAt.w - uPeek.xy) * vec2(uPeekWide, 1.0)) / uPeek.z;",
            "  shown = smoothstep(1.6, 3.2, vPeekAt.w);",
            "  if (vPeekAt.w < uPeek.w + 0.4) shown = min(shown, smoothstep(0.55, 1.0, off));",
            "}",
            "if (shown < 0.999) {",
            "  vec2 fp = mod(gl_FragCoord.xy, 4.0);",
            "  float fth = (mod(fp.x, 2.0) * 8.0 + mod(fp.y, 2.0) * 4.0",
            "    + floor(fp.x / 2.0) * 2.0 + floor(fp.y / 2.0)) / 16.0;",
            "  if (shown <= fth) discard;",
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
        [{ role: "near", material: game.PARTS[part].material }].concat(game.PARTS[part].lods).forEach(function (lod) {
          if (!done.has(lod.material)) { done.add(lod.material); addTreeFade(lod.material, lod.role); }
        });
      });
    })();
    /* Give an InstancedMesh its own geometry clone carrying the aFade
       attribute (the shared part geometry cannot hold per-mesh counts). */
    function ensureFadeAttribute(mesh, count, part) {
      mesh.userData.wood = /trunk|branch|soil/i.test(part);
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
        attr.array[part.index] = fadeOf(tree, part.mesh, value);
        fadeDirtyAttrs.add(attr);
      });
    }
    /** Whoever climbs a tree must not seem to hang in the air. */
    function fadeOf(tree, mesh, value) {
      return tree !== climbedTree ? value : mesh.userData.wood ? 1 : PEEK;
    }
    var climbedTree = null;
    /** The tree someone is climbing, or null. */
    function setClimbedTree(tree) {
      var before = climbedTree;
      if (tree === before) return;
      climbedTree = tree;
      [before, tree].forEach(function (t) { if (t) applyTreeFade(t, fadedTrees.has(t) ? fadedTrees.get(t) : 1); });
    }
    var peekEye = new THREE.Vector3();
    /** Keeps the hole in the climbed crown on the figure. */
    function aimPeek() {
      peekEye.set(game.S.px, game.S.py + 1.1, game.S.pz).applyMatrix4(camera.matrixWorldInverse);
      var far = Math.max(0.5, -peekEye.z), lens = camera.projectionMatrix.elements;
      peek.value.set(peekEye.x * lens[0] / far, peekEye.y * lens[5] / far, 1.9 * lens[5] / far, far);
      peekWide.value = lens[5] / lens[0];
    }
    var fadedTrees = new Map();   // tree/entry -> current fade value
    var fadeTargets = new Map(), fadeKeys = new Set();
    var fadeSearchTimer = 0;
    function updateTreeFading(dt) {
      if (!camera || typeof game.S === "undefined" || !game.S) return;
      setClimbedTree(game.climbing.climb && game.climbing.climb.tree);
      if (climbedTree) aimPeek();
      var ax = camera.position.x, ay = camera.position.y, az = camera.position.z;
      var bx = game.S.px, by = game.S.py + 1.35, bz = game.S.pz;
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

    return {
      meadowRng, windTime, windForce, addWind, FADE_PARTS, addTreeFade, ensureFadeAttribute, registerFadeUniformTree,
      get climbedTree() { return climbedTree; }, fadedTrees, fadeOf, updateTreeFading
    };
  }

  InselAdventure.TreeFading = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.TreeFading;
})(typeof window !== "undefined" ? window : globalThis);
