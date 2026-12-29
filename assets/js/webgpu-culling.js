/**
 * Insel Adventure - the graphics card leaves out trees nobody sees (WebGPU).
 *
 * All parts of trees lie in one large buffer. Before every picture one compute
 * pass looks at each of them: is it in the picture, is this level of detail
 * wanted at that distance, and was it hidden behind hills or other trees in the
 * picture before? What is left goes into a list, and the card itself writes how
 * many there are to draw. The processor does not touch single trees.
 *
 * "Hidden" is asked of a coarse copy of the last depth picture: every texel
 * holds the farthest depth below it, in three sizes. A tree counts as hidden
 * when even its nearest point lies behind all texels it covers.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    var SLOTS = 1 << 18, DRAWS = 4096;   // instances and meshes there is room for
    var RECORD = 5;                      // numbers of an indexed indirect draw
    var FREE = 0xffffffff;
    var LEVELS = [[160, 96], [40, 24], [10, 6]];
    var LARGEST = 1.5;                   // as in instancing.js
    var ROOM = 1;                        // metres a tree sways, shakes and grows

    /** Hands out stretches of a long buffer. Pure logic. */
    class Stretches {
        constructor(size) {
            this.free = [[0, size]]; this.end = 0;
        }
        /** First number of a free stretch, or -1. */
        take(count) {
            for (var i = 0; i < this.free.length; i++) {
                var gap = this.free[i];
                if (gap[1] < count) {
                    continue;
                }
                var at = gap[0];
                gap[0] += count; gap[1] -= count;
                if (!gap[1]) {
                    this.free.splice(i, 1);
                }
                this.end = Math.max(this.end, at + count);
                return at;
            }
            return -1;
        }
        give(at, count) {
            var i = 0;
            while (i < this.free.length && this.free[i][0] < at) {
                i++;
            }
            this.free.splice(i, 0, [at, count]);
            if (i + 1 < this.free.length && at + count === this.free[i + 1][0]) {
                this.free[i][1] += this.free[i + 1][1]; this.free.splice(i + 1, 1);
            }
            if (i > 0 && this.free[i - 1][0] + this.free[i - 1][1] === at) {
                this.free[i - 1][1] += this.free[i][1]; this.free.splice(i, 1);
            }
            var last = this.free[this.free.length - 1];
            if (last && last[0] + last[1] >= this.end) {
                this.end = Math.min(this.end, last[0]);
            }
        }
    }

    /** Metres between which a level of detail draws anything, from the blending ranges in the shader. */
    function reachOf(lod) {
        var far = 1e9;
        if (!lod) {
            return [0, far];
        }
        /* The shader measures from the player, this culling from the camera,
           which can be 20 m behind: overlap the reaches or a band of trees
           loses its crown between the two measures. */
        if (lod.role === "near") {
            return [0, lod.near.value.y + 25];
        }
        if (lod.role === "mid") {
            return [Math.max(0, lod.near.value.y - 25), lod.far.value.y + 25];
        }
        return [Math.max(0, (lod.role === "far" ? lod.far.value.x : lod.near.value.x) - 25), far];
    }

    var PASS_VERTEX = "varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }";
    /* Every second pixel is enough: leaves have no gaps of one pixel that matter. */
    var FARTHEST = [
        "varying vec2 vUv; uniform sampler2D tFrom; uniform vec2 uCells;",
        "void main() {",
        "  ivec2 size = textureSize(tFrom, 0);",
        "  vec2 wide = vec2(size) / uCells, low = floor(vUv * uCells) * wide;",
        "  float far = 0.0;",
        "  for (int y = 0; y < STEPS; y++) {",
        "    for (int x = 0; x < STEPS; x++) {",
        "      vec2 at = low + min(vec2(float(x), float(y)) * STRIDE, wide - 0.5);",
        "      far = max(far, texelFetch(tFrom, clamp(ivec2(at), ivec2(0), size - 1), 0).r);",
        "    }",
        "  }",
        "  gl_FragColor = vec4(far, 0.0, 0.0, 1.0);",
        "}"].join("\n");
    /* middle, radius: a ball in the world. shown: is any of it to be seen? */
    var SHOWN = [
        "uniform sampler2D tFine, tMiddle, tCoarse; uniform mat4 uView, uProjection, uWasView, uWasProjection; uniform float uKnown;",
        "float farthest(sampler2D map, vec2 low, vec2 high) {",
        "  ivec2 size = textureSize(map, 0), from = ivec2(low * vec2(size)), to = min(ivec2(high * vec2(size)), size - 1);",
        "  float far = 0.0;",
        "  for (int y = 0; y < 5; y++) { for (int x = 0; x < 5; x++) { far = max(far, texelFetch(map, min(from + ivec2(x, y), to), 0).r); } }",
        "  return far;",
        "}",
        "bool inside(vec3 at) {",
        "  /* Distance to the four sides, for a picture that is the same to the left and right. */",
        "  vec2 slope = vec2(uProjection[0][0], uProjection[1][1]);",
        "  vec2 off = (abs(at.xy) * slope + at.z) / sqrt(slope * slope + 1.0);",
        "  return max(off.x, off.y) < radius && at.z < radius;",
        "}",
        "void main() {",
        "  shown = inside((uView * vec4(middle, 1.0)).xyz);",
        "  if (shown && uKnown > 0.5) {",
        "    vec3 at = (uWasView * vec4(middle, 1.0)).xyz;",
        "    float near = -at.z - radius, back = -at.z + radius;",
        "    if (near > 60.0) {",   // near crowns are never hidden behind leaves: the depth picture treats them as solid
        "      vec2 slope = vec2(uWasProjection[0][0], uWasProjection[1][1]), a = (at.xy - radius) * slope, b = (at.xy + radius) * slope;",
        "      vec2 low = min(a / near, a / back) * 0.5 + 0.5, high = max(b / near, b / back) * 0.5 + 0.5, wide = high - low;",
        "      /* Beyond the edge of the last picture nothing is known. */",
        "      if (min(low.x, low.y) >= 0.0 && max(high.x, high.y) <= 1.0) {",
        "        float depth = (uWasProjection[3][2] - uWasProjection[2][2] * near) / near, far = 1.0;",
        "        if (wide.x < 0.025 && wide.y < 0.0416) { far = farthest(tFine, low, high); }",
        "        else if (wide.x < 0.1 && wide.y < 0.166) { far = farthest(tMiddle, low, high); }",
        "        else if (wide.x < 0.4 && wide.y < 0.66) { far = farthest(tCoarse, low, high); }",
        "        shown = depth <= far;",
        "      }",
        "    }",
        "  }",
        "}"].join("\n");

    class WebGpuCulling {
        constructor(THREE, renderer) {
            /** @type {{ view: any; projection: any; }} */ this.now;
            /** @type {{ view: any; projection: any; eye: any; }} */ this.was;
            /** @type {any[]} */ this.coarse;
            /** @type {{ value: number; }} */ this.known;
            /** @type {any[]} */ this.passes;
            var T = THREE.TSL;
            this.THREE = THREE; this.renderer = renderer;
            this.slots = new Stretches(SLOTS); this.numbers = new Stretches(DRAWS);
            this.meshes = new Set(); this.refused = new Set(); this.heard = new WeakSet();
            /** Off for measuring: everything is drawn. */
            this.on = true;
            /* rows of the matrix, then colour and fading */
            this.data = new THREE.StorageBufferAttribute(new Float32Array(SLOTS * 16), 4);
            this.owner = new THREE.StorageBufferAttribute(new Uint32Array(SLOTS).fill(FREE), 1);
            /* ball around the shape; first slot, how many, drawn at all; nearest and farthest distance, all of it, width of a normal one */
            this.draws = new THREE.StorageBufferAttribute(new Float32Array(DRAWS * 12), 4);
            this.list = new THREE.StorageBufferAttribute(new Uint32Array(SLOTS), 1);
            this.calls = new THREE.IndirectStorageBufferAttribute(new Uint32Array(DRAWS * 2 * RECORD), 1);
            var data = T.storage(this.data, "vec4", SLOTS * 4).toReadOnly().setName("treeData");
            var list = T.storage(this.list, "uint", SLOTS).toReadOnly().setName("treeList");
            var first = T.uniform(0, "uint").onObjectUpdate(function (frame) {
                return frame.object.userData.pool.at;
            });
            /** Nodes for a vertex shader; all: without leaving anything out, for the shadow. */
            this.instance = function (all) {
                var number = first.add(T.instanceIndex), slot = (all ? number : list.element(number)).mul(4).toVar();
                function row(i) {
                    return data.element(slot.add(i)).toVar();
                }
                var x = row(0), y = row(1), z = row(2), look = row(3);
                return {
                    matrix: T.mat4(T.vec4(x.x, y.x, z.x, 0), T.vec4(x.y, y.y, z.y, 0), T.vec4(x.z, y.z, z.z, 0), T.vec4(x.w, y.w, z.w, 1)),
                    color: look.xyz, fade: look.w
                };
            };
            this.createCoarse();
            this.createCompute();
            WebGpuCulling.current = this;
        }
        createCoarse() {
            var THREE = this.THREE;
            this.coarse = LEVELS.map(function (size) {
                return new THREE.RenderTarget(size[0], size[1], { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
            });
            this.passes = LEVELS.map(function (size, i) {
                return new THREE.ShaderMaterial({
                    vertexShader: PASS_VERTEX, fragmentShader: FARTHEST, defines: { STEPS: i ? 4 : 8, STRIDE: i ? "1.0" : "2.0" },
                    uniforms: { tFrom: { value: null }, uCells: { value: new THREE.Vector2(size[0], size[1]) } },
                    depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending
                });
            });
            this.known = { value: 0 };
            this.now = { view: new THREE.Matrix4(), projection: new THREE.Matrix4() };
            this.was = { view: new THREE.Matrix4(), projection: new THREE.Matrix4(), eye: new THREE.Vector3() };
            this.eye = new THREE.Vector3();
        }
        createCompute() {
            var THREE = this.THREE, T = THREE.TSL, self = this;
            var data = T.storage(this.data, "vec4", SLOTS * 4).toReadOnly(), owner = T.storage(this.owner, "uint", SLOTS).toReadOnly();
            var draws = T.storage(this.draws, "vec4", DRAWS * 3).toReadOnly(), list = T.storage(this.list, "uint", SLOTS);
            var calls = T.storage(this.calls, "uint", DRAWS * 2 * RECORD).toAtomic();
            this.eyeNode = T.uniform(this.eye); this.movedNode = T.uniform(0);
            var known = T.uniform(0), look = {
                uView: T.uniform(this.now.view), uProjection: T.uniform(this.now.projection), uWasView: T.uniform(this.was.view), uWasProjection: T.uniform(this.was.projection), uKnown: known
            };
            this.knownNode = known;
            var tree = InselAdventure.GlslNodes.parse(SHOWN, {}), maps = ["tFine", "tMiddle", "tCoarse"], uniforms = {};
            this.coarse.forEach(function (target, i) {
                uniforms[maps[i]] = { value: target.texture };
            });
            this.empty = T.Fn(function () {
                T.atomicStore(calls.element(T.instanceIndex.mul(2 * RECORD).add(1)), T.uint(0));
            })().compute(1);
            this.sift = T.Fn(function () {
                var slot = T.instanceIndex, draw = owner.element(slot).toVar();
                T.If(draw.equal(T.uint(FREE)), function () {
                    T.Return();
                });
                var ball = draws.element(draw.mul(3)).toVar(), span = draws.element(draw.mul(3).add(1)).toVar(), reach = draws.element(draw.mul(3).add(2)).toVar();
                T.If(span.z.lessThan(0.5).or(slot.sub(T.uint(span.x)).greaterThanEqual(T.uint(span.y))), function () {
                    T.Return();
                });
                var x = data.element(slot.mul(4)).toVar(), y = data.element(slot.mul(4).add(1)).toVar(), z = data.element(slot.mul(4).add(2)).toVar();
                var point = T.vec4(ball.xyz, 1), middle = T.vec3(x.dot(point), y.dot(point), z.dot(point)).toVar();
                var size = T.max(T.vec3(x.x, y.x, z.x).length(), T.max(T.vec3(x.y, y.y, z.y).length(), T.vec3(x.z, y.z, z.z).length())).toVar();
                T.If(size.lessThan(0.001), function () {
                    T.Return();
                });   // felled
                var away = T.vec2(x.w, z.w).distance(self.eyeNode.xz).toVar();
                /* Large trees change further away, see largeness() in instancing.js. */
                T.If(reach.w.greaterThan(0), function () {
                    away.divAssign(T.vec3(x.x, y.x, z.x).length().div(reach.w).clamp(1, LARGEST));
                });
                T.If(away.lessThan(reach.x).or(away.greaterThan(reach.y)), function () {
                    T.Return();
                });
                var radius = ball.w.mul(size).add(ROOM).add(self.movedNode).toVar(), shown = T.property("bool", "shown");
                new InselAdventure.GlslNodes.Program(THREE, tree, { uniforms: uniforms, topDown: true, names: Object.assign({ middle: middle, radius: radius, shown: shown }, look) }).main();
                T.If(shown.or(reach.z.greaterThan(0.5)), function () {
                    var place = T.atomicAdd(calls.element(draw.mul(2 * RECORD).add(1)), T.uint(1));
                    list.element(T.uint(span.x).add(place)).assign(slot);
                });
            })().compute(1);
        }
        /** Visible meshes of trees get their place, changed ones are copied again. */
        collect(children) {
            for (var i = 0; i < children.length; i++) {
                var mesh = children[i], pool = mesh.userData.pool;
                if (!mesh.visible || pool === null) {
                    continue;
                }
                if (!pool) {
                    pool = null;
                    if (mesh.isInstancedMesh && mesh.geometry.attributes.aFade && mesh.geometry.index && !Array.isArray(mesh.material)) {
                        pool = this.place(mesh);
                    }
                    mesh.userData.pool = pool;
                    if (!pool) {
                        continue;
                    }
                }
                var version = mesh.instanceMatrix.version + mesh.geometry.attributes.aFade.version + (mesh.instanceColor ? mesh.instanceColor.version : 0);
                if (version !== pool.version || mesh.count !== pool.count) {
                    pool.version = version; this.copy(mesh, pool);
                }
            }
        }
        /** A place for a mesh, or null when there is no room: then it is drawn the ordinary way. */
        place(mesh) {
            var room = mesh.instanceMatrix.count, at = this.slots.take(room), number = this.numbers.take(1);
            if (at < 0 || number < 0) {
                if (at >= 0) {
                    this.slots.give(at, room);
                }
                if (number >= 0) {
                    this.numbers.give(number, 1);
                }
                var before = this.meshes.size;
                this.meshes.forEach((other) => {
                    if (!other.visible) {
                        this.release(other);
                    }
                });
                if (this.meshes.size < before) {
                    return this.place(mesh);
                }
                this.leave(mesh); this.refused.add(mesh);
                return null;
            }
            this.own(at, room, number);
            if (!mesh.geometry.boundingSphere) {
                mesh.geometry.computeBoundingSphere();
            }
            mesh.geometry.setIndirect(this.calls, number * 2 * RECORD * 4);
            /* Means nothing here, but tells Three.js that the place has changed. */
            mesh.geometry.drawRange.count = 1e9 + at;
            if (!this.heard.has(mesh)) {
                this.heard.add(mesh);
                mesh.addEventListener("dispose", this.release.bind(this, mesh));
            }
            this.meshes.add(mesh);
            return { at: at, room: room, number: number, version: -1, count: 0 };
        }
        own(at, room, number) {
            this.owner.array.fill(number, at, at + room);
            this.owner.addUpdateRange(at, room); this.owner.needsUpdate = true;
        }
        leave(mesh) {
            mesh.geometry.setIndirect(null);
            mesh.geometry.drawRange.count = Infinity;
        }
        release(mesh) {
            var pool = mesh.userData.pool;
            if (!pool) {
                return;
            }
            mesh.userData.pool = undefined;
            this.meshes.delete(mesh);
            this.own(pool.at, pool.room, FREE);
            this.slots.give(pool.at, pool.room); this.numbers.give(pool.number, 1);
        }
        copy(mesh, pool) {
            var m = mesh.instanceMatrix.array, c = mesh.instanceColor && mesh.instanceColor.array, f = mesh.geometry.attributes.aFade.array, to = this.data.array;
            pool.count = mesh.count;
            for (var i = 0; i < mesh.count; i++) {
                var a = i * 16, b = (pool.at + i) * 16;
                for (var row = 0; row < 3; row++) {
                    for (var k = 0; k < 4; k++) {
                        to[b + row * 4 + k] = m[a + k * 4 + row];
                    }
                }
                to[b + 12] = c ? c[i * 3] : 1; to[b + 13] = c ? c[i * 3 + 1] : 1; to[b + 14] = c ? c[i * 3 + 2] : 1; to[b + 15] = f[i];
            }
            if (mesh.count) {
                this.data.addUpdateRange(pool.at * 16, mesh.count * 16); this.data.needsUpdate = true;
            }
            var record = pool.number * 2 * RECORD, calls = this.calls.array;
            calls[record] = calls[record + RECORD] = mesh.geometry.index.count;
            calls[record + 1 + RECORD] = mesh.count;
            this.calls.needsUpdate = true;
        }
        /** Lets the card choose for this camera. */
        before(camera) {
            var draws = this.draws.array, self = this;
            this.now.view.copy(camera.matrixWorldInverse); this.now.projection.copy(camera.projectionMatrix);
            this.eye.setFromMatrixPosition(camera.matrixWorld);
            this.movedNode.value = this.eye.distanceTo(this.was.eye);
            /* After a jump the last picture says nothing. */
            this.knownNode.value = this.known.value && this.movedNode.value < 4 ? 1 : 0;
            this.meshes.forEach(function (mesh) {
                var pool = mesh.userData.pool, ball = mesh.geometry.boundingSphere, at = pool.number * 12, reach = reachOf(mesh.material.userData.lod);
                draws[at] = ball.center.x; draws[at + 1] = ball.center.y; draws[at + 2] = ball.center.z; draws[at + 3] = ball.radius;
                draws[at + 4] = pool.at; draws[at + 5] = pool.count; draws[at + 6] = mesh.visible ? 1 : 0;
                draws[at + 8] = reach[0]; draws[at + 9] = reach[1]; draws[at + 10] = self.on ? 0 : 1;
                draws[at + 11] = mesh.material.userData.lod ? mesh.material.userData.lod.wide : 0;
            });
            if (!this.slots.end) {
                return;
            }
            this.draws.clearUpdateRanges(); this.draws.addUpdateRange(0, this.numbers.end * 12); this.draws.needsUpdate = true;
            this.empty.count = this.numbers.end; this.sift.count = this.slots.end;
            this.renderer.compute([this.empty, this.sift]);
        }
        /** Keeps the depth of the finished picture. draw(material, target): a full-screen pass. */
        after(_camera, depth, draw) {
            var from = depth;
            if (!from || !this.on) {
                this.known.value = 0; return;
            }
            this.passes.forEach((pass, i) => {
                pass.uniforms.tFrom.value = from; draw(pass, this.coarse[i]); from = this.coarse[i].texture;
            });
            this.was.view.copy(this.now.view); this.was.projection.copy(this.now.projection); this.was.eye.copy(this.eye);
            this.known.value = 1;
        }
        /** For the plate of perf-meter.js. */
        get room() {
            var used = 0, without = 0;
            this.meshes.forEach(function (mesh) {
                used += mesh.userData.pool.room;
            });
            this.refused.forEach((mesh) => {
                if (mesh.parent) {
                    without++;
                } else {
                    this.refused.delete(mesh);
                }
            });
            return { used: used, of: SLOTS, without: without };
        }
        /** For measuring: triangles of trees after the test of whole blocks (view-culling.js), and those really drawn. */
        async count() {
            var THREE = this.THREE, view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(this.now.projection, this.now.view), THREE.WebGPUCoordinateSystem);
            var calls = new Uint32Array(await this.renderer.getArrayBufferAsync(this.calls)), all = 0, drawn = 0;
            this.meshes.forEach(function (mesh) {
                if (!mesh.visible || !view.intersectsObject(mesh)) {
                    return;
                }
                var at = mesh.userData.pool.number * 2 * RECORD;
                all += calls[at] / 3 * calls[at + RECORD + 1]; drawn += calls[at] / 3 * calls[at + 1];
            });
            return { all: all, drawn: drawn };
        }
    }
    /** Between two calls a geometry is drawn whole, for the shadow map. */
    WebGpuCulling.whole = function (geometry, on) {
        if (geometry.indirect) {
            geometry.indirectOffset += (on ? 1 : -1) * RECORD * 4;
        }
    };
    WebGpuCulling.current = null;
    WebGpuCulling.Stretches = Stretches;
    WebGpuCulling.reachOf = reachOf;
    InselAdventure.WebGpuCulling = WebGpuCulling;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = WebGpuCulling;
    }
})(typeof window !== "undefined" ? window : globalThis);
