/**
 * Insel Adventure - the pieces a base is built of, and what they can do.
 *
 * A piece is a thing like any other (entity.js), but it stands on the grid of a base
 * (building-grid.js) and is saved with it. One class per piece in pieces/:
 *
 *   class Wall extends InselAdventure.Piece {
 *     static id = "wall";
 *     static model = "building/wall";     // with -branches, -planks and -stone
 *     static number = 1;                  // its name in the save game, never to be changed
 *     static abilities = [new PartPlan({ ... }), new OnEdge({ aim: 1.3 }), new Bears(), ...];
 *   }
 *   InselAdventure.Pieces.add(Wall);
 *
 * Every piece has a PartPlan (what it costs) and one ability that is a Slot: where on the
 * grid it belongs and what has to hold it. The others say what it does there. Nobody asks
 * a piece for its name; `piece.has(Deck)` is what counts. All measures are in metres.
 * No DOM and no Three.js in here.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Abilities) {
        require("./abilities.js");
    }
    const { Ability, Entity, fields: f } = InselAdventure;

    /* The grid: size of a cell, height of a storey, thickness of floors and walls, a half wall, how far a roof rises over a cell, the door. */
    const CELL = 3, STOREY = 3, SLAB = 0.2, WALL = 0.2, HALF = 1.0, RISE = 1.8, DOOR_W = 1.4, DOOR_H = 2.25, STEPS_W = 1.8;
    const LEVELS = 5, MAX_DROP = 3;   // storeys above the ground; how far a foundation or steps reach down
    /* The materials, from the first to the last a piece can be upgraded to: ends of the file names. */
    const TIERS = ["branches", "planks", "stone"];
    /** One step in each direction, [x, z]: 0-3 are +z, +x, -z, -x. @type {any[]} */
    const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];

    /** The edge of cell (i, k) in a direction. @param {number} i @param {number} k @param {number} dir */
    function edgeOf(i, k, dir) {
        return dir === 0 ? { a: 0, i: i, k: k + 1 } : dir === 1 ? { a: 1, i: i + 1, k: k } : { a: dir === 2 ? 0 : 1, i: i, k: k };
    }
    /** The two cells beside an edge; crossing towards the first is DIRS[a]. @param {number} a @param {number} i @param {number} k */
    function cellsOf(a, i, k) {
        return a ? [[i, k], [i - 1, k]] : [[i, k], [i, k - 1]];
    }
    /** A direction as 0 to 3. @param {number} d */
    function mod4(d) {
        return ((d % 4) + 4) % 4;
    }

    /** One piece in its slot of the grid, or one that might go there. */
    class Piece extends Entity {
    /**
     * @param {any} base Base of building-grid.js
     * @param {{ l: number, i: number, k: number, a?: number, d?: number, tier?: number, saved?: any[] }} at level, cell, for an edge
     *   its side a (0: towards -z, 1: towards -x), direction, material, states of its abilities
     */
        constructor(base, at) {
            super(base, { x: 0, z: 0, saved: at.saved });
            this.base = base;
            this.tier = at.tier || 0; this.l = at.l; this.i = at.i; this.k = at.k; this.a = at.a || 0; this.d = at.d || 0;
            /** Its place on the grid. @type {any} */
            this.slot = this.get(Slot);
            /** What takes up the same slot has the same key. @type {string} */
            this.key = this.slot.key();
            this.turnTo(this.d);
        }
        /** @param {number} d direction 0 to 3 */
        turnTo(d) {
            this.d = d;
            const at = this.place(), w = this.base.toWorld(at.x, at.z);
            this.x = w.x; this.z = w.z; this.y = this.base.y + at.y; this.rot = this.base.rot + at.turn;
        }
        /** Its middle in the base: x, z, height of its foot, and the turn. @returns {{ x: number, z: number, y: number, turn: number }} */
        place() {
            return this.slot.place();
        }
        /** World point to aim at. */
        centre() {
            return { x: this.x, y: /** @type {number} */ (this.y) + this.slot.settings.aim, z: this.z };
        }
        /** The first answer of its abilities. @param {(ability: any) => any} ask */
        ask(ask) {
            for (let n = 0; n < this.abilities.length; n++) {
                const answer = ask(this.abilities[n]); if (answer !== undefined) {
                    return answer;
                }
            }
        }
        /** Which way it faces for someone looking along `view`, after so many turns by hand. @param {number} view 0 to 3 @param {number} turns */
        facing(view, turns) {
            return this.slot.fixed ? this.slot.facing(view) : mod4((this.ask(function (ability) {
                return ability.facing(view);
            }) || 0) + turns);
        }
        /** Where it stands on the terrain, see PieceAbility; undefined for what does not. */
        footprint() {
            return this.ask(function (ability) {
                return ability.footprint();
            });
        }
        /** File of its model without the material. @returns {string} */
        get look() {
            return /** @type {typeof Entity} */ (this.constructor).model;
        }
    }
    /** Its name in the save game. */
    Piece.number = -1;

    /* ---------- What a piece can do ---------- */
    /** What the abilities of a piece may answer, besides the hooks of Ability. */
    class PieceAbility extends Ability {
    /**
     * Boxes for walking and bumping: add(x, z, half width, half depth, from, to, end, more), all from the
     * foot of the piece; end: the top rises from `to` at -z to this at +z, or null;
     * more: { slab: true } may be passed from below by a jumping head, { off } is not there now.
     * @param {(...box: any[]) => void} _add @param {(x: number, z: number) => number} _ground
     */
        boxes(_add, _ground) {}
        /** Direction before the player turns it. @param {number} _view 0 to 3 @returns {number | undefined} */
        facing(_view) {
            return undefined;
        }
        /** It covers the terrain: middle in the base and half its size there. @returns {{ x: number, z: number, half: number } | undefined} */
        footprint() {
            return undefined;
        }
        /** Would somebody whose feet are so far above its foot be stuck in it? @param {number} _above */
        traps(_above) {
            return false;
        }
    }

    /** What it costs and how long it takes to put up, in all materials. */
    class PartPlan extends PieceAbility {
    /* cost: branches, planks, stone. icon: the lines of its sign in the building book, an SVG path of 32 x 32. */
        static fields = { time: f.number(0.5, 60), cost: f.each(f.items(), TIERS.length), icon: f.text() };
        static texts = ["label", "desc"];
        /** What demolishing gives back: about half. @param {number} tier */
        refund(tier) {
            const cost = this.settings.cost[tier], /** @type {Record<string, number>} */ back = {};
            Object.keys(cost).forEach(function (item) {
                back[item] = Math.round(cost[item] / 2);
            });
            return back;
        }
        /** Price of the next material, null after the last; what the old piece still gives is used up in it. @param {number} tier */
        upgrade(tier) {
            if (tier >= TIERS.length - 1) {
                return null;
            }
            const next = this.settings.cost[tier + 1], old = this.refund(tier), /** @type {Record<string, number>} */ cost = {};
            Object.keys(next).forEach(function (item) {
                const left = next[item] - (old[item] || 0);
                if (left > 0) {
                    cost[item] = left;
                }
            });
            return cost;
        }
    }

    /* ---------- Where it belongs ---------- */
    /** The place of a piece on the grid. By itself it is none; the classes below are. */
    class Slot extends PieceAbility {
        static fields = { aim: f.metres(-1, 3) };   // how far above its foot one looks to choose it
        /** What it takes up; there is room for one of each in a place. */
        get takes() {
            return "cover";
        }
        /** What is held by others of its level comes after them: 0 covers, 1 on or beside them, 2 in those. */
        get order() {
            return 0;
        }
        /** May it stand on top of the highest storey? */
        get onTop() {
            return false;
        }
        /** Has it only one possible direction? */
        get fixed() {
            return false;
        }
        /** Is this one of its levels? @param {number} _l */
        level(_l) {
            return true;
        }
        /** @returns {string} */
        key() {
            return "";
        }
        /** @returns {{ x: number, z: number, y: number, turn: number }} */
        place() {
            return { x: 0, z: 0, y: 0, turn: 0 };
        }
        /** The sides (0 or 1) of a cell where this piece could belong; [0] for one that takes the whole cell. Asked of the kind. @param {any} _base @param {number} _i @param {number} _k @param {number} _l @returns {number[]} */
        offers(_base, _i, _k, _l) {
            return [];
        }
        /** Do others hold it there? @param {Set<any>} _ok those of its base that are held @returns {boolean} */
        held(_ok) {
            return false;
        }
        /** A reason of building-grid.js or a text when it cannot go there, though the slot is free; else null. @param {any} world see Base.refusal @returns {string | null} */
        refusal(world) {
            const p = this.entity, why = this.unfit();
            if (why) {
                return why;
            }
            return p.base.wouldHold(p) ? this.obstructed(world) : this.loose;
        }
        /** The reason when nothing holds it. */
        get loose() {
            return "noFloor";
        }
        /** A reason that is there whatever holds it. @returns {string | null} */
        unfit() {
            return null;
        }
        /** A reason although it would hold. @param {any} _world @returns {string | null} */
        obstructed(_world) {
            return null;
        }
    }

    /** Takes a whole cell. */
    class CellSlot extends Slot {
    /** @override */ key() {
            const p = this.entity; return this.takes + ":" + p.i + "," + p.k + "," + p.l;
        }
        /** @override */ place() {
            const p = this.entity; return { x: p.i * CELL, z: p.k * CELL, y: p.l * STOREY, turn: p.d * Math.PI / 2 };
        }
    }
    /** Stands between two cells. */
    class EdgeSlot extends Slot {
    /** @override */ get takes() {
            return "edge";
        }
        /** @override */ get order() {
            return 1;
        }
        /** @override */ key() {
            const p = this.entity; return this.takes + ":" + p.a + "," + p.i + "," + p.k + "," + p.l;
        }
        /** @override */ place() {
            const p = this.entity;
            return { x: (p.i - (p.a ? 0.5 : 0)) * CELL, z: (p.k - (p.a ? 0 : 0.5)) * CELL, y: p.l * STOREY, turn: p.a ? Math.PI / 2 : 0 };
        }
        /** @param {any} base @param {number} i @param {number} k @param {number} l @override */
        offers(base, i, k, l) {
            const self = this; return [0, 1].filter(function (a) {
                return self.suits(base, a, i, k, l);
            });
        }
        /** Could it belong on this edge? @param {any} _base @param {number} _a @param {number} _i @param {number} _k @param {number} _l */
        suits(_base, _a, _i, _k, _l) {
            return false;
        }
        /** The covers on both sides, null where there is none. @param {any} base @param {number} a @param {number} i @param {number} k @param {number} l @returns {any[]} */
        beside(base, a, i, k, l) {
            return cellsOf(a, i, k).map(function (c) {
                return base.cover(c[0], c[1], l);
            });
        }
    }

    /** Begins a base or goes on at its side, on the terrain. */
    class Founds extends CellSlot {
    /** @param {number} l @override */
        level(l) {
            return l === 0;
        }
        /** @param {any} base @param {number} i @param {number} k @param {number} l @override */
        offers(base, i, k, l) {
            return l === 0 && DIRS.some(function (d) {
                return base.cover(i + d[0], k + d[1], 0);
            }) ? [0] : [];
        }
        /** @override */ held() {
            return true;
        }
        /** @param {any} world @override */
        refusal(world) {
            const p = this.entity, base = p.base;
            if (base.pieces.size && !this.offers(base, p.i, p.k, 0).length) {
                return "noBase";
            }
            if (base.stepsOver(p.i, p.k)) {
                return "onSteps";
            }
            let min = Infinity, max = -Infinity, wet = -Infinity;
            for (let u = -2; u <= 2; u++) {
                for (let v = -2; v <= 2; v++) {
                    const w = base.toWorld((p.i + u / 4) * CELL, (p.k + v / 4) * CELL), h = world.ground(w.x, w.z);
                    min = Math.min(min, h); max = Math.max(max, h);
                    wet = Math.max(wet, world.water(w.x, w.z) - h);
                    if (world.water(w.x, w.z) > base.y - 0.4 && wet > 0) {
                        return "deep";
                    }
                }
            }
            if (wet > 1.2) {
                return "deep";
            }
            if (max > base.y - 0.04) {
                return "hill";
            }
            if (max - min > 2.2) {
                return "steep";
            }
            if (base.y - min > MAX_DROP) {
                return "drop";
            }
            return world.blocked(p.x, p.z, max, 1.7) || null;
        }
    }

    /** Lies on walls and reaches one cell beyond them. */
    class OnWalls extends CellSlot {
    /** @override */ get onTop() {
            return true;
        }
        /** @override */ get loose() {
            return "noWall";
        }
        /** @param {number} l @override */
        level(l) {
            return l > 0;
        }
        /** @param {any} base @param {number} i @param {number} k @param {number} l @override */
        offers(base, i, k, l) {
            return l > 0 && DIRS.some(function (d, dir) {
                return base.cover(i + d[0], k + d[1], l) || bearing(base, edgeOf(i, k, dir), l - 1);
            }) ? [0] : [];
        }
        /** @param {Set<any>} ok @override */
        held(ok) {
            const p = this.entity;
            return DIRS.some(function (_d, dir) {
                return ok.has(bearing(p.base, edgeOf(p.i, p.k, dir), p.l - 1));
            });
        }
        /** @override */ unfit() {
            const p = this.entity; return p.base.stairs(p.i, p.k, p.l - 1) ? "overStairs" : null;
        }
        /** @param {any} world @override */
        obstructed(world) {
            const p = this.entity;
            if (p.base.cover(p.i, p.k, 0)) {
                return null;
            }
            if (world.ground(p.x, p.z) > p.y - 1) {
                return "hill";
            }
            return world.blocked(p.x, p.z, p.y, 1.7) || null;
        }
    }
    /** The piece on an edge that carries what is above, or null. @param {any} base @param {{ a: number, i: number, k: number }} e @param {number} l */
    function bearing(base, e, l) {
        const under = base.edge(e.a, e.i, e.k, l); return under && under.has(Bears) ? under : null;
    }

    /** Stands in the middle of a deck, open above. */
    class OnDeck extends CellSlot {
    /** @override */ get takes() {
            return "stairs";
        }
        /** @override */ get order() {
            return 1;
        }
        /** @param {any} base @param {number} i @param {number} k @param {number} l @override */
        offers(base, i, k, l) {
            return base.ground(i, k, l) ? [0] : [];
        }
        /** @param {Set<any>} ok @override */
        held(ok) {
            const p = this.entity; return p.base.ground(p.i, p.k, p.l) && ok.has(p.base.cover(p.i, p.k, p.l));
        }
        /** @override */ unfit() {
            const p = this.entity;
            return !p.base.ground(p.i, p.k, p.l) ? "noFloor" : p.base.cover(p.i, p.k, p.l + 1) ? "underCover" : null;
        }
        /** Away from the viewer. @param {number} view @override */
        facing(view) {
            return view;
        }
    }

    /** Stands on the edge of a deck or on a wall that carries. */
    class OnEdge extends EdgeSlot {
    /** @param {any} base @param {number} a @param {number} i @param {number} k @param {number} l @override */
        suits(base, a, i, k, l) {
            return this.beside(base, a, i, k, l).some(function (c) {
                return c && c.has(Deck);
            }) || !!bearing(base, { a: a, i: i, k: k }, l - 1);
        }
        /** @param {Set<any>} ok @override */
        held(ok) {
            const p = this.entity;
            return this.beside(p.base, p.a, p.i, p.k, p.l).some(function (c) {
                return ok.has(c) && c.has(Deck);
            }) || ok.has(bearing(p.base, p, p.l - 1));
        }
    }

    /** Stands under the open side of a roof. */
    class UnderRoof extends EdgeSlot {
    /** @override */ get onTop() {
            return true;
        }
        /** @override */ get loose() {
            return "noRoof";
        }
        /** @param {any} base @param {number} a @param {number} i @param {number} k @param {number} l @override */
        suits(base, a, i, k, l) {
            return !!base.gableLine(a, i, k, l);
        }
        /** @param {Set<any>} ok @override */
        held(ok) {
            const p = this.entity; return this.beside(p.base, p.a, p.i, p.k, p.l).some(function (c) {
                return ok.has(c) && !c.has(Deck);
            });
        }
        /** @override */ obstructed() {
            const p = this.entity; return p.base.gableLine(p.a, p.i, p.k, p.l) ? null : "noRoof";
        }
    }

    /** Hangs in a door frame. */
    class InFrame extends EdgeSlot {
    /** @override */ get takes() {
            return "door";
        }
        /** @override */ get order() {
            return 2;
        }
        /** @param {any} base @param {number} a @param {number} i @param {number} k @param {number} l @override */
        suits(base, a, i, k, l) {
            const frame = base.edge(a, i, k, l); return !!frame && frame.has(Frame);
        }
        /** @param {Set<any>} ok @override */
        held(ok) {
            const p = this.entity; return ok.has(p.base.edge(p.a, p.i, p.k, p.l));
        }
        /** @override */ unfit() {
            const p = this.entity; return this.suits(p.base, p.a, p.i, p.k, p.l) ? null : "noDoorway";
        }
    }

    /** Leads from the terrain to the outer edge of a foundation. */
    class ToEdge extends EdgeSlot {
    /** @override */ get takes() {
            return "steps";
        }
        /** @override */ get fixed() {
            return true;
        }
        /** @param {any} base @param {number} a @param {number} i @param {number} k @param {number} l @override */
        suits(base, a, i, k, l) {
            const c = this.beside(base, a, i, k, 0); return l === 0 && !c[0] !== !c[1];
        }
        /** @override */ place() {
            return Object.assign(super.place(), { turn: this.entity.d * Math.PI / 2 });
        }
        /** Up towards the foundation. @override */
        facing() {
            const p = this.entity; return this.beside(p.base, p.a, p.i, p.k, 0)[0] ? p.a : p.a + 2;
        }
        /** @param {Set<any>} ok @override */
        held(ok) {
            const p = this.entity; return this.beside(p.base, p.a, p.i, p.k, p.l).some(function (c) {
                return ok.has(c) && c.has(Deck);
            });
        }
        /** @param {any} world @override */
        refusal(world) {
            const p = this.entity;
            if (!this.suits(p.base, p.a, p.i, p.k, p.l) || p.d !== this.facing()) {
                return "notOutside";
            }
            const shape = p.base.stepsShape(p, world.ground);
            if (shape.drop > MAX_DROP) {
                return "drop";
            }
            if (world.water(shape.x, shape.z) - shape.ground > 1.2) {
                return "deep";
            }
            return world.blocked(shape.x, shape.z, shape.ground, 1.0) || null;
        }
    }

    /* ---------- What it does there ---------- */
    /** Carries the storey above. */
    class Bears extends PieceAbility {}
    /** Has a flat top: one stands on it, furniture too, and walls go on its edges. */
    class Deck extends PieceAbility {}
    /** A door fits into it. */
    class Frame extends PieceAbility {}
    /** Looks the same from both sides; some are turned around, so that not all look alike. */
    class EitherWay extends PieceAbility {}
    /** Has a post at both ends, shared with its neighbours. */
    class Posts extends PieceAbility {
        static fields = { tall: f.flag() };   // as high as the storey, or only as a railing
    }

    /** One bumps into it: plain boxes along the piece. */
    class Blocks extends PieceAbility {
    /* at: beside the middle, along its width; half: half width and depth; from, to: heights above its foot;
       slab: may be passed from below by a jumping head. */
        static fields = {
            boxes: f.list({ at: f.optional(f.metres(-CELL, CELL), 0), half: f.size(CELL), from: f.optional(f.metres(-CELL, STOREY), 0), to: f.metres(-CELL, STOREY), slab: f.optional(f.flag(), false) })
        };
        /** @param {(...box: any[]) => void} add @override */
        boxes(add) {
            this.settings.boxes.forEach(function (/** @type {any} */ b) {
                add(b.at, 0, b.half[0], b.half[1], b.from, b.to, null, b.slab ? { slab: true } : null);
            });
        }
    }

    /** Stands on the terrain, on posts and skirting where that is lower. */
    class Footing extends PieceAbility {
    /** @param {(...box: any[]) => void} add @param {(x: number, z: number) => number} ground @override */
        boxes(add, ground) {
            const p = this.entity;
            let low = Infinity;
            for (let u = -1; u <= 1; u++) {
                for (let v = -1; v <= 1; v++) {
                    const w = p.base.toWorld((p.i + u / 2) * CELL, (p.k + v / 2) * CELL);
                    low = Math.min(low, ground(w.x, w.z));
                }
            }
            add(0, 0, SEAM, SEAM, low - 1 - p.y, 0);
        }
        /** @override */ footprint() {
            const at = this.entity.place(); return { x: at.x, z: at.z, half: CELL / 2 + 0.12 };
        }
        /** @param {number} above @override */
        traps(above) {
            return above <= -0.6;
        }
    }
    /* Decks overlap a little: no gap to fall through at a seam. */
    const SEAM = CELL / 2 + 0.01;

    /** Rises by a storey over its cell. */
    class Rises extends PieceAbility {
        static fields = { half: f.metres(0.3, CELL / 2) };   // half its width
        /** @param {(...box: any[]) => void} add @override */
        boxes(add) {
            add(0, 0, this.settings.half, SEAM, 0, 0, STOREY);
        }
        /** @param {number} above @override */
        traps(above) {
            return Math.abs(above) <= 1.6;
        }
    }

    /** Steps from the terrain up to its place; how long they are is up to the ground, see Base.stepsShape. */
    class Flight extends PieceAbility {
    /** @param {(...box: any[]) => void} add @param {(x: number, z: number) => number} ground @override */
        boxes(add, ground) {
            const p = this.entity, shape = p.base.stepsShape(p, ground);
            add(0, -shape.length / 2, STEPS_W / 2, shape.length / 2, shape.ground - 1 - p.y, shape.ground - p.y, 0);
        }
        /** @override */ footprint() {
            const p = this.entity, at = p.place(); return { x: at.x - DIRS[p.d][0] * 0.9, z: at.z - DIRS[p.d][1] * 0.9, half: 0.95 };
        }
    }

    /** A roof: it rises over its cell, and rows of the same slope behind each other rise on. */
    class Slopes extends PieceAbility {
        static fields = { sides: f.whole(1, 2) };   // 1: rises one way; 2: joins two slopes over a corner of the house
        /** The directions it rises to. @returns {number[]} */
        get towards() {
            const d = this.entity.d; return this.settings.sides === 2 ? [d, mod4(d + 1)] : [d];
        }
        /** Is this a plain slope that rises the same way? @param {any} piece @param {number} d */
        static along(piece, d) {
            const slope = piece && piece.get(Slopes); return !!slope && slope.settings.sides === 1 && piece.d === d;
        }
        /** Rows of its slope before it. */
        rows() {
            const p = this.entity;
            return Math.max.apply(null, this.towards.map(function (d) {
                let n = 1;
                while (Slopes.along(p.base.cover(p.i - DIRS[d][0] * n, p.k - DIRS[d][1] * n, p.l), d)) {
                    n++;
                }
                return n - 1;
            }));
        }
        /** Height above its foot at a corner of the cell. @param {number} sx -1 or 1 @param {number} sz -1 or 1 */
        height(sx, sz) {
            return (this.rows() + Math.min.apply(null, this.towards.map(function (d) {
                return (DIRS[d][0] * sx + DIRS[d][1] * sz + 1) / 2;
            }))) * RISE;
        }
        /** Height of its upper side above its foot. */
        top() {
            return (this.rows() + 1) * RISE;
        }
        /** @param {(...box: any[]) => void} add @override */
        boxes(add) {
            const h = CELL / 2, low = this.rows() * RISE + 0.1, slab = { slab: true };
            if (this.settings.sides === 1) {
                add(0, 0, SEAM, SEAM, -0.1, low, low + RISE, slab); return;
            }
            /* min(u, v) in strips: a ramp and what is flat beyond it. */
            for (let n = 0; n < 4; n++) {
                const u = (n + 0.5) / 4, x = (u - 0.5) * CELL;
                add(x, (u - 1) * h, h / 4, u * h, -0.1, low, low + u * RISE, slab);
                add(x, u * h, h / 4, (1 - u) * h, -0.1, low + u * RISE, null, slab);
            }
        }
        /** From the outer wall inwards. @param {number} view @override */
        facing(view) {
            const p = this.entity, base = p.base, two = this.settings.sides === 2;
            let best = view, most = -1;
            /** @param {number} d */
            function outer(d) {
                /* The low side is opposite of d: a wall below and nothing beyond. */
                const low = mod4(d + 2), i = p.i + DIRS[low][0], k = p.k + DIRS[low][1], row = base.cover(i, k, p.l);
                let score = (bearing(base, edgeOf(p.i, p.k, low), p.l - 1) ? 2 : 0) + (base.cover(i, k, 0) || row ? 0 : 2);
                if (Slopes.along(row, d)) {
                    score += 5;
                }
                [1, 3].forEach(function (s) {
                    const side = DIRS[mod4(d + s)]; if (Slopes.along(base.cover(p.i + side[0], p.k + side[1], p.l), d)) {
                        score += 3;
                    }
                });
                return score;
            }
            for (let n = 0; n < 4; n++) {
                const d = mod4(view + n), score = two ? outer(d) + outer(mod4(d + 1)) : outer(d);
                if (score > most) {
                    most = score; best = d;
                }
            }
            return best;
        }
    }

    /** Closes the side of a roof: as high as that is, see Base.gableLine. */
    class FillsGable extends PieceAbility {
    /** Its height at both ends. @returns {number[]} */
        line() {
            const p = this.entity; return p.base.gableLine(p.a, p.i, p.k, p.l) || [0.1, 0.1];
        }
        /** @param {(...box: any[]) => void} add @override */
        boxes(add) {
            add(0, 0, CELL / 2, 0.08, 0, Math.max.apply(null, this.line()) * 0.6, null, { slab: true });
        }
    }

    /** A door: E opens and shuts it. */
    class Swings extends PieceAbility {
        static fresh = 0;
        open = false;
        save() {
            return this.open ? 1 : 0;
        }
        /** @param {any} saved */
        load(saved) {
            this.open = !!saved;
        }
        /** @param {(...box: any[]) => void} add @override */
        boxes(add) {
            add(0, 0, DOOR_W / 2, 0.06, 0, DOOR_H, null, { off: this.open });
        }
    }

    InselAdventure.Piece = Piece;
    InselAdventure.PieceAbility = PieceAbility;
    /** The kinds of pieces there are, in the order of the building book. */
    InselAdventure.Pieces = InselAdventure.kindsOf(Piece, "Pieces", { id: InselAdventure.About.id, model: InselAdventure.About.model, number: f.whole(0, 999) }, "number");
    InselAdventure.PieceGrid = {
        CELL: CELL, STOREY: STOREY, SLAB: SLAB, WALL: WALL, HALF: HALF, RISE: RISE, DOOR_W: DOOR_W, DOOR_H: DOOR_H, STEPS_W: STEPS_W, LEVELS: LEVELS, MAX_DROP: MAX_DROP,
        TIERS: TIERS, DIRS: DIRS, edgeOf: edgeOf, cellsOf: cellsOf, mod4: mod4
    };
    InselAdventure.PieceAbilities = {
        PartPlan: PartPlan, Slot: Slot, Founds: Founds, OnWalls: OnWalls, OnDeck: OnDeck, OnEdge: OnEdge, UnderRoof: UnderRoof, InFrame: InFrame, ToEdge: ToEdge,
        Bears: Bears, Deck: Deck, Frame: Frame, EitherWay: EitherWay, Posts: Posts, Blocks: Blocks, Footing: Footing, Rises: Rises, Flight: Flight, Slopes: Slopes, FillsGable: FillsGable, Swings: Swings
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Pieces;
    }
})(typeof window !== "undefined" ? window : globalThis);
