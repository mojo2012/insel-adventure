/**
 * Insel Adventure - what the hands and feet of a climber feel.
 *
 * Between the world and climb-holds.js: the drawn stone around somebody, the
 * rungs of ladders and the edge of a ledge. Every climber, the own player and
 * the others in a multiplayer game, has a Feeler of its own (climber()).
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /** @typedef {{ x: number, y: number, z: number }} FeelPoint */
    /** @typedef {(x: number, y: number, z: number) => number} FeelDepth */
    /** @typedef {(from: ArrayLike<number>, i: number) => void} FeelTake */
    /**
     * What a Feeler asks the world. stone: every triangle of drawn rock in a box; rockAt: how deep a point is in
     * a rock of its own shape near a place, or null; ladders: the places of all of them; top: what one stands on there, at most y high.
     * @typedef {{ ground: (x: number, z: number) => number, rockAt: (x: number, z: number) => FeelDepth | null,
     *   stone: (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, take: FeelTake) => void,
     *   ladders: () => any[], top: (x: number, z: number, y: number) => number }} FeelWorld
     */
    /** kind: rock, trunk or ladder; tree: the ladder leans on one; bark: the trunk above it, unless somebody else climbs. @typedef {{ kind: string, radius: number, tree: boolean, bark?: FeelDepth | null }} Climbed */

    /** How far around the climber stone is gathered, and after which way again, metres. */
    const GATHER = 1.7, AGAIN = 0.35;
    /** A ladder this close is the one climbed, metres. */
    const NEAR = 1.2;

    class Feeler {
    /** @param {FeelWorld} world */
        constructor(world) {
            this.world = world;
            /** @type {FeelPoint} */ this.at = { x: Infinity, y: 0, z: 0 };
            /** @type {number[]} */ this.corners = [];
            /** @type {FeelDepth | null} */ this.rock = null;
            this.feel = this.feel.bind(this);
        }
        /** The stone around a place, gathered again after a little way. @param {FeelPoint} p */
        gather(p) {
            const at = this.at;
            if (Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z) < AGAIN) {
                return;
            }
            this.at = { x: p.x, y: p.y, z: p.z };
            const /** @type {number[]} */ c = this.corners = [];
            this.rock = this.world.rockAt(p.x, p.z);
            this.world.stone(p.x - GATHER, p.x + GATHER, p.y - 0.8, p.y + 2.8, p.z - GATHER, p.z + GATHER, function (from, i) {
                for (let k = 0; k < 9; k++) {
                    c.push(Number(from[i + k]));
                }
            });
        }
        /** A ray against the gathered stone, the rock and the ground, as ClimbHolds asks it.
            @param {number} x @param {number} y @param {number} z @param {number} dx @param {number} dy @param {number} dz @param {number} far */
        feel(x, y, z, dx, dy, dz, far) {
            const rays = InselAdventure.HoldRays, ground = this.world.ground;
            let best = rays.strike(this.corners, x, y, z, dx, dy, dz, far);
            /** @type {FeelDepth[]} */ ([function (px, py, pz) {
                return ground(px, pz) - py;
            }]).concat(this.rock || []).forEach(function (depth) {
                best = rays.march(depth, x, y, z, dx, dy, dz, best ? best.far : far) || best;
            });
            return best;
        }
        /** The rungs of the ladders beside a place. @param {FeelPoint} p */
        rungs(p) {
            return this.world.ladders().filter(function (l) {
                const k = Math.max(0, Math.min(1, (p.y + 0.9 - l.y) / (l.ty - l.y)));
                return p.y > l.y - 3 && p.y < l.ty + 1 && Math.hypot(l.x + (l.tx - l.x) * k - p.x, l.z + (l.tz - l.z) * k - p.z) < NEAR;
            }).flatMap(InselAdventure.TreeGear.rungs);
        }
        /** What somebody at p holds on to, for ClimbHolds. @param {Climbed} on @param {FeelPoint} p */
        wall(on, p) {
            if (on.kind === "trunk" || on.tree) {
                const bark = on.bark;
                return { radius: on.radius, rungs: on.kind === "ladder" ? this.rungs(p) : null, feel: bark ? /** @type {any} */ (function (/** @type {any[]} */ ...ray) {
                    return InselAdventure.HoldRays.march(bark, ...ray);
                }) : null };
            }
            this.gather(p);
            return { radius: 0, feel: this.feel, rungs: on.kind === "ladder" ? this.rungs(p) : null };
        }
        /** Where the hands lie on a ledge and the feet stand behind it. @param {any} ledge as from LedgePull.find */
        grips(ledge) {
            const self = this;
            this.gather({ x: ledge.x, y: ledge.y - 0.9, z: ledge.z });
            return InselAdventure.LedgePull.grips(ledge, function (/** @type {number} */ x, /** @type {number} */ z) {
                const from = ledge.y + 0.35, hit = self.feel(x, from, z, 0, -1, 0, 0.75), top = self.world.top(x, z, from);
                return Math.max(hit ? from - hit.far : -Infinity, top <= from ? top : -Infinity);
            });
        }
    }

    /** @param {any} THREE @param {any} game @param {any} gearBook the ladders put up */
    function create(THREE, game, gearBook) {
    /** The corners of the sheet of rock at the great cliff in the world, made when somebody first climbs there. @type {Float32Array | null} */
        let sheet = null;
        function sheetCorners() {
            if (sheet) {
                return sheet;
            }
            const mesh = game.places.cliffMesh, at = mesh.geometry.attributes.position, index = mesh.geometry.index, n = index ? index.count : at.count, v = new THREE.Vector3();
            sheet = new Float32Array(n * 3);
            for (let i = 0; i < n; i++) {
                v.fromBufferAttribute(at, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld).toArray(sheet, i * 3);
            }
            return sheet;
        }
        /** @type {FeelWorld} */
        const world = {
            ground: game.groundH,
            top: game.standingHeight,
            ladders: function () {
                return gearBook.pieces().filter(function (/** @type {any} */ e) {
                    return e.has(InselAdventure.GearAbilities.Leans);
                }).map(function (/** @type {any} */ e) {
                    return e.at;
                });
            },
            rockAt: function (x, z) {
                const rock = game.vineRocks.at(x, z, GATHER);
                return rock && rock.depthAt.bind(rock);
            },
            stone: function (x0, x1, y0, y1, z0, z1, take) {
                game.crags.triangles(x0, x1, y0, y1, z0, z1, take);
                /* The sheet of the great cliff stands before the ground. */
                const cliff = game.places.cliffMesh;
                if (!cliff || Math.hypot(x0 - cliff.matrixWorld.elements[12], z0 - cliff.matrixWorld.elements[14]) > 400) {
                    return;
                }
                const t = sheetCorners();
                function beside(/** @type {number} */ n, /** @type {number} */ low, /** @type {number} */ high) {
                    const one = Number(t[n]), two = Number(t[n + 3]), three = Number(t[n + 6]);
                    return one < low && two < low && three < low || one > high && two > high && three > high;
                }
                for (let n = 0; n < t.length; n += 9) {
                    if (!beside(n, x0, x1) && !beside(n + 2, z0, z1) && !beside(n + 1, y0, y1)) {
                        take(t, n);
                    }
                }
            }
        };
        return { climber: function () {
            return new Feeler(world);
        } };
    }

    InselAdventure.ClimbFeel = { create: create, Feeler: Feeler };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.ClimbFeel;
    }
})(typeof window !== "undefined" ? window : globalThis);
