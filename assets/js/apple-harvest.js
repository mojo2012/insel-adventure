/**
 * Insel Adventure - apples on wild and planted trees: showing, shaking, picking
 * and the ones lying in the grass.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(THREE, game) {
        const {
            config, waterDepthAt, groundH, scene, tire, treeGeo, writeEntry, appleTrees, S, noiseBurst, sfx, recordDiscovery, toast, refreshHUD, gainItem,
            beginAction, absHours, chipBurst
        } = game;
        const { WildAbilities: { Shaken, treeCan } } = InselAdventure;

        /* Apples on wild and planted apple trees (rules in apple-trees.js).
           A target is either a registered wild tree or the pseudo-tree of a
           planted one; both carry 10 to 20 visible apples at their original
           size. Shaking drops a diminishing few as pickable fallen apples and
           never the reserve; climbing into the crown and pressing E picks
           every apple that is still hanging. */
        const appleCrop = new InselAdventure.AppleCrop();
        /** Growth of the planted trees that sway. */
        const shakingHoles = new Set();
        function isPlantedAppleHole(hole) {
            const form = hole && InselAdventure.FruitTrees.KINDS[hole.get(InselAdventure.Abilities.Growth).fruit];
            return !!form && !!treeCan(form, Shaken);
        }
        const /** @type {WeakMap<any, any>} */ appleTreesOf = new WeakMap();
        /** The planted apple tree of a pit as a climbable, shakeable target. */
        function plantedAppleTree(hole) {
            let tree = appleTreesOf.get(hole);
            if (!tree) {
                appleTreesOf.set(hole, tree = {
                    kind: InselAdventure.FruitTrees.KINDS[hole.get(InselAdventure.Abilities.Growth).fruit].kind, planted: true, hole: hole, label: phrase("appleHarvest.appleTree")
                });
            }
            tree.x = hole.x; tree.z = hole.z;
            tree.s = (hole.get(InselAdventure.Abilities.Growth).scale || 1) * config.treeScale;
            tree.height = 5.2 * tree.s;
            return tree;
        }
        function appleKeyOf(target) {
            if (!target.planted) {
                return target.id;
            }
            const hole = target.hole;
            /* Rounded like the save file, so the key survives saving. */
            return "p" + (Math.round(hole.x * 10) / 10) + "," + (Math.round(hole.z * 10) / 10);
        }
        function appleEntriesOf(tree) {
            return tree.entries.filter(function (e) {
                return e.part === "apple";
            });
        }
        function appleCapacity(target) {
            return target.planted ? InselAdventure.AppleCrop.PLANTED : appleEntriesOf(target).length;
        }
        /** Apples still hanging on this tree. */
        function applesLeft(target) {
            if (!target) {
                return 0;
            }
            if (target.planted && !target.hole.get(InselAdventure.Abilities.Growth).mature) {
                return 0;
            }
            return appleCrop.left(appleKeyOf(target), appleCapacity(target), absHours());
        }
        /** Apples shaking can never bring down on this tree. */
        function appleReserve(target) {
            return InselAdventure.AppleCrop.reserve(appleCapacity(target));
        }
        /** Shows exactly the apples that still hang on the tree. */
        function showApples(target) {
            if (!target) {
                return;
            }
            const present = {};
            appleCrop.present(appleKeyOf(target), appleCapacity(target), absHours())
                .forEach(function (index) {
                    present[index] = true;
                });
            if (target.planted) {
                target.hole.get(InselAdventure.Abilities.Growth).apples.forEach(function (mesh, index) {
                    mesh.visible = !!present[index];
                });
                return;
            }
            appleEntriesOf(target).forEach(function (entry, index) {
                const gone = !present[index];
                if (!!entry.gone === gone) {
                    return;
                }
                entry.gone = gone;
                if (entry.mesh && !target.felled) {
                    writeEntry(entry, 1);
                }
            });
        }
        function showAllWildApples() {
            appleTrees.forEach(function (t) {
                if (!t.tree.removed) {
                    showApples(t.tree);
                }
            });
        }
        /** Where the hanging apples of a tree are, by apple index. */
        function applePositions(target) {
            if (target.planted) {
                const at = new THREE.Vector3(), size = new THREE.Vector3();
                return target.hole.get(InselAdventure.Abilities.Growth).apples.map(function (mesh) {
                    mesh.getWorldPosition(at);
                    mesh.getWorldScale(size);
                    return { x: at.x, y: at.y, z: at.z, scale: size.x, color: 0xd92323 };
                });
            }
            return appleEntriesOf(target).map(function (entry) {
                return { x: entry.x, y: entry.y, z: entry.z, scale: entry.sx, color: entry.color };
            });
        }

        /* Fallen apples: they drop out of the crown, bounce, roll a little
           and then lie under their tree until they are picked up. */
        const fallenApples = [];
        let fallenAppleMat = null;
        function spawnFallenApple(at, fromX, fromZ, delay, landed) {
            if (!fallenAppleMat) {
                fallenAppleMat = game.PARTS.apple.material.clone();
                fallenAppleMat.color.setHex(0xd92323);
            }
            /* Never let fallen fruit pile up without bound. */
            while (fallenApples.length >= 120) {
                const old = fallenApples.findIndex(function (a) {
                    return a.landed;
                });
                removeFallenApple(fallenApples[old >= 0 ? old : 0]);
            }
            const mesh = new THREE.Mesh(treeGeo.apple, fallenAppleMat);
            mesh.scale.setScalar(at.scale || 1.05);
            mesh.position.set(at.x, at.y, at.z);
            mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
            mesh.castShadow = true;
            scene.add(mesh);
            const dx = at.x - fromX, dz = at.z - fromZ, d = Math.hypot(dx, dz) || 1;
            const out = 0.35 + Math.random() * 0.85;
            const apple = {
                mesh: mesh, x: at.x, y: at.y, z: at.z, scale: at.scale || 1.05,
                radius: 0.09 * (at.scale || 1.05),
                vx: dx / d * out + (Math.random() - 0.5) * 0.5, vy: 0,
                vz: dz / d * out + (Math.random() - 0.5) * 0.5,
                delay: delay || 0, landed: !!landed, bounces: 0,
                rollSpeed: 0, rollDir: Math.random() * Math.PI * 2,
                spinAxis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5,
                    Math.random() - 0.5).normalize(),
                spin: 3 + Math.random() * 5
            };
            if (apple.landed) {
                apple.y = groundH(apple.x, apple.z) + apple.radius;
            }
            fallenApples.push(apple);
            return apple;
        }
        function removeFallenApple(apple) {
            const at = fallenApples.indexOf(apple);
            if (at >= 0) {
                fallenApples.splice(at, 1);
            }
            scene.remove(apple.mesh);
        }
        function clearFallenApples() {
            fallenApples.slice().forEach(removeFallenApple);
        }
        function updateFallenApples(dt) {
            for (let i = fallenApples.length - 1; i >= 0; i--) {
                const a = fallenApples[i];
                if (a.delay > 0) {
                    a.delay -= dt; continue;
                }
                if (a.landed) {
                    if (a.rollSpeed > 0.04) {
                        const nx = a.x + Math.sin(a.rollDir) * a.rollSpeed * dt;
                        const nz = a.z + Math.cos(a.rollDir) * a.rollSpeed * dt;
                        if (waterDepthAt(nx, nz) > 0.12) {
                            a.rollSpeed = 0;
                        } else {
                            a.x = nx; a.z = nz;
                            a.y = groundH(a.x, a.z) + a.radius;
                            a.mesh.rotateOnWorldAxis(
                                new THREE.Vector3(Math.cos(a.rollDir), 0, -Math.sin(a.rollDir)),
                                a.rollSpeed * dt / Math.max(a.radius, 0.01));
                            a.rollSpeed *= Math.exp(-dt * 2.6);
                        }
                    }
                } else {
                    a.vy -= 12 * dt;
                    a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
                    a.mesh.rotateOnWorldAxis(a.spinAxis, a.spin * dt);
                    const floor = groundH(a.x, a.z) + a.radius;
                    if (a.y <= floor) {
                        a.y = floor;
                        if (Math.abs(a.vy) > 1.3 && a.bounces < 3) {
                            a.vy = -a.vy * 0.38;
                            a.vx *= 0.72; a.vz *= 0.72;
                            a.bounces++;
                            if (Math.hypot(a.x - S.px, a.z - S.pz) < 16) {
                                noiseBurst(0.06, 500 + Math.random() * 300, 0.10);
                            }
                        } else {
                            a.landed = true;
                            a.vy = 0;
                            const speed = Math.hypot(a.vx, a.vz);
                            a.rollDir = speed > 0.05 ? Math.atan2(a.vx, a.vz)
                                : Math.random() * Math.PI * 2;
                            a.rollSpeed = speed * 0.8 + Math.random() * 0.35;
                            if (Math.hypot(a.x - S.px, a.z - S.pz) < 16) {
                                noiseBurst(0.07, 420, 0.12);
                            }
                        }
                    }
                }
                a.mesh.position.set(a.x, a.y, a.z);
            }
        }
        function nearestFallenApple(maxDist) {
            let best = null, bestD = maxDist;
            fallenApples.forEach(function (a) {
                if (!a.landed) {
                    return;
                }
                const d = Math.hypot(a.x - S.px, a.z - S.pz);
                if (d < bestD) {
                    bestD = d; best = a;
                }
            });
            return best;
        }
        function pickupFallenApple(apple) {
            if (!apple || fallenApples.indexOf(apple) < 0) {
                return;
            }
            beginAction("pick", { x: apple.x, z: apple.z, r: 0,
                height: groundH(apple.x, apple.z) - S.py + 0.08 }, function () {
                if (fallenApples.indexOf(apple) < 0) {
                    return;
                }
                removeFallenApple(apple);
                gainItem("apple", 1);
            });
        }
        function serializeFallenApples() {
            return fallenApples.slice(0, 120).map(function (a) {
                return [game.saving.r2(a.x), game.saving.r2(a.y), game.saving.r2(a.z), game.saving.r2(a.scale)];
            });
        }
        function restoreFallenApples(list) {
            clearFallenApples();
            if (!Array.isArray(list)) {
                return;
            }
            list.slice(0, 120).forEach(function (entry) {
                if (!Array.isArray(entry) || !isFinite(entry[0]) || !isFinite(entry[2])) {
                    return;
                }
                const scale = game.saving.saveNum(entry[3], 1.05, 0.4, 2.5);
                const ground = groundH(entry[0], entry[2]) + 0.09 * scale;
                const y = isFinite(entry[1]) ? Math.max(entry[1], ground) : ground;
                spawnFallenApple({ x: entry[0], y: y, z: entry[2], scale: scale },
                    entry[0], entry[2], 0, y <= ground + 0.05);
            });
        }

        /** Shake an apple tree from the ground: a few apples fall down. */
        function shakeAppleTree(target) {
            if (!target || target.felled) {
                return false;
            }
            const left = applesLeft(target);
            if (left <= appleReserve(target)) {
                toast(left > 0
                    ? phrase("appleHarvest.applesLeftLeftThey", { left })
                    : phrase("appleHarvest.noApplesLeftTree"));
                sfx.denied();
                return false;
            }
            if (S.stamina < 2) {
                toast(phrase("appleHarvest.exhaustedRestSitDown"));
                sfx.denied();
                return false;
            }
            beginAction("pick", { x: target.x, z: target.z, r: 0.3, height: 1.5 },
                function () {
                    if (target.felled) {
                        return;
                    }
                    const positions = applePositions(target);
                    const present = appleCrop.present(appleKeyOf(target),
                        appleCapacity(target), absHours());
                    /* The lowest apples let go first, with a little chance mixed in. */
                    const ordered = present.slice().sort(function (a, b) {
                        return (positions[a].y + Math.random() * 1.4) -
              (positions[b].y + Math.random() * 1.4);
                    });
                    const taken = appleCrop.shake(appleKeyOf(target),
                        appleCapacity(target), absHours(), Math.random(), ordered);
                    if (!taken.length) {
                        toast(phrase("appleHarvest.noAppleFallsRest"));
                        sfx.denied();
                        return;
                    }
                    tire(2);
                    if (target.planted) {
                        const growth = target.hole.get(InselAdventure.Abilities.Growth);
                        growth.lastHarvest = absHours();
                        growth.shake = 1.6;
                        shakingHoles.add(growth);
                    } else {
                        target.shake = 1.6;
                        target.shakeAmp = 1.9;
                        game.shakingTrees.add(target);
                    }
                    showApples(target);
                    const crownY = groundH(target.x, target.z) + (target.height || 6) * 0.68;
                    noiseBurst(0.45, 2400, 0.20);
                    chipBurst(target.x, crownY, target.z, 0x5da24e, 18, 3.2, 1.2);
                    taken.forEach(function (index, order) {
                        spawnFallenApple(positions[index], target.x, target.z, order * 0.13);
                    });
                    const rest = applesLeft(target);
                    toast(InselAdventure.sentences(phrase("appleHarvest.countCountDownPick", { count: taken.length }), rest <= appleReserve(target) ? phrase("appleHarvest.remainingRestHangToo", { rest }) : phrase("appleHarvest.applesStillHangingUp", { rest })));
                    recordDiscovery("milestone", "appleShake", phrase("logbook.milestones.appleShake"));
                    refreshHUD();
                    game.saving.saveGame("action");
                });
            return true;
        }
        /** Pick every remaining apple from up in the crown. */
        function pickAllApples(target) {
            const taken = appleCrop.takeAll(appleKeyOf(target),
                appleCapacity(target), absHours());
            if (!taken.length) {
                return false;
            }
            if (target.planted) {
                target.hole.get(InselAdventure.Abilities.Growth).lastHarvest = absHours();
            }
            showApples(target);
            gainItem("apple", taken.length);
            toast(phrase("appleHarvest.countApplesPickedAll", { count: taken.length }));
            recordDiscovery("milestone", "appleCrown", phrase("logbook.milestones.appleCrown"));
            game.saving.saveGame("action");
            return true;
        }

        return {
            appleCrop, shakingHoles, isPlantedAppleHole, plantedAppleTree, appleKeyOf, appleCapacity, applesLeft, appleReserve, showApples,
            showAllWildApples, fallenApples, clearFallenApples, updateFallenApples, nearestFallenApple, pickupFallenApple, serializeFallenApples,
            restoreFallenApples, shakeAppleTree, pickAllApples
        };
    }

    InselAdventure.AppleHarvest = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.AppleHarvest;
    }
})(typeof window !== "undefined" ? window : globalThis);
