/**
 * Insel Adventure - a building one can see through.
 *
 * Shows the real shape of something that does not stand yet: at the spot
 * chosen for it and while it is being built. All parts share a few plain
 * materials and only their nearest faces are drawn, so no inner walls shine
 * through. Lights, smoke and flames are left out.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const BLOCKED = 0xe8604c;

    class BuildGhost {
    /** model: group with the finished parts; it is used up by this. */
        constructor(THREE, model) {
            const self = this, looks = {}, parts = [];
            this.THREE = THREE;
            this.group = model;
            this.looks = [];
            this.depth = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, side: THREE.DoubleSide });
            (function visit(o) {
                o.children.slice().forEach(function (child) {
                    if (child.isLight || !child.visible) {
                        o.remove(child);
                    } else {
                        visit(child);
                    }
                });
                if (o.isMesh) {
                    parts.push(o);
                }
            })(model);
            parts.forEach(function (mesh) {
                const color = mesh.material.color ? mesh.material.color.getHex() : 0x5f8fa0, painted = !!mesh.material.vertexColors, key = color + "|" + painted;
                if (!looks[key]) {
                    looks[key] = new THREE.MeshLambertMaterial({ color: color, vertexColors: painted, transparent: true, depthWrite: false, side: THREE.DoubleSide });
                    looks[key].userData.color = color;
                    self.looks.push(looks[key]);
                }
                mesh.material = looks[key];
                mesh.castShadow = mesh.receiveShadow = false;
                mesh.renderOrder = 4;
                /* First the depth of everything, then the colours of what is in front. */
                const front = mesh.isInstancedMesh ? new THREE.InstancedMesh(mesh.geometry, self.depth, mesh.count) : new THREE.Mesh(mesh.geometry, self.depth);
                if (mesh.isInstancedMesh) {
                    front.instanceMatrix = mesh.instanceMatrix;
                }
                front.renderOrder = 3;
                mesh.add(front);
            });
            this.show(0.5, false);
        }
        /** opacity 0..1; blocked: nothing can be built here. */
        show(opacity, blocked) {
            this.looks.forEach(function (look) {
                look.opacity = opacity;
                look.color.setHex(blocked ? BLOCKED : look.userData.color);
            });
        }
        dispose() {
            this.group.removeFromParent();
            this.group.traverse(function (o) {
                if (o.isMesh) {
                    o.geometry.dispose();
                }
            });
            this.looks.forEach(function (look) {
                look.dispose();
            });
            this.depth.dispose();
        }
    }
    InselAdventure.BuildGhost = BuildGhost;
})(typeof window !== "undefined" ? window : globalThis);
