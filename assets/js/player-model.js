/**
 * Insel Adventure - the player character.
 *
 * The figure is a file (assets/models/figure): skin, clothes, leather and hair over one
 * skeleton, about 1.84 m tall, looking along +Z, its left side is +X; the empties hold-<tool> and
 * stow-<tool> say where a tool is held and where it hangs otherwise. Here it gets the
 * grain of its materials, bones of its own and the tools (assets/models/tools).
 *
 * InselAdventure.PlayerModel.create(THREE, options) returns the root group
 * and the named joints that player-animation.js moves.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp, smooth = MathUtils.smooth;

    /* ---------- Materials ---------- */
    /** Tileable grey height textures for skin, cloth, leather and hair. */
    function detailTexture(THREE, kind) {
        const size = 256, data = new Uint8Array(size * size * 4), TAU = Math.PI * 2;
        let seed = 7;
        function rnd() {
            seed = seed * 16807 % 2147483647; return seed / 2147483647;
        }
        function lattice(n) {
            const g = [];
            for (let i = 0; i < n * n; i++) {
                g.push(rnd());
            }
            return function (u, v) {
                const x = u * n, y = v * n, x0 = Math.floor(x), y0 = Math.floor(y);
                const fx = smooth(0, 1, x - x0), fy = smooth(0, 1, y - y0);
                function at(a, b) {
                    return g[(a % n) + (b % n) * n];
                }
                return mix(mix(at(x0, y0), at(x0 + 1, y0), fx), mix(at(x0, y0 + 1), at(x0 + 1, y0 + 1), fx), fy);
            };
        }
        const points = [], cells = 14;
        for (let p = 0; p < cells * cells; p++) {
            points.push([rnd(), rnd()]);
        }
        /** Distance to the nearest cell border: leather grain. */
        function grain(u, v) {
            const x = u * cells, y = v * cells, x0 = Math.floor(x), y0 = Math.floor(y);
            let a = 9, b = 9;
            for (let j = -1; j <= 1; j++) {
                for (let i = -1; i <= 1; i++) {
                    const q = points[(x0 + i + cells) % cells + (y0 + j + cells) % cells * cells];
                    const d = Math.hypot(x0 + i + q[0] - x, y0 + j + q[1] - y);
                    if (d < a) {
                        b = a; a = d;
                    } else if (d < b) {
                        b = d;
                    }
                }
            }
            return smooth(0, 0.35, b - a);
        }
        const coarse = lattice(8), mid = lattice(32), fine = lattice(128);
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const u = x / size, v = y / size;
                let h;
                if (kind === "cloth") {
                    const warp = Math.sin(u * TAU * 32), weft = Math.sin(v * TAU * 32);
                    h = 0.5 + 0.22 * (warp * weft > 0 ? Math.abs(warp) : -Math.abs(weft)) + (mid(u, v) - 0.5) * 0.3 + (coarse(u, v) - 0.5) * 0.3;
                } else if (kind === "leather") {
                    h = 0.25 + grain(u, v) * 0.35 + mid(u, v) * 0.15 + coarse(u, v) * 0.25;
                } else {
                    h = 0.3 + fine(u, v) * 0.25 + mid(u, v) * 0.2 + coarse(u, v) * 0.15;
                }
                const o = (y * size + x) * 4;
                data[o] = data[o + 1] = data[o + 2] = clamp(h, 0, 1) * 255; data[o + 3] = 255;
            }
        }
        const tex = new THREE.DataTexture(data, size, size);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.generateMipmaps = true;
        tex.anisotropy = 4;
        tex.needsUpdate = true;
        return tex;
    }
    /**
     * Standard material with triplanar detail in bind-pose space, so the grain
     * sticks to the surface while it bends and no UV layout is needed.
     */
    /* What is closer to the camera than this is the own head, seen from inside.
       Only the picture leaves it out: the shadow keeps its head. */
    const OWN_HEAD = "#include <clipping_planes_fragment>\nif (dot(vViewPosition, vViewPosition) < 0.085) discard;";
    function besideOwnHead(material) {
        material.onBeforeCompile = function (shader) {
            shader.fragmentShader = shader.fragmentShader.replace("#include <clipping_planes_fragment>", OWN_HEAD);
        };
        material.customProgramCacheKey = function () {
            return "player-head";
        };
        return material;
    }
    function detailMaterial(THREE, options) {
        const m = new THREE.MeshStandardMaterial({
            vertexColors: true, roughness: options.roughness, metalness: 0,
            side: options.doubleSide ? THREE.DoubleSide : THREE.FrontSide
        });
        m.onBeforeCompile = function (shader) {
            shader.uniforms.uDetail = { value: options.texture };
            shader.uniforms.uDetailParams = {
                value: new THREE.Vector4(options.scale, options.contrast, options.bump, options.rim || 0)
            };
            shader.vertexShader = "varying vec3 vBindPos;\nvarying vec3 vBindNormal;\n" +
        shader.vertexShader.replace("#include <begin_vertex>",
            "#include <begin_vertex>\nvBindPos = position;\nvBindNormal = normal;");
            shader.fragmentShader = [
                "varying vec3 vBindPos;", "varying vec3 vBindNormal;",
                "uniform sampler2D uDetail;", "uniform vec4 uDetailParams;",
                "float detailHeight() {",
                "  vec3 w = pow(abs(normalize(vBindNormal)), vec3(4.0)); w /= w.x + w.y + w.z;",
                "  vec3 p = vBindPos * uDetailParams.x;",
                "  return texture2D(uDetail, p.zy).r * w.x + texture2D(uDetail, p.xz).r * w.y + texture2D(uDetail, p.xy).r * w.z;",
                "}\n"].join("\n") + shader.fragmentShader
                .replace("#include <clipping_planes_fragment>", OWN_HEAD)
                .replace("#include <color_fragment>", [
                    "#include <color_fragment>",
                    "float detailH = detailHeight();",
                    "diffuseColor.rgb *= 1.0 + (detailH - 0.5) * uDetailParams.y;"].join("\n"))
                .replace("#include <roughnessmap_fragment>", [
                    "#include <roughnessmap_fragment>",
                    "roughnessFactor = clamp(roughnessFactor + (0.5 - detailH) * 0.35, 0.05, 1.0);"].join("\n"))
                .replace("#include <normal_fragment_maps>", [
                    "#include <normal_fragment_maps>",
                    "{",
                    "  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);",
                    "  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);",
                    "  float det = dot(sx, r1);",
                    "  vec3 g = sign(det) * (dFdx(detailH) * r1 + dFdy(detailH) * r2) * uDetailParams.z;",
                    "  normal = normalize(abs(det) * normal - g);",
                    "}"].join("\n"))
            /* Soft fuzz or subsurface-like light at grazing angles. */
                .replace("#include <opaque_fragment>", [
                    "outgoingLight += diffuseColor.rgb * uDetailParams.w *",
                    "  pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0) * (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse);",
                    "#include <opaque_fragment>"].join("\n"));
        };
        m.customProgramCacheKey = function () {
            return "player-detail";
        };
        return m;
    }

    /* ---------- Assembly ---------- */
    /** options: models (ModelStore), coarse: the simple figure, for others and slow machines. */
    function create(THREE, options) {
        const file = options.models.file("figure/figure");
        const root = new THREE.Group(), body = new THREE.Group(), parts = { body: body };
        let triangles = 0;
        root.add(body);
        const hips = file.getObjectByName("hips").clone(true);
        body.add(hips);
        hips.traverse(function (o) {
            if (o.isBone) {
                parts[o.name] = o;
            }
            if (o.isMesh && o.material.name === "eye") {
                besideOwnHead(o.material);
            }
        });
        root.updateMatrixWorld(true);

        const cloth = detailTexture(THREE, "cloth"), leather = detailTexture(THREE, "leather"), pores = detailTexture(THREE, "skin");
        const materials = {
            skin: detailMaterial(THREE, { texture: pores, scale: 9, contrast: 0.22, bump: 0.0010, roughness: 0.58, rim: 0.35 }),
            cloth: detailMaterial(THREE, { texture: cloth, scale: 8, contrast: 0.50, bump: 0.0014, roughness: 0.95, rim: 0.45 }),
            leather: detailMaterial(THREE, { texture: leather, scale: 8, contrast: 0.60, bump: 0.0018, roughness: 0.66, doubleSide: true }),
            hair: detailMaterial(THREE, { texture: pores, scale: 14, contrast: 0.5, bump: 0.0012, roughness: 0.62, rim: 0.3 })
        };
        let skeleton = null;
        file.traverse(function (o) {
            if (!o.isSkinnedMesh) {
                return;
            }
            skeleton = skeleton || new THREE.Skeleton(o.skeleton.bones.map(function (bone) {
                return parts[bone.name];
            }));
            const simpler = InselAdventure.FarShapes.of(THREE, o.geometry), shape = options.coarse ? simpler : o.geometry;
            const mesh = new THREE.SkinnedMesh(shape, materials[o.material.name]);
            triangles += shape.index.count / 3;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;   // always on screen; bounds ignore the pose
            root.add(mesh);
            mesh.bind(skeleton, mesh.matrixWorld);
            parts[o.name + "Mesh"] = mesh;
        });

        /* Tools: equipped in the right hand, otherwise stowed. */
        parts.handTools = {};
        parts.beltTools = {};
        file.traverse(function (o) {
            if (o.name.indexOf("hold-") !== 0) {
                return;
            }
            const type = o.name.slice(5), held = hips.getObjectByName(o.name), stowed = hips.getObjectByName("stow-" + type);
            const tool = options.models.piece("tools/" + type), toolModel = tool.group;
            held.add(toolModel);
            toolModel.children.forEach(function (c) {
                if (c.isMesh || c.isLine) {
                    stowed.add(c.clone());
                }
            });
            held.visible = stowed.visible = false;
            parts.handTools[type] = held;
            parts.beltTools[type] = stowed;
            if (InselAdventure.Tools.skill(type, InselAdventure.ToolAbilities.Fishes)) {
                parts.rodTip = tool.part("tip");
                parts.rodIdleLine = tool.part("idleLine");
            }
        });
        /* In the file the arms are spread, for clean shoulders. */
        parts.armL.rotation.z = 0.10;
        parts.armR.rotation.z = -0.10;
        /* Each hand is there open and as a fist; only one of the two is shown. */
        parts.leftFistMesh.visible = parts.rightFistMesh.visible = false;
        return { root: root, parts: parts, triangles: triangles };
    }

    InselAdventure.PlayerModel = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
