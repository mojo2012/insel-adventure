/**
 * Insel Adventure - the living lava: bubbles that swell and burst, plants that
 * catch fire where a stream touches them, and steam where it meets water or rain.
 *
 * LavaTouch finds the places from the plan of the lava (no DOM, no Three.js);
 * create() draws them. Fires and steam share a fixed number of slots that go to
 * the places next to the player.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.VolcanoLava) {
        require("./volcano-lava.js");
    }
    if (typeof require === "function" && !InselAdventure.LavaLook) {
        require("./lava-look.js");
    }
    if (typeof require === "function" && !InselAdventure.CampfireModel) {
        require("./campfire-model.js");
    }

    const BURNS = InselAdventure.VolcanoLava.SCORCH;          // a plant this close to the edge of a stream is on fire
    const SWALLOWED = -2.2;     // further inside nothing is left of it
    const SIGHT = 260;          // metres at which fires and steam are kept up
    const PUFFS = 9;            // puffs of smoke or steam in one slot

    function mulberry(seed) {
        return function () {
            seed = (seed + 0x6D2B79F5) | 0;
            let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    /**
     * world: { ground(x, z), water(x, z) depth of water, grass(x, z) 0..1,
     *          trees(x, z, reach) list of { x, y, z, height, felled } }
     */
    class LavaTouch {
        constructor(plan, world) {
            this.plan = plan; this.world = world;
            this.edges = this.grassEdges();
        }
        /** Places along the streams where grass reaches the lava: { x, y, z, size, key }. */
        grassEdges() {
            const plan = this.plan, world = this.world, random = mulberry(5512), out = [];
            plan.ways.forEach(function (way, n) {
                for (let r = 4; r < way.length - 1; r += 2) {
                    for (let side = -1; side <= 1; side += 2) {
                        const p = way[r], q = way[r + 1], l = Math.hypot(q.x - p.x, q.z - p.z) || 1, off = plan.halfAt(way, r) + 0.2 + random() * 0.9, roll = random(), size = 0.35 + random() * 0.5;
                        const x = p.x - (q.z - p.z) / l * off * side, z = p.z + (q.x - p.x) / l * off * side;
                        if (plan.ash(x, z) || roll > 0.75 * world.grass(x, z) || world.water(x, z) > 0) {
                            continue;
                        }
                        out.push({ x: x, y: world.ground(x, z), z: z, size: size, key: "g" + n + "/" + r + "/" + side });
                    }
                }
            });
            return out;
        }
        /** Does a plant here burn? */
        burns(x, z) {
            const edge = this.plan.edge(x, z); return edge < BURNS && edge > SWALLOWED;
        }
        /**
         * What burns and steams within reach of a place, next first:
         * { flames: [{ x, y, z, size, key }], clouds: [{ x, y, z, size, white, height, spread, key }] }
         */
        around(x, z, rain) {
            const self = this, plan = this.plan, world = this.world, flames = [], clouds = [];
            function far(p) {
                return Math.hypot(p.x - x, p.z - z);
            }
            if (Math.hypot(plan.volcano.x - x, plan.volcano.z - z) > plan.volcano.r + SIGHT) {
                return { flames: flames, clouds: clouds };
            }
            world.trees(x, z, SIGHT).forEach(function (t) {
                if (!self.burns(t.x, t.z)) {
                    return;
                }
                const key = "t" + Math.round(t.x * 10) + "/" + Math.round(t.z * 10), tall = t.felled ? 0 : t.height;
                /* Around the foot, then winding up the trunk. */
                for (let n = 0; n < (tall > 3 ? 8 : 3); n++) {
                    const up = n < 3 ? 0.4 : (n - 2) * 0.1 * tall, turn = n * 2.4 + t.x, off = (t.r || 0.3) * (n < 3 ? 1.5 : 1.15 - 0.09 * n);
                    flames.push({ x: t.x + Math.cos(turn) * off, y: t.y + up, z: t.z + Math.sin(turn) * off, size: (n < 3 ? 1 : 0.95 - 0.07 * n) * Math.min(1.7, 0.65 + tall * 0.07), key: key + "/" + n });
                }
                clouds.push({ x: t.x, y: t.y + tall * 0.6 + 1, z: t.z, size: 2, white: 0, height: 17, spread: 0.6, key: key });
            });
            this.edges.forEach(function (e, n) {
                if (far(e) > SIGHT) {
                    return;
                }
                flames.push(e);
                if (n % 4 === 0) {
                    clouds.push({ x: e.x, y: e.y + 0.6, z: e.z, size: 0.8, white: 0, height: 7, spread: 0.4, key: e.key });
                }
            });
            plan.ways.forEach(function (way, n) {
                for (let r = 3; r < way.length; r += 2) {
                    const p = way[r], key = "w" + n + "/" + r;
                    if (far(p) > SIGHT) {
                        continue;
                    }
                    let deep = world.water(p.x, p.z);
                    const next = way[Math.min(way.length - 1, r + 5)];
                    /* It already steams a few steps before the edge of the water. */
                    if (!deep && world.water(next.x, next.z) > 0.03) {
                        deep = 0.04;
                    }
                    /* The lava lies half a metre thick on the ground. */
                    if (deep > 0.03) {
                        if (deep < 1.6) {
                            clouds.push({ x: p.x, y: world.ground(p.x, p.z) + deep, z: p.z, size: 2.7, white: 1, height: 18, spread: plan.halfAt(way, r) + 1, key: key });
                        }
                    } else if (rain > 0.08 && r % 8 === 3) {
                        clouds.push({ x: p.x, y: world.ground(p.x, p.z) + 0.6, z: p.z, size: 0.8 + 0.8 * rain, white: 1, height: 5, spread: plan.halfAt(way, r) * 0.8, key: key });
                    }
                }
            });
            /* Steam comes first: it is seen from afar and there is little of it. */
            function order(a, b) {
                return far(a) - far(b) - (a.size - b.size) * 14;
            }
            flames.sort(order); clouds.sort(order);
            return { flames: flames, clouds: clouds };
        }
        /** Where bubbles rise: { x, y, z, r, roam } with room for the bubble around it. */
        bubbles(lakeCount, streamStep) {
            const plan = this.plan, world = this.world, random = mulberry(90417), out = [], cells = [], self = this;
            plan.cells.forEach(function (cell) {
                if (plan.level - cell.y > 1.4) {
                    cells.push(cell);
                }
            });
            for (let i = 0; i < lakeCount && cells.length; i++) {
                const c = cells[Math.floor(random() * cells.length)], big = random();
                out.push({ x: c.x, y: plan.level, z: c.z, r: 0.6 + 2.0 * big * big, roam: 2.2, lake: true, beat: /** @type {any} */ (null) });
            }
            plan.ways.forEach(function (way, n) {
                for (let r = n ? 4 : 14; r < way.length * 0.9; r += streamStep) {
                    const p = way[Math.floor(r)], half = plan.halfAt(way, r), off = (random() - 0.5) * half * 0.9, q = way[Math.floor(r) + 1];
                    const l = Math.hypot(q.x - p.x, q.z - p.z) || 1, x = p.x - (q.z - p.z) / l * off, z = p.z + (q.x - p.x) / l * off;
                    if (self.world.water(x, z) > 0) {
                        continue;
                    }
                    out.push({ x: x, y: world.ground(x, z) + 0.3, z: z, r: 0.28 + random() * 0.4, roam: 0, lake: false, beat: /** @type {any} */ (null) });
                }
            });
            return out;
        }
    }

    /* Everything about one bubble at one moment: it swells, bursts at BURST and rests. */
    const BEAT = [
        "attribute vec4 aSpot;",
        "attribute vec4 aBeat;",
        "uniform float uTime;",
        "float beatOf() { return uTime * aBeat.y + aBeat.x * 17.0; }",
        "vec3 spotOf(float beat) { float n = floor(beat) + aBeat.x * 91.0;",
        "  return aSpot.xyz + vec3(fract(sin(n * 12.99) * 437.58) - 0.5, 0.0, fract(sin(n * 78.23) * 437.58) - 0.5) * 2.0 * aBeat.z; }"
    ].join("\n");
    const BUBBLE_VERTEX = [
        BEAT,
        "varying vec3 vSkin;",
        "varying float vThin;",
        "varying float vSeed;",
        "void main() {",
        "  float beat = beatOf(), f = fract(beat);",
        "  float grown = smoothstep(0.0, 0.66, f), burst = smoothstep(0.70, 0.76, f);",
        "  float wide = grown * (1.0 + 0.45 * burst) * step(f, 0.80);",
        "  float wobble = 1.0 + 0.05 * sin(uTime * 9.0 + aBeat.x * 50.0) * grown;",
        "  vSkin = position; vThin = smoothstep(0.35, 0.72, f) + burst; vSeed = aBeat.x * 40.0 + floor(beat);",
        "  vec3 p = spotOf(beat) + vec3(position.x * wide, position.y * wide * wobble * (0.78 - 0.74 * burst) - 0.06, position.z * wide) * aSpot.w;",
        "  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);",
        "}"
    ].join("\n");
    const BUBBLE_FRAGMENT = [
        "uniform float uNight;",
        "varying vec3 vSkin;",
        "varying float vThin;",
        "varying float vSeed;",
        "uniform sampler2D uLava;",
        InselAdventure.LavaLook.LIGHT,
        "void main() {",
        "  /* Seen from above and from the side, so the skin is not drawn out at the foot. */",
        "  vec2 at = vSkin.xz * (1.0 + 0.6 * (1.0 - vSkin.y)) * 0.17 + vSeed * vec2(0.37, 0.61);",
        "  vec4 skin = texture2D(uLava, at), grain = texture2D(uLava, at * 3.7);",
        "  /* Stretched thinner and thinner, the skin tears and lets the glow through. */",
        "  float open = 0.05 + 0.45 * vThin, d = skin.r + (grain.g - 0.45) * 0.35;",
        "  float edge = 0.28 * exp(-max(d - open, 0.0) * 12.0), melt = clamp(1.0 - d / open, 0.0, 1.0);",
        "  float foot = 0.34 * (1.0 - smoothstep(0.0, 0.30, vSkin.y + (grain.g - 0.45) * 0.4));",
        "  float glow = min(edge + foot + 0.42 * sqrt(melt), 0.74);",
        "  vec3 col = vec3(0.045, 0.041, 0.038) * (1.0 - 0.85 * uNight) * (0.5 + 0.7 * vSkin.y) * (0.3 + 1.5 * skin.g);",
        "  col = col * (1.0 - glow) + lavaLight(glow);",
        "  gl_FragColor = vec4(col, 1.0);",
        "#include <tonemapping_fragment>",
        "#include <colorspace_fragment>",
        "}"
    ].join("\n");
    /* Drops thrown up by the burst; uv is the corner of the square they are drawn on. */
    const DROP_VERTEX = [
        BEAT,
        "attribute vec4 aThrow;",
        "varying vec2 vUv;",
        "varying float vLeft;",
        "void main() {",
        "  float beat = beatOf(), f = fract(beat), s = max(0.0, f - 0.72) / aBeat.y;",
        "  vUv = uv * 2.0 - 1.0; vLeft = step(0.72, f) * (1.0 - smoothstep(0.75, 1.25, s));",
        "  vec3 p = spotOf(beat) + vec3(aThrow.x * s, aSpot.w * 0.6 + aThrow.y * s - 6.5 * s * s, aThrow.z * s);",
        "  vec4 mv = modelViewMatrix * vec4(p, 1.0);",
        "  mv.xy += vUv * aThrow.w * vLeft;",
        "  gl_Position = projectionMatrix * mv;",
        "}"
    ].join("\n");
    const DROP_FRAGMENT = [
        "varying vec2 vUv;",
        "varying float vLeft;",
        "void main() {",
        "  float a = smoothstep(1.0, 0.35, length(vUv));",
        "  if (a * vLeft < 0.02) discard;",
        "  gl_FragColor = vec4(mix(vec3(1.3, 0.17, 0.01), vec3(2.1, 0.75, 0.12), a) * a, a);",
        "#include <tonemapping_fragment>",
        "#include <colorspace_fragment>",
        "}"
    ].join("\n");
    const FLAME_VERTEX = [
        "attribute vec4 aSpot;",
        "attribute float aLayer;",
        "attribute float aPhase;",
        "uniform float uTime;",
        "uniform vec2 uWind;",
        "varying vec2 vUv;",
        "varying float vLayer;",
        "varying float vPhase;",
        "void main() {",
        "  vUv = uv; vLayer = aLayer; vPhase = aPhase;",
        "  float bend = pow(uv.y, 1.7);",
        "  float flutter = sin(uTime * 7.3 + aPhase * 17.0 + uv.y * 9.0) * 0.06 + sin(uTime * 13.7 + aPhase * 29.0 + uv.y * 15.0) * 0.03;",
        "  vec3 p = position;",
        "  p.y *= 0.92 + 0.16 * sin(uTime * 5.1 + aPhase * 23.0);",
        "  p.xz += (uWind * 0.8 + vec2(flutter, flutter * 0.62)) * bend;",
        "  gl_Position = projectionMatrix * modelViewMatrix * vec4(aSpot.xyz + p * aSpot.w, 1.0);",
        "}"
    ].join("\n");
    const CLOUD_VERTEX = [
        "attribute vec4 aSpot;",
        "attribute vec4 aPuff;",
        "attribute vec3 aCloud;",
        "uniform float uTime;",
        "uniform vec2 uWind;",
        "varying vec2 vUv;",
        "varying float vLife;",
        "varying float vWhite;",
        "varying float vSeed;",
        "varying float vNear;",
        "void main() {",
        "  float life = fract(uTime * 0.085 * aPuff.y + aPuff.x);",
        "  vUv = uv * 2.0 - 1.0; vLife = life; vWhite = aCloud.x; vSeed = aPuff.x * 31.0;",
        "  vec3 p = aSpot.xyz + vec3(cos(aPuff.z), 0.0, sin(aPuff.z)) * aCloud.z * aPuff.w;",
        "  p.y += (1.0 - (1.0 - life) * (1.0 - life)) * aCloud.y;",
        "  p.xz += uWind * life * life * aCloud.y * 1.1 + vec2(sin(uTime * 0.6 + vSeed), cos(uTime * 0.5 + vSeed)) * 0.5 * life;",
        "  vec4 mv = modelViewMatrix * vec4(p, 1.0);",
        "  vNear = smoothstep(1.0, 7.0, -mv.z);",
        "  mv.xy += vUv * aSpot.w * (0.45 + life * 1.7);",
        "  gl_Position = projectionMatrix * mv;",
        "}"
    ].join("\n");
    const CLOUD_FRAGMENT = [
        "uniform float uTime;",
        "uniform float uNight;",
        "varying vec2 vUv;",
        "varying float vLife;",
        "varying float vWhite;",
        "varying float vSeed;",
        "varying float vNear;",
        InselAdventure.LavaLook.NOISE,
        "void main() {",
        "  float n = lavaLayers(vUv * 1.7 + vec2(vSeed, vSeed * 0.7 - uTime * 0.12));",
        "  float a = smoothstep(1.0, 0.25, length(vUv) + (n - 0.5) * 0.9);",
        "  a *= smoothstep(0.0, 0.12, vLife) * (1.0 - smoothstep(0.35, 1.0, vLife)) * vNear * mix(0.50, 0.46, vWhite);",
        "  if (a < 0.004) discard;",
        "  vec3 col = mix(vec3(0.085, 0.080, 0.078), vec3(0.74, 0.77, 0.79), vWhite) * (0.75 + 0.5 * n) * (1.0 - 0.86 * uNight);",
        "  /* The glow from below. */",
        "  col += vec3(0.55, 0.13, 0.02) * (1.0 - smoothstep(0.0, 0.3, vLife)) * (0.10 + 0.50 * uNight) * (1.0 - 0.5 * vWhite);",
        "  gl_FragColor = vec4(col, a);",
        "#include <tonemapping_fragment>",
        "#include <colorspace_fragment>",
        "}"
    ].join("\n");

    /** The upper half of a ball with radius 1: { position, index }. */
    function dome(around, up) {
        const position = [], index = [];
        let a, u;
        for (u = 0; u < up; u++) {
            for (a = 0; a < around; a++) {
                const high = u / up * Math.PI / 2, turn = a / around * Math.PI * 2;
                position.push([Math.cos(high) * Math.cos(turn), Math.sin(high), Math.cos(high) * Math.sin(turn)]);
            }
        }
        position.push([0, 1, 0]);
        for (u = 0; u < up; u++) {
            for (a = 0; a < around; a++) {
                const b = (a + 1) % around, low = u * around, top = low + around;
                if (u === up - 1) {
                    index.push(low + a, position.length - 1, low + b);
                } else {
                    index.push(low + a, top + a, low + b, low + b, top + a, top + b);
                }
            }
        }
        return { position: position, index: index };
    }

    function counts(quality, software) {
        if (software || quality === "low") {
            return { lake: 90, step: 9, around: 8, up: 3, drops: 3, flames: 40, clouds: 12 };
        }
        if (quality === "medium") {
            return { lake: 170, step: 6, around: 10, up: 4, drops: 5, flames: 80, clouds: 22 };
        }
        return { lake: 260, step: 4, around: 14, up: 5, drops: 7, flames: 140, clouds: 32 };
    }

    /** Places keep their slot as long as they are wanted, so nothing jumps. */
    class Slots {
        constructor(count) {
            this.count = count; this.held = new Map(); this.free = []; for (let i = count - 1; i >= 0; i--) {
                this.free.push(i);
            }
        }
        /** put(slot, place) for new places, put(slot, null) for emptied slots. */
        assign(places, put) {
            const self = this, wanted = places.slice(0, this.count), keys = new Set(wanted.map(function (p) {
                return p.key;
            }));
            this.held.forEach(function (slot, key) {
                if (!keys.has(key)) {
                    self.held.delete(key); self.free.push(slot); put(slot, null);
                }
            });
            wanted.forEach(function (p) {
                let slot = self.held.get(p.key);
                if (slot === undefined) {
                    slot = self.free.pop(); self.held.set(p.key, slot);
                }
                put(slot, p);
            });
        }
    }

    /** options: { plan, world, quality, software, clock, tone, noiseBurst } */
    function create(THREE, scene, options) {
        const touch = new LavaTouch(options.plan, options.world), many = counts(options.quality, options.software), random = mulberry(3307);
        const look = InselAdventure.LavaLook.uniforms(THREE, options.clock, "lake");
        const uniforms = {
            uTime: options.clock, uNight: { value: 0 }, uWind: { value: new THREE.Vector2(0.1, 0.05) },
            uSeed: { value: 0.37 }, uLava: look.uLava, uLavaHot: look.uLavaHot, uGlow: { value: 1.15 }, uFlicker: { value: 0.95 }
        };
        const bubbles = touch.bubbles(many.lake, many.step), volcano = options.plan.volcano;
        const region = new THREE.Sphere(new THREE.Vector3(volcano.x, options.plan.level / 2, volcano.z), volcano.r + 60);

        function buffer(name, size, list, geometry) {
            geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
        }
        function add(geometry, material, order) {
            geometry.boundingSphere = region;
            const mesh = new THREE.Mesh(geometry, material);
            mesh.matrixAutoUpdate = false; mesh.frustumCulled = true; mesh.renderOrder = order;
            scene.add(mesh);
            return mesh;
        }
        function shader(vertex, fragment, more) {
            return new THREE.ShaderMaterial(Object.assign({ uniforms: uniforms, vertexShader: vertex, fragmentShader: fragment, fog: false }, more));
        }

        (function buildBubbles() {
            const shape = dome(many.around, many.up), position = [], spot = [], beat = [], index = [];
            const dropAt = [], dropUv = [], dropSpot = [], dropBeat = [], dropThrow = [], dropIndex = [];
            bubbles.forEach(function (b) {
                const first = position.length / 3, own = [random(), (0.20 + random() * 0.16) / (0.7 + b.r * 0.5), b.roam, 1];
                b.beat = own;
                shape.position.forEach(function (p) {
                    position.push(p[0], p[1], p[2]); spot.push(b.x, b.y, b.z, b.r); beat.push(own[0], own[1], own[2], own[3]);
                });
                shape.index.forEach(function (i) {
                    index.push(first + i);
                });
                for (let d = 0; d < many.drops; d++) {
                    const turn = random() * Math.PI * 2, wide = (0.5 + random()) * (0.6 + b.r), high = (2.2 + random() * 2.6) * (0.6 + b.r * 0.5), size = (0.05 + random() * 0.09) * (0.7 + b.r), at = dropAt.length / 3;
                    [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(function (c) {
                        dropAt.push(0, 0, 0); dropUv.push(c[0], c[1]); dropSpot.push(b.x, b.y, b.z, b.r); dropBeat.push(own[0], own[1], own[2], own[3]);
                        dropThrow.push(Math.cos(turn) * wide, high, Math.sin(turn) * wide, size);
                    });
                    dropIndex.push(at, at + 1, at + 2, at, at + 2, at + 3);
                }
            });
            let geometry = new THREE.BufferGeometry();
            buffer("position", 3, position, geometry); buffer("aSpot", 4, spot, geometry); buffer("aBeat", 4, beat, geometry);
            geometry.setIndex(index);
            add(geometry, shader(BUBBLE_VERTEX, BUBBLE_FRAGMENT, { side: THREE.DoubleSide }), 0);
            geometry = new THREE.BufferGeometry();
            buffer("position", 3, dropAt, geometry); buffer("uv", 2, dropUv, geometry); buffer("aSpot", 4, dropSpot, geometry);
            buffer("aBeat", 4, dropBeat, geometry); buffer("aThrow", 4, dropThrow, geometry);
            geometry.setIndex(dropIndex);
            add(geometry, shader(DROP_VERTEX, DROP_FRAGMENT, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 6);
        })();

        const flames = (function buildFlames() {
            const position = [], uv = [], layer = [], phase = [], index = [], planes = 3;
            for (let s = 0; s < many.flames; s++) {
                for (let k = 0; k < planes; k++) {
                    const turn = k * Math.PI / 3 + s, wide = k === 2 ? 0.42 : 0.7, high = k === 2 ? 1.2 : 1.8, own = s * 0.618 % 1 * 5 + k * 0.37, at = position.length / 3;
                    /* Pointed below, so no flame ends in a straight line. */
                    [[-1, 0, 0.15], [1, 0, 0.15], [1, 0.22, 0.85], [-1, 0.22, 0.85], [1, 1, 1], [-1, 1, 1]].forEach(function (c) {
                        position.push(Math.cos(turn) * c[0] * c[2] * wide, c[1] * high - 0.12, Math.sin(turn) * c[0] * c[2] * wide);
                        uv.push(c[0] / 2 + 0.5, c[1]); layer.push(k === 2 ? 1 : 0); phase.push(own);
                    });
                    index.push(at, at + 1, at + 2, at, at + 2, at + 3, at + 3, at + 2, at + 4, at + 3, at + 4, at + 5);
                }
            }
            const geometry = new THREE.BufferGeometry();
            buffer("position", 3, position, geometry); buffer("uv", 2, uv, geometry); buffer("aLayer", 1, layer, geometry); buffer("aPhase", 1, phase, geometry);
            buffer("aSpot", 4, new Float32Array(position.length / 3 * 4), geometry);
            geometry.setIndex(index);
            const mesh = add(geometry, shader(FLAME_VERTEX, InselAdventure.CampfireModel.FLAME_FRAGMENT,
                { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), 5);
            return { mesh: mesh, slots: new Slots(many.flames), each: planes * 6 };
        })();

        const clouds = (function buildClouds() {
            const position = [], uv = [], puff = [], index = [];
            for (let s = 0; s < many.clouds; s++) {
                for (let k = 0; k < PUFFS; k++) {
                    const own = [(k + random() * 0.6) / PUFFS, 0.9 + (s % 5) * 0.06, random() * Math.PI * 2, Math.sqrt(random())], at = position.length / 3;
                    [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(function (c) {
                        position.push(0, 0, 0); uv.push(c[0], c[1]); puff.push(own[0], own[1], own[2], own[3]);
                    });
                    index.push(at, at + 1, at + 2, at, at + 2, at + 3);
                }
            }
            const geometry = new THREE.BufferGeometry(), corners = position.length / 3;
            buffer("position", 3, position, geometry); buffer("uv", 2, uv, geometry); buffer("aPuff", 4, puff, geometry);
            buffer("aSpot", 4, new Float32Array(corners * 4), geometry); buffer("aCloud", 3, new Float32Array(corners * 3), geometry);
            geometry.setIndex(index);
            const mesh = add(geometry, shader(CLOUD_VERTEX, CLOUD_FRAGMENT, { transparent: true, depthWrite: false }), 7);
            return { mesh: mesh, slots: new Slots(many.clouds), each: PUFFS * 4 };
        })();

        function fill(set, name, slot, values) {
            const attribute = set.mesh.geometry.attributes[name], size = values.length;
            for (let i = slot * set.each; i < (slot + 1) * set.each; i++) {
                for (let k = 0; k < size; k++) {
                    attribute.array[i * size + k] = values[k];
                }
            }
            attribute.needsUpdate = true;
        }
        function refresh(x, z, rain) {
            const found = touch.around(x, z, rain);
            flames.slots.assign(found.flames, function (slot, p) {
                fill(flames, "aSpot", slot, p ? [p.x, p.y, p.z, p.size] : [0, 0, 0, 0]);
            });
            clouds.slots.assign(found.clouds, function (slot, p) {
                fill(clouds, "aSpot", slot, p ? [p.x, p.y, p.z, p.size] : [0, 0, 0, 0]);
                fill(clouds, "aCloud", slot, p ? [p.white, p.height, p.spread] : [0, 0, 0]);
            });
            flames.mesh.visible = flames.slots.held.size > 0; clouds.mesh.visible = clouds.slots.held.size > 0;
            return found;
        }

        let wait = 0, hiss = 0, crackle = 0, near = { flames: /** @type {any[]} */ ([]), clouds: /** @type {any[]} */ ([]) }, before = -1;
        /** env: { x, y, z, night, wind, windDir, rain, listening } */
        function update(dt, env) {
            uniforms.uNight.value = env.night;
            uniforms.uWind.value.set(env.windDir.x, env.windDir.z).multiplyScalar(0.12 + 0.75 * env.wind);
            wait -= dt;
            if (wait <= 0) {
                wait = 0.7; near = refresh(env.x, env.z, env.rain);
            }
            if (env.listening) {
                listen(dt, env);
            }
            before = uniforms.uTime.value;
        }
        /** Bursting bubbles, crackling fire and hissing steam next to the player. */
        function listen(dt, env) {
            const now = uniforms.uTime.value;
            let said = 0;
            if (Math.hypot(volcano.x - env.x, volcano.z - env.z) > volcano.r + 40) {
                return;
            }
            if (before > 0 && now > before) {
                for (let i = 0; i < bubbles.length && said < 2; i++) {
                    const b = bubbles[i], away = Math.hypot(b.x - env.x, b.y - env.y, b.z - env.z), reach = b.lake ? 75 : 28;
                    if (away > reach) {
                        continue;
                    }
                    const beat = now * b.beat[1] + b.beat[0] * 17 - 0.71, last = before * b.beat[1] + b.beat[0] * 17 - 0.71;
                    if (Math.floor(beat) === Math.floor(last)) {
                        continue;
                    }
                    const loud = Math.pow(1 - away / reach, 2), low = 150 / (0.6 + b.r);
                    options.tone(low, 0.16 + b.r * 0.06, "sine", low * 1.9, 0.20 * loud);
                    options.noiseBurst(0.12, 420, 0.16 * loud);
                    said++;
                }
            }
            function next(list, white, reach) {
                let best = 0;
                list.forEach(function (p) {
                    if (white === null || p.white === white) {
                        best = Math.max(best, 1 - Math.hypot(p.x - env.x, p.y - env.y, p.z - env.z) / reach);
                    }
                });
                return best;
            }
            hiss -= dt; crackle -= dt;
            if (hiss <= 0) {
                hiss = 0.45;
                const steam = next(near.clouds, 1, 55);
                if (steam > 0) {
                    options.noiseBurst(0.95, 5200, 0.10 * steam * steam);
                }
            }
            if (crackle <= 0) {
                crackle = 0.06 + Math.random() * 0.22;
                const fire = next(near.flames, null, 26);
                if (fire > 0) {
                    options.noiseBurst(0.03 + Math.random() * 0.04, 1500 + Math.random() * 2200, 0.16 * fire * fire);
                }
            }
        }
        return { touch: touch, update: update, refresh: refresh };
    }

    InselAdventure.LavaContact = { LavaTouch: LavaTouch, Slots: Slots, BURNS: BURNS, SWALLOWED: SWALLOWED, create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.LavaContact;
    }
})(typeof window !== "undefined" ? window : globalThis);
