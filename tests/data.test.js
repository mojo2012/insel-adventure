"use strict";
/* Caves and ground plants are plain data: no code in them, and every word leads somewhere. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
["core", "data/world", "data/caves", "data/meadow", "data/planting", "data/finds", "data/animals", "data/hunting", "data/fishing", "data/weather", "data/sea-life", "data/forestry", "data/digging", "data/needs", "data/movement", "data/climbing", "data/soft-ground", "data/camera", "data/small-animals", "lang/de"].forEach((name) => require("../assets/js/" + name + ".js"));
const Habitat = require("../assets/js/habitat.js");
const { SoftGround } = require("../assets/js/soft-ground.js");
const { GameData, Languages, phrase } = globalThis.InselAdventure;
const { caves, meadow, planting, finds, animals, hunting, fishing, forestry, digging, needs, weather, seaLife, movement, climbing, softGround, camera, smallAnimals } = GameData;
const file = (/** @type {string} */ name) => fs.existsSync(path.join(__dirname, "../assets", name));

test("caves and plants are plain JSON, no code in them", () => {
    for (const data of [caves, meadow, planting, finds, animals, hunting, fishing, forestry, digging, needs, weather, seaLife, movement, climbing, softGround, camera, smallAnimals]) {
        assert.deepEqual(JSON.parse(JSON.stringify(data)), data);
    }
});

test("every weather has a name and leads to another in every season", () => {
    const kinds = Object.keys(weather.kinds);
    for (const [kind, set] of Object.entries(weather.kinds)) {
        assert.notEqual(phrase(set.label), set.label, kind + " has a name");
    }
    assert.ok(weather.first.every((/** @type {string} */ kind) => kinds.includes(kind)));
    assert.equal(24 % weather.lasts, 0);
    for (const season of weather.seasons) {
        assert.deepEqual(Object.keys(season.next).sort(), kinds.slice().sort(), season.name);
        assert.ok(Object.values(season.next).flat().every((kind) => kinds.includes(kind)), season.name);
        assert.ok(Object.keys({ ...season.fog, ...season.lingers }).every((hour) => Number(hour) % weather.lasts === 0), season.name + ": fog when a weather begins");
    }
});

test("movement and climbing: what belongs together fits together", () => {
    const { speed, stance, walk, swim, jump, gravity, downhill } = movement;
    assert.ok(speed.sprint > speed.walk);
    for (const [name, values] of Object.entries(stance).filter(([, one]) => Array.isArray(one) && one.length === 3)) {
        assert.ok(values[0] > values[1] && values[1] > values[2], name + ": less, the lower one is");
    }
    /* Between the two depths nothing changes, or the figure flickers on the bank. */
    assert.ok(swim.depth.begins > swim.depth.ends && swim.depth.ends > swim.depth.wading);
    assert.ok(swim.dive.depth > swim.depth.begins && swim.dive.head > swim.feet);
    assert.ok(jump.up ** 2 / (2 * gravity) > jump.pull.rise[0], "a jump reaches the lowest edge it is meant for");
    assert.ok(walk.steps.stone < walk.steps.ground && downhill.tumble.least < downhill.tumble.most);
    assert.ok(climbing.auto.rise > climbing.ledge.rise[1], "a ledge one can jump at does not start a climb");
    assert.equal(climbing.slopes.wall, walk.uphill.wall, "what cannot be walked up can be climbed");
    assert.ok(climbing.feels.cracks > climbing.feels.good && climbing.feels.good > climbing.feels.smooth);
});

test("soft ground, camera and small animals: what belongs together fits together", () => {
    /* The order of the pictures and of the bytes on the graphics card. */
    assert.deepEqual(softGround.kinds.map((/** @type {any} */ kind) => kind.id), ["mud", "mire", "bog", "gravel"]);
    assert.ok(softGround.kinds.every((/** @type {any} */ kind) => kind.sink <= softGround.deepest && kind.pace > 0 && kind.pace <= 1 && kind.rain >= 0));
    assert.ok(softGround.slowest < softGround.stuck && softGround.stuck < softGround.sprints);
    assert.ok(camera.eyes.roomy > camera.eyes.squeezed, "or the view flips to and fro");
    assert.ok(camera.near.inside < camera.near.outside && camera.eyes.near < camera.near.inside);
    const { butterflies, frogs } = smallAnimals;
    assert.ok(butterflies.stream.near < butterflies.stream.far && butterflies.reached < butterflies.lands);
    assert.ok(frogs.wanders.near < frogs.wanders.most && frogs.night[0] < frogs.night[1]);
});

