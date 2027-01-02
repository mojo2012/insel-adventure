/**
 * Insel Adventure - surface of the rivers.
 *
 * The terrain knows where a river was carved; RiverSurface finds out how the
 * water really lies in it. Across the river it is level and reaches from bank
 * to bank, never above the lower bank. Downstream it only falls: it backs up
 * behind every sill and, where the bed is steep, drops from pool to pool.
 * Mesh (waterfall.js), swimming, drinking and bridges read the same numbers.
 * When the player leads a river away (river-courses.js), show() takes the
 * rivers as they run then. No Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const clamp = InselAdventure.MathUtils.clamp, mix = InselAdventure.MathUtils.lerp, inLake = InselAdventure.MathUtils.inLake;

    const STEP = 3, DEPTH = 0.85, FILM = 0.14, CELL = 24;   // metres
    const BESIDE = 9, COARSE = 0.5, FINE = 0.2;               // so far beside its bed a river looks for a bank, in such steps
    const ROW = 65536;   // cells between two rows in the number of a cell
    const BUMP = 0.1, WIDENS = 1;                           // water so little deeper than a film has no bank; metres its shore moves from station to station
    const COLUMNS = [0, 0.26, 0.52, 0.78, 1];               // points of the drawn surface from the middle to a shore, as shares of the way
    const SEAM = 0.05;                                      // metres two pieces of the surface overlap
    const STEEP = 0.07, FALL = 0.75;                        // slope from which pools form, height of one fall

    class RiverSurface {
    /** world: ground(x, z), lakes [{ x, z, r, level }]; rivers: [{ path [{ x, z, bed }], dry, halfAt(point) }]. A river let out through a
        trench also has deep: its water, and wideAt(point): past that it never spreads; ground: another one than that of the world. */
        constructor(rivers, world) {
            /** @type {Map<any, any>} */ this.grid;
            this.world = world;
            this.natural = rivers.filter(function (r) {
                return !r.dry && r.path.length > 1;
            }).map((r) => {
                return this.trace(r);
            });
            this.first = this.index(this.natural);
            this.show(null);
        }
        /** Other rivers than the natural ones: [{ stations, sink (metres fallen), limit (stations reached) }]; null: as they were. */
        show(rivers) {
            this.rivers = rivers || this.natural;
            this.grid = rivers ? this.index(rivers) : this.first;
        }

        /** Stations every few metres with level and reach to both banks. */
        trace(river) {
            const stations = RiverSurface.resample(river.path), ground = river.ground || this.world.ground, deep = river.deep || DEPTH, self = this;
            let i;
            function next(i, by) {
                return stations[clamp(i + by, 0, stations.length - 1)];
            }
            stations.forEach(function (p, i) {
                const a = next(i, -4), b = next(i, 4), l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
                p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l;
                p.half = river.halfAt(p); p.most = river.wideAt ? river.wideAt(p) : p.half + BESIDE;
                p.floor = ground(p.x, p.z);
                p.lake = self.lakeAt(p);
            });
            stations.forEach(function (p, i) {
                const a = next(i, -2), b = next(i, 2), turn = b.tx * a.tz - b.tz * a.tx;
                /* On the inside of a bend the cross lines must not cross each other. */
                p.bend = 0.8 * 4 * STEP / Math.max(Math.abs(turn), 1e-3); p.inner = turn > 0 ? -1 : 1;
                /* On a steep reach the water is a thin sheet. */
                p.steep = clamp((a.floor - b.floor) / (4 * STEP) * 3 - 0.2, 0, 1);
                /* The lower of the two banks decides how high the water can stand. */
                p.brim = Math.min(self.bankTop(p, -1, ground), self.bankTop(p, 1, ground)) - 0.1;
                p.level = Math.max(Math.min(p.bed + deep, p.brim, p.floor + mix(1.25, 0.3, p.steep)), p.floor + FILM);
                p.pool = p.lake && p.floor < p.lake.level ? p.lake.level : p.floor < 0 ? 0 : null;
                if (p.pool !== null) {
                    p.level = Math.max(p.pool, p.floor < p.pool - 0.4 ? p.pool : p.level);
                }
            });
            RiverSurface.settle(stations);
            stations.forEach(function (p) {
                p.left = self.reach(p, -1, ground); p.right = self.reach(p, 1, ground);
            });
            if (!river.wideAt) {
                RiverSurface.even(stations);
            }
            for (i = 0; i < stations.length; i++) {
                const up = stations[Math.max(0, i - 1)];
                stations[i].fall = clamp((up.level - stations[i].level) / STEP * 2.2 - 0.12, 0, 1);
            }
            return { stations: this.cutAtSea(stations), source: river };
        }
        /**
         * On nearly flat land a bump of a few centimetres is no bank: the water lies there as a film, and its shore
         * moves only little by little from station to station instead of jumping in and out like the teeth of a saw.
         * @param {any[]} stations
         */
        static even(stations) {
            const sides = /** @type {("left" | "right")[]} */ (["left", "right"]);
            /** @param {any} p @param {any} beside */
            function hold(p, beside) {
                sides.forEach(function (side) {
                    if (p[side].open) {
                        p[side].d = Math.min(p[side].d, beside[side].d + WIDENS);
                    }
                });
            }
            stations.forEach(function (p) {
                if (p.pool === null && p.level < p.floor + FILM + BUMP) {
                    p.left.open = p.right.open = true;
                }
            });
            for (let i = 1; i < stations.length; i++) {
                hold(stations[i], stations[i - 1]);
            }
            for (let i = stations.length - 2; i >= 0; i--) {
                hold(stations[i], stations[i + 1]);
            }
        }
        /** Nothing to draw or to find once the river is part of the sea. */
        cutAtSea(stations) {
            for (let i = stations.length - 1; i > 1; i--) {
                if (!(stations[i].level <= 0.03 && stations[i - 1].level <= 0.03)) {
                    return stations.slice(0, i + 2);
                }
            }
            return stations;
        }
        static resample(path) {
            const /** @type {any[]} */ out = [];
            let left = 0;
            for (let i = 0; i < path.length - 1; i++) {
                const a = path[i], b = path[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
                for (; left < l; left += STEP) {
                    const t = left / l;
                    out.push({ x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), bed: mix(a.bed, b.bed, t), prog: mix(a.prog || 0, b.prog || 0, t), wide: mix(a.wide || 1, b.wide || 1, t) });
                }
                left -= l;
            }
            return out;
        }
        lakeAt(p) {
            return this.world.lakes.filter(function (lake) {
                return inLake(lake, p.x, p.z);
            })[0] || null;
        }
        /** Ground beside a station. @param {any} p @param {number} off @param {(x: number, z: number) => number} [ground] */
        at(p, off, ground = this.world.ground) {
            return ground(p.x - p.tz * off, p.z + p.tx * off);
        }
        /** Highest ground on one side. @param {any} p @param {number} side @param {(x: number, z: number) => number} ground */
        bankTop(p, side, ground) {
            let top = p.most < BESIDE ? this.at(p, side * p.most, ground) : -1e9;
            for (let d = 1; d <= p.most; d++) {
                top = Math.max(top, this.at(p, side * d, ground));
            }
            return top;
        }
        /** Distance to the shore on one side: { d, open } - open where no bank holds the water. @param {any} p @param {number} side @param {(x: number, z: number) => number} ground */
        reach(p, side, ground) {
            const step = p.most < BESIDE ? FINE : COARSE;
            let most = p.most;
            const bound = side === p.inner && p.bend < most;
            if (bound) {
                most = Math.max(p.bend, 1);
            }
            for (let d = step; d <= most; d += step) {
                const h = this.at(p, side * d, ground);
                if (h > p.level) {
                    return { d: d, open: false };
                }
                /* No bank: the river runs over a rise and lies on the ground as a film. */
                if (p.pool === null && d > 1.5 && h < p.level - 1.6 && !this.bankBeyond(p, side, d, most, ground)) {
                    return { d: Math.min(d, p.half), open: true };
                }
            }
            return p.pool === null && !bound ? { d: p.half, open: true } : { d: most, open: false };
        }
        /** A hole in the bed is full of water as long as a bank comes after it. @param {any} p @param {number} side @param {number} from @param {number} to @param {(x: number, z: number) => number} ground */
        bankBeyond(p, side, from, to, ground) {
            for (let d = from; d <= to; d += 0.5) {
                if (this.at(p, side * d, ground) > p.level) {
                    return true;
                }
            }
            return false;
        }
        /** Make the levels fall downstream only, backed up behind sills, with falls where it is steep. */
        static settle(stations) {
            const n = stations.length;
            let i, k;
            for (i = n - 2; i >= 0; i--) {
                stations[i].level = Math.max(stations[i].level, stations[i + 1].level);
            }
            for (i = 0; i < n - 1; i = k) {
                /* A pool lasts until the water below it lies one fall deeper. */
                const top = stations[i].level;
                for (k = i + 1; k < n - 1 && top - stations[k].level < FALL && k - i < 12; k++) { /* look ahead */ }
                const slope = (top - stations[k].level) / ((k - i) * STEP);
                if (slope < STEEP) {
                    k = i + 1; continue;
                }
                for (let j = i + 1; j < k; j++) {
                    stations[j].level = Math.max(stations[j].level, Math.min(top, Math.max(stations[j].brim, stations[j].level)));
                }
                for (let j = k - 2; j > i; j--) {
                    stations[j].level = Math.max(stations[j].level, stations[j + 1].level);
                }
            }
        }

        index(rivers) {
            const grid = new Map();
            rivers.forEach(function (river) {
                river.stations.forEach(function (p, i) {
                    if (!i || i > river.limit) {
                        return;
                    }
                    const key = Math.floor(p.x / CELL) * ROW + Math.floor(p.z / CELL);
                    if (!grid.has(key)) {
                        grid.set(key, []);
                    }
                    grid.get(key).push({ a: river.stations[i - 1], b: p, river: river, i: i });
                });
            });
            return grid;
        }
        /** Where a point lies in the natural rivers: { river, i (station), level, out (metres outside the shore) } or null. */
        locate(x, z, margin) {
            return this.nearest(this.first, x, z, margin);
        }
        /** Does water flow within r metres of here? */
        flowsNear(x, z, r) {
            return !!this.nearest(this.grid, x, z, r);
        }
        /** Does a new course run over this land, where no river was before? @param {number} x @param {number} z */
        flooded(x, z) {
            const found = this.grid === this.first ? null : this.nearest(this.grid, x, z, 0.5);
            return !!found && !!found.river.stream && !this.locate(x, z, 0);
        }
        nearest(grid, x, z, margin) {
            const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
            let best = null, least = 1e9;
            for (let gx = cx - 1; gx <= cx + 1; gx++) {
                for (let gz = cz - 1; gz <= cz + 1; gz++) {
                    const cell = grid.get(gx * ROW + gz);
                    for (let i = 0; cell && i < cell.length; i++) {
                        const a = cell[i].a, b = cell[i].b, dx = b.x - a.x, dz = b.z - a.z;
                        const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
                        const ox = x - a.x - dx * t, oz = z - a.z - dz * t, d = Math.hypot(ox, oz);
                        if (d >= least) {
                            continue;
                        }
                        const side = -ox * a.tz + oz * a.tx > 0 ? "right" : "left", out = d - mix(a[side].d, b[side].d, t);
                        if (out > margin) {
                            continue;
                        }
                        least = d;
                        best = { river: cell[i].river, i: cell[i].i - 1 + t, level: mix(a.level, b.level, t), out: out };
                    }
                }
            }
            return best;
        }
        /**
         * Where a point lies between the cross lines of two stations, as the surface is drawn: { t, off } with off in
         * metres to the right; null before and behind them. So there is no water where none is seen, as outside of a bend.
         * @param {any} a @param {any} b @param {number} x @param {number} z
         */
        static between(a, b, x, z) {
            const past = (x - a.x) * a.tx + (z - a.z) * a.tz, left = (b.x - x) * b.tx + (b.z - z) * b.tz;
            if (past < -SEAM || left < -SEAM || past + left <= 0) {
                return null;
            }
            const t = clamp(past / (past + left), 0, 1);
            return { t: t, off: (z - mix(a.z, b.z, t)) * mix(a.tx, b.tx, t) - (x - mix(a.x, b.x, t)) * mix(a.tz, b.tz, t) };
        }
        /**
         * Height of the surface on the cross line of a station, as it is drawn: level where a bank holds the water, else down
         * to a film on the ground, straight from one column of points to the next. So the surface also climbs from a film to the
         * full water of the next station as the drawn one does, and neither the camera nor a fish gets on the wrong side of it.
         * @param {any} p @param {"left" | "right"} side @param {number} share of the way to the shore @param {number} x @param {number} z where a sheet of water lies
         */
        heightAt(p, side, share, x, z) {
            if (!p[side].open || p.hollow) {
                return p.level;
            }
            if (p.sheet !== undefined) {
                return Math.min(p.level, this.world.ground(x, z) + p.sheet);
            }
            const c = Math.min(share, 1), k = COLUMNS.findIndex(function (column) {
                    return column >= c;
                }), to = Number(COLUMNS[k]), from = Number(COLUMNS[Math.max(k - 1, 0)]), way = (side === "right" ? 1 : -1) * p[side].d;
            const film = (/** @type {number} */ column) => column ? Math.min(p.level, this.at(p, way * column) + FILM) : p.level;
            return to > from ? mix(film(from), film(to), (c - from) / (to - from)) : film(to);
        }
        /** Height of the river surface over a point, or null beside the rivers. @param {number} x @param {number} z */
        levelAt(x, z) {
            const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
            let best = null, least = 1e9;
            for (let gx = cx - 1; gx <= cx + 1; gx++) {
                for (let gz = cz - 1; gz <= cz + 1; gz++) {
                    const cell = this.grid.get(gx * ROW + gz);
                    for (let i = 0; cell && i < cell.length; i++) {
                        const a = cell[i].a, b = cell[i].b, at = RiverSurface.between(a, b, x, z), d = at ? Math.abs(at.off) : Infinity;
                        if (!at || d >= least) {
                            continue;
                        }
                        const side = at.off > 0 ? "right" : "left";
                        const reach = mix(a[side].d, b[side].d, at.t);
                        if (d > reach + 0.3) {
                            continue;
                        }
                        least = d; best = mix(this.heightAt(a, side, d / reach, x, z), this.heightAt(b, side, d / reach, x, z), at.t) - (cell[i].river.sink || 0);
                    }
                }
            }
            return best;
        }
    }
    RiverSurface.STEP = STEP;
    RiverSurface.COLUMNS = COLUMNS;

    InselAdventure.RiverSurface = RiverSurface;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = RiverSurface;
    }
})(typeof window !== "undefined" ? window : globalThis);
