"use strict";
/*
 * The maps of the island, grey pictures in assets/islands/home/, north is up:
 *
 *   ground.png      the ground. 16 bit, 705 x 705 points, one every 6.68 m. A grey is a centimetre, black lies 100 m
 *                   below the sea, the sea level is 10000. With 8 bit the ground would have steps, that is refused
 *   forest.png      how dense the forest is, 393 x 393 points, one every 12 m. 8 bit: black none, white as dense as it gets
 *   tall-grass.png  how dense the fields of tall grass are, 705 x 705 points. 8 bit
 *
 *   node tools/island-maps.js                     packs them into maps.js, which the page loads;
 *                                                 needed after every change, .githooks/pre-commit does it too
 *   node tools/island-maps.js --calculate         draws all of them anew from the rules, what was painted is lost:
 *                                                 the ground and spots.js, where the places stand, from data/world.js,
 *                                                 forest and tall grass from data/planting.js
 *   node tools/island-maps.js --calculate forest  only this one, on the ground as it is painted. Also: ground, tall-grass
 *
 * Any program can paint them; for the ground it has to keep 16 bit (GIMP, Krita, Blender).
 */
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

["core", "data/world", "terrain-erosion", "terrain-places", "terrain-model"].forEach((name) => require("../assets/js/" + name + ".js"));
const { IslandMaps, GameConfig, TerrainModel, GameData, PlantCover } = /** @type {any} */ (globalThis).InselAdventure;

const HOME = path.join(__dirname, "..", "assets", "islands", "home"), PACKED = path.join(HOME, "maps.js"), SPOTS = path.join(HOME, "spots.js");
/** Name for the page, and the file. @type {Record<string, string>} */
const PICTURES = { ground: "ground.png", forest: "forest.png", tallGrass: "tall-grass.png" };
const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
/** Values of a point for each colour type of a PNG; the first is grey or red. @type {Record<number, number>} */
const VALUES = { 0: 1, 2: 3, 4: 2, 6: 4 };

/** @param {string} name */
function file(name) {
    return path.join(HOME, PICTURES[name] || "");
}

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

