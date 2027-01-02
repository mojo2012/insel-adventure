/**
 * Insel Adventure - rivers in motion: rapids, steps and waterfalls.
 *
 * Takes the levels of RiverSurface and works out how the water gets from one
 * to the next: calm water stays flat up to a lip and drops over it, a chute
 * becomes a staircase of small falls between stones, and at a cliff the water
 * leaves the lip, flies in a parabola and slides on where it hits the rock.
 * WaterCourse.plan() is pure (plain arrays, no Three.js, own random numbers);
 * WaterCourse.create() turns the plan into meshes. All movement happens in
 * the shaders: a particle flies its short parabola over and over.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const clamp = InselAdventure.MathUtils.clamp, mix = InselAdventure.MathUtils.lerp;

    const STEP = 3;                              // metres between two stations of RiverSurface
    const G = 9.8, FILM = 0.14;
    const CALM = 1.1;                            // m/s; texture length of one second everywhere
    const LEDGE = 0.35, CLIFF = 1.9, HIGH = 2.4; // drop per station that makes a step or a fall, least height of a fall
    const BEYOND = 1.2, HALF = InselAdventure.RiverSurface.COLUMNS.slice(1).concat(BEYOND);   // the last one in the bank
    const ACROSS = HALF.map((c) => -c).reverse().concat(0, HALF), N = ACROSS.length;
    const CHUNK = 60;                            // stations per mesh

    /** @param {number} a @param {number} b @param {number} x */
    function smooth(a, b, x) {
        x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x);
    }
    /** Repeatable 0..1 from a place: the plan never touches the world's random numbers. */
    function hash(a, b) {
        const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s);
    }
    function wobble(x, seed) {
        const i = Math.floor(x), f = x - i; return mix(hash(i, seed), hash(i + 1, seed), f * f * (3 - 2 * f));
    }

    /**
     * Angles of the sun between which it reaches a place (0 sunrise, pi sunset);
     * the sun runs as in atmosphere.js.
     */
    function daylight(ground, x, y, z) {
        const steps = 14, half = Math.PI / 2, out = [];
        function open(angle) {
            const dx = Math.cos(angle), dy = Math.sin(angle) * 0.87, dz = 0.37;
            for (let d = 7; d < 520; d *= 1.55) {
                if (ground(x + dx * d, z + dz * d) > y + 1 + dy * d) {
                    return false;
                }
            }
            return true;
        }
        if (!open(half)) {
            return [9, -9];
        }
        for (let side = -1; side <= 1; side += 2) {
            let k;
            for (k = 1; k < steps && open(half + side * half * k / steps); k++) { /* on toward the horizon */ }
            out.push(k === steps ? half + side * 9 : half + side * half * (k - 0.5) / steps);
        }
        return out;
    }

    const UNDER = -0.15;                         // metres: so deep in the ground a sheet of water ends

    /** Water over land nobody dug: how deep it is in the middle, nothing at its edges (c = -1 and 1). @param {number} deep @param {number} c */
    function sheet(deep, c) {
        return Math.abs(c) > 1 ? UNDER : deep * (1 - c * c * c * c);
    }

    class Course {
        constructor(river, world) {
            /** @type {any[]} */ this.meshes;
            /** @type {any[]} */ this.stones;
            this.list = river.stations;
            this.world = world;
            this.meshes = [];
            this.falls = [];
            this.stones = [];
            this.light = [];
            this.tau = 0; this.foam = 0;
            this.shape();
            this.run();
        }
        get last() {
            return this.list.length - 1;
        }

        /** Widths without teeth, light, and the way the water passes each station. */
        shape() {
            const list = this.list, ground = this.world.ground, self = this;
            let i;
            list.forEach(function (p, i) {
                /* A pit in the river bed: the river crosses it on a sill of rock. */
                p.hollow = p.pool === null && p.floor < p.level - 2.5;
                ["left", "right"].forEach(function (side) {
                    let d = p[side].d;
                    for (let k = Math.max(0, i - 1); k <= Math.min(list.length - 1, i + 1); k++) {
                        if (!list[k][side].open) {
                            d = Math.max(d, Math.min(list[k][side].d, p[side].d + 3));
                        }
                    }
                    p[side].wide = p[side].open ? p[side].d : d;
                });
                const lake = p.lake;
                p.share = lake && lake.share ? lake.share(p.x, p.z) : lake ? smooth(lake.r * 0.80, lake.r * 0.97, Math.hypot(p.x - lake.x, p.z - lake.z)) : p.pool === 0 ? smooth(0, 5, self.last - i) : p.ends === undefined ? 1 : p.ends;
            });
            for (i = 0; i <= this.last; i += 3) {
                this.light[i] = daylight(ground, list[i].x, list[i].level, list[i].z);
            }
            /* Cliffs: neighbouring stations that all drop far. */
            for (i = 1; i <= this.last; i++) {
                const from = i;
                while (i <= this.last && this.drop(i) >= CLIFF) {
                    i++;
                }
                if (i === from) {
                    continue;
                }
                if (list[from - 1].level - list[i - 1].level >= HIGH) {
                    list[from - 1].cliff = i - 1;
                }
            }
        }
        drop(i) {
            return this.list[i - 1].level - this.list[i].level;
        }
        steepness(i) {
            const a = Math.max(0, i - 2), b = Math.min(this.last, i + 2); return (this.list[a].level - this.list[b].level) / ((b - a) * STEP);
        }
        lightAt(i) {
            return this.light[Math.floor(i / 3) * 3];
        }

        /** Point beside the course: s in stations (fractions allowed), off in metres to the right. */
        place(s, off) {
            const i = clamp(Math.floor(s), 0, this.last - 1), t = s - i, a = this.list[i], b = this.list[i + 1];
            const tx = mix(a.tx, b.tx, t), tz = mix(a.tz, b.tz, t);
            return { x: mix(a.x, b.x, t) - tz * off, z: mix(a.z, b.z, t) + tx * off, tx: tx, tz: tz };
        }
        levelAt(s) {
            const i = clamp(Math.floor(s), 0, this.last - 1); return mix(this.list[i].level, this.list[i + 1].level, s - i);
        }
        reach(s, side) {
            const i = clamp(Math.floor(s), 0, this.last - 1); return mix(this.list[i][side].wide, this.list[i + 1][side].wide, clamp(s - i, 0, 1));
        }
        offset(s, c) {
            const side = c < 0 ? "left" : "right", wide = this.reach(s, side);
            if (Math.abs(c) <= 1) {
                return c * wide;
            }
            return Math.sign(c) * (wide + (this.list[Math.round(clamp(s, 0, this.last))][side].open ? 0.8 : 1.6));
        }
        /** What carries the water: the ground, or the sill over a pit. */
        bed(s, off) {
            const p = this.place(s, off), h = this.world.ground(p.x, p.z), i = Math.round(clamp(s, 0, this.last));
            return this.list[i].hollow || this.list[Math.min(this.last, i + 1)].hollow ? Math.max(h, this.levelAt(s) - 0.3) : h;
        }

        /* ---------- Mesh rows ---------- */
        open(station) {
            this.mesh = { position: [], uv: [], aFlow: [], aSun: [], index: [], rows: 0, from: station, marks: [] };
            this.meshes.push(this.mesh);
        }
        vertex(x, y, z, u, tau, foam, fall, c, share, sun) {
            const m = this.mesh;
            m.position.push(x, y, z); m.uv.push(u, tau); m.aFlow.push(foam, fall, c, share); m.aSun.push(sun[0], sun[1]);
            return m.position.length / 3 - 1;
        }
        join(before, first, columns) {
            for (let k = 0; k < columns - 1; k++) {
                const a = before + k, b = first + k;
                this.mesh.index.push(a, a + 1, b, a + 1, b + 1, b);
            }
        }
        /** One line across the river; s, y and off may differ per column. */
        row(s, y, fall, off) {
            const first = this.mesh.position.length / 3, foam = this.foam, ground = this.world.ground;
            for (let k = 0; k < N; k++) {
                const c = ACROSS[k], at = typeof s === "number" ? s : s[k];
                let h = typeof y === "number" ? y : y[k];
                const o = off ? off[k] : this.offset(at, c), p = this.place(at, o), i = Math.round(clamp(at, 0, this.last)), st = this.list[i];
                const side = c < 0 ? st.left : st.right;
                let share = st.share;
                if (!off) {
                    const g = st.hollow ? -99 : ground(p.x, p.z);
                    if (st.sheet !== undefined && (c ? side.open : st.left.open && st.right.open)) {
                        h = Math.min(h, g + sheet(st.sheet, c));
                    } else if (side.open && c && !st.hollow) {
                        h = Math.min(h, g + (Math.abs(c) > 1 ? UNDER : FILM));
                    } else if (st.sheet === undefined && Math.abs(c) < 1 && g + 0.1 > h && g < this.levelAt(at) + 0.3) {
                        /* Down a chute the bed can rise above the next pool. */
                        h = g + 0.1;
                    }
                    /* Nothing holds the ribbon inside lake or sea: it blends in at its sides too. */
                    if (st.pool !== null && Math.abs(c) > 0.7 && g < st.level - 0.05) {
                        share *= Math.abs(c) >= 1 ? 0 : 0.6;
                    }
                    if (st.lake) {
                        h += 0.03;
                    } else if (st.pool === 0) {
                        h -= 0.02;
                    }
                }
                /* A wide chute runs in several arms with nearly dry rock between them. */
                const wide = smooth(9, 16, st.left.wide + st.right.wide) * smooth(0.10, 0.35, this.steepness(i)), arm = mix(1, smooth(0.28, 0.55, wobble(o * 0.27 + at * 0.13 + 50, 31)), wide);
                this.vertex(p.x, h, p.z, o, this.tau, foam * (0.62 + 0.5 * wobble(o * 0.3 + 40, Math.round(at / 3))) * mix(0.35, 1.1, arm), st.hollow ? Math.max(fall, 0.02) : fall,
                    Math.sign(c || 1) * Math.max(Math.abs(c), 0.97 * (1 - arm)), share, this.lightAt(i));
            }
            if (this.mesh.rows++) {
                this.join(this.mesh.end, first, N);
            }
            this.mesh.end = first;
        }
        /** Time passes and foam dissolves on the way. */
        flow(metres, speed) {
            this.tau += metres / speed * CALM;
            this.foam *= Math.exp(-metres / 7);
        }

        run() {
            this.open(0);
            this.row(0, this.list[0].level, 0);
            for (let i = 1; i <= this.last; i++) {
                if (this.list[i - 1].cliff) {
                    i = this.cliff(i - 1, this.list[i - 1].cliff); this.mesh.marks.push([i, this.mesh.index.length]); continue;
                }
                const d = this.drop(i);
                if (d >= LEDGE) {
                    /* A long chute would be a flight of stairs: some of its steps are twice as long. */
                    const next = i < this.last ? this.drop(i + 1) : 0, twice = next >= LEDGE && next < CLIFF && !this.list[i].cliff && d + next < 3.2 && !this.list[i].hollow && !this.list[i + 1].hollow && hash(i, 11) < 0.6;
                    if (twice) {
                        i++;
                    }
                    this.ledge(i, twice ? 2 : 1);
                } else {
                    /* A new course is narrow and winds through fresh ground: it needs finer rows. */
                    const rows = this.world.rows || 1, fast = CALM + Math.min(2.5, d * 7);
                    for (let n = 1; n < rows; n++) {
                        const s = i - 1 + n / rows;
                        this.flow(STEP / rows, fast); this.row(s, this.levelAt(s), 0); this.mesh.marks.push([s, this.mesh.index.length]);
                    }
                    this.flow(STEP / rows, fast);
                    const narrow = this.reach(i, "left") + this.reach(i, "right");
                    this.foam = Math.max(this.foam, clamp((d / STEP - 0.012) * 6, 0, 0.6), narrow < 5 ? 0.22 : 0);
                }
                this.row(i, this.list[i].level, 0);
                this.mesh.marks.push([i, this.mesh.index.length]);   // so much of it lies above station i
                if (this.mesh.rows > CHUNK * 1.5 || i % CHUNK === 0) {
                    this.open(i); this.row(i, this.list[i].level, 0);
                }
            }
            this.wetStones();
        }

        /** The water keeps flat up to an uneven lip and drops over it. */
        ledge(i, span) {
            const before = this.foam, L1 = this.list[i - span].level, L2 = this.list[i].level, d = L1 - L2, chute = i > span && this.drop(i - span) >= LEDGE;
            const lipY = L1 - d * (chute ? 0.22 + 0.10 * span : 0.10), height = lipY - L2, time = Math.sqrt(2 * height / G), self = this;
            const middle = 0.25 + 0.35 * hash(i, L1), lip = [], base = [], from = i - span;
            ACROSS.forEach(function (c, k) {
                const off = self.offset(i - span / 2, c), bent = wobble(off * 0.24 + i * 5.7, 3) * 0.7 + wobble(off * 0.7 + i * 3.1, 6) * 0.3;
                lip[k] = from + span * clamp(middle + 1.2 * (bent - 0.5), 0.08, 0.74);
                base[k] = Math.min(i - 0.04, lip[k] + time * (1.1 + 0.9 * hash(k, i)) / STEP);
            });
            function between(f) {
                return lip.map(function (l, k) {
                    return mix(l, base[k], f);
                });
            }
            const strength = clamp(d / 1.1, 0.35, 1), long = span * STEP;
            this.flow(middle * long * 0.6, 1.5);
            this.row(lip.map(function (l) {
                return mix(from, l, 0.6);
            }), mix(L1, lipY, 0.35), 0);
            this.flow(middle * long * 0.4, 2);
            this.foam = Math.max(before, 0.30 * strength);
            this.row(lip, lipY, 0.16 * strength);
            this.flow(time * 0.5, 1); this.row(between(0.5), lipY - height * 0.25, 0.62 * strength);
            this.flow(time * 0.3, 1); this.row(between(0.8), lipY - height * 0.64, 0.80 * strength);
            this.flow(time * 0.2, 1);
            this.foam = Math.max(this.foam, 0.45 + 0.45 * strength);
            this.row(base, L2, 0.25 * strength);
            this.flow((1 - middle) * long * 0.7, 1.6);

            if (d < 0.7) {
                if (hash(i, 5) < 0.6) {
                    this.sill(lip, lipY, 0.35);
                } return;
            }
            const paths = [];
            for (let k = 1; k < N - 1; k++) {
                const off = this.offset(lip[k], ACROSS[k]), a = this.place(lip[k], off), b = this.place(base[k], off);
                const vx = (b.x - a.x) / time, vz = (b.z - a.z) / time;
                paths.push({ off: off, points: [0, 0.5, 1].map(function (f) {
                    return { x: mix(a.x, b.x, f), y: lipY - height * f * f, z: mix(a.z, b.z, f), vx: vx, vy: -G * time * f, vz: vz, t: time * f };
                }) });
            }
            this.falls.push({ at: i, height: d, foot: L2, paths: paths, hits: [], light: this.lightAt(i) });
            this.sill(lip, lipY, 0.55);
        }

        /** Free fall down a cliff; returns the station where it lands. */
        cliff(top, foot) {
            const self = this, L1 = this.list[top].level, L2 = this.list[foot].level, height = L1 - L2, hits = [];
            const wideTop = Math.max(1.6, (this.reach(top, "left") + this.reach(top, "right")) / 2 * 0.62), middle = [];
            const wideFoot = Math.max(wideTop, Math.min(wideTop * 1.7, wideTop + height * 0.05));
            /* The bed below the lip is a groove: stay in it, but do not follow its every notch. */
            for (let i = top; i <= foot; i++) {
                middle.push((this.list[i].right.d - this.list[i].left.d) / 2 * 0.6);
            }
            function centre(s) {
                const a = clamp(s - top, 0, foot - top);
                let sum = 0, n = 0;
                for (let k = Math.floor(a) - 1; k <= Math.floor(a) + 2; k++) {
                    if (middle[k] !== undefined) {
                        sum += middle[k]; n++;
                    }
                }
                return sum / n;
            }
            /* One column of water: flies, hits the rock, slides, is thrown off again. */
            function trace(c, push, seed) {
                let s = 0, y = L1, v = (1.7 + 0.9 * hash(seed, top)) * (1 - 0.25 * c * c) * push, vy = 0, t = 0;
                const dt = 0.03, end = (foot - top) * STEP, points = [], offs = [];
                let rest = 0;
                function off() {
                    return centre(top + s / STEP) + c * mix(wideTop, wideFoot, clamp((L1 - y) / height, 0, 1)) + 0.5 * (wobble((L1 - y) * 0.16 + seed * 9, 4) - 0.5);
                }
                function keep() {
                    const o = off(), p = self.place(top + s / STEP, o);
                    points.push({ x: p.x, y: y, z: p.z, vx: p.tx * v, vy: vy, vz: p.tz * v, t: t }); offs.push(o);
                }
                keep();
                for (let n = 0; n < 900; n++) {
                    vy -= G * dt; s += v * dt; y += vy * dt; t += dt; rest -= dt;
                    if (s >= end) {
                        s = end; v = 0.01;
                    }
                    const floor = self.bed(top + s / STEP, off()) + 0.16;
                    if (y <= floor) {
                        const steep = clamp((floor - 0.16 - self.bed(top + (s + 0.5) / STEP, off())) / 0.5, 0.05, 6);
                        y = floor;
                        if (s >= end || steep < 0.9 && s > end * 0.5) {
                            keep(); break;
                        }
                        const fast = Math.min(15, Math.hypot(v, vy) * 0.86), l = Math.hypot(1, steep);
                        if (rest <= 0) {
                            hits.push({ x: points[points.length - 1].x, y: y, z: points[points.length - 1].z, speed: fast, height: L1 - y }); rest = 0.5;
                        }
                        v = fast / l + (0.5 + 1.5 * hash(seed, n)) * push; vy = -fast * steep / l;
                    }
                    if (s >= end && y <= L2 + 0.05) {
                        y = L2; keep(); break;
                    }
                    keep();
                }
                return { points: points, offs: offs };
            }
            /** The same number of rows for every column, evenly along the fall. */
            function resample(path, rows) {
                const p = path.points, length = [0], out = [];
                let k = 0;
                for (let i = 1; i < p.length; i++) {
                    length.push(length[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y, p[i].z - p[i - 1].z));
                }
                for (let r = 0; r <= rows; r++) {
                    const want = length[length.length - 1] * Math.pow(r / rows, 1.25);
                    while (k < p.length - 2 && length[k + 1] < want) {
                        k++;
                    }
                    const f = clamp((want - length[k]) / (length[k + 1] - length[k] || 1), 0, 1), a = p[k], b = p[k + 1];
                    out.push({ x: mix(a.x, b.x, f), y: mix(a.y, b.y, f), z: mix(a.z, b.z, f), t: mix(a.t, b.t, f), off: mix(path.offs[k], path.offs[k + 1], f) });
                }
                return out;
            }
            const rows = Math.round(clamp(height / 1.3, 6, 44)), sun = this.lightAt(top), started = this.tau;
            let longest = 0;
            const paths = [];
            function sheet(columns, push, loose, name) {
                const lines = columns.map(function (c, k) {
                    const path = trace(c, push, name + k); paths.push({ off: c, points: path.points });
                    return resample(path, rows);
                });
                for (let r = 0; r <= rows; r++) {
                    const first = self.mesh.position.length / 3, down = r / rows;
                    let age = 0;
                    lines.forEach(function (line) {
                        age += line[r].t / lines.length;
                    });
                    lines.forEach(function (line, k) {
                        const q = line[r], foam = mix(self.foam, 1, smooth(0, 0.2, down)), fall = loose ? 1 + loose * smooth(0.03, 0.4, down) : mix(0.2, 1, smooth(0, 0.35, down));
                        self.vertex(q.x, q.y, q.z, q.off, started + age * CALM, foam, fall, columns[k], loose ? smooth(0, 0.12, down) : 1, sun);
                    });
                    if (loose) {
                        if (r) {
                            self.join(first - columns.length, first, columns.length);
                        } continue;
                    }
                    self.join(self.mesh.end, first, N);
                    self.mesh.end = first; self.mesh.rows++;
                }
                if (!loose) {
                    longest = lines.reduce(function (sum, line) {
                        return sum + line[rows].t;
                    }, 0) / lines.length;
                }
            }
            /* Rock darkened by the spray, wider than the water. */
            const damp = [-1, -0.8, -0.5, -0.2, 0.2, 0.5, 0.8, 1];
            let first;
            const end = (foot - top) * STEP + Math.min(5, 1.5 + height * 0.1);
            for (let m = -0.6, line = 0; m <= end; m += 0.45, line++) {
                first = this.mesh.position.length / 3;
                for (let k = 0; k < damp.length; k++) {
                    const o = centre(top + m / STEP) + damp[k] * (wideFoot * 1.5 + 1.2), p = this.place(top + m / STEP, o);
                    this.vertex(p.x, this.world.ground(p.x, p.z) + 0.07, p.z, o, m * 2, 0, -2, damp[k], smooth(-0.6, 0.8, m) * (1 - smooth(end - 4, end, m)), sun);
                }
                if (line) {
                    this.join(first - damp.length, first, damp.length);
                }
            }
            sheet([-0.95, -0.6, -0.2, 0.2, 0.6, 0.95], 1.45, 0.55, 21);
            if (height > 9) {
                sheet([-0.7, -0.35, 0, 0.35, 0.7], 1.95, 1, 47);
            }
            sheet(ACROSS.map(function (c) {
                return c / 1.2;
            }), 1, 0, 3);
            this.tau = started + longest * CALM;
            this.foam = 1;
            this.row(foot, L2, 0.1);
            this.falls.push({ at: foot, height: height, foot: L2, paths: paths, hits: hits, light: sun, cliff: true });

            /* Broken rock at the foot. */
            for (let n = 0; n < 9; n++) {
                const o = centre(foot) + (hash(n, top) - 0.5) * 3.2 * wideFoot;
                this.stone(foot + 0.1 + hash(n, 2) * 1.5, o, 0.5 + 0.9 * hash(n, 7) * Math.min(1, height / 14), null);
            }
            return foot;
        }

        /* ---------- Stones ---------- */
        /** top: how high it has to come up; null = lies on the ground. */
        stone(s, off, size, top) {
            if (s < 0 || s > this.last) {
                return null;
            }
            const p = this.place(s, off), g = this.world.ground(p.x, p.z), n = this.stones.length;
            if (this.list[Math.round(s)].hollow || this.world.free && !this.world.free(p.x, p.z, size)) {
                return null;
            }
            /* None stuck to a rock wall. */
            if (Math.hypot(this.world.ground(p.x + 0.7, p.z) - g, this.world.ground(p.x, p.z + 0.7) - g) > 0.8) {
                return null;
            }
            const tall = top === null ? size * 0.75 : Math.max(size * 0.55, (top - g) * 0.62);
            if (tall > size * 1.7) {
                return null;
            }
            const stone = { x: p.x, z: p.z, y: g + (top === null ? tall * 0.35 : Math.min(tall * 0.6, top - g - tall * 0.8)), sx: size * (0.85 + 0.4 * hash(n, p.x)), sy: tall, sz: size * (0.85 + 0.4 * hash(n, p.z)), turn: hash(p.x, p.z) * 6.28, tilt: (hash(p.z, n) - 0.5) * 0.5, s: s, off: off, size: size };
            this.stones.push(stone);
            return stone;
        }
        /** Stones that hold back a step; the water parts around them. */
        sill(lip, lipY, chance) {
            const from = this.offset(lip[1], -1), to = this.offset(lip[N - 2], 1);
            let n = 0;
            for (let off = from; off <= to; off += 0.9 + 1.3 * hash(off, lip[3])) {
                const shore = off - from < 0.8 || to - off < 0.8, k = clamp((off - from) / (to - from), 0, 1) * (N - 3) + 1, i = Math.floor(k), f = k - i;
                if (hash(off, lipY) > (shore ? 0.9 : chance) || n++ > 9) {
                    continue;
                }
                this.stone(mix(lip[i], lip[Math.min(N - 1, i + 1)], f) + 0.06, off, 0.35 + 0.6 * hash(lipY, off), lipY + 0.05 + 0.34 * hash(off, 9));
            }
        }
        /** Single stones in the quiet stretches, and foam behind all that break the surface. */
        wetStones() {
            for (let i = 6; i < this.last - 8; i++) {
                const p = this.list[i];
                if (p.pool !== null || p.lake || hash(p.x, p.z) > 0.17) {
                    continue;
                }
                const side = hash(p.z, 3) < 0.5 ? "left" : "right", size = 0.45 + 0.75 * Math.pow(hash(p.x, 8), 2);
                /* Mostly near the shore, where the river leaves them. */
                this.stone(i, (side === "left" ? -1 : 1) * p[side].d * (0.35 + 0.6 * hash(p.z, 4)), size, p.level + 0.12 + 0.35 * hash(p.x, 5));
            }
            this.stones.forEach((q) => {
                const i = Math.round(q.s), p = this.list[i];
                if (i >= this.last || p.share < 1 || q.y + q.sy * 0.85 < p.level || p.level - this.world.ground(q.x, q.z) < 0.12 || Math.abs(this.drop(Math.min(this.last, i + 1))) > LEDGE) {
                    return;
                }
                this.wake(q, p.level + 0.015, i);
            });
        }
        /** A patch of foam around a stone, drawn out downstream. */
        wake(q, y, i) {
            const mesh = this.meshes.filter(function (m) {
                    return m.from <= i;
                }).pop(), keep = this.mesh, long = [-1.7, -1.05, -0.3, 0.8, 2.2, 4.2], wide = [-1.9, -1.05, 0, 1.05, 1.9];
            this.mesh = mesh;
            const sun = this.lightAt(i), self = this, r = Math.max(q.sx, q.sz);
            long.forEach(function (a, row) {
                const first = mesh.position.length / 3;
                wide.forEach(function (b) {
                    const spread = b * (1 + Math.max(0, a) * 0.10), p = self.place(q.s + a * r / STEP, q.off + spread * r);
                    const foam = Math.abs(b) > 1.5 || row === 0 || row === long.length - 1 ? 0 : [0, 0.55, 0.62, 0.62, 0.40, 0][row] * (b === 0 && a > 0.5 ? 0.75 : 1);
                    self.vertex(p.x, y, p.z, q.off + spread * r, q.s * STEP + a * r, foam, -1, 0, 1, sun);
                });
                if (row) {
                    self.join(first - wide.length, first, wide.length);
                }
            });
            this.mesh = keep;
        }
    }

    /**
     * rivers: RiverSurface.rivers; world: { ground(x, z), free(x, z, r) - may a
     * stone lie here? }. Returns { meshes [{ position, uv, aFlow, aSun, index }],
     * sites [falls near each other], stones, sills [rock under a river] }.
     */
    function plan(rivers, world) {
        const out = { meshes: /** @type {any[]} */ ([]), sites: /** @type {any[]} */ ([]), stones: /** @type {any[]} */ ([]), sills: /** @type {any[]} */ ([]) };
        rivers.forEach(function (river) {
            if (river.stations.length < 3) {
                return;
            }
            const course = new Course(river, world);
            let site = null;
            out.meshes = out.meshes.concat(course.meshes);
            out.stones = out.stones.concat(course.stones);
            course.falls.forEach(function (fall) {
                /* One mesh of particles for falls close together, a high fall has its own. */
                if (!site || fall.cliff || site.cliff || fall.at - site.from > 14) {
                    site = { from: fall.at, falls: [], cliff: !!fall.cliff, light: fall.light };
                    out.sites.push(site);
                }
                site.falls.push(fall);
            });
            out.sills = out.sills.concat(sills(course));
        });
        out.sites.forEach(function (site) {
            let x = 0, y = 0, z = 0;
            const n = site.falls.length;
            site.falls.forEach(function (f) {
                const p = f.paths[f.paths.length >> 1].points, q = p[p.length - 1]; x += q.x / n; y += f.foot / n; z += q.z / n;
            });
            site.x = x; site.y = y; site.z = z;
            site.height = site.falls.reduce(function (h, f) {
                return Math.max(h, f.height);
            }, 0);
        });
        return out;
    }

    /** Runs of stations over a pit: [{ x, y, z, half }], the rock the river crosses it on. */
    function sills(course) {
        const out = [];
        let run = null;
        course.list.forEach(function (p, i) {
            if (!p.hollow) {
                if (run) {
                    run.push(rim(i));
                } run = null; return;
            }
            if (!run) {
                run = [rim(Math.max(0, i - 1))]; out.push(run);
            }
            run.push(rim(i));
        });
        function rim(i) {
            const p = course.list[i];
            return { x: p.x, z: p.z, tx: p.tx, tz: p.tz, y: Math.min(p.level, i ? Infinity : p.level), left: p.left.wide, right: p.right.wide };
        }
        return out;
    }

    /**
     * Particles of a site, most important first: [x, y, z, phase], [vx, vy, vz,
     * life], [size, kind, seed, opacity]; kind 0 drop, 1 mist. budget: how many.
     */
    function particles(site, ground, budget) {
        const from = [], velocity = [], look = [], order = [];
        let total = 0;
        const seed = Math.round(site.x * 3 + site.z);
        let n = 0;
        function r() {
            return hash(++n, seed);
        }
        site.falls.forEach(function (f) {
            total += Math.pow(f.height, 0.8) * (f.cliff ? 1.6 : 1);
        });
        function add(p, vx, vy, vz, life, size, kind, opacity) {
            from.push(p.x, p.y, p.z, r()); velocity.push(vx, vy, vz, life); look.push(size, kind, r(), opacity);
        }
        /** Seconds until a drop is in the ground or back in the pool. */
        function flight(p, vx, vy, vz, level, most) {
            for (let t = 0.1; t < most; t += 0.06) {
                const y = p.y + vy * t - G / 2 * t * t;
                if (y < level - 0.05 || y < ground(p.x + vx * t, p.z + vz * t) - 0.1) {
                    return t;
                }
            }
            return most;
        }
        site.falls.forEach(function (f) {
            const mine = budget * Math.pow(f.height, 0.8) * (f.cliff ? 1.6 : 1) / total;
            let k;
            const big = clamp(f.height / 20, 0, 1);
            const feet = f.paths.map(function (path) {
                    return path.points[path.points.length - 1];
                }), ahead = feet[feet.length >> 1];
            let l = Math.hypot(ahead.vx, ahead.vz) || 1;
            const first = f.paths[f.paths.length >> 1].points[0];
            let dx = first.vx, dz = first.vz;
            l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
            const low = f.hits.filter(function (h) {
                return h.height > f.height * 0.45;
            });
            const mist = Math.round(mine * (f.cliff ? 0.09 : 0.07)), splash = Math.round(mine * (f.cliff ? 0.30 : 0.62));
            for (k = 0; k < mist; k++) {
                const hit = low.length && r() < 0.35 ? low[Math.floor(r() * low.length)] : feet[Math.floor(r() * feet.length)], out = 0.3 + r() * (0.8 + 2.2 * big);
                add({ x: hit.x + (r() - 0.5) * 2, y: hit.y + 0.25 + r() * (0.3 + 2.5 * big), z: hit.z + (r() - 0.5) * 2 }, dx * out + (r() - 0.5) * 0.6, 0.15 + r() * (0.25 + 0.9 * big), dz * out + (r() - 0.5) * 0.6,
                    2 + r() * 2 + 3 * big, 0.35 + 0.3 * r() + (1 + 1.6 * r()) * big, 1, f.cliff ? 0.10 : 0.07);
            }
            for (k = 0; k < splash; k++) {
                const foot = f.hits.length && r() < 0.3 ? f.hits[Math.floor(r() * f.hits.length)] : feet[Math.floor(r() * feet.length)], up = 0.8 + r() * (1.3 + 3.2 * big), side = (r() - 0.5) * (1.2 + 3 * big), fwd = (r() * 1.1 - 0.15) * (1 + 2.4 * big);
                const p = { x: foot.x, y: foot.y + 0.05, z: foot.z }, vx = dx * fwd - dz * side, vz = dz * fwd + dx * side;
                add(p, vx, up, vz, flight(p, vx, up, vz, f.foot, 1.6), 0.007 + 0.010 * r() + 0.007 * big, 0, 0.75);
            }
            for (k = mist + splash; k < mine; k++) {
                const path = f.paths[Math.floor(r() * f.paths.length)].points, q = path[Math.floor(Math.pow(r(), 0.8) * (path.length - 1))], loose = 0.5 + 0.9 * big;
                const ax = q.vx + dx * r() * loose + (r() - 0.5) * loose, az = q.vz + dz * r() * loose + (r() - 0.5) * loose, start = { x: q.x + (r() - 0.5) * 0.5, y: q.y, z: q.z + (r() - 0.5) * 0.5 };
                add(start, ax, q.vy, az, flight(start, ax, q.vy, az, f.foot, 1.3), 0.006 + 0.010 * r() + 0.006 * big, 0, 0.7);
            }
        });
        /* Any beginning of the list has to be a fair sample: far away only that is drawn. */
        for (let i = 0; i < from.length / 4; i++) {
            order.push(i);
        }
        order.sort(function (a, b) {
            return hash(a, 17) - hash(b, 17);
        });
        function sorted(data) {
            const out = new Float32Array(data.length);
            order.forEach(function (from, to) {
                for (let k = 0; k < 4; k++) {
                    out[to * 4 + k] = data[from * 4 + k];
                }
            });
            return out;
        }
        return { count: order.length, aFrom: sorted(from), aVelocity: sorted(velocity), aLook: sorted(look) };
    }

    /* ---------- Presentation ---------- */
    const SPRAY_VERTEX = [
        "#include <fog_pars_vertex>",
        "attribute vec4 aFrom, aVelocity, aLook;",
        "uniform float uTime, uSunlit, uPixel; uniform vec2 uWind;",
        "varying vec2 vAt; varying vec3 vLook;",
        "void main() {",
        "  float life = aVelocity.w, age = fract(aFrom.w + uTime / life), t = age * life, mist = aLook.y;",
        "  vec3 p = aFrom.xyz + aVelocity.xyz * (mist > 0.5 ? (1.0 - exp(-t * 0.8)) / 0.8 : t);",
        "  vec3 v = aVelocity.xyz;",
        "  if (mist > 0.5) p.xz += uWind * t * (0.10 + 0.10 * age); else { v.y -= 9.8 * t; p.y -= 4.9 * t * t; }",
        "  vec4 mvPosition = viewMatrix * vec4(p, 1.0);",
        "  float dist = max(-mvPosition.z, 0.01), size = aLook.x, seen = 1.0;",
        "  vec2 axis = vec2(0.0, 1.0); float stretch = 1.0;",
        "  if (mist > 0.5) {",
        "    size *= 0.6 + 1.9 * age;",
        "    float turn = aLook.z * 6.28; axis = vec2(cos(turn), sin(turn));",
        "    seen = smoothstep(0.0, 0.18, age) * (1.0 - age) * smoothstep(size * 1.2 + 0.5, size * 3.0 + 2.0, dist);",
        "  } else {",
        "    /* As long as it flies in a short exposure; never thinner than a pixel, but fainter instead. */",
        "    vec3 seenV = (viewMatrix * vec4(v, 0.0)).xyz;",
        "    float speed = length(seenV.xy); axis = speed > 0.01 ? seenV.xy / speed : axis;",
        "    float wide = max(size, dist * uPixel);",
        "    seen = min(1.0, size / wide * 1.8) * smoothstep(0.0, 0.06, age) * (1.0 - smoothstep(0.8, 1.0, age)) * smoothstep(0.5, 1.4, dist);",
        "    stretch = 1.0 + speed * 0.022 / wide; size = wide;",
        "  }",
        "  vAt = position.xy;",
        "  mvPosition.xy += axis * position.y * size * stretch + vec2(axis.y, -axis.x) * position.x * size;",
        "  vLook = vec3(mist, aLook.w * seen, aLook.z);",
        "  gl_Position = seen > 0.004 ? projectionMatrix * mvPosition : vec4(2.0, 2.0, 2.0, 1.0);",
        "#include <fog_vertex>",
        "}"
    ].join("\n");
    const SPRAY_FRAGMENT = [
        "#include <fog_pars_fragment>",
        "uniform vec3 uSunDir, uSunColor, uAmbient; uniform float uSunlit; uniform sampler2D uLace;",
        "varying vec2 vAt; varying vec3 vLook;",
        "void main() {",
        "  float edge = 1.0 - dot(vAt, vAt);",
        "  if (edge <= 0.0) discard;",
        "  float a = vLook.y * (vLook.x > 0.5 ? edge * edge * (0.35 + 1.3 * smoothstep(0.25, 0.75, texture2D(uLace, vAt * 0.10 + vLook.z * 7.0).a)) : smoothstep(0.0, 0.6, edge));",
        "  /* Spray against the sun lights up. */",
        "  vec3 dir = normalize((vec4(vFogView, 0.0) * viewMatrix).xyz);",
        "  float through = pow(max(dot(dir, normalize(uSunDir)), 0.0), 6.0);",
        "  vec3 col = uAmbient * 0.56 + uSunColor * uSunlit * (0.06 + 0.20 * max(uSunDir.y, 0.0) + 0.16 * through);",
        "  gl_FragColor = vec4(col, a);",
        "#include <tonemapping_fragment>",
        "#include <colorspace_fragment>",
        "}"
    ].join("\n");

    /** Drops and mist for one site (before the number of sites is weighed in). */
    function budget(site, quality) {
        return Math.round((site.cliff ? clamp(130 + site.height * 14, 160, 900) : Math.min(260, 70 * site.falls.length)) * ({ low: 0.22, medium: 0.55, high: 1 }[quality] || 1));
    }

    /**
     * options: { water (WaterMaterial.create), ground, quality(), reducedMotion,
     * wind (uniform { value: Vector2 }), rockMaterial, stream: over dug ground,
     * which only options.ground knows, above(x, z): level of the river it comes out of }. Returns { group, plan, reveal(station):
     * draw it only so far, update(seconds, camera, atmosphere), dispose() }.
     */
    function create(THREE, planned, options) {
        const group = new THREE.Group(), geometryOf = InselAdventure.MeshTools.bufferGeometry, light = options.water.river.uniforms;
        let reached = Infinity;
        const own = [];
        planned.meshes.forEach(function (data) {
            const values = { position: data.position, uv: data.uv, aFlow: data.aFlow, aSun: data.aSun }, sizes = { aFlow: 4, aSun: 2 };
            if (options.stream) {
                values.aDepth = []; sizes.aDepth = 2;
                for (let i = 0; i < data.position.length; i += 3) {
                    const x = data.position[i], z = data.position[i + 2];
                    values.aDepth.push(data.position[i + 1] - options.ground(x, z), options.above(x, z));
                }
            }
            const mesh = new THREE.Mesh(geometryOf(THREE, values, data.index, sizes), options.stream ? options.water.stream : options.water.river);
            own.push({ mesh: mesh, marks: data.marks });
            mesh.renderOrder = 3;
            group.add(mesh);
        });
        planned.sills.forEach(function (run) {
            const mesh = new THREE.Mesh(sillGeometry(THREE, run), options.rockMaterial);
            mesh.castShadow = mesh.receiveShadow = true;
            group.add(mesh);
        });
        const corner = new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3), pixel = { value: 0.001 };
        let level = options.quality();
        const sites = planned.sites.map(function (site) {
            const data = particles(site, options.ground, budget(site, "high")), geometry = new THREE.InstancedBufferGeometry();
            geometry.setAttribute("position", corner);
            geometry.setIndex([0, 1, 2, 0, 2, 3]);
            ["aFrom", "aVelocity", "aLook"].forEach(function (name) {
                geometry.setAttribute(name, new THREE.InstancedBufferAttribute(data[name], 4));
            });
            geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(site.x, site.y + site.height / 2, site.z), 24 + site.height);
            const material = new THREE.ShaderMaterial({
                transparent: true, depthWrite: false, fog: true, vertexShader: SPRAY_VERTEX, fragmentShader: SPRAY_FRAGMENT,
                uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uSunlit: { value: 1 } }])
            });
            material.uniforms.uWind = options.wind; material.uniforms.uLace = light.uLace; material.uniforms.uPixel = pixel;
            ["uSunDir", "uSunColor", "uAmbient"].forEach(function (name) {
                material.uniforms[name] = light[name];
            });
            const mesh = new THREE.Mesh(geometry, material);
            mesh.renderOrder = 5;
            mesh.visible = false;
            group.add(mesh);
            return { site: site, mesh: mesh, count: data.count, far: site.cliff ? clamp(110 + site.height * 5, 120, 380) : 75 };
        });
        /** Nothing here depends on the number of particles; called once per frame. */
        function update(seconds, camera, screenHeight) {
            const at = camera.position, angle = light.uSunAngle.value;
            level = options.quality();
            pixel.value = Math.tan(camera.fov * Math.PI / 360) / Math.max(1, screenHeight) * 0.9;
            sites.forEach(function (s) {
                const d = Math.hypot(at.x - s.site.x, at.y - s.site.y, at.z - s.site.z);
                s.mesh.visible = d < s.far && s.site.from <= reached;
                if (!s.mesh.visible) {
                    return;
                }
                const u = s.mesh.material.uniforms, lit = s.site.light;
                u.uTime.value = seconds * (options.reducedMotion ? 0.45 : 1);
                u.uSunlit.value = smooth(lit[0] - 0.05, lit[0] + 0.05, angle) * (1 - smooth(lit[1] - 0.05, lit[1] + 0.05, angle));
                s.mesh.geometry.instanceCount = Math.ceil(Math.min(s.count, budget(s.site, level)) * (options.reducedMotion ? 0.5 : 1) * clamp(1.6 * (1 - d / s.far), 0, 1));
            });
        }
        function reveal(station) {
            if (station === reached) {
                return;
            }
            reached = station;
            own.forEach(function (o) {
                let count = 0;
                o.marks.forEach(function (mark) {
                    if (mark[0] <= station) {
                        count = mark[1];
                    }
                });
                o.mesh.geometry.setDrawRange(0, station === Infinity ? Infinity : count);
            });
        }
        function dispose() {
            group.children.forEach(function (mesh) {
                mesh.geometry.dispose();
            });
            sites.forEach(function (s) {
                s.mesh.material.dispose();
            });
        }
        return { group: group, plan: planned, sites: sites, wind: options.wind.value, reveal: reveal, update: update, dispose: dispose };
    }

    /** A rough slab of rock from rim to rim, hollowed where the river runs. */
    function sillGeometry(THREE, run) {
        const pos = [], index = [], ring = [[-1, -0.35], [-1, 0.12], [-0.72, 0.30], [-0.55, -0.32], [0, -0.45], [0.55, -0.32], [0.72, 0.30], [1, 0.12], [1, -0.35], [0.62, -1], [-0.62, -1]], n = ring.length;
        run.forEach(function (p, i) {
            const end = i === 0 || i === run.length - 1;
            ring.forEach(function (q, k) {
                const wide = (q[0] < 0 ? p.left : p.right) + 1.4, rough = (hash(i * 13 + k, p.x) - 0.5);
                const off = q[0] * wide * (1 + rough * 0.25), y = p.y + (q[1] < -0.9 ? -(end ? 1.6 : 2.6) + rough : q[1] * (end && q[1] > 0 ? 0 : 1) + rough * 0.15), along = rough * 0.5;
                pos.push(p.x - p.tz * off + p.tx * along, y, p.z + p.tx * off + p.tz * along);
            });
            if (!i) {
                return;
            }
            for (let k = 0; k < n; k++) {
                const a = (i - 1) * n + k, b = (i - 1) * n + (k + 1) % n;
                index.push(a, b, a + n, b, b + n, a + n);
            }
        });
        const geometry = InselAdventure.MeshTools.bufferGeometry(THREE, { position: pos }, index).toNonIndexed();
        geometry.computeVertexNormals();
        const uv = [];
        for (let i = 0; i < geometry.attributes.position.count; i++) {
            uv.push(geometry.attributes.position.getX(i) * 0.3, geometry.attributes.position.getY(i) * 0.3 + geometry.attributes.position.getZ(i) * 0.3);
        }
        geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
        return geometry;
    }

    InselAdventure.WaterCourse = { plan: plan, particles: particles, daylight: daylight, budget: budget, create: create, COLUMNS: N };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.WaterCourse;
    }
})(typeof window !== "undefined" ? window : globalThis);
