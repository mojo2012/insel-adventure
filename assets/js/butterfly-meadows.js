/**
 * Insel Adventure - butterflies and the flower meadows they live in.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.smallAnimals)) {
        require("./data/small-animals.js");
    }
    const { stream: STREAM, flower: FLOWER, startled: STARTLED, released: RELEASED, ...FLIGHT } = InselAdventure.GameData.smallAnimals.butterflies;

    function create(THREE, game) {
        const {
            clamp, mulberry, reducedMotion, terrain, D, H, VOLCANO, vnoise, moisture, riverInfo, inLake, groundH, groundSlope, scene, models, meadowRng,
            plantCanvas, finishPlantTex, isNight
        } = game;


        /* ================= Butterflies =================
           They flutter over meadows by day, seek flower patches and rest occasionally; at night they are gone. */
        function wingTexture(hue, sat, light, edgeHue) {
            const cv = plantCanvas(128, 128), ctx = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d"));
            let i;
            function wingPath() {
                ctx.beginPath();
                ctx.moveTo(6, 64);
                ctx.bezierCurveTo(30, 14, 84, 2, 108, 16);
                ctx.bezierCurveTo(126, 27, 118, 56, 84, 63);
                ctx.bezierCurveTo(58, 68, 26, 68, 6, 64);
                ctx.moveTo(6, 64);
                ctx.bezierCurveTo(44, 62, 96, 68, 101, 92);
                ctx.bezierCurveTo(104, 114, 72, 127, 44, 119);
                ctx.bezierCurveTo(22, 112, 9, 88, 6, 64);
                ctx.closePath();
            }
            const grad = ctx.createLinearGradient(0, 0, 128, 0);
            grad.addColorStop(0, "hsl(" + hue + "," + sat + "%," + Math.max(light - 16, 10) + "%)");
            grad.addColorStop(0.55, "hsl(" + hue + "," + sat + "%," + light + "%)");
            grad.addColorStop(1, "hsl(" + (hue + 14) + "," + sat + "%," + (light + 12) + "%)");
            wingPath(); ctx.fillStyle = grad; ctx.fill();
            ctx.save(); wingPath(); ctx.clip();
            /* Veins from the body outward. */
            ctx.strokeStyle = "hsla(" + edgeHue + ",45%,16%,0.4)"; ctx.lineWidth = 2;
            [[104, 20], [112, 44], [92, 62], [96, 94], [66, 116]].forEach(function (pt) {
                ctx.beginPath(); ctx.moveTo(8, 64); ctx.lineTo(pt[0], pt[1]); ctx.stroke();
            });
            /* Bright patch inside. */
            const glow = ctx.createRadialGradient(38, 58, 2, 38, 58, 42);
            glow.addColorStop(0, "hsla(" + hue + ",90%,82%,0.55)");
            glow.addColorStop(1, "hsla(" + hue + ",90%,82%,0)");
            ctx.fillStyle = glow; ctx.fillRect(0, 0, 128, 128);
            ctx.restore();
            /* Dark rim with bright dots. */
            wingPath();
            ctx.strokeStyle = "hsl(" + edgeHue + ",45%,15%)"; ctx.lineWidth = 8; ctx.stroke();
            ctx.fillStyle = "hsla(48,70%,92%,0.95)";
            [[100, 24], [112, 42], [98, 58], [94, 88], [72, 112], [44, 114]].forEach(function (pt) {
                ctx.beginPath(); ctx.arc(pt[0], pt[1], 3.4, 0, Math.PI * 2); ctx.fill();
            });
            for (i = 0; i < 3; i++) {
                ctx.fillStyle = "hsla(" + edgeHue + ",50%,18%,0.5)";
                ctx.beginPath();
                ctx.arc(56 + i * 18, 34 + (i % 2) * 44, 4.5, 0, Math.PI * 2);
                ctx.fill();
            }
            return finishPlantTex(cv);
        }
        const butterflies = [];
        /**
         * Butterfly habitats are fixed flower-meadow areas, never the player.
         * A habitat score reuses the flower sets' own distribution rules
         * (species patch noise, moisture and height bands from plantMeadow),
         * so butterflies live exactly where the flowers grow - not in dense
         * forest, on the beach, on cliffs or over water. Habitats are found
         * deterministically per world grid cell and cached; the butterfly
         * pool is only streamed in for habitats near the player, each
         * butterfly stays in its home meadow, and leaving a meadow leaves
         * its butterflies behind.
         */
        const RULE = InselAdventure.GameData.animals.meadows;
        const Animals = InselAdventure.Animals, { Flutters, Netted, between } = InselAdventure.AnimalAbilities, KINDS = Animals.able(Flutters);
        const FLOWERS = InselAdventure.GameData.meadow.filter(function (plant) {
            return RULE.flowers.indexOf(plant.kind) >= 0;
        });
        function flowerHabitatAt(x, z) {
            const h = groundH(x, z);
            if (h < RULE.height[0] || h > H(RULE.height[1]) || inLake(x, z)) {
                return 0;
            }
            if (groundSlope(x, z) > RULE.slope) {
                return 0;
            }
            if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < D(RULE.volcano)) {
                return 0;
            }
            const ri = riverInfo(x, z);
            if (ri && !ri.dry && ri.dist < RULE.river) {
                return 0;
            }
            /* Dense forest has no flower meadow under the canopy. */
            if (terrain.forestMaskAt(x, z) > RULE.forest) {
                return 0;
            }
            const moist = moisture(x, z);
            let score = 0;
            FLOWERS.forEach(function (plant) {
                const p = plant.patch;
                if (h > H(plant.height[1]) || moist < plant.moist[0] || moist > plant.moist[1]) {
                    return;
                }
                const patch = vnoise(x * p[0] + p[2], z * p[0] + p[2] * 1.7);
                if (patch > p[1]) {
                    score += 0.35 + (patch - p[1]);
                }
            });
            return score;
        }
        const HABITAT_CELL = RULE.square;
        const habitatCache = {};
        function habitatsInCell(cx, cz) {
            const key = cx + "," + cz;
            if (habitatCache[key]) {
                return habitatCache[key];
            }
            /* Deterministic candidates inside this world cell. */
            const r = mulberry((cx * 374761393 + cz * 668265263) | 0);
            const found = [];
            for (let tries = 0; tries < 26 && found.length < RULE.most; tries++) {
                const x = cx * HABITAT_CELL + r() * HABITAT_CELL;
                const z = cz * HABITAT_CELL + r() * HABITAT_CELL;
                const score = flowerHabitatAt(x, z);
                if (score < RULE.score) {
                    continue;
                }
                let tooClose = false;
                for (let i = 0; i < found.length; i++) {
                    if (Math.hypot(x - found[i].x, z - found[i].z) < RULE.apart) {
                        tooClose = true;
                    }
                }
                if (tooClose) {
                    continue;
                }
                found.push({
                    key: key + ":" + found.length, x: x, z: z,
                    radius: RULE.radius[0] + r() * (RULE.radius[1] - RULE.radius[0]), score: score
                });
            }
            habitatCache[key] = found;
            return found;
        }
        function habitatsNear(px, pz, radius) {
            const result = [];
            const c0x = Math.floor((px - radius) / HABITAT_CELL);
            const c1x = Math.floor((px + radius) / HABITAT_CELL);
            const c0z = Math.floor((pz - radius) / HABITAT_CELL);
            const c1z = Math.floor((pz + radius) / HABITAT_CELL);
            for (let cx = c0x; cx <= c1x; cx++) {
                for (let cz = c0z; cz <= c1z; cz++) {
                    habitatsInCell(cx, cz).forEach(function (hab) {
                        const d = Math.hypot(hab.x - px, hab.z - pz);
                        if (d < radius) {
                            result.push({ hab: hab, dist: d });
                        }
                    });
                }
            }
            result.sort(function (a, b) {
                return a.dist - b.dist;
            });
            return result;
        }
        /* Next flower spot inside the butterfly's own home meadow. */
        function pickButterflyAnchor(b) {
            const hab = b.home;
            if (!hab) {
                return;
            }
            let /** @type {any} */ best = null, bestScore = -1;
            for (let tries = 0; tries < FLOWER.tries; tries++) {
                const a = meadowRng() * Math.PI * 2;
                const r = Math.sqrt(meadowRng()) * hab.radius;
                const x = hab.x + Math.cos(a) * r, z = hab.z + Math.sin(a) * r;
                const score = flowerHabitatAt(x, z) + meadowRng() * 0.25;
                if (score > bestScore) {
                    bestScore = score; best = { x: x, z: z };
                }
            }
            const low = meadowRng() < FLOWER.low;
            b.anchor.set(best.x,
                groundH(best.x, best.z) + (low ? FLOWER.sits : between(FLOWER.flies, meadowRng())),
                best.z);
            b.low = low;
        }
        let butterflyStreamTimer = 0;
        function streamButterflies() {
            /* Keep butterflies whose meadow is still in range; release the
               rest instead of letting them follow the player. */
            butterflies.forEach(function (b) {
                if (b.home && Math.hypot(b.home.x - game.S.px, b.home.z - game.S.pz) > STREAM.far) {
                    b.home = null;
                    b.g.visible = false;
                }
            });
            const near = habitatsNear(game.S.px, game.S.pz, STREAM.near);
            KINDS.forEach(function (/** @type {any} */ one) {
                fill(near, one.kind, one.ability.settings);
            });
        }
        /** Every meadow gets its butterflies of one kind, the nearest first. @param {{ hab: any }[]} near @param {string} kind @param {any} set its numbers */
        function fill(near, kind, set) {
            const /** @type {Record<string, number>} */ perHabitat = {}, own = butterflies.filter(function (b) {
                return b.kind === kind;
            });
            own.forEach(function (b) {
                if (b.home) {
                    perHabitat[b.home.key] = (perHabitat[b.home.key] || 0) + 1;
                }
            });
            const idle = own.filter(function (b) {
                return !b.home;
            });
            for (let i = 0; i < near.length && idle.length; i++) {
                const hab = near[i].hab;
                const want = Math.min(set.each[1], set.each[0] + Math.round(hab.score * 2));
                while ((perHabitat[hab.key] || 0) < want && idle.length) {
                    const b = idle.pop();
                    b.home = hab;
                    perHabitat[hab.key] = (perHabitat[hab.key] || 0) + 1;
                    /* Local butterflies of this meadow: start inside it. Habitats
                       stream in from 260 units away, long before the player
                       arrives, so this never pops in next to the player. */
                    pickButterflyAnchor(b);
                    b.g.position.copy(b.anchor);
                    b.g.position.x += (meadowRng() - 0.5) * 10;
                    b.g.position.z += (meadowRng() - 0.5) * 10;
                    b.g.position.y = groundH(b.g.position.x, b.g.position.z) + 1 + meadowRng();
                    b.vel.set(0, 0, 0);
                    b.rest = 0;
                    b.timer = 2 + meadowRng() * 4;
                }
            }
        }
        (function makeButterflies() {
            KINDS.forEach(function (/** @type {any} */ one) {
                make(one.kind, one.ability.settings);
            });
        })();
        /** @param {string} kind @param {any} set its numbers */
        function make(kind, set) {
            const morphs = set.wings.map(function (/** @type {any} */ wing) {
                return wingTexture(wing.hue, wing.sat, wing.light, wing.rim);
            });
            for (let i = 0; i < set.number; i++) {
                const g = models.file(Animals.get(kind).model).clone(true);
                const wingMat = new THREE.MeshLambertMaterial({
                    map: morphs[i % morphs.length], alphaTest: 0.45, side: THREE.DoubleSide
                });
                const lp = g.getObjectByName("wing-left"), rp = g.getObjectByName("wing-right");
                lp.material = rp.material = wingMat;
                const scale = between(set.span, meadowRng());
                g.scale.set(scale, scale, scale);
                scene.add(g);
                const b = {
                    kind: kind, set: set, g: g, lp: lp, rp: rp,
                    vel: new THREE.Vector3(),
                    anchor: new THREE.Vector3(), home: null, low: false, rest: 0,
                    timer: meadowRng() * 4, phase: meadowRng() * 20,
                    flapFreq: between(set.flaps, meadowRng()) * (reducedMotion ? 0.55 : 1),
                    yaw: meadowRng() * Math.PI * 2, bank: 0
                };
                /* No home meadow yet: streamed in by streamButterflies(). */
                g.visible = false;
                butterflies.push(b);
            }
        }
        const _bfTarget = new THREE.Vector3(), _bfDesired = new THREE.Vector3();
        function updateButterflies(dt, tNow) {
            const night = isNight();
            butterflyStreamTimer -= dt;
            if (butterflyStreamTimer <= 0) {
                butterflyStreamTimer = 1.5;
                streamButterflies();
            }
            for (let i = 0; i < butterflies.length; i++) {
                const b = butterflies[i];
                /* Only butterflies with a home meadow near the player exist;
                   they never follow or teleport to the player. */
                b.g.visible = !night && !!b.home;
                if (night || !b.home) {
                    continue;
                }
                const pos = b.g.position;
                const distAnchor = pos.distanceTo(b.anchor);
                b.timer -= dt;
                if (b.rest > 0) {
                    b.rest -= dt;
                    b.vel.multiplyScalar(Math.max(0, 1 - dt * 6));
                    pos.y += (b.anchor.y - pos.y) * Math.min(1, dt * 5);
                    if (b.rest <= 0) {
                        pickButterflyAnchor(b);
                        b.timer = between(FLIGHT.flies, meadowRng());
                    }
                } else {
                    if (b.timer <= 0 || distAnchor < FLIGHT.reached) {
                        if (b.low && distAnchor < FLIGHT.lands) {
                            b.rest = between(FLIGHT.rests, meadowRng());
                        } else {
                            pickButterflyAnchor(b);
                            b.timer = between(FLIGHT.flies, meadowRng());
                        }
                    }
                    /* Fluttering flight: target wobbles around the anchor. */
                    _bfTarget.set(
                        b.anchor.x + Math.sin(tNow * 0.9 + b.phase) * FLIGHT.wobble.wide,
                        b.anchor.y + Math.sin(tNow * 2.3 + b.phase * 2) * FLIGHT.wobble.high,
                        b.anchor.z + Math.cos(tNow * 0.75 + b.phase * 1.4) * FLIGHT.wobble.wide);
                    const speed = clamp(distAnchor * FLIGHT.speed, b.set.speed[0], b.set.speed[1]);
                    _bfDesired.copy(_bfTarget).sub(pos);
                    const dl = _bfDesired.length() || 1;
                    _bfDesired.multiplyScalar(speed / dl);
                    b.vel.lerp(_bfDesired, Math.min(1, dt * FLIGHT.steers));
                    pos.addScaledVector(b.vel, dt);
                    const groundY = groundH(pos.x, pos.z) + FLIGHT.least;
                    if (pos.y < groundY) {
                        pos.y = groundY;
                    }
                }
                /* Flight direction, banking and wing beats with glides. */
                const hSpeed = Math.hypot(b.vel.x, b.vel.z);
                if (hSpeed > 0.25) {
                    const targetYaw = Math.atan2(b.vel.x, b.vel.z);
                    const diff = InselAdventure.MathUtils.turn(b.yaw, targetYaw);
                    b.yaw += diff * Math.min(1, dt * FLIGHT.turns);
                    b.bank += (clamp(-diff * 1.1, -0.6, 0.6) - b.bank) * Math.min(1, dt * 3.5);
                }
                b.g.rotation.set(clamp(-b.vel.y * 0.16, -0.35, 0.35), b.yaw, b.bank);
                let flap;
                if (b.rest > 0) {
                    flap = 0.18 + Math.sin(tNow * 3.2 + b.phase) * 0.22;
                } else {
                    const glide = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(tNow * 0.55 + b.phase * 3), 1.5);
                    flap = Math.sin(tNow * b.flapFreq + b.phase) * 0.95 * glide + 0.12;
                }
                b.lp.rotation.z = flap;
                b.rp.rotation.z = -flap;
            }
        }

        /* ---------- Catching with the landing net ---------- */
        /** Within net height above the ground (resting and low ones best). */
        function reachable(b) {
            const y = b.g.position.y - groundH(b.g.position.x, b.g.position.z);
            return y <= FLIGHT.reach;
        }
        /** Closest one the net could reach, by the numbers of its kind, or null. accept(x, z) may refuse a direction. @param {string} [way] "reach" or "hoop" */
        function closest(x, z, accept, way) {
            let /** @type {any} */ best = null, least = Infinity;
            butterflies.forEach(function (b) {
                const net = Animals.settings(b.kind, Netted), at = b.g.position;
                if (!net || !b.home || !reachable(b)) {
                    return;
                }
                const d = Math.hypot(at.x - x, at.z - z);
                if (d < least && d < net[way || "reach"] && (!accept || accept(at.x, at.z))) {
                    best = b; least = d;
                }
            });
            return best;
        }
        /** @returns {{ kind: string, x: number, y: number, z: number, rests: boolean, aloft: boolean } | null} */
        function nearestButterfly(x, z, accept) {
            const b = isNight() ? null : closest(x, z, accept);
            return b && { kind: b.kind, x: b.g.position.x, y: b.g.position.y, z: b.g.position.z, rests: b.rest > 0, aloft: true };
        }
        /** The net comes down at a place: the butterfly that was under it, or null.
            The caught one leaves the pool; streaming fills the meadow again. */
        function netButterfly(x, z) {
            const best = isNight() ? null : closest(x, z, null, "hoop");
            if (!best) {
                return null;
            }
            best.home = null;
            best.g.visible = false;
            best.vel.set(0, 0, 0);
            best.rest = 0;
            return best;
        }
        /** A stroke that missed frightens everyone near: they flutter off. */
        function startleButterflies(x, z, reach) {
            butterflies.forEach(function (b) {
                if (!b.home) {
                    return;
                }
                const dx = b.g.position.x - x, dz = b.g.position.z - z, d = Math.hypot(dx, dz);
                if (d >= reach) {
                    return;
                }
                b.rest = 0;
                pickButterflyAnchor(b);
                b.timer = between(STARTLED.seconds, meadowRng());
                if (d > 0.01) {
                    b.vel.set(dx / d * STARTLED.speed, STARTLED.up, dz / d * STARTLED.speed);
                }
            });
        }
        /** Let a collected one go here: it flutters off and stays around. @param {string} item what the player had */
        function releaseButterfly(item, x, z) {
            const own = butterflies.filter(function (b) {
                return (Animals.settings(b.kind, Netted) || {}).item === item;
            });
            const idle = own.filter(function (b) {
                return !b.home;
            });
            const b = idle[0] || own.sort(function (a, c) {
                return Math.hypot(c.g.position.x - x, c.g.position.z - z) -
          Math.hypot(a.g.position.x - x, a.g.position.z - z);
            })[0];
            if (!b) {
                return null;
            }
            b.home = { key: "released:" + Math.round(x) + "," + Math.round(z) + ":" + Math.round(meadowRng() * 1e6),
                x: x, z: z, radius: 18, score: 1 };
            b.g.position.set(x, groundH(x, z) + RELEASED.high, z);
            b.g.visible = !isNight();
            b.vel.set(0, RELEASED.up, 0);
            b.rest = 0;
            pickButterflyAnchor(b);
            b.timer = between(RELEASED.seconds, meadowRng());
            return b;
        }

        return {
            flowerHabitatAt, updateButterflies,
            /* What the net asks, see gathering.js. */
            swarm: { nearest: nearestButterfly, net: netButterfly, startle: startleButterflies, release: releaseButterfly }
        };
    }

    InselAdventure.ButterflyMeadows = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.ButterflyMeadows;
    }
})(typeof window !== "undefined" ? window : globalThis);
