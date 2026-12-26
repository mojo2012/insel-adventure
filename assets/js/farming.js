/**
 * Insel Adventure - fields, sowing and harvesting grain.
 *
 * Farm remembers tilled cells of a world-wide grid, what was sown when, and
 * where wild grain was cut. Times are absolute game hours. It is pure and runs
 * without Three.js. create() draws the furrows and stalks around the player.
 *
 * Farm.TOOLS lists the tools that harvest; a new blade only needs a line there.
 */
(function (global) {
  "use strict";
  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp, smooth = MathUtils.smooth;

  function hash(a, b, c) {
    var h = Math.imul(a ^ Math.imul(b, 374761393) ^ Math.imul(c, 1103515245), 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  class Farm {
    /** wild: [{ x, z }] clumps of wild grain; their order must not change.
        version counts every change, changes only those of the tilled ground. */
    constructor(wild) { this.wild = wild || []; this.reset(); }
    reset() { this.cells = new Map(); this.wildCut = new Map(); this.version = (this.version || 0) + 1; this.changes = (this.changes || 0) + 1; }
    /** Middle of the cell a point lies in, with the cell itself if tilled. */
    spotAt(x, z) {
      var i = Math.floor(x / Farm.CELL), j = Math.floor(z / Farm.CELL);
      return { i: i, j: j, x: (i + 0.5) * Farm.CELL, z: (j + 0.5) * Farm.CELL, cell: this.cells.get(i + "," + j) || null };
    }
    has(i, j) { return this.cells.has(i + "," + j); }
    till(x, z, now) {
      var s = this.spotAt(x, z);
      if (s.cell || this.cells.size >= Farm.MOST) return false;
      this.cells.set(s.i + "," + s.j, { i: s.i, j: s.j, x: s.x, z: s.z, tilled: now, sown: null });
      this.version++; this.changes++;
      return true;
    }
    sow(cell, now) {
      if (!cell || cell.sown != null) return false;
      cell.sown = now; this.version++;
      return true;
    }
    /** 0 just sown .. 1 ripe; null where nothing grows. */
    static growth(cell, now) { return cell.sown == null ? null : clamp((now - cell.sown) / Farm.GROW_HOURS, 0, 1); }
    static hoursLeft(cell, now) { return Math.max(0, Farm.GROW_HOURS - (now - cell.sown)); }
    wildStands(index, now) { return !this.wildCut.has(index) || now - this.wildCut.get(index) >= Farm.WILD_HOURS; }
    /** What is ripe within the radius: { cells, wild (indices), x, z of the nearest } or null. */
    ripeNear(x, z, radius, now) {
      var self = this, best = 1e9, out = { cells: [], wild: [], x: x, z: z }, reach = Math.ceil(radius / Farm.CELL);
      function near(o) {
        var d = Math.hypot(o.x - x, o.z - z);
        if (d > radius) return false;
        if (d < best) { best = d; out.x = o.x; out.z = o.z; }
        return true;
      }
      var at = this.spotAt(x, z);
      for (var i = at.i - reach; i <= at.i + reach; i++) {
        for (var j = at.j - reach; j <= at.j + reach; j++) {
          var cell = this.cells.get(i + "," + j);
          if (cell && Farm.growth(cell, now) === 1 && near(cell)) out.cells.push(cell);
        }
      }
      this.wild.forEach(function (w, index) { if (self.wildStands(index, now) && near(w)) out.wild.push(index); });
      return best < 1e9 ? out : null;
    }
    /** Cuts what ripeNear() found; returns the grain it gives. */
    harvest(found, now) {
      found.cells.forEach(function (cell) { cell.sown = null; cell.tilled = now; });
      found.wild.forEach(function (index) { this.wildCut.set(index, now); }, this);
      this.version++;
      return found.cells.length * Farm.YIELD + found.wild.length * Farm.WILD_YIELD;
    }
    /** Crops where wet(x, z) are hours further than time alone would have them. */
    water(hours, now, wet) {
      var changed = false;
      this.cells.forEach(function (cell) {
        if (cell.sown === null || Farm.growth(cell, now) >= 1 || !wet(cell.x, cell.z)) return;
        cell.sown -= hours; changed = true;
      });
      if (changed) this.version++;
    }
    /** Makes room, for example for a building. */
    clear(x, z, radius) {
      this.cells.forEach(function (cell, key) {
        if (Math.hypot(cell.x - x, cell.z - z) < radius + Farm.CELL * 0.5) { this.cells.delete(key); this.version++; this.changes++; }
      }, this);
    }
    /** Fallow cells turn into meadow again. */
    prune(now) {
      this.cells.forEach(function (cell, key) {
        if (cell.sown == null && now - cell.tilled > Farm.FALLOW_HOURS) { this.cells.delete(key); this.version++; this.changes++; }
      }, this);
      this.wildCut.forEach(function (at, index) { if (now - at >= Farm.WILD_HOURS) this.wildCut.delete(index); }, this);
    }
    serialize() {
      function r(v) { return v == null ? null : Math.round(v * 10) / 10; }
      return {
        cells: Array.from(this.cells.values()).map(function (c) { return [c.i, c.j, r(c.tilled), r(c.sown)]; }),
        wild: Array.from(this.wildCut).map(function (e) { return [e[0], r(e[1])]; })
      };
    }
    restore(data, now) {
      this.reset();
      function time(v) { return Number.isFinite(v) && v <= now + 1; }
      (data && Array.isArray(data.cells) ? data.cells : []).slice(0, Farm.MOST).forEach(function (e) {
        if (!Array.isArray(e) || !Number.isInteger(e[0]) || !Number.isInteger(e[1]) || !time(e[2]) || e[3] != null && !time(e[3])) return;
        this.till((e[0] + 0.5) * Farm.CELL, (e[1] + 0.5) * Farm.CELL, e[2]);
        if (e[3] != null) this.sow(this.cells.get(e[0] + "," + e[1]), e[3]);
      }, this);
      (data && Array.isArray(data.wild) ? data.wild : []).forEach(function (e) {
        if (Array.isArray(e) && this.wild[e[0]] && time(e[1])) this.wildCut.set(e[0], e[1]);
      }, this);
      this.prune(now);
    }
  }
  Farm.CELL = 1.5;            // metres
  Farm.MOST = 400;            // cells
  Farm.GROW_HOURS = 60;
  Farm.WILD_HOURS = 120;
  Farm.FALLOW_HOURS = 240;
  Farm.YIELD = 3;             // grains from a cell sown with one
  Farm.WILD_YIELD = 1;
  /** Tools that harvest: reach of one stroke in metres and the strength it takes. */
  Farm.TOOLS = {
    scythe: { radius: 1.7, stamina: 2 },
    sickle: { radius: 0.9, stamina: 1.5 }
  };

  /* ---------- Presentation ---------- */

  var REACH = 90, STEP = 18;   // metres drawn, metres walked before it is redone

  /** A clump of stalks one metre high, thin blades with bearded ears. */
  function clumpGeometry(THREE) {
    var pos = [], col = [], idx = [], normal = [];
    function strip(points, color) {
      points.forEach(function (p, i) {
        var n = pos.length / 3, w = p[3], a = p[4];
        pos.push(p[0] - Math.cos(a) * w, p[1], p[2] - Math.sin(a) * w, p[0] + Math.cos(a) * w, p[1], p[2] + Math.sin(a) * w);
        for (var s = 0; s < 2; s++) { normal.push(0, 1, 0); col.push(color[0], color[1], color[2]); }
        if (i) idx.push(n - 2, n - 1, n, n, n - 1, n + 1);
      });
    }
    for (var k = 0; k < 11; k++) {
      var a = hash(k, 1, 3) * 6.283, r = 0.05 + 0.21 * Math.sqrt(hash(k, 2, 3)), x = Math.cos(a) * r, z = Math.sin(a) * r;
      var tall = 0.80 + 0.22 * hash(k, 3, 3), lean = 0.10 * tall, dx = Math.cos(a) * lean, dz = Math.sin(a) * lean, turn = hash(k, 4, 3) * 3.14;
      strip([[x, 0, z, 0.007, turn], [x + dx * 0.4, tall * 0.55, z + dz * 0.4, 0.006, turn], [x + dx, tall * 0.88, z + dz, 0.004, turn]], [0.78, 0.80, 0.55]);
      /* Ear: two crossed diamonds, nodding outwards. */
      for (var c = 0; c < 2; c++) {
        var t = turn + c * 1.571;
        strip([[x + dx, tall * 0.87, z + dz, 0.004, t], [x + dx * 1.15, tall * 0.91, z + dz * 1.15, 0.012, t],
          [x + dx * 1.45, tall * 0.98, z + dz * 1.45, 0.010, t], [x + dx * 1.8, tall * 1.07, z + dz * 1.8, 0.001, t]], [1.10, 0.98, 0.72]);
      }
      if (k % 2) strip([[x, tall * 0.25, z, 0.004, turn], [x + dx * 1.6, tall * 0.52, z + dz * 1.6, 0.010, turn], [x + dx * 3, tall * 0.44, z + dz * 3, 0.001, turn]], [0.70, 0.84, 0.48]);
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    return geo;
  }

  /**
   * options: farm, heightAt(x, z), map (soil texture), soil (scan of soil, optional), wind(material).
   * Returns { group, update(x, z, now) }.
   */
  function create(THREE, options) {
    var farm = options.farm, group = new THREE.Group(), CELL = Farm.CELL;
    var soil = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ map: options.map, vertexColors: true }));
    if (options.soil) {
      soil.material.map = options.soil.map; soil.material.bumpMap = options.soil.bump; soil.material.bumpScale = 3;
      soil.material.color.setScalar(0.51 / options.soil.mean[1]);   // as light as the sand before
    }
    soil.receiveShadow = true; soil.frustumCulled = true; soil.visible = false;
    var stalkGeo = clumpGeometry(THREE);
    var stalkMat = options.wind(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    var crops = null, seen = "", dummy = new THREE.Object3D(), tint = new THREE.Color();
    var young = new THREE.Color(0x6f9c34), ripe = new THREE.Color(0xb8a268);
    group.add(soil);

    /* Four furrows per cell that run on into the next one. */
    var ROWS = 17, COLS = 4;
    function plough(cells) {
      soil.visible = cells.length > 0;
      soil.geometry.dispose();
      soil.geometry = new THREE.BufferGeometry();
      if (!cells.length) return;
      var pos = [], col = [], uv = [], idx = [];
      cells.forEach(function (c) {
        var open = { w: !farm.has(c.i - 1, c.j), e: !farm.has(c.i + 1, c.j), n: !farm.has(c.i, c.j - 1), s: !farm.has(c.i, c.j + 1) };
        var first = pos.length / 3, wet = c.sown != null ? 0.86 : 1;
        for (var r = 0; r < ROWS; r++) {
          for (var q = 0; q < COLS; q++) {
            var u = q / (COLS - 1), v = r / (ROWS - 1), x = (c.i + u) * CELL, z = (c.j + v) * CELL;
            var ridge = 0.5 - 0.5 * Math.cos(v * 4 * 2 * Math.PI), rough = hash(Math.round(x * 20), Math.round(z * 20), 7);
            var edge = open.w && !q || open.e && q === COLS - 1 || open.n && !r || open.s && r === ROWS - 1;
            pos.push(x, options.heightAt(x, z) + (edge ? -0.04 : 0.035 + 0.085 * ridge + 0.03 * rough), z);
            var k = (0.55 + 0.45 * ridge) * (0.85 + 0.3 * rough) * wet;
            col.push(0.60 * k, 0.40 * k, 0.26 * k);
            uv.push(x / 1.7, z / 1.7);
            if (r && q) { var n = first + r * COLS + q; idx.push(n - COLS - 1, n - 1, n - COLS, n - COLS, n - 1, n); }
          }
        }
      });
      soil.geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      soil.geometry.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      soil.geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      soil.geometry.setIndex(idx);
      soil.geometry.computeVertexNormals();
    }
    function plant(list) {
      if (!crops || crops.instanceMatrix.count < list.length) {
        if (crops) { group.remove(crops); crops.dispose(); }
        crops = new THREE.InstancedMesh(stalkGeo, stalkMat, Math.max(256, Math.ceil(list.length * 1.4)));
        crops.setColorAt(0, tint);
        crops.castShadow = crops.receiveShadow = true;
        group.add(crops);
      }
      crops.count = list.length; crops.visible = list.length > 0;
      list.forEach(function (p, n) {
        dummy.position.set(p.x, options.heightAt(p.x, p.z) - 0.02, p.z);
        dummy.rotation.set(0, p.turn, 0);
        dummy.scale.set(mix(0.55, 1, p.g), p.high * mix(0.10, 1, smooth(0, 0.85, p.g)), mix(0.55, 1, p.g));
        dummy.updateMatrix();
        crops.setMatrixAt(n, dummy.matrix);
        crops.setColorAt(n, tint.copy(young).lerp(ripe, smooth(0.6, 1, p.g)).multiplyScalar(p.light));
      });
      crops.instanceMatrix.needsUpdate = crops.instanceColor.needsUpdate = true;
      if (list.length) crops.computeBoundingSphere();
    }
    return {
      group: group,
      /** Call every frame; it only works when something changed. */
      update: function (x, z, now) {
        var key = farm.version + "|" + Math.floor(now / 1.5) + "|" + Math.round(x / STEP) + "," + Math.round(z / STEP);
        if (key === seen) return;
        seen = key;
        farm.prune(now);
        var cells = Array.from(farm.cells.values()).filter(function (c) { return Math.hypot(c.x - x, c.z - z) < REACH; }), list = [];
        cells.forEach(function (c) {
          var g = Farm.growth(c, now);
          if (g === null) return;
          for (var k = 0; k < 12; k++) {
            /* Sown along the furrows. */
            list.push({ g: g, turn: hash(c.i, c.j, k) * 6.283, high: 0.92 + 0.16 * hash(c.j, c.i, k), light: 0.85 + 0.25 * hash(k, c.i, c.j),
              x: (c.i + (k % 3 + 0.5 + (hash(c.i, k, c.j) - 0.5) * 0.5) / 3) * CELL,
              z: (c.j + (Math.floor(k / 3) + 0.5 + (hash(k, c.j, c.i) - 0.5) * 0.35) / 4) * CELL });
          }
        });
        farm.wild.forEach(function (w, i) {
          if (Math.hypot(w.x - x, w.z - z) > REACH || !farm.wildStands(i, now)) return;
          for (var k = 0; k < 3; k++) {
            var a = hash(i, k, 21) * 6.283, d = 0.32 * k * 0.6;
            list.push({ g: 1, x: w.x + Math.cos(a) * d, z: w.z + Math.sin(a) * d, turn: a, high: 0.82 + 0.3 * hash(i, k, 22), light: 0.82 + 0.3 * hash(i, k, 23) });
          }
        });
        plough(cells); plant(list);
      }
    };
  }

  InselAdventure.Farm = Farm;
  InselAdventure.Farming = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = { Farm: Farm };
})(typeof window !== "undefined" ? window : globalThis);
