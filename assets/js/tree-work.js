/**
 * Insel Adventure - chopping, sawing, bark and regrowth.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(THREE, game) {
        const {
            clamp, groundH, palmHabitatAt, scene, tire, forestStreamer, treeRegistry, reedBeds, nodes, setNodeScale, palmTrees, S, tone,
            noiseBurst, sfx, recordDiscovery, equipTool, toast, refreshHUD, bumpChip, showNuts, apples,
            beginAction, absHours, chipBurst, felling, showReeds, regrowTallGrass, models
        } = game;
        const { WildAbilities: { OnBeach, Peels, treeCan } } = InselAdventure;

        const Tools = InselAdventure.Tools, { Fells, TakesBark } = InselAdventure.ToolAbilities;

        /** Cut one strip of bark from a living birch. */
        function cutBark(tree) {
            const peelsOff = treeCan(tree, Peels);
            if (!peelsOff || tree.felled) {
                return;
            }
            const peels = Tools.choose(S, TakesBark);
            if (!peels) {
                toast(phrase("treeWork.needKnifeBirchBark"));
                sfx.denied();
                return;
            }
            if (S.stamina < 3) {
                toast(phrase("treeWork.exhaustedTakeRestSit"));
                sfx.denied();
                return;
            }
            if (felling.barkStripsLeft(tree) < 1) {
                toast(phrase("treeWork.labelAlreadyStrippedBark", { label: tree.label }));
                sfx.denied();
                return;
            }
            if (S.tools.equipped !== peels.tool) {
                equipTool(peels.tool, false);
            }
            beginAction("cut", { x: tree.x, z: tree.z, r: felling.trunkRadiusOf(tree) }, function () {
                const key = felling.felledKey(tree);
                const state = felling.barkCuts[key] || (felling.barkCuts[key] = {
                    cuts: [], x: tree.x, z: tree.z, r: felling.trunkRadiusOf(tree),
                    angle: Math.atan2(S.px - tree.x, S.pz - tree.z)
                });
                const result = InselAdventure.BirchRules.cutBark({
                    birch: true, felled: tree.felled,
                    ageFactor: tree.ageFactor || 1, cuts: state.cuts
                }, { knife: !!Tools.choose(S, TakesBark), stamina: S.stamina, now: absHours() });
                if (!result.ok) {
                    return;
                }
                tire(result.stamina);
                const { item } = peelsOff.settings;
                S.inv[item] = (S.inv[item] || 0) + result.bark;
                bumpChip(item);
                noiseBurst(0.16, 2400, 0.16);
                chipBurst(tree.x, groundH(tree.x, tree.z) + 1.3, tree.z, 0xf4efe2, 10, 1.4, 1.2);
                felling.refreshBarkPatch(key);
                toast((result.left > 0 ? phrase("treeWork.n1BirchBarkBirch", { left: result.left }) : phrase("treeWork.n1BirchBarkBirchStripped")));
                refreshHUD();
                game.saving.saveGame("action");
            });
        }
        function isGiantTree(tree) {
            return InselAdventure.GiantTreeRules.isGiant(tree);
        }
        function giantReject(tree) {
            toast(phrase("treeWork.labelAncientGiantTrunk", { label: tree.label }));
            sfx.denied();
        }
        /** Visible saw notch in a giant trunk, deepening with progress. */
        function refreshGiantNotch(tree) {
            if (!tree || tree.felled) {
                return;
            }
            const done = 1 - Math.max(0, tree.hp) / Math.max(1, tree.maxHp || tree.hp);
            if (!tree._notch) {
                tree._notch = new THREE.Mesh(models.shapes("parts/cuts").notch, new THREE.MeshLambertMaterial({ vertexColors: true }));
                scene.add(tree._notch);
            }
            const fx = S.px - tree.x, fz = S.pz - tree.z;
            const fl = Math.hypot(fx, fz) || 1;
            const r = felling.trunkRadiusOf(tree);
            tree._notch.position.set(tree.x + fx / fl * r * 0.92,
                groundH(tree.x, tree.z) + 1.05, tree.z + fz / fl * r * 0.92);
            tree._notch.rotation.y = Math.atan2(fx, fz);
            tree._notch.scale.set(1 + done * 2.2, 1, 0.4 + done * 1.6);
        }
        function clearGiantNotch(tree) {
            if (tree && tree._notch) {
                scene.remove(tree._notch);
                tree._notch.geometry.dispose();
                tree._notch.material.dispose();
                tree._notch = null;
            }
        }
        function chopTree(tree) {
            if (!tree || tree.felled) {
                return;
            }
            const fells = Tools.held(S, Fells);
            if (!fells || !fells.can(tree)) {
                if (isGiantTree(tree)) {
                    giantReject(tree);
                } return;
            }
            if (isGiantTree(tree)) {
                fellGiant(tree, fells); return;
            }
            if (tree.streamed) {
                chopStreamedTree(tree, fells); return;
            }
            if (S.stamina < fells.settings.needs) {
                toast(phrase("treeWork.exhaustedTakeRestSit"));
                sfx.denied();
                return;
            }
            beginAction(fells.settings.move, chopSpot(tree, tree.collider ? tree.collider.r : 0.3), function () {
                if (tree.felled) {
                    return;
                }
                tire(fells.settings.stamina);
                sfx.chop();
                tree.hp -= fells.settings.blows;
                tree.shake = 1;
                game.motion.shakingTrees.add(tree);
                chipBurst(game.playerAction.hitX, S.py + 1.08, game.playerAction.hitZ, 0xb08a64, 12, 2.4, 2.2);
                if (tree.hp <= 0) {
                    felling.fellTree(tree, false);
                } else {
                    felling.toastBlowsLeft(tree);
                }
            });
        }
        /** Target of an axe blow at a trunk of radius r. */
        function chopSpot(tree, r) {
            return { x: tree.x, z: tree.z, r: clamp(r, 0.08, 3.2) };
        }
        /** An ancient giant is sawn through, pass by pass. */
        function fellGiant(/** @type {any} */ tree, /** @type {any} */ fells) {
            if (S.stamina < fells.settings.needs) {
                toast(phrase("treeWork.exhaustedTakeRestSit"));
                sfx.denied();
                return;
            }
            const spot = chopSpot(tree, tree.streamed
                ? forestStreamer.trunkRadius(tree)
                : (tree.collider ? tree.collider.r : 0.3));
            beginAction(fells.settings.move, spot, function () {
                if (tree.felled) {
                    return;
                }
                tire(fells.settings.stamina);
                noiseBurst(0.5, 2600, 0.16);
                tone(180, 0.4, "sawtooth", 140, 0.05);
                const gy = groundH(tree.x, tree.z);
                chipBurst(game.playerAction.hitX, gy + 1.05, game.playerAction.hitZ, 0xd8b878, 22, 2.0, 1.6);
                refreshGiantNotch(tree);
                if (tree.streamed) {
                    tree.hp -= fells.settings.blows - 1;
                    if (forestStreamer.chop(tree, absHours())) {
                        clearGiantNotch(tree);
                        const dir = felling.fallDirection(tree);
                        forestStreamer.felled.get(tree.id).dir = dir;
                        felling.initLogSegments(tree);
                        felling.layFelledTree(tree, dir, true);
                        chipBurst(tree.x, gy + tree.height * 0.5, tree.z, 0x5da24e, 24, 5, 1.5);
                        sfx.fell();
                        toast(phrase("treeWork.labelFallingGiantTrunk", { label: tree.label }));
                        recordDiscovery("milestone", "giant", phrase("logbook.milestones.giant"));
                        refreshHUD();
                        game.saving.saveGame("action");
                    } else {
                        toast(phrase("treeWork.bandSawEatsWay", { blows: fells.left(tree) }));
                    }
                    return;
                }
                tree.hp -= fells.settings.blows;
                tree.shake = 1;
                game.motion.shakingTrees.add(tree);
                if (tree.hp <= 0) {
                    clearGiantNotch(tree);
                    felling.fellTree(tree, false);
                    toast(phrase("treeWork.labelFallingGiantTrunk", { label: tree.label }));
                    recordDiscovery("milestone", "giant", phrase("logbook.milestones.giant"));
                } else {
                    refreshGiantNotch(tree);
                    toast(phrase("treeWork.bandSawEatsWayThrough", { blows: fells.left(tree) }));
                }
            });
        }
        function chopStreamedTree(/** @type {any} */ tree, /** @type {any} */ fells) {
            if (S.stamina < fells.settings.needs) {
                toast(phrase("treeWork.exhaustedTakeRestSit"));
                sfx.denied();
                return;
            }
            beginAction(fells.settings.move, chopSpot(tree, forestStreamer.trunkRadius(tree)), function () {
                if (tree.felled || forestStreamer.felled.has(tree.id)) {
                    return;
                }
                tire(fells.settings.stamina);
                tree.hp -= fells.settings.blows - 1;
                sfx.chop();
                const gy = groundH(tree.x, tree.z);
                chipBurst(game.playerAction.hitX, S.py + 1.08, game.playerAction.hitZ, 0xb08a64, 12, 2.4, 2.2);
                if (forestStreamer.chop(tree, absHours())) {
                    const dir = felling.fallDirection(tree);
                    forestStreamer.felled.get(tree.id).dir = dir;
                    felling.initLogSegments(tree);
                    felling.layFelledTree(tree, dir, true);
                    chipBurst(tree.x, gy + tree.height * 0.5, tree.z, 0x5da24e, 20, 5, 1.5);
                    sfx.fell();
                    felling.gainFelledWood(tree, "");
                } else {
                    felling.toastBlowsLeft(tree);
                }
            });
        }
        /* Felled trees regrow after three game days. */
        function regrowCheck() {
            const now = absHours();
            felling.pruneBark();
            showReeds(reedBeds.regrown(absHours()));
            regrowTallGrass();
            forestStreamer.regrow(now);
            palmTrees.forEach(showNuts);
            treeRegistry.forEach(function (tree) {
                if (tree.felled && now - tree.felledAt >= 72) {
                    tree.felled = false;
                    tree.windfall = 0;
                    /* A palm outside the beach band never regrows, whatever the save says. */
                    if (treeCan(tree, OnBeach) && !palmHabitatAt(tree.x, tree.z)) {
                        tree.removed = true;
                        felling.removeFelledTree(tree);
                        return;
                    }
                    tree.hp = tree.maxHp;
                    tree.logLeft = null;
                    felling.setTreeVisible(tree, true);
                    felling.removeFelledTree(tree);
                    nodes.forEach(function (n) {
                        if (n.tree === tree) {
                            n.available = true; n.timer = 0; setNodeScale(n, 1);
                        }
                    });
                }
            });
            /* Picked apples ripen again one after another over the days. */
            apples.showAllWildApples();
        }

        return {
            cutBark, isGiantTree, giantReject, chopTree, chopSpot, regrowCheck
        };
    }

    InselAdventure.TreeWork = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.TreeWork;
    }
})(typeof window !== "undefined" ? window : globalThis);
