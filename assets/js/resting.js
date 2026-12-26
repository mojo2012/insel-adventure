/**
 * Insel Adventure - sitting down, resting and getting up.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  var AWAY = { bed: 1.9, mat: 1.5 };   // metres from the middle, clear of it

  /**
   * Where to stand after lying on a bed or mat at { x, z, rot }: next to it, as
   * near as possible to where one came from. clear(spot): is the way there free?
   * With no free place, back to where one came from. Pure logic.
   */
  function besideBed(bed, away, from, clear) {
    var spots = [];
    for (var i = 0; i < 16; i++) {
      var a = i * Math.PI / 8;
      if (Math.cos(a) < -0.4) continue;   // not over the pillow
      spots.push({ x: bed.x + Math.sin(bed.rot + a) * away, z: bed.z + Math.cos(bed.rot + a) * away });
    }
    function far(s) { return Math.hypot(s.x - from.x, s.z - from.z); }
    spots.sort(function (a, b) { return far(a) - far(b); });
    return spots.find(clear) || { x: from.x, z: from.z };
  }

  function create(game) {
    var {
      clamp, lerp, smooth, groundH, groundSlope, S, parts, home, sfx, toast, refreshHUD, nearestSleepSpot, input
    } = game;


    /* ================= Sitting down and resting ================= */
    /* The way down or up: { t, leaving, asleep, from, to } or null. */
    var restMove = null;
    /* The bed or mat below: { x, z, rot, y, away, from: where one came from }. */
    var bed = null;
    function sitDownAt(spot) {
      var on = spot && spot.ref && (spot.kind === "mat" || spot.kind === "bed"), x = S.px, z = S.pz;
      game.playerAction = null;
      if (input && input.stance) input.stance.reset();
      if (on) { x = spot.x; z = spot.z; }
      bed = on ? { x: x, z: z, rot: spot.ref.rot, y: spot.ref.y != null ? spot.ref.y : groundH(x, z), away: AWAY[spot.kind], from: { x: S.px, z: S.pz } } : null;
      S.restingOn = spot ? spot.kind : "ground";
      S.restY = on ? bed.y + (spot.kind === "bed" ? 0.88 : 0.09)
        : home.standingHeight(x, z, S.py);
      restMove = { t: 0, leaving: false, asleep: 0, fromX: S.px, fromZ: S.pz, fromY: S.py, x: x, z: z,
        face: S.face, turn: on ? InselAdventure.MathUtils.turn(S.face, spot.ref.rot) : 0 };
      S.resting = true;
      S.vy = 0; S.grounded = true; S.speedNow = 0;
      refreshHUD();
    }
    /** Player position while sitting down, sitting and getting up. */
    function stepResting(dt) {
      var m = restMove;
      if (!S.resting) { restMove = null; return; }
      if (!m) m = restMove = { t: InselAdventure.PlayerAnimation.SIT_TIME, leaving: false, asleep: 0, fromX: S.px, fromZ: S.pz, fromY: S.py, x: S.px, z: S.pz, face: S.face, turn: 0 };
      m.t += dt;
      m.asleep = clamp(m.asleep + (S.sleeping ? dt / 1.2 : -dt * 4), 0, 1);
      var f = smooth(0.05, 1.05, m.t);
      if (m.leaving) f = smooth(0.35, InselAdventure.PlayerAnimation.STAND_TIME, m.t);
      S.px = lerp(m.fromX, m.x, f); S.pz = lerp(m.fromZ, m.z, f);
      S.py = lerp(m.fromY, m.leaving ? home.standingHeight(m.x, m.z, m.fromY) : S.restY, f);
      if (!m.leaving) S.face = m.face + m.turn * smooth(0, 0.9, m.t);
      if (m.leaving && m.t >= InselAdventure.PlayerAnimation.STAND_TIME) endResting();
    }
    /** Sits at once; mine-cart.js moves the body from now on. */
    function sitInCart() {
      game.playerAction = null;
      if (input && input.stance) input.stance.reset();
      S.resting = true; S.restingOn = "cart"; S.vy = 0; S.grounded = true; S.speedNow = 0;
      restMove = { t: InselAdventure.PlayerAnimation.SIT_TIME, leaving: false, asleep: 0 };
      refreshHUD();
    }
    function endResting() {
      if (!S.resting) return;
      var cart = S.restingOn === "cart";
      S.resting = false; S.restingOn = null; restMove = null;
      S.py = home.standingHeight(S.px, S.pz, cart ? S.py : S.restY || 0);
      S.vy = 0; S.grounded = true;
      refreshHUD();
    }
    function toggleRest() {
      if (S.mode !== "playing" || S.sleeping || game.climbing.climb || S.skid) return;
      if (S.resting) { standUp(); return; }
      if (S.swimming) { toast("Im Wasser kannst du dich nicht hinsetzen."); return; }
      if (!S.grounded) return;
      var spot = nearestSleepSpot();
      if (!(spot && (spot.kind === "mat" || spot.kind === "bed")) && groundSlope(S.px, S.pz) > 0.9 && !parts.deckAt(S.px, S.pz, S.py)) {
        toast("Hier ist es zu steil zum Hinsetzen. Suche dir einen flacheren Platz.");
        sfx.denied();
        return;
      }
      sitDownAt(spot);
      toast(S.restingOn === "bed" ? "Du sitzt auf dem Bett und erholst dich schnell."
        : S.restingOn === "mat" ? "Du sitzt auf der Matte und erholst dich."
        : "Du setzt dich hin und ruhst dich aus. Aufstehen mit Taste X.");
    }
    function standUp() {
      if (S.restingOn === "cart") { game.mineCart.leave(); return; }
      if (!S.resting || (restMove && restMove.leaving)) return;
      var to = standingPlace();
      var early = restMove ? Math.max(0, 1 - restMove.t / InselAdventure.PlayerAnimation.SIT_TIME) : 0;
      restMove = { t: early * InselAdventure.PlayerAnimation.STAND_TIME, leaving: true, asleep: restMove ? restMove.asleep : 0, fromX: S.px, fromZ: S.pz, fromY: S.py, x: to.x, z: to.z };
    }
    /** Where the player stands once up again; also what a saved game keeps. */
    function standingPlace() {
      if (!S.resting || S.restingOn !== "bed" && S.restingOn !== "mat" || !bed) return { x: S.px, z: S.pz };
      if (restMove && restMove.leaving) return { x: restMove.x, z: restMove.z };
      return besideBed(bed, bed.away, bed.from, function (spot) { return game.movement.wayIsClear(bed, spot, bed.y); });
    }

    return {
      get restMove() { return restMove; }, sitDownAt, sitInCart, stepResting, endResting, toggleRest, standUp, standingPlace
    };
  }

  InselAdventure.Resting = { create: create, besideBed: besideBed };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.Resting;
})(typeof window !== "undefined" ? window : globalThis);
