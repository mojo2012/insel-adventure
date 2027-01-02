/**
 * Insel Adventure - sea life presentation.
 *
 * Small fish schools, sideways-walking crabs, starfish and shells at
 * real-world size (see animals/ and wilds/shore.js: all clearly
 * smaller than a coconut gatherable). Fish and the static beach /
 * seabed finds are instanced; crabs are a small pooled set with
 * animated legs near the player. Animals live in habitats sampled
 * around the player (sea, lake and river for fish; beach, rocky
 * shore and shallow seabed for crabs, starfish and shells), stream
 * in and out with distance, and collected static finds respawn after
 * a few game hours, persisted through serializeCollected().
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.seaLife)) {
        require("./data/sea-life.js");
    }
    const MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp;
    const { stream: STREAM, schools: SCHOOLS, scuttles: SCUTTLES, places: PLACES, finds: FINDS, grab: GRAB } = InselAdventure.GameData.seaLife;
    const SIDES = [{ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 0, z: -1 }];
    const { steer: STEER, flee: FLEE, shallows: SHALLOWS } = SCHOOLS, WADING = Object.assign({}, STEER, SHALLOWS.steer);

    function create(THREE, opts) {
        const scene = opts.scene;
        const groundH = opts.groundH, waterLevelAt = opts.waterLevelAt;
        const waterDepthAt = opts.waterDepthAt, coastDist = opts.coastDist;
        const riverInfo = opts.riverInfo, inLake = opts.inLake, slopeAt = opts.slopeAt;
        const spawn = opts.spawn;
        let quality = opts.software ? "low" : (opts.quality || "medium");
        const rnd = InselAdventure.SeededRandom.source(987654321);
        function range(a, b) {
            return a + rnd() * (b - a);
        }

        const Animals = InselAdventure.Animals, { Grabbed, Netted, Schools, Scuttles } = InselAdventure.AnimalAbilities;
        const Wilds = InselAdventure.Wilds, { LiesAtShore, Gives, between } = InselAdventure.WildAbilities, SHORE = InselAdventure.GameData.finds.shore;
        /** A random number out of [from, to] of the data. */
        function within(pair) {
            return range(pair[0], pair[1]);
        }
        const root = new THREE.Group();
        scene.add(root);
        let nowHours = 0;
        let collected = {};        // static find id -> respawn time (abs. game hours)

        /* ----- fish: one InstancedMesh for each kind, tail bend in the vertex shader ----- */
        const MAX_FISH = SCHOOLS.most;
        const fishUniforms = { uTime: { value: 0 } };
        const fishMat = new THREE.MeshStandardMaterial({
            vertexColors: true, roughness: 0.38, metalness: 0.35, side: THREE.DoubleSide
        });
        fishMat.onBeforeCompile = function (shader) {
            shader.uniforms.uTime = fishUniforms.uTime;
            shader.vertexShader = "attribute float aPhase;\nuniform float uTime;\n" +
        shader.vertexShader.replace("#include <begin_vertex>",
            "#include <begin_vertex>\n" +
          "float tailAmt = 1.0 - smoothstep(-0.55, 0.25, position.z);\n" +
          "transformed.x += sin(uTime * 8.5 + aPhase - position.z * 4.5) * 0.085 * tailAmt;\n" +
          "transformed.x += sin(uTime * 8.5 + aPhase) * 0.012;");
        };
        /** Every kind that swims in schools: { kind, set, grab, mesh, phase, used }. */
        const shoals = Animals.able(Schools).map(function (/** @type {any} */ one) {
            const shape = opts.models.shape(Animals.get(one.kind).model), phase = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FISH), 1);
            shape.setAttribute("aPhase", phase);
            const mesh = new THREE.InstancedMesh(shape, fishMat, MAX_FISH);
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            mesh.frustumCulled = false;
            root.add(mesh);
            return { kind: one.kind, set: one.ability.settings, grab: Animals.settings(one.kind, Grabbed), net: Animals.settings(one.kind, Netted), mesh: mesh, phase: phase, used: 0 };
        });
        let schools = [];
        /** So many are around the player. @param {any} set of a kind */
        function many(set) {
            return set.around[quality] || set.around.medium;
        }
        /** Random point in a ring, evenly spread; test(x, z) returns the result or nothing. */
        function pointNear(cx, cz, minR, maxR, tries, test) {
            for (let i = 0; i < tries; i++) {
                const a = rnd() * Math.PI * 2, r = minR + Math.sqrt(rnd()) * (maxR - minR);
                const found = test(cx + Math.cos(a) * r, cz + Math.sin(a) * r);
                if (found) {
                    return found;
                }
            }
            return null;
        }
        function waterPointNear(cx, cz, minR, maxR, minDepth, maxDepth) {
            return pointNear(cx, cz, minR, maxR, 42, function (x, z) {
                const depth = waterDepthAt(x, z);
                return depth >= minDepth && depth <= maxDepth ? { x: x, z: z, depth: depth } : null;
            });
        }
        /** @param {any} shoal @param {number} cx @param {number} cz @param {boolean} single @param {boolean} [shallow] stays where one can wade */
        function makeSchool(shoal, cx, cz, single, shallow) {
            const FISH = shoal.set, away = shallow ? SHALLOWS.away : FISH.away, deep = shallow ? SHALLOWS.depth : single ? [FISH.single, FISH.depth[1]] : FISH.depth;
            /* Schools need water under the whole orbit, not just the centre:
               a centre in a lake with dry bank inside the orbit radius put
               fish over the shore. */
            let spot = pointNear(cx, cz, away[0], away[1], 42, function (x, z) {
                const depth = waterDepthAt(x, z);
                if (depth < deep[0] || depth > deep[1]) {
                    return null;
                }
                if (!single) {
                    for (let k = 0; k < 4; k++) {
                        const a = k * Math.PI / 2;
                        if (waterDepthAt(x + Math.cos(a) * SCHOOLS.start.around, z + Math.sin(a) * SCHOOLS.start.around) < SCHOOLS.start.depth) {
                            return null;
                        }
                    }
                }
                return { x: x, z: z, depth: depth };
            });
            if (!spot && shallow) {
                /* No shore here: it waits out of sight until the player comes to one, see update(). */
                spot = { x: cx + STREAM.far * 2, z: cz, depth: 0 };
            }
            if (!spot) {
                return null;
            }
            const n = single ? 1 : FISH.count[0] + Math.floor(rnd() * (FISH.count[1] - FISH.count[0] + 1));
            const fish = [];
            for (let i = 0; i < n; i++) {
                fish.push({
                    angle: rnd() * Math.PI * 2,
                    radius: single ? 0 : within(SCHOOLS.fish.radius),
                    yOff: within(SCHOOLS.fish.up),
                    length: within(FISH.size),
                    phase: rnd() * Math.PI * 2,
                    tint: FISH.colours[Math.floor(rnd() * FISH.colours.length)].colour,
                    hiddenUntil: 0, x: spot.x, y: -1, z: spot.z, heading: 0
                });
            }
            return {
                x: spot.x, z: spot.z, heading: rnd() * Math.PI * 2,
                speed: within(FISH.speed), turnSeed: rnd() * 100,
                fleeX: 0, fleeZ: 0, fleeUntil: 0, fish: fish, single: !!single, shallow: !!shallow, shoal: shoal
            };
        }
        function rebuildSchools(cx, cz) {
            schools = [];
            shoals.forEach(function (/** @type {any} */ shoal) {
                const counts = many(shoal.set);
                let i, s;
                for (i = 0; i < counts.schools; i++) {
                    s = makeSchool(shoal, cx, cz, false); if (s) {
                        schools.push(s);
                    }
                }
                for (i = 0; i < counts.shallows; i++) {
                    s = makeSchool(shoal, cx, cz, false, true); if (s) {
                        schools.push(s);
                    }
                }
                for (i = 0; i < counts.singles; i++) {
                    s = makeSchool(shoal, cx, cz, true); if (s) {
                        schools.push(s);
                    }
                }
            });
        }
        rebuildSchools(spawn.x, spawn.z);

        /* ----- crabs: pooled groups with animated legs and claws ----- */
        let crabs = [];
        /** @param {any} CRABS numbers of its kind */
        function shorePointNear(CRABS, cx, cz, minR, maxR) {
            return pointNear(cx, cz, minR, maxR, 46, function (x, z) {
                const h = groundH(x, z), coast = coastDist(x, z);
                if (!(coast > CRABS.coast[0] && coast < CRABS.coast[1]) && !inLake(x, z, CRABS.lake)) {
                    return null;
                }
                return h > CRABS.height[0] && h < CRABS.height[1] && waterDepthAt(x, z) < CRABS.depth && slopeAt(x, z) < CRABS.slope ? { x: x, z: z } : null;
            });
        }
        /** @param {string} kind @param {any} CRABS its numbers */
        function makeCrab(kind, CRABS, cx, cz) {
            const spot = shorePointNear(CRABS, cx, cz, CRABS.away[0], CRABS.away[1]);
            const group = opts.models.file(Animals.get(kind).model).clone(true), clawL = group.getObjectByName("claw-left"), clawR = group.getObjectByName("claw-right");
            group.getObjectByName("body").castShadow = true;
            const legs = [];
            [-1, 1].forEach(function (side) {
                for (let i = 0; i < 4; i++) {
                    const leg = group.getObjectByName("leg-" + (side < 0 ? "left-" : "right-") + (i + 1));
                    legs.push({ mesh: leg, side: side, index: i, baseYaw: leg.rotation.y });
                }
            });
            const width = within(CRABS.size);
            group.scale.setScalar(width);
            root.add(group);
            return {
                set: CRABS, grab: Animals.settings(kind, Grabbed), group: group, clawL: clawL, clawR: clawR, legs: legs,
                x: spot ? spot.x : cx, z: spot ? spot.z : cz,
                active: !!spot, heading: rnd() * Math.PI * 2,
                state: "pause", stateUntil: within(SCUTTLES.first), phase: rnd() * 10,
                width: width, respawnAt: 0, speedNow: 0
            };
        }
        function rebuildCrabs(cx, cz) {
            crabs.forEach(function (c) {
                root.remove(c.group);
            });
            crabs = [];
            Animals.able(Scuttles).forEach(function (/** @type {any} */ one) {
                const set = one.ability.settings, n = many(set);
                for (let i = 0; i < n; i++) {
                    crabs.push(makeCrab(one.kind, set, cx, cz));
                }
            });
        }
        rebuildCrabs(spawn.x, spawn.z);

        /* ----- static finds: starfish and shells, instanced ----- */
        const MOST = FINDS.most;           // of one model around the player
        const ashore = Wilds.able(LiesAtShore), backwards = ashore.slice().reverse();
        const /** @type {Record<string, any>} */ findMeshes = {};
        ashore.forEach(function (/** @type {any} */ one) {
            const set = one.ability.settings, material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: set.rough, metalness: set.metal });
            Wilds.get(one.kind).models.forEach(function (/** @type {string} */ model) {
                const mesh = findMeshes[model] = new THREE.InstancedMesh(opts.models.shape(model), material, MOST);
                mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
                mesh.count = 0;
                root.add(mesh);
            });
        });
        const CELL = SHORE.square;
        const cellCache = {};
        let activeFinds = [];
        let findsDirty = true;
        let lastCellKey = "";

        function classifyFind(x, z) {
            const h = groundH(x, z);
            const depth = waterDepthAt(x, z);
            const cd = coastDist(x, z);
            const lake = inLake(x, z, PLACES.lake);
            const slope = slopeAt(x, z), { steep, water, beach, rocky } = PLACES;
            if (depth > water.depth[0] && depth < water.depth[1] && (cd > water.coast || lake)) {
                return slope > water.rocky ? "rocky" : "shallow";
            }
            if (h >= beach.height[0] && h < beach.height[1] && slope < steep && (cd > beach.coast[0] && cd < beach.coast[1] || lake)) {
                return "beach";
            }
            if (h >= rocky.height[0] && h < rocky.height[1] && slope >= steep && slope < rocky.slope && cd > rocky.coast) {
                return "rocky";
            }
            return null;
        }
        /** @param {string} habitat @returns {(one: any) => number} */
        function shareIn(habitat) {
            return function (one) {
                return one.ability.settings.share[habitat];
            };
        }
        /** @param {number} cx @param {number} cz @returns {any[]} */
        function generateCell(cx, cz) {
            const key = cx + "," + cz;
            if (cellCache[key]) {
                return cellCache[key];
            }
            const items = [];
            const centreX = (cx + 0.5) * CELL, centreZ = (cz + 0.5) * CELL;
            const cd = coastDist(centreX, centreZ);
            let nearWater = (cd > SHORE.coast[0] && cd < SHORE.coast[1]) || inLake(centreX, centreZ, SHORE.lake);
            if (!nearWater) {
                const ri = riverInfo(centreX, centreZ);
                nearWater = !!(ri && !ri.dry && ri.dist < SHORE.river);
            }
            if (nearWater) {
                const seed = (cx * 73856093) ^ (cz * 19349663) ^ 0x51ab;
                const lrnd = InselAdventure.SeededRandom.source(seed);
                for (let i = 0; i < FINDS.tries && items.length < SHORE.most; i++) {
                    const x = cx * CELL + lrnd() * CELL;
                    const z = cz * CELL + lrnd() * CELL;
                    const habitat = classifyFind(x, z);
                    if (!habitat) {
                        continue;
                    }
                    if (lrnd() > SHORE.chance[habitat]) {
                        continue;
                    }
                    /* On the beach the low numbers are the last kinds. */
                    const one = Wilds.pick(habitat === "beach" ? backwards : ashore, shareIn(habitat), lrnd());
                    const set = one.ability.settings, looks = Wilds.get(one.kind).models;
                    items.push({
                        id: "c" + cx + "," + cz + "," + i, kind: one.kind,
                        model: looks[Math.floor(lrnd() * looks.length)],
                        x: x, z: z, y: groundH(x, z),
                        rot: lrnd() * Math.PI * 2,
                        size: between(set.size, lrnd()),
                        tint: set.colours[Math.floor(lrnd() * set.colours.length)].colour
                    });
                }
            }
            cellCache[key] = items;
            return items;
        }
        /* Guaranteed finds on the starting beach so the first shore walk
           already shows shells, a starfish and shallow-water life. */
        const spawnFinds = [];
        (function seedSpawnFinds() {
            const wanted = SHORE.start.map(function (o) {
                return { kind: o[0], habitat: o[1] };
            });
            const placed = [];
            wanted.forEach(function (want, idx) {
                for (let i = 0; i < 260; i++) {
                    const a = range(-0.9, 0.9) + Math.PI / 2;      // toward the sea (+Z)
                    const r = within(want.habitat === "beach" ? FINDS.start.beach : FINDS.start.water);
                    const x = spawn.x + Math.cos(a) * r + range(-FINDS.start.aside, FINDS.start.aside);
                    const z = spawn.z + Math.sin(a) * r;
                    if (classifyFind(x, z) !== want.habitat) {
                        continue;
                    }
                    const tooClose = placed.some(function (p) {
                        return Math.hypot(p.x - x, p.z - z) < FINDS.start.apart;
                    });
                    if (tooClose) {
                        continue;
                    }
                    const set = Wilds.settings(want.kind, LiesAtShore), looks = Wilds.get(want.kind).models;
                    const item = {
                        id: "spawn" + idx, kind: want.kind, model: looks[idx % looks.length],
                        x: x, z: z, y: groundH(x, z), rot: rnd() * Math.PI * 2,
                        size: within(set.first), tint: set.colours[idx % set.colours.length].colour
                    };
                    placed.push(item);
                    spawnFinds.push(item);
                    break;
                }
            });
        })();

        const _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
        const _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
        const _col = new THREE.Color();
        function refreshFinds(px, pz) {
            const cellX = Math.floor(px / CELL), cellZ = Math.floor(pz / CELL);
            const key = cellX + "," + cellZ;
            if (!findsDirty && key === lastCellKey) {
                return;
            }
            lastCellKey = key;
            findsDirty = false;
            activeFinds = [];
            for (let gx = cellX - 2; gx <= cellX + 2; gx++) {
                for (let gz = cellZ - 2; gz <= cellZ + 2; gz++) {
                    generateCell(gx, gz).forEach(function (item) {
                        activeFinds.push(item);
                    });
                }
            }
            spawnFinds.forEach(function (item) {
                if (Math.hypot(item.x - px, item.z - pz) < FINDS.start.seen) {
                    activeFinds.push(item);
                }
            });
            Object.values(findMeshes).forEach(function (mesh) {
                mesh.count = 0;
            });
            activeFinds.forEach(function (item) {
                item.available = !(collected[item.id] > nowHours);
                if (!item.available) {
                    return;
                }
                const mesh = findMeshes[item.model], slot = mesh.count;
                if (slot >= MOST) {
                    return;
                }
                mesh.count++;
                _e.set(0, item.rot, 0);
                _q.setFromEuler(_e);
                _v.set(item.x, item.y + 0.008, item.z);
                _s.setScalar(item.size);
                _m.compose(_v, _q, _s);
                mesh.setMatrixAt(slot, _m);
                mesh.setColorAt(slot, _col.setHex(item.tint));
            });
            Object.values(findMeshes).forEach(function (m) {
                m.instanceMatrix.needsUpdate = true;
                if (m.instanceColor) {
                    m.instanceColor.needsUpdate = true;
                }
                m.computeBoundingSphere();
            });
        }

        /* ----- bubbles and light rays while diving ----- */
        const BUBBLES = 90;
        const bubblePos = new Float32Array(BUBBLES * 3);
        const bubbleVel = new Float32Array(BUBBLES);
        for (let bi = 0; bi < BUBBLES; bi++) {
            bubblePos[bi * 3 + 1] = -50;
            bubbleVel[bi] = range(0.5, 1.1);
        }
        const bubbleGeo = new THREE.BufferGeometry();
        bubbleGeo.setAttribute("position", new THREE.BufferAttribute(bubblePos, 3));
        const bubbles = new THREE.Points(bubbleGeo, new THREE.PointsMaterial({
            color: 0xdff4ff, size: 0.055, transparent: true, opacity: 0.75,
            depthWrite: false
        }));
        bubbles.frustumCulled = false;
        bubbles.visible = false;
        root.add(bubbles);
        const rays = new THREE.Group();
        const rayMat = new THREE.MeshBasicMaterial({
            color: 0xbfe8d8, transparent: true, opacity: 0.10,
            blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
        });
        for (let ri2 = 0; ri2 < 6; ri2++) {
            const ray = new THREE.Mesh(new THREE.PlaneGeometry(range(0.8, 1.8), 14), rayMat);
            ray.position.set(range(-9, 9), 3, range(-9, 9));
            ray.rotation.set(0.32, rnd() * Math.PI, 0.18);
            rays.add(ray);
        }
        rays.visible = false;
        root.add(rays);

        /* ---------- behaviour ---------- */
        let streamTimer = 0;
        let lastPlayer = { x: spawn.x, z: spawn.z }, now = 0;   // now: seconds, of the last picture

        function steerSchool(school, dt, t, player) {
            const WAY = school.shallow ? WADING : STEER;
            let fleeing = t < school.fleeUntil;
            let dx = school.x - school.fleeX, dz = school.z - school.fleeZ;
            const playerDist = Math.hypot(school.x - player.x, school.z - player.z);
            if (!fleeing && player.swimming && playerDist < school.shoal.set.shy) {
                school.fleeX = player.x; school.fleeZ = player.z;
                school.fleeUntil = t + FLEE.swimmer;
                fleeing = true;
                dx = school.x - player.x; dz = school.z - player.z;
            }
            let desired = school.heading + Math.sin(t * 0.35 + school.turnSeed) * 0.35 * dt * 3;
            if (fleeing) {
                desired = Math.atan2(dx, dz);
            }
            /* Stay in swimmable water: probe ahead, steer to the deepest
               of the sampled headings when it gets too shallow, and back
               toward the shallows when it gets very deep. The centre depth
               counts too - a school that drifted onto a dry bank inside a
               lake disc turns straight back to deep water, and a step that
               would beach the centre is never taken, fleeing or not. */
            school.depth = waterDepthAt(school.x, school.z);
            const aheadX = school.x + Math.sin(desired) * WAY.ahead;
            const aheadZ = school.z + Math.cos(desired) * WAY.ahead;
            const aheadDepth = waterDepthAt(aheadX, aheadZ);
            const beached = school.depth < WAY.beached;
            if (beached || aheadDepth < WAY.depth[0] || aheadDepth > WAY.depth[1]) {
                const look = beached ? WAY.out : WAY.look;
                let best = null, bestScore = -Infinity;
                for (let k = 0; k < WAY.headings; k++) {
                    const h = k / WAY.headings * Math.PI * 2;
                    const px = school.x + Math.sin(h) * look;
                    const pz = school.z + Math.cos(h) * look;
                    const d = waterDepthAt(px, pz);
                    const score = beached ? d : -Math.abs(d - WAY.best) -
            Math.abs(((h - desired + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * 0.4;
                    if (d > WAY.way && score > bestScore) {
                        bestScore = score; best = h;
                    }
                }
                if (best != null) {
                    desired = best;
                }
            }
            const diff = ((desired - school.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
            const turnRate = beached ? SCHOOLS.turn.beached : SCHOOLS.turn.calm;
            school.heading += clamp(diff, -turnRate * dt, turnRate * dt);
            school.turnRate = diff;
            let speed = fleeing ? school.shoal.set.fast : school.speed;
            const nx = school.x + Math.sin(school.heading) * speed * dt;
            const nz = school.z + Math.cos(school.heading) * speed * dt;
            if (school.depth >= SCHOOLS.wet && waterDepthAt(nx, nz) < SCHOOLS.wet) {
                /* The shore is right here: hold position and turn away. */
                speed = 0;
            } else {
                school.x = nx; school.z = nz;
            }
            school.speedNow = speed;
        }

        /** The lowest water around a school; none at all where a river falls, so no fish hangs in the air before the drop. @param {any} school */
        function lowestAround(school) {
            const here = waterLevelAt(school.x, school.z);
            let low = here, high = here;
            SIDES.forEach(function (side) {
                const x = school.x + side.x * SCHOOLS.start.around, z = school.z + side.z * SCHOOLS.start.around, level = waterLevelAt(x, z);
                if (level > groundH(x, z)) {
                    low = Math.min(low, level); high = Math.max(high, level);
                }
            });
            return high - low > SCHOOLS.falls ? -Infinity : low;
        }
        function updateFish(dt, t, player) {
            fishUniforms.uTime.value = t;
            shoals.forEach(function (/** @type {any} */ shoal) {
                shoal.used = 0;
            });
            schools.forEach(function (school) {
                const distToPlayer = Math.hypot(school.x - player.x, school.z - player.z);
                if (distToPlayer > STREAM.far) {
                    return;
                }
                steerSchool(school, dt, t, player);
                const shoal = school.shoal, fishMesh = shoal.mesh, lowest = lowestAround(school);
                school.fish.forEach(function (fish) {
                    const slot = shoal.used;
                    if (slot >= MAX_FISH) {
                        return;
                    }
                    fish.angle += dt * SCHOOLS.fish.turns;
                    /* The orbit tightens in shallow water so the school stays
                       over the wet part of the shore. */
                    const orbit = fish.radius * clamp((school.depth || 1) / SCHOOLS.tight.depth, SCHOOLS.tight.least, 1);
                    const ox = Math.cos(fish.angle) * orbit;
                    const oz = Math.sin(fish.angle) * orbit;
                    const fx = school.x + ox, fz = school.z + oz;
                    const ground = groundH(fx, fz);
                    const surface = Math.min(waterLevelAt(fx, fz), lowest);
                    const depth = surface - ground;
                    /* A fish is only drawn where real water covers it: fully
                       below the surface and above the bed. Over dry bank it
                       stays hidden instead of floating in the air (the old
                       clamp inverted its bounds there). */
                    const wet = depth >= SCHOOLS.wet;
                    let fy = surface - SCHOOLS.under + fish.yOff +
            Math.sin(t * 1.7 + fish.phase) * 0.08;
                    if (wet) {
                        fy = clamp(fy, ground + SCHOOLS.bed, surface - SCHOOLS.top);
                    }
                    fish.x = fx; fish.y = fy; fish.z = fz;
                    fish.heading = school.heading +
            Math.atan2(Math.cos(fish.angle), -Math.sin(fish.angle)) * 0.18;
                    const hidden = t < fish.hiddenUntil || !wet;
                    _e.set(clamp((school.speedNow - 0.5) * 0.05, -0.1, 0.22),
                        fish.heading, clamp(-(school.turnRate || 0) * 0.35, -0.5, 0.5), "YXZ");
                    _q.setFromEuler(_e);
                    _v.set(fx, fy, fz);
                    _s.setScalar(hidden ? 0.0001 : fish.length);
                    _m.compose(_v, _q, _s);
                    fishMesh.setMatrixAt(slot, _m);
                    fishMesh.setColorAt(slot, _col.setHex(fish.tint));
                    shoal.phase.setX(slot, fish.phase);
                    fish.slot = slot;
                    shoal.used++;
                });
            });
            shoals.forEach(function (/** @type {any} */ shoal) {
                shoal.mesh.count = shoal.used;
                shoal.mesh.instanceMatrix.needsUpdate = true;
                if (shoal.mesh.instanceColor) {
                    shoal.mesh.instanceColor.needsUpdate = true;
                }
                shoal.phase.needsUpdate = true;
            });
        }

        function updateCrabs(dt, t, player) {
            crabs.forEach(function (crab) {
                if (!crab.active) {
                    crab.group.visible = false;
                    if (t > crab.respawnAt) {
                        const spot = shorePointNear(crab.set, player.x, player.z, SCUTTLES.back.away[0], SCUTTLES.back.away[1]);
                        if (spot) {
                            crab.x = spot.x; crab.z = spot.z; crab.active = true;
                            crab.state = "pause"; crab.stateUntil = t + within(SCUTTLES.arrives);
                        } else {
                            crab.respawnAt = t + SCUTTLES.back.again;
                        }
                    }
                    return;
                }
                let dist = Math.hypot(crab.x - player.x, crab.z - player.z);
                if (dist > SCUTTLES.left.far) {
                    const near = shorePointNear(crab.set, player.x, player.z, SCUTTLES.left.away[0], SCUTTLES.left.away[1]);
                    if (near) {
                        crab.x = near.x; crab.z = near.z;
                    } else {
                        crab.active = false; crab.respawnAt = t + SCUTTLES.left.again; crab.group.visible = false; return;
                    }
                    dist = Math.hypot(crab.x - player.x, crab.z - player.z);
                }
                const fleeing = dist < crab.set.shy;
                if (fleeing) {
                    crab.state = "flee";
                    crab.stateUntil = t + SCUTTLES.flees;
                } else if (t > crab.stateUntil) {
                    crab.state = crab.state === "walk" ? "pause" : "walk";
                    crab.stateUntil = t + within(crab.state === "walk" ? SCUTTLES.walks : SCUTTLES.rests);
                    if (crab.state === "walk") {
                        crab.heading += range(-SCUTTLES.turns, SCUTTLES.turns);
                    }
                }
                const speed = crab.state === "flee" ? crab.set.run : crab.state === "walk" ? crab.set.walk : 0;
                crab.speedNow = speed;
                if (speed > 0) {
                    /* Crabs scuttle sideways: movement is perpendicular to the
                       way the carapace and claws face. */
                    let moveHeading = crab.heading + Math.PI / 2;
                    if (fleeing) {
                        const away = Math.atan2(crab.x - player.x, crab.z - player.z);
                        const sideA = crab.heading + Math.PI / 2;
                        const sideB = crab.heading - Math.PI / 2;
                        const diffA = Math.abs(((sideA - away + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
                        const diffB = Math.abs(((sideB - away + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
                        moveHeading = diffA < diffB ? sideA : sideB;
                        crab.heading += clamp(((away - crab.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI,
                            -SCUTTLES.away * dt, SCUTTLES.away * dt) * 0.6;
                    }
                    const nx = crab.x + Math.sin(moveHeading) * speed * dt;
                    const nz = crab.z + Math.cos(moveHeading) * speed * dt;
                    const nh = groundH(nx, nz), nd = waterDepthAt(nx, nz);
                    if (nh < SCUTTLES.ground.height && nd < SCUTTLES.ground.depth && slopeAt(nx, nz) < SCUTTLES.ground.slope) {
                        crab.x = nx; crab.z = nz;
                    } else {
                        crab.heading += Math.PI * 0.7;
                        crab.state = "pause"; crab.stateUntil = t + within(SCUTTLES.stuck);
                    }
                }
                const ground = groundH(crab.x, crab.z);
                const bob = speed > 0 ? Math.abs(Math.sin(t * 13 + crab.phase)) * 0.012 : 0;
                crab.group.position.set(crab.x, ground + 0.012 + bob, crab.z);
                crab.group.rotation.set(0, crab.heading,
                    speed > 0 ? Math.sin(t * 13 + crab.phase) * 0.05 : 0);
                crab.group.visible = true;
                /* Legs step in alternating tetrapods; claws rise when fleeing. */
                const legAmp = clamp(speed * 2.4, 0, 1);
                const detailed = dist < SCUTTLES.legs;
                crab.legs.forEach(function (leg) {
                    leg.mesh.visible = detailed;
                    if (!detailed) {
                        return;
                    }
                    const phase = t * (6 + speed * 16) + crab.phase +
            (leg.index % 2 ? Math.PI : 0) + (leg.side > 0 ? Math.PI * 0.5 : 0);
                    leg.mesh.rotation.y = leg.baseYaw + Math.sin(phase) * 0.34 * legAmp;
                    leg.mesh.rotation.z = Math.max(0, Math.cos(phase)) * 0.20 * legAmp * leg.side;
                });
                const clawRaise = fleeing ? -0.85 : Math.sin(t * 1.4 + crab.phase) * 0.08;
                crab.clawL.rotation.x += (clawRaise - crab.clawL.rotation.x) * Math.min(1, dt * 8);
                crab.clawR.rotation.x = crab.clawL.rotation.x;
            });
        }

        function updateBubbles(dt, t, player) {
            const diving = !!player.diving;
            bubbles.visible = diving;
            rays.visible = diving;
            if (!diving) {
                return;
            }
            rays.position.set(player.x, waterLevelAt(player.x, player.z) - 5, player.z);
            rayMat.opacity = 0.07 + 0.04 * Math.sin(t * 0.8);
            for (let i = 0; i < BUBBLES; i++) {
                const y = bubblePos[i * 3 + 1];
                if (y < -40 || y > waterLevelAt(player.x, player.z) - 0.1) {
                    bubblePos[i * 3] = player.x + range(-0.35, 0.35);
                    bubblePos[i * 3 + 1] = player.y + range(0.9, 1.5);
                    bubblePos[i * 3 + 2] = player.z + range(-0.35, 0.35);
                } else {
                    bubblePos[i * 3 + 1] = y + bubbleVel[i] * dt;
                    bubblePos[i * 3] += Math.sin(t * 6 + i) * dt * 0.12;
                }
            }
            bubbleGeo.attributes.position.needsUpdate = true;
        }

        function update(dt, t, player) {
            lastPlayer = player; now = t;
            /* Respawned static finds reappear without a cell change. */
            let anyExpired = false;
            Object.keys(collected).forEach(function (id) {
                if (collected[id] <= nowHours) {
                    delete collected[id]; anyExpired = true;
                }
            });
            if (anyExpired) {
                findsDirty = true;
            }
            refreshFinds(player.x, player.z);
            streamTimer -= dt;
            if (streamTimer <= 0) {
                streamTimer = STREAM.every;
                /* Keep life around the player: relocate far schools to water
                   near the player when there is any, drop them otherwise. */
                schools.forEach(function (school) {
                    if (Math.hypot(school.x - player.x, school.z - player.z) > (school.shallow ? SHALLOWS : STREAM).far) {
                        const { away, depth } = school.shallow ? SHALLOWS : STREAM, spot = waterPointNear(player.x, player.z, away[0], away[1], depth[0], depth[1]);
                        if (spot) {
                            school.x = spot.x; school.z = spot.z;
                        }
                    }
                });
                if (!schools.length) {
                    rebuildSchools(player.x, player.z);
                }
            }
            updateFish(dt, t, player);
            updateCrabs(dt, t, player);
            updateBubbles(dt, t, player);
        }

        /* ---------- interaction API used by game-app.js ---------- */
        /** kind: of the nearest one, or null. */
        function visibleFishNear(x, z, radius) {
            let count = 0, score = 0, nearest = Infinity, /** @type {string | null} */ kind = null;
            schools.forEach(function (school) {
                school.fish.forEach(function (fish) {
                    if (fish.y == null || fish.y < -20) {
                        return;
                    }
                    const d = Math.hypot(fish.x - x, fish.z - z);
                    if (d > radius) {
                        return;
                    }
                    const surface = waterLevelAt(fish.x, fish.z);
                    if (surface - fish.y > SCHOOLS.seen.depth) {
                        return;
                    }   // too deep to see
                    count++;
                    score += SCHOOLS.seen.score[1] * (1 - d / radius) + SCHOOLS.seen.score[0];
                    if (d < nearest) {
                        nearest = d; kind = school.shoal.kind;
                    }
                });
            });
            return { count: count, score: score, nearest: nearest, kind: kind };
        }
        /** What bites there: an item, that of the nearest fish one sees or else of the first kind. @param {number} x @param {number} z @param {number} radius @returns {string} */
        function onHook(x, z, radius) {
            const kind = visibleFishNear(x, z, radius).kind, shoal = shoals.find(function (/** @type {any} */ one) {
                return one.kind === kind;
            }) || shoals[0];
            return shoal.grab.item;
        }
        function scatterFish(x, z, radius, deplete, t) {
            let affected = 0;
            schools.forEach(function (school) {
                if (Math.hypot(school.x - x, school.z - z) < radius + SCHOOLS.scared) {
                    school.fleeX = x; school.fleeZ = z;
                    school.fleeUntil = (t || 0) + FLEE.splash;
                    affected++;
                    if (deplete) {
                        let hidden = 0;
                        school.fish.forEach(function (fish) {
                            if (hidden < SCHOOLS.hides.fish && Math.hypot(fish.x - x, fish.z - z) < radius) {
                                fish.hiddenUntil = (t || 0) + SCHOOLS.hides.seconds;
                                hidden++;
                            }
                        });
                    }
                }
            });
            return affected;
        }
        /**
         * Nearest collectible sea animal/find for the pickup action.
         * Static finds and crabs on the beach or seabed, plus a fish the
         * diver can grab. Range is horizontal metres from the player;
         * underwater finds also need the diver near their depth.
         */
        function nearestPickup(px, py, pz, rangeM, diving) {
            let best = null, bestD = rangeM;
            activeFinds.forEach(function (item) {
                if (!item.available) {
                    return;
                }
                const d = Math.hypot(item.x - px, item.z - pz);
                if (d >= bestD) {
                    return;
                }
                const depth = waterDepthAt(item.x, item.z);
                if (depth > GRAB.wade && !diving) {
                    return;
                }      // must dive for it
                if (diving && Math.abs((py + 0.8) - item.y) > GRAB.find) {
                    return;
                }
                const gives = Wilds.settings(item.kind, Gives);
                if (!gives) {
                    return;
                }
                bestD = d;
                best = { type: gives.item, item: item, x: item.x, y: item.y, z: item.z, dist: d };
            });
            crabs.forEach(function (crab) {
                if (!crab.active || !crab.grab) {
                    return;
                }
                const d = Math.hypot(crab.x - px, crab.z - pz);
                if (d >= Math.min(bestD, crab.grab.reach)) {
                    return;
                }
                const depth = waterDepthAt(crab.x, crab.z);
                if (!(depth <= crab.grab.depth) && !diving) {
                    return;
                }
                bestD = d;
                best = { type: crab.grab.item, crab: crab, x: crab.x, y: groundH(crab.x, crab.z), z: crab.z, dist: d };
            });
            if (diving) {
                schools.forEach(function (school) {
                    const grab = school.shoal.grab;
                    if (!grab) {
                        return;
                    }
                    school.fish.forEach(function (fish) {
                        const d = Math.hypot(fish.x - px, fish.z - pz);
                        if (d >= Math.min(bestD, grab.reach)) {
                            return;
                        }
                        if (Math.abs(fish.y - (py + 0.9)) > GRAB.fish) {
                            return;
                        }
                        bestD = d;
                        best = { type: grab.item, fish: fish, school: school, x: fish.x, y: fish.y, z: fish.z, dist: d };
                    });
                });
            }
            return best;
        }
        function collect(pickup, absHours, t) {
            if (!pickup) {
                return null;
            }
            if (pickup.item) {
                collected[pickup.item.id] = absHours + Wilds.settings(pickup.item.kind, Gives).backHours;
                pickup.item.available = false;
                findsDirty = true;
                refreshFinds(lastPlayer.x, lastPlayer.z);
            } else if (pickup.crab) {
                pickup.crab.active = false;
                pickup.crab.group.visible = false;
                pickup.crab.respawnAt = (t || 0) + pickup.crab.grab.back;
            } else if (pickup.fish) {
                pickup.fish.hiddenUntil = (t || 0) + pickup.school.shoal.grab.back;
                if (pickup.school) {
                    pickup.school.fleeX = pickup.x; pickup.school.fleeZ = pickup.z;
                    pickup.school.fleeUntil = (t || 0) + FLEE.caught;
                }
            }
            return pickup.type;
        }
        /* ---------- Catching with the landing net (gathering.js) ---------- */
        /** Closest fish the net could reach, by the numbers of its kind; accept(x, z) may refuse a direction. @param {number} x @param {number} z @param {any} accept @param {"reach" | "hoop"} way */
        function underNet(x, z, accept, way) {
            let /** @type {any} */ best = null, least = Infinity;
            schools.forEach(function (school) {
                const net = school.shoal.net;
                if (!net) {
                    return;
                }
                school.fish.forEach(function (fish) {
                    const d = Math.hypot(fish.x - x, fish.z - z);
                    if (d >= Math.min(least, net[way]) || now < fish.hiddenUntil || waterDepthAt(fish.x, fish.z) < SCHOOLS.wet ||
                        waterLevelAt(fish.x, fish.z) - fish.y > GRAB.net || accept && !accept(fish.x, fish.z)) {
                        return;
                    }
                    least = d;
                    best = { kind: school.shoal.kind, fish: fish, school: school, x: fish.x, y: fish.y, z: fish.z };
                });
            });
            return best;
        }
        const swarm = {
            /** @param {number} x @param {number} z @param {any} accept */
            nearest: (x, z, accept) => underNet(x, z, accept, "reach"),
            /** The net comes down at a place: the fish under it, or null. @param {number} x @param {number} z */
            net(x, z) {
                const got = underNet(x, z, null, "hoop");
                if (got) {
                    collect(got, nowHours, now);
                }
                return got;
            },
            /** @param {number} x @param {number} z @param {number} reach */
            startle(x, z, reach) {
                scatterFish(x, z, reach, false, now);
            }
        };
        /** Hidden seabed find type for a successful blind search. */
        function hiddenFindType(x, z) {
            const where = classifyFind(x, z) === "rocky" ? "rocky" : "elsewhere";
            const one = Wilds.pick(ashore, function (/** @type {any} */ o) {
                return o.ability.settings.hidden[where];
            }, rnd());
            return Wilds.settings(one.kind, Gives).item;
        }
        function serializeCollected() {
            return Object.keys(collected)
                .filter(function (id) {
                    return collected[id] > nowHours;
                })
                .slice(0, 500)
                .map(function (id) {
                    return [id, Math.round(collected[id] * 10) / 10];
                });
        }
        function restoreCollected(list, absHours) {
            collected = {};
            nowHours = absHours || 0;
            if (Array.isArray(list)) {
                list.slice(0, 500).forEach(function (entry) {
                    if (Array.isArray(entry) && typeof entry[0] === "string" &&
              isFinite(entry[1]) && entry[1] > nowHours) {
                        collected[entry[0]] = Math.min(entry[1], nowHours + 48);
                    }
                });
            }
            findsDirty = true;
        }
        function reset() {
            collected = {};
            findsDirty = true;
            rebuildSchools(spawn.x, spawn.z);
            rebuildCrabs(spawn.x, spawn.z);
        }
        function setQuality(next) {
            const q = opts.software ? "low" : next;
            if (q === quality) {
                return;
            }
            quality = q;
            rebuildSchools(lastPlayer.x, lastPlayer.z);
            rebuildCrabs(lastPlayer.x, lastPlayer.z);
        }
        function counts() {
            let fish = 0;
            schools.forEach(function (s) {
                fish += s.fish.length;
            });
            return {
                fish: fish,
                schools: schools.length,
                crabs: crabs.filter(function (c) {
                    return c.active;
                }).length,
                finds: activeFinds.filter(function (i) {
                    return i.available;
                }).length,
                collected: Object.keys(collected).length
            };
        }

        return {
            update: update,
            setNowHours: function (h) {
                nowHours = h;
            },
            visibleFishNear: visibleFishNear,
            onHook: onHook,
            scatterFish: scatterFish,
            nearestPickup: nearestPickup,
            collect: collect,
            swarm: swarm,
            hiddenFindType: hiddenFindType,
            serializeCollected: serializeCollected,
            restoreCollected: restoreCollected,
            reset: reset,
            setQuality: setQuality,
            counts: counts,
            /* Exposed for automated checks / screenshots. */
            schools: function () {
                return schools;
            },
            crabs: function () {
                return crabs;
            },
            finds: function () {
                return activeFinds;
            }
        };
    }

    InselAdventure.SeaLife = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
