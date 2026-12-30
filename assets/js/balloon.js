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
    if (typeof require === "function" && !InselAdventure.GameData.balloon) {
        require("./data/balloon.js");
    }
    const RULE = InselAdventure.GameData.balloon, MathUtils = InselAdventure.MathUtils, mix = MathUtils.lerp;
    /** On the way [none, full], starting and ending gently. @param {number[]} range @param {number} value @returns {number} */
    function eased(range, value) {
        return MathUtils.smooth(range[0], range[1], value);
    }
    /** A wave [how much, how often], shifted by some radians. @param {number[]} one @param {number} t @param {number} [shift] */
    function wave(one, t, shift = 0) {
        return one[0] * Math.sin(t * one[1] + shift);
    }

    /* ---------- Envelope: s runs from the crown to the mouth, a around ---------- */
    const TOP = RULE.top, MOUTH = RULE.mouth, RING = RULE.ring;
    function around(a, b) {
        return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    }
    /** How far the cloth has fallen in at a point: 0 full, 1 limp. */
    function limp(s, a) {
        const { dents: [big, small], mouth } = RULE.limp;
        return Math.min(1, big.by * eased(big.edges, around(a, big.around)) * eased(big.begins, s) * eased(big.ends, s) + small.by * eased(small.edges, around(a, small.around)) + mouth.by * eased(mouth.down, s));
    }
    function envelopePoint(s, a) {
        const { radius, gores, wide, narrow, always, gore: bulge, limp: lost, sinks, lean, deep, folds: [first, second, fine] } = RULE.envelope;
        const full = s < wide ? Math.sqrt(Math.max(0, 1 - Math.pow((wide - s) / wide, 2))) : mix(1, narrow.left, Math.pow(eased([narrow.from, narrow.to], s), narrow.power));
        const l = limp(s, a), gore = Math.abs(Math.sin(a * gores / 2));
        const r = radius * full * (always + bulge * gore - lost * l + l * (first[0] * Math.sin(a * first[1] + s * first[2]) + second[0] * Math.sin(a * second[1] + s * second[2])) + fine[0] * Math.sin(s * fine[2] + a * fine[1]) * l);
        const sag = l * full * sinks;
        return [mix(TOP[0], MOUTH[0], s) + Math.sin(a) * r, mix(TOP[1], MOUTH[1], s) - sag + Math.cos(a) * r * lean, mix(TOP[2], MOUTH[2], s) + Math.cos(a) * r * deep];
    }
    /* ---------- Wind ---------- */
    /**
     * How a point moves: [share of the drag at the ring, looseness of the cloth
     * for flutter]. Told from the place alone, so that net and cloth move alike.
     */
    function give(x, y, z) {
        const s = MathUtils.clamp((TOP[1] - y) / (TOP[1] - MOUTH[1]), 0, 1), a = Math.atan2(x - mix(TOP[0], MOUTH[0], s), z - mix(TOP[2], MOUTH[2], s));
        const { drag, flutter: { top, mouth, least } } = RULE.give;
        return [Math.pow(MathUtils.clamp((TOP[1] - y) / (TOP[1] - RING[1]), 0, 1), drag), eased(top, s) * eased(mouth, s) * (least + (1 - least) * limp(s, a))];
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
            for (let left = Math.min(dt, RULE.steps.longest); left > 0; left -= RULE.steps.each) {
                this.small(Math.min(left, RULE.steps.each), blow, x, z);
            }
        }
        small(dt, blow, x, z) {
            const { wind: { always, waves, wanders, across: side }, drag, swing } = RULE;
            const t = this.time += dt, puff = blow * (always + wave(waves[0], t, wave(wanders, t)) + wave(waves[1], t)), across = blow * wave([side.by, side.often], t, wave(side.wanders, t));
            const push = [puff * x - across * z, puff * z + across * x];
            for (let i = 0; i < 2; i++) {
                const pull = drag.stiff * (drag.gives * push[i] - this.drag[i]) - drag.calms * this.speed[i];
                this.speed[i] += pull * dt; this.drag[i] += this.speed[i] * dt;
                /* The basket hangs back when the ring is dragged on. */
                this.turn[i] += (swing.stiff * (swing.gives * push[i] + swing.idle.by * Math.sin(t * (swing.idle.often + i * swing.idle.more)) - this.angle[i]) - swing.calms * this.turn[i] - swing.hangsBack * pull) * dt;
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
    const XYZ = 3, RGBA = 4;   // numbers of a point and of a colour
    /** Mesh in the wind; way(x, y, z, vertex) gives drag, flutter and flapping. */
    function moving(site, geometry, material, wind, way) {
        const THREE = site.THREE, p = geometry.attributes.position, sway = [];
        for (let i = 0; i < p.count; i++) {
            const w = way(p.getX(i), p.getY(i), p.getZ(i), i); sway.push(w[0], w[1], w[2] || 0);
        }
        geometry.setAttribute("sway", new THREE.Float32BufferAttribute(sway, XYZ));
        const mesh = new THREE.Mesh(geometry, windy(material, wind));
        /* The shadow moves along, or the cloth would shade itself. */
        mesh.customDepthMaterial = windy(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), wind);
        mesh.castShadow = mesh.receiveShadow = true;
        geometry.computeBoundingSphere(); geometry.boundingSphere.radius += RULE.spread;
        return mesh;
    }

    /** Torn open by a limb, with ragged edges: below 0 there is no cloth. */
    function cloth(s, a) {
        const { around: at, wide, down, high, limit, rags: [coarse, fine], slit } = RULE.torn;
        const x = Math.atan2(Math.sin(a - at), Math.cos(a - at)) / wide, y = (s - down) / high, rag = coarse[0] * Math.sin(a * coarse[1] + s * coarse[2]) + fine[0] * Math.sin(s * fine[2] + a * fine[1]);
        const beside = around(a, slit.around) - slit.wide - wave(slit.wavy, s);
        return Math.min(x * x + y * y - limit - rag, Math.max(beside * slit.sharp[0], slit.from - s, s - slit.to) * slit.sharp[1]);
    }
    function torn(s, a) {
        return cloth(s, a) < 0;
    }
    const AROUND = 6.28319;
    /** The fourth part of the colour cuts the tear smoothly out of the cloth; uv: around, down. */
    function tear(THREE, geometry) {
        const from = geometry.attributes.color, uv = geometry.attributes.uv, colours = new Float32Array(from.count * RGBA);
        for (let i = 0; i < from.count; i++) {
            colours.set([from.getX(i), from.getY(i), from.getZ(i), MathUtils.clamp(0.5 + cloth(uv.getY(i), uv.getX(i) * AROUND) * RULE.torn.sharp, 0, 1)], i * RGBA);
        }
        geometry.setAttribute("color", new THREE.BufferAttribute(colours, RGBA));
    }

    /* ---------- The oak ---------- */
    function oak(site) {
        const WHITE = 0xffffff, RADIUS = 3, TILT = 0.3, TURN = 2.1, LEAN = [5, 3];   // every bough of leaves turned another way
        const { trunk: { height: high, thick, leans, deep }, limbs, crown: CROWN, flat, small, sways, bark: skin, leaves: tints } = RULE.oak;
        const THREE = site.THREE, tree = site.tree, bark = new THREE.MeshStandardMaterial({ map: tree.bark.clone(), color: skin.color, roughness: 1 });
        bark.map.repeat.set(skin.repeats[0], skin.repeats[1]); bark.map.needsUpdate = true;
        function add(geometry, material) {
            const m = new THREE.Mesh(geometry, material); m.castShadow = m.receiveShadow = true; site.root.add(m); return m;
        }
        const trunk = add(tree.geo.trunk, bark), up = new THREE.Vector3(0, 1, 0);
        trunk.scale.set(thick, high, thick); trunk.position.set(0, site.ground(0, 0) - deep, 0);
        limbs.forEach(function (/** @type {number[]} */ l) {
            const [height, x, y, z, wide] = l;
            const f = height / high, from = new THREE.Vector3(leans * thick * f * f, height, 0), way = new THREE.Vector3(x, y, z).sub(from), limb = add(tree.geo.branch, bark);
            limb.position.copy(from); limb.scale.set(wide, way.length(), wide); limb.quaternion.setFromUnitVectors(up, way.normalize());
        });
        /* Instances: only those sway like the crowns of the other trees. */
        const leaves = tree.wind(tree.leaves(WHITE), sways[0], sways[1]), at = new THREE.Object3D();
        [true, false].forEach(function (big) {
            const list = CROWN.filter(function (/** @type {number[]} */ c) {
                return (c[RADIUS] > small && !site.low) === big;
            });
            if (!list.length) {
                return;
            }
            const crown = new THREE.InstancedMesh(big ? tree.geo.canopyBig : tree.geo.canopy, leaves, list.length);
            list.forEach(function (/** @type {number[]} */ c, /** @type {number} */ n) {
                const i = CROWN.indexOf(c), wide = c[RADIUS];
                at.position.set(c[0], c[1], c[2]); at.scale.set(wide, wide * flat, wide); at.rotation.set(TILT * Math.sin(i * LEAN[0]), i * TURN, TILT * Math.cos(i * LEAN[1])); at.updateMatrix();
                crown.setMatrixAt(n, at.matrix); crown.setColorAt(n, new THREE.Color(tints[i % tints.length]));
            });
            crown.castShadow = crown.receiveShadow = true; crown.computeBoundingSphere(); site.root.add(crown);
        });
    }

    /* ---------- The whole ---------- */
    /** Hangs the parts of the file of the place (assets/scenes/balloon.glb) into the oak and lets the wind at them. */
    function hang(site) {
        const THREE = site.THREE, parts = site.scene.parts, swing = new Swing(), place = site.place, basket = new THREE.Group();
        const wind = { uDrag: { value: new THREE.Vector4(0, 0, 1, 0) }, uBlow: { value: new THREE.Vector2(0, 0) } };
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
                return [y < RULE.line.above ? 0 : eased(RULE.line.moves, x), 0];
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
            const { strength, pace } = RULE.waves, { hangs, turns } = RULE.basket;
            wind.uBlow.value.set(strength[0] + blow * strength[1], wind.uBlow.value.y + dt * (pace[0] + blow * pace[1]));
            basket.position.set(RING[0] + swing.drag[0], RING[1], RING[2] + swing.drag[1]);
            basket.rotation.set(hangs[0] - swing.angle[1], hangs[1] + wave([turns.by, turns.often], swing.time) * (1 + turns.wind * blow), hangs[2] + swing.angle[0], "ZXY");
        };
    }

    InselAdventure.Balloon = { hang: hang, envelopePoint: envelopePoint, torn: torn, give: give, Swing: Swing, FLOOR: RING[1] - RULE.floor };
})(typeof window !== "undefined" ? window : globalThis);
