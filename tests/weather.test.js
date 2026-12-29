"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const { WeatherModel, WindRules, PrecipitationRules, KINDS } = require("../assets/js/weather.js");

test("the same hour of a game always has the same weather", () => {
    const a = new WeatherModel(), b = new WeatherModel();
    b.at(900);   // asked in another order
    for (const h of [0, 13.2, 77.7, 401.5]) {
        assert.deepEqual(a.at(h), b.at(h));
    }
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
        if (now.rain > 0.1) {
            assert.ok(now.cloud > 0.4, "rain needs clouds at " + h);
        }
        last = now;
    }
});

test("all kinds of weather occur and it rains less than a third of the time", () => {
    const model = new WeatherModel(), seen = new Set();
    let rain = 0, n = 0;
    for (let h = 1; h < 24 * 90; h += 0.5, n++) {
        const now = model.at(h);
        seen.add(now.kind);
        if (now.rain > 0.1) {
            rain++;
        }
    }
    assert.equal(seen.size, Object.keys(KINDS).length);
    assert.ok(rain / n > 0.08 && rain / n < 0.33, String(rain / n));
});

test("seasons steer the weather: fine days rule, autumn fogs, winter rains", () => {
    const model = new WeatherModel();
    const seasons = [0, 1, 2, 3].map(() => ({ n: 0, rain: 0, fine: 0, mist: 0, fog: 0 }));
    // Ten years of hourly sky (no wetness: sky() is the cheap half).
    for (let h = 0; h < 24 * 60 * 10; h++) {
        const now = model.sky(h), s = seasons[now.season];
        s.n++;
        if (now.rain > 0.1) {
            s.rain++;
        }
        if (now.kind === "clear" || now.kind === "fair") {
            s.fine++;
        }
        if (now.kind === "mist") {
            s.mist++;
        }
        s.fog += now.fog;
    }
    const share = (s, key) => s[key] / s.n;
    const [spring, summer, autumn, winter] = seasons;
    const all = seasons.reduce((a, s) => ({ n: a.n + s.n, rain: a.rain + s.rain, fine: a.fine + s.fine }), { n: 0, rain: 0, fine: 0 });
    // Generally less rain and more fine days than the old weather
    // (which rained about 30% of the time and was fine about 48%).
    assert.ok(share(all, "rain") < 0.22, "overall rain " + share(all, "rain"));
    assert.ok(share(all, "fine") > 0.55, "overall fine " + share(all, "fine"));
    // Summer is the driest, winter the wettest season.
    assert.ok(share(summer, "rain") < share(spring, "rain"), "summer drier than spring");
    assert.ok(share(summer, "rain") < 0.12, "summer rain " + share(summer, "rain"));
    assert.ok(share(winter, "rain") > share(autumn, "rain"), "winter wetter than autumn");
    assert.ok(share(winter, "rain") > 0.22, "winter rain " + share(winter, "rain"));
    // Autumn is the fog season, by a wide margin.
    assert.ok(share(autumn, "mist") > 0.12, "autumn mist " + share(autumn, "mist"));
    for (const other of [spring, summer, winter]) {
        assert.ok(share(autumn, "mist") > 3 * share(other, "mist"),
            "autumn mist " + share(autumn, "mist") + " vs " + share(other, "mist"));
        assert.ok(share(autumn, "fog") > share(other, "fog"), "autumn fog densest");
    }
});

test("snow falls only up where snow already lies, never in the lowland", () => {
    const snow = PrecipitationRules.snowShare;
    // Lowland and hills: rain, in every season (the share knows no season).
    assert.equal(snow(2, 1, null), 0);
    assert.equal(snow(80, 1, null), 0);
    assert.equal(snow(150, 1, null), 0);
    // The peak, where the ground is already white: snow.
    assert.equal(snow(190, 1, null), 1);
    assert.equal(snow(230, 1, null), 1);
    assert.ok(Math.abs(snow(170, 1, null) - 0.5) < 1e-9, "halfway up it mixes");
    // The bare volcano summit is as high as the peak but keeps its rain.
    const volcano = { distance: 0, radius: 560 };
    assert.equal(snow(230, 1, volcano), 0);
    assert.equal(snow(230, 1, { distance: 900, radius: 560 }), 1);
    // The snow line scales with the island's height scale.
    assert.ok(Math.abs(snow(340, 2, null) - 0.5) < 1e-9);
    assert.equal(snow(300, 2, null), 0);
    // And the HUD says so.
    assert.equal(PrecipitationRules.label({ rain: 0.7, snow: 1, storm: 0, label: "Regen" }), "Schneefall");
    assert.equal(PrecipitationRules.label({ rain: 1, snow: 1, storm: 1, label: "Gewitter" }), "Schneesturm");
    assert.equal(PrecipitationRules.label({ rain: 0.7, snow: 0, storm: 0, label: "Regen" }), "Regen");
    assert.equal(PrecipitationRules.label({ rain: 0, snow: 1, storm: 0, label: "Heiter" }), "Heiter");
});

