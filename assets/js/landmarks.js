/**
 * Insel Adventure - wrecks, lighthouse, stone circle and the volcano with its smoke.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(THREE, game) {
        const {
            VOLCANO, SPAWN, LIGHTHOUSE, NW_WRECK, LANDMARKS, groundH, groundBaseY, scene, models, nature, groundTex, glowTexture, treeTex,
            treeGeo, collisionGrid, addCollider, LEAF_COLS, pick, H, boulderMaterials, addTreeFade, registerFadeUniformTree
        } = game;

        /* ================= Wrecks and landmarks ================= */
        const wrecks = [];   // no meadow plants grow through these
        /** id: its scene, in the frame of the boat, with the heights of just this beach. */
        function makeWreck(id, x, z, rotY) {
            const baseY = groundH(x, z), cos = Math.cos(rotY), sin = Math.sin(rotY), mats = InselAdventure.WreckModel.materials(THREE, groundTex.sand);
            const made = InselAdventure.PlaceScenes.read(THREE, game.scenes[id], mats, models, null, true), g = InselAdventure.FarShapes.both(THREE, made.group, made.far, 110);
            made.group.children.concat(made.far.children).forEach(function (mesh) {
                mesh.castShadow = mesh.material !== mats.sand;
                mesh.receiveShadow = mesh.material !== mats.cloth;   // it lies in many folds
            });
            g.position.set(x, baseY, z);
            g.rotation.y = rotY;
            scene.add(g);
            const outline = InselAdventure.WreckModel.outline(THREE, function (lx, lz) {
                return groundH(x + lx * cos + lz * sin, z - lx * sin + lz * cos) - baseY;
            });
            function toWorld(lx, lz) {
                return { x: x + lx * cos + lz * sin, z: z - lx * sin + lz * cos };
            }
            outline.colliders.forEach(function (c) {
                const a = toWorld(c.ax, c.az), b = toWorld(c.bx, c.bz);
                collisionGrid.addCapsule(a.x, a.z, b.x, b.z, c.r, { soft: c.soft, core: 0 });
            });
            wrecks.push({ x: x, z: z, group: g, floorAt: function (px, pz) {
                const dx = px - x, dz = pz - z;
                if (dx * dx + dz * dz > 36) {
                    return -Infinity;
                }
                return baseY + outline.floorAt(dx * cos - dz * sin, dx * sin + dz * cos);
            } });
            return g;
        }
        /* Bow up the beach, torn side toward the starting point. */
        makeWreck("wreck1", SPAWN.x + 34, SPAWN.z + 20, 1.6);
        (function secondWreck() {
            /* From the landmark straight out to the shore, bow toward the land. */
            const l = Math.hypot(NW_WRECK.x, NW_WRECK.z), dx = NW_WRECK.x / l, dz = NW_WRECK.z / l;
            let d = 0;
            while (d < 110 && groundH(NW_WRECK.x + dx * d, NW_WRECK.z + dz * d) > 1.3) {
                d += 0.5;
            }
            makeWreck("wreck2", NW_WRECK.x + dx * d, NW_WRECK.z + dz * d, Math.atan2(dz, -dx));
        })();

        let lighthouseLamp, lighthouseBeam;
        (function landmarks() {
            let i, a;
            /** The sight of data/world.js where this is built. @param {string} built */
            function spot(built) {
                return LANDMARKS.find(function (/** @type {any} */ lm) {
                    return lm.built === built;
                });
            }
            /* Stone circle in the east. */
            const sc = spot("stoneCircle"), boulder = nature.rockMaterial(0xffffff, H(118), { object: false });
            boulder.vertexColors = true;
            const circle = InselAdventure.PlaceScenes.read(THREE, game.scenes.stonecircle, { boulder: boulder }, models, function (x, z) {
                return groundH(sc.x + x, sc.z + z);
            });
            circle.group.position.set(sc.x, 0, sc.z);
            circle.group.children.forEach(function (mesh) {
                mesh.castShadow = true;
            });
            scene.add(circle.group);
            circle.obstacles.forEach(function (o) {
                addCollider(sc.x + o[0], sc.z + o[1], o[2]);
            });
            /* Once the lean of the stones; what comes next in the sequence shall stay the same. */
            for (i = 0; i < 9; i++) {
                game.rng();
            }

            /* Landmark giant tree in the west: same construction as small trees, only huge. */
            const gt = spot("giantTree");
            const gy = groundBaseY(gt.x, gt.z, 6.4) - 0.3;
            const gBarkTex = treeTex.bark.clone();
            gBarkTex.repeat.set(4, 9);
            gBarkTex.needsUpdate = true;
            const gBarkMat = new THREE.MeshStandardMaterial({ map: gBarkTex, color: 0xb08a64, roughness: 1 });
            addTreeFade(gBarkMat); gBarkMat.userData.fadeWood = true;
            const gTrunk = new THREE.Mesh(treeGeo.trunk, gBarkMat), gMeshes = [gTrunk];
            gTrunk.scale.set(22, 54, 22);
            gTrunk.position.set(gt.x, gy - 0.4, gt.z);
            gTrunk.castShadow = true;
            scene.add(gTrunk);
            addCollider(gt.x, gt.z, 6.7);
            /* Trunk end (with bend) as anchor for the main canopies. */
            const gTopX = gt.x + 0.06 * 22, gTopY = gy - 0.4 + 54;
            for (i = 0; i < 7; i++) {
                a = (i / 7) * Math.PI * 2 + game.rng() * 0.3;
                const blobRad = 16 + game.rng() * 8;
                const blobX = gTopX + Math.cos(a) * 17;
                const blobY = gy + 60 + game.rng() * 8;
                const blobZ = gt.z + Math.sin(a) * 17;
                const gBranch = new THREE.Mesh(treeGeo.branch, gBarkMat);
                const bFrom = new THREE.Vector3(gt.x + 0.06 * 0.49 * 22, gy + 37, gt.z);
                const bDir = new THREE.Vector3(blobX - bFrom.x, blobY - blobRad * 0.2 - bFrom.y, blobZ - bFrom.z);
                gBranch.position.copy(bFrom);
                gBranch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bDir.clone().normalize());
                gBranch.scale.set(16.5, bDir.length() * 1.15, 16.5);
                gBranch.castShadow = true;
                scene.add(gBranch); gMeshes.push(gBranch);
                const blobMat = nature.leafMaterial(pick(LEAF_COLS));
                addTreeFade(blobMat);
                const blob = new THREE.Mesh(treeGeo.canopyBig, blobMat);
                blob.position.set(blobX, blobY, blobZ);
                blob.scale.set(blobRad, blobRad * 0.82, blobRad);
                blob.rotation.set(game.rng() * 0.7, game.rng() * 3, game.rng() * 0.7);
                blob.castShadow = true;
                scene.add(blob); gMeshes.push(blob);
            }
            const crownMat = nature.leafMaterial(0xd6ecba);
            addTreeFade(crownMat);
            const crown = new THREE.Mesh(treeGeo.canopyBig, crownMat);
            crown.position.set(gTopX, gTopY + 23 * 0.82 * 0.55, gt.z);
            crown.scale.set(23, 23 * 0.82, 23);
            crown.castShadow = true;
            scene.add(crown); gMeshes.push(crown);
            registerFadeUniformTree(function () {
                return gMeshes;
            });

            /* Summit: cairn and flag. */
            const pk = LANDMARKS.find((/** @type {any} */ sight) => sight.id === "peak");
            const py = groundBaseY(pk.x, pk.z, 1.6);
            for (i = 0; i < 4; i++) {
                const cairn = new THREE.Mesh(nature.geo.rock,
                    boulderMaterials()[i % boulderMaterials().length]);
                cairn.scale.setScalar(1.5 - i * 0.28);
                cairn.position.set(pk.x, py + 0.7 + i * 1.15, pk.z);
                cairn.castShadow = true;
                scene.add(cairn);
            }
            const flag = models.make("props/flag", 0).group;
            flag.position.set(pk.x + 2.6, groundH(pk.x + 2.6, pk.z), pk.z);
            scene.add(flag);
            addCollider(pk.x, pk.z, 1.8);

            /* Lighthouse on the north coast. */
            const lh = LIGHTHOUSE;
            const ly = groundBaseY(lh.x, lh.z, 3.6) - 0.3;
            const made = models.make("props/lighthouse", 0), tower = made.group;
            lighthouseLamp = made.part("lamp");
            lighthouseBeam = new THREE.Group();
            const beam = new THREE.Mesh(new THREE.ConeGeometry(9, 95, 14, 1, true),
                new THREE.MeshBasicMaterial({ color: 0xffedb5, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, fog: false }));
            beam.rotation.z = Math.PI / 2;
            beam.position.x = 48;
            lighthouseBeam.add(beam);
            lighthouseBeam.position.y = 46.2;
            lighthouseBeam.visible = false;
            tower.add(lighthouseBeam);
            tower.position.set(lh.x, ly, lh.z);
            scene.add(tower);
            addCollider(lh.x, lh.z, 4.2);
        })();

        /* Volcano: lava lake in the crater, lava stream (volcano-lava.js), smoke plume. */
        const lava = InselAdventure.VolcanoLava.create(THREE, scene, groundH, VOLCANO);
        let volcanoSmoke = null, volcanoEmbers = null;
        (function volcanoFX() {
            /* Smoke plume and ember particles above the crater. */
            const sprite = glowTexture(0.55, 0.45);
            function makePoints(n, size, color, opacity, additive, height, way) {
                const geo = new THREE.BufferGeometry(), seeds = new Float32Array(n), uniform = { value: 0 };
                for (let i = 0; i < n; i++) {
                    seeds[i] = game.rng();
                }
                geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
                geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
                geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(height * 0.31, height / 2, 0), height * 0.85 + size);
                const pts = new THREE.Points(geo, new THREE.PointsMaterial({
                    map: sprite, color: color, size: size, transparent: true, opacity: opacity,
                    depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
                }));
                /* Every particle rises to its height and starts again below. */
                pts.material.onBeforeCompile = function (shader) {
                    shader.uniforms.uTime = uniform;
                    shader.vertexShader = "attribute float aSeed;\nuniform float uTime;\n" + shader.vertexShader
                        .replace("#include <begin_vertex>", "float up = mod(" + way.time + " + aSeed * " + height.toFixed(1) + ", " + height.toFixed(1) + ");\nvec3 transformed = " + way.at + ";");
                };
                pts.material.customProgramCacheKey = function () {
                    return "volcano-" + height;
                };
                pts.position.set(lava.plan.middle.x, lava.plan.level + way.from, lava.plan.middle.z);
                pts.renderOrder = 6;
                scene.add(pts);
                return uniform;
            }
            volcanoSmoke = makePoints(110, 34, 0xb4babe, 0.30, false, 210, { time: "uTime * 6.5", from: 16,
                at: "vec3(up * 0.62 + sin(aSeed * 40.0 + up * 0.05) * (6.0 + up * 0.12), up, cos(aSeed * 31.0 + up * 0.04) * (6.0 + up * 0.10))" });
            volcanoEmbers = makePoints(70, 1.7, 0xffa03e, 0.95, true, 34, { time: "uTime * 9.0", from: 3,
                at: "vec3(sin(aSeed * 80.0 + up * 0.35), 0.0, cos(aSeed * 64.0 + up * 0.3)) * (4.0 + up * 0.55) + vec3(0.0, up, 0.0)" });
        })();

        return {
            wrecks, get lighthouseLamp() {
                return lighthouseLamp;
            }, get lighthouseBeam() {
                return lighthouseBeam;
            }, lava,
            get volcanoSmoke() {
                return volcanoSmoke;
            }, get volcanoEmbers() {
                return volcanoEmbers;
            }
        };
    }

    InselAdventure.Landmarks = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Landmarks;
    }
})(typeof window !== "undefined" ? window : globalThis);
