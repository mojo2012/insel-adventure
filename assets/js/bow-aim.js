/**
 * Insel Adventure - bow and spear aiming (pure logic, no DOM/Three.js).
 *
 * Holding the action draws the bow or winds up the spear throw;
 * the camera slides to the side (over the shoulder) so the arc of
 * the flight can be judged, and white dots show the flight path
 * with gravity drop and a marker where the arrow or spear will
 * land. The longer the hold, the faster (and flatter) it flies.
 * Neither flies forever: past its range the shot is spent and
 * drops, and the dots end there.
 * Letting go looses it along that line, cancelling lowers the weapon
 * without spending anything. Holding a full draw costs stamina and
 * the aim starts to sway, so nobody holds forever.
 *
 * Yaw/pitch follow the camera convention of game-app.js: the view
 * direction is (-sin yaw * cos pitch, -sin pitch, -cos yaw * cos
 * pitch), so a positive pitch looks down.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  var GRAVITY = 9.8;
  /* Seconds of holding until the string is fully drawn. */
  var DRAW_TIME = 0.85;
  /* A tap still looses a weak arrow instead of nothing. */
  var MIN_POWER = 0.3;
  /* A mouse click draws this long by itself before it looses (seconds). */
  var CLICK_DRAW = 0.45;
  /* Arrow speed at a tap and at full draw, metres per second. */
  var MIN_SPEED = 15;
  var FULL_SPEED = 36;
  /* Spear throw speed at a tap and at a full wind-up. */
  var SPEAR_MIN_SPEED = 13;
  var SPEAR_FULL_SPEED = 27;
  /* How far a shot carries, in metres of horizontal flight. Past
     this it is spent: it loses its speed and falls, and can no
     longer hit game. A lobbed full-draw arrow would otherwise
     cross half the island, a lobbed spear far past any throw. */
  var BOW_MAX_RANGE = 70;
  var SPEAR_MAX_RANGE = 30;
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

  /** Flight speed of a weapon ("bow" | "spear") at a hold power. */
  function speedFor(kind, power) {
    if (kind === "spear") {
      return SPEAR_MIN_SPEED +
        (SPEAR_FULL_SPEED - SPEAR_MIN_SPEED) * clamp(power, 0, 1);
    }
    return speedAt(power);
  }

  /** Carrying range of a weapon ("bow" | "spear"), in metres. */
  function maxRange(kind) {
    return kind === "spear" ? SPEAR_MAX_RANGE : BOW_MAX_RANGE;
  }

  /**
   * The flight path from `from` with velocity `vel`, stepped exactly
   * like a real projectile (gravity first, then the move). `stop(p)`
   * is asked after every small step and returns what was hit (a
   * string) or null while flying; the path ends at that point, which
   * is also the impact. `range` caps the horizontal flight: past it
   * the shot is spent and the path ends with hit "range" where it
   * starts to fall. Without a hit it ends after the projectile's
   * lifetime. Points are spaced for drawing the dots.
   */
  function trajectory(from, vel, stop, range) {
    var dt = 1 / 240, p = { x: from.x, y: from.y, z: from.z,
      vx: vel.x, vy: vel.y, vz: vel.z };
    var points = [{ x: p.x, y: p.y, z: p.z }], hit = null;
    for (var step = 1; step <= 6 / dt; step++) {
      p.vy -= GRAVITY * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      hit = stop ? stop(p) : null;
      if (!hit && range > 0 &&
          Math.hypot(p.x - from.x, p.z - from.z) >= range) hit = "range";
      if (hit || step % 3 === 0) points.push({ x: p.x, y: p.y, z: p.z });
      if (hit) break;
    }
    return { points: points, impact: points[points.length - 1], hit: hit };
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
    MIN_POWER: MIN_POWER, CLICK_DRAW: CLICK_DRAW,
    MIN_SPEED: MIN_SPEED,
    FULL_SPEED: FULL_SPEED,
    SPEAR_MIN_SPEED: SPEAR_MIN_SPEED,
    SPEAR_FULL_SPEED: SPEAR_FULL_SPEED,
    BOW_MAX_RANGE: BOW_MAX_RANGE,
    SPEAR_MAX_RANGE: SPEAR_MAX_RANGE,
    maxRange: maxRange,
    speedFor: speedFor,
    trajectory: trajectory,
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
