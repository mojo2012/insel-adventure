/**
 * Insel Adventure - the flame of the torch.
 *
 * One upright picture that always faces the camera, painted by a shader:
 * noise streams upwards through a drop shape, so tongues lick, tear off and
 * die away - pale yellow inside, orange around it, dark red at the edges.
 * It covers what is behind it, so it still looks like fire in daylight. The
 * flame trails behind a moving hand and leans with the wind; a warm halo
 * and a few sparks belong to the same mesh, so all of it is one draw call.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    const HALO = 0, FLAME = 1, SPARK = 2, SPARKS = 9;

    const VERTEX = [
        "attribute vec2 aPart;",   // kind, seed
        "uniform float uTime, uPower;",
        "uniform vec3 uLean;",
        "varying vec2 vUv;",
        "varying vec2 vPart;",
        "varying float vLife;",
        "void main() {",
        "  vUv = uv; vPart = aPart; vLife = 0.0;",
        "  vec3 foot = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;",
        "  vec3 view = normalize(cameraPosition - foot);",
        "  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);",
        "  /* Seen from above it stands up a little, or it would shrink to a dot. */",
        "  vec3 up = normalize(vec3(0.0, 1.0, 0.0) + camUp * 0.35);",
        "  vec3 side = normalize(cross(up, view));",
        "  vec3 p = foot + view * 0.045;",
        "  if (aPart.x < 0.5) p += (side * position.x + camUp * position.y) * (0.6 + 0.4 * uPower) + up * 0.12;",
        "  else if (aPart.x < 1.5) {",
        "    float bend = uv.y * uv.y;",
        "    float sway = sin(uTime * 5.1 - uv.y * 4.0) * 0.018 + sin(uTime * 8.7 - uv.y * 7.0) * 0.011;",
        "    p += side * (position.x + sway * bend * 2.0) + up * position.y * uPower;",
        "    p += uLean * bend * uPower;",
        "  } else {",
        "    float life = fract(uTime * (0.55 + 0.5 * fract(aPart.y * 7.3)) + aPart.y);",
        "    float turn = aPart.y * 41.0 + floor(uTime * 0.6 + aPart.y) * 2.4;",
        "    vLife = life;",
        "    p += up * (0.10 + life * (0.45 + 0.35 * fract(aPart.y * 3.7)));",
        "    p += side * (sin(turn) * 0.13 * life + sin(uTime * 6.0 + turn) * 0.018) + uLean * life * 1.5;",
        "    p += (side * position.x + camUp * position.y) * (1.0 - life * 0.6);",
        "  }",
        "  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);",
        "}"
    ].join("\n");

    const FRAGMENT = [
        "uniform float uTime, uPower, uGlow;",
        "varying vec2 vUv;",
        "varying vec2 vPart;",
        "varying float vLife;",
        "float hash21(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }",
        "float vnoise(vec2 p) {",
        "  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);",
        "  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);",
        "}",
        "void main() {",
        "  float x = vUv.x * 2.0 - 1.0, y = vUv.y;",
        "  vec4 look;",
        "  if (vPart.x < 0.5) {",
        "    float r = length(vec2(x, y * 2.0 - 1.0));",
        "    float a = pow(max(0.0, 1.0 - r), 2.4);",
        "    look = vec4(vec3(1.0, 0.40, 0.10) * a * uGlow, 0.0);",
        "  } else if (vPart.x < 1.5) {",
        "    float t = mod(uTime, 512.0);",
        "    float broad = vnoise(vec2(x * 1.3 + 3.0, y * 2.4 - t * 2.1));",
        "    float fine = vnoise(vec2(x * 3.1 + 9.0, y * 5.2 - t * 4.0)) * 0.65 + vnoise(vec2(x * 6.5, y * 10.0 - t * 6.3)) * 0.35;",
        "    /* The higher, the more the rising air throws it about. */",
        "    float at = x + ((broad - 0.5) * 1.5 + (fine - 0.5) * 0.9) * (0.12 + y);",
        "    float wide = 0.60 * pow(smoothstep(-0.10, 0.26, y), 0.7) * pow(max(0.0, 1.0 - y), 0.62) + 0.02;",
        "    float inside = 1.0 - abs(at) / wide;",
        "    inside -= smoothstep(0.25, 1.0, y) * (0.05 + fine * 1.5);",
        "    float body = smoothstep(0.0, 0.34, inside) * smoothstep(0.0, 0.05, y);",
        "    float heat = clamp(inside * 1.15 + 0.16 - y * 0.75 + (fine - 0.5) * 0.85, 0.0, 1.0);",
        "    vec3 col = mix(vec3(0.62, 0.07, 0.01), vec3(1.0, 0.20, 0.012), smoothstep(0.0, 0.30, heat));",
        "    col = mix(col, vec3(1.0, 0.40, 0.035), smoothstep(0.24, 0.55, heat));",
        "    col = mix(col, vec3(1.0, 0.68, 0.20), smoothstep(0.55, 1.0, heat));",
        "    float alpha = body * (0.50 + 0.45 * smoothstep(0.05, 0.6, heat));",
        "    look = vec4(col * body * (0.62 + 0.36 * heat), alpha);",
        "  } else {",
        "    float r = length(vec2(x, y * 2.0 - 1.0));",
        "    float a = smoothstep(1.0, 0.1, r) * smoothstep(0.0, 0.1, vLife) * (1.0 - vLife) * uPower;",
        "    look = vec4(mix(vec3(1.0, 0.80, 0.40), vec3(1.0, 0.30, 0.04), vLife) * a * 1.4, 0.0);",
        "  }",
        "  gl_FragColor = look;",
        "#include <tonemapping_fragment>",
        "#include <colorspace_fragment>",
        "}"
    ].join("\n");

    /** Halo, flame (in slices, so that it can bend) and sparks. */
    function flameGeometry(THREE) {
        const pos = [], uv = [], part = [], index = [];
        function sheet(width, low, high, slices, kind, seed) {
            for (let i = 0; i <= slices; i++) {
                [0, 1].forEach(function (u) {
                    pos.push((u - 0.5) * width, low + (high - low) * i / slices, 0);
                    uv.push(u, i / slices); part.push(kind, seed);
                    if (i && u) {
                        const c = pos.length / 3 - 1; index.push(c - 3, c - 2, c, c - 3, c, c - 1);
                    }
                });
            }
        }
        sheet(1.0, -0.5, 0.5, 1, HALO, 0);
        sheet(0.34, -0.06, 0.46, 10, FLAME, 0);
        for (let s = 0; s < SPARKS; s++) {
            sheet(0.013, -0.0065, 0.0065, 1, SPARK, (s * 0.618 + 0.13) % 1);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
        g.setAttribute("aPart", new THREE.Float32BufferAttribute(part, 2));
        g.setIndex(index);
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.3, 0), 1.2);
        return g;
    }

    /** How far the tip trails: against the way of the hand, and with the wind. */
    function leanTowards(lean, vx, vy, vz, windX, windZ, dt) {
        let x = windX - vx * 0.045, z = windZ - vz * 0.045;
        const y = -vy * 0.02;
        const far = Math.hypot(x, z), most = 0.24, k = 1 - Math.exp(-dt * 9);
        if (far > most) {
            x *= most / far; z *= most / far;
        }
        lean.x += (x - lean.x) * k; lean.z += (z - lean.z) * k;
        lean.y += (Math.max(-0.08, Math.min(0.08, y)) - Math.hypot(x, z) * 0.35 - lean.y) * k;
        return lean;
    }

    /** Uneven like fire: 0.8 to 1.1. */
    function flickerAt(time) {
        return 0.95 + 0.06 * Math.sin(time * 11.3) + 0.04 * Math.sin(time * 23.7 + 1) + 0.05 * Math.sin(time * 4.3 + 2) * Math.sin(time * 7.9);
    }

    /** Returns { mesh, update(dt, env) -> flicker }; env: { power 0..1, night 0..1, windX, windZ }. */
    function create(THREE, options) {
        const speed = options && options.reducedMotion ? 0.35 : 1;
        let clock = 0;
        const uniforms = { uTime: { value: 0 }, uPower: { value: 1 }, uGlow: { value: 0.2 }, uLean: { value: new THREE.Vector3() } };
        const mesh = new THREE.Mesh(flameGeometry(THREE), new THREE.ShaderMaterial({
            uniforms: uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
            /* Light is added, and the flame also covers what is behind it. */
            blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
        }));
        mesh.renderOrder = 6;
        const here = new THREE.Vector3();
        let last = null;
        return {
            mesh: mesh,
            /** Just lit: it does not trail from where the last one went out. */
            reset: function () {
                last = null; uniforms.uLean.value.set(0, 0, 0);
            },
            update: function (dt, env) {
                clock += dt * speed;
                const flicker = speed < 1 ? 1 : flickerAt(clock);
                mesh.getWorldPosition(here);
                if (dt > 0) {
                    if (!last || last.distanceTo(here) > 3) {
                        last = here.clone();
                    }
                    leanTowards(uniforms.uLean.value, (here.x - last.x) / dt, (here.y - last.y) / dt, (here.z - last.z) / dt, env.windX || 0, env.windZ || 0, dt);
                    last.copy(here);
                }
                uniforms.uTime.value = clock;
                uniforms.uPower.value = env.power * (0.92 + 0.10 * flicker);
                uniforms.uGlow.value = (0.10 + 0.26 * (env.night || 0)) * flicker * env.power;
                return flicker;
            }
        };
    }

    InselAdventure.TorchFlame = { create: create, leanTowards: leanTowards, flickerAt: flickerAt };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.TorchFlame;
    }
})(typeof window !== "undefined" ? window : globalThis);
