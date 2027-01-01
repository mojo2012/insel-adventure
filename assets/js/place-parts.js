/**
 * Insel Adventure - building parts for the places on the island.
 *
 * A Kit collects many small pieces (hewn stone, timber, pottery, gold, bones,
 * thatch) and turns them into a handful of meshes, one per material. Also
 * here: the rock surface of caves, wall paintings and carved reliefs.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const MeshTools = InselAdventure.MeshTools, MathUtils = InselAdventure.MathUtils, clamp01 = MathUtils.clamp01, mix = MathUtils.lerp, smooth = MathUtils.smooth;
    const Models = InselAdventure.NatureModels, tools = Models.textureTools, Wreck = InselAdventure.WreckModel;

    /* ---------- Carved reliefs ---------- */
    /** Glyph blocks in the manner of old stone calendars, drawn as heights. */
    function drawGlyph(g, x, y, s, r) {
        function ell(cx, cy, rx, ry, shade) {
            g.fillStyle = "rgb(" + shade + "," + shade + "," + shade + ")";
            g.beginPath(); g.ellipse(x + cx * s, y + cy * s, rx * s, ry * s, 0, 0, 7); g.fill();
        }
        function line(points, width, shade) {
            g.strokeStyle = "rgb(" + shade + "," + shade + "," + shade + ")"; g.lineWidth = width * s; g.lineCap = g.lineJoin = "round";
            g.beginPath();
            points.forEach(function (p, i) {
                g[i ? "lineTo" : "moveTo"](x + p[0] * s, y + p[1] * s);
            });
            g.stroke();
        }
        g.fillStyle = "rgb(205,205,205)";
        g.beginPath(); g.roundRect(x + s * 0.07, y + s * 0.07, s * 0.86, s * 0.86, s * 0.24); g.fill();
        g.strokeStyle = "rgb(70,70,70)"; g.lineWidth = s * 0.035;
        g.beginPath(); g.roundRect(x + s * 0.15, y + s * 0.15, s * 0.70, s * 0.70, s * 0.18); g.stroke();
        const kind = Math.floor(r() * 6);
        let i, a;
        if (kind === 0) { /* Sun. */
            ell(0.5, 0.5, 0.20, 0.20, 60); ell(0.5, 0.5, 0.15, 0.15, 235); ell(0.5, 0.5, 0.06, 0.06, 60);
            for (i = 0; i < 8; i++) {
                a = i * 0.785; line([[0.5 + Math.cos(a) * 0.24, 0.5 + Math.sin(a) * 0.24], [0.5 + Math.cos(a) * 0.30, 0.5 + Math.sin(a) * 0.30]], 0.05, 235);
            }
        } else if (kind === 1) { /* Face in profile. */
            line([[0.34, 0.26], [0.62, 0.26], [0.66, 0.42], [0.76, 0.54], [0.64, 0.58], [0.66, 0.68], [0.56, 0.76], [0.36, 0.74]], 0.05, 55);
            ell(0.50, 0.42, 0.07, 0.05, 55); ell(0.51, 0.42, 0.03, 0.03, 235); ell(0.32, 0.50, 0.06, 0.09, 60); ell(0.32, 0.50, 0.03, 0.05, 230);
        } else if (kind === 2) { /* Bars and dots: numbers. */
            for (i = 0; i < 1 + r() * 3; i++) {
                line([[0.28, 0.72 - i * 0.12], [0.72, 0.72 - i * 0.12]], 0.07, 60);
            }
            for (i = 0; i < 1 + r() * 4; i++) {
                ell(0.30 + i * 0.135, 0.28, 0.045, 0.045, 55);
            }
        } else if (kind === 3) { /* Spiral wave. */
            const pts = [];
            for (i = 0; i < 26; i++) {
                a = i * 0.42; pts.push([0.5 + Math.cos(a) * (0.03 + i * 0.0095), 0.5 + Math.sin(a) * (0.03 + i * 0.0095)]);
            }
            line(pts, 0.045, 55);
        } else if (kind === 4) { /* Stepped cross. */
            line([[0.28, 0.70], [0.28, 0.56], [0.40, 0.56], [0.40, 0.42], [0.60, 0.42], [0.60, 0.56], [0.72, 0.56], [0.72, 0.70]], 0.05, 55); ell(0.5, 0.28, 0.06, 0.06, 55);
        } else { /* Bird. */
            line([[0.28, 0.62], [0.42, 0.44], [0.58, 0.40], [0.70, 0.30], [0.76, 0.36], [0.68, 0.42], [0.62, 0.60], [0.42, 0.70], [0.28, 0.62]], 0.05, 55); ell(0.68, 0.35, 0.025, 0.025, 55);
            line([[0.44, 0.56], [0.56, 0.54]], 0.04, 60);
        }
    }
    function photos() {
        return InselAdventure.PhotoScans && InselAdventure.PhotoScans.surfaces;
    }
    function heightTextures(THREE, canvas, wear) {
        const rock = photos() && photos().pixels.rock[0], rockSize = rock && Math.sqrt(rock.length / 4);
        const w = canvas.width, h = canvas.height, src = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d")).getImageData(0, 0, w, h).data;
        const color = new Uint8Array(w * h * 4), bump = new Uint8Array(w * h * 4);
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                /* Canvas rows run down, texture rows run up. */
                const i = (y * w + x) * 4, s = ((h - 1 - y) * w + x) * 4, u = x / w, v = y / h;
                let rough = tools.tileFbm(u, v, 12, 12, 4, 611);
                const worn = smooth(0.52, 0.72, tools.tileFbm(u, v, 3, 3, 3, 621)) * wear;
                if (rock) {
                    rough = clamp01(0.5 + (rock[(Math.floor(v * 2 % 1 * rockSize) * rockSize + Math.floor(u * 2 % 1 * rockSize)) * 4 + 3] / 255 - 0.5) * 1.6);
                }
                const level = mix(src[s] / 255, 0.62, worn) * 0.8 + rough * 0.2, green = smooth(0.50, 0.70, tools.tileFbm(u, v, 4, 5, 4, 631)) * 0.55;
                const tone = 0.34 + level * 0.62;
                color[i] = 255 * clamp01(tone * mix(0.80, 0.42, green)); color[i + 1] = 255 * clamp01(tone * mix(0.76, 0.50, green)); color[i + 2] = 255 * clamp01(tone * mix(0.66, 0.28, green));
                bump[i] = bump[i + 1] = bump[i + 2] = 255 * clamp01(level); color[i + 3] = bump[i + 3] = 255;
            }
        }
        return { map: tools.dataTexture(THREE, color, w, h, true), bump: tools.dataTexture(THREE, bump, w, h, false) };
    }
    function carvedMaterial(THREE) {
        const n = 512, canvas = document.createElement("canvas"), r = tools.randomSource(4711);
        canvas.width = canvas.height = n;
        const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
        g.fillStyle = "rgb(120,120,120)"; g.fillRect(0, 0, n, n);
        for (let i = 0; i < 16; i++) {
            drawGlyph(g, (i % 4) * n / 4, Math.floor(i / 4) * n / 4, n / 4, r);
        }
        const t = heightTextures(THREE, canvas, 0.7);
        return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 9, roughness: 0.95, vertexColors: true });
    }

    /* ---------- Thatch ---------- */
    function thatchMaterial(THREE) {
        const w = 512, h = 256, canvas = document.createElement("canvas"), r = tools.randomSource(815);
        canvas.width = w; canvas.height = h;
        const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
        g.lineCap = "round";
        for (let i = 0; i < 2600; i++) {
            const x = r() * w, y = r() * h * 0.70 - 30, len = 60 + r() * 120, tone = 0.45 + r() * 0.55, grey = r();
            g.strokeStyle = "rgb(" + [mix(168, 128, grey) * tone, mix(136, 118, grey) * tone, mix(84, 98, grey) * tone].map(Math.round).join(",") + ")";
            g.lineWidth = 1 + r() * 2.4;
            [0, -w, w].forEach(function (o) {
                g.beginPath(); g.moveTo(x + o, y); g.quadraticCurveTo(x + o + (r() - 0.5) * 8, y + len * 0.5, x + o + (r() - 0.5) * 18, Math.min(h - 2, y + len)); g.stroke();
            });
        }
        if (photos()) {
            /* The scan fills the painted, frayed outline. */
            const straw = document.createElement("canvas"), px = photos().pixels.thatch[0];
            const edge = InselAdventure.PhotoScans.surfaces.size;
            straw.width = straw.height = edge;
            /** @type {CanvasRenderingContext2D} */ (straw.getContext("2d")).putImageData(new ImageData(new Uint8ClampedArray(px.buffer, px.byteOffset, px.length), edge, edge), 0, 0);
            g.globalCompositeOperation = "source-atop"; g.globalAlpha = 0.86;
            g.drawImage(straw, 0, 0, w, h);
        }
        const map = new THREE.CanvasTexture(canvas);
        map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping; map.anisotropy = 8;
        return new THREE.MeshLambertMaterial({ map: map, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide, vertexColors: true });
    }

    /* ---------- Kit ---------- */
    let shared = null;
    /** nature: result of NatureModels.create; mossTop: height where moss ends. */
    function materials(THREE, nature, mossTop, sandMap) {
        if (shared) {
            return shared;
        }
        const wreck = Wreck.materials(THREE, sandMap);
        function stone(color, moss) {
            const m = nature.rockMaterial(color, mossTop, { object: false, mossScale: moss, lichenScale: 0.8 });
            m.vertexColors = true;
            return m;
        }
        shared = {
            wood: wreck.wood, iron: wreck.iron, cloth: wreck.cloth,
            stone: stone(0xbdb39a, 0.85), rock: stone(0x8f8a80, 0.35), clay: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide }),
            gold: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.95, envMapIntensity: 1.4 }),
            glow: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: 0x66e8d8, emissiveIntensity: 0.55 }),
            carved: carvedMaterial(THREE), thatch: thatchMaterial(THREE),
            leaf: nature.leafMaterial(0xffffff)
        };
        return shared;
    }

    function Kit(THREE, mats, seed) {
        this.THREE = THREE; this.mats = mats; this.r = tools.randomSource(seed);
        this.builders = {}; this.stoneParts = {}; this.leaves = [];
        this.stone = null;   // material of blocks that name none
    }
    /** Builder for plain pieces of a material (wood, iron, clay, gold, ...). */
    Kit.prototype.of = function (name) {
        return this.builders[name] || (this.builders[name] = new Wreck.Builder(this.THREE, this.r));
    };
    Kit.prototype.part = function (name) {
        return this.stoneParts[name] || (this.stoneParts[name] = { pos: [], nor: [], col: [], uv: [], idx: [] });
    };
    /**
     * Hewn block with worn edges: center, half sizes, turn around y, bevel.
     * lean moves the top edge inward (battered walls); wild shifts corners.
     */
    Kit.prototype.block = function (cx, cy, cz, hx, hy, hz, rot, bevel, o) {
        o = o || {};
        const r = this.r, out = this.part(o.mat || this.stone || "stone"), c = Math.cos(rot || 0), s = Math.sin(rot || 0), wild = o.wild || 0;
        const b = Math.min(bevel == null ? 0.05 : bevel, hx * 0.45, hy * 0.45, hz * 0.45), tone = (o.tone || 1) * (0.84 + r() * 0.30), warm = (r() - 0.5) * 0.08;
        const rx = (o.tiltX || 0) + (r() - 0.5) * wild * 0.4, rz = (o.tiltZ || 0) + (r() - 0.5) * wild * 0.4;
        const crx = Math.cos(rx), srx = Math.sin(rx), crz = Math.cos(rz), srz = Math.sin(rz);
        function turn(p) {
            let y = p[1] * crx - p[2] * srx;
            const z = p[1] * srx + p[2] * crx, x = p[0] * crz - y * srz;
            y = p[0] * srz + y * crz;
            return [x * c + z * s, y, -x * s + z * c];
        }
        /* Three points per corner, one for each face that meets there. */
        const points = [];
        for (let k = 0; k < 8; k++) {
            const sx = k & 1 ? 1 : -1, sy = k & 2 ? 1 : -1, sz = k & 4 ? 1 : -1;
            const jx = (r() - 0.5) * wild * hx, jy = (r() - 0.5) * wild * hy, jz = (r() - 0.5) * wild * hz, lean = sy > 0 ? 1 - (o.lean || 0) : 1;
            const X = sx * hx * lean + jx, Y = sy * hy + jy, Z = sz * hz * lean + jz;
            points.push([[X, Y - sy * b, Z - sz * b], [X - sx * b, Y, Z - sz * b], [X - sx * b, Y - sy * b, Z]]);
        }
        function face(list, shade) {
            const q = list.map(turn), at = out.pos.length / 3, u = [], v = [];
            let i;
            for (i = 0; i < 3; i++) {
                u.push(q[1][i] - q[0][i]); v.push(q[2][i] - q[0][i]);
            }
            const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], mid = [0, 0, 0];
            q.forEach(function (p) {
                mid[0] += p[0]; mid[1] += p[1]; mid[2] += p[2];
            });
            const flip = n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0, l = (Math.hypot(n[0], n[1], n[2]) || 1) * (flip ? -1 : 1);
            q.forEach(function (p, j) {
                out.pos.push(cx + p[0], cy + p[1], cz + p[2]); out.nor.push(n[0] / l, n[1] / l, n[2] / l);
                out.uv.push(j === 1 || j === 2 ? 1 : 0, j > 1 ? 1 : 0);
                out.col.push(tone * shade * (1 + warm), tone * shade, tone * shade * (1 - warm));
            });
            for (i = 1; i + 1 < q.length; i++) {
                out.idx.push(at, at + (flip ? i + 1 : i), at + (flip ? i : i + 1));
            }
        }
        function P(corner, axis) {
            return points[corner][axis];
        }
        const skip = o.skip || "";
        [[0, 0, 2, 6, 4], [0, 1, 3, 7, 5], [1, 0, 1, 5, 4], [1, 2, 3, 7, 6], [2, 0, 1, 3, 2], [2, 4, 5, 7, 6]].forEach(function (f, i) {
            if (skip.indexOf("" + i) < 0) {
                face([P(f[1], f[0]), P(f[2], f[0]), P(f[3], f[0]), P(f[4], f[0])], 1);
            }
        });
        if (b < 0.012 || o.plain) {
            return;
        }
        [[0, 1, 1, 2], [2, 3, 1, 2], [4, 5, 1, 2], [6, 7, 1, 2], [0, 2, 0, 2], [1, 3, 0, 2], [4, 6, 0, 2], [5, 7, 0, 2], [0, 4, 0, 1], [1, 5, 0, 1], [2, 6, 0, 1], [3, 7, 0, 1]].forEach(function (e) {
            face([P(e[0], e[2]), P(e[1], e[2]), P(e[1], e[3]), P(e[0], e[3])], 0.94);
        });
        for (let k = 0; k < 8; k++) {
            face([P(k, 0), P(k, 1), P(k, 2)], 0.94);
        }
    };
    /**
     * A stone from a file at that place, in a tint of its own like those of block().
     * @param {any} shape @param {any} matrix not mirrored @param {string} mat @param {number} tone
     */
    Kit.prototype.stoneOf = function (shape, matrix, mat, tone) {
        const THREE = this.THREE, out = /** @type {any} */ (this.part(mat)), first = out.pos.length / 3, own = shape.attributes, v = new THREE.Vector3(), turn = new THREE.Matrix3().getNormalMatrix(matrix);
        let i;
        const warm = (this.r() - 0.5) * 0.08;
        /* How light each colour is: warm stones have more red, cool ones more blue. */
        const light = tone * (0.84 + this.r() * 0.30), red = light * (1 + warm), blue = light * (1 - warm);
        for (i = 0; i < own.position.count; i++) {
            v.fromBufferAttribute(own.position, i).applyMatrix4(matrix);
            out.pos.push(v.x, v.y, v.z);
            v.fromBufferAttribute(own.normal, i).applyMatrix3(turn).normalize();
            out.nor.push(v.x, v.y, v.z);
            out.uv.push(own.uv.getX(i), own.uv.getY(i));
            out.col.push(own.color.getX(i) * red, own.color.getY(i) * light, own.color.getZ(i) * blue);
        }
        for (i = 0; i < shape.index.count; i++) {
            out.idx.push(first + shape.index.getX(i));
        }
    };
    /** Panel with reliefs: center of the face, width, height, facing direction. */
    Kit.prototype.relief = function (x, y, z, w, h, rot, cells) {
        const c = Math.cos(rot), s = Math.sin(rot), u = Math.floor(this.r() * 4) / 4, v = Math.floor(this.r() * 4) / 4, n = cells / 4;
        function at(a, b) {
            return [x + a * c, y + b, z - a * s];
        }
        this.of("carved").quad([at(-w / 2, -h / 2), at(w / 2, -h / 2), at(w / 2, h / 2), at(-w / 2, h / 2)],
            [[u, v], [u + n, v], [u + n, v + n * h / w], [u, v + n * h / w]], this.stone === "basalt" ? [0.60, 0.50, 0.41] : this.stone === "mossy" ? [0.92, 0.89, 0.74] : [1.22, 1.13, 0.92]);
    };
    Kit.prototype.shrub = function (x, y, z, s, tint) {
        this.leaves.push([x, y, z, s, tint || 0xc2e2a4]);
    };
    /** Vine hanging down a wall: start point, length, wall direction. */
    function bushes(THREE, geometry, material, list) {
        const all = new THREE.InstancedMesh(geometry, material, list.length), c = new THREE.Color();
        list.forEach(function (b, i) {
            all.setMatrixAt(i, b.matrix); all.setColorAt(i, c.set(b.tint));
        });
        all.castShadow = all.receiveShadow = true;
        return all;
    }
    /**
     * Soften the hewn facets, as on the crags and boulders: average the face normals
     * that share a corner and blend most of the way there, so light rolls over a block
     * edge instead of stopping hard. The blocks keep their shape and their collision boxes.
     * @param {any} THREE @param {number[]} pos @param {number[]} nor
     */
    function softenFacets(THREE, pos, nor) {
        const SOFT = 0.7, /** @type {Map<string, any>} */ sums = new Map();
        const at = new THREE.Vector3(), one = new THREE.Vector3();
        let i = 0;
        /** All normals at the corner of number i, summed up. */
        function sum() {
            const key = at.fromArray(pos, i).multiplyScalar(1000).round().toArray().join(",");
            let all = sums.get(key);
            if (!all) {
                sums.set(key, all = new THREE.Vector3());
            }
            return all;
        }
        for (i = 0; i < pos.length; i += 3) {
            sum().add(one.fromArray(nor, i));
        }
        sums.forEach(function (all) {
            all.normalize();
        });
        for (i = 0; i < pos.length; i += 3) {
            one.fromArray(nor, i).lerp(sum(), SOFT).normalize().toArray(nor, i);
        }
    }
    Kit.prototype.finish = function (group, shrubGeometry) {
        const THREE = this.THREE, mats = this.mats, self = this;
        Object.keys(this.builders).forEach(function (name) {
            if (self.builders[name].pos.length) {
                group.add(self.builders[name].mesh(mats[name]));
            }
        });
        Object.keys(this.stoneParts).forEach(function (name) {
            const part = self.stoneParts[name];
            softenFacets(THREE, part.pos, part.nor);
            const g = MeshTools.bufferGeometry(THREE, { position: part.pos, normal: part.nor, color: part.col, uv: part.uv }, part.idx);
            const mesh = new THREE.Mesh(g, mats[name]);
            mesh.castShadow = mesh.receiveShadow = true;
            group.add(mesh);
        });
        if (this.leaves.length && shrubGeometry) {
            const m = new THREE.Matrix4(), q = new THREE.Quaternion();
            group.add(bushes(THREE, shrubGeometry, mats.leaf, this.leaves.map(function (l) {
                q.setFromEuler(new THREE.Euler(self.r() * 0.4, self.r() * 6.28, self.r() * 0.4));
                return { matrix: m.compose(new THREE.Vector3(l[0], l[1], l[2]), q, new THREE.Vector3(l[3], l[3] * (0.6 + self.r() * 0.4), l[3])).clone(), tint: l[4] };
            })));
        }
        this.builders = {}; this.stoneParts = {}; this.leaves = [];
        return group;
    };

    /* ---------- Caves ---------- */
    /** Rock of a cave as a mesh in the cave's local frame, with daylight. */
    function caveGeometry(THREE, field, cell) {
    /* Whole cells of extra depth: the floor dug out for water and lava must not be cut off. */
        const b = field.bounds, m = MeshTools.polygonise(function (x, y, z) {
            return field.solidLocal(x, y, z);
        }, [b.x0, b.y0 - cell * 5, b.z0, b.x1, b.y1, b.z1], cell);
        const count = m.pos.length / 3, skin = new Uint8Array(count), day = new Float32Array(count), col = new Float32Array(count * 3);
        let i;
        for (i = 0; i < count; i++) {
            const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2];
            skin[i] = field.isSkin(x, y, z) || x < b.x0 + cell * 1.5 || x > b.x1 - cell * 1.5 ? 1 : 0;
            day[i] = field.caveLocal(x, y, z) < 0.5 ? field.daylight(x, y, z) : 1;
            /* Trodden earth on the floor, soot-dark ceiling. */
            const up = m.nor[i * 3 + 1], floor = smooth(0.55, 0.9, up) * (z < 0 && day[i] < 0.99 ? 1 : 0), t = 1 - 0.18 * smooth(0.3, 0.9, -up);
            col[i * 3] = t * mix(1, 0.86, floor); col[i * 3 + 1] = t * mix(1, 0.76, floor); col[i * 3 + 2] = t * mix(1, 0.62, floor);
        }
        const idx = [];
        for (i = 0; i < m.idx.length; i += 3) {
            if (!(skin[m.idx[i]] && skin[m.idx[i + 1]] && skin[m.idx[i + 2]])) {
                idx.push(m.idx[i], m.idx[i + 1], m.idx[i + 2]);
            }
        }
        const g = MeshTools.bufferGeometry(THREE, { position: m.pos, normal: m.nor, color: col, aDay: day }, idx);
        return g;
    }
    /** The material reads its daylight per vertex instead of from the scene. */
    function daylit(material) {
        const before = material.onBeforeCompile, key = material.customProgramCacheKey ? material.customProgramCacheKey() : "";
        material.onBeforeCompile = function (shader, renderer) {
            if (before) {
                before.call(material, shader, renderer);
            }
            shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float aDay;\nvarying float vDay;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvDay = aDay;");
            shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vDay;");
        };
        material.defines = Object.assign({ CAVE_DAY: "" }, material.defines);
        material.customProgramCacheKey = function () {
            return key + "-day";
        };
        return material;
    }
    /**
     * Painting on the cave wall: triangles of the wall inside a box, seen along
     * the box's z axis, become a thin layer with the picture.
     */
    function decal(THREE, geometry, center, rot, w, h, material) {
        const p = geometry.attributes.position, n = geometry.attributes.normal, d = geometry.attributes.aDay, idx = geometry.index.array;
        const c = Math.cos(rot), s = Math.sin(rot), pos = [], nor = [], uv = [], day = [];
        for (let i = 0; i < idx.length; i += 3) {
            let hits = 0;
            const tri = [];
            for (let k = 0; k < 3; k++) {
                const v = idx[i + k], dx = p.getX(v) - center[0], dy = p.getY(v) - center[1], dz = p.getZ(v) - center[2];
                const x = dx * c - dz * s, z = dx * s + dz * c;
                if (Math.abs(x) < w / 2 + 0.3 && Math.abs(dy) < h / 2 + 0.3 && Math.abs(z) < 2.2 && n.getX(v) * s + n.getZ(v) * c > 0.2) {
                    hits++;
                }
                tri.push([v, x / w + 0.5, dy / h + 0.5]);
            }
            if (hits < 3) {
                continue;
            }
            tri.forEach(function (t) {
                const j = t[0];
                pos.push(p.getX(j) + n.getX(j) * 0.02, p.getY(j) + n.getY(j) * 0.02, p.getZ(j) + n.getZ(j) * 0.02);
                nor.push(n.getX(j), n.getY(j), n.getZ(j)); uv.push(t[1], t[2]); day.push(d.getX(j));
            });
        }
        const g = MeshTools.bufferGeometry(THREE, { position: pos, normal: nor, uv: uv, aDay: day });
        const mesh = new THREE.Mesh(g, material);
        mesh.receiveShadow = true;
        return mesh;
    }
    /** Rock paintings: "voyage", "hands", "mountain" or "hunt". */
    function paintingMaterial(THREE, kind) {
        const w = 512, h = 256, canvas = document.createElement("canvas");
        const r = tools.randomSource(kind.length * 77 + kind.charCodeAt(0));
        canvas.width = w; canvas.height = h; const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
        const red = "rgba(122,42,20,", black = "rgba(28,20,16,", ochre = "rgba(176,104,30,";
        function stroke(color, width, points) {
            /* Dabbed on with a finger: many soft dots along the line. */
            for (let i = 0; i + 1 < points.length; i++) {
                const a = points[i], b = points[i + 1], n = Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2);
                for (let k = 0; k < n; k++) {
                    g.fillStyle = color + (0.35 + r() * 0.5) + ")";
                    g.beginPath(); g.arc(mix(a[0], b[0], k / n) + (r() - 0.5) * 2, mix(a[1], b[1], k / n) + (r() - 0.5) * 2, width * (0.7 + r() * 0.5), 0, 7); g.fill();
                }
            }
        }
        function person(x, y, s, color, arms) {
            stroke(color, 2.4 * s, [[x, y], [x, y + 26 * s]]);
            stroke(color, 2 * s, [[x, y + 26 * s], [x - 8 * s, y + 46 * s]]); stroke(color, 2 * s, [[x, y + 26 * s], [x + 9 * s, y + 45 * s]]);
            stroke(color, 1.8 * s, [[x - 13 * s, y + (arms ? -8 : 18) * s], [x, y + 6 * s], [x + 14 * s, y + (arms ? -10 : 14) * s]]);
            g.fillStyle = color + "0.8)"; g.beginPath(); g.arc(x, y - 7 * s, 5.5 * s, 0, 7); g.fill();
        }
        function hand(x, y, s, a, color) {
            /* Blown pigment around a hand laid on the rock. */
            for (let i = 0; i < 260; i++) {
                const q = r() * 6.28, d = (r() * 0.7 + 0.35) * 40 * s;
                g.fillStyle = color + (0.10 + r() * 0.25) + ")"; g.beginPath(); g.arc(x + Math.cos(q) * d, y + Math.sin(q) * d, 1 + r() * 3.4, 0, 7); g.fill();
            }
            g.save(); g.translate(x, y); g.rotate(a); g.globalCompositeOperation = "destination-out"; g.fillStyle = "#000"; g.lineCap = "round";
            g.beginPath(); g.ellipse(0, 6 * s, 11 * s, 13 * s, 0, 0, 7); g.fill();
            [[-9, -8, -14, -20], [-4, -8, -6, -28], [2, -8, 2, -30], [7, -6, 10, -25], [10, 8, 21, -2]].forEach(function (f) {
                g.lineWidth = 6 * s; g.beginPath(); g.moveTo(f[0] * s, f[1] * s); g.lineTo(f[2] * s, f[3] * s); g.stroke();
            });
            g.restore();
        }
        function wave(y) {
            const p = []; for (let i = 0; i <= 60; i++) {
                p.push([30 + i * 7.5, y + Math.sin(i * 0.9) * 5]);
            } stroke(black, 1.8, p);
        }
        let i, a;
        if (kind === "voyage") {
            wave(205); wave(222);
            [[130, 178, 1.25], [265, 186, 1.0], [385, 182, 1.1]].forEach(function (b) {
                const x = b[0], y = b[1], s = b[2];
                stroke(red, 3.6 * s, [[x - 46 * s, y - 8 * s], [x - 32 * s, y + 6 * s], [x + 32 * s, y + 6 * s], [x + 48 * s, y - 12 * s]]);
                stroke(red, 2 * s, [[x, y + 4 * s], [x, y - 56 * s]]); stroke(ochre, 2.6 * s, [[x, y - 56 * s], [x + 34 * s, y - 22 * s], [x, y - 14 * s]]);
                for (let k = -2; k < 2; k++) {
                    person(x + (k * 13 + 5) * s, y - 14 * s, 0.38 * s, black);
                }
            });
            stroke(ochre, 3, Array.from({ length: 21 }, function (_, k) {
                return [430 + Math.cos(k * 0.314) * 26, 52 + Math.sin(k * 0.314) * 26];
            }));
            for (i = 0; i < 10; i++) {
                a = i * 0.628; stroke(ochre, 2, [[430 + Math.cos(a) * 34, 52 + Math.sin(a) * 34], [430 + Math.cos(a) * 46, 52 + Math.sin(a) * 46]]);
            }
        } else if (kind === "hands") {
            for (i = 0; i < 13; i++) {
                hand(45 + (i % 7) * 70 + r() * 18, 60 + Math.floor(i / 7) * 110 + r() * 30, 0.85 + r() * 0.35, (r() - 0.5) * 0.9, [red, ochre, black, red][i % 4]);
            }
        } else if (kind === "mountain") {
            stroke(black, 4, [[90, 215], [190, 92], [214, 98], [236, 90], [340, 215]]);
            for (i = 0; i < 9; i++) {
                stroke(red, 3.4, [[213, 90], [213 + (i - 4) * 14, 46 - Math.abs(i - 4) * -4], [213 + (i - 4) * 26, 58 + Math.abs(i - 4) * 9]]);
            }
            stroke(red, 4, [[214, 98], [226, 140], [252, 176], [262, 214]]);
            for (i = 0; i < 6; i++) {
                person(375 + i * 21, 168 + (i % 2) * 8, 0.75, black, i % 2);
            }
            stroke(red, 3, [[392, 232], [408, 240], [476, 240], [492, 228]]);
        } else {
            [[110, 120, 1], [215, 150, 0.8], [300, 112, 1.1]].forEach(function (d) {
                const x = d[0], y = d[1], s = d[2];
                stroke(red, 8 * s, [[x - 24 * s, y], [x + 22 * s, y - 3 * s]]); stroke(red, 4 * s, [[x + 22 * s, y - 3 * s], [x + 36 * s, y - 20 * s], [x + 46 * s, y - 16 * s]]);
                [-22, -14, 14, 21].forEach(function (l) {
                    stroke(red, 2.2 * s, [[x + l * s, y], [x + (l + 4) * s, y + 30 * s]]);
                });
                stroke(black, 1.6 * s, [[x + 36 * s, y - 22 * s], [x + 30 * s, y - 40 * s], [x + 36 * s, y - 48 * s]]);
            });
            for (i = 0; i < 4; i++) {
                person(385 + i * 28, 120 + (i % 2) * 22, 0.9, black, 1); stroke(black, 1.4, [[372 + i * 28, 104 + (i % 2) * 22], [350 + i * 28, 92 + (i % 2) * 22]]);
            }
            for (i = 0; i < 7; i++) {
                const fx = 70 + i * 62, fy = 215 + (i % 2) * 14; stroke(ochre, 3, [[fx - 14, fy], [fx, fy - 6], [fx + 13, fy], [fx, fy + 6], [fx - 14, fy], [fx - 22, fy - 7]]);
            }
        }
        /* Flaked off here and there. */
        g.globalCompositeOperation = "destination-out";
        for (i = 0; i < 150; i++) {
            g.fillStyle = "rgba(0,0,0," + r() * 0.8 + ")"; g.beginPath(); g.arc(r() * w, r() * h, r() * 5, 0, 7); g.fill();
        }
        const map = new THREE.CanvasTexture(canvas);
        map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
        return daylit(new THREE.MeshLambertMaterial({ map: map, transparent: true, opacity: 0.88, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    }

    InselAdventure.PlaceParts = {
        Kit: Kit, bushes: bushes, materials: materials, caveGeometry: caveGeometry, daylit: daylit, decal: decal, paintingMaterial: paintingMaterial
    };
})(typeof window !== "undefined" ? window : globalThis);
