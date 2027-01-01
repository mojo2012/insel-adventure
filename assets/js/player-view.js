/**
 * Insel Adventure - the animated figure and the camera.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.camera)) {
        require("./data/camera.js");
    }
    const { behind: BEHIND, most: MOST, lower: LOWER, near: NEAR, above: ABOVE, aiming: AIMING, eyes: EYES, ...CAMERA } = InselAdventure.GameData.camera;

    function create(THREE, game) {
        const {
            clamp, lerp, smooth, reducedMotion, waterLevelAt, groundH, camera, fading, player, pParts, vineRocks, rockArches, places,
            S, parts, home, hunting, angling, footing, input, climbing
        } = game;


        let landedWith = 0;   // fall speed at the moment of landing, else 0
        const playerAnimation = InselAdventure.PlayerAnimation.create(THREE, pParts, { reducedMotion: reducedMotion });
        /** Height of the ground below a point of the body frame. */
        function groundBelow(x, z) {
            if (S.swimming || InselAdventure.Abilities.SleepingPlace.of(S.restingOn) && !(game.restMove && game.restMove.walk)) {
                return 0;
            }
            const c = Math.cos(S.face), s = Math.sin(S.face);
            return home.standingHeight(S.px + c * x + s * z, S.pz - s * x + c * z, S.py) - S.py;
        }
        const grasp = new InselAdventure.ClimbHolds.Grasp(climbing.climber());
        function animatePlayer(dt, tNow) {
            playerAnimation.update(dt, {
                time: tNow, speed: S.speedNow, face: S.face, grounded: S.grounded, vy: S.vy, landed: landedWith,
                wading: S.wading, swimming: S.swimming, diving: S.diving,
                torch: S.torch > 0,
                climb: climbing.climb && !climbing.climb.fall ? climbing.climb : null, holds: grasp.update(dt, player, climbing.held(), climbing.climb && climbing.climb.ledge ? climbing.climb.ledge.ledge : null),
                carrying: !climbing.climb && S.tools.equipped !== "hand" && S.tools[S.tools.equipped] ? S.tools.equipped : null,
                skid: S.skid, brake: game.downhill.brake, wobble: game.downhill.lost,
                ground: groundBelow, rest: S.resting && !(game.restMove && game.restMove.walk) ? game.restMove : null, low: input.stance.low,
                action: hunting && hunting.bowAim.draw.drawing
                    ? { type: hunting.bowAim.weapon.move,
                        t: InselAdventure.PlayerAnimation.aimedAt(hunting.bowAim.draw.power), pitch: hunting.bowAim.elevation, walk: 0 }
                    : game.playerAction && (game.playerAction.t > 0 || !game.playerAction.walk) ? game.playerAction : null,
                fishing: angling.fishing.phase !== "idle", reeling: angling.fishing.phase === "reeling", bite: angling.fishing.phase === "bite"
            });
        }

        let camReach = 20;   // how far the camera currently is, where walls limit it
        /* Through the eyes of the figure: when the player wants it, in tight rooms and
           where rock leaves the camera no room behind. share runs from the camera behind
           (0) to the eyes (1); pitch is the outside view to return to. */
        const SQUEEZED = EYES.squeezed, ROOMY = EYES.roomy;   // metres left for the camera
        const ownEyes = {
            on: false, wait: 0, share: 0, pitch: 0, wanted: false, refused: false,
            want: function (on) {
                ownEyes.wanted = on; ownEyes.refused = false;
            },
            /** The key: into the eyes or out of them, also where the game chose them itself. */
            toggle: function () {
                if (S.mode !== "playing") {
                    return;
                }
                const inside = ownEyes.wanted || ownEyes.on;
                ownEyes.wanted = !inside; ownEyes.refused = inside;
                ownEyes.wait = 1;
            }
        };
        function tightRoom() {
            if (S.mode === "menu" || climbing.climb || S.diving || S.swimming) {
                return false;
            }
            if (home.playerInHut() || parts.roofed(S.px, S.pz, S.py)) {
                return true;
            }
            if (camReach < Math.min(game.camDist, ownEyes.on ? ROOMY : SQUEEZED) - 0.05) {
                return true;
            }
            const room = places.inside(S.px, S.pz, S.py);
            return !!room && (!room.roof || room.roof - S.py < EYES.roof);
        }
        /** Aiming bow or spear, or looking after the shot. */
        function overShoulder() {
            return !!hunting && (hunting.bowAim.draw.drawing || hunting.bowAim.watching > 0);
        }
        function updateOwnEyes(dt) {
            /* Nothing flips the view while bow or spear are aimed, and until one has seen where the shot went. */
            if (overShoulder()) {
                return;
            }
            const tight = tightRoom();
            if (!tight) {
                ownEyes.refused = false;
            }
            /* Sliding and tumbling is seen from outside: through the eyes everything would spin. */
            const eyes = !S.skid && (ownEyes.wanted || tight && !ownEyes.refused);
            /* A step through a gate or out for a moment does not flip the view. */
            ownEyes.wait = eyes === ownEyes.on ? 0 : ownEyes.wait + dt;
            if (ownEyes.wait > (ownEyes.wanted ? 0 : eyes ? EYES.wait.in : EYES.wait.out)) {
                ownEyes.on = eyes; ownEyes.wait = 0;
                if (eyes) {
                    ownEyes.pitch = S.pitch; S.pitch = EYES.pitch;
                } else {
                    S.pitch = ownEyes.pitch;
                }
            }
            ownEyes.share = clamp(ownEyes.share + (ownEyes.on ? dt : -dt) / EYES.change, 0, 1);
        }
        /** Where the picture through the own eyes begins, metres. Its corners have to stay
            inside the body, which is round at the top (capsule.js): farther off they reach into stone. */
        const EYES_NEAR = EYES.near;
        /* Where the eyes are against the feet, in the frame of the body, followed softly so that work
           does not shake the view. own: how much they are the eyes of the figure (1) and not those of
           somebody walking (0), which look out just ahead of the body. */
        const head = new THREE.Vector3(), headAt = { x: 0, y: InselAdventure.GameData.movement.stance.eye[0], z: 0, own: 0, known: false };
        function followHead(dt) {
            player.updateWorldMatrix(false, true);
            /* On the feet the eyes keep their height; climbing, lying and in the water they have that of the
               figure. Lying and in the water they are in its place too, but the face of a climber is so
               close to the wall that the picture would cut it open. */
            const inBed = (InselAdventure.Abilities.SleepingPlace.of(S.restingOn) || {}).pose === "edge" || game.restMove && game.restMove.lay > 0, own = S.swimming || S.diving || inBed, free = own || climbing.climb;
            function reached(/** @type {number} */ speed) {
                return headAt.known ? 1 - Math.exp(-dt * speed) : 1;
            }
            const eyesY = head.setFromMatrixPosition(pParts.eyes.matrixWorld).y;
            if (!own) {
                head.setFromMatrixPosition(pParts.head.matrixWorld);
            }
            let y = free ? eyesY - S.py : (S.resting ? EYES.sitting : input.stance.eye) - footing.sink;
            if (S.swimming && !S.diving) {
                /* The whole picture stays above the water, not only the eyes. */
                y = Math.max(y, waterLevelAt(S.px, S.pz) + ballOf(EYES_NEAR) - S.py);
            }
            /* Sideways and forward the head bobs with every stride; the eyes
               follow that only faintly and slowly, or the picture pumps. */
            const share = own ? 1 : EYES.follows.share, aside = reached(own ? EYES.follows.own : EYES.follows.aside);
            const dx = clamp(head.x - S.px, -EYES.follows.most, EYES.follows.most) * share, dz = clamp(head.z - S.pz, -EYES.follows.most, EYES.follows.most) * share, c = Math.cos(S.face), s = Math.sin(S.face);
            headAt.x += (c * dx - s * dz - headAt.x) * aside; headAt.z += (s * dx + c * dz - headAt.z) * aside;
            headAt.own += ((own ? 1 : 0) - headAt.own) * aside;
            headAt.y += (y - headAt.y) * reached(free ? EYES.follows.freely : EYES.follows.walking);
            headAt.known = true;
        }
        /* What hangs on the back would reach into the picture when the body leans. */
        let stowedSeen = true;
        function showStowed(seen) {
            /* Nor does one lie down on it. */
            if (game.restMove && game.restMove.lay > 0.05) {
                seen = false;
            }
            if (seen === stowedSeen) {
                return;
            }
            stowedSeen = seen;
            Object.keys(pParts.beltTools).forEach(function (type) {
                pParts.beltTools[type].traverse(function (o) {
                    o.layers.set(seen ? 0 : 1);
                });
            });
        }
        /** The own head is no part of what its eyes see. Its shadow stays. */
        function showHead(/** @type {boolean} */ seen) {
            pParts.ownHead.forEach(function (/** @type {any} */ o) {
                o.layers.set(seen ? 0 : InselAdventure.SunShadow.SHADOW_ONLY);
            });
        }
        /** The view from outside: the figure is whole. */
        function outside() {
            headAt.known = false; showStowed(true); showHead(true);
        }
        /** The room the camera needs so that its picture, which begins this near, cuts nothing open. */
        function ballOf(/** @type {number} */ near) {
            return InselAdventure.CameraRoom.ball(near, camera.fov, camera.aspect);
        }
        function orbitCam(dt, tNow, slowOrbit) {
            if (!slowOrbit) {
                updateOwnEyes(dt);
            } else if (ownEyes.on) {
                S.pitch = ownEyes.pitch; ownEyes.on = false; ownEyes.share = 0;
            }
            chaseCam(dt, slowOrbit);
            /* Aiming bow or spear is never through the eyes, even when the
               player chose that view: the camera slides over the shoulder
               instead (chaseCam), and the eyes return after the shot. */
            if (overShoulder()) {
                outside(); return;
            }
            if (slowOrbit || !ownEyes.share) {
                outside(); return;
            }
            followHead(dt);
            const share = smooth(0, 1, ownEyes.share), flat = Math.cos(S.pitch);
            const stride = S.grounded && !S.resting && S.speedNow > 0.1 && !reducedMotion ? Math.sin(tNow * EYES.stride.rate) * EYES.stride.high : 0;
            let ahead = EYES.ahead.level + EYES.ahead.down * Math.max(0, Math.sin(S.pitch));   // looking down past the chest
            /* On the front of the head, just ahead of the nose. That is well inside
               the body, which no stone gets into (capsule.js). */
            ahead = Math.max(ahead, EYES.ahead.least) * (1 - headAt.own);
            const c = Math.cos(S.face), s = Math.sin(S.face), aside = { x: c * headAt.x + s * headAt.z, z: c * headAt.z - s * headAt.x };
            let eyes = places.eyesAt({ x: S.px + aside.x - Math.sin(S.yaw) * ahead, y: S.py + headAt.y + stride, z: S.pz + aside.z - Math.cos(S.yaw) * ahead }, S.px, S.pz, S.py);
            /* Next to stone the eyes go back towards the middle of the body: lying in a
               crack they would otherwise be so near that the picture cuts the stone open. */
            const tall = input.stance.height + InselAdventure.Capsule.HAIR;
            eyes = InselAdventure.CameraRoom.back(game.crags, eyes, { x: S.px, y: S.py + tall - Math.min(InselAdventure.Capsule.RADIUS, tall / 2), z: S.pz }, ballOf(EYES_NEAR));
            camera.position.set(lerp(camera.position.x, eyes.x, share), lerp(camera.position.y, eyes.y, share), lerp(camera.position.z, eyes.z, share));
            camera.lookAt(camera.position.x - Math.sin(S.yaw) * flat, camera.position.y - Math.sin(S.pitch), camera.position.z - Math.cos(S.yaw) * flat);
            if (camera.near !== EYES_NEAR) {
                camera.near = EYES_NEAR; camera.updateProjectionMatrix();
            }
            /* One sees one's own arms and body, but not on the way through the back. */
            const within = share > EYES.inside;
            if (within) {
                player.visible = share > 0.98;
            }
            showStowed(!within); showHead(!within);
            if (share > 0.55 && !climbing.climb && !S.resting && !(game.playerAction && !InselAdventure.PlayerAnimation.ACTIONS[game.playerAction.type].upper)) {
                S.face = S.yaw + Math.PI;
            }
        }
        /* The view behind the main menu (menu-view.js), chosen anew when the player stands elsewhere. */
        let menuSeen = null;
        function menuTop(x, z) {
            return Math.max(groundH(x, z), waterLevelAt(x, z));
        }
        function menuView() {
            if (menuSeen && menuSeen.px === S.px && menuSeen.pz === S.pz && menuSeen.py === S.py) {
                return menuSeen;
            }
            const at = { x: S.px, y: Math.max(S.py, menuTop(S.px, S.pz)), z: S.pz };
            menuSeen = Object.assign(InselAdventure.MenuView.choose(at, {
                top: menuTop,
                free: function (from, to) {
                    const x = to.x - from.x, y = to.y - from.y, z = to.z - from.z, way = Math.hypot(x, y, z);
                    return [places, vineRocks, rockArches, game.crags].every(function (rock) {
                        return rock.sight(from.x, from.y, from.z, x / way, y / way, z / way, way) >= way - 0.01;
                    });
                },
                trees: fading.treesNear(S.px, S.pz, InselAdventure.MenuView.REACH)
            }), { at: at, px: S.px, py: S.py, pz: S.pz });
            return menuSeen;
        }
        /** How far above the eyes the camera at (cx, cz) has to be so that no ground
            lies between: on a slope it looks over the hill, never from inside it. */
        function groundRise(eyeY, cx, cz) {
            let steepest = -1e9;
            const steps = 14;
            for (let i = 2; i <= steps; i++) {
                const f = i / steps, x = lerp(S.px, cx, f), z = lerp(S.pz, cz, f);
                steepest = Math.max(steepest, (groundH(x, z) + 0.7 * f - eyeY) / f);
            }
            return steepest;
        }
        function groundSight(eyeY, dx, dy, dz, limit) {
            for (let s = 0.5; s < limit; s += 0.5) {
                if (groundH(S.px + dx * s, S.pz + dz * s) + 0.15 > eyeY + dy * s) {
                    return Math.max(0.3, s - 0.5);
                }
            }
            return limit;
        }
        /** How far a ray from the head gets, past every solid thing that can stop it. */
        function sight(/** @type {number} */ eyeY, /** @type {number} */ dx, /** @type {number} */ dy, /** @type {number} */ dz, /** @type {number} */ limit) {
            return [places, vineRocks, rockArches, game.crags].reduce(function (free, solid) {
                return solid.sight(S.px, eyeY, S.pz, dx, dy, dz, free);
            }, limit);
        }
        /* Aiming bow or spear: the camera slides sideways, over the
           shoulder, and closer, so the white flight dots are seen from
           the side and their arc can be judged - from directly behind,
           the whole arc foreshortens into a short upright stroke.
           aimSide runs 0 (behind) to 1 (over the shoulder) and eases
           both ways, so drawing and loosing never jump the picture. */
        let aimSide = 0;
        function chaseCam(dt, slowOrbit) {
            if (slowOrbit && !reducedMotion) {
                S.yaw += dt * CAMERA.menu;
            }
            if (hunting) {
                const over = climbing.climb || S.swimming || S.skid || S.resting || hunting.bowAim.draw.drawing;
                hunting.bowAim.watching = over ? 0 : Math.max(0, hunting.bowAim.watching - dt);
            }
            const aiming = !slowOrbit && overShoulder() && S.mode === "playing";
            aimSide = clamp(aimSide + (aiming ? dt / AIMING.in : -dt / AIMING.out), 0, 1);
            const aimBlend = smooth(0, 1, aimSide);
            /* Inside a hut the camera moves closer; while diving it follows
               under water, closer and above the seabed instead of the surface. */
            const down = (S.diving || S.resting ? 0 : InselAdventure.Stance.at(LOWER.stance, input.stance.low)) + footing.sink * LOWER.sunk;
            const d = home.playerInHut() ? Math.min(game.camDist, MOST.hut)
                : S.diving ? Math.min(game.camDist, MOST.diving) : game.camDist;
            /* While looking through the eyes: where the camera would be otherwise. */
            const pitch = ownEyes.on ? ownEyes.pitch : S.pitch;
            let cx = S.px + Math.sin(S.yaw) * Math.cos(pitch) * d;
            let cz = S.pz + Math.cos(S.yaw) * Math.cos(pitch) * d;
            let cy = S.py + BEHIND.turns - down + Math.sin(pitch) * d;
            const room = !S.diving && places.inside(S.px, S.pz, S.py);
            if (!room && !S.diving && !slowOrbit) {
                const eyes = S.py + BEHIND.looks - down, flat = Math.hypot(cx - S.px, cz - S.pz), rise = Math.min(groundRise(eyes, cx, cz), flat * ABOVE.hill);
                if (cy < eyes + rise) {
                    /* Up over the hill, but not farther away. */
                    const share = Math.min(1, d / Math.hypot(flat, rise));
                    cx = S.px + (cx - S.px) * share; cz = S.pz + (cz - S.pz) * share; cy = eyes + rise * share;
                }
            }
            function lens(near) {
                if (camera.near !== near) {
                    camera.near = near; camera.updateProjectionMatrix();
                }
            }
            lens(room ? NEAR.inside : NEAR.outside);
            let lookY = S.py + (S.diving ? BEHIND.diving : BEHIND.looks - down);
            if (room || !slowOrbit) {
                /* Never behind a wall: come closer instead. */
                const eyeY = S.py + BEHIND.looks - down, vx = cx - S.px, vy = cy - eyeY, vz = cz - S.pz, reach = Math.hypot(vx, vy, vz);
                let free = sight(eyeY, vx / reach, vy / reach, vz / reach, Math.min(reach, room ? MOST.cave : reach));
                /* A wall of earth steeper than that. */
                if (!room && !S.diving) {
                    free = groundSight(eyeY, vx / reach, vy / reach, vz / reach, free);
                }
                camReach = free < camReach ? free : Math.min(free, camReach + dt * BEHIND.comes);
                if (camReach < reach - 0.01) {
                    cx = S.px + vx / reach * camReach;
                    cy = eyeY + vy / reach * camReach;
                    cz = S.pz + vz / reach * camReach;
                    cy = Math.max(cy, waterLevelAt(cx, cz) + ABOVE.water);
                    if (!room) {
                        cy = Math.max(cy, groundH(cx, cz) + ABOVE.wall);
                        if (camReach < NEAR.close) {
                            lens(NEAR.slope);
                        }   // the slope beside a close camera must not be cut open
                    }
                    player.visible = camReach > CAMERA.hides;
                } else {
                    player.visible = true;
                }
            } else {
                player.visible = true;
            }
            const minY = S.diving
                ? groundH(cx, cz) + ABOVE.seabed
                : Math.max(groundH(cx, cz), waterLevelAt(cx, cz)) + ABOVE.ground;
            if (cy < minY) {
                cy = minY;
            }
            /* Whoever dives keeps the view under water. */
            const deepest = waterLevelAt(cx, cz) - ABOVE.under;
            if (S.diving && S.py + 1.2 < deepest && minY < deepest) {
                cy = Math.min(cy, deepest);
            }
            let lookX = S.px, lookZ = S.pz;
            if (aimBlend > 0) {
                /* Over the right shoulder: back a little, well to the side,
                   looking past the figure along the shot, raised and lowered
                   with the aim. The figure stands left in the picture and
                   the arc of dots crosses it from the side. A wall or slope
                   on that side pulls the camera in along the same ray, so
                   it never ends up inside the hill. */
                const fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw);
                const rx = Math.cos(S.yaw), rz = -Math.sin(S.yaw);
                let ax = S.px - fx * AIMING.back + rx * AIMING.right;
                let az = S.pz - fz * AIMING.back + rz * AIMING.right;
                let ay = S.py + AIMING.high - down;
                const eyeY2 = S.py + BEHIND.looks - down;
                const wx = ax - S.px, wy = ay - eyeY2, wz = az - S.pz;
                const want = Math.hypot(wx, wy, wz);
                let clear = sight(eyeY2, wx / want, wy / want, wz / want, want);
                clear = groundSight(eyeY2, wx / want, wy / want, wz / want, clear);
                if (clear < want) {
                    const pull = Math.max(clear, AIMING.nearest) / want;
                    ax = S.px + wx * pull; ay = eyeY2 + wy * pull; az = S.pz + wz * pull;
                }
                ay = Math.max(ay, Math.max(groundH(ax, az), waterLevelAt(ax, az)) + AIMING.ground);
                const elevation = hunting.bowAim.elevation || 0;
                cx = lerp(cx, ax, aimBlend);
                cy = lerp(cy, ay, aimBlend);
                cz = lerp(cz, az, aimBlend);
                lookX = lerp(lookX, S.px + fx * AIMING.ahead, aimBlend);
                lookY = lerp(lookY, S.py + AIMING.looks - down + elevation * AIMING.tilt, aimBlend);
                lookZ = lerp(lookZ, S.pz + fz * AIMING.ahead, aimBlend);
                player.visible = true;
            }
            /* The ray can pass a gap and still leave the camera in the stone beside it,
               or so near that the picture cuts it open: then the picture begins
               closer, and the camera keeps out of the stone. */
            let spot = { x: cx, y: cy, z: cz };
            if (!InselAdventure.CameraRoom.free(game.crags, cx, cy, cz, ballOf(camera.near))) {
                const near = { x: S.px, y: S.py + BEHIND.looks - down, z: S.pz };
                /** @type {{ x: number, y: number, z: number } | null} */
                let found = null;
                for (let lenses = [NEAR.slope, EYES_NEAR], i = 0; i < lenses.length && !found; i++) {
                    lens(Math.min(camera.near, Number(lenses[i])));
                    found = InselAdventure.CameraRoom.clear(game.crags, spot, near, ballOf(camera.near));
                }
                /* Aside, but not into the ground. */
                if (found) {
                    spot = found; spot.y = Math.max(spot.y, Math.min(cy, groundH(spot.x, spot.z) + ballOf(camera.near)));
                }
            }
            camera.position.set(spot.x, spot.y, spot.z);
            camera.lookAt(lookX, lookY, lookZ);
        }

        return {
            get landedWith() {
                return landedWith;
            }, set landedWith(value) {
                landedWith = value;
            }, animatePlayer, playerAnimation, ownEyes, orbitCam, menuTop, menuView
        };
    }

    InselAdventure.PlayerView = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.PlayerView;
    }
})(typeof window !== "undefined" ? window : globalThis);
