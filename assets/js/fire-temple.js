/**
 * Insel Adventure - what lives in the temple of fire: lava, sparks, the three
 * fire bowls and the gate they open.
 *
 * The bowls have to be lit in the order the picture in the shrine shows, see
 * temple-plan.js. The gate stays open once it was opened; until then the
 * fires burn only as long as the game runs.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;
    const Plan = InselAdventure.TemplePlan;

    const LAVA_VERTEX = "varying vec2 vAt;\nattribute vec2 aAt;\nvoid main() { vAt = aAt; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
    /* Dark crust drifting on the glow, brighter where it breaks. */
    const LAVA_FRAGMENT = [
        "uniform float uTime; varying vec2 vAt;",
        "float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }",
        "float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }",
        "float layers(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.3) * 0.28 + noise(p * 4.3 + 1.7) * 0.17; }",
        "void main() {",
        "  vec2 p = vAt * 0.9;",
        "  p += 0.7 * vec2(layers(p * 0.6 + uTime * 0.05), layers(p * 0.6 + 9.0 - uTime * 0.04));",
        "  float seam = abs(layers(p + vec2(uTime * 0.035, 0.0)) - 0.5) * 2.0;",
        "  float glow = pow(1.0 - clamp(seam * 2.1, 0.0, 1.0), 2.2), pulse = 0.85 + 0.15 * sin(uTime * 0.8 + vAt.x);",
        "  vec3 color = mix(vec3(0.10, 0.018, 0.008), vec3(1.5, 0.30, 0.03), smoothstep(0.02, 0.55, glow) * pulse);",
        "  gl_FragColor = vec4(mix(color, vec3(2.0, 0.85, 0.15), smoothstep(0.62, 1.0, glow) * pulse), 1.0);",
        "#include <tonemapping_fragment>",
        "#include <colorspace_fragment>",
        "}"
    ].join("\n");
    const SPARK_VERTEX = "attribute vec3 aSeed; uniform float uTime; varying float vLife;\nvoid main() { float t = fract(uTime * (0.10 + aSeed.z * 0.10) + aSeed.x * 7.0); vLife = t; vec3 p = position + vec3(sin(t * 9.0 + aSeed.x * 40.0) * 0.5, t * (3.0 + aSeed.y * 3.0), cos(t * 7.0 + aSeed.y * 40.0) * 0.5); vec4 m = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = clamp(26.0 / -m.z, 1.0, 7.0); }";
    const SPARK_FRAGMENT = "varying float vLife;\nvoid main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.6, 0.62, 0.14) * (1.0 - d) * smoothstep(0.0, 0.1, vLife) * (1.0 - vLife), 0.0); if (d > 1.0) discard;\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}";

    /** From a point towards a direction to the wall, in the frame of the cave. */
    function wallAt(field, x, y, z, dx, dz) {
        for (let i = 0; i < 400 && field.wallLocal(x, y, z) < 0; i++) {
            x += dx * 0.05; z += dz * 0.05;
        }
        return { x: x, z: z };
    }
    /**
     * o: { cave: { place, field, root, inside, scene }, log: RelicLog, reducedMotion }.
     */
    function create(THREE, o) {
        const field = o.cave.field, place = o.cave.place, inside = o.cave.inside, plan = field.plan, FIRE = InselAdventure.RelicLog.FIRE;
        const clock = { value: 0 };
        let burning = [], opened = 0;
        const Atmosphere = InselAdventure.Atmosphere;
        const lava = new THREE.ShaderMaterial({ uniforms: { uTime: clock }, vertexShader: LAVA_VERTEX, fragmentShader: LAVA_FRAGMENT, side: THREE.DoubleSide, fog: false });

        /** A surface out of rows of points; at gives position and place in the pattern. */
        function surface(rows, columns, at) {
            const pos = [], way = [], idx = [];
            let i, k;
            for (i = 0; i <= rows; i++) {
                for (k = 0; k <= columns; k++) {
                    const p = at(i / rows, k / columns), n = i * (columns + 1) + k;
                    pos.push(p[0], p[1], p[2]); way.push(p[3], p[4]);
                    if (i < rows && k < columns) {
                        idx.push(n, n + 1, n + columns + 1, n + 1, n + columns + 2, n + columns + 1);
                    }
                }
            }
            const g = new THREE.BufferGeometry();
            g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aAt", new THREE.Float32BufferAttribute(way, 2)); g.setIndex(idx);
            return new THREE.Mesh(g, lava);
        }
        const lights = [];
        function lightAt(x, y, z, power) {
            const p = field.toWorld(x, z), l = { x: p.x, y: place.h + y, z: p.z, w: power, on: true }; lights.push(l); return l;
        }
        plan.lava.forEach(function (l) {
            inside.add(surface(5, 40, function (f, a) {
                a *= 6.2832; const x = l[1] + Math.cos(a) * f * (l[3] + 0.15), z = l[0] + Math.sin(a) * f * (l[3] + 0.15); return [x, l[2], z, x, z];
            }));
            /* It comes out of the wall high up and falls into the lake. */
            const side = Math.sign(l[1]);
            inside.add(surface(14, 6, function (f, k) {
                const y = l[2] + 6.2 * (1 - f), z = l[0] + (k - 0.5) * (0.25 + 1.7 * Math.sqrt(f) + f * 1.1) + 0.25 * Math.sin(f * 5), w = wallAt(field, side * 5, Math.max(y, l[2] + 0.6), z, side, 0);
                return [w.x - side * (0.10 + 0.22 * Math.sin(k * 3.14)), y, z, z * 1.6, f * 1.4 + 20];
            }));
            lightAt(l[1] * 0.9, l[2] + 1.6, l[0], 5.2);
        });
        let sparks = new THREE.BufferGeometry();
        const at = [], seeds = [], random = InselAdventure.NatureModels.textureTools.randomSource(77);
        for (let i = 0; i < 60; i++) {
            const l = plan.lava[i % 2], a = random() * 6.28, d = Math.sqrt(random()) * l[3] * 0.85; at.push(l[1] + Math.cos(a) * d, l[2], l[0] + Math.sin(a) * d); seeds.push(random(), random(), random());
        }
        sparks.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); sparks.setAttribute("aSeed", new THREE.Float32BufferAttribute(seeds, 3));
        sparks = new THREE.Points(sparks, new THREE.ShaderMaterial({ uniforms: { uTime: clock }, vertexShader: SPARK_VERTEX, fragmentShader: SPARK_FRAGMENT, transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
        sparks.frustumCulled = false; sparks.renderOrder = 6;
        inside.add(sparks);

        const bowls = Plan.BOWLS.map(function (b) {
            const y = field.floorLocal(b.x, b.z) + 1.08, p = field.toWorld(b.x, b.z), flame = InselAdventure.TorchFlame.create(THREE, { reducedMotion: o.reducedMotion });
            flame.mesh.position.set(b.x, y, b.z); flame.mesh.scale.setScalar(8); flame.mesh.visible = false;
            inside.add(flame.mesh);
            return { flame: flame, light: lightAt(b.x, y + 0.9, b.z, 2.4), find: { fire: b.id, relic: { id: "fire-" + b.id, stays: true, title: b.title }, x: p.x, y: place.h + y, z: p.z } };
        });

        /* The gate: one slab with the sun of fire. */
        const gate = o.cave.scene.until[FIRE], low = gate.y;
        inside.add(gate.group);
        const block = gate.obstacles[0], door = field.toWorld(0, Plan.GATE.z + 0.8);
        const gateFind = { fire: "gate", relic: { id: FIRE, stays: true, title: phrase("fireTemple.gateFire") }, x: door.x, y: place.h + low + 1.2, z: door.z };

        function open() {
            return o.log.has(FIRE);
        }
        function burns(i) {
            return open() || burning.indexOf(Plan.BOWLS[i].id) >= 0;
        }

        return {
            /** Bowl or gate within reach, like a find of the places; null when nothing is left to do. */
            nearest: function (x, y, z) {
                let best = null, bestD = 2.2;
                if (open()) {
                    return null;
                }
                bowls.forEach(function (b, i) {
                    const d = Math.hypot(b.find.x - x, b.find.z - z); if (d < bestD && Math.abs(b.find.y - y - 1) < 2 && !burns(i)) {
                        best = b.find; bestD = d;
                    }
                });
                return best || (Math.hypot(door.x - x, door.z - z) < 2.8 && Math.abs(gateFind.y - y - 1.2) < 2 ? gateFind : null);
            },
            /** Holds fire to a bowl; see TemplePlan.light for the answer. */
            light: function (id) {
                const next = Plan.light(burning, id);
                burning = next.burning;
                bowls.forEach(function (b) {
                    if (b.find.fire === id) {
                        b.flame.reset();
                    }
                });
                if (next.result === "open") {
                    o.log.add(FIRE);
                }
                return next.result;
            },
            /** The game starts anew: no bowl burns. */
            reset: function () {
                burning = [];
            },
            /** dt 0 or missing: nothing moves, but what is seen fits the state. */
            update: function (x, y, z, dt, within) {
                const list = field.obstacles, there = list.indexOf(block), wide = open() ? 1 : 0, embers = Atmosphere.embers;
                let k;
                if (opened !== wide) {
                    opened = Math.max(0, Math.min(1, opened + (wide ? (dt || 0) / 5 : -1))); gate.group.position.y = -3.05 * opened;
                }
                if (opened > 0.75) {
                    if (there >= 0) {
                        list.splice(there, 1);
                    }
                } else if (there < 0) {
                    list.push(block);
                }
                if (!within) {
                    embers.fill(0); return;
                }
                clock.value = (clock.value + (dt || 0) * (o.reducedMotion ? 0.3 : 1)) % 3600;
                bowls.forEach(function (b, i) {
                    b.light.on = b.flame.mesh.visible = burns(i);
                    if (b.light.on) {
                        b.light.flicker = b.flame.update(dt || 0, { power: 1, night: 1 });
                    }
                });
                lights.forEach(function (l) {
                    l.d = l.on ? Math.hypot(l.x - x, l.y - y, l.z - z) : 1e9;
                });
                const near = lights.slice().sort(function (a, b) {
                    return a.d - b.d;
                });
                for (k = 0; k < 3; k++) {
                    const l = near[k];
                    embers[k * 4] = l.x; embers[k * 4 + 1] = l.y; embers[k * 4 + 2] = l.z;
                    embers[k * 4 + 3] = l.on ? l.w * (l.flicker || 1 + (o.reducedMotion ? 0 : 0.05 * Math.sin(clock.value * 1.7 + k * 2))) : 0;
                }
                /* The shader stops at a first light without brightness. */
            }
        };
    }

    InselAdventure.FireTemple = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
