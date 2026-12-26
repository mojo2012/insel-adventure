/**
 * Insel Adventure - hunting.
 *
 * Which animals can be hunted, how a thrown or shot weapon flies and what a
 * hit does. Free of DOM and Three.js; the surroundings come in as functions.
 * A new weapon (a bow, for example) is one line in WEAPONS plus whatever
 * starts the flight.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  var GRAVITY = 9.8;
  /** Hunted herds are back to full strength after this time. */
  var RETURN_HOURS = 72;
  /* Bodies at size 1: middle above the ground, half length, radius. */
  var GAME = {
    deer: { life: 100, meat: 4, middle: 0.95, half: 0.42, radius: 0.30 },
    boar: { life: 120, meat: 3, middle: 0.47, half: 0.36, radius: 0.27 },
    iguana: { life: 40, meat: 1, middle: 0.12, half: 0.30, radius: 0.15 }
  };
  /* speed in m/s; reach: farthest animal to aim at; unaware: factor for a calm animal. */
  var WEAPONS = {
    spear: { speed: 19, damage: 62, reach: 24, unaware: 1.7 },
    bow: { speed: 34, damage: 45, reach: 30, unaware: 1.7 }
  };

  /** Middle of the body of an animal. */
  function middleOf(a) { return (a.y || 0) + GAME[a.kind].middle * a.size; }

  /** One flying weapon; at = { x, y, z }, v = { x, y, z }. */
  class Missile {
    constructor(weapon, at, v) {
      this.weapon = weapon; this.x = at.x; this.y = at.y; this.z = at.z;
      this.vx = v.x; this.vy = v.y; this.vz = v.z; this.wet = false; this.age = 0;
    }
    /**
     * world: { ground(x, z), water(x, z) level or -Infinity, solid(x, y, z),
     * animals: [] }. Returns null while flying, otherwise { animal } or
     * { ground: true } or { solid: true }; wet turns true on the surface.
     */
    step(dt, world) {
      var parts = Math.max(1, Math.ceil(Math.hypot(this.vx, this.vy, this.vz) * dt / 0.12)), h = dt / parts;
      for (var i = 0; i < parts; i++) {
        this.vy -= GRAVITY * h;
        this.age += h;
        var x = this.x + this.vx * h, y = this.y + this.vy * h, z = this.z + this.vz * h;
        if (world.solid(x, y, z)) return { solid: true };
        this.x = x; this.y = y; this.z = z;
        if (!this.wet && y < world.water(x, z)) { this.wet = true; this.vx *= 0.2; this.vy *= 0.2; this.vz *= 0.2; }
        if (this.wet) this.vy = Math.max(this.vy, -2);
        for (var k = 0; k < world.animals.length; k++) if (Missile.touches(world.animals[k], x, y, z)) return { animal: world.animals[k] };
        var ground = world.ground(x, z);
        if (y <= ground) { this.y = ground; return { ground: true }; }
      }
      return null;
    }
    static touches(a, x, y, z) {
      var g = GAME[a.kind];
      if (!g || a.dead) return false;
      var sin = Math.sin(a.heading), cos = Math.cos(a.heading), dx = x - a.x, dz = z - a.z, half = g.half * a.size;
      var along = Math.max(-half, Math.min(half, dx * sin + dz * cos));
      return Math.hypot(dx - sin * along, y - middleOf(a), dz - cos * along) < g.radius * a.size;
    }
  }

  class Hunt {
    constructor() { this.reset(); }
    /** Taken animals: herd key -> { count, until }. */
    reset() { this.taken = {}; }
    static isGame(kind) { return !!GAME[kind]; }

    /** The animal somebody looks at: inside the cone and in reach, or null. */
    static pick(from, face, weapon, animals) {
      var reach = WEAPONS[weapon].reach, best = null, least = Infinity;
      animals.forEach(function (a) {
        if (!GAME[a.kind] || a.dead) return;
        var dx = a.x - from.x, dz = a.z - from.z, d = Math.hypot(dx, dz);
        if (d > reach || d < 0.6 || Math.abs((a.y || 0) - from.y) > 9) return;
        var off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - face), Math.cos(Math.atan2(dx, dz) - face)));
        if (off > 0.45) return;
        var score = d + off * 22;
        if (score < least) { least = score; best = a; }
      });
      return best;
    }
    /** Velocity that meets a moving animal on the low arc, or null when out of range. */
    static aim(from, animal, weapon) {
      var v = WEAPONS[weapon].speed, t = 0, out = null, y = middleOf(animal) - from.y;
      for (var i = 0; i < 5; i++) {
        var dx = animal.x + Math.sin(animal.heading) * animal.speed * t - from.x, dz = animal.z + Math.cos(animal.heading) * animal.speed * t - from.z;
        var d = Math.max(0.01, Math.hypot(dx, dz)), root = v * v * v * v - GRAVITY * (GRAVITY * d * d + 2 * y * v * v);
        if (root < 0) return null;
        var angle = Math.atan((v * v - Math.sqrt(root)) / (GRAVITY * d)), flat = Math.cos(angle) * v;
        t = d / flat;
        out = { x: dx / d * flat, y: Math.sin(angle) * v, z: dz / d * flat };
      }
      return out;
    }
    /** A hit; the animal loses life. calm: it had not noticed anything. */
    static wound(animal, weapon, calm) {
      var w = WEAPONS[weapon];
      if (animal.life == null) animal.life = GAME[animal.kind].life;
      animal.life -= w.damage * (calm ? w.unaware : 1);
      return animal.life <= 0;
    }
    static meatOf(animal) { return Math.max(1, Math.round(GAME[animal.kind].meat * animal.size)); }

    take(key, now) {
      this.prune(now);
      var t = this.taken[key] || (this.taken[key] = { count: 0, until: 0 });
      t.count++; t.until = now + RETURN_HOURS;
    }
    /** Animals missing from a herd. */
    missing(key, now) { var t = this.taken[key]; return t && t.until > now ? t.count : 0; }
    prune(now) { Object.keys(this.taken).forEach(function (k) { if (this.taken[k].until <= now) delete this.taken[k]; }, this); }
    serialize() { return Object.keys(this.taken).map(function (k) { return [k, this.taken[k].count, Math.round(this.taken[k].until * 10) / 10]; }, this); }
    restore(list, now) {
      this.reset();
      (Array.isArray(list) ? list : []).slice(0, 500).forEach(function (e) {
        if (!Array.isArray(e) || typeof e[0] !== "string" || !(e[1] > 0) || !(e[2] > now)) return;
        this.taken[e[0]] = { count: Math.min(20, Math.floor(e[1])), until: Math.min(e[2], now + RETURN_HOURS) };
      }, this);
    }
  }
  Hunt.GAME = GAME; Hunt.WEAPONS = WEAPONS; Hunt.RETURN_HOURS = RETURN_HOURS; Hunt.Missile = Missile;

  InselAdventure.Hunt = Hunt;
  if (typeof module !== "undefined" && module.exports) module.exports = Hunt;
})(typeof window !== "undefined" ? window : globalThis);
