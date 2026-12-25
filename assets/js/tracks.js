/**
 * Insel Adventure - tracks in snow and mud.
 *
 * Every boot that is set down in snow, mud, morass or bog leaves its print,
 * a landing leaves two, and whoever crawls a trail. The prints stay for a few
 * minutes and then level out; rain and snowfall fill them in sooner. The other
 * players in a room leave tracks as well. Nothing of this is saved.
 *
 * All prints are instances of one flat square on the ground (one draw call).
 * The shader draws the sole, its rim and the light in it, and lets it fade by
 * its age, so an old print costs the processor nothing.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  if (typeof require === "function" && !InselAdventure.MathUtils) require("./core.js");
  var smooth = InselAdventure.MathUtils.smooth;

  /* Seconds a print lasts; look: which colours the shader takes. */
  var GROUNDS = {
    snow: { life: 360, look: 1 },
    mud: { life: 300, look: 2 },
    mire: { life: 150, look: 2 },   // so wet that it closes by itself
    bog: { life: 120, look: 2 }
  };
  /** Where in a stride (0..1) the left sole lies flat; the right one half a stride later. */
  var DOWN = 0.10;

  /** Share of snow on the ground colour [r, g, b] at a height, as GroundCover draws it. */
  function snowShare(skin, height) { return smooth(0.30, 0.68, skin[2]) * smooth(55, 80, height); }

  /** { ground, depth 0..1 } for a print, or null on firm ground. soft: SoftGround.at(). */
  function groundFor(snow, soft) {
    var best = null, most = 0;
    if (snow > 0.45) return { ground: "snow", depth: smooth(0.35, 0.75, snow) };
    ["mud", "mire", "bog"].forEach(function (id) { if (soft[id] > most) { most = soft[id]; best = id; } });
    return most > 0.3 ? { ground: best, depth: smooth(0.2, 0.6, most) } : null;
  }

  /** Did the stride pass this mark since the last picture? */
  function passed(before, now, mark) {
    var way = ((now - before) % 1 + 1) % 1, to = ((mark - before) % 1 + 1) % 1;
    return way > 0 && way < 0.5 && to > 0 && to <= way;
  }

  /** Follows the feet of one figure: tells which are set down. */
  class Walker {
    constructor() { this.phase = null; this.flying = false; }
    /** o: { phase, walking, grounded }. Returns a list of "L" and "R". */
    step(o) {
      var before = this.phase, landed = this.flying && o.grounded;
      this.phase = o.walking ? o.phase : null; this.flying = !o.grounded;
      if (landed) return ["L", "R"];
      if (before === null || !o.walking || !o.grounded) return [];
      var down = [];
      if (passed(before, o.phase, DOWN)) down.push("L");
      if (passed(before, o.phase, DOWN + 0.5)) down.push("R");
      return down;
    }
  }

  var VERTEX_HEAD = [
    "attribute vec4 aPrint;",   // born, life, look (negative: trail), side * depth
    "uniform float uNow;",
    "varying vec2 vSpot;",
    "varying vec4 vPrint;",     // left of it 0..1, look, side, depth
    "varying vec3 vAcross, vAlong;"
  ].join("\n");
  var VERTEX_BODY = [
    "#include <begin_vertex>",
    "vSpot = position.xz * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));",
    "vPrint = vec4(1.0 - smoothstep(0.45, 1.0, (uNow - aPrint.x) / aPrint.y), aPrint.z, sign(aPrint.w), abs(aPrint.w));",
    "vAcross = normalize(mat3(modelViewMatrix) * instanceMatrix[0].xyz);",
    "vAlong = normalize(mat3(modelViewMatrix) * instanceMatrix[2].xyz);",
    "if (vPrint.x <= 0.0) transformed *= 0.0;"
  ].join("\n");
  var FRAGMENT_HEAD = [
    "varying vec2 vSpot;",
    "varying vec4 vPrint;",
    "varying vec3 vAcross, vAlong;",
    "float printHash(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }",
    "float printNoise(vec2 p) {",
    "  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);",
    "  return mix(mix(printHash(i), printHash(i + vec2(1.0, 0.0)), f.x), mix(printHash(i + vec2(0.0, 1.0)), printHash(i + vec2(1.0, 1.0)), f.x), f.y);",
    "}",
    "/* How far outside the sole a spot is, about -1 in the middle, 0 at the edge. */",
    "float printEdge(vec2 p) {",
    "  float crumb = (printNoise(p * 55.0 + vPrint.w * 91.0) - 0.5) * 0.42;",
    "  if (vPrint.y < 0.0) return length(p / vec2(0.21, 0.23)) - 1.0 + crumb;",
    "  p.x *= vPrint.z;",
    "  float ball = length((p - vec2(0.006 + p.y * 0.05, 0.055)) / vec2(0.054, 0.098)) - 1.0;",
    "  float heel = length((p - vec2(0.0, -0.090)) / vec2(0.042, 0.056)) - 1.0;",
    "  float k = clamp(0.5 + (heel - ball) / 0.9, 0.0, 1.0);",
    "  return mix(heel, ball, k) - 0.225 * k * (1.0 - k) + crumb;",
    "}",
    "/* Height in metres: pressed in, with what was squeezed out around it. */",
    "float printHeight(vec2 p) {",
    "  float e = printEdge(p), snow = step(abs(vPrint.y), 1.5);",
    "  float rim = smoothstep(-0.05, 0.22, e) * smoothstep(0.75, 0.25, e);",
    "  return (rim * 0.35 - smoothstep(0.12, -0.35, e)) * mix(0.030, 0.050, snow) * vPrint.x * vPrint.w;",
    "}"
  ].join("\n");
  var FRAGMENT_COLOR = [
    "#include <color_fragment>",
    "float printSnow = step(abs(vPrint.y), 1.5), printE = printEdge(vSpot);",
    "float printIn = smoothstep(0.12, -0.30, printE), printRim = smoothstep(-0.05, 0.20, printE) * smoothstep(0.75, 0.30, printE);",
    "vec3 printTone = mix(mix(vec3(0.120, 0.086, 0.052), vec3(0.034, 0.024, 0.014), printIn), mix(vec3(0.80, 0.86, 0.95), vec3(0.20, 0.29, 0.48), printIn), printSnow);",
    "diffuseColor.rgb = printTone;",
    "diffuseColor.a = max(printIn * 0.92, printRim * 0.60) * vPrint.x * vPrint.w * smoothstep(75.0, 45.0, length(vViewPosition));",
    "if (diffuseColor.a < 0.01) discard;"
  ].join("\n");
  var FRAGMENT_NORMAL = [
    "#include <normal_fragment_maps>",
    "vec2 printSlope = vec2(printHeight(vSpot + vec2(0.006, 0.0)) - printHeight(vSpot - vec2(0.006, 0.0)),",
    "  printHeight(vSpot + vec2(0.0, 0.006)) - printHeight(vSpot - vec2(0.0, 0.006))) / 0.012;",
    "normal = normalize(normal - vAcross * clamp(printSlope.x, -1.4, 1.4) - vAlong * clamp(printSlope.y, -1.4, 1.4));"
  ].join("\n");

  /**
   * game: { S, scene, groundHeight(x, z), skinAt(x, z) -> [r, g, b, ..], softGround,
   * firm(x, z, y): true on floors, stones, old paths and in water, absHours, low }.
   */
  function create(THREE, game) {
    var { S, scene, groundHeight, skinAt, softGround, firm, absHours, low } = game;
    var MOST = low ? 400 : 1400, clock = 0, next = 0, hours = null;
    var square = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), prints = new Float32Array(MOST * 4);
    var attribute = new THREE.InstancedBufferAttribute(prints, 4), now = { value: 0 };
    square.setAttribute("aPrint", attribute);
    var material = new THREE.MeshStandardMaterial({ roughness: 0.9, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    material.onBeforeCompile = function (shader) {
      shader.uniforms.uNow = now;
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\n" + VERTEX_HEAD).replace("#include <begin_vertex>", VERTEX_BODY);
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\n" + FRAGMENT_HEAD)
        .replace("#include <color_fragment>", FRAGMENT_COLOR)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(0.8, 0.38, printIn), 0.95, printSnow);")
        .replace("#include <normal_fragment_maps>", FRAGMENT_NORMAL);
    };
    material.customProgramCacheKey = function () { return "tracks"; };
    var mesh = new THREE.InstancedMesh(square, material, MOST);
    mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = 1;
    scene.add(mesh);

    var up = new THREE.Vector3(), along = new THREE.Vector3(), across = new THREE.Vector3(), at = new THREE.Vector3(), matrix = new THREE.Matrix4(), soft = {};
    /** One print; side: 1 left, -1 right. Returns whether the ground took it. */
    function press(x, z, y, face, side, trail) {
      var h = groundHeight(x, z);
      if (Math.abs(y - h) > 0.3 || firm(x, z, y)) return false;
      var kind = groundFor(snowShare(skinAt(x, z), h), softGround.at(x, z, soft));
      if (!kind || kind.depth <= 0.05) return false;
      var e = 0.18, ground = GROUNDS[kind.ground];
      up.set(groundHeight(x - e, z) - groundHeight(x + e, z), 2 * e, groundHeight(x, z - e) - groundHeight(x, z + e)).normalize();
      /* Toes turn out a little. */
      var turn = face + side * 0.10;
      along.set(Math.sin(turn), 0, Math.cos(turn)).addScaledVector(up, -(Math.sin(turn) * up.x + Math.cos(turn) * up.z)).normalize();
      across.crossVectors(up, along);
      matrix.makeBasis(across.multiplyScalar(trail ? 0.62 : 0.24), up, along.multiplyScalar(trail ? 0.70 : 0.42)).setPosition(x, h + 0.012, z);
      mesh.setMatrixAt(next, matrix);
      prints.set([clock, ground.life, trail ? -ground.look : ground.look, side * kind.depth], next * 4);
      mesh.instanceMatrix.addUpdateRange(next * 16, 16); mesh.instanceMatrix.needsUpdate = true;
      attribute.addUpdateRange(next * 4, 4); attribute.needsUpdate = true;
      next = (next + 1) % MOST;
      mesh.count = Math.min(MOST, Math.max(mesh.count, next || MOST));
      mesh.visible = true;
      last = clock + ground.life;
      return true;
    }
    var last = 0;   // when the youngest print is gone
    function clear() { mesh.count = next = 0; mesh.visible = false; }

    /** figure: { parts, animation, y, face, grounded, low (stance 0..2) } after its animation. */
    function follow(walker, figure) {
      var steps = walker.step({ phase: figure.animation.phase, walking: figure.animation.walking, grounded: figure.grounded });
      steps.forEach(function (foot) {
        var bone = figure.parts["foot" + foot], side = foot === "L" ? 1 : -1, trail = figure.low > 1.3;
        bone.updateWorldMatrix(true, false);
        at.setFromMatrixPosition(bone.matrixWorld);
        /* The bone is the ankle, the middle of the sole lies ahead of it. */
        if (!trail) { at.x += Math.sin(figure.face) * 0.05; at.z += Math.cos(figure.face) * 0.05; }
        press(at.x, at.z, figure.y, figure.face, side, trail);
      });
    }

    var own = new Walker();
    /** env: { parts, animation, low, free (nothing but legs carries the player), wet (rain or snowfall 0..1) }. */
    function update(dt, env) {
      var hour = absHours();
      /* Slept, or another saved game: those tracks are long gone. */
      if (hours !== null && Math.abs(hour - hours) > 0.25) clear();
      hours = hour;
      clock += dt * (1 + 2 * env.wet); now.value = clock;
      if (mesh.visible && clock > last) clear();
      if (env.free) follow(own, { parts: env.parts, animation: env.animation, y: S.py, face: S.face, grounded: S.grounded, low: env.low });
      else own = new Walker();
    }
    return { mesh: mesh, update: update, follow: follow, press: press, clear: clear, Walker: Walker };
  }

  InselAdventure.Tracks = { create: create, Walker: Walker, groundFor: groundFor, snowShare: snowShare, passed: passed, GROUNDS: GROUNDS };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.Tracks;
})(typeof window !== "undefined" ? window : globalThis);
