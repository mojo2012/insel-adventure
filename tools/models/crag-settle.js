"use strict";
/*
 * Sets loose blocks of the crags down on their neighbours:
 *
 *   node tools/models/crag-settle.js                     all of them
 *   node tools/models/crag-settle.js nature/crag-wall   only this one
 *
 * A crag is built from single blocks, and worn corners can leave air all around one
 * of them: it then hangs there, and one sees the sky below it. Only the place of such
 * a block is changed in its .glb file, everything else stays as it is. Run it after
 * moving blocks in Blender, then tools/models/far.js for these files and
 * tools/models/pack.js. tests/crags.test.js looks for loose blocks, too.
 */
const fs = require("node:fs");
const path = require("node:path");
const { GlbFile } = require("./glb-file.js");
const asset = (/** @type {string} */ file) => /** @type {any} */ (require(path.join(__dirname, "..", "..", "assets", file)));
const Capsule = asset("js/capsule.js");

/** Closer than this blocks touch, metres. */
const TOUCH = 0.01;
/** A group of this many blocks stands by itself, like a tower, and so does one that reaches this deep below the ground. */
const MANY = 5, DEEP = -2;
/** So far a block sinks into the one it lies on, and at most it is moved. */
const SINK = 0.03, MOST = 0.6;

/**
 * Numbers of blocks with a little air around them that nobody sees: wherever these crags
 * stand they are in the ground. They stay, for the places of all crags are drawn one after
 * the other, and lowering one of these would move crags all over the island.
 * @type {Record<string, number[]>}
 */
const BURIED = {
  "nature/crag-low": [42, 49], "nature/crag-roof": [8, 21, 23, 50, 51, 52], "nature/crag-face": [45, 46, 60],
  "nature/crag-face2": [48, 49, 54, 55, 56, 57], "nature/crag-wall": [22]
};

/** @typedef {[number, number, number]} P */
/** Points all over a surface. @param {number[]} c nine numbers for every triangle @returns {P[]} */
function points(c) {
  const out = /** @type {P[]} */ ([]), n = (/** @type {number} */ i) => c[i] ?? 0;
  for (let i = 0; i < c.length; i += 9) {
    const side = (/** @type {number} */ a, /** @type {number} */ b) => Math.hypot(n(i + a) - n(i + b), n(i + a + 1) - n(i + b + 1), n(i + a + 2) - n(i + b + 2));
    const steps = Math.min(8, Math.max(1, Math.ceil(Math.max(side(0, 3), side(3, 6), side(6, 0)) / 0.35)));
    for (let a = 0; a <= steps; a++) for (let b = 0; a + b <= steps; b++) {
      const at = (/** @type {number} */ k) => n(i + k) + (n(i + 3 + k) - n(i + k)) * a / steps + (n(i + 6 + k) - n(i + k)) * b / steps;
      out.push([at(0), at(1), at(2)]);
    }
  }
  return out;
}
/** The space a surface takes up: lowest and highest x, y, z. @param {number[]} c */
function space(c) {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  c.forEach((v, i) => { const k = i % 3; low[k] = Math.min(low[k] ?? v, v); high[k] = Math.max(high[k] ?? v, v); });
  return { low, high };
}
/** Is a point in that space or within d metres of it? @param {{ low: number[], high: number[] }} s @param {P} p @param {number} d */
function by({ low, high }, p, d) { return p.every((v, k) => v > (low[k] ?? 0) - d && v < (high[k] ?? 0) + d); }
/** How far a surface is from points, and the way there; null if farther than most. @param {P[]} from @param {number[]} to @param {number} most */
function gap(from, to, most, around = space(to)) {
  const target = { triangles: (/** @type {any[]} */ ...args) => { for (let i = 0; i < to.length; i += 9) args[6](to, i); } };
  /** @type {{ away: number, x: number, y: number, z: number } | null} */
  let best = null;
  for (const p of from) {
    /** @type {number} */
    const least = best ? best.away : most;
    if (!by(around, p, least)) continue;
    /** @type {{ away: number, x: number, y: number, z: number } | null} */
    const hit = Capsule.nearest(target, ...p, least);
    if (hit) best = hit;
    if (best && best.away < TOUCH / 2) break;
  }
  return best;
}
/** The blocks that hang together: the numbers of those that stand, and lists of those that are loose. @param {number[][]} surfaces @param {string} model */
function groups(surfaces, model) {
  const all = surfaces.map(points), around = surfaces.map(space), of = surfaces.map((_, i) => i);
  for (let a = 0; a < surfaces.length; a++) for (let b = 0; b < surfaces.length; b++) {
    if (of[a] === of[b] || !gap(all[a] ?? [], surfaces[b] ?? [], TOUCH, around[b])) continue;
    const from = of[b], to = of[a] ?? 0;
    of.forEach((g, i) => { if (g === from) of[i] = to; });
  }
  const lists = [...new Set(of)].map((g) => of.flatMap((own, i) => own === g ? [i] : []));
  const stands = (/** @type {number[]} */ list) => list.length >= MANY || list.some((i) => BURIED[model]?.includes(i + 1)) || list.some((i) => (around[i]?.low[1] ?? 0) < DEEP);
  return { firm: lists.filter(stands).flat(), loose: lists.filter((list) => !stands(list)) };
}
/** How a loose group has to move to lie on the rest. @param {number[][]} loose @param {number[][]} rest @returns {P} */
function way(loose, rest) {
  const from = loose.flatMap(points), to = rest.flat(), falls = /** @type {number[]} */ ([]), n = (/** @type {number} */ i) => to[i] ?? 0;
  for (const [x, y, z] of from) {
    let fall = Infinity;
    for (let i = 0; i < to.length; i += 9) {
      const area = (n(i + 5) - n(i + 8)) * (n(i) - n(i + 6)) + (n(i + 6) - n(i + 3)) * (n(i + 2) - n(i + 8));
      if (Math.abs(area) < 1e-9) continue;
      const u = ((n(i + 5) - n(i + 8)) * (x - n(i + 6)) + (n(i + 6) - n(i + 3)) * (z - n(i + 8))) / area, v = ((n(i + 8) - n(i + 2)) * (x - n(i + 6)) + (n(i) - n(i + 6)) * (z - n(i + 8))) / area;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const d = y - (u * n(i + 1) + v * n(i + 4) + (1 - u - v) * n(i + 7));
      if (d > 0 && d < fall) fall = d;
    }
    if (fall < MOST) falls.push(fall);
  }
  falls.sort((a, b) => a - b);
  /* Down, until a good part of its underside lies on the stone below. */
  if (falls.length > 8) return [0, -Math.min(MOST, (falls[Math.floor(falls.length * 0.3)] ?? 0) + SINK), 0];
  const near = gap(from, to, 5);
  if (!near) throw new Error("a block far from all others");
  const far = (near.away + SINK) / near.away;
  return [-near.x * far, -near.y * far, -near.z * far];
}
/**
 * Moves loose groups until none is left; returns how far each block moved.
 * @param {number[][]} surfaces changed in place @param {string} model
 */
