/**
 * Insel Adventure - weather, light and sky of the moment.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(THREE, game) {
        const {
            reducedMotion, terrain, waterLevelAt, groundH, scene, camera, atmosphere, windTime, windForce, places, S, parts, home, sfx, isNight,
            absHours
        } = game;

        /* ================= Day / night ================= */
        /* ================= Weather ================= */
        const weatherModel = new InselAdventure.WeatherModel();
        let weatherNow = weatherModel.at(0), forced = null;   // for testing: a kind of weather that stays
        const weatherView = InselAdventure.Weather.create(THREE, {
            quality: atmosphere.quality, ground: groundH, water: waterLevelAt,
            height: function () {
                return atmosphere.drawnHeight;
            },
            thunder: function (delay, strength) {
                sfx.thunder(delay, strength);
            }
        });
        scene.add(weatherView.group);
        const rainLight = new THREE.Color();
        const windDir = { x: 0.92, z: 0.39 };
        let gustClock = 0;   // where the wind blows, like the rain
        function updateWeather(dt) {
            weatherNow = forced ? InselAdventure.WeatherModel.still(forced, absHours()) : weatherModel.at(absHours());
            /* Rain everywhere, snow only up where snow already lies on the
               peak; the bare volcano keeps its rain. */
            const volcano = terrain.volcano;
            weatherNow.snow = InselAdventure.PrecipitationRules.snowShare(
                groundH(S.px, S.pz), terrain.config.heightScale,
                { distance: Math.hypot(S.px - volcano.x, S.pz - volcano.z), radius: volcano.r });
            weatherNow.label = InselAdventure.PrecipitationRules.label(weatherNow);
            if (S.mode === "playing") {
                gustClock += dt;
            }
            weatherNow.gust = InselAdventure.WindRules.gust(weatherNow, gustClock);
            if (!weatherNow.storm) {
                S.announced.wind = false;
            }
            const wind = weatherNow.wind, blow = wind + weatherNow.gust * 0.6, hut = home.playerInHut();
            weatherNow.blow = blow;
            windTime.value += dt * (0.75 + blow * 1.1);
            windForce.value = 0.55 + blow * 1.9;
            rainLight.copy(atmosphere.hemi.color).multiplyScalar(0.32 + atmosphere.hemi.intensity * 0.42);
            const room = !hut && places.inside(S.px, S.pz, S.py);
            let cover = null;
            if (room && room.place) {
                const rock = room.field.bounds, half = -rock.z0 / 2 + 0.5, mid = room.field.toWorld(0, -half);
                cover = { x: mid.x, z: mid.z, rot: room.place.rot, w: Math.max(rock.x1, -rock.x0), d: half, top: room.place.h + rock.y1 };
            } else if (room) {
                cover = parts.dryBox(S.px, S.pz, S.py) || { x: S.px, z: S.pz, rot: 0, w: 3, d: 3, top: room.roof + 2.5 };
            }
            weatherView.update(dt, weatherNow, camera, rainLight, cover || hut && hut.dryBox());
            weatherNow.flash = reducedMotion ? 0 : weatherView.flash;
            atmosphere.weather = weatherNow;
            if (game.weatherSound) {
                const t = game.AC.currentTime, inside = room && room.place ? 0.05 + 0.3 * places.daylight() : hut || room || S.diving ? 0.35 : 1;
                game.weatherSound.rain.gain.setTargetAtTime(S.mode === "playing" ? weatherNow.rain * (1 - weatherNow.snow * 0.85) * 0.34 * inside : 0, t, 0.6);
                game.weatherSound.tone.frequency.setTargetAtTime(hut || room ? 900 : S.diving ? 260 : 5200, t, 0.3);
                game.weatherSound.wind.gain.setTargetAtTime(S.mode === "playing" ? Math.max(0, blow - 0.3) * 0.34 * inside : 0, t, 0.5);
            }
        }

        let skyFrame = 0, canopyHere = 0;
        function updateSky() {
            if (terrain.forestMaskAt && !((skyFrame = (skyFrame + 1) % 20))) {
                canopyHere = S.diving ? 0 : terrain.forestMaskAt(S.px, S.pz);
            }
            atmosphere.canopy += (canopyHere - atmosphere.canopy) * 0.02;
            atmosphere.update(S.hour, S.px, S.py, S.pz, camera, performance.now() / 1000);
            game.starPoints.position.copy(camera.position);
            game.starMat.opacity = Math.max(0, atmosphere.night * 1.4 - 0.5) * (1 - weatherNow.cloud);
            if (game.lighthouseBeam) {
                game.lighthouseBeam.visible = isNight();
                game.lighthouseBeam.rotation.y = performance.now() * 0.00035;
                game.lighthouseLamp.material.emissive.setHex(isNight() ? 0xfff3c0 : 0xffe9a8);
            }
        }

        return {
            get weatherNow() {
                return weatherNow;
            }, get forced() {
                return forced;
            }, set forced(kind) {
                forced = kind;
            }, weatherView, windDir, updateWeather, get canopyHere() {
                return canopyHere;
            }, updateSky
        };
    }

    InselAdventure.WeatherSky = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.WeatherSky;
    }
})(typeof window !== "undefined" ? window : globalThis);
