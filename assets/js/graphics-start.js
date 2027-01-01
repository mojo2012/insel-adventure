/**
 * Insel Adventure - hands the island to the graphics card in small portions.
 *
 * The first picture needs about a hundred shaders and a hundred megabytes at once. A phone may
 * answer that by taking the graphics away ("context lost"). So everything is hidden at
 * first and shows up a few materials and megabytes at a time, each portion in a picture of its own, behind
 * the loading screen. If the card is taken away all the same, Three.js brings everything back once the
 * browser allows it, and it is handed over in portions again.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    const HIDDEN = 0;   // layers of what does not show yet
    const CHANNELS = 4;

    /** Bytes of a shape on the card. @param {any} object */
    function bytesOf(object) {
        const shape = object.geometry, lists = Object.values(shape.attributes).concat(shape.index || [], object.instanceMatrix || [], object.instanceColor || []);
        return lists.map((/** @type {any} */ list) => [list.array || list.data && list.data.array, list.array && list.array.byteLength || 0]);
    }
    /** The pictures of a material. @param {any} material @returns {any[]} */
    function picturesOf(material) {
        return Object.values(material).filter((/** @type {any} */ value) => value && value.isTexture && value.image);
    }

    /**
     * Things to draw, in portions: none has more new materials or new bytes than allowed, unless one thing alone does.
     * @param {any[]} objects @param {{ materials: number, bytes: number }} most
     * @returns {any[][]}
     */
    function portions(objects, most) {
        /** @type {Set<any>} */
        const known = new Set(), /** @type {any[][]} */ out = [];
        let /** @type {any[]} */ now = [], materials = 0, bytes = 0;
        for (const object of objects) {
            const fresh = [object.material].flat().filter((/** @type {any} */ one) => !known.has(one));
            let more = 0;
            const count = (/** @type {any} */ thing, /** @type {number} */ size) => {
                if (thing && !known.has(thing)) {
                    known.add(thing);
                    more += size;
                }
            };
            fresh.forEach((/** @type {any} */ material) => {
                known.add(material);
                picturesOf(material).forEach((picture) => count(picture.source || picture, (picture.image.width || 0) * (picture.image.height || 0) * CHANNELS));
            });
            bytesOf(object).forEach(([list, size]) => count(list, size));
            if (now.length && (materials + fresh.length > most.materials || bytes + more > most.bytes)) {
                out.push(now);
                now = []; materials = bytes = 0;
            }
            now.push(object);
            materials += fresh.length; bytes += more;
        }
        return now.length ? out.concat([now]) : out;
    }

    class GraphicsStart {
        /** @param {any} renderer @param {any} scene @param {{ materials: number, bytes: number }} most in one picture, see data/memory.js */
        constructor(renderer, scene, most) {
            this.renderer = renderer;
            this.scene = scene;
            this.most = most;
            /** While it runs nothing says how fast the machine is. */
            this.running = false;
            /** @type {(() => void) | null} */
            this.waiting = null;
        }
        /** Called after every picture. */
        drawn() {
            if (this.waiting) {
                /* Reading a pixel waits until the card is done with the picture. */
                const gl = this.renderer.getContext();
                gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(CHANNELS));
                const go = this.waiting;
                this.waiting = null;
                go();
            }
        }
        /**
         * Hides everything now and shows it bit by bit. The pictures are drawn by the game.
         * @param {(share: number) => Promise<void>} tell shows how far it is, 0 to 1
         */
        async run(tell) {
            if (this.running) {
                return;
            }
            this.running = true;
            const /** @type {any[]} */ objects = [], layers = new Map();
            this.scene.traverseVisible((/** @type {any} */ object) => {
                if (object.geometry && object.material && object.layers.mask !== HIDDEN) {
                    objects.push(object);
                    layers.set(object, object.layers.mask);
                    object.layers.mask = HIDDEN;
                }
            });
            const show = (/** @type {any} */ object) => {
                if (object.layers.mask === HIDDEN) {
                    object.layers.mask = layers.get(object);
                }
            };
            try {
                const all = portions(objects, this.most);
                for (let i = 0; i < all.length && !this.renderer.getContext().isContextLost(); i++) {
                    await tell(i / all.length);
                    (all[i] || []).forEach(show);
                    await new Promise((resolve) => {
                        this.waiting = () => resolve(null);
                    });
                    /* What the card has need not be drawn again and again. */
                    (all[i] || []).forEach((object) => {
                        object.layers.mask = HIDDEN;
                    });
                }
            } finally {
                objects.forEach(show);
                this.running = false;
            }
        }
        /**
         * What to do when the card is taken away, and when it is back.
         * @param {() => void} lost @param {() => void} back
         */
        watch(lost, back) {
            const canvas = this.renderer.domElement;
            canvas.addEventListener("webglcontextlost", () => {
                lost();
                if (this.waiting) {
                    this.waiting();   // no more pictures: the rest comes when the card is back
                    this.waiting = null;
                }
            });
            canvas.addEventListener("webglcontextrestored", back);
        }
    }

    InselAdventure.GraphicsStart = Object.assign(GraphicsStart, { portions });
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.GraphicsStart;
    }
})(typeof window !== "undefined" ? window : globalThis);
