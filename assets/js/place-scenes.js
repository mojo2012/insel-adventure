/**
 * Insel Adventure - what stands in a place, from a scene file.
 *
 * One glTF file (.glb) in assets/scenes for every furnished place, in the frame of the
 * place: x to the side, y up from the door sill, z out of the hill. Properties of the
 * objects in it say what they are for (assets/scenes/README.md):
 *
 *   radius    a round obstacle of that many metres at the origin of the object
 *   find      the find with that id (relics.js) lies here
 *   picture   a painting on the wall behind, width x height metres
 *   solid     never drawn: a box one bumps into and stands on, in the open
 *   sign      writing, by its key in the language files, width x height metres
 *   plant     a shrub of the game with that tint
 *   vein      ore of that kind (catalogs.js) for the pickaxe, in the wall behind
 *   model     a model of assets/models stands here, like "props/barrel"; the mesh of the
 *             object itself only shows it in the editor
 *   ground    stands on the ground wherever the file is used: its height counts from there
 *   until     with all below it only there until that has happened (relics.js)
 *   part      with all below it kept apart, for the code that moves it, under this name
 *
 * All else is to look at. A material with the property surface is drawn with that
 * material of the places, tinted to the colour in the file, and everything of one
 * surface becomes a single mesh, no matter how many objects it is in the editor. The
 * shape key "far" is what an object looks like further away (far-shapes.js).
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const MeshTools = InselAdventure.MeshTools || require("./mesh-tools.js").MeshTools;
    const FarShapes = InselAdventure.FarShapes || require("./far-shapes.js");

    /** Triangles of one surface out of many meshes, as one mesh. */
    class Heap {
        constructor() {
            this.parts = []; this.corners = this.indices = 0;
        }
        /** g: the shape; tint: rgb of these triangles as a share of the colour of the material, times the paint of the corners. */
        add(/** @type {any} */ g, tint, world) {
            const corners = g.attributes.position.count;
            this.parts.push({ shape: g, tint: tint, world: world });
            this.corners += corners;
            this.indices += g.index ? g.index.count : corners;
        }
        mesh(THREE, material) {
            /* Room for all corners of the parts; a part may use fewer. */
            const pos = new Float32Array(this.corners * 3), nor = new Float32Array(this.corners * 3), col = new Float32Array(this.corners * 3), uv = new Float32Array(this.corners * 2);
            const idx = this.corners > 65535 ? new Uint32Array(this.indices) : new Uint16Array(this.indices);
            let used = 0, next = 0;
            const normals = new THREE.Matrix3();
            this.parts.forEach(function (part) {
                const world = part.world, g = part.shape, at = g.attributes.position, normal = g.attributes.normal, own = g.attributes.uv, paint = g.attributes.color, order = g.index;
                const m = world.elements, n = normals.getNormalMatrix(world).elements, flip = world.determinant() < 0, count = (order || at).count, taken = new Int32Array(at.count).fill(-1);
                for (let i = 0; i < count; i++) {
                    /* A mirrored object has its corners the other way round. */
                    const k = flip && i % 3 ? i + (i % 3 === 1 ? 1 : -1) : i, j = order ? order.getX(k) : k;
                    if (taken[j] < 0) {
                        taken[j] = used;
                        const x = at.getX(j), y = at.getY(j), z = at.getZ(j), a = normal.getX(j), b = normal.getY(j), c = normal.getZ(j), o = used * 3, q = used * 2;
                        const px = pos[o] = m[0] * x + m[4] * y + m[8] * z + m[12], py = pos[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13], pz = pos[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
                        let nx = n[0] * a + n[3] * b + n[6] * c, ny = n[1] * a + n[4] * b + n[7] * c, nz = n[2] * a + n[5] * b + n[8] * c;
                        const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
                        nor[o] = nx /= l; nor[o + 1] = ny /= l; nor[o + 2] = nz /= l;
                        col[o] = part.tint[0]; col[o + 1] = part.tint[1]; col[o + 2] = part.tint[2];
                        if (paint) {
                            col[o] *= paint.getX(j); col[o + 1] *= paint.getY(j); col[o + 2] *= paint.getZ(j);
                        }
                        if (own) {
                            uv[q] = own.getX(j); uv[q + 1] = own.getY(j);
                        } else if (Math.abs(ny) > 0.7) {
                            uv[q] = px / 2; uv[q + 1] = pz / 2;
                        } else {
                            uv[q] = (Math.abs(nx) > Math.abs(nz) ? pz : px) / 2; uv[q + 1] = py / 2;
                        }
                        used++;
                    }
                    idx[next++] = taken[j];
                }
            });
            const all = { position: pos.slice(0, used * 3), normal: nor.slice(0, used * 3), uv: uv.slice(0, used * 2), color: col.slice(0, used * 3) };
            return new THREE.Mesh(MeshTools.bufferGeometry(THREE, all, new THREE.BufferAttribute(idx, 1)), material);
        }
    }

    /**
     * Things that are there together: { group, far, obstacles [x, z, radius], solids, signs },
     * drawn in one mesh for every surface; far is the same with the simpler shapes for
     * further away, or null if levels was not asked for. frame: matrix of what moves as a whole; all in
     * it counts from there, and the group stands in its place.
     */
    class Stock {
        constructor(THREE, mats, levels, frame) {
            this.THREE = THREE; this.mats = mats; this.group = new THREE.Group(); this.obstacles = []; this.solids = []; this.signs = []; this.heaps = {};
            this.far = levels ? new THREE.Group() : null; this.farHeaps = {};
            /** Surfaces that have simpler shapes at all. @type {Set<string>} */
            this.simpler = new Set();
            this.inner = frame ? frame.clone().invert() : null;
            if (frame) {
                frame.decompose(this.group.position, this.group.quaternion, this.group.scale);
            }
            if (this.far) {
                this.far.position.copy(this.group.position); this.far.quaternion.copy(this.group.quaternion); this.far.scale.copy(this.group.scale);
            }
        }
        /** world: where it stands. */
        add(mesh, world) {
            if (this.inner) {
                world = new this.THREE.Matrix4().multiplyMatrices(this.inner, world);
            }
            this.put(this.group, this.heaps, mesh.geometry, mesh.material, world);
            if (this.far) {
                const far = FarShapes.of(this.THREE, mesh.geometry);
                this.put(this.far, this.farHeaps, far, mesh.material, world);
                if (far !== mesh.geometry) {
                    this.simpler.add(mesh.material.userData.surface);
                }
            }
        }
        put(/** @type {any} */ group, /** @type {any} */ heaps, /** @type {any} */ shape, /** @type {any} */ material, /** @type {any} */ world) {
            const THREE = this.THREE, surface = material.userData.surface, like = this.mats[surface];
            if (!like) {
                const own = new THREE.Mesh(shape, material);
                world.decompose(own.position, own.quaternion, own.scale);
                group.add(own);
                return;
            }
            /* Paint in a file ends at 1. */
            const c = material.color, base = like.color, bright = material.userData.bright || 1;
            (heaps[surface] = heaps[surface] || new Heap()).add(shape, [c.r / base.r * bright, c.g / base.g * bright, c.b / base.b * bright], world);
        }
        finish() {
            Object.keys(this.heaps).forEach((surface) => {
                const mesh = this.heaps[surface].mesh(this.THREE, this.mats[surface]);
                this.group.add(mesh);
                if (this.far && !this.simpler.has(surface)) {
                    this.far.add(new this.THREE.Mesh(mesh.geometry, mesh.material));
                }
            });
            Object.keys(this.farHeaps).forEach((surface) => {
                if (this.simpler.has(surface) && this.farHeaps[surface].indices) {
                    this.far.add(this.farHeaps[surface].mesh(this.THREE, this.mats[surface]));
                }
            });
            return { group: this.group, far: this.far, obstacles: this.obstacles, solids: this.solids, signs: this.signs };
        }
    }

    /**
     * A mesh as one of the boxes one bumps into and stands on (SolidBoxes): { x, z, hx,
     * hz, rot, y0, y1, y2 }. Its top may slope from the back (-z) down or up to the front.
     */
    function boxOf(THREE, mesh, world, rot) {
        const c = Math.cos(rot), s = Math.sin(rot), at = mesh.geometry.attributes.position, v = new THREE.Vector3(), corners = [], box = new THREE.Box3();
        for (let i = 0; i < at.count; i++) {
            v.fromBufferAttribute(at, i).applyMatrix4(world);
            corners.push(new THREE.Vector3(v.x * c - v.z * s, v.y, v.x * s + v.z * c));
        }
        box.setFromPoints(corners);
        const mid = box.getCenter(new THREE.Vector3()), half = box.getSize(v).multiplyScalar(0.5);
        function top(end) {
            return corners.reduce(function (high, p) {
                return (p.z - mid.z) * end > 0 ? Math.max(high, p.y) : high;
            }, box.min.y);
        }
        return { x: mid.x * c + mid.z * s, z: mid.z * c - mid.x * s, hx: half.x, hz: half.z, rot: rot, y0: box.min.y, y1: top(-1), y2: top(1) };
    }

    /**
     * What the file of a place holds: { group, far (see Stock), obstacles [x, z, radius],
     * finds { id: { x, y, z, rot } }, paintings { picture, at, rot, width, height },
     * veins { ore, x, y, z, nx, nz }, solids (see boxOf), signs { phrase, at, turn, width,
     * height, dark }, plants { kind, matrix, tint }, until { event: { group, obstacles, solids, signs,
     * x, y, z } }, parts { name: the same } }.
     * mats: materials of the places by the name of their surface. models: ModelStore, for
     * files that refer to models. ground(x, z): height of the ground, for files that stand
     * in more than one place. levels: with the simpler shapes for further away.
     */
    function read(THREE, root, mats, models, ground, /** @type {boolean | undefined} */ levels) {
        const all = new Stock(THREE, mats, levels), finds = {}, paintings = [], veins = [], plants = [], until = {}, parts = {};
        const at = new THREE.Vector3(), out = new THREE.Vector3();
        /* lift: how much higher the ground is here than in the file. */
        function visit(o, stock, lift) {
            const given = o.userData;
            let world = o.matrixWorld;
            if (given.ground && ground) {
                lift = ground(world.elements[12], world.elements[14]);
            }
            if (lift) {
                world = new THREE.Matrix4().makeTranslation(0, lift, 0).multiply(world);
            }
            at.setFromMatrixPosition(world);
            out.setFromMatrixColumn(world, 2);
            const rot = Math.atan2(out.x, out.z);
            if (given.until) {
                stock = new Stock(THREE, mats, false);
                until[given.until] = { stock: stock, x: at.x, y: at.y, z: at.z };
            }
            if (given.part) {
                stock = new Stock(THREE, mats, levels, world);
                parts[given.part] = { stock: stock, x: at.x, y: at.y, z: at.z };
            }
            if (given.radius) {
                stock.obstacles.push([at.x, at.z, given.radius]);
            }
            if (given.find) {
                finds[given.find] = { x: at.x, y: at.y, z: at.z, rot: rot };
            }
            if (given.picture) {
                paintings.push({ picture: given.picture, at: at.toArray(), rot: rot, width: given.width, height: given.height });
            }
            if (given.vein) {
                veins.push({ ore: given.vein, x: at.x, y: at.y, z: at.z, nx: Math.sin(rot), nz: Math.cos(rot) });
            }
            if (given.sign) {
                const stand = stock.inner ? new THREE.Matrix4().multiplyMatrices(stock.inner, world) : world, place = new THREE.Vector3(), turn = new THREE.Quaternion();
                stand.decompose(place, turn, new THREE.Vector3());
                stock.signs.push({ phrase: given.sign, at: place.toArray(), turn: turn, width: given.width, height: given.height, dark: !!given.dark });
            }
            if (given.plant) {
                plants.push({ kind: given.plant, matrix: world.clone(), tint: given.tint || "#ffffff" });
            }
            if (given.model) {
                models.file(given.model).traverse(function (part) {
                    if (part.isMesh) {
                        stock.add(part, new THREE.Matrix4().multiplyMatrices(world, part.matrixWorld));
                    }
                });
            }
            if (given.solid) {
                stock.solids.push(boxOf(THREE, o, world, rot));
            } else if (o.isMesh && !given.model) {
                stock.add(o, world);
            }
            o.children.forEach(function (child) {
                visit(child, stock, lift);
            });
        }
        root.updateMatrixWorld(true);
        visit(root, all, 0);
        [until, parts].forEach(function (set) {
            Object.keys(set).forEach(function (name) {
                const u = set[name];
                set[name] = Object.assign(u.stock.finish(), { x: u.x, y: u.y, z: u.z });
            });
        });
        return Object.assign(all.finish(), { finds: finds, paintings: paintings, veins: veins, plants: plants, until: until, parts: parts });
    }

    InselAdventure.PlaceScenes = { read: read };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.PlaceScenes;
    }
})(typeof window !== "undefined" ? window : globalThis);
