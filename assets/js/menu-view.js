/*
 * The view behind the main menu.
 *
 * MenuView.choose looks for a place to see the saved spot from: over the
 * ground and clear of every tree all along its slow swing, with nothing
 * between it and the player, and no tree close before it: they stay whole there.
 * The usual view, from the south and far away, wins wherever it is free, so
 * a new game always opens the same way. No Three.js in here.
 */
(function (global) {
    "use strict";

    /** @typedef {{ x: number, y: number, z: number }} Point */
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const FAR = 54, RISE = 15, SWAY = 26, CLEAR = 3, HEAD = 2.5, DIRECTIONS = 16, SWINGS = [-1, -0.5, 0, 0.5, 1];
    const STEP = 1.5, ROOM = 1.2;   // metres: how closely the way of the camera is looked at, and its distance from leaves
    const SEEN = 0.35, OPEN = 1 - SEEN;   // what a view is worth in which no tree hides the player, and none stands close before the camera
    const CLOSE = 24, LOOKS = [-0.42, -0.2, 0, 0.2, 0.42];   // metres that should be free of trees, and the directions looked at, radians from the middle
    const THROUGH_TREE = 4;         // what a view loses when the camera would fly through a tree
    const SWAYS = [1, 0.5, 0.25, 0.08];   // how wide it swings: between trees less, before it flies through one
    const REACH = Math.hypot(FAR, SWAY) + 12;   // from the player to the farthest tree that can matter

    /**
     * Where the camera stands at a point of its swing, -1 to 1; never in the ground.
     * @param {{ x: number, z: number, dist: number, sway?: number }} view @param {Point} at
     * @param {number} swing @param {(x: number, z: number) => number} top
     */
    function place(view, at, swing, top) {
        const size = view.dist / FAR, side = swing * SWAY * size * (view.sway === undefined ? 1 : view.sway);
        const x = at.x + view.x * view.dist + view.z * side, z = at.z + view.z * view.dist - view.x * side;
        return { x: x, y: Math.max(at.y + RISE * size, top(x, z) + CLEAR), z: z };
    }
    /**
     * Does the ground leave the way between two points free?
     * @param {Point} from @param {Point} to @param {(x: number, z: number) => number} top
     */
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
     * Is a point in the trunk or the crown of one of the trees, or nearer to it than room?
     * @param {Point} p @param {TreeMeasures[]} trees @param {number} room
     */
    function inTree(p, trees, room) {
        return trees.some(function (tree) {
            const up = p.y - tree.baseY;
            if (up > tree.height + room) {
                return false;
            }
            const wide = up + room > tree.crownStart * tree.height ? tree.crownR : tree.trunkR;
            return Math.hypot(p.x - tree.x, p.z - tree.z) < wide + room;
        });
    }
    /**
     * Is there a tree between two points?
     * @param {Point} from @param {Point} to @param {TreeMeasures[]} trees
     */
    function behindTree(from, to, trees) {
        const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / STEP);
        for (let i = 1; i < steps; i++) {
            const f = i / steps;
            if (inTree({ x: from.x + (to.x - from.x) * f, y: from.y + (to.y - from.y) * f, z: from.z + (to.z - from.z) * f }, trees, 0)) {
                return true;
            }
        }
        return false;
    }
    /**
     * How free of trees is the picture close before the camera, 0 to 1?
     * @param {Point} eye @param {{ x: number, z: number }} view @param {TreeMeasures[]} trees
     */
    function openness(eye, view, trees) {
        let free = 0;
        LOOKS.forEach(function (turn) {
            const c = Math.cos(turn), s = Math.sin(turn), x = -view.x * c + view.z * s, z = -view.z * c - view.x * s;
            let far = STEP;
            while (far < CLOSE && !inTree({ x: eye.x + x * far, y: eye.y - RISE / FAR * far * Math.abs(c), z: eye.z + z * far }, trees, 0)) {
                far += STEP;
            }
            free += Math.min(far, CLOSE) / CLOSE;
        });
        return free / LOOKS.length;
    }
    /**
     * Which share of its whole swing, 0 to 1, does the camera spend in trees?
     * @param {{ x: number, z: number, dist: number, sway?: number }} view @param {Point} at
     * @param {(x: number, z: number) => number} top @param {TreeMeasures[]} trees
     */
    function throughTrees(view, at, top, trees) {
        const steps = Math.ceil(2 * SWAY * view.dist / FAR / STEP);
        let hit = 0;
        for (let i = 0; i <= steps; i++) {
            hit += inTree(place(view, at, i / steps * 2 - 1, top), trees, ROOM) ? 1 : 0;
        }
        return hit / (steps + 1);
    }
    /**
     * at: {x, y, z} of the player. world: top(x, z) height of ground or water,
     * free(from, to) no rock between, trees: the measures of those within REACH.
     */
    function choose(at, world) {
        const head = { x: at.x, y: Math.max(at.y, world.top(at.x, at.z)) + HEAD, z: at.z };
        let best = null, most = -Infinity;
        [1, 0.65, 0.4, 0.2].forEach(function (size, step) {
            for (let k = 0; k < DIRECTIONS && most < SWINGS.length; k++) {
                /* From the south first, then further round on both sides. */
                const angle = (k % 2 ? 1 : -1) * Math.ceil(k / 2) / DIRECTIONS * Math.PI * 2;
                const view = { x: Math.sin(angle), z: Math.cos(angle), dist: FAR * size, sway: 1 };
                let through = 1;
                for (let i = 0; i < SWAYS.length && through; i++) {
                    view.sway = SWAYS[i];
                    through = throughTrees(view, at, world.top, world.trees);
                }
                let good = view.sway - 1 - step * 0.1;
                SWINGS.forEach(function (swing) {
                    const eye = place(view, at, swing, world.top);
                    /* Lifted high over a slope it would only look down on hair. */
                    if (eye.y - at.y > RISE * size + view.dist * 0.5) {
                        return;
                    }
                    if (!overGround(head, eye, world.top) || !world.free(head, eye)) {
                        return;
                    }
                    good += (behindTree(head, eye, world.trees) ? 0 : SEEN) + OPEN * openness(eye, view, world.trees);
                });
                if (through) {
                    good -= THROUGH_TREE + through;
                }
                if (good > most) {
                    most = good; best = view;
                }
            }
        });
        return best;
    }

    InselAdventure.MenuView = { REACH: REACH, choose: choose, place: place, throughTrees: throughTrees, openness: openness };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.MenuView;
    }
})(typeof window !== "undefined" ? window : globalThis);
