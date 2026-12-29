/**
 * Insel Adventure - tracks in snow and mud.
 *
 * Every boot that is set down in snow, mud, morass or bog leaves its print,
 * a landing leaves two, and whoever crawls ploughs a trail. The prints stay for a few
 * minutes and then level out; rain and snowfall fill them in sooner. The other
 * players in a room leave tracks as well. Nothing of this is saved.
 *
 * All prints are instances of one flat square on the ground (one draw call).
 * The shader draws the sole, its rim and the light in it, and lets it fade by
 * its age, so an old print costs the processor nothing.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.MathUtils) {
        require("./core.js");
    }
    const smooth = InselAdventure.MathUtils.smooth;

    /* Seconds a print lasts; look: which colours the shader takes. */
    const GROUNDS = {
        snow: { life: 360, look: 1 },
        mud: { life: 300, look: 2 },
        mire: { life: 150, look: 2 },   // so wet that it closes by itself
        bog: { life: 120, look: 2 }
    };
    /** Where in a stride (0..1) the left sole lies flat; the right one half a stride later. */
    const DOWN = 0.10;
    /* A trail is laid in pieces this long (metres); a longer way at once is a new trail.
       Its length starts again after TRAIL_WRAP, to stay exact in the shader. */
    const PIECE = 0.24, BREAK = 1.2, TRAIL_WRAP = 64;

    /** Share of snow on the ground colour [r, g, b] at a height, as GroundCover draws it. */
    function snowShare(skin, height) {
        return smooth(0.30, 0.68, skin[2]) * smooth(55, 80, height);
    }

    /** { ground, depth 0..1 } for a print, or null on firm ground. soft: SoftGround.at(). */
    function groundFor(snow, soft) {
        let best = null, most = 0;
        if (snow > 0.45) {
            return { ground: "snow", depth: smooth(0.35, 0.75, snow) };
        }
        ["mud", "mire", "bog"].forEach(function (id) {
            if (soft[id] > most) {
                most = soft[id]; best = id;
            }
        });
        return most > 0.3 ? { ground: best, depth: smooth(0.2, 0.6, most) } : null;
    }

    /** Did the stride pass this mark since the last picture? */
    function passed(before, now, mark) {
        const way = ((now - before) % 1 + 1) % 1, to = ((mark - before) % 1 + 1) % 1;
        return way > 0 && way < 0.5 && to > 0 && to <= way;
    }

    /** Follows the feet of one figure: tells which are set down. */
    class Walker {
        constructor() {
            this.phase = null; this.flying = false; this.trail = new Trail();
        }
        /** o: { phase, walking, grounded }. Returns a list of "L" and "R". */
        step(o) {
            const before = this.phase, landed = this.flying && o.grounded;
            this.phase = o.walking ? o.phase : null; this.flying = !o.grounded;
            if (landed) {
                return ["L", "R"];
            }
            if (before === null || !o.walking || !o.grounded) {
                return [];
            }
            const down = [];
            if (passed(before, o.phase, DOWN)) {
                down.push("L");
            }
            if (passed(before, o.phase, DOWN + 0.5)) {
                down.push("R");
            }
            return down;
        }
    }

    /** Lays the trail of one crawling body: tells which pieces to press. */
    class Trail {
        constructor() {
            this.stop();
        }
        stop() {
            this.x = null; this.length = 0; this.laid = false;
        }
        /**
         * Returns the pieces for the way to (x, z), or none: { x, z (middle), face,
         * size, from (length of the trail before it), cap (rounded off ahead) }.
         */
        step(x, z) {
            if (this.x === null) {
                this.x = x; this.z = z; return [];
            }
            const dx = x - this.x, dz = z - this.z, way = Math.hypot(dx, dz);
            if (way < PIECE) {
                return [];
            }
            if (way > BREAK) {
                this.stop(); this.x = x; this.z = z; return [];
            }
            const face = this.face = Math.atan2(dx, dz), pieces = [];
            if (!this.laid) {
                pieces.push(this.cap(face + Math.PI));
            }
            pieces.push({ x: (x + this.x) / 2, z: (z + this.z) / 2, face: face, size: way, from: this.length, cap: false });
            this.length = (this.length + way) % TRAIL_WRAP; this.laid = true; this.x = x; this.z = z;
            return pieces;
        }
        cap(face) {
            return { x: this.x + Math.sin(face) * PIECE / 2, z: this.z + Math.cos(face) * PIECE / 2, face: face, size: PIECE, from: this.length, cap: true };
        }
        /** The body gets up: rounds the trail off. */
        end() {
            const pieces = this.laid ? [this.cap(this.face)] : [];
            this.stop();
            return pieces;
        }
    }

    const VERTEX_HEAD = [
        "attribute vec4 aPrint;",   // born, life, look (trail: -1000 * look - way to its middle), side * depth (trail: negative for a cap)
        "uniform float uNow;",
        "varying vec2 vSpot;",
        "varying vec4 vPrint;",     // left of it 0..1, look, side, depth
        "varying vec3 vAcross, vAlong;",
        "varying float vCap;"
    ].join("\n");
    const VERTEX_BODY = [
        "#include <begin_vertex>",
        "vSpot = position.xz * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));",
        "vPrint = vec4(1.0 - smoothstep(0.45, 1.0, (uNow - aPrint.x) / aPrint.y), aPrint.z, sign(aPrint.w), abs(aPrint.w));",
        "vCap = 0.0;",
        "if (aPrint.z < 0.0) {",
        "  vPrint.y = -floor(-aPrint.z / 1000.0);",
        "  if (aPrint.w < 0.0) vCap = position.z + 0.5;",
        "  vSpot.y += mod(-aPrint.z, 1000.0);",
        "}",
        "vAcross = normalize(mat3(modelViewMatrix) * instanceMatrix[0].xyz);",
        "vAlong = normalize(mat3(modelViewMatrix) * instanceMatrix[2].xyz);",
        "if (vPrint.x <= 0.0) transformed *= 0.0;"
    ].join("\n");
    const FRAGMENT_HEAD = [
        "varying vec2 vSpot;",
        "varying vec4 vPrint;",
        "varying vec3 vAcross, vAlong;",
        "varying float vCap;",      // 0..1 towards the round end of a trail
        "float printHash(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }",
        "float printNoise(vec2 p) {",
        "  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);",
        "  return mix(mix(printHash(i), printHash(i + vec2(1.0, 0.0)), f.x), mix(printHash(i + vec2(0.0, 1.0)), printHash(i + vec2(1.0, 1.0)), f.x), f.y);",
        "}",
        "/* How far outside the sole a spot is, about -1 in the middle, 0 at the edge. */",
        "float printEdge(vec2 p) {",
        "  float crumb = (printNoise(p * 55.0 + vPrint.w * 91.0) - 0.5) * 0.42;",
        "  if (vPrint.y < 0.0) {",
        "    /* Knees and elbows widen it left and right in turn. */",
        "    float push = sin(p.y * 8.0) * sign(p.x) * 0.10 + (printNoise(vec2(p.x > 0.0 ? 7.0 : 3.0, p.y * 6.0)) - 0.5) * 0.30;",
        "    return length(vec2(p.x / 0.21, vCap * 1.75)) - 1.0 + push + crumb * 0.5;",
        "  }",
        "  p.x *= vPrint.z;",
        "  float ball = length((p - vec2(0.006 + p.y * 0.05, 0.055)) / vec2(0.054, 0.098)) - 1.0;",
        "  float heel = length((p - vec2(0.0, -0.090)) / vec2(0.042, 0.056)) - 1.0;",
        "  float k = clamp(0.5 + (heel - ball) / 0.9, 0.0, 1.0);",
        "  return mix(heel, ball, k) - 0.225 * k * (1.0 - k) + crumb;",
        "}",
        "/* Height in metres: pressed in, with what was squeezed out around it. */",
        "float printHeight(vec2 p) {",
        "  float e = printEdge(p), snow = step(abs(vPrint.y), 1.5);",
        "  float rim = smoothstep(-0.05, 0.22, e) * smoothstep(0.75, 0.25, e);",
        "  float floorAt = smoothstep(0.12, -0.35, e);",
        "  /* Clothes and boots draw furrows along a trail. */",
        "  if (vPrint.y < 0.0) floorAt *= 0.72 + 0.5 * printNoise(vec2(p.x * 38.0, p.y * 2.5)) + 0.25 * printNoise(p * vec2(20.0, 11.0));",
        "  return (rim * 0.35 - floorAt) * mix(0.030, 0.050, snow) * vPrint.x * vPrint.w;",
        "}"
    ].join("\n");
    const FRAGMENT_COLOR = [
        "#include <color_fragment>",
        "float printSnow = step(abs(vPrint.y), 1.5), printE = printEdge(vSpot);",
        "float printIn = smoothstep(0.12, -0.30, printE), printRim = smoothstep(-0.05, 0.20, printE) * smoothstep(0.75, 0.30, printE);",
        "float printFlat = vPrint.y < 0.0 ? printIn * (0.45 + 0.45 * printNoise(vec2(vSpot.x * 38.0, vSpot.y * 2.5))) : printIn;",
        "vec3 printTone = mix(mix(vec3(0.120, 0.086, 0.052), vec3(0.034, 0.024, 0.014), printFlat), mix(vec3(0.80, 0.86, 0.95), vec3(0.20, 0.29, 0.48), printFlat), printSnow);",
        "diffuseColor.rgb = printTone;",
        "diffuseColor.a = max(printIn * 0.92, printRim * 0.60) * vPrint.x * vPrint.w * smoothstep(75.0, 45.0, length(vViewPosition));",
        "if (diffuseColor.a < 0.01) discard;"
    ].join("\n");
    const FRAGMENT_NORMAL = [
        "#include <normal_fragment_maps>",
        "vec2 printSlope = vec2(printHeight(vSpot + vec2(0.006, 0.0)) - printHeight(vSpot - vec2(0.006, 0.0)),",
        "  printHeight(vSpot + vec2(0.0, 0.006)) - printHeight(vSpot - vec2(0.0, 0.006))) / 0.012;",
        "normal = normalize(normal - vAcross * clamp(printSlope.x, -1.4, 1.4) - vAlong * clamp(printSlope.y, -1.4, 1.4));"
    ].join("\n");

    /**
     * game: { S, scene, groundHeight(x, z), skinAt(x, z) -> [r, g, b, ..], softGround,
     * firm(x, z, y): true on floors, stones, old paths and in water, absHours, low }.
     */
    function create(THREE, game) {
        const { S, scene, groundHeight, skinAt, softGround, firm, absHours, low } = game;
        const MOST = low ? 400 : 1400;
        let clock = 0, next = 0, hours = null;
        const square = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), prints = new Float32Array(MOST * 4);
        const attribute = new THREE.InstancedBufferAttribute(prints, 4), now = { value: 0 };
        square.setAttribute("aPrint", attribute);
        const material = new THREE.MeshStandardMaterial({ roughness: 0.9, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
        material.onBeforeCompile = function (shader) {
            shader.uniforms.uNow = now;
            shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\n" + VERTEX_HEAD).replace("#include <begin_vertex>", VERTEX_BODY);
            shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\n" + FRAGMENT_HEAD)
                .replace("#include <color_fragment>", FRAGMENT_COLOR)
                .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(0.8, 0.38, printIn), 0.95, printSnow);")
                .replace("#include <normal_fragment_maps>", FRAGMENT_NORMAL);
        };
        material.customProgramCacheKey = function () {
            return "tracks";
        };
        const mesh = new THREE.InstancedMesh(square, material, MOST);
        mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = 1;
        scene.add(mesh);

        const up = new THREE.Vector3(), along = new THREE.Vector3(), across = new THREE.Vector3(), at = new THREE.Vector3(), matrix = new THREE.Matrix4(), soft = {};
        /** One print; side: 1 left, -1 right; trail: the piece of Trail instead. Returns whether the ground took it. */
        function press(x, z, y, face, side, trail) {
            const h = groundHeight(x, z);
            if (Math.abs(y - h) > 0.3 || firm(x, z, y)) {
                return false;
            }
            const kind = groundFor(snowShare(skinAt(x, z), h), softGround.at(x, z, soft));
            if (!kind || kind.depth <= 0.05) {
                return false;
            }
            const e = 0.18, ground = GROUNDS[kind.ground];
            up.set(groundHeight(x - e, z) - groundHeight(x + e, z), 2 * e, groundHeight(x, z - e) - groundHeight(x, z + e)).normalize();
            /* Toes turn out a little. */
            const turn = trail ? face : face + side * 0.10;
            along.set(Math.sin(turn), 0, Math.cos(turn)).addScaledVector(up, -(Math.sin(turn) * up.x + Math.cos(turn) * up.z)).normalize();
            across.crossVectors(up, along);
            matrix.makeBasis(across.multiplyScalar(trail ? 0.76 : 0.24), up, along.multiplyScalar(trail ? trail.size + 0.01 : 0.42)).setPosition(x, h + 0.012, z);
            mesh.setMatrixAt(next, matrix);
            prints.set([clock, ground.life, trail ? -1000 * ground.look - trail.from - trail.size / 2 : ground.look, side * kind.depth], next * 4);
            mesh.instanceMatrix.addUpdateRange(next * 16, 16); mesh.instanceMatrix.needsUpdate = true;
            attribute.addUpdateRange(next * 4, 4); attribute.needsUpdate = true;
            next = (next + 1) % MOST;
            mesh.count = Math.min(MOST, Math.max(mesh.count, next || MOST));
            mesh.visible = true;
            last = clock + ground.life;
            return true;
        }
        let last = 0;   // when the youngest print is gone
        function clear() {
            mesh.count = next = 0; mesh.visible = false;
        }

        /** figure: { parts, animation, x, y, z, face, grounded, low (stance 0..2) } after its animation. */
        function follow(walker, figure) {
            const steps = walker.step({ phase: figure.animation.phase, walking: figure.animation.walking, grounded: figure.grounded });
            function plough(piece) {
                press(piece.x, piece.z, figure.y, piece.face, piece.cap ? -1 : 1, piece);
            }
            if (figure.low > 1.3 && figure.grounded) {
                walker.trail.step(figure.x, figure.z).forEach(plough); return;
            }
            walker.trail.end().forEach(plough);
            steps.forEach(function (foot) {
                const bone = figure.parts["foot" + foot], side = foot === "L" ? 1 : -1;
                bone.updateWorldMatrix(true, false);
                at.setFromMatrixPosition(bone.matrixWorld);
                /* The bone is the ankle, the middle of the sole lies ahead of it. */
                press(at.x + Math.sin(figure.face) * 0.05, at.z + Math.cos(figure.face) * 0.05, figure.y, figure.face, side);
            });
        }

        let own = new Walker();
        /** env: { parts, animation, low, free (nothing but legs carries the player), wet (rain or snowfall 0..1) }. */
        function update(dt, env) {
            const hour = absHours();
            /* Slept, or another saved game: those tracks are long gone. */
            if (hours !== null && Math.abs(hour - hours) > 0.25) {
                clear();
            }
            hours = hour;
            clock += dt * (1 + 2 * env.wet); now.value = clock;
            if (mesh.visible && clock > last) {
                clear();
            }
            if (env.free) {
                follow(own, { parts: env.parts, animation: env.animation, x: S.px, y: S.py, z: S.pz, face: S.face, grounded: S.grounded, low: env.low });
            } else {
                own = new Walker();
            }
        }
        return { mesh: mesh, update: update, follow: follow, press: press, clear: clear, Walker: Walker };
    }

    InselAdventure.Tracks = { create: create, Walker: Walker, Trail: Trail, groundFor: groundFor, snowShare: snowShare, passed: passed, GROUNDS: GROUNDS };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Tracks;
    }
})(typeof window !== "undefined" ? window : globalThis);
