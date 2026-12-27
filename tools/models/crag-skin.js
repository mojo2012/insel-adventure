"use strict";
/*
 * What a crag looks like from afar: one skin of uneven triangles over all its blocks. It
 * takes fewer triangles than bare boxes would, and no row of flat steps gives the blocks
 * away. far.js writes it into assets/models/nature/crag-*.glb as the object "far".
 *
 * The blocks are seen from the front as a relief, with one point per mesh of a net, put
 * where the relief bends most. So the triangles follow the real edges and no two are alike.
 */

/**
 * A block: its middle, half its size, how far it is turned (about y) and how much its bed dips (about z).
 * @typedef {{ x: number, y: number, z: number, hx: number, hy: number, hz: number, turn: number, dip: number }} Block
 */
/** @typedef {{ x: number, y: number, z: number, rim: boolean }} Knot */
/** @typedef {(Knot | null)[]} Net */

const FINE = 0.4;   // metres between the points of the relief

/** The unevenness of the rock. @param {number} x @param {number} y @param {number} z */
function rough(x, y, z) {
  return 0.20 * Math.sin(x * 0.9 + y * 0.5 + 0.4) * Math.sin(z * 1.1 - y * 0.8 + 1.9) + 0.10 * Math.sin(x * 1.7 + y * 0.9 + 1.3) * Math.sin(z * 1.9 - y * 1.1) + 0.05 * Math.sin(x * 4.3 - z * 3.1 + 0.7) * Math.sin(y * 3.7 + z * 2.3 + 2.1);
}
/** Front of a block at a spot of the face, or null beside it; way -1: its back. @param {Block} b @param {number} x @param {number} y @param {number} way */
function frontOf(b, x, y, way) {
  const dx = x - b.x, dy = y - b.y, cd = Math.cos(b.dip), sd = Math.sin(b.dip), c = Math.cos(b.turn), s = Math.sin(b.turn);
  const along = (dx * cd + dy * sd - way * b.hz * s) / c, up = dy * cd - dx * sd, inside = Math.min(b.hx - Math.abs(along), b.hy - Math.abs(up));
  /* The joints between the blocks are closed; edges are a little worn. */
  if (inside < -0.14) return null;
  const worn = Math.max(0, 1 - Math.max(0, inside) / 0.5);
  return b.z + way * (b.hz * c - 0.3 * worn * worn) - along * s;
}

/**
 * The corners of the skin, nine numbers for every triangle.
 * @param {Block[]} blocks
 * @param {{ net: number, free: boolean }} how net: metres between the points; free: it tops a ridge and is seen from behind too
 */
