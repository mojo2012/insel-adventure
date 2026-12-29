/**
 * Insel Adventure - bases built piece by piece.
 *
 * A Base is a grid of square cells that belongs to its first foundation: free
 * position and rotation, every further piece snaps to it. The pieces are classes
 * in pieces/ that say where they belong, what they cost and what they do there
 * (piece.js); this module puts them together: which slots are free, what is still
 * held, what one looks at, and how a base is saved. No DOM, no Three.js.
 *
 * Local frame of a base: cell (i, k) is centred at (i * CELL, k * CELL), y = 0
 * is the top of the foundations, level l starts at l * STOREY. Directions 0-3
 * are +z, +x, -z, -x. An edge (a, i, k) is the side of cell (i, k) towards -z
 * (a = 0) or -x (a = 1).
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    if (typeof require === "function" && !InselAdventure.Catalogs) {
        require("./catalogs.js");
    }
    const Pieces = InselAdventure.Pieces, { Slot, Bears, Deck, Slopes } = InselAdventure.PieceAbilities;
    const { CELL, STOREY, LEVELS, MAX_DROP, DIRS, edgeOf, cellsOf, mod4 } = InselAdventure.PieceGrid;
    const REACH = 1;   // cells a floor or roof goes beyond what carries it

    /* The materials, named as in TIERS of piece.js. */
    const TIERS = [
        { label: phrase("buildingGrid.branchesReeds"), short: phrase("buildingGrid.branches") },
        { label: phrase("buildingGrid.planks"), short: phrase("buildingGrid.planks") },
        { label: phrase("buildingGrid.stoneBrick"), short: phrase("buildingGrid.stone") }
    ];

    const REASONS = {
        taken: phrase("buildingGrid.somethingAlreadyStanding"),
        noBase: phrase("buildingGrid.needsFoundationFirst"),
        noFloor: phrase("buildingGrid.needsFoundationFloorUnderneath"),
        noWall: phrase("buildingGrid.needsLoadBearingWall"),
        noDoorway: phrase("buildingGrid.doorNeedsDoorFrame"),
        noRoof: phrase("buildingGrid.gableBelongsUnderOpen"),
        notOutside: phrase("buildingGrid.stepsLeadUpFoundation"),
        overStairs: phrase("buildingGrid.squareAboveStairsMust"),
        underCover: phrase("buildingGrid.alreadyCeilingAboveStairs"),
        onSteps: phrase("buildingGrid.alreadyStepsWay"),
        tooHigh: phrase("buildingGrid.cantGoAnyHigher"),
        hill: phrase("buildingGrid.groundHigherThanFoundation"),
        steep: phrase("buildingGrid.tooSteepFoundation"),
        drop: phrase("buildingGrid.dropTooDeep"),
        deep: phrase("buildingGrid.waterTooDeep")
    };

    class Base {
        constructor(x, z, y, rot) {
            this.x = x; this.z = z; this.y = y; this.rot = rot;
            this.cos = Math.cos(rot); this.sin = Math.sin(rot);
            this.pieces = new Map();
        }
        toWorld(lx, lz) {
            return { x: this.x + lx * this.cos + lz * this.sin, z: this.z - lx * this.sin + lz * this.cos };
        }
        toLocal(x, z) {
            const dx = x - this.x, dz = z - this.z;
            return { x: dx * this.cos - dz * this.sin, z: dx * this.sin + dz * this.cos };
        }
        cellAt(x, z) {
            const p = this.toLocal(x, z);
            return { i: Math.round(p.x / CELL), k: Math.round(p.z / CELL) };
        }
        /** A piece that is not part of the base yet. @param {string} kind @param {any} at see Piece @returns {any} */
        make(kind, at) {
            return new (Pieces.get(kind))(this, at);
        }
        /** @returns {any[]} */
        list() {
            return Array.from(this.pieces.values());
        }
        /** Is this very piece still part of it? @param {any} piece */
        holds(piece) {
            return this.pieces.get(piece.key) === piece;
        }
        /** Foundation, floor or roof of a cell, or null. */
        cover(i, k, l) {
            return this.pieces.get("cover:" + i + "," + k + "," + l) || null;
        }
        /** Wall or gable on an edge, or null. */
        edge(a, i, k, l) {
            return this.pieces.get("edge:" + a + "," + i + "," + k + "," + l) || null;
        }
        /** Stairs in a cell, or null. */
        stairs(i, k, l) {
            return this.pieces.get("stairs:" + i + "," + k + "," + l) || null;
        }
        /** Something with a flat top one can stand on. */
        ground(i, k, l) {
            const c = this.cover(i, k, l); return !!c && c.has(Deck);
        }
        /** Any cover above feet at height y (world)? */
        covered(x, z, y) {
            const c = this.cellAt(x, z), h = y - this.y + 1;
            for (let l = Math.max(1, Math.ceil(h / STOREY)); l <= LEVELS; l++) {
                if (this.cover(c.i, c.k, l)) {
                    return true;
                }
            }
            return false;
        }

        /** Heights of the roof line over an edge from its low to its high end. */
        gableLine(a, i, k, l) {
            const self = this;
            let best = null;
            cellsOf(a, i, k).forEach(function (cell, side) {
                const c = self.cover(cell[0], cell[1], l), slope = c && c.get(Slopes);
                if (!slope) {
                    return;
                }
                const s = side ? 1 : -1, line = a ? [slope.height(s, -1), slope.height(s, 1)] : [slope.height(-1, s), slope.height(1, s)];
                if (!best || line[0] + line[1] > best[0] + best[1]) {
                    best = line;
                }
            });
            return best && best[0] + best[1] > 0.01 ? best : null;
        }

        /** Everything that rests on the ground through other pieces. @param {any} [without] a piece that is taken away @returns {Set<any>} */
        supported(without) {
            const self = this, ok = new Set(), /** @type {any[][]} */ byLevel = [];
            this.pieces.forEach(function (p) {
                if (p !== without) {
                    (byLevel[p.l] = byLevel[p.l] || []).push(p);
                }
            });
            for (let l = 0; l < byLevel.length; l++) {
                /* Covers first, then what stands on them, then what is in that. */
                const /** @type {any[][]} */ here = [[], [], []];
                (byLevel[l] || []).forEach(function (p) {
                    /** @type {any[]} */ (here[p.slot.order]).push(p);
                });
                here.forEach(function (list, order) {
                    let held = list.filter(function (p) {
                        return p.slot.held(ok);
                    });
                    held.forEach(function (p) {
                        ok.add(p);
                    });
                    if (order) {
                        return;
                    }
                    for (let step = 0; step < REACH; step++) {
                        const front = new Set(held);
                        held = list.filter(function (p) {
                            return !ok.has(p) && DIRS.some(function (d) {
                                return front.has(self.cover(p.i + d[0], p.k + d[1], p.l));
                            });
                        });
                        held.forEach(function (p) {
                            ok.add(p);
                        });
                    }
                });
            }
            return ok;
        }
        /** Pieces that would lose their hold without this one. */
        dependents(piece) {
            const ok = this.supported(piece);
            return this.list().filter(function (p) {
                return p !== piece && !ok.has(p);
            });
        }
        /** Would it stay up in its free slot? Tried out: whatever is not held then would hang in the air. */
        wouldHold(piece) {
            this.add(piece);
            const held = this.supported().has(piece);
            this.remove(piece);
            return held;
        }

        /**
         * Why a piece cannot go to its slot, as a key of REASONS or free text;
         * null when it can. world: ground(x, z), water(x, z) surface height,
         * blocked(x, z, y, foot) reason or null for things in the way.
         */
        refusal(p, world) {
            if (this.pieces.has(p.key)) {
                return "taken";
            }
            if (p.l > LEVELS || p.l === LEVELS && !p.slot.onTop) {
                return "tooHigh";
            }
            return p.slot.refusal(world);
        }
        /** Do steps lead over this cell? */
        stepsOver(i, k) {
            const self = this;
            return [0, 1, 2, 3].some(function (d) {
                const e = edgeOf(i, k, d);
                return self.pieces.has("steps:" + e.a + "," + e.i + "," + e.k + ",0");
            });
        }
        /** Steps reach as far out as the ground is low. */
        stepsShape(p, ground) {
            const at = p.place(), d = DIRS[p.d];
            let length = 0.8, /** @type {any} */ foot, h, drop;
            for (let n = 0; n < 6; n++) {
                foot = this.toWorld(at.x - d[0] * length, at.z - d[1] * length);
                h = ground(foot.x, foot.z);
                drop = Math.max(0.1, this.y - h);
                length = Math.max(0.8, Math.min(MAX_DROP + 0.3, drop) * 1.15);
            }
            return { x: foot.x, z: foot.z, ground: h, drop: drop, length: length };
        }

        add(p) {
            this.pieces.set(p.key, p); return p;
        }
        remove(p) {
            return this.pieces.delete(p.key);
        }

        /** Boxes for walking and bumping, for Interiors.SolidBoxes, each with its piece; see PieceAbility.boxes. */
        solids(ground) {
            const self = this, /** @type {any[]} */ list = [];
            this.pieces.forEach(function (p) {
                const at = p.place(), y = p.y, c = Math.cos(at.turn), s = Math.sin(at.turn);
                /** @param {number} x @param {number} z @param {number} hx @param {number} hz @param {number} from @param {number} to @param {number | null} [end] @param {any} [more] */
                function add(x, z, hx, hz, from, to, end, more) {
                    const w = self.toWorld(at.x + x * c + z * s, at.z - x * s + z * c), /** @type {any} */ b = { x: w.x, z: w.z, hx: hx, hz: hz, rot: p.rot, y0: y + from, y1: y + to, piece: p, base: self };
                    if (end != null) {
                        b.y2 = y + end;
                    }
                    list.push(Object.assign(b, more));
                }
                p.abilities.forEach(function (/** @type {any} */ ability) {
                    ability.boxes(add, ground);
                });
            });
            return list;
        }

        /** [x, z, y, rot, [[number of its kind, tier, l, i, k, a, d, state or 0], ...]]; the state is that of the ability that has one. */
        serialize() {
            function r(v) {
                return Math.round(v * 1000) / 1000;
            }
            return [r(this.x), r(this.z), r(this.y), r(this.rot), this.list().map(function (p) {
                const states = p.savers().map(function (/** @type {any} */ ability) {
                    return ability.save();
                });
                return [p.constructor.number, p.tier, p.l, p.i, p.k, p.a, p.d].concat(states.length ? states : 0);
            })];
        }
        /** Base from a save, or null; damaged entries and what hangs in the air are dropped. */
        static restore(data) {
            if (!Array.isArray(data) || !data.slice(0, 4).every(Number.isFinite) || !Array.isArray(data[4])) {
                return null;
            }
            if (Math.abs(data[0]) > 7000 || Math.abs(data[1]) > 7000) {
                return null;
            }
            const base = new Base(data[0], data[1], data[2], data[3]), /** @type {Record<number, any>} */ kinds = {};
            Pieces.all().forEach(function (Kind) {
                kinds[Kind.number] = Kind;
            });
            data[4].slice(0, 3000).forEach(function (e) {
                if (!Array.isArray(e) || !e.slice(0, 7).every(Number.isInteger) || !kinds[e[0]]) {
                    return;
                }
                if (!TIERS[e[1]] || e[2] < 0 || e[2] > LEVELS || Math.abs(e[3]) > 200 || Math.abs(e[4]) > 200) {
                    return;
                }
                const p = new kinds[e[0]](base, { tier: e[1], l: e[2], i: e[3], k: e[4], a: e[5] ? 1 : 0, d: mod4(e[6]), saved: e.slice(7) });
                if (p.slot.level(p.l)) {
                    base.add(p);
                }
            });
            const held = base.supported();
            base.list().forEach(function (p) {
                if (!held.has(p)) {
                    base.remove(p);
                }
            });
            return base.pieces.size ? base : null;
        }
    }

    /* ---------- Aiming ---------- */
    /** Every free slot of a base where a piece of this kind could belong, near a point. @returns {any[]} */
    function slots(base, kind, x, z, radius) {
        const c = base.cellAt(x, z), n = Math.ceil(radius / CELL), slot = Pieces.ability(kind, Slot), /** @type {any[]} */ list = [];
        let top = 0;
        base.pieces.forEach(function (p) {
            top = Math.max(top, p.l + (p.has(Bears) ? 1 : 0));
        });
        for (let i = c.i - n; i <= c.i + n; i++) {
            for (let k = c.k - n; k <= c.k + n; k++) {
                for (let l = 0; l <= Math.min(LEVELS, top); l++) {
                    slot.offers(base, i, k, l).forEach(function (/** @type {number} */ a) {
                        const p = base.make(kind, { i: i, k: k, l: l, a: a });
                        if (!base.pieces.has(p.key)) {
                            list.push(p);
                        }
                    });
                }
            }
        }
        return list;
    }
    /**
     * Slot closest to the line of sight. ray: x, y, z, dx, dy, dz (unit),
     * reach. Returns { base, piece } or null.
     */
    function aim(bases, kind, ray, spread) {
        let best = null, bestScore = spread;
        bases.forEach(function (base) {
            slots(base, kind, ray.x, ray.z, ray.reach + CELL).forEach(function (p) {
                const c = p.centre();
                const vx = c.x - ray.x, vy = c.y - ray.y, vz = c.z - ray.z;
                const t = Math.max(0.3, Math.min(ray.reach, vx * ray.dx + vy * ray.dy + vz * ray.dz));
                /* Judge heights less strictly: the view from behind looks down. */
                const score = Math.hypot(vx - ray.dx * t, (vy - ray.dy * t) * 0.8, vz - ray.dz * t) + t * 0.10;
                if (score < bestScore) {
                    bestScore = score; best = { base: base, piece: p };
                }
            });
        });
        return best;
    }
    /** Which way a piece faces for the player's look, after so many turns by hand. */
    function facing(base, p, yaw, turns) {
        return p.facing(mod4(Math.round((yaw - base.rot) / (Math.PI / 2))), turns || 0);
    }
    /** Height of the first foundation: just clear of the ground and the water. */
    function firstHeight(x, z, rot, world) {
        const probe = new Base(x, z, 0, rot);
        let top = -Infinity;
        for (let u = -2; u <= 2; u++) {
            for (let v = -2; v <= 2; v++) {
                const w = probe.toWorld(u / 4 * CELL, v / 4 * CELL), h = world.ground(w.x, w.z), water = world.water(w.x, w.z);
                top = Math.max(top, h + 0.3, water > h ? water + 0.6 : -Infinity);
            }
        }
        return top;
    }
    /** Does a cell of one base reach into a foundation of another? */
    function overlaps(a, i, k, b) {
        for (let u = -2; u <= 2; u++) {
            for (let v = -2; v <= 2; v++) {
                const w = a.toWorld((i + u * 0.25) * CELL, (k + v * 0.25) * CELL), c = b.cellAt(w.x, w.z);
                if (b.cover(c.i, c.k, 0)) {
                    return true;
                }
            }
        }
        return false;
    }

    InselAdventure.BuildingGrid = Object.assign({}, InselAdventure.PieceGrid, {
        TIERS: TIERS, REASONS: REASONS, Base: Base, slots: slots, aim: aim, facing: facing, firstHeight: firstHeight, overlaps: overlaps
    });
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.BuildingGrid;
    }
})(typeof window !== "undefined" ? window : globalThis);
