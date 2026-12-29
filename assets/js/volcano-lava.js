/**
 * Insel Adventure - the lava lake in the crater and the stream that leaves it.
 *
 * The lake fills the hollow of the crater up to its lowest rim, so the ground
 * itself draws the shore. There it spills over and runs down the mountain the
 * way the ground falls. plan() finds both (domain, no DOM, no Three.js),
 * create() builds the pictures.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    const CELL = 2.5;           // metres between the points of the lake
    const STEP = 1.5;           // metres between two rows of the stream
    const LENGTH = 470, HALF = 7.5, COLUMNS = 14;
    const VENT = { angle: 4.29, out: 1.99 };   // where a second stream breaks out of the north flank: direction, distance in crater radii
    const BARE = 0.7;           // nothing grows closer to the volcano, in its radii
    const NEAR = 10;            // metres from the edge of a stream that are looked at
    const SCORCH = 2.6;         // no green plant stands closer to the edge of a stream: the lava swings out as far
    const FREEBOARD = 0.15;     // the lake stays this far below its lowest rim

    function smooth(a, b, v) {
        const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t);
    }
    function square(x, z) {
        return (Math.floor(x / 20) + 5000) * 10000 + Math.floor(z / 20) + 5000;
    }
    /** Slow, even waver between -1 and 1. */
    function waver(v, seed) {
        return Math.sin(v * 0.21 + seed) * 0.5 + Math.sin(v * 0.083 + seed * 2.3) * 0.3 + Math.sin(v * 0.47 + seed * 4.1) * 0.2;
    }

    /** The rising lava: cells in the order they are reached, up to where it finds a way out. */
    function fill(ground, volcano) {
        let /** @type {any} */ low = null, i, k, x, z, y;
        const reach = volcano.crater * 0.8;
        for (x = -reach; x <= reach; x += CELL) {
            for (z = -reach; z <= reach; z += CELL) {
                if (Math.hypot(x, z) > reach) {
                    continue;
                }
                y = ground(volcano.x + x, volcano.z + z);
                if (!low || y < low.y) {
                    low = { x: volcano.x + x, y: y, z: volcano.z + z };
                }
            }
        }
        const heights = new Map(), open = [];
        let level = -Infinity, spill = null;
        function at(i, k) {
            const name = i + "," + k;
            if (heights.has(name)) {
                return;
            }
            const cell = { i: i, k: k, x: low.x + i * CELL, z: low.z + k * CELL };
            cell.y = ground(cell.x, cell.z);
            heights.set(name, cell);
            enqueue(open, cell);
        }
        at(0, 0);
        while (open.length) {
            const cell = open.pop();
            if (cell.y > level) {
                level = cell.y; spill = cell;
            } else if (cell.y < level - 6 && Math.hypot(cell.x - volcano.x, cell.z - volcano.z) > volcano.crater) {
                break;
            }
            i = cell.i; k = cell.k;
            at(i + 1, k); at(i - 1, k); at(i, k + 1); at(i, k - 1);
        }
        return { low: low, level: level - FREEBOARD, spill: spill, heights: heights };
    }

    /** Puts a cell into a list that is kept in order, lowest last. */
    function enqueue(open, cell) {
        let from = 0, to = open.length;
        while (from < to) {
            const mid = (from + to) >> 1; if (open[mid].y > cell.y) {
                from = mid + 1;
            } else {
                to = mid;
            }
        }
        open.splice(from, 0, cell);
    }

    /**
     * The way a stream finds: always on over the lowest ground, so it never climbs
     * where it could go around. Ends in the sea or after length metres.
     * [{ x, z }] every STEP metres, smooth.
     */
    function run(ground, start, length, middle) {
        const W = 5, seen = new Set(["0,0"]), open = [{ i: 0, k: 0, y: ground(start.x, start.z), gone: 0 }];
        /** @type {any} */
        let cell, guard = 0;
        while (open.length && guard++ < 30000) {
            cell = open.pop();
            if (cell.gone >= length || cell.y < -2.5) {
                break;
            }
            for (let a = -1; a <= 1; a++) {
                for (let b = -1; b <= 1; b++) {
                    const i = cell.i + a, k = cell.k + b, name = i + "," + k, x = start.x + i * W, z = start.z + k * W;
                    /* Not back into the crater. */
                    if (seen.has(name) || middle && Math.hypot(x - middle.x, z - middle.z) < middle.r) {
                        continue;
                    }
                    seen.add(name);
                    enqueue(open, { i: i, k: k, y: ground(x, z), gone: cell.gone + W * Math.hypot(a, b), before: cell });
                }
            }
        }
        let rough = [];
        for (; cell; cell = cell.before) {
            rough.unshift({ x: start.x + cell.i * W, z: start.z + cell.k * W });
        }
        if (middle) {
            const dx = start.x - middle.x, dz = start.z - middle.z, l = Math.hypot(dx, dz);
            for (let back = W; back <= 15; back += W) {
                rough.unshift({ x: start.x - dx / l * back, z: start.z - dz / l * back });
            }
        }
        for (let round = 0; round < 3; round++) {
            rough = rough.map(function (_p, n) {
                const reach = Math.min(2, n, rough.length - 1 - n);
                let sx = 0, sz = 0;
                for (let m = -reach; m <= reach; m++) {
                    sx += rough[n + m].x; sz += rough[n + m].z;
                }
                return { x: sx / (2 * reach + 1), z: sz / (2 * reach + 1) };
            });
        }
        const way = [rough[0]];
        let left = STEP;
        for (let n = 1; n < rough.length; n++) {
            const p = rough[n - 1], q = rough[n], part = Math.hypot(q.x - p.x, q.z - p.z);
            let done = 0;
            while (part - done >= left) {
                done += left; left = STEP; way.push({ x: p.x + (q.x - p.x) * done / part, z: p.z + (q.z - p.z) * done / part });
            }
            left -= part - done;
        }
        return way;
    }

    class LavaPlan {
        constructor(ground, volcano) {
            const full = fill(ground, volcano), cells = new Map(), queue = [[0, 0]], level = full.level;
            this.level = level; this.spill = full.spill; this.low = full.low;
            /* Only what hangs together with the deepest point, not the slope beyond the rim. */
            while (queue.length) {
                const at = /** @type {number[]} */ (queue.pop()), name = at[0] + "," + at[1], cell = full.heights.get(name);
                if (!cell || cells.has(name) || cell.y >= level) {
                    continue;
                }
                cells.set(name, cell);
                queue.push([at[0] + 1, at[1]], [at[0] - 1, at[1]], [at[0], at[1] + 1], [at[0], at[1] - 1]);
            }
            this.cells = cells; this.ground = ground;
            /* The squares the lake surface is drawn from (see lake()): they reach
               a full cell past the outermost cells, into shore pockets where the
               ground is still below the level. Touching lava is judged on this
               footprint, not on the cells, or one can stand in the lava there. */
            const faces = this.faces = new Set(), squares = this.squares = [], low = this.low;
            cells.forEach(function (c) {
                for (let i = c.i - 1; i <= c.i; i++) {
                    for (let k = c.k - 1; k <= c.k; k++) {
                        if (faces.has(i + "," + k)) {
                            continue;
                        }
                        faces.add(i + "," + k);
                        squares.push([low.x + i * CELL, low.z + k * CELL]);
                    }
                }
            });
            let mx = 0, mz = 0;
            cells.forEach(function (c) {
                mx += c.x; mz += c.z;
            });
            this.middle = { x: mx / cells.size, z: mz / cells.size };
            const vent = { x: volcano.x + Math.cos(VENT.angle) * volcano.crater * VENT.out, z: volcano.z + Math.sin(VENT.angle) * volcano.crater * VENT.out };
            this.volcano = volcano; this.vent = vent;
            this.middle.r = Math.hypot(full.spill.x - this.middle.x, full.spill.z - this.middle.z) - 4;
            /* The first leaves the lake and ends in the forest, the second reaches the sea. */
            this.ways = [run(ground, full.spill, LENGTH, this.middle), run(ground, vent, 600, null)];
            /* Squares of 20 m, each with all points of the streams that count there.
               A point carries its row (direction, width, how far the stream has
               come and how much of it is left), so the height of the drawn surface
               can be worked out again where somebody stands. */
            const near = this.near = new Map(), self = this;
            this.ways.forEach(function (way, number) {
                way.forEach(function (p, r) {
                    const row = self.rowAt(way, r, number);
                    const point = { x: p.x, z: p.z, half: row.half, dx: row.dx, dz: row.dz, gone: row.gone, end: row.end, number: number };
                    for (let a = -1; a <= 1; a++) {
                        for (let b = -1; b <= 1; b++) {
                            const name = square(p.x + a * 20, p.z + b * 20);
                            if (!near.has(name)) {
                                near.set(name, []);
                            }
                            near.get(name).push(point);
                        }
                    }
                });
            });
        }
        /** Half the width of a stream at a row, without the waver of its edges. */
        halfAt(way, r) {
            return HALF * (1 - 0.4 * r / way.length) * Math.sqrt(Math.max(0, 1 - smooth(way.length - 11, way.length, r)));
        }
        /** One row of a stream as drawn: direction, half width, metres gone, share left. */
        rowAt(way, r, number) {
            const rows = way.length, before = way[Math.max(0, r - 2)], after = way[Math.min(rows - 1, r + 2)];
            const dx = after.x - before.x, dz = after.z - before.z, l = Math.hypot(dx, dz) || 1;
            const gone = r * STEP;
            let half = this.halfAt(way, r), end = half / (HALF * (1 - 0.4 * r / rows));
            /* Out of the ground, not out of the lake. */
            if (number) {
                const birth = Math.sqrt(smooth(0, 9, gone)); half *= birth; end = Math.min(end, birth);
            }
            return { dx: dx / l, dz: dz / l, gone: gone, half: half, end: end };
        }
        /** Metres to the edge of the next stream, negative on it; NEAR when none is near. */
        edge(x, z) {
            const points = this.near.get(square(x, z));
            let best = NEAR;
            for (let i = 0; points && i < points.length; i++) {
                best = Math.min(best, Math.hypot(points[i].x - x, points[i].z - z) - points[i].half);
            }
            return best;
        }
        /** Ash and rock of the volcano, with a ragged border. */
        ash(x, z) {
            const dx = x - this.volcano.x, dz = z - this.volcano.z, away = Math.hypot(dx, dz) / this.volcano.r;
            if (away < BARE - 0.05 || away > BARE + 0.05) {
                return away < BARE;
            }
            const turn = Math.atan2(dz, dx);
            return away < BARE + 0.03 * Math.sin(turn * 7) + 0.02 * Math.sin(turn * 19 + 1);
        }
        /** No plant grows here: ash or lava. */
        bare(x, z) {
            return this.ash(x, z) || this.singed(x, z);
        }
        /**
         * Not even grass, which grows on the foot of the volcano, too, where there is ash (planting.js).
         * @param {number} x @param {number} z
         */
        singed(x, z) {
            return this.edge(x, z) < 0.8;
        }
        /** No tree or bush stays green here: ash, lava or its glowing edge. */
        scorched(x, z) {
            return this.ash(x, z) || this.edge(x, z) < SCORCH;
        }
        /** How deep the lake is here; 0 outside its drawn surface or on dry shore. */
        depthAt(x, z) {
            const i = Math.floor((x - this.low.x) / CELL), k = Math.floor((z - this.low.z) / CELL);
            if (!this.faces.has(i + "," + k)) {
                return 0;
            }
            return Math.max(0, this.level - this.ground(x, z));
        }
        /** Metres to the edge of the drawn lake surface, negative in it; far when nowhere near. */
        lakeEdge(x, z) {
            if (Math.hypot(x - this.middle.x, z - this.middle.z) > this.middle.r + 24) {
                return 99;
            }
            let best = 99;
            for (let i = 0; i < this.squares.length; i++) {
                const x0 = this.squares[i][0], z0 = this.squares[i][1];
                const dx = Math.max(x0 - x, 0, x - x0 - CELL), dz = Math.max(z0 - z, 0, z - z0 - CELL);
                const d = dx || dz ? Math.hypot(dx, dz) : -Math.min(x - x0, x0 + CELL - x, z - z0, z0 + CELL - z);
                if (d < best) {
                    best = d;
                }
            }
            return best;
        }
        /**
         * Height of the drawn stream surface at x, z, or -Infinity where no
         * stream surface is drawn. The edges waver wider than the nominal half
         * width and sink under the ground, so this is the same reckoning as in
         * stream(), read backwards from the nearest rows.
         */
        streamSurface(x, z) {
            const points = this.near.get(square(x, z));
            let best = -Infinity;
            if (!points) {
                return best;
            }
            for (let i = 0; i < points.length; i++) {
                const p = points[i], rx = x - p.x, rz = z - p.z;
                if (Math.abs(rx * p.dx + rz * p.dz) > STEP) {
                    continue;
                }   // another row counts here
                const out = rz * p.dx - rx * p.dz;
                const u = out / (p.half * (1 + 0.3 * waver(p.gone, out < 0 ? 1.7 : 5.2)));
                if (!(Math.abs(u) < 1.15)) {
                    continue;
                }
                const thick = 1 - u * u * u * u;
                /* The height the surface is drawn at in this row, ground there and
                   all: between rows it runs straight, over a dip in the ground. */
                let y = this.ground(p.x - p.dz * out, p.z + p.dx * out) +
          (thick * 0.95 - 0.35) * (0.35 + 0.65 * p.end) - (1 - p.end) * 0.3;
                /* Where it leaves the lake it lies on it. */
                if (!p.number && p.gone < 16) {
                    y = Math.max(y, this.level + 0.05 + thick * 0.1);
                }
                if (y > best) {
                    best = y;
                }
            }
            return best;
        }
        /**
         * The heat on somebody at x, y, z: { heat, touch, distance }.
         * Heat is the share at the nearest lava edge (lake or stream),
         * less when standing high above it; touching the lava itself -
         * in the lake, or on a stream at ground level - is touch.
         */
        heatAt(x, z, y) {
            const stream = this.edge(x, z), lake = this.lakeEdge(x, z);
            const distance = Math.min(stream, lake);
            const lavaY = lake <= stream ? this.level : this.ground(x, z);
            const above = y == null ? 0 : Math.max(0, y - lavaY);
            /* edge() knows nothing beyond NEAR metres, so the stream heat
               fades inside that; the big lake reaches a little further. */
            const heat = Math.max(
                InselAdventure.HeatRules.fromDistance(lake, 14),
                stream < NEAR ? InselAdventure.HeatRules.fromDistance(stream, NEAR) : 0) *
        Math.max(0, 1 - above / 18);
            /* Touch is feet at or under the drawn surface (a hand's breadth above
               it counts, for a jump that grazes it): in the lake that is the level
               wherever the ground lies below it, on a stream its surface height.
               Dry shore inside the footprint and a rock standing out of the lava
               are no touch, only heat. */
            const surface = stream < 2 ? this.streamSurface(x, z) : -Infinity;
            /* The drawn stream surface is straight between its rows, so over a dip
               it can lie a little above the reckoned height; a surface reckoned
               just under the ground still counts, as the old nominal width did. */
            const touch = (this.depthAt(x, z) > 0.02 && (y == null || y < this.level + 0.35)) ||
        (surface > this.ground(x, z) - 0.2 && (y == null || y < surface + 0.35));
            return { heat: touch ? 1 : heat, touch: touch, distance: distance };
        }
        /** Points and triangles of the lake: one row further than it reaches, inside the ground. */
        lake() {
            const pos = [], heat = [], at = [], index = [], numbers = new Map(), self = this;
            function point(i, k) {
                const name = i + "," + k;
                if (!numbers.has(name)) {
                    const x = self.low.x + i * CELL, z = self.low.z + k * CELL;
                    numbers.set(name, pos.length / 3);
                    pos.push(x, self.level, z); at.push(x - self.low.x, z - self.low.z);
                    heat.push(smooth(0, 3.5, self.level - self.ground(x, z)));
                }
                return numbers.get(name);
            }
            this.faces.forEach(function (name) {
                const comma = name.indexOf(","), i = Number(name.slice(0, comma)), k = Number(name.slice(comma + 1));
                const a = point(i, k), b = point(i + 1, k), d = point(i, k + 1), e = point(i + 1, k + 1);
                index.push(a, d, b, b, d, e);
            });
            return { position: pos, heat: heat, at: at, index: index };
        }
        /** Points and triangles of the stream: thick in the middle, its edges under the ground. */
        stream(number) {
            const pos = [], heat = [], at = [], index = [], way = this.ways[number], rows = way.length;
            for (let r = 0; r < rows; r++) {
                const p = way[r], row = this.rowAt(way, r, number), dx = row.dx, dz = row.dz;
                const gone = row.gone, half = row.half, end = row.end;
                for (let c = 0; c <= COLUMNS; c++) {
                    const u = c / COLUMNS * 2 - 1, side = u < 0 ? 1.7 : 5.2;
                    const out = u * half * (1 + 0.3 * waver(gone, side)), x = p.x - dz * out, z = p.z + dx * out, thick = 1 - u * u * u * u;
                    let y = this.ground(x, z) + (thick * 0.95 - 0.35) * (0.35 + 0.65 * end) - (1 - end) * 0.3;
                    /* Where it leaves the lake it lies on it. */
                    if (!number && gone < 16) {
                        y = Math.max(y, this.level + 0.05 + thick * 0.1);
                    }
                    pos.push(x, y, z); at.push(out, gone);
                    heat.push((1 - smooth(0.35, 0.85, Math.abs(u))) * (1 - 0.35 * gone / (rows * STEP)) * smooth(0, 0.6, end) * (0.12 + 0.88 * smooth(-1.2, 0.3, this.ground(x, z))));   // the sea quenches it
                    if (r && c) {
                        const n = r * (COLUMNS + 1) + c; index.push(n - COLUMNS - 2, n - COLUMNS - 1, n - 1, n - COLUMNS - 1, n, n - 1);
                    }
                }
            }
            return { position: pos, heat: heat, at: at, index: index };
        }
    }

    const NOISE = [
        "float lavaHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }",
        "float lavaNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);",
        "  return mix(mix(lavaHash(i), lavaHash(i + vec2(1.0, 0.0)), f.x), mix(lavaHash(i + vec2(0.0, 1.0)), lavaHash(i + vec2(1.0, 1.0)), f.x), f.y); }",
        "float lavaLayers(vec2 p) { return lavaNoise(p) * 0.55 + lavaNoise(p * 2.1 + 7.3) * 0.28 + lavaNoise(p * 4.3 + 1.7) * 0.17; }"
    ].join("\n");

    /** Dark crust that drifts on the glow and breaks open: more where it is hot. */
    function lavaMaterial(THREE, clock, flows) {
        const material = new THREE.MeshStandardMaterial({ color: 0x2b2522, roughness: 0.95 });
        material.polygonOffset = true; material.polygonOffsetFactor = -1; material.polygonOffsetUnits = -4;
        material.onBeforeCompile = function (shader) {
            shader.uniforms.uLavaTime = clock;
            shader.vertexShader = shader.vertexShader
                .replace("#include <common>", "#include <common>\nattribute vec2 aAt;\nattribute float aHeat;\nvarying vec3 vLava;")
                .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLava = vec3(aAt, aHeat);");
            shader.fragmentShader = shader.fragmentShader
                .replace("#include <common>", "#include <common>\nvarying vec3 vLava;\nuniform float uLavaTime;\n" + NOISE)
                .replace("#include <color_fragment>", [
                    "#include <color_fragment>",
                    "vec2 lavaAt = vLava.xy * " + (flows ? "vec2(0.42, 0.24)" : "0.22") + (flows ? " - vec2(0.0, uLavaTime * 0.11);" : ";"),
                    "vec2 lavaTurn = vec2(lavaLayers(lavaAt * 0.6 + uLavaTime * 0.02), lavaLayers(lavaAt * 0.6 + 9.0 - uLavaTime * 0.017));",
                    "float lavaCrust = lavaLayers(lavaAt * 1.3 + lavaTurn * 1.6" + (flows ? "" : " + uLavaTime * 0.012") + ");",
                    "float lavaSeam = 1.0 - clamp(abs(lavaCrust - 0.5) * 2.0 / (0.08 + 0.24 * vLava.z), 0.0, 1.0);",
                    "/* From afar the pattern runs together to one even glow. */",
                    "lavaSeam = mix(lavaSeam, 0.55, smoothstep(120.0, 500.0, length(vViewPosition)));",
                    "float lavaGlow = lavaSeam * smoothstep(0.02, 0.45, vLava.z) * (0.9 + 0.1 * sin(uLavaTime * 0.9 + vLava.x * 0.3));",
                    "diffuseColor.rgb *= 0.55 + 0.9 * lavaNoise(lavaAt * 9.0 + lavaTurn * 3.0);"
                ].join("\n"))
                .replace("#include <opaque_fragment>", [
                    "vec3 lavaLight = mix(vec3(0.05, 0.006, 0.001) * vLava.z, vec3(1.3, 0.17, 0.010), smoothstep(0.05, 0.6, lavaGlow));",
                    "outgoingLight += mix(lavaLight, vec3(2.1, 0.58, 0.05), smoothstep(0.6, 1.0, lavaGlow));",
                    "#include <opaque_fragment>"
                ].join("\n"));
        };
        material.customProgramCacheKey = function () {
            return "volcano-lava-" + !!flows;
        };
        return material;
    }

    function create(THREE, scene, ground, volcano) {
        const plan = new LavaPlan(ground, volcano), clock = { value: 0 };
        [plan.lake(), plan.stream(0), plan.stream(1)].forEach(function (shape, flows) {
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute("position", new THREE.Float32BufferAttribute(shape.position, 3));
            geometry.setAttribute("aAt", new THREE.Float32BufferAttribute(shape.at, 2));
            geometry.setAttribute("aHeat", new THREE.Float32BufferAttribute(shape.heat, 1));
            geometry.setIndex(shape.index);
            geometry.computeVertexNormals();
            const mesh = new THREE.Mesh(geometry, lavaMaterial(THREE, clock, flows));
            mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
            scene.add(mesh);
        });
        return { plan: plan, clock: clock };
    }

    InselAdventure.VolcanoLava = { LavaPlan: LavaPlan, SCORCH: SCORCH, NOISE: NOISE, create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.VolcanoLava;
    }
})(typeof window !== "undefined" ? window : globalThis);
