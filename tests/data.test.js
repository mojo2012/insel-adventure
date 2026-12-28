"use strict";
/* Caves, trees and ground plants are plain data: no code in them, and every word leads somewhere. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
["core", "data/world", "data/caves", "data/trees", "data/meadow", "data/planting", "data/finds", "data/animals", "data/hunting", "data/fishing", "data/forestry", "data/digging", "data/needs", "lang/de"].forEach((name) => require("../assets/js/" + name + ".js"));
const Habitat = require("../assets/js/habitat.js");
const { SoftGround } = require("../assets/js/soft-ground.js");
const { GameData, Languages } = globalThis.InselAdventure;
const { caves, trees, meadow, planting, finds, animals, hunting, fishing, forestry, digging, needs } = GameData;
const file = (name) => fs.existsSync(path.join(__dirname, "../assets", name));

test("caves, trees and plants are plain JSON, no code in them", () => {
  for (const data of [caves, trees, meadow, planting, finds, animals, hunting, fishing, forestry, digging, needs]) assert.deepEqual(JSON.parse(JSON.stringify(data)), data);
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

test("trees like what the island has, have a name and are made of files", () => {
  const known = [...Habitat.TRAITS, "always"], names = Languages.de.ui.treeSpecies;
  for (const [id, tree] of [...trees.leafy, ...trees.pine].map((t) => [t.id, t]).concat(Object.entries(trees.fruit))) {
    for (const trait of Object.keys(tree.likes).flatMap((key) => key.split(" ")).concat(Object.keys(tree.shuns || {}))) assert.ok(known.includes(trait), id + " likes " + trait);
    for (const share of Object.values(tree.shuns || {})) assert.ok(share > 0 && share <= 1, id);
  }
  for (const tree of [...trees.leafy, ...trees.pine]) assert.equal(typeof names[tree.name || tree.id], "string", tree.id);
  for (const fruit of Object.keys(trees.fruit)) assert.ok(file("models/food/" + fruit + ".glb"), fruit);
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
    if (plant.height) assert.ok(plant.height[0] < plant.height[1] && plant.river > 0, plant.kind);
  }
});

test("woods, stones and grass: ranges run upwards, shares stay shares, every wood says where", () => {
  const upwards = ["count", "size", "inland", "spread", "off", "around", "away", "aside", "long", "wide", "moist"];
  const walk = (node, name) => {
    for (const [key, value] of Object.entries(node)) {
      const at = name + "." + key;
      if (upwards.includes(key) && Array.isArray(value)) assert.ok(value.length === 2 && value[0] <= value[1], at);
      if (["share", "floor", "tree", "elsewhere"].includes(key) || key === "chance" && typeof value === "number") assert.ok(value >= 0 && value <= 1, at);
      if (key === "number") assert.ok(Number.isInteger(value) && value > 0, at);
      if (value && typeof value === "object") walk(value, at);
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
    for (const word of Object.keys(wood.middle).concat(Object.keys(wood.each))) assert.ok(words.includes(word), name + ": " + word);
  }
  const { mountains, coast, rivers } = planting.stoneFields.search;
  assert.ok(mountains + coast + rivers <= 1);
  for (const [, , fruit] of planting.start.fruit) assert.ok(trees.fruit[fruit], fruit);
});

test("finds are things of the catalogue, made of files, and the shares of their kinds add up", () => {
  const { Catalogs } = globalThis.InselAdventure, { piles } = finds;
  const sum = (list) => list.reduce((all, share) => all + share, 0);
  for (const type of [...piles.start, ...piles.sights].map((o) => o[0]).concat(piles.lakes.map((o) => o[1]))) assert.ok(piles[type], type);
  for (const group of [finds.mushrooms, finds.flowers]) {
    assert.ok(Math.abs(sum(group.kinds.map((kind) => kind.weight)) - 1) < 1e-9);
    for (const kind of group.kinds) assert.ok(Catalogs.items[kind.type] && file("models/plants/" + kind.model + ".glb"), kind.type);
  }
  const { kinds } = finds.deadwood;
  assert.ok(Math.abs(sum(Object.values(kinds).map((kind) => kind.share)) - 1) < 1e-9);
  for (const kind of Object.keys(kinds)) assert.ok(file("models/nature/log-" + kind + ".glb"), kind);
});

test("every animal is known, has a file, a place to live and sizes that fit", () => {
  const { seaInhabitant } = require("../assets/js/wildlife-rules.js");
  const { land, sea } = animals, living = animals.onLand.kinds.map((k) => k.kind).concat(animals.inSea.kinds.map((k) => k.kind), "horse", "macaw");
  for (const kind of living) assert.ok((land[kind] || sea[kind] || kind === "macaw") && file("models/animals/" + kind + ".glb"), kind);
  for (const kind of Object.keys(land).concat(Object.keys(sea))) assert.ok(living.includes(kind), kind + " lives nowhere");
  for (const [name, rules] of Object.entries({ ...land, ...sea })) assert.ok(rules.herd[0] > 0 && rules.herd[0] <= rules.herd[1] && !(rules.flee >= rules.notice), name);
  const places = GameData.world.places.map((place) => place.id || place.kind);
  for (const [kind, place, , , count] of animals.homes) assert.ok(living.includes(kind) && places.includes(place) && count > 0, kind + " at " + place);
  assert.ok(Math.abs(animals.horses.coats.reduce((all, coat) => all + coat[1], 0) - 1) < 1e-9);
  assert.deepEqual([[5, 0.1], [5, 0.5], [3.5, 0.5], [5, 0.7], [5, 0.9]].map(([depth, roll]) => seaInhabitant(depth, roll)), ["shark", "manta", "turtle", "turtle", null]);
  for (const flower of animals.butterflies.flowers) assert.ok(meadow.some((plant) => plant.kind === flower), flower);
});

test("game lives on the island, and every weapon and its missile are things of the game", () => {
  const { Catalogs } = globalThis.InselAdventure, up = (range) => range[0] < range[1];
  for (const [kind, game] of Object.entries(hunting.game)) assert.ok((animals.land[kind] || kind === "macaw") && game.life > 0 && game.meat > 0, kind);
  const { Tools, ToolAbilities: { Weapon } } = /** @type {any} */ (globalThis).InselAdventure, weapons = Tools.able(Weapon);
  assert.ok(weapons.length > 1);
  for (const weapon of weapons) {
    assert.ok(up(weapon.settings.speed) && file("models/tools/" + weapon.missile + ".glb"), weapon.tool);
    assert.ok(weapon.missile === weapon.tool || Catalogs.items[weapon.missile], "what flies is the weapon itself or an item");
  }
  assert.ok(hunting.draw.tap < 1 && hunting.draw.click < hunting.draw.full);
  const { rod, worms, trap, dive } = fishing;
  for (const range of [rod.cast.away, ...Object.values(rod.wait), worms.height, worms.moist, worms.chance, trap.depth]) assert.ok(up(range), String(range));
  for (const rule of [rod.chance, trap.seen]) assert.ok(rule.none < rule.most && rule.score > 0);
  assert.ok(rod.chance.most < 1 && dive.chance.most <= 1 && worms.found.at(-1)[1] === 1);
  for (const item of Object.keys(trap.repair)) assert.ok(Catalogs.items[item], item);
});

