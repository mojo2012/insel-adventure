"use strict";
/*
 * The maps of the island, grey pictures in assets/islands/home/, north is up:
 *
 *   ground.png      the ground. 16 bit, 705 x 705 points, one every 6.68 m. A grey is a centimetre, black lies 100 m
 *                   below the sea, the sea level is 10000. With 8 bit the ground would have steps, that is refused
 *   forest.png      how dense the forest is, 393 x 393 points, one every 12 m. 8 bit: black none, white as dense as it gets
 *   tall-grass.png  how dense the fields of tall grass are, 705 x 705 points. 8 bit
 *   soil.png        what lies on top, 705 x 705 points in colours with 8 bit: red sand and stones, green grass,
 *                   blue gravel, black bare earth; mixed colours are a bit of each
 *   wet.png         the same for soft ground: red mud, green morass, blue bog, black none
 *   snow.png        where snow lies, 705 x 705 points. 8 bit
 *
 *   node tools/island-maps.js                     packs them into maps.js, which the page loads;
 *                                                 needed after every change, .githooks/pre-commit does it too
 *   node tools/island-maps.js --calculate         draws all of them anew from the rules, what was painted is lost:
 *                                                 the ground, spots.js (where the places stand) and lines.js (coast,
 *                                                 springs, trails) from data/world.js,
 *                                                 everything else by the rules in assets/js/
 *   node tools/island-maps.js --calculate forest  only this one, on the ground as it is painted. Also: ground, tall-grass, soil ...
 *
 * Any program can paint them; for the ground it has to keep 16 bit (GIMP, Krita, Blender).
 */
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

["core", "data/world", "terrain-erosion", "terrain-places", "terrain-model", "soil", "soft-ground"].forEach((name) => require("../assets/js/" + name + ".js"));
const { IslandMaps, GameConfig, TerrainModel, GameData, PlantCover, Soil, SoftGround } = /** @type {any} */ (globalThis).InselAdventure;

const HOME = path.join(__dirname, "..", "assets", "islands", "home"), PACKED = path.join(HOME, "maps.js"), SPOTS = path.join(HOME, "spots.js"), LINES = path.join(HOME, "lines.js");
/** File, how many bits, and the names for the page of what is in it: one grey, or red, green and blue. @type {[string, number, string[]][]} */
const PICTURES = [
    ["ground", 16, ["ground"]], ["forest", 8, ["forest"]], ["tall-grass", 8, ["tallGrass"]],
    ["soil", 8, ["loose", "meadow", "gravel"]], ["wet", 8, ["mud", "mire", "bog"]], ["snow", 8, ["snow"]]
];
const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
/** Values of a point for each colour type of a PNG; the first is grey or red. @type {Record<number, number>} */
const VALUES = { 0: 1, 2: 3, 4: 2, 6: 4 };

