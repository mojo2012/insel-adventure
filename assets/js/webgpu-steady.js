/**
 * Insel Adventure - no hitches while new things come into view (WebGPU).
 *
 * Three.js writes a shader anew for every instanced mesh, waits for the graphics
 * card to compile it, and throws it away with the last mesh that used it. Walking
 * into another part of the island would stop the picture each time. Here
 *
 * - instanced meshes of one material share their shader: it reads placeholders,
 *   and every mesh puts its own matrices and colours in their place;
 * - shaders stay as long as their material;
 * - once the game runs, a new shader is compiled aside, and only a few are
 *   written per picture. What waits for its shader shows a moment later. After
 *   a jump to another place the picture waits until all is there;
 * - before the menu opens one thing of every kind on the island is drawn, so
 *   that its shader is there before anybody meets it.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    const LEAST = 6, MOST = 60, SHARE = 0.25;   // ms per picture for writing shaders, by how long pictures take; one is always written
    const JUMP = 15;     // metres between two pictures after which nothing may be missing
    const AT_ONCE = 3;   // the first pictures wait for everything

    /** Time for new shaders in one picture. Pure logic. */
    class Budget {
        constructor() {
            this.pictures = 0; this.spent = 0; this.limit = LEAST; this.last = 0; this.x = this.z = 0; this.warm = false;
        }
        /** now in ms, x and z: where the camera is. */
        begin(now, x, z) {
            if (Math.hypot(x - this.x, z - this.z) > JUMP && !this.warm) {
                this.pictures = 0;
            }
            this.warm = false;
            this.limit = Math.min(MOST, Math.max(LEAST, (now - this.last) * SHARE));
            this.last = now; this.x = x; this.z = z;
            this.pictures++; this.spent = 0;
        }
        /** The next pictures are complete, however long they take. */
        restart() {
            this.pictures = 0;
        }
        /** The next picture is seen from elsewhere, but what is there has been prepared: no waiting. */
        prepared() {
            this.warm = true;
        }
        get running() {
            return this.pictures > AT_ONCE;
        }
        get open() {
            return !this.running || this.spent < this.limit;
        }
    }

    /**
     * Pictures handed to the card that it has not finished. A card slower than the
     * page would get dozens ahead, and then everything stands still until they are done.
     */
    class Queue {
        constructor(most) {
            this.most = most || 8; this.waiting = 0;
        }
        get full() {
            return this.waiting >= this.most;
        }
        /** done: promise that is settled once the card has drawn the picture. */
        add(done) {
            const self = this;
            function gone() {
                self.waiting--;
            }
            this.waiting++;
            done.then(gone, gone);
        }
    }

    let places = null;
    /** Placeholders for what belongs to one instanced mesh. */
    function placeholders(THREE) {
        if (!places) {
            places = { matrix: new THREE.InstancedInterleavedBuffer(new Float32Array(16), 16, 1), color: new THREE.InstancedBufferAttribute(new Float32Array(3), 3) };
        }
        return places;
    }
    /** The matrix of an instance as a node, for any mesh. */
    function matrixNode(THREE) {
        const T = THREE.TSL, from = placeholders(THREE).matrix;
        return T.mat4.apply(T, [0, 4, 8, 12].map(function (at) {
            return T.instancedBufferAttribute(from, "vec4", 16, at);
        }));
    }
    function colorNode(THREE) {
        return THREE.TSL.instancedBufferAttribute(placeholders(THREE).color, "vec3", 3, 0);
    }

    /** Three.js tells instanced meshes apart by their uuid; here it only names the kind of shader they need. */
    function kindOf(mesh) {
        return "instances" + (mesh.instanceColor ? "-tinted" : "") + (mesh.userData && mesh.userData.pool ? "-pool" : "");
    }
    function shareShaders(THREE) {
        THREE.InstancedMesh = class extends THREE.InstancedMesh {
            get uuid() {
                return kindOf(this);
            }
            set uuid(_value) {}
        };
    }

    /** One drawable thing for every kind of shader below these roots. */
    function samplesOf(roots) {
        const known = new Set(), list = [];
        roots.forEach(function (root) {
            root.traverse(function (o) {
                if (!(o.isMesh || o.isPoints || o.isLine) || !o.geometry || !o.geometry.attributes.position || !o.material) {
                    return;
                }
                const materials = [].concat(o.material);
                if (materials.some(function (m) {
                    return !m.visible;
                })) {
                    return;
                }
                const key = [materials.map(function (m) {
                    return m.uuid;
                }), o.isInstancedMesh ? kindOf(o) : "", !!o.isSkinnedMesh, !!o.castShadow, !!o.receiveShadow, Object.keys(o.geometry.attributes).sort()].join("|");
                if (known.has(key)) {
                    return;
                }
                known.add(key); list.push(o);
            });
        });
        return list;
    }

    class WebGpuSteady {
        constructor(THREE, renderer, scene) {
            this.THREE = THREE; this.renderer = renderer; this.scene = scene; this.eye = new THREE.Vector3();
            this.budget = new Budget(); this.queue = new Queue(); placeholders(THREE);
            this.seen = new WeakSet(); this.buffers = new WeakMap(); this.pinned = new WeakSet(); this.heard = new WeakSet(); this.users = new WeakMap();
            this.takeObjects(); this.takePipelines(); this.takeDrawing();
        }
        begin(camera) {
            const at = this.eye.setFromMatrixPosition(camera.matrixWorld); this.budget.begin(performance.now(), at.x, at.z);
        }

        waitForAll() {
            this.budget.restart();
        }
        prepared() {
            this.budget.prepared();
        }
        /**
         * Shows one thing of every kind for the next picture, wherever it is and
         * whether or not it is hidden: samples of the scene and more (roots of things
         * that are not in it yet). Returns a function that puts everything back.
         */
        showAll(more) {
            const scene = this.scene, stage = new this.THREE.Group(), list = samplesOf([scene].concat(more || [])), before = list.map(function (o) {
                return { o: o, visible: o.visible, culled: o.frustumCulled, children: o.children, count: o.geometry.instanceCount };
            });
            stage.name = "samples";
            list.forEach(function (o) {
                o.visible = true; o.frustumCulled = false;
                if (o.geometry.instanceCount === Infinity) {
                    o.geometry.instanceCount = 0;
                }   // never filled so far
                /* On its own: what hangs on it may be a light, and another number of lights is another shader everywhere. */
                if (o.parent !== scene) {
                    o.children = []; stage.children.push(o);
                }
            });
            (more || []).forEach(function (root) {
                root.updateMatrixWorld(true);
            });
            scene.add(stage);
            return function () {
                scene.remove(stage); stage.children = [];
                before.forEach(function (b) {
                    b.o.visible = b.visible; b.o.frustumCulled = b.culled; b.o.children = b.children; if (b.count === Infinity) {
                        b.o.geometry.instanceCount = b.count;
                    }
                });
            };
        }

        /** Every drawn thing gets its own data where the shader has placeholders. */
        takeObjects() {
            const self = this, objects = this.renderer._objects, create = objects.createRenderObject;
            objects.createRenderObject = function () {
                const made = create.apply(objects, arguments);
                if (made.object.isInstancedMesh) {
                    self.adopt(made);
                }
                self.goQuietly(made);
                return made;
            };
        }
        /**
         * What goes before it was ever drawn has no shader. Three.js would write one
         * to clear it away, from a shape that is already empty, and hand it to others.
         * An emptied shape has given its borrowed attributes back (instancing.js);
         * Three.js remembers them and would free them while others still use them.
         */
        goQuietly(made) {
            const nodes = this.renderer._nodes, clear = made.onDispose;
            made.onDispose = function () {
                if (!nodes.get(made).nodeBuilderState) {
                    made.getBindings = function () {
                        return [];
                    };
                }
                clear();
            };
            const attributes = made.getAttributes;
            made.getAttributes = function () {
                return made.geometry.attributes.position ? attributes.call(made) : [];
            };
        }
        adopt(made) {
            const self = this, mesh = made.object, kind = Object.getPrototypeOf(made), pooled = !!mesh.userData.pool;
            const needsUpdate = /** @type {any} */ (Object.getOwnPropertyDescriptor(kind, "needsUpdate")).get;
            let mapped = null, matrix = null, color = null;
            Object.defineProperty(made, "needsUpdate", { get: function () {
                return pooled !== !!mesh.userData.pool || needsUpdate.call(made);
            } });
            made.getAttributes = function () {
                if (made.attributes && (matrix !== mesh.instanceMatrix || color !== mesh.instanceColor)) {
                    made.attributes = null;
                }
                const list = kind.getAttributes.call(made);
                if (list !== mapped) {
                    matrix = mesh.instanceMatrix; color = mesh.instanceColor;
                    self.use(matrix, mesh); if (color) {
                        self.use(color, mesh);
                    }
                    mapped = made.attributes = list.map(function (a) {
                        return a === places.color ? color : a.data === places.matrix ? self.own(matrix).parts[a.offset / 4] : a;
                    });
                    made.vertexBuffers = Array.from(new Set(mapped.map(function (a) {
                        return a.isInterleavedBufferAttribute ? a.data : a;
                    })));
                }
                self.own(matrix).buffer.version = matrix.version;
                return mapped;
            };
            if (this.heard.has(mesh)) {
                return;
            }
            this.heard.add(mesh);
            mesh.addEventListener("dispose", function () {
                self.leave(mesh.instanceMatrix, mesh); if (mesh.instanceColor) {
                    self.leave(mesh.instanceColor, mesh);
                }
            });
        }
        /** The matrices of a mesh as one buffer with four columns. */
        own(attribute) {
            let known = this.buffers.get(attribute);
            if (known) {
                return known;
            }
            const THREE = this.THREE, buffer = new THREE.InstancedInterleavedBuffer(attribute.array, 16, 1);
            known = { buffer: buffer, parts: [0, 4, 8, 12].map(function (at) {
                const part = new THREE.InterleavedBufferAttribute(buffer, 4, at);
                part.isInstancedBufferAttribute = true;
                return part;
            }) };
            this.buffers.set(attribute, known);
            return known;
        }
        /** Levels of detail share their matrices: the buffer goes with the last of them. */
        use(attribute, mesh) {
            let users = this.users.get(attribute);
            if (!users) {
                this.users.set(attribute, users = new Set());
            }
            users.add(mesh);
        }
        leave(attribute, mesh) {
            const users = this.users.get(attribute), known = this.buffers.get(attribute), store = this.renderer._attributes;
            if (!users || !users.delete(mesh) || users.size) {
                return;
            }
            this.users.delete(attribute); this.buffers.delete(attribute);
            [attribute].concat(known ? known.parts : []).forEach(function (part) {
                if (store.has(part)) {
                    store.delete(part);
                }
            });
        }

        takePipelines() {
            const self = this, pipelines = this.renderer._pipelines;
            pipelines.updateForRender = function (made) {
                /* What was already in the picture must not vanish from it while a new shader is compiled. */
                pipelines.getForRender(made, self.budget.running && !self.seen.has(made.object) && self.isPart(made.scene, made.material) ? [] : null);
                if (!self.pinned.has(made)) {
                    self.pinned.add(made); self.keep(made);
                }
            };
        }
        /** Shader and pipeline stay until their material goes. */
        keep(made) {
            const nodes = this.renderer._nodes, pipelines = this.renderer._pipelines, material = made.material, key = made.initialCacheKey;
            const state = made.getNodeBuilderState(), pipeline = pipelines.get(made).pipeline;
            let kept = material.userData.kept;
            if (!kept) {
                Object.defineProperty(material.userData, "kept", { value: kept = new Set(), configurable: true });   // not copied with the material
                material.addEventListener("dispose", function gone() {
                    material.removeEventListener("dispose", gone);
                    delete material.userData.kept;
                    kept.forEach(function (release) {
                        if (typeof release === "function") {
                            release();
                        }
                    });
                });
            }
            if (!kept.has(state)) {
                state.usedTimes++;
                kept.add(state).add(function () {
                    if (--state.usedTimes === 0) {
                        nodes.nodeBuilderCache.delete(key);
                    }
                });
            }
            if (!kept.has(pipeline)) {
                const programs = [pipeline.vertexProgram, pipeline.fragmentProgram];
                pipeline.usedTimes++; programs.forEach(function (p) {
                    p.usedTimes++;
                });
                kept.add(pipeline).add(function () {
                    if (--pipeline.usedTimes === 0) {
                        pipelines._releasePipeline(pipeline);
                    }
                    programs.forEach(function (p) {
                        if (--p.usedTimes === 0) {
                            pipelines._releaseProgram(p);
                        }
                    });
                });
            }
        }
        /** Part of the world; shadows and full-screen passes have to be complete at once. */
        isPart(scene, material) {
            return scene === this.scene && !material.isShadowPassMaterial;
        }

        takeDrawing() {
            const self = this, renderer = this.renderer, direct = renderer._renderObjectDirect, budget = this.budget;
            renderer._renderObjectDirect = function (object, material, scene, camera, lights, group, clipping, pass) {
                const fresh = budget.running && !self.seen.has(object) && self.isPart(scene, material);
                if (fresh && !budget.open) {
                    const made = renderer._objects.get(object, material, scene, camera, lights, renderer._currentRenderContext, clipping, pass);
                    if (!renderer._nodes.nodeBuilderCache.has(made.initialCacheKey)) {
                        return;
                    }
                }
                const from = fresh ? performance.now() : 0;
                direct.call(renderer, object, material, scene, camera, lights, group, clipping, pass);
                if (fresh) {
                    budget.spent += performance.now() - from; if (!Array.isArray(object.material)) {
                        self.seen.add(object);
                    }
                }
            };
        }
    }
    /** A texture is to be read in another way, with the same picture: nothing is sent to the card again. */
    WebGpuSteady.resample = function (renderer, texture) {
        const known = renderer._textures.has(texture) && renderer._textures.get(texture);
        if (!known || !known.initialized || known.version !== texture.version) {
            texture.needsUpdate = true; return;
        }
        known.version = ++texture.version;
    };
    WebGpuSteady.Budget = Budget;
    WebGpuSteady.Queue = Queue;
    WebGpuSteady.kindOf = kindOf;
    WebGpuSteady.samplesOf = samplesOf;
    WebGpuSteady.shareShaders = shareShaders;
    WebGpuSteady.matrixNode = matrixNode;
    WebGpuSteady.colorNode = colorNode;
    InselAdventure.WebGpuSteady = WebGpuSteady;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = WebGpuSteady;
    }
})(typeof window !== "undefined" ? window : globalThis);
