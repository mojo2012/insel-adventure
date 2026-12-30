/**
 * Insel Adventure - where the water of the island runs.
 *
 * Only springs are set (assets/islands/<island>/island.js). From there the water takes the lowest way over the ground:
 * it fills hollows until it runs over their lowest rim, meets other rivers and ends in the sea. A large hollow becomes
 * a lake, whose overflow goes on as a river. Two rivers in one bed carry the water of both.
 *
 * Everything follows from the ground and the springs alone, so all players see the same. Rivers that the player
 * leads away with the shovel are found the same way in river-courses.js. No DOM and no Three.js in here.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const { clamp, lerp, smooth } = InselAdventure.MathUtils;

    const SEA = -1.2;                       // metres: so deep under the sea a river ends
    const HOLLOW = 0.8, POND = 3500;        // depth in metres and size in square metres from which a hollow is a lake
    const OVER = 0.7;                       // the water stands so much higher than the rim it runs over
    const INTO = 14, RIM = 5;               // metres a river is drawn into a lake; points around a lake that belong to it
    const STEP = 9, BED = 0.35;             // metres between two points of a river; its bed above the deepest ground
    const ASIDE = 12;                       // metres to both sides in which the middle of a trench is looked for
    const VALLEY = [8, 66];                 // metres a river shapes to both sides: always, and more by its width
    const GORGE = 0.9;                      // width of a bed without water
    const FORD = 40;                        // metres between a ford and its river at most

    /**
     * @typedef {{ name: string, x: number, z: number, flow: number }} Spring flow: 1 is a river 23 m wide at its mouth; 0 ran dry
     * @typedef {{ x: number, z: number, level: number }} Drain
     * @typedef {{ springs: Spring[], drains?: Drain[], fords?: number[][] }} Springs
     * @typedef {{ heights: ArrayLike<number>, points: number, step: number }} Ground a square grid, its middle is the middle of the island
     * @typedef {{ cell: number, height: number, long: number, from: Way | null }} Way
     * @typedef {{ x: number, z: number, bed: number, prog: number, half: number, width: number }} Station
     * @typedef {{ name: string, dry: boolean, joins: string | null, width: number, valley: number, fords: number[][], path: Station[] }} River
     * @typedef {{ name: string, dry: boolean, flow: number, cells: number[], spill: number[], line: { x: number, z: number, bed: number }[], lake: Lake | null, main: Reach | null, meets: number, more: [number, number][] }} Reach
     */

    /** Things in the order of their weight, the lightest first. @template T */
    class LightestFirst {
        constructor() {
            /** @type {{ weight: number, thing: T }[]} */ this.heap = [];
        }
        get size() {
            return this.heap.length;
        }
        /** @param {number} weight @param {T} thing */
        push(weight, thing) {
            const heap = this.heap, node = { weight, thing };
            let i = heap.length;
            for (heap.push(node); i;) {
                const up = (i - 1) >> 1, above = heap[up];
                if (!above || above.weight <= weight) {
                    break;
                }
                heap[i] = above; i = up;
            }
            heap[i] = node;
        }
        /** @returns {T | undefined} */
        pop() {
            const heap = this.heap, top = heap[0], last = heap.pop(), n = heap.length;
            if (!n || !last) {
                return top?.thing;
            }
            let i = 0;
            for (;;) {
                let a = 2 * i + 1, below = heap[a];
                const other = heap[a + 1];
                if (below && other && other.weight < below.weight) {
                    a++; below = other;
                }
                if (!below || below.weight >= last.weight) {
                    break;
                }
                heap[i] = below; i = a;
            }
            heap[i] = last;
            return top?.thing;
        }
    }

    /** Standing water: x, z and r a circle about as large, floor and level its heights. */
    class Lake {
        /** @param {WaterWays} land @param {Iterable<number>} cells what lies below its rim @param {number} level */
        constructor(land, cells, level) {
            /** Points that belong to it, and how many metres each is from dry land. @type {Map<number, number>} */
            this.cells = new Map();
            this.land = land;
            this.level = level;
            /** The river that runs out of it. @type {Reach | null} */
            this.more = null;
            let /** @type {number[]} */ ring = [...cells], x = 0, z = 0, floor = Infinity;
            for (const cell of ring) {
                this.cells.set(cell, 0);
            }
            /* The level lies above the rim: a few points more all around. */
            for (let round = 0; round < RIM; round++) {
                const next = [];
                for (const cell of ring) {
                    for (const near of land.height(cell) < level ? land.around(cell) : []) {
                        if (!this.cells.has(near)) {
                            this.cells.set(near, 0); next.push(near);
                        }
                    }
                }
                ring = next;
            }
            const wet = [...this.cells.keys()].filter((cell) => land.height(cell) < level);
            for (const cell of wet) {
                x += land.x(cell); z += land.z(cell); floor = Math.min(floor, land.height(cell));
            }
            this.x = x / wet.length; this.z = z / wet.length;
            this.r = Math.sqrt(wet.length * land.step * land.step / Math.PI) * 1.25;
            this.floor = floor;
            this.measure(new Set(wet));
        }
        /** How far every point is from the shore. @param {Set<number>} wet */
        measure(wet) {
            const { land } = this;
            let ring = [...wet].filter((cell) => land.around(cell).some((near) => !wet.has(near)));
            for (let far = 0.5; ring.length; far++) {
                ring.forEach((cell) => this.cells.set(cell, far * land.step));
                ring = [...new Set(ring.flatMap((cell) => land.around(cell).filter((near) => wet.has(near) && !this.cells.get(near))))];
            }
        }
        /** Does this point belong to the lake? Its shore does too, there the ground lies higher than the water. @param {number} x @param {number} z */
        covers(x, z) {
            return this.cells.has(this.land.cell(x, z));
        }
        /** Metres to dry land, 0 outside. @param {number} x @param {number} z */
        inside(x, z) {
            return this.cells.get(this.land.cell(x, z)) || 0;
        }
        /** How much of a river that flows in is still to be seen here: 1 in its mouth, 0 out in the lake. @param {number} x @param {number} z */
        share(x, z) {
            return smooth(INTO * 2, INTO, this.inside(x, z));
        }
        /** Its shore, seen from the middle: metres in so many directions. @param {number} directions */
        outline(directions) {
            return Array.from({ length: directions }, (_none, i) => {
                const angle = i / directions * 2 * Math.PI;
                let far = 0;
                for (let d = 0; d < this.r * 2.5; d += this.land.step) {
                    if (this.inside(this.x + Math.cos(angle) * d, this.z + Math.sin(angle) * d)) {
                        far = d;
                    }
                }
                return far + this.land.step / 2;
            });
        }
        /** Its surface in strips [x from, x to, z from, z to]. */
        strips() {
            const { step } = this.land, /** @type {number[][]} */ strips = [];
            for (const cell of [...this.cells.keys()].sort((a, b) => a - b)) {
                const x = this.land.x(cell) - step / 2, z = this.land.z(cell) - step / 2, last = strips[strips.length - 1];
                if (last && Math.abs((last[2] || 0) - z) < 0.01 && Math.abs((last[1] || 0) - x) < 0.01) {
                    last[1] = x + step;
                } else {
                    strips.push([x, x + step, z, z + step]);
                }
            }
            return strips;
        }
    }

    class WaterWays {
        /** @param {Ground} ground @param {Springs} set */
        constructor({ heights, points, step }, { springs, drains = [], fords = [] }) {
            this.heights = heights;
            this.points = points;
            this.step = step;
            /** @type {Lake[]} */ this.lakes = [];
            /** @type {Reach[]} */ this.reaches = [];
            /** Which river runs through a point, and how far down. @type {Map<number, [Reach, number]>} */
            this.taken = new Map();
            /* Where the ground swallows the water, it never stands higher than that. */
            for (const { x, z, level } of drains) {
                this.lakes.push(new Lake(this, this.hollow(this.lowest(x, z), level), level));
            }
            const wells = springs.map((spring) => ({ ...spring, lake: this.lakes.find((lake) => lake.inside(spring.x, spring.z) > 0) || null }));
            for (const { name, x, z, flow, lake } of wells) {
                if (!lake) {
                    this.follow(name, flow, this.cell(x, z), springs);
                }
            }
            for (const reach of this.reaches) {
                this.draw(reach);
            }
            this.add(springs);
            /** @type {River[]} */
            this.rivers = this.reaches.map((reach) => this.river(reach, fords));
        }

        /** @param {number} cell */
        height(cell) {
            return this.heights[cell] ?? Infinity;
        }
        /** @param {number} cell */
        x(cell) {
            return (cell % this.points - (this.points - 1) / 2) * this.step;
        }
        /** @param {number} cell */
        z(cell) {
            return (Math.floor(cell / this.points) - (this.points - 1) / 2) * this.step;
        }
        /** The point nearest to a place. @param {number} x @param {number} z */
        cell(x, z) {
            const half = (this.points - 1) / 2, at = (/** @type {number} */ way) => clamp(Math.round(way / this.step + half), 1, this.points - 2);
            return at(z) * this.points + at(x);
        }
        /** The eight points around one, without the edge of the map. @param {number} cell */
        around(cell) {
            const n = this.points;
            return [cell - n - 1, cell - n, cell - n + 1, cell - 1, cell + 1, cell + n - 1, cell + n, cell + n + 1].filter((near) => {
                const x = near % n;
                return x > 0 && x < n - 1 && near > n && near < n * (n - 1);
            });
        }
        /** Downhill from a place to the deepest point. @param {number} x @param {number} z */
        lowest(x, z) {
            let cell = this.cell(x, z);
            for (;;) {
                const next = this.around(cell).reduce((low, near) => this.height(near) < this.height(low) ? near : low, cell);
                if (next === cell) {
                    return cell;
                }
                cell = next;
            }
        }
        /** All that lies lower than this height around a point. @param {number} cell @param {number} height */
        hollow(cell, height) {
            const found = new Set([cell]);
            for (const at of found) {
                for (const near of this.around(at)) {
                    if (this.height(near) < height) {
                        found.add(near);
                    }
                }
            }
            return found;
        }
        /** Height of the ground between the points. @param {number} x @param {number} z */
        ground(x, z) {
            const n = this.points, half = (n - 1) / 2, u = clamp(x / this.step + half, 0, n - 1.001), v = clamp(z / this.step + half, 0, n - 1.001);
            const i = Math.floor(u), k = Math.floor(v), at = k * n + i;
            return lerp(lerp(this.height(at), this.height(at + 1), u - i), lerp(this.height(at + n), this.height(at + n + 1), u - i), v - k);
        }

        /** From a point on always to the lowest one reached, until there is water. @param {number} start @param {Lake | null} out the lake it leaves */
        search(start, out) {
            const /** @type {LightestFirst<Way>} */ open = new LightestFirst(), seen = new Set([start]);
            open.push(0, { cell: start, height: this.height(start), long: 0, from: null });
            for (let way = open.pop(); way; way = open.pop()) {
                const { cell, height, long } = way, lake = this.lakes.find((one) => one !== out && (one.cells.get(cell) || 0) > INTO) || null;
                if (height < SEA || lake || this.taken.has(cell) && !out?.cells.has(cell)) {
                    const /** @type {number[]} */ cells = [];
                    for (let at = /** @type {Way | null} */ (way); at; at = at.from) {
                        cells.unshift(at.cell);
                    }
                    return { cells, lake };
                }
                for (const near of this.around(cell)) {
                    if (!seen.has(near)) {
                        seen.add(near);
                        const next = long + this.step * (Math.abs(near - cell) === 1 || Math.abs(near - cell) === this.points ? 1 : Math.SQRT2);
                        /* The length only counts where it is level: straight on. */
                        open.push(this.height(near) + 0.0005 * next, { cell: near, height: this.height(near), long: next, from: way });
                    }
                }
            }
            throw new Error("The water from " + this.x(start).toFixed() + ", " + this.z(start).toFixed() + " does not find the sea.");
        }

        /** The way of a spring, through the lakes it fills. @param {string} first @param {number} flow @param {number} start @param {Spring[]} springs */
        follow(first, flow, start, springs) {
            let name = first, /** @type {Lake | null} */ out = null;
            for (;;) {
                const { cells, lake } = this.search(start, out), spill = cells.map((cell) => this.height(cell));
                for (let i = spill.length - 2; i >= 0; i--) {
                    spill[i] = Math.max(spill[i] ?? 0, spill[i + 1] ?? 0);
                }
                const pond = flow ? this.pond(cells, spill) : null;
                const /** @type {Reach} */ reach = { name, dry: !flow, flow: out ? 0 : flow, cells, spill, line: [], lake: pond || lake, main: null, meets: 0, more: [] };
                if (pond) {
                    const end = cells.findIndex((cell) => (pond.cells.get(cell) || 0) > INTO);
                    reach.cells = cells.slice(0, end + 1); reach.spill = spill.slice(0, end + 1);
                }
                const met = pond || lake ? undefined : this.taken.get(cells[cells.length - 1] ?? -1);
                if (met) {
                    [reach.main, reach.meets] = met;
                    /* The river it meets may stand higher than the ground there: then its water backs up into this one. */
                    const level = reach.main.spill[reach.meets] ?? 0;
                    reach.spill = spill.map((height) => Math.max(height, level));
                }
                reach.cells.forEach((cell, i) => this.taken.has(cell) || this.taken.set(cell, [reach, i]));
                if (reach.cells.length > 2) {
                    this.reaches.push(reach);
                }
                if (out) {
                    out.more = reach;
                }
                if (!pond) {
                    return;
                }
                this.lakes.push(pond);
                /* It runs over where the way leaves the lake; whoever has a spring in there gives the name. */
                let last = 0;
                cells.forEach((cell, i) => {
                    last = (pond.cells.get(cell) || 0) > INTO ? i : last;
                });
                start = cells[last] ?? start; out = pond;
                name = springs.find((spring) => pond.inside(spring.x, spring.z) > 0)?.name || name;
            }
        }
        /** The first lake on a way that it has to fill. @param {number[]} cells @param {number[]} spill height of the water that gets on from there */
        pond(cells, spill) {
            const done = new Set();
            for (let i = 0; i < cells.length; i++) {
                const cell = cells[i] ?? 0, rim = spill[i] ?? 0;
                if (rim - this.height(cell) < HOLLOW || rim < OVER || done.has(rim) || this.lakes.some((lake) => lake.cells.has(cell))) {
                    continue;
                }
                done.add(rim);
                const hollow = this.hollow(cell, rim);
                if (hollow.size * this.step * this.step > POND) {
                    return new Lake(this, hollow, rim + OVER);
                }
            }
            return null;
        }

        /** Makes a smooth line in the middle of the trench out of the points of a way. @param {Reach} reach */
        draw(reach) {
            let line = reach.cells.map((cell, i) => ({ x: this.x(cell), z: this.z(cell), bed: reach.spill[i] ?? 0 }));
            const calm = () => {
                line = line.map((p, i) => {
                    const a = line[i - 1], b = line[i + 1];
                    return a && b ? { x: (a.x + 2 * p.x + b.x) / 4, z: (a.z + 2 * p.z + b.z) / 4, bed: p.bed } : p;
                });
            };
            for (let round = 0; round < 3; round++) {
                calm(); calm();
                line = line.map((p, i) => {
                    const a = line[Math.max(0, i - 2)] || p, b = line[Math.min(line.length - 1, i + 2)] || p, long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
                    const ox = -(b.z - a.z) / long, oz = (b.x - a.x) / long, brim = p.bed + 1;
                    /* From here to both banks, the deeper the more it counts. */
                    let sum = Math.max(0.01, brim - this.ground(p.x, p.z)) ** 2, off = 0;
                    for (const side of [-1, 1]) {
                        for (let d = 2; d <= ASIDE; d += 2) {
                            const deep = brim - this.ground(p.x + ox * side * d, p.z + oz * side * d);
                            if (deep <= 0) {
                                break;
                            }
                            const much = Math.min(deep, 3) ** 2;
                            sum += much; off += side * d * much;
                        }
                    }
                    off *= 0.6 / sum;
                    return { x: p.x + ox * off, z: p.z + oz * off, bed: p.bed };
                });
            }
            calm();
            reach.line = line;
        }

        /** Every river gets the water of those that flow into it, and a lake passes on all it gets. @param {Spring[]} springs */
        add(springs) {
            const /** @type {Map<Reach, number>} */ ends = new Map();
            const mouth = (/** @type {Reach} */ reach) => {
                const known = ends.get(reach);
                if (known !== undefined) {
                    return known;
                }
                const lake = this.lakes.find((one) => one.more === reach);
                if (lake) {
                    reach.flow = this.reaches.reduce((sum, other) => other.lake === lake ? sum + mouth(other) : sum, 0) +
                        springs.reduce((sum, spring) => lake.inside(spring.x, spring.z) > 0 ? sum + spring.flow : sum, 0);
                }
                let sum = reach.flow;
                for (const other of this.reaches) {
                    if (other.main === reach && !other.dry) {
                        const more = mouth(other);
                        reach.more.push([other.meets, more]); sum += more;
                    }
                }
                ends.set(reach, sum);
                return sum;
            };
            this.reaches.forEach(mouth);
        }

        /** @param {Reach} reach @param {number[][]} fords @returns {River} */
        river(reach, fords) {
            const { line, main } = reach;
            const at = main?.line[reach.meets];
            if (at) {
                line.push({ x: at.x, z: at.z, bed: Math.min(at.bed, line[line.length - 1]?.bed ?? at.bed) });
            }
            const /** @type {number[]} */ along = [];
            line.reduce((long, p, i) => {
                const before = line[i - 1] || p;
                return along[i] = long + Math.hypot(p.x - before.x, p.z - before.z);
            }, 0);
            const long = along[along.length - 1] || 1, count = Math.max(2, Math.round(long / STEP)), /** @type {Station[]} */ path = [];
            for (let k = 0, i = 0; k <= count; k++) {
                const far = k / count * long;
                while (i < line.length - 2 && (along[i + 1] ?? 0) < far) {
                    i++;
                }
                const a = line[i], b = line[i + 1];
                if (a && b) {
                    const t = clamp((far - (along[i] ?? 0)) / ((along[i + 1] ?? 0) - (along[i] ?? 0) || 1), 0, 1);
                    const flow = reach.more.reduce((sum, [from, more]) => i >= from ? sum + more : sum, reach.flow);
                    path.push({ x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), bed: lerp(a.bed, b.bed, t) + BED, prog: k / count, half: 6, width: reach.dry ? GORGE : Math.sqrt(flow) });
                }
            }
            const width = path[path.length - 1]?.width || 1;
            return {
                name: reach.name, dry: reach.dry, joins: main?.name || null, width, valley: VALLEY.reduce((base, more) => base + more * width), path,
                fords: fords.filter(([x = 0, z = 0]) => path.some((p) => Math.hypot(p.x - x, p.z - z) < FORD))
            };
        }
    }

    InselAdventure.WaterWays = WaterWays;
    InselAdventure.LightestFirst = LightestFirst;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = WaterWays;
    }
})(typeof window !== "undefined" ? window : globalThis);
