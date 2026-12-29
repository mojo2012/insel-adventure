/**
 * Insel Adventure - fishing with the rod and searching the sea floor.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(THREE, game) {
        var {
            clamp, lerp, models, riverInfo, waterLevelAt, waterDepthAt, coastDist, inLake, scene, tire, pParts, seaLife, riverCourses, controlHeading, S, tone,
            noiseBurst, sfx, toast, refreshHUD, collectSea, pickupSea, beginAction, chipBurst
        } = game;
        var Items = InselAdventure.Items, { Bait } = InselAdventure.ItemAbilities;

        var RULES = InselAdventure.GameData.fishing, ROD = RULES.rod, DIVE = RULES.dive;
        function between(range) {
            return range[0] + Math.random() * (range[1] - range[0]);
        }
        var diveSearchCooldown = 0;
        function diveSearch() {
            var now = performance.now() / 1000;
            if (now < diveSearchCooldown) {
                return;
            }
            diveSearchCooldown = now + DIVE.every;
            tire(DIVE.stamina);
            /* Something visible within a short swim: very likely to get it. */
            var visible = seaLife.nearestPickup(S.px, S.py, S.pz, DIVE.reach, true);
            var chance = InselAdventure.SeaLifeRules.diveFindChance(visible ? 1 : 0);
            if (Math.random() < chance) {
                if (visible) {
                    pickupSea(visible);
                } else {
                    collectSea(seaLife.hiddenFindType(S.px, S.pz));
                }
                chipBurst(S.px, S.py + 0.7, S.pz, 0xbfe8d8, 10, 1.2, 0.8);
            } else {
                toast(visible
                    ? phrase("fishing.justMissedAnimalDarted")
                    : phrase("fishing.findNothingBottomSearching"));
                sfx.splash();
            }
            refreshHUD();
        }

        var fishing = {
            phase: "idle",        // idle | casting | waiting | bite | reeling
            x: 0, z: 0, wl: 0, castX: 0, castZ: 0,
            timer: 0, window: 0, fromX: 0, fromY: 0, fromZ: 0, caught: false,
            bait: false, nibble: 0
        };
        /* Earthworms are the bait: one hangs on the hook by itself
           when you cast, and the fish that bites eats it. Without a
           worm in the inventory nothing bites at all. */
        function worms() {
            return Items.count(S, Bait);
        }
        var NO_BAIT = phrase("fishing.noFishBitesWithout");
        var bobber = (function () {
            var g = models.piece("tools/float").group;
            g.visible = false;
            scene.add(g);
            return g;
        })();
        var fishLineGeo = new THREE.BufferGeometry();
        fishLineGeo.setAttribute("position",
            new THREE.BufferAttribute(new Float32Array(18 * 3), 3));
        var fishLine = new THREE.Line(fishLineGeo,
            new THREE.LineBasicMaterial({ color: 0xe8e4d4, transparent: true, opacity: 0.9 }));
        fishLine.frustumCulled = false;
        fishLine.visible = false;
        scene.add(fishLine);
        var ripples = [];
        for (var rippleI = 0; rippleI < 5; rippleI++) {
            var ripple = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 28),
                new THREE.MeshBasicMaterial({ color: 0xeaf6ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
            ripple.rotation.x = -Math.PI / 2;
            ripple.visible = false;
            ripple.renderOrder = 4;
            scene.add(ripple);
            ripples.push({ mesh: ripple, age: 99 });
        }
        function spawnRipple(x, y, z, big) {
            var r = ripples.reduce(function (a, b) {
                return a.age > b.age ? a : b;
            });
            r.age = 0;
            r.big = big ? 2.2 : 1;
            r.mesh.position.set(x, y + 0.03, z);
            r.mesh.visible = true;
        }
        var Tools = InselAdventure.Tools, { Fishes } = InselAdventure.ToolAbilities;
        /** Water spot the rod can cast into from here, or null. */
        function castSpot() {
            if (!Tools.held(S, Fishes) || S.swimming || S.resting) {
                return null;
            }
            var cast = ROD.cast;
            if (coastDist(S.px, S.pz) < cast.coast && !inLake(S.px, S.pz, cast.lake)) {
                var ri = riverInfo(S.px, S.pz);
                if ((!ri || ri.dry || ri.dist > cast.river) && !riverCourses.inStream(S.px, S.pz, cast.stream)) {
                    return null;
                }
            }
            var heading = controlHeading(), fx = Math.sin(heading), fz = Math.cos(heading);
            var best = null;
            for (var d = cast.away[0]; d <= cast.away[1]; d += 1) {
                var x = S.px + fx * d, z = S.pz + fz * d;
                var depth = waterDepthAt(x, z);
                if (depth < cast.depth) {
                    continue;
                }
                var wl = waterLevelAt(x, z);
                if (S.py - wl > cast.bank || S.py < wl - 0.6) {
                    return null;
                }
                var score = Math.abs(d - cast.best) - Math.min(depth, 3) * 0.7;
                if (!best || score < best.score) {
                    best = { x: x, z: z, wl: wl, depth: depth, score: score };
                }
            }
            return best;
        }
        function rodTipWorld(out) {
            if (pParts.rodTip) {
                return pParts.rodTip.getWorldPosition(out);
            }
            return out.set(S.px + Math.sin(S.face), S.py + 1.6, S.pz + Math.cos(S.face));
        }
        function startCast() {
            var /** @type {any} */ spot = castSpot();
            if (!spot) {
                toast(phrase("fishing.cantFishStandBank"));
                sfx.denied();
                return;
            }
            beginAction("cast", { x: spot.x, z: spot.z, stay: true }, function () {
                var tip = rodTipWorld(new THREE.Vector3());
                fishing.phase = "casting";
                fishing.timer = 0;
                fishing.x = spot.x; fishing.z = spot.z; fishing.wl = spot.wl;
                fishing.castX = S.px; fishing.castZ = S.pz;
                fishing.fromX = tip.x; fishing.fromY = tip.y; fishing.fromZ = tip.z;
                fishing.caught = false;
                fishing.bait = worms() > 0;
                fishing.nibble = 0;
                bobber.visible = true;
                fishLine.visible = true;
                if (pParts.rodIdleLine) {
                    pParts.rodIdleLine.visible = false;
                }
                noiseBurst(0.18, 2400, 0.10);
                var seen = seaLife.visibleFishNear(spot.x, spot.z, RULES.seen);
                toast(!fishing.bait
                    ? phrase("fishing.lineCastButNo")
                    : seen.count > 0
                        ? phrase("fishing.lineCastEarthwormHook")
                        : phrase("fishing.lineCastEarthwormHookQuiet"));
            });
        }
        function endFishing() {
            fishing.phase = "idle";
            fishing.bait = false;
            fishing.nibble = 0;
            bobber.visible = false;
            fishLine.visible = false;
            if (pParts.rodIdleLine) {
                pParts.rodIdleLine.visible = true;
            }
        }
        function reelIn() {
            if (fishing.phase === "bite") {
                fishing.phase = "reeling";
                fishing.timer = 0;
                fishing.caught = true;
                sfx.splash();
                seaLife.scatterFish(fishing.x, fishing.z, 7, true, performance.now() / 1000);
                spawnRipple(fishing.x, fishing.wl, fishing.z, true);
                chipBurst(fishing.x, fishing.wl + 0.25, fishing.z, 0xdff4ff, 16, 2.2, 2.4);
            } else if (fishing.phase === "waiting") {
                fishing.phase = "reeling";
                fishing.timer = 0;
                fishing.caught = false;
                toast(worms() > 0
                    ? phrase("fishing.lineReeledNothingEarthworm")
                    : phrase("fishing.lineReeledNothingNo", { NO_BAIT }));
            }
        }
        function updateFishing(dt, tNow) {
            ripples.forEach(function (r) {
                if (r.age > 1.6) {
                    r.mesh.visible = false; return;
                }
                r.age += dt;
                var f = r.age / 1.6;
                r.mesh.scale.setScalar((0.5 + f * 2.6) * (r.big || 1));
                r.mesh.material.opacity = 0.55 * (1 - f);
            });
            if (fishing.phase === "idle") {
                return;
            }
            if (S.swimming || !Tools.held(S, Fishes) ||
          Math.hypot(S.px - fishing.castX, S.pz - fishing.castZ) > ROD.cast.leave) {
                endFishing();
                toast(phrase("fishing.lineReeled"));
                return;
            }
            fishing.timer += dt;
            if (fishing.phase === "casting") {
                var cf = clamp(fishing.timer / 0.75, 0, 1);
                bobber.position.set(
                    lerp(fishing.fromX, fishing.x, cf),
                    lerp(fishing.fromY, fishing.wl, cf) + Math.sin(cf * Math.PI) * 2.6,
                    lerp(fishing.fromZ, fishing.z, cf));
                if (cf >= 1) {
                    fishing.phase = "waiting";
                    fishing.timer = 0;
                    fishing.window = between(ROD.wait.first);
                    sfx.splash();
                    spawnRipple(fishing.x, fishing.wl, fishing.z, true);
                    seaLife.scatterFish(fishing.x, fishing.z, 2.2, false, tNow);
                }
            } else if (fishing.phase === "waiting") {
                /* With bait on the hook the fish come and nibble: the
                   bobber dips and wiggles in little tugs before the bite.
                   Without bait it only rides the water, and nothing bites. */
                fishing.bait = worms() > 0;
                if (fishing.bait && Math.random() < dt * 0.55) {
                    fishing.nibble = 1;
                    spawnRipple(fishing.x, fishing.wl, fishing.z, false);
                }
                fishing.nibble = Math.max(0, fishing.nibble - dt * 2.6);
                bobber.position.set(fishing.x + Math.sin(tNow * 13) * 0.03 * fishing.nibble,
                    fishing.wl + Math.sin(tNow * 2.3) * 0.035 - fishing.nibble * 0.055, fishing.z);
                bobber.rotation.z = Math.sin(tNow * 1.9) * 0.18 +
          Math.sin(tNow * 15) * 0.35 * fishing.nibble;
                if (Math.random() < dt * 0.35) {
                    spawnRipple(fishing.x, fishing.wl, fishing.z, false);
                }
                if (fishing.timer >= fishing.window) {
                    fishing.timer = 0;
                    fishing.window = between(ROD.wait.again);
                    var seen = seaLife.visibleFishNear(fishing.x, fishing.z, RULES.seen);
                    var chance = InselAdventure.SeaLifeRules.fishingChance(seen.score, fishing.bait);
                    if (Math.random() < chance) {
                        fishing.phase = "bite";
                        fishing.timer = 0;
                        /* The fish takes the worm: one bait per bite. */
                        var eaten = Items.carried(S, Bait);
                        if (eaten) {
                            S.inv[eaten.item]--;
                        }
                        fishing.bait = worms() > 0;
                        refreshHUD();
                        game.saving.saveGame("action");
                        sfx.splash();
                        tone(880, 0.16, "sine", 1240, 0.16);
                        spawnRipple(fishing.x, fishing.wl, fishing.z, true);
                        toast(phrase("fishing.biteFloatDancingQuick"));
                    }
                }
            } else if (fishing.phase === "bite") {
                /* The bobber dips and dances: reel in now. */
                bobber.position.set(fishing.x + Math.sin(tNow * 17) * 0.05,
                    fishing.wl - 0.10 + Math.abs(Math.sin(tNow * 9)) * 0.05, fishing.z);
                bobber.rotation.z = Math.sin(tNow * 15) * 0.5;
                if (Math.random() < dt * 6) {
                    spawnRipple(fishing.x, fishing.wl, fishing.z, false);
                }
                if (fishing.timer > ROD.bite) {
                    fishing.phase = "waiting";
                    fishing.timer = 0;
                    fishing.window = between(ROD.wait.missed);
                    seaLife.scatterFish(fishing.x, fishing.z, 6, false, tNow);
                    toast(worms() > 0
                        ? phrase("fishing.tooLateFishGone", { worms: worms() })
                        : phrase("fishing.tooLateFishGoneLast", { NO_BAIT }));
                }
            } else if (fishing.phase === "reeling") {
                var rf = clamp(fishing.timer / 0.65, 0, 1);
                var tip2 = rodTipWorld(new THREE.Vector3());
                bobber.position.set(
                    lerp(fishing.x, tip2.x, rf),
                    lerp(fishing.wl, tip2.y - 0.25, rf) + Math.sin(rf * Math.PI) * 1.1,
                    lerp(fishing.z, tip2.z, rf));
                if (rf >= 1) {
                    var wasCaught = fishing.caught && seaLife.onHook(fishing.x, fishing.z, RULES.seen);
                    endFishing();
                    if (wasCaught) {
                        collectSea(wasCaught);
                    }
                }
            }
            /* Line from the rod tip to the bobber, with a gentle sag. */
            var tip = rodTipWorld(new THREE.Vector3());
            var pos = fishLineGeo.attributes.position;
            for (var i = 0; i < 18; i++) {
                var f = i / 17;
                var sag = Math.sin(f * Math.PI) *
          (fishing.phase === "waiting" || fishing.phase === "bite" ? 0.55 : 0.12);
                pos.setXYZ(i,
                    lerp(tip.x, bobber.position.x, f),
                    lerp(tip.y, bobber.position.y, f) - sag,
                    lerp(tip.z, bobber.position.z, f));
            }
            pos.needsUpdate = true;
        }

        return {
            diveSearch, fishing, castSpot, startCast, endFishing, reelIn, updateFishing
        };
    }

    InselAdventure.Fishing = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Fishing;
    }
})(typeof window !== "undefined" ? window : globalThis);
