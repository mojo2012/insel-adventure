/**
 * Insel Adventure - the materials of the game on WebGPU.
 *
 * Every material stays what it is for WebGL: a classic one of Three.js, mostly
 * with onBeforeCompile, or a ShaderMaterial. When Three.js's node renderer
 * asks how to draw one, we write out the skeleton of the classic shader with
 * its #include marks, let onBeforeCompile put its pieces in, and hand the
 * result to glsl-nodes.js. Light, shadows and surroundings come from Three.js.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /* The classic shaders in short. cut() is where Three.js's nodes take over. */
    const VERTEX = [
        "#include <common>", "#include <fog_pars_vertex>",
        "varying vec3 vColor; varying float vColorAlpha; varying vec2 vMapUv; varying vec2 vBumpMapUv;",
        "void main() {",
        "#include <uv_vertex>", "#include <color_vertex>", "#include <beginnormal_vertex>", "#include <begin_vertex>",
        "vec3 localAt = transformed, localNormal = objectNormal;",
        "#ifdef USE_INSTANCING",
        "localAt = (instanceMatrix * vec4(transformed, 1.0)).xyz;",
        "{ vec3 a = instanceMatrix[0].xyz, b = instanceMatrix[1].xyz, c = instanceMatrix[2].xyz;",
        "  vec3 n = objectNormal / max(vec3(dot(a, a), dot(b, b), dot(c, c)), vec3(1e-12)); localNormal = a * n.x + b * n.y + c * n.z; }",
        "#endif",
        "cut();",
        "vec4 mvPosition = modelViewMatrix * vec4(positionLocal, 1.0);",
        "gl_Position = projectionMatrix * mvPosition;",
        "#include <project_vertex>", "#include <fog_vertex>",
        "}"].join("\n");
    const POINTS_VERTEX = [
        "#include <common>",
        "attribute vec3 color; varying vec3 vColor; uniform float uShare[1];",
        "void main() {",
        "#include <color_vertex>", "#include <begin_vertex>",
        "vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);",
        "gl_Position = projectionMatrix * mvPosition;",
        "#include <project_vertex>",
        "gl_PointSize = size * uShare[0];",
        "#ifdef USE_SIZEATTENUATION",
        "gl_PointSize = size * drawnSize.y * 0.5 / -mvPosition.z;",
        "#endif",
        "}"].join("\n");
    const POINTS_FRAGMENT = [
        "#include <common>", "varying vec3 vColor;",
        "#ifdef USE_MAP", "uniform sampler2D map;", "#endif",
        "void main() {",
        "#include <clipping_planes_fragment>",
        "vec4 diffuseColor = vec4(diffuse, opacity);",
        "#ifdef USE_MAP", "diffuseColor *= texture2D(map, gl_PointCoord);", "#endif",
        "#ifdef USE_COLOR", "diffuseColor.rgb *= vColor;", "#endif",
        "#include <color_fragment>", "#include <alphatest_fragment>",
        "gl_FragColor = diffuseColor;", "}"].join("\n");
    const FRAGMENT = [
        "#include <common>", "#include <fog_pars_fragment>",
        "varying vec3 vColor; varying float vColorAlpha; varying vec2 vMapUv; varying vec2 vBumpMapUv;",
        "#ifdef USE_MAP", "uniform sampler2D map;", "#endif",
        "#ifdef USE_BUMPMAP", "uniform sampler2D bumpMap;", "#endif",
        "void main() {",
        "#include <clipping_planes_fragment>",
        "vec4 diffuseColor = vec4(diffuse, opacity);",
        "#include <map_fragment>", "#include <color_fragment>", "#include <alphatest_fragment>",
        "#include <roughnessmap_fragment>", "#include <metalnessmap_fragment>",
        "#include <normal_fragment_begin>", "#include <normal_fragment_maps>",
        "#include <LIGHTS_FRAGMENT>",
        "cut();",
        "#include <lights_fragment_end>",
        "cut();",
        "#include <opaque_fragment>",
        "}"].join("\n");

    const CHUNKS = {
        common: "", clipping_planes_fragment: "", project_vertex: "", opaque_fragment: "", colorspace_fragment: "", lights_basic_fragment: "",
        uv_vertex: "#ifdef USE_MAP\nvMapUv = (mapTransform * vec3(uv, 1.0)).xy;\n#endif\n#ifdef USE_BUMPMAP\nvBumpMapUv = (bumpMapTransform * vec3(uv, 1.0)).xy;\n#endif",
        color_vertex: "#ifdef USE_COLOR\nvColor = color;\n#endif\n#ifdef USE_INSTANCING_COLOR\n#ifdef USE_COLOR\nvColor = color * instanceColor;\n#else\nvColor = instanceColor;\n#endif\n#endif\n#ifdef USE_COLOR_ALPHA\nvColorAlpha = colorWhole.a;\n#endif",
        beginnormal_vertex: "vec3 objectNormal = normal;",
        begin_vertex: "vec3 transformed = position;",
        fog_pars_vertex: "#ifdef USE_FOG\nvarying vec3 vFogView;\n#endif",
        fog_vertex: "#ifdef USE_FOG\nvFogView = mvPosition.xyz;\n#endif",
        map_fragment: "#ifdef USE_MAP\ndiffuseColor *= texture2D(map, vMapUv);\n#endif",
        color_fragment: "#if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)\ndiffuseColor.rgb *= vColor;\n#endif\n#ifdef USE_COLOR_ALPHA\ndiffuseColor.a *= vColorAlpha;\n#endif",
        alphatest_fragment: "#ifdef USE_ALPHATEST\nif (diffuseColor.a < alphaTest) discard;\n#endif",
        roughnessmap_fragment: "float roughnessFactor = roughness;",
        metalnessmap_fragment: "float metalnessFactor = metalness;",
        normal_fragment_begin: [
            "#ifdef FLAT_SHADED",
            "vec3 normal = normalize(cross(dFdx(-vViewPosition), dFdy(-vViewPosition)));",
            "#else",
            "vec3 normal = normalize(vNormal);",
            "#ifdef DOUBLE_SIDED", "normal *= gl_FrontFacing ? 1.0 : -1.0;", "#endif",
            "#endif"].join("\n"),
        normal_fragment_maps: [
            "#ifdef USE_BUMPMAP",
            "{",
            "  vec2 bumpX = dFdx(vBumpMapUv), bumpY = dFdy(vBumpMapUv);",
            "  float bumpHere = texture2D(bumpMap, vBumpMapUv).x;",
            "  vec2 rise = bumpScale * vec2(texture2D(bumpMap, vBumpMapUv + bumpX).x - bumpHere, texture2D(bumpMap, vBumpMapUv + bumpY).x - bumpHere);",
            "  vec3 bumpSx = normalize(dFdx(-vViewPosition)), bumpSy = normalize(dFdy(-vViewPosition));",
            "  vec3 bumpR1 = cross(bumpSy, normal), bumpR2 = cross(normal, bumpSx);",
            "  float bumpDet = dot(bumpSx, bumpR1);",
            "#ifdef DOUBLE_SIDED", "  bumpDet *= gl_FrontFacing ? 1.0 : -1.0;", "#endif",
            "  normal = normalize(abs(bumpDet) * normal - sign(bumpDet) * (rise.x * bumpR1 + rise.y * bumpR2));",
            "}",
            "#endif"].join("\n")
    };
    /** Set by install: pieces that atmosphere.js puts into every material. */
    let shared = { uniforms: {} }, sun = null;
    const matrices = new WeakMap(), trees = new Map(), around = new WeakMap();

    function include(source) {
        for (let i = 0; i < 4 && /#include/.test(source); i++) {
            source = source.replace(/^[ \t]*#include <(\w+)>/gm, function (_, name) {
                if (!(name in CHUNKS)) {
                    throw new Error("no shader part " + name);
                }
                return CHUNKS[name];
            });
        }
        return source;
    }
    /** Parsing costs time, and many materials share their text. */
    function treeOf(source, defines) {
        const key = JSON.stringify(defines) + source;
        let tree = trees.get(key);
        if (!tree) {
            trees.set(key, tree = InselAdventure.GlslNodes.parse(include(source), defines));
        }
        return tree;
    }

    function transformOf(THREE, map) {
        let holder = matrices.get(map);
        if (!holder) {
            matrices.set(map, holder = { get value() {
                if (map.matrixAutoUpdate) {
                    map.updateMatrix();
                } return map.matrix;
            } });
        }
        return InselAdventure.GlslNodes.link(THREE, holder, "mat3");
    }

    /** What one material needs while its two stages are put together. */
    class Shader {
        constructor(THREE, builder) {
            const material = builder.material, object = builder.object, points = !!object.pointsGeometry;
            this.THREE = THREE; this.material = material; this.builder = builder;
            this.basic = !!(material.isMeshBasicMaterial || material.isPointsMaterial || material.isLineBasicMaterial || material.isSpriteMaterial);
            const defines = this.defines = Object.assign({}, material.defines), own = !!material.isShaderMaterial;
            function set(name, on) {
                if (on) {
                    defines[name] = "1";
                }
            }
            this.topDown = builder.renderer.coordinateSystem === THREE.WebGPUCoordinateSystem;
            set("WEBGPU", this.topDown); set("USE_FOG", material.fog && builder.fogNode);
            set("USE_MAP", material.map); set("USE_BUMPMAP", material.bumpMap);
            set("USE_COLOR", material.vertexColors && builder.geometry.hasAttribute("color"));
            /* Colours with a fourth number: earth and torn cloth fray out where it is low. */
            set("USE_COLOR_ALPHA", !own && !points && defines.USE_COLOR && builder.geometry.getAttribute("color").itemSize === 4);
            set("USE_ALPHATEST", material.alphaTest > 0); set("FLAT_SHADED", material.flatShading || !own && !this.basic && !builder.geometry.hasAttribute("normal"));
            set("DOUBLE_SIDED", material.side === THREE.DoubleSide); set("FLIP_SIDED", material.side === THREE.BackSide);
            set("NUM_DIR_LIGHTS", !this.basic && sun); set("USE_SIZEATTENUATION", material.sizeAttenuation);
            const text = this.text = {
                uniforms: own ? material.uniforms : {},
                vertexShader: own ? material.vertexShader : points ? POINTS_VERTEX : VERTEX,
                fragmentShader: own ? material.fragmentShader : points ? POINTS_FRAGMENT : FRAGMENT.replace("LIGHTS_FRAGMENT",
                    this.basic ? "lights_basic_fragment" : material.isMeshLambertMaterial ? "lights_lambert_fragment" : "lights_physical_fragment")
            };
            if (!own && Object.prototype.hasOwnProperty.call(material, "onBeforeCompile")) {
                material.onBeforeCompile(text, null);
            }
            this.uniforms = Object.assign({}, shared.uniforms, text.uniforms);
            this.vertexDefines = Object.assign({}, defines);
            if (object.isInstancedMesh) {
                this.vertexDefines.USE_INSTANCING = "1";
                if (object.instanceColor) {
                    this.vertexDefines.USE_INSTANCING_COLOR = defines.USE_INSTANCING_COLOR = "1";
                }
            }
            if (material.map) {
                this.uniforms.map = { value: material.map };
            }
            if (material.bumpMap) {
                this.uniforms.bumpMap = { value: material.bumpMap };
            }
        }
        names() {
            const THREE = this.THREE, T = THREE.TSL, material = this.material;
            const names = {
                cameraPosition: T.cameraPosition, viewMatrix: T.cameraViewMatrix, projectionMatrix: T.cameraProjectionMatrix, modelMatrix: T.modelWorldMatrix,
                modelViewMatrix: T.cameraViewMatrix.mul(T.modelWorldMatrix), drawnSize: T.screenSize,
                diffuse: function () {
                    return T.materialReference("color", "color");
                }, opacity: function () {
                    return T.materialReference("opacity", "float");
                }
            };
            ["roughness", "metalness", "alphaTest", "bumpScale"].forEach(function (name) {
                names[name] = function () {
                    return T.materialReference(name, "float");
                };
            });
            names.size = function () {
                return T.materialReference("size", "float").mul(T.screenDPR);
            };
            if (material.map) {
                names.mapTransform = transformOf(THREE, material.map);
            }
            if (material.bumpMap) {
                names.bumpMapTransform = transformOf(THREE, material.bumpMap);
            }
            return names;
        }
        vertex(hooks) {
            const THREE = this.THREE, T = THREE.TSL, object = this.builder.object, geometry = this.builder.geometry;
            const names = Object.assign(this.names(), { gl_VertexID: T.int(T.vertexIndex), positionLocal: T.positionLocal });
            this.at = names.gl_Position = T.property("vec4", "clipAt"); this.dot = names.gl_PointSize = T.property("float", "dotSize");
            const program = new InselAdventure.GlslNodes.Program(THREE, treeOf(this.text.vertexShader, this.vertexDefines), { uniforms: this.uniforms, geometry: geometry, names: names, tag: "v", hold: object.isInstancedMesh ? { instanceMatrix: "mat4" } : {}, hooks: hooks, topDown: this.topDown });
            ["position", "normal", "uv", "color"].forEach(function (name) {
                names[name] = function () {
                    /* A geometry without normals (empty ghost, line, points) gets
                       a plain up normal instead of a missing-attribute warning. */
                    if (name === "normal" && !geometry.hasAttribute("normal")) {
                        return T.vec3(0, 1, 0);
                    }
                    return program.attribute(name, name === "uv" ? "vec2" : "vec3");
                };
            });
            if (this.defines.USE_COLOR_ALPHA) {
                /* Read once with all four numbers: Three.js takes a second reading for the same as the first. */
                Object.assign(names, { colorWhole: function () {
                    return program.attribute("color", "vec4");
                }, color: function () {
                    return program.attribute("color", "vec4").rgb;
                } });
            }
            if (object.isInstancedMesh) {
                const pooled = object.userData.pool && InselAdventure.WebGpuCulling.current.instance(false);
                names.instanceMatrix = pooled ? pooled.matrix : InselAdventure.WebGpuSteady.matrixNode(THREE);
                if (pooled) {
                    names.aFade = pooled.fade; names.instanceColor = pooled.color;
                } else if (object.instanceColor) {
                    names.instanceColor = InselAdventure.WebGpuSteady.colorNode(THREE);
                }
            }
            return program;
        }
        /** The vertex stage of a shader that computes gl_Position itself. */
        whole() {
            const T = this.THREE.TSL, program = this.vertex({});
            this.dot.assign(1);
            program.main();
            if (this.builder.object.pointsGeometry) {
                /* A point is a small square: WebGPU knows only points of one pixel. */
                const i = T.vertexIndex, corner = T.vec2(T.select(i.equal(1).or(i.equal(2)).or(i.equal(4)), 1, -1), T.select(i.greaterThan(1).and(i.notEqual(3)), 1, -1)).toVar();
                T.varyingProperty("vec2", "vPointCoord").assign(corner.mul(T.vec2(0.5, -0.5)).add(0.5));
                this.at.xy.assign(this.at.xy.add(corner.mul(this.dot).div(T.screenSize).mul(this.at.w)));
            }
            return this.at;
        }
        fragment(hooks) {
            const THREE = this.THREE, T = THREE.TSL, names = this.names();
            /** @type {any} */
            this.sunLit = T.property("float", "sunLit");   // webgpu-shadow.js sets it where shadows fall
            Object.assign(names, {
                sunLit: this.sunLit, gl_FragCoord: T.screenCoordinate, gl_FrontFacing: T.frontFacing, gl_PointCoord: T.varyingProperty("vec2", "vPointCoord"),
                vViewPosition: T.positionView.negate(), vNormal: this.builder.geometry.hasAttribute("normal") ? (this.defines.FLIP_SIDED ? T.normalViewGeometry.negate() : T.normalViewGeometry) : T.vec3(0, 1, 0)
            });
            this.color = names.gl_FragColor = T.property("vec4", "pixelColor");
            this.outgoing = names.outgoingLight = T.property("vec3", "outgoing");
            /** @type {any} */
            this.light = names.reflectedLight = {};
            ["directDiffuse", "directSpecular", "indirectDiffuse", "indirectSpecular"].forEach(function (k) {
                names.reflectedLight[k] = T.property("vec3", k + "Sum");
            });
            if (sun) {
                names.directionalLights = [sunNodes(THREE)];
            }
            this.program = new InselAdventure.GlslNodes.Program(THREE, treeOf(this.text.fragmentShader, this.defines), { uniforms: this.uniforms, geometry: this.builder.geometry, names: names, hold: { vViewPosition: "vec3", vNormal: "vec3" }, hooks: hooks, topDown: this.topDown });
            return this.program;
        }
    }
    let sunKnown = null;
    function sunNodes(THREE) {
        if (sunKnown) {
            return sunKnown;
        }
        const T = THREE.TSL, way = new THREE.Vector3(), color = new THREE.Color();
        const direction = T.uniform(way).setGroup(T.renderGroup).onRenderUpdate(function (frame) {
            way.copy(sun.position).sub(sun.target.position).transformDirection(frame.camera.matrixWorldInverse);
        });
        return (sunKnown = { direction: direction, color: T.uniform(color).setGroup(T.renderGroup).onRenderUpdate(function () {
            color.copy(sun.color).multiplyScalar(sun.visible ? sun.intensity : 0);
        }) });
    }

    /**
     * main() stops at every cut(): the pieces between them run where Three.js
     * is at that point. Splitting the list of statements keeps their variables.
     */
    function pieces(program) {
        program.begin();
        const list = program.tree.functions.main[0].body.list, scope = Object.create(program.scope), parts = [/** @type {any[]} */ ([])];
        list.forEach(function (s) {
            if (s.k === "do" && s.e.name === "cut") {
                parts.push([]);
            } else {
                parts[parts.length - 1].push(s);
            }
        });
        return { scope: scope, run: function (i) {
            program.list(parts[i], scope, { type: "void" }, 0);
        } };
    }

    /** The photographed surroundings, blurred for every direction and roughness. */
    function surroundings(THREE, node) {
        if (!node.isTextureNode) {
            return node;
        }
        if (!around.has(node.value)) {
            around.set(node.value, THREE.TSL.pmremTexture(node.value));
        }
        return around.get(node.value);
    }

    /**
     * See-through trees are drawn twice, first their depth and then their colour where it is not
     * behind that (tree-ghosts.js). Without this word the card may compute the place of a corner
     * a hair differently each time, even with the same shader, and strips of them are missing.
     * @param {any} builder the WGSL builder of Three.js
     */
    function samePlaceEveryTime(builder) {
        const varyings = builder.getVaryings;
        builder.getVaryings = function (/** @type {string} */ stage) {
            const text = varyings.call(builder, stage);
            return stage === "vertex" ? text.replace("@builtin( position )", "@invariant @builtin( position )") : text;
        };
    }

    /** A node material that draws like the classic one with its pieces of GLSL. */
    function classic(THREE, Base) {
        const T = THREE.TSL;
        return class extends Base {
            constructor(...options) {
                super(...options);
                /** @type {Shader} */ this.shader;
                /** @type {{ scope: any, run: (part: number) => void }} */ this.part;
            }
            setup(builder) {
                this.shader = new Shader(THREE, builder);
                if (this.shader.defines.TREE_GHOST) {
                    samePlaceEveryTime(builder);
                }
                return super.setup(builder);
            }
            setupPosition(builder) {
                const part = pieces(this.shader.vertex({}));
                part.run(0);
                T.positionLocal.assign(part.scope.localAt);
                /* Even to be assigned, normalLocal asks the geometry for its normals: marks,
                   lines and sparks have none, and Three.js would warn about each of them. */
                if (builder.geometry.hasAttribute("normal")) {
                    T.normalLocal.assign(part.scope.localNormal);
                }
                if (builder.object.isSkinnedMesh) {
                    super.setupPosition(builder);
                }
                part.run(1);
                this.clip = this.shader.at;
                return T.positionLocal;
            }
            setupVertex(builder) {
                super.setupVertex(builder); return this.clip;
            }
            setupDiffuseColor(builder) {
                this.shader.fragment({});
                this.shader.sunLit.assign(1);
                this.part = pieces(this.shader.program);
                this.part.run(0);
                const s = this.part.scope;
                T.diffuseColor.assign(s.diffuseColor);
                if (builder.isOpaque()) {
                    T.diffuseColor.a.assign(1);
                }
                this.roughnessNode = s.roughnessFactor; this.metalnessNode = s.metalnessFactor;
            }
            setupNormal() {
                return this.part.scope.normal;
            }
            setupLightingModel(builder) {
                const model = super.setupLightingModel(builder), start = model.start, self = this;
                if (this.shader.basic) {
                    return model;
                }
                model.start = function (b) {
                    const theirs = b.context.reflectedLight, ours = self.shader.light;
                    start.call(model, b);
                    Object.keys(ours).forEach(function (k) {
                        ours[k].assign(theirs[k]);
                    });
                    /* WebGL gives Lambert materials the light of the surroundings too. */
                    if (b.material.isMeshLambertMaterial && b.environmentNode) {
                        const glow = surroundings(THREE, b.environmentNode).context({ getUV: function () {
                            return T.normalWorld;
                        }, getTextureLevel: function () {
                            return T.float(1);
                        } });
                        ours.indirectDiffuse.addAssign(T.diffuseColor.rgb.mul(glow.rgb).mul(T.materialEnvIntensity));
                    }
                    self.part.run(1);
                    Object.keys(ours).forEach(function (k) {
                        theirs[k].assign(ours[k]);
                    });
                };
                return model;
            }
            setupOutput(builder, output) {
                this.shader.outgoing.assign(output.rgb);
                this.part.run(2);
                return super.setupOutput(builder, T.vec4(this.shader.outgoing, output.a));
            }
        };
    }
    /** One whose shader is all ours. */
    function written(THREE) {
        const T = THREE.TSL;
        return class extends THREE.NodeMaterial {
            setup(builder) {
                const shader = new Shader(THREE, builder);
                this.vertexNode = T.Fn(function () {
                    return shader.whole();
                })();
                this.fragmentNode = T.Fn(function () {
                    shader.fragment({}).main(); return shader.color;
                })();
                this.lights = false;
                if (builder.material.isShaderMaterial) {
                    this.fog = false;
                }   // its text does that itself
                return super.setup(builder);
            }
        };
    }

    let ShadowMaterial = null;
    /** Draws only depth, for the shadow map; three.js hands on map and alpha test. */
    function shadowMaterial(THREE) {
        const T = THREE.TSL;
        if (!ShadowMaterial) {
            ShadowMaterial = class extends THREE.NodeMaterial {
                setupPosition(builder) {
                    if (!builder.object.isInstancedMesh) {
                        return super.setupPosition(builder);
                    }
                    const matrix = builder.object.userData.pool ? InselAdventure.WebGpuCulling.current.instance(true).matrix : InselAdventure.WebGpuSteady.matrixNode(THREE);
                    T.positionLocal.assign(matrix.mul(T.vec4(T.positionLocal, 1)).xyz);
                    return T.positionLocal;
                }
            };
        }
        const material = new ShadowMaterial();
        material.colorNode = T.vec4(0, 0, 0, 1);
        material.isShadowPassMaterial = true;
        material.blending = THREE.NoBlending; material.fog = false; material.lights = false;
        return material;
    }

    /** For scene.fogNode: the colour of a thing seen through the air between it and the eye. */
    function haze(THREE) {
        const T = THREE.TSL;
        return T.Fn(function () {
            const pixel = T.property("vec4", "hazy"), names = { cameraPosition: T.cameraPosition, viewMatrix: T.cameraViewMatrix, gl_FragColor: pixel, vFogView: T.positionView };
            pixel.assign(T.output);
            const tree = treeOf("#include <fog_pars_fragment>\nvoid main() {\n#include <tonemapping_fragment>\n}", { USE_FOG: "1", HAZE_ONLY: "1" });
            new InselAdventure.GlslNodes.Program(THREE, tree, { uniforms: shared.uniforms, names: names, tag: "h", hold: { vFogView: "vec3" } }).main();
            return pixel;
        })();
    }

    /** Stand-ins for what only the WebGL build of Three.js has. */
    function fillGaps(THREE) {
        THREE.WebGLRenderTarget = THREE.RenderTarget;
        THREE.UniformsUtils = {
            merge: function (list) {
                return Object.assign({}, ...list.map(THREE.UniformsUtils.clone));
            },
            clone: function (from) {
                const to = {};
                Object.keys(from).forEach(function (k) {
                    const v = from[k].value; to[k] = { value: v && v.clone && !v.isTexture ? v.clone() : v };
                });
                return to;
            }
        };
        THREE.UniformsLib = { fog: {}, lights: {} };
        THREE.ShaderMaterial = class extends THREE.Material {
            constructor(options) {
                super();
                this.isShaderMaterial = true; this.type = "ShaderMaterial";
                this.uniforms = {}; this.defines = {}; this.vertexShader = this.fragmentShader = ""; this.fog = false;
                options = Object.assign({}, options);
                delete options.lights; delete options.glslVersion; delete options.extensions; delete options.toneMapped;
                const self = this;
                ["uniforms", "defines", "vertexShader", "fragmentShader"].forEach(function (k) {
                    if (options[k]) {
                        self[k] = options[k];
                    } delete options[k];
                });
                this.setValues(options);
                /* Three.js looks for changes only where it finds a node: without one a new texture goes unnoticed. */
                this.watched = THREE.TSL.float(0);
            }
        };
        InselAdventure.WebGpuSteady.shareShaders(THREE);
        /* Points become squares that share the attributes of the points. */
        THREE.Points = class extends THREE.Mesh {
            constructor(geometry, material) {
                const squares = new THREE.InstancedBufferGeometry();
                Object.keys(geometry.attributes).forEach(function (name) {
                    const a = geometry.attributes[name];
                    a.isInstancedBufferAttribute = true; a.meshPerAttribute = 1;
                    squares.setAttribute(name, a);
                });
                squares.setIndex([0, 1, 2, 3, 4, 5]);
                squares.instanceCount = geometry.attributes.position.count;
                super(squares, material);
                this.pointsGeometry = geometry;
                geometry.setDrawRange = function (_from, n) {
                    squares.instanceCount = Math.min(n, geometry.attributes.position.count);
                };
                if (geometry.drawRange.count < Infinity) {
                    squares.instanceCount = geometry.drawRange.count;
                }
                squares.boundingSphere = geometry.boundingSphere;
            }
        };
    }

    /** parts: { uniforms, air, haze, wet, cave } from atmosphere.js, for all materials. */
    function install(THREE, renderer, parts) {
        shared = parts;
        Object.assign(THREE.UniformsLib.fog, parts.uniforms);
        CHUNKS.fog_pars_fragment = "#ifdef USE_FOG\n#ifndef HAZE_ONLY\nvarying vec3 vFogView;\n#endif\n" + parts.air + parts.haze + "\n#endif";
        CHUNKS.fog_fragment = "";
        CHUNKS.lights_physical_fragment = parts.wet.replace("WET_GLOSS", "roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.34), soaked * 0.75);");
        CHUNKS.lights_lambert_fragment = parts.wet.replace("WET_GLOSS", "");
        CHUNKS.lights_fragment_end = parts.cave;
        CHUNKS.tonemapping_fragment = [
            "#ifdef USE_FOG",
            "{",
            "  vec3 hazeRay = (vec4(vFogView, 0.0) * viewMatrix).xyz;",
            "  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor(normalize(hazeRay)), hazeAmount(cameraPosition, hazeRay));",
            "  if (uAtmos[3].w > 0.0) gl_FragColor.rgb = mix(gl_FragColor.rgb, clearSky(normalize(hazeRay)), farVeil(length(hazeRay)));",
            "}",
            "#endif"].join("\n");
        /* Nodes hold uniforms of their material, so materials must not share them. */
        Object.defineProperty(THREE.Material.prototype, "nodesOf", { get: function () {
            return "m" + this.id;
        } });
        const library = renderer.library, before = library.fromMaterial, kinds = {
            MeshStandardMaterial: classic(THREE, THREE.MeshStandardNodeMaterial), MeshLambertMaterial: classic(THREE, THREE.MeshLambertNodeMaterial),
            MeshBasicMaterial: classic(THREE, THREE.MeshBasicNodeMaterial), PointsMaterial: written(THREE), ShaderMaterial: written(THREE)
        };
        library.fromMaterial = function (material) {
            const Kind = !material.isNodeMaterial && kinds[material.type];
            if (!Kind) {
                return before.call(library, material);
            }
            const node = new Kind();   // one for every drawn thing; their WGSL is compiled once
            for (const key in material) {
                if (key !== "type" && key !== "nodesOf" && key !== "onBeforeCompile" && key !== "customProgramCacheKey") {
                    node[key] = material[key];
                }
            }
            return node;
        };
    }

    InselAdventure.WebGpuMaterials = { fillGaps: fillGaps, install: install, haze: haze, shadowMaterial: shadowMaterial, samePlaceEveryTime: samePlaceEveryTime, light: function (light) {
        sun = light;
    } };
})(typeof window !== "undefined" ? window : globalThis);
