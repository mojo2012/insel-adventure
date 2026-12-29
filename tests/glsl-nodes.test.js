"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { preprocess, parse } = require("../assets/js/glsl-nodes.js");
require("../assets/js/upscale.js");

const lines = (text) => text.split("\n").map((l) => l.trim()).filter(Boolean);

test("the preprocessor keeps what the defines ask for", () => {
    const source = "#ifdef RIVER\na;\n#elif defined(DITCH) && !defined(LAKE)\nb; // rest\n#else\nc;\n#endif\n#if LIGHTS > 0\n/* two\nlines */ d;\n#endif";
    assert.deepEqual(lines(preprocess(source, { RIVER: "" })), ["a;"]);
    assert.deepEqual(lines(preprocess(source, { DITCH: "", LIGHTS: "1" })), ["b;", "d;"]);
    assert.deepEqual(lines(preprocess(source, { DITCH: "", LAKE: "" })), ["c;"]);
});
test("macros are written out, also those of the text itself, and fields keep their names", () => {
    assert.deepEqual(lines(preprocess("#define SHOWN (bare < 0.99)\n#ifndef SHOWN\n#define SHOWN true\n#endif\nif (SHOWN) x = v.SHOWN;", {})), ["if ((bare < 0.99)) x = v.SHOWN;"]);
});
test("an inner #if inside a part that is left out stays out", () => {
    assert.deepEqual(lines(preprocess("#ifdef A\n#ifdef B\nx;\n#else\ny;\n#endif\n#endif\nz;", { B: "1" })), ["z;"]);
});
test("operators bind as in GLSL", () => {
    const value = parse("void main() { a = b + c * -d.x < 1.0 && e ? 1.0 : 2.0; }", {}).functions.main[0].body.list[0].e.value;
    assert.equal(value.k, "choice");
    assert.equal(value.test.op, "&&");
    assert.equal(value.test.a.op, "<");
    assert.equal(value.test.a.a.op, "+");
    assert.equal(value.test.a.a.b.op, "*");
});
test("whole numbers and decimals are told apart", () => {
    const list = parse("void main() { f(1, 1.0, .5, 1e6); }", {}).functions.main[0].body.list[0].e.args;
    assert.deepEqual(list.map((n) => [n.value, n.int]), [[1, true], [1, false], [0.5, false], [1e6, false]]);
});
test("a whole shader of the game is understood", () => {
    const tree = parse(globalThis.InselAdventure.Upscale.FRAGMENT, {});
    assert.deepEqual(Object.keys(tree.functions).sort(), ["add", "at", "light", "look", "main"]);
    assert.ok(tree.functions.look[0].params[0].q.inout);
});
test("what it does not know is an error, not a wrong picture", () => {
    assert.throws(() => parse("void main() { a = b $ c; }", {}), /not understood/);
    assert.throws(() => parse("#include <nothing>", {}), /unknown/);
    assert.throws(() => parse("struct A { float b; };", {}), /no type/);
});
test("a drawn texture is followed even when Three.js resets the node while building", () => {
    const { Program } = require("../assets/js/glsl-nodes.js"), holder = { value: "old" }, node = { value: "old", updateType: "none", update() {} };
    Program.prototype.follow(node, { holder });
    node.updateType = "none";
    assert.equal(node.updateType, "object");
    holder.value = "new"; node.update();
    assert.equal(node.value, "new");
});
test("a list of uniforms can be read with the counter of a loop", () => {
    const { pick } = require("../assets/js/glsl-nodes.js"), T = { int: (n) => n, select: (test, yes, no) => (test ? yes : no) };
    assert.deepEqual([0, 1, 2].map((n) => pick(T, ["a", "b", "c"], { equal: (i) => i === n })), ["a", "b", "c"]);
});
test("lists of values are shared like single ones, so that they reach things that never change", () => {
    const { link } = require("../assets/js/glsl-nodes.js"), renderGroup = { shared: true };
    const node = (value) => ({ value, setGroup(group) {
        this.group = group; return this;
    }, onRenderUpdate() {
        return this;
    } });
    const THREE = { Vector4: class {}, TSL: { renderGroup, uniform: node, uniformArray: node } };
    assert.equal(link(THREE, { value: [{}, {}] }, "vec4", 2).group, renderGroup);
    assert.equal(link(THREE, { value: 1 }, "float").group, renderGroup);
    for (const part of link(THREE, { value: new Float32Array(8) }, "vec4", 2)) {
        assert.equal(part.group, renderGroup);
    }
});
test("two programs in one shader never share a name", () => {
    const { Program } = require("../assets/js/glsl-nodes.js"), tree = parse("void main() {}", {});
    const own = new Program({}, tree, {}), haze = new Program({}, tree, { tag: "h" });
    assert.notEqual(own.unique("a"), haze.unique("a"));
});
test("the stages, the haze and the shadow have names of their own", () => {
    const source = ["webgpu-materials.js", "webgpu-shadow.js"].map((file) => require("node:fs").readFileSync(require("node:path").join(__dirname, "../assets/js", file), "utf8")).join("\n");
    const tags = [...source.matchAll(/new (?:InselAdventure\.GlslNodes|G)\.Program\(.*$/gm)].map((m) => (/tag: "(\w)"/.exec(m[0]) || [])[1]);
    assert.equal(new Set(tags).size, tags.length);
});
