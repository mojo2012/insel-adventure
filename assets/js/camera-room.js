/**
 * Insel Adventure - free space around the camera.
 *
 * A picture begins a little ahead of the camera, on a small pane. Where a
 * corner of that pane reaches into a stone, the stone is cut open and one looks
 * right through it, although the camera itself is still outside. So the
 * camera keeps a ball of free space around it that holds the whole pane.
 *
 *   ball()   how wide that ball is for a lens
 *   free()   is there room for the ball?
 *   back()   through the eyes: how far they may be ahead of the body
 *   clear()  behind the player: a free place next to the wanted one
 *
 * A solid answers triangles(), as for Capsule, and inside(x, y, z) if it can.
 * Free of DOM and Three.js.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /** @typedef {{ x: number, y: number, z: number }} CameraSpot */
    /** Between the pane and the stone, metres. */
    const HAIR = 0.01;

    /**
     * From the camera to the farthest corner of the pane where its picture begins.
     * @param {number} near metres @param {number} fov upright, in degrees @param {number} aspect width by height
     */
    function ball(near, fov, aspect) {
        const up = Math.tan(fov * Math.PI / 360);
        return near * Math.hypot(1, up, up * aspect) + HAIR;
    }
    /** @param {any} solid @param {number} x @param {number} y @param {number} z @param {number} room */
    function free(solid, x, y, z, room) {
        return !InselAdventure.Capsule.nearest(solid, x, y, z, room) && !(solid.inside && solid.inside(x, y, z));
    }
    /**
     * As far from one place towards another as there is room, or null if there is none at the first.
     * @param {any} solid @param {CameraSpot} from @param {CameraSpot} to @param {number} room @returns {CameraSpot | null}
     */
    function towards(solid, from, to, room) {
        if (free(solid, to.x, to.y, to.z, room)) {
            return to;
        }
        if (!free(solid, from.x, from.y, from.z, room)) {
            return null;
        }
        let good = 0, bad = 1;
        for (let i = 0; i < 6; i++) {
            const half = (good + bad) / 2;
            if (free(solid, from.x + (to.x - from.x) * half, from.y + (to.y - from.y) * half, from.z + (to.z - from.z) * half, room)) {
                good = half;
            } else {
                bad = half;
            }
        }
        return { x: from.x + (to.x - from.x) * good, y: from.y + (to.y - from.y) * good, z: from.z + (to.z - from.z) * good };
    }
    /**
     * The eyes, back towards the middle of the body as far as their room asks for,
     * and only if stone hangs right over it down towards the middle of the head.
     * @param {any} solid @param {CameraSpot} eyes @param {CameraSpot} head the middle of the round end of the body, which no stone gets into
     * @param {number} room @returns {CameraSpot}
     */
    function back(solid, eyes, head, room) {
        const over = { x: head.x, y: eyes.y, z: head.z };
        return towards(solid, over, eyes, room) || towards(solid, head, over, room) || head;
    }
    /**
     * Aside from stone that is too near, and where that does not help closer to home,
     * the head of the player; null if there is no room on the whole way.
     * @param {any} solid @param {CameraSpot} at @param {CameraSpot} home @param {number} room @returns {CameraSpot | null}
     */
    function clear(solid, at, home, room) {
        for (let pull = 0; pull < 8; pull++) {
            const share = Math.pow(0.7, pull), spot = { x: home.x + (at.x - home.x) * share, y: home.y + (at.y - home.y) * share, z: home.z + (at.z - home.z) * share };
            for (let push = 0; push < 5; push++) {
                if (solid.inside && solid.inside(spot.x, spot.y, spot.z)) {
                    break;
                }
                const hit = InselAdventure.Capsule.nearest(solid, spot.x, spot.y, spot.z, room);
                if (!hit) {
                    return pull || push ? spot : at;
                }
                if (hit.away < 1e-6) {
                    break;
                }
                const step = (room - hit.away + 1e-4) / hit.away;
                spot.x += hit.x * step; spot.y += hit.y * step; spot.z += hit.z * step;
            }
        }
        return null;
    }

    InselAdventure.CameraRoom = { ball: ball, free: free, back: back, clear: clear };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.CameraRoom;
    }
})(typeof window !== "undefined" ? window : globalThis);
