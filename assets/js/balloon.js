/**
 * Insel Adventure - the "Aurora", a hot-air balloon caught in a tree.
 *
 * An old oak holds the torn, half empty envelope; the basket hangs from it
 * over the clearing, and part of its load lies below. The wind of the game
 * drags cloth, net and basket about and lets loose cloth flutter.
 * The parts are in assets/scenes/balloon.glb, in the frame of the place: the tree stands in the
 * middle, the open side is z > 0, heights from the ground. Metres.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const MathUtils = InselAdventure.MathUtils, mix = MathUtils.lerp, smooth = MathUtils.smooth;

    /* ---------- Envelope: s runs from the crown to the mouth, a around ---------- */
    const TOP = [-0.5, 22.4, 2.4], MOUTH = [0.7, 9.0, 6.0], WIDE = 5.7, GORES = 16, RING = [0.8, 7.5, 6.2];
    function around(a, b) {
        return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    }
    /** How far the cloth has fallen in at a point: 0 full, 1 limp. */
    function limp(s, a) {
        return Math.min(1, 0.95 * smooth(1.25, 0.2, around(a, 0.55)) * smooth(0.02, 0.2, s) * smooth(0.95, 0.5, s) + 0.55 * smooth(0.9, 0.1, around(a, 3.6)) + 0.3 * smooth(0.55, 0.9, s));
    }
    function envelopePoint(s, a) {
        const full = s < 0.38 ? Math.sqrt(Math.max(0, 1 - Math.pow((0.38 - s) / 0.38, 2))) : mix(1, 0.13, Math.pow(smooth(0.30, 1.04, s), 0.95));
        const l = limp(s, a), gore = Math.abs(Math.sin(a * GORES / 2));
        const r = WIDE * full * (0.97 + 0.045 * gore - 0.42 * l + l * (0.075 * Math.sin(a * 11 + s * 5) + 0.05 * Math.sin(a * 23 - s * 9)) + 0.015 * Math.sin(s * 40 + a * 3) * l);
        const sag = l * full * 1.1;
        return [mix(TOP[0], MOUTH[0], s) + Math.sin(a) * r, mix(TOP[1], MOUTH[1], s) - sag + Math.cos(a) * r * 0.16, mix(TOP[2], MOUTH[2], s) + Math.cos(a) * r * 0.94];
    }
    /* ---------- Wind ---------- */
    /**
     * How a point moves: [share of the drag at the ring, looseness of the cloth
     * for flutter]. Told from the place alone, so that net and cloth move alike.
     */
    function give(x, y, z) {
        const s = MathUtils.clamp((TOP[1] - y) / (TOP[1] - MOUTH[1]), 0, 1), a = Math.atan2(x - mix(TOP[0], MOUTH[0], s), z - mix(TOP[2], MOUTH[2], s));
        return [Math.pow(MathUtils.clamp((TOP[1] - y) / (TOP[1] - RING[1]), 0, 1), 1.4), smooth(0.02, 0.2, s) * smooth(1, 0.86, s) * (0.25 + 0.75 * limp(s, a))];
    }
    /**
     * The drag of the wind on the ring and the swing of the basket below it, as
     * two damped springs. blow: 0 calm .. 1.6 gust of a storm; x, z: where to.
     */
    class Swing {
        constructor() {
            this.time = 0; this.drag = [0, 0]; this.speed = [0, 0]; this.angle = [0, 0]; this.turn = [0, 0];
        }
        step(dt, blow, x, z) {
            for (let left = Math.min(dt, 0.25); left > 0; left -= 0.03) {
                this.small(Math.min(left, 0.03), blow, x, z);
            }
        }
        small(dt, blow, x, z) {
            const t = this.time += dt, puff = blow * (0.62 + 0.30 * Math.sin(t * 0.83 + 1.3 * Math.sin(t * 0.31)) + 0.16 * Math.sin(t * 2.1)), across = blow * 0.30 * Math.sin(t * 0.67 + 0.8 * Math.sin(t * 0.23));
            const push = [puff * x - across * z, puff * z + across * x];
            for (let i = 0; i < 2; i++) {
                const pull = 2.6 * (0.62 * push[i] - this.drag[i]) - 0.9 * this.speed[i];
                this.speed[i] += pull * dt; this.drag[i] += this.speed[i] * dt;
                /* The basket hangs back when the ring is dragged on. */
                this.turn[i] += (2.2 * (0.20 * push[i] + 0.010 * Math.sin(t * (1.05 + i * 0.2)) - this.angle[i]) - 0.42 * this.turn[i] - 0.16 * pull) * dt;
                this.angle[i] += this.turn[i] * dt;
            }
        }
    }
    /** Lets a material follow the wind; attribute sway: drag, flutter, flapping. */
    function windy(material, wind) {
        const before = material.onBeforeCompile;
        material.onBeforeCompile = function (shader, renderer) {
            before.call(material, shader, renderer);
            Object.keys(wind).forEach(function (name) {
                shader.uniforms[name] = wind[name];
            });
            shader.vertexShader = shader.vertexShader.replace("#include <common>", [
                "#include <common>",
                "attribute vec3 sway; uniform vec4 uDrag; uniform vec2 uBlow;   // drag x, z, wind direction x, z; strength, time",
                "vec3 balloonOut(vec3 p) { float s = clamp((" + TOP[1].toFixed(1) + " - p.y) / " + (TOP[1] - MOUTH[1]).toFixed(1) + ", 0.0, 1.0);",
                "  return normalize(vec3(p.x - mix(" + TOP[0].toFixed(1) + ", " + MOUTH[0].toFixed(1) + ", s), 0.35, p.z - mix(" + TOP[2].toFixed(1) + ", " + MOUTH[2].toFixed(1) + ", s))); }",
                "vec2 balloonWave(vec3 p) { float a = p.x * 1.1 + p.y * 1.5 - p.z * 0.9 + uBlow.y * 3.1, b = p.y * 2.7 - p.x * 2.1 + p.z * 1.7 + uBlow.y * 5.7;",
                "  return vec2(0.65 * sin(a) + 0.35 * sin(b), 0.65 * 1.5 * cos(a) + 0.35 * 2.7 * cos(b)); }"
            ].join("\n")).replace("#include <beginnormal_vertex>", [
                "#include <beginnormal_vertex>",
                "objectNormal = normalize(objectNormal - vec3(0.0, 1.0, 0.0) * dot(objectNormal, balloonOut(position)) * balloonWave(position).y * sway.y * uBlow.x * 0.17);"
            ].join("\n")).replace("#include <begin_vertex>", [
                "#include <begin_vertex>",
                "transformed.xz += uDrag.xy * sway.x;",
                "transformed += balloonOut(position) * balloonWave(position).x * sway.y * uBlow.x * 0.17;",
                "/* Shreds: blown out to the side, flapping at the free end. */",
                "float flap = sway.z * (0.55 * uBlow.x + 0.16 * uBlow.x * sin(uBlow.y * 7.0 + position.x * 2.0 - sway.z * 2.6) + 0.03 * sin(uBlow.y * 1.7 + position.x));",
                "transformed += vec3(uDrag.z * flap, abs(flap) * 0.38, uDrag.w * flap) + vec3(-uDrag.w, 0.0, uDrag.z) * sway.z * uBlow.x * 0.16 * sin(uBlow.y * 5.3 + position.z * 1.7 - sway.z * 2.0);"
            ].join("\n"));
        };
        material.customProgramCacheKey = function () {
            return "balloon-wind";
        };
        return material;
    }
    /** Mesh in the wind; way(x, y, z, vertex) gives drag, flutter and flapping. */
    function moving(site, geometry, material, wind, way) {
        const THREE = site.THREE, p = geometry.attributes.position, sway = [];
        for (let i = 0; i < p.count; i++) {
            const w = way(p.getX(i), p.getY(i), p.getZ(i), i); sway.push(w[0], w[1], w[2] || 0);
        }
        geometry.setAttribute("sway", new THREE.Float32BufferAttribute(sway, 3));
        const mesh = new THREE.Mesh(geometry, windy(material, wind));
        /* The shadow moves along, or the cloth would shade itself. */
        mesh.customDepthMaterial = windy(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), wind);
        mesh.castShadow = mesh.receiveShadow = true;
        geometry.computeBoundingSphere(); geometry.boundingSphere.radius += 3;
        return mesh;
    }

    /** Torn open by a limb, with ragged edges: below 0 there is no cloth. */
    function cloth(s, a) {
        const x = (Math.atan2(Math.sin(a + 0.62), Math.cos(a + 0.62))) / 0.30, y = (s - 0.40) / 0.17, rag = 0.32 * Math.sin(a * 47 + s * 21) + 0.22 * Math.sin(s * 83 - a * 13);
        return Math.min(x * x + y * y - 0.75 - rag, Math.max((around(a, 2.4) - 0.09 - 0.03 * Math.sin(s * 70)) * 9, 0.3 - s, s - 0.7) * 3);
    }
    function torn(s, a) {
        return cloth(s, a) < 0;
    }
    /** The fourth part of the colour cuts the tear smoothly out of the cloth; uv: around, down. */
    function tear(THREE, geometry) {
        const from = geometry.attributes.color, uv = geometry.attributes.uv, colours = new Float32Array(from.count * 4);
        for (let i = 0; i < from.count; i++) {
            colours.set([from.getX(i), from.getY(i), from.getZ(i), MathUtils.clamp(0.5 + cloth(uv.getY(i), uv.getX(i) * 6.28319) * 1.6, 0, 1)], i * 4);
        }
        geometry.setAttribute("color", new THREE.BufferAttribute(colours, 4));
    }

    /* ---------- The oak: limbs [from height, to x, y, z, thickness], crown [x, y, z, radius] ---------- */
    const LIMBS = [[8.0, -6.6, 13.2, -1.2, 5.2], [9.2, 6.8, 14.4, -1.6, 5.4], [10.4, 0.6, 15.4, -6.6, 5.0], [11.5, -4.6, 18.6, 3.2, 4.4], [12.4, 4.6, 19.6, 2.6, 4.4], [14.5, -2.6, 23.4, 1.6, 3.8], [15.5, 2.4, 24.0, -2.2, 3.6], [6.2, 5.2, 8.6, 2.2, 2.6]];
    const CROWN = [[-7.0, 14.6, -2.0, 4.4], [7.2, 15.6, -2.4, 4.6], [0.4, 16.8, -7.2, 5.0], [-5.8, 20.0, -2.6, 4.2], [5.8, 21.0, -1.8, 4.3], [-0.8, 23.4, -3.6, 5.0], [-3.4, 24.6, 1.0, 2.3], [3.8, 24.4, 0.6, 2.4], [6.6, 9.4, 2.6, 1.5]];
    function oak(site) {
        const THREE = site.THREE, tree = site.tree, bark = new THREE.MeshStandardMaterial({ map: tree.bark.clone(), color: 0xa08a70, roughness: 1 }), high = 19;
        bark.map.repeat.set(3, 6); bark.map.needsUpdate = true;
        function add(geometry, material) {
            const m = new THREE.Mesh(geometry, material); m.castShadow = m.receiveShadow = true; site.root.add(m); return m;
        }
        const trunk = add(tree.geo.trunk, bark), up = new THREE.Vector3(0, 1, 0);
        trunk.scale.set(5.2, high, 5.2); trunk.position.set(0, site.ground(0, 0) - 0.3, 0);
        LIMBS.forEach(function (l) {
            const f = l[0] / high, from = new THREE.Vector3(0.06 * 5.2 * f * f, l[0], 0), way = new THREE.Vector3(l[1], l[2], l[3]).sub(from), limb = add(tree.geo.branch, bark);
            limb.position.copy(from); limb.scale.set(l[4], way.length(), l[4]); limb.quaternion.setFromUnitVectors(up, way.normalize());
        });
        /* Instances: only those sway like the crowns of the other trees. */
        const leaves = tree.wind(tree.leaves(0xffffff), 0.030, 1.0), tints = [0xc4d99a, 0xb4cc8a, 0xd0dca0], at = new THREE.Object3D();
        [true, false].forEach(function (big) {
            const list = CROWN.filter(function (c) {
                return (c[3] > 3 && !site.low) === big;
            });
            if (!list.length) {
                return;
            }
            const crown = new THREE.InstancedMesh(big ? tree.geo.canopyBig : tree.geo.canopy, leaves, list.length);
            list.forEach(function (c, n) {
                const i = CROWN.indexOf(c);
                at.position.set(c[0], c[1], c[2]); at.scale.set(c[3], c[3] * 0.80, c[3]); at.rotation.set(0.3 * Math.sin(i * 5), i * 2.1, 0.3 * Math.cos(i * 3)); at.updateMatrix();
                crown.setMatrixAt(n, at.matrix); crown.setColorAt(n, new THREE.Color(tints[i % 3]));
            });
            crown.castShadow = crown.receiveShadow = true; crown.computeBoundingSphere(); site.root.add(crown);
        });
    }

    /* ---------- The whole ---------- */
    /** Hangs the parts of the file of the place (assets/scenes/balloon.glb) into the oak and lets the wind at them. */
    function hang(site) {
        const THREE = site.THREE, parts = site.scene.parts, swing = new Swing(), place = site.place, basket = new THREE.Group();
        const wind = { uDrag: { value: new THREE.Vector4(0, 0, 1, 0) }, uBlow: { value: new THREE.Vector2(0, 0) } };
        /* Free of tall grass, so that the finds are seen. */
        site.glade = [0.6, 6.8, 5.0];
        oak(site);
        function blown(name, way) {
            const levels = [parts[name].group, parts[name].far].map(function (group) {
                const mesh = group.children[0], material = mesh.material.clone();
                if (name === "envelope") {
                    tear(THREE, mesh.geometry); material.alphaTest = 0.5;
                }
                return moving(site, mesh.geometry, material, wind, way(mesh.geometry));
            });
            site.root.add(site.levels(levels[0], levels[1]));
        }
        blown("envelope", function () {
            return give;
        });
        blown("net", function () {
            return give;
        });
        /* Shreds in the branches: how far a corner is from where it hangs is in its uv. */
        blown("shreds", function (g) {
            return function (_x, _y, _z, i) {
                return [0, 0, g.attributes.uv.getX(i)];
            };
        });
        /* The anchor rope over a limb, down to the grapnel in the roots. */
        blown("line", function () {
            return function (x, y) {
                return [y < 7 ? 0 : smooth(4.4, 0.8, x), 0];
            };
        });

        /* The basket hangs from the ring and swings with it. */
        [parts.basket.group, parts.basket.far].forEach(function (g) {
            g.position.set(0, 0, 0); g.quaternion.identity();
        });
        basket.add(site.levels(parts.basket.group, parts.basket.far));
        basket.traverse(function (/** @type {any} */ m) {
            m.castShadow = m.receiveShadow = true;
        });
        site.root.add(basket);
        /** blow: strength of the wind; dx, dz: where it blows to in the world. */
        site.sway = function (dt, blow, dx, dz) {
            const x = dx * place.uz - dz * place.ux, z = dx * place.ux + dz * place.uz;
            swing.step(dt, blow, x, z);
            wind.uDrag.value.set(swing.drag[0], swing.drag[1], x, z);
            /* The waves run on their own clock: a change of strength must not make them jump. */
            wind.uBlow.value.set(0.12 + blow * 0.85, wind.uBlow.value.y + dt * (0.45 + blow * 0.75));
            basket.position.set(RING[0] + swing.drag[0], RING[1], RING[2] + swing.drag[1]);
            basket.rotation.set(0.05 - swing.angle[1], 0.25 + 0.05 * Math.sin(swing.time * 0.41) * (1 + 2 * blow), 0.13 + swing.angle[0], "ZXY");
        };
    }

    InselAdventure.Balloon = { hang: hang, envelopePoint: envelopePoint, torn: torn, give: give, Swing: Swing, FLOOR: RING[1] - 4.95 };
})(typeof window !== "undefined" ? window : globalThis);
