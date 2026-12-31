/**
 * Insel Adventure - felled and fallen trees, their logs, storms that bring trees
 * down, big rocks and bark.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;
    if (typeof require === "function" && !InselAdventure.GameData.felling) {
        require("./data/felling.js");
    }
    const RULE = InselAdventure.GameData.felling;
    const WHITE = 0xffffff, HIDDEN = 0.0001;            // hidden: a size of nothing would break its matrix
    const CORNERS = 20, STUMP_RINGS = 6, LOG_RINGS = 10; // of the wood that is drawn
    const MOST_SAVED = 4000, LATEST_HOUR = 1e7;         // more in a saved game is broken

    /** A number of its own for a tree or trunk, always the same one. @param {{ x: number, z: number }} at */
    function seedOf(at) {
        const EAST = 31, SOUTH = 17; return Math.floor(Math.abs(at.x * EAST + at.z * SOUTH));
    }

    function create(THREE, game) {
        const {
            cutWoodTexture, clamp, lerp, smooth, terrain, groundH, scene, camera, tire, nature, siteTaken, treeTex, models, TRUNK_SHAPES, stumpPiece,
            trunkBend, trunkAside, trunkPiece, trunkRadius, placedTrunk, hammerRockGrid, updateHammerRock, writeEntry, collisionGrid, rockWithin, forestStreamer,
            treeRegistry, treeGrid, isTreeFruit, boulders, updateBoulderVisual, FADE_PARTS, ITEMS, nodes, palmTrees, controlHeading, S, everyBuilding,
            noiseBurst, sfx, gainRare, toast, refreshHUD, bumpChip, appleCrop, appleKeyOf, appleCapacity, showApples, beginAction, absHours, chipBurst,
            chopSpot, grassClearings
        } = game;
        const TREES = InselAdventure.GridCells.trees, ROCKS = InselAdventure.GridCells.rocks;
        /** How far something is drawn on this computer. @param {{ normal: number, slow: number }} seen */
        function far(seen) {
            return game.softwareRenderer ? seen.slow : seen.normal;
        }
        /** @param {number} x @param {number} y @param {number} z @param {any} chips an entry of felling.chips @param {number} [color] */
        function burst(x, y, z, chips, color = chips.color) {
            chipBurst(x, y, z, color, chips.count, chips.spread, chips.up);
        }
        const { WildAbilities: { BearsFruit, Peels, Shaken, treeCan } } = InselAdventure;

        /* ================= Felling trees (axe) =================
           A felled tree is split at stump height: the stump stays, and everything
           above it - the very parts that stood there - tips over, slides off the
           stump and stays on the ground until the tree has regrown. */
        const felledTrees = new Map();   // felledKey(tree) -> visible stump and trunk
        /* Stripped birch bark: felledKey(tree) -> { cuts: [game hours],
           x, z, r, angle } - the cuts regrow after three days, the tan
           patch on the trunk shows where bark was taken. Saved. */
        const /** @type {Record<string, any>} */ barkCuts = {};
        const /** @type {Record<string, any>} */ barkPatches = {};
        /* What the crown leaves on the ground once a trunk is being cut up. */
        const litter = InselAdventure.FellingLitter.create(THREE, {
            shapes: models.shapes("parts/litter"),
            scene: scene, height: groundH, hours: absHours, distance: far(RULE.seen.litter), clearings: grassClearings,
            part: function (name) {
                return game.PARTS[name].geo;
            }, material: felledMaterial
        });
        /* Trunks that fell long before the player came; see deadwood.js.
           Cut-up deadwood keeps its remaining segments in deadwoodCut
           (key -> segments left), saved with the game. */
        let deadwoodCut = {};
        const Wilds = InselAdventure.Wilds, { OldTrunk, Crumbles, Gives } = InselAdventure.WildAbilities;
        /** Cut face, torn wood and patch without bark. */
        const woodShapes = models.shapes("parts/cuts"), { finer } = InselAdventure.MeshTools;
        /** The patch follows the bends of a trunk. */
        const barePatch = finer(THREE, finer(THREE, woodShapes.bare));
        const KEY = 10;   // saved under its place in tenths of a metre
        function deadwoodKey(/** @type {any} */ log) {
            return Wilds.settings(log.kind, OldTrunk).saved + ":" + Math.round(log.x * KEY) + "," + Math.round(log.z * KEY);
        }
        function deadwoodSegments(/** @type {any} */ log) {
            const total = InselAdventure.LogRules.segmentsFor(log.length * RULE.old.woodPerMetre, log.length);
            const left = InselAdventure.LogRules.normalizeLeft(deadwoodCut[deadwoodKey(log)], total);
            return { total: total, left: left == null ? total : left };
        }
        const deadwood = InselAdventure.Deadwood.create(THREE, {
            litter: function (log, crown) {
                const key = "d" + deadwoodKey(log);
                if (!crown) {
                    litter.hide(key); return;
                }
                const seg = deadwoodSegments(log), fronds = crown.settings.of === "fronds";
                litter.show(key, {
                    kind: fronds ? "palm" : "leafy", x: log.x, z: log.z, dir: log.dir, length: log.length, radius: log.radius, crown: RULE.old.crown * log.scale, leaf: RULE.old.leaf,
                    total: seg.total, left: seg.left, seed: seedOf(log), since: absHours() - RULE.old.hours,
                    leafPart: fronds ? "frond" : "canopy", limbPart: fronds ? null : "branch", leafColor: WHITE, limbColor: WHITE
                });
            },
            frac: function (log) {
                const seg = deadwoodSegments(log);
                return seg.total ? seg.left / seg.total : 0;
            },
            bark: nature.bark, palmBark: nature.palmBark, models: models,
            leaf: { geometry: game.PARTS.canopy.geo, material: nature.leafMaterial() },
            frond: { geometry: game.PARTS.frond.geo, material: nature.frondMaterial() },
            chunks: function () {
                return forestStreamer.chunks;
            }, size: forestStreamer.chunkSize,
            grid: collisionGrid, distance: far(RULE.seen.old),
            site: {
                height: groundH,
                forest: function (x, z) {
                    return terrain.forestMaskAt(x, z);
                },
                palms: function (x, z) {
                    return palmTrees.some(function (t) {
                        return Math.abs(t.x - x) < RULE.old.palms && Math.abs(t.z - z) < RULE.old.palms;
                    });
                },
                free: function (x, z, room) {
                    if (groundH(x, z) < RULE.old.height || terrain.waterDepthAt(x, z) > 0 || siteTaken(x, z, RULE.old.sites) || forestStreamer.excluded(x, z) ||
              terrain.trailDistanceAt(x, z) < RULE.old.trail || rockWithin(x, z, room)) {
                        return false;
                    }
                    function away(o, own) {
                        return Math.hypot(o.x - x, o.z - z) > room + own;
                    }
                    const size = forestStreamer.chunkSize, chunk = forestStreamer.chunks[Math.floor(x / size) + "," + Math.floor(z / size)];
                    const cell = treeGrid[Math.floor(x / TREES) + "," + Math.floor(z / TREES)] || [];
                    /* Felled trees count too: they grow back. */
                    return (!chunk || chunk.entries.every(function (t) {
                        return away(t, t.r);
                    })) &&
            cell.every(function (t) {
                return t.removed || away(t, t.collider ? t.collider.r : RULE.old.tree);
            }) &&
            nodes.every(function (n) {
                return away(n, RULE.old.thing);
            });
                }
            }
        });
        scene.add(deadwood.group);
        function felledKey(/** @type {any} */ tree) {
            return (tree.streamed ? "s" : "r") + tree.id;
        }
        function setTreeVisible(tree, visible) {
            tree.entries.forEach(function (e) {
                e.ox = 0; e.oz = 0;
                if (InselAdventure.TreeSpecies.FOOT_PARTS[e.part]) {
                    return;
                }   // stays around the stump
                if (e.mesh) {
                    writeEntry(e, visible ? 1 : HIDDEN);
                }
            });
            if (tree.collider) {
                tree.collider.dead = !visible;
            }
        }
        function treePartsOf(tree) {
            if (tree.streamed) {
                return forestStreamer.partsOf(tree);
            }
            return tree.entries.filter(function (e) {
                return !e.gone;
            }).map(function (e) {
                return {
                    part: e.part, matrix: new THREE.Matrix4().compose(new THREE.Vector3(e.x, e.y, e.z), e.q, new THREE.Vector3(e.sx, e.sy, e.sz)),
                    color: new THREE.Color(e.color == null ? WHITE : e.color)
                };
            });
        }
        /* Same looks as the standing parts, but without wind, distance blending
           and fading, which all expect upright instanced trees. */
        const _felledMats = {};
        function felledMaterial(part) {
            if (_felledMats[part]) {
                return _felledMats[part];
            }
            let made;
            if (game.PARTS[part] && game.PARTS[part].felled) {
                made = game.PARTS[part].felled();
            } else if (part === "canopyWillow") {
                made = nature.willowLeafMaterial();
            } else if (part === "pineTrunk" || part === "pineBranch") {
                made = new THREE.MeshLambertMaterial({ map: nature.pineBark.map, bumpMap: nature.pineBark.bump, bumpScale: 4 });
            } else if (part === "trunk" || part === "branch") {
                made = new THREE.MeshLambertMaterial({ map: treeTex.bark, bumpMap: nature.bark.bump, bumpScale: 3 });
            } else if (part === "palmTrunk") {
                made = new THREE.MeshLambertMaterial({ map: treeTex.palmBark, bumpMap: nature.palmBark.bump, bumpScale: 3 });
            } else if (part === "frond") {
                made = nature.frondMaterial();
            } else if (part === "cut") {
                made = new THREE.MeshLambertMaterial({ map: cutWoodTexture() });
            } else if (FADE_PARTS[part]) {
                made = nature.leafMaterial();
            } else {
                made = game.PARTS[part].material;
            }
            if (/^(trunk|pineTrunk|branch|pineBranch)$/.test(part)) {
                InselAdventure.NatureModels.weathered(made);
            }
            return (_felledMats[part] = made);
        }
        function felledMesh(part, geo, matrices, colors) {
            const mesh = new THREE.InstancedMesh(geo, felledMaterial(part), matrices.length);
            matrices.forEach(function (m, i) {
                mesh.setMatrixAt(i, m);
                mesh.setColorAt(i, colors[i]);
            });
            mesh.castShadow = mesh.receiveShadow = true;
            mesh.name = part;
            return mesh;
        }
        /**
         * A face of wood across a trunk at a height f (0..1) of it, from a shape of radius 1 (parts/cuts).
         * Its rim gets the very outline of the bark there, so the wood is closed all round.
         * @param {any} face @param {any} shape the numbers of the trunk @param {number} f @param {{ x: number, y: number }} size of the trunk
         * @param {number} radial corners of the trunk around @param {boolean} up @param {number} turn
         */
        const THIN = 0.001, MIDDLE = 1e-5, CORNERS_OF_FACE = 3;
        function across(face, shape, f, size, radial, up, turn) {
            const rim = trunkPiece(shape, f, f + THIN, radial, 1).attributes.position, mid = trunkBend(shape, f), aside = trunkAside(shape, f), first = rim.count - 1 - radial, made = face.clone(), at = made.attributes.position;
            const high = trunkRadius(shape, f) * size.x / size.y;
            function out(/** @type {number} */ a) {
                /* Where the ray in this direction meets the straight line between two corners of the bark. */
                const part = (a / (Math.PI * 2) % 1 + 1) % 1 * radial, i = Math.floor(part) % radial, j = i + 1;
                const x0 = rim.getX(first + i) - mid, z0 = rim.getZ(first + i) - aside, x1 = rim.getX(first + j) - mid, z1 = rim.getZ(first + j) - aside, s = Math.sin(a), c = Math.cos(a);
                return (x0 * z1 - x1 * z0) / (s * (z1 - z0) - c * (x1 - x0));
            }
            for (let i = 0; i < at.count; i++) {
                const x = at.getX(i), z = at.getZ(i), r = Math.hypot(x, z), a = Math.atan2(x, z) + turn, wide = r > MIDDLE ? r * out(a) : 0;
                at.setXYZ(i, mid + Math.sin(a) * wide, f + at.getY(i) * high * (up ? 1 : -1), aside + Math.cos(a) * wide);
            }
            if (!up) {
                for (let k = 0, index = made.index; k < index.count; k += CORNERS_OF_FACE) {
                    const b = index.getX(k + 1); index.setX(k + 1, index.getX(k + 2)); index.setX(k + 2, b);
                }
            }
            made.computeVertexNormals();
            return made;
        }
        /* Direction away from the player with the fewest standing trees in the way. */
        function fallDirection(/** @type {any} */ tree) {
            const away = Math.atan2(tree.x - S.px, tree.z - S.pz), length = tree.height * RULE.aim.reach;
            let others = forestStreamer.entriesNear(tree.x, tree.z, length);
            [-1, 0, 1].forEach(function (gx) {
                [-1, 0, 1].forEach(function (gz) {
                    others = others.concat((treeGrid[(Math.floor(tree.x / TREES) + gx) + "," + (Math.floor(tree.z / TREES) + gz)] || []).filter(function (t) {
                        return !t.felled;
                    }));
                });
            });
            let best = away, least = Infinity;
            RULE.aim.turns.forEach(function (/** @type {number} */ turn) {
                const dx = Math.sin(away + turn), dz = Math.cos(away + turn);
                let cost = Math.abs(turn) * RULE.aim.turned;
                others.forEach(function (o) {
                    if (o === tree || o.id === tree.id && o.streamed === tree.streamed) {
                        return;
                    }
                    const along = (o.x - tree.x) * dx + (o.z - tree.z) * dz, side = Math.abs((o.x - tree.x) * dz - (o.z - tree.z) * dx);
                    if (along > 0 && along < length && side < RULE.aim.wide) {
                        cost++;
                    }
                });
                if (cost < least) {
                    least = cost; best = away + turn;
                }
            });
            return best;
        }
        /* Lying-trunk segments: a felled or storm-fallen tree keeps its
           remaining segments on the tree (registry) or in the streamer's
           felled info, so chunk streaming and the autosave preserve them. */
        function logSegmentsOf(tree) {
            const total = InselAdventure.LogRules.segmentsFor(tree.wood, tree.height);
            const stored = tree.streamed
                ? (forestStreamer.felled.get(tree.id) || {})
                : tree;
            const left = InselAdventure.LogRules.normalizeLeft(
                tree.streamed ? stored.segs : stored.logLeft, total);
            return { total: total, left: left };
        }
        function setLogLeft(tree, left) {
            if (tree.streamed) {
                const info = forestStreamer.felled.get(tree.id);
                if (info) {
                    info.segs = left;
                }
            } else {
                tree.logLeft = left;
            }
        }
        function initLogSegments(tree) {
            const seg = logSegmentsOf(tree);
            setLogLeft(tree, seg.total);
            return seg.total;
        }
        /**
         * Show a felled tree's stump and, unless dir is null, its trunk: tipping
         * over (animate) or already lying in direction dir.
         */
        function layFelledTree(tree, dir, animate) {
            removeFelledTree(tree);
            /* The stripped patch stood on the upright trunk; the cuts stay
               recorded so felling still only yields the bark that was left. */
            const barkPatch = barkPatches[felledKey(tree)];
            if (barkPatch) {
                dropPatch(felledKey(tree));
            }
            const parts = treePartsOf(tree), trunk = parts.filter(function (p) {
                return /trunk/i.test(p.part);
            })[0];
            if (!trunk) {
                return;
            }
            const shape = TRUNK_SHAPES[trunk.part], size = new THREE.Vector3(), base = new THREE.Vector3(), turn = new THREE.Quaternion();
            trunk.matrix.decompose(base, turn, size);
            let cut = clamp(RULE.stump.share * size.y, RULE.stump.height[0], RULE.stump.height[1]) / size.y;
            const THINNEST = 0.01, wide = Math.max(size.x, THINNEST);
            cut = Math.round(cut * RULE.stump.steps) / RULE.stump.steps || RULE.stump.least;
            const hinge = new THREE.Vector3(trunkBend(shape, cut), cut, trunkAside(shape, cut)).applyMatrix4(trunk.matrix);
            const cutRadius = trunkRadius(shape, cut) * wide, /** @type {any} */ rec = { tree: tree, dir: dir, stump: new THREE.Group(), log: null, colliders: [], t: 0, blows: InselAdventure.StormRules.BLOWS };
            const wild = windfallOf(tree);
            const radial = CORNERS;
            function cutFace(/** @type {boolean} */ up, /** @type {number | undefined} */ f = undefined) {
                return across(woodShapes.cut, shape, f == null ? cut : f, size, radial, up, 0);
            }
            rec.cutFace = cutFace;
            const white = new THREE.Color(WHITE);
            /* Lightning leaves the wood charred. */
            if (wild === STRUCK) {
                trunk.color.multiplyScalar(RULE.charred.bark); white.multiplyScalar(RULE.charred.wood);
            }
            rec.stump.add(felledMesh(trunk.part, stumpPiece(shape, cut, radial, STUMP_RINGS), [trunk.matrix], [trunk.color]),
                felledMesh("cut", wild ? across(woodShapes.torn, shape, cut, size, radial, true, tree.x) : cutFace(true), [trunk.matrix], [white]));
            scene.add(rec.stump);
            rec.colliders.push(collisionGrid.addShape({ x: hinge.x, z: hinge.z, r: cutRadius, fallen: true, dead: size.y * cut < RULE.stump.blocks, top: function () {
                return hinge.y;
            } }));
            felledTrees.set(felledKey(tree), rec);
            if (dir == null) {
                return;
            }

            /* The log frame has its origin at the cut and falls toward +Z. */
            const intoLog = new THREE.Matrix4().makeRotationY(-dir).multiply(new THREE.Matrix4().makeTranslation(-hinge.x, -hinge.y, -hinge.z));
            rec.log = new THREE.Group();
            rec.log.rotation.order = "YXZ";
            rec.log.rotation.y = dir;
            rec.body = new THREE.Group();
            rec.log.add(rec.body);
            const inLog = intoLog.clone().multiply(trunk.matrix);
            rec.shape = shape; rec.cut = cut; rec.inLog = inLog; rec.radial = radial;
            rec.trunkPart = trunk.part; rec.trunkColor = trunk.color; rec.cutWhite = white;
            const groups = {};
            let crown = 0;
            const at = new THREE.Vector3(), scale = new THREE.Vector3();
            parts.forEach(function (p) {
                if (p === trunk || InselAdventure.TreeSpecies.FOOT_PARTS[p.part] || isTreeFruit(p.part)) {
                    return;
                }
                const g = groups[p.part] = groups[p.part] || { m: [], c: [] };
                g.m.push(intoLog.clone().multiply(p.matrix)); g.c.push(p.color);
                p.matrix.decompose(at, turn, scale);
                if (p.part === "frond" || p.part === "pine" || p.part.indexOf("canopy") === 0) {
                    crown = Math.max(crown, scale.x * (game.PARTS[p.part].reach || 1));
                }
            });
            rec.groups = groups;
            scene.add(rec.log);
            const seg = logSegmentsOf(tree), whole = seg.left == null || seg.left >= seg.total;

            /* While falling, the trunk rolls until its own curve and lean lie sideways
               on the ground instead of digging into it. */
            function axisAt(f) {
                const y = lerp(cut, 1, f);
                return new THREE.Vector3(trunkBend(shape, y), y, trunkAside(shape, y)).applyMatrix4(inLog);
            }
            const yAxis = new THREE.Vector3(0, 1, 0);
            rec.roll = new THREE.Quaternion().setFromUnitVectors(yAxis, axisAt(1).normalize());
            rec.roll.invert();
            const sag = axisAt(0.5).applyQuaternion(rec.roll);
            rec.roll.premultiply(new THREE.Quaternion().setFromAxisAngle(yAxis, Math.atan2(sag.z, sag.x)));

            /* Resting pose: cut end beside the stump, then as flat as the ground along
               the whole trunk allows, the tip held up a little by the crown. */
            const length = size.y * (1 - cut), dx = Math.sin(dir), dz = Math.cos(dir), off = cutRadius * RULE.lies.aside;
            const bx = hinge.x + dx * off, bz = hinge.z + dz * off, by = groundH(bx, bz) + cutRadius * RULE.lies.up;
            let pitch = -1.0;
            const prop = !whole ? 0 : trunk.part === "palmTrunk" ? RULE.lies.crown.palm : crown * RULE.lies.crown.other;
            for (let step = 1; step <= RULE.lies.places; step++) {
                const f = step / RULE.lies.places, on = axisAt(f).applyQuaternion(rec.roll), rad = lerp(shape.base, shape.top, f) * wide;
                const gx = bx + dx * on.y + dz * on.x, gz = bz + dz * on.y - dx * on.x;
                pitch = Math.max(pitch, Math.atan2(groundH(gx, gz) + rad * RULE.lies.over + (f === 1 ? prop : 0) - by, on.y));
            }
            rec.from = hinge; rec.to = new THREE.Vector3(bx, by, bz);
            rec.angle = Math.PI / 2 - Math.min(pitch, RULE.lies.steepest);
            const { always, perMetre, limits } = RULE.fall.seconds;
            rec.duration = clamp(always + size.y * perMetre, limits[0], limits[1]);
            rec.land = function () {
                const reach = length * Math.cos(pitch);
                const rad = lerp(shape.base, shape.top, RULE.lies.thickAt) * wide;
                rec.reach = reach; rec.baseX = bx; rec.baseZ = bz; rec.logRad = rad;
                rec.lying = { ax: bx, az: bz, bx: bx, bz: bz, x: bx, z: bz, r: rad };
                rec.logTop = InselAdventure.trunkTop(bx, by, bz, bx + dx * reach, by + length * Math.sin(pitch), bz + dz * reach, rad);
                rec.landed = true;
                refreshLogCollider(rec);
            };
            rec.length = length; rec.crown = crown; rec.wide = wide; rec.dirX = dx; rec.dirZ = dz;
            refreshLogSegments(rec);
            if (animate) {
                poseFelledTree(rec, 0, 0);
            } else {
                poseFelledTree(rec, 1, 0); rec.land();
            }
            showLitter(rec);
        }
        /** Boughs, leaves and chips around a trunk that has been cut at least once. */
        function showLitter(rec) {
            const tree = rec.tree, seg = logSegmentsOf(tree), groups = rec.groups, names = Object.keys(groups);
            function find(pattern) {
                return names.filter(function (name) {
                    return pattern.test(name);
                })[0];
            }
            const leaf = find(/^(frond|pine|canopy.*)$/), limb = find(/branch/i);
            if (!leaf || seg.left == null) {
                return;
            }
            const white = new THREE.Color(WHITE), scale = new THREE.Vector3().setFromMatrixScale(groups[leaf].m[0]);
            const info = tree.streamed ? forestStreamer.felled.get(tree.id) : null;
            litter.show(felledKey(tree), {
                kind: leaf === "frond" ? "palm" : leaf === "pine" ? "pine" : "leafy", x: rec.to.x, z: rec.to.z, dir: rec.dir,
                length: rec.length * Math.sin(rec.angle), radius: trunkRadius(rec.shape, 0.5) * rec.wide, crown: rec.crown, leaf: scale.y * (game.PARTS[leaf].reach || 1),
                total: seg.total, left: seg.left, seed: seedOf(tree), since: info ? info.at : tree.felledAt,
                boughs: game.PARTS[leaf].boughs, leafPart: leaf, limbPart: limb || (leaf === "pine" ? "pineBranch" : leaf === "frond" ? null : "branch"),
                leafColor: groups[leaf].c[0], limbColor: limb ? groups[limb].c[0] : white
            });
        }
        /** Rebuild a lying trunk at its remaining segment fraction: the
            trunk piece ends earlier and a fresh cut face closes the end. */
        function refreshLogSegments(rec) {
            if (!rec.body) {
                return;
            }
            const seg = logSegmentsOf(rec.tree);
            const left = seg.left == null ? (windfallOf(rec.tree) ? seg.total : 0) : seg.left;
            rec.segsLeft = left; rec.segsTotal = seg.total;
            const frac = seg.total ? left / seg.total : 0;
            rec.logFrac = frac;
            rec.body.children.slice().forEach(function (mesh) {
                rec.body.remove(mesh);
                if (mesh.geometry !== (game.PARTS[mesh.name] || {}).geo) {
                    mesh.geometry.dispose();
                }
                mesh.dispose();
            });
            if (frac <= 0) {
                return;
            }
            const end = rec.cut + (1 - rec.cut) * frac;
            /* Closed at both ends: where the axe felled it and where it was last cut. */
            rec.body.add(
                felledMesh(rec.trunkPart, trunkPiece(rec.shape, rec.cut, end, rec.radial, LOG_RINGS), [rec.inLog], [rec.trunkColor]),
                felledMesh("cut", rec.cutFace(false, rec.cut), [rec.inLog], [rec.cutWhite]),
                felledMesh("cut", rec.cutFace(true, end), [rec.inLog], [rec.cutWhite]));
            if (frac < 1) {
                return;
            }   // the crown came off with the first cut, see showLitter
            Object.keys(rec.groups || {}).forEach(function (part) {
                rec.body.add(felledMesh(part, game.PARTS[part].geo, rec.groups[part].m, rec.groups[part].c));
            });
        }
        /** The lying trunk's collision capsule and reach follow its
            remaining length, so digging/building frees up as it shrinks. */
        function refreshLogCollider(rec) {
            if (!rec.landed) {
                return;
            }
            [rec.logCollider, rec.crownCollider].forEach(function (c) {
                if (!c) {
                    return;
                }
                collisionGrid.remove(c);
                const at = rec.colliders.indexOf(c);
                if (at >= 0) {
                    rec.colliders.splice(at, 1);
                }
            });
            rec.logCollider = rec.crownCollider = null;
            const frac = rec.logFrac == null ? 1 : rec.logFrac;
            const ex = rec.baseX + rec.dirX * rec.reach * frac;
            const ez = rec.baseZ + rec.dirZ * rec.reach * frac;
            rec.lying.bx = ex; rec.lying.bz = ez;
            rec.lying.x = (rec.baseX + ex) / 2; rec.lying.z = (rec.baseZ + ez) / 2;
            if (frac <= 0) {
                return;
            }
            if (rec.logRad > RULE.blocks.trunk) {
                rec.logCollider = collisionGrid.addCapsule(rec.baseX, rec.baseZ,
                    rec.baseX + rec.dirX * rec.reach * frac * RULE.blocks.length,
                    rec.baseZ + rec.dirZ * rec.reach * frac * RULE.blocks.length, rec.logRad, { fallen: true, top: rec.logTop });
                rec.colliders.push(rec.logCollider);
            }
            const top = RULE.blocks.crown;
            if (frac > top.left && rec.crown > top.from) {
                rec.crownCollider = collisionGrid.addShape({ x: ex, z: ez,
                    r: Math.min(rec.crown, top.most) * top.times, soft: true, fallen: true });
                rec.colliders.push(rec.crownCollider);
            }
        }
        const _upright = new THREE.Quaternion();
        function poseFelledTree(rec, k, bounce) {
            /* Tips on the edge of the stump first, slips off it near the end. */
            const slip = smooth(RULE.fall.slips, 1, k);
            rec.log.position.lerpVectors(rec.from, rec.to, slip);
            rec.log.position.y += Math.sin(slip * Math.PI) * RULE.fall.hop;
            rec.log.rotation.x = rec.angle * k - bounce;
            rec.body.quaternion.slerpQuaternions(_upright, rec.roll, smooth(0, 1, k));
        }
        function updateFelledTrees(/** @type {number} */ dt) {
            const { power, rebound, sound } = RULE.fall, { tip: atTip, slips } = RULE.chips;
            felledTrees.forEach(function (rec) {
                if (!rec.log || rec.settled) {
                    return;
                }
                if (rec.landed && !rec.t) {
                    rec.settled = true; return;
                }
                rec.t += dt;
                const k = clamp(rec.t / rec.duration, 0, 1), after = rec.t - rec.duration;
                poseFelledTree(rec, Math.pow(k, power), after > 0 ? rebound.angle * Math.exp(-after * rebound.fades) * Math.abs(Math.sin(after * rebound.beats)) : 0);
                if (after > 0 && !rec.landed) {
                    rec.land();
                    noiseBurst(sound[0], sound[1], sound[2]);
                    const tip = rec.to.clone().add(new THREE.Vector3(Math.sin(rec.dir), 0, Math.cos(rec.dir)).multiplyScalar(rec.tree.height * atTip.along));
                    burst(tip.x, groundH(tip.x, tip.z) + atTip.high, tip.z, atTip);
                    burst(rec.to.x, rec.to.y, rec.to.z, slips);
                }
                if (after > rebound.still) {
                    poseFelledTree(rec, 1, 0); rec.settled = true;
                }
            });
        }
        function removeFelledTree(tree) {
            const key = felledKey(tree), rec = felledTrees.get(key);
            litter.hide(key);
            if (!rec) {
                return;
            }
            [rec.stump, rec.log].forEach(function (group) {
                if (!group) {
                    return;
                }
                scene.remove(group);
                (group === rec.log ? rec.body : group).children.forEach(function (mesh) {
                    if (mesh.geometry !== (game.PARTS[mesh.name] || {}).geo) {
                        mesh.geometry.dispose();
                    }
                    mesh.dispose();
                });
            });
            rec.colliders.forEach(function (c) {
                collisionGrid.remove(c);
            });
            felledTrees.delete(key);
        }
        /** Building on a spot clears trunks and stumps out of the way for good. */
        function clearFelledTrees(x, z, r) {
            game.farm.clear(x, z, r);   // whatever is built here takes the place of a field, too
            Array.from(felledTrees.values()).forEach(function (rec) {
                const hit = rec.colliders.some(function (c) {
                    return InselAdventure.CollisionGrid.distance(c, x, z) < r;
                });
                if (!hit) {
                    return;
                }
                const tree = rec.tree;
                setLogLeft(tree, 0);
                if (tree.streamed) {
                    const info = forestStreamer.felled.get(tree.id); if (info) {
                        info.dir = null;
                    }
                } else {
                    tree.fallDir = null;
                }
                layFelledTree(tree, null, false);
                if (Math.hypot(tree.x - x, tree.z - z) < r) {
                    removeFelledTree(tree);
                }
            });
        }
        function updateFelledVisibility(cx, cz) {
            felledTrees.forEach(function (rec) {
                const near = Math.hypot(rec.tree.x - cx, rec.tree.z - cz) < far(RULE.seen.felled);
                rec.stump.visible = near;
                if (rec.log) {
                    rec.log.visible = near;
                }
            });
            litter.update(cx, cz);
            Object.keys(barkPatches).forEach(function (key) {
                const state = barkCuts[key];
                const near = !!state && Math.hypot(state.x - cx, state.z - cz) < far(RULE.seen.bare);
                if (near && !barkPatches[key].userData.fits) {
                    refreshBarkPatch(key);
                }
                if (barkPatches[key]) {
                    barkPatches[key].visible = near;
                }
            });
        }
        /** A tree is down: bark and fruit go into the bag at once, the wood
            itself comes segment by segment from the lying trunk (axe or
            saw). fruit: what else it gave, as text. */
        function gainFelledWood(tree, fruit) {
            const finds = fruit ? [fruit] : [];
            /* A felled birch gives the bark that was still on it - never
               more, so stripping first and felling after pays only once. */
            const peels = treeCan(tree, Peels);
            if (peels) {
                const key = felledKey(tree), state = barkCuts[key];
                const bark = InselAdventure.BirchRules.fellingBark(tree.ageFactor || 1,
                    state ? state.cuts : [], absHours());
                if (bark > 0) {
                    S.inv[peels.settings.item] = (S.inv[peels.settings.item] || 0) + bark;
                    bumpChip(peels.settings.item);
                    finds.push(phrase("felledTrees.barkBirchBark", { bark }));
                }
                delete barkCuts[key];
                refreshBarkPatch(key);
            }
            const segs = initLogSegments(tree);
            toast(!(tree.wood > 0) ? phrase("felledTrees.labelFelledStillToo", { label: tree.label })
                : finds.length ? phrase("felledTrees.labelFelledPlusList", { label: tree.label, list: InselAdventure.listed(finds), segs })
                    : phrase("felledTrees.labelFelledTrunkGround", { label: tree.label, segs }));
            refreshHUD();
            game.saving.saveGame("action");
        }
        function toastBlowsLeft(tree) {
            toast(phrase("felledTrees.labelBlowsBlowsGo", { label: tree.label, blows: tree.hp }));
        }
        /** A felled apple tree loses its crop; the regrown tree starts over. */
        function dropAppleCrop(tree) {
            if (!treeCan(tree, Shaken)) {
                return;
            }
            appleCrop.takeAll(appleKeyOf(tree), appleCapacity(tree), absHours());
            showApples(tree);
        }
        function fellTree(/** @type {any} */ tree, /** @type {boolean} */ silent) {
            dropAppleCrop(tree);
            tree.felled = true;
            tree.felledAt = absHours();
            tree.shake = 0;
            tree.windfall = 0;
            tree.fallDir = fallDirection(tree);
            initLogSegments(tree);
            layFelledTree(tree, tree.fallDir, !silent);
            setTreeVisible(tree, false);
            if (!silent) {
                const { felled, leaves } = RULE.chips;
                burst(tree.x, groundH(tree.x, tree.z) + felled.high, tree.z, felled);
                burst(tree.x, groundH(tree.x, tree.z) + tree.height * leaves.along, tree.z, leaves);
                sfx.fell();
                gainFelledWood(tree, gainFelledFruit(tree));
            }
            pauseTreeNodes(tree);
        }
        /** This tree's fruit node pauses until it regrows. */
        function pauseTreeNodes(/** @type {any} */ tree) {
            nodes.forEach(function (n) {
                if (n.tree === tree) {
                    n.available = false; n.timer = RULE.fruitBack;
                }
            });
        }
        /** Fruit on a felled tree; returns what to add to the message. */
        function gainFelledFruit(tree) {
            const bears = treeCan(tree, BearsFruit);
            if (!bears) {
                return "";
            }
            const type = bears.settings.item, give = bears.settings.felled;
            S.inv[type] += give;
            S.totals.food += give;
            bumpChip(type);
            return give + " " + (give > 1 ? ITEMS[type].plural : ITEMS[type].label);
        }

        /* ---------- Storms bring down trees ---------- */
        const BLOWN = 1, STRUCK = 2;   // tree.windfall: by the wind, by lightning; 0 = cut up or felled with the axe
        function windfallKind(value) {
            return value === BLOWN || value === STRUCK ? value : 0;
        }
        /** Trees felled in a saved game or by others: [[index, hours, direction, windfall, wood left]]. */
        function restoreFelled(list) {
            if (!Array.isArray(list)) {
                return;
            }
            function number(value) {
                return typeof value === "number" && isFinite(value);
            }
            list.slice(0, MOST_SAVED).forEach(function (f) {
                const tree = Array.isArray(f) && treeRegistry[f[0]];
                if (!tree || tree.felled || tree.removed) {
                    return;
                }
                const [, at, dir, windfall, left] = f;
                tree.felled = true;
                tree.felledAt = isFinite(Number(at)) ? clamp(Number(at), 0, LATEST_HOUR) : absHours();
                tree.hp = 0;
                tree.fallDir = number(dir) ? dir : null;
                tree.windfall = windfallKind(windfall);
                tree.logLeft = number(left) ? Math.max(0, Math.floor(left)) : null;
                layFelledTree(tree, tree.fallDir, false);
                setTreeVisible(tree, false);
                pauseTreeNodes(tree);
            });
        }
        function windfallOf(/** @type {any} */ tree) {
            if (!tree.streamed) {
                return tree.windfall || 0;
            }
            const info = forestStreamer.felled.get(tree.id);
            return info && info.windfall || 0;
        }
        let stormPause = RULE.storm.first;
        function updateStorm(/** @type {number} */ dt) {
            if (S.mode !== "playing" || S.sleeping || !InselAdventure.StormRules.rages(game.weatherNow)) {
                return;
            }
            stormPause -= dt;
            if (stormPause > 0) {
                return;
            }
            stormPause = InselAdventure.StormRules.pause(Math.random());
            const victim = stormVictim();
            if (victim) {
                stormFell(victim.tree, victim.dir, InselAdventure.StormRules.lightning(Math.random()));
            }
        }
        /** Any tree around that can fall without hitting the player or a building. */
        function stormVictim() {
            const wind = game.weatherView.uniforms.uWind.value, blows = Math.atan2(wind.x, wind.y), { reach, tries, around } = RULE.storm;
            const keep = [{ x: S.px, z: S.pz, r: around.player }].concat(everyBuilding().map(function (b) {
                return { x: b.x, z: b.z, r: Math.max(b.w || 0, b.d || 0) / 2 + around.building };
            }));
            function near(t) {
                return !t.felled && !t.removed && Math.hypot(t.x - S.px, t.z - S.pz) < reach;
            }
            const trees = forestStreamer.entriesNear(S.px, S.pz, reach).concat(treeRegistry.filter(near));
            for (let i = 0; i < tries && trees.length; i++) {
                const tree = trees[Math.floor(Math.random() * trees.length)], dir = InselAdventure.StormRules.direction(blows, Math.random());
                if ((!game.climbing.climb || game.climbing.climb.tree !== tree) && InselAdventure.StormRules.mayFall(tree, dir, keep)) {
                    return { tree: tree, dir: dir };
                }
            }
            return null;
        }
        function stormFell(/** @type {any} */ tree, /** @type {number} */ dir, /** @type {boolean} */ struck) {
            const kind = struck ? STRUCK : BLOWN, gy = groundH(tree.x, tree.z), dist = Math.hypot(tree.x - S.px, tree.z - S.pz);
            if (tree.streamed) {
                tree.hp = 1;
                forestStreamer.chop(tree, absHours());
                Object.assign(forestStreamer.felled.get(tree.id), { dir: dir, windfall: kind });
            } else {
                dropAppleCrop(tree);
                Object.assign(tree, { felled: true, felledAt: absHours(), hp: 0, shake: 0, fallDir: dir, windfall: kind });
            }
            initLogSegments(tree);
            layFelledTree(tree, dir, true);
            if (!tree.streamed) {
                setTreeVisible(tree, false); pauseTreeNodes(tree);
            }
            if (struck) {
                game.weatherView.strike(camera, tree);
                burst(tree.x, gy + tree.height * RULE.chips.sparks.along, tree.z, RULE.chips.sparks);
            }
            burst(tree.x, gy + RULE.chips.blown.high, tree.z, RULE.chips.blown);
            if (dist < RULE.storm.heard) {
                sfx.fell();
            }
            if (dist < RULE.storm.told) {
                toast(struck ? phrase("felledTrees.lightningStrikeHitLabel", { label: tree.label }) : phrase("felledTrees.stormHasBlownDown", { label: tree.label }));
            }
            game.saving.saveGame("action");
        }
        const Tools = InselAdventure.Tools, { Breaks, CutsLogs } = InselAdventure.ToolAbilities;
        /** Lying trunk within reach (felled, storm-fallen or old deadwood)
            that still has segments, or null. */
        function nearestWindfall() {
            let best = null, least = RULE.cutting.reach;
            function consider(at) {
                const c = at, on = InselAdventure.CollisionGrid.axisPoint(c, S.px, S.pz);
                const dx = on.x - S.px, dz = on.z - S.pz, d = Math.hypot(dx, dz);
                if (d - c.r > least) {
                    return;
                }
                if (!InselAdventure.ActionSector.inSectorRadius(S.px, S.pz, controlHeading(), on.x, on.z, RULE.cutting.reach, c.r)) {
                    return;
                }
                least = d - c.r;
                at.x = on.x; at.z = on.z; at.reach = least;
                best = at;
            }
            felledTrees.forEach(function (rec) {
                if (!rec.landed || !rec.lying || !(rec.segsLeft > 0)) {
                    return;
                }
                consider({ kind: "tree", rec: rec, tree: rec.tree,
                    ax: rec.lying.ax, az: rec.lying.az, bx: rec.lying.bx, bz: rec.lying.bz,
                    r: rec.lying.r, left: rec.segsLeft, total: rec.segsTotal,
                    label: rec.tree.label });
            });
            deadwood.logs().forEach(function (log) {
                const seg = deadwoodSegments(log);
                if (!(seg.left > 0)) {
                    return;
                }
                const frac = seg.left / seg.total;
                consider({ kind: "deadwood", log: log,
                    ax: log.x, az: log.z,
                    bx: log.x + (log.ex - log.x) * frac, bz: log.z + (log.ez - log.z) * frac,
                    r: log.radius, left: seg.left, total: seg.total,
                    label: Wilds.says(log.kind, "name") });
            });
            return best;
        }
        /** Leaves fly where the crown comes off. */
        function dropCrown(/** @type {any} */ rec) {
            const chips = RULE.chips.crown;
            if (rec.crown < chips.from) {
                return;
            }
            chips.along.forEach(function (/** @type {number} */ f) {
                const x = rec.to.x + rec.dirX * rec.reach * f, z = rec.to.z + rec.dirZ * rec.reach * f;
                burst(x, groundH(x, z) + chips.high, z, chips);
            });
        }
        /** One cut with the tool in the hand: a segment comes off, wood goes in. */
        function cutWindfall(at) {
            const cuts = Tools.held(S, CutsLogs);
            if (!cuts) {
                return;
            }
            if (S.stamina < RULE.cutting.needs) {
                toast(phrase("felledTrees.exhaustedRestSitDown"));
                sfx.denied();
                return;
            }
            beginAction(cuts.settings.move, chopSpot(at, at.r), function () {
                let left, total, totalWood, label;
                if (at.kind === "tree") {
                    const rec = at.rec;
                    if (!(rec.segsLeft > 0)) {
                        return;
                    }
                    left = rec.segsLeft; total = rec.segsTotal;
                    totalWood = at.tree.wood; label = at.tree.label;
                } else {
                    const seg = deadwoodSegments(at.log);
                    if (!(seg.left > 0)) {
                        return;
                    }
                    left = seg.left; total = seg.total;
                    totalWood = Wilds.ability(at.log.kind, OldTrunk).woodIn(at.log.length);
                    label = at.label;
                }
                tire(cuts.settings.stamina);
                sfx.chop();
                burst(game.playerAction.hitX, S.py + RULE.chips.cut.high, game.playerAction.hitZ, RULE.chips.cut);
                const gained = InselAdventure.LogRules.yieldFor(totalWood, total, left, cuts.settings.more);
                left--;
                S.inv.wood += gained;
                S.totals.wood += gained;
                bumpChip("wood");
                if (at.kind === "tree") {
                    const tree = at.tree, rec2 = at.rec;
                    setLogLeft(tree, left);
                    if (left === rec2.segsTotal - 1) {
                        dropCrown(rec2);
                    }
                    if (left > 0) {
                        layFelledTree(tree, rec2.dir, false);
                        toast(phrase("felledTrees.gainedWoodLabelLeft", { gained, label, left }));
                    } else {
                        const extra = windfallOf(tree) ? gainFelledFruit(tree) : "";
                        const info = tree.streamed ? forestStreamer.felled.get(tree.id) : tree;
                        info.windfall = 0;
                        layFelledTree(tree, rec2.dir, false);   // the direction stays: boughs still lie there
                        toast((extra ? phrase("felledTrees.gainedWoodExtraLabel", { gained, extra, label }) : phrase("felledTrees.gainedWoodLabelAll", { gained, label })));
                    }
                } else {
                    deadwoodCut[deadwoodKey(at.log)] = left;
                    deadwood.rebuild();
                    deadwood.update(S.px, S.pz, true);
                    toast(left > 0
                        ? phrase("felledTrees.gainedWoodLabelLeft", { gained, label, left })
                        : phrase("felledTrees.gainedWoodLabelAllCut", { gained, label }));
                }
                refreshHUD();
                game.saving.saveGame("action");
            });
        }
        /**
         * The rock to smash in the sector: a big boulder or a registered
         * stone, whichever fits the centre line (or the mouse aim) best.
         * The body counts, so a rock beside the player whose flank reaches
         * into the sector is a target even when its centre is past the
         * side line. Reach measures to the near edge.
         */
        function nearestBoulder() {
            const heading = controlHeading(), reach = InselAdventure.ActionSector.reach(Tools.able(Breaks)[0].tool);
            let best = null, bestScore = Infinity;
            /* Under the ground the rocks up on the hill are out of reach. */
            if (S.py < groundH(S.px, S.pz) - RULE.smashing.below) {
                return null;
            }
            function consider(b) {
                if (!b || b.hitsLeft <= 0) {
                    return;
                }
                if (b.entry && (b.entry.dropped || b.entry.gone)) {
                    return;
                }
                const r = b.s * RULE.smashing.size;
                if (!InselAdventure.ActionSector.inSectorRadius(S.px, S.pz, heading, b.x, b.z, reach, r)) {
                    return;
                }
                const score = InselAdventure.ActionSector.score(S.px, S.pz, heading, b.x, b.z, r);
                if (score < bestScore) {
                    bestScore = score; best = b;
                }
            }
            boulders.forEach(consider);
            const cx = Math.floor(S.px / ROCKS), cz = Math.floor(S.pz / ROCKS);
            for (let gx = cx - 1; gx <= cx + 1; gx++) {
                for (let gz = cz - 1; gz <= cz + 1; gz++) {
                    (hammerRockGrid[gx + "," + gz] || []).forEach(consider);
                }
            }
            return best;
        }
        function smashBoulder(/** @type {any} */ b) {
            if (!b || b.hitsLeft <= 0) {
                return;
            }
            const breaks = Tools.held(S, Breaks);
            const crumbles = Wilds.ability(b.kind, Crumbles), item = Wilds.settings(b.kind, Gives).item;
            const counts = InselAdventure.Items.trait(item, InselAdventure.ItemAbilities.Counts);
            if (!breaks) {
                toast(Wilds.says(b.kind, "needsTool"));
                sfx.denied();
                return;
            }
            if (S.stamina < RULE.smashing.needs) {
                toast(phrase("felledTrees.exhaustedRestSitDown"));
                sfx.denied();
                return;
            }
            beginAction("smash", { x: b.x, z: b.z, r: b.collider ? b.collider.r : b.s * RULE.smashing.stands }, function () {
                if (b.hitsLeft <= 0) {
                    return;
                }
                tire(RULE.smashing.tires);
                sfx.smash();
                let gained = 0;
                for (let blow = 0; blow < breaks.settings.blows && b.hitsLeft > 0; blow++) {
                    gained += crumbles.piecesOf(Math.random());
                    b.hitsLeft--;
                }
                b.shake = 1;
                if (!b.entry) {
                    game.shakingBoulders.add(b);
                }
                S.inv[item] = (S.inv[item] || 0) + gained;
                if (counts) {
                    S.totals[counts.settings.as] += gained;
                }
                bumpChip(item);
                const rare = InselAdventure.RareDropRules.roll(Math.random(), 1);
                burst(game.playerAction.hitX, S.py + RULE.chips.rock.high, game.playerAction.hitZ, RULE.chips.rock, crumbles.settings.chips);
                if (b.entry) {
                    updateHammerRock(b);
                } else {
                    updateBoulderVisual(b);
                }
                if (rare) {
                    gainRare(rare);
                    setTimeout(function () {
                        toast(Wilds.says(b.kind, "gotToo", { gained }));
                    }, RULE.nextMessage);
                } else if (b.hitsLeft <= 0) {
                    toast(Wilds.says(b.kind, "gotAll", { gained }));
                    sfx.fell();
                } else {
                    toast(Wilds.says(b.kind, "got", { gained, blows: b.hitsLeft }));
                }
                refreshHUD();
                game.saving.saveGame("action");
            });
        }
        /** Trunk radius of a tree at cutting height, for reach and patch. */
        function trunkRadiusOf(/** @type {any} */ tree) {
            if (tree.streamed) {
                return forestStreamer.trunkRadius(tree);
            }
            return tree.collider ? tree.collider.r : RULE.old.tree;
        }
        function barkState(tree) {
            const key = felledKey(tree);
            return barkCuts[key] || null;
        }
        function barkStripsLeft(tree) {
            const state = barkState(tree);
            return InselAdventure.BirchRules.stripsLeft(tree.ageFactor || 1,
                state ? state.cuts : [], absHours());
        }
        const bareMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
        function dropPatch(/** @type {string} */ key) {
            const old = barkPatches[key];
            scene.remove(old);
            old.children.forEach(function (/** @type {any} */ mesh) {
                mesh.geometry.dispose();
            });
            delete barkPatches[key];
        }
        /** The trunk of the tree with this felledKey, or null while it is not there. @param {string} key @param {{ x: number, z: number }} at */
        function standingTrunk(key, at) {
            const id = key.slice(1), tree = key[0] === "s" ? forestStreamer.entriesNear(at.x, at.z, 1).find(function (/** @type {any} */ e) {
                return e.id === id;
            }) : treeRegistry[Number(id)];
            const trunk = tree && !tree.felled && treePartsOf(tree).find(function (/** @type {any} */ p) {
                return /trunk/i.test(p.part);
            });
            return trunk ? placedTrunk(trunk.part, trunk.matrix) : null;
        }
        /** Tan patch where bark strips were cut from this birch. */
        function refreshBarkPatch(/** @type {string} */ key) {
            const old = barkPatches[key];
            if (old) {
                dropPatch(key);
            }
            const state = barkCuts[key];
            if (!state) {
                return;
            }
            const cuts = InselAdventure.BirchRules.activeStrips(state.cuts, absHours());
            if (!cuts.length) {
                delete barkCuts[key]; return;
            }
            state.cuts = cuts;
            const group = new THREE.Group(), { apart, high, out } = RULE.bare, trunk = standingTrunk(key, state);
            group.userData.fits = !!trunk;
            barkPatches[key] = group;
            scene.add(group);
            if (!trunk) {
                return;   // the forest there is not made yet: see updateFelledVisibility
            }
            const root = trunk.axis(0).y, foot = groundH(state.x, state.z);
            cuts.forEach(function (_at, i) {
                const angle = state.angle + (i - (cuts.length - 1) / 2) * apart;
                /* Close to the bark, wherever the trunk bends and tapers to. */
                const shape = barePatch.clone(), at = shape.attributes.position;
                for (let k = 0; k < at.count; k++) {
                    const x = at.getX(k), z = at.getZ(k), y = foot + high + at.getY(k), f = Math.max(0, (y - root) / trunk.high);
                    const a = Math.atan2(x, z) + angle, r = Math.hypot(x, z) * (trunk.radius(f) * out.times + out.more), mid = trunk.axis(f);
                    at.setXYZ(k, mid.x + Math.sin(a) * r, y, mid.z + Math.cos(a) * r);
                }
                shape.computeVertexNormals();
                shape.computeBoundingSphere();
                group.add(new THREE.Mesh(shape, bareMaterial));
            });
        }
        /** Drop expired strips and their patches (bark regrown). */
        function pruneBark() {
            Object.keys(barkCuts).forEach(function (key) {
                if (!InselAdventure.BirchRules.activeStrips(barkCuts[key].cuts, absHours()).length) {
                    delete barkCuts[key];
                    refreshBarkPatch(key);
                }
            });
        }

        return {
            felledTrees, barkCuts, get deadwoodCut() {
                return deadwoodCut;
            }, set deadwoodCut(value) {
                deadwoodCut = value;
            }, deadwood, felledKey,
            setTreeVisible, treePartsOf, fallDirection, initLogSegments, layFelledTree, updateFelledTrees, removeFelledTree,
            clearFelledTrees, updateFelledVisibility, gainFelledWood, toastBlowsLeft, fellTree, windfallKind, restoreFelled, updateStorm, nearestWindfall, cutWindfall,
            nearestBoulder, smashBoulder, trunkRadiusOf, barkStripsLeft, refreshBarkPatch, pruneBark
        };
    }

    InselAdventure.FelledTrees = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.FelledTrees;
    }
})(typeof window !== "undefined" ? window : globalThis);
