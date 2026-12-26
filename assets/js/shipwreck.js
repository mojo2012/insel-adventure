/**
 * Insel Adventure - the "Albatros", lost in the storm.
 *
 * A three-masted sailing ship lies on its side far out at sea, thrown against
 * a lonely rock. On the beach before it: what the waves brought ashore - a
 * piece of the hull, a mast with its sail, the lifeboat, barrels and crates -
 * and the camp of those who got away. Sites work like those in
 * site-models.js: x along the shore, z out to sea, heights from the sea. Metres.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp, smooth = MathUtils.smooth;

  var RED = [0.66, 0.19, 0.12], BLACK = [0.13, 0.135, 0.14], WHITE = [0.86, 0.83, 0.75], DECK = [0.62, 0.53, 0.41], DARK = [0.24, 0.19, 0.15];
  var SPAR = [0.52, 0.40, 0.27], ROPE = [0.42, 0.34, 0.21], RUST = [0.34, 0.21, 0.15];
  /* length, half beam, depth of the keel, height of the rail. */
  var SHIP = { length: 54, beam: 5.9, keel: 5.6, rail: 3.1, deck: 2.1 }, BOAT = { length: 5.6, beam: 0.98, keel: 0.30, rail: 0.58, deck: 0 };

  /* ---------- Hull: t runs from stern to bow, v from keel to rail ---------- */
  function hullPoint(h, t, v, side) {
    var sharp = smooth(0.68, 1, t), half = h.beam * Math.pow(Math.max(0, Math.sin(Math.PI * (0.18 + 0.82 * t))), 0.55), a = v * Math.PI / 2;
    var rail = h.rail * (1 + 0.42 * Math.pow(2 * t - 1, 2)) + h.rail * 0.34 * smooth(0.8, 1, t), low = -h.keel * (1 - 0.55 * smooth(0.90, 1.02, t) - 0.45 * smooth(0.12, 0, t));
    return [(t - 0.5) * h.length + h.length * (0.055 * v * smooth(0.8, 1, t) - 0.03 * v * smooth(0.12, 0, t)), mix(low, rail, Math.pow(v, mix(1.75, 1.1, sharp))), side * half * mix(Math.pow(Math.sin(a), 0.55), Math.pow(v, 0.9), sharp)];
  }
  /** Shell plank by plank; o: from, to (range of t), sides, holed(t, v, side), tint(p, v), bands, strakes. */
  function shell(kit, h, T, o) {
    var wood = kit.of("wood"), r = kit.r, thick = h.beam * 0.03;
    o.sides.forEach(function (side) {
      for (var k = 0; k < o.strakes; k++) {
        var tone = 1, off = Math.floor(r() * 5);
        for (var i = 0; i < o.bands; i++) {
          var t0 = mix(o.from, o.to, i / o.bands), t1 = mix(o.from, o.to, (i + 1) / o.bands), v0 = k / o.strakes, v1 = (k + 1) / o.strakes, m = hullPoint(h, (t0 + t1) / 2, (v0 + v1) / 2, side);
          if ((i + off) % 5 === 0) tone = 0.78 + r() * 0.40;
          if (o.holed((t0 + t1) / 2, (v0 + v1) / 2, side)) continue;
          var c = o.tint(m, (v0 + v1) / 2).map(function (x) { return x * tone; }), inner = [DARK[0] * tone, DARK[1] * tone, DARK[2] * tone];
          var p = [hullPoint(h, t0, v0, side), hullPoint(h, t1, v0, side), hullPoint(h, t1, v1, side), hullPoint(h, t0, v1, side)];
          var q = p.map(function (e) { return [e[0], e[1] + thick * 0.4, e[2] - side * Math.min(thick, Math.abs(e[2]))]; });
          var u = i * h.length / o.bands / 2, uv = [[u, k * 0.31], [u + h.length / o.bands / 2, k * 0.31], [u + h.length / o.bands / 2, k * 0.31 + 0.31], [u, k * 0.31 + 0.31]];
          p = p.map(T); q = q.map(T);
          wood.quad(side > 0 ? p : [p[1], p[0], p[3], p[2]], uv, c); wood.quad(side > 0 ? [q[1], q[0], q[3], q[2]] : q, uv, inner);
        }
      }
    });
  }
  /** Torn sail between four corners a-b (yard) and d-c, hanging through. */
  function sail(kit, a, b, c, d, sag) {
    var cloth = kit.of("cloth"), nx = 7, ny = 6;
    function at(u, v) {
      var p = [0, 1, 2].map(function (i) { return mix(mix(a[i], b[i], u), mix(d[i], c[i], u), v); }), s = Math.sin(u * Math.PI) * Math.sin(Math.min(1, v * 1.1) * Math.PI) + 0.12 * Math.sin(u * 17 + v * 3);
      return [p[0] + sag[0] * s, p[1] + sag[1] * s, p[2] + sag[2] * s];
    }
    for (var i = 0; i < nx; i++) for (var k = 0; k < ny; k++) {
      var u0 = i / nx, u1 = (i + 1) / nx, v0 = k / ny, v1 = (k + 1) / ny;
      cloth.quad([at(u0, v1), at(u1, v1), at(u1, v0), at(u0, v0)], [[u0, v1], [u1, v1], [u1, v0], [u0, v0]], [1, 1, 1]);
    }
  }

  /* ---------- The ship on its side ---------- */
  var ROLL = 0.98, PITCH = 0.085, LIFT = 2.6, SIZE = 1.3;
  function capsized(site) {
    var kit = site.kit, r = kit.r, wood = kit.of("wood"), rope = kit.of("clay"), h = SHIP, i, k;
    var cr = Math.cos(ROLL), sr = Math.sin(ROLL), cp = Math.cos(PITCH), sp = Math.sin(PITCH);
    /** From the ship (x bow, y up, z beam) to the site: rolled over, bow on the rock. */
    function T(p) { var y = p[1] * cr - p[2] * sr, z = p[1] * sr + p[2] * cr; return [(p[0] * cp - y * sp) * SIZE, (p[0] * sp + y * cp) * SIZE + LIFT, z * SIZE]; }
    function beam(a, b, w, d, t, s) { wood.beam(T(a), T(b), w * SIZE, d * SIZE, t, s); }
    function pole(list, radius, sides, t, b) { (b || wood).pole(list.map(T), Array.isArray(radius) ? radius.map(function (x) { return x * SIZE; }) : radius * SIZE, sides, t); }
    /** Board from a to b, reaching by the vector w across: beams would stand level instead of heeling over. */
    function board(a, b, w, tint) {
      var u = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2, v = r() * 4, c = [b[0] + w[0], b[1] + w[1], b[2] + w[2]], d = [a[0] + w[0], a[1] + w[1], a[2] + w[2]];
      wood.quad([T(a), T(b), T(c), T(d)], [[0, v], [u, v], [u, v + 0.2], [0, v + 0.2]], tint);
    }

    shell(kit, h, T, {
      from: 0, to: 1, sides: [-1, 1], bands: 54, strakes: 20,
      holed: function (t, v, side) {
        /* The rock has torn the bottom open near the bow. */
        var x = (t - 0.74) / 0.075, y = (v - 0.42) / 0.24;
        return side < 0 && x * x + y * y < 1 + 0.4 * Math.sin(t * 90 + v * 21) || side > 0 && v > 0.93 && Math.sin(t * 61) > 0.72;
      },
      tint: function (p, v) {
        var weed = p[1] < -1 ? 0.88 + 0.12 * Math.sin(p[0] * 0.35 + p[1] * 0.8) : 1;
        if (p[1] < 0.2) return [RED[0] * weed, RED[1] * (1.6 - 0.6 * weed), RED[2] * weed];
        return v > 0.84 && v < 0.91 ? WHITE : BLACK;
      }
    });
    for (i = 1; i < 26; i++) [-1, 1].forEach(function (side) { for (k = 3; k < 8; k++) { if (r() > 0.1) beam(scaled(hullPoint(h, i / 26, k / 8, side), 0.95), scaled(hullPoint(h, i / 26, (k + 1) / 8, side), 0.95), 0.3, 0.28, DARK); } });
    function scaled(p, f) { return [p[0], p[1], p[2] * f]; }
    /* Keel, stem, rudder, flat stern. */
    for (i = 0; i < 26; i++) beam(hullPoint(h, i / 26, 0, 0), hullPoint(h, (i + 1) / 26, 0, 0), 0.5, 0.6, [0.30, 0.13, 0.10]);
    for (i = 0; i < 9; i++) beam(hullPoint(h, 1, i / 9, 0), hullPoint(h, 1, (i + 1) / 9, 0), 0.5, 0.6, i < 5 ? RED : BLACK);
    beam([-27.6, -4.2, 0], [-28.4, 1.6, 0], 0.22, 2.0, [0.36, 0.15, 0.11]);
    for (k = 0; k < 16; k++) {
      var low = [hullPoint(h, 0, k / 16, -1), hullPoint(h, 0, k / 16, 1)], high = [hullPoint(h, 0, (k + 1) / 16, 1), hullPoint(h, 0, (k + 1) / 16, -1)], shade = 0.8 + r() * 0.3;
      wood.quad(low.concat(high).map(T), [[0, k * 0.31], [3, k * 0.31], [3, k * 0.31 + 0.31], [0, k * 0.31 + 0.31]], (low[0][1] < 0.2 ? RED : k === 14 ? WHITE : BLACK).map(function (x) { return x * shade; }));
    }
    /* Rail cap and bulwark posts. */
    for (i = 0; i < 40; i++) [-1, 1].forEach(function (side) { if (r() > 0.08) beam(hullPoint(h, i / 40, 1, side), hullPoint(h, (i + 1) / 40, 1, side), 0.42, 0.14, WHITE); });

    /* Deck, hatches, houses. */
    function halfAt(x) { return Math.abs(hullPoint(h, clamp(x / h.length + 0.5, 0, 1), 0.88, 1)[2]) - 0.1; }
    for (var x = -26; x < 25; x += 3) for (var z = -5.7; z < 5.8; z += 0.36) {
      if (Math.abs(z) > Math.min(halfAt(x), halfAt(x + 3)) || r() < 0.02 || (Math.abs(z) < 1.5 && (x === -5 || x === 10))) continue;
      var t = 0.75 + r() * 0.4; board([x, h.deck, z - 0.17], [x + 2.98, h.deck, z - 0.17], [0, 0, 0.35], [DECK[0] * t, DECK[1] * t, DECK[2] * t]);
    }
    [[-5, 3], [10, 3]].forEach(function (q) { [-1.6, 1.6].forEach(function (s) { beam([q[0], h.deck + 0.3, s], [q[0] + q[1], h.deck + 0.3, s], 0.2, 0.7, DARK); }); [0, q[1]].forEach(function (s) { beam([q[0] + s, h.deck + 0.3, -1.6], [q[0] + s, h.deck + 0.3, 1.6], 0.2, 0.7, DARK); }); });
    function house(x0, x1, half, high) {
      for (var y = h.deck; y < h.deck + high; y += 0.3) {
        var t = 0.8 + r() * 0.3, c = [WHITE[0] * t, WHITE[1] * t, WHITE[2] * t];
        [-half, half].forEach(function (s) { board([x0, y, s], [x1, y, s], [0, 0.29, 0], c); }); [x0, x1].forEach(function (s) { board([s, y, -half], [s, y, half], [0, 0.29, 0], c); });
      }
      for (var s = -half - 0.2; s < half + 0.2; s += 0.4) board([x0 - 0.3, h.deck + high, s], [x1 + 0.3, h.deck + high, s], [0, 0, 0.39], [0.36, 0.33, 0.28]);
      for (s = x0 + 1; s < x1 - 0.4; s += 1.6) [-1, 1].forEach(function (d) { board([s, h.deck + 1.0, d * (half + 0.04)], [s + 0.7, h.deck + 1.0, d * (half + 0.04)], [0, 0.65, 0], [0.05, 0.06, 0.07]); });
    }
    house(-23, -14.5, 2.9, 2.2); house(1.5, 7, 1.9, 2.1);

    /* Fore and main mast still hold, the third broke off - it lies on the beach. */
    function mast(at, high, yards, broken) {
      pole([[at, h.deck - 0.5, 0], [at - 0.1, h.deck + high * 0.55, 0], [at - 0.3, h.deck + high, 0]], broken ? [0.42, 0.40, 0.30] : [0.42, 0.32, 0.13], 9, SPAR);
      yards.forEach(function (y, n) {
        var half = y[1], tilt = y[2], up = h.deck + y[0], a = [at + 0.4, up - tilt, -half], b = [at + 0.4, up + tilt, half];
        pole([a, [at + 0.4, up, 0], b], [0.09, 0.19, 0.09], 7, SPAR);
        if (y[3]) sail(kit, T([a[0], a[1], a[2] * 0.92]), T([b[0], b[1], b[2] * 0.92]), T([at + 0.8, up - y[3] + tilt, half * 0.86]), T([at + 0.6, up - y[3] * 0.72 - tilt, -half * 0.8]), [1.6, -1.2, 0.3 * n]);
      });
      if (broken) return;
      [-1, 1].forEach(function (side) { for (var s = 0; s < 4; s++) { var foot = [at - 2 + s * 1.1, h.deck + 0.9, side * (halfAt(at) - 0.1)]; pole([foot, [at - 0.15, h.deck + high * 0.62, 0]], 0.045, 4, DARK, rope); } });
    }
    mast(15, 23, [[8.5, 7.2, 0.5, 6.5], [14, 5.8, -0.7, 4.6], [18.8, 4.2, 0.4, 0]]); mast(-1.5, 26, [[9, 7.8, -1.1, 7], [15.5, 6.2, 0.6, 0], [21, 4.6, 1.3, 4.4]]); mast(-13.5, 5.4, [], true);
    pole([[23, 4.2, 0], [30, 6.6, 0], [35.5, 8.4, 0]], [0.36, 0.26, 0.10], 8, SPAR);
    pole([[35, 8.2, 0], [14.7, h.deck + 21, 0]], 0.05, 4, DARK, rope); pole([[30, 6.6, 0], [14.9, h.deck + 13, 0]], 0.05, 4, DARK, rope); pole([[14.7, h.deck + 21, 0], [-1.8, h.deck + 24, 0]], 0.05, 4, DARK, rope);
    /* Loose ropes hang from the upper side. */
    for (i = 0; i < 7; i++) { var p = T(hullPoint(h, 0.2 + i * 0.1, 1, -1)); rope.pole([p, [p[0] + 0.2, p[1] - 1.6, p[2] + 0.5], [p[0] + (r() - 0.5), p[1] - 3.2 - r() * 2, p[2] + 0.6]], 0.05, 4, ROPE); }
    /* Nobody can swim this far, so nothing here is solid. */
    site.signs = [];
  }

  /* ---------- What came ashore ---------- */
  function flotsam(site) {
    var kit = site.kit, r = kit.r, wood = kit.of("wood"), iron = kit.of("iron"), rope = kit.of("clay"), g = site.ground, i, k;
    function planks(x, z, radius, count) {
      for (var n = 0; n < count; n++) {
        var a = r() * 6.283, d = Math.sqrt(r()) * radius, q = r() * 6.283, l = 0.5 + r() * 1.3, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d * 0.6, t = 0.65 + r() * 0.4, c = r() < 0.3 ? RED : r() < 0.4 ? BLACK : DECK;
        var A = [px - Math.cos(q) * l, 0, pz - Math.sin(q) * l], B = [px + Math.cos(q) * l, 0, pz + Math.sin(q) * l];
        A[1] = g(A[0], A[2]) + 0.03; B[1] = g(B[0], B[2]) + 0.05 + r() * 0.08; wood.beam(A, B, 0.20 + r() * 0.12, 0.05, [c[0] * t, c[1] * t, c[2] * t], r() < 0.6 ? 0.4 : 0);
      }
    }
    function barrel(x, z, lying, broken) { var y = g(x, z); kit.barrel(x, y + (lying ? 0.30 : -0.06), z, lying ? 1.5 : 0.05, r() * 6.28, broken); if (!broken) site.solid(x, z, 0.36, 0.36, 0, y - 1, y + (lying ? 0.6 : 0.92)); }
    function crate(x, z, size, open) { var y = g(x, z); kit.crate(x, y - 0.08, z, size, r() * 3, open); site.solid(x, z, size / 2, size / 2, 0, y - 1, y + size - 0.08); }
    function coil(x, z) { var y = g(x, z), p = []; for (var n = 0; n <= 44; n++) { var a = n * 0.55, d = 0.36 - (n % 12) * 0.006; p.push([x + Math.cos(a) * d, y + 0.04 + n * 0.0055, z + Math.sin(a) * d]); } p.push([x + 0.8, g(x + 0.8, z + 0.2) + 0.03, z + 0.2], [x + 1.6, g(x + 1.6, z - 0.1) + 0.03, z - 0.1]); rope.pole(p, 0.032, 5, ROPE); }
    if (site.place.form === "few") {
      planks(0, -17, 5, 9); barrel(-2.6, -18, true); crate(2.4, -21.5, 0.7, true); coil(0.6, -20);
      return;
    }

    /* A piece of the side with its ribs, half in the surf. */
    var cy = Math.cos(0.35), sy = Math.sin(0.35), base = g(-8, -15) - 0.62;
    function P(p) { var u = p[0] * 0.98 + 2, up = 6.1 - p[2], w = p[1] + 0.8; return [-8 + u * cy + w * sy, base + up * 0.75 + w * 0.14, -15 - u * sy + w * cy]; }
    shell(kit, SHIP, P, { from: 0.36, to: 0.54, sides: [1], bands: 10, strakes: 20, holed: function (t, v) { return v < 0.42 + 0.05 * Math.sin(t * 90) || v > 0.94 || (Math.abs(t - 0.45) - 0.055 - 0.03 * Math.sin(v * 23)) > 0 && Math.sin(v * 31) > -0.2; }, tint: function (p, v) { return p[1] < 0.2 ? RED : v > 0.84 && v < 0.91 ? WHITE : BLACK; } });
    for (i = 0; i < 6; i++) for (k = 8; k < 19; k++) { var t = 0.385 + i * 0.026; if (k > 16 && r() < 0.5) break; var a = hullPoint(SHIP, t, k / 20, 1), b = hullPoint(SHIP, t, (k + 1) / 20, 1); wood.beam(P([a[0], a[1], a[2] - 0.25]), P([b[0], b[1], b[2] - 0.25]), 0.24, 0.26, DARK); }
    site.solid(-8 + 0.2 * cy, -15, 4.6, 1.7, 0.35, base - 1, base + 0.95);
    planks(-7, -20, 6, 12);

    /* The broken mast with yard, sail and ropes. */
    function M(x, z, up) { return [x, g(x, z) + up, z]; }
    wood.pole([M(8, -17.5, 0.10), M(13, -19, 0.24), M(19.5, -21, 0.30)], [0.40, 0.36, 0.20], 10, SPAR); wood.beam(M(8.2, -17.6, 0.10), M(7.1, -17.2, 0.25), 0.55, 0.5, SPAR, 0.8);
    wood.pole([M(15.2, -14.8, 0.12), M(16.2, -20, 0.62), M(17.0, -25.4, 0.15)], [0.09, 0.17, 0.09], 8, SPAR);
    sail(kit, M(15.6, -15.8, 0.35), M(16.9, -24.8, 0.40), M(22.4, -23.4, 0.06), M(21.0, -16.2, 0.05), [0, 0.22, 0]);
    [[11, 0.20], [13.6, 0.24]].forEach(function (q, n) { var x = q[0]; rope.pole([M(x, -18.0, 0.1), M(x, -18.6 - n * 0.7, 0.62), M(x + 0.05, -19.6 - n * 0.7, 0.05), M(x + 0.5, -20.6, 0.03), M(x - 0.2, -21.4, 0.03), M(x + 0.4, -22.3, 0.03), M(x + 1.3, -22.6, 0.03)], 0.028, 5, ROPE); });
    site.solid(13.8, -19.25, 6.1, 0.34, 0.29, -1, g(13.8, -19.2) + 0.55);

    /* The lifeboat, turned over. */
    var by = g(27, -26) + 0.44;
    function L(p) { var c = Math.cos(-0.5), s = Math.sin(-0.5), z = -p[2], y = -p[1]; return [27 + p[0] * c + z * s, by + y + z * 0.10, -26 - p[0] * s + z * c]; }
    shell(kit, BOAT, L, { from: 0, to: 1, sides: [-1, 1], bands: 14, strakes: 8, holed: function (t, v, side) { return side > 0 && Math.pow((t - 0.4) / 0.09, 2) + Math.pow((v - 0.5) / 0.22, 2) < 1; }, tint: function (p, v) { return v > 0.8 ? RED : WHITE; } });
    for (i = 0; i < 12; i++) wood.beam(L(hullPoint(BOAT, i / 12, 0, 0)), L(hullPoint(BOAT, (i + 1) / 12, 0, 0)), 0.09, 0.12, DARK);
    for (i = 0; i < 8; i++) wood.beam(L(hullPoint(BOAT, 0, (i + 0.5) / 8, -1)), L(hullPoint(BOAT, 0, (i + 0.5) / 8, 1)), 0.05, 0.13, WHITE);
    site.solid(27, -26, 2.5, 0.85, -0.5, by - 1, by + 0.22);
    wood.pole([M(24.2, -28.6, 0.04), M(27.4, -29.6, 0.06)], 0.03, 6, SPAR); wood.beam(M(27.3, -29.57, 0.06), M(28.0, -29.8, 0.06), 0.17, 0.03, SPAR);

    /* Anchor with a rest of chain. */
    var an = M(1.5, -17.5, 0.12); iron.pole([an, [3.6, an[1] + 0.35, -18.6]], 0.07, 8, RUST);
    iron.pole([-3, -2, -1, 0, 1, 2, 3].map(function (n) { return [an[0] + 0.42 * Math.abs(n) * 0.33 * 0.9 + n * 0.10, an[1] + Math.abs(n) * 0.04 + n * 0.12 + 0.25, an[2] + n * 0.27]; }), [0.02, 0.06, 0.075, 0.09, 0.075, 0.06, 0.02], 7, RUST);
    wood.beam([3.2, an[1] + 0.95, -18.4], [3.5, an[1] - 0.2, -18.5], 0.14, 0.14, DARK);
    for (i = 0; i < 12; i++) { var cx = 3.7 + i * 0.17, cz = -18.7 - 0.25 * Math.sin(i * 0.6); iron.pole([M(cx, cz, 0.04), M(cx + 0.13, cz + (i % 2 ? 0.05 : -0.05), 0.07)], 0.035, 5, RUST); }

    /* Name board, set up in the sand. */
    var ny = g(3, -26); [-1, 1].forEach(function (d) { wood.pole([[3 + d * 1.1, ny - 0.3, -26.06], [3 + d * 1.08, ny + 1.25, -26.06]], 0.05, 7, SPAR); }); wood.beam([1.55, ny + 0.92, -26], [4.45, ny + 0.86, -26], 0.06, 0.46, BLACK); wood.beam([1.55, ny + 1.17, -26], [4.45, ny + 1.11, -26], 0.09, 0.05, WHITE);
    site.signs = [{ text: "ALBATROS", at: [3, ny + 0.88, -25.955], rot: 0, roll: 0.02, w: 2.7, h: 0.36 }, { text: "ALBATROS", at: [3, ny + 0.88, -26.045], rot: Math.PI, roll: -0.02, w: 2.7, h: 0.36 }];

    /* Camp of the survivors: a sail over a spar, a cold fire, their things. */
    var X = -25, Z = -31, hy = g(X, Z);
    [-1.7, 1.7].forEach(function (d) { wood.pole([[X + d, g(X + d, Z) - 0.3, Z], [X + d * 0.98, hy + 1.95, Z]], 0.055, 7, SPAR); site.solid(X + d, Z, 0.08, 0.08, 0, hy - 1, hy + 1.95); });
    wood.pole([[X - 2.1, hy + 1.92, Z], [X + 2.1, hy + 1.98, Z]], 0.05, 7, SPAR);
    sail(kit, [X - 1.95, hy + 1.98, Z + 0.1], [X + 1.95, hy + 2.03, Z + 0.1], [X + 2.2, g(X + 2.2, Z - 2.7) + 0.05, Z - 2.7], [X - 2.2, g(X - 2.2, Z - 2.7) + 0.05, Z - 2.7], [0, -0.28, 0]);
    [-1, 1].forEach(function (d) { rope.pole([[X + d * 2.0, hy + 1.95, Z], [X + d * 2.7, g(X + d * 2.7, Z + 1.6), Z + 1.6]], 0.016, 4, ROPE); });
    for (i = 0; i < 9; i++) wood.beam([X - 0.95, g(X, Z - 1.2) + 0.03, Z - 0.5 - i * 0.17], [X + 0.95, g(X, Z - 1.2) + 0.03, Z - 0.52 - i * 0.17], 0.16, 0.05, DECK);
    kit.hearth(X + 0.2, g(X + 0.2, Z + 2.6), Z + 2.6, 0.5);
    [[X - 1.5, Z + 2.9, 0.5], [X + 1.9, Z + 2.5, -0.4]].forEach(function (q) { var y = g(q[0], q[1]); wood.pole([[q[0] - 0.7, y + 0.16, q[1] - q[2]], [q[0] + 0.7, y + 0.17, q[1] + q[2]]], 0.19, 9, [0.5, 0.42, 0.33]); });
    barrel(X + 2.9, Z - 0.6, false); barrel(X + 3.6, Z + 0.2, false, true); crate(X - 2.9, Z - 0.4, 0.72); crate(X - 3.5, Z + 0.7, 0.6, true);
    for (i = 0; i < 5; i++) kit.pot(X - 0.9 + i * 0.16 + r() * 0.1, g(X, Z + 1.2) - 0.02, Z + 1.1 + r() * 0.5, 0.42, [0.06, 0.14, 0.08], { bands: false, tilt: i % 2 ? 1.5 : 0, profile: [[0.001, 0], [0.10, 0], [0.10, 0.36], [0.035, 0.48], [0.035, 0.62], [0.045, 0.63], [0.001, 0.63]] });
    coil(X - 2.4, Z + 1.7);

    /* Cargo all along the tide line. */
    [[-17, -18, true], [-1.5, -21, true], [23.5, -18.5, true], [33, -20, false, true], [-31, -20, true]].forEach(function (b) { barrel.apply(null, b); });
    [[-14.5, -23, 0.8, true], [5.8, -21.5, 0.65, true], [31, -23.5, 0.75], [22.4, -28, 0.6, true]].forEach(function (c) { crate.apply(null, c); });
    planks(24, -18, 9, 14); planks(-22, -18, 9, 12); coil(20.6, -26);
    for (i = 0; i < 10; i++) { var ox = 5.8 + (r() - 0.5) * 3.4, oz = -20.6 + (r() - 0.5) * 2; kit.pot(ox, g(ox, oz) - 0.01, oz, 0.13, [0.72, 0.30, 0.04], { bands: false, profile: [[0.001, 0], [0.22, 0.08], [0.31, 0.29], [0.22, 0.5], [0.001, 0.58]] }); }
  }

  InselAdventure.SiteModels.capsized = capsized;
  InselAdventure.SiteModels.flotsam = flotsam;
  InselAdventure.Shipwreck = { hullPoint: hullPoint, SHIP: SHIP, BOAT: BOAT };
})(typeof window !== "undefined" ? window : globalThis);
