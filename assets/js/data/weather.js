/**
 * Insel Adventure - data: the weather, its seasons, wind, snow, rain and lightning.
 *
 * Which weather follows is found from the clock alone (weather.js), so nothing is saved: whoever changes
 * the tables changes the weather of all games. Hours of the game, metres, seconds. [from, to] is a range;
 * shares and chances run from 0 to 1. How rain and snow are drawn drop by drop stays with the shaders.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.weather = {
        /* cloud: cover of the sky; rain and fog: 0 to 1; wind: 0.15 breeze, 1 gale; label: its name in assets/js/lang/. */
        kinds: {
            clear: { cloud: 0.00, rain: 0.00, wind: 0.18, fog: 0.00, storm: 0, label: "weather.clear" },
            fair: { cloud: 0.25, rain: 0.00, wind: 0.30, fog: 0.00, storm: 0, label: "weather.partlyCloudy" },
            overcast: { cloud: 0.85, rain: 0.00, wind: 0.42, fog: 0.15, storm: 0, label: "weather.overcast" },
            mist: { cloud: 0.55, rain: 0.00, wind: 0.08, fog: 1.00, storm: 0, label: "weather.fog" },
            drizzle: { cloud: 0.90, rain: 0.30, wind: 0.35, fog: 0.35, storm: 0, label: "weather.drizzle" },
            rain: { cloud: 1.00, rain: 0.70, wind: 0.55, fog: 0.40, storm: 0, label: "weather.rain" },
            storm: { cloud: 1.00, rain: 1.00, wind: 1.00, fog: 0.45, storm: 1, label: "weather.thunderstorm" }
        },
        lasts: 3,                // hours of one weather, a part of 24
        /* The first two days show it all once: a fine morning and rain after noon, a thunderstorm on the second afternoon. */
        first: ["clear", "clear", "fair", "overcast", "rain", "fair", "clear", "clear",
            "fair", "clear", "fair", "fair", "overcast", "storm", "rain", "overcast"],

        seasonDays: 15,
        /* One year, day 1 is in the first season. next: what may follow what, so that a storm never comes out of a blue
           sky; named twice it is twice as likely. Fine weather is the rule everywhere. fog: { hour: chance } that a dry
           weather beginning then is mist instead; lingers: the same, but only after mist. */
        seasons: [
            { name: "spring", fog: { 6: 0.35 }, lingers: {}, next: {
                clear: ["clear", "clear", "fair", "fair", "fair"],
                fair: ["clear", "clear", "fair", "fair", "fair", "overcast"],
                overcast: ["fair", "drizzle", "rain", "rain"],
                mist: ["clear", "fair", "fair"],
                drizzle: ["fair", "overcast", "rain", "rain"],
                rain: ["drizzle", "overcast", "fair", "fair", "storm"],
                storm: ["rain", "drizzle", "fair", "fair"]
            } },
            /* The driest, and when it breaks it thunders. */
            { name: "summer", fog: { 6: 0.15 }, lingers: {}, next: {
                clear: ["clear", "clear", "clear", "fair", "fair"],
                fair: ["clear", "clear", "clear", "fair", "fair", "overcast"],
                overcast: ["fair", "fair", "drizzle", "storm", "storm"],
                mist: ["clear", "clear", "fair"],
                drizzle: ["fair", "fair", "overcast", "rain"],
                rain: ["drizzle", "fair", "fair", "storm"],
                storm: ["rain", "drizzle", "fair", "fair", "fair"]
            } },
            /* Fog, also in the evening, and grey skies, rain in between. */
            { name: "autumn", fog: { 3: 0.3, 6: 0.65, 18: 0.25, 21: 0.25 }, lingers: { 9: 0.3 }, next: {
                clear: ["clear", "fair", "fair", "fair"],
                fair: ["clear", "fair", "fair", "overcast", "overcast"],
                overcast: ["fair", "overcast", "drizzle", "rain"],
                mist: ["mist", "clear", "clear", "fair", "overcast"],
                drizzle: ["fair", "overcast", "overcast", "rain"],
                rain: ["drizzle", "overcast", "fair", "storm"],
                storm: ["rain", "drizzle", "overcast"]
            } },
            /* The wet season, and it rains: snow stays on the peak. */
            { name: "winter", fog: { 6: 0.3 }, lingers: {}, next: {
                clear: ["clear", "fair", "fair"],
                fair: ["clear", "fair", "overcast", "overcast"],
                overcast: ["fair", "drizzle", "drizzle", "rain", "rain"],
                mist: ["overcast", "fair", "drizzle"],
                drizzle: ["overcast", "rain", "rain", "fair"],
                rain: ["drizzle", "overcast", "fair", "fair"],
                storm: ["rain", "drizzle", "overcast"]
            } }
        ],

        /* Hours after the new weather began in which it takes over. early: wind, clouds before rain, rain that stops;
           late: fog, storm, rain that comes; clearing: clouds that go. */
        change: { early: [0, 0.49], late: [0.28, 0.7], clearing: [0, 1.12] },
        /* The ground. back: hours of rain that count, looked at every so many hours; from: this much rain wets at all;
           soaks, dries: share for each hour. */
        wet: { back: 3, every: 0.25, from: 0.05, soaks: 6, dries: 0.5 },
        /* Metres in which rain turns to snow, where the ground turns white, too. ash: the volcano has none, in shares of its radius. */
        snow: { height: [150, 190], ash: [0.92, 1.05] },
        /* It is called snowfall from this much rain and share of snow on, a blizzard from this much storm on. */
        snowfall: { rain: 0.1, snow: 0.5, storm: 0.4 },

        /* What a gale does to someone on foot. storm: where gusts begin and are full; swell: how far a gust has to swell to be
           felt and to be full; woods: share a dense forest keeps off; swimming: share that is left in the water. */
        wind: {
            storm: [0.4, 0.9], swell: [0.35, 0.95], flutter: 0.12, woods: 0.7, swimming: 0.5,
            /* Share of the pace lost against the wind and won with it. */
            pace: { against: 0.42, with: 0.18 },
            /* Metres per second it shoves; standing firm only from this strength on. */
            drift: { walking: 1.1, standing: 0.5, from: 0.6 }
        },

        /* What is seen around the camera, by quality of the graphics. box: metres across and high in which drops and flakes fall. */
        view: {
            box: [36, 22], drops: { low: 1400, medium: 5500, high: 9000 }, flakes: { low: 900, medium: 3200, high: 5000 },
            /* Drops bursting on the ground and rings on water. away: metres; lasts: seconds; size: metres. */
            hits: { low: 90, medium: 260, high: 420 }, away: [2, 19], splash: { lasts: 0.2, size: [0.05, 0.10] }, ring: { lasts: 0.55, size: [0.10, 0.22] },
            /* How far the wind drives the rain, metres per second east and south: [in a calm, more in a gale]; gust: share of a gust on top. */
            blow: { east: [1.2, 5.2], south: [0.4, 2.2], gust: 0.7 }
        },
        /* storm: from here on; every: seconds between two strokes; close: chance that it strikes near, away: metres then, far: metres
           otherwise; seen: chance that it is in front of the camera, aside: radians across there; high: metres; joint: metres
           between two bends, aimed: when it strikes a certain spot; sound: metres per second. */
        lightning: {
            storm: 0.4, every: [5, 18], close: 0.25, away: [160, 460], far: [550, 2050], seen: 0.7, aside: 1.1, high: 620, joint: 26, aimed: 7, sound: 343
        }
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
