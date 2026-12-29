/**
 * Insel Adventure - what one puts up to climb by: ladders leaning on trees and
 * rocks, ropes tied into crowns.
 *
 * Gear is a thing like any other (entity.js), one class per kind in entities/:
 *
 *   class Ladder extends InselAdventure.Gear {
 *     static id = "ladder";               // also the item it is put up from
 *     static model = "parts/ladder";
 *     static number = 0;                  // its name in the save game, never to be changed
 *     static abilities = [new Leans({ length: 5.2, stand: 1.25, speed: 2.2, ... })];
 *   }
 *   InselAdventure.Gears.add(Ladder);
 *
 * What it says is under gear.<id> in lang/. It is kept independent of the tree model, because the
 * forest streams in and out: a ladder by its foot and the point it rests on, a rope
 * by the line it hangs on and the knot around the trunk. The book keeps one
 * entry per tree and kind; taking a piece down leaves a dated empty entry, so
 * that players who share a world agree on the latest state.
 *
 * On a rock face one ladder may stand on top of another. Each is an entry of
 * its own ("w" and its foot); LadderWay strings them together for climbing.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Ability) {
        require("./entity.js");
    }
    const { Ability, Entity, fields: f } = InselAdventure;

    /**
     * a: side it is on, an angle around the trunk; x, y, z its foot; tx, ty, tz its upper end.
     * @typedef {{ a: number, x: number, y: number, z: number, tx: number, ty: number, tz: number }} GearPlace
     * @typedef {{ height: number, radius: (t: number) => number, axis: (t: number) => { x: number, y: number, z: number } }} Trunk as in climbing.js
     * @typedef {(x: number, z: number) => number} Ground
     */
    const LIMIT = 400;   // entries of another player

    /** Something put up on a tree or a rock. */
    class Gear extends Entity {
    /** @param {any} book GearBook @param {{ tree: string, at: GearPlace, hour: number }} entry */
        constructor(book, entry) {
            super(book, { x: entry.at.x, z: entry.at.z, y: entry.at.y, rot: Math.PI / 2 - entry.at.a });
            /** Key of the tree, "w..." on rock. */
            this.tree = entry.tree;
            this.at = entry.at;
            /** When it was put up, in hours of the game. */
            this.hour = entry.hour;
        }
    }
    /** Its name in the save game. */
    Gear.number = -1;

    /* ---------- What gear can do ---------- */
    /** One climbs by it. How it is held, and where, is up to the classes below. */
    class Aid extends Ability {
        static fields = {
            speed: f.number(0.1, 10), stamina: f.number(0, 20),   // metres and stamina per second while moving
            hold: f.optional(f.number(0, 10)),      // stamina per second when still; 0: one stands and rests on it
            slide: f.optional(f.number(0.1, 10)),   // metres per second sliding down
            pitch: f.number(100, 8000)              // of the sound when it is put up
        };
        /* climb: what climbing by it is called; put, taken: what happened; gone: its tree fell. */
        static texts = ["climb", "put", "taken", "gone"];
        /** Its texts for the player, under gear.<id>. */
        get words() {
            return InselAdventure.Catalogs.gear[this.entity.kind];
        }
        /** Is it of use for someone at this height on the trunk? @param {any} _surface TreeSurface @returns {boolean} */
        reaches(_surface) {
            return false;
        }
        get leans() {
            return false;
        }
        /** 0 to 1: how far one is over to the bare trunk already. @param {any} _surface @param {Gear[]} _lower what is used before it @returns {number} */
        trunk(_surface, _lower) {
            return 0;
        }
        /** Where one holds on at a height. @param {number} _y @returns {{ x: number, z: number, lean: number, radius: number }} */
        grip(_y) {
            return { x: 0, z: 0, lean: 0, radius: 0 };
        }
    }

    /** Stands on the ground and leans on a trunk or a rock; on rock the next one may stand on top. */
    class Leans extends Aid {
    /** @override */
        static fields = Object.assign({}, Aid.fields, { length: f.metres(2, 12), stand: f.metres(0.3, 4) });   // stand: how far its foot is from the trunk
        /* Before: lean, fits, noHold; fitsRock, noHoldRock on a rock. take, takeDesc, takeMany: down again; putRock,
           takenMany: what happened. up, down: at a rock, upPrompt and downPrompt with E. On it: title, toEdge, rockGoesOn,
           tooShort, add, onlyTop, stacks, stackNoHold, needOne, added, slideDesc, stay; ridePrompt, endPrompt. */
        /** @override */
        static texts = Aid.texts.concat(["lean", "fits", "noHold", "fitsRock", "noHoldRock", "take", "takeDesc", "takeMany", "putRock", "takenMany",
            "up", "down", "upPrompt", "downPrompt", "title", "toEdge", "rockGoesOn", "tooShort", "add", "onlyTop", "stacks", "stackNoHold", "needOne", "added",
            "slideDesc", "stay", "ridePrompt", "endPrompt"]);
        /** Where it stands at a trunk, a the side it leans on; null where the foot finds no hold. @param {Trunk} trunk @param {number} a @param {Ground} ground @returns {GearPlace | null} */
        atTree(trunk, a, ground) {
            const { length, stand } = this.settings;
            const foot = trunk.axis(0), base = { x: foot.x, y: foot.y, z: foot.z }, c = Math.cos(a), s = Math.sin(a);
            const d = trunk.radius(0) + stand, x = base.x + c * d, z = base.z + s * d, y = ground(x, z);
            if (Math.abs(y - ground(base.x, base.z)) > 1.3) {
                return null;
            }
            const high = Math.min(Math.sqrt(length * length - stand * stand) + y - 0.25, base.y + trunk.height * 0.94);
            const t = (high - base.y) / trunk.height, p = trunk.axis(t), r = trunk.radius(t) + 0.05;
            return high - y < 1.4 ? null : { a: a, x: x, y: y, z: z, tx: p.x + c * r, ty: high, tz: p.z + s * r };
        }
        /**
         * Where it stands on a rock face. wall: where the climb starts (see climbing.js,
         * it is not changed); below: place of the ladder this one stands on, or null.
         * Null where it finds no hold.
         * @param {any} wall @param {Ground} ground @param {GearPlace | null} below @returns {GearPlace | null}
         */
        atRock(wall, ground, below) {
            const { length, stand } = this.settings;
            const w = Object.assign(Object.create(Object.getPrototypeOf(wall)), wall), hands = w.drops ? 0.9 : 0;
            function here() {
                const p = w.at(); return { x: p.x, y: p.y + hands, z: p.z, nx: p.nx, nz: p.nz };
            }
            let p = here();
            const start = below ? { x: below.tx, y: below.ty, z: below.tz } : { x: p.x, y: p.y - hands, z: p.z }, points = [p];
            let n = { x: p.nx, z: p.nz };
            for (let i = 0; i < 80; i++) {
                const end = w.move(0.12, 0);
                p = here(); points.push(p);
                if (end === "top" || Math.hypot(p.x - start.x, p.y - start.y, p.z - start.z) > length - 0.25) {
                    break;
                }
            }
            /* A slope is followed the way it runs, a wall square to its face. */
            const run = Math.hypot(start.x - p.x, start.z - p.z);
            if (!w.drops && run > 0.5) {
                n = { x: (start.x - p.x) / run, z: (start.z - p.z) / run };
            }
            let foot = start;
            const rise = p.y - start.y;
            if (!below) {
                const off = Math.max(0.1, stand * Math.min(1, rise / length) - run);
                foot = { x: start.x + n.x * off, y: 0, z: start.z + n.z * off };
                foot.y = ground(foot.x, foot.z);
                if (Math.abs(foot.y - start.y) > 1.6) {
                    return null;
                }
            }
            const top = { x: p.x + n.x * 0.06, y: p.y, z: p.z + n.z * 0.06 };
            let bulge = 0;
            if (top.y - foot.y < (below ? 0.8 : 1.4)) {
                return null;
            }
            points.forEach(function (q) {
                const k = (q.y - foot.y) / (top.y - foot.y);
                if (k > 0.15) {
                    bulge = Math.max(bulge, ((q.x - mix(foot.x, top.x, k)) * n.x + (q.z - mix(foot.z, top.z, k)) * n.z + 0.05) / k);
                }
            });
            bulge = Math.min(bulge, 1.2);
            return { a: Math.atan2(n.z, n.x), x: foot.x, y: foot.y, z: foot.z, tx: top.x + n.x * bulge, ty: top.y, tz: top.z + n.z * bulge };
        }
        /** One climbs it by rungs. @override */
        get leans() {
            return true;
        }
        /** @param {any} surface @override */
        reaches(surface) {
            return surface.y < this.entity.at.ty - 0.9;
        }
        /** @param {any} surface @override */
        trunk(surface) {
            return InselAdventure.MathUtils.smooth(1.5, 0.9, this.entity.at.ty - surface.y);
        }
        /** @param {number} y @override */
        grip(y) {
            const g = this.entity.at, k = InselAdventure.MathUtils.clamp((y + 0.1 - g.y) / (g.ty - g.y), 0, 1);
            return { x: mix(g.x, g.tx, k), z: mix(g.z, g.tz, k), lean: Math.atan2(Math.hypot(g.tx - g.x, g.tz - g.z), g.ty - g.y), radius: 0 };
        }
    }

    /** Tied into a crown it hangs down to the ground. */
    class Hangs extends Aid {
    /* Up in the crown: tie, tieDesc, need, onlyCrown; untie, untieDesc, onlyKnot; slideDesc: down by it. */
    /** @override */
        static texts = Aid.texts.concat(["tie", "tieDesc", "need", "onlyCrown", "untie", "untieDesc", "onlyKnot", "slideDesc"]);
        /**
         * From the crown (top: height of the knot) to just above the ground.
         * It hangs plumb beside the trunk on the side a; where a crooked trunk would
         * leave it dangling far off, it hangs on the side the trunk leans to.
         * @param {Trunk} trunk @param {number} a @param {number} top @param {Ground} ground @returns {GearPlace}
         */
        inCrown(trunk, a, top, ground) {
            const foot = trunk.axis(0), base = { x: foot.x, y: foot.y, z: foot.z };
            let c = Math.cos(a), s = Math.sin(a);
            const end = Math.max(0, Math.min(1, (top - base.y) / trunk.height)), knot = trunk.axis(end), k = { x: knot.x, z: knot.z };
            let d = 0;
            function clear() {
                d = 0;
                for (let i = 0; i <= 12; i++) {
                    const t = end * i / 12, p = trunk.axis(t);
                    d = Math.max(d, (p.x - k.x) * c + (p.z - k.z) * s + trunk.radius(t) + 0.05);
                }
            }
            clear();
            if (d > trunk.radius(0) + 0.6) {
                a = Math.atan2(k.z - base.z, k.x - base.x); c = Math.cos(a); s = Math.sin(a); clear();
            }
            const x = k.x + c * d, z = k.z + s * d;
            return { a: a, x: x, y: ground(x, z) + 0.15, z: z, tx: k.x, ty: top, tz: k.z };
        }
        /** @param {any} surface @override */
        reaches(surface) {
            return surface.y < surface.top - 0.3;
        }
        /** The farther off it hangs, the longer the way over to it. @param {any} surface @param {Gear[]} lower @override */
        trunk(surface, lower) {
            const g = this.entity.at, y = surface.y, smooth = InselAdventure.MathUtils.smooth, s = surface.slice(y + 0.9), way = Math.max(1.1, Math.hypot(g.x - s.x, g.z - s.z) * 0.6);
            return lower.reduce(function (most, one) {
                return Math.max(most, smooth(0.9 - way, 0.9, one.at.ty - y));
            }, smooth(0.3 + way, 0.3, surface.top - y));
        }
        /** @override */
        grip() {
            return { x: this.entity.at.x, z: this.entity.at.z, lean: 0, radius: 0.05 };
        }
    }

    /** The kinds of gear there are; the one with the lower number is climbed first. */
    const Gears = InselAdventure.kindsOf(Gear, "Gears", { id: InselAdventure.About.id, model: InselAdventure.About.model, number: f.whole(0, 99) }, "number");
    /** Kind with this number in the save game, or undefined. @param {any} number @returns {any} */
    function numbered(number) {
        return Gears.all().find(function (Kind) {
            return Kind.number === number;
        });
    }

    /** Of the ladder one sees, metres: how far its foot is in the ground and its poles stand out above, the first rung, from one to the next, and half as wide as a rung at the foot and how much less at the top. */
    const LADDER = { sunk: 0.12, out: 0.35, first: 0.42, every: 0.34, half: 0.29, less: 0.06 };
    /**
     * The rungs of a ladder at a place: middle, direction (sx, sz) and half length, for the picture and for hands and feet.
     * @param {GearPlace} at
     */
    function rungs(at) {
        const y0 = at.y - LADDER.sunk, vx = at.tx - at.x, vy = at.ty - y0, vz = at.tz - at.z, l = Math.hypot(vx, vy, vz), long = l + LADDER.out, list = [];
        for (let d = LADDER.first; d < long - 0.1; d += LADDER.every) {
            list.push({ x: at.x + vx * d / l, y: y0 + vy * d / l, z: at.z + vz * d / l, sx: -Math.sin(at.a), sz: Math.cos(at.a), half: LADDER.half - LADDER.less * d / long });
        }
        return list;
    }

    /** @param {any[]} list */
    function finite(list) {
        return list.every(function (n) {
            return typeof n === "number" && isFinite(n);
        });
    }
    /** @param {number} n */
    function round(n) {
        return Math.round(n * 1000) / 1000;
    }
    /** @param {number} a @param {number} b @param {number} t */
    function mix(a, b, t) {
        return a + (b - a) * t;
    }
    /** @param {GearPlace} foot @param {GearPlace} top */
    function same(foot, top) {
        return Math.hypot(foot.x - top.tx, foot.y - top.ty, foot.z - top.tz) < 0.05;
    }

    /**
     * Ladders standing on one another as a surface to climb (see climbing.js).
     * wall: the rock at the upper end, or null; its edge is the way off.
     * gearOnly: nothing but gear to hold on to, no trunk.
     */
    class LadderWay {
    /** @param {Gear[]} gear from below @param {any} wall */
        constructor(gear, wall) {
            this.gear = gear; this.wall = wall; this.gearOnly = true; this.drops = true;
            /** @type {any[]} */
            this.parts = gear.map(function (e) {
                return e.at;
            });
            this.y = this.parts[0].y;
        }
        /** The uppermost of them. */
        get upper() {
            return /** @type {Gear} */ (this.gear[this.gear.length - 1]);
        }
        get last() {
            return this.parts[this.parts.length - 1];
        }
        get leadsUp() {
            return !!this.wall && this.wall.atTop;
        }
        get top() {
            return this.last.ty - (this.leadsUp ? 0.4 : 1.1);
        }
        /** At the upper end, where the rock goes on. */
        get perched() {
            return !this.leadsUp && this.y >= this.top - 0.02;
        }
        floor() {
            return this.parts[0].y;
        }
        at() {
            const y = this.y + 0.1, on = this.gear.filter(function (e) {
                    return e.at.y <= y;
                }).pop() || this.gear[0], p = on.at, k = Math.min(1, Math.max(0, (y - p.y) / (p.ty - p.y)));
            return { x: mix(p.x, p.tx, k), y: this.y, z: mix(p.z, p.tz, k), nx: Math.cos(p.a), nz: Math.sin(p.a),
                lean: Math.atan2((p.x - p.tx) * Math.cos(p.a) + (p.z - p.tz) * Math.sin(p.a), p.ty - p.y), safe: true, grip: 1, rule: on.get(Aid).settings, radius: 0 };
        }
        move(up) {
            this.y += up;
            if (this.y >= this.top) {
                this.y = this.top; return up > 0 && this.leadsUp ? "top" : null;
            }
            if (this.y > this.floor()) {
                return null;
            }
            this.y = this.floor();
            return up < 0 ? "bottom" : null;
        }
        exit(end) {
            if (end === "top") {
                return this.wall.exit("top");
            }
            const p = this.parts[0];
            return { x: p.x + Math.cos(p.a) * 0.55, y: p.y, z: p.z + Math.sin(p.a) * 0.55 };
        }
        /**
         * The ladders within reach of someone, or null: at the foot, or at the
         * upper edge if they lead there. entries: gear on rocks;
         * wallAt(at): the rock at the upper end of a ladder.
         */
        static find(entries, wallAt, x, y, z) {
            for (let i = 0; i < entries.length; i++) {
                const at = entries[i].at;
                if (entries.some(function (e) {
                    return same(at, e.at);
                })) {
                    continue;
                }
                const chain = [entries[i]];
                let next = entries[i];
                while (next && chain.length < 40) {
                    next = entries.filter(function (e) {
                        return same(e.at, chain[chain.length - 1].at);
                    })[0];
                    if (next) {
                        chain.push(next);
                    }
                }
                const foot = Math.hypot(at.x - x, at.z - z) < 1.7 && Math.abs(at.y - y) < 1.4, last = chain[chain.length - 1].at;
                if (foot) {
                    return { surface: new LadderWay(chain, wallAt(last)), down: false, safe: true };
                }
                if (Math.hypot(last.tx - x, last.tz - z) > 2.4 || Math.abs(last.ty - y) > 2.2) {
                    continue;
                }
                const way = new LadderWay(chain, wallAt(last));
                if (!way.leadsUp) {
                    continue;
                }
                way.y = way.top - 0.1;
                return { surface: way, down: true, safe: true };
            }
            return null;
        }
    }

    /** Everything put up on trees, by tree key ("r12", "s-4,7,3", "p10.2,-4"). */
    class GearBook {
    /** changed(id, entry) is told about every piece that comes or goes; without `at` it is gone. @param {(id: string, entry: any) => void} [changed] */
        constructor(changed) {
            /** Gear, or { tree, kind, at: null, hour } where it was taken down. @type {Map<string, any>} */ this.entries = new Map(); this.changed = changed || function () {};
        }
        /** @param {string} tree @param {string} kind @returns {Gear | null} */
        get(tree, kind) {
            const e = this.entries.get(kind + ":" + tree);
            return e && e.at ? e : null;
        }
        /** All on a tree, in the order one climbs by it, or null. @param {string} tree @returns {Gear[] | null} */
        on(tree) {
            const self = this, list = /** @type {Gear[]} */ (Gears.all().map(function (Kind) {
                return self.get(tree, Kind.id);
            }).filter(Boolean)).sort(function (a, b) {
                return numberOf(a) - numberOf(b);
            });
            return list.length ? list : null;
        }
        /** Puts a kind up at a place, or takes it down with null. @param {string} tree @param {string} kind @param {GearPlace | null} at @param {number} hour */
        set(tree, kind, at, hour) {
            const id = kind + ":" + tree, old = this.entries.get(id);
            /* Always later than what it replaces, even within the same moment. */
            return this.write(id, this.entry(tree, kind, at, round(old ? Math.max(hour, old.hour + 0.002) : hour)));
        }
        /** @param {string} tree @param {string} kind @param {GearPlace | null} at @param {number} hour */
        entry(tree, kind, at, hour) {
            return at ? new (Gears.get(kind))(this, { tree: tree, at: at, hour: hour }) : { tree: tree, kind: kind, at: null, hour: hour };
        }
        /** @param {string} id @param {any} entry */
        write(id, entry) {
            const old = this.entries.get(id);
            this.entries.set(id, entry);
            if (old && old.at || entry.at) {
                this.changed(id, entry);
            }
            return entry;
        }
        /** Everything that is up. @returns {Gear[]} */
        pieces() {
            return Array.from(this.entries.values()).filter(function (e) {
                return e.at;
            });
        }
        /** [tree, number of the kind, hour, ...place unless it was taken down] */
        serialize() {
            return Array.from(this.entries.values()).map(function (e) {
                const a = e.at;
                return [e.tree, Gears.get(e.kind).number, e.hour].concat(a ? [a.a, a.x, a.y, a.z, a.tx, a.ty, a.tz].map(round) : []);
            });
        }
        /** Take over entries that are newer than one's own. @param {any} list */
        merge(list) {
            const self = this;
            if (!Array.isArray(list)) {
                return;
            }
            list.slice(0, LIMIT).forEach(function (e) {
                if (!Array.isArray(e) || typeof e[0] !== "string" || e[0].length > 60 || !numbered(e[1]) || !finite([e[2]])) {
                    return;
                }
                if (e.length !== 3 && (e.length !== 10 || !finite(e.slice(3)))) {
                    return;
                }
                const kind = numbered(e[1]).id, id = kind + ":" + e[0], old = self.entries.get(id);
                if (old && old.hour >= e[2]) {
                    return;
                }
                self.write(id, self.entry(e[0], kind, e.length === 3 ? null : { a: e[3], x: e[4], y: e[5], z: e[6], tx: e[7], ty: e[8], tz: e[9] }, e[2]));
            });
        }
        clear() {
            const self = this, old = this.entries;
            this.entries = new Map();
            old.forEach(function (e, id) {
                if (e.at) {
                    self.changed(id, { tree: e.tree, kind: e.kind, at: null });
                }
            });
        }
    }

    /** @param {any} gear @returns {number} */
    function numberOf(gear) {
        return gear.constructor.number;
    }

    /* The knotted piece of a rope: height of its knot, and of the piece. */
    const KNOT_AT = 0.35, KNOT_EVERY = 0.75;
    /**
     * Draws gear: draw(gear) puts ladders and ropes together from their pieces (assets/models/parts), each kind
     * of piece as one instanced mesh; what is no longer needed: dispose(group).
     */
    function models(THREE, store) {
        const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), up = new THREE.Vector3(0, 1, 0);
        function drawn(group, shape, matrices) {
            const mesh = new THREE.InstancedMesh(shape, material, matrices.length);
            matrices.forEach(function (matrix, i) {
                mesh.setMatrixAt(i, matrix);
            });
            mesh.castShadow = mesh.receiveShadow = true;
            mesh.computeBoundingSphere();
            group.add(mesh);
        }
        /** A piece of one metre along y, stretched from a to b. */
        function stretched(a, b) {
            const way = new THREE.Vector3().subVectors(b, a), long = way.length();
            return new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(up, way.normalize()), new THREE.Vector3(1, long, 1));
        }
        /** @param {GearPlace} at @param {any} ladderParts pole and rung */
        function ladder(at, ladderParts) {
            const g = new THREE.Group(), foot = new THREE.Vector3(at.x, at.y - LADDER.sunk, at.z), top = new THREE.Vector3(at.tx, at.ty, at.tz);
            const way = new THREE.Vector3().subVectors(top, foot).normalize(), side = new THREE.Vector3(-Math.sin(at.a), 0, Math.cos(at.a));
            top.addScaledVector(way, LADDER.out);
            const long = foot.distanceTo(top), front = new THREE.Vector3().crossVectors(side, way);
            function on(d, s) {
                return foot.clone().addScaledVector(way, d).addScaledVector(side, s);
            }
            drawn(g, ladderParts.pole, [-1, 1].map(function (s) {
                return stretched(on(0, s * LADDER.half), on(long, s * (LADDER.half - LADDER.less)));
            }));
            /* The lashings of the piece are 0.26 from its middle; the poles draw together towards the top. */
            drawn(g, ladderParts.rung, rungs(at).map(function (r) {
                return new THREE.Matrix4().makeBasis(side, way, front).scale(new THREE.Vector3(r.half / 0.26, 1, 1)).setPosition(r.x, r.y, r.z);
            }));
            return g;
        }
        /** @param {GearPlace} at @param {any} ropeParts wrap, knotted and line */
        function rope(at, ropeParts) {
            const g = new THREE.Group(), out = new THREE.Vector3(Math.cos(at.a), 0, Math.sin(at.a)), knot = new THREE.Vector3(at.tx, at.ty, at.tz);
            const hang = new THREE.Vector3(at.x, at.ty, at.z), r = Math.max(0.09, Math.min(0.3, knot.distanceTo(hang)));
            drawn(g, ropeParts.wrap, [-1, 0, 1].map(function (k) {
                return new THREE.Matrix4().makeScale(r, 1, r).setPosition(knot.x, at.ty + k * 0.055, knot.z);
            }));
            /* From below in pieces with a knot to stand on, the rest is plain and bends to the trunk. */
            const knotted = [];
            let y = at.y;
            for (; y + KNOT_AT < at.ty - 0.7; y += KNOT_EVERY) {
                knotted.push(new THREE.Matrix4().makeTranslation(at.x, y, at.z));
            }
            if (knotted.length) {
                drawn(g, ropeParts.knotted, knotted);
            }
            const from = knot.clone().addScaledVector(out, r), end = new THREE.Vector3(at.x, y, at.z);
            const line = new THREE.CatmullRomCurve3([from, from.clone().lerp(hang, 0.6).setY(at.ty - 0.03), hang.clone().setY(at.ty - 0.25), end]).getPoints(15);
            drawn(g, ropeParts.line, line.slice(1).map(function (p, i) {
                return stretched(line[i], p);
            }));
            return g;
        }
        /* The shapes are shared; only the list of places belongs to a group. */
        function dispose(group) {
            group.children.forEach(function (mesh) {
                mesh.dispose();
            });
        }
        /** @param {Gear} gear */
        function draw(gear) {
            return (gear.has(Leans) ? ladder : rope)(gear.at, store.shapes(/** @type {typeof Entity} */ (gear.constructor).model));
        }
        return { draw: draw, dispose: dispose };
    }

    InselAdventure.Gear = Gear;
    InselAdventure.Gears = Gears;
    InselAdventure.GearAbilities = { Aid: Aid, Leans: Leans, Hangs: Hangs };
    InselAdventure.TreeGear = { GearBook: GearBook, LadderWay: LadderWay, models: models, numbered: numbered, rungs: rungs };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.TreeGear;
    }
})(typeof window !== "undefined" ? window : globalThis);
