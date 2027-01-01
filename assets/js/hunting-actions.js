/**
 * Insel Adventure - bow and spear: aiming, projectiles, game and its meat.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(THREE, game) {
        const {
            clamp, models, waterLevelAt, groundH, scene, camera, tire, forestStreamer, treeRegistry, boulders, refreshToolVisibility, seaLife,
            ITEMS, controlHeading, S, hunt, wildlife, noiseBurst, sfx, discoverItem, happened, equipTool, toast, refreshHUD, bumpChip, beginAction,
            absHours, chipBurst
        } = game;

        const Hunt = InselAdventure.Hunt, HUNTING = InselAdventure.GameData.hunting, BODY = HUNTING.body;
        const Tools = InselAdventure.Tools, { Butchers, Throws, Weapon } = InselAdventure.ToolAbilities, Animals = InselAdventure.Animals,
            { Grabbed, Health, LeavesCarcass, Meat, Schools, ShiesAway } = InselAdventure.AnimalAbilities;
        /** The weapon this flies from. @param {string} kind "arrow", "spear" */
        function weaponOf(kind) {
            return Tools.able(Weapon).find(function (weapon) {
                return weapon.missile === kind;
            });
        }

        /* ---------- Hunting: bow, spear, projectiles ---------- */
        let projectiles = [];
        let thrownSpear = null;
        function projectileMesh(kind) {
            const g = new THREE.Group(), made = models.piece("tools/" + kind).group;
            /* Tools stand upright in their files, here the tip flies ahead. */
            made.rotation.x = Math.PI / 2;
            g.add(made);
            scene.add(g);
            return g;
        }
        function aimDirection() {
            const flat = Math.cos(S.pitch);
            return {
                x: -Math.sin(S.yaw) * flat,
                y: -Math.sin(S.pitch) + 0.06,
                z: -Math.cos(S.yaw) * flat
            };
        }
        function launchProjectile(kind, speed, velocity, from, remote) {
            const dir = aimDirection();
            const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
            if (!remote) {
                S.face = Math.atan2(dir.x, dir.z);
            }
            const p = {
                kind: kind,
                x: from ? from.x : S.px + dir.x * 0.6,
                y: from ? from.y : S.py + 1.45,
                z: from ? from.z : S.pz + dir.z * 0.6,
                vx: velocity ? velocity.x : dir.x / len * speed,
                vy: velocity ? velocity.y : dir.y / len * speed,
                vz: velocity ? velocity.z : dir.z / len * speed,
                mesh: projectileMesh(kind), life: 6, stuck: false, remote: !!remote,
                /* Past its carrying range the shot is spent and falls. */
                ox: 0, oz: 0, spent: false,
                weapon: weaponOf(kind), range: weaponOf(kind).settings.range
            };
            p.ox = p.x; p.oz = p.z;
            p.mesh.position.set(p.x, p.y, p.z);
            p.mesh.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
            projectiles.push(p);
            return p;
        }
        /* ---------- Aiming bow and spear over the shoulder ----------
           Holding the action with the bow or spear equipped draws the
           string or winds up the throw while the camera slides to the
           side (player-view.js), so the arc of the flight is seen from
           the side instead of foreshortened from behind. White dots
           show the flight path with gravity drop and a ring marks
           where the arrow or spear will land; both follow the aim and
           the growing power, and the dots end where the shot is spent
           (BowAim.maxRange). Mouse, touch drag, arrow keys and the
           gamepad's right stick aim (sideways turns the figure, up/down
           raises and lowers the shot); letting go looses it along the
           dots, Esc / right mouse / tool switch lowers the weapon
           without spending anything. A spear still thrusts in melee
           when game stands close in front (interaction-prompt). */
        const /** @type {any} */ bowAim = {
            draw: new InselAdventure.BowAim.Draw(), source: null, kind: null, weapon: null,
            elevation: 0.05, releasedAt: 0, loose: false,
            watching: 0   // seconds the camera still looks after the shot (player-view.js)
        };
        function bowDrawing() {
            return bowAim.draw.drawing;
        }
        function canAim(kind) {
            return S.mode === "playing" && !S.sleeping && S.tools[kind] && !!Tools.skill(kind, Weapon) &&
        S.tools.equipped === kind && !S.swimming && !S.diving && !game.climbing.climb && !S.skid &&
        !S.resting && S.grounded && game.input.stance.want < 2 &&
        !document.body.classList.contains("dialogOpen") && !game.menus.choiceMenuOpen() &&
        !game.openCabinet && !S.inventoryOpen && !S.logbookOpen &&
        !(thrownSpear && thrownSpear.kind === kind);
        }
        /** Begin drawing/winding up; source: "key" | "mouse" | "touch" | "pad". */
        function startAim(kind, source) {
            if (bowDrawing() || !canAim(kind)) {
                return false;
            }
            const weapon = Tools.skill(kind, Weapon);
            if (weapon.missile !== kind && (S.inv[weapon.missile] || 0) < 1) {
                toast(weapon.says("empty"));
                sfx.denied();
                return false;
            }
            if (S.stamina < weapon.settings.stamina) {
                toast(phrase("huntingActions.exhaustedRestSitDown"));
                sfx.denied();
                return false;
            }
            if (game.playerAction && !game.MOVES[game.playerAction.type].upper) {
                game.playerAction = null;
            }
            /* Keys, touch and gamepad aim where the figure faces; the mouse
               already aims with the view, so its direction stays. */
            if (game.inputMode !== "mouse") {
                S.yaw = S.face + Math.PI;
            }
            bowAim.kind = kind;
            bowAim.weapon = weapon;
            bowAim.elevation = 0.05;
            bowAim.source = source;
            bowAim.loose = false;
            bowAim.draw.start();
            noiseBurst(0.10, weapon.settings.sound, 0.05);
            return true;
        }
        /** The same with what is in the hand, for the interact key. */
        function startBowDraw(source) {
            return startAim(S.tools.equipped, source || "key");
        }
        /** Lower the weapon without a shot; nothing is spent. */
        function cancelAim(quiet) {
            if (!bowAim.draw.cancel()) {
                return false;
            }
            bowAim.source = null;
            bowAim.kind = null;
            hideTrajectory();
            if (!quiet) {
                noiseBurst(0.08, 900, 0.04);
            }
            return true;
        }
        function cancelBowDraw(quiet) {
            return cancelAim(quiet);
        }
        /**
         * Where the shot starts and how fast it leaves right now, sway of
         * a long hold included, so the white dots and the real flight
         * always agree.
         */
        function aimShot(tNow) {
            const sway = bowAim.draw.sway();
            const yaw = S.yaw + Math.sin(tNow / 0.64) * sway;
            const pitch = -bowAim.elevation + Math.cos(tNow / 0.53) * sway * 0.7;
            const dir = InselAdventure.BowAim.direction(yaw, pitch);
            const speed = InselAdventure.BowAim.speedFor(bowAim.weapon.settings, bowAim.draw.power);
            const shoulderY = S.py - game.footing.sink + game.input.stance.eye - 0.07;
            return {
                from: { x: S.px + dir.x * 0.45, y: shoulderY + dir.y * 0.45,
                    z: S.pz + dir.z * 0.45 },
                velocity: { x: dir.x * speed, y: dir.y * speed, z: dir.z * speed },
                dir: dir, speed: speed
            };
        }
        /** What a point of the flight would hit, in projectile order. */
        function flightStop(p) {
            let hit = null;
            wildlife.list().forEach(function (a) {
                if (hit || a.dead) {
                    return;
                }
                if (hitsAnimal(p, a)) {
                    hit = "animal";
                }
            });
            if (hit) {
                return hit;
            }
            if (projectileSolid(p.x, p.y, p.z)) {
                return "solid";
            }
            const wl = waterLevelAt(p.x, p.z);
            if (p.y <= wl && wl > groundH(p.x, p.z)) {
                return "water";
            }
            if (p.y <= groundH(p.x, p.z) + 0.05) {
                return "ground";
            }
            return null;
        }
        /* The white flight dots: a row of round dots along the arc,
           drawn over the world so the landing point stays visible,
           with a ring and dot at impact. Dots, not a line: from the
           side camera each dot is a step of the flight, and the gaps
           between them show how fast and how far it still carries.
           The dot has a dark rim so it reads against a bright sky. */
        const TRAJ_MAX = 160;
        const trajGeo = new THREE.BufferGeometry();
        trajGeo.setAttribute("position", new THREE.BufferAttribute(
            new Float32Array(TRAJ_MAX * 3), 3));
        const trajLine = (function () {
            const cv = document.createElement("canvas"); cv.width = cv.height = 64;
            const c = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d"));
            c.beginPath(); c.arc(32, 32, 26, 0, 6.2832);
            c.fillStyle = "rgba(30,26,20,0.55)"; c.fill();
            c.beginPath(); c.arc(32, 32, 19, 0, 6.2832);
            c.fillStyle = "rgba(255,255,255,0.98)"; c.fill();
            const dots = new THREE.Points(trajGeo, new THREE.PointsMaterial({
                map: new THREE.CanvasTexture(cv), size: 0.30, sizeAttenuation: true,
                transparent: true, opacity: 0.95, depthTest: false,
                depthWrite: false }));
            dots.visible = false; dots.renderOrder = 20;
            dots.frustumCulled = false;
            scene.add(dots);
            return dots;
        })();
        const impactMark = new THREE.Group();
        const impactRing = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.23, 28),
            new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true,
                opacity: 0.95, depthTest: false, depthWrite: false,
                side: THREE.DoubleSide }));
        const impactDot = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16),
            impactRing.material);
        impactMark.add(impactRing, impactDot);
        impactMark.visible = false; impactMark.renderOrder = 21;
        impactRing.renderOrder = 21; impactDot.renderOrder = 21;
        scene.add(impactMark);
        function hideTrajectory() {
            trajLine.visible = false;
            impactMark.visible = false;
        }
        function updateTrajectory(tNow) {
            const shot = aimShot(tNow);
            const path = InselAdventure.BowAim.trajectory(shot.from, shot.velocity,
                flightStop, bowAim.weapon.settings.range);
            /* One dot every step of the flight, a little wider apart the
               farther it flies, so the whole arc stays a readable row. */
            const pos = trajGeo.attributes.position.array;
            let count = 0;
            /* The first dot waits until the shot has left the figure. */
            const spacing = bowAim.weapon.settings.dots;
            let walked = -1.1;
            for (let i = 1; i < path.points.length && count < TRAJ_MAX; i++) {
                const a = path.points[i - 1], b = path.points[i];
                walked += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
                if (walked < spacing) {
                    continue;
                }
                walked = 0;
                pos[count * 3] = b.x; pos[count * 3 + 1] = b.y;
                pos[count * 3 + 2] = b.z;
                count++;
            }
            trajGeo.setDrawRange(0, count);
            trajGeo.attributes.position.needsUpdate = true;
            trajLine.visible = count > 0;
            impactMark.position.set(path.impact.x, path.impact.y, path.impact.z);
            impactMark.quaternion.copy(camera.quaternion);
            /* The ring grows with its distance, so a far landing point
               reads as clearly as a near one. */
            const far = Math.hypot(path.impact.x - camera.position.x,
                path.impact.y - camera.position.y,
                path.impact.z - camera.position.z);
            const pulse = (1 + Math.sin(tNow * 6) * 0.12) *
        Math.max(1, Math.min(3.2, far * 0.055));
            impactMark.scale.set(pulse, pulse, pulse);
            impactMark.visible = !!path.hit;
            return path;
        }
        /** Loose the arrow / throw the spear along the white dots. */
        function releaseAim() {
            if (!bowDrawing()) {
                return false;
            }
            const kind = bowAim.kind, weapon = bowAim.weapon, itself = weapon.missile === kind;
            const shot = aimShot(performance.now() / 1000);
            const drawn = bowAim.draw.power;
            bowAim.draw.release();
            bowAim.source = null;
            bowAim.kind = null;
            bowAim.releasedAt = performance.now();
            hideTrajectory();
            if (!itself) {
                if ((S.inv[weapon.missile] || 0) < 1) {
                    return false;
                }
                S.inv[weapon.missile] -= 1;
            } else {
                tire(weapon.settings.loose);
                beginAction("throw", { x: S.px + Math.sin(S.face),
                    z: S.pz + Math.cos(S.face), r: 0.4, stay: true }, null);
                if (game.playerAction) {
                    game.playerAction.t = InselAdventure.PlayerAnimation.aimedAt(drawn);   // the arm is back already
                }
            }
            S.face = Math.atan2(shot.dir.x, shot.dir.z);
            noiseBurst(0.12, weapon.settings.sound + 300, 0.14);
            bowAim.watching = InselAdventure.GameData.camera.aiming.watches;
            const p = launchProjectile(weapon.missile,
                shot.speed, shot.velocity, shot.from);
            if (itself) {
                thrownSpear = p;
                refreshToolVisibility();
            }
            if (game.session.mp.role) {
                const msg = { t: "shot", id: game.session.mp.myId,
                    shot: { kind: p.kind, x: p.x, y: p.y, z: p.z,
                        vx: p.vx, vy: p.vy, vz: p.vz } };
                if (game.session.mp.role === "host") {
                    game.session.mpBroadcast(msg);
                } else {
                    game.session.mpSend(game.session.mp.hostConn, msg);
                }
            }
            refreshHUD();
            game.saving.saveGame("action");
            return true;
        }
        /** The mouse button is up: a mere click still draws far enough for a real shot. */
        function releaseClick() {
            if (!bowDrawing()) {
                return;
            }
            if (bowAim.draw.held < HUNTING.draw.click) {
                bowAim.loose = true;
            } else {
                releaseAim();
            }
        }
        function releaseBowDraw() {
            return releaseAim();
        }
        /** A shot from another player: show the flight, resolve nothing. */
        function remoteShot(shot) {
            if (!shot) {
                return;
            }
            launchProjectile(weaponOf(shot.kind) ? shot.kind : "arrow", 0,
                { x: shot.vx, y: shot.vy, z: shot.vz },
                { x: shot.x, y: shot.y, z: shot.z }, true);
        }
        /** Advance the draw, the arrow-key aim and the white dots. */
        function updateBowAim(dt, tNow) {
            if (!bowDrawing()) {
                hideTrajectory(); return;
            }
            if (!canAim(bowAim.kind)) {
                cancelAim(true); return;
            }
            const cost = bowAim.draw.step(dt);
            tire(cost);
            S.face = S.yaw + Math.PI;
            /* Arrow keys aim while holding: left/right turn, up/down raise
               and lower the shot (WASD still walks, slowly). */
            const keys = game.input && game.input.keys;
            if (keys) {
                if (keys.ArrowLeft) {
                    S.yaw += dt * 1.6;
                }
                if (keys.ArrowRight) {
                    S.yaw -= dt * 1.6;
                }
                if (keys.ArrowUp) {
                    bowAim.elevation += dt * 0.9;
                }
                if (keys.ArrowDown) {
                    bowAim.elevation -= dt * 0.9;
                }
                bowAim.elevation = clamp(bowAim.elevation, -0.6, 1.0);
            }
            if (S.stamina <= 0) {
                const tired = bowAim.weapon;
                cancelAim(true);
                toast(tired.says("tired"));
                return;
            }
            if (bowAim.loose && bowAim.draw.held >= HUNTING.draw.click) {
                releaseAim(); return;
            }
            updateTrajectory(tNow);
        }
        /** @param {number} maxDist @param {boolean} [frontOnly] */
        function nearestAnimal(maxDist, frontOnly) {
            let /** @type {any} */ best = null, bestD = maxDist;
            wildlife.list().forEach(function (/** @type {any} */ a) {
                /* Nobody reaches birds high up. */
                if (a.dead || a.y - S.py > 4) {
                    return;
                }
                const d = Math.hypot(a.x - S.px, a.z - S.pz);
                if (d >= bestD) {
                    return;
                }
                if (frontOnly && !InselAdventure.ActionSector.inForward(S.px, S.pz, controlHeading(), a.x, a.z)) {
                    return;
                }
                bestD = d;
                best = a;
            });
            return best;
        }
        /** @param {any} a */
        function animalCentre(a) {
            return { x: a.x, y: a.y + a.constructor.middle * a.size, z: a.z };
        }
        /** Does a point of the flight touch this animal? */
        function hitsAnimal(p, a) {
            const c = animalCentre(a);
            return Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) <= BODY.radius * a.size + BODY.more;
        }
        /** What the player calls it. @param {any} a @returns {string} */
        function nameOf(a) {
            return InselAdventure.Catalogs.animals[a.kind].label;
        }
        /** Game: animals that stay lying to be butchered. @returns {any[]} */
        function gameAround() {
            return wildlife.list().filter(function (/** @type {any} */ a) {
                return a.has(LeavesCarcass);
            });
        }
        /** A carcass at the feet comes first: butcher it with the knife. */
        function huntAction() {
            if (S.swimming || game.climbing.climb || S.resting || !S.grounded) {
                return null;
            }
            let /** @type {any} */ near = null, least = HUNTING.butcher;
            gameAround().forEach(function (a) {
                const d = Math.hypot(a.x - S.px, a.z - S.pz);
                if (a.dead && d < least && Math.abs(a.y - S.py) < 2) {
                    least = d; near = a;
                }
            });
            if (!near) {
                return null;
            }
            const name = nameOf(near), can = Tools.choose(S, Butchers);
            return { kind: can ? "butcher" : "info", animal: near,
                label: can ? phrase("huntingActions.butcherName", { name }) : name, x: near.x, z: near.z, markerScale: 1.2,
                prompt: can ? phrase("huntingActions.butcherName2", { name })
                    : phrase("huntingActions.nameButcherNeedKnife", { name }),
                info: phrase("huntingActions.butcherNeedKnife1") };
        }
        /** Its meat goes into the bag and it is gone, for some days also from its herd. @param {any} animal @returns {number} pieces */
        function takeMeat(animal) {
            const meat = animal.has(Meat) ? animal.get(Meat).amount : 0;
            hunt.take(animal.herd.key, absHours());
            wildlife.remove(animal);
            if (meat) {
                S.inv.meat = (S.inv.meat || 0) + meat;
                discoverItem("meat");
                bumpChip("meat");
            }
            sfx.pickup();
            return meat;
        }
        /** @param {any} animal */
        function butcher(animal) {
            beginAction("pick", { x: animal.x, z: animal.z, r: 0.35 }, function () {
                if (!animal.dead || animal.herd.list.indexOf(animal) < 0) {
                    return;
                }
                toast(phrase("huntingActions.meatRawMeatRoast", { meat: takeMeat(animal) }));
                refreshHUD();
                game.saving.saveGame("action");
            });
        }
        /** strike: the numbers of a weapon, or of its thrust. @param {any} a @param {any} strike @param {{ x: number, z: number }} [from] */
        function hitAnimal(a, strike, from) {
            if (!a || a.dead) {
                return;
            }
            const danger = from || { x: S.px, z: S.pz };
            if (a.has(ShiesAway) || !a.has(Health)) {
                a.frighten(danger);
                if (!a.has(ShiesAway)) {
                    return;
                }
                wildlife.scare(a.x, a.z, a.get(ShiesAway).settings.reach);
                toast(a.get(ShiesAway).says("shies"));
                return;
            }
            /* A hit on game that is calm counts more. */
            const stays = a.has(LeavesCarcass), calm = stays && a.state !== "flee" && a.state !== "alert", centre = animalCentre(a);
            const down = a.get(Health).hurt(strike.damage * (calm ? strike.unaware : 1));
            chipBurst(centre.x, centre.y, centre.z, 0xb8433a, 10, 1.6, 1.4);
            if (stays) {
                noiseBurst(0.12, 300, 0.3);
            }
            if (!down) {
                a.frighten(danger);
                toast(stays ? a.get(LeavesCarcass).says("wounded") : phrase("huntingActions.hitAnimalFleesOne"));
            } else {
                happened("hunted");
                if (stays) {
                    wildlife.fell(a);
                    toast(Tools.choose(S, Butchers) ? phrase("huntingActions.animalDownPressButcher", { animal: nameOf(a) })
                        : phrase("huntingActions.animalDownNeedKnife", { animal: nameOf(a) }));
                } else {
                    const meat = takeMeat(a);
                    toast(meat ? phrase("huntingActions.namesBroughtDownList", { names: nameOf(a), list: meat + " " + (meat === 1 ? ITEMS.meat.label : ITEMS.meat.plural) })
                        : phrase("huntingActions.noLoot"));
                }
            }
            if (stays) {
                wildlife.scare(a.x, a.z, 14);
            }
            if (!stays && !down) {
                return;
            }
            refreshHUD();
            game.saving.saveGame("action");
        }
        function thrustSpear(a) {
            const throws = Tools.held(S, Throws);
            if (!a || !throws || thrownSpear) {
                return;
            }
            const thrust = throws.settings.thrust;
            beginAction("thrust", { x: a.x, z: a.z, r: 0.5 }, function () {
                tire(thrust.stamina);
                noiseBurst(0.12, 1200, 0.14);
                if (!a.dead && Math.hypot(a.x - S.px, a.z - S.pz) < thrust.hits) {
                    hitAnimal(a, thrust);
                } else {
                    toast(phrase("huntingActions.missedAnimalAlreadyGone"));
                }
                refreshHUD();
            });
        }
        /** Nearest stuck arrow of one's own, for picking it back up. */
        function stuckArrowNear() {
            let best = null, least = 2.0;
            projectiles.forEach(function (p) {
                if (!ITEMS[p.kind] || !p.stuck || p.remote) {
                    return;
                }
                const d = Math.hypot(p.x - S.px, p.z - S.pz);
                if (d < least && Math.abs(p.y - S.py) < 2.4) {
                    least = d; best = p;
                }
            });
            return best;
        }
        function retrieveArrow(p) {
            if (!p || !p.stuck) {
                return;
            }
            beginAction("pick", { x: p.x, z: p.z, r: 0.2 }, function () {
                scene.remove(p.mesh);
                projectiles = projectiles.filter(function (q) {
                    return q !== p;
                });
                S.inv[p.kind] = (S.inv[p.kind] || 0) + 1;
                bumpChip(p.kind);
                sfx.pickup();
                toast(phrase("huntingActions.arrowPickedUpAgain", { arrows: S.inv[p.kind] }));
                refreshHUD();
                game.saving.saveGame("action");
            });
        }
        /** Trunk or boulder at a point, or null: arrows stick in both. */
        function projectileSolid(x, y, z) {
            const entries = forestStreamer.entriesNear(x, z, 1.2);
            for (let i = 0; i < entries.length; i++) {
                const e = entries[i], gy = groundH(e.x, e.z);
                if (Math.hypot(x - e.x, z - e.z) < Math.max(0.20, e.r || 0.3) &&
            y > gy && y < gy + Math.min(e.height || 8, 14) * 0.8) {
                    return "tree";
                }
            }
            for (let k = 0; k < treeRegistry.length; k++) {
                const t = treeRegistry[k];
                if (t.felled || Math.abs(t.x - x) > 1.2 || Math.abs(t.z - z) > 1.2) {
                    continue;
                }
                const tg = groundH(t.x, t.z);
                if (Math.hypot(x - t.x, z - t.z) <
              Math.max(0.20, t.collider ? t.collider.r : 0.3) &&
            y > tg && y < tg + Math.min(t.height || 8, 14) * 0.8) {
                    return "tree";
                }
            }
            for (let b = 0; b < boulders.length; b++) {
                const rock = boulders[b];
                if (rock.gone || Math.abs(rock.x - x) > 2 || Math.abs(rock.z - z) > 2) {
                    continue;
                }
                if (Math.hypot(x - rock.x, z - rock.z) < rock.s * 0.92 &&
            y < groundH(rock.x, rock.z) + rock.s * 1.15) {
                    return "rock";
                }
            }
            return null;
        }
        function retrieveSpear() {
            if (!thrownSpear || !thrownSpear.stuck) {
                return;
            }
            const p = thrownSpear;
            beginAction("pick", { x: p.x, z: p.z, r: 0.2 }, function () {
                scene.remove(p.mesh);
                projectiles = projectiles.filter(function (q) {
                    return q !== p;
                });
                thrownSpear = null;
                equipTool(p.kind, false);
                refreshToolVisibility();
                sfx.pickup();
                toast(Tools.skill(p.kind, Throws).says("pickedUp"));
                refreshHUD();
                game.saving.saveGame("action");
            });
        }
        function updateProjectiles(dt) {
            for (let i = projectiles.length - 1; i >= 0; i--) {
                const p = projectiles[i];
                if (p.stuck) {
                    continue;
                }
                p.life -= dt;
                /* Substeps keep a fast arrow from tunnelling through a trunk
                   or an animal between two frames. */
                const speed = Math.hypot(p.vx, p.vy, p.vz);
                const steps = Math.max(3, Math.min(16, Math.ceil(speed * dt / 0.16)));
                let done = false, stuckIn = null;
                for (let step = 0; step < steps && !done; step++) {
                    /* Past its carrying range the shot is spent: it sheds its
                       speed and drops where the white dots ended, and game
                       beyond that point is safe from it. */
                    if (!p.spent && Math.hypot(p.x - p.ox, p.z - p.oz) >= p.range) {
                        p.spent = true;
                    }
                    if (p.spent) {
                        const drag = Math.exp(-5 * dt / steps);
                        p.vx *= drag; p.vz *= drag;
                        if (p.vy > 0) {
                            p.vy *= drag;
                        }
                    }
                    Hunt.fly(p, dt / steps);
                    if (!p.remote && !p.spent) {
                        let hit = null;
                        wildlife.list().forEach(function (a) {
                            if (hit || a.dead) {
                                return;
                            }
                            if (hitsAnimal(p, a)) {
                                hit = a;
                            }
                        });
                        if (hit) {
                            hitAnimal(hit, p.weapon.settings, { x: S.px, z: S.pz });
                            done = true;
                            break;
                        }
                    }
                    const solid = projectileSolid(p.x, p.y, p.z);
                    if (solid) {
                        if (!p.remote) {
                            chipBurst(p.x, p.y, p.z, solid === "tree" ? 0x8a6544 : 0x9a8a72,
                                6, 1.2, 1.0);
                            noiseBurst(0.08, solid === "tree" ? 700 : 420, 0.10);
                            if (ITEMS[p.kind]) {
                                toast(solid === "tree"
                                    ? phrase("huntingActions.arrowStuckTreeGet")
                                    : phrase("huntingActions.arrowBouncesOffRock"));
                            }
                        }
                        stuckIn = solid;
                        done = true;
                        break;
                    }
                    const wl = waterLevelAt(p.x, p.z);
                    if (p.y <= wl && wl > groundH(p.x, p.z)) {
                        if (!p.remote) {
                            const seen = seaLife.visibleFishNear(p.x, p.z, 1.5);
                            const item = seen.kind && (Animals.settings(seen.kind, Grabbed) || {}).item;
                            if (item) {
                                S.inv[item] = (S.inv[item] || 0) + 1;
                                S.totals.sea = (S.totals.sea || 0) + 1;
                                bumpChip(item);
                                seaLife.scatterFish(p.x, p.z, 4, true, performance.now() / 1000);
                                sfx.splash();
                                toast(Animals.trait(seen.kind, Schools).says("shot"));
                                refreshHUD();
                                game.saving.saveGame("action");
                            } else {
                                sfx.splash();
                                chipBurst(p.x, wl + 0.1, p.z, 0x9fd4e8, 8, 1.4, 1.6);
                                if (ITEMS[p.kind]) {
                                    toast(phrase("huntingActions.arrowSinksIntoWater"));
                                }
                            }
                        }
                        done = true;
                        break;
                    }
                    if (p.y <= groundH(p.x, p.z) + 0.05) {
                        if (!p.remote) {
                            chipBurst(p.x, p.y + 0.1, p.z, 0x9a8a72, 7, 1.4, 1.2);
                            wildlife.scare(p.x, p.z, 9);
                        }
                        stuckIn = "ground";
                        done = true;
                        break;
                    }
                }
                p.mesh.position.set(p.x, p.y, p.z);
                p.mesh.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
                if (done || p.life <= 0) {
                    if (p === thrownSpear) {
                        p.stuck = true;
                        p.y = Math.max(p.y, groundH(p.x, p.z) + 0.35);
                        p.mesh.position.set(p.x, p.y, p.z);
                        toast(p.weapon.says("stuck"));
                        game.saving.saveGame("action");
                    } else if (ITEMS[p.kind] && stuckIn && !p.remote) {
                        /* The arrow stays where it landed and can be picked back
                           up; only the newest few are kept. */
                        p.stuck = true;
                        if (stuckIn === "ground") {
                            p.y = Math.max(p.y, groundH(p.x, p.z) + 0.10);
                        }
                        if (stuckIn === "rock") {
                            p.y = Math.max(p.y, groundH(p.x, p.z) + 0.12);
                        }
                        p.mesh.position.set(p.x, p.y, p.z);
                        const stuck = projectiles.filter(function (q) {
                            return ITEMS[q.kind] && q.stuck && !q.remote;
                        });
                        while (stuck.length > HUNTING.arrowsKept) {
                            const oldest = stuck.shift();
                            scene.remove(oldest.mesh);
                            projectiles = projectiles.filter(function (q) {
                                return q !== oldest;
                            });
                        }
                        game.saving.saveGame("action");
                    } else {
                        scene.remove(p.mesh);
                        projectiles.splice(i, 1);
                    }
                }
            }
        }

        return {
            get projectiles() {
                return projectiles;
            }, set projectiles(value) {
                projectiles = value;
            },
            get thrownSpear() {
                return thrownSpear;
            }, set thrownSpear(value) {
                thrownSpear = value;
            }, projectileMesh, bowAim, bowDrawing,
            startBowDraw, cancelBowDraw, releaseBowDraw, canAim, startAim, cancelAim, releaseAim, releaseClick, remoteShot, updateBowAim, nearestAnimal, nameOf, gameAround, huntAction, butcher,
            thrustSpear, stuckArrowNear, retrieveArrow, retrieveSpear, updateProjectiles
        };
    }

    InselAdventure.HuntingActions = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.HuntingActions;
    }
})(typeof window !== "undefined" ? window : globalThis);
