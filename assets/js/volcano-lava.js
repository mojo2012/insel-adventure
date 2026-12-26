/**
 * Insel Adventure - the lava lake in the crater and the stream that leaves it.
 *
 * The lake fills the hollow of the crater up to its lowest rim, so the ground
 * itself draws the shore. There it spills over and runs down the mountain the
 * way the ground falls. plan() finds both (domain, no DOM, no Three.js),
 * create() builds the pictures.
 */
(function (global) {
  "use strict";
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  var CELL = 2.5;           // metres between the points of the lake
  var STEP = 1.5;           // metres between two rows of the stream
  var LENGTH = 285, HALF = 7.5, COLUMNS = 14;
  var FREEBOARD = 0.15;     // the lake stays this far below its lowest rim

  function smooth(a, b, v) { var t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }
  /** Slow, even waver between -1 and 1. */
  function waver(v, seed) { return Math.sin(v * 0.21 + seed) * 0.5 + Math.sin(v * 0.083 + seed * 2.3) * 0.3 + Math.sin(v * 0.47 + seed * 4.1) * 0.2; }

  /** The rising lava: cells in the order they are reached, up to where it finds a way out. */
  function fill(ground, volcano) {
    var low = null, i, k, x, z, y, reach = volcano.crater * 0.8;
    for (x = -reach; x <= reach; x += CELL) for (z = -reach; z <= reach; z += CELL) {
      if (Math.hypot(x, z) > reach) continue;
      y = ground(volcano.x + x, volcano.z + z);
      if (!low || y < low.y) low = { x: volcano.x + x, y: y, z: volcano.z + z };
    }
    var heights = new Map(), open = [], level = -Infinity, spill = null;
    function at(i, k) {
      var name = i + "," + k;
      if (heights.has(name)) return;
      var cell = { i: i, k: k, x: low.x + i * CELL, z: low.z + k * CELL };
      cell.y = ground(cell.x, cell.z);
      heights.set(name, cell);
      /* Kept in order, lowest last. */
      var from = 0, to = open.length;
      while (from < to) { var mid = (from + to) >> 1; if (open[mid].y > cell.y) from = mid + 1; else to = mid; }
      open.splice(from, 0, cell);
    }
    at(0, 0);
    while (open.length) {
      var cell = open.pop();
      if (cell.y > level) { level = cell.y; spill = cell; } else if (cell.y < level - 6 && Math.hypot(cell.x - volcano.x, cell.z - volcano.z) > volcano.crater) break;
      i = cell.i; k = cell.k;
      at(i + 1, k); at(i - 1, k); at(i, k + 1); at(i, k - 1);
    }
    return { low: low, level: level - FREEBOARD, spill: spill, heights: heights };
  }

  /** Downhill from the spill, smoothly: [{ x, z }] every STEP metres, beginning in the lake. */
  function run(ground, start, middle) {
    var x = start.x, z = start.z, dx = x - middle.x, dz = z - middle.z, l = Math.hypot(dx, dz), way = [], e = 9;
    dx /= l; dz /= l;
    for (var back = 12; back > 0; back -= STEP) way.push({ x: x - dx * back, z: z - dz * back });
    for (var gone = 0; gone < LENGTH; gone += STEP) {
      way.push({ x: x, z: z });
      var gx = (ground(x + e, z) - ground(x - e, z)) / (2 * e), gz = (ground(x, z + e) - ground(x, z - e)) / (2 * e), g = Math.hypot(gx, gz) || 1;
      dx = dx * 0.85 - gx / g * 0.15; dz = dz * 0.85 - gz / g * 0.15;
      l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      x += dx * STEP; z += dz * STEP;
    }
    return way;
  }

  class LavaPlan {
    constructor(ground, volcano) {
      var full = fill(ground, volcano), cells = new Map(), queue = [[0, 0]], level = full.level;
      this.level = level; this.spill = full.spill; this.low = full.low;
      /* Only what hangs together with the deepest point, not the slope beyond the rim. */
      while (queue.length) {
        var at = queue.pop(), name = at[0] + "," + at[1], cell = full.heights.get(name);
        if (!cell || cells.has(name) || cell.y >= level) continue;
        cells.set(name, cell);
        queue.push([at[0] + 1, at[1]], [at[0] - 1, at[1]], [at[0], at[1] + 1], [at[0], at[1] - 1]);
      }
      this.cells = cells; this.ground = ground;
      var mx = 0, mz = 0;
      cells.forEach(function (c) { mx += c.x; mz += c.z; });
      this.middle = { x: mx / cells.size, z: mz / cells.size };
      this.way = run(ground, full.spill, this.middle);
    }
    /** How deep the lake is here; 0 outside. */
    depthAt(x, z) {
      var i = Math.round((x - this.low.x) / CELL), k = Math.round((z - this.low.z) / CELL);
      if (!this.cells.has(i + "," + k)) return 0;
      return Math.max(0, this.level - this.ground(x, z));
    }
    /** Points and triangles of the lake: one row further than it reaches, inside the ground. */
    lake() {
      var pos = [], heat = [], at = [], index = [], numbers = new Map(), self = this;
      function point(i, k) {
        var name = i + "," + k;
        if (!numbers.has(name)) {
          var x = self.low.x + i * CELL, z = self.low.z + k * CELL;
          numbers.set(name, pos.length / 3);
          pos.push(x, self.level, z); at.push(x - self.low.x, z - self.low.z);
          heat.push(smooth(0, 3.5, self.level - self.ground(x, z)));
        }
        return numbers.get(name);
      }
      var faces = new Set();
      this.cells.forEach(function (c) {
        for (var i = c.i - 1; i <= c.i; i++) for (var k = c.k - 1; k <= c.k; k++) {
          if (faces.has(i + "," + k)) continue;
          faces.add(i + "," + k);
          var a = point(i, k), b = point(i + 1, k), d = point(i, k + 1), e = point(i + 1, k + 1);
          index.push(a, d, b, b, d, e);
        }
      });
      return { position: pos, heat: heat, at: at, index: index };
    }
    /** Points and triangles of the stream: thick in the middle, its edges under the ground. */
    stream() {
      var pos = [], heat = [], at = [], index = [], way = this.way, rows = way.length;
      for (var r = 0; r < rows; r++) {
        var p = way[r], before = way[Math.max(0, r - 2)], after = way[Math.min(rows - 1, r + 2)], dx = after.x - before.x, dz = after.z - before.z, l = Math.hypot(dx, dz) || 1;
        dx /= l; dz /= l;
        var gone = r * STEP, end = Math.sqrt(Math.max(0, 1 - smooth(rows * STEP - 16, rows * STEP, gone))), narrow = 1 - 0.4 * gone / (rows * STEP);
        for (var c = 0; c <= COLUMNS; c++) {
          var u = c / COLUMNS * 2 - 1, side = u < 0 ? 1.7 : 5.2;
          var out = u * HALF * narrow * (1 + 0.3 * waver(gone, side)) * end, x = p.x - dz * out, z = p.z + dx * out, thick = 1 - u * u * u * u;
          var y = this.ground(x, z) + (thick * 0.95 - 0.35) * (0.35 + 0.65 * end) - (1 - end) * 0.3;
          /* Where it leaves the lake it lies on it. */
          if (gone < 14) y = Math.max(y, this.level + 0.05 + thick * 0.1);
          pos.push(x, y, z); at.push(out, gone);
          heat.push((1 - smooth(0.35, 0.85, Math.abs(u))) * (1 - 0.45 * gone / (rows * STEP)) * smooth(0, 0.6, end));
          if (r && c) { var n = r * (COLUMNS + 1) + c; index.push(n - COLUMNS - 2, n - COLUMNS - 1, n - 1, n - COLUMNS - 1, n, n - 1); }
        }
      }
      return { position: pos, heat: heat, at: at, index: index };
    }
  }

  var NOISE = [
    "float lavaHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }",
    "float lavaNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);",
    "  return mix(mix(lavaHash(i), lavaHash(i + vec2(1.0, 0.0)), f.x), mix(lavaHash(i + vec2(0.0, 1.0)), lavaHash(i + vec2(1.0, 1.0)), f.x), f.y); }",
    "float lavaLayers(vec2 p) { return lavaNoise(p) * 0.55 + lavaNoise(p * 2.1 + 7.3) * 0.28 + lavaNoise(p * 4.3 + 1.7) * 0.17; }"
  ].join("\n");

  /** Dark crust that drifts on the glow and breaks open: more where it is hot. */
  function lavaMaterial(THREE, clock, flows) {
    var material = new THREE.MeshStandardMaterial({ color: 0x2b2522, roughness: 0.95 });
    material.polygonOffset = true; material.polygonOffsetFactor = -1; material.polygonOffsetUnits = -4;
    material.onBeforeCompile = function (shader) {
      shader.uniforms.uLavaTime = clock;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec2 aAt;\nattribute float aHeat;\nvarying vec3 vLava;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLava = vec3(aAt, aHeat);");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vLava;\nuniform float uLavaTime;\n" + NOISE)
        .replace("#include <color_fragment>", [
          "#include <color_fragment>",
          "vec2 lavaAt = vLava.xy * " + (flows ? "vec2(0.42, 0.24)" : "0.22") + (flows ? " - vec2(0.0, uLavaTime * 0.11);" : ";"),
          "vec2 lavaTurn = vec2(lavaLayers(lavaAt * 0.6 + uLavaTime * 0.02), lavaLayers(lavaAt * 0.6 + 9.0 - uLavaTime * 0.017));",
          "float lavaCrust = lavaLayers(lavaAt * 1.3 + lavaTurn * 1.6" + (flows ? "" : " + uLavaTime * 0.012") + ");",
          "float lavaSeam = 1.0 - clamp(abs(lavaCrust - 0.5) * 2.0 / (0.08 + 0.24 * vLava.z), 0.0, 1.0);",
          "/* From afar the pattern runs together to one even glow. */",
          "lavaSeam = mix(lavaSeam, 0.55, smoothstep(120.0, 500.0, length(vViewPosition)));",
          "float lavaGlow = lavaSeam * smoothstep(0.02, 0.45, vLava.z) * (0.9 + 0.1 * sin(uLavaTime * 0.9 + vLava.x * 0.3));",
          "diffuseColor.rgb *= 0.55 + 0.9 * lavaNoise(lavaAt * 9.0 + lavaTurn * 3.0);"
        ].join("\n"))
        .replace("#include <emissivemap_fragment>", [
          "#include <emissivemap_fragment>",
          "totalEmissiveRadiance += mix(vec3(0.05, 0.006, 0.001) * vLava.z, vec3(1.3, 0.17, 0.010), smoothstep(0.05, 0.6, lavaGlow));",
          "totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(2.1, 0.58, 0.05), smoothstep(0.6, 1.0, lavaGlow));"
        ].join("\n"));
    };
    material.customProgramCacheKey = function () { return "volcano-lava-" + !!flows; };
    return material;
  }

  function create(THREE, scene, ground, volcano) {
    var plan = new LavaPlan(ground, volcano), clock = { value: 0 };
    [plan.lake(), plan.stream()].forEach(function (shape, flows) {
      var geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(shape.position, 3));
      geometry.setAttribute("aAt", new THREE.Float32BufferAttribute(shape.at, 2));
      geometry.setAttribute("aHeat", new THREE.Float32BufferAttribute(shape.heat, 1));
      geometry.setIndex(shape.index);
      geometry.computeVertexNormals();
      var mesh = new THREE.Mesh(geometry, lavaMaterial(THREE, clock, flows));
      mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
      scene.add(mesh);
    });
    return { plan: plan, clock: clock };
  }

  InselAdventure.VolcanoLava = { LavaPlan: LavaPlan, create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.VolcanoLava;
})(typeof window !== "undefined" ? window : globalThis);