function skin(blocks, { net, free }) {
  /** @type {number[]} */
  const out = [];
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const b of blocks) {
    const cos = Math.abs(Math.cos(b.dip)), sin = Math.abs(Math.sin(b.dip)), w = cos * b.hx + sin * b.hy, h = sin * b.hx + cos * b.hy;
    x0 = Math.min(x0, b.x - w); x1 = Math.max(x1, b.x + w); y0 = Math.min(y0, b.y - h); y1 = Math.max(y1, b.y + h);
  }
  x0 -= net; y0 -= net;
  const per = net / FINE, cols = Math.ceil((x1 - x0) / net) + 2, rows = Math.ceil((y1 - y0) / net) + 2, nx = Math.ceil(cols * per) + 1, ny = Math.ceil(rows * per) + 1;
  /** @param {number} way */
  function relief(way) {
    const z = new Float32Array(nx * ny).fill(NaN);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * FINE, y = y0 + j * FINE;
      /** @type {number | null} */
      let best = null;
      for (const block of blocks) {
        const at = frontOf(block, x, y, way);
        if (at !== null && (best === null || (at - best) * way > 0)) best = at;
      }
      if (best !== null) z[j * nx + i] = best + rough(x, y, best + 3) * 1.4;
    }
    return z;
  }
  const front = relief(1);
  /** @param {Float32Array} z @param {number} i @param {number} j */
  const read = (z, i, j) => i < 0 || j < 0 || i >= nx || j >= ny ? NaN : z[j * nx + i] ?? NaN;
  /** The point of every mesh, or null where there is no rock. @param {Float32Array} z */
  function points(z) {
    /** @type {Net} */
    const list = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const ci = Math.round(i * per), cj = Math.round(j * per), reach = Math.round(per * 0.4);
      /** @type {[number, number, number] | null} */
      let best = null, rim = /** @type {[number, number, number] | null} */ (null), most = -1, least = 1e9;
      for (let b = -reach * 2; b <= reach * 2; b++) for (let a = -reach * 2; a <= reach * 2; a++) {
        const h = read(z, ci + a, cj + b);
        if (Number.isNaN(h)) continue;
        const far = Math.hypot(a, b);
        if (far < least) { least = far; rim = [ci + a, cj + b, h]; }
        if (Math.abs(a) > reach || Math.abs(b) > reach) continue;
        let bend = 0;
        for (const [di, dj] of /** @type {[number, number][]} */ ([[2, 0], [0, 2], [2, 2], [2, -2]])) {
          const p = read(z, ci + a + di, cj + b + dj), q = read(z, ci + a - di, cj + b - dj);
          if (!Number.isNaN(p) && !Number.isNaN(q)) bend = Math.max(bend, Math.abs(h - (p + q) / 2) * (h * 2 > p + q ? 1.25 : 1));
        }
        bend -= 0.04 * far;
        if (bend > most) { most = bend; best = [ci + a, cj + b, h]; }
      }
      const beside = Number.isNaN(read(z, ci, cj)), take = beside ? rim : best || rim;
      list.push(take ? { x: x0 + take[0] * FINE, y: y0 + take[1] * FINE, z: take[2], rim: beside } : null);
    }
    return list;
  }
  const net1 = points(front), net2 = free ? points(relief(-1)) : null;
  /** @type {[number, number, number][]} */
  const faces = [];
  /** @param {number} a @param {number} b @param {number} c */
  function triangle(a, b, c) {
    const p = net1[a], q = net1[b], o = net1[c];
    if (!p || !q || !o || (q.x - p.x) * (o.y - p.y) - (q.y - p.y) * (o.x - p.x) < 0.02) return;
    /* Between points of the rim there may be a gap or a thin piece of rock. */
    if (p.rim && q.rim && o.rim && Number.isNaN(read(front, Math.round(((p.x + q.x + o.x) / 3 - x0) / FINE), Math.round(((p.y + q.y + o.y) / 3 - y0) / FINE)))) return;
    faces.push([a, b, c]);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + 1, d = a + cols + 1, c = d + 1, A = net1[a], B = net1[b], C = net1[c], D = net1[d];
    /* The fold runs along the smaller step. */
    if (A && C && (!B || !D || Math.abs(A.z - C.z) < Math.abs(B.z - D.z))) { triangle(a, b, c); triangle(a, c, d); }
    else { triangle(a, b, d); triangle(b, c, d); }
  }
  const knot = (/** @type {number} */ i) => /** @type {Knot} */ (net1[i]);
  /** @param {number} i @param {number} z */
  const add = (i, z) => { out.push(knot(i).x, knot(i).y, z); };
  /* The back lies under the same net; elsewhere it is inside the mountain. */
  const deep = (/** @type {number} */ i) => {
    const z = knot(i).z, back = net2?.[i];
    return !free ? z - 5 : back ? Math.min(back.z, z - 0.3) : z - 1.5;
  };
  /** @type {Map<string, [number, number]>} */
  const edges = new Map();
  for (const f of faces) {
    for (const i of f) add(i, knot(i).z);
    if (free) for (const i of [f[0], f[2], f[1]]) add(i, deep(i));
    for (const [i, j] of /** @type {[number, number][]} */ ([[f[0], f[1]], [f[1], f[2]], [f[2], f[0]]])) if (!edges.delete(j + ":" + i)) edges.set(i + ":" + j, [i, j]);
  }
  /* Tops and sides close the skin; undersides nobody sees from afar. */
  for (const [i, j] of edges.values()) {
    const a = knot(i), b = knot(j);
    if (!free && b.x - a.x > Math.abs(b.y - a.y)) continue;
    add(i, a.z); add(j, deep(j)); add(j, b.z);
    add(i, a.z); add(i, deep(i)); add(j, deep(j));
  }
  return out;
}

/**
 * Triangles with their light: soft where they meet at less than an angle, an edge where
 * they bend more; every corner that is needed once. position and normal are flat lists.
 * @param {number[]} corners nine numbers for every triangle @param {number} limit cosine of that angle
 */
function lit(corners, limit) {
  /** @typedef {[number, number, number]} Point */
  const at = (/** @type {number} */ c) => /** @type {Point} */ (corners.slice(c * 3, c * 3 + 3)), unit = (/** @type {Point} */ v) => { const l = Math.hypot(...v) || 1; return /** @type {Point} */ (v.map((n) => n / l)); };
  const dot = (/** @type {Point} */ a, /** @type {Point} */ b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], key = (/** @type {Point} */ p) => p.map((v) => Math.round(v * 1e3)).join();
  /** @type {{ whole: Point, unit: Point }[]} */
  const faces = [];
  /** @type {Map<string, number[]>} */
  const around = new Map();
  const total = corners.length / 3;
  for (let c = 0; c < total; c += 3) {
    const a = at(c), b = at(c + 1), d = at(c + 2), u = b.map((v, k) => v - (a[k] ?? 0)), w = d.map((v, k) => v - (a[k] ?? 0)), [ux = 0, uy = 0, uz = 0] = u, [wx = 0, wy = 0, wz = 0] = w;
    const whole = /** @type {Point} */ ([uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx]);
    for (const p of [a, b, d]) { const name = key(p), list = around.get(name); if (list) list.push(faces.length); else around.set(name, [faces.length]); }
    faces.push({ whole, unit: unit(whole) });
  }
  const position = /** @type {number[]} */ ([]), normal = /** @type {number[]} */ ([]), index = /** @type {number[]} */ ([]);
  /** @type {Map<string, number>} */
  const known = new Map();
  for (let c = 0; c < total; c++) {
    const p = at(c), own = faces[Math.floor(c / 3)];
    if (!own) continue;
    const n = unit((around.get(key(p)) || []).reduce((sum, f) => { const face = faces[f]; return face && dot(face.unit, own.unit) > limit ? /** @type {Point} */ (sum.map((v, k) => v + (face.whole[k] ?? 0))) : sum; }, /** @type {Point} */ ([0, 0, 0])));
    const name = key(p) + "|" + n.map((v) => Math.round(v * 100)).join();
    let corner = known.get(name);
    if (corner == null) { known.set(name, corner = position.length / 3); position.push(...p); normal.push(...n); }
    index.push(corner);
  }
  return { position, normal, index };
}

module.exports = { skin, lit };
