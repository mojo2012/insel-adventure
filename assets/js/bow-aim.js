/**
 * Insel Adventure - bow aiming (pure logic, no DOM/Three.js).
 *
 * Using the bow means aiming through the figure's own eyes: a small
 * marker sits in the middle of the picture, exactly where the arrow
 * will go. Holding the action draws the string; the longer the draw,
 * the faster (and flatter) the arrow flies. Letting go fires along
 * the marker with gravity drop, cancelling lets the string down
 * without spending an arrow. Holding a full draw costs stamina and
 * the aim starts to sway, so nobody holds forever.
 *
 * Yaw/pitch follow the camera convention of game-app.js: the view
 * direction is (-sin yaw * cos pitch, -sin pitch, -cos yaw * cos
 * pitch), so a positive pitch looks down.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  var GRAVITY = 9.8;
  /* Seconds of holding until the string is fully drawn. */
  var DRAW_TIME = 0.85;
  /* A tap still looses a weak arrow instead of nothing. */
  var MIN_POWER = 0.3;
  /* Arrow speed at a tap and at full draw, metres per second. */
  var MIN_SPEED = 15;
  var FULL_SPEED = 36;
  /* Stamina per second while drawing and holding. */
  var HOLD_STAMINA = 2.0;
  /* After this long at full draw the aim sways (radians, growing). */
  var SWAY_AFTER = 2.2;
  var SWAY_MAX = 0.012;
  /* Stuck arrows kept in the world for picking back up. */
  var MAX_STUCK = 24;

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  /** Unit view direction through the centre marker. */
  function direction(yaw, pitch) {
    var flat = Math.cos(pitch);
    return {
      x: -Math.sin(yaw) * flat + 0,
      y: -Math.sin(pitch) + 0,
      z: -Math.cos(yaw) * flat + 0
    };
  }

  /** Draw power 0..1 for a hold of `held` seconds (eased). */
  function powerAt(held) {
    var t = clamp(held / DRAW_TIME, 0, 1);
    return MIN_POWER + (1 - MIN_POWER) * (1 - (1 - t) * (1 - t));
  }

  function speedAt(power) {
    return MIN_SPEED + (FULL_SPEED - MIN_SPEED) * clamp(power, 0, 1);
  }

  /** Arrow velocity along the marker for the given draw power. */
  function velocity(yaw, pitch, power) {
    var dir = direction(yaw, pitch), speed = speedAt(power);
    return { x: dir.x * speed, y: dir.y * speed, z: dir.z * speed };
  }

  /**
   * How far an arrow fired level has dropped after `distance`
   * metres at `speed` - the reason distant targets are aimed above.
   */
  function dropAt(speed, distance) {
    var t = distance / Math.max(1, speed);
    return 0.5 * GRAVITY * t * t;
  }

  /**
   * One draw of the bow. start() begins, step(dt) advances and
   * reports the stamina it costs, release() fires (returns power and
   * speed), cancel() lets the string down. sway(now) is the aim
   * wobble in radians for a long hold.
   */
  class Draw {
    constructor() { this.reset(); }
    reset() { this.phase = "idle"; this.held = 0; }
    get drawing() { return this.phase === "drawing"; }
    start() {
      if (this.drawing) return false;
      this.phase = "drawing";
      this.held = 0;
      return true;
    }
    /** Advance; returns stamina spent this step (0 while idle). */
    step(dt) {
      if (!this.drawing || !(dt > 0)) return 0;
      this.held += dt;
      return HOLD_STAMINA * dt;
    }
    get power() { return this.drawing ? powerAt(this.held) : 0; }
    get full() { return this.drawing && this.held >= DRAW_TIME; }
    /** Aim sway amplitude in radians; 0 until a long full hold. */
    sway() {
      if (!this.full) return 0;
      return clamp((this.held - DRAW_TIME - SWAY_AFTER) * 0.004, 0, SWAY_MAX);
    }
    /** Loose the arrow; null when not drawing. */
    release() {
      if (!this.drawing) return null;
      var power = this.power;
      this.reset();
      return { power: power, speed: speedAt(power) };
    }
    /** Let the string down; true when a draw was cancelled. */
    cancel() {
      if (!this.drawing) return false;
      this.reset();
      return true;
    }
  }

  var api = {
    GRAVITY: GRAVITY,
    DRAW_TIME: DRAW_TIME,
    MIN_POWER: MIN_POWER,
    MIN_SPEED: MIN_SPEED,
    FULL_SPEED: FULL_SPEED,
    HOLD_STAMINA: HOLD_STAMINA,
    SWAY_AFTER: SWAY_AFTER,
    MAX_STUCK: MAX_STUCK,
    direction: direction,
    powerAt: powerAt,
    speedAt: speedAt,
    velocity: velocity,
    dropAt: dropAt,
    Draw: Draw
  };

  InselAdventure.BowAim = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
