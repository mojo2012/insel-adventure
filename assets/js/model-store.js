/**
 * Insel Adventure - models from files.
 *
 * What was drawn in an editor instead of by code: glTF files (.glb) in assets/models,
 * packed into models.js there, because a page opened straight from disk may not
 * fetch files. Names in the file say what a part is for (assets/models/README.md):
 *
 *   collider   box that stands in the way; never drawn. Its property radius is the
 *              round collider in the open.
 *   foot       reaches down to the ground on a slope.
 *   others     whatever the game asks for by name, like lid or fire.
 *
 * What is in a folder there has it in its name: "tools/axe".
 *
 * A material with the property surface gets that photographed texture of the game, or a
 * look of its own (see look). Parts that share a mesh are drawn in one go.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const Packing = InselAdventure.ModelPacking || require("./model-packing.js");
    const FarShapes = InselAdventure.FarShapes || require("./far-shapes.js");
    const MeshTools = InselAdventure.MeshTools || (require("./core.js"), require("./mesh-tools.js"), InselAdventure.MeshTools);

    /** The box of the part named collider, in the frame of the model: { hx, hz, height, radius } or null. */
    function takeCollider(THREE, root) {
        const part = root.getObjectByName("collider");
        if (!part) {
            return null;
        }
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(part), size = box.getSize(new THREE.Vector3()), radius = part.userData.radius;
        part.removeFromParent();
        return { hx: size.x / 2, hz: size.z / 2, height: box.max.y, radius: radius || Math.max(size.x, size.z) / 2 };
    }

    /** The same shape with its lowest points further down; one of its own for every place. */
    function reaching(geometry, down) {
        const made = geometry.clone(), at = made.attributes.position;
        let low = Infinity, i;
        for (i = 0; i < at.count; i++) {
            low = Math.min(low, at.getY(i));
        }
        for (i = 0; i < at.count; i++) {
            if (at.getY(i) < low + 0.001) {
                at.setY(i, low - down);
            }
        }
        made.computeBoundingBox();
        made.computeBoundingSphere();
        return made;
    }

    /** Meshes side by side with the same shape and material become one instanced mesh. */
    function gather(THREE, parent) {
        const sets = [];
        parent.children.forEach(function (o) {
            gather(THREE, o);
            if (!o.isMesh || o.children.length) {
                return;
            }
            const set = sets.find(function (list) {
                return list[0].geometry === o.geometry && list[0].material === o.material;
            });
            if (set) {
                set.push(o);
            } else {
                sets.push([o]);
            }
        });
        sets.forEach(function (list) {
            if (list.length < 2) {
                return;
            }
            const all = new THREE.InstancedMesh(list[0].geometry, list[0].material, list.length);
            all.name = list[0].name;
            list.forEach(function (o, i) {
                o.updateMatrix(); all.setMatrixAt(i, o.matrix);
            });
            parent.remove.apply(parent, list);
            parent.add(all);
        });
    }

    /**
     * Meshes as one geometry with their colours in its corners. The property tint of a
     * material is the colour it shows only as an example: the game gives every object
     * one of its own, so that one is taken out again.
     */
    function joined(THREE, meshes) {
        return MeshTools.mergeParts(THREE, meshes.map(function (mesh) {
            const geo = mesh.geometry.clone(), painted = geo.attributes.color, count = geo.attributes.position.count, color = mesh.material.color.clone(), col = [];
            if (mesh.material.userData.tint) {
                const out = new THREE.Color(mesh.material.userData.tint);
                color.setRGB(color.r / out.r, color.g / out.g, color.b / out.b);
            }
            /* Colours in a file end at 1. */
            color.multiplyScalar(mesh.material.userData.bright || 1);
            for (let i = 0; i < count; i++) {
                col.push(color.r * (painted ? painted.getX(i) : 1), color.g * (painted ? painted.getY(i) : 1), color.b * (painted ? painted.getZ(i) : 1));
            }
            geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
            return { geo: geo, matrix: mesh.matrixWorld };
        }));
    }
    function glows(material) {
        return !!material.emissive && material.emissive.getHex() > 0;
    }

    /** Takes roughness and metalness from the corners of the shape, like the colour. */
    function pieceMaterial(THREE, side) {
        const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: side });
        material.onBeforeCompile = function (shader) {
            shader.vertexShader = "attribute vec2 aSurface;\nvarying vec2 vSurface;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurface = aSurface;");
            shader.fragmentShader = "varying vec2 vSurface;\n" + shader.fragmentShader
                .replace("#include <roughnessmap_fragment>", "float roughnessFactor = vSurface.x;")
                .replace("#include <metalnessmap_fragment>", "float metalnessFactor = vSurface.y;");
        };
        material.customProgramCacheKey = function () {
            return "piece-surface";
        };
        return material;
    }

    class ModelStore {
        constructor(THREE) {
            this.THREE = THREE;
            this.models = {};
            this.looks = {};
            this.files = {};
            this.pieces = {};
            this.pieceMaterials = {};   // front only, both sides
        }
        /** What a surface that is no photograph looks like: dress(mesh, properties of the material) gives it that. */
        look(surface, dress) {
            this.looks[surface] = dress;
        }
        add(name, root) {
            root.updateMatrixWorld(true);
            this.files[name] = root;
        }
        /** The scene of a file as it is; not to be changed. */
        file(name) {
            if (!this.files[name]) {
                throw new Error("no model " + name);
            }
            return this.files[name];
        }
        /**
         * A file as one geometry { position, normal, uv, color }, for things there are hundreds
         * of. Its userData are the properties of the objects, and surface that of the material.
         */
        shape(name) {
            return this.shapeOf(this.file(name));
        }
        /** The same for every object of a file by itself: { its name: geometry }. */
        shapes(name) {
            const self = this;
            return this.file(name).children.reduce(function (made, part) {
                made[part.name] = self.shapeOf(part); return made;
            }, {});
        }
        shapeOf(root) {
            /** @type {any[]} */
            const meshes = [];
            root.traverse(function (o) {
                if (o.isMesh) {
                    meshes.push(o);
                }
            });
            const geometry = joined(this.THREE, meshes);
            geometry.userData = Object.assign({}, ...meshes.map(function (mesh) {
                return mesh.userData;
            }));
            geometry.userData.surface = meshes[0].material.userData.surface;
            if (meshes.length === 1) {
                geometry.morphAttributes = meshes[0].geometry.morphAttributes; FarShapes.pass(geometry, meshes[0].geometry);
            }
            return geometry;
        }
        /**
         * A small thing in as few meshes as can be, each would cost a draw call for the
         * picture and one for the shadow: { group, part(name) }. All of plain colour is
         * one mesh (two, if some of it is seen from both sides); what glows, lines and named points stay on their own.
         */
        piece(name) {
            const THREE = this.THREE, materials = this.pieceMaterials;
            if (!this.pieces[name]) {
                const made = this.pieces[name] = new THREE.Group(), plain = {};
                this.file(name).traverse(function (o) {
                    if (o.isMesh && !glows(o.material)) {
                        (plain[o.material.side] = plain[o.material.side] || []).push(o);
                    } else if (o.isMesh || o.isLine || !o.children.length) {
                        const own = o.clone();
                        o.matrixWorld.decompose(own.position, own.quaternion, own.scale);
                        made.add(own);
                    }
                });
                Object.keys(plain).forEach(function (side) {
                    const geometry = joined(THREE, plain[side]), surface = [];
                    plain[side].forEach(function (o) {
                        for (let i = 0; i < o.geometry.attributes.position.count; i++) {
                            surface.push(o.material.roughness, o.material.metalness);
                        }
                    });
                    geometry.setAttribute("aSurface", new THREE.Float32BufferAttribute(surface, 2));
                    const mesh = new THREE.Mesh(geometry, materials[side] = materials[side] || pieceMaterial(THREE, Number(side)));
                    mesh.castShadow = true;
                    made.add(mesh);
                });
            }
            const group = this.pieces[name].clone(true);
            return { group: group, part: function (part) {
                return group.getObjectByName(part);
            } };
        }
        prepare(name) {
            const THREE = this.THREE, looks = this.looks, root = this.file(name);
            gather(THREE, root);
            root.traverse(function (o) {
                if (!o.isMesh) {
                    return;
                }
                o.castShadow = o.receiveShadow = !glows(o.material);
                /* Texture coordinates from the editor stay; without any the game lays its own. */
                o.geometry.userData.ownUv = !!o.geometry.attributes.uv;
            });
            const collider = takeCollider(THREE, root);
            root.traverse(function (o) {
                const given = o.isMesh && o.material.userData, dress = given && looks[given.surface];
                if (dress) {
                    dress(o, given);
                }
            });
            return (this.models[name] = { root: root, collider: collider });
        }
        /** One more of a model: { group, collider, part(name) }. down: metres the foot reaches deeper. */
        make(name, down) {
            const model = this.models[name] || this.prepare(name);
            const group = model.root.clone(true), foot = down > 0 && group.getObjectByName("foot");
            if (foot) {
                foot.traverse(function (o) {
                    if (o.isMesh) {
                        o.geometry = reaching(o.geometry, down);
                    }
                });
            }
            return { group: group, collider: model.collider, part: function (part) {
                return group.getObjectByName(part);
            } };
        }
    }

    /** A large picture of a model drawn smaller, so that it takes less memory. @param {any} texture @param {number} most pixels along an edge */
    function shrink(texture, most) {
        const image = texture.image, share = most / Math.max(image.width, image.height);
        if (!(share < 1)) {
            return;
        }
        const canvas = global.document.createElement("canvas");
        canvas.width = Math.round(image.width * share);
        canvas.height = Math.round(image.height * share);
        const pen = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
        pen.imageSmoothingQuality = "high";
        pen.drawImage(image, 0, 0, canvas.width, canvas.height);
        texture.image = canvas;
        if (image.close) {
            image.close();
        }
    }
    /** All pictures below an object. @param {any} root @param {number} most */
    function shrinkAll(root, most) {
        root.traverse(function (/** @type {any} */ o) {
            [o.material || []].flat().forEach(function (/** @type {any} */ material) {
                Object.values(material).forEach(function (value) {
                    if (value && value.isTexture && value.image) {
                        shrink(value, most);
                    }
                });
            });
        });
    }

    /**
     * Resolves to packed files, [name, packed] each, as Three.js scenes { name: scene }. One after the
     * other, and what is unpacked is thrown away at once: all together are too much for the memory of a phone.
     */
    async function parse(data) {
        const loader = new InselAdventure.GLTFLoader(), scenes = {};
        for await (const [name, packed] of data) {
            scenes[name] = FarShapes.take((await loader.parseAsync(Packing.unpack(packed), "")).scene);
        }
        return scenes;
    }
    /** What a script brought along, each entry given away with its last use. @param {Record<string, any>} data */
    function* given(data) {
        for (const name of Object.keys(data)) {
            const packed = data[name];
            delete data[name];
            yield [name, packed];
        }
    }
    /** @param {"models" | "scenes"} which @param {Record<string, any> | null | undefined} data */
    function source(which, data) {
        const { LightEdition } = InselAdventure;
        return LightEdition && LightEdition.arriving(which) || given(data || {});
    }
    /** Resolves to the store with every model of assets/models. most: pixels along the edge of a picture, without it as in the file. @param {any} THREE @param {number} [most] */
    function load(THREE, most) {
        const data = InselAdventure.ModelData || {};
        InselAdventure.ModelData = null;
        return parse(source("models", data)).then(function (scenes) {
            const store = new ModelStore(THREE);
            Object.keys(scenes).forEach(function (name) {
                if (most) {
                    shrinkAll(scenes[name], most);
                }
                store.add(name, scenes[name]);
            });
            return store;
        });
    }
    /** Resolves to the furnished places of assets/scenes, see place-scenes.js. */
    function loadScenes() {
        const data = InselAdventure.SceneData || {};
        InselAdventure.SceneData = null;
        return parse(source("scenes", data));
    }

    InselAdventure.ModelStore = { load: load, loadScenes: loadScenes };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.ModelStore;
    }
})(typeof window !== "undefined" ? window : globalThis);
