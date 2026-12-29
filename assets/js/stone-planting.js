/**
 * Insel Adventure - large boulders and the stone fields.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(THREE, game) {
        const {
            smooth, mulberry, config, terrain, D, H, PEAKS, VOLCANO, RIVERS, SPAWN, LANDMARKS, coastRadius, vnoise, moisture, riverInfo, coastDist, inLake,
            groundH, groundSlope, groundBaseY, scene, phone, models, nature, siteTaken, qEuler, addInstance, collisionGrid, stoneTop, forestStreamer, within, countOf, ROCK_COLS,
            BASALT_COLS, WET_STONE_COLS, pick, addRock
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
                    return nature.rockMaterial(one.colour, H(118));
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
                _builtStoneMats[key] = nature.rockMaterial(color, H(118),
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
        function addBoulder(x, z, s) {
            const number = boulders.length;
            planter.plant("boulder", { x, z, size: s, look: number }, { kind: Boulder.kindOf(number) });
        }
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
        const PLANTING = InselAdventure.GameData.planting;
        /** Boulders for the hammer, by the rules. */
        function plantBoulders() {
            const rule = PLANTING.boulders, first = rule.nearStart;
            function validSpot(x, z, s) {
                const h = groundH(x, z);
                if (h < 1.2 || inLake(x, z) || groundSlope(x, z) > 1.05) {
                    return false;
                }
                if (coastDist(x, z) > 0.985) {
                    return false;
                }
                if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < D(320)) {
                    return false;
                }
                const ri = riverInfo(x, z);
                if (ri && !ri.dry && ri.dist < 10) {
                    return false;
                }
                for (let i = 0; i < boulders.length; i++) {
                    if (Math.hypot(x - boulders[i].x, z - boulders[i].z) <
              s + boulders[i].s + 7) {
                        return false;
                    }
                }
                return true;
            }
            /* A few reachable boulders inland from the starting beach. */
            let nearPlaced = 0;
            for (let t = 0; t < 400 && nearPlaced < first.number; t++) {
                const a = game.rng() * Math.PI * 2;
                const d = within(first.away);
                const x = SPAWN.x + Math.cos(a) * d, z = SPAWN.z + Math.sin(a) * d;
                const s = within(first.size);
                if (validSpot(x, z, s)) {
                    addBoulder(x, z, s); nearPlaced++;
                }
            }
            /* Island-wide, preferring rocky country: mountains, gorges, coast. */
            const target = config.areaCount(rule.number);
            for (let i = 0; i < target * 14 && boulders.length < target; i++) {
                const a2 = game.rng() * Math.PI * 2;
                const d2 = Math.sqrt(game.rng()) * 0.98;
                const x2 = Math.cos(a2) * coastRadius(a2) * d2;
                const z2 = Math.sin(a2) * coastRadius(a2) * d2;
                const h2 = groundH(x2, z2);
                const ri2 = riverInfo(x2, z2);
                const rocky = h2 > H(rule.rocky.above) || d2 > rule.rocky.coast || (ri2 && ri2.dist < D(rule.rocky.river));
                if (!rocky && game.rng() > rule.elsewhere) {
                    continue;
                }
                if (Math.hypot(x2 - SPAWN.x, z2 - SPAWN.z) < rule.start) {
                    continue;
                }
                const s2 = within(rule.size) + (h2 > H(rule.high.above) ? game.rng() * rule.high.more : 0);
                if (validSpot(x2, z2, s2)) {
                    addBoulder(x2, z2, s2);
                }
            }
        }

        /* ================= Stone fields (Steinfelder) =================
           Substantially more stone, placed geologically instead of evenly:
           whole scree fields at cliff feet, on mountain slopes, along river
           banks and gorges and on rocky coasts, each mixing small scree,
           medium rocks, hammer-smashable boulders and (added with the other
           resource nodes below) gatherable stone piles. Meadows, trails,
           the spawn beach and landmark clearings stay free, and every new
           collider keeps a clear corridor on the trails so routes through
           cliff country remain traversable.

           Everything here is appended after the original boulder/node
           generation and draws from its own seeded RNG (the main `rng` is
           swapped out and restored), so existing boulder ids and node
           indices - and therefore old save games - stay exactly valid.
           Scree and medium rocks are instanced "rock" parts in the chunk
           batcher; boulders are distance-culled as whole groups. */
        const stoneFields = [];
        const stoneRng = mulberry(20261224);
        /** Random point in a stone field, shifted downhill; r is 0 in its middle, 1 at the rim. */
        function stoneFieldPoint(field) {
            const a = stoneRng() * Math.PI * 2, r = Math.sqrt(stoneRng());
            const lx = Math.cos(a) * r * field.rx, lz = Math.sin(a) * r * field.rz;
            const cos = Math.cos(field.rot), sin = Math.sin(field.rot), apron = r * field.rx * 0.20;
            return { x: field.x + lx * cos - lz * sin + field.downX * apron, z: field.z + lx * sin + lz * cos + field.downZ * apron, r: r };
        }
        function withStoneRng(fn) {
            const mainRng = game.rng;
            game.rng = stoneRng;
            try {
                return fn();
            } finally {
                game.rng = mainRng;
            }
        }
        function trailDist(x, z) {
            return terrain.trailDistanceAt(x, z);
        }
        function landmarkDist(x, z) {
            let best = 1e9;
            for (let i = 0; i < LANDMARKS.length; i++) {
                best = Math.min(best, Math.hypot(x - LANDMARKS[i].x, z - LANDMARKS[i].z));
            }
            return best;
        }
        /* A spot for a new smashable boulder: dry, not too steep, clear of
           trails/spawn/landmarks/river channel and of other boulders. */
        function stoneBoulderSpot(x, z, s, minGap) {
            const h = groundH(x, z);
            if (h < 0.9 || inLake(x, z) || groundSlope(x, z) > 1.0) {
                return false;
            }
            if (coastDist(x, z) > 0.988) {
                return false;
            }
            if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 72) {
                return false;
            }
            if (trailDist(x, z) < s + 9) {
                return false;
            }
            if (landmarkDist(x, z) < 34 || siteTaken(x, z, s + 1)) {
                return false;
            }
            const ri = riverInfo(x, z);
            if (ri && !ri.dry && ri.dist < 11) {
                return false;
            }
            for (let i = 0; i < boulders.length; i++) {
                if (Math.hypot(x - boulders[i].x, z - boulders[i].z) <
            s + boulders[i].s + minGap) {
                    return false;
                }
            }
            return true;
        }
        /* Distance-cull whole boulder groups (main rock, cracks, rubble);
           called with the chunk visibility update. */
        function updateBoulderVisibility(cx, cz) {
            const viewDist = game.softwareRenderer ? 300 : (phone ? 420 : 560);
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
        function plantStoneFields() {
            withStoneRng(function () {
                const rand = stoneRng, rule = PLANTING.stoneFields, lone = PLANTING.loneBoulders, beach = PLANTING.startScree;
                /** Mostly small ones out of [from, to]. */
                function small(range) {
                    return range[0] + rand() * rand() * (range[1] - range[0]);
                }
                /* Geological score for a field centre; -1 rejects the spot. */
                function fieldScore(x, z, nearSpawn) {
                    const h = groundH(x, z);
                    const slope = groundSlope(x, z);
                    const d = coastDist(x, z);
                    if (h < 1.0 || d > 0.99 || slope > 0.95 || inLake(x, z, 26)) {
                        return -1;
                    }
                    if (trailDist(x, z) < rule.trail) {
                        return -1;
                    }
                    if (landmarkDist(x, z) < rule.sights) {
                        return -1;
                    }
                    if (!nearSpawn && Math.hypot(x - SPAWN.x, z - SPAWN.z) < rule.start) {
                        return -1;
                    }
                    if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < D(rule.volcano)) {
                        return -1;
                    }
                    const ri = riverInfo(x, z);
                    if (ri && !ri.dry && ri.dist < 18) {
                        return -1;
                    }
                    const moistureHere = moisture(x, z);
                    let score = smooth(0.10, 0.45, slope) * 2.1 -
            smooth(0.78, 0.98, slope) * 1.2;
                    if (h > H(40)) {
                        score += 1.1;
                    }
                    if (h > H(75)) {
                        score += 0.8;
                    }
                    if (d > 0.90 && slope > 0.16) {
                        score += 1.5;
                    }      // rocky coast
                    if (ri && ri.dist >= 18 && ri.dist < 120) {
                        score += 1.6 * (1 - ri.dist / 140) + (ri.dry ? 0.7 : 0);
                    }
                    score -= moistureHere * 0.9;                       // dry = rocky
                    if (moistureHere > 0.22 && slope < 0.16 && h < H(38)) {
                        score -= 2.4;
                    }
                    /* Patchy geology bands instead of a uniform sprinkle. */
                    score += vnoise(x * 0.0016 + 31.0, z * 0.0016 - 17.0) * 1.15;
                    return score;
                }
                function fieldKind(x, z) {
                    const ri = riverInfo(x, z);
                    if (ri && ri.dist < 120) {
                        return ri.dry ? "gorge" : "riverbank";
                    }
                    if (coastDist(x, z) > 0.90) {
                        return "coast";
                    }
                    if (groundH(x, z) > H(55)) {
                        return "mountain";
                    }
                    return "cliff-foot";
                }
                function makeField(x, z) {
                    const rx = within(rule.long), rz = within(rule.wide);
                    /* Talus aprons spread downhill from the field centre. */
                    const gx = groundH(x + 9, z) - groundH(x - 9, z);
                    const gz = groundH(x, z + 9) - groundH(x, z - 9);
                    const gl = Math.hypot(gx, gz) || 1;
                    const field = {
                        x: x, z: z, rx: rx, rz: rz, rot: rand() * Math.PI,
                        downX: -gx / gl, downZ: -gz / gl, kind: fieldKind(x, z)
                    };
                    stoneFields.push(field);
                    /* Streamed forest keeps out of the scree so the field reads
                       as open stone ground; detailed trees may still stand in it. */
                    planter.plant("clearing", { x, z, size: Math.min(rx, rz) * 0.95 });
                    return field;
                }
                /* One field inland from the starting beach (off to the side, so
                   the spawn and the trails stay clear) so stone is findable and
                   the hammer useful right away. */
                let starter = null, starterScore = -1;
                for (let t = 0; t < 900; t++) {
                    const sx = SPAWN.x + (rand() < 0.5 ? -1 : 1) * (95 + rand() * 175);
                    const sz = SPAWN.z - (140 + rand() * 170);
                    /* Rocky, but also reasonably close so it is found early. */
                    const ss = fieldScore(sx, sz, true) -
            Math.hypot(sx - SPAWN.x, sz - SPAWN.z) / 240;
                    if (ss > starterScore) {
                        starterScore = ss; starter = { x: sx, z: sz };
                    }
                }
                if (starter) {
                    makeField(starter.x, starter.z);
                }
                /* Island-wide fields from biased geological candidates. */
                const target = config.areaCount(rule.number);
                const candidates = [];
                const tries = target * 200;
                for (let i = 0; i < tries; i++) {
                    const mode = rand();
                    let x, z;
                    if (mode < rule.search.mountains) {                    // mountain slopes
                        const peak = PEAKS[Math.floor(rand() * PEAKS.length)];
                        const pa = rand() * Math.PI * 2, pd = D(110) + rand() * D(340);
                        x = peak.x + Math.cos(pa) * pd; z = peak.z + Math.sin(pa) * pd;
                    } else if (mode < rule.search.mountains + rule.search.coast) {             // rocky coast ring
                        const ca = rand() * Math.PI * 2;
                        const cd = 0.895 + rand() * 0.09;
                        x = Math.cos(ca) * coastRadius(ca) * cd;
                        z = Math.sin(ca) * coastRadius(ca) * cd;
                    } else if (mode < rule.search.mountains + rule.search.coast + rule.search.rivers) {             // river banks / gorges
                        const river = RIVERS[Math.floor(rand() * RIVERS.length)];
                        const pt = river.path[Math.floor(rand() * river.path.length)];
                        const ra = rand() * Math.PI * 2, rd = 24 + rand() * 78;
                        x = pt.x + Math.cos(ra) * rd; z = pt.z + Math.sin(ra) * rd;
                    } else {                              // anywhere (score decides)
                        const ua = rand() * Math.PI * 2;
                        const ud = Math.sqrt(rand()) * 0.985;
                        x = Math.cos(ua) * coastRadius(ua) * ud;
                        z = Math.sin(ua) * coastRadius(ua) * ud;
                    }
                    const score = fieldScore(x, z, false);
                    if (score > rule.least) {
                        candidates.push({ x: x, z: z, score: score });
                    }
                }
                candidates.sort(function (a, b) {
                    return b.score - a.score;
                });
                for (let pass = 0; pass < rule.apart.length && stoneFields.length < target; pass++) {
                    const spacing = D(rule.apart[pass]);
                    for (let c = 0; c < candidates.length && stoneFields.length < target; c++) {
                        const cand = candidates[c];
                        let clear = true;
                        for (let f = 0; f < stoneFields.length; f++) {
                            if (Math.hypot(cand.x - stoneFields[f].x,
                                cand.z - stoneFields[f].z) < spacing) {
                                clear = false; break;
                            }
                        }
                        if (clear) {
                            makeField(cand.x, cand.z);
                        }
                    }
                }
                /* Fill every field: boulders, medium rocks and small scree with
                   a density falloff towards the rim, biased downhill. */
                stoneFields.forEach(function (field) {
                    let i, p, s;
                    let boulderCount = countOf(rule.boulders.count);
                    for (i = 0; i < boulderCount * 9 && boulderCount > 0; i++) {
                        p = stoneFieldPoint(field);
                        s = within(rand() < rule.boulders.large.share ? rule.boulders.large.size : rule.boulders.size);
                        if (stoneBoulderSpot(p.x, p.z, s, 2.2)) {
                            addBoulder(p.x, p.z, s);
                            boulderCount--;
                        }
                    }
                    let mediumCount = countOf(rule.rocks.count);
                    for (i = 0; i < mediumCount * 6 && mediumCount > 0; i++) {
                        p = stoneFieldPoint(field);
                        if (rand() < p.r * 0.45) {
                            continue;
                        }
                        s = within(rule.rocks.size);
                        const mh = groundH(p.x, p.z);
                        const mri = riverInfo(p.x, p.z);
                        if (mh < 0.4 || inLake(p.x, p.z) || groundSlope(p.x, p.z) > 1.1 ||
                trailDist(p.x, p.z) < s + 6 ||
                Math.hypot(p.x - SPAWN.x, p.z - SPAWN.z) < 60 ||
                (mri && !mri.dry && mri.dist < 8)) {
                            continue;
                        }
                        addRock(p.x, p.z, s);
                        mediumCount--;
                    }
                    let screeCount = countOf(rule.scree.count);
                    for (i = 0; i < screeCount * 5 && screeCount > 0; i++) {
                        p = stoneFieldPoint(field);
                        if (rand() < p.r * 0.55) {
                            continue;
                        }
                        const sh = groundH(p.x, p.z);
                        const sri = riverInfo(p.x, p.z);
                        if (sh < 0.25 || inLake(p.x, p.z) || trailDist(p.x, p.z) < 4.5 ||
                Math.hypot(p.x - SPAWN.x, p.z - SPAWN.z) < 42 ||
                (sri && !sri.dry && sri.dist < 6.5)) {
                            continue;
                        }
                        s = small(rule.scree.size);
                        if (!siteTaken(p.x, p.z, 1)) {
                            planter.plant("scree", { x: p.x, z: p.z, size: s });
                        }
                        screeCount--;
                    }
                });
                /* Extra lone boulders in rocky country between the fields. */
                const scatterTarget = config.areaCount(lone.number);
                let placed = 0;
                for (let j = 0; j < scatterTarget * 46 && placed < scatterTarget; j++) {
                    const a2 = rand() * Math.PI * 2;
                    const d2 = Math.sqrt(rand()) * 0.985;
                    const x2 = Math.cos(a2) * coastRadius(a2) * d2;
                    const z2 = Math.sin(a2) * coastRadius(a2) * d2;
                    const h2 = groundH(x2, z2), slope2 = groundSlope(x2, z2);
                    const ri2 = riverInfo(x2, z2);
                    const accept = lone.chance.always + slope2 * lone.chance.steep + (h2 > H(45) ? lone.chance.mountain : 0) +
            (d2 > 0.92 && slope2 > 0.16 ? lone.chance.coast : 0) +
            (ri2 && ri2.dist >= 16 && ri2.dist < 110 ? lone.chance.river : 0) +
            (moisture(x2, z2) < -0.2 ? lone.chance.dry : 0);
                    if (rand() > Math.min(0.95, accept)) {
                        continue;
                    }
                    const s2 = within(lone.size) + (h2 > H(lone.high.above) ? rand() * lone.high.more : 0);
                    if (stoneBoulderSpot(x2, z2, s2, lone.apart)) {
                        addBoulder(x2, z2, s2);
                        placed++;
                    }
                }
                /* A little scree on both sides of the starting beach, keeping
                   the spawn itself and the trails completely clear. */
                for (let k = 0; k < beach.number; k++) {
                    const side = rand() < 0.5 ? -1 : 1;
                    const bx = SPAWN.x + side * within(beach.aside);
                    const bz = SPAWN.z - within(beach.inland);
                    if (groundH(bx, bz) < 0.5 || trailDist(bx, bz) < 6 ||
              Math.hypot(bx - SPAWN.x, bz - SPAWN.z) < 30) {
                        continue;
                    }
                    const bs = small(beach.size);
                    if (!siteTaken(bx, bz, 1)) {
                        planter.plant("scree", { x: bx, z: bz, size: bs });
                    }
                }
            });
        }
        if (planter.listed) {
            planter.sow();
        } else {
            plantBoulders();
            plantStoneFields();
        }

        return {
            boulders, boulderMaterials, builtStoneMaterial, updateBoulderVisual, addBoulder, stoneFields, stoneRng, stoneFieldPoint,
            withStoneRng, trailDist, landmarkDist, updateBoulderVisibility, updateDistantDetail
        };
    }

    InselAdventure.StonePlanting = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.StonePlanting;
    }
})(typeof window !== "undefined" ? window : globalThis);
