/**
 * Insel Adventure - everything drawn many times: parts with their levels of detail, the batcher
 * that draws them in chunks, and the grid of colliders that belongs to them.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const CELL = InselAdventure.GridCells.rocks;
    const SEA_ROCK = [0x8b867c, 118, { mossScale: 0.45 }];   // colour, metres up to which moss grows; the stacks are of the same

    function create(THREE, game) {
        const {
            clamp, smooth, LAKES, vnoise, moisture, riverInfo, groundH, groundSlope, scene, phone, atmosphere, photoScans, nature, models, updateGroundTiles,
            treeTex, treeGeo
        } = game;


        /* ================= Instanced rendering =================
           Tens of thousands of detailed trees/objects are grouped into chunks;
           only chunks near the camera are rendered. The much denser background
           forest is streamed separately by ForestStreamer below. */
        const CHUNK = 288;
        /* Detailed crags this far: their far skin flickers where its detail falls
           below a pixel, well beyond the old 80 m. */
        const CRAG_NEAR = 170;
        /* A whole tree (whole-trees.js) of this height changes at the plain distances, a higher one further away. */
        const WHOLE_HIGH = 16, { WholeTree } = InselAdventure.WildAbilities;
        /* Distances from the camera over which trees become simpler. near: the leaves
           of a crown follow the shape key of its file, see crown-levels.js, and
           trunks blend into plainer ones; far: they blend into a flat stand-in. */
        const TREE_LOD_RANGES = {
            high: { near: [16, 48], far: [72, 115] }, medium: { near: [18, 50], far: [72, 108] },
            low: { near: [13, 36], far: [48, 72] }, software: { near: [10, 26], far: [30, 40] }
        };
        const TREE_LOD = { near: { value: new THREE.Vector2() }, far: { value: new THREE.Vector2() } };
        function setTreeLod(quality) {
            const range = TREE_LOD_RANGES[game.softwareRenderer ? "software" : quality];
            TREE_LOD.near.value.fromArray(range.near);
            TREE_LOD.far.value.fromArray(range.far);
        }
        setTreeLod(atmosphere.quality);
        /* Large trees fill the picture for longer: a part so many times wider than the
           "wide" of its kind (see PARTS) blends that much further away. */
        const LARGEST = 1.5;
        /** Width of an instance, from its matrix in an array; next to nothing for what is gone. */
        function sizeOf(/** @type {ArrayLike<number>} */ matrices, /** @type {number} */ i) {
            return Math.hypot(matrices[i * 16] || 0, matrices[i * 16 + 1] || 0, matrices[i * 16 + 2] || 0);
        }
        /** That factor for an instance, from its matrix in an array. The shaders and webgpu-culling.js do the same. */
        function largeness(/** @type {ArrayLike<number>} */ matrices, /** @type {number} */ i, /** @type {number | undefined} */ wide) {
            return wide ? clamp(sizeOf(matrices, i) / wide, 1, LARGEST) : 1;
        }
        /** Is a level of detail needed anywhere between two distances? */
        function lodNeeded(role, minDist, maxDist) {
            const near = TREE_LOD.near.value, far = TREE_LOD.far.value;
            if (role === "near") {
                return minDist < near.y;
            }
            if (role === "mid") {
                return maxDist > near.y && minDist < far.y;
            }
            return maxDist > (role === "far" ? far.x : near.x);
        }
        /* Photographed leaves and blossoms of the undergrowth and the reeds. */
        const leafSheet = photoScans && (function () {
            const texture = new THREE.CanvasTexture(photoScans.leaves.sheet);
            texture.colorSpace = THREE.SRGBColorSpace; texture.flipY = false; texture.anisotropy = 4;
            return texture;
        })();
        /** Material of plants whose geometry lies on that sheet. */
        function sheetMaterial() {
            /* Without the photographs plain, and as dark as they are. */
            if (!leafSheet) {
                return new THREE.MeshLambertMaterial({ color: new THREE.Color(0.3, 0.3, 0.3), vertexColors: true, side: THREE.DoubleSide });
            }
            const material = new THREE.MeshLambertMaterial({ map: leafSheet, alphaTest: 0.42, alphaToCoverage: true, vertexColors: true, side: THREE.DoubleSide });
            return InselAdventure.NatureModels.foliage(material);
        }
        /* Files that are among the parts under a name of their own, with a surface or levels of detail of their own. */
        const PART_OF = { "food/coconut": "coconut", "food/berry": "berry", "nature/shrub": "shrub", "nature/branch": "log", "nature/rock": "rock", "plants/reed": "reed" };
        /** The part that draws a file. @param {string} model @returns {string} */
        function partOf(model) {
            return PART_OF[/** @type {keyof typeof PART_OF} */ (model)] || model;
        }
        let /** @type {Record<string, any>} */ PARTS = {};
        const cragShapes = InselAdventure.Crags.read(THREE, models, InselAdventure.GameData.world.crags);
        (function defineParts() {
            const reedMat = sheetMaterial(), reed = models.shape("plants/reed");
            const foamGeo = new THREE.CircleGeometry(1, 10);
            foamGeo.rotateX(-Math.PI / 2);
            const barkMat = new THREE.MeshLambertMaterial({ map: treeTex.bark, bumpMap: nature.bark.bump, bumpScale: 3 });
            const barkFarMat = new THREE.MeshLambertMaterial({ map: treeTex.bark });
            const pineMat = new THREE.MeshLambertMaterial({ map: nature.pineBark.map, bumpMap: nature.pineBark.bump, bumpScale: 4 }), pineFarMat = new THREE.MeshLambertMaterial({ map: nature.pineBark.map });
            [barkMat, barkFarMat, pineMat, pineFarMat].forEach(function (m) {
                InselAdventure.NatureModels.barkScale(m, 2.0, 0.75); InselAdventure.NatureModels.weathered(m);
            });
            /* Limbs are much thinner than their "around" scale says for a trunk; with
               the trunk's repeats the bark would turn into long stripes. */
            function limbMaterial(bark, scale) {
                const material = new THREE.MeshLambertMaterial(scale ? { map: bark.map, bumpMap: bark.bump, bumpScale: scale } : { map: bark.map });
                InselAdventure.NatureModels.barkScale(material, 0.85, 0.75);
                return InselAdventure.NatureModels.weathered(material);
            }
            function palmMaterial(bump) {
                return new THREE.MeshLambertMaterial(bump ? { map: treeTex.palmBark, bumpMap: nature.palmBark.bump, bumpScale: 3 } : { map: treeTex.palmBark });
            }
            const crownMidMat = nature.leafMaterial();
            const crownFarMat = nature.farMaterial("canopyFar");
            const rockMat = nature.rockMaterial(0xffffff, 118);
            /* lods: simpler twins of tree parts that every tree blends into with
               distance (see TREE_LOD). far: twin for whole distant chunks.
               closer: finer shapes than geo, the finest first, each until so many
               metres away (sized: so many times the size of the single thing);
               farCasts: geo throws a shadow too. */
            PARTS = {
                trunk:    { geo: treeGeo.trunk, material: barkMat, cast: true, receive: true, wide: 2.6, lods: [{ role: "rest", geo: treeGeo.trunkFar, material: barkFarMat }] },
                pineTrunk:{ geo: treeGeo.pineTrunk, material: pineMat, cast: true, receive: true, wide: 2.6, lods: [{ role: "rest", geo: treeGeo.pineTrunkFar, material: pineFarMat }] },
                palmTrunk:{ geo: treeGeo.palmTrunk, material: palmMaterial(true), cast: true, receive: true, lods: [{ role: "rest", geo: treeGeo.palmTrunkFar, material: palmMaterial(true) }] },
                canopyWillow:{ geo: treeGeo.canopyWillow, material: nature.willowLeafMaterial(), cast: true, receive: true, wide: 4.5, lods: [
                    { role: "mid", geo: treeGeo.canopyWillowMid, material: nature.willowLeafMaterial() }, { role: "far", geo: treeGeo.canopyWillowFar, material: nature.farMaterial("canopyWillowFar") }] },
                branch:   { geo: treeGeo.branch, material: limbMaterial(nature.bark, 3), cast: true, receive: true, lods: [{ role: "rest", geo: treeGeo.branchFar, material: limbMaterial(nature.bark) }] },
                treeSoil: { geo: treeGeo.mound, material: InselAdventure.PitModel.soil(THREE), receive: true, lods: [] },
                treeRoots: { geo: treeGeo.roots, material: limbMaterial(nature.bark, 3), cast: true, receive: true, lods: [] },
                pineBranch:{ geo: treeGeo.branch, material: limbMaterial(nature.pineBark, 4), cast: true, receive: true, lods: [{ role: "rest", geo: treeGeo.branchFar, material: limbMaterial(nature.pineBark) }] },
                frond:    { geo: treeGeo.frond, material: nature.frondMaterial(), cast: true, receive: true, lods: [
                    { role: "mid", geo: treeGeo.frondMid, material: nature.frondMaterial() }, { role: "far", geo: treeGeo.frondFar, material: nature.frondMaterial(true) }] },
                palmHeart:{ geo: treeGeo.palmHeart, material: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), cast: true, receive: true },
                canopy:   { geo: treeGeo.canopy, material: nature.leafMaterial(), cast: true, receive: true, wide: 4.5, lods: [
                    { role: "mid", geo: treeGeo.canopyMid, material: crownMidMat }, { role: "far", geo: treeGeo.canopyFar, material: crownFarMat }] },
                canopyBig:{ geo: treeGeo.canopyBig, material: nature.leafMaterial(), cast: true, receive: true, wide: 4.5, lods: [
                    { role: "mid", geo: treeGeo.canopyBigMid, material: nature.leafMaterial() }, { role: "far", geo: treeGeo.canopyBigFar, material: nature.farMaterial("canopyBigFar") }] },
                pine:     { geo: treeGeo.pine, material: nature.leafMaterial(), cast: true, receive: true, wide: 4.5, lods: [
                    { role: "mid", geo: treeGeo.pineMid, material: nature.leafMaterial() }, { role: "far", geo: treeGeo.pineFar, material: nature.farMaterial("pineFar") }] },
                shrub:    { geo: treeGeo.shrub, material: nature.leafMaterial(), receive: true, wide: 4.5, lods: [
                    { role: "mid", geo: treeGeo.shrubMid, material: crownMidMat }, { role: "far", geo: treeGeo.shrubFar, material: nature.farMaterial("shrubFar") }] },
                rock:     { geo: nature.geo.rockFar, material: rockMat, cast: true, receive: true, sized: true, farCasts: true, closer: InselAdventure.GameData.display.stones.map(function (/** @type {{ until: number }} */ level, /** @type {number} */ i) {
                    return { geo: i ? nature.geo.rockLess[i - 1] : nature.geo.rock, material: rockMat, until: level.until };
                }), solid: nature.geo.rock },
                coconut:  { geo: treeGeo.coconut, material: new THREE.MeshLambertMaterial({ vertexColors: true }), cast: true },
                berry:    { geo: treeGeo.berry, material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0 }) },
                log:      { geo: treeGeo.log, material: new THREE.MeshLambertMaterial({ map: treeTex.bark, vertexColors: true, color: 0xc7a87f }), cast: true, receive: true },
                reed:     { geo: reed, material: reedMat, receive: true, far: { geo: InselAdventure.FarShapes.of(THREE, reed), material: reedMat } },
                foam:     { geo: foamGeo, material: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72, depthWrite: false }) }
            };
            /* Large rocks by the sea, dark at the foot. */
            const { models: blocks, near } = InselAdventure.GameData.shore.blocks, blockMat = nature.rockMaterial(...SEA_ROCK);
            blockMat.vertexColors = true;
            blocks.forEach(function (/** @type {string} */ model) {
                const geo = models.shape(model);
                PARTS[model] = { geo: InselAdventure.FarShapes.of(THREE, geo), material: blockMat, closer: [{ geo: geo, material: blockMat, until: near }], sized: true, farCasts: true, solid: geo, cast: true, receive: true };
            });
            /* Whole trees from a file: three parts each, that change with the distance all at once. */
            Object.keys(game.whole).forEach(function (kind) {
                const set = game.whole[kind], leaf = set.leafMaterial(), leafLess = set.leafMaterial(), limb = set.limbMaterial(), limbLess = set.limbMaterial();
                const bark = set.barkMaterial(true), barkLess = set.barkMaterial(false);
                const wind = InselAdventure.Wilds.settings(kind, WholeTree).wind, boughs = set.boughs.map(function (/** @type {any} */ bough, /** @type {number} */ i) {
                    const names = WholeTree.bough(kind, i);
                    PARTS[names.limb] = { geo: bough.limb, material: limb, felled: set.limbMaterial };
                    PARTS[names.leaf] = { geo: bough.leaves, material: leaf, felled: set.leafMaterial };
                    return names;
                });
                set.trees.forEach(function (/** @type {any} */ tree, /** @type {number} */ i) {
                    const names = WholeTree.parts(kind, i), shared = { cast: true, receive: true, wide: WHOLE_HIGH, wind: wind, reach: tree.reach };
                    PARTS[names.trunk] = Object.assign({ geo: tree.trunk, material: bark, felled: function () {
                        return set.barkMaterial(true, tree.foot);
                    }, lods: [{ role: "rest", geo: tree.trunkLess, material: barkLess }] }, shared);
                    PARTS[names.limb] = Object.assign({ geo: tree.limbs, material: limb, felled: set.limbMaterial,
                        lods: [{ role: "mid", geo: tree.limbsLess, material: limbLess }] }, shared);
                    PARTS[names.crown] = Object.assign({ geo: tree.leaves, material: leaf, felled: set.leafMaterial, boughs: boughs,
                        lods: [{ role: "mid", geo: tree.leavesLess, material: leafLess }, { role: "far", geo: tree.flat, material: set.flatMaterial(tree) }] }, shared);
                });
            });
            const fruitMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 });
            /* The same surface as the slopes, so the crags belong to the mountain. */
            function cragMaterial(side) {
                return InselAdventure.NatureModels.rock(new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0, envMapIntensity: 0.10, side: side }), nature.rockTextures, "1.0", 118, { object: false });
            }
            /* The skin for the distance is open behind; where a crag tops a ridge one looks at it from there. */
            const cragMat = cragMaterial(THREE.FrontSide), cragFarMat = cragMaterial(THREE.DoubleSide);
            cragShapes.forEach(function (/** @type {any} */ shape) {
                PARTS[shape.kind.model] = { geo: shape.far, material: cragFarMat, closer: [{ geo: shape.near, material: cragMat, until: CRAG_NEAR }], behindGround: true, cast: true, receive: true };
            });
            /* What else lies in piles is drawn as its file says. */
            InselAdventure.Wilds.able(InselAdventure.WildAbilities.Pile).forEach(function (/** @type {any} */ one) {
                InselAdventure.Wilds.get(one.kind).models.forEach(function (/** @type {string} */ model) {
                    if (partOf(model) === model) {
                        PARTS[model] = { geo: models.shape(model), material: new THREE.MeshLambertMaterial({ vertexColors: true }), cast: true, receive: true };
                    }
                });
            });
            /* The same for what stands in clumps. */
            InselAdventure.Wilds.able(InselAdventure.WildAbilities.InClumps).forEach(function (/** @type {any} */ one) {
                const model = InselAdventure.Wilds.get(one.kind).models[0];
                if (partOf(model) === model) {
                    PARTS[model] = { geo: models.shape(model), material: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), receive: true };
                }
            });
            InselAdventure.FruitTrees.NAMES.forEach(function (kind) {
                PARTS[kind] = { geo: treeGeo[kind], material: fruitMat };
            });
        })();
        const _up = new THREE.Vector3(0, 1, 0);
        function qEuler(x, y, z) {
            return new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
        }
        function qDir(dx, dy, dz) {
            return new THREE.Quaternion().setFromUnitVectors(_up, new THREE.Vector3(dx, dy, dz).normalize());
        }

        /**
         * Batches static instanced parts into spatial chunks and culls chunks by
         * distance. Entries stay addressable so individual trees/nodes can be
         * hidden, shaken or regrown without rebuilding a chunk.
         */
        /**
         * A geometry with attributes of its own beside those of another one, whose
         * vertices exist only once in memory.
         */
        function sharedGeometry(base) {
            const geo = new THREE.BufferGeometry(), shared = Object.keys(base.attributes);
            shared.forEach(function (name) {
                geo.setAttribute(name, base.attributes[name]);
            });
            geo.setIndex(base.index);
            base.groups.forEach(function (g) {
                geo.addGroup(g.start, g.count, g.materialIndex);
            });
            geo.boundingBox = base.boundingBox; geo.boundingSphere = base.boundingSphere;
            /* Disposing frees the buffers of all attributes: let go of the borrowed ones first. */
            geo.dispose = function () {
                shared.forEach(function (name) {
                    geo.deleteAttribute(name);
                });
                geo.setIndex(null);
                THREE.BufferGeometry.prototype.dispose.call(geo);
            };
            return geo;
        }
        class InstanceBatcher {
            constructor(sceneRef, parts, software) {
                this.scene = sceneRef;
                this.parts = parts;
                this.software = software;
                this.buckets = {};
                this.chunkMap = {};
                this.chunkList = [];
                this.lastKey = "";
                this.lastBucket = null;
                this.dummy = new THREE.Object3D();
                this.tmpColor = new THREE.Color();
            }
            add(part, x, y, z, quat, sx, sy, sz, color, ref) {
                const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
                const key = cx + "," + cz + "|" + part;
                let bucket;
                if (key === this.lastKey) {
                    bucket = this.lastBucket;
                } else {
                    bucket = this.buckets[key];
                    if (!bucket) {
                        bucket = this.buckets[key] = { part: part, cx: cx, cz: cz, entries: [] };
                    }
                    this.lastKey = key; this.lastBucket = bucket;
                }
                const entry = { part: part, x: x, y: y, z: z, q: quat, sx: sx, sy: sy, sz: sz, color: color, mesh: null, index: -1 };
                bucket.entries.push(entry);
                if (ref) {
                    ref.entry = entry;
                }
                return entry;
            }
            write(entry, factor) {
                entry.factor = factor;
                this.dummy.position.set(entry.x + (entry.ox || 0), entry.y, entry.z + (entry.oz || 0));
                this.dummy.quaternion.copy(entry.q);
                const f = entry.gone ? 0.0001 : factor == null ? 1 : Math.max(factor, 0.0001);
                this.dummy.scale.set(entry.sx * f, entry.sy * f * (entry.stubble || 1), entry.sz * f);
                this.dummy.updateMatrix();
                entry.mesh.setMatrixAt(entry.index, this.dummy.matrix);
                entry.mesh.instanceMatrix.needsUpdate = true;
                entry.mesh.userData.changed = true;
            }
            /**
             * Draws only those instances of a source mesh that are close enough for a
             * level of detail. A chunk is far wider than the reach of the detailed
             * levels, and folded-up instances would still cost all their vertices.
             */
            addView(chunk, source, geo, material, cast) {
                const n = source.count, view = new THREE.InstancedMesh(sharedGeometry(geo), material, n);
                view.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
                if (source.instanceColor) {
                    view.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
                }
                if (source.userData.fadeAttr) {
                    view.geometry.setAttribute("aFade", new THREE.InstancedBufferAttribute(new Float32Array(n).fill(1), 1));
                }
                view.boundingSphere = source.boundingSphere;
                view.castShadow = cast; view.receiveShadow = source.receiveShadow;
                view.matrixAutoUpdate = view.visible = false;
                view.count = 0;
                view.userData.shadowShare = source.userData.shadowShare;
                view.renderOrder = source.renderOrder;
                view.userData.sifted = true;   // webgpu-culling.js may draw some of them only
                view.userData.source = source; view.userData.picked = []; view.userData.members = [];
                this.scene.add(view);
                chunk.views.push(view);
                return view;
            }
            /** Chooses again what a view draws; picked instances are copied to the front. */
            pickView(view, cx, cz) {
                const from = view.userData.source.instanceMatrix.array, role = view.userData.role, wide = view.userData.wide, span = view.userData.span, sized = view.userData.sized, margin = 14, members = view.userData.members;
                let count = 0, same = !view.userData.stale;
                for (let i = 0, n = view.userData.source.count; i < n; i++) {
                    const d = Math.hypot(from[i * 16 + 12] - cx, from[i * 16 + 14] - cz);
                    const large = role ? largeness(from, i, wide) : sized ? sizeOf(from, i) : 1;
                    if (!(role ? lodNeeded(role, (d - margin) / large, (d + margin) / large) : d >= span[0] * large && d < span[1] * large)) {
                        continue;
                    }
                    if (members[count] !== i) {
                        members[count] = i; same = false;
                    }
                    count++;
                }
                if (members.length !== count) {
                    members.length = count; same = false;
                }
                /* Standing still or walking a few steps mostly changes nothing. */
                if (same) {
                    view.visible = count > 0; return;
                }
                function far(i) {
                    return Math.hypot(from[i * 16 + 12] - cx, from[i * 16 + 14] - cz);
                }
                view.userData.picked = members.slice().sort(function (a, b) {
                    return far(a) - far(b);
                });   // near ones hide far ones
                this.copyView(view);
            }
            copyView(view) {
                const source = view.userData.source, picked = view.userData.picked;
                view.userData.stale = false;
                view.count = picked.length;
                view.visible = picked.length > 0;
                if (picked.length) {
                    InselAdventure.ViewCulling.enclose(THREE, view, source.instanceMatrix.array, picked);
                }
                [[source.instanceMatrix, view.instanceMatrix, 16], [source.instanceColor, view.instanceColor, 3], [source.userData.fadeAttr, view.geometry.attributes.aFade, 1]].forEach(function (pair) {
                    if (!pair[0] || !picked.length) {
                        return;
                    }
                    const from = pair[0].array, to = pair[1].array, size = pair[2];
                    for (let i = 0; i < picked.length; i++) {
                        for (let k = 0, a = picked[i] * size, b = i * size; k < size; k++) {
                            to[b + k] = from[a + k];
                        }
                    }
                    pair[1].clearUpdateRanges();
                    pair[1].addUpdateRange(0, picked.length * size);
                    pair[1].needsUpdate = true;
                });
            }
            /** Call every frame: carry changes of single instances over to what is drawn. */
            flush() {
                for (let i = 0; i < this.chunkList.length; i++) {
                    const views = this.chunkList[i].views;
                    for (let j = 0; j < views.length; j++) {
                        if (!views[j].userData.source.userData.changed) {
                            continue;
                        }
                        if (views[j].visible) {
                            this.copyView(views[j]);
                        } else {
                            views[j].userData.stale = true;
                        }
                    }
                    for (let j = 0; j < views.length; j++) {
                        views[j].userData.source.userData.changed = false;
                    }
                }
            }
            /** All entries of some parts before finalize(). */
            pending(parts) {
                const self = this, list = [];
                Object.keys(this.buckets).forEach(function (key) {
                    if (parts[self.buckets[key].part]) {
                        list.push.apply(list, self.buckets[key].entries);
                    }
                });
                return list;
            }
            /** Take entries out before finalize(), e.g. of thinned-out trees. */
            drop(entries) {
                entries.forEach(function (entry) {
                    entry.dropped = true;
                });
            }
            finalize() {
                const self = this;
                Object.keys(this.buckets).forEach(function (key) {
                    const bucket = self.buckets[key];
                    bucket.entries = bucket.entries.filter(function (entry) {
                        return !entry.dropped;
                    });
                    if (!bucket.entries.length) {
                        delete self.buckets[key];
                    }
                });
                // View distances grew with the doubled tree size. Every part of a
                // tree (trunk, branches, crown/fronds, fruit) shares one distance,
                // so a tree can never lose its crown while its trunk stays visible.
                const viewDistances = {
                    shrub: 520, reed: 480, foam: 580, berry: 260, log: 320, rock: 840,
                    trunk: 980, pineTrunk: 980, palmTrunk: 980, canopyWillow: 980, branch: 980, pineBranch: 980, canopy: 980, pine: 980,
                    canopyBig: 980, frond: 980, palmHeart: 980, coconut: 130
                };
                // One bounding sphere per chunk, shared by every part mesh in it:
                // frustum culling then makes a single coherent decision for the
                // whole chunk instead of culling trunk, branches and canopy
                // independently (which left bare trunks without crowns on screen).
                const chunkSpheres = {};
                Object.keys(this.buckets).forEach(function (key) {
                    const bucket = self.buckets[key];
                    const ckey = bucket.cx + "," + bucket.cz;
                    let range = chunkSpheres[ckey];
                    if (!range) {
                        range = chunkSpheres[ckey] = { minY: 1e9, maxY: -1e9 };
                    }
                    bucket.entries.forEach(function (entry) {
                        range.minY = Math.min(range.minY, entry.y);
                        range.maxY = Math.max(range.maxY, entry.y + Math.abs(entry.sy));
                    });
                });
                Object.keys(chunkSpheres).forEach(function (ckey) {
                    const parts = ckey.split(",");
                    const range = chunkSpheres[ckey];
                    const halfY = Math.max((range.maxY - range.minY) / 2, 1);
                    range.sphere = new THREE.Sphere(
                        new THREE.Vector3((Number(parts[0]) + 0.5) * CHUNK,
                            (range.minY + range.maxY) / 2,
                            (Number(parts[1]) + 0.5) * CHUNK),
                        Math.hypot(CHUNK / 2, CHUNK / 2, halfY) + 48);
                });
                Object.keys(this.buckets).forEach(function (key, share) {
                    const bucket = self.buckets[key];
                    const def = self.parts[bucket.part];
                    const mesh = new THREE.InstancedMesh(def.closer ? sharedGeometry(def.geo) : def.geo, def.material, bucket.entries.length);
                    mesh.userData.sifted = !!def.closer;   // needs a geometry of its own for that
                    if (game.fading.FADE_PARTS[bucket.part]) {
                        game.fading.ensureFadeAttribute(mesh, bucket.entries.length, bucket.part);
                    }
                    if (def.far) {
                        mesh.userData.lods = [{ geo: mesh.geometry, material: mesh.material }, def.far];
                    }
                    mesh.castShadow = !!def.cast;
                    mesh.receiveShadow = !!def.receive;
                    if (def.behindGround) {
                        mesh.renderOrder = InselAdventure.DrawOrder.CRAGS;
                    }
                    mesh.userData.shadowShare = share;
                    mesh.boundingSphere =
            chunkSpheres[bucket.cx + "," + bucket.cz].sphere.clone();
                    mesh.userData.viewDist = (viewDistances[bucket.part] || 980) *
            (self.software ? 0.07 : (phone ? 0.72 : 1));
                    /* Distances count from the chunk centre: what can be picked up must
                       show even to a player standing in the chunk's far corner. */
                    if (PICKUP_PARTS[bucket.part]) {
                        mesh.userData.viewDist = Math.max(mesh.userData.viewDist, CHUNK * 0.71 + 45);
                    }
                    mesh.matrixAutoUpdate = false;
                    bucket.entries.forEach(function (entry, idx) {
                        entry.mesh = mesh; entry.index = idx;
                        self.dummy.position.set(entry.x, entry.y, entry.z);
                        self.dummy.quaternion.copy(entry.q);
                        self.dummy.scale.set(entry.sx, entry.sy, entry.sz);
                        self.dummy.updateMatrix();
                        mesh.setMatrixAt(idx, self.dummy.matrix);
                        if (entry.color != null) {
                            mesh.setColorAt(idx, setTint(self.tmpColor, entry.color));
                        }
                    });
                    mesh.instanceMatrix.needsUpdate = true;
                    if (mesh.instanceColor) {
                        mesh.instanceColor.needsUpdate = true;
                    }
                    mesh.updateMatrix();
                    InselAdventure.ViewCulling.enclose(THREE, mesh);
                    const ckey = bucket.cx + "," + bucket.cz;
                    let chunk = self.chunkMap[ckey];
                    if (!chunk) {
                        chunk = self.chunkMap[ckey] = {
                            cx: (bucket.cx + 0.5) * CHUNK, cz: (bucket.cz + 0.5) * CHUNK, meshes: [], views: []
                        };
                        self.chunkList.push(chunk);
                    }
                    const reach = SMALL_PARTS[bucket.part];
                    if (def.closer) {
                        /* Detailed next to the viewer, plain beyond; a far chunk is drawn as a whole. */
                        let from = 0;
                        def.closer.concat({ geo: def.geo, material: def.material, until: Infinity }).forEach(function (/** @type {{ geo: any, material: any, until: number }} */ level) {
                            const view = self.addView(chunk, mesh, level.geo, level.material, level.until < Infinity || !!def.farCasts);
                            view.userData.span = [from, level.until]; view.userData.sized = def.sized;
                            from = level.until;
                        });
                        mesh.castShadow = false;
                        mesh.userData.farOnly = true;
                        self.scene.add(mesh);
                        chunk.meshes.push(mesh);
                    } else if (def.lods || reach) {
                        const view = self.addView(chunk, mesh, def.geo, def.material, mesh.castShadow);
                        if (def.lods) {
                            view.userData.role = "near"; view.userData.wide = def.wide;
                        } else {
                            view.userData.span = [0, reach];
                        }
                    } else {
                        self.scene.add(mesh);
                        chunk.meshes.push(mesh);
                    }
                    /* Simpler twins share the matrices, colours and fading. */
                    (def.lods || []).forEach(function (lod) {
                        if (lod.role === "mid") {
                            Object.assign(self.addView(chunk, mesh, lod.geo, lod.material, mesh.castShadow).userData, { role: "mid", wide: def.wide });
                            return;
                        }
                        const twin = new THREE.InstancedMesh(sharedGeometry(lod.geo), lod.material, 1);
                        twin.geometry.setAttribute("aFade", mesh.userData.fadeAttr);
                        twin.instanceMatrix = mesh.instanceMatrix;
                        twin.instanceColor = mesh.instanceColor;
                        twin.count = bucket.entries.length;
                        InselAdventure.ViewCulling.enclose(THREE, twin);
                        twin.boundingSphere = mesh.boundingSphere;
                        twin.userData.viewDist = mesh.userData.viewDist;
                        twin.userData.role = lod.role;
                        twin.userData.shadowShare = share;
                        twin.castShadow = mesh.castShadow && lod.role !== "far";
                        twin.matrixAutoUpdate = false;
                        self.scene.add(twin);
                        chunk.meshes.push(twin);
                    });
                });
                this.buckets = {};
            }
            updateVisibility(cx, cz) {
                const farDist = phone ? 270 : 330;   // from the chunk centre
                for (let i = 0; i < this.chunkList.length; i++) {
                    const chunk = this.chunkList[i];
                    const dx = chunk.cx - cx, dz = chunk.cz - cz;
                    const d2 = dx * dx + dz * dz, near = d2 < Math.pow(CHUNK * 0.71 + Math.max(150, TREE_LOD.far.value.y * LARGEST + 14), 2);
                    for (let v = 0; v < chunk.views.length; v++) {
                        if (near) {
                            this.pickView(chunk.views[v], cx, cz);
                        } else {
                            chunk.views[v].visible = false;
                        }
                    }
                    for (let j = 0; j < chunk.meshes.length; j++) {
                        const vd = chunk.meshes[j].userData.viewDist || 980;
                        chunk.meshes[j].visible = d2 < vd * vd && !(near && chunk.meshes[j].userData.farOnly);
                        const role = chunk.meshes[j].userData.role, reach = CHUNK * 0.71 + 14;
                        if (role && !lodNeeded(role, Math.sqrt(d2) - reach, Math.sqrt(d2) + reach)) {
                            chunk.meshes[j].visible = false;
                        }
                        const lods = chunk.meshes[j].userData.lods;
                        if (lods) {
                            const lod = lods[d2 > farDist * farDist ? 1 : 0];
                            chunk.meshes[j].geometry = lod.geo;
                            chunk.meshes[j].material = lod.material;
                        }
                    }
                }
                if (game.forest) {
                    game.forest.forestStreamer.update(cx, cz, false);
                }
            }
        }
        /** Instance colours are hex values or, where they go beyond white, linear [r, g, b]. */
        function setTint(color, value) {
            return Array.isArray(value) ? color.fromArray(value) : color.setHex(value);
        }
        /** A hex tint times one of a form's colour factors. */
        function tinted(hex, factors, roll) {
            if (!factors) {
                return hex;
            }
            const f = factors[Math.min(factors.length - 1, Math.floor(roll * factors.length))], c = new THREE.Color(hex);
            return [c.r * f[0], c.g * f[1], c.b * f[2]];
        }
        /** Kind of tree that grows at a place; roll 0..1 chooses among those that like it there. */
        function treeFormAt(x, z, y, pine, roll) {
            const moist = moisture(x, z);
            /* Fresh water makes its banks moist whatever the noise says:
               birches gather there and on moist forest edges, in groves. */
            const ri = riverInfo(x, z);
            let freshDist = ri && !ri.dry ? ri.dist : 9999;
            for (let i = 0; i < LAKES.length; i++) {
                freshDist = Math.min(freshDist,
                    Math.max(0, Math.hypot(LAKES[i].x - x, LAKES[i].z - z) - LAKES[i].r * 0.9));
            }
            const fresh = 1 - smooth(18, 170, freshDist);
            return InselAdventure.TreeSpecies[pine ? "pine" : "leafy"](roll, {
                dry: moist < -0.3 && fresh < 0.25 ? 1 : 0,
                wet: Math.max(smooth(-0.1, 0.5, moist), fresh * 0.92),
                bloom: smooth(0.62, 0.80, 0.5 + 0.5 * vnoise(x * 0.0062 + 41.3, z * 0.0062 - 17.9)),
                grove: smooth(0.58, 0.82, 0.5 + 0.5 * vnoise(x * 0.0048 - 23.1, z * 0.0048 + 31.7)),
                high: smooth(60, 120, y),
                upland: smooth(16, 44, y),
                steep: smooth(0.45, 0.85, groundSlope(x, z)),
                warm: smooth(-100, 320, z),
                fresh: fresh,
                /* From the edge of the water: a river is some 6 m wide to either side. */
                bank: 1 - smooth(6, 40, ri && !ri.dry ? Math.min(freshDist, Math.max(0, ri.dist - 6 * ri.width)) : freshDist)
            });
        }
        /* Ripe and green coconuts in the crown of a palm. */
        const RIPE_NUT = 0x9a7348, GREEN_NUT = 0x86a044;
        /* Fruit is too small to be seen beyond this many metres. */
        const SMALL_PARTS = { coconut: 110, berry: 80, palmHeart: 180 };
        InselAdventure.FruitTrees.NAMES.forEach(function (kind) {
            SMALL_PARTS[kind] = 90;
        });
        const PICKUP_PARTS = { coconut: 1, berry: 1, shrub: 1, log: 1, rock: 1 };
        const instanceBatcher = new InstanceBatcher(scene, PARTS, game.softwareRenderer);
        const _dummy = new THREE.Object3D();
        const _tmpColor = new THREE.Color();
        /* Every visible stone of some size is hammer work, not only the big
           registered boulders: the medium rocks and scree of the stone
           fields, river banks and coasts are instanced "rock" parts, so they
           are registered here as they are placed. A registered rock shrinks
           per hammer hit, yields stone (and rarely more) and finally goes;
           its remaining hits persist in the save by registration id, exactly
           like the boulders. */
        const hammerRocks = [], hammerRockGrid = {}, { LooseRock, Crumbles } = InselAdventure.WildAbilities;
        const loose = InselAdventure.Wilds.able(LooseRock)[0], crumbles = InselAdventure.Wilds.ability(loose.kind, Crumbles);
        function registerHammerRock(entry) {
            const size = Math.max(entry.sx, entry.sz);
            if (size < loose.ability.settings.from) {
                return;
            }
            const maxHits = crumbles.blowsFor(size);
            const rock = { id: hammerRocks.length, kind: loose.kind, x: entry.x, z: entry.z, s: size,
                entry: entry, y0: entry.y, maxHits: maxHits, hitsLeft: maxHits,
                shake: 0, colliderR: entry.collider ? entry.collider.r : 0 };
            entry.hammerRock = rock;
            hammerRocks.push(rock);
            const key = Math.floor(entry.x / CELL) + "," + Math.floor(entry.z / CELL);
            (hammerRockGrid[key] = hammerRockGrid[key] || []).push(rock);
        }
        /** Shrink a registered rock to its remaining hits, or take it away. */
        function updateHammerRock(rock) {
            const entry = rock.entry, scale = crumbles.scale(rock.hitsLeft, rock.maxHits);
            entry.gone = rock.hitsLeft <= 0;
            entry.y = rock.y0 - (1 - scale) * rock.s * 0.3;
            if (entry.mesh && !entry.dropped) {
                writeEntry(entry, scale);
            }
            if (entry.collider) {
                entry.collider.dead = rock.hitsLeft <= 0;
                entry.collider.r = rock.colliderR * scale;
            }
        }
        function addInstance(part, x, y, z, quat, sx, sy, sz, color, ref) {
            const entry = instanceBatcher.add(part, x, y, z, quat, sx, sy, sz, color, ref);
            if (PARTS[part].solid) {
                entry.collider = addRockCollider(entry);
            }
            if (part === "rock") {
                registerHammerRock(entry);
            } else if (part === "shrub") {
                addBushCollider(entry);
            }
            return entry;
        }
        function writeEntry(entry, factor) {
            instanceBatcher.write(entry, factor);
        }
        function finalizeInstances() {
            instanceBatcher.finalize();
        }
        function updateChunkVisibility(cx, cz) {
            instanceBatcher.updateVisibility(cx, cz); updateGroundTiles(cx, cz);
        }

        /* Everything solid on the ground; see collision.js. */
        const collisionGrid = new InselAdventure.CollisionGrid(40);
        function addCollider(x, z, r, built) {
            return collisionGrid.add(x, z, r, built);
        }
        /* Stones too low to be in the way: one steps onto them. Kept apart, because
           planting looks at everything in collisionGrid. */
        const stepStones = new InselAdventure.CollisionGrid(40);
        /** Upper side of a drawn stone; matrix() is asked when someone comes near. */
        function stoneTop(geo, matrix) {
            return InselAdventure.meshTop(function () {
                const at = geo.attributes.position, index = geo.index, m = matrix(), v = new THREE.Vector3(), out = [];
                for (let i = 0, n = index ? index.count : at.count; i < n; i++) {
                    v.fromBufferAttribute(at, index ? index.getX(i) : i).applyMatrix4(m);
                    out.push(v.x, v.y, v.z);
                }
                return out;
            });
        }
        /** Rocks are solid when they are too high to step over. */
        function addRockCollider(entry) {
            const axes = [[1, 0, 0, entry.sx], [0, 1, 0, entry.sy * 0.9], [0, 0, 1, entry.sz]].map(function (a) {
                return new THREE.Vector3(a[0], a[1], a[2]).applyQuaternion(entry.q).multiplyScalar(a[3] * 0.95).toArray();
            });
            const top = entry.y + 0.9 * Math.hypot(axes[0][1], axes[1][1], axes[2][1]) - groundH(entry.x, entry.z);
            if (top < 0.12) {
                return null;
            }
            const f = InselAdventure.ellipsoidFootprint(entry.x, entry.z, axes), low = top < 0.42;
            return (low ? stepStones : collisionGrid).addCapsule(f.ax, f.az, f.bx, f.bz, f.r * 0.92, {
                rock: true, top: low ? InselAdventure.ellipsoidTop(entry.x, entry.y, entry.z, axes, null) : stoneTop(PARTS[entry.part].solid, function () {
                    return new THREE.Matrix4().compose(new THREE.Vector3(entry.x, entry.y, entry.z), entry.q, new THREE.Vector3(entry.sx, entry.sy, entry.sz));
                })
            });
        }
        /** Bushes give way: the player can wade in, only the middle is solid. */
        function addBushCollider(entry) {
            collisionGrid.addShape({ x: entry.x, z: entry.z, r: entry.sx * 0.95, soft: true, core: entry.sx > 0.55 ? 0.40 : 0, entry: entry });
        }
        /* Trees need room: collects what a spot in the forest has to keep clear of. */
        function rockWithin(x, z, r) {
            let hit = false;
            collisionGrid.near(x, z, function (c) {
                if (c.rock && InselAdventure.CollisionGrid.distance(c, x, z) < r) {
                    hit = true;
                }
            });
            return hit;
        }

        return {
            SEA_ROCK, TREE_LOD, LARGEST, setTreeLod, lodNeeded, largeness, leafSheet, sheetMaterial, get PARTS() {
                return PARTS;
            }, partOf, cragShapes, _up, qEuler, qDir, sharedGeometry, setTint, tinted,
            treeFormAt, RIPE_NUT, GREEN_NUT, instanceBatcher, _dummy, _tmpColor, hammerRocks, hammerRockGrid, updateHammerRock, addInstance,
            writeEntry, finalizeInstances, updateChunkVisibility, collisionGrid, addCollider, stepStones, stoneTop, rockWithin
        };
    }

    InselAdventure.Instancing = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Instancing;
    }
})(typeof window !== "undefined" ? window : globalThis);