/** The file of a picture. @param {Picture} picture @param {number} [bits] 16, or 8 for greys up to 255 */
function png({ points, greys }, bits = 16) {
    const step = bits / 8, wide = points * step, head = Buffer.alloc(13), raw = Buffer.alloc(points * (wide + 1));
    head.writeUInt32BE(points, 0);
    head.writeUInt32BE(points, 4);
    head[8] = bits;
    /* Every row as the difference to the one above, that packs best. */
    for (let y = 0; y < points; y++) {
        const at = y * (wide + 1);
        raw[at] = 2;
        for (let x = 0; x < points; x++) {
            const grey = greys[y * points + x] || 0, above = y ? greys[(y - 1) * points + x] || 0 : 0;
            if (step === 2) {
                raw[at + 1 + x * 2] = (grey >> 8) - (above >> 8);
            }
            raw[at + step + x * step] = (grey & 255) - (above & 255);
        }
    }
    return Buffer.concat([SIGNATURE, chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

/** Paeth's guess of a byte, as PNG has it. @param {number} left @param {number} up @param {number} corner */
function paeth(left, up, corner) {
    const by = left + up - corner, a = Math.abs(by - left), b = Math.abs(by - up), c = Math.abs(by - corner);
    return a <= b && a <= c ? left : b <= c ? up : corner;
}

/**
 * Reads the file of a picture; colours count by their red.
 * @param {Buffer} file @param {number} [bits] 16 or 8: how the greys are counted. A picture with 16 bit can be read as one with 8
 * @param {string} [name] @returns {Picture}
 */
function read(file, bits = 16, name = "the picture") {
    if (!file.subarray(0, 8).equals(SIGNATURE)) {
        throw new Error(name + " is no PNG");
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
    const has = head[8] || 0;
    if (points !== head.readUInt32BE(4) || has !== 16 && (has !== 8 || bits === 16) || !values || head[12]) {
        throw new Error(name + " has to be square, grey or coloured with " + (bits === 16 ? "16 bit" : "8 or 16 bit") + " for each colour, and not interlaced");
    }
    const size = has / 8, step = values * size, wide = points * step, raw = zlib.inflateSync(Buffer.concat(parts)), greys = new Uint16Array(points * points);
    let above = Buffer.alloc(wide);
    for (let y = 0; y < points; y++) {
        const way = raw[y * (wide + 1)], row = raw.subarray(y * (wide + 1) + 1, (y + 1) * (wide + 1));
        for (let i = 0; i < wide; i++) {
            const left = i >= step ? row[i - step] || 0 : 0, up = above[i] || 0, corner = i >= step ? above[i - step] || 0 : 0;
            const guess = [0, left, up, left + up >> 1, paeth(left, up, corner)][way || 0] || 0;
            row[i] = (row[i] || 0) + guess;
        }
        for (let x = 0; x < points; x++) {
            const grey = size === 2 ? row.readUInt16BE(x * step) : row[x * step] || 0;
            greys[y * points + x] = has > bits ? Math.round(grey / 257) : grey;
        }
        above = row;
    }
    return { points, greys };
}

/** The pictures as they are in their files. @returns {Record<string, Picture>} */
function pictures() {
    const full = new GameConfig(GameConfig.ISLAND), ground = full.terrainSegments + 1;
    const /** @type {Record<string, number>} */ needed = { ground, forest: PlantCover.forestPoints(full), tallGrass: ground };
    return Object.fromEntries(Object.entries(PICTURES).map(([name, base]) => {
        const picture = read(fs.readFileSync(file(name)), name === "ground" ? 16 : 8, base);
        if (picture.points !== needed[name]) {
            throw new Error(base + " has " + picture.points + " points a side, it needs " + needed[name]);
        }
        return [name, picture];
    }));
}

/** The script the page loads. @param {Record<string, Picture>} all */
function packed(all) {
    const lines = Object.entries(all).map(([name, picture]) => `    ${name}: ${JSON.stringify(IslandMaps.pack(picture))}`);
    return `/* Written by tools/island-maps.js from the pictures here - do not edit. */
(function (global) {
"use strict";
const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
const data = InselAdventure.GameData || (InselAdventure.GameData = {});
data.maps = {
${lines.join(",\n")}
};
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
    return { points: land.terrainSegments + 1, greys: IslandMaps.greys(land.heights, GameData.world.ground) };
}

/** Forest or tall grass by its rule, on this ground. @param {string} name @param {Picture} ground @returns {Picture} */
function shaded(name, ground) {
    const before = GameData.maps;
    GameData.maps = { ground: IslandMaps.pack(ground) };
    const land = new TerrainModel(new GameConfig(GameConfig.ISLAND)), { cover } = land, forest = name === "forest";
    GameData.maps = before;
    const points = forest ? PlantCover.forestPoints(land) : ground.points, step = forest ? PlantCover.FOREST_STEP : land.terrainStep, greys = new Uint16Array(points * points);
    for (let i = 0; i < greys.length; i++) {
        const x = (i % points - (points - 1) / 2) * step, z = (Math.floor(i / points) - (points - 1) / 2) * step;
        greys[i] = Math.round(255 * (forest ? cover.forestByRule(x, z) : cover.tallGrassByRule(x, z)));
    }
    return { points, greys };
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
 * ground there. tools/island-maps.js --calculate writes this file anew.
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

/** Draws pictures anew. @param {string[]} files the names of the files without .png, none for all */
function draw(files) {
    const wanted = (/** @type {string} */ name) => !files.length || files.includes(path.basename(file(name), ".png"));
    if (files.some((one) => !Object.values(PICTURES).includes(one + ".png"))) {
        throw new Error("There are only these: " + Object.values(PICTURES).join(", "));
    }
    if (wanted("ground")) {
        const land = calculated();
        fs.writeFileSync(file("ground"), png(pictured(land)));
        fs.writeFileSync(SPOTS, spots(land));
    }
    const ground = read(fs.readFileSync(file("ground")), 16, "ground.png");
    for (const name of ["forest", "tallGrass"].filter(wanted)) {
        fs.writeFileSync(file(name), png(shaded(name, ground), 8));
    }
}

module.exports = { png, read, pictures, packed, PACKED };
if (require.main === module) {
    const at = process.argv.indexOf("--calculate");
    if (at > 0) {
        draw(process.argv.slice(at + 1));
    }
    fs.writeFileSync(PACKED, packed(pictures()));
    for (const base of [...Object.values(PICTURES), path.basename(PACKED)]) {
        console.log(base, Math.round(fs.statSync(path.join(HOME, base)).size / 1024), "kB");
    }
}
