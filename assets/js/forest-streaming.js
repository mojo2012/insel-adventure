/**
 * Insel Adventure - the dense forest, grown and dropped chunk by chunk around the player.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(THREE, game) {
        const {
            config, terrain, scene, TREE_LOD, LARGEST, lodNeeded, largeness, qEuler, qDir, setTint, tinted, treeFormAt, rockWithin
        } = game;
        const { Wilds, WildAbilities: { TreeShape, Timber, Broadleaf, Conifer, treeCan } } = InselAdventure;
        const WHOLE_CROWN = 9;   // which draw of the tree its colour of leaves is


        /**
         * Streamed background forest at the configured density.
         *
         * Detailed registered trees (fellable, with branches and fruit) cannot be
         * multiplied by 50 across a 4 km island as individual scene objects.
         * Instead this streamer generates trees in 144-unit chunks around the
         * camera at config.targetForestDensity (50x the previous core-forest
         * density), disposes far chunks, and keeps entries solid and fellable.
         * Generation is deterministic per chunk, so felled trees and building
         * clearings survive chunk disposal and the save game.
         *
         * Streamed trees are built from exactly the same realistic parts as the
         * detailed trees (see PARTS): the tapered, bent trunk with root flare and
         * bark texture, branches reaching from the trunk into the crown, the
         * leaf-card crowns and the needle-branch pines. There
         * is no separate background tree model. Each chunk holds one InstancedMesh
         * per part type and level of detail (TREE_LOD), and trees blend between the
         * levels one by one in the shader. Every crown is anchored on its
         * trunk end (including
         * the trunk bend), so no crown floats or sits shifted beside its trunk at
         * any distance. Only near trees cast shadows, and only at high quality;
         * that, flat distant crowns, chunk culling and instancing are what keep the dense forest fast.
         */
        class ForestStreamer {
            constructor(sceneRef, terrainModel, cfg, software, parts) {
                this.scene = sceneRef;
                this.terrain = terrainModel;
                this.config = cfg;
                this.parts = parts;
                // Trees are prepared this far beyond their blending range, so moving
                // never shows a tree that lacks its next level of detail.
                this.lodMargin = 15;
                this.stale = [];
                this.camX = 0;
                this.camZ = 0;
                this.chunkSize = 144;
                this.spacing = 1 / Math.sqrt(cfg.targetForestDensity);
                this.viewRadius = software ? 35 : InselAdventure.LightEdition.amounts(false).forest;
                this.chunks = {};
                // id -> { at: game hours, dir: direction the trunk lies in or null }
                this.felled = new Map();
                this.cleared = new Set();      // ids taken away for good (world-edits.js)
                this.candidates = new Map();   // forest spots, see candidateAt()
                this.hits = new Map();         // id -> axe hits, survives chunk rebuilds
                this.exclusions = [];          // clearings {x,z,r}: the island's own, then those of buildings
                this.natural = 0;              // how many are the island's own and outlast a new game
                this.visibleTrees = 0;
                this.generatedChunks = 0;
                this.missing = [];
                this.dummy = new THREE.Object3D();
                this.tmpColor = new THREE.Color();
                // Instance colour tints over the bark/leaf/needle textures, matching
                // the detailed trees' palette.
                this.trunkCols = [0xc7a87f, 0xb08a64, 0xbd9a72, 0xa37f5c];
                this.leafCols = [0xe8f4d2, 0xd6ecba, 0xc2e2a4, 0xf2f6d8, 0xbfe0ae];
                this.dryCols = [0xf0df9e, 0xe6d28c, 0xdcc47e];
                this.pineCols = [0xd8ecd2, 0xc4e2c0, 0xe4f0d4];
            }
            /**
             * Expand one streamed tree into realistic part instances (trunk,
             * branches, canopy or pine tiers), appended to the per-part lists.
             * Proportions come from the tree's form (tree-species.js).
             * The trunk geometry bends toward +X with its tip at local x = 0.06,
             * so the crown centre is placed on that bent trunk end, exactly as
             * the detailed trees (tree-planting.js) anchor their crowns via axisPoint().
             */
            buildEntryParts(entry, lists) {
                const H = entry.height;
                const cosY = Math.cos(entry.yaw), sinY = Math.sin(entry.yaw);
                const self = this;
                // Rotate a tree-local offset into world space around the trunk base.
                function place(lx, ly, lz) {
                    return {
                        x: entry.x + lx * cosY + lz * sinY,
                        y: entry.y + ly,
                        z: entry.z - lx * sinY + lz * cosY
                    };
                }
                function push(part, pos, quat, sx, sy, sz, color) {
                    lists[part].push({
                        entry: entry, x: pos.x, y: pos.y, z: pos.z, quat: quat,
                        sx: sx, sy: sy, sz: sz, color: !entry.burnt ? color : part === "treeSoil" ? 0x9a8c80 : 0x51463f
                    });
                }
                function pickCol(cols, salt) {
                    const i = Math.floor(self.hash01(entry.gx, entry.gz, salt) * cols.length);
                    return cols[Math.min(i, cols.length - 1)];
                }
                const form = entry.form, shade = InselAdventure.TreeSpecies.colourRoll(form, entry.x, entry.z);
                const shape = treeCan(form, TreeShape).constructor.parts, own = game.wholeOf(form);
                const trunkCol = own ? pickCol(own.about.bark, 8)
                    : tinted(pickCol(this.trunkCols, 8), form.bark, shade);
                /* Age-coherent proportions: saplings have slim stems and small
                   crowns, veterans massive trunks and broad crowns - not a
                   uniform scale of every part. */
                const age = entry.ageFactor || 1;
                const widthF = InselAdventure.TreeAgeRules.trunkWidthFactor(age);
                const crownF = InselAdventure.TreeAgeRules.crownFactor(age);
                const trunkH = form.trunkFrac * H, trunkW = form.trunkWidth * H * widthF;
                const { trunk: trunkPart, limb: limbPart, crown: plainCrown } = own || shape;
                const stands = { x: entry.x, y: entry.y, z: entry.z }, turn = qEuler(0, entry.yaw, 0);
                if (own) {
                    push(trunkPart, stands, turn, H, H, H, trunkCol);
                } else {
                    push(trunkPart, stands, turn, trunkW, trunkH, trunkW, trunkCol);
                }
                const { cliffs } = game, byRock = !!cliffs && cliffs.crags.near(entry.x, entry.z, 3.2);
                const mound = game.moundAt(function (x, z) {
                    return self.terrain.groundHeightAt(x, z);
                }, entry.x, entry.z, trunkW, byRock ? Infinity : 0);
                if (mound) {
                    push("treeSoil", mound, mound.q, mound.r, mound.r, mound.r, 0xffffff);
                }
                /* Beside rock the foot of a tree holds on with roots. */
                if (mound && byRock) {
                    push("treeRoots", { x: entry.x, y: mound.y, z: entry.z }, mound.q, mound.r * 1.15, mound.r, mound.r * 1.15, trunkCol);
                }
                if (form.tiers) {
                    // The needle tiers wrap the trunk axis, which bends with the height.
                    const along = form.tiers.from / form.trunkFrac, tierRad = form.tiers.rad * H * crownF;
                    push("pine", place(0.06 * along * along * trunkW, form.tiers.from * H, 0), qEuler(0, entry.yaw, 0),
                        tierRad, form.tiers.height * H, tierRad, tinted(pickCol(this.pineCols, 9), form.leaf, shade));
                    return;
                }
                const leafCols = entry.pine ? this.pineCols : entry.dry ? this.dryCols : this.leafCols;
                function leafCol(salt) {
                    return tinted(pickCol(leafCols, salt), form.leaf, shade);
                }
                if (own) {
                    push(limbPart, stands, turn, H, H, H, trunkCol);
                    push(plainCrown, stands, turn, H, H, H, leafCol(WHOLE_CROWN));
                    return;
                }
                // Main crown centred exactly over the bent trunk end.
                const top = place(0.06 * trunkW, trunkH, 0);
                const mainRad = form.mainRad * H * crownF;
                const sink = form.sink || 0.58, cy = top.y + mainRad * form.squash * sink, crownPart = form.crown || plainCrown;
                if (!form.bare) {
                    push(crownPart, { x: top.x, y: cy, z: top.z },
                        qEuler(form.tilt, entry.yaw + form.spin, -form.tilt * 0.7),
                        mainRad, mainRad * form.squash, mainRad, leafCol(9));
                }
                // Side crowns, each carried by a branch from inside the trunk into
                // the underside of its foliage mass.
                /* Young trees carry fewer side crowns; veterans the full set. */
                const sideCount = age < 0.42 ? 1 : age < 0.78 ? 2 : form.sides.length;
                const sides = form.sides.slice(0, sideCount);
                sides.forEach(function (side, i) {
                    const rad = side.rad * H * crownF;
                    const blob = place(
                        0.06 * trunkW + Math.cos(side.angle) * side.dist * H,
                        trunkH + mainRad * form.squash * sink + side.dy * H,
                        Math.sin(side.angle) * side.dist * H);
                    const base = place(
                        0.06 * side.baseFrac * side.baseFrac * trunkW,
                        side.baseFrac * trunkH, 0);
                    const dx = blob.x - base.x;
                    const dy = blob.y - rad * form.squash * 0.25 - base.y;
                    const dz = blob.z - base.z;
                    const len = Math.hypot(dx, dy, dz);
                    const thick = game.limbWidth(trunkPart, trunkW, side.baseFrac, 0.215 * H * widthF);
                    push(limbPart, base, qDir(dx, dy, dz), thick, len * 1.18, thick, trunkCol);
                    if (!form.bare) {
                        push(crownPart, blob,
                            qEuler(form.tilt * (i % 2 ? -0.8 : 0.9), entry.yaw + form.spin + i * 1.7,
                                form.tilt * 0.6),
                            rad, rad * form.squash, rad, leafCol(20 + i));
                    }
                });
            }
            hash01(a, b, c) {
                let n = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) +
          Math.imul(c | 0, 974634211);
                n = Math.imul(n ^ (n >>> 13), 1274126177);
                return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
            }
            excluded(x, z) {
                /* Read once, see sampleGround in meadow.js. */
                const { oldPaths, cliffs } = game;
                if (game.riverside.riverCourses && game.riverside.riverCourses.streams.length && game.riverside.riverCourses.inStream(x, z, 0.3)) {
                    return true;
                }
                if (oldPaths && oldPaths.keepsFree(x, z)) {
                    return true;
                }
                if (cliffs && cliffs.crags.near(x, z, 1.4)) {
                    return true;
                }
                /* The lava has swallowed what stood in it; on ash nothing grows. */
                if (game.lava && (game.lava.plan.ash(x, z) || game.lava.plan.edge(x, z) < InselAdventure.LavaContact.SWALLOWED)) {
                    return true;
                }
                /* Small sites slip through the coarse grid of the forest mask. */
                if (this.terrain.places && this.terrain.places.opened && this.terrain.places.late(x, z, 1)) {
                    return true;
                }
                for (let i = 0; i < this.exclusions.length; i++) {
                    const e = this.exclusions[i];
                    const dx = x - e.x, dz = z - e.z;
                    if (dx > e.r || dx < -e.r || dz > e.r || dz < -e.r) {
                        continue;
                    }
                    if (dx * dx + dz * dz < e.r * e.r) {
                        return true;
                    }
                }
                return false;
            }
            /**
             * The tree that wants to grow in one cell of the forest grid, or null.
             * Only depends on the cell, so neighbouring chunks agree about it.
             */
            candidateAt(gx, gz) {
                const key = (gx + 32768) * 65536 + gz + 32768;
                let spot = this.candidates.get(key);
                if (spot !== undefined) {
                    return spot;
                }
                spot = this.makeCandidate(gx, gz);
                this.candidates.set(key, spot);
                return spot;
            }
            maskAt(x, z) {
                const step = InselAdventure.PlantCover.FOREST_STEP, mx = Math.round(x / step), mz = Math.round(z / step);
                const key = -((mx + 32768) * 65536 + mz + 32768) - 1;
                let mask = this.candidates.get(key);
                if (mask === undefined) {
                    mask = this.terrain.forestMaskAt(mx * step, mz * step);
                    this.candidates.set(key, mask);
                }
                return mask;
            }
            makeCandidate(gx, gz) {
                const steps = Math.floor(this.chunkSize / this.spacing);
                const cx = Math.floor(gx / steps), cz = Math.floor(gz / steps);
                const x = cx * this.chunkSize + (gx - cx * steps + 0.5 + (this.hash01(gx, gz, 1) - 0.5) * 0.92) * this.spacing;
                const z = cz * this.chunkSize + (gz - cz * steps + 0.5 + (this.hash01(gx, gz, 2) - 0.5) * 0.92) * this.spacing;
                const mask = this.maskAt(x, z);
                if (this.hash01(gx, gz, 3) > mask) {
                    return null;
                }
                const y = this.terrain.groundHeightAt(x, z);
                if (y < 2.2 || this.terrain.slopeAt(x, z) > 1.05) {
                    return null;
                }
                const isPine = y > 52 || (z < -650 && this.hash01(gx, gz, 4) < 0.55);
                const group = isPine ? Conifer : Broadleaf;
                /* Organic age distribution: per-tree roll mixed with grove
                   noise (age clusters) and a forest-edge bias (saplings near
                   clearings/edges where the forest mask is low). */
                const grove = this.terrain.noise.value(x * 0.0038 + 13.7, z * 0.0038 + 7.1);
                const ageRoll = this.hash01(gx, gz, 12) + grove * 0.22 - (mask < 0.45 ? 0.08 : 0);
                const age = InselAdventure.TreeAgeRules.ageFor(ageRoll, this.hash01(gx, gz, 13));
                const height = group.height * age.factor * (0.92 + this.hash01(gx, gz, 5) * 0.16);
                /* An ancient giant's trunk is metres wide: never on a trail. */
                if (age.factor > 2.3 && this.terrain.trailDistanceAt(x, z) < 14) {
                    return null;
                }
                const room = InselAdventure.TreeSpacingRules.radiusFor(height, group.room);
                return {
                    gx: gx, gz: gz, x: x, y: y, z: z, pine: isPine, age: age, height: height, room: room,
                    grows: game.planting.treeRoomAt(x, z, room) && !rockWithin(x, z, 0.5 + height * 0.02) ? undefined : false
                };
            }
            /**
             * Does the candidate become a tree? Taller trees claim their ground first;
             * a smaller one only grows where no growing taller tree is too close.
             */
            grows(spot) {
                if (spot.grows !== undefined) {
                    return spot.grows;
                }
                const reach = Math.ceil((spot.room + 8.5) / this.spacing) + 1;
                for (let dz = -reach; dz <= reach; dz++) {
                    for (let dx = -reach; dx <= reach; dx++) {
                        const other = dx || dz ? this.candidateAt(spot.gx + dx, spot.gz + dz) : null;
                        if (!other || other.height <= spot.height || other.grows === false) {
                            continue;
                        }
                        const min = spot.room + other.room, ox = other.x - spot.x, oz = other.z - spot.z;
                        if (ox * ox + oz * oz < min * min && this.grows(other)) {
                            return (spot.grows = false);
                        }
                    }
                }
                return (spot.grows = true);
            }
            generateChunk(cx, cz) {
                const key = cx + "," + cz;
                if (this.chunks[key]) {
                    return this.chunks[key];
                }
                if (this.candidates.size > 150000) {
                    this.candidates.clear();
                }
                const size = this.chunkSize;
                const steps = Math.floor(size / this.spacing);
                const self = this;
                const entries = [];
                const /** @type {Record<string, any>} */ partLists = { trunk: [], pineTrunk: [], canopyWillow: [], treeSoil: [], treeRoots: [], branch: [], pineBranch: [], canopy: [], pine: [] };
                Object.keys(this.parts).forEach(function (/** @type {string} */ name) {
                    if (self.parts[name].wind != null) {   // of whole trees
                        partLists[name] = [];
                    }
                });
                for (let iz = 0; iz < steps; iz++) {
                    for (let ix = 0; ix < steps; ix++) {
                        const gx = cx * steps + ix, gz = cz * steps + iz;
                        const spot = this.candidateAt(gx, gz);
                        if (!spot || !this.grows(spot) || this.excluded(spot.x, spot.z) || this.terrain.waterDepthAt(spot.x, spot.z) > 0.05) {
                            continue;
                        }
                        const id = gx + ":" + gz, isPine = spot.pine;
                        let height = spot.height;
                        if (this.cleared.has(id)) {
                            continue;
                        }
                        const ageFactor = spot.age.factor, ageClass = spot.age.ageClass;
                        let form = treeFormAt(spot.x, spot.z, spot.y, isPine, this.hash01(gx, gz, 7));
                        const timber = Wilds.settings(form.kind, Timber);
                        const hp = InselAdventure.TreeAgeRules.hitsFor(ageFactor, timber.hits);
                        /* Beside the lava only a charred trunk is left, and it burns. */
                        const { lava } = game, burnt = !!lava && lava.plan.edge(spot.x, spot.z) < InselAdventure.LavaContact.BURNS;
                        if (burnt) {
                            form = InselAdventure.TreeSpecies.BARE;
                        }
                        /* Small kinds stay below their neighbours; the room they keep does not change. */
                        height *= form.size || 1;
                        const own = game.wholeOf(form);
                        const entry = {
                            id: id, gx: gx, gz: gz, x: spot.x, z: spot.z, y: spot.y - 0.12, height: height,
                            ageFactor: ageFactor, ageClass: ageClass,
                            pine: isPine,
                            r: own ? game.wholeRadius(own, height) : Math.max(0.10, form.trunkWidth * height * InselAdventure.TreeAgeRules.trunkWidthFactor(ageFactor) * 0.25),
                            hp: Math.max(1, hp - (this.hits.get(id) || 0)), maxHp: hp,
                            wood: InselAdventure.TreeAgeRules.woodFor(ageFactor, timber.wood),
                            label: burnt ? phrase("forestStreaming.burningTree") : InselAdventure.TreeSpecies.labelFor(form, ageClass),
                            burnt: burnt,
                            streamed: true,
                            // Felled trees stay in the list: their stump and trunk lie here.
                            felled: this.felled.has(id),
                            yaw: this.hash01(gx, gz, 6) * Math.PI * 2,
                            form: form, kind: form.kind,
                            tint: 0.82 + this.hash01(gx, gz, 11) * 0.36,
                            dry: this.terrain.moistureAt(spot.x, spot.z) < -0.3,
                            parts: []
                        };
                        entries.push(entry);
                        this.buildEntryParts(entry, partLists);
                    }
                }
                const chunk = {
                    cx: cx, cz: cz, entries: entries, meshes: [], parts: {}, genCamX: 0, genCamZ: 0
                };
                // One bounding sphere for the whole chunk, shared by every part
                // mesh (near and far LOD alike): trunk, branches and canopy are
                // frustum-culled together, never independently. Per-part spheres
                // dropped the canopy of near chunks while their trunks stayed
                // visible, leaving bare trunks without crowns.
                let minY = 1e9, maxY = -1e9;
                entries.forEach(function (entry) {
                    minY = Math.min(minY, entry.y);
                    maxY = Math.max(maxY, entry.y + entry.height);
                });
                if (!entries.length) {
                    minY = 0; maxY = 1;
                }
                chunk.sphere = new THREE.Sphere(
                    new THREE.Vector3((cx + 0.5) * size, (minY + maxY) / 2,
                        (cz + 0.5) * size),
                    Math.hypot(size / 2, size / 2, (maxY - minY) / 2) + 52);
                // Matrices and colours once per tree part; meshes only copy them.
                Object.keys(partLists).forEach(function (part) {
                    const list = partLists[part];
                    if (!list.length) {
                        return;
                    }
                    const data = chunk.parts[part] = {
                        entries: list.map(function (inst) {
                            return inst.entry;
                        }),
                        matrix: new Float32Array(list.length * 16), color: new Float32Array(list.length * 3)
                    };
                    list.forEach(function (inst, idx) {
                        self.dummy.position.set(inst.x, inst.y, inst.z);
                        self.dummy.quaternion.copy(inst.quat);
                        self.dummy.scale.set(inst.sx, inst.sy, inst.sz);
                        self.dummy.updateMatrix();
                        self.dummy.matrix.toArray(data.matrix, idx * 16);
                        setTint(self.tmpColor, inst.color).multiplyScalar(inst.entry.tint).toArray(data.color, idx * 3);
                    });
                });
                this.buildMeshes(chunk);
                this.chunks[key] = chunk;
                this.generatedChunks++;
                entries.forEach(function (entry) {
                    if (entry.felled) {
                        game.felling.layFelledTree(entry, self.felled.get(entry.id).dir, false);
                    }
                });
                return chunk;
            }
            /** Distances of the nearest and farthest tree a chunk can hold. */
            chunkRange(chunk) {
                const half = this.chunkSize / 2;
                const dx = Math.abs(this.camX - (chunk.cx + 0.5) * this.chunkSize), dz = Math.abs(this.camZ - (chunk.cz + 0.5) * this.chunkSize);
                return { min: Math.hypot(Math.max(0, dx - half), Math.max(0, dz - half)), max: Math.hypot(dx + half, dz + half) };
            }
            onlyFar(chunk) {
                return this.chunkRange(chunk).min > TREE_LOD.far.value.y * LARGEST + this.lodMargin;
            }
            /**
             * One InstancedMesh per tree part and level of detail, holding the trees
             * that can need it at the current camera position. The shader blends
             * between the levels by distance.
             */
            buildMeshes(chunk) {
                const self = this, margin = this.lodMargin;
                chunk.genCamX = this.camX; chunk.genCamZ = this.camZ;
                chunk.onlyFar = this.onlyFar(chunk);
                chunk.entries.forEach(function (entry) {
                    entry.parts = [];
                    entry.camDist = Math.hypot(entry.x - self.camX, entry.z - self.camZ);
                });
                Object.keys(chunk.parts).forEach(function (part, share) {
                    const data = chunk.parts[part], def = self.parts[part];
                    [{ role: "near", geo: def.geo, material: def.material }].concat(def.lods).forEach(function (lod) {
                        const picked = [];
                        data.entries.forEach(function (entry, i) {
                            const large = largeness(data.matrix, i, def.wide);
                            if ((!entry.felled || InselAdventure.TreeSpecies.FOOT_PARTS[part]) && lodNeeded(lod.role, (entry.camDist - margin) / large, (entry.camDist + margin) / large)) {
                                picked.push(i);
                            }
                        });
                        if (!picked.length) {
                            return;
                        }
                        picked.sort(function (a, b) {
                            return data.entries[a].camDist - data.entries[b].camDist;
                        });   // near ones hide far ones
                        const mesh = new THREE.InstancedMesh(lod.geo, lod.material, picked.length);
                        game.fading.ensureFadeAttribute(mesh, picked.length, part);
                        const colors = new Float32Array(picked.length * 3);
                        picked.forEach(function (from, to) {
                            const entry = data.entries[from];
                            let k;
                            for (k = 0; k < 16; k++) {
                                mesh.instanceMatrix.array[to * 16 + k] = data.matrix[from * 16 + k];
                            }
                            for (k = 0; k < 3; k++) {
                                colors[to * 3 + k] = data.color[from * 3 + k];
                            }
                            entry.parts.push({ mesh: mesh, index: to });
                        });
                        mesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
                        /* Every tree within the reach of the shadow map casts one, however simply it is drawn. */
                        mesh.castShadow = !!def.cast && lod.role !== "far";
                        mesh.receiveShadow = !!def.receive && lod.role !== "far";
                        mesh.userData.shadowShare = share + (chunk.cx & 1) + (chunk.cz & 1) * 2;
                        // Shared by all parts: a chunk is culled as a whole, so no tree
                        // loses its crown while its trunk stays visible.
                        mesh.boundingSphere = chunk.sphere;
                        InselAdventure.ViewCulling.enclose(THREE, mesh);
                        mesh.matrixAutoUpdate = false;
                        self.scene.add(mesh);
                        chunk.meshes.push(mesh);
                    });
                });
            }
            removeMeshes(chunk) {
                chunk.meshes.forEach((mesh) => {
                    this.scene.remove(mesh);
                    mesh.geometry.dispose();   // per-mesh clone carrying aFade
                    mesh.dispose();
                });
                chunk.meshes = [];
            }
            /** Call every frame: grow the next missing chunk or refresh one that is out of date. */
            step() {
                const next = this.missing.shift();
                if (next) {
                    this.generateChunk(next.gx, next.gz); return;
                }
                const item = this.stale.shift();
                if (!item || this.chunks[item.chunk.cx + "," + item.chunk.cz] !== item.chunk) {
                    return;
                }
                this.removeMeshes(item.chunk);
                this.buildMeshes(item.chunk);
            }
            /** The blending distances changed: refresh every chunk step by step. */
            refreshLod() {
                Object.keys(this.chunks).forEach((key) => {
                    this.chunks[key].genCamX = 1e9;
                });
            }
            disposeChunk(key) {
                const chunk = this.chunks[key];
                if (!chunk) {
                    return;
                }
                this.removeMeshes(chunk);
                chunk.entries.forEach(function (entry) {
                    if (entry.felled) {
                        game.felling.removeFelledTree(entry);
                    }
                });
                delete this.chunks[key];
            }
            /** Queue missing and outdated chunks for step() and dispose far ones; force: do it all now. */
            update(cx, cz, force) {
                this.camX = cx;
                this.camZ = cz;
                const size = this.chunkSize;
                const radius = Math.ceil(this.viewRadius / size);
                const ccx = Math.floor(cx / size), ccz = Math.floor(cz / size);
                const missing = [];
                for (let dz = -radius; dz <= radius; dz++) {
                    for (let dx = -radius; dx <= radius; dx++) {
                        const gx = ccx + dx, gz = ccz + dz;
                        const centerX = (gx + 0.5) * size, centerZ = (gz + 0.5) * size;
                        if (Math.hypot(centerX - cx, centerZ - cz) > this.viewRadius + size * 0.72) {
                            continue;
                        }
                        if (!this.chunks[gx + "," + gz]) {
                            missing.push({ gx: gx, gz: gz, d: Math.hypot(centerX - cx, centerZ - cz) });
                        }
                    }
                }
                missing.sort(function (a, b) {
                    return a.d - b.d;
                });
                this.missing = missing;
                const self = this;
                Object.keys(this.chunks).forEach(function (key) {
                    const chunk = self.chunks[key];
                    const centerX = (chunk.cx + 0.5) * size, centerZ = (chunk.cz + 0.5) * size;
                    if (Math.hypot(centerX - cx, centerZ - cz) > self.viewRadius + size * 1.6) {
                        self.disposeChunk(key);
                    }
                });
                // Refresh which trees have which level of detail once the camera has
                // moved, nearest chunks first; step() works them off one per frame.
                const stale = [];
                Object.keys(this.chunks).forEach(function (key) {
                    const chunk = self.chunks[key];
                    if (Math.hypot(cx - chunk.genCamX, cz - chunk.genCamZ) < 5) {
                        return;
                    }
                    if (chunk.genCamX < 1e8 && chunk.onlyFar && self.onlyFar(chunk)) {
                        return;
                    }
                    stale.push({ chunk: chunk, d: self.chunkRange(chunk).min });
                });
                stale.sort(function (a, b) {
                    return a.d - b.d;
                });
                this.stale = stale;
                while (force && (this.missing.length || this.stale.length)) {
                    this.step();
                }
                this.visibleTrees = 0;
                Object.keys(this.chunks).forEach(function (key) {
                    self.visibleTrees += self.chunks[key].entries.length;
                });
            }
            entriesNear(x, z, radius) {
                const result = [];
                const size = this.chunkSize;
                const ccx = Math.floor(x / size), ccz = Math.floor(z / size);
                for (let dz = -1; dz <= 1; dz++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        const chunk = this.chunks[(ccx + dx) + "," + (ccz + dz)];
                        if (!chunk) {
                            continue;
                        }
                        chunk.entries.forEach(function (entry) {
                            if (!entry.felled && Math.hypot(entry.x - x, entry.z - z) <= radius) {
                                result.push(entry);
                            }
                        });
                    }
                }
                return result;
            }
            hasTreeWithin(x, z, radius) {
                return this.entriesNear(x, z, radius).length > 0;
            }
            nearestTree(x, z, heading) {
                let best = null, bestScore = 1e9;
                this.entriesNear(x, z, 7.5).forEach(function (entry) {
                    const d = Math.hypot(entry.x - x, entry.z - z);
                    /* Reach grows with the trunk: an ancient giant is chopped
                       from beside its wide trunk, not from its centre. Only the
                       forward sector counts, nearest the centre line first. */
                    if (d > Math.max(3.6, entry.r + 1.7)) {
                        return;
                    }
                    const score = InselAdventure.ActionSector.score(x, z, heading, entry.x, entry.z, entry.r);
                    if (score >= bestScore) {
                        return;
                    }
                    bestScore = score; best = entry;
                });
                return best ? { tree: best, dist: bestScore } : null;
            }
            /** Trunk radius of a tree returned by nearestTree. */
            trunkRadius(tree) {
                const entries = this.entriesNear(tree.x, tree.z, 1);
                for (let i = 0; i < entries.length; i++) {
                    if (Math.hypot(entries[i].x - tree.x, entries[i].z - tree.z) < 0.05) {
                        return entries[i].r;
                    }
                }
                return 0.3;
            }
            /** Push a moving point out of streamed trunks. */
            collide(nx, nz) {
                /* Wide enough for an ancient giant's trunk radius. */
                const entries = this.entriesNear(nx, nz, 6.5);
                for (let i = 0; i < entries.length; i++) {
                    const entry = entries[i];
                    const dx = nx - entry.x, dz = nz - entry.z;
                    const d = Math.hypot(dx, dz), min = entry.r + 0.42;
                    if (d < min && d > 0.001) {
                        nx = entry.x + dx / d * min;
                        nz = entry.z + dz / d * min;
                    }
                }
                return { x: nx, z: nz };
            }
            /** Part instances of one tree: [{part, matrix, color}]. */
            partsOf(entry) {
                const chunk = this.chunks[Math.floor(entry.x / this.chunkSize) + "," + Math.floor(entry.z / this.chunkSize)];
                const result = [];
                Object.keys(chunk ? chunk.parts : {}).forEach(function (part) {
                    const data = chunk.parts[part];
                    data.entries.forEach(function (owner, i) {
                        if (owner === entry) {
                            result.push({
                                part: part, matrix: new THREE.Matrix4().fromArray(data.matrix, i * 16),
                                color: new THREE.Color().fromArray(data.color, i * 3)
                            });
                        }
                    });
                });
                return result;
            }
            chop(entry, felledAt) {
                entry.hp--;
                if (entry.hp > 0) {
                    this.hits.set(entry.id, entry.maxHp - entry.hp);
                    return false;
                }
                this.hits.delete(entry.id);
                entry.felled = true;
                this.felled.set(entry.id, { at: felledAt, dir: null });
                // Hide every part instance of this tree (trunk, branches, crown); the earth stays around the stump.
                const self = this;
                (entry.parts || []).forEach(function (part) {
                    if (part.mesh.material === self.parts.treeSoil.material || part.mesh.material === self.parts.treeRoots.material) {
                        return;
                    }
                    self.dummy.position.set(entry.x, entry.y, entry.z);
                    self.dummy.quaternion.identity();
                    self.dummy.scale.setScalar(0.0001);
                    self.dummy.updateMatrix();
                    part.mesh.setMatrixAt(part.index, self.dummy.matrix);
                    part.mesh.instanceMatrix.needsUpdate = true;
                });
                return true;
            }
            /** Regrow due trees and return their ids. */
            regrow(nowHours) {
                const regrown = [], stale = {};
                const steps = Math.floor(this.chunkSize / this.spacing);
                this.felled.forEach((info, id) => {
                    if (nowHours - info.at < 72) {
                        return;
                    }
                    this.felled.delete(id);
                    regrown.push(id);
                    const g = id.split(":");
                    stale[Math.floor(g[0] / steps) + "," + Math.floor(g[1] / steps)] = true;
                });
                this.rebuild(Object.keys(stale));
                return regrown;
            }
            rebuild(keys) {
                keys.forEach((key) => {
                    const chunk = this.chunks[key];
                    if (!chunk) {
                        return;
                    }
                    this.disposeChunk(key);
                    this.generateChunk(chunk.cx, chunk.cz);
                });
            }
            rebuildLoaded() {
                this.rebuild(Object.keys(this.chunks));
            }
            /** Plants the chunks of these trees anew, only them. @param {{ x: number, z: number }[]} trees */
            rebuildWith(trees) {
                this.rebuild(Array.from(new Set(trees.map((tree) => Math.floor(tree.x / this.chunkSize) + "," + Math.floor(tree.z / this.chunkSize)))));
            }
            addExclusion(x, z, r) {
                this.exclusions.push({ x: x, z: z, r: r });
                this.rebuildAround(x, z, r);
            }
            rebuildAround(x, z, r) {
                const affected = [];
                const self = this;
                Object.keys(this.chunks).forEach(function (key) {
                    const chunk = self.chunks[key];
                    const centerX = (chunk.cx + 0.5) * self.chunkSize;
                    const centerZ = (chunk.cz + 0.5) * self.chunkSize;
                    if (Math.hypot(centerX - x, centerZ - z) < r + self.chunkSize) {
                        affected.push(key);
                    }
                });
                this.rebuild(affected);
            }
            serializeFelled() {
                const result = [];
                this.felled.forEach(function (info, id) {
                    result.push([id, info.at, info.dir == null ? null : Math.round(info.dir * 100) / 100,
                        info.windfall || 0, info.segs == null ? null : info.segs]);
                });
                return result;
            }
            restoreFelled(list) {
                this.felled.clear();
                this.hits.clear();
                if (Array.isArray(list)) {
                    list.slice(0, 20000).forEach((item) => {
                        if (Array.isArray(item) && typeof item[0] === "string" && isFinite(item[1])) {
                            this.felled.set(item[0], { at: item[1], dir: typeof item[2] === "number" && isFinite(item[2]) ? item[2] : null, windfall: game.felling.windfallKind(item[3]),
                                segs: typeof item[4] === "number" && isFinite(item[4]) ? Math.max(0, Math.floor(item[4])) : null });
                        }
                    });
                }
                this.rebuildLoaded();
            }
            reset() {
                this.felled.clear();
                this.hits.clear();
                this.exclusions.length = this.natural;
                this.rebuildLoaded();
            }
        }
        const forestStreamer = new ForestStreamer(scene, terrain, config, game.softwareRenderer, game.PARTS);

        return {
            forestStreamer
        };
    }

    InselAdventure.ForestStreaming = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.ForestStreaming;
    }
})(typeof window !== "undefined" ? window : globalThis);
