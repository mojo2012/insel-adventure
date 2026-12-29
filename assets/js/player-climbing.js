/**
 * Insel Adventure - climbing: rock faces, trees, ladders and ropes, with their
 * menus, the climb itself, letting go and falling. Pushing straight at a
 * steep, continuous rock wall starts the climb on its own (autoClimb);
 * how well the wall holds depends on its grip (see climbing.js).
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(THREE, game) {
        var {
            models, clamp, lerp, smooth, config, waterDepthAt, groundH, scene, tire, hungerBy, TRUNK_SHAPES, trunkBend, trunkRadius, forestStreamer, treeRegistry,
            player, vineRocks, raisedFloorAt, controlHeading, places, S, standingHeight, noiseBurst, sfx, ICONS, syncSwimTool, toast, refreshHUD, bumpChip,
            nutsLeft, pickNut, isPlantedAppleHole, plantedAppleTree, appleKeyOf, applesLeft, pickAllApples, absHours, felledKey, treePartsOf,
            choiceMenuOpen, openChoiceMenu, menuChoiceButton, saveGame, movePlayer, wishedDirection, hunting, input
        } = game;
        var Capsule = InselAdventure.Capsule || require("./capsule.js");
        var $ = function (id) {
            return document.getElementById(id);
        };

        /* ================= Climbing =================
           Rules and surfaces live in climbing.js and vine-rocks.js. climb.fall is the
           tumble down a rock face; off a tower the player simply drops. */
        var /** @type {any} */ climb = null, /** @type {number | null} */ fallFrom = null;
        var slopeWorld = {
            ground: function (x, z) {
                var h = groundH(x, z), rock = game.crags.topAt(x, z);
                return rock === null ? h : Math.max(h, rock);
            },
            /* Blocky crag rock is full of cracks and steps: better holds
               than a worn-smooth face of the terrain itself. */
            grip: function (x, z) {
                return game.crags.near(x, z, 0.6) ? 0.22 : 0;
            },
            rocky: function (x, z) {
                return game.crags.near(x, z, 0.6);
            },
            column: function (x, z) {
                return game.crags.column(x, z, [groundH(x, z)]);
            },
            fits: function (/** @type {{ x: number, y: number, z: number }} */ place) {
                return !!landing(place);
            }
        };
        /**
         * What could be climbed from here: { surface, safe, down } or null.
         * Looks along heading (the control heading unless told otherwise,
         * as when the player pushes into a wall in another direction).
         */
        function climbSpot(heading) {
            if (climb || S.diving || !S.grounded && !S.swimming || S.resting) {
                return null;
            }
            var ladders = S.swimming ? null : InselAdventure.TreeGear.LadderWay.find(rockLadders(), wallAtLadder, S.px, S.py, S.pz);
            if (ladders) {
                return ladders;
            }
            if (heading == null) {
                heading = controlHeading();
            }
            var fx = Math.sin(heading), fz = Math.cos(heading);
            var spot = vineRocks.climbFrom(S.px, S.py, S.pz, fx, fz);
            var deck = raisedFloorAt(S.px, S.pz, S.py);
            if (spot || deck !== null && deck !== game.crags.standAt(S.px, S.pz, S.py) || places.floorAt(S.px, S.pz, S.py) !== null) {
                return spot;
            }
            var face = InselAdventure.RockFace.find(slopeWorld, S.px, S.py + (S.swimming ? 0.95 : 0), S.pz, fx, fz, S.swimming ? 6 : 1.2);
            /* leans: the wall as a ladder leans on it. */
            return face ? { surface: face, safe: false, down: false, get leans() {
                return InselAdventure.Climbing.SlopeSurface.find(slopeWorld, S.px, S.pz, fx, fz, S.swimming);
            } } : null;
        }
        /* ---------- Pushing at a wall starts the climb ----------
           Whoever walks straight into a steep, continuous rock wall and
           keeps pushing grabs hold by themselves, no key needed. Walking
           along the foot of the wall does not count, nor does a ledge one
           could pull oneself onto by jumping (that stays the jump's job),
           nor a ladder, nor climbing down from the top. After any climb
           ends there is a short pause, so letting go or falling to the
           foot does not grab the wall again in the same breath. */
        var autoDwell = 0, autoCooldown = 0, autoCheck = 0, autoSpot = null, climbSeen = false;
        function autoClimb(dt) {
            if (climb) {
                climbSeen = true; autoDwell = 0; return false;
            }
            if (climbSeen) {
                climbSeen = false; autoCooldown = 1.1; autoSpot = null;
            }
            if (autoCooldown > 0) {
                autoCooldown -= dt;
            }
            if (S.stamina > 30) {
                S.announced.autoClimbTired = false;
            }
            var wish = wishedDirection(), len = Math.hypot(wish.x, wish.z);
            var busy = !!game.playerAction || !!(hunting && hunting.bowAim.draw.drawing) ||
        !!(input && input.stance.low > 0.3) || S.sleeping || S.inventoryOpen || S.logbookOpen || choiceMenuOpen();
            if (len < 0.35 || busy || !S.grounded || S.swimming || S.diving || S.resting) {
                autoDwell = 0; autoSpot = null; return false;
            }
            /* Where the push points in the world, as in player-movement. */
            var fwdX = -Math.sin(S.yaw), fwdZ = -Math.cos(S.yaw), rightX = Math.cos(S.yaw), rightZ = -Math.sin(S.yaw);
            var mx = (fwdX * wish.z + rightX * wish.x) / len, mz = (fwdZ * wish.z + rightZ * wish.x) / len;
            autoCheck -= dt;
            if (!autoSpot || autoCheck <= 0) {
                autoCheck = 0.1;
                autoSpot = climbSpot(Math.atan2(mx, mz));
            }
            var spot = autoSpot;
            if (!spot || spot.down || spot.surface.gearOnly || spot.tree) {
                autoDwell = 0; return false;
            }
            var at = spot.surface.at(), into = -(mx * at.nx + mz * at.nz);
            var rise = spot.surface.wallRise ? spot.surface.wallRise() : 0;
            if (into < InselAdventure.Climbing.ClimbRules.autoPush || rise < InselAdventure.Climbing.ClimbRules.autoRise) {
                autoDwell = 0; return false;
            }
            autoDwell += dt;
            if (!InselAdventure.Climbing.ClimbRules.wantsAutoClimb({
                push: into, dwell: autoDwell, rise: rise, down: spot.down,
                gear: !!spot.surface.gearOnly, grounded: S.grounded, swimming: S.swimming,
                resting: S.resting, busy: busy, stamina: S.stamina, cooldown: autoCooldown
            })) {
                if (autoDwell >= InselAdventure.Climbing.ClimbRules.autoDwell && S.stamina < 12 && !(autoCooldown > 0)) {
                    if (!S.announced.autoClimbTired) {
                        S.announced.autoClimbTired = true;
                        toast(phrase("playerClimbing.wallSteepUnbrokenBut"));
                        sfx.denied();
                    }
                    autoCooldown = 2; autoDwell = 0;
                }
                return false;
            }
            autoDwell = 0; autoSpot = null;
            /* From where one is now, not from where the wall was last looked at. */
            spot = climbSpot(Math.atan2(mx, mz));
            if (!spot || spot.down) {
                return false;
            }
            startClimb(spot);
            return !!climb;
        }
        /* ================= Ladders and ropes on trees =================
           What is put up lives in tree-gear.js, by tree. Taking a ladder down or
           losing the tree gives the thing back. */
        var Gears = InselAdventure.Gears, { Aid, Leans, Hangs } = InselAdventure.GearAbilities, WORDS = InselAdventure.Catalogs.gear;
        var gearModels = InselAdventure.TreeGear.models(THREE, models), gearGroups = {}, gearMine = {};
        var gearBook = new InselAdventure.TreeGear.GearBook(function (id, entry) {
            if (gearGroups[id]) {
                scene.remove(gearGroups[id]);
                gearModels.dispose(gearGroups[id]);
                delete gearGroups[id];
            }
            if (entry.at) {
                scene.add(gearGroups[id] = gearModels.draw(entry));
            }
        });
        function gearKey(tree) {
            return tree.gearKey || (tree.planted ? appleKeyOf(tree) : felledKey(tree));
        }
        /** Is the tree of this key no longer standing? */
        function gearTreeGone(key) {
            if (key[0] === "w") {
                return false;
            }   // on rock
            if (key[0] === "r") {
                var tree = treeRegistry[key.slice(1)]; return !tree || tree.felled || !!tree.removed;
            }
            if (key[0] === "s") {
                return forestStreamer.felled.has(key.slice(1));
            }
            return !game.entities.with(InselAdventure.Abilities.Growth).some(function (/** @type {any} */ h) {
                return h.get(InselAdventure.Abilities.Growth).stage === "plant" && isPlantedAppleHole(h) && appleKeyOf(plantedAppleTree(h)) === key;
            });
        }
        function checkTreeGear() {
            gearBook.pieces().forEach(function (e) {
                if (!gearTreeGone(e.tree) || climb && climb.tree && gearKey(climb.tree) === e.tree) {
                    return;
                }
                var id = e.kind + ":" + e.tree;
                gearBook.set(e.tree, e.kind, null, absHours());
                /* Among several players only the owner gets it back. */
                if (game.session.mp.role && !gearMine[id]) {
                    return;
                }
                gainGear(e.kind);
                toast(e.get(Aid).says("gone"));
            });
        }
        /** Kinds of gear that can do this. @param {any} Skill @returns {string[]} */
        function kindsWith(Skill) {
            return Gears.all().map(function (/** @type {any} */ Kind) {
                return Kind.id;
            }).filter(function (/** @type {string} */ kind) {
                return Gears.ability(kind, Skill);
            });
        }
        /** Those the player has with them that lean on something. */
        function carried() {
            return kindsWith(Leans).filter(function (kind) {
                return S.inv[kind] > 0;
            });
        }
        function gainGear(kind) {
            S.inv[kind] = (S.inv[kind] || 0) + 1; bumpChip(kind); refreshHUD();
        }
        function putGear(tree, kind, at, text) {
            S.inv[kind]--;
            gearMine[kind + ":" + gearKey(tree)] = true;
            var put = gearBook.set(gearKey(tree), kind, at, absHours());
            noiseBurst(0.12, Gears.settings(kind, Aid).pitch, 0.2);
            toast(text);
            refreshHUD(); saveGame("action");
            return put;
        }
        function takeGear(tree, kind) {
            if (!gearBook.get(gearKey(tree), kind)) {
                return;
            }
            gearBook.set(gearKey(tree), kind, null, absHours());
            gainGear(kind);
            noiseBurst(0.10, 700, 0.16);
            toast(WORDS[kind].taken);
            saveGame("action");
        }
        /** Where this kind would stand on the player's side of the trunk, or null. @param {string} kind @param {any} tree @param {any} trunk */
        function treePlace(kind, tree, trunk) {
            var foot = trunk.axis(0), there = gearBook.on(gearKey(tree));
            /* Preferably below the rope, else on the side of the player. */
            var a = there ? /** @type {any} */ (there[0]).at.a : Math.atan2(S.pz - foot.z, S.px - foot.x), turns = [0, 0.5, -0.5, 1, -1, 1.6, -1.6];
            /* On a slope the foot may only find hold a little to the side. */
            for (var i = 0; i < turns.length; i++) {
                var at = Gears.ability(kind, Leans).atTree(trunk, a + /** @type {number} */ (turns[i]), groundH);
                if (at && waterDepthAt(at.x, at.z) < 0.5) {
                    return at;
                }
            }
            return null;
        }
        /** What leans on the tree already. @param {any} tree @returns {any[]} */
        function leaningOn(tree) {
            return (gearBook.on(gearKey(tree)) || []).filter(function (gear) {
                return gear.has(Leans);
            });
        }
        /** @param {string} kind @param {any} tree @param {any} trunk */
        function leanOnTree(kind, tree, trunk) {
            var at = S.inv[kind] > 0 && !leaningOn(tree).length && treePlace(kind, tree, trunk);
            if (at) {
                putGear(tree, kind, at, WORDS[kind].put);
            }
        }
        /** Leans it on the tree or rock in front of the player; false when there is none. @param {string} kind */
        function leanHere(kind) {
            var tree = S.nearTree, spot = tree && treeClimbSpot(tree);
            if (spot && !spot.surface.gear && treePlace(kind, tree, spot.surface.trunk)) {
                leanOnTree(kind, tree, spot.surface.trunk); return true;
            }
            var wall = tree ? null : climbSpot();
            return !!wall && !wall.down && !wall.surface.gearOnly && leanOnRock(kind, wall);
        }
        /** From the ground: put up or take down a ladder. spot: from treeClimbSpot. */
        function gearChoices(tree, spot) {
            var there = leaningOn(tree);
            if (there.length) {
                return there.map(function (gear) {
                    return { icon: ICONS[gear.kind], title: WORDS[gear.kind].take, desc: WORDS[gear.kind].takeDesc, enabled: true, run: function () {
                        takeGear(tree, gear.kind);
                    } };
                });
            }
            return !spot ? [] : carried().map(function (kind) {
                var fits = !!treePlace(kind, tree, spot.surface.trunk);
                return { icon: ICONS[kind], title: WORDS[kind].lean, enabled: fits, desc: fits ? WORDS[kind].fits : WORDS[kind].noHold, run: function () {
                    leanOnTree(kind, tree, spot.surface.trunk);
                } };
            });
        }
        /** Up in the crown: tie a rope or untie it. */
        function crownChoices() {
            var tree = climb.tree, surface = climb.surface, key = gearKey(tree), up = surface.atCrown;
            return kindsWith(Hangs).map(function (kind) {
                var words = WORDS[kind], has = S.inv[kind] > 0;
                if (gearBook.get(key, kind)) {
                    return { icon: ICONS[kind], title: words.untie, enabled: up, desc: up ? words.untieDesc : words.onlyKnot,
                        run: function () {
                            takeGear(tree, kind); surface.gear = gearBook.on(key);
                        } };
                }
                return { icon: ICONS[kind], title: words.tie, enabled: up && has, desc: !has ? words.need : up ? words.tieDesc : words.onlyCrown,
                    run: function () {
                        var there = gearBook.on(key);
                        putGear(tree, kind, Gears.ability(kind, Hangs).inCrown(surface.trunk, there ? /** @type {any} */ (there[0]).at.a : surface.a, surface.top + 1.35, groundH), words.put);
                        surface.gear = gearBook.on(key);
                    } };
            });
        }
        /** How climbing this tree is called, by what helps. */
        function climbTitle(tree) {
            var gear = gearBook.on(gearKey(tree));
            return gear ? /** @type {any} */ (gear[0]).get(Aid).says("climb") : phrase("playerClimbing.climbUp");
        }
        /** What sliding down the trunk is like, by what hangs there. */
        function slideText() {
            var rope = (climb.surface.gear || []).find(function (/** @type {any} */ gear) {
                return gear.has(Hangs);
            });
            return rope ? rope.get(Hangs).says("slideDesc") : phrase("playerClimbing.slideDownTrunkPurpose");
        }
        /* ---------- Ladders on rock faces ---------- */
        function rockLadders() {
            return gearBook.pieces().filter(function (e) {
                return e.tree[0] === "w";
            });
        }
        /** The rock where a ladder ends: a tall rock, else the slope of the land. */
        function wallAtLadder(at) {
            var c = Math.cos(at.a), s = Math.sin(at.a), rock = vineRocks.at(at.tx, at.tz, 1.6);
            if (rock && at.ty < rock.y + rock.h + 0.6) {
                return new InselAdventure.VineRocks.TowerSurface(rock, Math.atan2(at.tz - rock.z, at.tx - rock.x), at.ty - rock.y - 0.9, groundH);
            }
            /* A bulge may hold the ladder off: go in until the slope is met. */
            for (var d = 0; d < 1.6 && groundH(at.tx - c * d, at.tz - s * d) < at.ty - 0.08; d += 0.1) {
                ;
            }
            return new InselAdventure.Climbing.SlopeSurface(slopeWorld, at.tx - c * d, at.tz - s * d);
        }
        /** Where this kind would stand on a wall, or null; way: the LadderWay it goes on top of. @param {string} kind @param {any} wall @param {any} way */
        function rockPlace(kind, wall, way) {
            if (S.swimming || !wall) {
                return null;
            }
            var at = Gears.ability(kind, Leans).atRock(wall, groundH, way ? way.last : null);
            if (!at || waterDepthAt(at.x, at.z) > 0.5 && !way) {
                return null;
            }
            if (!wall.drops && !way) {
                /* The great cliff stands before the terrain; the ladder leans on the cliff. */
                var c = Math.cos(at.a), s = Math.sin(at.a), out = cliffFace({ x: at.tx, y: at.ty - 1, z: at.tz, nx: c, nz: s });
                at.tx += c * out; at.tz += s * out; at.x += c * out; at.z += s * out;
                if (out) {
                    at.y = groundH(at.x, at.z);
                }
            }
            return at;
        }
        /** @param {string} kind @param {any} at @param {string} text */
        function putOnRock(kind, at, text) {
            var key = "w" + [at.x, at.y, at.z].map(function (n) {
                return n.toFixed(2);
            }).join();
            return putGear({ gearKey: key }, kind, at, text);
        }
        /** @param {string} kind @param {any} wall from climbSpot */
        function leanOnRock(kind, wall) {
            var at = S.inv[kind] > 0 && rockPlace(kind, "leans" in wall ? wall.leans : wall.surface, null);
            if (!at) {
                return false;
            }
            putOnRock(kind, at, WORDS[kind].putRock);
            return true;
        }
        /** Take down all ladders of a way, from the top. @param {any} way LadderWay */
        function takeWay(way) {
            way.gear.forEach(function (/** @type {any} */ gear) {
                gearBook.set(gear.tree, gear.kind, null, absHours());
                gainGear(gear.kind);
            });
            noiseBurst(0.10, 700, 0.16);
            var words = way.upper.get(Leans), count = way.gear.length;
            toast(count > 1 ? words.says("takenMany", { count: count }) : words.says("taken"));
            saveGame("action");
        }
        /** At the foot of a rock: what can be done with ladders. @param {any} wall from climbSpot */
        function rockChoices(wall) {
            if (wall.down) {
                return [];
            }
            if (wall.surface.gearOnly) {
                var gear = wall.surface.upper, count = wall.surface.gear.length;
                return [{ icon: ICONS[gear.kind], title: gear.get(Leans).says("take"), desc: count > 1 ? gear.get(Leans).says("takeMany", { count: count }) : gear.get(Leans).says("takeDesc"), enabled: true,
                    run: function () {
                        takeWay(wall.surface);
                    } }];
            }
            return carried().map(function (kind) {
                var fits = !!rockPlace(kind, "leans" in wall ? wall.leans : wall.surface, null);
                return { icon: ICONS[kind], title: WORDS[kind].lean, enabled: fits, desc: fits ? WORDS[kind].fitsRock : WORDS[kind].noHoldRock, run: function () {
                    leanOnRock(kind, wall);
                } };
            });
        }
        /** G while standing on ladders at a rock. */
        function openLadderMenu() {
            var way = climb.surface, end = way.perched, kind = carried()[0] || way.upper.kind, words = WORDS[way.upper.kind], next = WORDS[kind];
            climb.slide = false;
            openChoiceMenu({ x: S.px + Math.sin(S.face), z: S.pz + Math.cos(S.face) }, function (wrap) {
                $("pitTitle").textContent = words.title;
                $("pitSub").textContent = way.leadsUp ? words.toEdge : end ? words.rockGoesOn : words.tooShort;
                if (!way.leadsUp) {
                    var at = end && S.inv[kind] > 0 ? rockPlace(kind, way.wall, way) : null;
                    wrap.appendChild(menuChoiceButton({ icon: ICONS[kind], title: next.add, enabled: !!at,
                        desc: !end ? words.onlyTop : at ? InselAdventure.fillText(next.stacks, { count: S.inv[kind] }) : S.inv[kind] > 0 ? next.stackNoHold : next.needOne,
                        run: function () {
                            var put = putOnRock(kind, at, next.added);
                            climb.surface = new InselAdventure.TreeGear.LadderWay(way.gear.concat(put), wallAtLadder(at));
                            climb.surface.y = way.y;
                        } }));
                    wrap.appendChild(menuChoiceButton({ icon: ICONS.hand, title: phrase("playerClimbing.climbUpRock"), enabled: end && S.stamina >= 12,
                        desc: !end ? words.onlyTop : way.wall.at().safe ? phrase("playerClimbing.vinesWillHold") : phrase("playerClimbing.dangerousBareRockAny"),
                        run: function () {
                            startClimb({ surface: way.wall, safe: way.wall.at().safe, down: true });
                        } }));
                }
                wrap.appendChild(menuChoiceButton({ icon: ICONS.hand, title: phrase("playerClimbing.slideDown"), desc: words.slideDesc, enabled: true, run: function () {
                    climb.slide = true;
                } }));
                wrap.appendChild(menuChoiceButton({ icon: "", title: phrase("playerClimbing.cancel"), desc: words.stay, enabled: true, run: function () {} }));
            });
        }
        /** The trunk of a standing tree as something to climb, or null. */
        var /** @type {any} */ trunkOf = { tree: null, trunk: null };
        function treeClimbSpot(tree) {
            if (climb || S.swimming || S.diving || !S.grounded || S.resting || tree.felled) {
                return null;
            }
            if (trunkOf.tree !== tree || !trunkOf.trunk) {
                trunkOf = { tree: tree, trunk: trunkShapeOf(tree) };
            }
            if (!trunkOf.trunk) {
                return null;
            }
            /* The needles of a fir reach far above its trunk, with a stem inside. */
            var surface = new InselAdventure.Climbing.TreeSurface(trunkOf.trunk, S.px, S.pz, groundH, trunkOf.trunk.crown).equip(gearBook.on(gearKey(tree)));
            return surface.climbable ? { tree: tree, surface: surface, safe: true, down: false } : null;
        }
        /** The trunk of a planted apple tree as something to climb, or null. */
        function plantedClimbSpot(hole) {
            if (climb || S.swimming || S.diving || !S.grounded || S.resting) {
                return null;
            }
            if (!isPlantedAppleHole(hole) || hole.get(InselAdventure.Abilities.Growth).stage !== "plant") {
                return null;
            }
            var { scale } = hole.get(InselAdventure.Abilities.Growth);
            if (scale < 0.55) {
                return null;
            }   // still too young and thin
            var shape = TRUNK_SHAPES.trunk, wide = 1.2 * scale * config.treeScale;
            var trunk = {
                height: 2.6 * scale * config.treeScale,
                radius: function (t) {
                    return trunkRadius(shape, t) * wide;
                },
                axis: function (t) {
                    return { x: hole.x + trunkBend(shape, t) * wide,
                        y: hole.group.position.y + t * 2.6 * scale * config.treeScale, z: hole.z };
                }
            };
            var surface = new InselAdventure.Climbing.TreeSurface(trunk, S.px, S.pz, groundH, 0).equip(gearBook.on(gearKey(plantedAppleTree(hole))));
            return surface.climbable
                ? { tree: plantedAppleTree(hole), surface: surface, safe: true, down: false }
                : null;
        }
        function trunkShapeOf(tree) {
            var parts = treePartsOf(tree), trunk = parts.filter(function (p) {
                return /trunk/i.test(p.part);
            })[0];
            var needles = parts.filter(function (p) {
                return /^pine/.test(p.part);
            })[0];
            if (!trunk) {
                return null;
            }
            var shape = TRUNK_SHAPES[trunk.part.replace("Far", "")], size = new THREE.Vector3(), base = new THREE.Vector3(), v = new THREE.Vector3();
            trunk.matrix.decompose(base, new THREE.Quaternion(), size);
            return {
                height: size.y,
                crown: needles ? Math.max(0, (needles.matrix.elements[13] + v.setFromMatrixScale(needles.matrix).y * 0.55) - (base.y + size.y)) : 0,
                radius: function (t) {
                    return trunkRadius(shape, t) * size.x;
                },
                axis: function (t) {
                    return v.set(trunkBend(shape, t), t, 0).applyMatrix4(trunk.matrix);
                }
            };
        }
        function startClimb(spot) {
            if (S.stamina < (spot.surface.gear ? 3 : 12)) {
                toast(phrase("playerClimbing.tooExhaustedRestFirst")); sfx.denied(); return;
            }
            game.playerAction = null;
            climb = { surface: spot.surface, tree: spot.tree || null, t: 0, way: 0, side: 0, fall: null, low: S.py, from: player.position.clone(), out: 0, done: null, slide: false, pick: null, radius: 0, reach: 0.4, hang: HANG };
            /* From farther off it takes a few steps to get there. */
            var hold = spot.surface.at();
            climb.hang = Math.max(HANG, (S.px - hold.x) * hold.nx + (S.pz - hold.z) * hold.nz);
            /* Ducked below a roof nobody can stretch out on the wall. */
            if (!spot.tree && !hold.safe) {
                var x = S.px, y = S.py, z = S.pz;
                if (!hangOn(spot.surface.at(), 1, null) || Math.hypot(S.px - x, S.pz - z) > UNEVEN.out) {
                    place({ x: x, y: y, z: z });
                    climb = null; autoCooldown = 2;
                    toast(phrase("playerClimbing.cantGetAnyHigher"));
                    return;
                }
            }
            climb.reach = Math.max(0.4, Math.hypot(hold.x - S.px, hold.z - S.pz) / 3.5);
            if (spot.surface.y != null && !spot.down) {
                spot.surface.y = Math.max(spot.surface.y, spot.surface.floor() + 0.15);
            }
            fallFrom = null;
            /* Say once what this wall feels like; smooth stone warns louder. */
            if (!spot.tree && !spot.surface.gearOnly) {
                var grip = hold.grip == null ? (hold.safe ? 1 : 0.5) : hold.grip;
                var name = InselAdventure.Climbing.ClimbRules.gripName(grip, hold.safe);
                if (!S.announced["climb_" + name]) {
                    S.announced["climb_" + name] = true;
                    toast(hold.safe ? phrase("playerClimbing.vinesHoldWellUp")
                        : grip >= 0.72 ? phrase("playerClimbing.mossCracksGiveGood")
                            : grip >= 0.48 ? phrase("playerClimbing.rockGoodGripCareful")
                                : phrase("playerClimbing.carefulNameClimbingSlow", { name }));
                }
            }
        }
        /** Hands on the edge of a ledge (ledge-pull.js): from here on the body goes over it by itself. tan: lean of the wall climbed so far. */
        function startLedge(ledge, tan) {
            game.playerAction = null;
            var pull = new InselAdventure.LedgePull.Pull(ledge, { x: S.px, y: S.py, z: S.pz }, tan), hold = { get lean() {
                return pull.lean;
            }, nx: -ledge.nx, nz: -ledge.nz, safe: true };
            climb = { ledge: pull, surface: { at: function () {
                return hold;
            } }, t: 0, reach: 0, done: { t: 0 }, fall: null };
            fallFrom = null;
            pull.step(0);
            noiseBurst(0.07, 700, 0.12);
        }
        function stepLedge(dt) {
            var pull = climb.ledge, l = pull.ledge, at = pull.step(dt);
            S.px = at.x; S.py = at.y; S.pz = at.z;
            S.face += InselAdventure.MathUtils.turn(S.face, Math.atan2(l.nx, l.nz)) * Math.min(1, dt * 14);
            if (!pull.done) {
                return;
            }
            climb = null;
            S.py = standingHeight(S.px, S.pz, l.to.y + 0.3);
            noiseBurst(0.06, 320, 0.10);
        }
        /**
         * E on a palm: harvest in the crown, otherwise explain and stay put.
         * Any slide started by the separate descend control is stopped, so E can
         * never be the thing that sends the climber back down.
         */
        function harvestPalmNuts() {
            if (!climb || !climb.tree || climb.tree.type !== "palm" || climb.pick || climb.done) {
                return false;
            }
            climb.slide = false;
            var action = InselAdventure.Climbing.ClimbRules.treeAction(
                true, climb.surface.atCrown, nutsLeft(climb.tree));
            if (action === "harvest") {
                climb.pick = { t: 0, done: false, kind: "palm", dur: 0.9 };
                return true;
            }
            toast(action === "none"
                ? phrase("playerClimbing.noRipeCoconutsPalm")
                : phrase("playerClimbing.climbUpCoconutsCrown"));
            return false;
        }
        /**
         * E on an apple tree: quite at the top it picks every apple that is
         * still hanging, otherwise it explains and stays put. Like the palm,
         * it never starts the slide down; descending is deliberate (S, G or
         * the touch button).
         */
        function harvestTreeApples() {
            if (!climb || !climb.tree || climb.tree.type !== "apple" || climb.pick || climb.done) {
                return false;
            }
            climb.slide = false;
            var action = InselAdventure.Climbing.ClimbRules.treeAction(
                "apple", climb.surface.atCrown, applesLeft(climb.tree));
            if (action === "harvest") {
                climb.pick = { t: 0, done: false, kind: "apple", dur: 1.5 };
                return true;
            }
            toast(action === "none"
                ? phrase("playerClimbing.noApplesLeftTree")
                : phrase("playerClimbing.climbAllWayUp"));
            return false;
        }
        /** Deliberately slide down a trunk; never bound to E on a palm. */
        function descendTree() {
            if (!climb || !climb.surface.tree && !climb.surface.gearOnly || climb.pick || climb.done || climb.fall) {
                return;
            }
            climb.slide = true;
        }
        /** G while on a trunk: harvest (palms) or descend, chosen on purpose. */
        function openClimbMenu() {
            if (climb && climb.surface.gearOnly && !climb.done) {
                openLadderMenu(); return;
            }
            if (!climb || !climb.surface.tree || climb.pick || climb.done || climb.fall) {
                return;
            }
            climb.slide = false;
            var tree = climb.tree, palm = tree && tree.type === "palm";
            var apple = tree && tree.type === "apple";
            var atCrown = climb.surface.atCrown, nuts = palm ? nutsLeft(tree) : 0;
            var hanging = apple ? applesLeft(tree) : 0;
            openChoiceMenu(tree, function (wrap) {
                $("pitTitle").textContent = palm ? phrase("playerClimbing.palm") : (tree.label || phrase("playerClimbing.tree"));
                $("pitSub").textContent = palm
                    ? (atCrown
                        ? (nuts > 0
                            ? phrase("playerClimbing.coconutsNutsRipeNuts", { nuts })
                            : phrase("playerClimbing.crownButNoRipe"))
                        : phrase("playerClimbing.climbUpCoconutsJoystick"))
                    : apple
                        ? (atCrown
                            ? (hanging > 0
                                ? phrase("playerClimbing.veryTopCrownHanging", { hanging })
                                : phrase("playerClimbing.crownButNoApples"))
                            : phrase("playerClimbing.climbAllWayUpInto"))
                        : phrase("playerClimbing.whatWouldLikeDo");
                if (apple) {
                    wrap.appendChild(menuChoiceButton({
                        icon: ICONS.apple,
                        title: phrase("playerClimbing.pickApples"),
                        desc: !atCrown
                            ? phrase("playerClimbing.onlyVeryTopCrown")
                            : hanging > 0
                                ? phrase("playerClimbing.pickAllHangingRemaining", { hanging })
                                : phrase("playerClimbing.noApplesLeftThey"),
                        enabled: atCrown && hanging > 0,
                        run: function () {
                            harvestTreeApples();
                        }
                    }));
                }
                if (palm) {
                    wrap.appendChild(menuChoiceButton({
                        icon: ICONS.coconut,
                        title: phrase("playerClimbing.pickCoconuts"),
                        desc: !atCrown
                            ? phrase("playerClimbing.onlyUpCrownWhere")
                            : nuts > 0
                                ? phrase("playerClimbing.pickRipeCoconutNuts", { nuts })
                                : phrase("playerClimbing.noRipeCoconutsThey"),
                        enabled: atCrown && nuts > 0,
                        run: function () {
                            harvestPalmNuts();
                        }
                    }));
                }
                if (tree) {
                    crownChoices().forEach(function (choice) {
                        wrap.appendChild(menuChoiceButton(choice));
                    });
                }
                wrap.appendChild(menuChoiceButton({
                    icon: ICONS.hand,
                    title: phrase("playerClimbing.slideDown"),
                    desc: slideText(),
                    enabled: true,
                    run: function () {
                        descendTree();
                    }
                }));
                wrap.appendChild(menuChoiceButton({
                    icon: "",
                    title: phrase("playerClimbing.cancel"),
                    desc: phrase("playerClimbing.stayUpDoNone"),
                    enabled: true,
                    run: function () {}
                }));
            });
        }
        /** Lose hold of the wall. */
        function letGo(text) {
            var at = climb.surface.at();
            if (text) {
                toast(text); sfx.denied();
            }
            noiseBurst(0.16, 900, 0.22);
            if (climb.surface.drops) {
                /* On bare rock the body hangs in the open already and drops from there. */
                if (at.safe) {
                    S.px = at.x + at.nx * 0.75; S.pz = at.z + at.nz * 0.75; S.py = at.y;
                }
                S.vy = -0.5; S.grounded = false; fallFrom = S.py; climb = null;
                return;
            }
            climb.fall = { from: S.py, vy: -1, speed: 1.2, calm: 0, low: S.py, held: 0 };
        }
        /** Hurt from a fall off a wall; true if it was the last. */
        function climbHurt(height) {
            var hurt = InselAdventure.Climbing.ClimbRules.fallDamage(height);
            fallFrom = null;
            if (hurt <= 0) {
                return false;
            }
            S.health = clamp(S.health - hurt, 0, 100);
            game.landedWith = Math.min(16, 6 + height);
            noiseBurst(0.10, 260, 0.3);
            toast(phrase("playerClimbing.fellHeightMeterDrop", { height: Math.round(height) }));
            sfx.denied();
            refreshHUD();
            return S.health <= 0;
        }
        /** Sliding and bouncing down a rock face until the ground gets level or wet, or something holds. */
        function tumble(dt) {
            var f = climb.fall, w = 1.2, gx = groundH(S.px + w, S.pz) - groundH(S.px - w, S.pz), gz = groundH(S.px, S.pz + w) - groundH(S.px, S.pz - w);
            var l = Math.hypot(gx, gz) || 1, slope = l / (2 * w);
            f.speed = Math.min(7, f.speed + dt * 6 * Math.min(1.5, slope));
            var at = movePlayer(S.px - gx / l * f.speed * dt, S.pz - gz / l * f.speed * dt, dt);
            S.px = at.x; S.pz = at.z;
            S.face += dt * 2.2;
            f.vy -= 19 * dt;
            var ground = standingHeight(S.px, S.pz, S.py);
            S.py += f.vy * dt;
            if (S.py <= ground) {
                S.py = ground; f.vy = 1.4 * Math.min(1, slope); if (Math.random() < dt * 9) {
                    noiseBurst(0.06, 420, 0.16);
                }
            }
            S.vy = -6; S.grounded = false;
            f.calm = slope < 0.85 ? f.calm + dt : 0;
            var caught = InselAdventure.Climbing.ClimbRules.caught(f, ground, dt);
            if (f.calm < 0.25 && !caught && waterDepthAt(S.px, S.pz) < 1.2) {
                return false;
            }
            /* Deep water takes most of the blow. */
            var height = (f.from - S.py) * (waterDepthAt(S.px, S.pz) > 1.2 ? 0.35 : 1);
            climb = null; S.vy = 0;
            if (waterDepthAt(S.px, S.pz) < 1.2) {
                S.py = ground;
            }
            S.grounded = true;
            return climbHurt(height);
        }
        /* How far the middle of the body hangs before the wall, metres: on rock as far as it is
           wide, on vines, trunks and ladders closer. */
        var HANG = Capsule.RADIUS, HANG_CLOSE = 0.3;
        /** Height of the body on the wall. */
        var STANDING = new (InselAdventure.Stance || require("./stance.js"))().height;
        /** The wall one feels may lie this far before or behind the drawn stone. */
        var UNEVEN = { out: 1.5, in: 3 };
        /** From this height one steps down off the wall, metres. */
        var STEP_OFF = 0.8;
        /** Way between two looks at the stone, and how fast the body follows rock that steps back, metres per second. */
        var LOOK = 0.05, FOLLOW = 3;
        /** The body d metres before the wall: never lower than the ground there. */
        function hanging(/** @type {any} */ at, /** @type {number} */ d) {
            var x = at.x + at.nx * d, z = at.z + at.nz * d;
            return { x: x, y: Math.max(at.y, groundH(x, z)), z: z };
        }
        function place(/** @type {{ x: number, y: number, z: number }} */ p) {
            S.px = p.x; S.py = p.y; S.pz = p.z;
        }
        /** How deep the body would be in a crag there. */
        function depthAt(/** @type {{ x: number, y: number, z: number }} */ p) {
            var hit = Capsule.contact(game.crags, p.x, p.y, p.z, p.y + STANDING + Capsule.HAIR); return hit ? hit.depth : 0;
        }
        function free(/** @type {{ x: number, y: number, z: number }} */ p) {
            return !depthAt(p);
        }
        /** Hangs the body before the rock it climbs, close to the stone but never in it, nor in the ground.
            held: where it held on before this step. False if the step has to wait or there is no room. */
        function hangOn(/** @type {any} */ at, /** @type {number} */ dt, /** @type {any} */ held) {
            var c = climb, close = HANG + c.out, d = Math.max(c.hang, close), last = d + UNEVEN.out;
            while (!free(hanging(at, d))) {
                if ((d += LOOK) > last) {
                    return false;
                }
            }
            /* What juts out is climbed around: first out, then on. */
            if (d > Math.max(c.hang, close) + FOLLOW * dt + LOOK) {
                var out = Math.max(c.hang, close) + FOLLOW * dt;
                if (held && free(hanging(held, out))) {
                    c.hang = out; place(hanging(held, out));
                }
                return false;
            }
            /* In to the stone, or without any before the bare slope. */
            var touch = d;
            while (touch > close - UNEVEN.in && groundH(at.x + at.nx * (touch - LOOK), at.z + at.nz * (touch - LOOK)) < at.y + 0.3 && free(hanging(at, touch - LOOK))) {
                touch -= LOOK;
            }
            if (free(hanging(at, touch - LOOK))) {
                touch = Math.min(d, close);
            }
            c.hang = Math.max(touch, d - FOLLOW * dt);
            var body = hanging(at, c.hang);
            place(body);
            /* Sideways up a slope the ground lifts the climber. */
            if (body.y > at.y && c.surface.y != null) {
                c.surface.y = body.y;
            }
            return true;
        }
        /** Where one stands after the climb, next to p: free of stone, or null. */
        function landing(/** @type {{ x: number, y: number, z: number }} */ p) {
            function feet(/** @type {number} */ x, /** @type {number} */ z) {
                return Math.max(groundH(x, z), standingHeight(x, z, p.y));
            }
            var to = Capsule.settle(game.crags, p.x, p.z, HANG, feet, function (x, z) {
                return feet(x, z) + STANDING + Capsule.HAIR;
            });
            return to && Math.abs(feet(to.x, to.z) - p.y) < 1.2 ? { x: to.x, y: feet(to.x, to.z), z: to.z } : null;
        }
        /** Where one steps off bare rock: over the edge, or down onto what is right below the feet. Null as long as there is no such place. @param {string | null} end */
        function leave(end) {
            var to = end && landing(climb.surface.exit(end));
            if (to && (end === "top" || to.y > S.py - STEP_OFF)) {
                return to;
            }
            var floor = standingHeight(S.px, S.pz, S.py);
            return end !== "top" && S.py - floor < (end ? STEP_OFF : 0.05) ? { x: S.px, y: floor, z: S.pz } : null;
        }
        /** One step on the wall; true after a deadly fall. */
        function stepClimb(dt) {
            var rules = InselAdventure.Climbing.ClimbRules, c = climb, wish = wishedDirection(), at = c.surface.at();
            game.landedWith = 0; c.t += dt;
            S.vy = 0; S.grounded = true; S.speedNow = 0; S.swimming = S.wading = S.diving = false; S.breath = 100;
            if (S.tools.stowed) {
                syncSwimTool();
            }
            if (c.fall) {
                return tumble(dt);
            }
            if (c.ledge) {
                stepLedge(dt); return false;
            }
            if (c.done) {
                /* Over the edge: up first, then onto it. */
                c.done.t += dt / 0.7;
                if (c.done.up) {
                    c.way += dt * 1.3;
                }   // hands and feet go on
                var k = Math.min(1, c.done.t), a = c.done.from, b = c.done.to, rise = smooth(0, 0.65, k), go = smooth(0.35, 1, k);
                S.px = lerp(a.x, b.x, go); S.pz = lerp(a.z, b.z, go); S.py = lerp(a.y, b.y, rise);
                if (k >= 1) {
                    climb = null; S.py = Math.max(b.y, standingHeight(S.px, S.pz, b.y + 0.3));
                }
                return false;
            }
            if (c.t < c.reach) {
                wish = { x: 0, z: 0 };
            }
            var kind = at.rule || rules[at.kind || (at.safe ? "vine" : "rock")], up = clamp(wish.z, -1, 1), side = clamp(wish.x, -1, 1), n = Math.max(1, Math.hypot(up, side));
            var tired = S.stamina <= 0.5, steady = kind.hold === 0;
            /* Bare rock: smooth stretches are slow going, good holds quicker. */
            var grip = at.grip == null ? (at.safe ? 1 : 0.5) : at.grip;
            var pace = at.safe ? 1 : rules.pace(grip);
            up *= kind.speed * pace * dt / n; side *= kind.speed * pace * 0.7 * dt / n;
            if (up > 0) {
                c.slide = false;
            }
            if (c.pick) {
                /* One hand reaches for the fruit, the other holds on. */
                c.pick.t += dt / (c.pick.dur || 0.9); up = side = 0;
                if (c.pick.t >= 0.55 && !c.pick.done) {
                    c.pick.done = true;
                    if (c.pick.kind === "apple") {
                        if (!pickAllApples(c.tree)) {
                            toast(phrase("playerClimbing.noApplesLeftTree"));
                        }
                    } else if (!pickNut(c.tree)) {
                        toast(phrase("playerClimbing.noRipeCoconutsPalm"));
                    }
                }
                if (c.pick.t >= 1) {
                    c.pick = null;
                }
            }
            /* Choosing with G holds the climber still; the menu must not slide. */
            var choosing = choiceMenuOpen() && (c.surface.tree || c.surface.gearOnly);
            if (choosing) {
                up = side = 0; c.slide = false;
            }
            var perched = c.surface.perched && up >= 0 && !c.slide;
            /* At the fruit one can hold on and harvest without sagging away,
               even a little below the very top of the trunk. */
            var crownRest = choosing || (c.tree &&
        (c.tree.type === "palm" || c.tree.type === "apple") &&
        c.surface.atCrown && up === 0 && !c.slide);
            if (c.slide) {
                up = -(kind.slide || rules.slide) * dt; side = 0;
            } else if (tired && steady) {
                up *= 0.5;
            } else if (tired && at.safe && !perched && !crownRest) {
                up = -rules.sag * dt; side = 0;
            }
            var way = Math.hypot(up, side);
            /* In the fork of the crown one sits well: no strain (see SurvivalSystem). */
            if (perched) {
                up = 0; way = Math.abs(side);
            }
            c.resting = (perched || crownRest) && !way;
            if (!c.resting && !c.slide) {
                tire(dt * (way > 0 ? kind.stamina * (at.safe ? 1 : rules.effort(grip)) : steady ? 0 : rules.hold));
            }
            hungerBy(dt * (way > 0 ? InselAdventure.GameData.needs.hunger.climbing : InselAdventure.GameData.needs.hunger.hanging));
            if (!at.safe && (tired || way > 0 && rules.slips(way, game.weatherNow.rain, S.stamina, Math.random(), grip))) {
                letGo(tired ? phrase("playerClimbing.armsGiveOutFall")
                    : grip < 0.48 ? phrase("playerClimbing.slipOffSmoothRock")
                        : phrase("playerClimbing.holdBreaksOffFall"));
                return false;
            }
            /* The edge is within reach of the hands: over it as after a jump. */
            if (up > 0 && c.surface.edge && c.out < 0.25) {
                var ledge = c.surface.edge();
                if (ledge && !at.safe) {
                    var stand = landing(ledge.to); ledge = stand && Object.assign(ledge, { to: stand });
                }
                var tan = Math.tan(Math.max(0, at.lean));
                if (ledge && (at.safe || InselAdventure.LedgePull.passes(ledge, { x: S.px, y: S.py, z: S.pz }, tan, depthAt))) {
                    tire(2); startLedge(ledge, tan); return false;
                }
            }
            var was = Object.assign({}, c.surface), holdBefore = at, /** @type {any} */ to = null, before = Math.floor(c.way / 0.8), end = c.surface.move(up, side);
            c.way += up; c.side += side;
            if (c.surface.blocked && up > 0 && !S.announced.roof) {
                S.announced.roof = true;
                toast(phrase("playerClimbing.cantGetAnyHigher"));
            } else if (!c.surface.blocked && way > 0) {
                S.announced.roof = false;
            }
            if (Math.floor(c.way / 0.8) !== before) {
                noiseBurst(0.05, at.safe ? 2200 : 700, 0.06);
            }
            at = c.surface.at(); c.radius = at.radius || 0;
            S.face = Math.atan2(-at.nx, -at.nz);
            /* Out follows the measured face quickly both ways; a slow decay
               would keep the climber hanging away from a face already clear. */
            c.out += (cliffFace(at) - c.out) * Math.min(1, dt * 18);
            if (at.safe || c.tree) {
                S.px = at.x + at.nx * (HANG_CLOSE + c.out); S.pz = at.z + at.nz * (HANG_CLOSE + c.out); S.py = at.y;
            } else if (!hangOn(at, dt, holdBefore)) {
                /* No room for the body there: back to where it hung before. */
                Object.assign(c.surface, was); end = null;
                at = c.surface.at();
            } else if (end || up < 0) {
                to = leave(end);
            }
            /* Look at the wall at first; after that the view is free. */
            if (c.t < 1.3) {
                S.yaw += InselAdventure.MathUtils.turn(S.yaw, Math.atan2(at.nx, at.nz)) * Math.min(1, dt * 4);
            }
            if (end && (at.safe || c.tree)) {
                to = c.surface.exit(end);
            }
            if (to) {
                c.done = { t: 0, up: end === "top", from: { x: S.px, y: S.py, z: S.pz }, to: to };
            }
            return false;
        }
        /** How far the sheet of rock at the great cliff stands before the terrain. */
        var _cliffRay = new THREE.Raycaster();
        function cliffFace(at) {
            if (climb && climb.surface.drops || !places.cliffMesh) {
                return 0;
            }
            _cliffRay.near = 0; _cliffRay.far = 9;
            _cliffRay.ray.origin.set(at.x + at.nx * 7, at.y + 1, at.z + at.nz * 7);
            _cliffRay.ray.direction.set(-at.nx, 0, -at.nz);
            var hit = _cliffRay.intersectObject(places.cliffMesh, false)[0];
            /* Crag blocks are not measured here: offset stones above and below
               each other would each claim the whole body. The body itself is
               pushed out of drawn stone where it hangs (stepClimb). */
            return hit ? clamp(7 - hit.distance, 0, 5) : 0;
        }

        var feeling = InselAdventure.ClimbFeel.create(THREE, game, gearBook);
        /** What the climber holds on to, for climb-feel.js and the other players; null while there is nothing to hold: on the way there, sliding, falling, over the edge. */
        function held() {
            var c = climb;
            if (!c || c.fall || c.ledge || c.done || c.slide || c.t < c.reach) {
                return null;
            }
            var on = c.surface, aid = on.tree && on.aid(), ladder = on.gearOnly || aid && aid.by.leans, high = on.tree && ladder;
            return { kind: ladder ? "ladder" : on.tree ? "trunk" : "rock", radius: high ? on.slice(on.y + 1.5).r : c.radius || 0, tree: !!on.tree,
                bark: high ? function (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) {
                    var s = on.slice(y); return s.r - Math.hypot(x - s.x, z - s.z);
                } : null };
        }
        /** The climb as the other players are told it, or null. lean: of the figure. */
        function shown(/** @type {number} */ lean) {
            var c = climb;
            if (!c || c.fall) {
                return null;
            }
            var l = c.ledge && c.ledge.ledge;
            return Object.assign({ lean: lean }, l ? { kind: "ledge", edge: { x: l.x, y: l.y, z: l.z, a: Math.atan2(l.nx, l.nz) } } : held() || { kind: "free" });
        }

        return {
            shown: shown, held: held, climber: feeling.climber,
            get climb() {
                return climb;
            }, set climb(value) {
                climb = value;
            },
            get fallFrom() {
                return fallFrom;
            }, set fallFrom(value) {
                fallFrom = value;
            }, climbSpot, autoClimb,
            get gearMine() {
                return gearMine;
            }, set gearMine(value) {
                gearMine = value;
            }, gearBook, checkTreeGear, leanHere, gearChoices,
            climbTitle, rockChoices, treeClimbSpot, plantedClimbSpot, startClimb, startLedge, harvestPalmNuts, harvestTreeApples, descendTree,
            openClimbMenu, letGo, climbHurt, stepClimb
        };
    }

    InselAdventure.PlayerClimbing = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.PlayerClimbing;
    }
})(typeof window !== "undefined" ? window : globalThis);
