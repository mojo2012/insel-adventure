/**
 * Insel Adventure - the shadow map of the sun on WebGPU.
 *
 * Does what sun-shadow.js does for WebGL, with the same plan: what stands
 * still is drawn in shares into a second map, every picture copies the
 * finished one and adds what moves. The player has a small map alone, because
 * WebGPU cannot clear just a corner of a map.
 *
 * Three.js only asks for `node`: how much sun reaches a point.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /* Texels and half the width (metres) of the player's own map. */
    const CLOSE_SIZE = 512, CLOSE_HALF = 2.4;
    const MAX_SHIFT = 12, MAX_TURN = 0.02;   // as in sun-shadow.js

    const FRAGMENT = [
        "uniform sampler2DShadow shadowMap, closeMap; uniform mat4 uSunMatrix; uniform vec4 uSunLook;",
        "HELPERS",
        "void main() {",
        "  float shadowRadius = uSunLook.z; vec2 shadowMapSize = vec2(uSunLook.w), texelSize = 1.0 / shadowMapSize;",
        "  vec3 up = normalize((vec4(vNormal, 0.0) * viewMatrix).xyz);",
        "  vec3 shadowCoord = (uSunMatrix * vec4(worldAt + up * uSunLook.y, 1.0)).xyz;",
        "  shadowCoord.z += uSunLook.x;",
        "  float shadow = 1.0;",
        "  if (min(shadowCoord.x, shadowCoord.y) >= 0.0 && max(shadowCoord.x, shadowCoord.y) <= 1.0 && shadowCoord.z <= 1.0) {",
        "    SHADOW",
        "  }",
        "  lit = shadow;",
        "}"].join("\n");

    class WebGpuShadow {
    /** glsl: { helpers, shadow } from atmosphere.js; close: where the player's window lies in the map. */
        constructor(THREE, renderer, scene, sun, close, glsl) {
            const size = sun.shadow.mapSize.x;
            this.THREE = THREE; this.renderer = renderer; this.scene = scene; this.sun = sun; this.close = close;
            this.plan = new InselAdventure.SunShadow.Plan();
            this.due = true; this.figure = null; this.mode = "shared";
            /** Where the light should be, as in SunShadow. */
            this.wanted = { position: new THREE.Vector3(0, 330, 0), target: new THREE.Vector3() };
            this.shares = Array.from({ length: InselAdventure.SunShadow.PARTS }, function () {
                return [];
            });
            this.moving = [];
            /* what is seen, the finished still map, and the one being drawn */
            this.map = this.target(size); this.still = this.target(size); this.building = this.target(size);
            this.closeMap = this.target(CLOSE_SIZE);
            this.lights = {};
            ["now", "still", "building"].forEach((name) => {
                this.lights[name] = { position: new THREE.Vector3(), target: new THREE.Vector3() };
            });
            this.camera = sun.shadow.camera.clone(); this.closeCamera = sun.shadow.camera.clone();
            [this.camera, this.closeCamera].forEach(function (camera) {
                camera.layers.enable(InselAdventure.SunShadow.SHADOW_ONLY);
            });
            this.root = new THREE.Scene();
            this.root.matrixWorldAutoUpdate = false;
            this.materials = new WeakMap();
            this.matrix = { value: new THREE.Matrix4() }; this.look = { value: new THREE.Vector4() };
            this.middle = new THREE.Vector3(); this.a = new THREE.Vector3(); this.b = new THREE.Vector3();
            sun.shadow.map = this.map;   // tells atmosphere.js that there is one
            sun.shadow.shadowNode = this.node(FRAGMENT.replace("HELPERS", glsl.helpers).replace("SHADOW\n", glsl.shadow + "\n"));
        }
        target(size) {
            const THREE = this.THREE, depth = new THREE.DepthTexture(size, size);
            depth.compareFunction = THREE.LessEqualCompare;
            depth.minFilter = depth.magFilter = THREE.LinearFilter;
            /* Nobody reads the colours, but there has to be a picture: the smallest kind. */
            return new THREE.RenderTarget(size, size, { depthTexture: depth, format: THREE.RedFormat, type: THREE.UnsignedByteType, generateMipmaps: false });
        }
        /** Share of the sun that reaches the point being drawn. */
        node(text) {
            const THREE = this.THREE, T = THREE.TSL, G = InselAdventure.GlslNodes, tree = G.parse(text, { WEBGPU: "1" });
            const uniforms = { shadowMap: { value: this.map.depthTexture }, closeMap: { value: this.closeMap.depthTexture }, uSunMatrix: this.matrix, uSunLook: this.look, uClose: { value: this.close } };
            return T.Fn(function () {
                const lit = T.property("float", "sunLit");
                new G.Program(THREE, tree, { uniforms: uniforms, topDown: true, tag: "s", names: {
                    lit: lit, viewMatrix: T.cameraViewMatrix, vNormal: T.normalViewGeometry, worldAt: T.positionWorld,
                    gl_FragCoord: T.vec4(T.screenCoordinate.xy, 0, T.float(1).div(T.positionView.z.negate()))
                }, hold: { vNormal: "vec3", worldAt: "vec3", gl_FragCoord: "vec4" } }).main();
                return lit;
            })();
        }
        /** What draws a thing into the map. The renderer hands on where it is cut out. */
        materialFor(object, source) {
            const own = object.customDepthMaterial || source;
            let known = this.materials.get(own);
            if (!known) {
                this.materials.set(own, known = InselAdventure.WebGpuMaterials.shadowMaterial(this.THREE));
                known.polygonOffset = own.polygonOffset; known.polygonOffsetFactor = own.polygonOffsetFactor; known.polygonOffsetUnits = own.polygonOffsetUnits;
            }
            return known;
        }
        paint(list, camera, target, clear) {
            const self = this, renderer = this.renderer, root = this.root, before = renderer.getRenderTarget(), autoClear = renderer.autoClear, draw = renderer.getRenderObjectFunction();
            root.children = list;
            renderer.autoClear = clear;
            renderer.setRenderTarget(target);
            renderer.setRenderObjectFunction(function (object, scene, eye, geometry, material, group, lights, clipping, pass) {
                if (!object.castShadow) {
                    return;
                }
                root.overrideMaterial = self.materialFor(object, material);
                InselAdventure.WebGpuCulling.whole(geometry, true);
                renderer.renderObject(object, scene, eye, geometry, material, group, lights, clipping, pass);
                InselAdventure.WebGpuCulling.whole(geometry, false);
            });
            root.overrideMaterial = this.materialFor(root, root);
            try {
                renderer.render(root, camera);
            } finally {
                root.overrideMaterial = null;
                renderer.setRenderObjectFunction(draw);
                renderer.setRenderTarget(before);
                renderer.autoClear = autoClear;
            }
        }
        aim(camera, light) {
            camera.coordinateSystem = this.THREE.WebGPUCoordinateSystem;
            camera.position.copy(light.position);
            camera.lookAt(light.target);
            camera.updateProjectionMatrix();
            camera.updateMatrixWorld();
            return camera;
        }
        fits() {
            const still = this.lights.still, wanted = this.wanted;
            if (still.target.distanceTo(wanted.target) > MAX_SHIFT) {
                return false;
            }
            return this.a.subVectors(still.position, still.target).angleTo(this.b.subVectors(wanted.position, wanted.target)) < MAX_TURN;
        }
        set(name, from) {
            this.lights[name].position.copy(from.position); this.lights[name].target.copy(from.target);
        }
        /** Before every picture, when the matrices of the scene are up to date. */
        update() {
            /* The materials read the maps from the first picture on, but at night and deep in
               a cave nothing is drawn into them. Drawn into later, WebGPU would put another
               texture in their place, and every picture after that would be refused. */
            if (!this.begun) {
                this.begun = true;
                [this.map, this.still, this.building, this.closeMap].forEach((target) => {
                    this.renderer.initRenderTarget(target);
                });
            }
            if (!this.due) {
                return;
            }
            const sun = this.sun, self = this, renderer = this.renderer, children = this.scene.children;
            if (this.mode !== "shared") {
                this.plan.reset(); this.set("now", this.wanted); this.close[3] = 0;
                this.paint(this.mode === "none" ? [] : children.filter(function (o) {
                    return !o.isLight;
                }), this.aim(this.camera, this.lights.now), this.map, true);
            } else {
                const figure = this.figure && this.figure.visible ? this.figure : null;
                InselAdventure.SunShadow.sortCasters(children, this.shares, this.moving, figure);
                const step = this.plan.step(!this.fits());
                if (step.start) {
                    this.set("building", this.wanted);
                }
                this.aim(this.camera, this.lights.building);
                step.shares.forEach(function (share, i) {
                    self.paint(self.shares[share], self.camera, self.building, step.start && !i);
                });
                if (step.swap) {
                    renderer.copyTextureToTexture(this.building.depthTexture, this.still.depthTexture);
                    this.set("still", this.lights.building);
                }
                this.set("now", this.lights.still);
                renderer.copyTextureToTexture(this.still.depthTexture, this.map.depthTexture);
                this.paint(this.moving, this.aim(this.camera, this.lights.now), this.map, false);
                this.close[3] = 0;
                if (figure) {
                    this.paintClose(figure);
                }
            }
            sun.position.copy(this.lights.now.position); sun.target.position.copy(this.lights.now.target);
            sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
            this.aim(this.camera, this.lights.now);
            this.matrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 1, 0, 0, 0, 0, 1).multiply(this.camera.projectionMatrix).multiply(this.camera.matrixWorldInverse);
            this.look.value.set(sun.shadow.bias, sun.shadow.normalBias, sun.shadow.radius, sun.shadow.mapSize.x);
        }
        /** The player through a narrow window of the same light. */
        paintClose(figure) {
            const from = this.aim(this.camera, this.lights.now), wide = from.right - from.left, texel = 2 * CLOSE_HALF / CLOSE_SIZE, camera = this.closeCamera;
            this.middle.copy(figure.position); this.middle.y += 0.95;
            this.middle.applyMatrix4(from.matrixWorldInverse);
            const x = Math.round(this.middle.x / texel) * texel, y = Math.round(this.middle.y / texel) * texel;
            camera.left = x - CLOSE_HALF; camera.right = x + CLOSE_HALF;
            camera.bottom = y - CLOSE_HALF; camera.top = y + CLOSE_HALF;
            this.paint([figure], this.aim(camera, this.lights.now), this.closeMap, true);
            this.close[0] = (camera.left - from.left) / wide;
            this.close[1] = (camera.bottom - from.bottom) / wide;
            this.close[2] = 2 * CLOSE_HALF / wide;
            this.close[3] = 1;
        }
    }
    WebGpuShadow.CLOSE_SIZE = CLOSE_SIZE;
    InselAdventure.WebGpuShadow = WebGpuShadow;
})(typeof window !== "undefined" ? window : globalThis);
