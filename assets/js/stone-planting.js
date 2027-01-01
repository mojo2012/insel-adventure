/**
 * Insel Adventure - large boulders.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(THREE, game) {
        const {
            terrain, VOLCANO, groundBaseY, scene, models, nature, qEuler, addInstance, collisionGrid, stoneTop, forestStreamer,
            ROCK_COLS, BASALT_COLS, WET_STONE_COLS, pick
        } = game;
        /** @type {import("./planter.js")} */ const planter = game.planter;

        /* ================= Large boulders (hammer-smashable) =================
           Designated boulder objects only - cliffs, mountains and terrain
           stay indestructible. Each boulder has finite material based on
           its size; what a blow yields says its kind (Crumbles,
           wilds/stones.js). Cracks and rubble grow, the boulder shrinks (with its
           collider) and finally disappears. Remaining hits persist in the
           save game by deterministic boulder id. */
        const boulders = [];
        const { Boulder, Crumbles } = InselAdventure.WildAbilities, Wilds = InselAdventure.Wilds;
        /** Shapes and materials of a kind, made once. @type {Record<string, { shapes: any[], materials: any[] }>} */
        const looks = {};
        /** @param {string} kind */
        function lookOf(kind) {
            return looks[kind] || (looks[kind] = {
                shapes: Wilds.get(kind).models.map(nature.stone),
                materials: Wilds.settings(kind, Boulder).colours.map(function (/** @type {any} */ one) {
                    return nature.rockMaterial(one.colour, 118);
                })
            });
        }
        /** For what is built of them (landmarks.js). */
        function boulderMaterials() {
            return lookOf(Boulder.kindOf(0)).materials;
        }
        /* Shared rock material for built/landmark stone (well, foundations,
           chimney, ruins), cached so repeated builds share one program. */
        const _builtStoneMats = {};
        function builtStoneMaterial(color, mossScale) {
            const key = color + "|" + mossScale;
            if (!_builtStoneMats[key]) {
                _builtStoneMats[key] = nature.rockMaterial(color, 118,
                    { mossScale: mossScale, lichenScale: 0.8 });
            }
            return _builtStoneMats[key];
        }
        function updateBoulderVisual(b) {
            const scale = Wilds.ability(b.kind, Crumbles).scale(b.hitsLeft, b.maxHits);
            b.group.visible = !b.cleared && b.nearVisible !== false &&
        (b.hitsLeft > 0 || b.rubble.visible);
            b.main.visible = b.hitsLeft > 0;
            b.main.scale.set(b.s * 1.08 * scale, b.s * 1.06 * scale, b.s * 0.98 * scale);
            /* Sunk to its widest part: a stone resting on its narrow underside
               looks as if it floated above its own shadow. */
            b.main.position.y = b.s * 0.12 * scale;
            const damage = 1 - b.hitsLeft / b.maxHits;
            b.cracks.children.forEach(function (crack, idx) {
                crack.visible = b.hitsLeft > 0 &&
          damage > (idx + 1) / (b.cracks.children.length + 1);
            });
            b.cracks.scale.setScalar(Math.max(scale, 0.001));
            b.cracks.position.y = b.s * 0.12 * scale;
            b.rubble.children.forEach(function (chunk, idx) {
                chunk.visible = damage > idx / b.rubble.children.length;
            });
            b.rubble.visible = damage > 0;
            if (b.collider) {
                b.collider.r = b.s * 0.92 * scale;
                b.collider.dead = b.hitsLeft <= 0;
                b.collider.top = stoneTop(b.main.geometry, function () {
                    b.main.updateWorldMatrix(true, false); return b.main.matrixWorld;
                });
            }
        }
        const crackShapes = Object.values(models.shapes("parts/cracks")), crackMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
        planter.teach("boulder", function ({ x, z, size: s, look }, kind) {
            const id = boulders.length;
            const { shapes: geos, materials: mats } = lookOf(kind);
            const g = new THREE.Group();
            g.position.set(x, groundBaseY(x, z, s * 0.72) - 0.12, z);
            g.rotation.y = game.rng() * Math.PI * 2;
            const main = new THREE.Mesh(geos[look % geos.length], mats[look % mats.length]);
            main.rotation.set((game.rng() - 0.5) * 0.5, game.rng() * 3, (game.rng() - 0.5) * 0.5);
            main.castShadow = true; main.receiveShadow = true;
            g.add(main);
            /* Crack lines on the surface, revealed as damage grows. */
            const cracks = new THREE.Group();
            main.scale.set(s * 1.08, s * 1.06, s * 0.98);
            main.updateMatrix();
            const crackRay = new THREE.Ray(), crackTri = new THREE.Triangle();
            const crackInverse = main.matrix.clone().invert();
            for (let ci = 0; ci < 7; ci++) {
                const len = s * (0.5 + game.rng() * 0.8);
                const crack = new THREE.Mesh(crackShapes[ci % crackShapes.length], crackMat);
                crack.scale.y = len;
                const ca = game.rng() * Math.PI * 2;
                crack.position.set(Math.cos(ca) * s * 0.92, (game.rng() - 0.5) * s * 0.7,
                    Math.sin(ca) * s * 0.92);
                /* Move the crack onto the real surface in this direction. */
                crackRay.set(main.position, crack.position.clone().normalize());
                crackRay.origin.addScaledVector(crackRay.direction, s * 3);
                crackRay.direction.negate();
                const crackHit = new THREE.Vector3();
                let nearest = null;
                crackRay.applyMatrix4(crackInverse);
                for (let ti = 0; ti < main.geometry.attributes.position.count && !nearest; ti += 3) {
                    nearest = crackRay.intersectTriangle(
                        crackTri.a.fromBufferAttribute(main.geometry.attributes.position, ti),
                        crackTri.b.fromBufferAttribute(main.geometry.attributes.position, ti + 1),
                        crackTri.c.fromBufferAttribute(main.geometry.attributes.position, ti + 2), true, crackHit);
                }
                if (nearest) {
                    crack.position.copy(crackHit.applyMatrix4(main.matrix));
                }
                crack.rotation.set((game.rng() - 0.5) * 1.2, -ca, (game.rng() - 0.5) * 1.2);
                crack.visible = false;
                cracks.add(crack);
            }
            g.add(cracks);
            /* Rubble chunks around the base, appearing with damage. */
            const rubble = new THREE.Group();
            for (let ri2 = 0; ri2 < 6; ri2++) {
                const ra = game.rng() * Math.PI * 2;
                const rd = s * (0.95 + game.rng() * 0.45);
                const rs = 0.16 + game.rng() * 0.3;
                const chunk = new THREE.Mesh(geos[(look + ri2) % geos.length],
                    mats[(look + ri2) % mats.length]);
                chunk.position.set(Math.cos(ra) * rd, rs * 0.4, Math.sin(ra) * rd);
                chunk.scale.setScalar(rs);
                chunk.rotation.set(game.rng() * 3, game.rng() * 3, game.rng() * 3);
                chunk.castShadow = true;
                chunk.visible = false;
                rubble.add(chunk);
            }
            rubble.visible = false;
            g.add(rubble);
            scene.add(g);
            const maxHits = Wilds.ability(kind, Crumbles).blowsFor(s);
            const b = {
                id: id, kind: kind, x: x, z: z, s: s, group: g, main: main, cracks: cracks,
                rubble: rubble, maxHits: maxHits, hitsLeft: maxHits, shake: 0,
                nearVisible: true,
                collider: collisionGrid.addShape({ x: x, z: z, r: s * 0.92, rock: true })
            };
            boulders.push(b);
            updateBoulderVisual(b);
            if (forestStreamer) {
                forestStreamer.exclusions.push({ x: x, z: z, r: s + 2.2 });
            }
            return b;
        }, ["x", "z", "size", "look", "seed"]);
        /** Colours of the ground there: dark on the volcano. @param {number} x @param {number} z */
        function stoneCols(x, z) {
            return Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r ? BASALT_COLS : ROCK_COLS;
        }
        /* Small stones, dry ones and those at the water. */
        [["scree", ROCK_COLS], ["wetScree", WET_STONE_COLS]].forEach(function ([way, usual]) {
            planter.teach(way, function ({ x, z, size: s }) {
                const cols = stoneCols(x, z);
                addInstance("rock", x, groundBaseY(x, z, s * 0.6) + s * 0.14, z, qEuler(game.rng() * 3, game.rng() * 3, game.rng() * 3),
                    s * (0.85 + game.rng() * 0.6), s * (0.55 + game.rng() * 0.45), s * (0.85 + game.rng() * 0.6),
                    pick(cols === ROCK_COLS ? usual : cols));
            });
        });
        /* Large rocks on the beach and in shallow water; there the sea breaks on them (sea-rocks.js). */
        const BLOCKS = InselAdventure.GameData.shore.blocks, /** @type {{ x: number, z: number, turn: number, long: number, wide: number, reach: number }[]} */ surf = [];
        planter.teach("shoreBlock", function ({ x, z, size }) {
            const { sea, sunk, tilt, models: shapes, colours } = BLOCKS, ground = groundBaseY(x, z, size / 2), turn = game.rng() * Math.PI * 2;
            /** @param {number[]} range */
            function some([from = 0, to = 0]) {
                return size * (from + (to - from) * game.rng());
            }
            const long = some(BLOCKS.long), wide = some(BLOCKS.wide);
            let high = some(BLOCKS.high), y = ground - high * sunk;
            if (ground < -sea.wet) {
                y = -high * sunk - game.rng() * sea.below; high = Math.max(high, y - ground + sea.foot);
            }
            const lean = ground < -sea.wet ? 0 : tilt;
            addInstance(pick(shapes), x, y, z, qEuler((game.rng() - 0.5) * lean, turn, (game.rng() - 0.5) * lean), long, high, wide, pick(colours));
            if (ground < 0 && y + high > BLOCKS.surf.out) {
                surf.push({ x, z, turn, long, wide, reach: BLOCKS.surf.reach + BLOCKS.surf.more * size });
            }
        });
        /** Rock that looks out of a slope; look: its colour. */
        planter.teach("outcrop", function ({ x, z, size: s, look }) {
            const cols = stoneCols(x, z);
            addInstance("rock", x, groundBaseY(x, z, s * 0.7) + s * 0.05, z, qEuler(game.rng() * 3, game.rng() * 3, game.rng() * 3),
                s * (0.85 + game.rng() * 0.7), s * (0.5 + game.rng() * 0.55), s * (0.85 + game.rng() * 0.7), cols[look % cols.length]);
        }, ["x", "z", "size", "look", "seed"]);
        /** Open ground: the dense forest keeps out of a stone field, size metres around. */
        planter.teach("clearing", function ({ x, z, size }) {
            if (forestStreamer) {
                forestStreamer.exclusions.push({ x: x, z: z, r: size });
            }
        }, ["x", "z", "size"]);

        function trailDist(x, z) {
            return terrain.trailDistanceAt(x, z);
        }
        /* Distance-cull whole boulder groups (main rock, cracks, rubble);
           called with the chunk visibility update. */
        function updateBoulderVisibility(cx, cz) {
            const viewDist = game.softwareRenderer ? 300 : InselAdventure.LightEdition.amounts(false).stones;
            const view2 = viewDist * viewDist;
            for (let i = 0; i < boulders.length; i++) {
                const b = boulders[i];
                const dx = b.x - cx, dz = b.z - cz;
                const near = dx * dx + dz * dz < view2;
                if (near !== b.nearVisible) {
                    b.nearVisible = near;
                    updateBoulderVisual(b);
                }
            }
        }
        /** Large rocks get simpler far away, wrecks are too small to see from there. */
        function updateDistantDetail(cx, cz) {
            game.seaRocks.userData.look(cx, cz);
            game.vineRocks.look(cx, cz);
            game.rockArches.look(cx, cz);
            game.sights.wrecks.forEach(function (w) {
                w.group.visible = Math.hypot(w.x - cx, w.z - cz) < 700;
            });
        }
        planter.sow();

        return {
            boulders, surf, stoneCols, boulderMaterials, builtStoneMaterial, updateBoulderVisual, trailDist, updateBoulderVisibility, updateDistantDetail
        };
    }

    InselAdventure.StonePlanting = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.StonePlanting;
    }
})(typeof window !== "undefined" ? window : globalThis);
