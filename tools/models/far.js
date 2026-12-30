"use strict";
/*
 * Writes the shape key "far" into models and scenes, what they look like further away:
 *
 *   node tools/models/far.js                      all of them
 *   node tools/models/far.js nature/tree-crown    only this one
 *   node tools/models/far.js scenes/village
 *
 * Trunks and limbs (TRUNKS): only some of their rows and columns of corners stay, twigs
 * vanish. Reeds (REEDS): some blades and heads stay. Crags (SKINS): no key but an object
 * "far", one skin over all blocks (crag-skin.js).
 * Crowns and fronds: most leaves shrink to a point, the others grow wider in their
 * places, inside the same outline. The game follows the key little by little
 * (tree-fading.js), so nobody sees a change. All else (SHAPES): corners move onto their
 * neighbours (simplify.js) as long as no surface moves by more than about a pixel at the
 * distance where the game takes the simpler shape (far-shapes.js). The key can be
 * edited in Blender like any shape key; this tool then would write over it. Run it after
 * changing a shape, and tools/models/pack.js afterwards.
 */
const fs = require("node:fs");
const path = require("node:path");
const { GlbFile } = require("./glb-file.js");
const { simplify } = require("./simplify.js");
const { skin, lit } = require("./crag-skin.js");

const ASSETS = path.join(__dirname, "..", "..", "assets"), MODELS = path.join(ASSETS, "models");
/** keep: cards of leaves that stay; wider: how much they grow; light: brightness then, so that it looks the same. */
/** @type {Record<string, { keep: number, wider: number, light: number }>} */
const CROWNS = {
  "nature/tree-crown": { keep: 62, wider: 1.34, light: 0.90 },
  "nature/tree-crown-big": { keep: 180, wider: 1.6, light: 0.88 },
  "nature/birch-crown": { keep: 36, wider: 1.36, light: 0.99 },
  "nature/willow-crown": { keep: 34, wider: 1.5, light: 1 },
  "nature/pine-crown": { keep: 46, wider: 1.4, light: 1 },
  "nature/shrub": { keep: 30, wider: 1.3, light: 1 },
  "nature/palm-frond": { keep: 24, wider: 1.9, light: 1 }
};
/** around: corners around that stay; rows: the heights that stay, underground and the point inside the crown too. */
/** @type {Record<string, { around: number, rows: number[] }>} */
const TRUNKS = {
  "nature/tree-trunk": { around: 5, rows: [-0.35, 0.24, 1, 1.14] },
  "nature/pine-trunk": { around: 5, rows: [-0.35, 0.24, 1, 1.14] },
  "nature/birch-trunk": { around: 5, rows: [-0.35, 0.28, 0.64, 1, 1.14] },
  "nature/palm-trunk": { around: 6, rows: [0, 0.167, 0.333, 0.5, 0.75, 1] },
  "nature/tree-limb": { around: 4, rows: [0, 1] },
  "nature/birch-limb": { around: 3, rows: [0, 0.4, 1] }
};
/** blades and heads: how many stay; wider: how much blades grow. */
/** @type {Record<string, { blades: number, heads: number, wider: number }>} */
const REEDS = { "plants/reed": { blades: 6, heads: 1, wider: 1.3 } };
/** net: metres between the corners of the skin; free: it tops a ridge, one sees it from behind too. */
/** @type {Record<string, { net: number, free: boolean }>} */
const SKINS = {
  "nature/crag-low": { net: 1.6, free: false }, "nature/crag-roof": { net: 1.75, free: false }, "nature/crag-face": { net: 1.6, free: false }, "nature/crag-face2": { net: 1.6, free: false },
  "nature/crag-wall": { net: 1.8, free: false }, "nature/crag-pillars": { net: 2.0, free: true }, "nature/crag-slabs": { net: 1.6, free: true }
};
/**
 * error: metres a surface may move; tiny: loose pieces smaller than that vanish; paint:
 * metres that a corner of quite another colour counts like (eyes and markings stay);
 * skins: only what bends over bones, the rest of the file is small anyway.
 * The first line that fits counts. Interiors have none, nobody sees them from afar.
 * @type {[RegExp, { error: number, tiny?: number, paint?: number, skins?: boolean }][]}
 */
