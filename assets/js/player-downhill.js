/**
 * Insel Adventure - the player on steep ground: braking, sliding, tumbling.
 *
 * S.skid tells what the body does: null (on the feet), "slide", "tumble" or
 * "up" (getting back on the feet). Until it is null again the keys move nobody.
 * The rules are in downhill.js, the movements of the figure in player-animation.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(game) {
        const {
            S, terrain, groundH, groundSkin, softGround, collisionGrid, forestStreamer, home, movePlayer, waterDepthAt, noiseBurst, sfx, toast,
            refreshHUD, chipBurst, input, hunting
        } = game;
        const { downhill: DOWN, walk: WALK, body: BODY } = InselAdventure.GameData.movement;
        const rules = InselAdventure.Downhill, clamp = InselAdventure.MathUtils.clamp;

        const v = { x: 0, z: 0 };
        let lost = 0, brake = 0, inAir = false, slow = 0, wait = 0, sound = 0, unsaid = 0, hitAgain = 0, fatal = "";
        const soft = {};
        const DUST = { grass: 0x6d7a44, forest: 0x5a4a34, sand: 0xd9c79a, mud: 0x4a3a2a, snow: 0xf2f6f8, earth: 0x6b543c, gravel: 0x9b9184, rock: 0x8c877e };

        /** Height gained per metre from the player along a direction, over a length. */
        function rise(dx, dz, way) {
            return (groundH(S.px + dx * way, S.pz + dz * way) - groundH(S.px, S.pz)) / way;
        }
        /** Uphill vector at the feet, over the size of a body rather than a point. */
        function slopeHere() {
            const w = 0.9, x = (groundH(S.px + w, S.pz) - groundH(S.px - w, S.pz)) / (2 * w), z = (groundH(S.px, S.pz + w) - groundH(S.px, S.pz - w)) / (2 * w);
            return { x: x, z: z, slope: Math.hypot(x, z) };
        }
        function kindHere() {
            const h = groundH(S.px, S.pz), skin = groundSkin(S.px, S.pz), kind = InselAdventure.SoftGround.kind(softGround.at(S.px, S.pz, soft));
            return rules.groundKind({
                stone: S.onStone || S.onCrag, soft: kind && kind.id, snow: InselAdventure.Tracks.snowShare(skin, h),
                meadow: skin[3], grit: skin[4], forest: skin[5], height: h, slope: terrain.slopeAt(S.px, S.pz)
            });
        }
        /**
         * Called while walking. dx, dz: direction, speed: wanted speed, onFloor: on
         * something built or in a cave. Returns the pace this way down allows.
         */
        function watch(dt, dx, dz, speed, sprint, onFloor) {
            if (unsaid > 0) {
                unsaid -= dt;
            }
            if (S.swimming || S.waterDepth > 0.4 || onFloor) {
                rest(dt); return 1;
            }
            /* Steep right here and further on: a ditch or a step is no slope. */
            const steep = -Math.max(rise(dx, dz, 1), rise(dx, dz, 2.4));
            brake += (rules.braking(steep) * Math.min(1, speed / 2) - brake) * (1 - Math.exp(-dt * 8));
            if (!S.grounded) {
                inAir = true; return 1;
            }
            let paced = rules.pace(steep, sprint);
            if (input.stance.low > 0.5) {
                paced = 1;
            }
            if (steep <= rules.STEEP) {
                inAir = false; lost = Math.max(0, lost - dt * DOWN.balance.back); return paced;
            }
            /* Landing on a slope costs balance at once. */
            if (inAir) {
                inAir = false; lost = Math.min(1, lost + DOWN.balance.landing * Math.min(1, steep));
            }
            const going = speed * paced;
            lost = rules.lose(lost, going, rules.safeSpeed(steep, rules.gripOf(kindHere(), game.weatherNow.wet)), dt);
            if (lost > DOWN.balance.warns && !S.announced.steep) {
                S.announced.steep = true;
                toast(phrase("playerDownhill.tooFastSlopeSlow"));
            }
            if (lost >= 1) {
                slip(dx * going * DOWN.slide.starts, dz * going * DOWN.slide.starts, steep);
            }
            return paced;
        }
        /** Standing still, in the water or on a floor the balance comes back. */
        function rest(dt) {
            lost = Math.max(0, lost - dt * DOWN.balance.resting); brake += -brake * (1 - Math.exp(-dt * 8)); inAir = false;
        }
        /** The feet go away; vx, vz: speed of the body. */
        function slip(vx, vz, steep) {
            v.x = vx; v.z = vz; lost = 0; slow = 0; hitAgain = 0;
            if (hunting) {
                hunting.cancelAim(true);
            }
            game.angling.endFishing();
            game.playerAction = null;
            InselAdventure.HoldAction.stop(game.holdState);
            input.stance.reset();
            S.pulled = true;   // nothing is grabbed on the way
            S.skid = Math.hypot(vx, vz) > rules.tumbleSpeed(steep) ? "tumble" : "slide";
            noiseBurst(0.18, 700, 0.22);
            if (unsaid <= 0) {
                toast(S.skid === "slide" ? phrase("playerDownhill.slippedSlidingDownSlope") : phrase("playerDownhill.fellTumblingDownSlope"));
            }
            unsaid = 20;
            refreshHUD();
        }
        function hurt(amount, why) {
            if (amount <= 0) {
                return;
            }
            S.health = clamp(S.health - amount, 0, 100);
            if (S.health <= 0) {
                fatal = why;
            }
        }
        /** What stands in the way, by name. */
        function obstacle() {
            let name = null, nearest = 0.8;
            collisionGrid.near(S.px, S.pz, function (c) {
                const d = c.soft ? Infinity : InselAdventure.CollisionGrid.distance(c, S.px, S.pz);
                if (d < nearest) {
                    nearest = d; name = c.rock ? "rock" : c.fallen ? "log" : c.built ? "building" : "tree";
                }
            });
            return name || (forestStreamer.entriesNear(S.px, S.pz, 6.5).some(function (e) {
                return Math.hypot(e.x - S.px, e.z - S.pz) < e.r + 0.8;
            }) ? "tree" : "rock");
        }
        function crash(took) {
            const pain = rules.crashHurt(took, S.skid);
            if (pain <= 0 || hitAgain > 0) {
                return;
            }
            hitAgain = DOWN.crash.again;
            const what = obstacle();
            hurt(pain, phrase("downhill.fatal." + what));
            noiseBurst(0.14, 240, Math.min(0.6, 0.2 + pain * 0.012)); sfx.denied();
            toast(phrase("downhill.crash." + what));
            refreshHUD();
            if (S.skid === "slide" && took > DOWN.crash.tumbles) {
                S.skid = "tumble";
            }
        }
        function getUp() {
            wait = rules.UP[S.skid]; S.skid = "up";
            v.x = v.z = 0; S.speedNow = 0;
            refreshHUD();
        }
        /** One step while off the feet; gravity and ground follow in settleBody. */
        function step(dt) {
            brake = 0; hitAgain -= dt; unsaid -= dt;
            if (S.skid === "up") {
                S.speedNow = 0;
                if ((wait -= dt) <= 0) {
                    S.skid = null;
                }
                return;
            }
            const kind = kindHere(), ground = rules.GROUNDS[kind];
            let slope = slopeHere();
            if (S.swimming || waterDepthAt(S.px, S.pz) > 0.9) {
                S.skid = null; S.speedNow = 0; sfx.splash(); return;
            }
            /* A flat stone or slab ends the slide: the terrain slope under it
               must not keep pulling the body along. */
            const flat = S.onStone || S.onCrag || slope.slope < 0.15;
            if (flat) {
                slope = { x: slope.x * 0.1, z: slope.z * 0.1, slope: slope.slope * 0.1 };
            }
            if (S.grounded) {
                const rub = flat ? 0.95 : S.skid === "tumble" ? Math.max(0.5, ground.rub) + 0.18 : ground.rub;
                const next = rules.glide(v, slope, rub, dt);
                v.x = next.x; v.z = next.z;
            }
            let speed = Math.hypot(v.x, v.z);
            const held = 1 - WALK.bush * collisionGrid.resolve(S.px, S.pz, BODY.radius, S.py).depth;
            if (speed > 0.01) {
                const dx = v.x / speed, dz = v.z / speed;
                /* A wall of rock ahead stops the body like anything else. */
                const wall = S.grounded && (home.standingHeight(S.px + dx * 0.7, S.pz + dz * 0.7, S.py) - S.py) / 0.7 > 1.4;
                const at = wall ? { x: S.px, z: S.pz } : movePlayer(S.px + v.x * dt, S.pz + v.z * dt, dt);
                const mx = (at.x - S.px) / dt, mz = (at.z - S.pz) / dt, took = Math.hypot(v.x * held - mx, v.z * held - mz);
                S.px = at.x; S.pz = at.z;
                /* Bushes brake softly, everything solid does not. */
                if (took > 0.5) {
                    crash(took); v.x = mx * 0.6; v.z = mz * 0.6;
                } else {
                    const soften = 1 - (1 - held) * Math.min(1, dt * 6); v.x *= soften; v.z *= soften;
                }
                const turn = InselAdventure.MathUtils.turn(S.face, Math.atan2(dx, dz));
                if (took <= 0.5) {
                    S.face += turn * Math.min(1, dt * 7);
                }
            }
            speed = Math.hypot(v.x, v.z);
            S.speedNow = speed;
            if (S.skid === "slide" && speed > rules.tumbleSpeed(slope.slope)) {
                S.skid = "tumble";
            }
            if (S.skid === "tumble" && S.grounded) {
                hurt(rules.tumbleHurt(speed, kind) * dt, phrase("playerDownhill.fellDownSteepSlope"));
            }
            if ((sound -= dt) <= 0 && S.grounded) {
                sound = S.skid === "tumble" ? 0.2 : 0.11;
                noiseBurst(S.skid === "tumble" ? 0.10 : 0.16, S.skid === "tumble" ? 260 + 300 * ground.hard : 500 + 1400 * ground.hard, Math.min(0.3, 0.03 * speed));
                if (speed > 2) {
                    chipBurst(S.px, S.py + 0.15, S.pz, DUST[kind], 5, 2.2, 1.8);
                }
                refreshHUD();
            }
            slow = speed < (flat ? DOWN.ends.flat : DOWN.ends.slow) && S.grounded ? slow + dt : 0;
            if (slow > DOWN.ends.after) {
                getUp();
            }
        }

        return {
            watch, rest, slip, step,
            /** For the figure: how much it leans back and how close it is to falling, 0..1. */
            get brake() {
                return brake;
            }, get lost() {
                return lost;
            },
            /** Why the last fall was the end, "" if it was not; asked for once. */
            takeFatal: function () {
                const why = fatal; fatal = ""; return why;
            }
        };
    }

    InselAdventure.PlayerDownhill = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.PlayerDownhill;
    }
})(typeof window !== "undefined" ? window : globalThis);
