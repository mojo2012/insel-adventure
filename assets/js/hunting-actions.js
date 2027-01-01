/**
 * Insel Adventure - what flies from bow and spear, game and its meat. Aiming them is in ranged.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(THREE, game) {
        const {
            models, waterLevelAt, groundH, scene, tire, refreshToolVisibility, seaLife,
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
        function launchProjectile(kind, velocity, from, remote) {
            const p = {
                kind: kind,
                x: from.x, y: from.y, z: from.z, vx: velocity.x, vy: velocity.y, vz: velocity.z,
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
        /** Something flies from a weapon that was aimed, see ranged.js. @param {any} weapon @param {any} shot */
        function launch(weapon, shot) {
            const p = launchProjectile(weapon.missile, shot.velocity, shot.from), mp = game.session.mp;
            if (mp.role) {
                const msg = { t: "shot", id: mp.myId, shot: { kind: p.kind, x: p.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, vz: p.vz } };
                if (mp.role === "host") {
                    game.session.mpBroadcast(msg);
                } else {
                    game.session.mpSend(mp.hostConn, msg);
                }
            }
            refreshHUD();
            game.saving.saveGame("action");
            return p;
        }
        /** A shot from another player: show the flight, resolve nothing. */
        function remoteShot(shot) {
            if (!shot) {
                return;
            }
            launchProjectile(weaponOf(shot.kind) ? shot.kind : "arrow",
                { x: shot.vx, y: shot.vy, z: shot.vz },
                { x: shot.x, y: shot.y, z: shot.z }, true);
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
        /** The animal at this point of a flight, or undefined. @param {{ x: number, y: number, z: number }} p */
        function animalAt(p) {
            return wildlife.list().find((/** @type {any} */ a) => !a.dead && hitsAnimal(p, a));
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
                        const hit = animalAt(p);
                        if (hit) {
                            hitAnimal(hit, p.weapon.settings, { x: S.px, z: S.pz });
                            done = true;
                            break;
                        }
                    }
                    const solid = game.ranged.solidAt(p.x, p.y, p.z);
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
            }, projectileMesh, launch, animalAt, remoteShot, nearestAnimal, nameOf, gameAround, huntAction, butcher,
            thrustSpear, stuckArrowNear, retrieveArrow, retrieveSpear, updateProjectiles
        };
    }

    InselAdventure.HuntingActions = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.HuntingActions;
    }
})(typeof window !== "undefined" ? window : globalThis);