test("trees grow from the youngest age to the oldest, and what is planted has a name in the catalogue", () => {
  const { Catalogs, PitRules } = globalThis.InselAdventure, { ages, planted } = forestry;
  ages.forEach((age, i) => assert.ok(age.size[0] < age.size[1] && (!i || age.upTo > ages[i - 1].upTo && age.size[0] >= ages[i - 1].size[1]), age.age));
  for (const line of [forestry.trunk, forestry.crown]) line.slice(1).forEach((point, i) => assert.ok(point[0] > line[i][0] && point[1] > line[i][1]));
  for (const [type, fruit] of Object.entries(planted)) {
    assert.ok(Catalogs.items[type] && fruit.sproutDays < fruit.matureDays && fruit.harvest > 0 && fruit.regrowHours > 0, type);
    for (const name of ["plantLabel", "treeLabel", "ownLabel"]) assert.doesNotMatch(PitRules.fruitInfo(type)[name], /^core\./, type);
  }
});

test("digging, needs and sleep: chances stay chances, and sleep has a name for every choice", () => {
  for (const { chance } of [digging.groundwater, digging.clay]) assert.ok(chance[0] > 0 && chance[0] < chance[1] && chance[1] < 1);
  assert.ok(digging.boulder.stones[0] <= digging.boulder.stones[1] && digging.boulder.range[0] < digging.boulder.range[1]);
  const { sleep, day, share } = needs, { of } = globalThis.InselAdventure.Abilities.SleepingPlace;
  assert.ok(day.warm[0] < day.warm[1] && day.warm[1] <= day.season * 4 && day.night[1] < day.night[0]);
  assert.ok(share.needs > 0 && share.needs <= 1 && share.effort > 0 && share.effort <= 1);
  for (const choice of sleep.choices) assert.ok((choice.hour == null) !== (choice.hours == null) && Languages.de.ui.core.sleep[choice.id], choice.id);
  const restIn = (/** @type {string} */ id) => globalThis.InselAdventure.Entities.settings(id, globalThis.InselAdventure.Abilities.House).sleep;
  assert.ok(of("bed").health > of("mat").health );
  assert.ok(restIn("house").stamina > restIn("hut").stamina);
});
