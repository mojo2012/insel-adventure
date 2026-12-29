/**
 * Insel Adventure - leaves out what lies outside the picture, box by box.
 *
 * Three.js tests a sphere around every mesh. A block of trees is wide and flat,
 * so its sphere reaches far beyond it, and much that nobody sees was drawn.
 * A mesh with userData.box is tested with that box instead, for the camera and
 * for the sun. The box belongs to the instances the mesh really holds.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /* Metres around the instances: wind, shaking, ground that sinks under a new river. */
    const ROOM = 3;

    /** Adds the ball around an instance (a matrix in an array) to bounds [x0, y0, z0, x1, y1, z1]. */
    function addInstance(bounds, m, at, ball) {
        const c = ball.center, scale = Math.sqrt(Math.max(
                m[at] * m[at] + m[at + 1] * m[at + 1] + m[at + 2] * m[at + 2],
                m[at + 4] * m[at + 4] + m[at + 5] * m[at + 5] + m[at + 6] * m[at + 6],
                m[at + 8] * m[at + 8] + m[at + 9] * m[at + 9] + m[at + 10] * m[at + 10])), r = ball.radius * scale;
        for (let k = 0; k < 3; k++) {
            const p = m[at + k] * c.x + m[at + 4 + k] * c.y + m[at + 8 + k] * c.z + m[at + 12 + k];
            if (p - r < bounds[k]) {
                bounds[k] = p - r;
            }
            if (p + r > bounds[k + 3]) {
                bounds[k + 3] = p + r;
            }
        }
    }
    /**
     * Box around the instances of a mesh, for good or until called again.
     * matrices: read these instead of its own, picked: only the ones with these numbers.
     */
    function enclose(THREE, mesh, matrices, picked) {
        let ball = mesh.geometry.boundingSphere;
        if (!ball) {
            mesh.geometry.computeBoundingSphere(); ball = mesh.geometry.boundingSphere;
        }
        const bounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], from = matrices || mesh.instanceMatrix.array;
        for (let i = 0, n = picked ? picked.length : mesh.count; i < n; i++) {
            addInstance(bounds, from, (picked ? picked[i] : i) * 16, ball);
        }
        const box = mesh.userData.box || (mesh.userData.box = new THREE.Box3());
        box.min.set(bounds[0] - ROOM, bounds[1] - ROOM, bounds[2] - ROOM);
        box.max.set(bounds[3] + ROOM, bounds[4] + ROOM, bounds[5] + ROOM);
    }
    /** Teaches Three.js to use the boxes. */
    function install(THREE) {
        const plain = THREE.Frustum.prototype.intersectsObject;
        THREE.Frustum.prototype.intersectsObject = function (object) {
            const box = object.userData.box;
            return box ? this.intersectsBox(box) : plain.call(this, object);
        };
    }

    InselAdventure.ViewCulling = { install: install, enclose: enclose, addInstance: addInstance, ROOM: ROOM };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.ViewCulling;
    }
})(typeof window !== "undefined" ? window : globalThis);
