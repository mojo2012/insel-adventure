/**
 * Insel Adventure - the detailed trees: one function per kind, their registry and where they stand.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(THREE, game) {
        const {
            smooth, mulberry, config, D, H, LAKES, VOLCANO, RIVERS, SPAWN, LANDMARKS, coastRadius, vnoise, islandPoint, moisture, pathDirection, riverInfo,
            inLake, groundH, groundSlope, groundBaseY, shoreDistance, palmHabitatAt, coastalPalmBandAt, siteTaken, TRUNK_SHAPES, limbWidth, moundAt, treeGeo, qEuler, qDir,
            tinted, treeFormAt, RIPE_NUT, GREEN_NUT, instanceBatcher, addInstance, collisionGrid, addCollider, rockWithin, partOf
        } = game;
        /** @type {import("./planter.js")} */ const planter = game.planter;

        const { Wilds, WildAbilities: { TreeShape, OrchardShape, OwnLimbs, OnBeach, Timber, Shaken, treeCan } } = InselAdventure;
        /** The one palm of the island. */
        const PALM = Wilds.able(OnBeach)[0].kind;
        /* ================= Vegetation ================= */
        /* Instance colours are bright tints over the textures. */
        const TRUNK_COLS = [0xc7a87f, 0xb08a64, 0xbd9a72, 0xa37f5c];
        const PALM_TRUNK_COLS = [0xe6d8c0, 0xd8cab2, 0xf0e4d0];
        const FROND_COLS = [0xe2f2c8, 0xd0eab2, 0xc6e4a6];
        const LEAF_COLS = [0xe8f4d2, 0xd6ecba, 0xc2e2a4, 0xf2f6d8, 0xbfe0ae];
        const PINE_COLS = [0xd8ecd2, 0xc4e2c0, 0xe4f0d4];
        const DRY_COLS = [0xf0df9e, 0xe6d28c, 0xdcc47e];
        /* Desaturated mineral tints: cool slate, warm grey, brown-grey, ochre and
           pale quartz-rich stone. The rock shader adds per-stone variation on top. */
        const WET_STONE_COLS = [0x4f4d47, 0x5a5850, 0x474a49, 0x565046];
        const ROCK_COLS = [0x8d8a80, 0x7a776e, 0x99958a, 0x8b9296, 0x968d7d,
            0x8d7d6d, 0x9a8f7c, 0x707b82, 0xa8a294, 0x8d7a68];
        const BASALT_COLS = [0x4a4540, 0x3a3633, 0x5d5850, 0x55483e, 0x46484a];
        function pick(arr) {
            return arr[Math.floor(game.rng() * arr.length)];
        }
        const PLANTING = InselAdventure.GameData.planting, PALM_BEACH = PLANTING.palmBeach;
        /** A random number, and a whole one, out of [from, to] of the data. */
        function within(range) {
            return range[0] + game.rng() * (range[1] - range[0]);
        }
        function countOf(range) {
            return range[0] + Math.floor(game.rng() * (range[1] - range[0] + 1));
        }
        function gauss() {
            return game.rng() + game.rng() - 1;
        }
        /* Point on the trunk axis: transform local coordinates through the instance transform so the canopy sits exactly on the trunk end. */
        const _axisV = new THREE.Vector3();
        function axisPoint(x, y, z, quat, sx, sy, sz, lx, ly, lz) {
            _axisV.set(lx * sx, ly * sy, lz * sz).applyQuaternion(quat);
            return { x: x + _axisV.x, y: y + _axisV.y, z: z + _axisV.z };
        }
        /* Frond orientation: yaw first, then pitch. */
        function qYawPitch(yaw, pitch) {
            return new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, "YXZ"));
        }
        /* Detailed fellable trees live in TreeRegistry; streamed forest in ForestStreamer. */
        /** Registry of detailed, fellable trees. The id is the order of
         * planting; saved games name trees by their place (place-names.js). */
        class TreeRegistry {
            constructor() {
                this.trees = [];
                this.grid = {};
            }
            get length() {
                return this.trees.length;
            }
            /** kind: id of its class. The caller names it. @param {string} kind @param {number} x @param {number} z @param {number} s @param {any[]} entries @param {any} collider @param {number} height @returns {any} */
            register(kind, x, z, s, entries, collider, height) {
                /* Felling effort and wood yield follow the tree's size/age. */
                const sizeRatio = s / (config.treeScale * 1.15), timber = Wilds.settings(kind, Timber);
                const hp = InselAdventure.TreeAgeRules.hitsFor(sizeRatio,
                    timber.hits);
                const tree = {
                    id: this.trees.length, kind: kind, x: x, z: z, s: s,
                    entries: entries, collider: collider, height: height,
                    hp: hp, maxHp: hp, giant: false, felled: false, felledAt: 0,
                    wood: InselAdventure.TreeAgeRules.woodFor(sizeRatio, timber.wood),
                    label: ""
                };
                this.trees.push(tree);
                const key = Math.floor(x / 40) + "," + Math.floor(z / 40);
                if (!this.grid[key]) {
                    this.grid[key] = [];
                }
                this.grid[key].push(tree);
                return tree;
            }
        }
        const treeRegistryObject = new TreeRegistry();
        const treeRegistry = treeRegistryObject.trees;
        const treeGrid = treeRegistryObject.grid;
        /* Trees that stood too close to a larger one are taken out again after
           planting. They keep their id, because what older games saved and other players send refers to trees by it. */
        const plantedRoom = {};
        function treeRoomAt(x, z, room) {
            const cx = Math.floor(x / 24), cz = Math.floor(z / 24);
            for (let gx = cx - 1; gx <= cx + 1; gx++) {
                for (let gz = cz - 1; gz <= cz + 1; gz++) {
                    const cell = plantedRoom[gx + "," + gz];
                    for (let i = 0; cell && i < cell.length; i++) {
                        if (Math.hypot(x - cell[i].x, z - cell[i].z) < room + cell[i].room) {
                            return false;
                        }
                    }
                }
            }
            return true;
        }
        /**
         * Safety net for the palm rule: no registered palm outside the
         * coastal beach band ever reaches the scene, whatever path planted
         * it. Generation already gates every palm through palmHabitatAt(),
         * so this normally removes nothing; it also guarantees that a felled
         * inland palm from an old save can never regrow inland, because the
         * tree it referred to is either a coastal palm or a local tree now.
         */
        function pruneInlandPalms() {
            treeRegistry.forEach(function (tree) {
                if (treeCan(tree, OnBeach) && !tree.removed && !palmHabitatAt(tree.x, tree.z)) {
                    tree.removed = true;
                    instanceBatcher.drop(tree.entries);
                    collisionGrid.remove(tree.collider);
                }
            });
        }
        /* Which trees stay must not depend on their species: saves know loose wood,
           stones and fruit by their number, and that follows from the trees. plain is
           the size a broad tree or fir would have in the same place. */
        /** How far other trees keep from it, metres. @param {any} tree */
        function roomOf(tree) {
            return InselAdventure.TreeSpacingRules.radiusFor((tree.plain || tree).height, treeCan(tree, TreeShape).constructor.room);
        }
        /** @param {any} tree */
        function takeRoom(tree) {
            const key = Math.floor(tree.x / 24) + "," + Math.floor(tree.z / 24);
            (plantedRoom[key] = plantedRoom[key] || []).push({ x: tree.x, z: tree.z, room: roomOf(tree) });
        }
        function thinTrees() {
            /* Whoever wrote a list has thinned already; the dense forest only has to know who needs room. */
            if (planter.listed) {
                treeRegistry.forEach(takeRoom);
                return;
            }
            function plain(tree) {
                return tree.plain || { height: tree.height, r: tree.collider.r };
            }
            function rank(tree) {
                return (tree.giant ? 1000 : treeCan(tree, OrchardShape) ? 500 : 0) + plain(tree).height;
            }
            treeRegistry.slice().sort(function (a, b) {
                return rank(b) - rank(a) || a.id - b.id;
            }).forEach(function (tree) {
                if (siteTaken(tree.x, tree.z, 2) || !treeRoomAt(tree.x, tree.z, roomOf(tree)) || rockWithin(tree.x, tree.z, plain(tree).r + 0.2) ||
            ((tree.ageFactor || 0) > 2.3 && game.stones.trailDist(tree.x, tree.z) < 14)) {
                    tree.removed = true;
                    instanceBatcher.drop(tree.entries);
                    collisionGrid.remove(tree.collider);
                    return;
                }
                takeRoom(tree);
            });
            Object.keys(treeGrid).forEach(function (key) {
                treeGrid[key] = treeGrid[key].filter(function (tree) {
                    return !tree.removed;
                });
            });
        }
        function registerTree(kind, x, z, s, entries, collider, height) {
            const trunk = !Wilds.ability(kind, OnBeach) && entries.find(function (e) {
                return e && /trunk/i.test(e.part);
            });
            const mound = trunk && moundAt(groundH, trunk.x, trunk.z, trunk.sx);
            if (mound) {
                entries.push(addInstance("treeSoil", mound.x, mound.y, mound.z, mound.q, mound.r, mound.r, mound.r, null));
            }
            return treeRegistryObject.register(kind, x, z, s, entries, collider, height);
        }
        /** part: crowns with hanging twigs have their own and stay upright. */
        function crownBlob(x, y, z, rad, squash, col, entries, part) {
            const upright = part ? 0.2 : 1, turn = qEuler(game.rng() * 0.7 * upright, game.rng() * 3, game.rng() * 0.7 * upright);
            if (col === null) {
                return null;
            }   // a dead tree
            const e = addInstance(part || (rad > 7 ? "canopyBig" : "canopy"), x, y, z, turn,
                rad, rad * squash, rad, col);
            if (entries) {
                entries.push(e);
            }
            return e;
        }
        /* Branch from trunk into canopy: base inside trunk, tip inside foliage. */
        function addBranchTo(from, toX, toY, toZ, thick, entries, color, part) {
            const dx = toX - from.x, dy = toY - from.y, dz = toZ - from.z;
            const len = Math.hypot(dx, dy, dz);
            const e = addInstance(part || "branch", from.x, from.y, from.z, qDir(dx, dy, dz),
                thick, len * 1.18, thick, color == null ? pick(TRUNK_COLS) : color);
            if (entries) {
                entries.push(e);
            }
            return e;
        }

        /* Organic age factor for detailed trees: grove noise clusters age
           classes, the per-tree roll keeps continuous variation. Giant
           trees (large s) keep their authored size. */
        function detailedAgeFactor(x, z, s, gentle) {
            if (s > 1.8) {
                return 1;
            }
            const grove = vnoise(x * 0.0038 + 13.7, z * 0.0038 + 7.1);
            const roll = game.rng() + grove * 0.22;
            const factor = InselAdventure.TreeAgeRules.ageFor(roll, game.rng()).factor;
            /* Palms and apple trees vary more gently and never as seedlings,
               and never become ancient giants. */
            if (gentle) {
                return Math.max(0.68, Math.min(1.3, 0.55 + factor * 0.55));
            }
            /* Ancient detailed trees reach the full doubled maximum too:
               spacing, collision, crown masses and felling all scale with
               the factor, and they are rare enough not to tower everywhere. */
            return factor;
        }
        function addPalm(x, z, s) {
            /* Palms only near the beach. A spot outside the coastal band gets
               the local tree instead (dry acacia in the dry south/east,
               broadleaf elsewhere), so removing inland palms does not thin
               the forest; a spot in the surf or a lake gets no tree at all. */
            if (!palmHabitatAt(x, z)) {
                if (shoreDistance(x, z) < PALM_BEACH.shore[0] ||
            groundH(x, z) < PALM_BEACH.height[0] || inLake(x, z) ||
            coastalPalmBandAt(x, z)) {
                    /* In the surf, in a lake, or in the beach band but too high,
                       steep or close to a river mouth for a palm: no replacement
                       tree either, so nothing else mixes into the palm groves. */
                    return null;
                }
                const dry = moisture(x, z) < -0.25 && (z > D(120) || x > D(480));
                return addLeafy(x, z, s, dry);
            }
            return groundSlope(x, z) > 0.75 ? null : planter.plant("palm", { x, z, size: s });
        }
        planter.teach("palm", function growPalm({ x, z, size: s }) {
            s *= config.treeScale * detailedAgeFactor(x, z, s, true);
            /* Base on the lowest ground point in the root area, slightly sunk. */
            const y = groundBaseY(x, z, 0.8 * s) - 0.10;
            const entries = [];
            const hgt = (6.0 + game.rng() * 2.8) * s;
            const lean = (game.rng() - 0.5) * 0.16, dir = game.rng() * Math.PI * 2;
            const tq = qEuler(Math.sin(dir) * lean, game.rng() * 6.283, -Math.cos(dir) * lean);
            const tsx = 1.22 * s, wide = tsx * (0.75 + 0.25 * hgt / (7.4 * s));
            entries.push(addInstance("palmTrunk", x, y, z, tq, wide, hgt, wide, pick(PALM_TRUNK_COLS)));
            /* Crown anchor exactly at the bent trunk end. */
            const top = axisPoint(x, y, z, tq, wide, hgt, wide, TRUNK_SHAPES.palmTrunk.bend, 1, 0);
            /* The number of rng() draws is part of the world: drawing more or fewer
               would move everything that is placed later. */
            const nuts = 3 + Math.floor(game.rng() * 3), draws = [];
            let n;
            for (n = 0; n < nuts * 4 + 57; n++) {
                draws.push(game.rng());
            }
            function draw(i) {
                return draws[i % draws.length];
            }
            const heart = 0.105 * tsx;
            entries.push(addInstance("palmHeart", top.x, top.y + heart, top.z, qEuler(0, draw(1) * 6, 0),
                heart, heart * 2.6, heart, 0xffffff));
            /* Coconuts in a bunch below the heart, green and ripe ones. */
            for (n = 0; n < nuts + 4; n++) {
                const na = n * 2.1 + draw(2 + n) * 0.8, size = (1.15 + draw(9 + n) * 0.35) * s / config.treeScale;
                entries.push(addInstance("coconut",
                    top.x + Math.cos(na) * (heart * 1.05 + 0.10 * size), top.y - (0.02 + (n % 3) * 0.085 + draw(5 + n) * 0.05) * s,
                    top.z + Math.sin(na) * (heart * 1.05 + 0.10 * size),
                    qEuler(Math.sin(na) * 0.5, na, -Math.cos(na) * 0.5), size, size, size,
                    draw(n) > 0.55 ? RIPE_NUT : GREEN_NUT));
            }
            /* Fronds from young and upright at the top to old and hanging. */
            for (n = 0; n < 19; n++) {
                const age = n / 18, len = (n < 4 ? 2.7 + age * 5 : 4.35 - age * 0.55 + draw(n * 3) * 0.6) * s;
                entries.push(addInstance("frond", top.x, top.y + heart * (1.9 - age * 1.7), top.z,
                    qYawPitch(n * 2.39996 + draw(n * 3 + 1) * 0.55, -0.22 + Math.pow(age, 0.85) * 1.34 + (draw(n * 3 + 2) - 0.5) * 0.22),
                    len * 0.46, len, len, FROND_COLS[Math.floor(draw(n * 3 + 4) * FROND_COLS.length)]));
            }
            /* Dry fronds hang down along the trunk. */
            for (n = 0; n < 3; n++) {
                const dlen = (2.1 + draw(n + 40) * 0.9) * s;
                entries.push(addInstance("frond", top.x, top.y - heart * 0.4, top.z,
                    qYawPitch(n * 2.1 + draw(n + 44) * 1.2, 1.55 + draw(n + 47) * 0.25),
                    dlen * 0.34, dlen, dlen, 0xe0b48c));
            }
            const col = addCollider(x, z, 0.17 * tsx);
            const palm = registerTree(PALM, x, z, s, entries, col, hgt + 2.2 * s);
            palm.label = Wilds.says(PALM, "name");
            return palm;
        });
        const { LEAFY, PINE, SAVANNA: UMBRELLA } = InselAdventure.TreeSpecies, BROAD = LEAFY[0];
        /** Forms of one kind out of a group, in the order of its class. @param {any[]} group @param {string} kind */
        function formsOf(group, kind) {
            return group.filter(function (one) {
                return one.kind === kind;
            });
        }
        /** What the list has to say about a form. @param {any[]} group @param {any} form */
        function named(group, form) {
            return { kind: form.kind, form: formsOf(group, form.kind).indexOf(form) };
        }
        /** The form the list asks for. @param {any[]} group @param {string} kind @param {number} form */
        function formNamed(group, kind, form) {
            const found = formsOf(group, kind)[form];
            if (!found) {
                throw new Error("planting: no form " + form + " of a tree \"" + kind + "\" here");
            }
            return found;
        }
        /** Measures of a form against the plain broadleaf tree that addLeafy draws. */
        function formRatio(form) {
            if (form === BROAD) {
                return { trunk: 1, width: 1, crown: 1, spread: 1, side: 1, lift: 1, drop: 0 };
            }
            function mean(of, key) {
                return of.sides.reduce(function (sum, at) {
                    return sum + at[key];
                }, 0) / of.sides.length;
            }
            let low = 1, high = -1;
            form.sides.forEach(function (at) {
                low = Math.min(low, at.dy); high = Math.max(high, at.dy);
            });
            return {
                trunk: form.trunkFrac / BROAD.trunkFrac, width: form.trunkWidth / BROAD.trunkWidth, crown: form.mainRad / BROAD.mainRad,
                spread: mean(form, "dist") / mean(BROAD, "dist"), side: mean(form, "rad") / mean(BROAD, "rad"),
                /* Height of the side crowns: seven units of s are one tree. */
                lift: (high - low) * 7 / 0.75, drop: low * 7 + (high - low) * 7 / 3
            };
        }
        function addLeafy(x, z, s, dry) {
            if (groundSlope(x, z) > (dry ? 0.9 : 0.95)) {
                return null;
            }
            if (dry) {
                return planter.plant("savanna", { x, z, size: s }, { kind: UMBRELLA.kind });
            }
            return planter.plant("broadleaf", { x, z, size: s }, named(LEAFY, treeFormAt(x, z, groundH(x, z), false, InselAdventure.TreeSpecies.rollAt(x, z))));
        }
        planter.teach("broadleaf", function ({ x, z, size }, kind, form) {
            return growLeafy(x, z, size, formNamed(LEAFY, kind, form), false);
        });
        planter.teach("savanna", function ({ x, z, size }) {
            return growLeafy(x, z, size, BROAD, true);
        });
        /** @param {number} x @param {number} z @param {number} s @param {any} form @param {boolean} dry */
        function growLeafy(x, z, s, form, dry) {
            const age = detailedTreeSize(x, z, s), ageF = age.factor, widthF = age.width, crownF = age.crown;
            s = age.s;
            /* The kind changes proportions and colours only; every random number is
               still drawn, so the rest of the island stays as it is. */
            const roll = InselAdventure.TreeSpecies.rollAt(x, z), like = formRatio(form), size = form.size || 1;
            s *= size;
            function leaf() {
                return form.bare ? (pick(LEAF_COLS), null) : tinted(pick(LEAF_COLS), form.leaf, InselAdventure.TreeSpecies.colourRoll(form, x, z));
            }
            const y = groundBaseY(x, z, 0.9 * s) - 0.08;
            const entries = [];
            const th = (dry ? 2.5 + game.rng() * 1.1 : (2.9 + game.rng() * 1.5) * like.trunk) * s;
            const tq = qEuler((game.rng() - 0.5) * 0.10, game.rng() * 3, (game.rng() - 0.5) * 0.10);
            const tsx = (dry ? 1.0 : 1.18 * like.width) * s * widthF;
            const own = dry ? null : Wilds.settings(form.kind, OwnLimbs), crownPart = own ? own.crown : form.crown;
            const barkCol = own ? pick(own.bark) : tinted(pick(TRUNK_COLS), form.bark, roll * 5 % 1);
            entries.push(addInstance(own ? own.trunk : "trunk", x, y, z, tq, tsx, th, tsx, barkCol));
            const top = axisPoint(x, y, z, tq, tsx, th, tsx, 0.06, 1, 0);
            const mainRad = (dry ? 2.5 + game.rng() * 0.8 : (1.75 + game.rng() * 0.65) * like.crown) * s * crownF;
            const squash = dry ? 0.34 : form.squash;
            const cy = top.y + mainRad * squash * (!dry && form.sink || 0.58);
            crownBlob(top.x, cy, top.z, mainRad, squash, dry ? pick(DRY_COLS) : leaf(), entries, crownPart);
            const sides = dry ? 3 : ageF < 0.42 ? 1 : ageF < 0.78 ? 2
                : ageF > 2.3 ? 5 + Math.floor(game.rng() * 3) : 2 + Math.floor(game.rng() * 3);
            for (let i = 0; i < sides && !own || own && i < Math.max(sides, form.sides.length); i++) {
                /* It has more limbs than the shared random numbers are drawn for. */
                if (own && i >= sides) {
                    ownLimbAt(i); continue;
                }
                const a = game.rng() * Math.PI * 2;
                const dist = (dry ? 1.9 + game.rng() * 1.1 : (1.25 + game.rng() * 0.85) * like.spread) * s;
                const rad = (dry ? 1.5 + game.rng() * 0.7 : (1.05 + game.rng() * 0.55) * like.side) * s * crownF;
                const bx = top.x + Math.cos(a) * dist, bz = top.z + Math.sin(a) * dist;
                const by = cy + (dry ? (game.rng() - 0.5) * 0.35 : like.drop + (-0.25 + game.rng() * 0.75) * like.lift) * s;
                const ly = 0.62 + game.rng() * 0.24;
                const base = axisPoint(x, y, z, tq, tsx, th, tsx, 0.06 * ly * ly, ly, 0);
                if (own) {
                    leaf(); game.rng(); game.rng(); game.rng(); ownLimbAt(i); continue;
                }
                pick(TRUNK_COLS);   // the draw belongs to the world; limbs have the colour of their trunk
                addBranchTo(base, bx, by - rad * squash * 0.25, bz, limbWidth("trunk", tsx, ly, (dry ? 1.15 : 1.35) * s * widthF), entries, barkCol);
                crownBlob(bx, by, bz, rad, squash, dry ? pick(DRY_COLS) : leaf(), entries, crownPart);
            }
            /** Limb and side crown number i of the form; a tree is 7 s high. */
            function ownLimbAt(i) {
                const at = form.sides[i % form.sides.length], turn = roll * 40 + at.angle + (i >= form.sides.length ? 0.6 : 0), size = 7 * s;
                const from = axisPoint(x, y, z, tq, tsx, th, tsx, 0.06 * at.baseFrac * at.baseFrac, at.baseFrac, 0), r = at.rad * size * crownF;
                const bx = top.x + Math.cos(turn) * at.dist * size, bz = top.z + Math.sin(turn) * at.dist * size, by = cy + at.dy * size;
                addBranchTo(from, bx, by - r * squash * 0.25, bz, limbWidth(own.trunk, tsx, at.baseFrac, 1.5 * s * widthF, own.limb), entries, barkCol, own.limb);
                entries.push(addInstance(own.crown, bx, by, bz, qEuler(form.tilt * (i % 2 ? -1 : 1), turn + i * 1.7, form.tilt),
                    r, r * squash, r, tinted(LEAF_COLS[i % LEAF_COLS.length], form.leaf, roll * 7 % 1)));
            }
            const col = addCollider(x, z, Math.max(0.12, 0.25 * tsx));
            const leafyTree = registerTree(dry ? UMBRELLA.kind : form.kind, x, z, s / size, entries, col,
                th + mainRad * squash * 1.6);
            leafyTree.ageFactor = ageF;
            if (form !== BROAD && !dry) {
                leafyTree.plain = { height: (th / like.trunk + mainRad / like.crown * BROAD.squash * 1.6) / size, r: Math.max(0.12, 0.25 * tsx / like.width / size) };
            }
            leafyTree.label = InselAdventure.TreeSpecies.labelFor(dry ? UMBRELLA : form, ageF > 2.3 ? "ancient" : "");
            return leafyTree;
        }
        /** Age of a hand-placed tree and what it does to its measures. */
        function detailedTreeSize(x, z, s) {
            const factor = detailedAgeFactor(x, z, s, false), rules = InselAdventure.TreeAgeRules;
            return { giant: s > 1.8, factor: factor, s: s * (config.treeScale * factor), width: rules.trunkWidthFactor(factor), crown: rules.crownFactor(factor) };
        }
        /* Fruit and nut trees (fruit-trees.js): each kind with its own shape, fruit
           hanging on the leaf sprays. An apple tree among them carries only 10 to
           20 visible apples (13 to 19, see apple-trees.js): shaking the trunk
           drops a few of them, never all, and climbing into the crown picks the
           rest. The other kinds are picked at the trunk. The apple count and the
           random draws behind it are part of the generated world, so they stay
           exactly as they are; shaking and climbing only ever hide or show these
           same apple instances. */
        const fruitTrees = [];
        const appleTrees = [];
        function isTreeFruit(type) {
            return !!InselAdventure.FruitTrees.KINDS[type];
        }
        /** A ball of leaves of a crown, for finding twigs that fruit can hang on. */
        function leafBall(geo, position, quaternion, scale) {
            const twigs = geo.userData.twigs, m = new THREE.Matrix4().compose(position, quaternion, scale), back = m.clone().invert(), v = new THREE.Vector3();
            return {
                rad: scale.x, count: twigs.length,
                at: function (i) {
                    return v.fromArray(twigs[i]).applyMatrix4(m).toArray();
                },
                inside: function (x, y, z) {
                    return v.set(x, y, z).applyMatrix4(back).length();
                }
            };
        }
        /** Kind of fruit tree that likes it best at a place; whole groves share one. */
        function fruitKindAt(x, z) {
            const moist = moisture(x, z);
            return InselAdventure.FruitTrees.kindAt(x, z, { dry: moist < -0.1 ? 1 : 0, wet: smooth(-0.1, 0.5, moist), high: smooth(H(18), H(60), groundH(x, z)) }, InselAdventure.TreeSpecies.rollAt);
        }
        function addFruitTree(x, z, s, kind) {
            if (groundSlope(x, z) > 0.8) {
                return null;
            }
            return planter.plant("fruitTree", { x, z, size: s }, { kind: kind || fruitKindAt(x, z) });
        }
        planter.teach("fruitTree", function growFruitTree({ x, z, size: s }, kind) {
            const ageF = detailedAgeFactor(x, z, s, true), form = InselAdventure.FruitTrees.KINDS[kind], own = mulberry(Math.floor(InselAdventure.TreeSpecies.rollAt(x, z) * 1e9));
            const tint = form.leaf[Math.floor(own() * form.leaf.length)];
            function bark() {
                return tinted(pick(TRUNK_COLS), [form.bark], 0);
            }
            function leaf() {
                return tinted(pick(LEAF_COLS), [tint], 0);
            }
            s *= config.treeScale * ageF;
            const y = groundBaseY(x, z, 0.85 * s) - 0.08;
            const entries = [];
            const plainTh = (2.1 + game.rng() * 0.8) * s, th = plainTh * form.trunk;
            const tq = qEuler((game.rng() - 0.5) * 0.12, game.rng() * 3, (game.rng() - 0.5) * 0.12);
            const tsx = 1.25 * s * form.width;
            const barkCol = bark();
            entries.push(addInstance("trunk", x, y, z, tq, tsx, th, tsx, barkCol));
            const top = axisPoint(x, y, z, tq, tsx, th, tsx, 0.06, 1, 0);
            const plainRad = (1.85 + game.rng() * 0.5) * s, mainRad = plainRad * form.crown;
            const cy = top.y + mainRad * form.squash * 0.55;
            const blobs = [crownBlob(top.x, cy, top.z, mainRad, form.squash, leaf(), entries)];
            let reach = mainRad;
            const sides = 3 + Math.floor(game.rng() * 2);
            for (let i = 0; i < sides; i++) {
                const a = game.rng() * Math.PI * 2;
                const dist = (1.15 + game.rng() * 0.7) * s * form.spread;
                const rad = (1.0 + game.rng() * 0.45) * s * form.side;
                const bx = top.x + Math.cos(a) * dist, bz = top.z + Math.sin(a) * dist;
                const by = cy + (-0.35 + game.rng() * 0.6) * s * (form.squash > 1 ? 1.5 : 1);
                const ly = 0.6 + game.rng() * 0.25;
                const base = axisPoint(x, y, z, tq, tsx, th, tsx, 0.06 * ly * ly, ly, 0);
                bark();   // the draw belongs to the world
                addBranchTo(base, bx, by - rad * 0.18, bz, limbWidth("trunk", tsx, ly, 1.3 * s * Math.min(1, form.width)), entries, barkCol);
                blobs.push(crownBlob(bx, by, bz, rad, form.squash, leaf(), entries));
                reach = Math.max(reach, dist + rad);
            }
            for (let i = 0; i < (form.stems || 0); i++) {
                const sa = i / form.stems * 6.283 + own(), out = 0.16 * s, wide = (0.7 + own() * 0.7) * s;
                addBranchTo({ x: x + Math.cos(sa) * out, y: y, z: z + Math.sin(sa) * out }, x + Math.cos(sa) * wide, cy + (own() - 0.4) * 0.5 * s, z + Math.sin(sa) * wide,
                    1.25 * s, entries, tinted(TRUNK_COLS[i % TRUNK_COLS.length], [form.bark], 0));
            }
            /* These draws belong to the world: without them everything placed later
               would move. The fruit has random numbers of its own. On an apple tree
               the count is its crop: 13 to 19 visible apples. */
            const count = 13 + Math.floor(game.rng() * 7);
            for (let i = count * 9; i > 0; i--) {
                game.rng();
            }
            const balls = blobs.map(function (e) {
                return leafBall(treeGeo[e.part], new THREE.Vector3(e.x, e.y, e.z), e.q, new THREE.Vector3(e.sx, e.sy, e.sz));
            });
            const fruit = InselAdventure.FruitTrees.hang(balls,
                Wilds.ability(form.kind, Shaken) ? count : Math.round(form.count * ageF), own).map(function (at) {
                const size = 1.05 + own() * 0.3;
                return addInstance(kind, at[0], at[1] - form.drop * size, at[2], qEuler((own() - 0.5) * 0.3, own() * 6.283, (own() - 0.5) * 0.3),
                    size, size, size, form.colours[Math.floor(own() * form.colours.length)]);
            });
            const col = addCollider(x, z, 0.25 * tsx);
            const tree = registerTree(form.kind, x, z, s, entries.concat(fruit), col, th + mainRad * form.squash * 1.6);
            tree.fruit = kind;
            tree.label = InselAdventure.PitRules.fruitInfo(kind).treeLabel;
            tree.crownR = reach;
            tree.plain = { height: plainTh + plainRad * 1.2, r: 0.25 * 1.25 * s };
            fruitTrees.push({ x: x, z: z, entries: fruit, tree: tree });
            if (treeCan(tree, Shaken)) {
                appleTrees.push({ x: x, z: z, entries: fruit, tree: tree });
            }
            return tree;
        });
        const FIR = PINE[0];
        function addPine(x, z, s) {
            if (groundSlope(x, z) > 1.05) {
                return null;
            }
            return planter.plant("conifer", { x, z, size: s }, named(PINE, treeFormAt(x, z, groundH(x, z), true, InselAdventure.TreeSpecies.rollAt(x, z))));
        }
        planter.teach("conifer", function ({ x, z, size }, kind, form) {
            return growPine(x, z, size, formNamed(PINE, kind, form));
        });
        /** @param {number} x @param {number} z @param {number} s @param {any} form */
        function growPine(x, z, s, form) {
            const age = detailedTreeSize(x, z, s), ageF = age.factor, widthF = age.width, crownF = age.crown;
            s = age.s;
            const roll = InselAdventure.TreeSpecies.rollAt(x, z);
            /* Pines with an open crown: same random numbers, other parts below. */
            const open = form.tiers ? null : form;
            if (open) {
                form = FIR;
            }
            const tiers = form.tiers, trunkK = form.trunkFrac / FIR.trunkFrac, crownK = tiers.height / FIR.tiers.height, radK = tiers.rad / FIR.tiers.rad;
            const y = groundBaseY(x, z, 0.85 * s) - 0.08;
            const entries = [];
            const th = 2.3 * s * trunkK, up = form === FIR ? 0.6 : tiers.from / form.trunkFrac;
            const tq = qEuler((game.rng() - 0.5) * 0.05, game.rng() * 3, (game.rng() - 0.5) * 0.05);
            if (!open) {
                entries.push(addInstance("pineTrunk", x, y, z, tq, 1.05 * s * widthF, th, 1.05 * s * widthF, tinted(0xa37f5c, form.bark, roll * 5 % 1)));
            }
            const base = axisPoint(x, y, z, tq, 1.05 * s * widthF, th, 1.05 * s * widthF, 0.06 * up * up, up, 0);
            const ph = (4.7 + game.rng() * 1.7) * s * crownK, pr = (1.5 + game.rng() * 0.45) * s * crownF * radK;
            const needles = pick(PINE_COLS);
            if (!open) {
                entries.push(addInstance("pine", base.x, base.y, base.z, tq, pr, ph, pr, tinted(needles, form.leaf, roll * 7 % 1)));
            }
            if (open) {
                return openPine(open, x, y, z, s, tq, th * 0.6 + ph, age, roll);
            }
            const col = addCollider(x, z, Math.max(0.12, 0.25 * 1.05 * s * widthF));
            const pineTree = registerTree(form.kind, x, z, s, entries, col, th * 0.6 + ph);
            pineTree.ageFactor = ageF;
            if (form !== FIR) {
                pineTree.plain = { height: th / trunkK * 0.6 + ph / crownK, r: col.r };
            }
            pineTree.label = InselAdventure.TreeSpecies.labelFor(form, ageF > 2.3 ? "ancient" : "");
            return pineTree;
        }
        /** A pine whose foliage sits on branches instead of around the trunk; full: height of a spruce here. */
        function openPine(form, x, y, z, s, tq, full, age, roll) {
            const size = form.size || 1, h = full * size, th = form.trunkFrac * h, wide = form.trunkWidth * h * age.width, entries = [];
            const bark = tinted(0xc7a87f, form.bark, roll * 5 % 1), top = axisPoint(x, y, z, tq, wide, th, wide, 0.06, 1, 0), squash = form.squash;
            function crown(cx, cy, cz, rad, i) {
                entries.push(addInstance("canopy", cx, cy, cz, qEuler(form.tilt * (i % 2 ? -0.8 : 0.9), roll * 40 + i * 1.7, form.tilt * 0.6),
                    rad, rad * squash, rad, tinted(PINE_COLS[i % PINE_COLS.length], form.leaf, roll * 7 % 1)));
            }
            entries.push(addInstance("pineTrunk", x, y, z, tq, wide, th, wide, bark));
            const mainRad = form.mainRad * h * age.crown, cy = top.y + mainRad * squash * (form.sink || 0.58);
            crown(top.x, cy, top.z, mainRad, 0);
            form.sides.forEach(function (at, i) {
                const turn = roll * 40 + at.angle, rad = at.rad * h * age.crown, bx = top.x + Math.cos(turn) * at.dist * h, bz = top.z + Math.sin(turn) * at.dist * h, by = cy + at.dy * h;
                addBranchTo(axisPoint(x, y, z, tq, wide, th, wide, 0.06 * at.baseFrac * at.baseFrac, at.baseFrac, 0), bx, by - rad * squash * 0.25, bz, limbWidth("pineTrunk", wide, at.baseFrac, 0.2 * h * age.width), entries, bark, "pineBranch");
                crown(bx, by, bz, rad, i + 1);
            });
            const tree = registerTree(form.kind, x, z, s, entries, addCollider(x, z, Math.max(0.12, 0.25 * wide)), cy + mainRad * squash - y);
            tree.ageFactor = age.factor;
            tree.plain = { height: full, r: Math.max(0.12, 0.25 * 1.05 * s * age.width) };
            tree.label = InselAdventure.TreeSpecies.labelFor(form, age.factor > 2.3 ? "ancient" : "");
            return tree;
        }
        /* Giant trees: about five times the new normal tree, massive trunk and canopy. */
        function addGiantTree(x, z, kind) {
            // addPine/addLeafy already apply treeScale, so pass the extra giant
            // factor only: final size is twice the previous giant.
            const extra = config.giantTreeScale / config.treeScale;
            const pine = kind === "pine", size = (pine ? 4.4 + game.rng() * 0.7 : 4.6 + game.rng() * 0.8) * extra;
            return groundSlope(x, z) > (pine ? 1.05 : 0.95) ? null : planter.plant("giant", { x, z, size }, { kind: (pine ? FIR : BROAD).kind });
        }
        planter.teach("giant", function ({ x, z, size }, kind) {
            const pine = formsOf(PINE, kind).length > 0, tree = pine ? growPine(x, z, size, FIR) : growLeafy(x, z, size, BROAD, false);
            tree.giant = true;
            tree.hp = tree.maxHp = 30;
            tree.wood = 52;
            tree.label = pine ? phrase("treePlanting.giantSpruce") : phrase("treePlanting.giantTree");
            return tree;
        });
        function addBush(x, z, s) {
            if (groundSlope(x, z) <= 1.0 && !siteTaken(x, z)) {
                planter.plant("bush", { x, z, size: s });
            }
        }
        planter.teach("bush", function ({ x, z, size: s }) {
            const blobs = game.rng() > 0.4 ? 3 : 2;
            for (let i = 0; i < blobs; i++) {
                const rad = (0.65 + game.rng() * 0.5) * s;
                const bx = x + (game.rng() - 0.5) * 0.9, bz = z + (game.rng() - 0.5) * 0.9;
                addInstance("shrub", bx, groundH(bx, bz) + rad * 0.5 - 0.06, bz,
                    qEuler(game.rng() * 0.2 - 0.1, game.rng() * 3, game.rng() * 0.2 - 0.1),
                    rad, rad * 0.78, rad, pick(LEAF_COLS));
            }
        });
        const UNDER_COLS = [0xb9d69c, 0xa8cc8e, 0xc6e0aa, 0x9fc488];
        function addUnderstory(x, z, s) {
            if (groundSlope(x, z) <= 1.0 && !siteTaken(x, z)) {
                planter.plant("undergrowth", { x, z, size: s });
            }
        }
        planter.teach("undergrowth", function ({ x, z, size: s }) {
            const rad = (0.55 + game.rng() * 0.6) * s;
            const y = groundBaseY(x, z, rad * 0.7);
            addInstance("shrub", x, y + rad * 0.42, z,
                qEuler(game.rng() * 0.2 - 0.1, game.rng() * 3, game.rng() * 0.2 - 0.1), rad, rad * 0.62, rad, pick(UNDER_COLS));
            if (game.rng() < 0.6) {
                for (let f = 0; f < 3; f++) {
                    const a = game.rng() * Math.PI * 2;
                    const len = (0.95 + game.rng() * 0.5) * s;
                    addInstance("frond", x, y + 0.03, z,
                        qYawPitch(a, 0.75 + game.rng() * 0.35),
                        len * 0.5, len, len, pick(FROND_COLS));
                }
            }
        });
        const ALPINE_COLS = [0x5d7a44, 0x6d8a4c, 0x7d9455, 0x4f6e3e, 0x8a9a58];
        /** Low shrubs on the slopes of the mountains. */
        planter.teach("alpineShrub", function ({ x, z, size: rad }) {
            addInstance("shrub", x, groundBaseY(x, z, rad * 0.7) + rad * 0.4, z,
                qEuler((game.rng() - 0.5) * 0.35, game.rng() * 3, (game.rng() - 0.5) * 0.35), rad, rad * 0.62, rad, pick(ALPINE_COLS));
        });
        /* Reeds, or what else grows in clumps where there are more kinds. */
        const { InClumps, kindAt } = InselAdventure.WildAbilities;
        const reedBeds = new InselAdventure.ReedBeds();
        /** Part and colours of what stands in clumps. @param {string} kind */
        function stalksOf(kind) {
            return { part: partOf(Wilds.get(kind).models[0]), colours: Wilds.settings(kind, InClumps).colours.map(function (/** @type {any} */ one) {
                return one.colour;
            }) };
        }
        /** Plants reeds, or what else grows in clumps at this place. @param {string} way @param {{ x: number, z: number, look?: number }} spot @param {(() => number)} [random] */
        function addReeds(way, spot, random) {
            planter.plant(way, spot, { kind: kindAt(InClumps, spot.x, spot.z), ...random && { random } });
        }
        function addReedCluster(x, z) {
            addReeds("reedCluster", { x, z });
        }
        planter.teach("reedCluster", function ({ x, z }, kind) {
            const entries = [], reed = stalksOf(kind);
            for (let i = 0; i < 4; i++) {
                const rx = x + (game.rng() - 0.5) * 1.1, rz = z + (game.rng() - 0.5) * 1.1;
                entries.push(addInstance(reed.part, rx, groundH(rx, rz) - 0.15, rz,
                    qEuler((game.rng() - 0.5) * 0.22, game.rng() * 3, (game.rng() - 0.5) * 0.22),
                    1.5 + game.rng(), 1.15 + game.rng() * 0.9, 1.5 + game.rng(), pick(reed.colours)));
            }
            reedBeds.add(x, z, kind, entries);
        }, ["x", "z", "seed"]);
        /* Single clumps of a dense belt: in lakes and on the banks of rivers; wide, tall: least and how much more. */
        Object.entries({
            reedBelt: { wide: [1.5, 0.9], tall: [1.2, 0.7], lean: 0.16 },
            reedBank: { wide: [1.7, 1.0], tall: [1.15, 0.85], lean: 0.18 }
        }).forEach(function ([way, like]) {
            planter.teach(way, function ({ x, z }, kind) {
                const reed = stalksOf(kind), wide = like.wide[0] + game.rng() * like.wide[1];
                reedBeds.add(x, z, kind, [addInstance(reed.part, x, groundH(x, z) - 0.1, z,
                    qEuler((game.rng() - 0.5) * like.lean, game.rng() * 6, (game.rng() - 0.5) * like.lean),
                    wide, like.tall[0] + game.rng() * like.tall[1], wide, pick(reed.colours))]);
            }, ["x", "z", "seed"]);
        });
        planter.teach("reedMire", function ({ x, z, look }, kind) {
            const reed = stalksOf(kind), wide = 1.5 + game.rng() * 0.9, tall = 0.95 + game.rng() * 0.7, turn = game.rng() * 6;
            reedBeds.add(x, z, kind, [addInstance(reed.part, x, groundH(x, z) - 0.1, z, qEuler(0.06, turn, -0.05), wide, tall, wide, reed.colours[look % reed.colours.length])]);
        }, ["x", "z", "look", "seed"]);
        function addRock(x, z, s) {
            if (!siteTaken(x, z, s)) {
                planter.plant("rock", { x, z, size: s });
            }
        }
        planter.teach("rock", function ({ x, z, size: s }) {
            const y = groundBaseY(x, z, s * 0.7);
            addInstance("rock", x, y + s * 0.08, z,
                qEuler(game.rng() * 3, game.rng() * 3, game.rng() * 3),
                s * (0.8 + game.rng() * 0.7), s * (0.55 + game.rng() * 0.6), s * (0.8 + game.rng() * 0.7),
                Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r ? pick(BASALT_COLS) : pick(ROCK_COLS));
        });

        /** Where trees, bushes, reeds and rocks stand, by the rules of data/planting.js. */
        function plantIsland() {
            let i, k, a, d, x, z, h, cx, cz, count, at;
            function clearOf(x, z, r) {
                if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < r) {
                    return false;
                }
                for (let j = 0; j < LANDMARKS.length - 1; j++) {
                    if (Math.hypot(x - LANDMARKS[j].x, z - LANDMARKS[j].z) < 25) {
                        return false;
                    }
                }
                return true;
            }
            function riverDist(x, z) {
                const ri = riverInfo(x, z);
                return ri ? ri.dist : 9999;
            }
            function volcOK(x, z, pine) {
                const vd = Math.hypot(x - VOLCANO.x, z - VOLCANO.z), zones = PLANTING.volcano[pine ? "pine" : "leafy"];
                for (let n = 0; n < zones.length; n++) {
                    if (vd < D(zones[n][0])) {
                        return game.rng() < zones[n][1];
                    }
                }
                return true;
            }
            function onDryLand(x, z) {
                return z > D(PLANTING.dryLand.south) || x > D(PLANTING.dryLand.east);
            }
            /** Does a place of data/planting.js include this point? The volcano draws a number, so the order counts. */
            function fits(place, x, z, h, pine) {
                const low = place.height && (place.mountain ? H(place.height[0]) : place.height[0]), river = riverDist(x, z);
                if (place.height && !(h > low && h < H(place.height[1])) &&
            !(place.north && z < D(-place.north.beyond) && h > H(place.north.height[0]) && h < H(place.north.height[1]))) {
                    return false;
                }
                if (place.dryLand && !onDryLand(x, z)) {
                    return false;
                }
                if (place.volcano && Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < D(place.volcano)) {
                    return false;
                }
                if (inLake(x, z, place.lake ? D(place.lake) : undefined) || place.river && river <= place.river) {
                    return false;
                }
                if (place.start && !clearOf(x, z, place.start)) {
                    return false;
                }
                if (place.thin && !volcOK(x, z, pine)) {
                    return false;
                }
                return !place.moist || moisture(x, z) >= place.moist[0] && moisture(x, z) <= place.moist[1] || !!place.damp && river < place.damp;
            }
            function inside(range) {
                return islandPoint(range[0], range[1] - range[0]);
            }
            /** Woods in groups around a middle. */
            function plantGroves(wood, pine, add) {
                for (let i = 0; i < config.areaCount(wood.number); i++) {
                    const at = inside(wood.inland);
                    if (!fits(wood.middle, at.x, at.z, groundH(at.x, at.z))) {
                        continue;
                    }
                    plantAround(at, wood, pine, add);
                    if (wood.undergrowth) {
                        plantAround(at, wood.undergrowth, false, addUnderstory);
                    }
                }
            }
            function plantAround(at, group, pine, add) {
                for (let k = countOf(group.count); k > 0; k--) {
                    const x = at.x + gauss() * D(group.spread), z = at.z + gauss() * D(group.spread);
                    if ((group.each.beach || !coastalPalmBandAt(x, z)) && fits(group.each, x, z, groundH(x, z), pine)) {
                        add(x, z, within(group.size));
                    }
                }
            }
            /* Palm groves along the coast: centres a short walk inland from
               the shoreline, in metres, so the groves hug the beach on every
               island size instead of drifting hundreds of metres inland on
               the big ones. Grove count follows the coastline length.
               addPalm() itself enforces the beach band and plants a local
               tree instead where a grove attempt lands behind the beach. */
            const palms = PLANTING.palms;
            for (i = 0; i < Math.round(palms.number * config.scale); i++) {
                a = game.rng() * Math.PI * 2;
                d = coastRadius(a) - within(palms.coast);
                cx = Math.cos(a) * d;
                cz = Math.sin(a) * d;
                count = countOf(palms.count);
                for (k = 0; k < count; k++) {
                    x = cx + gauss() * palms.spread; z = cz + gauss() * palms.spread;
                    h = groundH(x, z);
                    if (h > palms.height[0] && h < palms.height[1] && shoreDistance(x, z) > palms.shore && !inLake(x, z) &&
              riverDist(x, z) > palms.river && clearOf(x, z, palms.start)) {
                        addPalm(x, z, within(palms.size));
                    }
                }
            }
            plantGroves(PLANTING.broadleaf, false, function (x, z, s) {
                addLeafy(x, z, s, false);
            });
            plantGroves(PLANTING.pine, true, addPine);
            plantGroves(PLANTING.savanna, false, function (x, z, s) {
                addLeafy(x, z, s, true);
            });
            /* Single trees so meadows do not look empty. */
            const single = PLANTING.single;
            for (i = 0; i < config.areaCount(single.number); i++) {
                at = inside(single.inland); x = at.x; z = at.z;
                h = groundH(x, z);
                const high = h > H(single.pineAbove);
                if (!fits(single.each, x, z, h, high)) {
                    continue;
                }
                if (palmHabitatAt(x, z)) {
                    addPalm(x, z, within(single.size.palm));
                } else if (high) {
                    addPine(x, z, within(single.size.pine));
                } else if (coastalPalmBandAt(x, z)) { /* beach band: palms only */ } else if (moisture(x, z) < single.dry.moist && onDryLand(x, z) && riverDist(x, z) > D(single.dry.river)) {
                    addLeafy(x, z, within(single.size.savanna), true);
                } else {
                    addLeafy(x, z, within(single.size.broadleaf), false);
                }
            }
            /* Fruit groves on meadows and forest edges, then single fruit trees. */
            plantGroves(PLANTING.fruit, false, addFruitTree);
            const lone = PLANTING.singleFruit;
            for (i = 0; i < config.areaCount(lone.number); i++) {
                at = inside(lone.inland);
                if (!coastalPalmBandAt(at.x, at.z) && fits(lone.each, at.x, at.z, groundH(at.x, at.z))) {
                    addFruitTree(at.x, at.z, within(lone.size));
                }
            }
            /* Giant trees: rare, visible from afar, not at spawn, rivers or landmark paths. */
            const giantSpots = [], giants = PLANTING.giants;
            giants.at.forEach(function (o) {
                o = [D(o[0]), D(o[1])];
                const gx2 = SPAWN.x + o[0], gz2 = SPAWN.z + o[1];
                const gh = groundH(gx2, gz2);
                if (gh > 3 && gh < H(90) && riverDist(gx2, gz2) > 30 && groundSlope(gx2, gz2) < 0.6 &&
            !coastalPalmBandAt(gx2, gz2)) {
                    addGiantTree(gx2, gz2, "leafy");
                    giantSpots.push([gx2, gz2]);
                }
            });
            for (i = 0; i < config.areaCount(giants.tries) && giantSpots.length < Math.max(giants.atLeast, config.areaCount(giants.number)); i++) {
                at = inside(giants.inland); x = at.x; z = at.z;
                h = groundH(x, z);
                if (h < giants.height[0] || h > H(giants.height[1]) || inLake(x, z, D(giants.lake)) || riverDist(x, z) < giants.river || coastalPalmBandAt(x, z)) {
                    continue;
                }
                if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < D(giants.start)) {
                    continue;
                }
                if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < D(giants.volcano)) {
                    continue;
                }
                if (moisture(x, z) < giants.moist && riverDist(x, z) > D(giants.damp)) {
                    continue;
                }
                if (groundSlope(x, z) > giants.slope) {
                    continue;
                }
                let tooClose = false;
                for (let gj = 0; gj < giantSpots.length; gj++) {
                    if (Math.hypot(x - giantSpots[gj][0], z - giantSpots[gj][1]) < D(giants.apart)) {
                        tooClose = true; break;
                    }
                }
                if (tooClose) {
                    continue;
                }
                for (let gl = 0; gl < LANDMARKS.length; gl++) {
                    if (Math.hypot(x - LANDMARKS[gl].x, z - LANDMARKS[gl].z) < giants.sights) {
                        tooClose = true; break;
                    }
                }
                if (tooClose) {
                    continue;
                }
                addGiantTree(x, z, h > H(giants.pineAbove) ? "pine" : "leafy");
                giantSpots.push([x, z]);
            }
            /* Bank vegetation: reeds, rapids foam, bank trees and rocks. */
            const banks = PLANTING.banks;
            RIVERS.forEach(function (rv) {
                if (rv.dry) {
                    return;
                }
                const path = rv.path;
                for (let pi = 0; pi < path.length; pi++) {
                    const p = path[pi];
                    const q = path[Math.min(pi + 1, path.length - 1)];
                    const dir = pathDirection(path, pi), tx = dir.x, tz = dir.z;
                    const drop = pi < path.length - 1
                        ? (p.bed - q.bed) / Math.max(Math.hypot(q.x - p.x, q.z - p.z), 1) : 0;
                    if (drop > 0.05 || (p.prog > 0.96 && p.bed > 0.5) || game.rng() < 0.04) {
                        /* Foam used to be a flat disc here; the water draws it now. The numbers
                           are still drawn, or everything after them would move. */
                        game.rng(); game.rng(); game.rng(); game.rng(); game.rng();
                    }
                    for (let side = -1; side <= 1; side += 2) {
                        if (game.rng() < banks.reeds.chance) {
                            const ro = p.half + within(banks.reeds.off);
                            x = p.x - tz * side * ro; z = p.z + tx * side * ro;
                            h = groundH(x, z);
                            if (h > p.bed - 0.3 && h < p.bed + 2.6 && h > 0.1) {
                                addReedCluster(x, z);
                            }
                        }
                        if (pi % banks.trees.every === 0 && game.rng() < banks.trees.chance) {
                            const to = p.half + within(banks.trees.off);
                            x = p.x - tz * side * to; z = p.z + tx * side * to;
                            h = groundH(x, z);
                            if (h > p.bed + 0.8 && h < p.bed + 32 && h < H(banks.trees.height) && !inLake(x, z) &&
                  clearOf(x, z, 46) && volcOK(x, z, false)) {
                                if (palmHabitatAt(x, z)) {
                                    addPalm(x, z, within(banks.trees.size.palm));
                                } else if (!coastalPalmBandAt(x, z)) {
                                    addLeafy(x, z, within(banks.trees.size.broadleaf), false);
                                }
                            }
                        }
                        if (game.rng() < banks.rocks.chance) {
                            const ko = p.half + within(banks.rocks.off);
                            x = p.x - tz * side * ko; z = p.z + tx * side * ko;
                            if (groundH(x, z) > p.bed - 0.2) {
                                addRock(x, z, within(banks.rocks.size));
                            }
                        }
                    }
                }
            });
            /* Reed belts in the shallows. Own random source: they are only looks and
               must not shift the shared world sequence. */
            const beltRng = mulberry(77001), belt = PLANTING.lakes.belt, shore = PLANTING.lakes.shore;
            LAKES.forEach(function (lk) {
                for (let ba = 0; ba < Math.PI * 2; ba += belt.step / lk.r) {
                    const dx = Math.cos(ba), dz = Math.sin(ba);
                    if (vnoise((lk.x + dx * lk.r) * belt.patch[0] + 5, (lk.z + dz * lk.r) * belt.patch[0] + 9) < belt.patch[1]) {
                        continue;
                    }
                    let bd = lk.r * 0.5;
                    while (bd < lk.r * 1.4 && groundH(lk.x + dx * bd, lk.z + dz * bd) < lk.level - 0.5) {
                        bd += 1;
                    }
                    if (bd >= lk.r * 1.4) {
                        continue;
                    }
                    for (let row = 0; row < belt.rows; row++) {
                        const bx = lk.x + dx * (bd + row * belt.between) + (beltRng() - 0.5) * 1.6, bz = lk.z + dz * (bd + row * belt.between) + (beltRng() - 0.5) * 1.6;
                        const by = groundH(bx, bz);
                        if (by > lk.level + 0.35 || by < lk.level - 1.1) {
                            beltRng();
                            continue;
                        }
                        addReeds("reedBelt", { x: bx, z: bz }, beltRng);
                    }
                }
            });
            /* Lake shores: reed belts and trees around the water. */
            LAKES.forEach(function (lk) {
                for (let li = 0; li < Math.max(shore.atLeast, Math.round(shore.number * config.scale)); li++) {
                    const la = game.rng() * Math.PI * 2;
                    const lr = lk.r * within(shore.around);
                    const lx = lk.x + Math.cos(la) * lr, lz = lk.z + Math.sin(la) * lr;
                    const lh = groundH(lx, lz);
                    if (lh > lk.level - 0.6 && lh < lk.level + 2.3) {
                        addReedCluster(lx, lz);
                    } else if (lh > lk.level + 1.2 && lh < lk.level + 16 && game.rng() < shore.tree && riverDist(lx, lz) > 13 &&
                   !coastalPalmBandAt(lx, lz)) {
                        if (lh > H(shore.pineAbove)) {
                            addPine(lx, lz, within(shore.size.pine));
                        } else {
                            addLeafy(lx, lz, within(shore.size.broadleaf), false);
                        }
                    }
                }
            });
            /* Bushes wherever it is not too dry or too high. */
            const bushes = PLANTING.bushes, under = PLANTING.undergrowth, rocks = PLANTING.rocks, basalt = PLANTING.volcanicRocks;
            for (i = 0; i < config.areaCount(bushes.number); i++) {
                at = inside(bushes.inland); x = at.x; z = at.z;
                if (Math.hypot(x - SPAWN.x, z - SPAWN.z) > bushes.from && fits(bushes.each, x, z, groundH(x, z))) {
                    addBush(x, z, within(bushes.size));
                }
            }
            /* Extra undergrowth in moist forests. */
            for (i = 0; i < config.areaCount(under.number); i++) {
                at = inside(under.inland); x = at.x; z = at.z;
                h = groundH(x, z);
                if (fits(under.middle, x, z, h) && fits(under.each, x, z, h)) {
                    addUnderstory(x, z, within(under.size));
                }
            }
            /* Rocks, more on mountains, in gorges and on the coast. */
            for (i = 0; i < config.areaCount(rocks.number); i++) {
                at = inside(rocks.inland); x = at.x; z = at.z;
                h = groundH(x, z);
                if (h < -0.5 || inLake(x, z)) {
                    continue;
                }
                if (!(h > H(rocks.rocky.above) || at.d > rocks.rocky.coast || riverDist(x, z) < D(rocks.rocky.river) || game.rng() < rocks.elsewhere)) {
                    continue;
                }
                addRock(x, z, within(h > H(rocks.high.above) ? rocks.high.size : rocks.size));
            }
            /* Palms around the starting beach (path stays clear). Anchored to
               the shoreline in metres - [sideways, metres inland] - so they
               stand in the beach band on every island size; the old spawn
               offsets drifted over 100 m inland on the big islands. If a spot
               is too low or wet, step inland until the habitat fits. */
            PLANTING.start.palms.forEach(function (o) {
                const shoreZ = coastRadius(Math.PI / 2);
                for (let step = 0; step < 4; step++) {
                    const inland = o[1] + [0, 12, 24, -10][step];
                    if (inland < 18 || inland > 72) {
                        continue;
                    }
                    const px = SPAWN.x + o[0], pz = shoreZ - inland;
                    if (palmHabitatAt(px, pz)) {
                        addPalm(px, pz, 0.95 + game.rng() * 0.3);
                        break;
                    }
                }
            });
            /* Fruit trees inland from the starting beach, visible right away. */
            PLANTING.start.fruit.forEach(function (o) {
                const ax = SPAWN.x + o[0], az = SPAWN.z + o[1];
                const ah = groundH(ax, az);
                if (ah > 2 && ah < 42 && riverDist(ax, az) > 14) {
                    addFruitTree(ax, az, 1.05 + game.rng() * 0.25, o[2]);
                }
            });
            PLANTING.start.bushes.forEach(function (o) {
                const bx = SPAWN.x + o[0], bz = SPAWN.z + o[1];
                const bh = groundH(bx, bz);
                if (bh > 1.2) {
                    addBush(bx, bz, 1.05);
                }
            });
            /* Dark volcanic rocks and scree on the cone. */
            for (i = 0; i < config.areaCount(basalt.number); i++) {
                a = game.rng() * Math.PI * 2;
                d = Math.sqrt(game.rng()) * VOLCANO.r * basalt.around;
                x = VOLCANO.x + Math.cos(a) * d;
                z = VOLCANO.z + Math.sin(a) * d;
                h = groundH(x, z);
                if (h > 4) {
                    addRock(x, z, within(basalt.size));
                }
            }
        }
        if (planter.listed) {
            planter.sow();
        } else {
            plantIsland();
        }

        return {
            within, countOf, LEAF_COLS, PINE_COLS, WET_STONE_COLS, ROCK_COLS, BASALT_COLS, pick, axisPoint, qYawPitch, treeRegistry, treeGrid, treeRoomAt, pruneInlandPalms,
            thinTrees, addLeafy, fruitTrees, appleTrees, isTreeFruit, leafBall, addPine, addReeds, reedBeds, addReedCluster, addRock
        };
    }

    InselAdventure.TreePlanting = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.TreePlanting;
    }
})(typeof window !== "undefined" ? window : globalThis);
