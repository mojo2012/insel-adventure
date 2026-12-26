/**
 * Insel Adventure - statues of the people of the sun.
 *
 * Every figure is a signed distance field, polygonised once and then set up
 * wherever it is needed: a colossal head, a seated guardian, a standing figure
 * that points the way, the same one without its feet, and a feathered snake.
 * Weather has rounded the edges and knocked pieces off. y is up, z is where
 * the figure looks. Metres.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  if (typeof module !== "undefined" && module.exports && !InselAdventure.MeshTools) require("./mesh-tools.js");
  var MeshTools = InselAdventure.MeshTools, fields = MeshTools.fields, smin = fields.smin, smax = fields.smax, ell = fields.ellipsoid, cone = fields.cone, box = fields.box;

  /** Uneven surface and pitted stone. */
  function weather(x, y, z) {
    return 0.012 * Math.sin(x * 5.1 + y * 3.3) * Math.sin(z * 4.7 - y * 2.1) + 0.008 * Math.sin(x * 13 + z * 5) * Math.sin(y * 11 - z * 9);
  }
  /** Piece knocked off by a ball of stone. */
  function chip(d, x, y, z, cx, cy, cz, r) { return smax(d, r - Math.hypot(x - cx, y - cy, z - cz), 0.05); }
  /** Broad face with heavy lids, for a head of radius s around cy, cz. */
  function face(d, x, y, z, cy, cz, s) {
    if (d > s * 0.6 || z < cz) return d;
    var a = Math.abs(x) / s, h = (y - cy) / s, f = (z - cz) / s, q = d / s;
    q = smin(q, ell(a, h, f, 0.36, 0.30, 0.86, 0.40, 0.11, 0.20), 0.10);
    q = smax(q, -ell(a, h, f, 0.38, 0.09, 1.02, 0.27, 0.15, 0.20), 0.07);
    q = smin(q, ell(a, h, f, 0.38, 0.09, 0.82, 0.21, 0.105, 0.13), 0.03);
    q = smin(q, cone(a, h, f, 0, 0.28, 0.93, 0, -0.18, 1.10, 0.085, 0.15), 0.07);
    q = smin(q, ell(a, h, f, 0.13, -0.20, 1.03, 0.12, 0.09, 0.13), 0.05);
    q = smin(q, ell(a, h, f, 0.52, -0.22, 0.62, 0.32, 0.34, 0.30), 0.14);
    q = smin(q, ell(a, h, f, 0, -0.46, 0.88, 0.40, 0.085, 0.22), 0.04);
    q = smin(q, ell(a, h, f, 0, -0.63, 0.84, 0.33, 0.10, 0.22), 0.04);
    return q * s;
  }

  /* bounds, size of a cell and distance to the surface; body: boxes to walk
     around [x, z, half x, half z, top]. */
  var FIGURES = {
    head: {
      bounds: [-1.5, -0.7, -1.4, 1.5, 2.75, 1.55], cell: 0.062, body: [[0, 0, 1.05, 1.05, 2.4]],
      field: function (x, y, z) {
        var a = Math.abs(x), d = smin(ell(x, y, z, 0, 1.15, 0, 1.03, 1.32, 1.05), ell(x, y, z, 0, 0.35, 0.05, 0.86, 0.85, 0.90), 0.3);
        d = face(d, x, y, z, 1.15, 0.02, 1.0);
        /* Cap with a broad band and the sun on it. */
        d = Math.min(d, smax(ell(x, y, z, 0, 1.20, -0.03, 1.14, 1.42, 1.16), 1.66 - y, 0.08));
        d = smin(d, smax(ell(x, y, z, 0, 1.18, -0.02, 1.22, 1.52, 1.24), Math.abs(y - 1.78) - 0.15, 0.05), 0.02);
        var r = Math.hypot(x, y - 1.80), ray = 0.03 * Math.cos(Math.atan2(y - 1.80, x) * 10);
        d = smin(d, smax(r - 0.27 - ray, Math.abs(z - 1.10) - 0.14, 0.03), 0.02);
        d = smax(d, -smax(Math.abs(r - 0.17) - 0.025, 1.19 - z, 0.02), 0.02);
        /* Ears with heavy discs. */
        d = smin(d, box(a, y, z, 1.03, 1.12, -0.05, 0.13, 0.36, 0.22, 0.08), 0.06);
        d = smin(d, smax(Math.hypot(y - 0.70, z - 0.02) - 0.24, Math.abs(a - 1.08) - 0.12, 0.05), 0.03);
        d = smax(d, 0.09 - Math.hypot(y - 0.70, z - 0.02, (a - 1.24) * 0.8), 0.03);
        d = chip(d, x, y, z, -0.95, 2.35, 0.55, 0.55); d = chip(d, x, y, z, 1.25, 1.70, -0.6, 0.35);
        return d + weather(x, y, z);
      }
    },
    guardian: {
      bounds: [-1.25, -0.5, -1.1, 1.25, 3.65, 1.35], cell: 0.058, body: [[0, 0, 0.95, 0.95, 1.3], [0, -0.2, 0.6, 0.5, 3.1]],
      field: function (x, y, z) {
        var a = Math.abs(x), d = box(x, y, z, 0, 0.02, 0.05, 1.05, 0.30, 1.0, 0.07);
        d = Math.min(d, box(x, y, z, 0, 0.62, -0.22, 0.72, 0.42, 0.55, 0.08));
        d = smin(d, cone(x, y, z * 1.15, 0, 1.05, -0.22, 0, 1.90, -0.22, 0.50, 0.46), 0.08);
        d = smin(d, ell(x, y, z, 0, 1.92, -0.18, 0.70, 0.26, 0.34), 0.12);
        /* Legs, arms resting on the knees. */
        d = smin(d, cone(a, y, z, 0.32, 1.02, -0.05, 0.36, 1.02, 0.58, 0.25, 0.22), 0.06);
        d = smin(d, cone(a, y, z, 0.36, 0.95, 0.60, 0.35, 0.36, 0.62, 0.21, 0.17), 0.05);
        d = smin(d, box(a, y, z, 0.35, 0.40, 0.74, 0.15, 0.10, 0.24, 0.06), 0.04);
        d = smin(d, cone(a, y, z, 0.68, 1.88, -0.16, 0.72, 1.34, 0.02, 0.17, 0.14), 0.05);
        d = smin(d, cone(a, y, z, 0.72, 1.34, 0.02, 0.42, 1.27, 0.56, 0.13, 0.11), 0.04);
        /* The sun on the chest. */
        var r = Math.hypot(x, y - 1.58);
        d = smin(d, smax(r - 0.27 - 0.03 * Math.cos(Math.atan2(y - 1.58, x) * 12), Math.abs(z - 0.24) - 0.09, 0.02), 0.02);
        d = smax(d, -smax(Math.abs(r - 0.17) - 0.022, 0.29 - z, 0.02), 0.015);
        d = Math.min(d, face(ell(x, y, z, 0, 2.45, -0.10, 0.40, 0.46, 0.40), x, y, z, 2.45, -0.10, 0.39));
        d = smin(d, box(a, y, z, 0.42, 2.35, -0.12, 0.07, 0.20, 0.11, 0.04), 0.03);
        /* Crown of feathers. */
        var up = Math.atan2(x, y - 2.45), out = Math.hypot(x * 1.15, (y - 2.45) * 0.86);
        d = smin(d, smax(ell(x, y, z, 0, 2.5, -0.1, 0.48, 0.5, 0.48), 2.68 - y, 0.03), 0.02);
        d = smin(d, smax(smax(out - 0.86 - 0.07 * Math.cos(up * 13), Math.abs(z + 0.16) - 0.08 - 0.035 * Math.cos(up * 13), 0.03), (Math.abs(up) - 1.28) * 0.5, 0.04), 0.03);
        d = chip(d, x, y, z, 0.85, 3.2, 0, 0.42); d = chip(d, x, y, z, -1.05, 0.3, 1.05, 0.30);
        return d + weather(x, y, z);
      }
    },
    pointer: { bounds: [-1.0, -0.5, -0.9, 1.0, 3.75, 1.75], cell: 0.056, body: [[0, 0, 0.62, 0.62, 3.2]], field: function (x, y, z) { return standing(x, y, z, true); } },
    /* Broke off above the ankles; lies on its back when it is turned over. */
    torso: { bounds: [-1.0, 0.75, -0.9, 1.0, 3.75, 0.95], cell: 0.056, body: [], field: function (x, y, z) { return smax(standing(x, y, z, false), 0.95 + 0.10 * Math.sin(x * 6) + 0.14 * z - y, 0.04); } },
    feet: { bounds: [-1.0, -0.5, -0.9, 1.0, 1.05, 1.0], cell: 0.056, body: [[0, 0, 0.62, 0.62, 0.75]], field: function (x, y, z) { return smax(standing(x, y, z, false), y - 0.72 - 0.10 * Math.sin(x * 6) - 0.14 * z, 0.04); } },
    snake: {
      bounds: [-1.15, -0.9, -6.6, 1.15, 2.5, 2.3], cell: 0.075, body: [[0, 0.9, 0.62, 1.0, 1.9], [0, -0.3, 0.6, 0.5, 1.3], [0, -3.05, 0.42, 1.15, 1.0], [0, -5.4, 0.32, 0.8, 0.6]],
      field: function (x, y, z) {
        var a = Math.abs(x);
        /* Neck out of the ground, head level, mouth open. */
        var d = smin(cone(x, y, z, 0, -0.9, -0.75, 0, 0.75, -0.25, 0.50, 0.48), cone(x, y, z, 0, 0.75, -0.25, 0, 1.25, 0.45, 0.48, 0.46), 0.2);
        d = smin(d, box(x, y, z, 0, 1.42, 1.02, 0.56, 0.30, 0.80, 0.20), 0.12);
        d = smin(d, box(x, y, z, 0, 0.72 - (z - 0.9) * 0.16, 1.00, 0.46, 0.13, 0.68, 0.10), 0.08);
        d = smin(d, ell(a, y, z, 0.40, 1.72, 0.78, 0.22, 0.17, 0.30), 0.05);
        d = smax(d, 0.13 - Math.hypot(a - 0.60, y - 1.66, z - 0.86), 0.03);
        d = smin(d, Math.hypot(a - 0.54, y - 1.66, z - 0.86) - 0.09, 0.02);
        d = smax(d, 0.07 - Math.hypot(a - 0.20, y - 1.60, z - 1.80), 0.03);
        d = smin(d, cone(a, y, z, 0.38, 1.20, 1.58, 0.36, 0.86, 1.66, 0.085, 0.02), 0.02);
        d = smin(d, cone(a, y, z, 0.12, 1.20, 1.72, 0.12, 1.00, 1.74, 0.065, 0.03), 0.02);
        d = smin(d, box(x, y, z, 0, 0.86 - (z - 1.5) * 0.25, 1.55, 0.12, 0.035, 0.45, 0.03), 0.02);
        /* Collar of feathers. */
        var turn = Math.atan2(x, y - 1.15), out = Math.hypot(x, y - 1.15), lean = z - 0.16 + out * 0.22;
        d = smin(d, smax(smax(out - 0.95 - 0.08 * Math.cos(turn * 13), Math.abs(lean) - 0.09 - 0.025 * Math.cos(turn * 13), 0.03), 0.35 - y, 0.05), 0.04);
        /* Two bows of the body with scales. */
        [[-3.05, 1.05, 0.40], [-5.4, 0.70, 0.31]].forEach(function (b) {
          var ring = Math.hypot(z - b[0], y + 0.35) - b[1], along = Math.atan2(y + 0.35, z - b[0]) * b[1];
          d = Math.min(d, Math.hypot(ring, x) - b[2] - 0.022 * Math.cos(along * 16) * Math.cos(Math.atan2(x, ring) * 7));
        });
        d = chip(d, x, y, z, 0.75, 1.95, 0.05, 0.34);
        return d + weather(x, y, z);
      }
    }
  };
  function standing(x, y, z, points) {
    var a = Math.abs(x), d = box(x, y, z, 0, 0.0, 0.02, 0.72, 0.30, 0.68, 0.06);
    d = Math.min(d, box(x, y, z, 0, 0.36, 0.02, 0.56, 0.12, 0.54, 0.05));
    d = smin(d, box(a, y, z, 0.20, 0.53, 0.18, 0.14, 0.09, 0.28, 0.06), 0.03);
    d = smin(d, cone(a, y, z, 0.20, 0.50, 0.0, 0.21, 1.25, 0, 0.14, 0.19), 0.05);
    /* Skirt with a belt, chest, shoulders. */
    d = smin(d, smax(cone(x, y, z * 1.25, 0, 1.0, 0, 0, 1.75, 0, 0.48, 0.33), 1.0 - y, 0.04), 0.03);
    d = smax(d, -smax(0.42 - Math.hypot(x, z * 1.25), Math.abs(((y * 8) % 1) - 0.5) * 0.12 + (y > 1.1 && y < 1.55 ? 0 : 1), 0.01), 0.01);
    d = smin(d, smax(Math.hypot(x, z * 1.25) - 0.41, Math.abs(y - 1.68) - 0.07, 0.03), 0.02);
    d = smin(d, cone(x, y, z * 1.3, 0, 1.75, 0, 0, 2.25, 0, 0.33, 0.38), 0.06);
    d = smin(d, ell(x, y, z, 0, 2.32, 0, 0.55, 0.20, 0.26), 0.10);
    var r = Math.hypot(x, y - 2.08);
    d = smin(d, smax(r - 0.17 - 0.02 * Math.cos(Math.atan2(y - 2.08, x) * 10), Math.abs(z - 0.27) - 0.07, 0.02), 0.02);
    if (points) {
      d = smin(d, cone(x, y, z, 0.52, 2.30, 0.0, 0.50, 2.22, 0.60, 0.15, 0.125), 0.05);
      d = smin(d, cone(x, y, z, 0.50, 2.22, 0.60, 0.42, 2.27, 1.12, 0.125, 0.10), 0.03);
      d = smin(d, box(x, y, z, 0.41, 2.27, 1.25, 0.075, 0.11, 0.13, 0.05), 0.04);
      d = smin(d, cone(x, y, z, 0.41, 2.32, 1.32, 0.39, 2.33, 1.60, 0.055, 0.045), 0.02);
    } else d = smin(d, smin(cone(x, y, z, 0.54, 2.28, 0, 0.60, 1.80, 0.06, 0.15, 0.12), cone(x, y, z, 0.60, 1.80, 0.06, 0.14, 1.80, 0.38, 0.12, 0.09), 0.04), 0.04);
    d = smin(d, smin(cone(x, y, z, -0.54, 2.28, 0, -0.60, 1.80, 0.06, 0.15, 0.12), cone(x, y, z, -0.60, 1.80, 0.06, -0.14, 1.86, 0.38, 0.12, 0.09), 0.04), 0.04);
    d = Math.min(d, face(ell(x, y, z, 0, 2.80, 0.02, 0.34, 0.40, 0.34), x, y, z, 2.80, 0.02, 0.335));
    d = smin(d, box(a, y, z, 0.36, 2.72, 0, 0.06, 0.17, 0.10, 0.04), 0.03);
    /* Tall headdress. */
    d = smin(d, box(x, y, z, 0, 3.12, -0.02, 0.38 + (y - 3.0) * 0.25, 0.13, 0.33, 0.05), 0.02);
    d = smin(d, box(x, y, z, 0, 3.38, -0.05, 0.30 + 0.03 * Math.cos(x * 40), 0.20, 0.17, 0.05), 0.02);
    d = chip(d, x, y, z, 0.45, 3.62, 0, 0.30);
    return d + weather(x, y, z);
  }

  var meshes = {};
  /** The figure as { pos, nor, col, idx }; coarse for slow computers. */
  function mesh(name, coarse) {
    var key = name + (coarse ? "-" : "");
    if (meshes[key]) return meshes[key];
    var figure = FIGURES[name], m = MeshTools.polygonise(figure.field, figure.bounds, figure.cell * (coarse ? 1.7 : 1)), p = m.pos, n = m.nor;
    m.col = [];
    for (var i = 0; i < p.length; i += 3) {
      /* Dirt and damp in every hollow. */
      var open = 0;
      [0.10, 0.28].forEach(function (d) { open += Math.max(0, Math.min(1, figure.field(p[i] + n[i] * d, p[i + 1] + n[i + 1] * d, p[i + 2] + n[i + 2] * d) / d)) / 2; });
      m.col.push(0.30 + 0.72 * open);
    }
    return (meshes[key] = m);
  }
  /**
   * Sets a figure up in a kit. at: position; o: rot (around y), tiltX, tiltZ,
   * scale, mat, tone, coarse. Returns the function from figure to place.
   */
  function put(kit, name, at, o) {
    var THREE = kit.THREE, m = mesh(name, o.coarse), out = kit.part(o.mat || "stone"), base = out.pos.length / 3, tone = o.tone || 1, s = o.scale || 1;
    var turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(o.tiltX || 0, o.rot || 0, o.tiltZ || 0, "YXZ")), v = new THREE.Vector3(), i;
    function place(x, y, z) { v.set(x * s, y * s, z * s).applyQuaternion(turn); return [v.x + at[0], v.y + at[1], v.z + at[2]]; }
    for (i = 0; i < m.pos.length; i += 3) {
      var p = place(m.pos[i], m.pos[i + 1], m.pos[i + 2]), t = m.col[i / 3] * tone;
      out.pos.push(p[0], p[1], p[2]);
      v.set(m.nor[i], m.nor[i + 1], m.nor[i + 2]).applyQuaternion(turn);
      out.nor.push(v.x, v.y, v.z); out.uv.push(0, 0); out.col.push(t * 1.02, t, t * 0.94);
    }
    for (i = 0; i < m.idx.length; i++) out.idx.push(base + m.idx[i]);
    return place;
  }

  InselAdventure.StoneFigures = { FIGURES: FIGURES, mesh: mesh, put: put };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.StoneFigures;
})(typeof window !== "undefined" ? window : globalThis);