function settle(surfaces, model) {
  const moved = surfaces.map(() => /** @type {P} */ ([0, 0, 0]));
  for (let round = 0; round < 40; round++) {
    const { firm, loose } = groups(surfaces, model), pick = (/** @type {number[]} */ list) => list.map((i) => surfaces[i] ?? []);
    if (!loose.length) return moved;
    const rest = pick(firm).flat(), group = loose.map((list) => ({ list, away: gap(pick(list).flatMap(points), rest, 2)?.away ?? 2 })).sort((a, b) => a.away - b.away)[0]?.list ?? [];
    const beside = space(pick(group).flat()), step = way(pick(group), pick(firm).filter((c) => {
      const s = space(c);
      return s.low.every((v, k) => v < (beside.high[k] ?? 0) + 1.5 && (s.high[k] ?? 0) > (beside.low[k] ?? 0) - 1.5);
    }));
    for (const i of group) {
      const own = surfaces[i] ?? [], sum = moved[i];
      own.forEach((v, k) => { own[k] = v + (step[k % 3] ?? 0); });
      if (sum) step.forEach((v, k) => { sum[k] = (sum[k] ?? 0) + v; });
    }
  }
  throw new Error("blocks stay loose");
}

module.exports = { groups, settle };
if (require.main === module) (async () => {
  /** @type {any} */ (globalThis).self = globalThis;
  asset("three.min.js"); asset("gltf-loader.min.js");
  const world = /** @type {any} */ (globalThis), THREE = world.THREE;
  asset("js/core.js"); asset("js/mesh-tools.js"); asset("js/data/world.js");
  const { load } = asset("js/model-store.js"), { read, MODELS } = require("./pack.js");
  world.InselAdventure.ModelData = read(MODELS);
  const models = await load(THREE);
  for (const { model } of world.InselAdventure.GameData.world.crags) {
    if (process.argv[2] && process.argv[2] !== model) continue;
    /** @type {any[]} */
    const blocks = [];
    models.file(model).traverse((/** @type {any} */ o) => { if (o.isMesh && o.name !== "far") blocks.push(o); });
    const surfaces = blocks.map((mesh) => {
      const at = mesh.geometry.attributes.position, order = mesh.geometry.index;
      return Array.from({ length: (order || at).count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, order ? order.getX(i) : i).applyMatrix4(mesh.matrixWorld).toArray()).flat();
    });
    const moved = settle(surfaces, model), file = path.join(MODELS.dir, model + ".glb"), glb = GlbFile.open(file);
    let count = 0;
    moved.forEach((by, i) => {
      if (!by.some(Boolean)) return;
      const node = glb.json.nodes.find((/** @type {any} */ n) => n.name === blocks[i].name);
      node.translation = (node.translation || [0, 0, 0]).map((/** @type {number} */ v, /** @type {number} */ k) => v + (by[k] ?? 0));
      count++;
      console.log(model, node.name, by.map((v) => v.toFixed(2)).join(" "));
    });
    if (count) fs.writeFileSync(file, glb.pack());
  }
})();
