"use strict";
/**
 * The two strictest rules of the type check are not reached everywhere yet: every
 * parameter has a type (noImplicitAny), and what a list or table gives may be missing
 * (noUncheckedIndexedAccess). tools/types.json holds how many places every file
 * still has. None may get more, and a new file starts with none.
 *
 *   npx -p typescript@6.0.3 node tools/types.js            compares
 *   npx -p typescript@6.0.3 node tools/types.js --save     writes down that there are fewer now
 *   npx -p typescript@6.0.3 node tools/types.js <file>     lists the places of one file
 */
const fs = require("node:fs"), path = require("node:path"), { spawnSync } = require("node:child_process");
const ROOT = path.join(__dirname, ".."), LIST = path.join(__dirname, "types.json"), asked = process.argv[2];

/** @param {string} project */
function check(project) {
    const run = spawnSync("tsc", ["-p", project, "--pretty", "false", "--noImplicitAny", "true", "--noUncheckedIndexedAccess", "true"],
        { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28, shell: process.platform === "win32" });
    if (run.error) {
        throw run.error;
    }
    /** @type {string[]} */
    const lines = run.stdout.split("\n").filter((/** @type {string} */ line) => /\): error TS/.test(line));
    if (run.status && !lines.length) {
        throw new Error(run.stdout + run.stderr);
    }
    return lines;
}

const places = [".", "tests"].flatMap(check).map((line) => line.replace(/\\/g, "/"));
/** @type {Record<string, number>} */
const now = {};
for (const line of places) {
    const file = line.slice(0, line.indexOf("(")); now[file] = (now[file] || 0) + 1;
}

if (asked && asked !== "--save") {
    const file = asked.replace(/\\/g, "/").replace(/^\.\//, "");
    console.log(places.filter((line) => line.startsWith(file + "(")).join("\n") || "Nothing left in " + file);
} else {
    /** @type {Record<string, number>} */
    const before = JSON.parse(fs.readFileSync(LIST, "utf8"));
    const more = Object.keys(now).filter((file) => (now[file] || 0) > (before[file] || 0));
    const fewer = Object.keys(before).filter((file) => (now[file] || 0) < (before[file] || 0));
    if (asked === "--save" && !more.length) {
        fs.writeFileSync(LIST, JSON.stringify(Object.fromEntries(Object.entries(now).sort(([a], [b]) => a < b ? -1 : 1)), null, 1) + "\n");
    }
    for (const file of more) {
        console.error(`${file}: ${now[file]} places without a type, ${before[file] || 0} are allowed. See: node tools/types.js ${file}`);
    }
    if (more.length) {
        process.exitCode = 1;
    } else {
        console.log(`${places.length} places left in ${Object.keys(now).length} files.` + (fewer.length && asked !== "--save" ? ` ${fewer.length} files got better: run it with --save.` : ""));
    }
}
