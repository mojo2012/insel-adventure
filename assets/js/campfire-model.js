/**
 * Insel Adventure - campfire fire.
 *
 * Layered procedural flames instead of solid cones: crossed shader
 * planes whose fragment noise rises, licks and tears the flame into
 * irregular tongues - white-yellow core, orange body, deep red
 * transparent edges - leaning with the weather wind. Around them a
 * glowing ember bed with coals, heat glow, rising sparks and smoke
 * that drifts downwind. The caller owns the light, the collider and
 * the stone ring with the logs (assets/models/campfire.glb); coals and
 * bed of embers are in assets/models/parts/embers.glb. This module is
 * only the fire itself and its animation.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /* Particle counts by quality; software rendering stays cheapest. */
    function qualityCounts(quality, software) {
        if (software || quality === "low") {
            return { sparks: 26, smoke: 12 };
        }
        if (quality === "medium") {
            return { sparks: 54, smoke: 22 };
        }
        return { sparks: 88, smoke: 34 };
    }

    const NOISE = [
        "float hash21(vec2 p) {",
        "  p = fract(p * vec2(234.34, 435.345));",
        "  p += dot(p, p + 34.23);",
        "  return fract(p.x * p.y);",
        "}",
        "float vnoise(vec2 p) {",
        "  vec2 i = floor(p), f = fract(p);",
        "  f = f * f * (3.0 - 2.0 * f);",
        "  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),",
        "             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);",
        "}",
        "float fbm(vec2 p) {",
        "  float v = 0.0, a = 0.55;",
        "  for (int i = 0; i < 3; i++) { v += a * vnoise(p); p = p * 2.13 + 17.7; a *= 0.5; }",
        "  return v;",
        "}"
    ].join("\n");

    const FLAME_VERTEX = [
        "attribute float aLayer;",
        "attribute float aPhase;",
        "uniform float uTime;",
        "uniform vec2 uWind;",
        "uniform float uRain;",
        "uniform float uFlicker;",
        "varying vec2 vUv;",
        "varying float vLayer;",
        "varying float vPhase;",
        "void main() {",
        "  vUv = uv; vLayer = aLayer; vPhase = aPhase;",
        "  vec3 p = position;",
        "  float bend = pow(uv.y, 1.7);",
        "  /* Flames stretch and shrink unevenly, never in one pulse. */",
        "  p.y *= (0.90 + 0.20 * uFlicker) * (1.0 - 0.16 * uRain);",
        "  float flutter = sin(uTime * 7.3 + aPhase * 17.0 + uv.y * 9.0) * 0.045",
        "    + sin(uTime * 13.7 + aPhase * 29.0 + uv.y * 15.0) * 0.026;",
        "  float gust = 0.72 + 0.28 * sin(uTime * 2.3 + aPhase * 6.0);",
        "  p.xz += (uWind * gust + vec2(flutter, flutter * 0.62)) * bend;",
        "  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);",
        "}"
    ].join("\n");

    const FLAME_FRAGMENT = [
        "uniform float uTime;",
        "uniform float uSeed;",
        "uniform float uGlow;",
        "uniform float uFlicker;",
        "varying vec2 vUv;",
        "varying float vLayer;",
        "varying float vPhase;",
        NOISE,
        "void main() {",
        "  float x = vUv.x * 2.0 - 1.0;",
        "  float y = vUv.y;",
        "  float t = uTime * (1.55 + vLayer * 0.4) + uSeed * 37.0 + vPhase * 11.0;",
        "  /* Noise scrolls upward: the flame body rises and tears. */",
        "  float rise = fbm(vec2(x * 2.4 + vPhase * 9.0, y * 3.2 - t * 1.9));",
        "  float rise2 = fbm(vec2(x * 5.2 - vPhase * 7.0, y * 6.0 - t * 3.2));",
        "  float warp = (rise - 0.5) * 0.9 * y + (rise2 - 0.5) * 0.30 * y;",
        "  float width = mix(1.28, 0.40, pow(y, 1.05)) * (0.82 + 0.40 * rise);",
        "  float d = abs(x + warp) / max(width, 0.001);",
        "  float body = smoothstep(1.28, 0.30, d);",
        "  /* Tongues: noise eats holes into the upper flame. */",
        "  float tongue = smoothstep(0.16, 0.62,",
        "    rise * 0.72 + rise2 * 0.38 + (1.0 - y) * 0.36);",
        "  float flame = body * tongue;",
        "  flame *= smoothstep(0.0, 0.10, y);",
        "  flame *= 1.0 - smoothstep(0.76, 1.02, y + (rise - 0.5) * 0.36);",
        "  float core = smoothstep(0.72, 0.0, d) * smoothstep(0.74, 0.05, y)",
        "    * (0.62 + 0.55 * rise2);",
        "  float heat = clamp(flame * 0.50 + core * 0.38 + vLayer * 0.08, 0.0, 1.05);",
        "  /* Deep red edges through orange to a white-yellow core. */",
        "  vec3 col = mix(vec3(0.42, 0.045, 0.008), vec3(0.96, 0.30, 0.025),",
        "    smoothstep(0.05, 0.45, heat));",
        "  col = mix(col, vec3(1.0, 0.68, 0.10), smoothstep(0.48, 0.84, heat));",
        "  col = mix(col, vec3(1.0, 0.90, 0.62), smoothstep(0.94, 1.18, heat));",
        "  float alpha = clamp(flame * (0.34 + vLayer * 0.20) + core * 0.26, 0.0, 1.0);",
        "  float intensity = uGlow * (0.74 + 0.32 * uFlicker);",
        "  gl_FragColor = vec4(col * alpha * intensity, alpha);",
        "#include <tonemapping_fragment>",
        "#include <colorspace_fragment>",
        "}"
    ].join("\n");

    const EMBER_FRAGMENT = [
        "uniform float uTime;",
        "uniform float uSeed;",
        "uniform float uEmber;",
        "varying vec2 vUv;",
        NOISE,
        "void main() {",
        "  vec2 c = vUv * 2.0 - 1.0;",
        "  float r = length(c);",
        "  float n = fbm(vUv * 9.0 + uSeed * 23.0);",
        "  float n2 = fbm(vUv * 22.0 - uSeed * 11.0);",
        "  /* Glowing cracks between dark charcoal lumps, breathing slowly. */",
        "  float crack = smoothstep(0.52, 0.80, n * 0.75 + n2 * 0.45);",
        "  float pulse = 0.72 + 0.28 * sin(uTime * 2.1 + uSeed * 40.0 + n * 11.0);",
        "  float glow = crack * pulse * uEmber * smoothstep(1.0, 0.45, r);",
        "  vec3 col = mix(vec3(0.030, 0.024, 0.020), vec3(0.55, 0.10, 0.015),",
        "    clamp(glow, 0.0, 1.0));",
        "  col = mix(col, vec3(1.0, 0.48, 0.08), clamp(glow - 0.55, 0.0, 1.0));",
        "  col = mix(col, vec3(1.0, 0.82, 0.38), clamp(glow - 0.95, 0.0, 1.0));",
        "  gl_FragColor = vec4(col, smoothstep(1.0, 0.82, r));",
        "#include <tonemapping_fragment>",
        "#include <colorspace_fragment>",
        "}"
    ].join("\n");

    const SPARK_VERTEX = [
        "attribute vec4 aSeed;",
        "uniform float uTime;",
        "uniform vec2 uWind;",
        "uniform float uPixelScale;",
        "varying float vLife;",
        "varying float vAlpha;",
        "void main() {",
        "  float life = fract(uTime * 0.20 * aSeed.y + aSeed.x);",
        "  vLife = life;",
        "  vec3 p = position;",
        "  p.y += life * (2.1 + aSeed.y * 1.4);",
        "  p.xz += vec2(sin(aSeed.z), cos(aSeed.z)) * life * life * 0.38;",
        "  p.xz += uWind * life * life * 2.6;",
        "  p.x += sin(uTime * 3.1 + aSeed.x * 40.0 + life * 9.0) * 0.06 * life;",
        "  p.z += cos(uTime * 2.7 + aSeed.x * 31.0 + life * 7.0) * 0.06 * life;",
        "  float twinkle = 0.55 + 0.45 * sin(uTime * 17.0 + aSeed.x * 83.0);",
        "  vAlpha = (1.0 - life) * smoothstep(0.0, 0.05, life) * twinkle;",
        "  vec4 mv = modelViewMatrix * vec4(p, 1.0);",
        "  gl_PointSize = clamp(aSeed.w * (1.0 - life * 0.65) * uPixelScale / max(-mv.z, 0.1), 1.0, 26.0);",
        "  gl_Position = projectionMatrix * mv;",
        "}"
    ].join("\n");

    const SPARK_FRAGMENT = [
        "uniform float uGlow;",
        "varying float vLife;",
        "varying float vAlpha;",
        "void main() {",
        "  float r = length(gl_PointCoord * 2.0 - 1.0);",
        "  float a = smoothstep(1.0, 0.1, r) * vAlpha;",
        "  if (a < 0.01) discard;",
        "  vec3 col = mix(vec3(1.0, 0.92, 0.66), vec3(0.98, 0.38, 0.05), vLife);",
        "  gl_FragColor = vec4(col * a * uGlow, a);",
        "#include <tonemapping_fragment>",
        "#include <colorspace_fragment>",
        "}"
    ].join("\n");

    const SMOKE_VERTEX = [
        "attribute vec4 aSeed;",
        "uniform float uTime;",
        "uniform vec2 uWind;",
        "uniform float uPixelScale;",
        "varying float vLife;",
        "varying float vSeed;",
        "void main() {",
        "  float life = fract(uTime * 0.052 * aSeed.y + aSeed.x);",
        "  vLife = life; vSeed = aSeed.x;",
        "  vec3 p = position;",
        "  p.y += 0.85 + life * 4.8;",
        "  p.xz += uWind * life * life * 7.5;",
        "  p.x += sin(uTime * 0.7 + aSeed.x * 40.0 + life * 6.0) * 0.45 * life;",
        "  p.z += cos(uTime * 0.6 + aSeed.x * 29.0 + life * 5.0) * 0.45 * life;",
        "  vec4 mv = modelViewMatrix * vec4(p, 1.0);",
        "  float size = aSeed.w * (0.55 + life * 2.5);",
        "  gl_PointSize = clamp(size * uPixelScale / max(-mv.z, 0.1), 2.0, 340.0);",
        "  gl_Position = projectionMatrix * mv;",
        "}"
    ].join("\n");

    const SMOKE_FRAGMENT = [
        "uniform float uTime;",
        "uniform float uNight;",
        "uniform float uSmoke;",
        "varying float vLife;",
        "varying float vSeed;",
        "void main() {",
        "  vec2 c = gl_PointCoord * 2.0 - 1.0;",
        "  float r = length(c);",
        "  /* Ragged puff edge instead of a clean disc. */",
        "  float ragged = 0.82 + 0.18 * sin(atan(c.y, c.x) * 5.0 + vSeed * 60.0 + uTime * 0.5);",
        "  float a = smoothstep(ragged, 0.15, r) * sin(3.14159 * vLife) * 0.10 * uSmoke;",
        "  if (a < 0.004) discard;",
        "  vec3 col = mix(vec3(0.60, 0.63, 0.66), vec3(0.15, 0.16, 0.19), uNight);",
        "  gl_FragColor = vec4(col, a);",
        "#include <tonemapping_fragment>",
        "#include <colorspace_fragment>",
        "}"
    ].join("\n");

    function mulberry(seed) {
        let a = Math.floor(Math.abs(seed || 1) * 100000) % 2147483647 || 1;
        return function () {
            a = (a * 48271) % 2147483647;
            return (a - 1) / 2147483646;
        };
    }

    /** Crossed flame planes: three outer, two brighter inner. */
    function flameGeometry(THREE) {
        const planes = [
            { angle: 0.0, width: 2.02, height: 1.84, base: 0.18, layer: 0 },
            { angle: Math.PI / 3, width: 1.90, height: 1.76, base: 0.20, layer: 0 },
            { angle: 2 * Math.PI / 3, width: 1.96, height: 1.80, base: 0.19, layer: 0 },
            { angle: Math.PI / 6, width: 1.06, height: 1.24, base: 0.26, layer: 1 },
            { angle: Math.PI / 2, width: 0.98, height: 1.16, base: 0.28, layer: 1 }
        ];
        const pos = [], uv = [], layer = [], phase = [], idx = [];
        planes.forEach(function (plane, i) {
            const dx = Math.cos(plane.angle), dz = Math.sin(plane.angle);
            const hw = plane.width / 2, at = pos.length / 3;
            [[-hw, 0], [hw, 0], [hw, 1], [-hw, 1]].forEach(function (corner) {
                pos.push(dx * corner[0],
                    plane.base + corner[1] * plane.height, dz * corner[0]);
                uv.push(corner[0] / plane.width + 0.5, corner[1]);
                layer.push(plane.layer);
                phase.push(i * 0.618 + plane.layer * 0.37);
            });
            idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
        });
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
        geo.setAttribute("aLayer", new THREE.Float32BufferAttribute(layer, 1));
        geo.setAttribute("aPhase", new THREE.Float32BufferAttribute(phase, 1));
        geo.setIndex(idx);
        geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 2.4);
        return geo;
    }

    function pointsGeometry(THREE, count, rand, spread, sizeMin, sizeMax) {
        const pos = new Float32Array(count * 3), seed = new Float32Array(count * 4);
        for (let i = 0; i < count; i++) {
            const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * spread;
            pos[i * 3] = Math.cos(a) * r;
            pos[i * 3 + 1] = 0.42 + rand() * 0.25;
            pos[i * 3 + 2] = Math.sin(a) * r;
            seed[i * 4] = rand();
            seed[i * 4 + 1] = 0.72 + rand() * 0.65;
            seed[i * 4 + 2] = rand() * Math.PI * 2;
            seed[i * 4 + 3] = sizeMin + rand() * (sizeMax - sizeMin);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
        geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2.6, 0), 7);
        return geo;
    }

    /**
     * options: { shapes, quality, software, seed, softTexture, reducedMotion, embers }
     * shapes: bed and coals, from parts/embers.
     * embers: the charred log ends of the model, they glow with the fire.
     * Returns { group, update(dt, env) -> flicker } with env
     * { wind: 0..1, windDir: {x, z}, night: 0..1, rain: 0..1,
     *   distance, pixelScale }.
     */
    function create(THREE, options) {
        options = options || {};
        const counts = qualityCounts(options.quality, options.software);
        const seed = options.seed == null ? Math.random() : options.seed;
        const rand = mulberry(seed * 7919 + 13);
        const group = new THREE.Group();
        let clock = rand() * 100;

        const uniforms = {
            uTime: { value: clock }, uSeed: { value: seed },
            uWind: { value: new THREE.Vector2(0.05, 0.03) },
            uRain: { value: 0 }, uFlicker: { value: 0.9 },
            uGlow: { value: 1.0 }, uEmber: { value: 1.0 },
            uNight: { value: 0 }, uSmoke: { value: 1.0 },
            uPixelScale: { value: 650 }
        };

        const flames = new THREE.Mesh(flameGeometry(THREE), new THREE.ShaderMaterial({
            uniforms: uniforms, vertexShader: FLAME_VERTEX,
            fragmentShader: FLAME_FRAGMENT, transparent: true,
            depthWrite: false, side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending, fog: false
        }));
        flames.renderOrder = 5;
        group.add(flames);

        /* Ember bed under the logs. */
        const emberBed = new THREE.Mesh(options.shapes.bed,
            new THREE.ShaderMaterial({
                uniforms: uniforms,
                vertexShader: "varying vec2 vUv; void main() { vUv = uv;" +
          " gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
                fragmentShader: EMBER_FRAGMENT, transparent: true,
                depthWrite: false, fog: false
            }));
        emberBed.renderOrder = 2;
        group.add(emberBed);

        /* Coals: dark lumps, some of them glowing; no two fires have them turned alike. */
        const coalMat = new THREE.MeshStandardMaterial({
            roughness: 1, metalness: 0, vertexColors: true,
            emissive: new THREE.Color(0xff4400), emissiveIntensity: 0.35
        });
        const coals = new THREE.Mesh(options.shapes.coals, coalMat);
        coals.rotation.y = rand() * Math.PI * 2;
        coals.castShadow = true;
        group.add(coals);

        /* The charred ends of the logs glow with the fire. */
        let charMat = null;
        if (options.embers) {
            options.embers.traverse(function (o) {
                if (o.isMesh) {
                    o.material = charMat = charMat || o.material.clone();
                }
            });
        }

        /* Heat glow around the flames and warm light pool on the ground. */
        let glow = null, groundGlow = null;
        if (options.softTexture) {
            glow = new THREE.Sprite(new THREE.SpriteMaterial({
                map: options.softTexture, color: 0xff7a26, transparent: true,
                opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending
            }));
            glow.position.y = 1.0;
            glow.scale.set(3.1, 2.5, 1);
            glow.renderOrder = 4;
            group.add(glow);
            groundGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4),
                new THREE.MeshBasicMaterial({
                    map: options.softTexture, color: 0xff6a1e, transparent: true,
                    opacity: 0.10, depthWrite: false, blending: THREE.AdditiveBlending
                }));
            groundGlow.rotation.x = -Math.PI / 2;
            groundGlow.position.y = 0.07;
            groundGlow.renderOrder = 3;
            group.add(groundGlow);
        }

        const sparks = new THREE.Points(
            pointsGeometry(THREE, counts.sparks, rand, 0.42, 0.035, 0.075),
            new THREE.ShaderMaterial({
                uniforms: uniforms, vertexShader: SPARK_VERTEX,
                fragmentShader: SPARK_FRAGMENT, transparent: true,
                depthWrite: false, blending: THREE.AdditiveBlending, fog: false
            }));
        sparks.renderOrder = 6;
        group.add(sparks);

        const smoke = new THREE.Points(
            pointsGeometry(THREE, counts.smoke, rand, 0.42, 0.8, 1.25),
            new THREE.ShaderMaterial({
                uniforms: uniforms, vertexShader: SMOKE_VERTEX,
                fragmentShader: SMOKE_FRAGMENT, transparent: true,
                depthWrite: false, fog: false
            }));
        smoke.renderOrder = 7;
        group.add(smoke);

        const speed = options.reducedMotion ? 0.4 : 1;
        return {
            group: group,
            /** Advance the fire; returns the flicker for the point light. */
            update: function (dt, env) {
                env = env || {};
                clock += dt * speed;
                const night = Math.max(0, Math.min(1, env.night || 0));
                const rain = Math.max(0, Math.min(1, env.rain || 0));
                const wind = Math.max(0, Math.min(1, env.wind == null ? 0.2 : env.wind));
                const dir = env.windDir || { x: 0.87, z: 0.49 };
                let flicker = 0.88
          + Math.sin(clock * 11.3 + seed * 40) * 0.085
          + Math.sin(clock * 23.7 + seed * 71) * 0.055
          + Math.sin(clock * 5.1 + seed * 23) * 0.045
          + Math.sin(clock * 31.0 + seed * 97) * rain * 0.05;
                flicker = Math.max(0.68, Math.min(1.14, flicker));
                uniforms.uTime.value = clock;
                uniforms.uFlicker.value = flicker;
                uniforms.uRain.value = rain;
                uniforms.uNight.value = night;
                /* Visible by day, stronger at night; rain dulls it a little. */
                uniforms.uGlow.value = (0.92 + night * 0.42) * (1 - rain * 0.18);
                uniforms.uEmber.value = (0.82 + night * 0.55) * flicker;
                uniforms.uSmoke.value = (1 - night * 0.45) * (1 - rain * 0.35);
                uniforms.uWind.value.set(
                    dir.x * (0.05 + wind * 0.44), dir.z * (0.05 + wind * 0.44));
                if (env.pixelScale) {
                    uniforms.uPixelScale.value = env.pixelScale;
                }
                coalMat.emissiveIntensity = (0.22 + night * 0.5) * flicker;
                if (charMat) {
                    charMat.emissiveIntensity = (0.30 + night * 0.75) * flicker;
                }
                if (glow) {
                    glow.material.opacity = (0.09 + night * 0.17) * flicker;
                }
                if (groundGlow) {
                    groundGlow.material.opacity = (0.055 + night * 0.12) * flicker;
                }
                const distance = env.distance == null ? 0 : env.distance;
                sparks.visible = smoke.visible = distance < 78;
                if (glow) {
                    glow.visible = distance < 150;
                }
                return flicker;
            }
        };
    }

    InselAdventure.CampfireModel = {
        create: create,
        qualityCounts: qualityCounts,
        FLAME_VERTEX: FLAME_VERTEX,
        FLAME_FRAGMENT: FLAME_FRAGMENT
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.CampfireModel;
    }
})(typeof window !== "undefined" ? window : globalThis);
