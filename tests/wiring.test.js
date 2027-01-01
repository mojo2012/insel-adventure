"use strict";
/* The parts split off from game-app.js get what they need from it by name:
   const saving = IA.SaveGame.create({ S, toast, get climb() {...} }). A wrong name
   would only show in the middle of a game, so every one is checked here. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const code = (source) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/"(?:[^"\\\n]|\\.)*"/g, '""');

/** Names of an object literal: { read: Set, write: Set }. */
function names(literal) {
    const write = new Set([...literal.matchAll(/\bset (\w+)\(/g)].map((m) => m[1]));
    const flat = literal.replace(/\{[^{}]*\}/g, "").replace(/\((?:[^()]|\([^()]*\))*\)/g, "");
    const list = flat.split(",").map((part) => (part.match(/^\s*(?:[gs]et )?(\w+)/) || [])[1]).filter(Boolean);
    return { read: new Set(list), write };
}

const app = code(read("assets/js/game-app.js"));
const made = [...app.matchAll(/^ {8}(?:const |let )?(\w+) = IA\.(\w+)\.create\((?:THREE, )?\{\n([\s\S]*?)\n {8}\}\);/gm)];
const modules = {};
for (const file of require("./app-source.js").files) {
    const source = code(read(file)), name = (source.match(/InselAdventure\.(\w+) = \{[^{}]*\bcreate: create\b[^{}]*\}/) || [])[1];
    const wired = made.find((m) => m[2] === name);
    if (!wired || name === "Workshops") {
        continue;
    }
    modules[wired[1]] = { file, source, given: names(wired[3]), offers: names(source.slice(source.lastIndexOf("        return {\n") + 17, source.lastIndexOf("\n        };\n    }"))) };
}

test("the game is split into parts that know their needs", () => {
    assert.ok(Object.keys(modules).length >= 15, Object.keys(modules).join(", "));
});

for (const [variable, part] of Object.entries(modules)) {
    test(`${part.file} gets every name it uses`, () => {
        const taken = part.source.match(/ {8}const \{\n([\s\S]*?)\n {8}\} = game;/)[1].split(",").map((name) => name.trim());
        assert.deepEqual(taken.filter((name) => !part.given.read.has(name)), []);
        const used = [...part.source.matchAll(/(?<![\w$.])game\.(\w+)( = (?!=)| [-+*]= |\+\+|--)?/g)];
        assert.deepEqual(used.filter((m) => !part.given.read.has(m[1])).map((m) => m[1]), []);
        assert.deepEqual(used.filter((m) => m[2] && !part.given.write.has(m[1])).map((m) => m[1]), []);
    });
    /* What is made later is still undefined when the needs are taken apart. */
    test(`${part.file} asks for later parts only when it needs them`, () => {
        const taken = part.source.match(/ {8}const \{\n([\s\S]*?)\n {8}\} = game;/)[1].split(",").map((name) => name.trim());
        const at = made.find((m) => m[1] === variable), block = at[3];
        const late = taken.filter((name) => {
            const from = block.match(new RegExp(`\\bget ${name}\\(\\) \\{\\s*return (\\w+)`)), made = from && app.search(new RegExp(`^ {8}(?:let |const )?${from[1]}\\b = `, "m"));
            return from && made > at.index;
        });
        assert.deepEqual(late, []);
    });
    test(`${part.file} offers every name others use`, () => {
        for (const [where, source] of [["game-app.js", app], ...Object.values(modules).map((other) => [other.file, other.source])]) {
            const before = where === "game-app.js" ? "(?<![\\w$.])" : "(?<![\\w$.])game\\.";
            for (const [, name, write] of source.matchAll(new RegExp(`${before}${variable}\\.(\\w+)( = (?!=)| [-+*]= |\\+\\+|--)?`, "g"))) {
                assert.ok(part.offers.read.has(name), `${where}: ${variable}.${name}`);
                if (write) {
                    assert.ok(part.offers.write.has(name), `${where} changes ${variable}.${name}`);
                }
            }
        }
    });
}

/* The type check knows InselAdventure only as "anything", so names are checked here. */
test("every shared name is defined somewhere", () => {
    const dir = path.join(__dirname, "..", "assets/js"), made = new Set(["GLTFLoader"]), used = {};
    const files = fs.readdirSync(dir, { recursive: true }).filter((f) => /\.js$/.test(f) && !/min\.js$|(photo|lava)-textures/.test(f));
    for (const file of files) {
        for (const [, name, set] of code(read("assets/js/" + file)).matchAll(/\b(?:InselAdventure|IA)\.(\w+)( = (?!=))?/g)) {
            if (set) {
                made.add(name);
            } else {
                used[name] = file;
            }
        }
    }
    assert.deepEqual(Object.entries(used).filter(([name]) => !made.has(name)), []);
});

test("every script of the game is loaded by index.html", () => {
    const dir = path.join(__dirname, "..", "assets/js");
    /* Which photographs are loaded says the light edition. */
    const page = require("./page-source.js").html + fs.readFileSync(path.join(dir, "light-edition.js"), "utf8");
    const missing = fs.readdirSync(dir).filter((f) => f.endsWith(".js") && !page.includes("assets/js/" + f));
    assert.deepEqual(missing, []);
});
