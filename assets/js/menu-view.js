/*
 * The view behind the main menu.
 *
 * MenuView.choose looks for a place to see the saved spot from: over the
 * ground all along its slow swing, with nothing between it and the player.
 * The usual view, from the south and far away, wins wherever it is free, so
 * a new game always opens the same way. No Three.js in here.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const FAR = 54, RISE = 15, SWAY = 26, CLEAR = 3, HEAD = 2.5, DIRECTIONS = 16, SWINGS = [-1, -0.5, 0, 0.5, 1];

    /** Where the camera stands at a point of its swing, -1 to 1; never in the ground. */
    function place(view, at, swing, top) {
        const size = view.dist / FAR, side = swing * SWAY * size;
        const x = at.x + view.x * view.dist + view.z * side, z = at.z + view.z * view.dist - view.x * side;
        return { x: x, y: Math.max(at.y + RISE * size, top(x, z) + CLEAR), z: z };
    }
    /** Does the ground leave the way between two points free? */
    function overGround(from, to, top) {
        for (let i = 1; i < 12; i++) {
            const f = i / 12;
            if (from.y + (to.y - from.y) * f < top(from.x + (to.x - from.x) * f, from.z + (to.z - from.z) * f) + 0.4) {
                return false;
            }
        }
        return true;
    }
    /**
     * at: {x, y, z} of the player. world: top(x, z) height of ground or water,
     * free(from, to) no rock between, crowded(x, y, z) in the leaves of a tree.
     */
    function choose(at, world) {
        const head = { x: at.x, y: Math.max(at.y, world.top(at.x, at.z)) + HEAD, z: at.z };
        let best = null, most = -1;
        [1, 0.65, 0.4, 0.2].forEach(function (size, step) {
            for (let k = 0; k < DIRECTIONS && most < SWINGS.length; k++) {
                /* From the south first, then further round on both sides. */
                const angle = (k % 2 ? 1 : -1) * Math.ceil(k / 2) / DIRECTIONS * Math.PI * 2;
                const view = { x: Math.sin(angle), z: Math.cos(angle), dist: FAR * size };
                let good = -step * 0.1;
                SWINGS.forEach(function (swing) {
                    const eye = place(view, at, swing, world.top);
                    /* Lifted high over a slope it would only look down on hair. */
                    if (eye.y - at.y > RISE * size + view.dist * 0.5) {
                        return;
                    }
                    if (!overGround(head, eye, world.top) || !world.free(head, eye)) {
                        return;
                    }
                    good += world.crowded(eye.x, eye.y, eye.z) ? 0.6 : 1;
                });
                if (good > most) {
                    most = good; best = view;
                }
            }
        });
        return best;
    }

    InselAdventure.MenuView = { choose: choose, place: place };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.MenuView;
    }
})(typeof window !== "undefined" ? window : globalThis);
