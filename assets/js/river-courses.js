/**
 * Insel Adventure - rivers that leave their bed.
 *
 * Where a trench (trenches.js) cuts into a river or lake and leads to lower
 * land, the water runs out: it follows the lowest way down, fills hollows on
 * the way, digs itself a bed and ends in another river, a lake, the sea, or
 * seeps away in a hollow. Meanwhile the old river falls. A dam of earth thrown
 * into the river holds the water back: it runs over the top, or, with a way
 * out above the dam, all of it takes the new course and the old bed falls dry.
 *
 * Everything follows from the dug and the heaped earth alone, so nothing else
 * is saved and all players see the same. RiverCourses is pure logic;
 * view() draws the changed rivers with waterfall.js.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const STEP = 3;                               // metres between stations, as in river-surface.js
    const BLOCK = 4;                              // small points of the trenches per step of the search
    const HEAD = 0.1, HOLLOW = 1.5, FAR = 40000;  // least fall, deepest hollow filled on the way, steps searched
    const SPEED = 4, SINK = 0.12, EMPTY = 1.6;  // m/s of the first water, m/s a river falls, metres until it is gone
    const MOST = 6;

    function clamp(v, a, b) {
        return Math.min(b, Math.max(a, v));
    }
    function mix(a, b, t) {
        return a + (b - a) * t;
    }
    function smooth(a, b, x) {
        x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x);
    }

    class RiverCourses {
    /** land: { surface (RiverSurface), trenches, lakes, blocked(x, z): nothing flows through here,
        firm(x, z): 0..1, how much the ground withstands the water } */
        constructor(land) {
            /** @type {any[]} */ this.streams;
            /** @type {any[]} */ this.dams;
            /** @type {Map<any, any>} */ this.dry;
            /** @type {Map<any, any>} */ this.levels;
            /** @type {any[]} */ this.pieces;
            this.land = land;
            this.at = new Map();      // small point -> where it lies in the rivers as they were
            this.reset();
        }
        reset() {
            this.streams = [];        // new courses: { path, stations, half, front, length, end }
            this.pieces = [];         // rivers to draw: { key, stations, sink, goal, limit }
            this.dams = [];           // { river, at, held } held: the water has another way out
            this.dry = new Map();     // river -> stations without water
            this.shown = "";
            this.land.trenches.clearBeds();
            this.land.surface.show(null);
        }
        get changed() {
            return this.streams.length > 0 || this.dams.length > 0;
        }

        /** Where a small point lies: { river, i, level, out (metres from the shore) }, { lake } or null. */
        where(gx, gz) {
            const t = this.land.trenches, key = gz * t.row + gx;
            let found = this.at.get(key);
            if (found !== undefined) {
                return found;
            }
            const x = t.x(gx), z = t.x(gz);
            found = this.land.surface.locate(x, z, 2.5);
            if (!found || found.out > 0) {
                const lake = this.land.lakes.filter(function (l) {
                    return Math.hypot(x - l.x, z - l.z) < l.r;
                })[0];
                if (lake && t.plain(gx, gz) < lake.level) {
                    found = { lake: lake, level: lake.level, out: 0 };
                }
            }
            this.at.set(key, found);
            return found;
        }

        /** Works out all courses anew; returns the changed cells of the ground. */
        solve() {
            const self = this, before = this.streams, touched = this.land.trenches.clearBeds();
            this.streams = []; this.dams = [];
            this.levels = new Map();
            this.findDams();
            this.intakes().slice(0, 12).forEach(function (intake) {
                if (self.streams.length < MOST) {
                    self.release(intake);
                }
            });
            /* A course that is still the same keeps its water. */
            this.streams.forEach(function (s) {
                const old = before.filter(function (o) {
                    return Math.hypot(o.path[0].x - s.path[0].x, o.path[0].z - s.path[0].z) < 6;
                })[0];
                if (!old) {
                    return;
                }
                let i;
                for (i = 0; i < s.path.length && i < old.path.length && Math.hypot(s.path[i].x - old.path[i].x, s.path[i].z - old.path[i].z) < 4; i++) { /* the same way */ }
                s.front = i >= s.path.length - 2 && old.front >= old.length ? s.length : Math.min(old.front, i * STEP);
            });
            this.streams.forEach(function (s) {
                self.carve(s, 0, s.front).forEach(function (key) {
                    touched.add(key);
                });
            });
            this.arrange();
            return this.land.trenches.around(touched);
        }

        /* ---------- Dams ---------- */
        /** Rivers closed from bank to bank, however crooked the dam runs. */
        findDams() {
            const self = this, t = this.land.trenches, spans = [];
            t.heaped().forEach(function (p) {
                const w = self.where(p.gx, p.gz);
                if (!w || !w.river || w.out > 1) {
                    return;
                }
                let span = spans.filter(function (s) {
                    return s.river === w.river && w.i > s.from - 4 && w.i < s.to + 4;
                })[0];
                if (!span) {
                    spans.push(span = { river: w.river, from: w.i, to: w.i });
                }
                span.from = Math.min(span.from, w.i); span.to = Math.max(span.to, w.i);
            });
            spans.forEach(function (span) {
                const from = Math.max(0, Math.floor(span.from) - 2), to = Math.min(span.river.stations.length - 1, Math.ceil(span.to) + 2);
                const p = span.river.stations[from], start = [Math.round((p.x + t.land.size / 2) / t.fine), Math.round((p.z + t.land.size / 2) / t.fine)];
                const seen = new Set([start[1] * t.row + start[0]]), queue = [start];
                let farthest = from;
                for (let n = 0; n < queue.length; n++) {
                    const gx = queue[n][0], gz = queue[n][1];
                    for (let k = 0; k < 4; k++) {
                        const x = gx + +(k === 0) - +(k === 1), z = gz + +(k === 2) - +(k === 3), key = z * t.row + x;
                        if (seen.has(key)) {
                            continue;
                        }
                        seen.add(key);
                        const w = self.where(x, z);
                        if (!w || w.river !== span.river || w.out > 0.2 || w.i < from - 1 || t.floor(x, z) > w.level - 0.04) {
                            continue;
                        }
                        if (w.i >= to) {
                            return;
                        }            // the water still gets past
                        farthest = Math.max(farthest, w.i);
                        queue.push([x, z]);
                    }
                }
                /* The water ends in the crest; at: the first station behind it. */
                const crest = clamp(farthest + 0.2, 1.05, span.river.stations.length - 3);
                self.dams.push({ river: span.river, crest: crest, at: Math.floor(crest) + 1, held: false });
            });
            /* Backed up, the water stands as high as the crest or the lower bank lets it. */
            this.dams.forEach(function (dam) {
                if (!self.levels.has(dam.river)) {
                    self.levels.set(dam.river, self.land.surface.trace(dam.river.source).stations);
                }
            });
        }
        head(river, i) {
            const raised = this.levels.get(river), k = clamp(Math.round(i), 0, river.stations.length - 1), dam = this.dams.some(function (d) {
                return d.river === river && d.at >= i;
            });
            return raised && raised[k] && dam ? Math.max(raised[k].level, river.stations[k].level) : river.stations[k].level;
        }

        /* ---------- Ways out ---------- */
        /** Places where a trench opens into a river or lake below its water. */
        intakes() {
            const self = this, t = this.land.trenches, found = [];
            t.dug.forEach(function (p) {
                const w = self.where(p.gx, p.gz);
                if (!w || w.out > 0.9) {
                    return;
                }
                const level = w.lake ? w.level : self.head(w.river, w.i);
                if (level < 0.4 || t.floor(p.gx, p.gz, true) > level - 0.2) {
                    return;
                }
                let group = found.filter(function (g) {
                    return w.lake ? g.lake === w.lake && Math.hypot(g.points[0].gx - p.gx, g.points[0].gz - p.gz) < 12 : g.river === w.river && Math.abs(g.i - w.i) < 3;
                })[0];
                if (!group) {
                    found.push(group = { river: w.river, lake: w.lake, i: w.i || 0, level: level, points: [] });
                }
                group.i = Math.min(group.i, w.i || 0);
                group.points.push(p);
            });
            return found.sort(function (a, b) {
                return b.level - a.level;
            });
        }
        /** Ground for running water at a step of the search: trenches count with their deepest point. */
        height(i, j) {
            const t = this.land.trenches, gx = i * BLOCK, gz = j * BLOCK, plain = t.plain(gx, gz);
            if (!t.open.size) {
                return { h: plain, dug: false };
            }
            let deepest = 0;
            for (let dz = -2; dz <= 2; dz++) {
                for (let dx = -2; dx <= 2; dx++) {
                    deepest = Math.max(deepest, t.dugAt(gx + dx, gz + dz));
                }
            }
            return deepest > 0.1 ? { h: plain - deepest, dug: true } : { h: plain + t.heapAt(gx, gz), dug: false };
        }
        release(intake) {
            const river = intake.river, i0 = intake.i, self = this;
            /* No water comes here any more. */
            if (river && this.streams.some(function (s) {
                return s.from.river === river && s.dam && s.dam.at <= i0 && (!s.end.river || s.end.river !== river || s.end.i > i0);
            })) {
                return;
            }
            const /** @type {any} */ way = this.search(intake);
            if (!way) {
                return;
            }
            const dam = this.dams.filter(function (d) {
                return d.river === river && d.at >= i0 && (way.end.river !== river || way.end.i > d.at);
            })[0] || null;
            const level = intake.level, floor = way.nodes[0].h, share = dam ? 1 : clamp(0.2 + 0.4 * (level - floor), 0.25, 0.7);
            const wide = river ? river.stations[Math.round(i0)].half : 4, half = clamp(wide * mix(0.22, 0.62, share), 1.4, 4.5);
            const stream = { from: intake, end: way.end, dam: dam, share: share, half: half, sill: way.sill, front: 0 };
            if (dam) {
                dam.held = true;
            }
            stream.path = this.course(way, stream);
            stream.length = (stream.path.length - 1) * STEP;
            stream.path.forEach(function (p) {
                self.taken.set(self.step(p.x) + "," + self.step(p.z), stream);
            });
            this.carve(stream, 0, stream.length);
            this.streams.push(stream);
            const half0 = stream.half;
            stream.stations = this.land.surface.trace({ path: stream.path, halfAt: function () {
                return half0 * 0.8;
            } }).stations;
            this.meet(stream);
            this.land.trenches.clearBeds();
        }
        step(x) {
            const t = this.land.trenches; return Math.round((x + t.land.size / 2) / t.fine / BLOCK);
        }
        get taken() {
            return this.paths || (this.paths = new Map());
        }

        /** The lowest way from an intake to other water: { nodes [{ x, z, h, dug }], end, sill } or null. */
        search(intake) {
            if (!this.streams.length) {
                this.paths = new Map();
            }
            const self = this, t = this.land.trenches, most = Math.floor((t.row - 1) / BLOCK), limit = intake.level - HEAD, heap = [], seen = new Set();
            let low = null, end = null;
            const size = BLOCK * t.fine;
            function push(node) {
                let i = heap.length;
                heap.push(node);
                while (i) {
                    const up = (i - 1) >> 1; if (heap[up].f <= node.f) {
                        break;
                    } heap[i] = heap[up]; i = up;
                }
                heap[i] = node;
            }
            function pop() {
                const top = heap[0], last = heap.pop(), n = heap.length;
                let i = 0;
                if (!n) {
                    return top;
                }
                for (;;) {
                    let a = 2 * i + 1;
                    if (a >= n) {
                        break;
                    }
                    if (a + 1 < n && heap[a + 1].f < heap[a].f) {
                        a++;
                    }
                    if (heap[a].f >= last.f) {
                        break;
                    }
                    heap[i] = heap[a]; i = a;
                }
                heap[i] = last;
                return top;
            }
            function visit(i, j, from) {
                const key = j * 100000 + i;
                if (i < 1 || j < 1 || i >= most || j >= most || seen.has(key)) {
                    return;
                }
                seen.add(key);
                const g = self.height(i, j), long = from ? size * Math.hypot(i - from.i, j - from.j) : 0, /** @type {any} */ node = { i: i, j: j, h: g.h, dug: g.dug, from: from, long: from ? from.long + long : 0, wild: from ? from.wild + !g.dug : 0, into: null };
                /* Always on at the lowest point: straight down, and out of a hollow over its lowest rim. */
                node.f = g.h + 0.0005 * node.long;
                node.low = from ? Math.min(from.low, g.h) : g.h;
                if (g.h > limit || g.h - node.low > HOLLOW) {
                    return;
                }
                const w = self.where(i * BLOCK, j * BLOCK), x = t.x(i * BLOCK), z = t.x(j * BLOCK);
                if (w && w.lake) {
                    if (w.level > limit) {
                        return;
                    } node.into = w;
                } else if (w && w.river) {
                    const level = w.river.stations[Math.round(w.i)].level, same = w.river === intake.river;
                    /* Back into the same river only where it lies lower, and never along its edge. */
                    if (same && (w.i < intake.i + 4 || level > limit) || level > limit) {
                        if (!g.dug || w.out <= 0) {
                            return;
                        }
                    } else if (w.out <= 0.2) {
                        node.into = w;
                    }
                } else if (g.h < 0.05) {
                    node.into = { sea: true, level: 0 };
                }
                if (!node.into && self.taken.has(i + "," + j)) {
                    node.into = { stream: self.taken.get(i + "," + j), level: g.h };
                }
                if (!g.dug && !node.into && self.land.blocked && self.land.blocked(x, z)) {
                    return;
                }
                push(node);
            }
            intake.points.forEach(function (p) {
                visit(Math.round(p.gx / BLOCK), Math.round(p.gz / BLOCK), null);
            });
            for (let n = 0; heap.length && n < FAR; n++) {
                const node = pop();
                if (node.into && node.long > 8) {
                    end = node; break;
                }
                if (node.into) {
                    continue;
                }
                if (node.wild > 3 && (!low || node.h < low.h - 0.02)) {
                    low = node;
                }
                for (let dz = -1; dz <= 1; dz++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        if (dx || dz) {
                            visit(node.i + dx, node.j + dz, node);
                        }
                    }
                }
            }
            /* A hollow without a way on: there it seeps away. */
            if (!end && low && low.long > 10) {
                end = low;
            }
            if (!end) {
                return null;
            }
            const nodes = [];
            let sill = -1e9;
            for (let node = end; node; node = node.from) {
                nodes.unshift({ x: t.x(node.i * BLOCK), z: t.x(node.j * BLOCK), h: node.h, dug: node.dug }); sill = Math.max(sill, node.h);
            }
            return { nodes: nodes, end: end.into || { sink: true, level: end.h }, sill: sill };
        }

        /** A smooth line with a bed that only falls: [{ x, z, bed, prog }], a point every STEP metres. */
        course(way, stream) {
            const nodes = way.nodes, intake = stream.from;
            let line = nodes.map(function (n) {
                return { x: n.x, z: n.z, bed: 0 };
            });
            const end = way.end, self = this;
            if (intake.river) {
                const s = intake.river.stations[Math.round(intake.i)];
                line.unshift({ x: mix(line[0].x, s.x, 0.35), z: mix(line[0].z, s.z, 0.35), bed: 0 });
            }
            if (end.river) {
                const into = end.river.stations[Math.min(end.river.stations.length - 1, Math.round(end.i) + 1)], tail = line[line.length - 1];
                line.push({ x: mix(tail.x, into.x, 0.45), z: mix(tail.z, into.z, 0.45), bed: 0 });
            }
            for (let round = 0; round < 6; round++) {
                line = line.map(function (p, i) {
                    const a = line[i - 1], b = line[i + 1];
                    return a && b ? { x: (a.x + 2 * p.x + b.x) / 4, z: (a.z + 2 * p.z + b.z) / 4, bed: 0 } : p;
                });
            }
            const path = InselAdventure.RiverSurface.resample(line), last = line[line.length - 1];
            if (path.length < 3 || Math.hypot(path[path.length - 1].x - last.x, path[path.length - 1].z - last.z) > 1) {
                path.push({ x: last.x, z: last.z, bed: 0 });
            }
            const cut = 0.55 + 0.3 * stream.share;
            let bed = Math.min(intake.level - 0.3, way.sill - 0.1), out = false;
            path.forEach(function (p, i) {
                const g = self.height(self.step(p.x), self.step(p.z));
                let gone = g.dug ? 0.1 : cut;
                const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
                /* The lower bank has to hold the water; on a slope the bed gets narrow. */
                const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, ox = -(b.z - a.z) / l, oz = (b.x - a.x) / l, wide = stream.half * 1.45 + 0.6, here = self.plainAt(p.x, p.z);
                let low = here;
                for (let k = 0.5; k <= 1; k += 0.25) {
                    low = Math.min(low, self.plainAt(p.x + ox * wide * k, p.z + oz * wide * k), self.plainAt(p.x - ox * wide * k, p.z - oz * wide * k));
                }
                p.wide = clamp(1.3 / Math.max(0.01, here - low), 0.4, 1);
                low = here - (here - low) * p.wide;
                if (low - cut < g.h - gone) {
                    g.h = Math.min(g.h, low); gone = cut;
                }
                /* Up to the sill the water only has to get out of the river. */
                out = out || g.h > way.sill - 0.3;
                bed = out ? Math.min(bed - 0.006, g.h - gone) : bed;
                /* Not deeper than water digs in a day. */
                bed = Math.max(bed, here - 2.45);
                if (end.level !== undefined && !end.sink && !end.stream) {
                    bed = Math.max(bed, Math.min(g.h, end.level - 0.7));
                }
                p.bed = bed; p.prog = i / Math.max(1, path.length - 1);
            });
            return path;
        }
        plainAt(x, z) {
            const t = this.land.trenches; return t.plain(Math.round((x + t.land.size / 2) / t.fine), Math.round((z + t.land.size / 2) / t.fine));
        }
        /** Dig the bed between two distances from the start; returns the changed cells. */
        carve(stream, from, to) {
            const t = this.land.trenches, touched = new Set(), cuts = stream.cuts || (stream.cuts = []);
            for (let i = Math.floor(from / STEP); i < stream.path.length - 1 && i * STEP < to; i++) {
                const cut = cuts[i] || (cuts[i] = this.cut(stream, i));
                for (let k = 0; k < cut.length; k += 3) {
                    t.wash(cut[k], cut[k + 1], cut[k + 2], touched);
                }
            }
            return touched;
        }
        /** What the water takes away between two points of its path: [gx, gz, depth, ...]. */
        cut(stream, i) {
            const self = this, t = this.land.trenches, path = stream.path, wide = stream.half * 1.45 + 0.6, out = [];
            const a = path[i], b = path[i + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1, seep = stream.end.sink ? clamp((path.length - 1 - i) / 3, 0.35, 1) : 1;
            t.inReach((a.x + b.x) / 2, (a.z + b.z) / 2, wide + STEP / 2, function (gx, gz) {
                const x = t.x(gx) - a.x, z = t.x(gz) - a.z, k = clamp((x * dx + z * dz) / l2, 0, 1), d = Math.hypot(x - dx * k, z - dz * k) / (wide * mix(a.wide, b.wide, k));
                if (d >= 1) {
                    return;
                }
                let depth = (t.plain(gx, gz) - mix(a.bed, b.bed, k)) * (1 - smooth(0.5, 1, d)) * seep;
                if (depth > 0.02 && self.land.firm) {
                    depth *= 1 - self.land.firm(t.x(gx), t.x(gz));
                }
                if (depth > 0.02) {
                    out.push(gx, gz, depth);
                }
            });
            return out;
        }
        /** Where the new course reaches other water it takes over its level. */
        meet(stream) {
            const list = stream.stations, end = stream.end, first = stream.from.level;
            let i;
            if (end.river) {
                for (i = Math.max(0, list.length - 4); i < list.length; i++) {
                    const w = this.land.surface.locate(list[i].x, list[i].z, 0.5);
                    if (w && w.river === end.river) {
                        list[i].level = Math.max(list[i].level, w.level - 0.02);
                    }
                }
            }
            /* The first water comes from the river: never higher than it stands there. */
            list.forEach(function (p) {
                p.level = Math.min(p.level, first);
            });
            for (i = list.length - 2; i >= 0; i--) {
                list[i].level = Math.max(list[i].level, Math.min(first, list[i + 1].level));
            }
            list[0].level = Math.max(list[0].level, Math.min(first, this.pool(stream)));
        }
        /** How high the river has to stand at the way out. */
        pool(stream) {
            return Math.min(stream.from.level, Math.max(stream.sill + 0.25, stream.from.river ? stream.from.river.stations[Math.round(stream.from.i)].level : 0));
        }

        /* ---------- What lies where ---------- */
        /** Cuts the changed rivers into pieces that carry water and pieces that fall dry. */
        arrange() {
            const self = this, surface = this.land.surface, old = this.pieces, pieces = [], dry = new Map(), was = this.dry;
            surface.natural.forEach(function (river, r) {
                let n = river.stations.length;
                const streams = self.streams.filter(function (s) {
                        return s.from.river === river;
                    }), dams = self.dams.filter(function (d) {
                        return d.river === river;
                    });
                const spilling = dams.some(function (d) {
                        return !d.held;
                    }), base = spilling ? self.levels.get(river) : river.stations;
                const state = new Uint8Array(n);
                let stations = base;
                const before = was.get(river);
                if (spilling) {
                    n = Math.min(n, base.length);
                }
                if (streams.length) {
                    stations = base.map(function (p) {
                        return Object.assign({}, p);
                    });
                }
                streams.forEach(function (s) {
                    const i0 = Math.round(s.from.i), stop = s.end.river === river ? Math.round(s.end.i) : n;
                    let i;
                    if (s.dam) {
                        /* Not over the crest: the water has another way. */
                        const pool = Math.min(self.pool(s), self.levels.get(river)[s.dam.at - 1].level - 0.2);
                        for (i = 0; i <= s.dam.at && i < n; i++) {
                            stations[i].level = Math.max(river.stations[i].level, Math.min(pool, stations[i].brim + 0.05));
                        }
                        for (i = s.dam.at; i < Math.min(stop, self.fed(river, s.dam.at)); i++) {
                            state[i] = 1;
                        }
                    } else {
                        for (i = i0; i < Math.min(stop, n); i++) {
                            const p = stations[i], ease = Math.min(1, (i - i0) / 4, (stop - i) / 4);
                            if (p.pool === null) {
                                p.level = Math.max(p.floor + 0.12, p.level - 0.38 * s.share * ease);
                            }
                        }
                    }
                });
                if (streams.length) {
                    for (let i = n - 2; i >= 0; i--) {
                        if (!state[i]) {
                            stations[i].level = Math.max(stations[i].level, state[i + 1] ? -1e9 : Math.min(stations[i + 1].level, stations[i].level + 0.3));
                        }
                    }
                }
                if (state.some(Boolean)) {
                    dry.set(river, state);
                }
                if (!streams.length && !spilling && !before) {
                    pieces.push(self.keep(old, { key: "river" + r, stations: river.stations, natural: r, goal: 0 }, 0)); return;
                }
                /* One piece for every run of stations with the same past and future. */
                for (let from = 0, k = 1; k <= n; k++) {
                    const now = state[from], then = before ? before[from] : 0;
                    if (k < n && state[k] === now && (before ? before[k] : 0) === then) {
                        continue;
                    }
                    const slice = (now ? river.stations : stations).slice(from, Math.min(n, k + 1));
                    const wall = now ? null : dams.filter(function (d) {
                        return d.held && d.at === k;
                    })[0];
                    if (wall) {
                        slice[slice.length - 1] = self.between(stations[k - 1], stations[k], wall.crest - k + 1);
                    }
                    if (slice.length > 2) {
                        const sum = slice.reduce(function (h, p) {
                            return h + p.level;
                        }, 0);
                        pieces.push(self.keep(old, { key: "river" + r + ":" + from + "-" + k + ":" + sum.toFixed(1) + (now ? ":dry" : ""), stations: slice, natural: null, goal: now ? EMPTY : 0 }, now ? (then ? EMPTY : 0) : then ? EMPTY : 0));
                    }
                    from = k;
                }
            });
            this.streams.forEach(function (s, n) {
                const first = s.path[0], piece = self.keep(old, { key: "stream" + n + ":" + first.x.toFixed(1) + "," + first.z.toFixed(1) + ":" + s.path.length + ":" + s.stations.reduce(function (h, p) {
                    return h + p.level;
                }, 0).toFixed(1), stations: s.stations, stream: s, goal: 0 }, 0);
                piece.stream = s;
                pieces.push(piece);
            });
            this.pieces = pieces;
            this.dry = dry;
            this.show();
        }
        /** The end of the water between two stations. */
        between(a, b, t) {
            return Object.assign({}, a, { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), tx: mix(a.tx, b.tx, t), tz: mix(a.tz, b.tz, t), left: { d: mix(a.left.d, b.left.d, t), open: a.left.open }, right: { d: mix(a.right.d, b.right.d, t), open: a.right.open } });
        }
        /** From which station on a tributary fills a dry bed again. */
        fed(river, from) {
            let first = river.stations.length;
            this.land.surface.natural.forEach(function (other) {
                if (other === river) {
                    return;
                }
                const end = other.stations[other.stations.length - 1];
                for (let i = from + 4; i < first; i++) {
                    if (Math.hypot(river.stations[i].x - end.x, river.stations[i].z - end.z) < river.stations[i].half + 6) {
                        first = i;
                    }
                }
            });
            return first;
        }
        keep(old, piece, sink) {
            const same = old.filter(function (o) {
                return o.key === piece.key;
            })[0];
            if (same) {
                same.goal = piece.goal; return same;
            }
            piece.sink = sink; piece.limit = Infinity;
            return piece;
        }
        show() {
            this.pieces.forEach(function (p) {
                if (p.stream) {
                    p.limit = p.stream.front >= p.stream.length ? Infinity : Math.floor(p.stream.front / STEP);
                }
            });
            const state = this.pieces.map(function (p) {
                return p.key + p.limit + (p.sink < EMPTY);
            }).join();
            if (state === this.shown) {
                return;
            }
            this.shown = state;
            this.land.surface.show(this.changed || this.pieces.some(function (p) {
                return p.natural === null || p.stream;
            }) ? this.pieces.filter(function (p) {
                    return p.sink < EMPTY;
                }) : null);
        }

        /* ---------- Time ---------- */
        get moving() {
            return this.streams.some(function (s) {
                return s.front < s.length;
            }) || this.pieces.some(function (p) {
                return p.sink !== p.goal;
            });
        }
        /** Lets the water run on; returns the changed cells of the ground, or null where nothing moves. */
        flow(dt) {
            if (!this.moving) {
                return null;
            }
            const self = this, touched = new Set();
            this.streams.forEach(function (s) {
                if (s.front >= s.length) {
                    return;
                }
                const next = Math.min(s.length, s.front + (SPEED + s.front * 0.012) * dt);
                /* The bed opens in front of the water, a few metres at a time. */
                if (Math.floor(next / 9) !== Math.floor(s.front / 9) || !s.front || next === s.length) {
                    self.carve(s, Math.max(0, s.front - STEP), Math.min(s.length, next + 12)).forEach(function (key) {
                        touched.add(key);
                    });
                }
                s.front = next;
            });
            this.pieces.forEach(function (p) {
                p.sink = p.goal > p.sink ? Math.min(p.goal, p.sink + SINK * dt) : Math.max(p.goal, p.sink - SINK * dt);
            });
            this.show();
            return this.land.trenches.around(touched);
        }
        /** Call back with all beds dug to their end, as the water will find them. */
        whenDug(then) {
            const self = this;
            this.streams.forEach(function (s) {
                self.carve(s, 0, s.length);
            });
            then();
            this.land.trenches.clearBeds();
            this.streams.forEach(function (s) {
                self.carve(s, 0, s.front);
            });
        }
        /** Everything where it ends up, at once. */
        settle() {
            const self = this, touched = new Set();
            this.streams.forEach(function (s) {
                s.front = s.length; self.carve(s, 0, s.length).forEach(function (key) {
                    touched.add(key);
                });
            });
            this.pieces.forEach(function (p) {
                p.sink = p.goal;
            });
            this.show();
            return this.land.trenches.around(touched);
        }
        /** Is this in the bed of a new course (with a margin)? */
        inStream(x, z, margin) {
            return this.streams.some(function (s) {
                const wide = s.half * 1.2 + margin;
                return s.path.some(function (p, i) {
                    return i * STEP <= s.front && Math.abs(p.x - x) < wide + STEP && Math.abs(p.z - z) < wide + STEP && Math.hypot(p.x - x, p.z - z) < wide + 0.7;
                });
            });
        }
    }
    RiverCourses.STEP = STEP;

    /* ---------- Presentation ---------- */
    /**
     * options: { courses, build(stations, isNew): { group, update(seconds, camera, height) } }
     */
    function view(_THREE, options) {
        const courses = options.courses, shown = new Map();
        function drop(key) {
            const made = shown.get(key);
            shown.delete(key);
            made.course.group.parent.remove(made.course.group);
            made.course.dispose();
        }
        function place(made) {
            const p = made.piece;
            made.course.group.visible = p.sink < EMPTY;
            made.course.group.position.y = -p.sink;
            if (p.stream) {
                made.course.reveal(p.stream.front >= p.stream.length ? Infinity : p.stream.front / STEP);
            }
        }
        return {
            shown: shown,
            /** Take over new and changed pieces. */
            refresh: function () {
                const wanted = new Set(), fresh = courses.pieces.filter(function (p) {
                    return !shown.has(p.key);
                });
                if (fresh.length) {
                    courses.whenDug(function () {
                        fresh.forEach(function (p) {
                            const course = options.build(p.stations, !!p.stream);
                            options.group.add(course.group);
                            shown.set(p.key, { piece: p, course: course });
                        });
                    });
                }
                courses.pieces.forEach(function (p) {
                    wanted.add(p.key);
                    const made = shown.get(p.key);
                    made.piece = p;
                    place(made);
                });
                Array.from(shown.keys()).forEach(function (key) {
                    if (wanted.has(key)) {
                        return;
                    }
                    /* The rivers as they were are kept for later. */
                    if (/^river\d+$/.test(key)) {
                        shown.get(key).course.group.visible = false;
                    } else {
                        drop(key);
                    }
                });
            },
            /** Water on its way. */
            move: function () {
                shown.forEach(function (made) {
                    if (made.course.group.visible || made.piece.sink < EMPTY && courses.pieces.indexOf(made.piece) >= 0) {
                        place(made);
                    }
                });
            },
            update: function (seconds, camera, height) {
                shown.forEach(function (made) {
                    if (made.course.group.visible) {
                        made.course.update(seconds, camera, height);
                    }
                });
            }
        };
    }
    RiverCourses.view = view;

    InselAdventure.RiverCourses = RiverCourses;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = RiverCourses;
    }
})(typeof window !== "undefined" ? window : globalThis);