test("the ground gets wet in the rain and dries afterwards", () => {
    const model = new WeatherModel();
    assert.equal(model.at(5).wet, 0);
    assert.ok(model.at(14).wet > 0.8);
    assert.ok(model.at(18.5).wet < 0.1);
});

test("a thunderstorm comes on the second afternoon, not out of a blue sky", () => {
    const model = new WeatherModel();
    for (let h = 0; h < 38; h += 0.5) {
        assert.ok(model.at(h).storm < 0.4, "too early at " + h);
    }
    assert.equal(model.at(40.5).kind, "storm");
    assert.ok(model.at(38).cloud > 0.8);
});

test("only a thunderstorm has gusts, with lulls between them", () => {
    let most = 0, lulls = 0;
    for (let t = 0; t < 300; t += 0.25) {
        assert.equal(WindRules.gust(KINDS.rain, t), 0);
        const g = WindRules.gust(KINDS.storm, t);
        assert.ok(g >= 0 && g <= 1);
        assert.ok(Math.abs(WindRules.gust(KINDS.storm, t + 0.016) - g) < 0.05, "jumps at " + t);
        most = Math.max(most, g);
        if (g < 0.1) {
            lulls++;
        }
    }
    assert.ok(most > 0.9);
    assert.ok(lulls > 200 && lulls < 900, String(lulls));
});

test("wind holds back, pushes on and spares whoever has shelter", () => {
    assert.ok(WindRules.pace(1, -1) < 0.7 && WindRules.pace(1, -1) > 0.4);
    assert.ok(WindRules.pace(1, 1) > 1.1);
    assert.equal(WindRules.pace(1, 0), 1);
    assert.equal(WindRules.exposure({ inside: true, woods: 0 }), 0);
    assert.ok(WindRules.exposure({ woods: 1 }) < 0.4);
    assert.equal(WindRules.drift(0.5, false), 0);
    assert.ok(WindRules.drift(1, true) > WindRules.drift(1, false));
});

test("a gust shoves on the flat and downhill, but never uphill", () => {
    const east = { x: 1, z: 0 };
    // Flat ground and no gradient at all: the full shove.
    assert.deepEqual(WindRules.shove(0.5, east, { x: 0, z: 0 }), { x: 0.5, z: 0 });
    assert.deepEqual(WindRules.shove(0.5, east, null), { x: 0.5, z: 0 });
    // Downhill (the ground falls towards +x): the full shove.
    assert.deepEqual(WindRules.shove(0.5, east, { x: -0.8, z: 0 }), { x: 0.5, z: 0 });
    // Straight uphill: nobody moves, however gentle the slope.
    assert.deepEqual(WindRules.shove(0.5, east, { x: 0.8, z: 0 }), { x: 0, z: 0 });
    assert.deepEqual(WindRules.shove(0.5, east, { x: 0.01, z: 0 }), { x: 0, z: 0 });
    // Along the contour: the full shove.
    assert.deepEqual(WindRules.shove(0.5, { x: 0, z: 1 }, { x: 0.8, z: 0 }), { x: 0, z: 0.5 });
    // Diagonal against the hill: only the contour share remains.
    const diagonal = WindRules.shove(1, { x: 0.8, z: 0.6 }, { x: 2, z: 0 });
    assert.ok(Math.abs(diagonal.x) < 1e-12 && Math.abs(diagonal.z - 0.6) < 1e-12, JSON.stringify(diagonal));
    // Whatever the slope and wind, the shove never gains height.
    for (let a = 0; a < Math.PI * 2; a += 0.13) {
        for (let b = 0; b < Math.PI * 2; b += 0.29) {
            const gradient = { x: Math.cos(a) * 1.7, z: Math.sin(a) * 1.7 };
            const push = WindRules.shove(0.5, { x: Math.cos(b), z: Math.sin(b) }, gradient);
            assert.ok(push.x * gradient.x + push.z * gradient.z <= 1e-12,
                "uphill at wind " + b + ", slope " + a + ": " + JSON.stringify(push));
            assert.ok(Math.hypot(push.x, push.z) <= 0.5 + 1e-12, "shove grows at " + a + "/" + b);
        }
    }
});
