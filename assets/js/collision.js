/**
 * Insel Adventure - collision shapes.
 *
 * Everything the player can bump into is a circle or a capsule (a line with
 * a radius) on the ground plane. Hard shapes push the player out. Soft shapes
 * (bushes, fallen crowns) let the player wade in, slow them down the deeper
 * they get, and only their woody core is solid.
 *
 * A shape with top(x, z) also has an upper side: whoever is high enough
 * (a jump, or a small step) passes over its edge and stands on it.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp;

  /** Edges up to this height above the feet are no obstacle, in metres. */
  var STEP = 0.4;
  /** Longest push per pass out of a shape one can stand on: whoever slides off its edge is not thrown aside. */
  var GENTLE = 0.12;

  class CollisionGrid {
    constructor(cellSize) {
      this.cellSize = cellSize || 40;
      this.colliders = [];
      this.grid = {};
    }
    keyOf(collider) {
      return Math.floor(collider.x / this.cellSize) + "," + Math.floor(collider.z / this.cellSize);
    }
    push(collider) {
      var key = this.keyOf(collider);
      (this.grid[key] = this.grid[key] || []).push(collider);
    }
    /** Solid circle. */
    add(x, z, r, built) {
      return this.addShape({ x: x, z: z, r: r, built: !!built });
    }
    /** Solid capsule from a to b; extra properties are kept on the collider. */
    addCapsule(ax, az, bx, bz, r, props) {
      return this.addShape(Object.assign({
        x: (ax + bx) / 2, z: (az + bz) / 2, r: r, ax: ax, az: az, bx: bx, bz: bz
      }, props));
    }
    /**
     * Collider flags: soft (bush), core (solid share of a soft radius),
     * built (building, dropped on restart), fallen (lying tree or stump).
     */
    addShape(collider) {
      this.colliders.push(collider);
      this.push(collider);
      return collider;
    }
    remove(collider) {
      var cell = this.grid[this.keyOf(collider)] || [];
      [cell, this.colliders].forEach(function (list) {
        var i = list.indexOf(collider);
        if (i >= 0) list.splice(i, 1);
      });
    }
    rebuild() {
      this.grid = {};
      this.colliders.forEach(this.push, this);
    }
    /** Drop building colliders on restart, keep world colliders. */
    retainWorldColliders() {
      this.colliders = this.colliders.filter(function (c) { return !c.built; });
      this.rebuild();
    }
    /** Call visit for every live collider in the cells around a point. */
    near(x, z, visit) {
      var cx = Math.floor(x / this.cellSize), cz = Math.floor(z / this.cellSize);
      for (var gx = cx - 1; gx <= cx + 1; gx++) {
        for (var gz = cz - 1; gz <= cz + 1; gz++) {
          var cell = this.grid[gx + "," + gz];
          if (!cell) continue;
          for (var i = 0; i < cell.length; i++) if (!cell[i].dead) visit(cell[i]);
        }
      }
    }
    /** Closest point on a collider's axis. */
    static axisPoint(c, x, z) {
      if (c.ax == null) return c;
      var dx = c.bx - c.ax, dz = c.bz - c.az;
      var t = clamp(((x - c.ax) * dx + (z - c.az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      return { x: c.ax + dx * t, z: c.az + dz * t };
    }
    /** Distance from a point to a collider's surface, negative inside. */
    static distance(c, x, z) {
      var p = CollisionGrid.axisPoint(c, x, z);
      return Math.hypot(x - p.x, z - p.z) - c.r;
    }
    /**
     * Push a body out of everything solid.
     * y: height of the feet; without it nothing can be stepped over.
     * @returns {{x:number, z:number, depth:number, soft:Object|null}} depth is
     *   0..1 for how deep the body stands in the soft shape it is deepest in.
     */
    resolve(x, z, radius, y) {
      var depth = 0, soft = null;
      for (var pass = 0; pass < 2; pass++) {
        this.near(x, z, function (c) {
          var p = CollisionGrid.axisPoint(c, x, z);
          var dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
          var min = c.r + radius;
          if (c.soft) {
            var inside = clamp((c.r + radius * 0.4 - d) / c.r, 0, 1);
            if (inside > depth) { depth = inside; soft = c; }
            if (!c.core) return;
            min = c.r * c.core + radius * 0.4;
          }
          if (d >= min) return;
          if (c.top) {
            if (y != null && y >= CollisionGrid.topAt(c, x, z) - STEP) return;
            if (d > 0.001) min = Math.min(min, d + GENTLE);
          }
          if (d < 0.001) { dx = 1; dz = 0; d = 1; }
          x = p.x + dx / d * min;
          z = p.z + dz / d * min;
        });
      }
      return { x: x, z: z, depth: depth, soft: soft };
    }
    /** Upper side of a shape at the point nearest to x, z. */
    static topAt(c, x, z) {
      var p = CollisionGrid.axisPoint(c, x, z), dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), k = d > c.r ? c.r / d : 1;
      return c.top(p.x + dx * k, p.z + dz * k);
    }
    /** Highest upper side that feet at height y stand on or step onto, or null. */
    floorAt(x, z, y) {
      var floor = null;
      this.near(x, z, function (c) {
        if (!c.top || CollisionGrid.distance(c, x, z) > 0.12) return;
        var top = CollisionGrid.topAt(c, x, z);
        if (y >= top - STEP && (floor === null || top > floor)) floor = top;
      });
      return floor;
    }
  }

  /**
   * Upper side of a tilted ellipsoid as a function of x and z. Towards the rim
   * it drops by at most rim, so that one stands on a stone or not at all.
   */
  function ellipsoidTop(x, y, z, axes, rim) {
    var xx = 0, zz = 0, xz = 0, xy = 0, zy = 0, yy = 0;
    axes.forEach(function (a) { xx += a[0] * a[0]; zz += a[2] * a[2]; xz += a[0] * a[2]; xy += a[0] * a[1]; zy += a[2] * a[1]; yy += a[1] * a[1]; });
    var det = xx * zz - xz * xz || 1e-9, ix = zz / det, iz = xx / det, io = -xz / det;
    var tiltX = xy * ix + zy * io, tiltZ = xy * io + zy * iz, rise = Math.max(0, yy - xy * tiltX - zy * tiltZ);
    var low = y + Math.sqrt(yy) - (rim == null ? Infinity : rim);
    return function (px, pz) {
      var dx = px - x, dz = pz - z, out = dx * dx * ix + 2 * dx * dz * io + dz * dz * iz;
      return Math.max(low, y + dx * tiltX + dz * tiltZ + Math.sqrt(rise * Math.max(0, 1 - out)));
    };
  }

  /** Upper side of a lying trunk whose axis rises from height ay at a to by at b. */
  function trunkTop(ax, ay, az, bx, by, bz, r) {
    var dx = bx - ax, dz = bz - az, long = dx * dx + dz * dz || 1;
    return function (x, z) {
      var t = clamp(((x - ax) * dx + (z - az) * dz) / long, 0, 1), side = Math.hypot(x - ax - dx * t, z - az - dz * t);
      return ay + (by - ay) * t + Math.max(r * 0.75, Math.sqrt(Math.max(0, r * r - side * side)));
    };
  }

  /**
   * Shape of a tilted ellipsoid seen from above: a capsule along its longer
   * axis. axes holds the three half axes as world vectors [x, y, z].
   */
  function ellipsoidFootprint(x, z, axes) {
    var xx = 0, zz = 0, xz = 0;
    axes.forEach(function (a) { xx += a[0] * a[0]; zz += a[2] * a[2]; xz += a[0] * a[2]; });
    var mean = (xx + zz) / 2, spread = Math.hypot((xx - zz) / 2, xz), angle = Math.atan2(2 * xz, xx - zz) / 2;
    var long = Math.sqrt(mean + spread), short = Math.sqrt(Math.max(0, mean - spread)), half = long - short;
    return {
      ax: x - Math.cos(angle) * half, az: z - Math.sin(angle) * half,
      bx: x + Math.cos(angle) * half, bz: z + Math.sin(angle) * half, r: short
    };
  }

  InselAdventure.CollisionGrid = CollisionGrid;
  InselAdventure.ellipsoidFootprint = ellipsoidFootprint;
  InselAdventure.ellipsoidTop = ellipsoidTop;
  InselAdventure.trunkTop = trunkTop;
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure;
})(typeof window !== "undefined" ? window : globalThis);
