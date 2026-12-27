/**
 * Insel Adventure - bases built piece by piece.
 *
 * A Base is a grid of square cells that belongs to its first foundation: free
 * position and rotation, every further piece snaps to it. This module knows
 * the pieces and their prices, where a piece may go, what carries what, what
 * can be walked on, and how a base is saved. No DOM, no Three.js.
 *
 * Local frame of a base: cell (i, k) is centred at (i * CELL, k * CELL), y = 0
 * is the top of the foundations, level l starts at l * STOREY. Directions 0-3
 * are +z, +x, -z, -x. An edge (a, i, k) is the side of cell (i, k) towards -z
 * (a = 0) or -x (a = 1).
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

  var CELL = 3, STOREY = 3, SLAB = 0.2, WALL = 0.2, HALF = 1.0, RISE = 1.8, DOOR_W = 1.4, DOOR_H = 2.25;
  var LEVELS = 5, REACH = 1, MAX_DROP = 3, STEPS_W = 1.8;
  var DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];

  /* slot: what a piece takes up. bears: carries the storey above. */
  var PIECES = {
    foundation: { slot: "cover", label: phrase("buildingGrid.foundation"), time: 2.4, cost: [{ wood: 3 }, { wood: 4, stone: 1 }, { stone: 5, brick: 2 }], desc: phrase("buildingGrid.everyBuildingStartsPosts") },
    wall: { slot: "edge", bears: true, label: phrase("buildingGrid.wall"), time: 1.8, cost: [{ wood: 2 }, { wood: 3 }, { stone: 2, brick: 2 }], desc: phrase("buildingGrid.standsEdgeFoundationFloor") },
    window: { slot: "edge", bears: true, label: phrase("buildingGrid.windowWall"), time: 1.8, cost: [{ wood: 2 }, { wood: 3 }, { wood: 1, stone: 1, brick: 2 }], desc: phrase("buildingGrid.wallViewCarriesMuch") },
    doorway: { slot: "edge", bears: true, label: phrase("buildingGrid.doorFrame"), time: 1.8, cost: [{ wood: 2 }, { wood: 3 }, { wood: 1, stone: 1, brick: 2 }], desc: phrase("buildingGrid.wayThroughCarriesMuch") },
    door: { slot: "door", label: phrase("buildingGrid.door"), time: 1.2, cost: [{ wood: 1, reed: 1 }, { wood: 3 }, { wood: 2, metalParts: 1 }], desc: phrase("buildingGrid.goesIntoDoorFrame") },
    halfwall: { slot: "edge", label: phrase("buildingGrid.halfWall"), time: 1.2, cost: [{ wood: 1 }, { wood: 2 }, { stone: 2 }], desc: phrase("buildingGrid.railingTerracesStairwellsCarries") },
    floor: { slot: "cover", label: phrase("buildingGrid.floorCeiling"), time: 1.8, cost: [{ wood: 2 }, { wood: 3 }, { wood: 2, stone: 1, metalParts: 1 }], desc: phrase("buildingGrid.restsWallsCeilingBelow") },
    stairs: { slot: "stairs", label: phrase("buildingGrid.stairs"), time: 2.4, cost: [{ wood: 3 }, { wood: 4 }, { stone: 3, metalParts: 1 }], desc: phrase("buildingGrid.leadUpOneStory") },
    steps: { slot: "steps", label: phrase("buildingGrid.steps"), time: 1.8, cost: [{ wood: 2 }, { wood: 3 }, { stone: 3 }], desc: phrase("buildingGrid.groundUpEdgeFoundation") },
    roof: { slot: "cover", label: phrase("buildingGrid.roof"), time: 1.8, cost: [{ wood: 1, reed: 2 }, { wood: 3 }, { wood: 2, clay: 2 }], desc: phrase("buildingGrid.slopingRoofWallsRows") },
    corner: { slot: "cover", label: phrase("buildingGrid.roofCorner"), time: 1.8, cost: [{ wood: 1, reed: 2 }, { wood: 3 }, { wood: 2, clay: 2 }], desc: phrase("buildingGrid.joinsTwoSidesRoof") },
    gable: { slot: "edge", label: phrase("buildingGrid.gable"), time: 1.2, cost: [{ wood: 1, reed: 1 }, { wood: 2 }, { wood: 1, clay: 1 }], desc: phrase("buildingGrid.closesOpenSideUnder") }
  };
  var ORDER = ["foundation", "wall", "window", "doorway", "door", "halfwall", "floor", "stairs", "steps", "roof", "corner", "gable"];
  var TIERS = [
    { label: phrase("buildingGrid.branchesReeds"), short: phrase("buildingGrid.branches") },
    { label: phrase("buildingGrid.planks"), short: phrase("buildingGrid.planks") },
    { label: phrase("buildingGrid.stoneBrick"), short: phrase("buildingGrid.stone") }
  ];

  var REASONS = {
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

  /** What demolishing gives back: about half. */
  function refund(type, tier) {
    var cost = PIECES[type].cost[tier], back = {};
    Object.keys(cost).forEach(function (item) { back[item] = Math.round(cost[item] / 2); });
    return back;
  }
  /** Price of the next tier; what the old piece still gives is used up in it. */
  function upgradeCost(type, tier) {
    if (tier >= TIERS.length - 1) return null;
    var next = PIECES[type].cost[tier + 1], old = refund(type, tier), cost = {};
    Object.keys(next).forEach(function (item) {
      var left = next[item] - (old[item] || 0);
      if (left > 0) cost[item] = left;
    });
    return cost;
  }

  function edgeOf(i, k, dir) {
    return dir === 0 ? { a: 0, i: i, k: k + 1 } : dir === 1 ? { a: 1, i: i + 1, k: k } : { a: dir === 2 ? 0 : 1, i: i, k: k };
  }
  /** The two cells beside an edge; crossing towards the first is DIRS[a]. */
  function cellsOf(a, i, k) { return a ? [[i, k], [i - 1, k]] : [[i, k], [i, k - 1]]; }
  function keyOf(p) {
    var slot = PIECES[p.type].slot;
    return slot === "cover" || slot === "stairs" ? slot + ":" + p.i + "," + p.k + "," + p.l : slot + ":" + p.a + "," + p.i + "," + p.k + "," + p.l;
  }
  function mod4(d) { return ((d % 4) + 4) % 4; }

  class Base {
    constructor(x, z, y, rot) {
      this.x = x; this.z = z; this.y = y; this.rot = rot;
      this.cos = Math.cos(rot); this.sin = Math.sin(rot);
      this.pieces = new Map();
    }
    toWorld(lx, lz) { return { x: this.x + lx * this.cos + lz * this.sin, z: this.z - lx * this.sin + lz * this.cos }; }
    toLocal(x, z) {
      var dx = x - this.x, dz = z - this.z;
      return { x: dx * this.cos - dz * this.sin, z: dx * this.sin + dz * this.cos };
    }
    cellAt(x, z) {
      var p = this.toLocal(x, z);
      return { i: Math.round(p.x / CELL), k: Math.round(p.z / CELL) };
    }
    list() { return Array.from(this.pieces.values()); }
    cover(i, k, l) { return this.pieces.get("cover:" + i + "," + k + "," + l) || null; }
    edge(a, i, k, l) { return this.pieces.get("edge:" + a + "," + i + "," + k + "," + l) || null; }
    /** Something with a flat top one can stand on. */
    ground(i, k, l) { var c = this.cover(i, k, l); return !!c && (c.type === "foundation" || c.type === "floor"); }
    /** Any cover above feet at height y (world)? */
    covered(x, z, y) {
      var c = this.cellAt(x, z), h = y - this.y + 1;
      for (var l = Math.max(1, Math.ceil(h / STOREY)); l <= LEVELS; l++) if (this.cover(c.i, c.k, l)) return true;
      return false;
    }

    /** Local centre of a piece: x, z, height of its foot, and the turn. */
    place(p) {
      var slot = PIECES[p.type].slot, y = p.l * STOREY;
      if (slot === "cover" || slot === "stairs") return { x: p.i * CELL, z: p.k * CELL, y: y, turn: (p.d || 0) * Math.PI / 2 };
      var at = { x: (p.i - (p.a ? 0.5 : 0)) * CELL, z: (p.k - (p.a ? 0 : 0.5)) * CELL, y: y, turn: p.a ? Math.PI / 2 : 0 };
      if (slot === "steps") at.turn = p.d * Math.PI / 2;
      return at;
    }
    /** World point to aim at for a piece. */
    centre(p) {
      var at = this.place(p), w = this.toWorld(at.x, at.z), slot = PIECES[p.type].slot;
      w.y = this.y + at.y + (slot === "cover" ? (p.type === "roof" || p.type === "corner" ? RISE / 2 : 0) : slot === "steps" ? -0.3
        : p.type === "halfwall" || p.type === "gable" ? 0.6 : 1.3);
      return w;
    }

    /** Rows of the same slope behind each other rise on. */
    roofOffset(p) {
      var dirs = p.type === "corner" ? [p.d, mod4(p.d + 1)] : [p.d], best = 0;
      for (var n = 0; n < dirs.length; n++) {
        var i = p.i, k = p.k, rows = 0;
        for (;;) {
          i -= DIRS[dirs[n]][0]; k -= DIRS[dirs[n]][1];
          var below = this.cover(i, k, p.l);
          if (!below || below.type !== "roof" || below.d !== dirs[n]) break;
          rows++;
        }
        best = Math.max(best, rows);
      }
      return best;
    }
    /** Height of a roof above its level at a corner of the cell; sx, sz: -1 or 1. */
    roofHeight(p, sx, sz) {
      function up(d) { return (DIRS[d][0] * sx + DIRS[d][1] * sz + 1) / 2; }
      var share = p.type === "corner" ? Math.min(up(p.d), up(mod4(p.d + 1))) : up(p.d);
      return (this.roofOffset(p) + share) * RISE;
    }
    /** Heights of the roof line over an edge from its low to its high end. */
    gableLine(a, i, k, l) {
      var self = this, best = null;
      cellsOf(a, i, k).forEach(function (cell, side) {
        var c = self.cover(cell[0], cell[1], l);
        if (!c || c.type !== "roof" && c.type !== "corner") return;
        var s = side ? 1 : -1, line = a ? [self.roofHeight(c, s, -1), self.roofHeight(c, s, 1)] : [self.roofHeight(c, -1, s), self.roofHeight(c, 1, s)];
        if (!best || line[0] + line[1] > best[0] + best[1]) best = line;
      });
      return best && best[0] + best[1] > 0.01 ? best : null;
    }

    /** Keys of everything that rests on the ground through other pieces. */
    supported(without) {
      var self = this, ok = new Set(), byLevel = [];
      this.pieces.forEach(function (p, key) { if (key !== without) (byLevel[p.l] = byLevel[p.l] || []).push([key, p]); });
      for (var l = 0; l < byLevel.length; l++) {
        var here = byLevel[l] || [], covers = here.filter(function (e) { return PIECES[e[1].type].slot === "cover"; });
        var front = covers.filter(function (e) {
          var p = e[1];
          return p.type === "foundation" || [0, 1, 2, 3].some(function (d) {
            var at = edgeOf(p.i, p.k, d), under = self.edge(at.a, at.i, at.k, l - 1);
            return under && PIECES[under.type].bears && ok.has(keyOf(under));
          });
        });
        front.forEach(function (e) { ok.add(e[0]); });
        for (var step = 0; step < REACH; step++) {
          front = covers.filter(function (e) {
            return !ok.has(e[0]) && DIRS.some(function (d) { return front.some(function (f) { return f[1].i === e[1].i + d[0] && f[1].k === e[1].k + d[1]; }); });
          });
          front.forEach(function (e) { ok.add(e[0]); });
        }
        here.forEach(function (e) {
          var p = e[1], slot = PIECES[p.type].slot;
          if (slot === "stairs" && self.ground(p.i, p.k, l) && ok.has("cover:" + p.i + "," + p.k + "," + l)) ok.add(e[0]);
          if (slot !== "edge" && slot !== "steps") return;
          var beside = cellsOf(p.a, p.i, p.k).some(function (c) {
            var cover = self.cover(c[0], c[1], l);
            if (!cover || !ok.has(keyOf(cover))) return false;
            var flat = cover.type === "foundation" || cover.type === "floor";
            return p.type === "gable" ? !flat : flat;
          });
          var below = p.type !== "gable" && slot === "edge" && l > 0 && self.edge(p.a, p.i, p.k, l - 1);
          if (beside || below && PIECES[below.type].bears && ok.has(keyOf(below))) ok.add(e[0]);
        });
        here.forEach(function (e) {
          var p = e[1];
          if (p.type === "door" && ok.has("edge:" + p.a + "," + p.i + "," + p.k + "," + l)) ok.add(e[0]);
        });
      }
      return ok;
    }
    /** Pieces that would lose their hold without this one. */
    dependents(piece) {
      var ok = this.supported(keyOf(piece)), list = [];
      this.pieces.forEach(function (p, key) { if (p !== piece && !ok.has(key)) list.push(p); });
      return list;
    }

    /**
     * Why a piece cannot go to its slot, as a key of REASONS or free text;
     * null when it can. world: ground(x, z), water(x, z) surface height,
     * blocked(x, z, y, foot) reason or null for things in the way.
     */
    refusal(p, world) {
      var l = p.l, i = p.i, k = p.k, slot = PIECES[p.type].slot, self = this;
      if (this.pieces.has(keyOf(p))) return "taken";
      if (l > LEVELS || l === LEVELS && slot !== "cover" && p.type !== "gable") return "tooHigh";
      if (p.type === "foundation") {
        if (this.pieces.size && !DIRS.some(function (d) { return self.cover(i + d[0], k + d[1], 0); })) return "noBase";
        if (this.stepsOver(i, k)) return "onSteps";
        return this.groundRefusal(i, k, world);
      }
      if (slot === "cover" && this.pieces.has("stairs:" + i + "," + k + "," + (l - 1))) return "overStairs";
      if (p.type === "stairs") {
        if (!this.ground(i, k, l)) return "noFloor";
        if (this.cover(i, k, l + 1)) return "underCover";
      }
      if (p.type === "door") {
        var frame = this.edge(p.a, i, k, l);
        if (!frame || frame.type !== "doorway") return "noDoorway";
      }
      if (p.type === "steps") {
        var cells = cellsOf(p.a, i, k), inside = this.cover(cells[0][0], cells[0][1], 0), other = this.cover(cells[1][0], cells[1][1], 0);
        if (l !== 0 || !inside === !other) return "notOutside";
        if (p.d !== this.stepsDir(p.a, i, k)) return "notOutside";
        var /** @type {any} */ shape = this.stepsShape(p, world.ground);
        if (shape.drop > MAX_DROP) return "drop";
        if (world.water(shape.x, shape.z) - shape.ground > 1.2) return "deep";
        return world.blocked(shape.x, shape.z, shape.ground, 1.0) || null;
      }
      /* Try it: whatever is not held then would hang in the air. */
      var key = keyOf(p);
      this.pieces.set(key, p);
      var held = this.supported().has(key);
      this.pieces.delete(key);
      if (!held) return slot === "cover" ? "noWall" : p.type === "gable" ? "noRoof" : "noFloor";
      if (p.type === "gable" && !this.gableLine(p.a, i, k, l)) return "noRoof";
      if (slot === "cover" && !this.cover(i, k, 0)) {
        var w = this.toWorld(i * CELL, k * CELL), top = this.y + l * STOREY;
        if (world.ground(w.x, w.z) > top - 1) return "hill";
        return world.blocked(w.x, w.z, top, 1.7) || null;
      }
      return null;
    }
    groundRefusal(i, k, world) {
      var min = Infinity, max = -Infinity, w, wet = -Infinity;
      for (var u = -2; u <= 2; u++) for (var v = -2; v <= 2; v++) {
        w = this.toWorld((i + u / 4) * CELL, (k + v / 4) * CELL);
        var h = world.ground(w.x, w.z);
        min = Math.min(min, h); max = Math.max(max, h);
        wet = Math.max(wet, world.water(w.x, w.z) - h);
        if (world.water(w.x, w.z) > this.y - 0.4 && wet > 0) return "deep";
      }
      if (wet > 1.2) return "deep";
      if (max > this.y - 0.04) return "hill";
      if (max - min > 2.2) return "steep";
      if (this.y - min > MAX_DROP) return "drop";
      w = this.toWorld(i * CELL, k * CELL);
      return world.blocked(w.x, w.z, max, 1.7) || null;
    }
    stepsDir(a, i, k) {
      var c = cellsOf(a, i, k);
      return this.cover(c[0][0], c[0][1], 0) ? a : a + 2;
    }
    stepsOver(i, k) {
      var self = this;
      return [0, 1, 2, 3].some(function (d) {
        var e = edgeOf(i, k, d);
        return self.pieces.has("steps:" + e.a + "," + e.i + "," + e.k + ",0");
      });
    }
    /** Steps reach as far out as the ground is low. */
    stepsShape(p, ground) {
      var at = this.place(p), d = DIRS[p.d], length = 0.8, /** @type {any} */ foot, h, drop;
      for (var n = 0; n < 6; n++) {
        foot = this.toWorld(at.x - d[0] * length, at.z - d[1] * length);
        h = ground(foot.x, foot.z);
        drop = Math.max(0.1, this.y - h);
        length = Math.max(0.8, Math.min(MAX_DROP + 0.3, drop) * 1.15);
      }
      return { x: foot.x, z: foot.z, ground: h, drop: drop, length: length };
    }

    add(p) { this.pieces.set(keyOf(p), p); return p; }
    remove(p) { return this.pieces.delete(keyOf(p)); }

    /**
     * Boxes for walking and bumping, for Interiors.SolidBoxes, each with its
     * piece. slab: may be passed from below by a jumping head.
     */
    solids(ground) {
      var self = this, list = [];
      this.pieces.forEach(function (p) {
        var at = self.place(p), y = self.y + at.y, rot = self.rot + at.turn;
        function box(lx, lz, hx, hz, y0, y1, y2, extra) {
          var c = Math.cos(at.turn), s = Math.sin(at.turn), w = self.toWorld(at.x + lx * c + lz * s, at.z - lx * s + lz * c);
          var b = { x: w.x, z: w.z, hx: hx, hz: hz, rot: rot, y0: y0, y1: y1, piece: p, base: self };
          if (y2 != null) b.y2 = y2;
          list.push(Object.assign(b, extra));
        }
        var h = CELL / 2, t = WALL / 2, side = (CELL - DOOR_W) / 4, off = p.type === "roof" || p.type === "corner" ? y + self.roofOffset(p) * RISE : 0;
        /* Decks overlap a little: no gap to fall through at a seam. */
        var d = h + 0.01;
        if (p.type === "foundation") box(0, 0, d, d, self.lowest(p, ground) - 1, y);
        else if (p.type === "floor") box(0, 0, d, d, y - SLAB, y, null, { slab: true });
        else if (p.type === "wall" || p.type === "window") box(0, 0, h, t, y, y + STOREY - SLAB);
        else if (p.type === "halfwall") box(0, 0, h, t, y, y + HALF);
        else if (p.type === "doorway") {
          box(-h + side, 0, side, t, y, y + STOREY - SLAB);
          box(h - side, 0, side, t, y, y + STOREY - SLAB);
          box(0, 0, DOOR_W / 2, t, y + DOOR_H, y + STOREY - SLAB);
        } else if (p.type === "door") box(0, 0, DOOR_W / 2, 0.06, y, y + DOOR_H, null, { off: !!p.open });
        else if (p.type === "stairs") box(0, 0, 1.3, d, y, y, y + STOREY);
        else if (p.type === "steps") {
          var shape = self.stepsShape(p, ground);
          box(0, -shape.length / 2, STEPS_W / 2, shape.length / 2, shape.ground - 1, shape.ground, y);
        } else if (p.type === "roof") box(0, 0, d, d, y - 0.1, off + 0.1, off + RISE + 0.1, { slab: true });
        else if (p.type === "corner") {
          /* min(u, v) in strips: a ramp and what is flat beyond it. */
          for (var n = 0; n < 4; n++) {
            var u = (n + 0.5) / 4, x = (u - 0.5) * CELL;
            box(x, (u - 1) * h, h / 4, u * h, y - 0.1, off + 0.1, off + 0.1 + u * RISE, { slab: true });
            box(x, u * h, h / 4, (1 - u) * h, y - 0.1, off + 0.1 + u * RISE, null, { slab: true });
          }
        } else if (p.type === "gable") {
          var line = self.gableLine(p.a, p.i, p.k, p.l) || [0.1, 0.1];
          box(0, 0, h, 0.08, y, y + Math.max(line[0], line[1]) * 0.6, null, { slab: true });
        }
      });
      return list;
    }
    /** Lowest ground below a foundation. */
    lowest(p, ground) {
      var min = Infinity;
      for (var u = -1; u <= 1; u++) for (var v = -1; v <= 1; v++) {
        var w = this.toWorld((p.i + u / 2) * CELL, (p.k + v / 2) * CELL);
        min = Math.min(min, ground(w.x, w.z));
      }
      return min;
    }

    /** [x, z, y, rot, [[type, tier, l, i, k, a, d, open], ...]] with types as numbers. */
    serialize() {
      function r(v) { return Math.round(v * 1000) / 1000; }
      return [r(this.x), r(this.z), r(this.y), r(this.rot), this.list().map(function (p) {
        return [ORDER.indexOf(p.type), p.tier, p.l, p.i, p.k, p.a || 0, p.d || 0, p.open ? 1 : 0];
      })];
    }
    /** Base from a save, or null; damaged entries and what hangs in the air are dropped. */
    static restore(data) {
      if (!Array.isArray(data) || !data.slice(0, 4).every(Number.isFinite) || !Array.isArray(data[4])) return null;
      if (Math.abs(data[0]) > 7000 || Math.abs(data[1]) > 7000) return null;
      var base = new Base(data[0], data[1], data[2], data[3]);
      data[4].slice(0, 3000).forEach(function (e) {
        if (!Array.isArray(e) || !e.slice(0, 7).every(Number.isInteger) || !ORDER[e[0]]) return;
        var type = ORDER[e[0]], slot = PIECES[type].slot;
        if (!TIERS[e[1]] || e[2] < 0 || e[2] > LEVELS || Math.abs(e[3]) > 200 || Math.abs(e[4]) > 200) return;
        if (type === "foundation" ? e[2] !== 0 : slot === "cover" && e[2] === 0) return;
        var p = { type: type, tier: e[1], l: e[2], i: e[3], k: e[4], d: mod4(e[6]) };
        if (slot !== "cover" && slot !== "stairs") p.a = e[5] ? 1 : 0;
        if (type === "door") p.open = !!e[7];
        base.add(p);
      });
      var held = base.supported();
      base.pieces.forEach(function (_p, key) { if (!held.has(key)) base.pieces.delete(key); });
      return base.pieces.size ? base : null;
    }
  }

  /* ---------- Aiming ---------- */
  /** Every free slot of a base where a piece could belong, near a point. */
  function slots(base, type, x, z, radius) {
    var c = base.cellAt(x, z), n = Math.ceil(radius / CELL), slot = PIECES[type].slot, list = [];
    var top = 0;
    base.pieces.forEach(function (p) { top = Math.max(top, p.l + (PIECES[p.type].bears ? 1 : 0)); });
    function offer(p) { if (!base.pieces.has(keyOf(p))) list.push(p); }
    for (var i = c.i - n; i <= c.i + n; i++) for (var k = c.k - n; k <= c.k + n; k++) {
      for (var l = 0; l <= Math.min(LEVELS, top); l++) {
        if (type === "foundation" ? l > 0 : slot === "cover" && l === 0 || slot === "steps" && l > 0) continue;
        if (slot === "cover") {
          var near = DIRS.some(function (d, dir) {
            var e = edgeOf(i, k, dir), under = l > 0 && base.edge(e.a, e.i, e.k, l - 1);
            return base.cover(i + d[0], k + d[1], l) || under && PIECES[under.type].bears;
          });
          if (near) offer({ type: type, i: i, k: k, l: l });
        } else if (slot === "stairs") {
          if (base.ground(i, k, l)) offer({ type: type, i: i, k: k, l: l });
        } else for (var a = 0; a < 2; a++) {
          var cells = cellsOf(a, i, k), under = l > 0 && base.edge(a, i, k, l - 1), at = { type: type, a: a, i: i, k: k, l: l };
          var beside = cells.map(function (e) { return base.cover(e[0], e[1], l); });
          if (type === "door") { var frame = base.edge(a, i, k, l); if (frame && frame.type === "doorway") offer(at); }
          else if (type === "steps") { if (!beside[0] !== !beside[1]) offer(at); }
          else if (type === "gable") { if (base.gableLine(a, i, k, l)) offer(at); }
          else if (beside.some(function (b) { return b && (b.type === "foundation" || b.type === "floor"); }) || under && PIECES[under.type].bears) offer(at);
        }
      }
    }
    return list;
  }
  /**
   * Slot closest to the line of sight. ray: x, y, z, dx, dy, dz (unit),
   * reach. Returns { base, piece } or null.
   */
  function aim(bases, type, ray, spread) {
    var best = null, bestScore = spread;
    bases.forEach(function (base) {
      slots(base, type, ray.x, ray.z, ray.reach + CELL).forEach(function (p) {
        var c = base.centre(type === "steps" ? Object.assign(p, { d: base.stepsDir(p.a, p.i, p.k) }) : p);
        var vx = c.x - ray.x, vy = c.y - ray.y, vz = c.z - ray.z;
        var t = Math.max(0.3, Math.min(ray.reach, vx * ray.dx + vy * ray.dy + vz * ray.dz));
        /* Judge heights less strictly: the view from behind looks down. */
        var score = Math.hypot(vx - ray.dx * t, (vy - ray.dy * t) * 0.8, vz - ray.dz * t) + t * 0.10;
        if (score < bestScore) { bestScore = score; best = { base: base, piece: p }; }
      });
    });
    return best;
  }
  /**
   * Which way a piece faces before the player turns it: stairs lead away from
   * the viewer, roofs rise from the outer wall inwards.
   */
  function facing(base, p, yaw) {
    var view = mod4(Math.round((yaw - base.rot) / (Math.PI / 2)));
    if (p.type === "stairs") return view;
    if (p.type === "steps") return base.stepsDir(p.a, p.i, p.k);
    if (p.type !== "roof" && p.type !== "corner") return 0;
    function outer(d) {
      /* The low side is opposite of d: a wall below and nothing beyond. */
      var low = mod4(d + 2), e = edgeOf(p.i, p.k, low), wall = base.edge(e.a, e.i, e.k, p.l - 1), n = [p.i + DIRS[low][0], p.k + DIRS[low][1]];
      var row = base.cover(n[0], n[1], p.l), score = (wall && PIECES[wall.type].bears ? 2 : 0) + (base.cover(n[0], n[1], 0) || row ? 0 : 2);
      if (row && row.type === "roof" && row.d === d) score += 5;
      [1, 3].forEach(function (s) {
        var c = base.cover(p.i + DIRS[mod4(d + s)][0], p.k + DIRS[mod4(d + s)][1], p.l);
        if (c && c.type === "roof" && c.d === d) score += 3;
      });
      return score;
    }
    var best = view, bestScore = -1;
    for (var n = 0; n < 4; n++) {
      var d = mod4(view + n), score = p.type === "corner" ? outer(d) + outer(mod4(d + 1)) : outer(d);
      if (score > bestScore) { bestScore = score; best = d; }
    }
    return best;
  }
  /** Height of the first foundation: just clear of the ground and the water. */
  function firstHeight(x, z, rot, world) {
    var probe = new Base(x, z, 0, rot), top = -Infinity;
    for (var u = -2; u <= 2; u++) for (var v = -2; v <= 2; v++) {
      var w = probe.toWorld(u / 4 * CELL, v / 4 * CELL), h = world.ground(w.x, w.z), water = world.water(w.x, w.z);
      top = Math.max(top, h + 0.3, water > h ? water + 0.6 : -Infinity);
    }
    return top;
  }
  /** Does a cell of one base reach into a foundation of another? */
  function overlaps(a, i, k, b) {
    for (var u = -2; u <= 2; u++) for (var v = -2; v <= 2; v++) {
      var w = a.toWorld((i + u * 0.25) * CELL, (k + v * 0.25) * CELL), c = b.cellAt(w.x, w.z);
      if (b.cover(c.i, c.k, 0)) return true;
    }
    return false;
  }

  InselAdventure.BuildingGrid = {
    CELL: CELL, STOREY: STOREY, SLAB: SLAB, WALL: WALL, HALF: HALF, RISE: RISE, DOOR_W: DOOR_W, DOOR_H: DOOR_H, STEPS_W: STEPS_W,
    DIRS: DIRS, PIECES: PIECES, ORDER: ORDER, TIERS: TIERS, REASONS: REASONS, Base: Base,
    refund: refund, upgradeCost: upgradeCost, keyOf: keyOf, edgeOf: edgeOf, slots: slots, aim: aim, facing: facing, firstHeight: firstHeight, overlaps: overlaps
  };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.BuildingGrid;
})(typeof window !== "undefined" ? window : globalThis);