/** @param {string} name */
function file(name) {
    return path.join(HOME, name + ".png");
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

/** The file of a picture. @param {Picture[]} colours one for grey, or red, green and blue @param {number} [bits] 16, or 8 for greys up to 255 */
function png(colours, bits = 16) {
    const points = colours[0]?.points || 0, size = bits / 8, step = size * colours.length, wide = points * step, head = Buffer.alloc(13), rows = Buffer.alloc(points * wide);
    head.writeUInt32BE(points, 0);
    head.writeUInt32BE(points, 4);
    head[8] = bits;
    head[9] = colours.length === 3 ? 2 : 0;
    colours.forEach(({ greys }, c) => greys.forEach((grey, i) => rows.writeUIntBE(grey, i * step + c * size, size)));
    /* Every row as the difference to the one above, that packs best. */
    const raw = Buffer.alloc(points * (wide + 1));
    for (let y = 0; y < points; y++) {
        raw[y * (wide + 1)] = 2;
        for (let i = 0; i < wide; i++) {
            raw[y * (wide + 1) + 1 + i] = (rows[y * wide + i] || 0) - (y ? rows[(y - 1) * wide + i] || 0 : 0);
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
 * Reads the file of a picture. If one grey is wanted, colours count by their red.
 * @param {Buffer} file @param {number} [bits] 16 or 8: how the greys are counted. A picture with 16 bit can be read as one with 8
 * @param {string} [name] @param {number} [wanted] 1 for grey, 3 for red, green and blue
 * @returns {Picture[]}
 */
function read(file, bits = 16, name = "the picture", wanted = 1) {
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
    if (values < wanted) {
        throw new Error(name + " has to be in colours: red, green and blue");
    }
    const size = has / 8, step = values * size, wide = points * step, raw = zlib.inflateSync(Buffer.concat(parts));
    const colours = Array.from({ length: wanted }, () => ({ points, greys: new Uint16Array(points * points) }));
    let above = Buffer.alloc(wide);
    for (let y = 0; y < points; y++) {
        const way = raw[y * (wide + 1)], row = raw.subarray(y * (wide + 1) + 1, (y + 1) * (wide + 1));
        for (let i = 0; i < wide; i++) {
            const left = i >= step ? row[i - step] || 0 : 0, up = above[i] || 0, corner = i >= step ? above[i - step] || 0 : 0;
            const guess = [0, left, up, left + up >> 1, paeth(left, up, corner)][way || 0] || 0;
            row[i] = (row[i] || 0) + guess;
        }
        for (let x = 0; x < points; x++) {
            colours.forEach(({ greys }, c) => {
                const at = x * step + c * size, grey = row.readUIntBE(at, size);
                greys[y * points + x] = has > bits ? Math.round(grey / 257) : grey;
            });
        }
        above = row;
    }
    return colours;
}

/** The pictures as they are in their files, by the names for the page. @returns {Record<string, Picture>} */
function pictures() {
    const config = new GameConfig(GameConfig.ISLAND), /** @type {Record<string, Picture>} */ all = {};
    for (const [name, bits, names] of PICTURES) {
        const needed = name === "forest" ? PlantCover.forestPoints(config) : config.terrainSegments + 1;
        read(fs.readFileSync(file(name)), bits, name + ".png", names.length).forEach((picture, i) => {
            if (picture.points !== needed) {
                throw new Error(name + ".png has " + picture.points + " points a side, it needs " + needed);
            }
            all[names[i] || ""] = picture;
        });
    }
    return all;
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

/** A picture of so many points a side, value from 0 to 1. @param {number} points @param {(i: number) => number} value @returns {Picture} */
function shaded(points, value) {
    return { points, greys: Uint16Array.from({ length: points * points }, (_none, i) => Math.round(255 * value(i))) };
}

/** One picture by its rule, on the land as it is painted so far. @type {Record<string, (land: any) => Picture[]>} */
const RULES = {
    "forest": (land) => {
        const points = PlantCover.forestPoints(land), middle = (points - 1) / 2, step = PlantCover.FOREST_STEP;
        return [shaded(points, (i) => land.cover.forestByRule((i % points - middle) * step, (Math.floor(i / points) - middle) * step))];
    },
    "tall-grass": (land) => {
        const points = land.terrainSegments + 1, middle = land.terrainSegments / 2, step = land.terrainStep;
        return [shaded(points, (i) => land.cover.tallGrassByRule((i % points - middle) * step, (Math.floor(i / points) - middle) * step))];
    },
    "soil": (land) => {
        const points = land.terrainSegments + 1, soil = new Soil(land), { data } = SoftGround.byRule(land);
        return [shaded(points, (i) => soil.byRule(soil.spot(i)).loose), shaded(points, (i) => soil.byRule(soil.spot(i)).meadow), shaded(points, (i) => 1 - data[i * 4 + 3] / 255)];
    },
    "wet": (land) => {
        const { data } = SoftGround.byRule(land);
        return [0, 1, 2].map((k) => shaded(land.terrainSegments + 1, (i) => data[i * 4 + k] / 255));
    },
    "snow": (land) => {
        const soil = new Soil(land);
        return [shaded(land.terrainSegments + 1, (i) => soil.byRule(soil.spot(i)).snow)];
    }
};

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

/**
 * Leaves out points of a line that lie less than so many metres beside it without them.
 * @param {number[][]} line @param {number} off @returns {number[][]}
 */
function thinned(line, off) {
    const [ax = 0, az = 0] = line[0] || [], [bx = 0, bz = 0] = line[line.length - 1] || [], long = Math.hypot(bx - ax, bz - az) || 1;
    let far = off, at = 0;
    line.slice(1, -1).forEach(([x = 0, z = 0], i) => {
        const beside = Math.abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / long;
        if (beside > far) {
            far = beside; at = i + 1;
        }
    });
    return at ? [...thinned(line.slice(0, at + 1), off), ...thinned(line.slice(at), off).slice(1)] : [line[0] || [], line[line.length - 1] || []];
}

/** Coast, water, trails and sights as they lie in the end, as the page loads them. @param {any} land */
function lines(land) {
    const short = (/** @type {number} */ value, digits = 2) => Number(value.toFixed(digits));
    const rows = (/** @type {number[][]} */ points, /** @type {number} */ wide) => points.map((point, i) => (i % wide ? " " : "\n        ") + JSON.stringify(point)).join(",");
    const at = (/** @type {{ x: number, z: number }} */ { x, z }) => JSON.stringify([short(x), short(z)]);
    const table = land.coastTable, steps = table.length - 1, quarter = steps / 4, /** @type {number[][]} */ coast = [];
    /* In quarters, so that a line has two different ends. */
    for (let q = 0; q < 4; q++) {
        const part = Array.from({ length: quarter + 1 }, (_none, i) => {
            const angle = (q * quarter + i) / steps * 2 * Math.PI - Math.PI;
            return [short(Math.cos(angle) * table[q * quarter + i]), short(Math.sin(angle) * table[q * quarter + i])];
        });
        coast.push(...thinned(part, 0.1).slice(0, -1));
    }
    const { x, z, r, h, crater } = land.volcano;
    /* The plan has rivers with their widths; a spring has the water that is missing for that. */
    const inside = (/** @type {any} */ lake, /** @type {any} */ p) => Math.hypot(p.x - lake.x, p.z - lake.z) < lake.r;
    const wet = land.rivers.filter((/** @type {any} */ river) => !river.dry), /** @type {any[]} */ lakes = land.lakes;
    const springs = land.rivers.map((/** @type {any} */ river) => {
        const from = river.path[0], lake = lakes.find((one) => inside(one, from)), here = lake || from;
        const fed = wet.filter((/** @type {any} */ other) => lake ? other !== river && inside(lake, other.path[other.path.length - 1]) : other.joins === river.name);
        const flow = fed.reduce((/** @type {number} */ sum, /** @type {any} */ other) => sum - other.width ** 2, river.width ** 2);
        return { name: river.name, x: short(here.x), z: short(here.z), flow: river.dry ? 0 : short(Math.max(0.1, flow)) };
    });
    const drains = lakes.filter((lake) => !wet.some((/** @type {any} */ river) => inside(lake, river.path[0]))).map(({ x, z, level }) => ({ x: short(x), z: short(z), level: short(level) }));
    /* A ford where two rivers meet belongs to both. */
    const fords = [...new Set(land.rivers.flatMap((/** @type {any} */ river) => river.fords.map((/** @type {number[]} */ ford) => JSON.stringify(ford.map((value) => short(value))))))];
    const trails = land.trails.map((/** @type {number[][]} */ trail) => "    " + JSON.stringify(trail.map((point) => point.map((value) => short(value)))));
    const sights = land.landmarks.map((/** @type {any} */ sight) => `${JSON.stringify(sight.id)}: ${at(sight)}`);
    return `/**
 * Insel Adventure - the island: coast, water, trails and sights as lines and points.
 *
 * Metres from the middle of the island, [x, z]: x runs east, z south. May be changed by hand. Rivers and lakes are not in here:
 * to move one, paint its trench or its hollow in ground.png.
 *
 * start: where a new game begins. lighthouse, wreck: where they stand. sights: what counts as discovered, the rest
 *   about them is in data/world.js.
 * volcano: r radius, crater its radius, h height above the land around it.
 * seaLevel: how high the sea stands, in metres of the ground in ground.png. The coast below does not move along.
 * springs: where water comes out of the ground. It takes the lowest way to the sea and fills hollows on the way: rivers
 *   and lakes come from the ground alone (assets/js/water-ways.js). flow: how much water, a river of 1 is 23 m wide at
 *   its mouth, one of 4 twice as wide; rivers that meet add up; 0 ran dry and leaves a gorge without water. In a bed that
 *   two share, the first in the list gives the name. A spring in a lake feeds it and names the river that leaves it.
 * drains: here the ground swallows the water that stands higher than level, so this hollow never runs over.
 * fords: shallow places of the rivers.
 * bridges: of logs, near [x, z], leading roughly in the direction of the last two numbers. The game looks for the best bank.
 * trails: ways kept open through the woods, from bend to bend.
 * coast: once around, seen from the middle it must not turn back. The sea is where the ground lies below its level; beach,
 *   palms and rocks by the sea keep to this line.
 *
 * tools/island-maps.js --calculate ground writes this file anew from data/world.js.
 */
(function (global) {
"use strict";
const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
const data = InselAdventure.GameData || (InselAdventure.GameData = {});
data.lines = {
"start": ${at(land.spawn)},
"lighthouse": ${at(land.lighthouse)},
"wreck": ${at(land.northWestWreck)},
"sights": { ${sights.join(", ")} },
"volcano": ${JSON.stringify({ x: short(x), z: short(z), r: short(r), h: short(h), crater: short(crater) })},
"seaLevel": 0,
"springs": [
${springs.map((/** @type {any} */ spring) => "    " + JSON.stringify(spring)).join(",\n")}
],
"drains": ${JSON.stringify(drains)},
"fords": [${fords.join(", ")}],
"bridges": ${JSON.stringify(land.bridges.map((/** @type {number[]} */ bridge) => bridge.map((value) => short(value))))},
"trails": [
${trails.join(",\n")}
],
"coast": [${rows(coast, 8)}
]
};
})(typeof window !== "undefined" ? window : globalThis);
`;
}

/** Draws pictures anew. @param {string[]} wanted their names, none for all */
function draw(wanted) {
    const names = PICTURES.map(([name]) => name);
    if (wanted.some((name) => !names.includes(name))) {
        throw new Error("There are only these: " + names.join(", "));
    }
    /* One after the other: what is soft depends on the forest, and all of it on the ground. */
    const /** @type {Record<string, any>} */ maps = {};
    for (const [name, bits, parts] of PICTURES) {
        if (!wanted.length || wanted.includes(name)) {
            GameData.maps = name === "ground" ? undefined : maps;
            const land = name === "ground" ? calculated() : new TerrainModel(new GameConfig(GameConfig.ISLAND));
            if (name === "ground") {
                fs.writeFileSync(file(name), png([{ points: land.terrainSegments + 1, greys: IslandMaps.greys(land.heights, GameData.world.ground) }]));
                fs.writeFileSync(SPOTS, spots(land));
                fs.writeFileSync(LINES, lines(land));
            } else {
                fs.writeFileSync(file(name), png(RULES[name]?.(land) || [], bits));
            }
        }
        read(fs.readFileSync(file(name)), bits, name + ".png", parts.length).forEach((picture, i) => {
            maps[parts[i] || ""] = IslandMaps.pack(picture);
        });
    }
}

module.exports = { lines, calculated, png, read, pictures, packed, PACKED };
if (require.main === module) {
    const at = process.argv.indexOf("--calculate");
    if (at > 0) {
        draw(process.argv.slice(at + 1));
    }
    fs.writeFileSync(PACKED, packed(pictures()));
    for (const name of [...PICTURES.map(([one]) => one + ".png"), path.basename(PACKED)]) {
        console.log(name, Math.round(fs.statSync(path.join(HOME, name)).size / 1024), "kB");
    }
}
