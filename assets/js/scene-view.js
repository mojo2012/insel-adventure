/**
 * Insel Adventure - the picture without what nobody can see, and the plate that shows its cost.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(THREE, game) {
        const {
            S, scene, camera, renderer, rendererName, atmosphere, places, player, puffs, meadow, riverside, waters
        } = game;
        const $ = function (id) {
            return document.getElementById(id);
        };

        let shelterFrame = 0;
        const hiddenOutside = [];
        let caveExits = null;
        const _viewFrustum = new THREE.Frustum(), _viewMatrix = new THREE.Matrix4(), _exitSphere = new THREE.Sphere();
        /** Is this part of the outside world, or something a player in a cave may have around? */
        function isOutside(o) {
            if (o.isLight || !o.visible || o === places.group || o === player || o === camera) {
                return false;
            }
            if (o.isPoints && puffs.isBurst(o)) {
                return false;
            }
            const p = o.position;
            if (p.x === 0 && p.z === 0) {
                return !!(o.isInstancedMesh || o.isGroup || o.geometry && o.geometry.boundingSphere && o.geometry.boundingSphere.radius > 40);
            }
            return Math.hypot(p.x - S.px, p.z - S.pz) > 90;
        }
        /** Is the camera deep in a cave with no opening in the picture? */
        function outsideUnseen() {
            if (S.mode !== "playing") {
                return false;
            }
            if (!(shelterFrame = (shelterFrame + 1) % 6)) {
                caveExits = places.exitsFrom(camera.position.x, camera.position.y, camera.position.z);
            }
            if (!caveExits) {
                return false;
            }
            if (!caveExits.length) {
                return true;
            }
            camera.updateMatrixWorld();
            _viewFrustum.setFromProjectionMatrix(_viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
            return !caveExits.some(function (e) {
                _exitSphere.center.set(e.x, e.y, e.z); _exitSphere.radius = e.r;
                return _viewFrustum.intersectsSphere(_exitSphere);
            });
        }
        /* Shift + P or ?perf=1 shows where the time goes; its test leaves out one part after the other. */
        let perfMeter = null, perfRuns = false, leftOut = null;
        const PERF_KEY = "insel-adventure-perf";
        /** Shows or hides the plate; it stays that way in this tab, also when the page loads again. */
        function togglePerf() {
            const open = !(perfMeter && perfMeter.open);
            if (!perfMeter) {
                buildPerfMeter();
            } else {
                perfMeter.toggle(open);
            }
            renderer.info.autoReset = !open;   // the plate counts whole pictures, not single passes
            try {
                window.sessionStorage.setItem(PERF_KEY, open ? "1" : "0");
            } catch (e) { /* not remembered */ }
        }
        function buildPerfMeter() {
            function without(name, unwanted) {
                return { name: name, off: function () {
                    leftOut = unwanted;
                }, on: function () {
                    leftOut = null;
                } };
            }
            function shadows(name, mode) {
                return { name: name, off: function () {
                    atmosphere.shadow.mode = mode;
                }, on: function () {
                    atmosphere.shadow.mode = "shared";
                } };
            }
            function pixels(name, change) {
                function set(to) {
                    atmosphere.testShare = to; atmosphere.applyScale();
                }
                return { name: name, off: function () {
                    set(change);
                }, on: function () {
                    set(function (wanted) {
                        return wanted;
                    });
                } };
            }
            const info = renderer.info, cost = { calls: 0, triangles: 0 }, onePixel = new Uint8Array(4);
            perfMeter = new InselAdventure.PerfMeter({
                host: document.body,
                finished: function () {
                    if (InselAdventure.WebGpu.active) {
                        return renderer.backend.device.queue.onSubmittedWorkDone();
                    }
                    const gl = renderer.getContext();
                    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, onePixel);   // comes back only when all is drawn
                },
                hold: function (running) {
                    perfRuns = running;
                },
                cases: [
                    shadows(phrase("game.shadows"), "none"),
                    shadows(phrase("game.shadowsBeforeComparison"), "whole"),
                    without(phrase("game.treesPlantsRocks"), function (o) {
                        return o.userData.shadowShare != null;
                    }),
                    without(phrase("game.treesOnly"), function (/** @type {any} */ o) {
                        return o.userData.shadowShare != null && !!o.material.userData.lod;
                    }),
                    without(phrase("game.grass"), function (o) {
                        return o.material && (o.material === meadow.grass.material || o.material === meadow.tallGrassView.material);
                    }),
                    without(phrase("game.water"), function (o) {
                        return o === riverside.riverGroup || o.material && (o.material === waters.waterLook.sea || o.material === waters.waterLook.lake);
                    }),
                    { name: phrase("game.postProcessing"), off: function () {
                        atmosphere.plain = true;
                    }, on: function () {
                        atmosphere.plain = false;
                    } },
                    { name: phrase("game.woodBeams"), off: function () {
                        atmosphere.woodBeams = false;
                    }, on: function () {
                        atmosphere.woodBeams = true;
                    } },
                    { name: phrase("game.smoothedEdges"), rebuilds: true, off: function () {
                        atmosphere.smooth(false);
                    }, on: function () {
                        atmosphere.smooth(true);
                    } },
                    pixels(phrase("game.thirdPixels"), function (wanted) {
                        return wanted * 0.816;
                    }),
                    pixels(phrase("game.upscalingButAllPixels"), function () {
                        return 1;
                    })
                ].concat(InselAdventure.WebGpu.active ? [
                    { name: phrase("game.skippingHiddenTreesComparison"), off: function () {
                        atmosphere.culling.on = false;
                    }, on: function () {
                        atmosphere.culling.on = true;
                    } }
                ] : []),
                facts: function () {
                    const c = renderer.domElement;
                    return [phrase("game.callsDrawCallsDecimal", { calls: cost.calls, decimal: InselAdventure.decimal(cost.triangles / 1e6, 2) }),
                        phrase("game.listPixelsUpscaledWidth", { list: atmosphere.drawnSize().toArray().join(" × "), width: c.width, height: c.height, quality: phrase("game.quality." + atmosphere.quality) }),
                        phrase("game.placePxPzText", { px: Math.round(S.px), pz: Math.round(S.pz), py: Math.round(S.py), textContent: $("buildInfo").textContent }), InselAdventure.WebGpu.active ? phrase("game.webGpuRoomTrees", { treeRoom: treeRoom() }) : rendererName];
                }
            });
            function treeRoom() {
                const room = atmosphere.culling.room;
                return phrase("game.usedUsedWithoutGroups", { used: Math.round(room.used / room.of * 100), without: room.without });
            }
            perfMeter.draw = function () {
                info.reset(); renderView();
                cost.calls = InselAdventure.WebGpu.active ? info.render.drawCalls : info.render.calls; cost.triangles = info.render.triangles;
            };
        }
        /** Draws the picture, without the world outside where nobody can see it. */
        function renderView() {
            atmosphere.sheltered = outsideUnseen();
            hiddenOutside.length = 0;
            if (atmosphere.sheltered || leftOut) {
                scene.children.forEach(function (o) {
                    if (o.visible && (atmosphere.sheltered && isOutside(o) || leftOut && leftOut(o))) {
                        o.visible = false; hiddenOutside.push(o);
                    }
                });
            }
            try {
                atmosphere.render(camera);
            } finally {
                hiddenOutside.forEach(function (o) {
                    o.visible = true;
                });
            }
        }
        /** Was the plate open before, or does the address ask for it? */
        function openAsBefore() {
            if ((function () {
                let kept = null;
                try {
                    kept = window.sessionStorage.getItem(PERF_KEY);
                } catch (e) { /* not remembered */ }
                return kept ? kept === "1" : new URLSearchParams(window.location.search).get("perf");
            })()) {
                togglePerf();
            }
        }
        return {
            renderView, togglePerf, openAsBefore, get perfMeter() {
                return perfMeter;
            }, get perfRuns() {
                return perfRuns;
            }
        };
    }

    InselAdventure.SceneView = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
