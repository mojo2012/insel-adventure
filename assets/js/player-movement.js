/**
 * Insel Adventure - walking, sprinting, swimming, slopes, wind and landing.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(game) {
        const {
            clamp, terrain, WALK_SPEED, SPRINT_SPEED, coastRadius, waterLevelAt, waterDepthAt, groundH, held, sprintHeld, tire, hungerBy, collisionGrid,
            forestStreamer, vineRocks, rockArches, logBridges, raisedFloorAt, stoneFloorAt, places, S, home, noiseBurst, sfx, syncSwimTool, toast,
            refreshHUD, hunting, findOpen, MOVES, stepAction, wadeThroughGrass, footing, sinkIn, menus, input, windDir, updateSwimState, standUp
        } = game;

        const Capsule = InselAdventure.Capsule || require("./capsule.js");
        /** Height of somebody who stands upright. */
        const STANDING = new (InselAdventure.Stance || require("./stance.js"))().height;
        /** Longest way between two looks at what is around, well below the half width of the body. */
        const STRIDE = 0.18;
        /** Off a crag a step down of this much is still walked, more is a fall. */
        const DROP = 0.65;

        /* Walk to a spot in short steps, so no thin wall is ever jumped over.
           Trees and stones on the hill above do not matter down here. */
        function moveInCave(toX, toZ) {
            let x = S.px, z = S.pz;
            const steps = Math.max(1, Math.ceil(Math.hypot(toX - x, toZ - z) / 0.15)), dx = (toX - x) / steps, dz = (toZ - z) / steps;
            for (let i = 0; i < steps; i++) {
                const at = places.resolve(x + dx, z + dz, S.py, 0.42, input.stance.height);
                x = at.x; z = at.z;
            }
            return { x: x, z: z };
        }
        /** Pushes a body at height y out of everything built, grown and fallen but bushes; crags are for stoneFree(). */
        function pushOut(at, y) {
            at = forestStreamer.collide(at.x, at.z);
            at = home.collideHutWalls(at.x, at.z);
            at = places.resolve(at.x, at.z, y, 0.42, input.stance.height);
            at = vineRocks.resolve(at.x, at.z, y, 0.42);
            at = rockArches.resolve(at.x, at.z, y, 0.42, input.stance.height);
            logBridges.forEach(function (b) {
                at = b.resolve(at.x, at.z, y, 0.35, S.swimming ? 1.2 : 1.7);
            });
            return at;
        }
        /** Height of the feet at (x, z): on what is stepped onto there, else where they are. */
        function feetAt(/** @type {number} */ x, /** @type {number} */ z) {
            if (S.swimming) {
                return S.py;
            }
            const floor = home.standingHeight(x, z, S.py);
            return S.grounded && floor > S.py - DROP ? floor : Math.max(S.py, floor);
        }
        /* Going down a step the head is still up where it was. */
        function headAt(/** @type {number} */ x, /** @type {number} */ z) {
            return Math.max(S.py, feetAt(x, z)) + input.stance.height + Capsule.HAIR;
        }
        /** The place out of all crags nearest to (x, z), at most some metres away, or null. */
        function stoneFree(/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ most) {
            return game.crags.at(x, z).length ? Capsule.settle(game.crags, x, z, most, feetAt, headAt) : { x: x, z: z };
        }
        /** The lava lake: nobody walks in. The same depth that counts as
            touching it (volcano-lava.js) stops the step, shore pockets too. */
        function tooHot(x, z) {
            if (game.lava.plan.depthAt(x, z) <= 0.02) {
                return false;
            }
            if (!S.announced.lava) {
                S.announced.lava = true; toast(phrase("playerMovement.tooHotCantGet"));
            }
            return true;
        }
        function movePlayer(toX, toZ, dt) {
            let x = S.px, z = S.pz, soft = null, depth = 0;
            /* Branches hold the player back the deeper they push into a bush. */
            if (places.inside(x, z, S.py) && places.caveAt(x, z, S.py)) {
                return moveInCave(toX, toZ);
            }
            const start = collisionGrid.resolve(x, z, 0.42, S.py), drag = 1 - 0.68 * start.depth;
            const dx = (toX - x) * drag, dz = (toZ - z) * drag;
            S.speedNow *= drag;
            const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / STRIDE));
            for (let i = 0; i < steps; i++) {
                let at = collisionGrid.resolve(x + dx / steps, z + dz / steps, 0.42, S.py);
                if (at.depth > depth) {
                    depth = at.depth; soft = at.soft;
                }
                at = pushOut(at, S.py);
                /* Last of all: whatever pushed the body, it never ends up in stone. */
                at = stoneFree(at.x, at.z, STRIDE * 2) || { x: x, z: z };
                if (tooHot(at.x, at.z) && !tooHot(x, z)) {
                    at = !tooHot(at.x, z) ? { x: at.x, z: z } : !tooHot(x, at.z) ? { x: x, z: at.z } : { x: x, z: z };
                }
                x = at.x; z = at.z;
            }
            if (soft) {
                game.motion.brushBush(soft, depth, dt);
            }
            return { x: x, z: z };
        }

        /** Where keys and joystick point: x to the right, z ahead. */
        function wishedDirection() {
            let x = 0, z = 0;
            if (!S.sleeping && !game.openCabinet && !S.inventoryOpen && !S.logbookOpen && !findOpen() && !menus.choiceMenuOpen()) {
                /* While aiming bow or spear the arrow keys aim instead. */
                const aiming = hunting && hunting.bowAim.draw.drawing;
                if (held("forward") || (!aiming && input.keys.ArrowUp)) {
                    z += 1;
                }
                if (held("back") || (!aiming && input.keys.ArrowDown)) {
                    z -= 1;
                }
                if (held("right") || (!aiming && input.keys.ArrowRight)) {
                    x += 1;
                }
                if (held("left") || (!aiming && input.keys.ArrowLeft)) {
                    x -= 1;
                }
                x += input.joyVec.x + input.padVec.x; z -= input.joyVec.y + input.padVec.y;
            }
            return { x: x, z: z };
        }
        /* What the hands can hold on to (ledge-pull.js): rock, stones, trunks, walls and decks. */
        const ledgeWorld = {
            floorAt: function (x, z, cap) {
                let /** @type {number | null} */ best = null;
                [game.crags.floorAt(x, z, cap - 0.6), raisedFloorAt(x, z, cap - 0.6), stoneFloorAt(x, z, cap - 0.4), places.floorAt(x, z, cap - 0.4)].forEach(function (h) {
                    if (h !== null && h <= cap && (best === null || h > best)) {
                        best = h;
                    }
                });
                return best !== null && best > groundH(x, z) ? best : null;
            },
            fits: function (x, y, z) {
                const at = pushOut(collisionGrid.resolve(x, z, 0.42, y), y), roof = places.boxes.ceilingAt(x, z, y + 0.9);
                /* A gap lower than the body is no place to stand. */
                return Math.hypot(at.x - x, at.z - z) < 0.12 && !Capsule.contact(game.crags, x, y, z, y + STANDING + Capsule.HAIR) && groundH(x, z) < y + 0.5 && (roof === null || roof > y + 1.7);
            }
        };
        /** Can one get from a to b with the feet at height y, past walls and down no edge? The last step must be free of everything. */
        function wayIsClear(a, b, y) {
            const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.15));
            for (let i = 1; i <= steps; i++) {
                const x = a.x + (b.x - a.x) * i / steps, z = a.z + (b.z - a.z) * i / steps;
                let at = { x: x, z: z };
                if (i === steps) {
                    at = collisionGrid.resolve(x, z, 0.42, y);
                }
                at = pushOut(at, y);
                if (Math.hypot(at.x - x, at.z - z) > 0.12 || Capsule.contact(game.crags, x, y, z, y + input.stance.height)) {
                    return false;
                }
            }
            return Math.abs(home.standingHeight(b.x, b.z, y) - y) < 0.7;
        }
        /** How deep somebody who stands there would be in a crag. */
        function depthAt(/** @type {{ x: number, y: number, z: number }} */ p) {
            const hit = Capsule.contact(game.crags, p.x, p.y, p.z, p.y + STANDING + Capsule.HAIR); return hit ? hit.depth : 0;
        }
        /** Jumping in front of a ledge: the hands grab its edge. True if they do. */
        function grabLedge() {
            if (S.pulled !== false || S.swimming || S.vy > 2.5 || places.caveAt(S.px, S.pz, S.py)) {
                return false;
            }
            const ledge = InselAdventure.LedgePull.find(ledgeWorld, { x: S.px, y: S.py, z: S.pz }, heading || { x: Math.sin(S.face), z: Math.cos(S.face) });
            if (!ledge || !InselAdventure.LedgePull.passes(ledge, { x: S.px, y: S.py, z: S.pz }, ledge.tan, depthAt)) {
                return false;
            }
            S.pulled = true;
            if (S.stamina < InselAdventure.LedgePull.STAMINA) {
                toast(phrase("playerMovement.tooExhaustedPullYourself")); return false;
            }
            tire(InselAdventure.LedgePull.STAMINA);
            game.climbing.startLedge(ledge, ledge.tan);
            return true;
        }
        let heading = null;   // where the player is walking, null at rest
        /** Jumping at a stone or trunk that is higher than the jump: the hands reach
            its edge once and pull the body up. */
        const PULL_REACH = 1.35;
        function pullUp(dirX, dirZ) {
            if (S.pulled || S.vy > 2.5) {
                return;
            }
            const edge = Math.max(-Infinity, collisionGrid.floorAt(S.px + dirX * 0.65, S.pz + dirZ * 0.65, Infinity) || -Infinity), rise = edge - S.py;
            if (rise < 0.4 || rise > PULL_REACH) {
                return;
            }
            S.vy = Math.sqrt(2 * 19 * (rise - 0.15));
            S.pulled = true;
            tire(3);
        }
        /**
         * Standing still the figure turns after the camera, once the player looks
         * around: quickly at first, then gently to a stop. It keeps its place while
         * sitting, working or fishing. The steps are made in player-animation.js.
         */
        function turnWithView(dt) {
            if (!input.turnToView) {
                return;
            }
            if (S.resting || game.angling.fishing.phase !== "idle" ||
          (game.playerAction && !MOVES[game.playerAction.type].upper)) {
                input.turnToView = false; return;
            }
            const diff = InselAdventure.MathUtils.turn(S.face, S.yaw + Math.PI);
            if (Math.abs(diff) < 0.01) {
                input.turnToView = false; return;
            }
            const most = input.stance.low > 1.3 ? 1.8 : input.stance.low > 0.5 ? 3 : 4.5;
            S.face += clamp(diff * (1 - Math.exp(-dt * 7)), -most * dt, most * dt);
        }
        /** Movement by keys and joystick; tells what the player was up to. */
        function walk(dt) {
            const wish = wishedDirection();
            let ix = wish.x, iz = wish.z;
            let ilen = Math.hypot(ix, iz);
            /* Work movements hold the player until they may be broken off. */
            const wantsToWalk = ilen > 0.05;
            if (game.playerAction && !MOVES[game.playerAction.type].upper) {
                stepAction(0, wantsToWalk);
            }
            if (game.playerAction && !MOVES[game.playerAction.type].upper) {
                ix = 0; iz = 0; ilen = 0;
            }
            if (ilen > 1) {
                ix /= ilen; iz /= ilen; ilen = 1;
            }
            if (S.resting && ilen > 0.05) {
                standUp(); ix = 0; iz = 0; ilen = 0;
            }
            input.stepStance(dt);
            /* Whoever starts to run gets up from a crouch; on the belly there is no running. */
            if (input.stance.want === 1 && ilen > 0.05 && sprintHeld()) {
                input.getUp();
            }
            const wantSprint = !(hunting && hunting.bowAim.draw.drawing) &&
        input.stance.low < 0.3 && (sprintHeld() || ilen > 0.92 && (input.joyPointer != null || Math.hypot(input.padVec.x, input.padVec.y) > 0.92));
            wadeThroughGrass(dt, ilen > 0.05, wantSprint);
            sinkIn(dt, ilen > 0.05);
            const sprint = wantSprint && !S.resting && S.stamina > 16 && S.thirst > 8 && InselAdventure.TallGrass.canSprint(game.grassHold) && footing.canSprint;
            if (wantSprint && ilen > 0.05 && !sprint && S.stamina <= 16 && !S.announced.stamina) {
                S.announced.stamina = true;
                toast(phrase("playerMovement.exhaustedCantRunTake"));
            }
            if (S.stamina > 42) {
                S.announced.stamina = false;
            }
            /* On cave floors, stairs and decks the terrain does not count. */
            const onFloor = places.floorAt(S.px, S.pz, S.py) !== null || raisedFloorAt(S.px, S.pz, S.py) !== null || S.onStone;
            const gHeight = onFloor ? home.standingHeight(S.px, S.pz, S.py) : groundH(S.px, S.pz);
            const wLevel = waterLevelAt(S.px, S.pz);
            const depth = onFloor ? Math.min(waterDepthAt(S.px, S.pz), wLevel - gHeight) : waterDepthAt(S.px, S.pz);
            updateSwimState(depth);
            let speed = (sprint ? SPRINT_SPEED : WALK_SPEED) * ilen;
            if (S.resting) {
                speed = 0;
            }
            if (S.stamina < 18) {
                speed *= 0.62;
            } else if (S.thirst < 12) {
                speed *= 0.85;
            }
            if (S.swimming) {
                speed *= S.diving ? 0.38 : 0.42;
            } else if (S.wading) {
                speed *= 0.58;
            }
            /* The grass holds back in proportion to how thick it stands; mown paths are free. */
            speed *= InselAdventure.TallGrass.pace(game.grassHold) * input.stance.pace * footing.pace;
            /* A drawn bow or wound-up spear is carried slowly and carefully. */
            if (hunting && hunting.bowAim.draw.drawing) {
                speed *= 0.35;
            }
            const force = S.resting ? 0 : windHold();
            S.speedNow = speed;
            heading = null;

            if (ilen > 0.05) {
                const fwdX = -Math.sin(S.yaw), fwdZ = -Math.cos(S.yaw);
                const rightX = Math.cos(S.yaw), rightZ = -Math.sin(S.yaw);
                let mx = fwdX * iz + rightX * ix;
                let mz = fwdZ * iz + rightZ * ix;
                const ml = Math.hypot(mx, mz) || 1;
                mx /= ml; mz /= ml;
                heading = { x: mx, z: mz };
                if (force) {
                    S.speedNow = speed *= InselAdventure.WindRules.pace(force, mx * windDir.x + mz * windDir.z);
                }
                /* Steep slopes slow the player. */
                let slopeAhead = 0;
                /* The hill above a cave mouth is no slope to climb: one walks into it. */
                if (!S.swimming && !onFloor && !places.caveAt(S.px + mx * 3, S.pz + mz * 3, S.py)) {
                    slopeAhead = (groundH(S.px + mx * 3, S.pz + mz * 3) - gHeight) / 3;
                    if (slopeAhead > 0.35) {
                        speed *= clamp(1 - (slopeAhead - 0.35) * 0.85, 0.18, 1);
                    }
                    S.speedNow = speed;
                }
                speed *= game.downhill.watch(dt, mx, mz, speed, sprint, onFloor);
                S.speedNow = speed;
                /* A jump at walking pace ends on the stone or trunk below, a sprint
                   carries across; from one stone to the next nothing holds back. */
                if (!S.grounded && !S.swimming && !sprint && !S.hopsOff && stoneFloorAt(S.px, S.pz, S.py) !== null) {
                    speed *= 0.12;
                }
                let nx = S.px + mx * speed * dt;
                let nz = S.pz + mz * speed * dt;
                if (!S.swimming && S.grounded && slopeAhead > 1.55) {
                    // Slide along the cliff contour: keep only the movement component
                    // that does not climb the face, so ramps and ledges stay usable.
                    const slopeVector = terrain.slopeVectorAt(S.px, S.pz);
                    const gradientLength = Math.hypot(slopeVector.x, slopeVector.z) || 1;
                    const uphillX = slopeVector.x / gradientLength;
                    const uphillZ = slopeVector.z / gradientLength;
                    const intoCliff = mx * uphillX + mz * uphillZ;
                    if (intoCliff > 0) {
                        const slideX = mx - uphillX * intoCliff;
                        const slideZ = mz - uphillZ * intoCliff;
                        const slideLength = Math.hypot(slideX, slideZ);
                        if (slideLength < 0.18) {
                            nx = S.px; nz = S.pz; S.speedNow = 0;
                        } else {
                            nx = S.px + slideX * speed * dt;
                            nz = S.pz + slideZ * speed * dt;
                        }
                        if (!S.announced.cliff) {
                            S.announced.cliff = true;
                            toast(phrase("playerMovement.tooSteepWalkPress"));
                            setTimeout(function () {
                                S.announced.cliff = false;
                            }, 9000);
                        }
                    }
                }
                const moved = movePlayer(nx, nz, dt);
                nx = moved.x; nz = moved.z;
                if (!S.grounded && !S.swimming) {
                    pullUp(mx, mz);
                }
                /* The sea ends eventually: at most 85 units from the coast. */
                const rr = Math.hypot(nx, nz);
                const maxR = coastRadius(Math.atan2(nz, nx)) + 85;
                if (rr > maxR) {
                    nx = nx / rr * maxR; nz = nz / rr * maxR;
                }
                S.px = nx; S.pz = nz;
                const targetFace = Math.atan2(mx, mz);
                const diff = InselAdventure.MathUtils.turn(S.face, targetFace);
                if (!game.playerView.ownEyes.on) {
                    S.face += diff * Math.min(1, dt * 11);
                }
                hungerBy(dt * (sprint ? InselAdventure.GameData.needs.hunger.sprinting : InselAdventure.GameData.needs.hunger.walking));
                /* Stamina: walking drains slowly; sprinting, uphill and swimming faster. */
                let stamRate = sprint ? 2.7 : S.diving ? 2.6 : S.swimming ? 1.9 : 0.55;
                if (slopeAhead > 0.35) {
                    stamRate += 0.85;
                }
                stamRate += footing.effort;
                tire(dt * stamRate);
                input.turnToView = false;
            } else {
                turnWithView(dt); game.downhill.rest(dt);
            }
            if (force) {
                blowAlong(InselAdventure.WindRules.drift(force, ilen > 0.05 || !S.grounded) * dt, dt);
            }
            return { wants: wantsToWalk, sprint: sprint };
        }
        /** Force of the wind on the player, 0..1. */
        function windHold() {
            if (!game.weatherNow.gust) {
                return 0;
            }
            return game.weatherNow.gust * input.stance.wind * InselAdventure.WindRules.exposure({
                inside: !!home.playerInHut() || !!places.inside(S.px, S.pz, S.py),
                diving: S.diving, swimming: S.swimming, woods: game.canopyHere
            });
        }
        /** The wind shoves the player, but never over an edge or up a slope:
            on terrain the uphill part of the gust is projected out, so only
            the contour and downhill share remains. On a built floor or stone
            the hillside underneath does not count, and in water there is no
            uphill to begin with. */
        function blowAlong(way, dt) {
            if (way <= 0 || S.sleeping) {
                return;
            }
            const onFloor = places.floorAt(S.px, S.pz, S.py) !== null || raisedFloorAt(S.px, S.pz, S.py) !== null || S.onStone;
            const push = InselAdventure.WindRules.shove(way, windDir,
                S.swimming || onFloor ? null : terrain.slopeVectorAt(S.px, S.pz));
            if (!push.x && !push.z) {
                return;
            }   // blowing straight uphill: nobody moves
            const x = S.px + push.x, z = S.pz + push.z;
            if (S.grounded && !S.swimming) {
                const len = Math.hypot(push.x, push.z);
                const ahead = home.standingHeight(S.px + push.x / len * 0.8, S.pz + push.z / len * 0.8, S.py) - S.py;
                if (Math.abs(ahead) > 0.7 || waterDepthAt(x, z) > waterDepthAt(S.px, S.pz) && waterDepthAt(x, z) > 0.4) {
                    return;
                }
            }
            const pace = S.speedNow, to = movePlayer(x, z, dt);
            S.speedNow = pace;
            S.px = to.x; S.pz = to.z;
            if (!S.announced.wind) {
                S.announced.wind = true;
                toast(phrase("playerMovement.galeForceGustsWalking"));
            }
        }
        /** Out of the stone somebody was put into, by a save, a jump on the map or letting go of a wall. */
        function freeBody() {
            if (!game.crags.at(S.px, S.pz).length || stoneFree(S.px, S.pz, 0) && !game.crags.inside(S.px, S.py + input.stance.height / 2, S.pz)) {
                return;
            }
            for (let r = 0.1; r < 4; r += 0.1) {
                for (let i = 0; i < 16; i++) {
                    const x = S.px + Math.cos(i * Math.PI / 8) * r, z = S.pz + Math.sin(i * Math.PI / 8) * r;
                    if (!stoneFree(x, z, 0) || game.crags.inside(x, S.py + input.stance.height / 2, z)) {
                        continue;
                    }
                    S.px = x; S.pz = z;
                    return;
                }
            }
        }
        /** Gravity, ground, swimming and diving. True after a deadly fall. */
        function settleBody(dt, tNow) {
            let fatalFall = false;
            game.playerView.landedWith = 0;
            freeBody();
            const gHeight = home.standingHeight(S.px, S.pz, S.py), stoneTop = stoneFloorAt(S.px, S.pz, S.py);
            const wLevel = waterLevelAt(S.px, S.pz);
            // A hut floor above the water keeps the player dry inside.
            const depth = Math.min(waterDepthAt(S.px, S.pz), wLevel - gHeight);
            updateSwimState(depth);
            let floorY = S.swimming ? wLevel - 0.95 : gHeight;
            if (S.grounded || S.swimming) {
                game.climbing.fallFrom = null;
            }
            if (S.resting) {
                S.vy = 0; S.grounded = true; S.swimming = false; S.wading = false;
                S.diving = false; S.breath = 100;
                if (S.tools.stowed) {
                    syncSwimTool();
                }
            } else if (!S.grounded) {
                if (grabLedge()) {
                    return false;
                }
                S.vy -= 19 * dt;
                const before = S.py, top = S.py + input.stance.height + Capsule.HAIR;
                S.py += S.vy * dt;
                /* A jump ends at the underside of a rock, as it does at a roof. */
                const room = S.vy > 0 ? Capsule.rise(game.crags, S.px, top, S.pz) - top : Infinity;
                if (S.py - before > room) {
                    S.py = before + Math.max(0, room); S.vy = 0;
                }
                /* Sliding down the side of a stone or trunk, not into it. */
                if (S.vy < 0 && !S.swimming) {
                    const beside = movePlayer(S.px, S.pz, dt);
                    S.px = beside.x; S.pz = beside.z;
                    /* Between two steep faces there is no way down: held fast there. */
                    if (S.py > floorY && !stoneFree(S.px, S.pz, STRIDE * 2)) {
                        S.py = floorY = before;
                    }
                }
                const ceiling = S.vy > 0 ? places.boxes.ceilingAt(S.px, S.pz, S.py + 0.9) : null;
                if (ceiling !== null && S.py + 1.72 > ceiling) {
                    S.py = ceiling - 1.72; S.vy = 0;
                }
                /* On the way up a step only lifts the feet; one lands on the way down. */
                if (S.vy > 0 && !S.swimming) {
                    S.py = Math.max(S.py, floorY);
                } else if (S.py <= floorY) {
                    const impact = -S.vy;
                    S.py = floorY; S.vy = 0; S.grounded = true;
                    game.playerView.landedWith = impact;
                    noiseBurst(0.07, 320, 0.12);
                    if (!S.swimming && game.climbing.fallFrom !== null) {
                        fatalFall = game.climbing.climbHurt(game.climbing.fallFrom - S.py);
                    } else if (!S.swimming && impact > 14) {
                        const fallDamage = Math.min(45, (impact - 14) * 2.6);
                        S.health = clamp(S.health - fallDamage, 0, 100);
                        fatalFall = S.health <= 0;
                        toast(phrase("playerMovement.hardFallHurtYourself"));
                        sfx.denied();
                        refreshHUD();
                    }
                }
            } else if (S.swimming) {
                /* Diving: C / Ctrl (or the touch button) swims down, Space (or
                   the rise button) swims up; otherwise gentle buoyancy returns
                   the player to the surface. Breath drains while the head is
                   under water and refills at the surface; empty breath forces
                   surfacing and hurts until the player can breathe again. */
                const diveHeld = !!(held("crouch") || input.keys.ControlLeft || input.keys.ControlRight || input.diveTouch);
                const riseHeld = !!(held("jump") || input.riseTouch || S.risePulse > 0);
                if (S.risePulse > 0) {
                    S.risePulse -= dt;
                }
                const minY = gHeight + 0.35;
                let targetVy;
                if (S.breath <= 0) {
                    targetVy = 2.3;
                } else if (diveHeld && depth > 1.55) {
                    targetVy = -1.75;
                } else if (riseHeld) {
                    targetVy = 2.05;
                } else if (S.diving) {
                    targetVy = 0.38;
                } else {
                    targetVy = 0;
                }
                S.vy += (targetVy - S.vy) * Math.min(1, dt * 5);
                S.py += S.vy * dt;
                if (!diveHeld && S.py >= floorY - 0.03) {
                    S.py = floorY + Math.sin(tNow * 2.1) * 0.07;
                    S.vy = 0;
                }
                /* Never clamp above the surface: in the exit band the bed is
                   closer than minY, and the old clamp lifted the body into the
                   air over the bank while still in the swim pose. */
                S.py = Math.min(Math.max(S.py, Math.min(minY, floorY + 0.05)), floorY + 0.05);
                /* Decks and piers are a ceiling for a diver below. */
                const above = places.boxes.ceilingAt(S.px, S.pz, S.py + 0.5);
                if (above !== null && above < wLevel + 0.6) {
                    S.py = Math.max(minY, Math.min(S.py, above - 1.6));
                }
                const wasDiving = S.diving;
                S.diving = S.py < wLevel - 1.28 && depth > 1.55;
                if (S.diving && !wasDiving) {
                    sfx.splash();
                }
                if (S.diving) {
                    S.breath = clamp(S.breath - dt * 100 / InselAdventure.SeaLifeRules.breathSeconds(), 0, 100);
                    if (S.breath <= 0) {
                        S.health = clamp(S.health - dt * 2.4, 0, 100);
                        if (!S.announced.breath) {
                            S.announced.breath = true;
                            toast(phrase("playerMovement.runningOutAirSurface"));
                        }
                    }
                } else {
                    S.breath = clamp(S.breath + dt * 34, 0, 100);
                    if (S.breath > 40) {
                        S.announced.breath = false;
                    }
                }
            } else if (gHeight < S.py - (S.onStone ? 0.3 : S.onCrag ? DROP : 1.35) && !home.playerInHut()) {
                // Walked off a ledge or cliff edge: fall instead of snapping down.
                S.grounded = false;
                S.vy = Math.min(S.vy, -0.5);
                /* Down a step of a crag nothing is grabbed on the way. */
                if (S.onCrag && gHeight > S.py - 1.35) {
                    S.pulled = true;
                }
                S.onStone = S.onCrag = false;
            } else {
                /* Stepping onto a stone takes a moment. */
                const onStone = !S.swimming && stoneTop !== null && stoneTop >= gHeight - 0.01 && stoneTop > groundH(S.px, S.pz) + 0.05;
                /* Steps of a crag are taken smoothly, up and down. */
                const onCrag = !S.swimming && !onStone && game.crags.standAt(S.px, S.pz, S.py) === gHeight, pace = dt * Math.max(4.5, S.speedNow * 1.8);
                S.py = onStone ? Math.min(gHeight, S.py + dt * 3.6) : onCrag || S.onCrag ? clamp(gHeight, S.py - pace, S.py + pace) : gHeight;
                S.onCrag = onCrag || S.onCrag && Math.abs(S.py - gHeight) > 0.01;
                S.onStone = onStone;
                S.diving = false;
                S.breath = clamp(S.breath + dt * 40, 0, 100);
            }
            return fatalFall;
        }

        return {
            movePlayer, wayIsClear, wishedDirection, walk, settleBody
        };
    }

    InselAdventure.PlayerMovement = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.PlayerMovement;
    }
})(typeof window !== "undefined" ? window : globalThis);
