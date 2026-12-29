/**
 * Insel Adventure - water lilies and frogs on calm fresh water.
 *
 * - PondLife.lilySite / colony / frogHomes: where they live. Water lilies need
 *   still, not too deep water near a bank: slow lowland reaches and lakes,
 *   never rapids, fords or salt water. Places depend on the position only.
 * - PondLife.Frog: sits, looks around, hops, swims, and dives away from
 *   whoever comes too near or too loudly.
 * - PondLife.Pond: all frogs around the player, catching and coming back.
 * - PondLife.create: the picture (Three.js). Everything above is free of it.
 *
 * world: levelAt(x, z) height of fresh water or 0, depthAt(x, z), groundAt(x, z),
 * flowAt(x, z) slope of the river bed (0 in a lake), blocked(x, z) optional.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.SeededRandom) {
        require("./core.js");
    }
    const MathUtils = InselAdventure.MathUtils, mix = MathUtils.lerp, smooth = MathUtils.smooth;

    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.animals)) {
        require("./data/animals.js");
    }
    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.smallAnimals)) {
        require("./data/small-animals.js");
    }
    const RULE = InselAdventure.GameData.animals.ponds, FROG = InselAdventure.GameData.smallAnimals.frogs;
    if (typeof require === "function" && !(InselAdventure.AnimalAbilities && InselAdventure.AnimalAbilities.Hops)) {
        require("./catalogs.js");
    }
    const Animals = InselAdventure.Animals, { Hops, Netted, between } = InselAdventure.AnimalAbilities;
    /** 0 at the first end of a pair in the data, 1 at the second. */
    function full(pair, value) {
        return pair[0] < pair[1] ? smooth(pair[0], pair[1], value) : 1 - smooth(pair[1], pair[0], value);
    }
    function countOf(range, roll) {
        return range[0] + Math.floor(roll * (range[1] - range[0] + 1));
    }

    const CELL = RULE.square;            // metres; at most one colony of lilies per cell
    const FRESH = RULE.fresh;         // below this height river water is brackish

    /* ---------- Where they live ---------- */
    /** How much a spot suits water lilies, 0..1. */
    function lilySite(site) {
        if (!(site.level > FRESH) || site.blocked) {
            return 0;
        }
        return full(RULE.shallow, site.depth) * full(RULE.deep, site.depth) * full(RULE.flow, site.flow) * full(RULE.bank, site.shore);
    }
    /** Distance to the nearest bank, up to 9 m. */
    function shoreAt(world, x, z) {
        for (let d = 1; d < 9; d += 1.6) {
            for (let k = 0; k < 8; k++) {
                const a = k / 8 * Math.PI * 2;
                if (world.depthAt(x + Math.cos(a) * d, z + Math.sin(a) * d) < 0.05) {
                    return d;
                }
            }
        }
        return 9;
    }
    function siteAt(world, x, z) {
        const level = world.levelAt(x, z), depth = level > FRESH ? world.depthAt(x, z) : 0;
        if (depth < 0.25) {
            return { level: level, depth: depth, flow: 0, shore: 0 };
        }
        return { level: level, depth: depth, flow: world.flowAt(x, z), shore: shoreAt(world, x, z), blocked: !!(world.blocked && world.blocked(x, z)) };
    }
    function seedOf(cx, cz) {
        return (Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663) ^ 0x51ab) >>> 0;
    }
    /** The colony of a cell or null: { x, z, level, pads: [{ x, z, r, y, turn, flower }] }. */
    function colony(world, cx, cz) {
        const r = InselAdventure.SeededRandom.source(seedOf(cx, cz));
        /** @type {any} */
        let found = null, i;
        for (i = 0; i < 14 && !found; i++) {
            const x = (cx + r()) * CELL, z = (cz + r()) * CELL, want = r();
            if (world.levelAt(x, z) > FRESH && want * 0.8 < lilySite(siteAt(world, x, z))) {
                found = { x: x, z: z, level: world.levelAt(x, z), pads: [] };
            }
        }
        if (!found) {
            return null;
        }
        const most = countOf(RULE.leaves, r()), spread = 1.3 + most * 0.075, pink = r() < RULE.pink;
        for (i = 0; i < most * 4 && found.pads.length < most; i++) {
            const a = r() * Math.PI * 2, d = Math.sqrt(r()) * spread, size = mix(RULE.leaf[0], RULE.leaf[1], r()) * mix(1, 0.75, d / spread);
            const px = found.x + Math.cos(a) * d * 1.25, pz = found.z + Math.sin(a) * d, turn = r() * 6.283, bloom = r();
            if (found.pads.some(function (p) {
                return Math.hypot(p.x - px, p.z - pz) < (p.r + size) * 0.92;
            })) {
                continue;
            }
            const level = world.levelAt(px, pz);
            /* The whole leaf has to float, and on the same water. */
            if (Math.abs(level - found.level) > 0.06 || world.depthAt(px, pz) < 0.22 || world.blocked && world.blocked(px, pz)) {
                continue;
            }
            if (![0, 1, 2, 3].every(function (k) {
                return world.depthAt(px + Math.cos(k * 1.571) * size, pz + Math.sin(k * 1.571) * size) > 0.05;
            })) {
                continue;
            }
            found.pads.push({ x: px, z: pz, r: size, y: level, turn: turn, flower: bloom < RULE.flowers && size > 0.2 ? (pink ? 2 : 1) : 0 });
        }
        return found.pads.length > 3 ? found : null;
    }
    /** Frogs of a colony: { id, x, z, refuge, spots } - spots are leaves and places on the bank. */
    function frogHomes(world, cx, cz, home) {
        if (!home) {
            return [];
        }
        const r = InselAdventure.SeededRandom.source(seedOf(cx, cz) + 7), spots = [], out = [];
        let i;
        home.pads.forEach(function (p) {
            if (p.r > 0.2) {
                spots.push({ x: p.x, z: p.z, pad: p });
            }
        });
        for (i = 0; i < FROG.home.spots && spots.length < FROG.home.spots; i++) {
            const a = r() * Math.PI * 2, d = between(FROG.home.away, r()), x = home.x + Math.cos(a) * d, z = home.z + Math.sin(a) * d;
            if (world.depthAt(x, z) > 0.02 || Math.abs(world.groundAt(x, z) - home.level) > FROG.home.high || world.blocked && world.blocked(x, z)) {
                continue;
            }
            spots.push({ x: x, z: z, pad: null });
        }
        if (!spots.length) {
            return out;
        }
        Animals.able(Hops).forEach(function (/** @type {any} */ one) {
            const set = one.ability.settings, many = countOf(set.count, r());
            for (let i = 0; i < many; i++) {
                const at = spots[Math.floor(r() * spots.length)];
                out.push({ kind: one.kind, set: set, id: (set.mark || "") + cx + "," + cz + "," + i, x: at.x, z: at.z, spot: at, refuge: { x: home.x, z: home.z }, spots: spots, size: mix(set.size[0], set.size[1], r()), tone: r() });
            }
        });
        return out;
    }

    /* ---------- Frog ---------- */
    class Frog {
        constructor(home, world, random) {
            this.home = home; this.kind = home.kind; this.world = world; this.random = random || Math.random;
            this.x = home.x; this.z = home.z; this.heading = this.random() * 6.283;
            this.pad = home.spot && home.spot.pad || null;
            this.mode = "sit"; this.wait = between(FROG.first, this.random()); this.alarm = 0;
            this.stretch = 0; this.breath = 0; this.goal = null; this.hop = null; this.fleeing = false;
            this.y = this.rest(this.x, this.z);
        }
        /** Height at which it sits or swims. @param {number} x @param {number} z */
        rest(x, z) {
            if (this.pad && Math.hypot(this.pad.x - x, this.pad.z - z) < this.pad.r) {
                return this.pad.y + 0.025;
            }
            return this.inWater(x, z) ? this.world.levelAt(x, z) - 0.045 : this.world.groundAt(x, z);
        }
        inWater(x, z) {
            return this.world.depthAt(x, z) > 0.08;
        }
        get hidden() {
            return this.mode === "under";
        }
        /** From how far it notices someone: { x, z, speed, noise }. */
        static alarmAt(player) {
            return FROG.notices.least + (FROG.notices.still + Math.min(player.speed || 0, FROG.notices.fastest) * FROG.notices.speed) * (player.noise == null ? 1 : player.noise);
        }
        /** Returns "splash" when it goes into the water, "croak" when it calls. */
        update(dt, player) {
            const near = player ? Math.hypot(player.x - this.x, player.z - this.z) : 1e9;
            if (this.mode === "under") {
                this.wait -= dt;
                if (this.wait > 0) {
                    return null;
                }
                if (near < FROG.under.near) {
                    this.wait = FROG.under.longer; return null;
                }
                this.mode = "sit"; this.wait = between(FROG.under.rests, this.random()); this.fleeing = false; this.goal = null;
                this.y = this.rest(this.x, this.z);
                return null;
            }
            if (!this.fleeing && player && near < Frog.alarmAt(player)) {
                this.alarm += dt;
                if (this.alarm > FROG.alarm) {
                    this.flee();
                }
            } else if (!this.fleeing) {
                this.alarm = Math.max(0, this.alarm - dt * 0.5);
            }
            if (this.hop) {
                return this.fly(dt);
            }
            if (this.mode === "swim") {
                return this.swim(dt);
            }
            this.stretch = Math.max(0, this.stretch - dt * 6);
            this.wait -= dt;
            if (this.wait > 0) {
                return null;
            }
            if (this.goal) {
                return this.go();
            }
            if (this.random() < FROG.croaks) {
                this.wait = between(FROG.rests.croaked, this.random()); return "croak";
            }
            this.goal = this.nextSpot();
            return this.go();
        }
        flee() {
            this.fleeing = true; this.alarm = 0; this.wait = 0;
            this.goal = { x: this.home.refuge.x, z: this.home.refuge.z, pad: null };
            if (this.mode === "swim") {
                this.dive();
            }
        }
        dive() {
            this.mode = "under"; this.wait = between(FROG.under.stays, this.random()); this.stretch = 0; this.pad = null; this.hop = null;
            this.x = this.home.refuge.x; this.z = this.home.refuge.z;
        }
        /** Mostly a place close by, now and then one across the water. */
        nextSpot() {
            const self = this, far = this.random() < FROG.wanders.far ? FROG.wanders.most : FROG.wanders.near;
            let near = this.home.spots.filter(function (s) {
                const d = Math.hypot(s.x - self.x, s.z - self.z); return d > 0.25 && d < far;
            });
            if (!near.length) {
                near = this.home.spots;
            }
            return near[Math.floor(this.random() * near.length)] || null;
        }
        /** Next hop towards the goal. */
        go() {
            const g = this.goal, dx = g.x - this.x, dz = g.z - this.z, d = Math.hypot(dx, dz);
            if (d < 0.08) {
                this.arrive(); return null;
            }
            const step = Math.min(d, this.home.set.hop * (this.fleeing ? FROG.hop.fleeing : between(FROG.hop.calm, this.random()))), last = step > d - 0.05;
            this.heading = Math.atan2(dx, dz);
            const tx = this.x + dx / d * step, tz = this.z + dz / d * step;
            this.hop = { t: 0, time: this.home.set.hopTime, x: this.x, z: this.z, y: this.y, tx: tx, tz: tz, pad: last ? g.pad : null, high: FROG.hop.high[0] + step * FROG.hop.high[1] };
            return null;
        }
        arrive() {
            this.goal = null; this.mode = "sit"; this.wait = between(FROG.rests.arrived, this.random());
        }
        fly(dt) {
            const /** @type {any} */ h = this.hop;
            h.t = Math.min(1, h.t + dt / h.time);
            this.x = mix(h.x, h.tx, h.t); this.z = mix(h.z, h.tz, h.t);
            if (h.t < 1) {
                if (h.ty == null) {
                    this.pad = h.pad; h.ty = this.rest(h.tx, h.tz);
                }
                this.y = mix(h.y, h.ty, h.t) + Math.sin(h.t * Math.PI) * h.high;
                this.stretch = Math.sin(Math.min(1, h.t * 1.25) * Math.PI);
                return null;
            }
            this.pad = h.pad; this.hop = null; this.y = this.rest(this.x, this.z);
            if (!this.pad && this.inWater(this.x, this.z)) {
                if (this.fleeing) {
                    this.dive();
                } else {
                    this.mode = "swim";
                }
                return "splash";
            }
            this.mode = "sit"; this.wait = this.fleeing ? FROG.rests.fleeing : between(FROG.rests.hop, this.random());
            if (!this.goal || Math.hypot(this.goal.x - this.x, this.goal.z - this.z) < 0.08) {
                this.arrive();
                if (this.fleeing) {
                    this.fleeing = false;
                }
            }
            return null;
        }
        swim(dt) {
            const g = this.goal || (this.goal = this.nextSpot()), dx = g.x - this.x, dz = g.z - this.z, d = Math.hypot(dx, dz);
            this.heading += MathUtils.turn(this.heading, Math.atan2(dx, dz)) * Math.min(1, dt * FROG.turns);
            /* Close to a leaf or the bank it jumps out. */
            if (d < 0.75 || !this.inWater(this.x + dx / d * 0.35, this.z + dz / d * 0.35)) {
                this.mode = "sit"; this.wait = 0; return this.go();
            }
            this.breath += dt * 5;
            this.stretch = 0.5 + 0.5 * Math.sin(this.breath);
            const by = this.home.set.swim * dt * (0.6 + 0.8 * this.stretch);
            this.x += dx / d * by; this.z += dz / d * by; this.y = this.rest(this.x, this.z);
            return null;
        }
    }

    /** After so many hours there is another where this one was caught. @param {string} id of its place */
    function backHours(id) {
        const all = Animals.able(Hops), own = all.find(function (/** @type {any} */ one) {
            const mark = one.ability.settings.mark; return mark && id.indexOf(mark) === 0;
        });
        return (own || all.find(function (/** @type {any} */ one) {
            return !one.ability.settings.mark;
        }) || { ability: { settings: { backHours: 0 } } }).ability.settings.backHours;
    }

    /* ---------- All of them around the player ---------- */
    class Pond {
        constructor(world, random) {
            this.world = world; this.random = random || Math.random; this.cells = new Map(); this.caught = new Map(); this.frogs = []; this.now = 0;
        }
        cell(cx, cz) {
            const key = cx + "," + cz;
            let cell = this.cells.get(key);
            if (!cell) {
                const c = colony(this.world, cx, cz);
                cell = { colony: c, homes: frogHomes(this.world, cx, cz, c), frogs: null };
                this.cells.set(key, cell);
            }
            return cell;
        }
        known(cx, cz) {
            return this.cells.has(cx + "," + cz);
        }
        /** Choose which frogs are awake. */
        gather(x, z, reach) {
            const self = this, list = [];
            this.caught.forEach(function (at, id) {
                if (self.now - at >= backHours(id) || at > self.now + 1) {
                    self.caught.delete(id);
                }
            });
            this.cells.forEach(function (cell) {
                if (!cell.colony) {
                    return;
                }
                if (Math.hypot(cell.colony.x - x, cell.colony.z - z) > reach) {
                    cell.frogs = null; return;
                }
                if (!cell.frogs) {
                    cell.frogs = cell.homes.map(function (home) {
                        return new Frog(home, self.world, self.random);
                    });
                }
                cell.frogs.forEach(function (frog) {
                    if (!self.caught.has(frog.home.id)) {
                        list.push(frog);
                    }
                });
            });
            return (this.frogs = list);
        }
        /** Closest visible one the net could reach, by the numbers of its kind; accept(x, z) may refuse a direction. @param {string} [way] "reach" or "hoop" */
        nearest(x, z, accept, way) {
            let /** @type {any} */ best = null, least = Infinity;
            this.frogs.forEach(function (frog) {
                const net = Animals.settings(frog.kind, Netted), d = Math.hypot(frog.x - x, frog.z - z);
                if (net && !frog.hidden && d < least && d < net[way || "reach"] && (!accept || accept(frog.x, frog.z))) {
                    best = frog; least = d;
                }
            });
            return best;
        }
        /** The net comes down at a place: the frog under it, or null. */
        net(x, z) {
            const frog = this.nearest(x, z, null, "hoop");
            if (!frog) {
                return null;
            }
            this.caught.set(frog.home.id, this.now);
            this.frogs.splice(this.frogs.indexOf(frog), 1);
            return frog;
        }
        /** A stroke that missed frightens everyone near. */
        startle(x, z, reach) {
            this.frogs.forEach(function (f) {
                if (!f.hidden && !f.fleeing && Math.hypot(f.x - x, f.z - z) < reach) {
                    f.flee();
                }
            });
        }
        serialize() {
            return Array.from(this.caught, function (e) {
                return [e[0], Math.round(e[1] * 10) / 10];
            });
        }
        restore(list, now) {
            const self = this;
            this.caught.clear(); this.now = now;
            (Array.isArray(list) ? list : []).slice(0, 500).forEach(function (e) {
                if (Array.isArray(e) && typeof e[0] === "string" && typeof e[1] === "number" && e[1] <= now + 1 && now - e[1] < backHours(e[0])) {
                    self.caught.set(e[0], e[1]);
                }
            });
        }
    }

    /* ---------- Picture ---------- */
    const MAX_PADS = 900, MAX_FLOWERS = 220, MAX_FROGS = 40;
    /**
     * options: scene, models, world, software, leafSheet (texture of the photographed leaves, optional), onSplash(x, y, z, distance), onCroak(distance).
     * Returns update(dt, player { x, z, speed, noise }, hour), pond, reset().
     */
    function create(THREE, options) {
        const reach = options.software ? 3 : 5, pond = new Pond(options.world);
        let queue = [], lastKey = "", dirty = true, closed = null, awake = 0;
        const group = new THREE.Group();
        options.scene.add(group);
        const padMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
        if (options.leafSheet) {
            padMat.map = options.leafSheet;
        } else {
            padMat.color.setScalar(0.3);
        }
        const flowerMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
        const frogMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 });
        frogMat.onBeforeCompile = function (shader) {
            shader.vertexShader = "attribute vec3 aLeap;\nattribute float aStretch;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed += aLeap * aStretch;");
        };
        function pool(geometry, material, count) {
            const mesh = new THREE.InstancedMesh(geometry, material, count);
            mesh.count = 0; mesh.receiveShadow = true; mesh.frustumCulled = false;
            group.add(mesh);
            return mesh;
        }
        const pads = pool(options.models.shape("plants/lily-pad"), padMat, MAX_PADS), flowers = pool(options.models.shape("plants/water-lily"), flowerMat, MAX_FLOWERS);
        /** Every kind that hops: { kind, mesh, stretch, used }. */
        const hoppers = Animals.able(Hops).map(function (/** @type {any} */ one) {
            const frogGeo = options.models.shape(Animals.get(one.kind).model), stretch = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FROGS), 1);
            /* The leap is a shape key of the file; a frog is one of many in its mesh, so the shader blends. */
            frogGeo.setAttribute("aLeap", frogGeo.morphAttributes.position[0]);
            frogGeo.morphAttributes = {};
            stretch.setUsage(THREE.DynamicDrawUsage);
            frogGeo.setAttribute("aStretch", stretch);
            const mesh = pool(frogGeo, frogMat, MAX_FROGS);
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            return { kind: one.kind, mesh: mesh, stretch: stretch, used: 0 };
        });
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), tint = new THREE.Color();

        function plants(cx, cz) {
            let n = 0, f = 0;
            for (let gx = cx - reach; gx <= cx + reach; gx++) {
                for (let gz = cz - reach; gz <= cz + reach; gz++) {
                    const colony = pond.known(gx, gz) && pond.cell(gx, gz).colony;
                    if (!colony) {
                        continue;
                    }
                    colony.pads.forEach(function (pad, i) {
                        if (n < MAX_PADS) {
                            q.setFromEuler(e.set(0, pad.turn, 0));
                            pads.setMatrixAt(n, m.compose(p.set(pad.x, pad.y + 0.012, pad.z), q, s.set(pad.r, pad.r, pad.r)));
                            const light = 0.8 + (i * 0.37 % 1) * 0.45;
                            pads.setColorAt(n++, tint.setRGB(light * (i % 7 === 3 ? 1.5 : 1), light, light));
                        }
                        if (pad.flower && f < MAX_FLOWERS) {
                            /* Beside the leaf; at night the flowers are closed. */
                            const size = 0.13 + pad.r * 0.12, off = pad.r * 0.55;
                            flowers.setMatrixAt(f, m.compose(p.set(pad.x + Math.cos(pad.turn) * off, pad.y + 0.02, pad.z - Math.sin(pad.turn) * off), q, s.set(closed ? size * 0.42 : size, closed ? size * 1.35 : size, closed ? size * 0.42 : size)));
                            flowers.setColorAt(f++, pad.flower === 2 ? tint.setRGB(1, 0.50, 0.66) : tint.setRGB(1, 1, 1));
                        }
                    });
                }
            }
            pads.count = n; flowers.count = f; pads.visible = n > 0; flowers.visible = f > 0;
            [pads, flowers].forEach(function (mesh) {
                mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) {
                    mesh.instanceColor.needsUpdate = true;
                }
            });
        }
        function update(dt, player, hour, now) {
            const cx = Math.floor(player.x / CELL), cz = Math.floor(player.z / CELL), key = cx + "," + cz, night = hour < FROG.night[0] || hour > FROG.night[1];
            pond.now = now;
            if (key !== lastKey) {
                lastKey = key; dirty = true; queue = [];
                for (let gx = cx - reach; gx <= cx + reach; gx++) {
                    for (let gz = cz - reach; gz <= cz + reach; gz++) {
                        if (!pond.known(gx, gz)) {
                            queue.push([gx, gz]);
                        }
                    }
                }
                queue.sort(function (a, b) {
                    return Math.hypot(b[0] - cx, b[1] - cz) - Math.hypot(a[0] - cx, a[1] - cz);
                });
            }
            /* Look for new places a little per frame. */
            for (let i = 0; i < 4 && queue.length; i++) {
                const c = queue.pop(); if (pond.cell(c[0], c[1]).colony) {
                    dirty = true;
                }
            }
            if (night !== closed) {
                closed = night; dirty = true;
            }
            if (dirty) {
                plants(cx, cz); dirty = false; awake = 0;
            }
            awake -= dt;
            if (awake <= 0) {
                awake = 1; pond.gather(player.x, player.z, FROG.awake);
            }
            hoppers.forEach(function (/** @type {any} */ hopper) {
                hopper.used = 0;
            });
            pond.frogs.forEach(function (frog) {
                const event = frog.update(Math.min(dt, 0.1), player), d = Math.hypot(frog.x - player.x, frog.z - player.z);
                if (event === "splash" && options.onSplash) {
                    options.onSplash(frog.x, options.world.levelAt(frog.x, frog.z), frog.z, d);
                }
                /* By day they only call now and then. */
                if (event === "croak" && options.onCroak && (night || frog.home.tone < FROG.deep)) {
                    options.onCroak(d, frog.home.tone);
                }
                const hopper = hoppers.find(function (/** @type {any} */ one) {
                    return one.kind === frog.kind;
                });
                if (frog.hidden || hopper.used >= MAX_FROGS) {
                    return;
                }
                const size = frog.home.size, n = hopper.used++;
                q.setFromEuler(e.set(frog.hop ? -0.45 * Math.cos(frog.hop.t * Math.PI) : 0, frog.heading, 0, "YXZ"));
                hopper.mesh.setMatrixAt(n, m.compose(p.set(frog.x, frog.y, frog.z), q, s.set(size, size, size)));
                hopper.mesh.setColorAt(n, tint.setRGB(mix(0.8, 1.9, frog.home.tone), mix(1.05, 0.9, frog.home.tone), 0.9));
                hopper.stretch.setX(n, frog.stretch);
            });
            hoppers.forEach(function (/** @type {any} */ hopper) {
                hopper.mesh.count = hopper.used; hopper.mesh.visible = hopper.used > 0;
                hopper.mesh.instanceMatrix.needsUpdate = true; hopper.stretch.needsUpdate = true;
                if (hopper.mesh.instanceColor) {
                    hopper.mesh.instanceColor.needsUpdate = true;
                }
            });
        }
        return { update: update, pond: pond,
            /* What the net asks, see gathering.js. */
            swarm: {
                nearest: function (/** @type {number} */ x, /** @type {number} */ z, /** @type {any} */ accept) {
                    return pond.nearest(x, z, accept);
                },
                net: function (/** @type {number} */ x, /** @type {number} */ z) {
                    return pond.net(x, z);
                },
                startle: function (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ reach) {
                    pond.startle(x, z, reach);
                },
                /** One in the net calls. */
                cry: function (/** @type {any} */ frog) {
                    if (options.onCroak) {
                        options.onCroak(7, frog.home.tone);
                    }
                }
            },
            reset: function () {
                pond.caught.clear(); awake = 0;
            } };
    }

    InselAdventure.PondLife = {
        CELL: CELL, lilySite: lilySite, siteAt: siteAt, colony: colony, frogHomes: frogHomes,
        Frog: Frog, Pond: Pond, create: create
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.PondLife;
    }
})(typeof window !== "undefined" ? window : globalThis);
