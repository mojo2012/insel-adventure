/**
 * Insel Adventure - climbing rules and the surfaces to climb on.
 *
 * Vines hold: climbing them only costs stamina. Bare rock does not: every
 * metre may be the one where a hold breaks, more so when tired or in rain.
 *
 * A surface has:
 *   at()             { x, y, z, nx, nz, lean, safe }: a point on the wall, the
 *                    direction out of it, how far the wall leans back
 *                    (radians from upright) and whether vines hold there
 *   move(up, side)   metres along the wall, side to the right; returns
 *                    "top", "bottom" or null
 *   exit(end)        where the climber stands after reaching that end
 *   drops            true if whoever lets go falls free of the wall
 * No DOM, no Three.js.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, smooth = MathUtils.smooth;

  var ClimbRules = {
    /* Metres per second up the wall, stamina per second while moving. */
    vine: { speed: 1.30, stamina: 2.6 },
    rock: { speed: 0.80, stamina: 3.0 },
    tree: { speed: 1.05, stamina: 2.3 },
    /* On a ladder one can stand and rest; a rope is quick both ways. */
    ladder: { speed: 2.2, stamina: 0.8, hold: 0 },
    rope: { speed: 1.75, stamina: 1.3, slide: 3.6 },
    /** Metres per second sliding down a trunk or, exhausted, down the vines. */
    slide: 2.4, sag: 0.9,
    /** Hanging still still tires the arms. */
    hold: 0.9,
    /** Chance to lose the hold per metre of bare rock. rain 0..1, stamina 0..100. */
    slipPerMetre: function (rain, stamina) {
      return clamp(0.075 * (1 + 1.3 * rain) * (1 + 1.8 * smooth(45, 5, stamina)), 0, 0.6);
    },
    /** Does the climber slip on this stretch? roll 0..1. */
    slips: function (metres, rain, stamina, roll) {
      return roll < 1 - Math.pow(1 - ClimbRules.slipPerMetre(rain, stamina), metres);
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
      if (kind !== true && kind !== "palm" && kind !== "apple") return "slide";
      if (!atCrown) return "climb";
      return ripeFruit > 0 ? "harvest" : "none";
    }
  };

  /** Slope of the ground (rise per metre) that can no longer be walked up. */
  var STEEP = 1.55, EDGE = 1.0;

  /** Rock face of the terrain itself. world: { ground(x, z), slopeVector(x, z) }. */
  class SlopeSurface {
    constructor(world, x, z) { this.world = world; this.x = x; this.z = z; this.uphill(); }
    /** Direction of the steepest climb, kept where the ground is level. */
    uphill() {
      /* Over a few metres, so that one odd triangle does not turn the climber. */
      var g = this.world.ground, w = 1.6, x = this.x, z = this.z;
      var ux = g(x + w, z) - g(x - w, z), uz = g(x, z + w) - g(x, z - w), l = Math.hypot(ux, uz);
      if (l > 0.5) { this.ux = ux / l; this.uz = uz / l; }
      else if (this.ux == null) { this.ux = 0; this.uz = 1; }
      this.slope = l / (2 * w);
    }
    ahead(distance) {
      return (this.world.ground(this.x + this.ux * distance, this.z + this.uz * distance) - this.world.ground(this.x, this.z)) / distance;
    }
    at() {
      return { x: this.x, y: this.world.ground(this.x, this.z), z: this.z, nx: -this.ux, nz: -this.uz,
        lean: Math.PI / 2 - Math.atan(Math.max(this.slope, 0.8)), safe: false };
    }
    move(up, side) {
      /* Down to the waterline, not along the sea bed. */
      if (up < 0 && this.world.ground(this.x, this.z) < -0.4) return "bottom";
      var flat = up / Math.hypot(1, Math.max(this.slope, 0.5));
      /* Facing uphill, the right hand points to (-uz, ux). */
      this.x += this.ux * flat - this.uz * side; this.z += this.uz * flat + this.ux * side;
      this.uphill();
      if (up > 0 && this.ahead(1.4) < EDGE) return "top";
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
        if (swimming && world.ground(x + fx * d, z + fz * d) < -0.3) continue;
        var s = new SlopeSurface(world, x + fx * d, z + fz * d);
        if (s.ux * fx + s.uz * fz > 0.35 && s.ahead(3) > STEEP && s.ahead(1.2) > EDGE && world.ground(s.x, s.z) - h < 1.6) return s;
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
    /**
     * Climb by what is put up on the tree (see tree-gear.js): a ladder as far
     * as it reaches, a rope all the way, the bare trunk above that.
     */
    equip(gear) {
      this.gear = gear;
      if (gear) { this.a = (gear.ladder || gear.rope).a; this.y = this.floor(); }
      return this;
    }
    /** The gear underfoot: { kind, at, trunk: 0..1 how near the bare trunk is }. */
    aid() {
      var g = this.gear, y = this.y;
      if (!g) return null;
      if (g.ladder && y < g.ladder.ty - 0.9) return { kind: "ladder", at: g.ladder, trunk: smooth(1.5, 0.9, g.ladder.ty - y) };
      if (g.rope && y < this.top - 0.3) {
        /* The farther off the rope hangs, the longer the way over to it. */
        var s = this.slice(y + 0.9), way = Math.max(1.1, Math.hypot(g.rope.x - s.x, g.rope.z - s.z) * 0.6);
        return { kind: "rope", at: g.rope, trunk: Math.max(smooth(0.3 + way, 0.3, this.top - y), g.ladder ? smooth(0.9 - way, 0.9, g.ladder.ty - y) : 0) };
      }
      return null;
    }
    /** Middle and radius of the trunk at a world height. */
    slice(y) {
      var t = (y - this.root) / this.trunk.height, p = this.trunk.axis(clamp(t, 0, 1));
      return { x: p.x, z: p.z, r: Math.max(0.05, this.trunk.radius(clamp(t, 0, 1)) * (t > 1 ? 0.8 : 1)) };
    }
    floor() {
      if (this.gear) return (this.gear.ladder || this.gear.rope).y;
      var s = this.slice(this.root + 0.9), d = s.r + 0.4;
      return this.ground(s.x + Math.cos(this.a) * d, s.z + Math.sin(this.a) * d);
    }
    /** Worth climbing: high enough and not just a sapling's stem. */
    get climbable() { return this.top - this.y > 1.2 && this.slice(this.y + 0.9).r > 0.06; }
    get perched() { return this.y >= this.top - 0.05; }
    /* The hands reach the fruit in the crown before the feet reach the
       very top, so harvesting starts a little below the perch. */
    get atCrown() { return this.y >= this.top - 0.85; }
    at() {
      var c = Math.cos(this.a), s = Math.sin(this.a), here = this.slice(this.y + 0.9), low = this.slice(this.y + 0.2), high = this.slice(this.y + 1.6);
      var back = (low.x - high.x) * c + (low.z - high.z) * s + low.r - high.r;
      var hold = { x: here.x + c * here.r, y: this.y, z: here.z + s * here.r, nx: c, nz: s, lean: Math.atan2(back, 1.4), safe: true, kind: "tree", radius: here.r };
      var aid = this.aid();
      if (!aid) return hold;
      var g = aid.at, w = aid.trunk, k = 0, lean = 0;
      if (aid.kind === "ladder") {
        k = clamp((this.y + 0.1 - g.y) / (g.ty - g.y), 0, 1);
        lean = Math.atan2(Math.hypot(g.tx - g.x, g.tz - g.z), g.ty - g.y);
      }
      var x = MathUtils.lerp(g.x, aid.kind === "ladder" ? g.tx : g.x, k), z = MathUtils.lerp(g.z, aid.kind === "ladder" ? g.tz : g.z, k);
      hold.x = MathUtils.lerp(x, hold.x, w); hold.z = MathUtils.lerp(z, hold.z, w); hold.lean = MathUtils.lerp(lean, hold.lean, w);
      hold.kind = aid.kind; hold.radius = aid.kind === "rope" ? 0.05 : 0;
      return hold;
    }
    move(up, side) {
      var aid = this.aid();
      if (aid) {
        /* Gear hangs on one side of the tree: back to it on the way down. */
        side = 0;
        this.a += MathUtils.turn(this.a, aid.at.a) * Math.min(1, Math.abs(up) * 5);
      }
      this.y = Math.min(this.y + up, this.top);
      /* Around a thin stem, but not in a whirl. */
      this.a -= side / Math.max(0.45, this.slice(this.y + 0.9).r);
      var floor = this.floor();
      if (this.y > floor) return null;
      this.y = floor;
      return up < 0 ? "bottom" : null;
    }
    exit() {
      var s = this.slice(this.y + 0.9), d = s.r + 0.55, x = s.x + Math.cos(this.a) * d, z = s.z + Math.sin(this.a) * d;
      return { x: x, y: this.ground(x, z), z: z };
    }
  }

  var api = { ClimbRules: ClimbRules, SlopeSurface: SlopeSurface, TreeSurface: TreeSurface, STEEP: STEEP };
  InselAdventure.Climbing = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
