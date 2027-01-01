/**
 * Insel Adventure - what moves by itself: bushes, shaken trees, flames, flags, doors, regrowth.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(game) {
        const {
            camera, atmosphere, waterLook, songbirds, writeEntry, updateButterflies, lava, lavaContact, windDir, seaLife, pondLife, forage, nodes, setNodeScale,
            seaRocks, riverLook, S, parts, wildlife, noiseBurst, crafting, apples, absHours, input, weatherView, updateWeather
        } = game;

        /* A bush the player pushes through shakes and rustles. */
        const shakingBushes = new Set();
        let rustleTimer = 0;
        function brushBush(bush, depth, dt) {
            bush.shake = Math.max(bush.shake || 0, 0.35 + 0.65 * depth);
            if (bush.entry) {
                shakingBushes.add(bush);
            }
            rustleTimer -= dt;
            if (rustleTimer <= 0) {
                rustleTimer = 0.20 + Math.random() * 0.16;
                noiseBurst(0.10 + Math.random() * 0.08, 2600 + Math.random() * 1400, 0.05 + 0.09 * depth);
            }
        }
        function updateBushes(dt, tNow) {
            shakingBushes.forEach(function (bush) {
                bush.shake = Math.max(0, bush.shake - dt * 2.2);
                const e = bush.entry, away = Math.atan2(e.x - S.px, e.z - S.pz);
                const push = bush.shake * e.sx * (0.10 + 0.05 * Math.sin(tNow * 23 + e.x));
                e.ox = Math.sin(away) * push; e.oz = Math.cos(away) * push;
                if (e.mesh) {
                    writeEntry(e, 1);
                }
                if (!bush.shake) {
                    shakingBushes.delete(bush);
                }
            });
        }

        /** Water, lava, weather, plants and animals: alive in the menu too. */
        function animateWorld(dt, tNow) {
            waterLook.update(tNow, atmosphere);
            riverLook.wind.value.copy(weatherView.uniforms.uWind.value);
            game.riverView.update(tNow, camera, atmosphere.drawnHeight);
            lava.clock.value = tNow;
            if (game.volcanoSmoke) {
                game.volcanoSmoke.value = game.volcanoEmbers.value = tNow;
            }
            songbirds.fly(tNow, S);
            updateWeather(dt);
            const eye = camera.position;
            lavaContact.update(dt, {
                x: eye.x, y: eye.y, z: eye.z, night: atmosphere.night || 0,
                wind: game.weatherNow.wind, windDir: windDir, rain: game.weatherNow.rain, listening: S.mode === "playing"
            });
            seaRocks.userData.update(tNow);
            updateButterflies(dt, tNow);
            seaLife.setNowHours(absHours());
            forage.setNowHours(absHours());
            forage.update(dt, tNow, { x: S.px, z: S.pz });
            seaLife.update(dt, tNow, {
                x: S.px, y: S.py, z: S.pz, face: S.face,
                swimming: S.swimming, diving: S.diving
            });
            pondLife.update(dt, { x: S.px, z: S.pz, speed: S.speedNow, noise: input.stance.noise }, S.hour, absHours());
            wildlife.update(dt, tNow, {
                x: S.px, y: S.py, z: S.pz, speed: S.speedNow, swimming: S.swimming,
                /* Tall grass hides whoever keeps low in it. */
                noise: input.stance.noise * (input.stance.low > 0.8 && game.grassHold > 0.3 ? 0.65 : 1),
                /* Where the wind blows to and how strong, for the scent it carries. */
                wind: { x: windDir.x, z: windDir.z, strength: game.weatherNow.wind }
            });
        }
        const shakingTrees = new Set(), shakingBoulders = new Set();
        /** Trees shake briefly after an axe hit. */
        function shakeTrees(dt, tNow) {
            shakingTrees.forEach(function (shTree) {
                if (!shTree.shake || shTree.felled) {
                    shakingTrees.delete(shTree); return;
                }
                /* An axe hit shudders briefly; a shaken apple tree (shakeAmp)
                   sways longer and stronger, crown and apples most, trunk least,
                   so the whole tree moves as one piece. */
                const amp = shTree.shakeAmp || 1;
                shTree.shake = Math.max(0, shTree.shake - dt * (amp > 1 ? 1.5 : 2.4));
                const sway = Math.min(1, shTree.shake) * amp;
                const shakeOff = Math.sin(tNow * 34 + shTree.id) * 0.055 * shTree.s * sway;
                const shakeOffZ = Math.cos(tNow * 29 + shTree.id * 1.7) * 0.04 * shTree.s * sway;
                shTree.entries.forEach(function (e) {
                    if (InselAdventure.TreeSpecies.FOOT_PARTS[e.part]) {
                        return;
                    }
                    const part = e.part === "trunk" || e.part === "palmTrunk" ? 0.35
                        : e.part === "branch" ? 0.7 : 1;
                    e.ox = shakeOff * part;
                    e.oz = shakeOffZ * part;
                    if (e.mesh) {
                        writeEntry(e, 1);
                    }
                });
                if (shTree.shake === 0) {
                    shTree.shakeAmp = 0;
                    shTree.entries.forEach(function (e) {
                        e.ox = 0; e.oz = 0;
                        if (e.mesh) {
                            writeEntry(e, 1);
                        }
                    });
                    shakingTrees.delete(shTree);
                }
            });
            /* A shaken planted apple tree sways around its root. */
            apples.shakingHoles.forEach(function (/** @type {any} */ growth) {
                if (!growth.shake || !growth.model) {
                    if (growth.model) {
                        growth.model.rotation.set(0, 0, 0);
                    }
                    apples.shakingHoles.delete(growth);
                    return;
                }
                growth.shake = Math.max(0, growth.shake - dt * 1.5);
                const sway = Math.min(1, growth.shake);
                growth.model.rotation.z = Math.sin(tNow * 30 + growth.entity.x) * 0.035 * sway;
                growth.model.rotation.x = Math.cos(tNow * 26 + growth.entity.z) * 0.025 * sway;
                if (growth.shake === 0) {
                    growth.model.rotation.set(0, 0, 0);
                    apples.shakingHoles.delete(growth);
                }
            });
        }
        /** Cooking; boulders shudder after a hammer hit. */
        function animateBuildings(dt, tNow) {
            /* Boulders shudder briefly after a hammer hit. */
            shakingBoulders.forEach(function (b) {
                if (!b.shake) {
                    shakingBoulders.delete(b); return;
                }
                b.shake = Math.max(0, b.shake - dt * 3.2);
                const off = Math.sin(tNow * 46 + b.id) * 0.05 * b.shake;
                b.main.position.x = off;
                b.main.rotation.z = off * 0.35;
                if (b.shake === 0) {
                    b.main.position.x = 0; b.main.rotation.z = 0;
                }
            });
            crafting.updateCooking(dt);
        }
        /** Gathered things grow back after a while. */
        let regrowWait = 0;
        function regrowNodes(dt) {
            regrowWait += dt;
            if (regrowWait < 0.5) {
                return;
            }
            dt = regrowWait; regrowWait = 0;
            nodes.forEach(function (n) {
                if (n.available || n.gone || n.tree && (n.tree.felled || n.tree.removed)) {
                    return;
                }
                n.timer -= dt;
                /* Nothing grows through the floor of a house. */
                if (n.timer <= 0 && parts.near(n.x, n.z, 0.4)) {
                    n.timer = 60;
                } else if (n.timer <= 0) {
                    n.available = true;
                    setNodeScale(n, 1);
                }
            });
        }

        return {
            brushBush, updateBushes, animateWorld, shakingTrees, shakingBoulders, shakeTrees, animateBuildings, regrowNodes
        };
    }

    InselAdventure.WorldMotion = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.WorldMotion;
    }
})(typeof window !== "undefined" ? window : globalThis);
