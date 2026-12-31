/**
 * Insel Adventure - wind in leaves and grass, and trees that fade when they hide the player.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const CELL = InselAdventure.GridCells.trees;

    function create(THREE, game) {
        const {
            clamp, smooth, mulberry, reducedMotion, groundH, camera, TREE_LOD, LARGEST, sharedGeometry, forestStreamer, treeGrid, scene
        } = game;
        const { WildAbilities: { TreeShape, Broadleaf, Conifer, treeCan } } = InselAdventure;


        /* ================= Meadow: grass, flowers, plants =================
           Detailed plant cards only around the player, wrapping with movement. Flowers grow in species-specific patches with moisture/height bands. */
        const meadowRng = mulberry(20261223);
        const windTime = { value: 0 }, windForce = { value: 1 };
        /* cards: upright plant cards are lit like the ground on both sides. */
        function addWind(material, strength, height, cards) {
            const before = material.onBeforeCompile, beforeKey = material.customProgramCacheKey;
            material.onBeforeCompile = function (shader, renderer) {
                before.call(material, shader, renderer);
                shader.uniforms.uWindTime = windTime;
                shader.uniforms.uWindForce = windForce;
                shader.uniforms.uWindStrength = { value: strength * (reducedMotion ? 0.35 : 1) };
                shader.uniforms.uWindHeight = { value: height };
                shader.vertexShader = shader.vertexShader
                    .replace("#include <common>",
                        "#include <common>\nuniform float uWindTime;\nuniform float uWindForce;\nuniform float uWindStrength;\nuniform float uWindHeight;")
                    .replace("#include <begin_vertex>", [
                        "#include <begin_vertex>",
                        "#ifdef USE_INSTANCING",
                        "vec2 windPos = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);",
                        "float windSway = sin(uWindTime * 1.9 + windPos.x * 0.32 + windPos.y * 0.26)" +
              " + 0.55 * sin(uWindTime * 3.9 + windPos.x * 0.85 - windPos.y * 0.6);",
                        "float windBend = (position.y * position.y) / uWindHeight * uWindStrength * uWindForce;",
                        "/* Strong wind also holds them bent to one side. */",
                        "windSway += max(uWindForce - 1.0, 0.0) * 0.55;",
                        "transformed.x += windSway * windBend;",
                        "transformed.z += windSway * windBend * 0.55;",
                        "#endif"
                    ].join("\n"));
                if (cards) {
                    /* Three.js flips normals on back faces, which lit them from below. */
                    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>",
                        "#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);");
                }
            };
            material.customProgramCacheKey = function () {
                return beforeKey.call(material) + "+wind-" + strength + (cards ? "-cards" : "");
            };
            return material;
        }
        /* Canopies, fronds and pines sway slightly in the wind. */
        addWind(game.PARTS.canopy.material, 0.030, 1.0);
        addWind(game.PARTS.canopy.lods[0].material, 0.030, 1.0);
        addWind(game.PARTS.canopy.lods[1].material, 0.030, 1.0);
        addWind(game.PARTS.canopyWillow.material, 0.050, 1.0);
        addWind(game.PARTS.canopyWillow.lods[0].material, 0.050, 1.0);
        addWind(game.PARTS.canopyWillow.lods[1].material, 0.050, 1.0);
        [game.PARTS.canopyBig].concat(game.PARTS.canopyBig.lods).forEach(function (/** @type {any} */ level) {
            addWind(level.material, 0.012, 1.0);
        });
        addWind(game.PARTS.shrub.material, 0.036, 1.0);
        addWind(game.PARTS.frond.material, 0.055, 0.85);
        addWind(game.PARTS.frond.lods[0].material, 0.055, 0.85);
        addWind(game.PARTS.frond.lods[1].material, 0.055, 0.85);
        InselAdventure.Wilds.able(InselAdventure.WildAbilities.InClumps).forEach(function (/** @type {any} */ one) {
            addWind(game.PARTS[game.partOf(InselAdventure.Wilds.get(one.kind).models[0])].material, 0.045, 1.7, true);
        });
        addWind(game.PARTS.pine.material, 0.020, 1.0);
        addWind(game.PARTS.pine.lods[0].material, 0.020, 1.0);
        addWind(game.PARTS.pine.lods[1].material, 0.020, 1.0);

        /* ================= Tree occlusion fading =================
           Boughs and leaves between the camera and the player fade to about 30%
           opacity so the player stays visible in dense forest. The rest of the same
           tree, all that is beyond or beside the player, stays fully opaque. Fading is a per-instance alpha (aFade) rendered as an ordered
           dither discard: the materials stay in the opaque pass with correct
           depth writing, so faded trees never hide the player through the depth
           buffer and there is no transparent sorting to flicker. Non-instanced
           trees (landmark giant, planted apple trees) fade through a uFade
           uniform on their own materials instead. Trunk, branches and balls of
           leaves fade one by one, so a tree in front of the player stays whole. */
        const /** @type {Record<string, number>} */ FADE_PARTS = { trunk: 1, pineTrunk: 1, palmTrunk: 1, canopyWillow: 1, branch: 1, pineBranch: 1, canopy: 1, canopyBig: 1, pine: 1, treeSoil: 1, treeRoots: 1, frond: 1, shrub: 1 };
        /* Trees that are whole bend as one, all their parts alike. */
        const bending = new Set();
        Object.keys(game.PARTS).forEach(function (/** @type {string} */ name) {
            const part = game.PARTS[name];
            if (part.wind == null) {
                return;
            }
            FADE_PARTS[name] = 1;
            [part].concat(part.lods).forEach(function (/** @type {any} */ level) {
                if (!bending.has(level.material)) {
                    bending.add(level.material); addWind(level.material, part.wind, 1.0);
                }
            });
        });
        const FADE_MIN = 0.30;
        /* A crown somebody climbs in stays dense; only around the figure there is
           a hole to look through: its middle on the screen, radius and distance. */
        const PEEK = 2;
        /* A conifer's crown is one piece: of it only what is nearer than the
           figure and around it fades (added to the fade value). */
        const CUT = 3;
        const peek = { value: new THREE.Vector4(0, 0, 1, 0) }, peekWide = { value: 1 };
        /* Where the player stands: levels of detail are measured from there, so
           turning on the spot (the camera swings round the player) changes none. */
        const lodAt = { value: new THREE.Vector2() };
        if (InselAdventure.WebGpuCulling && InselAdventure.WebGpuCulling.current) {
            InselAdventure.WebGpuCulling.current.measureFrom(lodAt.value);
        }
        /* Which screen-door cells each level of detail keeps: neighbours are exact
           complements, so a blending tree never shows holes. */
        const LOD_KEEP = {
            near: "cell >= vLod.x", rest: "cell < vLod.x",
            mid: "cell < vLod.x && cell >= vLod.y", far: "cell < vLod.y"
        };
        /* Crowns have their simpler shape in themselves (aFar, crown-levels.js): the near one
           follows it all the way, then the next level, the same by then, takes over at once. */
        const FOLLOWS = { near: "vLod.z < 1.0", rest: "vLod.z >= 1.0", mid: "vLod.z >= 1.0 && cell >= vLod.y", far: LOD_KEEP.far };
        const FOLLOWS_PIXEL = { near: "true", rest: "true", mid: "cell >= vLod.y", far: LOD_KEEP.far };
        function addTreeFade(material, role, wide, follows) {
            role = role || "near";
            const keep = (follows ? FOLLOWS : LOD_KEEP)[role], keepPixel = (follows ? FOLLOWS_PIXEL : LOD_KEEP)[role], moves = follows && role === "near";
            const uniform = { value: 1 };
            material.userData.fadeUniform = uniform;
            material.userData.lod = { role: role, near: TREE_LOD.near, far: TREE_LOD.far, wide: wide || 0, follows: !!follows };
            const prevCompile = material.onBeforeCompile;
            const prevKey = material.customProgramCacheKey;
            material.onBeforeCompile = function (shader, renderer) {
                if (prevCompile) {
                    prevCompile(shader, renderer);
                }
                shader.uniforms.uFade = uniform;
                shader.uniforms.uPeek = peek;
                shader.uniforms.uPeekWide = peekWide;
                shader.uniforms.uLodAt = lodAt;
                shader.uniforms.uLodNear = TREE_LOD.near;
                shader.uniforms.uLodFar = TREE_LOD.far;
                shader.vertexShader = shader.vertexShader
                    .replace("#include <common>",
                        (moves ? "attribute vec4 aFar;\nvarying float vFarLight;\n" : "") + "#include <common>\nattribute float aFade;\nuniform float uFade;\nuniform vec2 uLodAt, uLodNear, uLodFar;\nbool folded = false;\nvarying float vFade;\nvarying vec3 vLod;\nvarying vec4 vPeekAt;")
                    /* Only now, after the wind: it would pull a folded tree apart into slivers that flash up. */
                    .replace("#include <project_vertex>", "if (folded) transformed = vec3(0.0);\n#include <project_vertex>\nvPeekAt = gl_Position;")
                    .replace("#include <begin_vertex>", [
                        "#include <begin_vertex>",
                        "#ifdef USE_INSTANCING",
                        "vFade = aFade;",
                        "float lodDist = distance(instanceMatrix[3].xz, uLodAt);",
                        wide ? "lodDist /= clamp(length(instanceMatrix[0].xyz) / " + wide.toFixed(2) + ", 1.0, " + LARGEST.toFixed(1) + ");" : "",
                        "/* Trunks change over the second half only. */",
                        "vLod = vec3(smoothstep(mix(uLodNear.x, uLodNear.y, 0.4), uLodNear.y, lodDist), smoothstep(uLodFar.x, uLodFar.y, lodDist), clamp((lodDist - uLodNear.x) / (uLodNear.y - uLodNear.x), 0.0, 1.0));",
                        moves ? "transformed += aFar.xyz * vLod.z;\nvFarLight = 1.0 + aFar.w * vLod.z;" : "",
                        "#ifndef TREE_GHOST",
                        "/* Fold up trees that this level does not draw at all. */",
                        "{ bool drawn = false; float cell = 0.001;",
                        "  drawn = drawn || (" + keep + "); cell = 0.5; drawn = drawn || (" + keep + ");",
                        "  cell = 0.999; drawn = drawn || (" + keep + ");",
                        "  folded = !drawn; }",
                        "#endif",
                        "#else",
                        "vFade = uFade;",
                        moves ? "vFarLight = 1.0;" : "",
                        "#endif"
                    ].join("\n"));
                shader.fragmentShader = shader.fragmentShader
                    .replace("#include <common>", (moves ? "varying float vFarLight;\n" : "") + "#include <common>\nvarying float vFade;\nvarying vec3 vLod;\nvarying vec4 vPeekAt;\nuniform vec4 uPeek;\nuniform float uPeekWide;")
                    .replace("#include <color_fragment>", [
                        "#include <color_fragment>",
                        moves ? "diffuseColor.rgb *= vFarLight;" : "",
                        "float shown = vFade;",
                        "float off = length((vPeekAt.xy / vPeekAt.w - uPeek.xy) * vec2(uPeekWide, 1.0)) / uPeek.z;",
                        "if (vFade > 1.5 && vFade < 2.5) {",
                        "  shown = smoothstep(1.6, 3.2, vPeekAt.w);",
                        "  if (vPeekAt.w < uPeek.w + 0.4) shown = min(shown, smoothstep(0.55, 1.0, off));",
                        "} else if (vFade > 2.5) {",
                        "  float beside = smoothstep(1.2, 2.8, off) * smoothstep(1.8, 3.2, vPeekAt.w);",
                        "  shown = mix(vFade - 3.0, 1.0, max(beside, smoothstep(uPeek.w - 1.4, uPeek.w - 0.2, vPeekAt.w)));",
                        "}",
                        "#ifdef TREE_GHOST",
                        "if (shown >= 0.999) discard;",
                        "#else",
                        "if (shown < 0.999) discard;   // drawn see-through by tree-ghosts.js",
                        "#endif",
                        "#if defined(USE_INSTANCING) && !defined(TREE_GHOST)",
                        "{ float cell = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));",
                        "  if (!(" + keepPixel + ")) discard; }",
                        "#endif"
                    ].join("\n"))
                    .replace("#include <normal_fragment_begin>", "#ifdef TREE_GHOST\ndiffuseColor.a = shown;   // only after the alpha test\n#endif\n#include <normal_fragment_begin>");
            };
            material.customProgramCacheKey = function () {
                return (prevKey ? prevKey.call(material) : "") + "+tree-fade-" + role + (wide || "") + (follows ? "-follows" : "");
            };
            return uniform;
        }
        /* Parts share materials: patch each material once. */
        (function () {
            const done = new Set();
            Object.keys(FADE_PARTS).forEach(function (part) {
                [{ role: "near", material: game.PARTS[part].material }].concat(game.PARTS[part].lods).forEach(function (lod) {
                    if (!done.has(lod.material)) {
                        done.add(lod.material); addTreeFade(lod.material, lod.role, game.PARTS[part].wide, !!game.PARTS[part].geo.attributes.aFar);
                    }
                });
            });
        })();
        /* Give an InstancedMesh its own geometry clone carrying the aFade
           attribute (the shared part geometry cannot hold per-mesh counts). */
        function ensureFadeAttribute(mesh, count, part) {
            mesh.userData.part = part;
            mesh.userData.wood = /trunk|branch|soil|roots/i.test(part);
            mesh.geometry = sharedGeometry(mesh.geometry);
            const values = new Float32Array(count).fill(1);
            const attr = new THREE.InstancedBufferAttribute(values, 1);
            attr.setUsage(THREE.DynamicDrawUsage);
            mesh.geometry.setAttribute("aFade", attr);
            mesh.userData.fadeAttr = attr;
            attr.owner = mesh;
            return attr;
        }
        /* Trees made of single meshes: { meshes(): what they are made of, now: material -> fade }. */
        const fadeUniformTrees = [];
        function registerFadeUniformTree(meshes) {
            /* One form for every caller: a function giving the meshes. An
               array of materials (planted trees) is wrapped by scanning the
               scene for meshes wearing them, so no caller can register a
               shape the fading loop cannot call. */
            if (typeof meshes !== "function") {
                const materials = Array.isArray(meshes) ? meshes : [];
                meshes = function () {
                    const found = /** @type {any[]} */ ([]);
                    scene.traverse(function (/** @type {any} */ object) {
                        if (object.isMesh && materials.indexOf(object.material) >= 0) {
                            found.push(object);
                        }
                    });
                    return found;
                };
            }
            fadeUniformTrees.push({ meshes: meshes, now: new Map() });
        }
        /* Closest points between the sight segment A-B and a tree axis C-D. */
        function segmentTreeDistance(ax, ay, az, bx, by, bz, cx, cy, cz, dy) {
            const abx = bx - ax, aby = by - ay, abz = bz - az;
            const acx = ax - cx, acy = ay - cy, acz = az - cz;
            const abLen2 = abx * abx + aby * aby + abz * abz || 1e-6;
            let t = 0, u = 0, i;
            for (i = 0; i < 3; i++) {
                // Closest point on the tree axis (vertical, height dy) to sight point.
                u = clamp((ay + aby * t - cy) / dy, 0, 1);
                // Closest point on the sight segment to that axis point.
                t = clamp(-(acx * abx + (acy - u * dy) * aby + acz * abz) / abLen2, 0, 1);
            }
            u = clamp((ay + aby * t - cy) / dy, 0, 1);
            const px = ax + abx * t - cx;
            const py = ay + aby * t - (cy + u * dy);
            const pz = az + abz * t - cz;
            return { dist: Math.hypot(px, py, pz), t: t, u: u };
        }
        /* Fade target (FADE_MIN..1) for one tree spec against the sight line. */
        function treeFadeTarget(spec, ax, ay, az, bx, by, bz) {
            const hit = segmentTreeDistance(ax, ay, az, bx, by, bz,
                spec.x, spec.baseY, spec.z, spec.height);
            const blend = smooth(spec.crownStart - 0.15, spec.crownStart + 0.2, hit.u);
            let radius = spec.trunkR + (spec.crownR - spec.trunkR) * blend;
            if (hit.u > 0.9) {
                radius *= 1 - 0.45 * (hit.u - 0.9) / 0.1;
            }
            radius = Math.max(radius, Math.min(0.85, spec.height * 0.22));
            // A tree right at the camera fills the screen even off the sight line.
            const camDist = Math.hypot(spec.x - ax, spec.z - az);
            if (camDist < 3 && hit.t < 0.5) {
                return FADE_MIN;
            }
            // Behind the player: leave opaque unless the crown covers the player.
            if (hit.t > 0.97 && hit.dist > radius * 0.5) {
                return 1;
            }
            const f = smooth(radius * 0.8, radius * 1.35, hit.dist);
            return FADE_MIN + (1 - FADE_MIN) * f;
        }
        const eyeAt = new THREE.Vector3(), headAt = new THREE.Vector3(), toPiece = new THREE.Matrix4(), boxMiddle = new THREE.Vector3(), boxHalf = new THREE.Vector3();
        /**
         * Fade target of one trunk, branch or ball of leaves: does it stand between
         * the camera and the figure? matrix is its place, box its shape's own box.
         */
        function pieceFade(matrix, box, wood, ax, ay, az, bx, by, bz) {
            toPiece.copy(matrix).invert();
            box.getCenter(boxMiddle); box.getSize(boxHalf).multiplyScalar(0.5);
            let least = 9;
            const e = matrix.elements, wide = Math.hypot(e[0], e[1], e[2]) * boxHalf.x;
            for (let k = 0; k < 2; k++) {
                const a = eyeAt.set(ax, ay, az).applyMatrix4(toPiece).sub(boxMiddle).divide(boxHalf);
                const b = headAt.set(bx, by - k * 0.8, bz).applyMatrix4(toPiece).sub(boxMiddle).divide(boxHalf);
                const dx = b.x - a.x;
                let dy = b.y - a.y;
                const dz = b.z - a.z;
                let from = 0, to = 1;
                if (wood) {   // a post: only the stretch between its ends counts
                    if (Math.abs(dy) < 1e-6) {
                        if (Math.abs(a.y) > 1) {
                            continue;
                        }
                    } else {
                        const t1 = (-1 - a.y) / dy, t2 = (1 - a.y) / dy;
                        from = Math.max(0, Math.min(t1, t2)); to = Math.min(1, Math.max(t1, t2));
                        if (from > to) {
                            continue;
                        }
                    }
                    dy = 0; a.y = 0;
                }
                const t = clamp(-(a.x * dx + a.y * dy + a.z * dz) / (dx * dx + dy * dy + dz * dz || 1e-6), from, to);
                const d = Math.hypot(a.x + dx * t, a.y + dy * t, a.z + dz * t);
                if (t > 0.97 && d > (wood ? 0.6 : 0.9)) {
                    continue;
                }   // beyond the figure
                least = Math.min(least, d);
            }
            return FADE_MIN + (1 - FADE_MIN) * smooth(0.9, 1 + 0.5 / Math.max(wide, 0.3), least);
        }
        function boxOf(geometry) {
            if (!geometry.boundingBox) {
                geometry.computeBoundingBox();
            }
            return geometry.boundingBox;
        }
        function detailedTreeFadeSpec(tree) {
            if (tree.fadeSpec) {
                return tree.fadeSpec;
            }
            const s = tree.s;
            const crown = treeCan(tree, TreeShape).constructor.crown, crownR = tree.crownR || crown.wide * s;   // of a fruit tree it is known
            tree.fadeSpec = {
                x: tree.x, z: tree.z, baseY: groundH(tree.x, tree.z),
                height: Math.max(tree.height, 2), crownR: crownR,
                trunkR: 0.7 * s,
                crownStart: crown.from
            };
            return tree.fadeSpec;
        }
        function streamedTreeFadeSpec(entry) {
            if (entry.fadeSpec) {
                return entry.fadeSpec;
            }
            const group = entry.pine ? Conifer : Broadleaf;   // a charred pine is no pine any more, but as high
            entry.fadeSpec = {
                x: entry.x, z: entry.z, baseY: entry.y, height: entry.height,
                crownR: group.share * entry.height,
                trunkR: 0.11 * entry.height,
                crownStart: group.crown.from
            };
            return entry.fadeSpec;
        }
        /**
         * The measures of every standing tree around a spot, as the camera needs them.
         * @param {number} x @param {number} z @param {number} radius
         * @returns {TreeMeasures[]}
         */
        function treesNear(x, z, radius) {
            const found = forestStreamer.entriesNear(x, z, radius).map(streamedTreeFadeSpec);
            for (let gx = Math.floor((x - radius) / CELL); gx <= Math.floor((x + radius) / CELL); gx++) {
                for (let gz = Math.floor((z - radius) / CELL); gz <= Math.floor((z + radius) / CELL); gz++) {
                    (treeGrid[gx + "," + gz] || []).forEach(function (/** @type {any} */ tree) {
                        if (!tree.felled && Math.hypot(tree.x - x, tree.z - z) <= radius) {
                            found.push(detailedTreeFadeSpec(tree));
                        }
                    });
                }
            }
            return found;
        }
        const fadeDirtyAttrs = new Set();
        function piecesOf(tree) {
            return (tree.streamed ? tree.parts : tree.entries) || [];
        }
        const pieceAt = new THREE.Matrix4();
        /** What each piece of a tree is heading for; true if any of them fades. */
        function aimPieces(tree, state, spec, ax, ay, az, bx, by, bz) {
            const list = piecesOf(tree), whole = treeFadeTarget(spec, ax, ay, az, bx, by, bz);
            let any = false, trunk = 1;
            if (state.list !== list) {   // new, or the forest built its meshes anew
                state.fresh = !!state.list;
                state.list = list; state.now = new Float32Array(list.length).fill(1); state.goal = new Float32Array(list.length).fill(1);
            }
            list.forEach(function (p, i) {
                let goal = 1;
                const mesh = p.mesh, data = mesh && mesh.userData;
                if (data && data.fadeAttr) {
                    if (tree === climbedTree) {
                        goal = data.wood ? 1 : PEEK;
                    } else if (data.part === "pine") {
                        goal = whole;
                    } else {
                        goal = pieceFade(pieceAt.fromArray(mesh.instanceMatrix.array, p.index * 16), boxOf(game.PARTS[data.part].geo), data.wood, ax, ay, az, bx, by, bz);
                    }
                }
                state.goal[i] = goal;
                if (goal < trunk && data && /trunk/i.test(data.part)) {
                    trunk = goal;
                }
                if (goal !== 1) {
                    any = true;
                }
            });
            /* No bough hangs in the air when its trunk fades. */
            if (trunk < 1) {
                list.forEach(function (p, i) {
                    if (p.mesh && p.mesh.userData.wood) {
                        state.goal[i] = Math.min(state.goal[i], trunk);
                    }
                });
            }
            return any;
        }
        /** Moves every piece on; true while one is not solid. */
        function movePieces(state, step) {
            let any = false;
            state.list.forEach(function (p, i) {
                const now = state.now[i], goal = state.goal[i], attr = p.mesh && p.mesh.userData.fadeAttr;
                let next = goal === PEEK || state.fresh ? goal : (now > 1 ? 1 : now) + (goal - (now > 1 ? 1 : now)) * step;
                if (Math.abs(next - goal) < 0.01) {
                    next = goal;
                }
                state.now[i] = next;
                if (next !== 1) {
                    any = true;
                }
                if (!attr) {
                    return;
                }
                const shown = shownFade(p.mesh, next);
                if (attr.array[p.index] !== shown) {
                    attr.array[p.index] = shown; fadeDirtyAttrs.add(attr);
                }
            });
            state.fresh = false;
            return any;
        }
        function shownFade(mesh, value) {
            return mesh.userData.part === "pine" && value < 1 ? Math.fround(CUT + value) : value;
        }
        let climbedTree = null;
        const peekEye = new THREE.Vector3();
        /** Where the figure is on the screen and how far off. */
        function aimPeek() {
            peekEye.set(game.S.px, game.S.py + 1.1, game.S.pz).applyMatrix4(camera.matrixWorldInverse);
            const far = Math.max(0.5, -peekEye.z), lens = camera.projectionMatrix.elements;
            peek.value.set(peekEye.x * lens[0] / far, peekEye.y * lens[5] / far, 1.9 * lens[5] / far, far);
            peekWide.value = lens[5] / lens[0];
        }
        const ghosts = new InselAdventure.TreeGhosts(THREE, scene, sharedGeometry);
        /* Ready from the start, or the first tree in the way would halt the picture. */
        Object.keys(FADE_PARTS).forEach(function (part) {
            ghosts.kind(game.PARTS[part].material, game.PARTS[part].geo);
        });
        function drawGhosts() {
            ghosts.begin();
            fadedTrees.forEach(function (state) {
                const near = state.list.some(function (p) {
                    return p.mesh && p.mesh.material.userData.lod.role === "near";
                });
                state.list.forEach(function (p, i) {
                    const mesh = p.mesh;
                    if (state.now[i] === 1 || !mesh || !mesh.userData.fadeAttr || near && mesh.material.userData.lod.role !== "near") {
                        return;
                    }
                    ghosts.put(mesh.material, mesh.geometry, mesh.instanceMatrix.array, p.index * 16, mesh.instanceColor && mesh.instanceColor.array, p.index * 3, shownFade(mesh, state.now[i]));
                });
            });
            fadeUniformTrees.forEach(function (tree) {
                tree.now.forEach(function (value, material) {
                    if (value < 1) {
                        tree.meshes().forEach(function (mesh) {
                            if (mesh.material === material) {
                                ghosts.put(material, mesh.geometry, mesh.matrixWorld.elements, 0, null, 0, value);
                            }
                        });
                    }
                });
            });
            ghosts.end();
        }
        const fadedTrees = new Map();   // tree/entry -> { list, now, goal } of its pieces
        const fadeTargets = new Set();
        const sightEnd = new THREE.Vector3(), LENS_FREE = 2;   // metres kept free of leaves before the camera of the menu
        let fadeSearchTimer = 0;
        function updateTreeFading(dt) {
            if (!camera || typeof game.S === "undefined" || !game.S) {
                return;
            }
            lodAt.value.set(game.S.px, game.S.pz);
            climbedTree = (game.climbing.climb && game.climbing.climb.tree) || null;
            aimPeek();
            const ax = camera.position.x, ay = camera.position.y, az = camera.position.z;
            /* Behind the menu the picture is of the land, from far away: there the trees stay
               whole, but for leaves right at the lens. */
            const inMenu = game.S.mode === "menu";
            const { x: bx, y: by, z: bz } = inMenu ? camera.getWorldDirection(sightEnd).multiplyScalar(LENS_FREE).add(camera.position)
                : sightEnd.set(game.S.px, game.S.py + 1.35, game.S.pz);
            /* Through the own eyes nothing stands between camera and figure:
               a tree in front must stay solid, not fade for a figure behind it. */
            const ownEyes = !inMenu && Math.hypot(ax - bx, az - bz) < 1.5;
            fadeSearchTimer -= dt;
            const searching = fadeSearchTimer <= 0;
            if (searching) {
                fadeSearchTimer = 0.05;
            }
            const targets = fadeTargets;
            if (searching) {
                targets.clear();
            }
            function consider(tree, spec) {
                if (tree.felled) {
                    return;
                }
                const hit = segmentTreeDistance(ax, ay, az, bx, by, bz, spec.x, spec.baseY, spec.z, spec.height);
                if (tree !== climbedTree && hit.dist > spec.crownR * 1.5 + 1) {
                    return;
                }
                const state = fadedTrees.get(tree) || { list: null };
                if (aimPieces(tree, state, spec, ax, ay, az, bx, by, bz)) {
                    targets.add(tree); fadedTrees.set(tree, state);
                }
            }
            if (searching && !ownEyes) {
                // Detailed trees near the sight segment (grid cells around its bounds).
                const pad = 30;
                const gx0 = Math.floor((Math.min(ax, bx) - pad) / CELL);
                const gx1 = Math.floor((Math.max(ax, bx) + pad) / CELL);
                const gz0 = Math.floor((Math.min(az, bz) - pad) / CELL);
                const gz1 = Math.floor((Math.max(az, bz) + pad) / CELL);
                for (let gx = gx0; gx <= gx1; gx++) {
                    for (let gz = gz0; gz <= gz1; gz++) {
                        const cell = treeGrid[gx + "," + gz];
                        if (!cell) {
                            continue;
                        }
                        for (let i = 0; i < cell.length; i++) {
                            consider(cell[i], detailedTreeFadeSpec(cell[i]));
                        }
                    }
                }
                // Streamed forest trees around the segment midpoint.
                if (typeof forestStreamer !== "undefined" && forestStreamer) {
                    const midX = (ax + bx) / 2, midZ = (az + bz) / 2;
                    const reach = Math.hypot(bx - ax, bz - az) / 2 + 12;
                    forestStreamer.entriesNear(midX, midZ, reach).forEach(function (entry) {
                        consider(entry, streamedTreeFadeSpec(entry));
                    });
                }
            }
            // Smooth every fading/restoring tree toward its target; no popping.
            const step = 1 - Math.exp(-dt * 6.5);
            fadedTrees.forEach(function (state, tree) {
                if ((searching || ownEyes) && !targets.has(tree)) {
                    state.goal.fill(1);
                }
                if (state.list !== piecesOf(tree)) {
                    aimPieces(tree, state, tree.streamed ? streamedTreeFadeSpec(tree) : detailedTreeFadeSpec(tree), ax, ay, az, bx, by, bz);
                }
                if (!movePieces(state, step) && !targets.has(tree)) {
                    fadedTrees.delete(tree);
                }
            });
            // Trees of single meshes fade through their materials' uniforms.
            fadeUniformTrees.forEach(function (tree) {
                const goals = new Map();
                tree.meshes().forEach(function (mesh) {
                    const e = mesh.matrixWorld.elements;
                    let goal = 1;
                    const wood = mesh.material.userData.fadeWood;
                    if (!ownEyes && Math.hypot(e[12] - bx, e[14] - bz) < 90) {
                        goal = pieceFade(mesh.matrixWorld, boxOf(mesh.geometry), wood, ax, ay, az, bx, by, bz);
                    }
                    goals.set(mesh.material, Math.min(goal, goals.has(mesh.material) ? goals.get(mesh.material) : 1));
                });
                goals.forEach(function (goal, material) {
                    const now = tree.now.has(material) ? tree.now.get(material) : 1;
                    let next = now + (goal - now) * step;
                    if (Math.abs(next - goal) < 0.01) {
                        next = goal;
                    }
                    tree.now.set(material, next);
                    material.userData.fadeUniform.value = next;
                });
            });
            fadeDirtyAttrs.forEach(function (attr) {
                attr.needsUpdate = attr.owner.userData.changed = true;
            });
            fadeDirtyAttrs.clear();
            drawGhosts();
        }

        return {
            meadowRng, windTime, windForce, addWind, FADE_PARTS, addTreeFade, ensureFadeAttribute, registerFadeUniformTree,
            fadedTrees, updateTreeFading, treesNear
        };
    }

    InselAdventure.TreeFading = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.TreeFading;
    }
})(typeof window !== "undefined" ? window : globalThis);
