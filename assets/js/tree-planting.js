/**
 * Insel Adventure - the detailed trees: one function per kind, their registry and where they stand.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(THREE, game) {
        var {
            smooth, mulberry, config, D, H, LAKES, VOLCANO, RIVERS, SPAWN, LANDMARKS, coastRadius, vnoise, islandPoint, moisture, pathDirection, riverInfo,
            inLake, groundH, groundSlope, groundBaseY, shoreDistance, palmHabitatAt, coastalPalmBandAt, siteTaken, TRUNK_SHAPES, limbWidth, moundAt, treeGeo, qEuler, qDir,
            tinted, treeFormAt, RIPE_NUT, GREEN_NUT, instanceBatcher, addInstance, collisionGrid, addCollider, rockWithin, partOf
        } = game;

        /* ================= Vegetation ================= */
        /* Instance colours are bright tints over the textures. */
        var TRUNK_COLS = [0xc7a87f, 0xb08a64, 0xbd9a72, 0xa37f5c];
        var PALM_TRUNK_COLS = [0xe6d8c0, 0xd8cab2, 0xf0e4d0];
        var FROND_COLS = [0xe2f2c8, 0xd0eab2, 0xc6e4a6];
        var LEAF_COLS = [0xe8f4d2, 0xd6ecba, 0xc2e2a4, 0xf2f6d8, 0xbfe0ae];
        var PINE_COLS = [0xd8ecd2, 0xc4e2c0, 0xe4f0d4];
        var DRY_COLS = [0xf0df9e, 0xe6d28c, 0xdcc47e];
        /* Desaturated mineral tints: cool slate, warm grey, brown-grey, ochre and
           pale quartz-rich stone. The rock shader adds per-stone variation on top. */
        var WET_STONE_COLS = [0x4f4d47, 0x5a5850, 0x474a49, 0x565046];
        var ROCK_COLS = [0x8d8a80, 0x7a776e, 0x99958a, 0x8b9296, 0x968d7d,
            0x8d7d6d, 0x9a8f7c, 0x707b82, 0xa8a294, 0x8d7a68];
        var BASALT_COLS = [0x4a4540, 0x3a3633, 0x5d5850, 0x55483e, 0x46484a];
        function pick(arr) {
            return arr[Math.floor(game.rng() * arr.length)];
        }
        var PLANTING = InselAdventure.GameData.planting, PALM_BEACH = PLANTING.palmBeach;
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
        var _axisV = new THREE.Vector3();
        function axisPoint(x, y, z, quat, sx, sy, sz, lx, ly, lz) {
            _axisV.set(lx * sx, ly * sy, lz * sz).applyQuaternion(quat);
            return { x: x + _axisV.x, y: y + _axisV.y, z: z + _axisV.z };
        }
        /* Frond orientation: yaw first, then pitch. */
        function qYawPitch(yaw, pitch) {
            return new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, "YXZ"));
        }
        /* Detailed fellable trees live in TreeRegistry; streamed forest in ForestStreamer. */
        /** Registry of detailed, fellable trees. The id is the deterministic
         * generation order, which is what the save game stores for felled trees. */
        class TreeRegistry {
            constructor() {
                this.trees = [];
                this.grid = {};
            }
            get length() {
                return this.trees.length;
            }
            register(type, x, z, s, entries, collider, height) {
                /* Felling effort and wood yield follow the tree's size/age. */
                var sizeRatio = s / (config.treeScale * 1.15);
                var hp = InselAdventure.TreeAgeRules.hitsFor(sizeRatio,
                    type === "palm" ? 5 : (type === "pine" ? 8 : 6));
                var baseLabel = type === "palm" ? phrase("treePlanting.palm") : (type === "pine" ? phrase("treePlanting.spruce") :
                    phrase("treePlanting.tree"));
                var tree = {
                    id: this.trees.length, type: type, x: x, z: z, s: s,
                    entries: entries, collider: collider, height: height,
                    hp: hp, maxHp: hp, giant: false, felled: false, felledAt: 0,
                    wood: InselAdventure.TreeAgeRules.woodFor(sizeRatio,
                        type === "palm" ? 6 : (type === "pine" ? 12 : 10)),
                    label: sizeRatio < 0.45 && type !== "fruit" && type !== "apple" ? phrase("treePlanting.youngBaseLabel", { baseLabel })
                        : sizeRatio > 1.45 && type !== "fruit" && type !== "apple" ? phrase("treePlanting.oldBaseLabel", { baseLabel })
                            : baseLabel
                };
                this.trees.push(tree);
                var key = Math.floor(x / 40) + "," + Math.floor(z / 40);
                if (!this.grid[key]) {
                    this.grid[key] = [];
                }
                this.grid[key].push(tree);
                return tree;
            }
        }
        var treeRegistryObject = new TreeRegistry();
        var treeRegistry = treeRegistryObject.trees;
        var treeGrid = treeRegistryObject.grid;
        /* Trees that stood too close to a larger one are taken out again after
           planting. They keep their id, because save games refer to trees by it. */
        var plantedRoom = {};
        function treeRoomAt(x, z, room) {
            var cx = Math.floor(x / 24), cz = Math.floor(z / 24);
            for (var gx = cx - 1; gx <= cx + 1; gx++) {
                for (var gz = cz - 1; gz <= cz + 1; gz++) {
                    var cell = plantedRoom[gx + "," + gz];
                    for (var i = 0; cell && i < cell.length; i++) {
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
                if (tree.type === "palm" && !tree.removed && !palmHabitatAt(tree.x, tree.z)) {
                    tree.removed = true;
                    instanceBatcher.drop(tree.entries);
                    collisionGrid.remove(tree.collider);
                }
            });
        }
        /* Which trees stay must not depend on their species: saves know loose wood,
           stones and fruit by their number, and that follows from the trees. plain is
           the size a broad tree or fir would have in the same place. */
        function thinTrees() {
            function plain(tree) {
                return tree.plain || { height: tree.height, r: tree.collider.r };
            }
            function rank(tree) {
                return (tree.giant ? 1000 : tree.type === "fruit" || tree.type === "apple" ? 500 : 0) + plain(tree).height;
            }
            treeRegistry.slice().sort(function (a, b) {
                return rank(b) - rank(a) || a.id - b.id;
            }).forEach(function (tree) {
                var room = InselAdventure.TreeSpacingRules.radiusFor(plain(tree).height, tree.type);
                if (siteTaken(tree.x, tree.z, 2) || !treeRoomAt(tree.x, tree.z, room) || rockWithin(tree.x, tree.z, plain(tree).r + 0.2) ||
            ((tree.ageFactor || 0) > 2.3 && game.stones.trailDist(tree.x, tree.z) < 14)) {
                    tree.removed = true;
                    instanceBatcher.drop(tree.entries);
                    collisionGrid.remove(tree.collider);
                    return;
                }
                var key = Math.floor(tree.x / 24) + "," + Math.floor(tree.z / 24);
                (plantedRoom[key] = plantedRoom[key] || []).push({ x: tree.x, z: tree.z, room: room });
            });
            Object.keys(treeGrid).forEach(function (key) {
                treeGrid[key] = treeGrid[key].filter(function (tree) {
                    return !tree.removed;
                });
            });
        }
        function registerTree(type, x, z, s, entries, collider, height) {
            var trunk = type !== "palm" && entries.find(function (e) {
                return e && /trunk/i.test(e.part);
            });
            var mound = trunk && moundAt(groundH, trunk.x, trunk.z, trunk.sx);
            if (mound) {
                entries.push(addInstance("treeSoil", mound.x, mound.y, mound.z, mound.q, mound.r, mound.r, mound.r, null));
            }
            return treeRegistryObject.register(type, x, z, s, entries, collider, height);
        }
        /** part: crowns with hanging twigs have their own and stay upright. */
        function crownBlob(x, y, z, rad, squash, col, entries, part) {
            var upright = part ? 0.2 : 1, turn = qEuler(game.rng() * 0.7 * upright, game.rng() * 3, game.rng() * 0.7 * upright);
            if (col === null) {
                return null;
            }   // a dead tree
            var e = addInstance(part || (rad > 7 ? "canopyBig" : "canopy"), x, y, z, turn,
                rad, rad * squash, rad, col);
            if (entries) {
                entries.push(e);
            }
            return e;
        }
        /* Branch from trunk into canopy: base inside trunk, tip inside foliage. */
        function addBranchTo(from, toX, toY, toZ, thick, entries, color, part) {
            var dx = toX - from.x, dy = toY - from.y, dz = toZ - from.z;
            var len = Math.hypot(dx, dy, dz);
            var e = addInstance(part || "branch", from.x, from.y, from.z, qDir(dx, dy, dz),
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
            var grove = vnoise(x * 0.0038 + 13.7, z * 0.0038 + 7.1);
            var roll = game.rng() + grove * 0.22;
            var factor = InselAdventure.TreeAgeRules.ageFor(roll, game.rng()).factor;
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
                var dry = moisture(x, z) < -0.25 && (z > D(120) || x > D(480));
                return addLeafy(x, z, s, dry);
            }
            if (groundSlope(x, z) > 0.75) {
                return null;
            }
            s *= config.treeScale * detailedAgeFactor(x, z, s, true);
            /* Base on the lowest ground point in the root area, slightly sunk. */
            var y = groundBaseY(x, z, 0.8 * s) - 0.10;
            var entries = [];
            var hgt = (6.0 + game.rng() * 2.8) * s;
            var lean = (game.rng() - 0.5) * 0.16, dir = game.rng() * Math.PI * 2;
            var tq = qEuler(Math.sin(dir) * lean, game.rng() * 6.283, -Math.cos(dir) * lean);
            var tsx = 1.22 * s, wide = tsx * (0.75 + 0.25 * hgt / (7.4 * s));
            entries.push(addInstance("palmTrunk", x, y, z, tq, wide, hgt, wide, pick(PALM_TRUNK_COLS)));
            /* Crown anchor exactly at the bent trunk end. */
            var top = axisPoint(x, y, z, tq, wide, hgt, wide, TRUNK_SHAPES.palmTrunk.bend, 1, 0);
            /* The number of rng() draws is part of the world: drawing more or fewer
               would move everything that is placed later. */
            var nuts = 3 + Math.floor(game.rng() * 3), draws = [], n;
            for (n = 0; n < nuts * 4 + 57; n++) {
                draws.push(game.rng());
            }
            function draw(i) {
                return draws[i % draws.length];
            }
            var heart = 0.105 * tsx;
            entries.push(addInstance("palmHeart", top.x, top.y + heart, top.z, qEuler(0, draw(1) * 6, 0),
                heart, heart * 2.6, heart, 0xffffff));
            /* Coconuts in a bunch below the heart, green and ripe ones. */
            for (n = 0; n < nuts + 4; n++) {
                var na = n * 2.1 + draw(2 + n) * 0.8, size = (1.15 + draw(9 + n) * 0.35) * s / config.treeScale;
                entries.push(addInstance("coconut",
                    top.x + Math.cos(na) * (heart * 1.05 + 0.10 * size), top.y - (0.02 + (n % 3) * 0.085 + draw(5 + n) * 0.05) * s,
                    top.z + Math.sin(na) * (heart * 1.05 + 0.10 * size),
                    qEuler(Math.sin(na) * 0.5, na, -Math.cos(na) * 0.5), size, size, size,
                    draw(n) > 0.55 ? RIPE_NUT : GREEN_NUT));
            }
            /* Fronds from young and upright at the top to old and hanging. */
            for (n = 0; n < 19; n++) {
                var age = n / 18, len = (n < 4 ? 2.7 + age * 5 : 4.35 - age * 0.55 + draw(n * 3) * 0.6) * s;
                entries.push(addInstance("frond", top.x, top.y + heart * (1.9 - age * 1.7), top.z,
                    qYawPitch(n * 2.39996 + draw(n * 3 + 1) * 0.55, -0.22 + Math.pow(age, 0.85) * 1.34 + (draw(n * 3 + 2) - 0.5) * 0.22),
                    len * 0.46, len, len, FROND_COLS[Math.floor(draw(n * 3 + 4) * FROND_COLS.length)]));
            }
            /* Dry fronds hang down along the trunk. */
            for (n = 0; n < 3; n++) {
                var dlen = (2.1 + draw(n + 40) * 0.9) * s;
                entries.push(addInstance("frond", top.x, top.y - heart * 0.4, top.z,
                    qYawPitch(n * 2.1 + draw(n + 44) * 1.2, 1.55 + draw(n + 47) * 0.25),
                    dlen * 0.34, dlen, dlen, 0xe0b48c));
            }
            var col = addCollider(x, z, 0.17 * tsx);
            return registerTree("palm", x, z, s, entries, col, hgt + 2.2 * s);
        }
        var BROAD = InselAdventure.TreeSpecies.LEAFY[0], UMBRELLA = InselAdventure.TreeSpecies.LEAFY.find(function (form) {
            return form.id === "umbrella";
        });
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
            var low = 1, high = -1;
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
            var age = detailedTreeSize(x, z, s), ageF = age.factor, widthF = age.width, crownF = age.crown;
            s = age.s;
            /* The kind changes proportions and colours only; every random number is
               still drawn, so the rest of the island stays as it is. */
            var roll = InselAdventure.TreeSpecies.rollAt(x, z), form = dry || age.giant ? BROAD : treeFormAt(x, z, groundH(x, z), false, roll), like = formRatio(form), size = form.size || 1;
            s *= size;
            function leaf() {
                return form.bare ? (pick(LEAF_COLS), null) : tinted(pick(LEAF_COLS), form.leaf, InselAdventure.TreeSpecies.colourRoll(form, x, z));
            }
            var y = groundBaseY(x, z, 0.9 * s) - 0.08;
            var entries = [];
            var th = (dry ? 2.5 + game.rng() * 1.1 : (2.9 + game.rng() * 1.5) * like.trunk) * s;
            var tq = qEuler((game.rng() - 0.5) * 0.10, game.rng() * 3, (game.rng() - 0.5) * 0.10);
            var tsx = (dry ? 1.0 : 1.18 * like.width) * s * widthF;
            var birch = form.id === "birch" && !dry, crownPart = birch ? "canopyBirch" : form.crown;
            var barkCol = birch ? pick([0xffffff, 0xf4efe4, 0xece6d8]) : tinted(pick(TRUNK_COLS), form.bark, roll * 5 % 1);
            entries.push(addInstance(birch ? "birchTrunk" : "trunk", x, y, z, tq, tsx, th, tsx, barkCol));
            var top = axisPoint(x, y, z, tq, tsx, th, tsx, 0.06, 1, 0);
            var mainRad = (dry ? 2.5 + game.rng() * 0.8 : (1.75 + game.rng() * 0.65) * like.crown) * s * crownF;
            var squash = dry ? 0.34 : form.squash;
            var cy = top.y + mainRad * squash * (!dry && form.sink || 0.58);
            crownBlob(top.x, cy, top.z, mainRad, squash, dry ? pick(DRY_COLS) : leaf(), entries, crownPart);
            var sides = dry ? 3 : ageF < 0.42 ? 1 : ageF < 0.78 ? 2
                : ageF > 2.3 ? 5 + Math.floor(game.rng() * 3) : 2 + Math.floor(game.rng() * 3);
            for (var i = 0; i < sides && !birch || birch && i < Math.max(sides, form.sides.length); i++) {
                /* A birch has more limbs than the shared random numbers are drawn for. */
                if (birch && i >= sides) {
                    birchLimbAt(i); continue;
                }
                var a = game.rng() * Math.PI * 2;
                var dist = (dry ? 1.9 + game.rng() * 1.1 : (1.25 + game.rng() * 0.85) * like.spread) * s;
                var rad = (dry ? 1.5 + game.rng() * 0.7 : (1.05 + game.rng() * 0.55) * like.side) * s * crownF;
                var bx = top.x + Math.cos(a) * dist, bz = top.z + Math.sin(a) * dist;
                var by = cy + (dry ? (game.rng() - 0.5) * 0.35 : like.drop + (-0.25 + game.rng() * 0.75) * like.lift) * s;
                var ly = 0.62 + game.rng() * 0.24;
                var base = axisPoint(x, y, z, tq, tsx, th, tsx, 0.06 * ly * ly, ly, 0);
                if (birch) {
                    leaf(); game.rng(); game.rng(); game.rng(); birchLimbAt(i); continue;
                }
                pick(TRUNK_COLS);   // the draw belongs to the world; limbs have the colour of their trunk
                addBranchTo(base, bx, by - rad * squash * 0.25, bz, limbWidth("trunk", tsx, ly, (dry ? 1.15 : 1.35) * s * widthF), entries, barkCol);
                crownBlob(bx, by, bz, rad, squash, dry ? pick(DRY_COLS) : leaf(), entries, crownPart);
            }
            /** Limb and side crown number i of the form; a tree is 7 s high. */
            function birchLimbAt(i) {
                var at = form.sides[i % form.sides.length], turn = roll * 40 + at.angle + (i >= form.sides.length ? 0.6 : 0), size = 7 * s;
                var from = axisPoint(x, y, z, tq, tsx, th, tsx, 0.06 * at.baseFrac * at.baseFrac, at.baseFrac, 0), r = at.rad * size * crownF;
                var bx = top.x + Math.cos(turn) * at.dist * size, bz = top.z + Math.sin(turn) * at.dist * size, by = cy + at.dy * size;
                addBranchTo(from, bx, by - r * squash * 0.25, bz, limbWidth("birchTrunk", tsx, at.baseFrac, 1.5 * s * widthF, "birchBranch"), entries, barkCol, "birchBranch");
                entries.push(addInstance("canopyBirch", bx, by, bz, qEuler(form.tilt * (i % 2 ? -1 : 1), turn + i * 1.7, form.tilt),
                    r, r * squash, r, tinted(LEAF_COLS[i % LEAF_COLS.length], form.leaf, roll * 7 % 1)));
            }
            var col = addCollider(x, z, Math.max(0.12, 0.25 * tsx));
            var leafyTree = registerTree(dry ? "acacia" : "leafy", x, z, s / size, entries, col,
                th + mainRad * squash * 1.6);
            leafyTree.ageFactor = ageF;
            leafyTree.formId = dry ? "umbrella" : form.id;
            if (form !== BROAD && !dry) {
                leafyTree.plain = { height: (th / like.trunk + mainRad / like.crown * BROAD.squash * 1.6) / size, r: Math.max(0.12, 0.25 * tsx / like.width / size) };
            }
            leafyTree.label = InselAdventure.TreeSpecies.labelFor(dry ? UMBRELLA : form, false, ageF > 2.3 ? "ancient" : "");
            return leafyTree;
        }
        /** Age of a hand-placed tree and what it does to its measures. */
        function detailedTreeSize(x, z, s) {
            var factor = detailedAgeFactor(x, z, s, false), rules = InselAdventure.TreeAgeRules;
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
        var fruitTrees = [];
        var appleTrees = [];
        function isTreeFruit(type) {
            return !!InselAdventure.FruitTrees.KINDS[type];
        }
        /** A ball of leaves of a crown, for finding twigs that fruit can hang on. */
        function leafBall(geo, position, quaternion, scale) {
            var twigs = geo.userData.twigs, m = new THREE.Matrix4().compose(position, quaternion, scale), back = m.clone().invert(), v = new THREE.Vector3();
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
            var moist = moisture(x, z);
            return InselAdventure.FruitTrees.kindAt(x, z, { dry: moist < -0.1 ? 1 : 0, wet: smooth(-0.1, 0.5, moist), high: smooth(H(18), H(60), groundH(x, z)) }, InselAdventure.TreeSpecies.rollAt);
        }
        function addFruitTree(x, z, s, kind) {
            if (groundSlope(x, z) > 0.8) {
                return null;
            }
            kind = kind || fruitKindAt(x, z);
            var ageF = detailedAgeFactor(x, z, s, true), form = InselAdventure.FruitTrees.KINDS[kind], own = mulberry(Math.floor(InselAdventure.TreeSpecies.rollAt(x, z) * 1e9));
            var tint = form.leaf[Math.floor(own() * form.leaf.length)];
            function bark() {
                return tinted(pick(TRUNK_COLS), [form.bark], 0);
            }
            function leaf() {
                return tinted(pick(LEAF_COLS), [tint], 0);
            }
            s *= config.treeScale * ageF;
            var y = groundBaseY(x, z, 0.85 * s) - 0.08;
            var entries = [];
            var plainTh = (2.1 + game.rng() * 0.8) * s, th = plainTh * form.trunk;
            var tq = qEuler((game.rng() - 0.5) * 0.12, game.rng() * 3, (game.rng() - 0.5) * 0.12);
            var tsx = 1.25 * s * form.width;
            var barkCol = bark();
            entries.push(addInstance("trunk", x, y, z, tq, tsx, th, tsx, barkCol));
            var top = axisPoint(x, y, z, tq, tsx, th, tsx, 0.06, 1, 0);
            var plainRad = (1.85 + game.rng() * 0.5) * s, mainRad = plainRad * form.crown;
            var cy = top.y + mainRad * form.squash * 0.55;
            var blobs = [crownBlob(top.x, cy, top.z, mainRad, form.squash, leaf(), entries)], reach = mainRad;
            var sides = 3 + Math.floor(game.rng() * 2);
            for (var i = 0; i < sides; i++) {
                var a = game.rng() * Math.PI * 2;
                var dist = (1.15 + game.rng() * 0.7) * s * form.spread;
                var rad = (1.0 + game.rng() * 0.45) * s * form.side;
                var bx = top.x + Math.cos(a) * dist, bz = top.z + Math.sin(a) * dist;
                var by = cy + (-0.35 + game.rng() * 0.6) * s * (form.squash > 1 ? 1.5 : 1);
                var ly = 0.6 + game.rng() * 0.25;
                var base = axisPoint(x, y, z, tq, tsx, th, tsx, 0.06 * ly * ly, ly, 0);
                bark();   // the draw belongs to the world
                addBranchTo(base, bx, by - rad * 0.18, bz, limbWidth("trunk", tsx, ly, 1.3 * s * Math.min(1, form.width)), entries, barkCol);
                blobs.push(crownBlob(bx, by, bz, rad, form.squash, leaf(), entries));
                reach = Math.max(reach, dist + rad);
            }
            for (i = 0; i < (form.stems || 0); i++) {
                var sa = i / form.stems * 6.283 + own(), out = 0.16 * s, wide = (0.7 + own() * 0.7) * s;
                addBranchTo({ x: x + Math.cos(sa) * out, y: y, z: z + Math.sin(sa) * out }, x + Math.cos(sa) * wide, cy + (own() - 0.4) * 0.5 * s, z + Math.sin(sa) * wide,
                    1.25 * s, entries, tinted(TRUNK_COLS[i % TRUNK_COLS.length], [form.bark], 0));
            }
            /* These draws belong to the world: without them everything placed later
               would move. The fruit has random numbers of its own. On an apple tree
               the count is its crop: 13 to 19 visible apples. */
            var count = 13 + Math.floor(game.rng() * 7);
            for (i = count * 9; i > 0; i--) {
                game.rng();
            }
            var balls = blobs.map(function (e) {
                return leafBall(treeGeo[e.part], new THREE.Vector3(e.x, e.y, e.z), e.q, new THREE.Vector3(e.sx, e.sy, e.sz));
            });
            var fruit = InselAdventure.FruitTrees.hang(balls,
                kind === "apple" ? count : Math.round(form.count * ageF), own).map(function (at) {
                var size = 1.05 + own() * 0.3;
                return addInstance(kind, at[0], at[1] - form.drop * size, at[2], qEuler((own() - 0.5) * 0.3, own() * 6.283, (own() - 0.5) * 0.3),
                    size, size, size, form.colours[Math.floor(own() * form.colours.length)]);
            });
            var col = addCollider(x, z, 0.25 * tsx);
            var tree = registerTree(kind === "apple" ? "apple" : "fruit", x, z, s, entries.concat(fruit), col, th + mainRad * form.squash * 1.6);
            tree.fruit = kind;
            tree.label = InselAdventure.PitRules.fruitInfo(kind).treeLabel;
            tree.crownR = reach;
            tree.plain = { height: plainTh + plainRad * 1.2, r: 0.25 * 1.25 * s };
            fruitTrees.push({ x: x, z: z, entries: fruit, tree: tree });
            if (kind === "apple") {
                appleTrees.push({ x: x, z: z, entries: fruit, tree: tree });
            }
            return tree;
        }
        var FIR = InselAdventure.TreeSpecies.PINE[0];
        function addPine(x, z, s) {
            if (groundSlope(x, z) > 1.05) {
                return null;
            }
            var age = detailedTreeSize(x, z, s), ageF = age.factor, widthF = age.width, crownF = age.crown;
            s = age.s;
            var roll = InselAdventure.TreeSpecies.rollAt(x, z), form = age.giant ? FIR : treeFormAt(x, z, groundH(x, z), true, roll);
            /* Pines with an open crown: same random numbers, other parts below. */
            var open = form.tiers ? null : form;
            if (open) {
                form = FIR;
            }
            var tiers = form.tiers, trunkK = form.trunkFrac / FIR.trunkFrac, crownK = tiers.height / FIR.tiers.height, radK = tiers.rad / FIR.tiers.rad;
            var y = groundBaseY(x, z, 0.85 * s) - 0.08;
            var entries = [];
            var th = 2.3 * s * trunkK, up = form === FIR ? 0.6 : tiers.from / form.trunkFrac;
            var tq = qEuler((game.rng() - 0.5) * 0.05, game.rng() * 3, (game.rng() - 0.5) * 0.05);
            if (!open) {
                entries.push(addInstance("pineTrunk", x, y, z, tq, 1.05 * s * widthF, th, 1.05 * s * widthF, tinted(0xa37f5c, form.bark, roll * 5 % 1)));
            }
            var base = axisPoint(x, y, z, tq, 1.05 * s * widthF, th, 1.05 * s * widthF, 0.06 * up * up, up, 0);
            var ph = (4.7 + game.rng() * 1.7) * s * crownK, pr = (1.5 + game.rng() * 0.45) * s * crownF * radK;
            var needles = pick(PINE_COLS);
            if (!open) {
                entries.push(addInstance("pine", base.x, base.y, base.z, tq, pr, ph, pr, tinted(needles, form.leaf, roll * 7 % 1)));
            }
            if (open) {
                return openPine(open, x, y, z, s, tq, th * 0.6 + ph, age, roll);
            }
            var col = addCollider(x, z, Math.max(0.12, 0.25 * 1.05 * s * widthF));
            var pineTree = registerTree("pine", x, z, s, entries, col, th * 0.6 + ph);
            pineTree.ageFactor = ageF;
            pineTree.formId = form.id;
            if (form !== FIR) {
                pineTree.plain = { height: th / trunkK * 0.6 + ph / crownK, r: col.r };
            }
            pineTree.label = InselAdventure.TreeSpecies.labelFor(form, true, ageF > 2.3 ? "ancient" : "");
            return pineTree;
        }
        /** A pine whose foliage sits on branches instead of around the trunk; full: height of a spruce here. */
        function openPine(form, x, y, z, s, tq, full, age, roll) {
            var size = form.size || 1, h = full * size, th = form.trunkFrac * h, wide = form.trunkWidth * h * age.width, entries = [];
            var bark = tinted(0xc7a87f, form.bark, roll * 5 % 1), top = axisPoint(x, y, z, tq, wide, th, wide, 0.06, 1, 0), squash = form.squash;
            function crown(cx, cy, cz, rad, i) {
                entries.push(addInstance("canopy", cx, cy, cz, qEuler(form.tilt * (i % 2 ? -0.8 : 0.9), roll * 40 + i * 1.7, form.tilt * 0.6),
                    rad, rad * squash, rad, tinted(PINE_COLS[i % PINE_COLS.length], form.leaf, roll * 7 % 1)));
            }
            entries.push(addInstance("pineTrunk", x, y, z, tq, wide, th, wide, bark));
            var mainRad = form.mainRad * h * age.crown, cy = top.y + mainRad * squash * (form.sink || 0.58);
            crown(top.x, cy, top.z, mainRad, 0);
            form.sides.forEach(function (at, i) {
                var turn = roll * 40 + at.angle, rad = at.rad * h * age.crown, bx = top.x + Math.cos(turn) * at.dist * h, bz = top.z + Math.sin(turn) * at.dist * h, by = cy + at.dy * h;
                addBranchTo(axisPoint(x, y, z, tq, wide, th, wide, 0.06 * at.baseFrac * at.baseFrac, at.baseFrac, 0), bx, by - rad * squash * 0.25, bz, limbWidth("pineTrunk", wide, at.baseFrac, 0.2 * h * age.width), entries, bark, "pineBranch");
                crown(bx, by, bz, rad, i + 1);
            });
            var tree = registerTree("pine", x, z, s, entries, addCollider(x, z, Math.max(0.12, 0.25 * wide)), cy + mainRad * squash - y);
            tree.ageFactor = age.factor;
            tree.formId = form.id;
            tree.plain = { height: full, r: Math.max(0.12, 0.25 * 1.05 * s * age.width) };
            tree.label = InselAdventure.TreeSpecies.labelFor(form, true, age.factor > 2.3 ? "ancient" : "");
            return tree;
        }
        /* Giant trees: about five times the new normal tree, massive trunk and canopy. */
        function addGiantTree(x, z, kind) {
            // addPine/addLeafy already apply treeScale, so pass the extra giant
            // factor only: final size is twice the previous giant.
            var extra = config.giantTreeScale / config.treeScale;
            var tree = kind === "pine"
                ? addPine(x, z, (4.4 + game.rng() * 0.7) * extra)
                : addLeafy(x, z, (4.6 + game.rng() * 0.8) * extra, false);
            if (!tree) {
                return null;
            }
            tree.giant = true;
            tree.hp = tree.maxHp = 30;
            tree.wood = 52;
            tree.label = kind === "pine" ? phrase("treePlanting.giantSpruce") : phrase("treePlanting.giantTree");
            return tree;
        }
        function addBush(x, z, s) {
            if (groundSlope(x, z) > 1.0 || siteTaken(x, z)) {
                return;
            }
            var blobs = game.rng() > 0.4 ? 3 : 2;
            for (var i = 0; i < blobs; i++) {
                var rad = (0.65 + game.rng() * 0.5) * s;
                var bx = x + (game.rng() - 0.5) * 0.9, bz = z + (game.rng() - 0.5) * 0.9;
                addInstance("shrub", bx, groundH(bx, bz) + rad * 0.5 - 0.06, bz,
                    qEuler(game.rng() * 0.2 - 0.1, game.rng() * 3, game.rng() * 0.2 - 0.1),
                    rad, rad * 0.78, rad, pick(LEAF_COLS));
            }
        }
        var UNDER_COLS = [0xb9d69c, 0xa8cc8e, 0xc6e0aa, 0x9fc488];
        function addUnderstory(x, z, s) {
            if (groundSlope(x, z) > 1.0 || siteTaken(x, z)) {
                return;
            }
            var rad = (0.55 + game.rng() * 0.6) * s;
            var y = groundBaseY(x, z, rad * 0.7);
            addInstance("shrub", x, y + rad * 0.42, z,
                qEuler(game.rng() * 0.2 - 0.1, game.rng() * 3, game.rng() * 0.2 - 0.1), rad, rad * 0.62, rad, pick(UNDER_COLS));
            if (game.rng() < 0.6) {
                for (var f = 0; f < 3; f++) {
                    var a = game.rng() * Math.PI * 2;
                    var len = (0.95 + game.rng() * 0.5) * s;
                    addInstance("frond", x, y + 0.03, z,
                        qYawPitch(a, 0.75 + game.rng() * 0.35),
                        len * 0.5, len, len, pick(FROND_COLS));
                }
            }
        }
        /* Reeds, or what else grows in clumps where there are more kinds. */
        var Wilds = InselAdventure.Wilds, { InClumps, kindAt } = InselAdventure.WildAbilities;
        var reedBeds = new InselAdventure.ReedBeds();
        /** What stands in clumps at a place. @param {number} x @param {number} z @returns {{ kind: string, part: string, colours: number[] }} */
        function reedAt(x, z) {
            var kind = kindAt(InClumps, x, z);
            return { kind: kind, part: partOf(Wilds.get(kind).models[0]), colours: Wilds.settings(kind, InClumps).colours.map(function (/** @type {any} */ one) {
                return one.colour;
            }) };
        }
        function addReedCluster(x, z) {
            var entries = [], reed = reedAt(x, z);
            for (var i = 0; i < 4; i++) {
                var rx = x + (game.rng() - 0.5) * 1.1, rz = z + (game.rng() - 0.5) * 1.1;
                entries.push(addInstance(reed.part, rx, groundH(rx, rz) - 0.15, rz,
                    qEuler((game.rng() - 0.5) * 0.22, game.rng() * 3, (game.rng() - 0.5) * 0.22),
                    1.5 + game.rng(), 1.15 + game.rng() * 0.9, 1.5 + game.rng(), pick(reed.colours)));
            }
            reedBeds.add(x, z, reed.kind, entries);
        }
        function addRock(x, z, s) {
            if (siteTaken(x, z, s)) {
                return;
            }
            var y = groundBaseY(x, z, s * 0.7);
            addInstance("rock", x, y + s * 0.08, z,
                qEuler(game.rng() * 3, game.rng() * 3, game.rng() * 3),
                s * (0.8 + game.rng() * 0.7), s * (0.55 + game.rng() * 0.6), s * (0.8 + game.rng() * 0.7),
                Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r ? pick(BASALT_COLS) : pick(ROCK_COLS));
        }

        (function plantIsland() {
            var i, k, a, d, x, z, h, cx, cz, count, at;
            function clearOf(x, z, r) {
                if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < r) {
                    return false;
                }
                for (var j = 0; j < LANDMARKS.length - 1; j++) {
                    if (Math.hypot(x - LANDMARKS[j].x, z - LANDMARKS[j].z) < 25) {
                        return false;
                    }
                }
                return true;
            }
            function riverDist(x, z) {
                var ri = riverInfo(x, z);
                return ri ? ri.dist : 9999;
            }
            function volcOK(x, z, pine) {
                var vd = Math.hypot(x - VOLCANO.x, z - VOLCANO.z), zones = PLANTING.volcano[pine ? "pine" : "leafy"];
                for (var n = 0; n < zones.length; n++) {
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
                var low = place.height && (place.mountain ? H(place.height[0]) : place.height[0]), river = riverDist(x, z);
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
                for (var i = 0; i < config.areaCount(wood.number); i++) {
                    var at = inside(wood.inland);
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
                for (var k = countOf(group.count); k > 0; k--) {
                    var x = at.x + gauss() * D(group.spread), z = at.z + gauss() * D(group.spread);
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
            var palms = PLANTING.palms;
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
            var single = PLANTING.single;
            for (i = 0; i < config.areaCount(single.number); i++) {
                at = inside(single.inland); x = at.x; z = at.z;
                h = groundH(x, z);
                var high = h > H(single.pineAbove);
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
            var lone = PLANTING.singleFruit;
            for (i = 0; i < config.areaCount(lone.number); i++) {
                at = inside(lone.inland);
                if (!coastalPalmBandAt(at.x, at.z) && fits(lone.each, at.x, at.z, groundH(at.x, at.z))) {
                    addFruitTree(at.x, at.z, within(lone.size));
                }
            }
            /* Giant trees: rare, visible from afar, not at spawn, rivers or landmark paths. */
            var giantSpots = [], giants = PLANTING.giants;
            giants.at.forEach(function (o) {
                o = [D(o[0]), D(o[1])];
                var gx2 = SPAWN.x + o[0], gz2 = SPAWN.z + o[1];
                var gh = groundH(gx2, gz2);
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
                var tooClose = false;
                for (var gj = 0; gj < giantSpots.length; gj++) {
                    if (Math.hypot(x - giantSpots[gj][0], z - giantSpots[gj][1]) < D(giants.apart)) {
                        tooClose = true; break;
                    }
                }
                if (tooClose) {
                    continue;
                }
                for (var gl = 0; gl < LANDMARKS.length; gl++) {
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
            var banks = PLANTING.banks;
            RIVERS.forEach(function (rv) {
                if (rv.dry) {
                    return;
                }
                var path = rv.path;
                for (var pi = 0; pi < path.length; pi++) {
                    var p = path[pi];
                    var q = path[Math.min(pi + 1, path.length - 1)];
                    var dir = pathDirection(path, pi), tx = dir.x, tz = dir.z;
                    var drop = pi < path.length - 1
                        ? (p.bed - q.bed) / Math.max(Math.hypot(q.x - p.x, q.z - p.z), 1) : 0;
                    if (drop > 0.05 || (p.prog > 0.96 && p.bed > 0.5) || game.rng() < 0.04) {
                        /* Foam used to be a flat disc here; the water draws it now. The numbers
                           are still drawn, or everything after them would move. */
                        game.rng(); game.rng(); game.rng(); game.rng(); game.rng();
                    }
                    for (var side = -1; side <= 1; side += 2) {
                        if (game.rng() < banks.reeds.chance) {
                            var ro = p.half + within(banks.reeds.off);
                            x = p.x - tz * side * ro; z = p.z + tx * side * ro;
                            h = groundH(x, z);
                            if (h > p.bed - 0.3 && h < p.bed + 2.6 && h > 0.1) {
                                addReedCluster(x, z);
                            }
                        }
                        if (pi % banks.trees.every === 0 && game.rng() < banks.trees.chance) {
                            var to = p.half + within(banks.trees.off);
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
                            var ko = p.half + within(banks.rocks.off);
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
            var beltRng = mulberry(77001), belt = PLANTING.lakes.belt, shore = PLANTING.lakes.shore;
            LAKES.forEach(function (lk) {
                for (var ba = 0; ba < Math.PI * 2; ba += belt.step / lk.r) {
                    var dx = Math.cos(ba), dz = Math.sin(ba);
                    if (vnoise((lk.x + dx * lk.r) * belt.patch[0] + 5, (lk.z + dz * lk.r) * belt.patch[0] + 9) < belt.patch[1]) {
                        continue;
                    }
                    var bd = lk.r * 0.5;
                    while (bd < lk.r * 1.4 && groundH(lk.x + dx * bd, lk.z + dz * bd) < lk.level - 0.5) {
                        bd += 1;
                    }
                    if (bd >= lk.r * 1.4) {
                        continue;
                    }
                    for (var row = 0; row < belt.rows; row++) {
                        var bx = lk.x + dx * (bd + row * belt.between) + (beltRng() - 0.5) * 1.6, bz = lk.z + dz * (bd + row * belt.between) + (beltRng() - 0.5) * 1.6;
                        var reed = reedAt(bx, bz), by = groundH(bx, bz), wide = 1.5 + beltRng() * 0.9;
                        if (by > lk.level + 0.35 || by < lk.level - 1.1) {
                            continue;
                        }
                        reedBeds.add(bx, bz, reed.kind, [addInstance(reed.part, bx, by - 0.1, bz,
                            qEuler((beltRng() - 0.5) * 0.16, beltRng() * 6, (beltRng() - 0.5) * 0.16),
                            wide, 1.2 + beltRng() * 0.7, wide, reed.colours[Math.floor(beltRng() * reed.colours.length)])]);
                    }
                }
            });
            /* Lake shores: reed belts and trees around the water. */
            LAKES.forEach(function (lk) {
                for (var li = 0; li < Math.max(shore.atLeast, Math.round(shore.number * config.scale)); li++) {
                    var la = game.rng() * Math.PI * 2;
                    var lr = lk.r * within(shore.around);
                    var lx = lk.x + Math.cos(la) * lr, lz = lk.z + Math.sin(la) * lr;
                    var lh = groundH(lx, lz);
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
            var bushes = PLANTING.bushes, under = PLANTING.undergrowth, rocks = PLANTING.rocks, basalt = PLANTING.volcanicRocks;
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
                var shoreZ = coastRadius(Math.PI / 2);
                for (var step = 0; step < 4; step++) {
                    var inland = o[1] + [0, 12, 24, -10][step];
                    if (inland < 18 || inland > 72) {
                        continue;
                    }
                    var px = SPAWN.x + o[0], pz = shoreZ - inland;
                    if (palmHabitatAt(px, pz)) {
                        addPalm(px, pz, 0.95 + game.rng() * 0.3);
                        break;
                    }
                }
            });
            /* Fruit trees inland from the starting beach, visible right away. */
            PLANTING.start.fruit.forEach(function (o) {
                var ax = SPAWN.x + o[0], az = SPAWN.z + o[1];
                var ah = groundH(ax, az);
                if (ah > 2 && ah < 42 && riverDist(ax, az) > 14) {
                    addFruitTree(ax, az, 1.05 + game.rng() * 0.25, o[2]);
                }
            });
            PLANTING.start.bushes.forEach(function (o) {
                var bx = SPAWN.x + o[0], bz = SPAWN.z + o[1];
                var bh = groundH(bx, bz);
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
        })();

        return {
            within, countOf, LEAF_COLS, PINE_COLS, WET_STONE_COLS, ROCK_COLS, BASALT_COLS, pick, axisPoint, qYawPitch, treeRegistry, treeGrid, treeRoomAt, pruneInlandPalms,
            thinTrees, addLeafy, fruitTrees, appleTrees, isTreeFruit, leafBall, addPine, reedAt, reedBeds, addReedCluster, addRock
        };
    }

    InselAdventure.TreePlanting = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.TreePlanting;
    }
})(typeof window !== "undefined" ? window : globalThis);
