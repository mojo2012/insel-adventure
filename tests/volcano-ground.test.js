const test = require("node:test"), assert = require("node:assert/strict"), path = require("node:path");
/** @type {any} */ (globalThis).window = globalThis;
/** @param {string} file */
const asset = (file) => require(path.join(__dirname, "../assets", file));
const loaded = asset("three.min.js"), THREE = loaded.Color ? loaded : /** @type {any} */ (globalThis).THREE;
const rule = asset("js/data/volcano-ground.js"), ground = asset("js/volcano-ground.js");

/** A material whose shader has the marks and the pieces that come before. */
function dressed() {
    /** @type {any} */
    const material = { onBeforeCompile() {
        this.before = true;
    }, customProgramCacheKey: () => "ground" };
    ground.dress(THREE, material, { x: 10, z: -20, r: 500 });
    const shader = { uniforms: { uSand: { value: 1 } }, fragmentShader: "varying vec3 a;\nvoid main() {\nrock();\n#include <roughnessmap_fragment>\nlight();\n}" };
    material.onBeforeCompile(shader, null);
    return { material, shader };
}

test("the volcanic ground comes after the rock and before the light, and keeps what was there", () => {
    const { material, shader } = dressed(), text = shader.fragmentShader;
    assert.ok(material.before && shader.uniforms.uSand.value === 1);
    assert.notEqual(material.customProgramCacheKey(), "ground");
    const at = ["cinderAt(vec2 at", "void main() {", "rock();", "float volcanic", "#include <roughnessmap_fragment>", "light();"].map((part) => text.indexOf(part));
    assert.ok(at.every((place, i) => place >= 0 && (!i || place > (at[i - 1] ?? 0))), at.join());
});

test("every number of the volcanic ground reaches the shader", () => {
    const { shader } = dressed(), uniforms = /** @type {Record<string, any>} */ (shader.uniforms);
    for (const name of Object.keys(uniforms).filter((n) => n !== "uSand")) {
        assert.match(shader.fragmentShader, new RegExp("uniform vec[34][^;]*\\b" + name + "\\b"));
    }
    assert.deepEqual(uniforms.uVolcano.value.toArray(), [10, -20, 500, rule.relief]);
    assert.ok(rule.reach[0] < rule.reach[1] && rule.sulfur[0] < rule.sulfur[1] && Number.isInteger(rule.rills.count), "whole rills, else there is a seam");
});
