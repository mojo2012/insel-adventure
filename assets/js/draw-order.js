/**
 * Insel Adventure - draws what is near before what is behind it.
 *
 * A pixel that is already covered need not be shaded again. Three.js sorts by
 * material first, which saves switching but paints far crowns before near ones.
 * Here everything with a box (view-culling.js) falls into one of three
 * distances, and only within a distance materials stay together.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    const NEAR = 12, MIDDLE = 60;   // metres to the box
    const STEP = 3;                 // metres the camera moves before distances are looked at again
    /* The ground comes after what stands on it. Crags stick deep in the mountain,
       so they come after the ground, which hides most of them. */
    const GROUND = 2, CRAGS = 3;

    function band(distance) {
        return distance < NEAR ? 0 : distance < MIDDLE ? 1 : 2;
    }
    function bandOf(object) {
        const b = object.userData.band; return b === undefined ? 1 : b;
    }
    /** Order of two things to draw, as Three.js hands them over. */
    function compare(a, b) {
        return a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || bandOf(a.object) - bandOf(b.object) ||
      a.material.id - b.material.id || a.z - b.z || a.id - b.id;
    }

    class DrawOrder {
        constructor(THREE, renderer) {
            this.seen = new THREE.Vector3(Infinity, 0, 0);
            renderer.setOpaqueSort(compare);
        }
        /** Before every picture: finds the distance of everything new, and of all when the camera has moved. */
        update(children, eye) {
            const moved = !(this.seen.distanceTo(eye) < STEP);
            if (moved) {
                this.seen.copy(eye);
            }
            for (let i = 0; i < children.length; i++) {
                const data = children[i].userData;
                if (data.box && (moved || data.band === undefined)) {
                    data.band = band(data.box.distanceToPoint(eye));
                }
            }
        }
    }
    DrawOrder.GROUND = GROUND;
    DrawOrder.CRAGS = CRAGS;
    DrawOrder.compare = compare;
    DrawOrder.band = band;
    InselAdventure.DrawOrder = DrawOrder;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = DrawOrder;
    }
})(typeof window !== "undefined" ? window : globalThis);
