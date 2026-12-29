"use strict";
/**
 * Bare numbers in the code: 0.34 in the middle of a formula says neither what it is nor where else
 * it counts. A number has to have a name (a constant, an entry of a table, a default) or, better, stand
 * in assets/js/data/. tools/numbers.json holds how many bare ones every file still has. None may
 * get more, and a new file starts with none.
 *
 *   npx -p eslint@9.39.5 node tools/numbers.js            compares
 *   npx -p eslint@9.39.5 node tools/numbers.js --save     writes down that there are fewer now
 *   npx -p eslint@9.39.5 node tools/numbers.js <file>     lists the places of one file
 *
 * Not counted: 0, 1, 2 and a half, the tables in data/ and lang/, and what stands inside texts, such as shaders.
 * For ESLint this file is the configuration, too.
 */
const fs = require("node:fs"), path = require("node:path"), { spawnSync } = require("node:child_process");
const ROOT = path.join(__dirname, ".."), LIST = path.join(__dirname, "numbers.json"), PLAIN = [0, 0.5, 1, 2];

/** Whether something gives the number a name. @param {any} node @returns {boolean} */
function named(node) {
    let at = node, up = node.parent;
    /* -5, [5, 16] and { cast: [5, 16] } are named by what holds them. */
    while (up && (up.type === "UnaryExpression" || up.type === "ArrayExpression")) {
        at = up; up = up.parent;
    }
    return !!up && (up.type === "VariableDeclarator" && up.parent.kind === "const" || up.type === "Property" && up.value === at || up.type === "PropertyDefinition" ||
        (up.type === "AssignmentExpression" && up.operator === "=" || up.type === "AssignmentPattern") && up.right === at);
}

const bare = {
    meta: { type: "suggestion", schema: [], messages: { bare: "{{ number }} has no name" } },
    /** @param {any} context */
    create(context) {
        return {
            /** @param {any} node */
            Literal(node) {
                if (typeof node.value === "number" && !PLAIN.includes(node.value) && !named(node)) {
                    context.report({ node, messageId: "bare", data: { number: node.raw } });
                }
            }
        };
    }
};

module.exports = [
    { ignores: ["**/*.min.js", "assets/js/data/**", "assets/js/lang/**", "assets/js/build-info.js"] },
    { files: ["assets/js/**/*.js"], linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: "off" },
        languageOptions: { ecmaVersion: 2022, sourceType: "script" }, plugins: { numbers: { rules: { bare } } }, rules: { "numbers/bare": "error" } }
];

/** @param {string} what @returns {{ file: string, places: any[] }[]} */
function check(what) {
    const run = spawnSync("eslint", ["--no-config-lookup", "--config", __filename, "--format", "json", what],
        { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28, shell: process.platform === "win32" });
    if (run.error) {
        throw run.error;
    }
    if (!run.stdout) {
        throw new Error(run.stderr);
    }
    return JSON.parse(run.stdout).map((/** @type {any} */ one) => {
        const broken = one.messages.find((/** @type {any} */ message) => message.fatal);
        if (broken) {
            throw new Error(one.filePath + ": " + broken.message);
        }
        return { file: path.relative(ROOT, one.filePath).replace(/\\/g, "/"), places: one.messages };
    });
}

/** @param {string | undefined} asked */
function main(asked) {
    if (asked && asked !== "--save") {
        const lines = check(asked).flatMap(({ file, places }) => places.map(({ line, column, message }) => `${file}(${line},${column}): ${message}`));
        console.log(lines.join("\n") || "Nothing left in " + asked);
        return;
    }
    const found = check("assets/js").filter(({ places }) => places.length).sort((a, b) => a.file < b.file ? -1 : 1);
    /** @type {Record<string, number>} */
    const now = Object.fromEntries(found.map(({ file, places }) => [file, places.length]));
    /** @type {Record<string, number>} */
    const before = fs.existsSync(LIST) ? JSON.parse(fs.readFileSync(LIST, "utf8")) : now;
    const more = Object.keys(now).filter((file) => (now[file] || 0) > (before[file] || 0));
    const fewer = Object.keys(before).filter((file) => (now[file] || 0) < (before[file] || 0));
    for (const file of more) {
        console.error(`${file}: ${now[file]} bare numbers, ${before[file] || 0} are allowed. See: node tools/numbers.js ${file}`);
    }
    if (more.length) {
        process.exitCode = 1;
        return;
    }
    if (asked === "--save") {
        fs.writeFileSync(LIST, JSON.stringify(now, null, 1) + "\n");
    }
    console.log(`${found.reduce((sum, { places }) => sum + places.length, 0)} bare numbers left in ${found.length} files.` +
        (fewer.length && asked !== "--save" ? ` ${fewer.length} files got better: run it with --save.` : ""));
}

if (require.main === module) {
    main(process.argv[2]);
}
