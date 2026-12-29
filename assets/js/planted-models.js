/**
 * Insel Adventure - what grows from a planted fruit: a tree, a palm or a bush, put together
 * from the parts of the wild ones. When it grows and bears is in abilities/growth.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /** @param {any} THREE @param {any} game parts of the running game, as for PitWork */
    function create(THREE, game) {
        const { mulberry, config, groundH, nature, treeTex, TRUNK_SHAPES, treeGeo, _up, qEuler, axisPoint, qYawPitch, leafBall, addTreeFade, registerFadeUniformTree } = game;
        const { Growth } = InselAdventure.Abilities;
        /** @type {any} */
        let plantedLeafMat = null, /** @type {any} */ plantedBarkMat = null;

        function ensurePlantedMats() {
            if (!plantedLeafMat) {
                plantedLeafMat = nature.leafMaterial(0xd6ecba);
                plantedBarkMat = new THREE.MeshStandardMaterial({ map: treeTex.bark, color: 0xb08a64, roughness: 1 });
                registerFadeUniformTree(
                    [addTreeFade(plantedLeafMat), addTreeFade(plantedBarkMat)], null,
                    function () {
                        return game.entities.with(Growth).map(function (/** @type {any} */ e) {
                            return e.get(Growth);
                        }).filter(function (/** @type {any} */ g) {
                            return g.stage === "plant" && g.info.grows === "tree";
                        })
                            .map(function (/** @type {any} */ g) {
                                const h = g.entity, sc = (g.scale || 1) * config.treeScale;
                                return {
                                    x: h.x, z: h.z, baseY: groundH(h.x, h.z),
                                    height: 5.2 * sc, crownR: 2.9 * sc, trunkR: 0.7 * sc,
                                    crownStart: 0.48
                                };
                            });
                    });
            }
        }
        /** Leaf balls of a planted tree or bush. @param {any} g @param {any[]} blobs @param {number} flat @param {() => number} rnd */
        function addPlantedCrown(g, blobs, flat, rnd) {
            blobs.forEach(function (b) {
                const blob = new THREE.Mesh(treeGeo.canopy, plantedLeafMat);
                blob.position.set(b.x, b.y, b.z);
                blob.scale.set(b.rad, b.rad * flat, b.rad);
                blob.rotation.set(rnd() * 0.6, rnd() * 3, rnd() * 0.6);
                blob.castShadow = true;
                b.ball = leafBall(treeGeo.canopy, blob.position, blob.quaternion, blob.scale);
                g.add(blob);
            });
        }
        /**
         * Fruit on the leaf balls of a planted tree or bush. The group carries
         * config.treeScale for the tree, so the fruit is counter-scaled to its
         * real size (the growth scale still applies).
         * @param {any} g @param {any[]} blobs @param {() => number} rnd @param {string} part @param {number} count @param {{ size: number, drop: number, colours: number[] }} look
         */
        function hangFruit(g, blobs, rnd, part, count, look) {
            const spots = InselAdventure.FruitTrees.hang(blobs.map(function (b) {
                    return b.ball;
                }), count, rnd), at = new THREE.Object3D(), tint = new THREE.Color();
            const fruit = new THREE.InstancedMesh(treeGeo[part], game.PARTS[part].material, spots.length);
            spots.forEach(function (/** @type {any} */ spot, /** @type {number} */ i) {
                const size = look.size * (1.05 + rnd() * 0.3) / config.treeScale;
                at.position.set(spot[0], spot[1] - look.drop * size, spot[2]);
                at.rotation.set((rnd() - 0.5) * 0.3, rnd() * 6.283, (rnd() - 0.5) * 0.3);
                at.scale.setScalar(size);
                at.updateMatrix();
                fruit.setMatrixAt(i, at.matrix);
                fruit.setColorAt(i, tint.setHex(look.colours[Math.floor(rnd() * look.colours.length)]));
            });
            g.add(fruit);
        }
        /**
         * The apples of a planted apple tree, one mesh each on the leaf sprays,
         * so the AppleCrop state can show exactly the ones still hanging.
         * @param {any} g @param {any[]} blobs @param {() => number} rnd @param {any} form
         */
        function hangPlantedApples(g, blobs, rnd, form) {
            const spots = InselAdventure.FruitTrees.hang(blobs.map(function (b) {
                return b.ball;
            }),
            InselAdventure.AppleCrop.PLANTED, rnd);
            const appleM = new THREE.MeshStandardMaterial({
                color: 0xd92323, vertexColors: true, roughness: 0.38, metalness: 0 });
            return spots.map(function (/** @type {any} */ spot) {
                const size = (1.05 + rnd() * 0.3) / config.treeScale;
                const mesh = new THREE.Mesh(treeGeo.apple, appleM);
                mesh.position.set(spot[0], spot[1] - form.drop * size, spot[2]);
                mesh.rotation.set((rnd() - 0.5) * 0.3, rnd() * 6.283, (rnd() - 0.5) * 0.3);
                mesh.scale.setScalar(size);
                mesh.castShadow = true;
                g.add(mesh);
                return mesh;
            });
        }
        /** A tree grown from a planted fruit. @param {any} growth its Growth @param {number} scale @param {boolean} fruit */
        function makePlantedTree(growth, scale, fruit) {
            ensurePlantedMats();
            const g = new THREE.Group();
            const rnd = mulberry(9000 + growth.seed * 131), kind = growth.fruit, form = InselAdventure.FruitTrees.KINDS[kind];
            const high = 2.6 * form.trunk, wide = 1.2 * form.width;
            const trunk = new THREE.Mesh(treeGeo.trunk, plantedBarkMat);
            trunk.scale.set(wide, high, wide);
            trunk.castShadow = true;
            g.add(trunk);
            function limb(/** @type {any} */ from, /** @type {any} */ to, /** @type {number} */ thick) {
                const branch = new THREE.Mesh(treeGeo.branch, plantedBarkMat), dir = to.clone().sub(from);
                branch.position.copy(from);
                branch.quaternion.setFromUnitVectors(_up, dir.clone().normalize());
                branch.scale.set(thick, dir.length() * 1.15, thick);
                branch.castShadow = true;
                g.add(branch);
            }
            const mainRad = 1.95 * form.crown, cy = high + mainRad * form.squash * 0.62;
            const blobs = [{ x: 0.06 * wide, y: cy, z: 0, rad: mainRad }];
            for (let i = 0; i < 4; i++) {
                const a = (i + rnd() * 0.8) * Math.PI / 2, out = 1.35 * form.spread;
                const at = new THREE.Vector3(0.06 * wide + Math.cos(a) * out, cy - 0.45 + rnd() * 0.8, Math.sin(a) * out);
                blobs.push({ x: at.x, y: at.y, z: at.z, rad: (1.15 + rnd() * 0.4) * form.side });
                at.y -= 0.3;
                limb(new THREE.Vector3(0.06 * 0.53 * wide, high * 0.73, 0), at, 0.85 * Math.min(1, form.width));
            }
            for (let i = 0; i < (form.stems || 0); i++) {
                const sa = i / form.stems * 6.283;
                limb(new THREE.Vector3(Math.cos(sa) * 0.16, 0, Math.sin(sa) * 0.16), new THREE.Vector3(Math.cos(sa) * 1.1, cy + rnd() * 0.3, Math.sin(sa) * 1.1), 1.2);
            }
            addPlantedCrown(g, blobs, form.squash, rnd);
            /* A planted apple tree carries 16 apples at their original size,
               one mesh each; which of them hang is the AppleCrop state. */
            growth.apples = [];
            if (fruit && InselAdventure.WildAbilities.treeCan(form, InselAdventure.WildAbilities.Shaken)) {
                growth.apples = hangPlantedApples(g, blobs, rnd, form);
            } else if (fruit) {
                hangFruit(g, blobs, rnd, kind, form.count, { size: 1, drop: form.drop, colours: form.colours });
            }
            g.scale.setScalar(scale);
            return g;
        }
        let /** @type {any} */ plantedPalmMats = null;
        /** A palm grown from a planted coconut: same parts and proportions as the wild ones. @param {any} growth @param {number} scale @param {boolean} fruit */
        function makePlantedPalm(growth, scale, fruit) {
            if (!plantedPalmMats) {
                plantedPalmMats = {
                    trunk: game.PARTS.palmTrunk.material.clone(),
                    frond: game.PARTS.frond.material.clone(),
                    heart: game.PARTS.palmHeart.material,
                    coconut: game.PARTS.coconut.material
                };
                plantedPalmMats.trunk.color.setHex(0xe6d8c0);
                plantedPalmMats.frond.color.setHex(0xd0eab2);
            }
            const g = new THREE.Group();
            const rnd = mulberry(12000 + growth.seed * 131);
            const hgt = 7.2, wide = 1.22;
            const lean = (rnd() - 0.5) * 0.16, dir = rnd() * Math.PI * 2;
            const trunk = new THREE.Mesh(treeGeo.palmTrunk, plantedPalmMats.trunk);
            trunk.scale.set(wide, hgt, wide);
            trunk.quaternion.copy(qEuler(Math.sin(dir) * lean, rnd() * 6.283, -Math.cos(dir) * lean));
            trunk.castShadow = true;
            g.add(trunk);
            const top = axisPoint(0, 0, 0, trunk.quaternion, wide, hgt, wide,
                TRUNK_SHAPES.palmTrunk.bend, 1, 0);
            const heart = 0.105 * wide;
            const heartMesh = new THREE.Mesh(treeGeo.palmHeart, plantedPalmMats.heart);
            heartMesh.position.set(top.x, top.y + heart, top.z);
            heartMesh.scale.set(heart, heart * 2.6, heart);
            heartMesh.castShadow = true;
            g.add(heartMesh);
            if (fruit) {
                for (let n = 0; n < 6; n++) {
                    const na = n * 2.1 + rnd() * 0.8, size = 1.15 + rnd() * 0.35;
                    const nut = new THREE.Mesh(treeGeo.coconut, plantedPalmMats.coconut);
                    nut.position.set(
                        top.x + Math.cos(na) * (heart * 1.05 + 0.10 * size),
                        top.y - (0.02 + (n % 3) * 0.085) ,
                        top.z + Math.sin(na) * (heart * 1.05 + 0.10 * size));
                    nut.scale.setScalar(size / config.treeScale);
                    nut.castShadow = true;
                    g.add(nut);
                }
            }
            for (let f = 0; f < 17; f++) {
                const age = f / 16, len = (f < 4 ? 2.7 + age * 5 : 4.35 - age * 0.55 + rnd() * 0.6);
                const frond = new THREE.Mesh(treeGeo.frond, plantedPalmMats.frond);
                frond.position.set(top.x, top.y + heart * (1.9 - age * 1.7), top.z);
                frond.quaternion.copy(qYawPitch(
                    f * 2.39996 + rnd() * 0.55,
                    -0.22 + Math.pow(age, 0.85) * 1.34 + (rnd() - 0.5) * 0.22));
                frond.scale.set(len * 0.46, len, len);
                frond.castShadow = true;
                g.add(frond);
            }
            g.scale.setScalar(scale);
            return g;
        }
        /** A bush grown from planted berries. @param {any} growth @param {number} scale @param {boolean} fruit */
        function makeBerryBush(growth, scale, fruit) {
            ensurePlantedMats();
            const g = new THREE.Group();
            const rnd = mulberry(15000 + growth.seed * 131);
            const blobs = [
                { x: 0, y: 0.85, z: 0, rad: 1.05 },
                { x: 0.75, y: 0.62, z: 0.3, rad: 0.72 },
                { x: -0.7, y: 0.66, z: -0.25, rad: 0.76 },
                { x: 0.1, y: 0.58, z: 0.78, rad: 0.66 }
            ];
            addPlantedCrown(g, blobs, 0.78, rnd);
            if (fruit) {
                hangFruit(g, blobs, rnd, "berry", 30, { size: 1.6, drop: 0.02, colours: [0xffffff] });
            }
            g.scale.setScalar(scale);
            return g;
        }
        /* By the way a fruit grows, see data/forestry.js. */
        return { tree: makePlantedTree, palm: makePlantedPalm, bush: makeBerryBush };
    }

    InselAdventure.PlantedModels = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.PlantedModels;
    }
})(typeof window !== "undefined" ? window : globalThis);
