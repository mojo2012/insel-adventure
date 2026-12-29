/**
 * Insel Adventure - trenches dug with the shovel, and the water in them.
 *
 * The height grid of the island is far too coarse for a ditch. Where somebody
 * digs, its cells are divided into N x N small ones that remember how deep the
 * ground was dug and how high water stands. What the shovel throws out lies
 * beside the trench as a wall, and goes back in when it is filled. Water enters where a trench cuts
 * into a river or lake, runs along as far as the bottom lies below it, and
 * never rises above the lowest bank beside it. Earth can be heaped up too, for
 * a dam, and a river that finds a new course (river-courses.js) washes out its
 * bed in the same small cells. Trenches is pure logic and runs
 * without Three.js; view() draws the dug ground and the water.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const N = 16, SIZE = N * N;
    const MAX_DEPTH = 1.8, BITE = 0.75, BLADE = 1.3;   // metres: deepest trench, one stroke, its radius
    const HIGHEST = 2.5, HEAP = 1.9;                  // metres: highest dam, radius of one stroke for it
    /* The wall beside a trench: metres from the middle of a stroke, its radius, what one stroke lays on it and takes back, its height. */
    const ASIDE = 2.2, WALL = 1.05, LAID = 0.24, TAKEN = 0.4, WALL_MOST = 0.42, SCOOP = 3.6;
    const MOST = 300;                                 // cells of the height grid that may be dug up
    const DRY = -1e4, FILM = 0.02, FREEBOARD = 0.06, RISE = 0.5, RIM = 4;

    function smooth(a, b, x) {
        x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x);
    }

    class Trenches {
    /** land: { heights, segments, size, water(x, z): natural level where water stands, else null } */
        constructor(land) {
            /** @type {Set<any>} */ this.open;
            /** @type {number} */ this.mine;
            /** @type {Map<any, any>} */ this.cells;
            /** @type {any[]} */ this.dug;
            this.land = land;
            this.step = land.size / land.segments;
            this.fine = this.step / N;
            this.row = land.segments * N + 1;
            this.rivers = new Map();    // rivers and lakes at small points
            this.reset();
        }
        reset() {
            this.cells = new Map();
            this.mine = 0;              // cells that somebody dug in or heaped earth on
            this.open = new Set();      // grid cells that are no longer plain ground
            this.dug = [];              // small points deeper than nothing
            this.moving = false;        // water still rises or falls
        }
        get size() {
            return this.open.size;
        }
        get full() {
            return this.mine >= MOST;
        }

        /* ---------- Small points ---------- */
        cellOf(gx, gz) {
            return (gz >> 4) * this.land.segments + (gx >> 4);
        }
        slot(gx, gz) {
            return (gz & 15) * N + (gx & 15);
        }
        depth(gx, gz) {
            const cell = this.cells.get(this.cellOf(gx, gz));
            if (!cell) {
                return 0;
            }
            const slot = this.slot(gx, gz);
            const bed = cell.bed ? cell.bed[slot] : 0, wall = cell.wall ? cell.wall[slot] : 0;
            /* Running water carries off the loose earth where it digs its bed. */
            return (Math.max(cell.depth[slot], bed) - (cell.heap ? cell.heap[slot] : 0) - (wall && bed ? wall * (1 - smooth(0, 30, bed)) : wall)) / 100;
        }
        /** Only what the shovel took away, and what it heaped up. */
        dugAt(gx, gz) {
            const cell = this.cells.get(this.cellOf(gx, gz)); return cell ? cell.depth[this.slot(gx, gz)] / 100 : 0;
        }
        heapAt(gx, gz) {
            const cell = this.cells.get(this.cellOf(gx, gz)); return cell && cell.heap ? cell.heap[this.slot(gx, gz)] / 100 : 0;
        }
        /** Height of the loose earth that was thrown out of a trench. @param {number} gx @param {number} gz */
        wallAt(gx, gz) {
            const cell = this.cells.get(this.cellOf(gx, gz)); return cell && cell.wall ? cell.wall[this.slot(gx, gz)] / 100 : 0;
        }
        x(gx) {
            return gx * this.fine - this.land.size / 2;
        }
        /** Ground before anybody dug, on the triangles of the coarse grid. */
        plain(gx, gz) {
            const s = this.land.segments, ix = Math.min(gx >> 4, s - 1), iz = Math.min(gz >> 4, s - 1), fx = gx / N - ix, fz = gz / N - iz;
            const h = this.land.heights, a = iz * (s + 1) + ix, b = h[a + 1], c = h[a + s + 1];
            return fx + fz <= 1 ? h[a] + (b - h[a]) * fx + (c - h[a]) * fz : h[a + s + 2] + (c - h[a + s + 2]) * (1 - fx) + (b - h[a + s + 2]) * (1 - fz);
        }
        floor(gx, gz, own) {
            return this.plain(gx, gz) - (own ? this.dugAt(gx, gz) : this.depth(gx, gz));
        }
        /** Level of the river or lake that covers a small point, or null. */
        natural(gx, gz) {
            const key = gz * this.row + gx;
            let level = this.rivers.get(key);
            if (level === undefined) {
                level = this.land.water(this.x(gx), this.x(gz)); this.rivers.set(key, level);
            }
            return level;
        }
        /** Height of the water on a small point, or DRY. */
        level(gx, gz) {
            const cell = this.cells.get(this.cellOf(gx, gz));
            return cell ? cell.level[this.slot(gx, gz)] : DRY;
        }

        /* ---------- Anywhere ---------- */
        /** How much lower the ground is than it was, metres. */
        depthAt(x, z) {
            let fx = (x + this.land.size / 2) / this.fine, fz = (z + this.land.size / 2) / this.fine;
            const gx = Math.floor(fx), gz = Math.floor(fz);
            if (!this.open.has(this.cellOf(gx, gz))) {
                return 0;
            }
            fx -= gx; fz -= gz;
            const b = this.depth(gx + 1, gz), c = this.depth(gx, gz + 1);
            let a;
            if (fx + fz <= 1) {
                a = this.depth(gx, gz); return a + (b - a) * fx + (c - a) * fz;
            }
            a = this.depth(gx + 1, gz + 1);
            return a + (c - a) * (1 - fx) + (b - a) * (1 - fz);
        }
        /** Water level in a trench here, or null. */
        levelAt(x, z) {
            const gx = Math.floor((x + this.land.size / 2) / this.fine), gz = Math.floor((z + this.land.size / 2) / this.fine);
            let best = DRY;
            if (!this.open.has(this.cellOf(gx, gz))) {
                return null;
            }
            for (let k = 0; k < 4; k++) {
                best = Math.max(best, this.level(gx + (k & 1), gz + (k >> 1)));
            }
            return best > DRY ? best : null;
        }
        /** Is there a trench within r metres? */
        near(x, z, r) {
            if (!this.open.size) {
                return false;
            }
            const self = this;
            return this.inReach(x, z, r, function (gx, gz) {
                return self.depth(gx, gz) > 0.04;
            });
        }
        /** Does loose earth from a trench lie within r metres? @param {number} x @param {number} z @param {number} r */
        walled(x, z, r) {
            const self = this;
            return this.open.size > 0 && this.inReach(x, z, r, function (/** @type {number} */ gx, /** @type {number} */ gz) {
                return self.wallAt(gx, gz) > 0.15;
            });
        }
        /** Is there water in a trench within r metres? */
        wetNear(x, z, r) {
            if (!this.open.size) {
                return false;
            }
            const self = this;
            return this.inReach(x, z, r, function (gx, gz) {
                return self.level(gx, gz) - self.floor(gx, gz) > 0.1;
            });
        }
        inReach(x, z, r, visit) {
            const cx = (x + this.land.size / 2) / this.fine, cz = (z + this.land.size / 2) / this.fine, k = r / this.fine;
            for (let gz = Math.max(0, Math.ceil(cz - k)); gz <= Math.min(this.row - 2, cz + k); gz++) {
                for (let gx = Math.max(0, Math.ceil(cx - k)); gx <= Math.min(this.row - 2, cx + k); gx++) {
                    const d = Math.hypot(gx - cx, gz - cz) / k;
                    if (d <= 1 && visit(gx, gz, d)) {
                        return true;
                    }
                }
            }
            return false;
        }

        /* ---------- Shovel ---------- */
        /**
         * One stroke; returns the changed grid cells, empty when nothing gives any more.
         * aside: { x, z } of length 1, to that side the earth is thrown; without it is scattered.
         * On a heap or wall only that is shovelled away.
         * @param {number} x @param {number} z @param {{ x: number, z: number } | null} [aside]
         */
        dig(x, z, aside) {
            const heap = this.heapAt(Math.round((x + this.land.size / 2) / this.fine), Math.round((z + this.land.size / 2) / this.fine));
            if (heap > 0.05) {
                return this.shape(x, z, HEAP, function (high, d) {
                    const left = high - BITE * 1.2 * (1 - smooth(0.6, 1, d)); return left < 0.05 ? 0 : left;
                }, "heap");
            }
            const onWall = this.depthAt(x, z) < -0.05, loose = this.mould(x, z, BLADE, function (high, d) {
                const left = high - BITE * (1 - smooth(0.5, 1, d)); return left < 0.03 ? 0 : left;
            }, "wall");
            if (onWall) {
                return this.finish(loose);
            }
            const dug = this.mould(x, z, BLADE, function (depth, d, plain) {
                const share = 1 - smooth(0.35, 1, d);
                /* Never below the sea: there every hole would be part of it. */
                return Math.max(depth, Math.min(depth + BITE * share, MAX_DEPTH * share, plain - 0.05));
            }, "depth");
            return this.finish(loose, dug, dug.size && aside ? this.throwAside(x + aside.x * ASIDE, z + aside.z * ASIDE) : null);
        }
        /** Loose earth lands here; what falls into a trench or into water is gone. @param {number} x @param {number} z */
        throwAside(x, z) {
            const self = this;
            return this.mould(x, z, WALL, function (high, d, _plain, gx, gz) {
                const share = 1 - smooth(0.15, 1, d);
                return self.dugAt(gx, gz) > 0.02 || self.natural(gx, gz) !== null ? high : Math.max(high, Math.min(high + LAID * share, WALL_MOST * share));
            }, "wall");
        }
        /** A shovel of loose earth from the wall next to this place. @param {number} x @param {number} z */
        takeFromWall(x, z) {
            const self = this;
            let best = 0, from = /** @type {{ x: number, z: number } | null} */ (null);
            this.inReach(x, z, SCOOP, function (/** @type {number} */ gx, /** @type {number} */ gz, /** @type {number} */ d) {
                const worth = self.wallAt(gx, gz) - 0.2 * d;
                if (self.wallAt(gx, gz) && (!from || worth > best)) {
                    best = worth; from = { x: self.x(gx), z: self.x(gz) };
                }
            });
            return from && this.mould(from.x, from.z, WALL * 1.2, function (high, d) {
                const left = high - TAKEN * (1 - smooth(0.5, 1, d)); return left < 0.05 ? 0 : left;
            }, "wall");
        }
        /** Throw earth back in, from the wall beside it as long as there is one. */
        fill(x, z) {
            const filled = this.mould(x, z, BLADE * 1.2, function (depth, d) {
                const left = depth - BITE * (1 - smooth(0.5, 1, d));
                return left < 0.05 ? 0 : left;
            }, "depth");
            return this.finish(filled, filled.size ? this.takeFromWall(x, z) : null);
        }
        /** Heap earth up to a height above sea level: a dam. */
        heap(x, z, top) {
            return this.shape(x, z, HEAP, function (high, d, plain) {
                const share = 1 - smooth(0.5, 1, d);
                return Math.max(high, Math.min(high + BITE * 1.2 * share, HIGHEST * share, (top - plain) * Math.min(1, share * 1.6)));
            }, "heap");
        }
        /** @typedef {(now: number, d: number, plain: number, gx: number, gz: number) => number} Rule */
        /** One change of the ground, see mould(). @param {number} x @param {number} z @param {number} r @param {Rule} rule @param {"depth" | "heap" | "wall"} what */
        shape(x, z, r, rule, what) {
            return this.finish(this.mould(x, z, r, rule, what));
        }
        /** After a change: where water stands now; returns all grid cells that look different. @param {(Set<number> | null)[]} changes */
        finish(...changes) {
            const touched = /** @type {Set<number>} */ (new Set());
            changes.forEach(function (keys) {
                if (keys) {
                    keys.forEach(function (key) {
                        touched.add(key);
                    });
                }
            });
            if (touched.size) {
                this.survey();
            }
            return this.around(touched);
        }
        /**
         * rule(now, share of the radius, plain ground, small point) gives the new depth, or the
         * new height of the heap or wall; returns the touched cells.
         * @param {number} x @param {number} z @param {number} r @param {Rule} rule @param {"depth" | "heap" | "wall"} what
         */
        mould(x, z, r, rule, what) {
            const self = this, touched = /** @type {Set<number>} */ (new Set());
            this.inReach(x, z, r, function (gx, gz, d) {
                const key = self.cellOf(gx, gz);
                let cell = self.cells.get(key);
                const slot = self.slot(gx, gz), old = cell && cell[what] ? cell[what][slot] : 0;
                const now = Math.round(Math.max(0, rule(old / 100, d, self.plain(gx, gz), gx, gz)) * 100);
                if (now === old) {
                    return;
                }
                if (!cell || !cell.mine) {
                    if (self.full) {
                        return;
                    }
                    cell = cell || self.make(key);
                    cell.mine = true; self.mine++;
                }
                cell[what] = cell[what] || new Uint8Array(SIZE);
                cell[what][slot] = now;
                touched.add(key);
            });
            touched.forEach(function (key) {
                self.cells.get(key).rev++;
            });
            return touched;
        }
        make(key) {
            const cell = { depth: new Uint8Array(SIZE), level: new Float32Array(SIZE).fill(DRY), goal: new Float32Array(SIZE).fill(DRY), rev: 0, mine: false, heap: null, wall: null, bed: null };
            this.cells.set(key, cell);
            return cell;
        }
        /** The grid cells around a point are no longer plain ground. */
        expose(key, gx, gz) {
            const s = this.land.segments, left = !(gx & 15) && gx, up = !(gz & 15) && gz;
            this.open.add(key);
            if (left) {
                this.open.add(key - 1);
            }
            if (up) {
                this.open.add(key - s);
            }
            if (left && up) {
                this.open.add(key - s - 1);
            }
        }
        /** Running water deepens a point of its bed. */
        wash(gx, gz, depth, touched) {
            const key = this.cellOf(gx, gz), cell = this.cells.get(key) || this.make(key), slot = this.slot(gx, gz), now = Math.min(250, Math.round(depth * 100));
            cell.bed = cell.bed || new Uint8Array(SIZE);
            if (now <= cell.bed[slot]) {
                return;
            }
            cell.bed[slot] = now;
            this.expose(key, gx, gz);
            touched.add(key);
        }
        /** All washed out beds are gone; returns their cells. */
        clearBeds() {
            const self = this, touched = new Set();
            this.cells.forEach(function (cell, key) {
                if (!cell.bed) {
                    return;
                }
                cell.bed = null;
                touched.add(key);
                if (!cell.mine) {
                    self.cells.delete(key);
                }
            });
            return touched;
        }
        /** Small points with earth heaped on them. */
        heaped() {
            const out = [], s = this.land.segments;
            this.cells.forEach(function (cell, key) {
                for (let i = 0; cell.heap && i < SIZE; i++) {
                    if (cell.heap[i] > 10) {
                        out.push({ gx: key % s * N + (i & 15), gz: Math.floor(key / s) * N + (i >> 4) });
                    }
                }
            });
            return out;
        }
        /** A cell shares its borders: whatever changes in one is seen in its neighbours too. */
        around(keys) {
            const out = new Set(), s = this.land.segments;
            keys.forEach(function (key) {
                [0, -1, -s, -s - 1].forEach(function (by) {
                    if (key + by >= 0) {
                        out.add(key + by);
                    }
                });
            });
            return out;
        }

        /* ---------- Water ---------- */
        /** Find everything that is dug and how high water will stand in it. */
        survey() {
            const self = this, s = this.land.segments, dug = [], at = new Map();
            this.open.clear();
            this.cells.forEach(function (cell, key) {
                const x0 = key % s * N, z0 = Math.floor(key / s) * N;
                for (let i = 0; i < SIZE; i++) {
                    cell.goal[i] = DRY;
                    if (!cell.depth[i]) {
                        cell.level[i] = DRY;
                    }
                    if (!cell.depth[i] && !(cell.heap && cell.heap[i]) && !(cell.wall && cell.wall[i]) && !(cell.bed && cell.bed[i])) {
                        continue;
                    }
                    const dx = i & 15, dz = i >> 4, gx = x0 + dx, gz = z0 + dz, plain = self.plain(gx, gz);
                    self.expose(key, gx, gz);
                    /* Where a river runs through, the water is its own. */
                    if (!cell.depth[i] || cell.bed && cell.bed[i] > 5) {
                        cell.level[i] = DRY; continue;
                    }
                    const point = { cell: cell, slot: i, gx: gx, gz: gz, plain: plain, floor: self.floor(gx, gz), spring: false, found: DRY };
                    at.set(gz * self.row + gx, point);
                    dug.push(point);
                }
            });
            this.dug = dug;
            /* Springs: points in the river or lake itself, or right beside it. */
            function natural(gx, gz) {
                return self.natural(gx, gz);
            }
            function push(point, level) {
                let i = heap.length;
                heap.push({ point: point, level: level });
                while (i) {
                    const up = (i - 1) >> 1;
                    if (heap[up].level >= heap[i].level) {
                        break;
                    }
                    const t = heap[up]; heap[up] = heap[i]; heap[i] = t; i = up;
                }
            }
            function pop() {
                const top = heap[0], last = heap.pop();
                let i = 0;
                if (!heap.length) {
                    return top;
                }
                heap[0] = last;
                for (;;) {
                    const a = i * 2 + 1;
                    let most = i;
                    if (a < heap.length && heap[a].level > heap[most].level) {
                        most = a;
                    }
                    if (a + 1 < heap.length && heap[a + 1].level > heap[most].level) {
                        most = a + 1;
                    }
                    if (most === i) {
                        return top;
                    }
                    const t = heap[most]; heap[most] = heap[i]; heap[i] = t; i = most;
                }
            }
            const heap = [], sides = [[1, 0], [-1, 0], [0, 1], [0, -1]];
            dug.forEach(function (p) {
                p.own = natural(p.gx, p.gz);
                let level = p.own;
                for (let k = 0; k < 4 && level === null; k++) {
                    level = natural(p.gx + sides[k][0], p.gz + sides[k][1]);
                }
                if (level === null || level < p.floor + FILM) {
                    return;
                }
                p.spring = true;
                push(p, level);
            });
            /* The highest water runs on first, so every point gets the best it can. */
            while (heap.length) {
                const next = pop(), p = next.point;
                const level = Math.fround(p.own !== null ? next.level : Math.min(next.level, this.bank(p, at, natural)));   // as the cells keep it
                if (level < p.floor + FILM || level <= p.found) {
                    continue;
                }
                p.found = level;
                for (let k = 0; k < 4; k++) {
                    const q = at.get((p.gz + sides[k][1]) * this.row + p.gx + sides[k][0]);
                    if (q && q.found < level && q.floor + FILM < level) {
                        push(q, level);
                    }
                }
            }
            dug.forEach(function (p) {
                p.cell.goal[p.slot] = p.found;
            });
            this.moving = true;
        }
        /** Lowest dry ground beside a point: higher the water cannot stand. */
        bank(p, at, natural) {
            if (p.bank !== undefined) {
                return p.bank;
            }
            let low = 1e9;
            for (let dz = -RIM; dz <= RIM; dz += 2) {
                for (let dx = -RIM; dx <= RIM; dx += 2) {
                    const gx = p.gx + dx, gz = p.gz + dz, q = at.get(gz * this.row + gx);
                    if (q && q.cell.depth[q.slot] > 10 || dx * dx + dz * dz > RIM * RIM + 4) {
                        continue;
                    }
                    const h = q ? q.floor : this.plain(gx, gz);
                    if (h < low && natural(gx, gz) === null) {
                        low = h;
                    }
                }
            }
            return p.bank = low - FREEBOARD;
        }
        /** Let the water run for a while; returns whether anything moved. */
        flow(dt) {
            if (!this.moving) {
                return false;
            }
            const self = this;
            let moved = false;
            this.dug.forEach(function (p) {
                const cell = p.cell;
                let now = cell.level[p.slot];
                const goal = p.found;
                if (now === goal) {
                    return;
                }
                if (goal > now) {
                    let fed = p.spring || now > DRY;
                    for (let k = 0; k < 4 && !fed; k++) {
                        const gx = p.gx + +(k === 0) - +(k === 1), gz = p.gz + +(k === 2) - +(k === 3), other = self.cells.get(self.cellOf(gx, gz)), slot = self.slot(gx, gz);
                        if (!other || other.level[slot] === DRY) {
                            continue;
                        }
                        const ground = self.floor(gx, gz);
                        fed = other.level[slot] - ground > 0.25 * (other.goal[slot] - ground);
                    }
                    moved = true;
                    if (!fed) {
                        return;
                    }
                    cell.level[p.slot] = Math.min(goal, Math.max(now, p.floor) + RISE * dt);
                } else {
                    now -= RISE * dt;
                    cell.level[p.slot] = now <= Math.max(goal, p.floor) ? goal : now;
                }
                moved = true;
            });
            this.moving = moved;
            return moved;
        }
        /** All water where it will end up, at once. */
        settle() {
            this.dug.forEach(function (p) {
                p.cell.level[p.slot] = p.found;
            });
            this.moving = false;
        }

        /* ---------- Saving ---------- */
        /** [cell, revision, depths, heaps, walls], the last two only where there are some: also what was filled in again, so that others hear of it. */
        serialize() {
            function text(values) {
                return values && values.some(Boolean) ? global.btoa(String.fromCharCode.apply(null, values)) : "";
            }
            return Array.from(this.cells).filter(function (entry) {
                return entry[1].mine;
            }).map(function (entry) {
                const heap = text(entry[1].heap), wall = text(entry[1].wall), out = [entry[0], entry[1].rev, text(entry[1].depth)];
                return wall ? out.concat(heap, wall) : heap ? out.concat(heap) : out;
            });
        }
        /** Takes over what is newer than the own state; returns the changed cells. */
        restore(list) {
            const self = this, touched = new Set(), last = this.land.segments * this.land.segments;
            (Array.isArray(list) ? list : []).slice(0, MOST).forEach(function (entry) {
                if (!Array.isArray(entry) || !Number.isInteger(entry[0]) || entry[0] < 0 || entry[0] >= last || !Number.isInteger(entry[1]) || typeof entry[2] !== "string") {
                    return;
                }
                let cell = self.cells.get(entry[0]), text = "", high = "", loose = "";
                if (cell && cell.mine && cell.rev > entry[1] || !(cell && cell.mine) && self.full) {
                    return;
                }
                try {
                    text = global.atob(entry[2]); high = typeof entry[3] === "string" ? global.atob(entry[3]) : ""; loose = typeof entry[4] === "string" ? global.atob(entry[4]) : "";
                } catch (e) {
                    return;
                }
                if (text && text.length !== SIZE || high && high.length !== SIZE || loose && loose.length !== SIZE) {
                    return;
                }
                const both = !!cell && cell.mine && cell.rev === entry[1];
                let changed = false;
                cell = cell || self.make(entry[0]);
                if (!cell.mine) {
                    cell.mine = true; self.mine++;
                }
                if (high && !cell.heap) {
                    cell.heap = new Uint8Array(SIZE);
                }
                if (loose && !cell.wall) {
                    cell.wall = new Uint8Array(SIZE);
                }
                cell.rev = entry[1];
                for (let i = 0; i < SIZE; i++) {
                    let depth = text ? Math.min(MAX_DEPTH * 100, text.charCodeAt(i)) : 0;
                    /* Two players at the same time: both have dug. */
                    if (both) {
                        depth = Math.max(depth, cell.depth[i]);
                    }
                    if (depth !== cell.depth[i]) {
                        cell.depth[i] = depth; changed = true;
                    }
                    if (cell.wall) {
                        let wall = loose ? Math.min(WALL_MOST * 100, loose.charCodeAt(i)) : 0;
                        if (both) {
                            wall = Math.max(wall, cell.wall[i]);
                        }
                        if (wall !== cell.wall[i]) {
                            cell.wall[i] = wall; changed = true;
                        }
                    }
                    if (!cell.heap) {
                        continue;
                    }
                    let heap = high ? Math.min(HIGHEST * 100, high.charCodeAt(i)) : 0;
                    if (both) {
                        heap = Math.max(heap, cell.heap[i]);
                    }
                    if (heap !== cell.heap[i]) {
                        cell.heap[i] = heap; changed = true;
                    }
                }
                if (changed) {
                    touched.add(entry[0]);
                }
            });
            if (touched.size) {
                this.survey();
            }
            return this.around(touched);
        }
    }
    Trenches.HEAP = HEAP; Trenches.N = N; Trenches.DRY = DRY; Trenches.MAX_DEPTH = MAX_DEPTH; Trenches.BLADE = BLADE; Trenches.ASIDE = ASIDE;

    /* ---------- Presentation ---------- */

    const TILE = 11, GROUND = 88;          // grid cells drawn together here, and in the ground mesh
    const GIVES = 0.35;                    // seconds until the ground has given way to a stroke
    const EARTH = [0.098, 0.068, 0.041];   // freshly dug, linear
    const DRY_EARTH = [0.150, 0.105, 0.064]; // thrown out, in the sun
    /** Sand and gravel stay what they are when dug, only damp: their colour becomes this share of itself. */
    const DAMP = [1, 0.965, 0.92];

    /** Share of the ground that is sand or gravel, not turf over earth: 0 to 1, as for pits (pit-work.js). @param {number} meadow @param {number} mud */
    function looseShare(meadow, mud) {
        return smooth(0.55, 0.35, meadow) * (1 - smooth(0.2, 0.4, mud));
    }
    /** Brightness of damp sand that deep in a trench, or on a dam. @param {number} depth */
    function dampLight(depth) {
        return depth < 0 ? 0.92 : (0.80 - 0.20 * smooth(0.15, 0.45, depth)) * (1 - 0.4 * smooth(0, 1.2, depth));
    }

    /**
     * options: trenches, material (of the ground), water (material), scene,
     *   ground { normals, colors, cover, soft, relief }: the values of the coarse grid points,
     *   cut(cell, open): leave a cell out of the coarse ground, or put it back.
     */
    function view(THREE, options) {
        const t = options.trenches, ground = options.ground, s = t.land.segments, row = s + 1, W = N + 1;
        const tiles = new Map(), shown = new Set();
        let waterMesh = null, wait = 0;
        /** Ground that still moves: { mesh, time, points, from, to: values by attribute }. @type {Map<number, any>} */
        const moving = new Map();
        const indices = [];
        for (let z = 0; z < N; z++) {
            for (let x = 0; x < N; x++) {
                const a = z * W + x;
                indices.push(a, a + W, a + 1, a + 1, a + W, a + W + 1);
            }
        }
        function tileOf(key) {
            return Math.floor(Math.floor(key / s) / TILE) * 10000 + Math.floor(key % s / TILE);
        }
        function mesh(geometry, material, order) {
            const made = new THREE.Mesh(geometry, material);
            made.renderOrder = order;
            made.matrixAutoUpdate = false;
            options.scene.add(made);
            return made;
        }
        function drop(made) {
            options.scene.remove(made); made.geometry.dispose();
        }

        /** gently: the ground sinks from where it is now, otherwise it is there at once. @param {number} id @param {boolean} [gently] */
        function buildTile(id, gently) {
            const old = tiles.get(id), keys = /** @type {number[]} */ ([]);
            if (old) {
                drop(old); tiles.delete(id);
            }
            moving.delete(id);
            t.open.forEach(function (key) {
                if (tileOf(key) === id) {
                    keys.push(key);
                }
            });
            if (!keys.length) {
                return;
            }
            const count = keys.length * W * W;
            let v = 0;
            const index = new Uint32Array(keys.length * indices.length);
            const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), color = new Float32Array(count * 3);
            const cover = new Float32Array(count * 3), soft = new Uint8Array(count * 4), relief = new Float32Array(count);
            const from = gently ? { position: new Float32Array(count * 3), normal: new Float32Array(count * 3), color: new Float32Array(count * 3), aGround: new Float32Array(count * 3), aSoft: new Uint8Array(count * 4) } : null;
            keys.forEach(function (key, n) {
                const cx = key % s, cz = Math.floor(key / s), a = cz * row + cx, corners = [a, a + 1, a + row, a + row + 1];
                for (let m = 0; m < indices.length; m++) {
                    index[n * indices.length + m] = indices[m] + v;
                }
                for (let z = 0; z < W; z++) {
                    for (let x = 0; x < W; x++, v++) {
                        const gx = cx * N + x, gz = cz * N + z, fx = x / N, fz = z / N, depth = t.depth(gx, gz), dug = smooth(0.02, 0.22, Math.abs(depth));
                        /* The same triangles as the coarse ground, so nothing shows where they meet. */
                        const w = fx + fz <= 1 ? [1 - fx - fz, fx, fz, 0] : [0, 1 - fz, 1 - fx, fx + fz - 1];
                        position[v * 3] = t.x(gx); position[v * 3 + 1] = t.plain(gx, gz) - depth; position[v * 3 + 2] = t.x(gz);
                        const mixed = function (values, size, channel) {
                            return values[corners[0] * size + channel] * w[0] + values[corners[1] * size + channel] * w[1] +
              values[corners[2] * size + channel] * w[2] + values[corners[3] * size + channel] * w[3];
                        };
                        relief[v] = mixed(ground.relief, 1, 0);
                        const up = mixed(ground.normals, 3, 1) || 1, e = 2 * t.fine;
                        const nx = mixed(ground.normals, 3, 0) / up + (gx ? (t.depth(gx + 1, gz) - t.depth(gx - 1, gz)) / e : 0);
                        const nz = mixed(ground.normals, 3, 2) / up + (gz ? (t.depth(gx, gz + 1) - t.depth(gx, gz - 1)) / e : 0);
                        const length = Math.hypot(nx, 1, nz);
                        normal[v * 3] = nx / length; normal[v * 3 + 1] = 1 / length; normal[v * 3 + 2] = nz / length;
                        const loose = looseShare(mixed(ground.cover, 3, 0), mixed(ground.soft, 4, 0) / 255), damp = dampLight(depth), earth = depth < 0 ? DRY_EARTH : EARTH;
                        for (let k = 0; k < 3; k++) {
                            const c = mixed(ground.colors, 3, k), covered = mixed(ground.cover, 3, k);
                            color[v * 3 + k] = c + (earth[k] + (c * damp * DAMP[k] - earth[k]) * loose - c) * dug;
                            /* Meadow below 0 tells the shader: dug in sand or gravel, on steep walls too (GroundCover.surface). */
                            cover[v * 3 + k] = covered + ([-1, 1, 0][k] * loose - covered) * dug;
                        }
                        for (let k = 0; k < 4; k++) {
                            const amount = mixed(ground.soft, 4, k), earthy = k === 0 || k === 3 ? 255 : 0, goal = earthy + ((k === 3 ? amount : 0) - earthy) * loose;
                            soft[v * 4 + k] = Math.round(amount + (goal - amount) * dug);
                            if (from) {
                                from.aSoft[v * 4 + k] = Math.round(amount);
                            }
                        }
                        if (!from) {
                            continue;
                        }
                        /* A cell that was plain ground so far. */
                        const flat = Math.hypot(mixed(ground.normals, 3, 0) / up, 1, mixed(ground.normals, 3, 2) / up);
                        from.position.set([t.x(gx), t.plain(gx, gz), t.x(gz)], v * 3);
                        from.normal.set([mixed(ground.normals, 3, 0) / up / flat, 1 / flat, mixed(ground.normals, 3, 2) / up / flat], v * 3);
                        for (let k = 0; k < 3; k++) {
                            from.color[v * 3 + k] = mixed(ground.colors, 3, k); from.aGround[v * 3 + k] = mixed(ground.cover, 3, k);
                        }
                    }
                }
                const before = from && old ? old.userData.keys.indexOf(key) : -1;
                if (from && old && before >= 0) {
                    for (const name in from) {
                        const size = name === "aSoft" ? 4 : 3, had = old.geometry.attributes[name].array, part = W * W * size;
                        /** @type {any} */ (from)[name].set(had.subarray(before * part, (before + 1) * part), n * part);
                    }
                }
            });
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
            geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
            geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
            geometry.setAttribute("aGround", new THREE.BufferAttribute(cover, 3));
            geometry.setAttribute("aSoft", new THREE.BufferAttribute(soft, 4, true));
            geometry.setAttribute("aRelief", new THREE.BufferAttribute(relief, 1));
            geometry.setIndex(new THREE.BufferAttribute(index, 1));
            geometry.computeBoundingSphere();
            const made = mesh(geometry, options.material, 2);
            made.receiveShadow = true;
            made.userData.keys = keys;
            tiles.set(id, made);
            if (!from) {
                return;
            }
            const points = /** @type {number[]} */ ([]), to = /** @type {any} */ ({}), /** @type {any} */ was = from, /** @type {any} */ is = { position: position, normal: normal, color: color };
            /** @param {string} name @param {number} at */
            function differs(name, at) {
                return Math.abs(was[name][at] - is[name][at]) > 0.001;
            }
            for (let i = 0; i < count; i++) {
                if (differs("position", i * 3 + 1) || differs("normal", i * 3) || differs("normal", i * 3 + 2) || differs("color", i * 3)) {
                    points.push(i);
                }
            }
            if (!points.length) {
                return;
            }
            Object.keys(from).forEach(function (name) {
                to[name] = geometry.attributes[name].array.slice();
            });
            moving.set(id, { mesh: made, time: 0, points: points, from: from, to: to });
            sink(id, 0);
        }
        /** Moves the ground of a tile on by some seconds. @param {number} id @param {number} dt */
        function sink(id, dt) {
            const m = moving.get(id), share = smooth(0, GIVES, m.time += dt);
            Object.keys(m.to).forEach(function (name) {
                const size = name === "aSoft" ? 4 : 3, attribute = m.mesh.geometry.attributes[name], out = attribute.array, a = m.from[name], b = m.to[name];
                m.points.forEach(function (/** @type {number} */ p) {
                    for (let k = p * size; k < (p + 1) * size; k++) {
                        out[k] = a[k] + (b[k] - a[k]) * share;
                    }
                });
                attribute.needsUpdate = true;
            });
            if (share >= 1) {
                moving.delete(id);
            }
        }

        /**
         * Rivers and lakes know only the depth from before anybody dug, so at their
         * old shore they fade out. The water in the trench goes on below them and
         * adds just the depth they lack: what both swallow of the light together is
         * what the whole depth would. aDepth: that depth, share of the river above.
         */
        function buildWater() {
            if (waterMesh) {
                drop(waterMesh); waterMesh = null;
            }
            const at = new Map(), position = [], depths = [], index = [], quads = new Set();
            function height(gx, gz) {
                let best = t.level(gx, gz);
                if (best > DRY) {
                    return best;
                }
                /* One point further than the wet ones: the bank hides the edge. */
                for (let k = 0; k < 9; k++) {
                    best = Math.max(best, t.level(gx - 1 + k % 3, gz - 1 + Math.floor(k / 3)));
                }
                return best;
            }
            function corner(gx, gz) {
                const key = gz * t.row + gx;
                let found = at.get(key);
                if (found !== undefined) {
                    return found;
                }
                const own = t.natural(gx, gz), y = own === null ? height(gx, gz) : own, above = own === null ? 0 : Math.max(0, own - t.plain(gx, gz));
                found = position.length / 3;
                position.push(t.x(gx), y - 0.004, t.x(gz));
                depths.push(y - t.floor(gx, gz) - above, smooth(0, 0.1, above));
                at.set(key, found);
                return found;
            }
            t.dug.forEach(function (p) {
                if (p.cell.level[p.slot] === DRY) {
                    return;
                }
                for (let k = 0; k < 4; k++) {
                    quads.add((p.gz - (k >> 1)) * t.row + p.gx - (k & 1));
                }
            });
            if (!quads.size) {
                return;
            }
            quads.forEach(function (key) {
                const gx = key % t.row, gz = Math.floor(key / t.row);
                const a = corner(gx, gz), b = corner(gx + 1, gz), c = corner(gx, gz + 1), d = corner(gx + 1, gz + 1);
                index.push(a, c, b, b, c, d);
            });
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
            geometry.setAttribute("aDepth", new THREE.Float32BufferAttribute(depths, 2));
            geometry.setIndex(index);
            geometry.computeBoundingSphere();
            waterMesh = mesh(geometry, options.water, 3);
        }

        return {
            tiles: tiles,
            get water() {
                return waterMesh;
            },
            /** Redraw changed grid cells, as dig(), fill() and restore() return them; gently: the ground moves there. @param {any} keys @param {boolean} [gently] */
            refresh: function (keys, gently) {
                const ids = new Set();
                keys.forEach(function (key) {
                    const open = t.open.has(key);
                    ids.add(tileOf(key));
                    if (open === shown.has(key)) {
                        return;
                    }
                    if (open) {
                        shown.add(key);
                    } else {
                        shown.delete(key);
                    }
                    options.cut(key, open);
                });
                ids.forEach(function (id) {
                    buildTile(id, gently);
                });
                buildWater();
            },
            /** Let the water run; returns whether it moved. */
            update: function (dt) {
                Array.from(moving.keys()).forEach(function (id) {
                    sink(id, dt);
                });
                wait += dt;
                if (!t.moving || wait < 0.08) {
                    return false;
                }
                t.flow(Math.min(wait, 0.25));
                wait = 0;
                buildWater();
                return true;
            },
            /** Far away the coarse ground covers the trenches. */
            show: function (visible) {
                tiles.forEach(function (made, id) {
                    made.visible = visible(Math.floor(id % 10000 * TILE / GROUND), Math.floor(Math.floor(id / 10000) * TILE / GROUND));
                });
            },
            reset: function () {
                t.reset();
                const all = new Set(shown);
                this.refresh(all);
            }
        };
    }
    Trenches.view = view;
    InselAdventure.Trenches = Trenches;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { Trenches: Trenches };
    }
})(typeof window !== "undefined" ? window : globalThis);
