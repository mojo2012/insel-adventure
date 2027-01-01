"use strict";
/* The tools and what they can do: no other file asks for their names. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
["core"].forEach((name) => require("../assets/js/" + name + ".js"));
const { Tool, Tools, ToolAbilities: A, Catalogs } = /** @type {any} */ (globalThis).InselAdventure;
const js = path.join(__dirname, "../assets/js");
/** Who has these tools, and which is in the hand. @param {string} equipped @param {...string} owned */
const owner = (equipped, ...owned) => ({ tools: Object.assign({ equipped }, ...owned.map((id) => ({ [id]: true }))) });

test("the belt has the order of the page, one class for each tool", () => {
    assert.deepEqual(Catalogs.toolOrder, ["axe", "shovel", "hammer", "rod", "knife", "saw", "bow", "spear", "sickle", "trowel", "machete", "bandsaw", "hoe", "scythe", "net", "pickaxe"]);
    assert.deepEqual(fs.readdirSync(path.join(js, "tools")).map((/** @type {string} */ file) => file.slice(0, -3)).sort(), [...Catalogs.toolOrder].sort());
    const html = fs.readFileSync(path.join(js, "../../index.html"), "utf8");
    assert.deepEqual([...html.matchAll(/assets\/js\/tools\/(\w+)\.js/g)].map((m) => m[1]), Catalogs.toolOrder);
});

test("the hand decides, else what is on the belt; one can ask for what is missing", () => {
    const all = owner("machete", ...Catalogs.toolOrder);
    assert.equal(Tools.held(all, A.Prunes).tool, "machete");
    assert.equal(Tools.held(all, A.CutsLogs), null);
    assert.equal(Tools.held(owner("axe"), A.Fells), null, "not owned: not in the hand");
    assert.equal(Tools.choose(all, A.CutsLogs).tool, "saw", "the one that says so");
    assert.equal(Tools.choose(all, A.Reaps).tool, "scythe");
    assert.equal(Tools.choose(all, A.Breaks).tool, "hammer", "the first on the belt");
    assert.equal(Tools.choose(owner("sickle", "sickle", "scythe"), A.Reaps).tool, "sickle", "what is in the hand goes first");
    assert.equal(Tools.choose(owner("hand", "axe"), A.CutsLogs).tool, "axe");
    assert.equal(Tools.choose(owner("hand"), A.CutsLogs), null);
    assert.equal(Tools.needed(owner("hand"), A.CutsLogs).tool, "saw");
    assert.deepEqual(Tools.owned(all, A.CutsGrass, (/** @type {any} */ cuts) => cuts.settings.paths).map((/** @type {any} */ cuts) => cuts.tool), ["sickle", "machete"]);
});

test("what one thing needs, some tool can do", () => {
    const oak = { height: 12, hp: 7 }, giant = { giant: true, hp: 20 };
    const fits = (/** @type {any} */ tree) => Tools.able(A.Fells).filter((/** @type {any} */ fells) => fells.can(tree)).map((/** @type {any} */ fells) => [fells.tool, fells.left(tree)]);
    assert.deepEqual(fits(oak), [["axe", 7]]);
    assert.deepEqual(fits(giant), [["bandsaw", 7]]);
    assert.deepEqual(Tools.skill("knife", A.CutsReed).yields(2), { much: 2, grassTuft: 0 });
    assert.deepEqual(Tools.skill("sickle", A.CutsReed).yields(2), { much: 3, grassTuft: 1 });
    for (const Skill of [A.Builds, A.Digs, A.DigsLittle, A.Tills, A.Nets, A.CastsLine, A.Butchers, A.TakesBark, A.Mines]) {
        assert.ok(Tools.able(Skill).length > 0, Skill.name);
    }
});

test("a tool with a mistake is refused, with a word on what is wrong", () => {
    class Spoon extends Tool {}
    const about = { id: "spoon", model: "tools/spoon", reach: 2, grip: [0, 1], abilities: [] };
    Object.assign(Spoon, about, { reach: "far" });
    assert.throws(() => Tools.add(Spoon), /reach/);
    Object.assign(Spoon, about, { reach: 2, grip: [0] });
    assert.throws(() => Tools.add(Spoon), /grip/);
    Object.assign(Spoon, about, { abilities: [new A.Fells({ trees: "bushes", needs: 4, stamina: 2, blows: 1, move: "chop" })] });
    assert.throws(() => Tools.add(Spoon), /trees/);
    Object.assign(Spoon, about, { abilities: [new A.Breaks({ blows: 1, extra: 0, power: 3 })] });
    assert.throws(() => Tools.add(Spoon), /power/);
    assert.equal(Tools.get("spoon"), null);
});

test("no other file asks for a tool by its name", () => {
    const names = Catalogs.toolOrder.join("|"), asks = new RegExp(`(?:equipped|type|kind|tool) [!=]== "(?:${names})"|\\bS\\.tools\\.(?:${names})\\b|equipTool\\("(?!hand)`);
    for (const file of fs.readdirSync(js).filter((/** @type {string} */ name) => name.endsWith(".js"))) {
        const at = fs.readFileSync(path.join(js, file), "utf8").split("\n").findIndex((/** @type {string} */ line) => asks.test(line));
        /* The names of movements in player-animation.js are the same words. */
        if (file !== "player-animation.js") {
            assert.equal(at, -1, `${file}:${at + 1}`);
        }
    }
});
