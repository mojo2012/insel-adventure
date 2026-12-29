"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const TreeGhosts = require("../assets/js/tree-ghosts.js");

class Attribute {
    constructor(array) {
        this.array = array;
    } setUsage() {} clearUpdateRanges() {} addUpdateRange(_from, count) {
        this.sent = count;
    }
}
class Mesh {
    constructor(geometry, material, count) {
        Object.assign(this, { geometry, material, count, userData: {} });
    } dispose() {}
}
const THREE = { InstancedBufferAttribute: Attribute, InstancedMesh: Mesh };
/* Like the game's own: disposing lets go of the borrowed attributes. */
const share = base => ({ attributes: { ...base.attributes }, setAttribute(name, a) {
    this.attributes[name] = a;
}, dispose() {
    this.attributes = {};
} });
const material = () => ({ clone() {
    return material();
}, customProgramCacheKey: () => "leaf", onBeforeCompile() {} });
const create = () => {
    const scene = { list: new Set(), add(m) {
        this.list.add(m);
    }, remove(m) {
        this.list.delete(m);
    } };
    const ghosts = new TreeGhosts(THREE, scene, share);
    ghosts.warm = 0;
    return { ghosts, scene };
};
const matrix = n => new Float32Array(16).fill(n);

test("what fades is drawn twice: depth first, then colour", () => {
    const { ghosts, scene } = create(), leaf = material(), shape = { attributes: { position: {}, normal: {} } };
    ghosts.begin(); ghosts.put(leaf, shape, matrix(3), 0, null, 0, 0.3); ghosts.end();
    const [depth, colour] = [...scene.list];
    assert.ok(depth.visible && colour.visible && depth.renderOrder < colour.renderOrder);
    assert.deepEqual([depth.material.colorWrite, depth.material.depthWrite, colour.material.colorWrite, colour.material.depthWrite], [false, true, true, false]);
    ghosts.begin(); ghosts.end();
    assert.ok(!depth.visible && !colour.visible);
});

test("grows past its room and keeps what was put in", () => {
    const { ghosts, scene } = create(), leaf = material(), shape = { attributes: { position: {}, normal: {} } };
    ghosts.begin();
    for (let i = 0; i < 40; i++) {
        ghosts.put(leaf, shape, matrix(i), 0, null, 0, 0.5);
    }
    ghosts.end();
    assert.equal(scene.list.size, 2);
    const [mesh] = scene.list;
    assert.equal(mesh.count, 40);
    assert.equal(mesh.instanceMatrix.array[0], 0);
    assert.equal(mesh.instanceMatrix.array[39 * 16], 39);
    assert.ok(mesh.geometry.attributes.normal);
});

test("a tree whose part of the forest was taken away is left out", () => {
    const { ghosts, scene } = create(), leaf = material(), shape = share({ attributes: { position: {}, normal: {} } });
    ghosts.begin(); ghosts.put(leaf, shape, matrix(1), 0, null, 0, 0.5); ghosts.end();
    shape.dispose();
    ghosts.begin(); ghosts.put(leaf, shape, matrix(1), 0, null, 0, 0.5); ghosts.end();
    assert.equal(scene.list.size, 2);
    assert.equal([...scene.list][0].visible, false);
    assert.ok([...scene.list][0].geometry.attributes.normal);
});

test("on WebGPU both drawings put every corner in the very same place", () => {
    ["webgpu-materials.js"].forEach((file) => require("../assets/js/" + file));
    const { samePlaceEveryTime } = /** @type {any} */ (globalThis).InselAdventure.WebGpuMaterials;
    const line = "\t@builtin( position ) builtinClipSpace : vec4<f32>", builder = { getVaryings: (/** @type {string} */ _stage) => line };
    samePlaceEveryTime(builder);
    assert.equal(builder.getVaryings("vertex"), "\t@invariant @builtin( position ) builtinClipSpace : vec4<f32>");
    assert.equal(builder.getVaryings("fragment"), line);
    /* A new version of Three.js must still write it that way. */
    const three = require("node:fs").readFileSync(__dirname + "/../assets/three.webgpu.min.js", "utf8");
    assert.match(three, /getVaryings\(\w+\)\{[^}]{0,80}"vertex"&&this\.getBuiltin\("position","builtinClipSpace"/);
    assert.match(three, /@builtin\( \$\{\w+\} \)/);
});
