/**
 * Insel Adventure - data: the balloon in the oak: how the wind drags at cloth, net and basket, and the oak itself.
 *
 * The parts are in assets/scenes/balloon.glb. In the frame of the place: the tree stands in the middle, the open side
 * is z > 0, heights from the ground. Metres, seconds, radians. A wave is [how much, how often]; the wind blows from 0,
 * calm, to 1.6, a gust of a storm.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.balloon = {
        /* Crown and mouth of the envelope, the ring below it that carries the basket, and how far below the ring its floor is. They
           have to fit the parts in the file. */
        top: [-0.5, 22.4, 2.4], mouth: [0.7, 9, 6], ring: [0.8, 7.5, 6.2], floor: 4.95,
        /* The shape of the envelope, for what is torn and limp: radius; gores: strips of cloth, wide: how far down it is widest; narrow:
           what is left of the radius at the mouth, from, to: along the way down, power: how it gets there; shares of the radius:
           always, bulge of the gores, lost where it is limp; sinks: metres where limp; lean, deep: how far it bends over to the open side. */
        envelope: {
            radius: 5.7, gores: 16, wide: 0.38, narrow: { left: 0.13, from: 0.3, to: 1.04, power: 0.95 }, always: 0.97, gore: 0.045, limp: 0.42, sinks: 1.1, lean: 0.16, deep: 0.94,
            /* Folds where it is limp: how much, how often around, how often down. */
            folds: [[0.075, 11, 5], [0.05, 23, -9], [0.015, 3, 40]]
        },
        /* Where the cloth has fallen in. around: middle of the dent, edges: from where on, and fully; down: the same along the way down. */
        limp: {
            dents: [{ by: 0.95, around: 0.55, edges: [1.25, 0.2], begins: [0.02, 0.2], ends: [0.95, 0.5] }, { by: 0.55, around: 3.6, edges: [0.9, 0.1] }],
            mouth: { by: 0.3, down: [0.55, 0.9] }
        },
        /* The hole a limb has torn: around, down, and its size; the smaller limit, the smaller it is; rags: [how much, around, down] of its
           ragged edge. slit: a long tear beside it, wide and wavy, from and to along the way down. */
        torn: {
            around: -0.62, wide: 0.3, down: 0.4, high: 0.17, limit: 0.75, rags: [[0.32, 47, 21], [0.22, -13, 83]],
            slit: { around: 2.4, wide: 0.09, wavy: [0.03, 70], from: 0.3, to: 0.7, sharp: [9, 3] }, sharp: 1.6
        },
        /* How cloth and net move: drag: power by which it grows from the crown to the ring; flutter: at the crown and at the mouth it is held,
           least: of tight cloth. */
        give: { drag: 1.4, flutter: { top: [0.02, 0.2], mouth: [1, 0.86], least: 0.25 } },

        /* The wind comes in puffs, and to the side as well: always, waves: [how much, how often]; wanders: a slower wave that
           shifts the first one. */
        wind: {
            always: 0.62, waves: [[0.3, 0.83], [0.16, 2.1]], wanders: [1.3, 0.31],
            across: { by: 0.3, often: 0.67, wanders: [0.8, 0.23] }
        },
        /* Two damped springs. drag: the ring on its net, metres it gives in full wind, how stiff, how quickly it calms down. swing: the
           basket below it, radians in full wind; hangsBack: when the ring is dragged on; idle: it never hangs quite still, the
           other way (more) at another pace. A picture that took longer than longest counts as that, worked out in steps. */
        drag: { gives: 0.62, stiff: 2.6, calms: 0.9 },
        swing: { gives: 0.2, stiff: 2.2, calms: 0.42, hangsBack: 0.16, idle: { by: 0.01, often: 1.05, more: 0.2 } },
        steps: { longest: 0.25, each: 0.03 },
        /* Waves in the cloth: strength and pace, always and more in the wind. */
        waves: { strength: [0.12, 0.85], pace: [0.45, 0.75] },
        /* How the basket hangs without wind, x, y, z; turns: around its rope, much more in the wind. */
        basket: { hangs: [0.05, 0.25, 0.13], turns: { by: 0.05, often: 0.41, wind: 2 } },
        /* The anchor rope: only what is higher than this moves along, from here on and here fully, seen from the trunk. */
        line: { above: 7, moves: [4.4, 0.8] },
        /* Metres that cloth can move out of its place. */
        spread: 3,

        /* The oak that holds it. trunk: height, thickness, how far it leans at the top and how deep it stands in the ground; limbs: [from height, to x, y, z, thickness]; crown: [x, y, z,
           radius], flat: height for its width, small: up to this radius made of fewer leaves; bark: how often its picture is repeated. */
        oak: {
            trunk: { height: 19, thick: 5.2, leans: 0.06, deep: 0.3 },
            limbs: [
                [8.0, -6.6, 13.2, -1.2, 5.2], [9.2, 6.8, 14.4, -1.6, 5.4], [10.4, 0.6, 15.4, -6.6, 5.0], [11.5, -4.6, 18.6, 3.2, 4.4],
                [12.4, 4.6, 19.6, 2.6, 4.4], [14.5, -2.6, 23.4, 1.6, 3.8], [15.5, 2.4, 24.0, -2.2, 3.6], [6.2, 5.2, 8.6, 2.2, 2.6]
            ],
            crown: [
                [-7.0, 14.6, -2.0, 4.4], [7.2, 15.6, -2.4, 4.6], [0.4, 16.8, -7.2, 5.0], [-5.8, 20.0, -2.6, 4.2], [5.8, 21.0, -1.8, 4.3],
                [-0.8, 23.4, -3.6, 5.0], [-3.4, 24.6, 1.0, 2.3], [3.8, 24.4, 0.6, 2.4], [6.6, 9.4, 2.6, 1.5]
            ],
            flat: 0.8, small: 3, sways: [0.03, 1], bark: { color: 0xa08a70, repeats: [3, 6] }, leaves: [0xc4d99a, 0xb4cc8a, 0xd0dca0]
        }
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
