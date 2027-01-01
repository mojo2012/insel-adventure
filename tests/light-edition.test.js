"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
/** @type {any} */ (globalThis).self = globalThis;
const asset = (/** @type {string} */ name) => require(path.join(__dirname, "..", "assets", name + ".js"));
asset("three.min"); asset("gltf-loader.min"); asset("js/data/memory");
const THREE = /** @type {any} */ (globalThis).THREE, LightEdition = asset("js/light-edition"), { load } = asset("js/model-store"), FarShapes = asset("js/far-shapes");
const { MODELS, SCENES, packed, forPhones } = require("../tools/models/pack.js");

const text = (/** @type {typeof MODELS} */ set, /** @type {string} */ name) => fs.readFileSync(path.join(set.dir, name), "utf8");

test("phones get the light edition unless the player wants better graphics there", () => {
    const now = { search: "", phone: true, ended: false, quality: "auto" };
    assert.equal(LightEdition.decide(now), true);
    assert.equal(LightEdition.decide({ ...now, quality: "high" }), false);
    assert.equal(LightEdition.decide({ ...now, quality: "high", ended: true }), true, "the phone could not take it");
    assert.equal(LightEdition.decide({ ...now, phone: false }), false);
    assert.equal(LightEdition.decide({ ...now, search: "?light=0" }), false);
    assert.equal(LightEdition.decide({ ...now, phone: false, search: "?graphics=low&light=1" }), true);
});

test("the light files are up to date (node tools/models/pack.js)", () => {
    for (const set of [MODELS, SCENES]) {
        assert.ok(text(set, set.light) === packed(set, forPhones), set.light);
    }
});

test("a file is read while it arrives, wherever it is cut, umlauts included", async () => {
    const bytes = new globalThis.TextEncoder().encode('/* head */\nwindow.X = {\n  "a/ä": {"sign":"Höhle"},\n  "b": "AAAA"\n};\n');
    const before = globalThis.fetch;
    for (const size of [1, 7, bytes.length]) {
        globalThis.fetch = /** @type {any} */ (async () => new globalThis.Response(new globalThis.ReadableStream({ start(/** @type {any} */ stream) {
            for (let i = 0; i < bytes.length; i += size) {
                stream.enqueue(bytes.slice(i, i + size));
            }
            stream.close();
        } })));
        const found = [];
        for await (const entry of LightEdition.entries("x")) {
            found.push(entry);
        }
        assert.deepEqual(found, [["a/ä", { sign: "Höhle" }], ["b", "AAAA"]]);
    }
    globalThis.fetch = /** @type {any} */ (async () => new globalThis.Response("", { status: 404 }));
    await assert.rejects(async () => {
        for await (const entry of LightEdition.entries("gone")) {
            assert.fail(String(entry));
        }
    }, /gone: 404/);
    globalThis.fetch = before;
});

test("a light model is the simpler shape of the whole one, and has the same parts", async () => {
    const entries = async (/** @type {string} */ file) => {
        const from = text(MODELS, file);
        globalThis.fetch = /** @type {any} */ (async () => new globalThis.Response(from));
        /** @type {Record<string, any>} */
        const found = {};
        for await (const [name, data] of LightEdition.entries(file)) {
            found[name] = data;
        }
        return found;
    };
    const before = globalThis.fetch, whole = await entries(MODELS.file), light = await entries(MODELS.light);
    globalThis.fetch = before;
    assert.deepEqual(Object.keys(light), Object.keys(whole));
    const count = (/** @type {any} */ root) => {
        let corners = 0;
        const /** @type {string[]} */ names = [];
        root.traverse((/** @type {any} */ o) => {
            names.push(o.name);
            if (o.isMesh) {
                const shape = FarShapes.of(THREE, o.geometry);
                corners += (shape.index || shape.attributes.position).count;
            }
        });
        return { corners, names };
    };
    const some = "animals/boar";
    const store = async (/** @type {any} */ data) => {
        /** @type {any} */ (globalThis).InselAdventure.ModelData = { [some]: data[some] };
        return count((await load(THREE)).files[some]);
    };
    assert.deepEqual(await store(light), await store(whole));
});
