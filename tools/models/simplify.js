"use strict";
/*
 * Makes a shape simpler: corner after corner moves onto a neighbour, always the one that
 * changes the outline least, as long as no surface moves further than it may. That is the
 * usual way of quadric errors (Garland and Heckbert). As corners only move onto others,
 * the result is a shape key: what has no area left is not drawn far away.
 */

const SHRINK = 0.75;   // at least so much of the surface around a corner stays
const SAME_SPOT = 4000;   // corners closer than one of so many parts of a picture are at the same spot in it

/** @typedef {[number, number, number]} Point */
/** @typedef {{ cost: number, from: number, to: number, seen: number }} Step */

/** @param {number[]} a @param {number[]} b @returns {Point} */
const less = (a, b) => [(a[0] ?? 0) - (b[0] ?? 0), (a[1] ?? 0) - (b[1] ?? 0), (a[2] ?? 0) - (b[2] ?? 0)];
/** @param {Point} a @param {Point} b @returns {Point} */
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** @param {Point} a @param {Point} b */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** @param {Point} v @returns {Point} */
const unit = (v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** The planes that meet in a corner: tells how far a point is from them. */
class Planes {
  constructor() { this.sum = new Float64Array(10); }
  /** @param {Point} normal @param {Point} at */
  add(normal, at) {
    const v = [...normal, -dot(normal, at)];
    let n = 0;
    for (let i = 0; i < 4; i++) for (let k = i; k < 4; k++, n++) this.sum[n] = (this.sum[n] ?? 0) + (v[i] ?? 0) * (v[k] ?? 0);
  }
  /** @param {Planes} other */
  join(other) { other.sum.forEach((v, n) => { this.sum[n] = (this.sum[n] ?? 0) + v; }); }
  /** @param {Planes} other @param {Point} at */
  distance(other, at) {
    const v = [...at, 1];
    let n = 0, sum = 0;
    for (let i = 0; i < 4; i++) for (let k = i; k < 4; k++, n++) sum += ((this.sum[n] ?? 0) + (other.sum[n] ?? 0)) * (v[i] ?? 0) * (v[k] ?? 0) * (i === k ? 1 : 2);
    return Math.sqrt(Math.max(0, sum));
  }
}

/** What costs least comes first. */
class Queue {
  constructor() { this.steps = /** @type {Step[]} */ ([]); }
  /** @param {number} i */
  cost(i) { return this.steps[i]?.cost ?? Infinity; }
  /** @param {number} i @param {number} k */
  swap(i, k) { const a = this.steps[i], b = this.steps[k]; if (a && b) { this.steps[i] = b; this.steps[k] = a; } }
  /** @param {Step} step */
  push(step) {
    let i = this.steps.push(step) - 1;
    for (let up = i - 1 >> 1; i > 0 && this.cost(i) < this.cost(up); up = i - 1 >> 1) { this.swap(i, up); i = up; }
  }
  pop() {
    this.swap(0, this.steps.length - 1);
    const first = this.steps.pop();
    for (let i = 0; ;) {
      const next = this.cost(2 * i + 2) < this.cost(2 * i + 1) ? 2 * i + 2 : 2 * i + 1;
      if (this.cost(next) >= this.cost(i)) return first;
      this.swap(i, next);
      i = next;
    }
  }
}

/**
 * How far every corner moves (x, y, z one after the other), and how many triangles are left.
 * error: how far a surface may move. tiny: loose pieces smaller than that vanish.
 * picture: where every corner is in a picture; at its seams corners stay, for beyond them it shows something else.
 * paint: a colour for every corner; full black to white counts like so many units of length (keep).
 * @param {number[][]} position @param {number[]} corners three for every triangle
 * @param {{ error: number, tiny?: number, paint?: number[][] | undefined, keep?: number, picture?: number[][] | undefined }} how
 */
function simplify(position, corners, { error, tiny = 0, paint, keep = 0, picture }) {
  /* Corners in one place are one, whatever normal or colour they have there. */
  /** @type {Map<string, number>} */
  const known = new Map();
  /** @type {Point[]} */
  const points = [];
  /** @type {number[][]} */
  const colors = [];
  const place = position.map((p, i) => {
    const key = p.map((v) => Math.round(v * 1e5)).join();
    let number = known.get(key);
    if (number == null) { known.set(key, number = points.push(less(p, [0, 0, 0])) - 1); colors.push(paint?.[i] ?? []); }
    return number;
  });
  const inPicture = points.map(() => /** @type {Set<string>} */ (new Set()));
  picture?.forEach((uv, i) => inPicture[place[i] ?? 0]?.add(uv.map((v) => Math.round(v * SAME_SPOT)).join()));
  const seam = inPicture.map((spots) => spots.size > 1);
  const at = (/** @type {number} */ c) => points[c] ?? /** @type {Point} */ ([0, 0, 0]);
  /** @type {(number[] | null)[]} */
  const triangles = [];
  for (let i = 0; i < corners.length; i += 3) {
    const t = [0, 1, 2].map((k) => place[corners[i + k] ?? 0] ?? 0);
    if (new Set(t).size === 3) triangles.push(t);
  }
  const normal = (/** @type {number[]} */ t) => { const a = at(t[0] ?? 0); return cross(less(at(t[1] ?? 0), a), less(at(t[2] ?? 0), a)); };
  const goes = points.map((_, i) => i), changed = points.map(() => 0), planes = points.map(() => new Planes());
  const near = points.map(() => /** @type {Set<number>} */ (new Set()));
  const planesOf = (/** @type {number} */ c) => planes[c] ?? new Planes(), of = (/** @type {number} */ c) => near[c] ?? new Set();

  /** @type {Map<string, { normal: Point, a: number, b: number }[]>} */
  const edges = new Map();
  triangles.forEach((t, i) => {
    if (!t) return;
    const n = unit(normal(t));
    t.forEach((a, k) => {
      const b = t[(k + 1) % 3] ?? 0, key = Math.min(a, b) + "," + Math.max(a, b), list = edges.get(key), edge = { normal: n, a, b };
      planesOf(a).add(n, at(a));
      of(a).add(i);
      if (list) list.push(edge); else edges.set(key, [edge]);
    });
  });
  /* An open rim stays where it is: a plane upright on it. */
  for (const [edge, more] of edges.values()) if (edge && !more) {
    const n = unit(cross(edge.normal, less(at(edge.b), at(edge.a))));
    planesOf(edge.a).add(n, at(edge.a));
    planesOf(edge.b).add(n, at(edge.a));
  }
  const around = (/** @type {number} */ c) => { const all = new Set([...of(c)].flatMap((i) => triangles[i] ?? [])); all.delete(c); return all; };

  if (tiny) {
    const seen = new Set();
    points.forEach((_, first) => {
      if (seen.has(first) || !of(first).size) return;
      const piece = [first];
      seen.add(first);
      for (const c of piece) for (const next of around(c)) if (!seen.has(next)) { seen.add(next); piece.push(next); }
      const size = [0, 1, 2].map((k) => { let low = Infinity, high = -Infinity; for (const c of piece) { const v = at(c)[k] ?? 0; low = Math.min(low, v); high = Math.max(high, v); } return high - low; });
      if (Math.hypot(...size) >= tiny) return;
      for (const c of piece) { for (const i of of(c)) triangles[i] = null; goes[c] = first; }
      for (const c of piece) of(c).clear();
    });
  }

  const apart = (/** @type {number} */ a, /** @type {number} */ b) => Math.max(0, ...[0, 1, 2].map((k) => Math.abs((colors[a]?.[k] ?? 0) - (colors[b]?.[k] ?? 0))));
  /* A corner where two colours meet stays, else one would run into the other. */
  const border = points.map((_, c) => keep ? keep * Math.max(0, ...[...around(c)].map((next) => apart(c, next))) : 0);
  const queue = new Queue();
  const offer = (/** @type {number} */ from, /** @type {number} */ to) => {
    if (seam[from]) return;
    const cost = planesOf(from).distance(planesOf(to), at(to)) + Math.max(keep * apart(from, to), border[from] ?? 0);
    if (cost < error) queue.push({ cost: cost + 1e-6 * Math.hypot(...less(at(from), at(to))), from, to, seen: (changed[from] ?? 0) + (changed[to] ?? 0) });
  };
  points.forEach((_, c) => { for (const next of around(c)) offer(c, next); });
  for (let step = queue.pop(); step; step = queue.pop()) {
    const { from, to } = step;
    if ((changed[from] ?? 0) + (changed[to] ?? 0) !== step.seen || !of(from).size || !of(to).size) continue;
    const between = [...of(from)].filter((i) => triangles[i]?.includes(to)), others = around(to);
    if (!between.length || [...around(from)].filter((c) => others.has(c)).length > between.length) continue;
    /* No triangle may turn over, and a thin board or rope may get flat but not vanish. */
    let before = 0, now = 0;
    const folds = [...of(from)].some((i) => {
      const t = triangles[i];
      if (!t) return false;
      before += Math.hypot(...normal(t));
      if (t.includes(to)) return false;
      const after = normal(t.map((c) => c === from ? to : c));
      now += Math.hypot(...after);
      return Math.hypot(...after) < 1e-9 || dot(unit(normal(t)), unit(after)) < 0.35;
    });
    if (folds || now < before * SHRINK) continue;
    for (const i of between) { for (const c of triangles[i] ?? []) of(c).delete(i); triangles[i] = null; }
    for (const i of of(from)) { triangles[i] = (triangles[i] ?? []).map((c) => c === from ? to : c); of(to).add(i); }
    of(from).clear();
    goes[from] = to;
    planesOf(to).join(planesOf(from));
    changed[from] = (changed[from] ?? 0) + 1;
    changed[to] = (changed[to] ?? 0) + 1;
    for (const next of around(to)) { offer(to, next); offer(next, to); }
  }

  const end = (/** @type {number} */ c) => { while (goes[c] !== c) c = goes[c] ?? c; return c; };
  const moves = new Float32Array(position.length * 3);
  position.forEach((p, i) => moves.set(less(at(end(place[i] ?? 0)), p), i * 3));
  return { moves, left: triangles.filter(Boolean).length };
}

module.exports = { simplify };
