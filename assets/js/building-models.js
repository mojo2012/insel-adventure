/**
 * Insel Adventure - how the pieces of a base look.
 *
 * Every piece is a file (assets/models/building). What its neighbours or the ground
 * decide is put together from them here: a roof is cut off where the next one follows,
 * gables are stacked and cut along the slope, skirting reaches down to the ground, steps
 * are laid one after the other. The triangles are copied into one mesh per material and
 * base, so a large base costs no more draw calls than a small one. Doors are meshes of
 * their own. Further away a base is drawn with the simpler shapes of the files, see far-shapes.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const Grid = InselAdventure.BuildingGrid;
    const C = Grid.CELL, H = C / 2, RISE = Grid.RISE, LIFT = 0.10;
    const DOOR = Grid.DOOR_W / 2, TIERS = InselAdventure.PieceGrid.TIERS;
    const { Slopes, FillsGable, Flight, Footing, Swings, Posts, EitherWay } = InselAdventure.PieceAbilities;
    /* Measures of the files: skirting is 1 m high; a step, its rise, and how many steps long its sides are. */
    const SIMPLER = 45;   // metres from the edge of a base
    const SKIRT = 1, RUN = 0.2875, STEP = 0.25, SIDES = 4;

    /** Smoothed clay, also the burnt clay of the tiles: tinted by the vertices. */
    function clayMaterial(THREE) {
        const tools = InselAdventure.NatureModels.textureTools, photos = InselAdventure.PhotoScans && InselAdventure.PhotoScans.surfaces;
        const t = photos ? photos.get(THREE, "clay") : tools.paintSurface(THREE, 256, 256, function (u, v, texel) {
            const trowel = tools.tileFbm(u, v, 4, 7, 4, 911), grain = tools.tileFbm(u, v, 34, 34, 3, 921);
            const crack = Math.max(0, 1 - Math.abs(tools.tileFbm(u, v, 5, 5, 3, 931) - 0.5) * 45) * Math.max(0, tools.tileFbm(u, v, 4, 4, 2, 941) - 0.48) * 3;
            const shade = 0.74 + trowel * 0.24 + grain * 0.12 - crack * 0.4;
            texel[0] = shade; texel[1] = shade * 0.985; texel[2] = shade * 0.96; texel[3] = 0.3 + trowel * 0.35 + grain * 0.35 - crack * 0.5;
        });
        return new THREE.MeshLambertMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 3, vertexColors: true, side: THREE.DoubleSide });
    }

    /* ---------- Fitting pieces ---------- */
    /**
     * Triangles { surface: { pos, nor, uv, col } } made to fit. o: mirror swaps left and right,
     * tilt raises them by so much for every metre along z, stretch makes them longer along z,
     * up and along move them, cuts are planes [a, b, c, d]: what has ax + by + cz > d goes.
     */
    function fit(parts, /** @type {{ mirror?: boolean, tilt?: number, stretch?: number, up?: number, along?: number, cuts?: number[][] }} */ o) {
        const out = {}, side = o.mirror ? -1 : 1, tilt = o.tilt || 0, stretch = o.stretch || 1, up = o.up || 0, along = o.along || 0;
        /* A corner is a list: place, light, texture, paint. */
        function corner(P, n) {
            const z = P.pos[n * 3 + 2] * stretch;
            let nz = P.nor[n * 3 + 2] / stretch;
            const ny = P.nor[n * 3 + 1], nx = P.nor[n * 3] * side;
            nz -= tilt * ny;
            const l = Math.hypot(nx, ny, nz) || 1;
            return [P.pos[n * 3] * side, P.pos[n * 3 + 1] + z * tilt + up, z + along, nx / l, ny / l, nz / l, P.uv[n * 2], P.uv[n * 2 + 1], P.col[n * 3], P.col[n * 3 + 1], P.col[n * 3 + 2]];
        }
        Object.keys(parts).forEach(function (name) {
            const P = parts[name], /** @type {any} */ made = { pos: [], nor: [], uv: [], col: [] };
            for (let n = 0; n < P.pos.length / 3; n += 3) {
                let face = [corner(P, n), corner(P, side < 0 ? n + 2 : n + 1), corner(P, side < 0 ? n + 1 : n + 2)];
                (o.cuts || []).forEach(function (plane) {
                    face = kept(face, plane);
                });
                for (let i = 1; i + 1 < face.length; i++) {
                    [face[0], face[i], face[i + 1]].forEach(function (v) {
                        made.pos.push(v[0], v[1], v[2]); made.nor.push(v[3], v[4], v[5]); made.uv.push(v[6], v[7]); made.col.push(v[8], v[9], v[10]);
                    });
                }
            }
            if (made.pos.length) {
                out[name] = made;
            }
        });
        return out;
    }
    /** What is left of a flat face below a plane. */
    function kept(face, plane) {
        const left = [], over = face.map(function (v) {
            return v[0] * plane[0] + v[1] * plane[1] + v[2] * plane[2] - plane[3];
        });
        face.forEach(function (v, i) {
            const k = (i + 1) % face.length, next = face[k], a = over[i], b = over[k];
            if (a <= 0) {
                left.push(v);
            }
            if (a < 0 && b > 0 || a > 0 && b < 0) {
                left.push(v.map(function (x, n) {
                    return x + (next[n] - x) * a / (a - b);
                }));
            }
        });
        return left;
    }
    /** Many sets of triangles as one. */
    function together(list) {
        const out = {};
        list.forEach(function (parts) {
            Object.keys(parts).forEach(function (name) {
                const P = parts[name], all = out[name] = out[name] || { pos: [], nor: [], uv: [], col: [] };
                Object.keys(all).forEach(function (kind) {
                    for (let i = 0; i < P[kind].length; i++) {
                        all[kind].push(P[kind][i]);
                    }
                });
            });
        });
        return out;
    }

    /* ---------- Bases ---------- */
    function hash(p) {
        return Math.abs(Math.sin(p.i * 12.99 + p.k * 78.23 + p.l * 37.7 + (p.a || 0) * 9.1) * 43758.5) % 1;
    }

    function create(THREE, shared, models) {
        const mats = Object.assign({}, shared, { clay: clayMaterial(THREE) }), ghosts = {}, near = shapes(false), far = shapes(true);
        /** All pieces, put together from the files or from their simpler shapes. @param {boolean} simpler */
        function shapes(simpler) {
            const files = {}, templates = {};

            /** The triangles of a file in this material; part: only what is kept apart in it under that name. */
            function file(/** @type {string} */ name, /** @type {number} */ tier, /** @type {string} */ part = "") {
                const key = [name, tier, part].join();
                if (files[key]) {
                    return files[key];
                }
                const /** @type {any} */ out = files[key] = {}, scene = InselAdventure.PlaceScenes.read(THREE, models.file(name + "-" + TIERS[tier]), mats, null, null, simpler), stock = part ? scene.parts[part] : scene;
                if (!stock) {
                    return out;
                }
                (simpler ? stock.far : stock.group).children.forEach(function (mesh) {
                    if (!mesh.isMesh) {
                        return;
                    }
                    const g = mesh.geometry.toNonIndexed().attributes;
                    out[/** @type {string} */ (Object.keys(mats).find(function (name) {
                        return mats[name] === mesh.material;
                    }))] = { pos: g.position.array, nor: g.normal.array, uv: g.uv.array, col: g.color.array };
                });
                return out;
            }
            /** A roof whose overhang is cut off where another roof follows: flags for below, left and right, 1 where it is free. */
            function roof(name, tier, flags, mirror) {
                const cuts = [];
                if (flags[0] !== "1") {
                    cuts.push([0, 0, -1, H]);
                }
                if (flags[1] !== "1") {
                    cuts.push([-1, 0, 0, H]);
                }
                if (flags[2] !== "1") {
                    cuts.push([1, 0, 0, H]);
                }
                return fit(file(name, tier), { mirror: mirror, cuts: cuts });
            }
            /** Gables one above the other, cut off along the roof. flags: its height on the left and on the right. */
            function gable(name, tier, flags, mirror) {
                const h = flags.split("|").map(Number), high = Math.max(h[0], h[1]), slope = (h[1] - h[0]) / C, line = [-slope, 1, 0, (h[0] + h[1]) / 2 + LIFT - 0.03], list = [];
                for (let y = 0; !y || y < high - 0.05; y += RISE) {
                    list.push(fit(file(name, tier), { mirror: mirror, up: y, cuts: y + RISE < high - 0.05 ? [line, [0, 1, 0, y + RISE]] : [line] }));
                }
                return together(list);
            }
            /** Pieces that only their neighbours change. flags: what they decide, as a string. */
            function template(/** @type {any} */ p, /** @type {boolean} */ mirror, /** @type {string} */ flags) {
                if (!flags) {
                    return file(p.look, p.tier);
                }
                const key = [p.look, p.tier, mirror ? 1 : 0, flags].join("/");
                return templates[key] = templates[key] || (p.has(Slopes) ? roof : gable)(p.look, p.tier, flags, mirror);
            }
            /** Steps that rise along +z over length and drop, up to y = 0 at z = 0. */
            function flight(name, tier, length, drop) {
                const n = Math.max(1, Math.round(length / RUN)), rise = drop / n, run = length / n, tilt = rise / run - STEP / RUN, sides = file(name, tier, "side"), list = [];
                let i;
                for (i = 0; i < n; i++) {
                    list.push(fit(file(name, tier), { mirror: i % 2 > 0, stretch: run / RUN, up: (i + 1) * rise - drop, along: i * run - length, cuts: [[0, -1, 0, drop + 0.4]] }));
                }
                for (i = 0; i * SIDES * RUN < length; i++) {
                    list.push(fit(sides, { tilt: tilt, up: i * SIDES * RUN / run * rise - drop + STEP, along: i * SIDES * RUN - length, cuts: [[0, 0, 1, 0]] }));
                }
                return together(list);
            }
            /** Skirting along the +z side of a foundation, down to y = low. */
            function skirt(tier, low, mirror) {
                const list = [];
                for (let y = 0; y > low; y -= SKIRT) {
                    list.push(fit(file("building/skirt", tier), { mirror: (y / SKIRT % 2 !== 0) !== mirror, up: y, cuts: [[0, -1, 0, -low]] }));
                }
                return together(list);
            }
            /** What the ground decides, at its place in the base: skirting of a foundation, steps from the terrain. */
            function grounded(base, p, ground, h, shade) {
                const at = p.place();
                if (p.has(Flight)) {
                    const shape = base.stepsShape(p, ground);
                    return placed(flight(p.look, p.tier, shape.length, shape.drop), at.x, at.y, at.z, at.turn, shade);
                }
                return placed(together(Grid.DIRS.map(function (dir, d) {
                    if (base.cover(p.i + dir[0], p.k + dir[1], 0)) {
                        return {};
                    }
                    let low = 0;
                    for (let n = -2; n <= 2; n++) {
                        const w = base.toWorld((p.i + dir[0] * 0.5 + dir[1] * n / 4) * C, (p.k + dir[1] * 0.5 + dir[0] * n / 4) * C);
                        low = Math.min(low, ground(w.x, w.z) - base.y);
                    }
                    return placed(skirt(p.tier, low - 0.55, (h * 16 >> d) % 2 > 0), 0, 0, 0, d * Math.PI / 2, 1);
                })), at.x, at.y, at.z, 0, shade);
            }
            return { file: file, template: template, flight: flight, grounded: grounded };
        }
        function roofFlags(base, p) {
            const D = Grid.DIRS;
            function free(d) {
                d = (d + 4) % 4; const c = base.cover(p.i + D[d][0], p.k + D[d][1], p.l); return !c || !c.has(Slopes);
            }
            return "" + (free(p.d + 2) ? 1 : 0) + (free(p.d + 3) ? 1 : 0) + (free(p.d + 1) ? 1 : 0);
        }
        /** Corners shared by walls get one post, ridges one cap: put(key, name, tier, x, y, z, turn) for each of them. */
        function joints(base, put) {
            const posts = {}, caps = {};
            base.pieces.forEach(function (p) {
                const ends = p.get(Posts);
                if (ends) {
                    for (let e = 0; e < 2; e++) {
                        const i = p.i + (p.a ? 0 : e), k = p.k + (p.a ? e : 0), key = i + "," + k + "," + p.l, had = posts[key] || (posts[key] = { x: (i - 0.5) * C, z: (k - 0.5) * C, y: p.l * Grid.STOREY, tier: 0, name: "building/halfpost" });
                        had.tier = Math.max(had.tier, p.tier);
                        if (ends.settings.tall) {
                            had.name = "building/post";
                        }
                    }
                } else if (plain(p)) {
                    const d = Grid.DIRS[p.d], next = base.cover(p.i + d[0], p.k + d[1], p.l);
                    if (Slopes.along(next, p.d)) {
                        return;
                    }
                    const x = (p.i + d[0] / 2) * C, z = (p.k + d[1] / 2) * C, y = p.l * Grid.STOREY + p.get(Slopes).top() + LIFT + 0.06, id = [Math.round(x * 2), Math.round(z * 2), Math.round(y * 10)].join();
                    if (caps[id]) {
                        return;
                    }
                    caps[id] = 1;
                    put("cap" + [id, p.d, p.tier].join(), "building/ridge", p.tier, x, y, z, p.d * Math.PI / 2);
                }
            });
            Object.keys(posts).forEach(function (key) {
                const q = posts[key];
                put([q.name, key, q.tier].join(), q.name, q.tier, q.x, q.y, q.z, 0);
            });
        }
        /** The vertex arrays of a piece at its place in the base. */
        function placed(parts, x, y, z, turn, shade) {
            const c = Math.cos(turn), s = Math.sin(turn), out = {};
            Object.keys(parts).forEach(function (name) {
                const P = parts[name].pos, N = parts[name].nor, K = parts[name].col, size = P.length;
                const pos = new Float32Array(size), nor = new Float32Array(size), col = new Float32Array(size);
                for (let n = 0; n < size; n += 3) {
                    pos[n] = P[n] * c + P[n + 2] * s + x; pos[n + 1] = P[n + 1] + y; pos[n + 2] = -P[n] * s + P[n + 2] * c + z;
                    nor[n] = N[n] * c + N[n + 2] * s; nor[n + 1] = N[n + 1]; nor[n + 2] = -N[n] * s + N[n + 2] * c;
                    col[n] = K[n] * shade; col[n + 1] = K[n + 1] * shade; col[n + 2] = K[n + 2] * shade;
                }
                out[name] = { pos: pos, nor: nor, col: col, uv: new Float32Array(parts[name].uv), box: new THREE.Box3().setFromArray(pos) };
            });
            return out;
        }
        /** One geometry from the arrays of many pieces. */
        function geometryOf(list) {
            let size = 0, at = 0;
            const box = new THREE.Box3();
            list.forEach(function (part) {
                size += part.pos.length; if (part.box) {
                    box.union(part.box);
                }
            });
            const pos = new Float32Array(size), nor = new Float32Array(size), col = new Float32Array(size), uv = new Float32Array(size / 3 * 2);
            list.forEach(function (part) {
                pos.set(part.pos, at); nor.set(part.nor, at); col.set(part.col, at); uv.set(part.uv, at / 3 * 2);
                at += part.pos.length;
            });
            const g = new THREE.BufferGeometry();
            g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
            g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
            if (box.isEmpty()) {
                g.computeBoundingSphere();
            } else {
                g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
            }
            return g;
        }
        function gableFlags(p) {
            const line = p.get(FillsGable).line();
            return (p.a ? line.slice().reverse() : line).map(function (v) {
                return v.toFixed(2);
            }).join("|");
        }
        /** A slope in one direction, cut where others follow. */
        function plain(/** @type {any} */ p) {
            return Slopes.along(p, p.d);
        }
        function flagsOf(base, p) {
            return plain(p) ? roofFlags(base, p) : p.has(FillsGable) ? gableFlags(p) : "";
        }

        /** What the ground and the neighbours decide about a piece, as a string. */
        function footing(base, p, ground) {
            if (p.has(Flight)) {
                const shape = base.stepsShape(p, ground); return [shape.length, shape.drop].join();
            }
            if (!p.has(Footing)) {
                return "";
            }
            return Grid.DIRS.map(function (d) {
                return base.cover(p.i + d[0], p.k + d[1], 0) ? 1 : 0;
            }).join("");
        }

        /** Group that shows a base; call update after every change. */
        function BaseView(base, ground) {
            this.base = base; this.ground = ground; this.group = new THREE.Group(); this.doors = [];
            /* made: arrays of every piece and joint, by all that decides their shape. */
            this.levels = [near, far].map(function (/** @type {any} */ from) {
                return { from: from, group: new THREE.Group(), meshes: {}, made: {} };
            });
            this.lod = InselAdventure.FarShapes.both(THREE, this.levels[0].group, this.levels[1].group, SIMPLER);
            this.group.add(this.lod);
            this.group.position.set(base.x, base.y, base.z); this.group.rotation.y = base.rot;
            this.update();
        }
        BaseView.prototype.update = function () {
            const base = this.base, ground = this.ground, group = this.group, doors = this.doors = [], levels = this.levels;
            let reach = 0;
            levels.forEach(function (/** @type {any} */ level) {
                level.before = level.made; level.made = {}; level.lists = {};
            });
            function keep(key, build) {
                levels.forEach(function (/** @type {any} */ level) {
                    const parts = level.made[key] = level.before[key] || build(level.from), lists = level.lists;
                    Object.keys(parts).forEach(function (name) {
                        (lists[name] = lists[name] || []).push(parts[name]);
                    });
                });
            }
            group.children.filter(function (m) {
                return m.userData.door;
            }).forEach(function (m) {
                group.remove(m);
            });
            base.pieces.forEach(function (p) {
                const at = p.place(), h = hash(p), shade = 0.90 + h * 0.16;
                const door = p.get(Swings);
                if (door) {
                    const mesh = new THREE.Mesh(ghost(p, "").real, mats.wood), hinge = p.d % 2 ? 1 : -1;
                    const c = Math.cos(at.turn), s = Math.sin(at.turn);
                    mesh.position.set(at.x + hinge * DOOR * c, at.y, at.z - hinge * DOOR * s);
                    mesh.castShadow = mesh.receiveShadow = true;
                    mesh.userData.door = true;
                    const leaf = { piece: p, door: door, mesh: mesh, shut: at.turn + (hinge > 0 ? Math.PI : 0), swing: door.open ? 1 : 0, way: p.d > 1 ? 1.75 : -1.75 };
                    mesh.rotation.y = leaf.shut + leaf.swing * leaf.way;
                    group.add(mesh); doors.push(leaf);
                    return;
                }
                const flags = flagsOf(base, p), below = footing(base, p, ground), key = [p.kind, p.tier, at.x, at.y, at.z, at.turn, h].join();
                function onGround(/** @type {any} */ from) {
                    return from.grounded(base, p, ground, h, shade);
                }
                if (p.has(Flight)) {
                    keep(key + "/" + below, onGround); return;
                }
                keep(key + "/" + flags, function (/** @type {any} */ from) {
                    const half = p.has(EitherWay) && h < 0.5 ? Math.PI : 0;
                    return placed(from.template(p, h < 0.5, flags), at.x, at.y, at.z, at.turn + half, shade);
                });
                if (p.has(Footing)) {
                    keep(key + "/below" + below, onGround);
                }
            });
            joints(base, function (key, name, tier, x, y, z, turn) {
                keep(key, function (/** @type {any} */ from) {
                    return placed(from.file(name, tier), x, y, z, turn, 1);
                });
            });
            levels.forEach(function (/** @type {any} */ level) {
                const meshes = level.meshes, lists = level.lists;
                Object.keys(meshes).forEach(function (name) {
                    if (!lists[name]) {
                        level.group.remove(meshes[name]); meshes[name].geometry.dispose(); delete meshes[name];
                    }
                });
                Object.keys(lists).forEach(function (name) {
                    const g = geometryOf(lists[name]);
                    let mesh = meshes[name];
                    const ball = g.boundingSphere;
                    reach = Math.max(reach, ball.center.length() + ball.radius);
                    if (mesh) {
                        mesh.geometry.dispose(); mesh.geometry = g; return;
                    }
                    mesh = meshes[name] = new THREE.Mesh(g, mats[name]);
                    mesh.castShadow = mesh.receiveShadow = true;
                    level.group.add(mesh);
                });
                level.before = level.lists = null;
            });
            this.lod.levels[1].distance = SIMPLER + reach;
        };
        /** Doors swing open and shut. */
        BaseView.prototype.animate = function (dt) {
            for (let n = 0; n < this.doors.length; n++) {
                const leaf = this.doors[n], wanted = leaf.door.open ? 1 : 0;
                if (leaf.swing === wanted) {
                    continue;
                }
                leaf.swing += Math.max(-dt * 2.8, Math.min(dt * 2.8, wanted - leaf.swing));
                leaf.mesh.rotation.y = leaf.shut + leaf.swing * leaf.swing * (3 - 2 * leaf.swing) * leaf.way;
            }
        };
        BaseView.prototype.dispose = function () {
            this.levels.forEach(function (/** @type {any} */ level) {
                for (const name in level.meshes) {
                    level.meshes[name].geometry.dispose();
                }
            });
        };

        /** Shape for the preview, cached: { shape } plain, { real } with colours. */
        function ghost(/** @type {any} */ p, /** @type {string} */ flags) {
            const key = p.look + p.tier + "/" + flags;
            if (ghosts[key]) {
                return ghosts[key];
            }
            const parts = p.has(Flight) ? near.flight(p.look, p.tier, 1.1, 0.95) : near.template(p, false, flags), list = [];
            if (p.has(Footing)) {
                const legs = fit(near.file("building/post", 1), { up: 0.7 - Grid.STOREY });
                [-1, 1].forEach(function (x) {
                    [-1, 1].forEach(function (z) {
                        list.push(placed(legs, x * 1.38, 0, z * 1.38, 0, 1).wood);
                    });
                });
            }
            Object.keys(parts).forEach(function (name) {
                list.push(parts[name]);
            });
            return ghosts[key] = { real: geometryOf(list) };
        }
        return {
            BaseView: BaseView,
            ghost: function (base, p) {
                return ghost(p, flagsOf(base, p)).real;
            }
        };
    }

    InselAdventure.BuildingModels = { create: create, fit: fit };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.BuildingModels;
    }
})(typeof window !== "undefined" ? window : globalThis);
