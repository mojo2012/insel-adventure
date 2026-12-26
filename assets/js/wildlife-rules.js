/**
 * Insel Adventure - how animals behave.
 *
 * Peaceful animals: they graze, wander around their home, look up when
 * somebody comes near and run when it gets too close. Sea animals cruise and,
 * at most, circle a swimmer out of curiosity. Nothing here attacks. Free of
 * DOM and Three.js; the surroundings come in as functions.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp;
  var TAU = Math.PI * 2;

  /* Speeds in m/s, distances in metres; herd: smallest and largest group. */
  var LAND = {
    deer: { walk: 1.1, run: 8.4, notice: 24, flee: 13, roam: 28, herd: [2, 5], turn: 2.6, radius: 0.45, slope: 0.75 },
    boar: { walk: 0.9, run: 6.4, notice: 13, flee: 7, roam: 22, herd: [1, 4], turn: 2.4, radius: 0.45, slope: 0.7 },
    monkey: { walk: 1.0, run: 5.0, notice: 11, flee: 5, roam: 14, herd: [3, 6], turn: 4.5, radius: 0.25, slope: 0.9 },
    iguana: { walk: 0.35, run: 3.0, notice: 6, flee: 2.6, roam: 6, herd: [1, 3], turn: 3.5, radius: 0.25, slope: 0.9 },
    /* Wild horses: meadow herds near a river. Very shy - they watch from
       far off and gallop away long before anyone reaches them. They walk
       (or trot, when it is far) to the bank to drink. */
    horse: { walk: 1.6, trot: 3.9, run: 11.5, notice: 40, flee: 25, roam: 27, herd: [3, 7], turn: 2.1, radius: 0.55, slope: 0.55, fleeTime: 4.5, drinks: true }
  };
  var SEA = {
    shark: { speed: 1.5, fast: 2.6, turn: 0.75, min: 3.2, far: 42, orbit: 9.5, keep: 4.5, level: 0.55, herd: [1, 3] },
    manta: { speed: 1.2, fast: 2.0, turn: 0.5, min: 3.6, far: 45, orbit: 0, keep: 5, level: 0.35, herd: [1, 2] },
    turtle: { speed: 0.6, fast: 1.3, turn: 0.9, min: 2.0, far: 25, orbit: 0, keep: 3, level: 0.45, herd: [1, 2] }
  };

  function wrap(a) { return MathUtils.turn(0, a); }

  class LandAnimal {
    /** home: { x, z }; random returns 0..1. */
    constructor(kind, home, random) {
      var a = random() * TAU, d = random() * 5 + 0.8;
      this.kind = kind; this.rules = LAND[kind]; this.home = home; this.random = random;
      this.x = home.x + Math.cos(a) * d; this.z = home.z + Math.sin(a) * d;
      this.heading = random() * TAU; this.speed = 0;
      this.state = "graze"; this.timer = 2 + random() * 9; this.goal = null; this.stuck = 0;
      /* Drinkers get thirsty now and then; each keeps its own place at the
         bank so the herd stands side by side instead of in one spot. */
      this.thirst = 18 + random() * 55;
      var bank = random() * TAU;
      this.drinkOffset = { x: Math.cos(bank) * (0.8 + random() * 2.2), z: Math.sin(bank) * (0.8 + random() * 2.2) };
    }
    /** Something frightened it; from: position of the danger. */
    startle(from) {
      if (this.state === "flee") return;
      this.state = "flee"; this.timer = (this.rules.fleeTime || 2.6) + this.random() * 2.2; this.goal = null;
      this.away = Math.atan2(this.x - from.x, this.z - from.z) + (this.random() - 0.5) * 0.7;
    }
    /**
     * env: { player: { x, z, speed, noise }, passable(x, z, animal) }.
     * Returns "alarm" at the moment it starts to flee.
     */
    step(dt, env) {
      var r = this.rules, p = env.player, dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz), alarm = null;
      /* Runners are heard from afar, someone standing still is hardly noticed. */
      var loud = p.speed > 5 ? 1.3 : p.speed < 0.3 ? 0.6 : 1, want = 0, face = this.heading;
      loud *= p.noise == null ? 1 : p.noise;
      this.timer -= dt;
      if (d < r.flee * loud && this.state !== "flee") { this.startle(p); alarm = "alarm"; }
      /* Thirsty and nobody near: off to the bank. home.drink is the place
         at the water, face the way the muzzle points while drinking. */
      if (r.drinks && this.home.drink && this.state !== "flee" && this.state !== "alert" &&
          this.state !== "drink" && this.state !== "drinkWalk") {
        this.thirst -= dt;
        if (this.thirst <= 0 && d >= r.notice * loud) {
          this.state = "drinkWalk"; this.timer = 90;
          this.goal = { x: this.home.drink.x + this.drinkOffset.x, z: this.home.drink.z + this.drinkOffset.z, face: this.home.drink.face };
        }
      }
      if (this.state === "flee") {
        want = r.run; face = this.away;
        if (this.timer <= 0) {
          if (d > r.flee * 1.5) { this.state = "alert"; this.timer = 1.5 + this.random() * 2; }
          else { this.timer = 1; this.away = Math.atan2(-dx, -dz); }
        }
      } else if (d < r.notice * loud) {
        if (this.state !== "alert") { this.state = "alert"; this.timer = 2 + this.random() * 3; }
        face = Math.atan2(dx, dz);
        /* After a good look it calmly keeps its distance. */
        if (this.timer < 0) { want = r.walk; face += Math.PI + 0.6 * Math.sin(this.timer); }
      } else if (this.state === "alert") {
        if (this.timer <= 0) this.graze();
      } else if (this.state === "drinkWalk") {
        var bx = this.goal.x - this.x, bz = this.goal.z - this.z, bank = Math.hypot(bx, bz);
        /* Trot when the river is far, walk the last stretch. */
        want = bank > 17 && r.trot ? r.trot : r.walk; face = Math.atan2(bx, bz);
        if (bank < 1.5) { this.state = "drink"; this.timer = 7 + this.random() * 7; }
        else if (this.timer <= 0 || this.stuck > 50) { this.thirst = 25 + this.random() * 30; this.graze(); }
      } else if (this.state === "drink") {
        /* Head down at the water, facing it; then back to the grass. */
        face = this.goal && this.goal.face != null ? this.goal.face : this.heading;
        if (this.timer <= 0) { this.thirst = 75 + this.random() * 80; this.graze(); }
      } else if (this.state === "walk") {
        var gx = this.goal.x - this.x, gz = this.goal.z - this.z;
        want = r.walk; face = Math.atan2(gx, gz);
        if (Math.hypot(gx, gz) < 0.8 || this.timer <= 0) this.graze();
      } else if (this.timer <= 0) this.wander();

      var turn = wrap(face - this.heading), most = r.turn * (this.state === "flee" ? 2 : 1) * dt;
      if (want > 0 || (this.state === "alert" || this.state === "drink") && Math.abs(turn) > 0.08) this.heading = wrap(this.heading + clamp(turn, -most, most));
      this.speed += clamp(want * (Math.abs(turn) > 1.2 ? 0.35 : 1) - this.speed, -9 * dt, 7 * dt);
      if (this.speed > 0.01) {
        var nx = this.x + Math.sin(this.heading) * this.speed * dt, nz = this.z + Math.cos(this.heading) * this.speed * dt;
        if (env.passable(nx, nz, this)) { this.x = nx; this.z = nz; this.stuck = 0; }
        else {
          /* Try further and further to the side. */
          this.stuck++;
          var side = (this.stuck % 2 ? 1 : -1) * (0.5 + this.stuck * 0.12);
          this.heading = wrap(this.heading + side); this.speed *= 0.6;
          if (this.state === "flee") this.away = this.heading;
          else if (this.state !== "drinkWalk") this.graze(0.5);
        }
      }
      return alarm;
    }
    graze(time) { this.state = this.random() < 0.18 ? "rest" : "graze"; this.goal = null; this.timer = time || 4 + this.random() * 10; }
    wander() {
      var a = this.random() * TAU, d = Math.sqrt(this.random()) * this.rules.roam;
      this.goal = { x: this.home.x + Math.sin(a) * d, z: this.home.z + Math.cos(a) * d };
      this.state = "walk"; this.timer = 25;
    }
  }

  class SeaAnimal {
    constructor(kind, home, random) {
      this.kind = kind; this.rules = SEA[kind]; this.home = home; this.random = random;
      this.x = home.x + (random() - 0.5) * 16; this.z = home.z + (random() - 0.5) * 16; this.y = -1.5;
      this.heading = random() * TAU; this.bank = 0; this.pitch = 0; this.speed = this.rules.speed;
      this.side = random() < 0.5 ? -1 : 1; this.goal = home; this.timer = 0; this.level = this.rules.level;
    }
    /** env: { player: { x, y, z, swimming }, depth(x, z) } */
    step(dt, env) {
      var r = this.rules, p = env.player, dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz), want = r.speed, depth = env.depth(this.x, this.z);
      this.timer -= dt;
      if (this.timer <= 0 || Math.hypot(this.goal.x - this.x, this.goal.z - this.z) < 4) {
        var a = this.random() * TAU, l = 8 + this.random() * r.far;
        this.goal = { x: this.home.x + Math.sin(a) * l, z: this.home.z + Math.cos(a) * l };
        this.timer = 18 + this.random() * 16; this.level = clamp(r.level + (this.random() - 0.5) * 0.8, 0.12, 0.9);
      }
      var face = Math.atan2(this.goal.x - this.x, this.goal.z - this.z), high = -depth * this.level;
      this.curious = false;
      if (p.swimming && d < 32) {
        if (d < r.keep) { face = Math.atan2(-dx, -dz); want = r.fast; }
        else if (r.orbit) {
          /* Circles the swimmer, never closer than its distance. */
          this.curious = true;
          face = Math.atan2(dx, dz) + this.side * clamp(Math.PI / 2 + (r.orbit - d) * 0.16, 0.35, 2.4);
          high = clamp(p.y - 0.2, -depth + 0.7, -0.75);
        }
      }
      /* Turn away from shallows before the belly touches ground. */
      var ahead = env.depth(this.x + Math.sin(this.heading) * 5, this.z + Math.cos(this.heading) * 5);
      if (ahead < r.min) {
        var left = env.depth(this.x + Math.sin(this.heading + 0.9) * 6, this.z + Math.cos(this.heading + 0.9) * 6), right = env.depth(this.x + Math.sin(this.heading - 0.9) * 6, this.z + Math.cos(this.heading - 0.9) * 6);
        face = this.heading + (left > right ? 1.6 : -1.6);
      }
      var turn = clamp(wrap(face - this.heading) * 1.5, -r.turn, r.turn) * (ahead < r.min ? 2 : 1);
      this.heading = wrap(this.heading + turn * dt);
      this.bank += (turn * 0.5 - this.bank) * Math.min(1, dt * 2);
      this.speed += (want - this.speed) * Math.min(1, dt * 1.2);
      var nx = this.x + Math.sin(this.heading) * this.speed * dt, nz = this.z + Math.cos(this.heading) * this.speed * dt;
      if (env.depth(nx, nz) > Math.min(r.min * 0.6, depth)) { this.x = nx; this.z = nz; }
      high = clamp(high, -depth + 0.6, -0.55);
      var rise = clamp((high - this.y) * 0.5, -0.5, 0.5);
      this.y = clamp(this.y + rise * dt, -depth + 0.4, -0.4);
      this.pitch += (rise / this.speed * 0.7 - this.pitch) * Math.min(1, dt * 1.5);
    }
  }

  /** Which land animal lives at a spot; roll 0..1 decides among the suitable. */
  function inhabitant(spot, roll) {
    if (spot.height < 1.2 || spot.slope > 0.5 || spot.water) return null;
    var /** @type {[string, number][]} */ list = [];
    if (spot.shore < 45 && spot.height < 9) list.push(["iguana", 0.30], ["monkey", 0.10]);
    if (spot.height > 3 && spot.height < 75 && spot.forest > 0.3) list.push(["boar", 0.26], ["monkey", 0.20]);
    if (spot.height > 4 && spot.height < 150 && spot.forest > 0.08) list.push(["deer", 0.38]);
    for (var i = 0; i < list.length; i++) { if (roll < list[i][1]) return list[i][0]; roll -= list[i][1]; }
    return null;
  }

  /**
   * A meadow a horse herd calls home: open grass (little forest), gentle,
   * away from the beach, and a river within walking distance for drinking.
   * spot.river is the distance to the bank in metres, spot.moisture -1..1.
   */
  function horseMeadow(spot) {
    return !spot.water && spot.height > 2.5 && spot.height < 65 && spot.slope < 0.30 &&
      spot.forest < 0.24 && spot.shore > 28 && spot.river != null && spot.river > 10 && spot.river < 90 &&
      (spot.moisture == null || spot.moisture > -0.45);
  }

  InselAdventure.WildlifeRules = { LAND: LAND, SEA: SEA, LandAnimal: LandAnimal, SeaAnimal: SeaAnimal, inhabitant: inhabitant, horseMeadow: horseMeadow };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.WildlifeRules;
})(typeof window !== "undefined" ? window : globalThis);
