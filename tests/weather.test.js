"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const { WeatherModel, KINDS } = require("../assets/js/weather.js");

test("the same hour of a game always has the same weather", () => {
  const a = new WeatherModel(), b = new WeatherModel();
  b.at(900);   // asked in another order
  for (const h of [0, 13.2, 77.7, 401.5]) assert.deepEqual(a.at(h), b.at(h));
});

test("weather changes gradually", () => {
  const model = new WeatherModel();
  let last = model.at(0);
  for (let h = 0.02; h < 400; h += 0.02) {
    const now = model.at(h);
    for (const key of ["cloud", "rain", "wind", "fog"]) {
      assert.ok(now[key] >= 0 && now[key] <= 1, key + " in range at " + h);
      assert.ok(Math.abs(now[key] - last[key]) < 0.12, key + " jumps at " + h);
    }
    if (now.rain > 0.1) assert.ok(now.cloud > 0.4, "rain needs clouds at " + h);
    last = now;
  }
});

test("all kinds of weather occur and it rains less than a third of the time", () => {
  const model = new WeatherModel(), seen = new Set();
  let rain = 0, n = 0;
  for (let h = 1; h < 24 * 90; h += 0.5, n++) {
    const now = model.at(h);
    seen.add(now.kind);
    if (now.rain > 0.1) rain++;
  }
  assert.equal(seen.size, Object.keys(KINDS).length);
  assert.ok(rain / n > 0.08 && rain / n < 0.33, String(rain / n));
});

test("the ground gets wet in the rain and dries afterwards", () => {
  const model = new WeatherModel();
  assert.equal(model.at(5).wet, 0);
  assert.ok(model.at(14).wet > 0.8);
  assert.ok(model.at(18.5).wet < 0.1);
});