test("the passages of a cave hang together", () => {
    for (const [name, cave] of Object.entries(caves)) {
        assert.ok(cave.paths[0][0][0] > 5, name + " begins outside");
        for (const node of cave.paths.concat(cave.windows || []).flat()) {
            assert.equal(node.length, 5, name);
            assert.ok(node.every(Number.isFinite) && node[3] > 0.5 && node[4] > 1, name + ": " + node);
        }
        cave.paths.slice(1).forEach((passage, i) => {
            const [z, x, floor] = passage[0];
            assert.ok(cave.paths.slice(0, i + 1).flat().some((n) => n[0] === z && n[1] === x && n[2] === floor), name + ": passage " + (i + 2) + " begins at a node of another");
        });
    }
});

test("a kind is chosen as often as it likes the place", () => {
    const weight = Habitat.weigh({ likes: { always: 0.2, wet: 0.5, "warm bank": 2 }, shuns: { high: 1, steep: 0.5 }, onDry: 0.03 });
    assert.equal(weight({}), 0.2);
    assert.equal(weight({ wet: 1 }), 0.7);
    assert.equal(weight({ warm: 1 }), 0.2);
    assert.ok(Math.abs(weight({ warm: 0.5, bank: 0.5, steep: 1 }) - 0.35) < 1e-12);
    assert.equal(weight({ high: 1, wet: 1 }), 0);
    assert.equal(weight({ dry: 1, wet: 1 }), 0.03);
    const kinds = [1, 0, 3].map((w, i) => ({ i, weight: () => w }));
    assert.deepEqual([0, 0.24, 0.26, 1].map((roll) => Habitat.choose(kinds, roll, {}).i), [0, 0, 2, 2]);
});

test("every ground plant has one kind of place it grows in", () => {
    const ground = SoftGround.KINDS.map((kind) => kind.id);
    for (const plant of meadow) {
        const places = ["height", "sea", "pond", "soft"].filter((key) => plant[key]);
        assert.equal(places.length, 1, plant.kind + ": " + places);
        assert.ok(plant.soft ? Object.keys(plant.soft).every((id) => ground.includes(id)) : plant.patch.length === 3, plant.kind);
        assert.ok(plant.size[0] <= plant.size[1] && plant.count > 0 && plant.radius > 0 && plant.tall > 0 && plant.slope > 0, plant.kind);
        if (plant.height) {
            assert.ok(plant.height[0] < plant.height[1] && plant.river > 0, plant.kind);
        }
    }
});

test("woods, stones and grass: ranges run upwards, shares stay shares, every wood says where", () => {
    const upwards = ["count", "size", "inland", "spread", "off", "around", "away", "aside", "long", "wide", "moist"];
    const walk = (node, name) => {
        for (const [key, value] of Object.entries(node)) {
            const at = name + "." + key;
            if (upwards.includes(key) && Array.isArray(value)) {
                assert.ok(value.length === 2 && value[0] <= value[1], at);
            }
            if (["share", "floor", "tree", "elsewhere"].includes(key) || key === "chance" && typeof value === "number") {
                assert.ok(value >= 0 && value <= 1, at);
            }
            if (key === "number") {
                assert.ok(Number.isInteger(value) && value > 0, at);
            }
            if (value && typeof value === "object") {
                walk(value, at);
            }
        }
    };
    walk(planting, "planting");
    walk(finds, "finds");
    walk(animals, "animals");
    walk(fishing, "fishing");
    const words = ["mountain", "height", "moist", "damp", "lake", "river", "start", "volcano", "thin", "beach", "north", "dryLand"];
    for (const name of ["broadleaf", "pine", "savanna", "fruit"]) {
        const wood = planting[name];
        assert.ok(wood.count && wood.spread && wood.size && wood.middle.height && wood.each.height, name);
        for (const word of Object.keys(wood.middle).concat(Object.keys(wood.each))) {
            assert.ok(words.includes(word), name + ": " + word);
        }
    }
    const { mountains, coast, rivers } = planting.stoneFields.search;
    assert.ok(mountains + coast + rivers <= 1);
    for (const [, , fruit] of planting.start.fruit) {
        assert.ok(/** @type {any} */ (require("../assets/js/fruit-trees.js")).KINDS[fruit], fruit);
    }
});

test("finds are things of the catalogue, and all kinds are made of files", () => {
    const { piles } = finds;
    for (const type of [...piles.start, ...piles.sights].map((o) => o[0]).concat(piles.lakes.map((o) => o[1]), piles.moreStone.what, planting.riverside.piles.what)) {
        const { Wilds, WildAbilities } = /** @type {any} */ (globalThis).InselAdventure;
        assert.ok(Wilds.ability(type, WildAbilities.Strewn) && Wilds.ability(type, WildAbilities.Pile), type);
    }
    for (const Kind of /** @type {any} */ (globalThis).InselAdventure.Wilds.all()) {
        for (const model of Kind.models) {
            assert.ok(file("models/" + model + ".glb"), model);
        }
    }
});

