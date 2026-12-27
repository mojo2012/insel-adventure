"use strict";
/* Caves, trees and ground plants are plain data: no code in them, and every word leads somewhere. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
["core", "data/caves", "data/trees", "data/meadow", "data/planting", "lang/de"].forEach((name) => require("../assets/js/" + name + ".js"));
const Habitat = require("../assets/js/habitat.js");
const { SoftGround } = require("../assets/js/soft-ground.js");
const { GameData, Languages } = globalThis.InselAdventure;
const { caves, trees, meadow, planting } = GameData;
const file = (name) => fs.existsSync(path.join(__dirname, "../assets", name));

test("caves, trees and plants are plain JSON, no code in them", () => {
  for (const data of [caves, trees, meadow, planting]) assert.deepEqual(JSON.parse(JSON.stringify(data)), data);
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
