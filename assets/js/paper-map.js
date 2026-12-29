/*
 * The island map as somebody in 1900 would have drawn it: ink on paper.
 *
 * MapView   turns world metres into map pixels and back: fit, move, zoom.
 * PaperMap  measures the island once (coast, contours, woods) and paints any
 *           section of it. Painting is a generator that rests every few
 *           milliseconds, so a finer picture can be made while the game runs.
 *
 * The canvas stays transparent; the paper lies behind it (assets/ui/map.webp).
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const clamp = InselAdventure.MathUtils.clamp, random = InselAdventure.SeededRandom.source;
    const INK = "#2a1b0f", RED = "#9a2418", WATER = "#2f4f58", HALO = "rgba(200,182,138,.8)", FILL = "rgba(206,187,142,.95)";
    const HAND = '"La Belle Aurore", "Segoe Script", cursive';

    /** A section of the world on w x h pixels: x, z is its centre, s pixels per metre. */
    class MapView {
        constructor(w, h, x, z, s) {
            this.w = w; this.h = h; this.x = x; this.z = z; this.s = s;
        }
        px(x) {
            return this.w / 2 + (x - this.x) * this.s;
        }
        py(z) {
            return this.h / 2 + (z - this.z) * this.s;
        }
        worldAt(px, py) {
            return { x: this.x + (px - this.w / 2) / this.s, z: this.z + (py - this.h / 2) / this.s };
        }
        same(o) {
            return !!o && o.w === this.w && o.h === this.h && o.s === this.s && o.x === this.x && o.z === this.z;
        }
        /** The whole of bounds inside the margins (pixels: left, top, right, bottom). */
        static fit(w, h, bounds, margins) {
            const m = margins || [0, 0, 0, 0], roomW = Math.max(40, w - m[0] - m[2]), roomH = Math.max(40, h - m[1] - m[3]);
            const s = Math.min(roomW / (bounds.x1 - bounds.x0), roomH / (bounds.z1 - bounds.z0));
            return new MapView(w, h, (bounds.x0 + bounds.x1) / 2 - (m[0] - m[2]) / 2 / s, (bounds.z0 + bounds.z1) / 2 - (m[1] - m[3]) / 2 / s, s);
        }
        /** Zoomed so that the point under the pointer stays there. */
        zoomed(factor, px, py, smallest, largest) {
            const s = clamp(this.s * factor, smallest, largest), at = this.worldAt(px, py);
            return new MapView(this.w, this.h, at.x - (px - this.w / 2) / s, at.z - (py - this.h / 2) / s, s);
        }
        moved(dx, dy) {
            return new MapView(this.w, this.h, this.x - dx / this.s, this.z - dy / this.s, this.s);
        }
        /** Keeps the island in the picture. */
        kept(bounds) {
            return new MapView(this.w, this.h, clamp(this.x, bounds.x0, bounds.x1), clamp(this.z, bounds.z0, bounds.z1), this.s);
        }
    }

    /** Lines where the grid has the value level, as lists of [column, row]. */
    function contour(a, N, level) {
        const links = new Map(), at = new Map(), lines = [];
        function link(k1, p1, k2, p2) {
            at.set(k1, p1); at.set(k2, p2);
            if (links.has(k1)) {
                links.get(k1).push(k2);
            } else {
                links.set(k1, [k2]);
            }
            if (links.has(k2)) {
                links.get(k2).push(k1);
            } else {
                links.set(k2, [k1]);
            }
        }
        /* Edges of a cell: 0 top, 1 right, 2 bottom, 3 left. */
        const CASES = [null, [3, 0], [0, 1], [3, 1], [1, 2], [3, 0, 1, 2], [0, 2], [3, 2], [2, 3], [2, 0], [0, 1, 2, 3], [2, 1], [1, 3], [1, 0], [0, 3], null];
        for (let j = 0; j < N - 1; j++) {
            for (let i = 0; i < N - 1; i++) {
                const c = j * N + i, v0 = a[c] - level, v1 = a[c + 1] - level, v2 = a[c + N + 1] - level, v3 = a[c + N] - level;
                const turns = CASES[(v0 > 0 ? 1 : 0) + (v1 > 0 ? 2 : 0) + (v2 > 0 ? 4 : 0) + (v3 > 0 ? 8 : 0)];
                if (!turns) {
                    continue;
                }
                const edge = function (e) {
                    return e === 0 ? [c * 2, [i + v0 / (v0 - v1), j]] : e === 1 ? [(c + 1) * 2 + 1, [i + 1, j + v1 / (v1 - v2)]]
                        : e === 2 ? [(c + N) * 2, [i + v3 / (v3 - v2), j + 1]] : [c * 2 + 1, [i, j + v0 / (v0 - v3)]];
                };
                for (let k = 0; k < turns.length; k += 2) {
                    const from = edge(turns[k]), to = edge(turns[k + 1]); link(from[0], from[1], to[0], to[1]);
                }
            }
        }
        const used = new Set();
        links.forEach(function (_, first) {
            if (used.has(first)) {
                return;
            }
            used.add(first);
            const /** @type {any[][]} */ halves = [[], []];
            halves.forEach(function (half) {
                for (let k = first; ;) {
                    k = links.get(k).find(function (q) {
                        return !used.has(q);
                    });
                    if (k === undefined) {
                        break;
                    }
                    used.add(k); half.push(k);
                }
            });
            const line = halves[1].reverse().concat(first, halves[0]);
            if (line.length < 6) {
                return;
            }
            if (links.get(line[0]).indexOf(line[line.length - 1]) >= 0) {
                line.push(line[0]);
            }
            lines.push(line.map(function (q) {
                return at.get(q);
            }));
        });
        return lines;
    }

    function blur(a, N, times) {
        for (let t = 0; t < times; t++) {
            const b = new Float32Array(a.length);
            for (let j = 0; j < N; j++) {
                for (let i = 0; i < N; i++) {
                    const c = j * N + i;
                    b[c] = (a[c] * 4 + a[i ? c - 1 : c] + a[i < N - 1 ? c + 1 : c] + a[j ? c - N : c] + a[j < N - 1 ? c + N : c]) / 8;
                }
            }
            a = b;
        }
        return a;
    }
    /** Distance in cells to the nearest cell that is 0; every other one starts huge. */
    function distances(F, N) {
        function take(c, from, far) {
            if (F[from] + far < F[c]) {
                F[c] = F[from] + far;
            }
        }
        let i, j, c;
        for (j = 0; j < N; j++) {
            for (i = 0; i < N; i++) {
                c = j * N + i;
                if (i) {
                    take(c, c - 1, 1);
                }
                if (j) {
                    take(c, c - N, 1); if (i) {
                        take(c, c - N - 1, 1.41);
                    } if (i < N - 1) {
                        take(c, c - N + 1, 1.41);
                    }
                }
            }
        }
        for (j = N - 1; j >= 0; j--) {
            for (i = N - 1; i >= 0; i--) {
                c = j * N + i;
                if (i < N - 1) {
                    take(c, c + 1, 1);
                }
                if (j < N - 1) {
                    take(c, c + N, 1); if (i < N - 1) {
                        take(c, c + N + 1, 1.41);
                    } if (i) {
                        take(c, c + N - 1, 1.41);
                    }
                }
            }
        }
        return F;
    }

    /* Symbols, about 16 pixels high, drawn around 0, 0. */
    function pen(cx) {
        return {
            shape: function (points, fill, width) {
                cx.beginPath();
                points.forEach(function (p, i) {
                    if (i) {
                        cx.lineTo(p[0], p[1]);
                    } else {
                        cx.moveTo(p[0], p[1]);
                    }
                });
                cx.closePath(); cx.fillStyle = fill || FILL; cx.fill(); cx.lineWidth = width || 1; cx.stroke();
            },
            lines: function (width, list) {
                cx.lineWidth = width; cx.beginPath();
                list.forEach(function (l) {
                    cx.moveTo(l[0], l[1]); cx.lineTo(l[2], l[3]);
                });
                cx.stroke();
            }
        };
    }
    const SYMBOLS = {
        volcano: function (cx, p) {
            cx.scale(1.4, 1.4);
            p.shape([[-17, 11], [-9, 0], [-5, -8], [-2.5, -6.6], [1, -7.4], [4.5, -8], [9, 0], [17, 11]]);
            const strokes = [];
            let i;
            for (i = 0; i < 13; i++) {
                strokes.push([-4 + i * 0.7 + (i > 6 ? 1 : 0), -5.6, -12 + i * 2.17, 9 - i * 7 % 4]);
            }
            for (i = 0; i < 9; i++) {
                strokes.push([4 + i * 0.5, -6 + i * 0.6, 6 + i * 1.15, 1 + i * 1.1]);
            }
            p.lines(0.7, strokes);
            cx.lineWidth = 0.9; cx.beginPath();
            cx.moveTo(0, -9); cx.bezierCurveTo(-5, -14, 5, -15, 1, -20); cx.bezierCurveTo(-2, -24, 6, -26, 9, -24);
            cx.moveTo(3, -9); cx.bezierCurveTo(0, -13, 8, -15, 5, -19); cx.bezierCurveTo(4, -22, 9, -23, 12, -21);
            cx.stroke();
        },
        light: function (_cx, p) {
            p.shape([[-2.6, 7], [-1.6, -5], [1.6, -5], [2.6, 7]]);
            p.shape([[-2.4, -5], [-2.4, -8.4], [2.4, -8.4], [2.4, -5]], INK);
            p.shape([[-2.8, -8.4], [0, -11.5], [2.8, -8.4]]);
            p.lines(0.8, [[-5, -7, -9, -9], [-5, -6, -9, -5], [5, -7, 9, -9], [5, -6, 9, -5], [-2, 1, 2, 1], [-2.3, 4, 2.3, 4]]);
        },
        temple: function (cx, p) {
            p.shape([[-10, 6], [-10, 3], [-7, 3], [-7, 0], [-4.5, 0], [-4.5, -3], [4.5, -3], [4.5, 0], [7, 0], [7, 3], [10, 3], [10, 6]]);
            p.shape([[-3, -3], [-3, -7], [3, -7], [3, -3]]);
            cx.fillStyle = INK; cx.fillRect(-1, -6, 2, 3);
            p.lines(0.7, [[-1.4, -2, -2.6, 6], [1.4, -2, 2.6, 6]]);
        },
        village: function (cx, p) {
            [[-7, 1], [2, -3], [5, 4]].forEach(function (at) {
                cx.save(); cx.translate(at[0], at[1]);
                p.shape([[-3.4, 3], [-3.4, -0.6], [3.4, -0.6], [3.4, 3]]); p.shape([[-4.4, -0.4], [0, -4.4], [4.4, -0.4]], INK);
                cx.restore();
            });
        },
        wreck: function (cx, p) {
            cx.rotate(-0.16);
            p.shape([[-10, -1], [-7, 5], [6, 5], [10, -2.4], [5, -1]]);
            p.lines(0.8, [[-8.6, 2, 8, 1.6], [-1, -1, -2.6, -11], [-6, -8, 2, -9.4], [-2, -6, 3, -1.4], [-3, 5, -4, 0], [1, 5, 1, 0], [4, 5, 5, 0]]);
        },
        balloon: function (cx, p) {
            cx.rotate(0.14);
            p.shape([[-1.6, 3.4], [-6, -1.6], [-6.6, -5.4], [-4.4, -9.4], [0, -11.2], [4.4, -9.4], [6.6, -5.4], [6, -1.6], [1.6, 3.4]]);
            p.shape([[-1, 3.4], [-2.2, -4], [-1.4, -10.6], [1.4, -10.6], [2.2, -4], [1, 3.4]], INK);
            p.shape([[-2, 6.6], [2, 6.6], [1.7, 10], [-1.7, 10]]);
            p.lines(0.8, [[-1.6, 3.4, -2, 6.6], [1.6, 3.4, 2, 6.6]]);
        },
        fort: function (cx, p) {
            p.shape([[-9, 6], [-9, -5], [-7, -5], [-7, -3.4], [-5, -3.4], [-5, -5], [-3, -5], [-3, 0], [3, 0], [3, -5], [5, -5], [5, -3.4], [7, -3.4], [7, -5], [9, -5], [9, 6]]);
            cx.beginPath(); cx.moveTo(-1.8, 6); cx.arc(0, 3, 1.8, Math.PI, 0); cx.lineTo(1.8, 6); cx.fillStyle = INK; cx.fill();
        },
        stones: function (cx, p) {
            for (let i = 0; i < 8; i++) {
                cx.save(); cx.translate(Math.cos(i * Math.PI / 4) * 8, Math.sin(i * Math.PI / 4) * 4.4);
                p.shape([[-1.3, 2], [-1, -3], [1, -3.4], [1.4, 2]]);
                cx.restore();
            }
        },
        tree: function (_cx, p) {
            p.shape([[-1.7, 8], [-1.1, 0], [1.1, 0], [1.7, 8]], INK);
            const crown = [];
            for (let a = 0; a < 6.28; a += 0.12) {
                const r = 8.6 + 1.1 * Math.sin(a * 7); crown.push([r * Math.cos(a), -4 + r * 0.72 * Math.sin(a)]);
            }
            p.shape(crown, "rgba(176,168,112,.95)");
            p.lines(0.7, [[1, -1, 6, -3], [1, -4, 7, -6], [0, -7, 5, -9]]);
        },
        mine: function (cx, p) {
            p.lines(1.6, [[-6, 6, 5, -5], [6, 6, -5, -5]]);
            cx.lineWidth = 1.3; cx.beginPath(); cx.arc(3.4, -3.4, 5, -2.5, 0.9); cx.moveTo(-8, 0.4); cx.arc(-3.4, -3.4, 5, 2.2, 5.6); cx.stroke();
        },
        arch: function (cx, p) {
            cx.lineWidth = 1.1; cx.beginPath(); cx.moveTo(-8, 6); cx.bezierCurveTo(-9, -9, 9, -10, 8, 6); cx.lineTo(4, 6); cx.bezierCurveTo(4.6, -4, -4, -4, -3.6, 6);
            cx.closePath(); cx.fillStyle = FILL; cx.fill(); cx.stroke();
            p.lines(0.7, [[5, -3, 7, 4], [3, -5, 5.8, 0]]);
        },
        cave: function (cx) {
            cx.beginPath(); cx.moveTo(-8, 5); cx.bezierCurveTo(-8, -8, 8, -8, 8, 5); cx.closePath(); cx.fillStyle = FILL; cx.fill(); cx.lineWidth = 1.1; cx.stroke();
            cx.beginPath(); cx.moveTo(-4, 5); cx.bezierCurveTo(-4, -3, 4, -3, 4, 5); cx.fillStyle = INK; cx.fill();
        },
        grave: function (cx, p) {
            p.lines(1.6, [[0, -7, 0, 3], [-3.6, -4, 3.6, -4]]);
            cx.lineWidth = 1; cx.beginPath(); cx.moveTo(-6, 5); cx.quadraticCurveTo(0, 0, 6, 5); cx.stroke();
        },
        peak: function (_cx, p) {
            p.shape([[-7, 6], [-1, -7], [1.4, -4], [7, 6]]);
            p.lines(0.7, [[0, -6, 2, 5], [1.4, -4, 4, 5], [2.4, -2, 6, 5]]);
        },
        house: function (cx, p) {
            p.shape([[-5, 5], [-5, -1], [5, -1], [5, 5]]); p.shape([[-6.6, -0.6], [0, -7], [6.6, -0.6]], RED);
            cx.fillStyle = INK; cx.fillRect(-1.2, 1.4, 2.4, 3.6);
        },
        fire: function (cx, p) {
            p.lines(1.4, [[-4, 5, 4, 3], [-4, 3, 4, 5]]);
            cx.beginPath(); cx.moveTo(-2.6, 2.4); cx.bezierCurveTo(-4, -1.6, 0, -2.6, 0, -6.4); cx.bezierCurveTo(3.4, -3, 3.6, 0, 2.4, 2.4); cx.closePath(); cx.fillStyle = RED; cx.fill();
        },
        well: function (cx, p) {
            cx.beginPath(); cx.ellipse(0, 2, 4.6, 2.6, 0, 0, 7); cx.fillStyle = "#4a6a70"; cx.fill(); cx.lineWidth = 1.1; cx.stroke();
            p.lines(1.1, [[-4.4, 2, -4.4, -5], [4.4, 2, 4.4, -5], [-5.4, -5, 5.4, -5]]);
        },
        work: function (cx, p) {
            p.shape([[-4, 5], [-3, -3], [3, -3], [4, 5]]); p.lines(1, [[1, -3, 1, -6.5], [3, -3, 3, -6.5]]);
            cx.fillStyle = RED; cx.fillRect(-1.5, 1.5, 3, 3.5);
        },
        bed: function (_cx, p) {
            p.shape([[-6, 3], [-6, -1], [6, -1], [6, 3]]); p.lines(1.1, [[-6, -4, -6, 5], [6, -1, 6, 5], [-3, -1, -3, 3]]);
        },
        chest: function (_cx, p) {
            p.shape([[-4.5, 4], [-4.5, -3], [4.5, -3], [4.5, 4]]); p.lines(0.9, [[-4.5, -0.6, 4.5, -0.6], [0, -1.4, 0, 1]]);
        },
        trap: function (_cx, p) {
            p.lines(1, [[-4, 4, 4, -4], [-4, 0, 0, -4], [0, 4, 4, 0], [-4, -4, 4, 4], [0, -4, 4, 0], [-4, 0, 0, 4]]);
        },
        plant: function (cx) {
            cx.lineWidth = 1.1; cx.beginPath(); cx.moveTo(0, 4); cx.lineTo(0, -1); cx.quadraticCurveTo(-4, -1, -4, -5); cx.moveTo(0, 0); cx.quadraticCurveTo(4, -1, 4, -5); cx.stroke();
        },
        pond: function (cx) {
            cx.lineWidth = 1; cx.beginPath(); cx.ellipse(0, 0, 4.5, 2.6, 0, 0, 7); cx.fillStyle = "#7f9894"; cx.fill(); cx.stroke();
        }
    };
    /** Half width and height that a symbol keeps free around itself. */
    function room(symbol) {
        return symbol === "volcano" ? [26, 24] : symbol ? [11, 10] : [2, 2];
    }

    class PaperMap {
    /**
     * land: { range half width in metres, height(x, z), soft(x, z) 0..1 marsh,
     *         trees [{x, z}], lakes [{x, z, r}], rivers [{path: [{x, z, prog}], width, dry}] }
     */
        constructor(land, size) {
            const N = this.N = size || 330, R = this.R = land.range, cell = this.cell = 2 * R / (N - 1);
            let c, i, j;
            this.land = land;
            const raw = new Float32Array(N * N), soft = this.soft = new Float32Array(N * N), wood = new Float32Array(N * N);
            for (j = 0; j < N; j++) {
                for (i = 0; i < N; i++) {
                    c = j * N + i;
                    raw[c] = land.height(i * cell - R, j * cell - R);
                    if (raw[c] > 0.4 && raw[c] < 80) {
                        soft[c] = land.soft(i * cell - R, j * cell - R);
                    }
                }
            }
            const H = this.H = blur(raw, N, 1), sea = new Float32Array(N * N), inland = new Float32Array(N * N);
            this.bounds = { x0: R, x1: -R, z0: R, z1: -R };
            for (c = 0; c < N * N; c++) {
                sea[c] = H[c] > 0 ? 0 : 1e6; inland[c] = H[c] > 0 ? 1e6 : 0;
                if (H[c] > 0) {
                    const x = c % N * cell - R, z = (c / N | 0) * cell - R, b = this.bounds;
                    b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.z0 = Math.min(b.z0, z); b.z1 = Math.max(b.z1, z);
                }
            }
            this.sea = distances(sea, N).map(function (d) {
                return d * cell;
            });
            this.inland = distances(inland, N).map(function (d) {
                return d * cell;
            });
            land.trees.forEach(function (t) {
                i = Math.round((t.x + R) / cell); j = Math.round((t.z + R) / cell);
                if (i >= 0 && j >= 0 && i < N && j < N) {
                    wood[j * N + i]++;
                }
            });
            this.wood = blur(wood, N, 10);
            const self = this, world = function (line) {
                return line.map(function (p) {
                    return [p[0] * cell - R, p[1] * cell - R];
                });
            };
            this.coast = contour(H, N, 0).map(world);
            /* Ever wider lines off the coast: [metres, pen width, darkness]. */
            this.waves = [[18, 0.75, 0.7, 2], [38, 0.6, 0.5, 2], [65, 0.5, 0.36, 5], [100, 0.45, 0.26, 5], [148, 0.4, 0.17, 5]].map(function (w) {
                return { width: w[1], alpha: w[2], lines: contour(blur(self.sea, N, w[3]), N, w[0]).map(world) };
            });
            this.slopes = [];
            for (let level = 22; level < 300; level += 20) {
                this.slopes.push({ level: level, lines: contour(H, N, level).map(world) });
            }
            this.plants = this.findPlants();
            this.wash = null;
        }
        at(a, x, z) {
            const N = this.N, u = clamp((x + this.R) / this.cell, 0, N - 1.001), v = clamp((z + this.R) / this.cell, 0, N - 1.001);
            const i = u | 0, j = v | 0, f = u - i, g = v - j, c = j * N + i;
            return (a[c] * (1 - f) + a[c + 1] * f) * (1 - g) + (a[c + N] * (1 - f) + a[c + N + 1] * f) * g;
        }
        slope(x, z) {
            const e = this.cell, H = this.H, gx = (this.at(H, x + e, z) - this.at(H, x - e, z)) / (2 * e), gz = (this.at(H, x, z + e) - this.at(H, x, z - e)) / (2 * e);
            return [gx, gz, Math.hypot(gx, gz)];
        }
        /** Places for little trees and marsh tufts, always the same ones. */
        findPlants() {
            const rnd = random(7), R = this.R, out = [], near = new Set(), GRID = 26;
            this.land.rivers.forEach(function (r) {
                r.path.forEach(function (p, i) {
                    const q = r.path[i + 1] || p, steps = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / GRID) || 1;
                    for (let k = 0; k <= steps; k++) {
                        near.add(Math.round((p.x + (q.x - p.x) * k / steps) / GRID) + "," + Math.round((p.z + (q.z - p.z) * k / steps) / GRID));
                    }
                });
            });
            for (let k = 0; k < 30000; k++) {
                const x = (rnd() * 2 - 1) * R, z = (rnd() * 2 - 1) * R, pick = rnd(), size = 0.82 + rnd() * 0.35;
                const h = this.at(this.H, x, z);
                if (h < 1 || near.has(Math.round(x / GRID) + "," + Math.round(z / GRID))) {
                    continue;
                }
                const wood = this.at(this.wood, x, z), marsh = this.at(this.soft, x, z) > 0.4;
                if (wood > 0.2 && pick < wood * 2 && this.slope(x, z)[2] < 0.5) {
                    out.push({ x: x, z: z, size: size, kind: this.at(this.inland, x, z) < 42 && h < 12 ? "palm" : h > 62 ? "fir" : "leaf" });
                } else if (marsh && pick < 0.35) {
                    out.push({ x: x, z: z, size: size, kind: "marsh" });
                }
            }
            return out;
        }
        washPicture() {
            if (this.wash) {
                return this.wash;
            }
            const N = this.N, cv = this.wash = document.createElement("canvas");
            cv.width = cv.height = N;
            const cx = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d")), im = cx.createImageData(N, N);
            for (let c = 0; c < N * N; c++) {
                let col, a;
                const h = this.H[c], uneven = 0.85 + 0.3 * Math.sin(c % N * 0.25 + Math.sin(c / N * 0.16) * 2) * Math.sin(c / N * 0.2), wood = Math.min(this.wood[c] / 0.55, 1);
                if (h <= 0) {
                    col = [70, 104, 112]; a = Math.exp(-this.sea[c] / 90) * 0.5 + 0.04;
                } else if (this.soft[c] > 0.4) {
                    col = [84, 72, 40]; a = 0.3;
                } else if (h > 120) {
                    col = [120, 98, 78]; a = 0.2;
                } else if (wood > 0.25) {
                    col = [84, 96, 44]; a = 0.12 + 0.2 * wood;
                } else {
                    col = [176, 128, 62]; a = 0.1 + Math.exp(-this.inland[c] / 24) * 0.12;
                }
                im.data[c * 4] = col[0]; im.data[c * 4 + 1] = col[1]; im.data[c * 4 + 2] = col[2]; im.data[c * 4 + 3] = Math.max(0, a * uneven) * 255;
            }
            cx.putImageData(im, 0, 0);
            return cv;
        }

        /**
         * Paints the section V of the island with all marks; rests after every few
         * milliseconds of work. marks: [{ x, z, symbol, text, red }], style:
         * { size of symbols and trees, letters height of the writing in pixels }.
         */
        *paint(cx, V, marks, style) {
            const self = this, k = style.size, letters = style.letters, REACH = 40, boxes = [], labels = [];
            let rest = Date.now();
            function due() {
                return Date.now() - rest > 7;
            }
            function hit(x, y, w, h) {
                return boxes.some(function (b) {
                    return Math.abs(b[0] - x) < b[2] + w && Math.abs(b[1] - y) < b[3] + h;
                });
            }
            function outside(x, y) {
                return x < -REACH || y < -REACH || x > V.w + REACH || y > V.h + REACH;
            }
            function shake(x, y, much) {
                return [x + Math.sin(y * 0.13 + x * 0.05) * much + Math.sin(y * 0.41) * much * 0.4, y + Math.cos(x * 0.12 - y * 0.04) * much + Math.sin(x * 0.37) * much * 0.4];
            }
            function ink(line, width, alpha, vary) {
                cx.strokeStyle = INK; cx.lineCap = "round"; cx.globalAlpha = alpha;
                let last = null;
                for (let i = 0; i < line.length; i++) {
                    const x = V.px(line[i][0]), y = V.py(line[i][1]);
                    if (outside(x, y)) {
                        last = null; continue;
                    }
                    const p = shake(x, y, 0.7);
                    if (last) {
                        cx.lineWidth = width * (1 + vary * Math.sin(i * 0.21 + line.length) + vary * 0.6 * Math.sin(i * 0.057));
                        cx.beginPath(); cx.moveTo(last[0], last[1]); cx.lineTo(p[0], p[1]); cx.stroke();
                    }
                    last = p;
                }
                cx.globalAlpha = 1;
            }
            cx.save();
            cx.imageSmoothingQuality = "high";
            const half = this.cell / 2, wide = (2 * this.R + this.cell) * V.s;
            cx.drawImage(this.washPicture(), V.px(-this.R - half), V.py(-this.R - half), wide, wide);
            yield;
            for (const wave of this.waves) {
                for (const ring of wave.lines) {
                    ink(ring, wave.width, wave.alpha, 0.3); if (due()) {
                        yield; rest = Date.now();
                    }
                }
            }
            for (const shore of this.coast) {
                ink(shore, shore.length > 60 ? 1.7 : 1, 0.95, 0.28);
            }
            yield; rest = Date.now();

            /* First all symbols and names get their place, then the land leaves it free. */
            const seen = marks.filter(function (m) {
                return !outside(V.px(m.x), V.py(m.z));
            });
            seen.forEach(function (m) {
                const r = room(m.symbol); boxes.push([V.px(m.x), V.py(m.z) - (m.symbol === "volcano" ? 6 : 2), r[0] * k, r[1] * k]);
            });
            cx.font = letters + "px " + HAND;
            seen.forEach(function (m) {
                if (!m.text) {
                    return;
                }
                const x = V.px(m.x), y = V.py(m.z), w = cx.measureText(m.text).width / 2 + 3, h = letters * 0.45, r = (m.symbol === "volcano" ? 28 : 11) * k;
                const place = [[0, r + h], [w + r, 1], [-w - r, 1], [0, -r - h - 2], [w * 0.6 + r, r + h], [-w * 0.6 - r, r + h], [w * 0.6 + r, -r - h], [-w * 0.6 - r, -r - h], [0, r + h * 2.6]].find(function (p) {
                    return !hit(x + p[0], y + p[1], w, h) && x + p[0] - w > 4 && x + p[0] + w < V.w - 4 && y + p[1] - h > 4 && y + p[1] + h < V.h - 4;
                });
                if (!place) {
                    return;
                }   // too crowded here; comes back when zoomed in
                boxes.push([x + place[0], y + place[1], w, h]);
                labels.push([x + place[0], y + place[1] + 2, m.text, m.red ? RED : INK]);
            });

            /* Hachures: short strokes running downhill, thicker on the shadow side. */
            cx.strokeStyle = INK; cx.lineCap = "round";
            for (const step of this.slopes) {
                for (const line of step.lines) {
                    let gone = 0;
                    for (let i = 1; i < line.length; i++) {
                        let wx = line[i][0], wz = line[i][1];
                        const sx = V.px(wx), sy = V.py(wz);
                        gone += Math.hypot(wx - line[i - 1][0], wz - line[i - 1][1]) * V.s;
                        if (outside(sx, sy)) {
                            continue;
                        }
                        const g = self.slope(wx, wz);
                        if (g[2] < 0.16 || gone < 2.1 / clamp(g[2] * 2.2, 0.55, 1.25)) {
                            continue;
                        }
                        gone = 0;
                        if (hit(sx, sy, 1, 1)) {
                            continue;
                        }
                        const long = (7 + (i * 7919 % 97) / 24) * k;
                        let ran = 0;
                        const pts = [[sx, sy]];
                        while (ran < long && self.at(self.H, wx, wz) > step.level - 18.4) {
                            const q = self.slope(wx, wz);
                            if (q[2] < 0.09) {
                                break;
                            }
                            wx -= q[0] / q[2] * 1.4 / V.s; wz -= q[1] / q[2] * 1.4 / V.s; ran += 1.4;
                            pts.push([V.px(wx), V.py(wz)]);
                        }
                        if (pts.length < 3) {
                            continue;
                        }
                        const thick = Math.min(1.25, (0.28 + g[2] * 0.75) * (1 - 0.29 * (g[0] + g[1]) / g[2]));
                        cx.globalAlpha = 0.42 + 0.34 * Math.min(1, g[2]);
                        for (let n = 1; n < pts.length; n++) {
                            cx.lineWidth = Math.max(0.2, thick * (1 - 0.62 * n / pts.length));
                            cx.beginPath(); cx.moveTo(pts[n - 1][0], pts[n - 1][1]); cx.lineTo(pts[n][0], pts[n][1]); cx.stroke();
                        }
                        if (due()) {
                            yield; rest = Date.now();
                        }
                    }
                }
            }
            cx.globalAlpha = 1;
            this.land.rivers.concat(style.rivers || []).forEach(function (r) {
                self.river(cx, V, r, shake, outside);
            });
            this.land.lakes.forEach(function (l) {
                self.lake(cx, V, l);
            });
            yield; rest = Date.now();

            const grid = new Map(), gap = 6.6 * k, put = [];
            for (const t of this.plants) {
                const tx = V.px(t.x), ty = V.py(t.z);
                if (outside(tx, ty) || hit(tx, ty, 4, 5)) {
                    continue;
                }
                const gi = Math.floor(tx / gap), gj = Math.floor(ty / gap);
                let free = true;
                for (let u = -1; u < 2 && free; u++) {
                    for (let v = -1; v < 2 && free; v++) {
                        const there = grid.get((gi + u) * 4096 + gj + v);
                        if (there) {
                            free = !there.some(function (o) {
                                return Math.hypot(o[0] - tx, (o[1] - ty) * 1.15) < gap;
                            });
                        }
                    }
                }
                if (!free) {
                    continue;
                }
                const key = gi * 4096 + gj;
                if (grid.has(key)) {
                    grid.get(key).push([tx, ty]);
                } else {
                    grid.set(key, [[tx, ty]]);
                }
                put.push([tx, ty, t]);
                if (due()) {
                    yield; rest = Date.now();
                }
            }
            put.sort(function (a, b) {
                return a[1] - b[1];
            });
            for (const one of put) {
                self.plant(cx, one[0], one[1], one[2].kind, one[2].size * k); if (due()) {
                    yield; rest = Date.now();
                }
            }

            seen.forEach(function (m) {
                if (m.symbol) {
                    PaperMap.symbol(cx, m.symbol, V.px(m.x), V.py(m.z) - 2, k * (m.own ? 1 : 1.15));
                }
            });
            labels.forEach(function (l) {
                PaperMap.write(cx, l[2], l[0], l[1], l[3], letters);
            });
            cx.restore();
        }
        river(cx, V, r, shake, outside) {
            let last = null;
            cx.lineCap = "round"; cx.strokeStyle = r.dry ? "#8b6b3c" : WATER; cx.setLineDash(r.dry ? [3, 3] : []);
            r.path.forEach(function (p) {
                const x = V.px(p.x), y = V.py(p.z);
                if (outside(x, y)) {
                    last = null; return;
                }
                const at = shake(x, y, 0.5);
                if (last) {
                    cx.lineWidth = (0.6 + 1.7 * (p.prog == null ? 0.6 : p.prog)) * (r.width || 1);
                    cx.beginPath(); cx.moveTo(last[0], last[1]); cx.lineTo(at[0], at[1]); cx.stroke();
                }
                last = at;
            });
            cx.setLineDash([]);
        }
        lake(cx, V, l) {
            const x = V.px(l.x), y = V.py(l.z), shore = l.outline ? l.outline(63) : null, r = (shore ? Math.max(...shore) : l.r * 0.97) * V.s;
            if (x + r < 0 || y + r < 0 || x - r > V.w || y - r > V.h) {
                return;
            }
            cx.save(); cx.beginPath();
            for (let a = 0; a <= 6.3; a += 0.1) {
                const q = shore ? shore[Math.round(a * 10) % 63] * V.s : r * (1 + 0.05 * Math.sin(a * 3) + 0.03 * Math.sin(a * 5 + 1)); cx.lineTo(x + q * Math.cos(a), y + q * Math.sin(a));
            }
            cx.closePath(); cx.fillStyle = "rgba(120,146,142,.75)"; cx.fill();
            cx.strokeStyle = INK; cx.lineWidth = 1.3; cx.stroke(); cx.clip();
            cx.lineWidth = 0.6; cx.globalAlpha = 0.6;
            for (let q = -r + 3; q < r; q += 3.4) {
                cx.beginPath(); cx.moveTo(x - r, y + q); cx.quadraticCurveTo(x, y + q + 1.2, x + r, y + q); cx.stroke();
            }
            cx.restore();
        }
        plant(cx, x, y, kind, s) {
            cx.save(); cx.translate(x, y); cx.scale(s, s);
            cx.strokeStyle = INK; cx.lineWidth = 0.65; cx.globalAlpha = 0.85; cx.lineJoin = cx.lineCap = "round";
            cx.beginPath();
            if (kind === "marsh") {
                cx.moveTo(-3, 0); cx.lineTo(3, 0);
                [-1.5, 0, 1.5].forEach(function (e) {
                    cx.moveTo(e * 0.6, -0.8); cx.lineTo(e, -3.2);
                });
                cx.stroke();
            } else if (kind === "palm") {
                cx.moveTo(0, 3.5); cx.quadraticCurveTo(0.3, 0, 1.2, -2.6);
                [[-3.4, -1.5], [-2.4, -4.6], [1, -6], [4.4, -4.2], [4.8, -0.8]].forEach(function (q) {
                    cx.moveTo(1.2, -2.6); cx.quadraticCurveTo((1.2 + q[0]) / 2, Math.min(q[1], -2.6) - 1.2, q[0], q[1]);
                });
                cx.stroke();
            } else if (kind === "fir") {
                cx.fillStyle = "rgba(203,184,140,.8)"; cx.moveTo(0, -5.4); cx.lineTo(2.6, 2.4); cx.lineTo(-2.6, 2.4); cx.closePath(); cx.fill(); cx.stroke();
                cx.beginPath(); cx.moveTo(0.2, -4); cx.lineTo(1.7, 1.8); cx.moveTo(0.2, -1.6); cx.lineTo(0.9, 1.9); cx.moveTo(0, 2.4); cx.lineTo(0, 4); cx.stroke();
            } else {
                cx.fillStyle = "rgba(186,176,122,.85)"; cx.moveTo(-3.1, 0.6);
                cx.bezierCurveTo(-4.8, -1.6, -2.8, -3.9, -1.4, -3.4); cx.bezierCurveTo(-0.4, -5.6, 2.6, -4.8, 2.4, -2.8);
                cx.bezierCurveTo(4.4, -2.4, 4, 0.8, 2.4, 0.9); cx.quadraticCurveTo(0, 1.9, -3.1, 0.6); cx.fill(); cx.stroke();
                cx.beginPath(); cx.moveTo(0, 1.3); cx.lineTo(0, 3.6); cx.moveTo(1, -0.2); cx.lineTo(2.7, -0.8); cx.moveTo(0.8, -1.5); cx.lineTo(3, -2); cx.stroke();
            }
            cx.restore();
        }

        static symbol(cx, name, x, y, size) {
            cx.save(); cx.translate(x, y); cx.scale(size, size);
            cx.strokeStyle = INK; cx.lineJoin = cx.lineCap = "round"; cx.lineWidth = 1; cx.globalAlpha = 1;
            SYMBOLS[name](cx, pen(cx));
            cx.restore();
        }
        static write(cx, text, x, y, colour, letters) {
            cx.font = letters + "px " + HAND; cx.textAlign = "center"; cx.textBaseline = "middle"; cx.lineJoin = "round"; cx.globalAlpha = 1;
            cx.lineWidth = 4; cx.strokeStyle = HALO; cx.strokeText(text, x, y);
            cx.lineWidth = 0.45; cx.strokeStyle = cx.fillStyle = colour; cx.fillText(text, x, y); cx.strokeText(text, x, y);
        }
        /** The waypoint: a cross in red pencil. */
        static cross(cx, x, y) {
            cx.strokeStyle = RED; cx.lineWidth = 3.2; cx.lineCap = "round"; cx.beginPath();
            cx.moveTo(x - 8, y - 7); cx.quadraticCurveTo(x, y, x + 8, y + 8); cx.moveTo(x + 8, y - 8); cx.quadraticCurveTo(x + 1, y - 1, x - 8, y + 7);
            cx.stroke();
        }
        /** Where the player is and looks; face as in the game state. */
        static arrow(cx, x, y, face, size) {
            cx.save(); cx.translate(x, y); cx.rotate(Math.PI / 2 - face); cx.scale(size, size);
            cx.beginPath(); cx.moveTo(13, 0); cx.lineTo(-9, -8.5); cx.lineTo(-4, 0); cx.lineTo(-9, 8.5); cx.closePath();
            cx.lineJoin = "round"; cx.lineWidth = 2.5; cx.strokeStyle = "#e6d6ac"; cx.stroke(); cx.fillStyle = RED; cx.fill();
            cx.restore();
        }
    }
    PaperMap.SYMBOLS = Object.keys(SYMBOLS);

    /** A picture of one section, repainted in the background when it no longer fits. */
    class MapSheet {
        constructor(map) {
            this.map = map; this.picture = null; this.view = null; this.key = ""; this.job = null;
        }
        /** Starts over unless this very picture is there or on its way. */
        want(view, marks, style, density, key) {
            key += "|" + density + "|" + style.size + "|" + style.letters;
            const goal = this.job || this;
            if (goal.key === key && view.same(goal.view)) {
                return;
            }
            const cv = document.createElement("canvas");
            cv.width = Math.round(view.w * density); cv.height = Math.round(view.h * density);
            const cx = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d")); cx.scale(density, density);
            this.job = { key: key, view: view, picture: cv, work: this.map.paint(cx, view, marks, style) };
        }
        /** Works on it for some milliseconds; true once a new picture is ready. */
        step(milliseconds) {
            if (!this.job) {
                return false;
            }
            const from = Date.now();
            let done = false;
            while (!done && Date.now() - from < milliseconds) {
                done = this.job.work.next().done;
            }
            if (done) {
                this.picture = this.job.picture; this.view = this.job.view; this.key = this.job.key; this.job = null;
            }
            return done;
        }
        finish() {
            while (this.job) {
                this.step(1000);
            }
        }
        /** Lays what there is where it belongs in the section V. */
        draw(cx, V) {
            if (!this.picture) {
                return;
            }
            const o = this.view, k = V.s / o.s, a = o.worldAt(0, 0);
            cx.drawImage(this.picture, V.px(a.x), V.py(a.z), o.w * k, o.h * k);
        }
    }

    InselAdventure.MapView = MapView;
    InselAdventure.PaperMap = PaperMap;
    InselAdventure.MapSheet = MapSheet;
    PaperMap.contour = contour;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure;
    }
})(typeof window !== "undefined" ? window : globalThis);
