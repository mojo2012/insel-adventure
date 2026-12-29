/**
 * Insel Adventure - boughs and leaves in front of the player, truly see-through.
 *
 * What fades of a tree is left out of the picture by its own material (see
 * tree-fading.js) and drawn here after everything else: first only its depth,
 * then its colour. So each pixel shows the nearest leaf once, blended with what
 * is behind it, without sorting leaves, without flicker and without a dot pattern.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    const ORDER = 8.5;      // after flames, smoke and rain, before labels
    const ROOM = 32;

    class TreeGhosts {
        constructor(THREE, scene, shareGeometry) {
            this.THREE = THREE; this.scene = scene; this.share = shareGeometry;
            this.kinds = new Map();   // material -> Map(positions of the shape -> kind)
            this.warm = 3;   // the first pictures draw every kind folded up, so that all shaders are ready
        }
        /** The two materials drawn one after the other; they follow the solid one. */
        static materials(material) {
            return [0, 1].map(function (pass) {
                const ghost = material.clone();
                ghost.onBeforeCompile = function (shader, renderer) {
                    material.onBeforeCompile(shader, renderer);
                };
                ghost.customProgramCacheKey = function () {
                    return material.customProgramCacheKey() + "+ghost";
                };
                ghost.defines = Object.assign({}, material.defines, { TREE_GHOST: 1 });
                ghost.transparent = ghost.forceSinglePass = true;
                ghost.alphaToCoverage = false;
                ghost.colorWrite = pass === 1; ghost.depthWrite = pass === 0;
                return ghost;
            });
        }
        kind(material, geometry) {
            let shapes = this.kinds.get(material);
            const shape = geometry.attributes.position;
            if (!shapes) {
                this.kinds.set(material, shapes = new Map());
            }
            let kind = shapes.get(shape);
            if (!kind) {
                shapes.set(shape, kind = { material: material, geometry: this.share(geometry), looks: TreeGhosts.materials(material), meshes: null, room: 0, count: 0 });
                this.grow(kind, ROOM);
            }
            return kind;
        }
        grow(kind, room) {
            const THREE = this.THREE, self = this, old = kind.meshes;
            const matrix = new THREE.InstancedBufferAttribute(new Float32Array(room * 16), 16), colour = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3);
            const fade = new THREE.InstancedBufferAttribute(new Float32Array(room), 1), geometry = this.share(kind.geometry);
            [matrix, colour, fade].forEach(function (a) {
                a.setUsage(THREE.DynamicDrawUsage);
            });
            if (old) {
                matrix.array.set(old[0].instanceMatrix.array); colour.array.set(old[0].instanceColor.array); fade.array.set(kind.fade.array);
            }
            geometry.setAttribute("aFade", fade);
            kind.meshes = kind.looks.map(function (look, pass) {
                const mesh = new THREE.InstancedMesh(geometry, look, 1);
                mesh.instanceMatrix = matrix; mesh.instanceColor = colour;
                mesh.renderOrder = ORDER + pass * 0.1; mesh.receiveShadow = true;
                mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.visible = false;
                mesh.userData.pool = null;   // webgpu-culling.js: not one of its trees
                self.scene.add(mesh);
                return mesh;
            });
            if (old) {
                old.forEach(function (mesh) {
                    self.scene.remove(mesh); mesh.dispose();
                }); old[0].geometry.dispose();
            }
            kind.fade = fade; kind.room = room;
        }
        begin() {
            this.kinds.forEach(function (shapes) {
                shapes.forEach(function (kind) {
                    kind.count = 0;
                });
            });
        }
        /** One piece of a tree: matrices and colours are lists with an offset; colour may be null. */
        put(material, geometry, matrix, at, colour, from, fade) {
            if (!geometry.attributes.position) {
                return;
            }   // its part of the forest was just taken away
            const kind = this.kind(material, geometry), n = kind.count++;
            if (n >= kind.room) {
                this.grow(kind, kind.room * 2);
            }
            const m = kind.meshes[0].instanceMatrix.array, c = kind.meshes[0].instanceColor.array;
            for (let i = 0; i < 16; i++) {
                m[n * 16 + i] = matrix[at + i];
            }
            for (let i = 0; i < 3; i++) {
                c[n * 3 + i] = colour ? colour[from + i] : 1;
            }
            kind.fade.array[n] = fade;
        }
        end() {
            const warm = this.warm > 0 && this.warm--;
            this.kinds.forEach(function (shapes) {
                shapes.forEach(function (kind) {
                    kind.meshes.forEach(function (mesh) {
                        mesh.count = Math.max(1, kind.count); mesh.visible = kind.count > 0 || !!warm;
                    });
                    if (!kind.count) {
                        return;
                    }
                    kind.looks.forEach(function (look) {
                        look.map = kind.material.map;
                    });
                    [[kind.meshes[0].instanceMatrix, 16], [kind.meshes[0].instanceColor, 3], [kind.fade, 1]].forEach(function (pair) {
                        pair[0].clearUpdateRanges(); pair[0].addUpdateRange(0, kind.count * pair[1]); pair[0].needsUpdate = true;
                    });
                });
            });
        }
    }

    InselAdventure.TreeGhosts = TreeGhosts;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = TreeGhosts;
    }
})(typeof window !== "undefined" ? window : globalThis);
