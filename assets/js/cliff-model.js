/**
 * Insel Adventure - rock face of the great sea cliff.
 *
 * The ground grid is too coarse for a wall that rises tens of metres within a
 * few steps. This sheet of rock stands just in front of it, with fissures,
 * hard and soft layers and broken blocks, and leaves the cave doors open.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MeshTools = InselAdventure.MeshTools, MathUtils = InselAdventure.MathUtils, mix = MathUtils.lerp, smooth = MathUtils.smooth;

  /**
   * o: { places (TerrainPlaces), noise, ground(x, z), fields (CaveFields of
   * the dwellings), material, step } - returns { mesh, spots } where spots are
   * places on the face for plants.
   */
  function create(THREE, o) {
    var CLIFF = InselAdventure.TerrainPlaces.CLIFF, frame = o.places.cliff, n = o.noise, step = o.step || 1.2;
    var pos = [], idx = [], col = [], keep = [], spots = [];
    function height(a, s) { var p = o.places.coastPoint(frame, a, s); return o.ground(p.x, p.z); }

    /**
     * Foot and brink of the wall between s0 and s1 inland. The sheet covers
     * nothing but the wall: what is flat belongs to the ground, so the rock
     * never lies on a meadow and nobody walks half sunk into it.
     */
    function wall(a, s0, s1) {
      var foot = null, brink = null, h = height(a, s0);
      for (var s = s0; s < s1; s += 0.4) {
        var up = height(a, s + 0.4);
        if (up - h > 0.2) { if (foot === null) foot = s; brink = s + 0.4; }
        h = up;
      }
      return foot === null ? null : { foot: foot, brink: brink, low: height(a, foot), high: height(a, brink) };
    }
    /** One sheet between two places along the coast, s0..s1 the way inland. */
    function sheet(from, to, s0, s1, rows) {
      var columns = Math.round((to - from) / step), first = pos.length / 3, i, k, line = [];
      for (i = 0; i <= columns; i++) {
        var a = from + (to - from) * i / columns, /** @type {any} */ face = wall(a, s0, s1), bare = !face || face.high - face.low < 2.5;
        if (bare) face = { foot: s0, brink: s0 + 1, low: height(a, s0), high: height(a, s0) + 1 };
        var y0 = face.low, y1 = face.high, s = face.foot, row = [], last = y0;
        for (k = 0; k <= rows; k++) {
          var y = mix(y0, y1, k / rows);
          while (s < face.brink && last < y) { s += 0.4; last = height(a, s); }
          row.push(s);
        }
        line.push({ a: a, y0: y0, y1: y1, s: row, bare: bare, brink: face.brink, front: /** @type {any[]} */ ([]) });
      }
      /* The foot reaches into the ground, also where it dips next to it. */
      var foots = line.map(function (c, i) { var y = c.y0; for (var q = -3; q <= 3; q++) if (line[i + q] && !line[i + q].bare) y = Math.min(y, line[i + q].y0); return y - 0.9; });
      line.forEach(function (c, i) { c.y0 = foots[i]; });
      /* In front of the ground everywhere, but without the corners of its grid. */
      var reach = Math.ceil(5 / step), soft = Math.max(1, Math.round(3.6 / step));
      line.forEach(function (c, i) {
        c.front = c.s.map(function (w, k) {
          for (var q = -reach; q <= reach; q++) { var other = line[i + q]; if (other && !other.bare) w = Math.min(w, other.s[k] + Math.abs(q) * step * 0.25); }
          return w;
        });
      });
      for (i = 0; i <= columns; i++) {
        for (k = 0; k <= rows; k++) {
          var c = line[i], w = 0, f = k / rows, sum = 0;
          for (var q = -soft; q <= soft; q++) {
            var side = line[i + q];
            for (var j = Math.max(0, k - 1); side && side.bare === c.bare && j <= Math.min(rows, k + 1); j++) { var weight = soft + 1 - Math.abs(q); w += side.front[j] * weight; sum += weight; }
          }
          w = Math.min(w / sum, c.s[k]);
          y = mix(c.y0, c.y1, f);
          var near = 1e9, open = c.bare, p = o.places.coastPoint(frame, c.a, w);
          o.fields.forEach(function (field) {
            if (Math.abs(field.place.a - c.a) > 20) return;
            var l = field.toLocal(p.x, p.z), h = y - field.place.h, rx = field.door.r + 1.9, ry = field.door.h + 1.7,
              d = (Math.hypot(l.x / rx, Math.max(0, h) / ry) - 1) * rx + 0.9 * n.value(p.x * 0.45 + p.z * 0.3, y * 0.5 + 11);
            if (h < -1.5) return;
            near = Math.min(near, d);
            if (h < 7) { var hole = field.caveLocal(l.x, h, Math.min(l.z, 1)); near = Math.min(near, hole - 0.3); if (hole < 0.45) open = true; }
            if (d < 0) open = true;
          });
          /* Fissures from top to bottom, layers across, blocks between. */
          /* The layers dip and pinch out, and all noise is sampled at a slant:
             along the axes its lattice would show as even stripes. */
          var layer = y * 0.21 + c.a * 0.022 + 1.5 * n.value(c.a * 0.021 + 4, y * 0.04 + 7), hard = smooth(-0.15, 0.5, n.value(c.a * 0.04 + 31, y * 0.05 + 17)), bench = layer - Math.floor(layer);
          var crack = Math.pow(1 - Math.abs(n.value(c.a * 0.075 + 3, y * 0.012 + 1)), 5), thin = Math.pow(1 - Math.abs(n.value(c.a * 0.23 + 9, y * 0.05)), 6);
          var out = 1.2 + 1.6 * n.value(c.a * 0.035 + 50, y * 0.045) + 0.7 * n.value(c.a * 0.15 + y * 0.09, y * 0.16 - c.a * 0.08 + 30) + 0.3 * n.value(c.a * 0.27 - y * 0.19, y * 0.29 + c.a * 0.17) +
            0.75 * hard * (smooth(0, 0.35, bench) - smooth(0.7, 1, bench)) - 2.2 * crack - 0.8 * thin + 0.5 * Math.sign(n.value(c.a * 0.11 + 5, y * 0.16 + 60));
          out = Math.max(0.15, out * smooth(0, 0.10, f) * smooth(1, 0.93, f)) * smooth(0, 7, near) + 0.12;
          if (f === 0) out = 0.5;
          p = o.places.coastPoint(frame, c.a, w - out);
          if (k === rows) {
            /* The last row turns inland and ends below the grass. */
            p = o.places.coastPoint(frame, c.a, c.brink + 1.8);
            y = Math.min(c.y1, o.ground(p.x, p.z)) - 0.7;
          }
          pos.push(p.x, y, p.z);
          var wet = smooth(3.2, 0.6, y), tone = 1 - 0.30 * crack - 0.22 * thin + 0.10 * hard * (bench - 0.5);
          col.push(tone * mix(1, 0.52, wet), tone * mix(0.97, 0.52, wet), tone * mix(0.90, 0.50, wet));
          keep.push(open ? 0 : 1);
          if (!open && f > 0.15 && f < 0.95 && bench > 0.86 && n.hash(i, k) > 0.965 && near > 3) spots.push([p.x, y, p.z]);
          if (i < columns && k < rows) {
            var at = first + i * (rows + 1) + k, r = at + rows + 1;
            idx.push(at, at + 1, r, r, at + 1, r + 1);
          }
        }
      }
    }
    var end = CLIFF.half + CLIFF.up + 4, start = -CLIFF.half - CLIFF.down - 6;
    sheet(-CLIFF.half - 70, end, 18, 44, 34);
    sheet(start, end, -8, 17, 28);
    sheet(end - 3, CLIFF.half + 270, -8, 42, 52);

    var tris = [];
    for (var i = 0; i < idx.length; i += 3) if (keep[idx[i]] + keep[idx[i + 1]] + keep[idx[i + 2]] === 3) tris.push(idx[i], idx[i + 1], idx[i + 2]);
    var g = MeshTools.bufferGeometry(THREE, { position: pos, color: col }, tris);
    g.computeVertexNormals();
    /* The sheet has to face the sea whichever way it was wound. */
    var out3 = o.places.coastPoint(frame, 0, -1), sum = 0, nor = g.attributes.normal;
    for (i = 0; i < nor.count; i += 97) sum += nor.getX(i) * out3.x + nor.getZ(i) * out3.z;
    if (sum < 0) { for (i = 0; i < tris.length; i += 3) { var t = tris[i]; tris[i] = tris[i + 1]; tris[i + 1] = t; } g.setIndex(tris); g.computeVertexNormals(); }
    var mesh = new THREE.Mesh(g, o.material);
    mesh.castShadow = mesh.receiveShadow = true;
    /* A single sheet would shade itself in fine stripes where the sun
       grazes it: for the shadow it stands a little further back. */
    mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ polygonOffset: true, polygonOffsetFactor: 6, polygonOffsetUnits: 24 });
    mesh.name = "cliff";
    return { mesh: mesh, spots: spots };
  }

  InselAdventure.CliffModel = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
