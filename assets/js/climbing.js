/**
 * Insel Adventure - climbing rules and the surfaces to climb on.
 *
 * Vines hold: climbing them only costs stamina. Bare rock does not: every
 * metre may be the one where a hold breaks, more so when tired or in rain.
 * How good the holds are is the wall's grip, 0 (polished smooth) to 1
 * (vines): smooth rock is climbed slowly, tires the arms faster and lets
 * go far more often, while moss, cracks and blocky ledges hold well.
 * Pushing straight at a steep, continuous wall starts the climb by
 * itself; a ledge one could pull oneself onto by jumping never does.
 *
 * A surface has:
 *   at()             { x, y, z, nx, nz, lean, safe, grip }: a point on the
 *                    wall, the direction out of it, how far the wall leans
 *                    back (radians from upright), whether vines hold there
 *                    and how good the holds are
 *                    kind or rule: the line of ClimbRules, or numbers of its own
 *   move(up, side)   metres along the wall, side to the right; returns
 *                    "top", "bottom" or null
 *   exit(end)        where the climber stands after reaching that end
 *   wallRise()       metres of wall still above the climber
 *   drops            true if whoever lets go falls free of the wall
 * No DOM, no Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;
    var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, smooth = MathUtils.smooth;

    var ClimbRules = {
    /* Metres per second up the wall, stamina per second while moving. */
        vine: { speed: 1.30, stamina: 2.6 },
        rock: { speed: 0.65, stamina: 2.45 },
        tree: { speed: 1.05, stamina: 2.3 },
        /** Metres per second sliding down a trunk or, exhausted, down the vines. */
        slide: 2.4, sag: 0.9,
        /** Hanging still still tires the arms. */
        hold: 0.9,
        /**
         * Chance to lose the hold per metre of bare rock. rain 0..1,
         * stamina 0..100, grip 0..1 (0.5 is ordinary rock, as before):
         * polished stone lets go almost twice as often, moss and cracks
         * hold several times better.
         */
        slipPerMetre: function (rain, stamina, grip) {
            var hold = grip == null ? 0.5 : clamp(grip, 0, 1);
            return clamp(0.075 * (1.9 - 1.8 * hold) * (1 + 1.3 * rain) * (1 + 1.8 * smooth(45, 5, stamina)), 0, 0.6);
        },
        /** Does the climber slip on this stretch? roll 0..1. */
        slips: function (metres, rain, stamina, roll, grip) {
            return roll < 1 - Math.pow(1 - ClimbRules.slipPerMetre(rain, stamina, grip), metres);
        },
        /** How fast bare rock of this grip is climbed, as a share of the usual pace. */
        pace: function (grip) {
            return 0.5 + 0.7 * clamp(grip == null ? 0.5 : grip, 0, 1);
        },
        /** How much harder bare rock of this grip tires the arms. */
        effort: function (grip) {
            return 1.35 - 0.6 * clamp(grip == null ? 0.5 : grip, 0, 1);
        },
        /** What the wall feels like, for prompts and warnings. German, as shown. */
        gripName: function (grip, safe) {
            if (safe) {
                return phrase("climbing.vines");
            }
            var hold = grip == null ? 0.5 : grip;
            return hold >= 0.72 ? phrase("climbing.mossCracks") : hold >= 0.48 ? phrase("climbing.rockGoodGrip") : hold >= 0.28 ? phrase("climbing.smoothRock") : phrase("climbing.mirrorSmoothRock");
        },
        /* Pushing at a wall: how straight at it, how long, how much wall. */
        autoPush: 0.55, autoDwell: 0.22, autoRise: 3.2,
        /**
         * Does pushing start the climb by itself? o: { push (share of the
         * movement straight into the wall), dwell (seconds pushed so far),
         * rise (metres of wall above), down, gear, grounded, swimming,
         * resting, busy (working or aiming), stamina, cooldown }.
         * Only a continuous wall well above jump-and-pull-up height counts,
         * so a ledge stays a matter of jumping and grabbing its edge.
         */
        wantsAutoClimb: function (o) {
            return !!(o && o.grounded && !o.swimming && !o.resting && !o.busy &&
        !o.down && !o.gear && o.push >= ClimbRules.autoPush &&
        o.dwell >= ClimbRules.autoDwell && o.rise >= ClimbRules.autoRise &&
        o.stamina >= 12 && !(o.cooldown > 0));
        },
        /**
         * Did a gully or a block catch someone tumbling down steep ground? True once
         * it went no lower for a while. fall: { low, held }, carried on from step to step.
         */
        caught: function (fall, ground, dt) {
            if (ground < fall.low - 0.3) {
                fall.low = ground; fall.held = 0;
            } else {
                fall.held += dt;
            }
            return fall.held >= 0.7;
        },
        /** Health lost by falling off a wall from this height. */
        fallDamage: function (height) {
            return height < 1.2 ? 0 : Math.min(95, 6 + 3.2 * height);
        },
        /**
         * What the action key means on a trunk. On a fruit tree (palm or
         * apple tree) it is reserved for the fruit: below the crown it only
         * says to climb on, in the crown it harvests or reports that none
         * are ripe. It never starts the slide down such a tree; descending
         * is a separate, deliberate control. `kind` is "palm", "apple" or
         * anything else (true still means a palm, as before).
         */
        treeAction: function (kind, atCrown, ripeFruit) {
            if (kind !== true && kind !== "palm" && kind !== "apple") {
                return "slide";
            }
            if (!atCrown) {
                return "climb";
            }
            return ripeFruit > 0 ? "harvest" : "none";
        }
    };

    /** Slope of the ground (rise per metre) that can no longer be walked up. */
    var STEEP = 1.55, EDGE = 1.0;

    /* Deterministic patches on a face: moss and cracks here, polished
       stone there. Same wall, same holds, every visit. */
    function patchHash(ix, iz) {
        var n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
        n = Math.imul(n ^ (n >>> 13), 1274126177);
        return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
    }
    function patch(x, z) {
        var ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
        var ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
        var a = patchHash(ix, iz), b = patchHash(ix + 1, iz), c = patchHash(ix, iz + 1), d = patchHash(ix + 1, iz + 1);
        return (a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz) * 2 - 1;
    }

    /** Holds of bare rock at a place, see SlopeSurface.grip(). */
    function gripAt(world, x, y, z, slope) {
        var hold = 0.62 - 0.34 * smooth(1.55, 4.5, slope)
      + 0.20 * patch(x * 0.11 + 31.7, z * 0.11 - 12.3)
      + 0.13 * patch(x * 0.045 - 7.1, (z + y) * 0.045 + 3.9);
        if (world.grip) {
            hold += world.grip(x, z);
        }
        return clamp(hold, 0.05, 0.9);
    }

    /** Rock face of the terrain itself. world: { ground(x, z), slopeVector(x, z) }. */
    class SlopeSurface {
        constructor(world, x, z) {
            /** @type {number} */ this.ux;
            /** @type {number} */ this.uz;
            /** @type {number} */ this.slope;
            this.world = world; this.x = x; this.z = z; this.uphill();
        }
        /** Direction of the steepest climb, kept where the ground is level. */
        uphill() {
            /* Over a few metres, so that one odd triangle does not turn the climber. */
            var g = this.world.ground, w = 1.6, x = this.x, z = this.z;
            var ux = g(x + w, z) - g(x - w, z), uz = g(x, z + w) - g(x, z - w), l = Math.hypot(ux, uz);
            if (l > 0.5) {
                this.ux = ux / l; this.uz = uz / l;
            } else if (this.ux == null) {
                this.ux = 0; this.uz = 1;
            }
            this.slope = l / (2 * w);
        }
        ahead(distance) {
            return (this.world.ground(this.x + this.ux * distance, this.z + this.uz * distance) - this.world.ground(this.x, this.z)) / distance;
        }
        /**
         * How good the holds are here: the steeper the face, the smoother
         * it was worn; mossy, cracked patches hold better, and blocky crag
         * rock (world.grip, when the caller knows it) better still.
         */
        grip() {
            return gripAt(this.world, this.x, this.world.ground(this.x, this.z), this.z, this.slope);
        }
        /** Metres of steep wall still above, as far as the eye checks. */
        wallRise() {
            return Math.max(0, this.ahead(3)) * 3;
        }
        at() {
            return { x: this.x, y: this.world.ground(this.x, this.z), z: this.z, nx: -this.ux, nz: -this.uz,
                lean: Math.PI / 2 - Math.atan(Math.max(this.slope, 0.8)), safe: false, grip: this.grip() };
        }
        move(up, side) {
            /* Down to the waterline, not along the sea bed. */
            if (up < 0 && this.world.ground(this.x, this.z) < -0.4) {
                return "bottom";
            }
            var flat = up / Math.hypot(1, Math.max(this.slope, 0.5));
            /* Facing uphill, the right hand points to (-uz, ux). */
            this.x += this.ux * flat - this.uz * side; this.z += this.uz * flat + this.ux * side;
            this.uphill();
            if (up > 0 && this.ahead(1.4) < EDGE) {
                return "top";
            }
            return up < 0 && this.ahead(-1.4) < EDGE ? "bottom" : null;
        }
        /** Is the edge so close that one can pull oneself up from the end of a ladder? */
        get atTop() {
            var g = this.world.ground, d = Math.min(0.5, 1.1 / Math.max(this.slope, 0.8)), e = d + 1.4;
            return this.ahead(1.4) < EDGE || (g(this.x + this.ux * e, this.z + this.uz * e) - g(this.x + this.ux * d, this.z + this.uz * d)) / 1.4 < EDGE;
        }
        exit(end) {
            var step = end === "top" ? 1.4 : -1.2, x = this.x + this.ux * step, z = this.z + this.uz * step;
            return { x: x, y: this.world.ground(x, z), z: z };
        }
        /**
         * A wall in front of someone at a point who looks along (fx, fz), or null.
         * Swimmers find it farther off, where the rock leaves the water.
         */
        static find(world, x, z, fx, fz, swimming) {
            var h = swimming ? 0 : world.ground(x, z);
            /* As far as a step: the foot of a face starts gently. */
            for (var d = 0; d <= (swimming ? 6 : 1.2); d += 0.6) {
                if (swimming && world.ground(x + fx * d, z + fz * d) < -0.3) {
                    continue;
                }
                var s = new SlopeSurface(world, x + fx * d, z + fz * d);
                if (s.ux * fx + s.uz * fz > 0.35 && s.ahead(3) > STEEP && s.ahead(1.2) > EDGE && world.ground(s.x, s.z) - h < 1.6) {
                    return s;
                }
            }
            return null;
        }
    }

    /**
     * The trunk of a tree. trunk: { height, radius(t), axis(t) -> { x, y, z } }
     * with t from 0 at the root to 1 at the end of the trunk; crown: metres one
     * can climb on inside the crown (firs).
     */
    class TreeSurface {
        constructor(trunk, x, z, ground, crown) {
            var foot = trunk.axis(0);
            this.trunk = trunk; this.ground = ground; this.drops = true; this.tree = true;
            this.root = foot.y;
            /* The hands reach the end of the trunk, about 1.7 m above the feet. */
            this.top = foot.y + trunk.height + (crown || 0) - 1.7;
            this.a = Math.atan2(z - foot.z, x - foot.x);
            this.y = this.floor();
        }
        /** Climb by what is put up on the tree (see tree-gear.js), one after the other, and the bare trunk above that. @param {any[] | null} gear from GearBook.on */
        equip(gear) {
            this.gear = gear;
            if (gear) {
                this.a = gear[0].at.a; this.y = this.floor();
            }
            return this;
        }
        /** The gear underfoot: { by: its Aid, trunk: 0..1 how near the bare trunk is }. */
        aid() {
            var gear = this.gear || [];
            for (var n = 0; n < gear.length; n++) {
                var by = gear[n].get(InselAdventure.GearAbilities.Aid);
                if (by.reaches(this)) {
                    return { by: by, trunk: by.trunk(this, gear.slice(0, n)) };
                }
            }
            return null;
        }
        /** Middle and radius of the trunk at a world height. */
        slice(y) {
            var t = (y - this.root) / this.trunk.height, p = this.trunk.axis(clamp(t, 0, 1));
            return { x: p.x, z: p.z, r: Math.max(0.05, this.trunk.radius(clamp(t, 0, 1)) * (t > 1 ? 0.8 : 1)) };
        }
        floor() {
            if (this.gear) {
                return this.gear[0].at.y;
            }
            var s = this.slice(this.root + 0.9), d = s.r + 0.4;
            return this.ground(s.x + Math.cos(this.a) * d, s.z + Math.sin(this.a) * d);
        }
        /** Worth climbing: high enough and not just a sapling's stem. */
        get climbable() {
            return this.top - this.y > 1.2 && this.slice(this.y + 0.9).r > 0.06;
        }
        get perched() {
            return this.y >= this.top - 0.05;
        }
        /* The hands reach the fruit in the crown before the feet reach the
           very top, so harvesting starts a little below the perch. */
        get atCrown() {
            return this.y >= this.top - 0.85;
        }
        at() {
            var c = Math.cos(this.a), s = Math.sin(this.a), here = this.slice(this.y + 0.9), low = this.slice(this.y + 0.2), high = this.slice(this.y + 1.6);
            var back = (low.x - high.x) * c + (low.z - high.z) * s + low.r - high.r;
            var /** @type {any} */ hold = { x: here.x + c * here.r, y: this.y, z: here.z + s * here.r, nx: c, nz: s, lean: Math.atan2(back, 1.4), safe: true, grip: 1, kind: "tree", radius: here.r };
            var aid = this.aid();
            if (!aid) {
                return hold;
            }
            var on = aid.by.grip(this.y), w = aid.trunk;
            hold.x = MathUtils.lerp(on.x, hold.x, w); hold.z = MathUtils.lerp(on.z, hold.z, w); hold.lean = MathUtils.lerp(on.lean, hold.lean, w);
            hold.rule = aid.by.settings; hold.radius = on.radius;
            return hold;
        }
        move(up, side) {
            var aid = this.aid();
            if (aid) {
                /* Gear hangs on one side of the tree: back to it on the way down. */
                side = 0;
                this.a += MathUtils.turn(this.a, aid.by.entity.at.a) * Math.min(1, Math.abs(up) * 5);
            }
            this.y = Math.min(this.y + up, this.top);
            /* Around a thin stem, but not in a whirl. */
            this.a -= side / Math.max(0.45, this.slice(this.y + 0.9).r);
            var floor = this.floor();
            if (this.y > floor) {
                return null;
            }
            this.y = floor;
            return up < 0 ? "bottom" : null;
        }
        exit() {
            var s = this.slice(this.y + 0.9), d = s.r + 0.55, x = s.x + Math.cos(this.a) * d, z = s.z + Math.sin(this.a) * d;
            return { x: x, y: this.ground(x, z), z: z };
        }
    }

    var api = { ClimbRules: ClimbRules, SlopeSurface: SlopeSurface, TreeSurface: TreeSurface, STEEP: STEEP, gripAt: gripAt };
    InselAdventure.Climbing = api;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
