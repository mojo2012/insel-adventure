/**
 * Insel Adventure - the old stone paths between the ruins.
 *
 * Finds ways over walkable ground from the temple, the mountain fortress and
 * the stone circle, and says where stones of the paving are left: nearly whole
 * at the ruins, then ever more gaps, until only a few stones show in the grass.
 * The builders laid them straight and level: a hillside is banked up under the
 * outer edge, and height is won by steps, never by a slope. The stones lie in
 * this ground, not on it; earth and snow have crept over some of them. Trees and
 * rocks that grew in the way since then stay where they are. No DOM, no Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp, smooth = MathUtils.smooth;

    const GRID = 4, SEARCH = 9000;
    /* Height of a step on easy ground and on a steep hill, shortest tread, hence
       the steepest flight; higher banks than HOLDS have slid down the hill. */
    const RISE = 0.17, HIGH = 0.24, TREAD = 0.30, STEEPEST = HIGH / TREAD, TILT = 0.03, HOLDS = 1.7;
    /* Level ground beside the paving, longest bank down to the old ground. */
    const SHOULDER = 0.25, BANK = 2.8;
    const AROUND = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1], [2, 1], [1, 2], [-1, 2], [-2, 1], [-2, -1], [-1, -2], [1, -2], [2, -1]];

    /** Smallest cost first. */
    class Heap {
        constructor() {
            this.list = [];
        }
        push(node) {
            const a = this.list;
            let i = a.push(node) - 1;
            while (i > 0) {
                const up = (i - 1) >> 1;
                if (a[up].f <= node.f) {
                    break;
                }
                a[i] = a[up]; i = up;
            }
            a[i] = node;
        }
        pop() {
            const a = this.list, first = a[0], last = a.pop();
            let i = 0;
            const n = a.length;
            if (!n) {
                return first;
            }
            for (;;) {
                let k = 2 * i + 1;
                if (k >= n) {
                    break;
                }
                if (k + 1 < n && a[k + 1].f < a[k].f) {
                    k++;
                }
                if (a[k].f >= last.f) {
                    break;
                }
                a[i] = a[k]; i = k;
            }
            a[i] = last;
            return first;
        }
    }

    /** Effort of a straight piece: climbing and a hillside to be walled up cost. */
    function toil(land, ax, az, bx, bz, ha, hb) {
        const way = Math.hypot(bx - ax, bz - az), climb = (hb - ha) / way, nx = (bz - az) / way * 1.5, nz = -(bx - ax) / way * 1.5, x = (ax + bx) / 2, z = (az + bz) / 2;
        const across = (land.height(x + nx, z + nz) - land.height(x - nx, z - nz)) / 3;
        return Math.abs(climb) > STEEPEST || Math.abs(across) > 0.7 ? Infinity : way * (1 + 5 * climb * climb + 24 * across * across);
    }
    /**
     * Way from one point towards another, or with a number the easiest way that
     * far from the beginning, as [[x, z], ...]. land: height(x, z),
     * open(x, z) and ease(x, z), the share of the usual effort. Where nothing
     * leads all the way, the way ends at the closest point reached.
     */
    function route(land, from, to) {
        const nodes = {}, known = {}, heap = new Heap();
        let best = null, seen = 0;
        /* Asked for the same spots again and again; i and k may be halves. */
        function effort(i, k) {
            const key = i + "," + k, x = from[0] + i * GRID, z = from[1] + k * GRID;
            if (known[key] === undefined) {
                known[key] = land.open(x, z) ? land.ease(x, z) : 0;
            }
            return known[key];
        }
        function visit(i, k, g, before) {
            const key = i + "," + k;
            let node = nodes[key];
            if (node && (node.done || node.g <= g)) {
                return;
            }
            const x = from[0] + i * GRID, z = from[1] + k * GRID, left = to.length ? Math.hypot(to[0] - x, to[1] - z) : Math.max(0, to - Math.hypot(x - from[0], z - from[1]));
            node = nodes[key] = { i: i, k: k, x: x, z: z, g: g, left: left, f: g + left * 0.6, h: node ? node.h : land.height(x, z), before: before, done: false };
            heap.push(node);
        }
        visit(0, 0, 0, null);
        while (heap.list.length && seen++ < SEARCH) {
            const at = heap.pop();
            if (at.done) {
                continue;
            }
            at.done = true;
            if (!best || at.left < best.left) {
                best = at;
            }
            if (at.left < GRID) {
                break;
            }
            for (let n = 0; n < AROUND.length; n++) {
                const d = AROUND[n], i = at.i + d[0], k = at.k + d[1], way = Math.hypot(d[0], d[1]) * GRID, node = nodes[i + "," + k];
                if (node && node.done) {
                    continue;
                }
                const ease = effort(i, k);
                if (!ease || way > GRID * 1.5 && !effort(at.i + d[0] / 2, at.k + d[1] / 2)) {
                    continue;
                }
                const x = from[0] + i * GRID, z = from[1] + k * GRID, cost = toil(land, at.x, at.z, x, z, at.h, node ? node.h : land.height(x, z));
                if (cost < Infinity) {
                    visit(i, k, at.g + cost * ease, at);
                }
            }
        }
        const points = [];
        for (let p = best; p; p = p.before) {
            points.unshift([p.x, p.z]);
        }
        return points;
    }

    /** Leaves out every bend that saves little: long straight runs remain. */
    function straightened(land, points) {
    /** Effort of a straight line in short pieces, Infinity where it is closed. */
        function direct(a, b) {
            const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / GRID));
            let sum = 0, x = a[0], z = a[1], h = land.height(x, z);
            for (let i = 1; i <= n && sum < Infinity; i++) {
                const x1 = mix(a[0], b[0], i / n), z1 = mix(a[1], b[1], i / n), h1 = land.height(x1, z1);
                sum += land.open(x1, z1) && land.open((x + x1) / 2, (z + z1) / 2) ? toil(land, x, z, x1, z1, h, h1) * land.ease(x1, z1) : Infinity;
                x = x1; z = z1; h = h1;
            }
            return sum;
        }
        const out = [points[0]];
        let at = 0;
        while (at < points.length - 1) {
            let next = at + 1, along = 0;
            for (let i = at + 1; i < points.length && i <= at + 24; i++) {
                const short = direct(points[at], points[i]);
                along += direct(points[i - 1], points[i]);
                if (short < Infinity && short <= along * 1.12) {
                    next = i;
                }
            }
            out.push(points[next]);
            at = next;
        }
        return out;
    }

    /** Rounds the corners and puts points at even distances, up to a length. */
    function smoothed(points, step, length) {
    /* Only the corners themselves are rounded, the runs between stay straight. */
        points = points.reduce(function (list, p, i) {
            const before = points[i - 1], after = points[i + 1];
            if (!before || !after) {
                return list.concat([p]);
            }
            [before, after].forEach(function (q, k) {
                const l = Math.hypot(q[0] - p[0], q[1] - p[1]), t = Math.min(0.45, 3 / l), near = [mix(p[0], q[0], t), mix(p[1], q[1], t)];
                if (k) {
                    list.push(p);
                }
                list.push(near);
            });
            return list;
        }, []);
        for (let n = 0; n < 3; n++) {
            const next = [points[0]];
            for (let i = 0; i + 1 < points.length; i++) {
                const a = points[i], b = points[i + 1];
                next.push([mix(a[0], b[0], 0.25), mix(a[1], b[1], 0.25)], [mix(a[0], b[0], 0.75), mix(a[1], b[1], 0.75)]);
            }
            next.push(points[points.length - 1]);
            points = next;
        }
        const out = [];
        let at = 0, wanted = 0;
        for (let i = 0; i + 1 < points.length; i++) {
            const dx = points[i + 1][0] - points[i][0], dz = points[i + 1][1] - points[i][1], l = Math.hypot(dx, dz);
            while (l > 0 && wanted <= at + l && wanted <= length) {
                out.push({ x: points[i][0] + dx * (wanted - at) / l, z: points[i][1] + dz * (wanted - at) / l, s: wanted, tx: 0, tz: 0, top: 0 });
                wanted += step;
            }
            at += l;
        }
        out.forEach(function (p, i) {
            const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
            p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l;
        });
        return out;
    }

    /** Height the paving needs along a line: above the ground, never too steep. */
    function grade(land, line, half, step) {
        line.forEach(function (p) {
            p.top = -Infinity;
            for (let i = -2; i <= 2; i++) {
                p.top = Math.max(p.top, land.height(p.x + p.tz * half * i / 2, p.z - p.tx * half * i / 2) + 0.05);
            }
        });
        const most = STEEPEST * step;
        let i;
        for (i = 1; i < line.length; i++) {
            line[i].top = Math.max(line[i].top, line[i - 1].top - most);
        }
        for (i = line.length - 2; i >= 0; i--) {
            line[i].top = Math.max(line[i].top, line[i + 1].top - most);
        }
    }

    class OldPaths {
    /**
     * land: see route(), also blocked(x, z, r) for trunks and rocks and
     * noise(x, z) in -1..1 and snow(x, z) in 0..1. ways: [{ id, from, to, length, half, whole }] with
     * half the width and the share of stones still lying at the beginning.
     */
        constructor(land, ways) {
            this.land = land;
            this.cells = {};
            this.beds = {};
            this.paths = ways.map((way, n) => {
                return this.lay(way, InselAdventure.SeededRandom.source(5309 + n * 131));
            })
                .filter(function (path) {
                    return path.line.length > 1;
                });
        }

        /** How far a path has fallen apart at a way from its beginning, 0..1. */
        decay(way, length, x, z) {
            return clamp(mix(1 - way.whole, 1, Math.pow(clamp(way.s / length, 0, 1), 0.8)) + 0.30 * this.land.noise(x * 0.07, z * 0.07), 0.05, 1);
        }

        lay(way, r) {
            const land = this.land, self = this, STEP = 0.2, line = smoothed(straightened(land, route(land, way.from, way.to)), STEP, way.length);
            const path = { id: way.id, half: way.half, line: line, length: line.length ? line[line.length - 1].s : 0, stones: /** @type {any[]} */ ([]), rows: /** @type {any[]} */ ([]), shrubs: /** @type {any[]} */ ([]) };
            let s = 0, post = 6 + r() * 6;
            const loose = [];
            function add(p, side, along, stone) {
                /* side points to the left of the way, along it lies the length. */
                stone.x = p.x + p.tz * side + p.tx * along; stone.z = p.z - p.tx * side + p.tz * along;
                if (land.blocked(stone.x, stone.z, Math.min(stone.hx, stone.hz) * 0.7) || !land.open(stone.x, stone.z)) {
                    return null;
                }
                stone.s = p.s;
                stone.rot = Math.atan2(p.tx, p.tz) + (stone.turn || 0);
                /* Built stones know their height, the others lie on the ground. */
                if (stone.y === undefined) {
                    loose.push(stone);
                }
                path.stones.push(stone);
                return stone;
            }
            /** Lowest ground under one end of a row. */
            function footAt(p, d, depth) {
                const x = p.x + p.tz * d * way.half, z = p.z - p.tx * d * way.half, dx = p.tx * depth / 2, dz = p.tz * depth / 2;
                return Math.min(land.height(x, z), land.height(x + dx, z + dz), land.height(x - dx, z - dz));
            }
            grade(land, line, way.half, STEP);
            let level = line.length ? line[0].top : 0;
            while (s < path.length) {
                const from = Math.round(s / STEP);
                let p = line[Math.min(line.length - 1, from + 2)];
                const ahead = line[Math.min(line.length - 1, from + 6)];
                const climb = Math.abs(ahead.top - line[Math.min(line.length - 1, from)].top) / (6 * STEP);
                let steep = climb > RISE / 0.9;
                const rise = climb > 0.45 ? HIGH : RISE;
                let depth = steep ? clamp(rise / climb, TREAD, 0.9) : 0.55 + r() * 0.38, wanted = -Infinity, i;
                for (i = from; i <= Math.round((s + depth) / STEP); i++) {
                    const need = line[Math.min(line.length - 1, i)].top;
                    /* Rather a shorter tread than two steps at once. */
                    if (need > level + rise + 0.02 && (i - from) * STEP > TREAD) {
                        depth = (i - from) * STEP; steep = true; break;
                    }
                    wanted = Math.max(wanted, need);
                }
                p = line[Math.min(line.length - 1, Math.round((s + depth / 2) / STEP))];
                /* Level flags; the height changes by whole steps. */
                if (wanted > level + 0.02) {
                    level += rise * Math.ceil((wanted - level - 0.02) / rise);
                } else if (level - wanted > rise) {
                    level -= rise * Math.floor((level - wanted) / rise);
                }
                const fallen = this.decay({ s: s, whole: way.whole }, path.length, p.x, p.z), worn = fallen * fallen, half = way.half;
                const row = { s: p.s, x: p.x, z: p.z, rot: Math.atan2(p.tx, p.tz), half: half, depth: depth, top: level, fallen: fallen, tx: p.tx, tz: p.tz, drop: 0, drops: [0, 0], lost: false };
                path.rows.push(row);
                [-1, 1].forEach(function (d) {
                    const drop = row.drops[d < 0 ? 0 : 1] = Math.max(0, level - footAt(p, d, depth));
                    row.drop = Math.max(row.drop, drop);
                });
                if (row.drop > HOLDS) {
                    row.lost = true;
                }
                /* One course across the way: two to four stones, the outer ones go first. */
                const parts = Math.max(2, Math.round(half * 2 / (0.62 + r() * 0.35))), cuts = [0];
                for (i = 1; i < parts; i++) {
                    cuts.push((i + (r() - 0.5) * 0.45) / parts);
                }
                cuts.push(1);
                for (i = 0; i < parts; i++) {
                    const a = mix(-half, half, cuts[i]), b = mix(-half, half, cuts[i + 1]), edge = i === 0 || i === parts - 1;
                    const lost = Math.pow(fallen, 1.25) * (edge ? 1.06 : 0.90) * (steep ? 0.7 : 1), size = { hx: (b - a) / 2 - 0.02 - r() * 0.02, hz: depth / 2 - 0.012 - r() * 0.012 };
                    if (r() < lost || row.lost) {
                        continue;
                    }
                    /* Settled a little, never aslant. */
                    const hy = steep ? 0.16 : 0.09;
                    const stone = add(p, (a + b) / 2, 0, { kind: steep ? "step" : "flag", hx: size.hx, hz: size.hz, hy: hy, turn: (r() - 0.5) * worn * 0.12, fallen: fallen, y: level - hy - r() * worn * 0.02, tiltX: (r() - 0.5) * TILT * worn, tiltZ: (r() - 0.5) * TILT * worn });
                    /* A cracked flag lies in two pieces. */
                    if (stone && !steep && stone.hx > 0.3 && r() < 0.16 + fallen * 0.25) {
                        const part = stone.hx * (0.35 + r() * 0.3), whole = stone.hx, other = Object.assign({}, stone), c = Math.cos(stone.rot), q = Math.sin(stone.rot);
                        stone.hx = part - 0.012; other.hx = whole - part - 0.012;
                        stone.x -= c * (whole - part); stone.z += q * (whole - part); other.x += c * part; other.z -= q * part;
                        other.y -= r() * 0.015;
                        path.stones.push(other);
                    }
                }
                /* Kerbs along the edge, more and more of them gone. */
                [-1, 1].forEach(function (d) {
                    if (!row.lost && r() < 0.62 - fallen * 0.75) {
                        add(p, d * (half + 0.11), 0, { kind: "kerb", hx: 0.10 + r() * 0.02, hz: depth / 2 - 0.02, hy: 0.14, y: level + 0.025 - 0.14, tiltX: 0, tiltZ: 0, fallen: fallen });
                    } else if (r() < (row.lost ? 0.5 : 0.10 * fallen)) {
                        const lump = 0.10 + r() * 0.16;
                        add(p, d * (half + 0.3 + r() * 1.6), (r() - 0.5) * depth, { kind: "rubble", hx: lump, hz: lump * 0.8, hy: lump * 0.6, turn: r() * 3, tiltX: (r() - 0.5) * 0.7, tiltZ: (r() - 0.5) * 0.7, top: lump * (0.3 + r() * 0.5), fallen: fallen });
                    }
                    if (r() < 0.05 + fallen * 0.05) {
                        path.shrubs.push({ s: p.s, x: p.x + p.tz * d * (half + 0.4 + r()), z: p.z - p.tx * d * (half + 0.4 + r()), size: 0.22 + r() * 0.3 });
                    }
                });
                /* Waymarks with carvings, every third one has come down. */
                if (s > post && s < path.length * 0.92) {
                    const side = r() < 0.5 ? -1 : 1, down = r() < 0.35, straight = !down && fallen < 0.55;
                    const stone = add(p, side * (way.half + 0.85), 0, { kind: "post", hx: 0.24, hz: 0.19, hy: 0.62 + r() * 0.15, turn: (r() - 0.5) * 0.2, top: down ? 0.62 : 1.05, fallen: fallen, down: down, carved: straight });
                    if (stone) {
                        stone.tiltX = down ? 1.45 : straight ? 0 : (r() - 0.5) * 0.16; stone.tiltZ = straight ? 0 : (r() - 0.5) * (down ? 0.1 : 0.26);
                    }
                    post = s + 24 + r() * 20;
                }
                s += depth;
            }
            path.rows.forEach(this.bed, this);
            loose.forEach(function (stone) {
                stone.y = self.groundAt(stone.x, stone.z) + stone.top - stone.hy;
            });
            line.forEach(function (p, i) {
                if (i % 5 === 0) {
                    self.mark(p, way, path.length);
                }
            });
            return path;
        }

        /** Remembers the banked ground of a row for groundAt(). */
        bed(row) {
            if (row.lost) {
                return;
            }
            const reach = row.half + SHOULDER + BANK;
            for (let i = Math.floor((row.x - reach) / 4); i <= Math.floor((row.x + reach) / 4); i++) {
                for (let k = Math.floor((row.z - reach) / 4); k <= Math.floor((row.z + reach) / 4); k++) {
                    (this.beds[i + "," + k] = this.beds[i + "," + k] || []).push(row);
                }
            }
        }
        /** Way from the middle of a row to the foot of its bank, side -1 or 1. */
        reach(row, side) {
            return row.half + SHOULDER + clamp(row.drops[side < 0 ? 0 : 1] * 1.9 + 0.35, 0.6, BANK);
        }
        /**
         * Ground of a row at a point u metres along the way and v to its left. The
         * paving lies bedded in it; earth, and much more so snow, covers parts.
         */
        surface(row, u, v) {
            const land = this.land, x = row.x + row.tz * v + row.tx * u, z = row.z - row.tx * v + row.tz * u, edge = row.half + SHOULDER, off = Math.abs(v);
            const drift = 0.5 + 0.38 * land.noise(x * 0.8, z * 0.8) + 0.17 * land.noise(x * 2.3 + 9, z * 2.3), snow = land.snow ? land.snow(x, z) : 0;
            /* Trodden free in the middle, buried from the edges. */
            const share = mix(0.10 + 0.45 * row.fallen, 0.47, snow) + 0.22 * smooth(row.half * 0.35, row.half, off);
            const top = row.top - 0.018 + mix(0.035, 0.085, snow) * smooth(1.06 - share, 1.30 - share, drift + 0.12);
            if (off <= edge) {
                return top;
            }
            const t = (off - edge) / (this.reach(row, v) - edge);
            return t >= 1 ? land.height(x, z) - 0.06 : mix(top, land.height(x, z) - 0.06, smooth(0, 1, t));
        }
        /** Height of the ground with the banks of the paths, or the bare ground. */
        groundAt(x, z) {
            let best = this.land.height(x, z);
            const list = this.beds[Math.floor(x / 4) + "," + Math.floor(z / 4)];
            for (let i = 0; list && i < list.length; i++) {
                const row = list[i], dx = x - row.x, dz = z - row.z, u = dx * row.tx + dz * row.tz, v = dx * row.tz - dz * row.tx;
                if (Math.abs(u) <= row.depth / 2 + 0.04 && Math.abs(v) < this.reach(row, v)) {
                    best = Math.max(best, this.surface(row, u, v));
                }
            }
            return best;
        }

        mark(p, way, length) {
            const key = Math.floor(p.x / 4) + "," + Math.floor(p.z / 4);
            (this.cells[key] = this.cells[key] || []).push({ x: p.x, z: p.z, half: way.half, kept: 1 - this.decay({ s: p.s, whole: way.whole }, length, p.x, p.z) });
        }

        /** Too close to stones still lying for a tree of the deep forest. */
        keepsFree(x, z) {
            return this.cover(x, z) > 0.3;
        }
        /** Share of the ground still held by the paving, 0..1. */
        cover(x, z) {
            const i = Math.floor(x / 4), k = Math.floor(z / 4);
            let best = 0;
            for (let a = i - 1; a <= i + 1; a++) {
                for (let b = k - 1; b <= k + 1; b++) {
                    const list = this.cells[a + "," + b];
                    for (let n = 0; list && n < list.length; n++) {
                        const q = list[n], d = Math.hypot(q.x - x, q.z - z);
                        best = Math.max(best, q.kept * clamp((q.half + 0.9 - d) / 0.6, 0, 1));
                    }
                }
            }
            return best;
        }

        /** The paths of an island. free(x, z, r) is false at trunks and rocks, snow(x, z) says how white it is. */
        static onIsland(terrain, free, snow) {
            const { KeepsFree, Walled, OldRoads } = InselAdventure.SiteAbilities;
            const places = terrain.places, walled = places.able(Walled), circle = terrain.landmarks.find((/** @type {any} */ sight) => sight.built === "stoneCircle"), scale = Math.min(1, terrain.config.scale);
            function front(place, z) {
                return [place.x + place.ux * z, place.z + place.uz * z];
            }
            function towards(from, to, r) {
                const d = Math.hypot(to.x - from.x, to.z - from.z) || 1; return [from.x + (to.x - from.x) / d * r, from.z + (to.z - from.z) / d * r];
            }
            const around = places.able(KeepsFree).filter(function (p) {
                return !p.has(Walled);
            });
            const land = {
                height: function (x, z) {
                    return terrain.groundHeightAt(x, z);
                },
                /* Dry ground away from other places; the own one may be crossed. */
                open: function (x, z) {
                    if (terrain.groundHeightAt(x, z) < 2 || terrain.waterDepthAt(x, z) > 0) {
                        return false;
                    }
                    return !around.some(function (p) {
                        return Math.hypot(p.x - x, p.z - z) < p.get(KeepsFree).clear;
                    }) && !walled.some(function (p) {
                        return p.get(Walled).holds(x, z);
                    });
                },
                /* Old ways are where people still walk. */
                ease: function (x, z) {
                    return terrain.trailDistanceAt(x, z) < 5 ? 0.6 : free(x, z, 1.7) ? 1 : 4;
                },
                blocked: function (x, z, r) {
                    return !free(x, z, r);
                },
                noise: function (x, z) {
                    return terrain.noise.value(x, z);
                }, snow: snow
            };
            const trail = terrain.trails[3], ends = {
                    trail: function () {
                        return trail[trail.length - 3];
                    },
                    circle: function (/** @type {any} */ place) {
                        return towards(place, circle, 200 * scale + 60);
                    },
                    valley: function () {
                        return 190 * scale + 20;
                    }
                }, /** @type {any[]} */ roads = [], /** @type {any[]} */ back = [];
            places.able(OldRoads).forEach(function (place) {
                place.get(OldRoads).settings.roads.forEach(function (/** @type {any} */ road) {
                    roads.push({ id: road.id, from: front(place, road.ahead), to: ends[/** @type {keyof typeof ends} */ (road.to)](place),
                        length: road.length[0] * scale + road.length[1], half: road.half, whole: road.whole });
                    if (road.to === "circle") {
                        /* What is left of the same road at its other end. */
                        back.push({ id: "stones", from: towards(circle, place, 13), to: towards(circle, place, 120 * scale + 40), length: 110 * scale + 20, half: 1.2, whole: 0.72 });
                    }
                });
            });
            return new OldPaths(land, roads.concat(back));
        }
    }
    OldPaths.route = route;
    OldPaths.smoothed = smoothed;
    OldPaths.RISE = RISE;

    InselAdventure.OldPaths = OldPaths;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { OldPaths: OldPaths };
    }
})(typeof window !== "undefined" ? window : globalThis);
