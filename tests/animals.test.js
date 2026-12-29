"use strict";
/* The classes of assets/js/animals/ and the herds made of them. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { island, kindsWith, Animals, Abilities: A } = require("./animal-kit.js");
const IA = /** @type {any} */ (globalThis).InselAdventure, JS = path.join(__dirname, "../assets/js");
const all = /** @type {any[]} */ (Animals.all());

test("every animal has its texts in every language, a place to live and somebody who moves it", () => {
  const homes = [A.LivesOnLand, A.LivesInSea, A.HasOwnPlace], minds = [A.Roams, A.Swims, A.Circles];
  for (const Kind of all) {
    for (const [name, language] of Object.entries(IA.Languages)) {
      for (const text of ["label", ...Animals.texts(Kind)]) assert.ok(language.animals[Kind.id][text], `${name}.animals.${Kind.id} has no "${text}"`);
      assert.deepEqual(Object.keys(language.animals).sort(), all.map((one) => one.id).sort(), name);
    }
    for (const group of [homes, minds]) assert.equal(group.filter((Skill) => Animals.ability(Kind.id, Skill)).length, 1, Kind.id);
    assert.ok(Animals.ability(Kind.id, A.Herd), Kind.id + " needs a Herd, which says how many come");
    const mind = Animals.settings(Kind.id, A.Roams), herd = Animals.settings(Kind.id, A.Herd);
    assert.ok(herd.count[0] <= herd.count[1] && (!mind || mind.flee < mind.notice && mind.walk < mind.run), Kind.id);
  }
});

test("herds with places of their own have marks of their own in the save game", () => {
  const marks = kindsWith(A.HasOwnPlace).map((kind) => Animals.settings(kind, A.HasOwnPlace).mark);
  assert.equal(new Set(marks.concat("l", "s", "home")).size, marks.length + 3);
  /* Hunted herds are saved by these. */
  assert.deepEqual(["macaw", "horse"].map((kind) => Animals.settings(kind, A.HasOwnPlace).mark), ["b", "h"]);
});

test("the shares of the coats add up", () => {
  for (const kind of kindsWith(A.Coats)) {
    const { coats } = Animals.settings(kind, A.Coats);
    assert.ok(Math.abs(coats.reduce((/** @type {number} */ sum, /** @type {any} */ coat) => sum + coat.share, 0) - 1) < 1e-9, kind);
  }
});

test("no other file asks for an animal by its name", () => {
  const names = all.map((Kind) => Kind.id).join("|"), asks = new RegExp(`(kind|id|animal)\\s*[!=]==?\\s*"(${names})"|"(${names})"\\s*[!=]==?`);
  for (const file of fs.readdirSync(JS)) if (file.endsWith(".js")) assert.doesNotMatch(fs.readFileSync(path.join(JS, file), "utf8"), asks, file);
  for (const file of fs.readdirSync(path.join(JS, "abilities"))) assert.doesNotMatch(fs.readFileSync(path.join(JS, "abilities", file), "utf8"), asks, file);
});

test("a herd lives, takes fright together, and the dead stay lying or go", () => {
  const heard = /** @type {number[]} */ ([]);
  const wild = island({ homes: [{ kind: "deer", x: 0, z: 0, count: 4 }, { kind: "macaw", x: 5, z: 0, count: 3 }, { kind: "shark", x: 0, z: 9, count: 1 }], depth: () => 12, play: (/** @type {any} */ _notes, /** @type {number} */ away) => heard.push(away) });
  wild.populate(0, 0, true);
  const player = { x: 90, y: 14, z: 0, speed: 0, swimming: false, noise: 1 };
  for (let i = 0; i < 100; i++) wild.update(0.05, i / 20, player);
  const deer = wild.herds.home0.list;
  assert.equal(deer.length, 4);
  heard.length = 0;
  wild.update(0.05, 6, { ...player, x: deer[0].x + 1, z: deer[0].z, speed: 3 });
  assert.ok(deer.every((/** @type {any} */ a) => a.state === "flee"), "one runs, all run");
  assert.ok(heard.length >= 1);
  wild.fell(deer[1]);
  const at = deer[1].x;
  for (let i = 0; i < 40; i++) wild.update(0.05, 7 + i / 20, { ...player, x: at + 5 });
  assert.equal(deer[1].x, at);
  assert.equal(deer[1].get(A.LeavesCarcass).fallen, 1);
  wild.remove(deer[1]);
  assert.equal(deer.length, 3);
  /* A bird that was hit is gone at once and nothing asks for its body. */
  const birds = wild.herds.home1.list;
  wild.remove(birds[0]);
  wild.update(0.05, 9, player);
  assert.equal(birds.length, 2);
});

test("hunted animals are missing in their herd", () => {
  const wild = island({ homes: [{ kind: "deer", x: 0, z: 0, count: 4 }], missing: (/** @type {string} */ key) => key === "home0" ? 3 : 0 });
  wild.populate(0, 0, true);
  assert.equal(wild.herds.home0.list.length, 1);
});
