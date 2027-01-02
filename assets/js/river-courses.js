/**
 * Insel Adventure - rivers that leave their bed.
 *
 * Where a trench (trenches.js) cuts into a river or lake and leads to lower
 * land, the water runs out: it follows the lowest way down, fills hollows on
 * the way, leaves the ground and all that grows there as it is and ends in another river, a lake, the sea, or
 * seeps away in a hollow. Meanwhile the old river falls. A dam of earth thrown
 * into the river holds the water back: it runs over the top, or, with a way
 * out above the dam, all of it takes the new course and the old bed falls dry.
 *
 * Everything follows from the dug and the heaped earth alone, so nothing else
 * is saved and all players see the same. RiverCourses is pure logic;
 * view() draws the changed rivers with waterfall.js.
 *
 * The water only comes through where somebody dug, and only as wide: the
 * narrowest place of the trench decides how much runs (opening()), and that how
 * deep, how far and over what rim. A single stroke of the shovel lets out a
 * rill that soon seeps away; a whole arm of the river needs a real channel.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.LightestFirst) {
        require("./water-ways.js");
    }
    if (typeof require === "function" && !InselAdventure.GameData.trenches) {
        require("./data/trenches.js");
    }
    const RULE = InselAdventure.GameData.trenches.stream;
    const STEP = 3;                               // metres between stations, as in river-surface.js
    const BLOCK = 4;                              // small points of the trenches per step of the search
    const HEAD = 0.1, HOLLOW = 1.5, FAR = 40000;  // least fall, deepest hollow filled on the way, steps searched
    const SINK = 0.12, EMPTY = 1.6;               // m/s a river falls, metres until it is gone
    const MOST = 6, SHORTEST = 4;                 // new courses at once; metres, a shorter one only fills the trench
    const ACROSS = [{ x: 1, z: 0 }, { x: 1, z: 1 }, { x: 0, z: 1 }, { x: -1, z: 1 }];   // four lines through a point
    const ROUND = 2, STEPS = 10;                  // steps at both ends of a trench that are rounded off; a river sinks in tenths
    const FADES = 3;                              // stations over which a course that seeps away fades
    const COVERED = 0.35;                         // metres of water in the river: there it needs no bed from us, also once it has sunk
    const INTO = { least: 0.35, step: 0.05, most: 0.9, points: 4 };   // shares of the way to the middle of the river; points of the line there
    const THIN = 0.04, SPREADS = 5, EVEN = 0.03;  // metres of water where it leaves the trench, stations until it is all there; so far below its edge
    const OWNED = 0.06;                           // just enough bed for a trench to leave its water to the river

    function clamp(v, a, b) {
        return Math.min(b, Math.max(a, v));
    }
    function mix(a, b, t) {
        return a + (b - a) * t;
    }
    /** What an amount of water makes of a rule [with none, more for every square metre, most]. @param {number[]} rule @param {number} amount */
    function grows([none = 0, more = 0, most = 0], amount) {
        return Math.min(most, none + more * amount);
    }
    function smooth(a, b, x) {
        x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x);
    }

    class RiverCourses {
    /** land: { surface (RiverSurface), trenches, lakes, blocked(x, z): nothing flows through here } */
        constructor(land) {
            /** @type {any[]} */ this.streams;
            /** @type {any[]} */ this.dams;
            /** @type {Map<any, any>} */ this.dry;
            /** @type {Map<any, any>} */ this.levels;
            /** @type {Map<any, any>} */ this.lowered;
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
            this.lowered = new Map(); // river -> its stations as they lie now, where they changed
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
                    return InselAdventure.MathUtils.inLake(l, x, z);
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
            const self = this, before = this.streams, beds = this.land.trenches.beds(), touched = this.land.trenches.clearBeds();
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
            /* A bed that is still the same is not drawn again. */
            const now = this.land.trenches.beds();
            touched.forEach(function (/** @type {number} */ key) {
                const was = beds.get(key), is = now.get(key);
                if (was && is && was.every(function (/** @type {number} */ depth, /** @type {number} */ i) {
                    return depth === is[i];
                })) {
                    touched.delete(key);
                }
            });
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
            const half = t.land.size / 2;
            /** With the dams, but without the trenches: water that runs into those does not make the river wider. @param {number} x @param {number} z */
            function ground(x, z) {
                const gx = clamp((x + half) / t.fine, 0, t.row - 1), gz = clamp((z + half) / t.fine, 0, t.row - 1);
                return t.plain(gx, gz) + t.heapAt(Math.round(gx), Math.round(gz));
            }
            this.dams.forEach(function (dam) {
                if (!self.levels.has(dam.river)) {
                    self.levels.set(dam.river, self.land.surface.trace(Object.assign({}, dam.river.source, { ground: ground })).stations);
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
            const /** @type {any} */ free = this.search(intake);
            if (!free) {
                return;
            }
            const dam = this.dams.filter(function (d) {
                return d.river === river && d.at >= i0 && (free.end.river !== river || free.end.i > d.at);
            })[0] || null;
            const open = this.opening(free, intake.level), amount = open.wide * open.deep, flow = dam ? Math.max(amount, RULE.whole) : amount;
            const way = dam ? free : this.reached(free, flow);
            if (!way) {
                return;
            }
            const part = river ? amount / (2 * river.stations[Math.round(i0)].half) : 0, share = dam ? 1 : part < RULE.sinks.from ? 0 : Math.ceil(Math.min(part, RULE.sinks.most) * STEPS) / STEPS;
            const half = open.wide / 2, /** @type {any} */ stream = { from: intake, end: way.end, dam: dam, share: share, into: share ? COVERED : OWNED, half: half, wide: half * RULE.edge, deep: grows(RULE.deep, flow), sheet: grows(RULE.sheet, flow), sill: way.sill, front: 0 };
            if (dam) {
                dam.held = true;
            }
            this.centre(way.nodes, stream.wide);
            stream.path = this.course(way, stream);
            stream.length = (stream.path.length - 1) * STEP;
            stream.path.forEach(function (p) {
                self.taken.set(self.step(p.x) + "," + self.step(p.z), stream);
            });
            this.carve(stream, 0, stream.length);
            this.streams.push(stream);
            stream.stations = this.land.surface.trace({ path: stream.path, deep: stream.deep, halfAt: function (/** @type {any} */ p) {
                return half * p.wide;
            }, wideAt: function (/** @type {any} */ p) {
                /* In a trench its own banks hold the water, also where it is wider than at its narrowest. */
                return stream.wide * p.wide + (self.height(self.step(p.x), self.step(p.z)).dug ? RULE.inside : RULE.beside);
            } }).stations;
            this.meet(stream);
            this.ease(stream, way.nodes);
            this.lie(stream);
            this.land.trenches.clearBeds();
        }
        /**
         * The trench at its narrowest, from the river to where the land lies lower: metres across and below the water.
         * @param {any} way @param {number} level
         */
        opening(way, level) {
            const t = this.land.trenches, self = this;
            let last = 0;
            while (last < way.nodes.length && way.nodes[last].dug) {
                last++;
            }
            const run = way.nodes.slice(0, last), inner = run.length > 2 * ROUND ? run.slice(ROUND, -ROUND) : run, size = t.land.size / 2;
            const widths = inner.map(function (/** @type {any} */ node) {
                return self.across(Math.round((node.x + size) / t.fine), Math.round((node.z + size) / t.fine));
            });
            /* A single hole is as wide as its middle. */
            const wide = (run.length > 2 * ROUND ? Math.min : Math.max).apply(null, widths.concat(widths.length ? [] : [0]));
            const sill = run.reduce(function (/** @type {number} */ high, /** @type {any} */ node) {
                return Math.max(high, node.h);
            }, -Infinity);
            return { wide: clamp(wide, RULE.width[0], RULE.width[1]), deep: run.length ? Math.max(0, level - sill) : 0 };
        }
        /** How wide somebody dug around a small point, across the trench. @param {number} gx @param {number} gz */
        across(gx, gz) {
            const t = this.land.trenches, far = Math.ceil(RULE.width[1] / t.fine);
            let deepest = 0, x0 = gx, z0 = gz;
            for (let dz = -BLOCK / 2; dz <= BLOCK / 2; dz++) {
                for (let dx = -BLOCK / 2; dx <= BLOCK / 2; dx++) {
                    const depth = t.dugAt(gx + dx, gz + dz);
                    if (depth > deepest) {
                        deepest = depth; x0 = gx + dx; z0 = gz + dz;
                    }
                }
            }
            return Math.min.apply(null, ACROSS.map(function (line) {
                let points = 1;
                for (let side = -1; side <= 1; side += 2) {
                    for (let n = 1; n < far && t.dugAt(x0 + side * n * line.x, z0 + side * n * line.z) >= deepest * RULE.opens; n++) {
                        points++;
                    }
                }
                return points * t.fine * Math.hypot(line.x, line.z);
            }));
        }
        /** Steps in a trench move to its middle, however the search came through. @param {any[]} nodes @param {number} wide */
        centre(nodes, wide) {
            const t = this.land.trenches;
            nodes.forEach(function (node) {
                let sum = 0, x = 0, z = 0;
                if (node.dug) {
                    t.inReach(node.x, node.z, wide, function (/** @type {number} */ gx, /** @type {number} */ gz) {
                        const weight = Math.pow(t.dugAt(gx, gz), 2);
                        sum += weight; x += t.x(gx) * weight; z += t.x(gz) * weight;
                    });
                }
                if (sum) {
                    node.x = x / sum; node.z = z / sum;
                }
            });
        }
        /** In the trench the water falls gently from the river to the first ground it digs itself, not all at the mouth. @param {any} stream @param {any[]} nodes */
        ease(stream, nodes) {
            const surface = this.land.surface, list = stream.stations;
            const wild = nodes.findIndex(function (node) {
                return !node.dug;
            });
            const last = Math.min(list.length - 1, Math.round((wild < 0 ? nodes.length : wild) * BLOCK * this.land.trenches.fine / STEP));
            const from = list[0].level, to = list[last].level;
            for (let i = 1; i < last; i++) {
                const p = list[i];
                p.level = Math.min(list[i - 1].level, Math.max(p.level, Math.min(p.brim, mix(from, to, i / last))));
                p.left = surface.reach(p, -1, surface.world.ground); p.right = surface.reach(p, 1, surface.world.ground);
            }
        }
        /** The lower of the two edges of the trench at a station. @param {any} p */
        rim(p) {
            const t = this.land.trenches, self = this;
            return Math.min.apply(null, [-1, 1].map(function (side) {
                let d = 0, x = p.x, z = p.z;
                while (d < p.most && (!d || t.depthAt(x, z) > OWNED)) {
                    d += t.fine; x = p.x - p.tz * side * d; z = p.z + p.tx * side * d;
                }
                /* Towards the river there is no edge, its water stands there. */
                return self.land.surface.locate(x, z, 0) ? Infinity : self.plainAt(x, z);
            }));
        }
        /** Past the trench the water lies on the ground as it is: a sheet, or a pool where the land rises again. @param {any} stream */
        lie(stream) {
            const surface = this.land.surface, ground = surface.world.ground, list = stream.stations, self = this;
            const t = this.land.trenches, start = list.findIndex(function (/** @type {any} */ p) {
                return t.depthAt(p.x, p.z) > OWNED;
            });
            let wild = 0;
            list.forEach(function (/** @type {any} */ p) {
                wild = t.depthAt(p.x, p.z) > OWNED ? 0 : wild + 1;
                if (wild && p.pool === null) {
                    /* It leaves the trench at the height of its edge and gets deeper with every step. */
                    p.sheet = mix(THIN, mix(stream.sheet, THIN, p.steep), Math.min(1, wild / SPREADS));
                    p.level = Math.min(stream.from.level, p.floor + p.sheet);
                }
            });
            for (let i = list.length - 2; i >= 0; i--) {
                const p = list[i], sheet = p.level, backed = Math.max(p.level, list[i + 1].level);
                p.level = p.sheet === undefined ? Math.min(backed, self.rim(p) - EVEN) : backed;
                if (p.sheet === undefined || backed < sheet + THIN) {
                    p.left = surface.reach(p, -1, ground); p.right = surface.reach(p, 1, ground); continue;
                }
                /* Where the land rises again there is a pool, if both banks hold it; else the water only runs through. */
                p.most = p.half + RULE.pools;
                p.left = surface.reach(p, -1, ground); p.right = surface.reach(p, 1, ground);
                if (i < start || surface.at(p, -p.left.d) < p.level || surface.at(p, p.right.d) < p.level) {
                    p.level = sheet; p.left = { d: p.half, open: true }; p.right = { d: p.half, open: true };
                }
            }
        }
        /** The level a course gives to the trench around it, or null. @param {number} x @param {number} z */
        drawnTo(x, z) {
            let level = null, least = Infinity;
            this.streams.forEach(function (s) {
                const far = s.wide + RULE.draws;
                s.stations.forEach(function (/** @type {any} */ p, /** @type {number} */ i) {
                    const d = Math.hypot(p.x - x, p.z - z);
                    if (d < least && d < far && i * STEP <= s.front) {
                        least = d; level = p.level;
                    }
                });
            });
            return level;
        }
        /** As far as so much water gets on its way: over land nobody dug the ground swallows it, and a high rim stops it. @param {any} way @param {number} flow */
        reached(way, flow) {
            const most = grows(RULE.reach, flow), climbs = grows(RULE.climbs, flow), size = BLOCK * this.land.trenches.fine, nodes = way.nodes;
            let wild = 0, low = 0, n = 1;
            for (; n < nodes.length; n++) {
                wild += nodes[n].dug ? 0 : Math.hypot(nodes[n].x - nodes[n - 1].x, nodes[n].z - nodes[n - 1].z);
                /* A trench fills to its rim, whatever its depth. */
                if (nodes[n].dug || nodes[n - 1].dug || nodes[n].h < nodes[low].h) {
                    low = n;
                }
                if (wild > most || !nodes[n].dug && nodes[n].h - nodes[low].h > climbs) {
                    break;
                }
            }
            if (n === nodes.length) {
                return way;
            }
            const kept = nodes.slice(0, wild > most ? n : low + 1);
            if (kept.length * size < SHORTEST) {
                return null;
            }
            return { nodes: kept, end: { sink: true, level: kept[kept.length - 1].h }, sill: Math.max.apply(null, kept.map(function (/** @type {any} */ node) {
                return node.h;
            })) };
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
            const self = this, t = this.land.trenches, most = Math.floor((t.row - 1) / BLOCK), limit = intake.level - HEAD, open = new InselAdventure.LightestFirst(), seen = new Set();
            let low = null, end = null;
            const size = BLOCK * t.fine;
            function visit(i, j, from) {
                const key = j * 100000 + i;
                if (i < 1 || j < 1 || i >= most || j >= most || seen.has(key)) {
                    return;
                }
                seen.add(key);
                const g = self.height(i, j), long = from ? size * Math.hypot(i - from.i, j - from.j) : 0, /** @type {any} */ node = { i: i, j: j, h: g.h, dug: g.dug, from: from, long: from ? from.long + long : 0, wild: from ? from.wild + !g.dug : 0, into: null };
                /* Always on at the lowest point: straight down, and out of a hollow over its lowest rim. */
                node.f = g.h + 0.0005 * node.long;
                /* A trench fills to its rim, however deep it is. */
                node.low = from && !from.dug && !g.dug ? Math.min(from.low, g.h) : g.h;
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
                } else if (!g.dug && g.h < 0.05) {
                    /* The bottom of a trench is down there before the shore is reached. */
                    node.into = { sea: true, level: 0 };
                }
                if (!node.into && self.taken.has(i + "," + j)) {
                    node.into = { stream: self.taken.get(i + "," + j), level: g.h };
                }
                if (!g.dug && !node.into && self.land.blocked && self.land.blocked(x, z)) {
                    return;
                }
                open.push(node.f, node);
            }
            intake.points.forEach(function (p) {
                visit(Math.round(p.gx / BLOCK), Math.round(p.gz / BLOCK), null);
            });
            for (let n = 0; open.size && n < FAR; n++) {
                const node = open.pop();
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
            const nodes = way.nodes, intake = stream.from, flat = stream.end.sink ? RULE.seeps : null;
            let line = nodes.map(function (n) {
                return { x: n.x, z: n.z, bed: 0 };
            });
            const end = way.end, self = this;
            if (intake.river) {
                /* It begins where the river is deep enough, not on the shallows along its shore. */
                const s = intake.river.stations[Math.round(intake.i)], first = line[0], half = this.land.trenches.land.size / 2, fine = this.land.trenches.fine;
                let out = INTO.least, x = first.x, z = first.z;
                do {
                    x = mix(first.x, s.x, out); z = mix(first.z, s.z, out); out += INTO.step;
                } while (out < INTO.most && !this.covered(Math.round((x + half) / fine), Math.round((z + half) / fine), stream.into));
                for (let n = INTO.points; n > 0; n--) {
                    line.unshift({ x: mix(x, first.x, (n - 1) / INTO.points), z: mix(z, first.z, (n - 1) / INTO.points), bed: 0 });
                }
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
            let bed = intake.level;
            path.forEach(function (p, i) {
                const g = self.height(self.step(p.x), self.step(p.z)), a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
                /* Across a slope the water gets narrow: it runs down instead of lying there. */
                const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, ox = -(b.z - a.z) / l, oz = (b.x - a.x) / l, wide = stream.wide, here = self.plainAt(p.x, p.z);
                let low = here;
                for (let k = 0.5; k <= 1; k += 0.25) {
                    low = Math.min(low, self.plainAt(p.x + ox * wide * k, p.z + oz * wide * k), self.plainAt(p.x - ox * wide * k, p.z - oz * wide * k));
                }
                p.wide = clamp(1.3 / Math.max(0.01, here - low), 0.4, 1);
                /* Where it seeps away it gets narrower and narrower. */
                if (flat) {
                    p.wide *= mix(1, flat.narrow, smooth(1 - flat.last, 1, i / Math.max(1, path.length - 1)));
                }
                bed = Math.min(bed, g.h);
                p.bed = bed; p.prog = i / Math.max(1, path.length - 1);
            });
            return path;
        }
        plainAt(x, z) {
            const t = this.land.trenches; return t.plain(Math.round((x + t.land.size / 2) / t.fine), Math.round((z + t.land.size / 2) / t.fine));
        }
        /** Give the course the trench it runs through, between two distances from the start; returns the changed cells. */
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
        /** The dug ground between two points of its path that belongs to the course, so there is one water and not two; land nobody dug stays as it is: [gx, gz, depth, ...]. @param {any} stream @param {number} i */
        cut(stream, i) {
            const self = this, t = this.land.trenches, path = stream.path, far = stream.wide + RULE.beside, out = /** @type {number[]} */ ([]);
            const a = path[i], b = path[i + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
            t.inReach((a.x + b.x) / 2, (a.z + b.z) / 2, far + STEP / 2, function (/** @type {number} */ gx, /** @type {number} */ gz) {
                const x = t.x(gx) - a.x, z = t.x(gz) - a.z, k = clamp((x * dx + z * dz) / l2, 0, 1);
                if (t.dugAt(gx, gz) > OWNED && Math.hypot(x - dx * k, z - dz * k) < far && !self.covered(gx, gz, stream.into)) {
                    out.push(gx, gz, OWNED);
                }
            });
            return out;
        }
        /** Does a river or lake stand over this small point anyway, so deep? @param {number} gx @param {number} gz @param {number} deep */
        covered(gx, gz, deep) {
            const w = this.where(gx, gz);
            return !!w && w.out <= 0 && this.land.trenches.plain(gx, gz) < w.level - deep;
        }
        /** Level of the river or lake that new water runs out of or into at a point, or null. @param {number} x @param {number} z */
        levelBeside(x, z) {
            const t = this.land.trenches, half = t.land.size / 2, w = this.where(Math.round((x + half) / t.fine), Math.round((z + half) / t.fine));
            if (!w || !w.river || w.out > 1) {
                return w && w.lake ? w.level : null;
            }
            const i = Math.round(w.i), dry = this.dry.get(w.river), now = this.lowered.get(w.river);
            return dry && dry[i] ? null : now && now[i] ? now[i].level : w.level;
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
            /* The last of it is gone in the ground. */
            if (end.sink) {
                for (i = 1; i <= Math.min(FADES, Math.ceil(list.length / FADES)); i++) {
                    list[list.length - i].ends = (i - 1) / FADES;
                }
            }
        }
        /** How high the river has to stand at the way out. */
        pool(stream) {
            return Math.min(stream.from.level, Math.max(stream.sill + 0.25, stream.from.river ? stream.from.river.stations[Math.round(stream.from.i)].level : 0));
        }

        /* ---------- What lies where ---------- */
        /** Cuts the changed rivers into pieces that carry water and pieces that fall dry. */
        arrange() {
            const self = this, surface = this.land.surface, old = this.pieces, pieces = /** @type {any[]} */ ([]), dry = new Map(), lowered = new Map(), was = this.dry;
            surface.natural.forEach(function (river, r) {
                let n = river.stations.length;
                const streams = self.streams.filter(function (s) {
                        return s.from.river === river && s.share > 0;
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
                                p.level = Math.max(p.floor + 0.12, p.level - RULE.sinks.metres * s.share * ease);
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
                if (stations !== river.stations) {
                    lowered.set(river, stations);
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
            this.lowered = lowered;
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
                const next = Math.min(s.length, s.front + (RULE.runs + s.front * RULE.faster) * dt);
                /* The bed opens in front of the water, a few metres at a time. */
                if (Math.floor(next / RULE.piece) !== Math.floor(s.front / RULE.piece) || !s.front || next === s.length) {
                    self.carve(s, Math.max(0, s.front - STEP), Math.min(s.length, next + RULE.piece + STEP)).forEach(function (key) {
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
                const wide = s.half + margin;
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
