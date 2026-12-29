/**
 * Insel Adventure - the animals of this island: where they live, drink and may walk.
 *
 * Which kinds there are and what they do is in animals/, how herds come and go in wildlife.js.
 * Here is what they find on this island: ground, water, meadows, places to drink.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(THREE, game) {
        const {
            scene, models, S, terrain, groundH, instancing, forestStreamer, rockNear, places, cliffs, quality
        } = game;

        /** A sound of an animal, see NOTES in animal.js: softer from afar. @param {any[]} notes @param {number} distance metres */
        function play(notes, distance) {
            if (S.mode !== "playing" || distance >= 70) {
                return;
            }
            const near = Math.pow(1 - distance / 70, 1.6);
            function sound(/** @type {any} */ note) {
                if (note.shape === "noise") {
                    game.sound.noiseBurst(note.seconds, note.hz, note.loud * near);
                } else {
                    game.sound.tone(note.hz, note.seconds, note.shape, note.to || note.hz, note.loud * near);
                }
            }
            notes.forEach(function (note) {
                if (note.at) {
                    setTimeout(sound, note.at * 1000, note);
                } else {
                    sound(note);
                }
            });
        }
        const hunt = new InselAdventure.Hunt(), FillsWater = InselAdventure.SiteAbilities.FillsWater, hulls = terrain.places.able(FillsWater);
        const wildlife = InselAdventure.Wildlife.create(THREE, {
            models,
            ground: groundH,
            depth: function (x, z) {
                if (hulls.some(function (/** @type {any} */ hull) {
                    return hull.get(FillsWater).fills(x, z);
                }) || instancing.rockWithin(x, z, 1.4)) {
                    return 0;
                }
                return terrain.waterDepthAt(x, z);
            },
            spot: function (x, z) {
                const river = terrain.riverInfo(x, z);
                return {
                    height: groundH(x, z), slope: terrain.slopeAt(x, z), shore: terrain.shoreDistance(x, z), forest: terrain.forestMaskAt(x, z),
                    water: terrain.waterDepthAt(x, z) > 0.05,
                    /* Metres from the river bank, and how damp the ground is: together
                       they say whether a meadow suits a horse herd. */
                    river: river && !river.dry ? Math.max(0, river.dist - 6 * river.width) : 999,
                    moisture: terrain.moistureAt(x, z)
                };
            },
            /* The place at the bank where a herd drinks: shallow edge, gentle
               ground, no rock in the way, facing the deeper water. */
            drinkSpot: function (pasture) {
                let /** @type {any} */ best = null, bestScore = Infinity;
                /* Shallow and gentle first; if the bank offers nothing like that, a
                   second, wider pass takes deeper water further away, so a meadow
                   does not stay without its herd over a steep bank. */
                for (let pass = 0; pass < 2 && !best; pass++) {
                    const mostRing = pass ? 135 : 100, mostDepth = pass ? 0.55 : 0.30, leastGround = pass ? 0.15 : 0.4;
                    for (let ring = 6; ring <= mostRing; ring += 5) {
                        for (let i = 0; i < 28; i++) {
                            const a = i / 28 * Math.PI * 2 + ring * 0.37, x = pasture.x + Math.cos(a) * ring, z = pasture.z + Math.sin(a) * ring;
                            const depth = terrain.waterDepthAt(x, z);
                            if (depth < 0.02 || depth > mostDepth || groundH(x, z) < leastGround) {
                                continue;
                            }
                            const slope = terrain.slopeAt(x, z);
                            if (slope > 0.55 || rockNear(x, z, 0.9)) {
                                continue;
                            }
                            const score = ring + depth * 45 + slope * 22;
                            if (score < bestScore) {
                                bestScore = score; best = { x: x, z: z, depth: depth, face: 0 };
                            }
                        }
                        if (best && ring > bestScore + 12) {
                            break;
                        }
                    }
                }
                if (!best) {
                    return null;
                }
                const gx = terrain.waterDepthAt(best.x + 2.5, best.z) - terrain.waterDepthAt(best.x - 2.5, best.z);
                const gz = terrain.waterDepthAt(best.x, best.z + 2.5) - terrain.waterDepthAt(best.x, best.z - 2.5);
                best.face = Math.atan2(gx, gz);
                return best;
            },
            /** @param {any} noted the ability Noted */
            onSee: function (noted) {
                if (S.mode !== "playing") {
                    return;
                }
                game.logbook.reached(noted.settings.milestone);
                game.hud.toast(noted.says("seen"));
            },
            /* needs: { radius, slope } */
            passable: function (x, z, animal, needs) {
                let free = true;
                const h = groundH(x, z);
                if (h < 0.5 || terrain.waterDepthAt(x, z) > 0.25 || terrain.slopeAt(x, z) > needs.slope && Math.abs(h - groundH(animal.x, animal.z)) > 0.02) {
                    return false;
                }
                if (!places.boxes.open(x, h + 0.75, z, needs.radius) || rockNear(x, z, needs.radius) || cliffs.crags.covers(x, z, h, needs.radius)) {
                    return false;
                }
                if (game.entities.with(InselAdventure.Abilities.House).some(function (hut) {
                    return Math.hypot(hut.x - x, hut.z - z) < 5.5;
                })) {
                    return false;
                }
                /* Something solid is only in the way when the step leads further into it. */
                instancing.collisionGrid.near(x, z, function (c) {
                    if (c.soft || !free) {
                        return;
                    }
                    const d = InselAdventure.CollisionGrid.distance(c, x, z);
                    if (d < needs.radius && d < InselAdventure.CollisionGrid.distance(c, animal.x, animal.z)) {
                        free = false;
                    }
                });
                return free;
            },
            /* Trees of the wood, and all else that stands or lies around but bushes. */
            solids: function (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ reach) {
                const /** @type {any[]} */ all = forestStreamer.entriesNear(x, z, reach).slice();
                instancing.collisionGrid.near(x, z, function (/** @type {any} */ c) {
                    if (!c.soft && InselAdventure.CollisionGrid.distance(c, x, z) < reach) {
                        all.push(c);
                    }
                });
                return all;
            },
            homes: animalHomes(),
            missing: function (key) {
                return hunt.missing(key, game.absHours());
            },
            quality: quality,
            play: play
        });
        scene.add(wildlife.group);
        instancing.collisionGrid.moving = wildlife.bodies;
        wildlife.prepare();
        /** Some places are never without their animals. */
        function animalHomes() {
            const /** @type {any[]} */ list = [];
            InselAdventure.GameData.animals.homes.forEach(function (home) {
                const place = home[1] ? terrain.places.find(home[1])[0] : null, x = home[2], z = home[3];
                if (!home[1]) {
                    list.push({ kind: home[0], x: x, z: z, count: home[4] });
                } else if (place) {
                    list.push({ kind: home[0], x: place.x + x * place.uz + z * place.ux, z: place.z - x * place.ux + z * place.uz, count: home[4] });
                }
            });
            return list;
        }
        return {
            wildlife, hunt
        };
    }

    InselAdventure.IslandAnimals = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
