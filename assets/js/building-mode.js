/**
 * Insel Adventure - building in the world.
 *
 * Holds all bases with their meshes and the boxes one walks on, shows the
 * preview of the chosen piece where the player looks, and finds the piece one
 * looks at. Costs, tools, dialogs and saving stay with the game.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;
    const Grid = InselAdventure.BuildingGrid, CELL = Grid.CELL, { Founds, Slopes, Swings, Slot } = InselAdventure.PieceAbilities;
    const REACH = 6.5, PICK = 5.5, LOOK_EVERY = 0.08;
    const GOOD = 0x74d068, BAD = 0xe85d4a, WORK = 0xf5b83d;

    /**
     * o: scene, models (ModelStore), boxes (Interiors.SolidBoxes), materials, ground(x, z),
     * water(x, z), blocked(x, z, y, radius) reason or null, player { px, py, pz }.
     */
    function create(THREE, o) {
        const models = InselAdventure.BuildingModels.create(THREE, o.materials, o.models), bases = [];
        const ghostMaterial = new THREE.MeshLambertMaterial({ color: GOOD, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        const ghost = new THREE.Mesh(new THREE.BufferGeometry(), ghostMaterial);
        ghost.visible = false; ghost.renderOrder = 4;
        o.scene.add(ghost);

        let chosen = null, turns = 0, wait = 0, target = null, job = null, aimed = null;
        const world = { ground: o.ground, water: o.water, blocked: o.blocked };

        /* ---------- Bases in the world ---------- */
        function refresh(base) {
            const i = bases.indexOf(base);
            (base.boxes || []).forEach(function (b) {
                o.boxes.remove(b);
            });
            base.boxes = [];
            if (!base.pieces.size) {
                if (i >= 0) {
                    bases.splice(i, 1);
                }
                if (base.view) {
                    o.scene.remove(base.view.group); base.view.dispose();
                }
            } else {
                if (i < 0) {
                    bases.push(base);
                }
                base.boxes = base.solids(o.ground).map(function (b) {
                    return o.boxes.add(b);
                });
                if (base.view) {
                    base.view.update();
                } else {
                    base.view = new models.BaseView(base, o.ground); o.scene.add(base.view.group);
                }
                measure(base);
            }
            target = aimed = null; wait = 0;
        }
        /** Extent of everything roofed, to keep the rain out of the rooms. */
        function measure(base) {
            let i0 = 1e9, i1 = -1e9, k0 = 1e9, k1 = -1e9, top = 0;
            base.pieces.forEach(function (p) {
                if (!p.l || p.slot.takes !== "cover") {
                    return;
                }
                i0 = Math.min(i0, p.i); i1 = Math.max(i1, p.i); k0 = Math.min(k0, p.k); k1 = Math.max(k1, p.k);
                top = Math.max(top, p.l * Grid.STOREY + (p.has(Slopes) ? p.get(Slopes).top() : 0));
            });
            base.cover2 = null;
            if (i1 < i0) {
                return;
            }
            const mid = base.toWorld((i0 + i1) / 2 * CELL, (k0 + k1) / 2 * CELL);
            base.cover2 = { x: mid.x, z: mid.z, rot: base.rot, w: (i1 - i0 + 1) * CELL / 2 + 0.2, d: (k1 - k0 + 1) * CELL / 2 + 0.2, top: base.y + top };
        }
        /** Base with a cover above these feet, or null. */
        function roofed(x, z, y) {
            for (let n = 0; n < bases.length; n++) {
                const b = bases[n];
                if (b.cover2 && Math.hypot(b.cover2.x - x, b.cover2.z - z) < b.cover2.w + b.cover2.d && y > b.y - 1.2 && b.covered(x, z, y)) {
                    return b;
                }
            }
            return null;
        }

        /** The version tells the plants that the ground below changed. */
        function planted(piece) {
            if (piece.footprint()) {
                api.version++;
            }
        }

        /* ---------- Placing ---------- */
        function groundHit(ray) {
            for (let t = 2.4; t < REACH; t += 0.25) {
                const x = ray.x + ray.dx * t, z = ray.z + ray.dz * t;
                if (ray.y + ray.dy * t < o.ground(x, z)) {
                    return { x: x, z: z };
                }
            }
            const flat = Math.hypot(ray.dx, ray.dz) || 1, d = ray.dy < -0.1 ? Math.max(2.6, Math.min(5.5, flat * REACH)) : 5;
            return { x: ray.x + ray.dx / flat * d, z: ray.z + ray.dz / flat * d };
        }
        function inTheWay(base, p) {
            /* Whoever stands where a block or stairs come up would be stuck. */
            const l = base.toLocal(o.player().px, o.player().pz), above = o.player().py - p.y;
            if (Math.abs(l.x - p.i * CELL) > CELL / 2 + 0.35 || Math.abs(l.z - p.k * CELL) > CELL / 2 + 0.35) {
                return null;
            }
            return p.abilities.some(function (/** @type {any} */ ability) {
                return ability.traps(above);
            }) ? phrase("buildingMode.standingWay") : null;
        }
        function check(base, p) {
            if (p.has(Founds)) {
                for (let n = 0; n < bases.length; n++) {
                    if (bases[n] !== base && Grid.overlaps(base, p.i, p.k, bases[n])) {
                        return phrase("buildingMode.tooCloseOtherBuilding");
                    }
                }
            }
            const why = base.refusal(p, world);
            return why ? Grid.REASONS[why] || why : inTheWay(base, p);
        }
        /** Where the chosen piece would go: { base, piece, reason }. */
        function find(ray, view) {
            const kind = chosen.kind;
            let eye = ray, hit;
            if (InselAdventure.Pieces.ability(kind, Slot) instanceof Founds) {
                /* Aim at the spot on the ground, not at what lies behind it. */
                hit = groundHit(ray);
                eye = { x: hit.x, y: 0, z: hit.z, dx: 0, dy: -1, dz: 0, reach: 0.3 };
                let near = null, best = 3.2;
                bases.forEach(function (b) {
                    Grid.slots(b, kind, hit.x, hit.z, CELL).forEach(function (p) {
                        const c = p.centre(), d = Math.hypot(c.x - eye.x, c.z - eye.z);
                        if (d < best) {
                            best = d; near = { base: b, piece: p };
                        }
                    });
                });
                if (!near) {
                    const rot = view + turns * Math.PI / 12;
                    const first = new Grid.Base(hit.x, hit.z, Grid.firstHeight(hit.x, hit.z, rot, world), rot);
                    near = { base: first, piece: first.make(kind, { i: 0, k: 0, l: 0 }) };
                }
                near.piece.tier = chosen.tier;
                return near;
            }
            const found = Grid.aim(bases, kind, eye, 2.6);
            if (!found) {
                return null;
            }
            found.piece.tier = chosen.tier;
            found.piece.turnTo(Grid.facing(found.base, found.piece, view, turns));
            return found;
        }
        function show(base, p, color, opacity) {
            ghost.geometry = models.ghost(base, p);
            ghost.position.set(p.x, p.y, p.z);
            ghost.rotation.y = p.rot;
            if (p.has(Swings)) {
                /* The template hangs on its hinge. */
                const side = p.d % 2 ? 1 : -1, a = p.rot, half = Grid.DOOR_W / 2;
                ghost.position.x += side * half * Math.cos(a); ghost.position.z -= side * half * Math.sin(a);
                if (side > 0) {
                    ghost.rotation.y += Math.PI;
                }
            }
            ghostMaterial.color.setHex(color); ghostMaterial.opacity = opacity;
            ghost.visible = true;
        }

        const probe = { x: 0, y: 0, z: 0 };
        /** Piece in the line of sight, or null. */
        function pick(ray) {
            for (let t = 0.2; t < PICK; t += 0.08) {
                probe.x = ray.x + ray.dx * t; probe.y = ray.y + ray.dy * t; probe.z = ray.z + ray.dz * t;
                const list = o.boxes.at(probe.x, probe.z);
                for (let n = 0; list && n < list.length; n++) {
                    const b = list[n];
                    if (!b.piece) {
                        continue;
                    }
                    const dx = probe.x - b.x, dz = probe.z - b.z, lx = dx * b.cos - dz * b.sin, lz = dx * b.sin + dz * b.cos;
                    if (Math.abs(lx) <= b.hx && Math.abs(lz) <= b.hz && probe.y >= b.y0 && probe.y <= b.y1 + (b.y2 - b.y1) * (lz + b.hz) / (2 * b.hz)) {
                        return b;
                    }
                }
            }
            return null;
        }

        const api = {
            bases: bases, version: 0,
            get chosen() {
                return chosen;
            },
            get target() {
                return target;
            },
            get job() {
                return job;
            },
            /** Piece looked at with the hammer: { base, piece } or null. */
            get aimed() {
                return aimed;
            },
            /** @param {string} kind @param {number} tier */
            choose: function (kind, tier) {
                chosen = { kind: kind, tier: tier }; turns = 0; wait = 0; target = null;
            },
            stop: function () {
                chosen = target = null; ghost.visible = false;
            },
            turn: function () {
                turns = (turns + 1) % (chosen && InselAdventure.Pieces.ability(chosen.kind, Founds) ? 24 : 4); wait = 0;
            },
            /**
             * Once per frame. ray: the line of sight from the eyes, view: its
             * direction as an angle, picking: is the hammer in hand?
             */
            update: function (dt, ray, view, picking) {
                for (let n = 0; n < bases.length; n++) {
                    bases[n].view.animate(dt);
                }
                if (job) {
                    job.t += dt;
                    show(job.base, job.piece, WORK, 0.35 + 0.45 * Math.min(1, job.t / job.time));
                    if (job.t >= job.time) {
                        const done = job; job = null; ghost.visible = false; done.finish(done);
                    }
                    return;
                }
                if (!chosen && !picking) {
                    ghost.visible = false; aimed = null; return;
                }
                wait -= dt;
                if (wait > 0) {
                    return;
                }
                wait = LOOK_EVERY;
                if (chosen) {
                    aimed = null;
                    target = find(ray, view);
                    if (!target) {
                        ghost.visible = false; return;
                    }
                    target.reason = check(target.base, target.piece);
                    show(target.base, target.piece, target.reason ? BAD : GOOD, 0.5);
                    return;
                }
                aimed = pick(ray);
                if (aimed && !aimed.piece.slot.fixed) {
                    show(aimed.base, aimed.piece, WORK, 0.16);
                } else {
                    ghost.visible = false;
                }
            },
            hide: function () {
                if (!job) {
                    ghost.visible = false;
                } wait = 0;
            },
            /** Work on a piece for a while, then finish(job). */
            begin: function (base, piece, time, finish) {
                job = { base: base, piece: piece, time: time, t: 0, finish: finish };
            },
            cancelJob: function () {
                job = null; ghost.visible = false;
            },
            /** Still possible, now that the work is done? */
            check: check,
            add: function (base, piece) {
                base.add(piece); refresh(base); planted(piece);
            },
            remove: function (base, piece) {
                base.remove(piece); refresh(base); planted(piece);
            },
            upgrade: function (base, piece) {
                piece.tier++; refresh(base);
            },
            toggleDoor: function (base, piece) {
                const leaf = piece.get(Swings);
                leaf.open = !leaf.open;
                base.boxes.forEach(function (b) {
                    if (b.piece === piece) {
                        b.off = leaf.open;
                    }
                });
            },
            /** Door within reach, preferably the one in front: { base, piece, x, z } or null. */
            nearestDoor: function (x, y, z, face) {
                let best = null, bestD = 2.3;
                for (let n = 0; n < bases.length; n++) {
                    const base = bases[n], doors = base.view.doors;
                    for (let i = 0; i < doors.length; i++) {
                        const p = doors[i].piece;
                        if (Math.abs(p.y - y) > 1.2) {
                            continue;
                        }
                        const c = p.centre(), d = Math.hypot(c.x - x, c.z - z), ahead = d < 0.5 ? 1 : ((c.x - x) * Math.sin(face) + (c.z - z) * Math.cos(face)) / d;
                        if (d < 2.3 && ahead > -0.2 && d - ahead * 0.5 < bestD) {
                            bestD = d - ahead * 0.5; best = { base: base, piece: p, x: c.x, z: c.z };
                        }
                    }
                }
                return best;
            },
            roofed: roofed,
            /** Box { x, z, rot, w, d, top } without rain, or null outside. */
            dryBox: function (x, z, y) {
                const b = roofed(x, z, y); return b && b.cover2;
            },
            hasRoof: function () {
                return bases.some(function (b) {
                    return !!b.cover2;
                });
            },
            /** Nearest foundation below a roof: { x, y, z } or null. */
            refuge: function (x, z) {
                let best = null, least = Infinity;
                bases.forEach(function (b) {
                    if (b.cover2) {
                        b.pieces.forEach(function (p) {
                            if (!p.has(Founds)) {
                                return;
                            }
                            const c = p.centre(), d = Math.hypot(c.x - x, c.z - z);
                            if (d < least && b.covered(c.x, c.z, b.y)) {
                                least = d; best = { x: c.x, y: b.y, z: c.z };
                            }
                        });
                    }
                });
                return best;
            },
            /** Middle of every building with a roof. */
            houses: function () {
                return bases.filter(function (b) {
                    return b.cover2;
                }).map(function (b) {
                    return b.cover2;
                });
            },
            /** Top of the foundation or floor under feet at height y, or null. */
            deckAt: function (x, z, y) {
                for (let n = 0; n < bases.length; n++) {
                    const b = bases[n], c = b.cellAt(x, z), l = Math.round((y - b.y) / Grid.STOREY);
                    if (Math.abs(y - b.y - l * Grid.STOREY) < 0.3 && b.ground(c.i, c.k, l)) {
                        return { base: b, piece: b.cover(c.i, c.k, l), y: b.y + l * Grid.STOREY };
                    }
                }
                return null;
            },
            /** Does something of radius r at x, z touch a base? */
            near: function (x, z, r) {
                return bases.some(function (b) {
                    const l = b.toLocal(x, z), n = Math.ceil(r / CELL), c = b.cellAt(x, z);
                    for (let i = c.i - n; i <= c.i + n; i++) {
                        for (let k = c.k - n; k <= c.k + n; k++) {
                            if (!b.cover(i, k, 0)) {
                                continue;
                            }
                            if (Math.hypot(Math.max(0, Math.abs(l.x - i * CELL) - CELL / 2), Math.max(0, Math.abs(l.z - k * CELL) - CELL / 2)) < r) {
                                return true;
                            }
                        }
                    }
                    return false;
                });
            },
            /** visit(x, z, covers) for every foundation and flight of steps, for the plants. */
            footprints: function (visit) {
                bases.forEach(function (b) {
                    b.pieces.forEach(function (p) {
                        const on = p.footprint();
                        if (!on) {
                            return;
                        }
                        const w = b.toWorld(on.x, on.z);
                        visit(w.x, w.z, function (px, pz) {
                            const l = b.toLocal(px, pz); return Math.abs(l.x - on.x) < on.half && Math.abs(l.z - on.z) < on.half;
                        });
                    });
                });
            },
            serialize: function () {
                return bases.map(function (b) {
                    return b.serialize();
                });
            },
            restore: function (data) {
                api.reset();
                if (Array.isArray(data)) {
                    data.slice(0, 100).forEach(function (entry) {
                        const base = Grid.Base.restore(entry); if (base) {
                            refresh(base); api.version += 2;
                        }
                    });
                }
            },
            reset: function () {
                job = null; api.stop(); aimed = null;
                bases.slice().forEach(function (b) {
                    b.pieces.clear(); refresh(b); api.version += 2;
                });
            }
        };
        return api;
    }

    InselAdventure.BuildingMode = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
