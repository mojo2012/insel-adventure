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
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.hunting)) {
        require("./data/hunting.js");
    }
    const HUNTING = InselAdventure.GameData.hunting, GRAVITY = HUNTING.gravity, DRAW = HUNTING.draw;

    function clamp(v, lo, hi) {
        return Math.max(lo, Math.min(hi, v));
    }

    /** Unit view direction through the centre marker. */
    function direction(yaw, pitch) {
        const flat = Math.cos(pitch);
        return {
            x: -Math.sin(yaw) * flat + 0,
            y: -Math.sin(pitch) + 0,
            z: -Math.cos(yaw) * flat + 0
        };
    }

    /** Draw power 0..1 for a hold of `held` seconds (eased). */
    function powerAt(held) {
        const t = clamp(held / DRAW.full, 0, 1);
        return DRAW.tap + (1 - DRAW.tap) * (1 - (1 - t) * (1 - t));
    }

    /** Flight speed of a weapon at a hold power. @param {{ speed: number[] }} weapon its numbers @param {number} power */
    function speedFor(weapon, power) {
        const speed = weapon.speed;
        return speed[0] + (speed[1] - speed[0]) * clamp(power, 0, 1);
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
        const dt = 1 / 240, p = { x: from.x, y: from.y, z: from.z,
            vx: vel.x, vy: vel.y, vz: vel.z };
        const points = [{ x: p.x, y: p.y, z: p.z }];
        let hit = null;
        for (let step = 1; step <= 6 / dt; step++) {
            p.vy -= GRAVITY * dt;
            p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
            hit = stop ? stop(p) : null;
            if (!hit && range > 0 &&
          Math.hypot(p.x - from.x, p.z - from.z) >= range) {
                hit = "range";
            }
            if (hit || step % 3 === 0) {
                points.push({ x: p.x, y: p.y, z: p.z });
            }
            if (hit) {
                break;
            }
        }
        return { points: points, impact: points[points.length - 1], hit: hit };
    }

    /** Velocity of a shot along the marker for the given draw power. */
    function velocity(/** @type {{ speed: number[] }} */ weapon, yaw, pitch, power) {
        const dir = direction(yaw, pitch), speed = speedFor(weapon, power);
        return { x: dir.x * speed, y: dir.y * speed, z: dir.z * speed };
    }

    /**
     * How far an arrow fired level has dropped after `distance`
     * metres at `speed` - the reason distant targets are aimed above.
     */
    function dropAt(speed, distance) {
        const t = distance / Math.max(1, speed);
        return 0.5 * GRAVITY * t * t;
    }

    /**
     * One draw of the bow. start() begins, step(dt) advances and
     * reports the stamina it costs, release() fires (returns the
     * power), cancel() lets the string down. sway(now) is the aim
     * wobble in radians for a long hold.
     */
    class Draw {
        constructor() {
            /** @type {number} */ this.held;
            this.reset();
        }
        reset() {
            this.phase = "idle"; this.held = 0;
        }
        get drawing() {
            return this.phase === "drawing";
        }
        start() {
            if (this.drawing) {
                return false;
            }
            this.phase = "drawing";
            this.held = 0;
            return true;
        }
        /** Advance; returns stamina spent this step (0 while idle). */
        step(dt) {
            if (!this.drawing || !(dt > 0)) {
                return 0;
            }
            this.held += dt;
            return DRAW.stamina * dt;
        }
        get power() {
            return this.drawing ? powerAt(this.held) : 0;
        }
        get full() {
            return this.drawing && this.held >= DRAW.full;
        }
        /** Aim sway amplitude in radians; 0 until a long full hold. */
        sway() {
            if (!this.full) {
                return 0;
            }
            return clamp((this.held - DRAW.full - DRAW.sway.after) * DRAW.sway.grows, 0, DRAW.sway.most);
        }
        /** Loose the arrow; null when not drawing. */
        release() {
            if (!this.drawing) {
                return null;
            }
            const power = this.power;
            this.reset();
            return { power: power };
        }
        /** Let the string down; true when a draw was cancelled. */
        cancel() {
            if (!this.drawing) {
                return false;
            }
            this.reset();
            return true;
        }
    }

    const api = {
        direction: direction, powerAt: powerAt, speedFor: speedFor,
        trajectory: trajectory, velocity: velocity, dropAt: dropAt, Draw: Draw
    };

    InselAdventure.BowAim = api;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
