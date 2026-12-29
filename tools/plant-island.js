"use strict";
/*
 * Plants the island anew by the rules of assets/js/data/planting.js and writes everything that stands and
 * lies there as a list, one line each, into assets/islands/home/planting.js. The game reads the list, so
 * this is only needed after the rules changed. Whatever was edited in the list by hand is lost, and so is
 * what older saves know about single trees that now stand elsewhere: raise SAME_WORLD in
 * assets/js/save-repository.js if many of them moved.
 *
 *   node tools/plant-island.js            writes the list
 *   node tools/plant-island.js --count    only says how much of what there would be
 *
 * Needs: npm install --no-save playwright
 */
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, ".."), LIST = path.join(ROOT, "assets/islands/home/planting.js");
const HEAD = `/**
 * Insel Adventure - the island: every tree, stone and pile on it.
 *
 * One line is one thing. x and z are metres from the middle of the island (x east, z south); size is a factor or,
 * for stones and shrubs, metres; turn is in radians; look chooses one of several shapes or colours. From the
 * last number, the seed, comes all that is random about it: age, turn, limbs, colours. Any whole number will do,
 * another one makes another tree of the same kind.
 *
 * Lines may be changed, added and taken away by hand. way: how it is planted (assets/js/planter.js);
 * kind: the id of its class in assets/js/wilds/; form: which of its forms, if it has several. Saved games know a tree by
 * its place: one that was moved stands there again unfelled. The dense forest between these trees is not in here, it
 * grows by itself where there is room. tools/plant-island.js writes this file anew and forgets what was changed by hand.
 */
`;

/** @param {{ way: string, kind?: string, form?: number, columns: string[], at: number[] }[]} groups */
function written(groups) {
    const text = groups.map(({ way, kind, form, columns, at }) => {
        const lines = [];
        for (let i = 0; i < at.length; i += columns.length) {
            lines.push(at.slice(i, i + columns.length).join(","));
        }
        const about = [`way: "${way}"`, kind && `kind: "${kind}"`, form && `form: ${form}`].filter(Boolean).join(", ");
        return `/* ${columns.join(", ")} */\n{ ${about}, at: [\n${lines.join(",\n")}\n] }`;
    });
    return `${HEAD}(function (global) {
"use strict";
const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
const data = InselAdventure.GameData || (InselAdventure.GameData = {});
data.planted = [
${text.join(",\n")}
];
})(typeof window !== "undefined" ? window : globalThis);
`;
}

(async function plantIsland() {
    const browser = await chromium.launch({
        channel: process.env.SMOKE_CHANNEL || undefined, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
    });
    try {
        const page = await browser.newPage({ viewport: { width: 200, height: 120 } });
        page.on("pageerror", (/** @type {Error} */ error) => console.error(error.message));
        /* Without a list the game plants by the rules. */
        await page.route("**/islands/home/planting.js", (/** @type {any} */ route) => route.fulfill({ contentType: "text/javascript", body: "" }));
        await page.goto(pathToFileURL(path.join(ROOT, "index.html")).href + "?graphics=low");
        await page.waitForFunction(() => /** @type {any} */ (window).InselAdventureGame, null, { timeout: 240000 });
        const groups = JSON.parse(await page.evaluate(() => {
            const { planter } = /** @type {any} */ (window).InselAdventureGame;
            return JSON.stringify(planter.written().map((/** @type {any} */ group) => ({ ...group, columns: planter.way(group.way).columns })));
        }));
        let all = 0;
        for (const { way, kind = "", form = "", columns, at } of groups) {
            all += at.length / columns.length;
            console.log(String(at.length / columns.length).padStart(6), way, kind, form);
        }
        console.log(String(all).padStart(6), "together");
        if (!process.argv.includes("--count")) {
            fs.mkdirSync(path.dirname(LIST), { recursive: true });
            fs.writeFileSync(LIST, written(groups));
            console.log("written:", path.relative(ROOT, LIST), Math.round(fs.statSync(LIST).size / 1024), "kB");
        }
    } finally {
        await browser.close();
    }
})();
