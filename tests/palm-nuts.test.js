"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const PalmNuts = require("../assets/js/palm-nuts.js");

test("a palm gives its ripe nuts one by one and they grow back", () => {
  const nuts = new PalmNuts();
  assert.equal(nuts.left(7, 2, 100), 2);
  assert.ok(nuts.take(7, 2, 100));
  assert.ok(nuts.take(7, 2, 101));
  assert.equal(nuts.take(7, 2, 102), false, "only green ones left");
  assert.equal(nuts.left(8, 2, 102), 2, "other palms are untouched");
  assert.equal(nuts.left(7, 2, 100.5 + PalmNuts.REGROW_HOURS), 1);
  assert.equal(nuts.left(7, 2, 102 + PalmNuts.REGROW_HOURS), 2);
  assert.equal(nuts.picked.size, 0, "nothing left to remember");
  assert.equal(nuts.left(7, 9, 0), PalmNuts.MOST);
  assert.equal(nuts.left(7, 0, 0), 0);
});

test("picked nuts survive saving, broken entries do not", () => {
  const nuts = new PalmNuts(), copy = new PalmNuts();
  nuts.take(3, 4, 10); nuts.take(3, 4, 11); nuts.take(5, 1, 12);
  copy.restore(JSON.parse(JSON.stringify(nuts.serialize())), 12);
  assert.equal(copy.left(3, 4, 12), 2);
  assert.equal(copy.left(5, 1, 12), 0);
  copy.restore([null, ["x", 20], [-1, 20], [4, "y", null, 1e9], [6]], 12);
  assert.equal(copy.picked.size, 0);
  copy.restore(undefined, 12);
  assert.equal(copy.picked.size, 0);
});
