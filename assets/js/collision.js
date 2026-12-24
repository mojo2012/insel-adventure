/**
 * Insel Adventure - collision shapes.
 *
 * Everything the player can bump into is a circle or a capsule (a line with
 * a radius) on the ground plane. Hard shapes push the player out. Soft shapes
 * (bushes, fallen crowns) let the player wade in, slow them down the deeper
 * they get, and only their woody core is solid.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp;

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
     * @returns {{x:number, z:number, depth:number, soft:Object|null}} depth is
     *   0..1 for how deep the body stands in the soft shape it is deepest in.
     */
    resolve(x, z, radius) {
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
          if (d < 0.001) { dx = 1; dz = 0; d = 1; }
          x = p.x + dx / d * min;
          z = p.z + dz / d * min;
        });
      }
      return { x: x, z: z, depth: depth, soft: soft };
    }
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
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure;
})(typeof window !== "undefined" ? window : globalThis);
