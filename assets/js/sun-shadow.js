/**
 * Insel Adventure - the shadow map of the sun, drawn a little at a time.
 *
 * Trees, plants and rocks make up nearly all of the shadow map and hardly ever
 * change. They are drawn into a second map in PARTS shares, one per picture;
 * once complete, it becomes the still map. Every picture starts from a copy of
 * the still map and adds only what moves. So shadows of standing things are a
 * few pictures old, and each picture costs about the same.
 *
 * The player is drawn on its own: enlarged, into a corner of the same map that
 * lies so far out that nobody misses it. Texels there are a centimetre wide
 * instead of five to ten, for the price of a few samples close to the player.
 *
 * A mesh takes part when it is a child of the scene with a number in
 * userData.shadowShare. Meshes that replace each other (levels of detail)
 * need the same number, otherwise a shadow could be missing for a moment.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    const PARTS = 4;
    /* Farther than this from where the still map was made (metres), or with the
       light turned by more than this (radians), it is made anew in one go. */
    const MAX_SHIFT = 12, MAX_TURN = 0.02;
    /* What lies on this layer is not in the picture, but it has a shadow all the same: the own
       head while one looks through its eyes. The camera of a mirror has to see this layer as well. */
    const SHADOW_ONLY = 2;
    /* The window around the player: half its width (metres), and about the share of the map it is drawn in. */
    const CLOSE_HALF = 2.4, CLOSE_SHARE = 1 / 6;

    /** Plan of the shares: which are drawn next, and is the still map replaced after them? Pure logic. */
    class ShadowPlan {
        constructor() {
            this.reset();
        }
        reset() {
            this.next = 0; this.ready = false;
        }
        /** jump: the still map no longer fits. Returns { start, shares, swap }. */
        step(jump) {
            if (jump || !this.ready) {
                this.next = 0; this.ready = true;
                return { start: true, shares: Array.from({ length: PARTS }, function (_, i) {
                    return i;
                }), swap: true };
            }
            const share = this.next;
            this.next = (share + 1) % PARTS;
            return { start: share === 0, shares: [share], swap: share === PARTS - 1 };
        }
    }

    /** Sorts the things in a scene: one list per share, and one of all that moves, but for the figure. */
    function sortCasters(children, shares, moving, figure) {
        shares.forEach(function (list) {
            list.length = 0;
        });
        moving.length = 0;
        for (let i = 0; i < children.length; i++) {
            const o = children[i], share = o.userData.shadowShare;
            if (!o.visible || o.isLight || o === figure) {
                continue;
            }
            if (share == null) {
                moving.push(o);
            } else if (o.castShadow) {
                shares[share % PARTS].push(o);
            }
        }
    }

    function moveLight(light, place) {
        light.position.copy(place.position);
        light.target.position.copy(place.target);
        light.updateMatrixWorld();
        light.target.updateMatrixWorld();
    }

    class SunShadow {
    /** Takes over drawing the shadow map of this light. */
        constructor(THREE, renderer, scene, sun, close) {
            const self = this, shadows = renderer.shadowMap, draw = shadows.render;
            this.THREE = THREE; this.renderer = renderer; this.scene = scene; this.sun = sun;
            this.plan = new ShadowPlan();
            /** Where the light should be: set it every frame, the sun follows when its map is ready. */
            this.wanted = { position: new THREE.Vector3(0, 330, 0), target: new THREE.Vector3() };
            this.due = true;
            /** The player: drawn enlarged when set. close: where, for the shader (atmosphere.js). */
            this.figure = null;
            this.close = close || new Float32Array(4);
            /** "shared", "whole" (everything in every picture) or "none"; for measuring. */
            this.mode = "shared";
            this.shares = Array.from({ length: PARTS }, function () {
                return [];
            });
            this.moving = [];
            this.root = { visible: true, layers: scene.layers, children: [], traverse: function (f) {
                scene.traverse(f);
            } };
            sun.shadow.autoUpdate = false;
            shadows.render = function (lights, from, camera) {
                /* Three.js asks the camera of the picture what has a shadow. */
                const seen = camera.layers.mask;
                camera.layers.enable(SHADOW_ONLY);
                try {
                    drawAll(lights, from, camera);
                } finally {
                    camera.layers.mask = seen;
                }
            };
            function drawAll(/** @type {any[]} */ lights, /** @type {any} */ from, /** @type {any} */ camera) {
                if (from === scene) {
                    self.draw(function (light, children, clear) {
                        const wipe = renderer.clear;
                        self.root.children = children;
                        light.shadow.needsUpdate = true;
                        if (!clear) {
                            renderer.clear = function () {};
                        } else if (typeof clear === "function") {
                            renderer.clear = function () {
                                clear(wipe);
                            };
                        }
                        try {
                            draw.call(shadows, [light], self.root, camera);
                        } finally {
                            renderer.clear = wipe;
                        }
                    });
                }
                draw.call(shadows, lights, from, camera);
            }
        }
        /** A light with a map of the same kind; it is never part of the scene. */
        twin() {
            const from = this.sun.shadow, light = new this.THREE.DirectionalLight(), to = light.shadow;
            to.camera.copy(from.camera);
            to.mapSize.copy(from.mapSize);
            to.autoUpdate = false;
            return light;
        }
        fits() {
            const sun = this.sun, wanted = this.wanted, a = this.tmpA || (this.tmpA = new this.THREE.Vector3()), b = this.tmpB || (this.tmpB = new this.THREE.Vector3());
            if (sun.target.position.distanceTo(wanted.target) > MAX_SHIFT) {
                return false;
            }
            return a.subVectors(sun.position, sun.target.position).angleTo(b.subVectors(wanted.position, wanted.target)) < MAX_TURN;
        }
        draw(drawMap) {
            const renderer = this.renderer, sun = this.sun;
            if (!renderer.shadowMap.enabled || this.mode !== "shared") {
                moveLight(sun, this.wanted);
                this.plan.reset();
                this.close[3] = 0;
                if (renderer.shadowMap.enabled && this.due) {
                    drawMap(sun, this.mode === "none" ? [] : this.scene.children, true);
                }
                return;
            }
            if (!this.due) {
                return;
            }
            if (!this.building) {
                this.building = this.twin(); this.still = this.twin();
            }
            const figure = this.figure && this.figure.visible ? this.figure : null;
            sortCasters(this.scene.children, this.shares, this.moving, figure);
            const step = this.plan.step(!this.fits()), self = this;
            if (step.start) {
                moveLight(this.building, this.wanted);
            }
            step.shares.forEach(function (share, i) {
                drawMap(self.building, self.shares[share], step.start && !i);
            });
            if (step.swap) {
                const done = this.building;
                this.building = this.still; this.still = done;
                moveLight(sun, { position: done.position, target: done.target.position });
            }
            if (!sun.shadow.map) {
                drawMap(sun, [], true);
            }
            renderer.copyTextureToTexture(this.still.shadow.map.depthTexture, sun.shadow.map.depthTexture);
            drawMap(sun, this.moving, false);
            this.close[3] = 0;
            if (figure) {
                this.drawClose(drawMap, figure);
            }
        }
        /** The figure through a narrow window of the same light, into the corner of the map. */
        drawClose(drawMap, figure) {
            const THREE = this.THREE, renderer = this.renderer, from = this.sun.shadow, size = from.mapSize.x;
            let light = this.closeLight;
            if (!light) {
                light = this.closeLight = this.twin();
                this.middle = new THREE.Vector3(); this.corner = new THREE.Vector4();
            }
            const cells = Math.floor(size * CLOSE_SHARE), wide = from.camera.right - from.camera.left, texel = 2 * CLOSE_HALF / cells, camera = light.shadow.camera;
            light.shadow.getViewport(0).set(0, 0, cells / size, cells / size);
            this.middle.copy(figure.position); this.middle.y += 0.95;
            this.middle.applyMatrix4(from.camera.matrixWorldInverse);
            const x = Math.round(this.middle.x / texel) * texel, y = Math.round(this.middle.y / texel) * texel;
            camera.left = x - CLOSE_HALF; camera.right = x + CLOSE_HALF;
            camera.bottom = y - CLOSE_HALF; camera.top = y + CLOSE_HALF;
            camera.updateProjectionMatrix();
            moveLight(light, { position: this.sun.position, target: this.sun.target.position });
            light.shadow.map = from.map;
            const corner = this.corner.set(0, 0, cells + 4, cells + 4);
            drawMap(light, [figure], function (wipe) {
                renderer.state.setScissorTest(true);
                renderer.state.scissor(corner);
                wipe.call(renderer);
                renderer.state.setScissorTest(false);
            });
            this.close[0] = (camera.left - from.camera.left) / wide;
            this.close[1] = (camera.bottom - from.camera.bottom) / wide;
            this.close[2] = 2 * CLOSE_HALF / wide;
            this.close[3] = cells / size;
        }
    }
    SunShadow.PARTS = PARTS;
    SunShadow.SHADOW_ONLY = SHADOW_ONLY;
    SunShadow.Plan = ShadowPlan;
    SunShadow.sortCasters = sortCasters;
    InselAdventure.SunShadow = SunShadow;
})(typeof window !== "undefined" ? window : globalThis);
if (typeof module !== "undefined") {
    module.exports = globalThis.InselAdventure.SunShadow;
}
