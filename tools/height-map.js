"use strict";
/*
 * The ground of the island as a picture: assets/islands/home/ground.png, grey with 16 bit, 705 x 705 points,
 * north is up, one point every 6.68 m. A grey is a centimetre, black lies 100 m below the sea, the sea level is 10000.
 *
 *   node tools/height-map.js               packs the picture into ground.js, which the page loads;
 *                                          needed after every change, .githooks/pre-commit does it too
 *   node tools/height-map.js --calculate   draws the picture anew from the plan in assets/js/data/world.js.
 *                                          and spots.js, where its places stand. What was painted is lost
 *
 * Any program that keeps 16 bit can paint it (GIMP, Krita, Blender). With 8 bit the ground would have steps,
 * such a picture is refused.
 */
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

["core", "data/world", "height-map", "terrain-erosion", "terrain-places", "terrain-model"].forEach((name) => require("../assets/js/" + name + ".js"));
const { HeightMap, GameConfig, TerrainModel, GameData } = /** @type {any} */ (globalThis).InselAdventure;

const HOME = path.join(__dirname, "..", "assets", "islands", "home"), PICTURE = path.join(HOME, "ground.png"), PACKED = path.join(HOME, "ground.js"), SPOTS = path.join(HOME, "spots.js");
const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
/** Values of a point for each colour type of a PNG; the first is grey or red. @type {Record<number, number>} */
const VALUES = { 0: 1, 2: 3, 4: 2, 6: 4 };

/** @typedef {{ points: number, greys: Uint16Array }} Picture */

/** @param {string} type @param {Buffer} data */
function chunk(type, data) {
    const out = Buffer.alloc(data.length + 12);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, "latin1");
    data.copy(out, 8);
    out.writeUInt32BE(zlib.crc32(out.subarray(4, data.length + 8)), data.length + 8);
    return out;
}

/** The file of a picture. @param {Picture} picture */
function png({ points, greys }) {
    const wide = points * 2, head = Buffer.alloc(13), raw = Buffer.alloc(points * (wide + 1));
    head.writeUInt32BE(points, 0);
    head.writeUInt32BE(points, 4);
    head[8] = 16;
    /* Every row as the difference to the one above, that packs best. */
    for (let y = 0; y < points; y++) {
        const at = y * (wide + 1);
        raw[at] = 2;
        for (let x = 0; x < points; x++) {
            const grey = greys[y * points + x] || 0, above = y ? greys[(y - 1) * points + x] || 0 : 0;
            raw[at + 1 + x * 2] = (grey >> 8) - (above >> 8);
            raw[at + 2 + x * 2] = (grey & 255) - (above & 255);
        }
    }
    return Buffer.concat([SIGNATURE, chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

/** Paeth's guess of a byte, as PNG has it. @param {number} left @param {number} up @param {number} corner */
function paeth(left, up, corner) {
    const by = left + up - corner, a = Math.abs(by - left), b = Math.abs(by - up), c = Math.abs(by - corner);
    return a <= b && a <= c ? left : b <= c ? up : corner;
}

/** Reads the file of a picture; colours count by their red. @param {Buffer} file @returns {Picture} */
function read(file) {
    if (!file.subarray(0, 8).equals(SIGNATURE)) {
        throw new Error("ground.png is no PNG");
    }
    const /** @type {Buffer[]} */ parts = [];
    let head = Buffer.alloc(13);
    for (let at = 8; at < file.length;) {
        const long = file.readUInt32BE(at), type = file.toString("latin1", at + 4, at + 8), data = file.subarray(at + 8, at + 8 + long);
        if (type === "IHDR") {
            head = data;
        } else if (type === "IDAT") {
            parts.push(data);
        }
        at += long + 12;
    }
    const points = head.readUInt32BE(0), values = VALUES[head[9] || 0];
    if (points !== head.readUInt32BE(4) || head[8] !== 16 || !values || head[12]) {
        throw new Error("ground.png has to be square, with 16 bit for each colour and not interlaced");
    }
    const step = values * 2, wide = points * step, raw = zlib.inflateSync(Buffer.concat(parts)), greys = new Uint16Array(points * points);
    let above = Buffer.alloc(wide);
    for (let y = 0; y < points; y++) {
        const way = raw[y * (wide + 1)], row = raw.subarray(y * (wide + 1) + 1, (y + 1) * (wide + 1));
        for (let i = 0; i < wide; i++) {
            const left = i >= step ? row[i - step] || 0 : 0, up = above[i] || 0, corner = i >= step ? above[i - step] || 0 : 0;
            const guess = [0, left, up, left + up >> 1, paeth(left, up, corner)][way || 0] || 0;
            row[i] = (row[i] || 0) + guess;
        }
        for (let x = 0; x < points; x++) {
            greys[y * points + x] = row.readUInt16BE(x * step);
        }
        above = row;
    }
    return { points, greys };
}

/** The script the page loads. @param {Buffer} file */
function packed(file) {
    const picture = read(file), needed = new GameConfig(GameConfig.ISLAND).terrainSegments + 1;
    if (picture.points !== needed) {
        throw new Error("ground.png has " + picture.points + " points a side, it needs " + needed);
    }
    return `/* Written by tools/height-map.js from ground.png - do not edit. */
(function (global) {
"use strict";
const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
const data = InselAdventure.GameData || (InselAdventure.GameData = {});
data.ground = ${JSON.stringify(HeightMap.pack(picture))};
})(typeof window !== "undefined" ? window : globalThis);
`;
}

/** The island as the plan in data/world.js makes it, finished. */
function calculated() {
    const land = new TerrainModel(new GameConfig(GameConfig.ISLAND));
    land.finishGround();
    return land;
}

/** The picture of its ground. @param {any} land @returns {Picture} */
function pictured(land) {
    return { points: land.terrainSegments + 1, greys: HeightMap.greys(land.heights, GameData.world.ground) };
}

/** Where its places stand, as the page loads it. @param {any} land */
function spots(land) {
    const lines = land.places.list.map((/** @type {any} */ { id, x, z, out, rot, h }) => {
        const at = Object.entries({ x, z, out: rot === undefined ? out : rot, h }).map(([name, value]) => `"${name}": ${Number(value.toFixed(4))}`);
        return `    ${JSON.stringify(id)}: { ${at.join(", ")} }`;
    });
    return `/**
 * Insel Adventure - the island: where its places stand.
 *
 * x and z are metres from the middle of the island (x east, z south), out is the direction a place faces in radians,
 * h the height of its ground. May be changed by hand, but the ground around it is painted in ground.png and does
 * not move along. A place of data/world.js that is missing here looks for its spot by itself and shapes the
 * ground there. tools/height-map.js --calculate writes this file anew.
 */
(function (global) {
"use strict";
const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
const data = InselAdventure.GameData || (InselAdventure.GameData = {});
data.spots = {
${lines.join(",\n")}
};
})(typeof window !== "undefined" ? window : globalThis);
`;
}

module.exports = { png, read, packed, calculated, pictured, spots, PICTURE, PACKED };
if (require.main === module) {
    if (process.argv.includes("--calculate")) {
        const land = calculated();
        fs.writeFileSync(PICTURE, png(pictured(land)));
        fs.writeFileSync(SPOTS, spots(land));
    }
    fs.writeFileSync(PACKED, packed(fs.readFileSync(PICTURE)));
    for (const file of [PICTURE, PACKED]) {
        console.log(path.relative(path.join(__dirname, ".."), file), Math.round(fs.statSync(file).size / 1024), "kB");
    }
}