const SHAPES = [
  [/^scenes\/(cave|cliffCave|mine|colliery|firetemple)/, { error: 0 }],
  /* Drawn like that all the time in the lowest quality. */
  [/^scenes\/cliff$/, { error: 1, paint: 1 }],
  [/^scenes\//, { error: 0.12, tiny: 0.2, paint: 0.5 }],
  [/^props\/(barrel|crate|hull|pot|lorry|lantern|pickaxe|beast|stone)/, { error: 0.12, tiny: 0.2, paint: 0.5 }],
  [/^animals\/(deer|boar|monkey|iguana|horse)$/, { error: 0.012, paint: 0.07, skins: true }],
  [/^animals\/diplodocus$/, { error: 0.03, paint: 0.2, skins: true }],
  [/^figure\//, { error: 0.006, paint: 0.02, skins: true }],
  /* Up to 40 times as large in the game. */
  [/^nature\/sea-(stack|arch)/, { error: 0.07 }],
  [/^nature\/arch-/, { error: 0.2, paint: 0.5 }],
  [/^nature\/rock$/, { error: 0.12 }],
  /* From 300 m on, without the scree at the foot. */
  [/^nature\/vine-rock-/, { error: 0.25, tiny: 1.8, paint: 0.6 }],
  /* Pieces of a base from about 45 m on, see building-models.js; boards and beams have no corner too many. */
  [/^building\//, { error: 0.045, tiny: 0.06, paint: 0.3 }]
];
const CARD = 10;   // corners of the largest card of leaves; pieces with more are core or stem

/** @typedef {[number, number, number]} Point */
/** @typedef {{ rows: number[][], middle: Point, far: number, light: number, taken: boolean }} Card */

/** @param {number[][]} points @returns {Point} */
function middleOf(points) {
  const sum = (/** @type {number} */ k) => points.reduce((all, p) => all + (p[k] ?? 0), 0) / points.length;
  return [sum(0), sum(1), sum(2)];
}
/** The pieces of a shape that hang together: lists of corners. @param {number[]} index @param {number} count */
function pieces(index, count) {
  const root = Array.from({ length: count }, (_, i) => i);
  /** @param {number} a */
  const find = (a) => { let r = a; while (root[r] !== r) r = root[r] ?? r; root[a] = r; return r; };
  for (let i = 0; i < index.length; i += 3) for (const k of [1, 2]) root[find(index[i] ?? 0)] = find(index[i + k] ?? 0);
  /** @type {Map<number, number[]>} */
  const groups = new Map();
  for (let i = 0; i < count; i++) { const r = find(i), list = groups.get(r); if (list) list.push(i); else groups.set(r, [i]); }
  return [...groups.values()];
}
/**
 * How far every corner moves: x, y, z one after the other.
 * @param {{ position: number[][], uv: number[][], color: number[][], index: number[] }} shape
 * @param {number} keep @param {number} wider
 */
function farther(shape, keep, wider) {
  const { position, uv, color, index } = shape, moved = new Float32Array(position.length * 3);
  const at = (/** @type {number} */ c) => position[c] ?? [0, 0, 0];
  const out = (/** @type {number[]} */ p) => Math.hypot(p[0] ?? 0, p[2] ?? 0), up = (/** @type {number[]} */ p) => p[1] ?? 0;
  const put = (/** @type {number} */ c, /** @type {number[]} */ to) => at(c).forEach((v, k) => { moved[c * 3 + k] = (to[k] ?? 0) - v; });
  /** @type {Card[]} */
  const cards = [];
  for (const corners of pieces(index, position.length)) {
    if (corners.length > CARD) continue;
    /* Rows from the stalk to the tip. */
    /** @type {Map<number, number[]>} */
    const rows = new Map();
    for (const c of corners) { const v = Math.round((uv[c]?.[1] ?? 0) * 500), row = rows.get(v); if (row) row.push(c); else rows.set(v, [c]); }
    cards.push({
      rows: [...rows.values()], middle: middleOf(corners.map(at)), far: Infinity, taken: false,
      light: 0.6 + corners.reduce((sum, c) => sum + (color[c]?.[1] ?? 1), 0) / corners.length
    });
  }
  /* Always the card furthest from all that are taken, the outermost first; dark ones inside are hidden anyway. */
  /** @type {Card | null} */
  let next = cards.reduce((best, card) => Math.hypot(...card.middle) > Math.hypot(...best.middle) ? card : best);
  for (let n = Math.min(keep, cards.length); n > 0 && next; n--) {
    /** @type {Card} */
    const card = next;
    card.taken = true;
    const corners = card.rows.flat(), before = corners.map(at), square = corners.length === 4;
    const bigger = card.rows.flatMap((row) => {
      const mid = middleOf(row.map(at));
      return row.map((c) => at(c).map((v, k) => v + (v - (mid[k] ?? 0)) * (wider - 1) + (square ? ((mid[k] ?? 0) - (card.middle[k] ?? 0)) * (wider - 1) : 0)));
    });
    /* No card reaches further out than it did. */
    const most = (/** @type {number[][]} */ list, /** @type {(p: number[]) => number} */ f) => Math.max(...list.map(f));
    const over = Math.max(0, most(bigger, out) - most(before, out)), away = out(card.middle) || 1;
    const high = Math.max(0, most(bigger, up) - most(before, up)), low = Math.max(0, most(bigger, (p) => -up(p)) - most(before, (p) => -up(p)));
    const shift = [-card.middle[0] / away * over, card.middle[1] > 0 ? -high : low, -card.middle[2] / away * over];
    corners.forEach((c, i) => put(c, (bigger[i] ?? []).map((v, k) => v + (shift[k] ?? 0))));
    next = null;
    for (const other of cards) {
      if (other.taken) continue;
      other.far = Math.min(other.far, Math.hypot(...other.middle.map((v, k) => v - (card.middle[k] ?? 0))));
      if (!next || other.far * other.light > next.far * next.light) next = other;
    }
  }
  for (const card of cards) if (!card.taken) for (const c of card.rows.flat()) put(c, card.middle);
  return moved;
}

/** The closest of some numbers. @param {number[]} list @param {number} v */
function closest(list, v) { return list.reduce((best, one) => Math.abs(one - v) < Math.abs(best - v) ? one : best); }
/**
 * How far the corners of a trunk move: each to the closest row and column that stays.
 * @param {{ position: number[][], uv: number[][], index: number[] }} shape @param {{ around: number, rows: number[] }} how
 */
function slimmer({ position, uv, index }, { around, rows }) {
  const moved = new Float32Array(position.length * 3), all = pieces(index, position.length).sort((a, b) => b.length - a.length), trunk = all[0] ?? [];
  const u = (/** @type {number} */ c) => uv[c]?.[0] ?? 0, y = (/** @type {number} */ c) => position[c]?.[1] ?? 0;
  const put = (/** @type {number} */ c, /** @type {number[]} */ to) => to.forEach((v, k) => { moved[c * 3 + k] = v - (position[c]?.[k] ?? 0); });
  const columns = [...new Set(trunk.map((c) => Math.round(u(c) * 1000)))].sort((a, b) => a - b), step = (columns.length - 1) / around;
  const stay = Array.from({ length: around + 1 }, (_, i) => (columns[Math.round(i * step)] ?? 0) / 1000);
  for (const c of trunk) {
    const row = closest(rows, y(c)), column = closest(stay, u(c));
    /** @param {number} o */
    const off = (o) => Math.abs(y(o) - row) + Math.abs(u(o) - column);
    put(c, position[trunk.reduce((best, o) => off(o) < off(best) ? o : best)] ?? []);
  }
  for (const twig of all.slice(1)) for (const c of twig) put(c, position[twig[0] ?? 0] ?? []);
  return moved;
}
/** @param {Buffer} file @param {{ around: number, rows: number[] }} how */
function withSlimmer(file, how) {
  const glb = new GlbFile(file), mesh = glb.json.meshes[0], shape = mesh.primitives[0], { POSITION, TEXCOORD_0 } = shape.attributes;
  glb.setKey(mesh, "far", [slimmer({ position: glb.read(POSITION), uv: glb.read(TEXCOORD_0), index: glb.corners(shape) }, how)]);
  mesh.extras.farRound = true;
  return glb.pack();
}
/** @param {Buffer} file @param {{ blades: number, heads: number, wider: number }} how */
function withFewer(file, { blades, heads, wider }) {
  const glb = new GlbFile(file), mesh = glb.json.meshes[0], shape = mesh.primitives[0], position = glb.read(shape.attributes.POSITION), uv = glb.read(shape.attributes.TEXCOORD_0);
  const moved = new Float32Array(position.length * 3), at = (/** @type {number} */ c) => position[c] ?? [0, 0, 0];
  const put = (/** @type {number} */ c, /** @type {number[]} */ to) => at(c).forEach((v, k) => { moved[c * 3 + k] = (to[k] ?? 0) - v; });
  const sets = pieces(glb.corners(shape), position.length), v = (/** @type {number} */ c) => uv[c]?.[1] ?? 0;
  let leaves = blades, parts = heads * 3;
  for (const corners of sets) {
    const low = Math.min(...corners.map((c) => at(c)[1] ?? 0));
    if (low > 0.5) { if (parts-- <= 0) for (const c of corners) put(c, at(corners[0] ?? 0)); continue; }   // a head is three pieces on a stem
    const levels = [...new Set(corners.map((c) => Math.round(v(c) * 1000)))].sort((a, b) => a - b), rows = levels.map((l) => corners.filter((c) => Math.round(v(c) * 1000) === l));
    if (rows.length < 5 || leaves-- <= 0) { for (const c of corners) put(c, at(corners[0] ?? 0)); continue; }
    /* Of five rows the first, the middle and the last stay. */
    const last = rows.length - 1, to = [0, 0, last >> 1, last, last];
    rows.forEach((row, i) => {
      const goal = rows[to[i] ?? i] ?? row, mid = middleOf(goal.map(at));
      row.forEach((c, k) => put(c, at(goal[k] ?? 0).map((p, n) => (mid[n] ?? 0) + (p - (mid[n] ?? 0)) * wider)));
    });
  }
  glb.setKey(mesh, "far", [moved]);
  return glb.pack();
}

/** The file with the skin over its blocks. @param {Buffer} file @param {{ net: number, free: boolean }} how */
function withSkin(file, how) {
  const glb = new GlbFile(file), { json } = glb, nodes = json.scenes[json.scene || 0].nodes.map((/** @type {number} */ i) => json.nodes[i]).filter((/** @type {any} */ node) => node.mesh != null && node.name !== "far");
  const blocks = nodes.map((/** @type {any} */ node) => {
    const at = node.translation || [0, 0, 0], turn = node.rotation || [0, 0, 0, 1], along = turned(turn, [1, 0, 0]);
    let half = node.scale || [1, 1, 1], middle = at;
    /* Its size was applied to its corners in Blender: measured there, as in crags.js. */
    if (half.every((/** @type {number} */ v) => v === 1)) {
      const { min, max } = json.accessors[json.meshes[node.mesh].primitives[0].attributes.POSITION];
      half = [0, 1, 2].map((k) => (max[k] - min[k]) / 2);
      const [x, y, z] = turned(turn, [(max[0] + min[0]) / 2, (max[1] + min[1]) / 2, (max[2] + min[2]) / 2]);
      middle = [x + at[0], y + at[1], z + at[2]];
    }
    const [x, y, z] = middle, [hx, hy, hz] = half;
    return { x, y, z, hx, hy, hz, dip: Math.atan2(along[1], along[0]), turn: Math.atan2(-along[2], Math.hypot(along[0], along[1])) };
  });
  glb.setObject("far", lit(skin(blocks, how), 0.72), json.meshes[nodes[0].mesh].primitives[0].material);
  return glb.pack();
}

/** The file with the key of its leaves. @param {Buffer} file @param {{ keep: number, wider: number, light: number }} how */
function withFar(file, how) {
  const glb = new GlbFile(file), mesh = glb.json.meshes[0], shape = mesh.primitives[0];
  if (glb.json.meshes.length !== 1 || mesh.primitives.length !== 1) throw new Error("a crown is one mesh of one material");
  const { POSITION, TEXCOORD_0, COLOR_0 } = shape.attributes;
  glb.setKey(mesh, "far", [farther({ position: glb.read(POSITION), uv: glb.read(TEXCOORD_0), color: glb.read(COLOR_0), index: glb.corners(shape) }, how.keep, how.wider)]);
  mesh.extras.farLight = how.light;
  return glb.pack();
}

/** @typedef {[Point, Point, Point]} Axes */
/** @param {[number, number, number, number]} q @param {Point} v @returns {Point} */
function turned([x, y, z, w], v) {
  const a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a];
}
/** How long the axes of every mesh are where it is drawn largest. @param {any} json */
function largest(json) {
  /** @type {Map<number, Point>} */
  const sizes = new Map();
  const visit = (/** @type {number} */ i, /** @type {Axes} */ axes) => {
    const node = json.nodes[i], scale = node.scale || [1, 1, 1], turn = node.rotation || [0, 0, 0, 1];
    const own = /** @type {Axes} */ (/** @type {Point[]} */ ([[scale[0], 0, 0], [0, scale[1], 0], [0, 0, scale[2]]]).map((v) => {
      const t = turned(turn, v);
      return [0, 1, 2].map((k) => axes.reduce((sum, axis, n) => sum + (axis[k] ?? 0) * (t[n] ?? 0), 0));
    }));
    if (node.mesh != null && !node.extras?.solid && !node.extras?.model) {
      const before = sizes.get(node.mesh) || [0, 0, 0];
      sizes.set(node.mesh, /** @type {Point} */ (own.map((v, k) => Math.max(before[k] ?? 0, Math.hypot(...v)))));
    }
    for (const child of node.children || []) visit(child, own);
  };
  for (const root of json.scenes[json.scene || 0].nodes) visit(root, [[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
  return sizes;
}
/**
 * The file with simpler shapes for further away; a mesh that hardly gets simpler has none.
 * @param {Buffer} file @param {{ error: number, tiny?: number, paint?: number, skins?: boolean }} how
 */
function withSimpler(file, { error, tiny = 0, paint = 0, skins = false }) {
  const glb = new GlbFile(file), sizes = largest(glb.json);
  glb.json.meshes.forEach((/** @type {any} */ mesh, /** @type {number} */ i) => {
    const size = sizes.get(i);
    let before = 0, after = 0;
    const bends = glb.json.nodes.some((/** @type {any} */ node) => node.mesh === i && node.skin != null);
    /* Hair on cards with holes: each card is seen, none may go. */
    const cards = mesh.primitives.some((/** @type {any} */ shape) => glb.json.materials?.[shape.material]?.alphaMode === "MASK");
    const moves = size && error && !cards && (bends || !skins) ? mesh.primitives.map((/** @type {any} */ shape) => {
      const position = glb.read(shape.attributes.POSITION).map((p) => p.map((v, k) => v * (size[k] ?? 1))), corners = glb.corners(shape);
      const pictured = glb.json.materials?.[shape.material]?.pbrMetallicRoughness?.baseColorTexture != null;
      const made = simplify(position, corners, { error, tiny, keep: paint, picture: pictured ? glb.read(shape.attributes.TEXCOORD_0) : undefined, paint: paint && shape.attributes.COLOR_0 != null ? glb.read(shape.attributes.COLOR_0) : undefined });
      before += corners.length / 3; after += made.left;
      return made.moves.map((v, n) => v / (size[n % 3] || 1));
    }) : null;
    glb.setKey(mesh, "far", moves && after < before * 0.8 ? moves : null);
  });
  return glb.pack();
}

/** Where the file of that name is. @param {string} name */
function place(name) { return path.join(name.startsWith("scenes/") ? ASSETS : MODELS, name + ".glb"); }
/** The file with its key as this tool writes it, or null if it gets none. @param {string} name */
function written(name) {
  const crown = CROWNS[name], trunk = TRUNKS[name], reed = REEDS[name], crag = SKINS[name], shape = SHAPES.find(([fits]) => fits.test(name))?.[1];
  if (!crown && !trunk && !reed && !crag && !shape) return null;
  const file = fs.readFileSync(place(name));
  if (trunk) return withSlimmer(file, trunk);
  if (reed) return withFewer(file, reed);
  if (crag) return withSkin(file, crag);
  return crown ? withFar(file, crown) : shape ? withSimpler(file, shape) : null;
}

module.exports = { withFar, withSimpler, written, place, CROWNS, TRUNKS, REEDS, SKINS, SHAPES };
if (require.main === module) {
  const { names, MODELS: models, SCENES: scenes } = require("./pack.js"), asked = process.argv.slice(2);
  /* Crowns, shrub and frond also go by their bare name: tree-crown is nature/tree-crown. */
  const wanted = asked.map((/** @type {string} */ name) => name.includes("/") ? name : "nature/" + name);
  for (const name of asked.length ? wanted : [...names(models), ...names(scenes).map((/** @type {string} */ scene) => "scenes/" + scene)]) {
    const file = written(name);
    if (!file) { if (asked.length) throw new Error(`${name} has no line in the tables of tools/models/far.js`); continue; }
    fs.writeFileSync(place(name), file);
    console.log(name, file.length, "bytes");
  }
}