test("animals live where the island has a place for them, and butterflies have flowers", () => {
    const { Animals } = /** @type {any} */ (globalThis).InselAdventure;
    for (const Kind of Animals.all()) {
        assert.ok(file("models/" + Kind.model + ".glb"), Kind.id);
    }
    const places = GameData.world.places.map((place) => place.id || place.kind);
    for (const [kind, place, x, z, count] of animals.homes) {
        /* Without a place x and z are the spot itself. */
        const there = place ? places.includes(place) : Math.hypot(x, z) < 2350;
        assert.ok(Animals.get(kind) && there && count > 0, kind + " at " + place);
    }
    for (const flower of animals.meadows.flowers) {
        assert.ok(meadow.some((plant) => plant.kind === flower), flower);
    }
});

test("every weapon and its missile are things of the game", () => {
    const { Catalogs } = globalThis.InselAdventure, up = (range) => range[0] < range[1];
    const { Tools, ToolAbilities: { Weapon } } = /** @type {any} */ (globalThis).InselAdventure, weapons = Tools.able(Weapon);
    assert.ok(weapons.length > 1);
    for (const weapon of weapons) {
        assert.ok(up(weapon.settings.speed) && file("models/tools/" + weapon.missile + ".glb"), weapon.tool);
        assert.ok(weapon.missile === weapon.tool || Catalogs.items[weapon.missile], "what flies is the weapon itself or an item");
    }
    assert.ok(hunting.draw.tap < 1 && hunting.draw.click < hunting.draw.full);
    const { rod, worms, trap, dive } = fishing;
    for (const range of [rod.cast.away, ...Object.values(rod.wait), worms.height, worms.moist, worms.chance, trap.depth]) {
        assert.ok(up(range), String(range));
    }
    for (const rule of [rod.chance, trap.seen]) {
        assert.ok(rule.none < rule.most && rule.score > 0);
    }
    assert.ok(rod.chance.most < 1 && dive.chance.most <= 1 && worms.found.at(-1)[1] === 1);
    for (const item of Object.keys(trap.repair)) {
        assert.ok(Catalogs.items[item], item);
    }
});

test("trees grow from the youngest age to the oldest, and what is planted has a name in the catalogue", () => {
    const { Catalogs, PitRules } = globalThis.InselAdventure, { ages, planted } = forestry;
    ages.forEach((age, i) => assert.ok(age.size[0] < age.size[1] && (!i || age.upTo > ages[i - 1].upTo && age.size[0] >= ages[i - 1].size[1]), age.age));
    for (const line of [forestry.trunk, forestry.crown]) {
        line.slice(1).forEach((point, i) => assert.ok(point[0] > line[i][0] && point[1] > line[i][1]));
    }
    for (const [type, fruit] of Object.entries(planted)) {
        assert.ok(Catalogs.items[type] && fruit.sproutDays < fruit.matureDays && fruit.harvest > 0 && fruit.regrowHours > 0, type);
        for (const name of ["plantLabel", "treeLabel", "ownLabel"]) {
            assert.doesNotMatch(PitRules.fruitInfo(type)[name], /^core\./, type);
        }
    }
});

test("digging, needs and sleep: chances stay chances, and sleep has a name for every choice", () => {
    for (const { chance } of [digging.groundwater, digging.clay]) {
        assert.ok(chance[0] > 0 && chance[0] < chance[1] && chance[1] < 1);
    }
    assert.ok(digging.mining.stones[0] <= digging.mining.stones[1]);
    const { sleep, day, share } = needs, { of } = globalThis.InselAdventure.Abilities.SleepingPlace;
    assert.ok(day.warm[0] < day.warm[1] && day.warm[1] <= day.season * 4 && day.night[1] < day.night[0]);
    assert.ok(share.needs > 0 && share.needs <= 1 && share.effort > 0 && share.effort <= 1);
    for (const choice of sleep.choices) {
        assert.ok((choice.hour == null) !== (choice.hours == null) && Languages.de.ui.core.sleep[choice.id], choice.id);
    }
    const restIn = (/** @type {string} */ id) => globalThis.InselAdventure.Entities.settings(id, globalThis.InselAdventure.Abilities.House).sleep;
    assert.ok(of("bed").health > of("mat").health );
    assert.ok(restIn("house").stamina > restIn("hut").stamina);
});
