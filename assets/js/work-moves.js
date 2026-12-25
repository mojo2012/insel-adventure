/**
 * Insel Adventure - the movements of work: begin, hit, repeat while E is held.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(game) {
    var {
      terrain, S, parts, sfx, closeOtherDialogs, dialogsChanged, refreshRail, crafting, buildMenu, stopPlacing, hunting, findOpen, interact
    } = game;
    var $ = function (id) { return document.getElementById(id); };

    /* ================= Work movements =================
       beginAction walks the player to the target, turns to it and plays a
       movement of player-animation.js; onImpact runs when the tool or hand does
       its work. target: { x, z, r radius, height above the feet, stay }. */
    var MOVES = InselAdventure.PlayerAnimation.ACTIONS;
    var playerAction = null;
    function beginAction(type, target, onImpact) {
      if (MOVES[type].upper) {
        if (playerAction && !MOVES[playerAction.type].upper) return;
        playerAction = { type: type, t: 0, left: S.tools.equipped !== "hand", done: true };
        return;
      }
      game.resting.endResting();
      if (game.input && game.input.stance && game.input.stance.want === 2) game.input.stance.set(1);   // nobody works lying down
      var reach = InselAdventure.PlayerAnimation.reachFor(type, target && target.r || 0);
      playerAction = {
        type: type, t: 0, target: target, reach: reach, onImpact: onImpact, done: false, again: false,
        walk: target && !target.stay ? 2.2 : 0, turned: 0, stuck: 0, distance: reach.distance,
        height: target && target.height, hitX: target ? target.x : S.px, hitZ: target ? target.z : S.pz
      };
    }
    /** A movement that has to be finished first; asks for one more of the kind. */
    function actionBusy() {
      if (!playerAction || MOVES[playerAction.type].upper) return false;
      if (playerAction.type === "build") { playerAction = null; return false; }
      if (playerAction.done) playerAction.again = true;
      return true;
    }
    /* Holding E (touch button, gamepad A) repeats the work it started -
       sawing, chopping, hammering, gathering - once the running movement
       is free again, while the same kind of target stays in reach with
       the same tool. Release, tool switch, dialog and walking stop it;
       a denied repeat (exhausted, target gone) latches off until the
       next press, so stamina and target checks stay the actions' own.
       The bow keeps its hold-draw and never repeats. See hold-action.js. */
    var holdState = InselAdventure.HoldAction.create();
    function holdPress(source) { InselAdventure.HoldAction.press(holdState, source); }
    function holdRelease(source) { InselAdventure.HoldAction.release(holdState, source); }
    /** After a fresh press: remember repeatable work, latch the rest off. */
    function armHold() {
      InselAdventure.HoldAction.arm(holdState,
        playerAction && playerAction.kind, S.tools.equipped);
    }
    function stepHoldAction(wanting) {
      if (!holdState.latched) return;
      var blocked = S.mode !== "playing" || S.sleeping || !!game.climbing.climb || S.resting ||
        document.body.classList.contains("dialogOpen") || game.menus.choiceMenuOpen() ||
        !!game.storage.openCabinet || findOpen() || wanting ||
        hunting.bowDrawing();
      if (blocked || S.tools.equipped !== holdState.tool) {
        InselAdventure.HoldAction.stop(holdState);
        return;
      }
      if (playerAction) {
        var move = MOVES[playerAction.type];
        /* The movement's own pace is the cooldown: chain at its free
           point, exactly like tapping E again would. */
        if (move.upper || playerAction.type === "build" ||
            !playerAction.done || playerAction.t < move.free) return;
        playerAction = null;
        game.prompt.nearestInteract();
      }
      if (!InselAdventure.HoldAction.canRepeat(holdState, {
        kind: S.nearAction && S.nearAction.kind, tool: S.tools.equipped,
        busy: false, blocked: false
      })) { InselAdventure.HoldAction.stop(holdState); return; }
      var kind = holdState.kind;
      interact();
      /* Denied (stamina, target spent) or turned into something else:
         stop instead of retrying every frame. */
      if (!playerAction || playerAction.kind !== kind) InselAdventure.HoldAction.stop(holdState);
    }
    /** Advances the movement; wanting: the player wants to walk. */
    function stepAction(dt, wanting) {
      var a = playerAction;
      if (!a) return;
      var move = MOVES[a.type];
      if (S.swimming || (!S.grounded && !move.upper) || (wanting && !move.upper && a.t >= move.free) ||
          (wanting && a.walk > 0 && a.t === 0)) { playerAction = null; return; }
      if (a.target) {
        var dx = a.target.x - S.px, dz = a.target.z - S.pz, d = Math.hypot(dx, dz) || 1, need = a.reach.distance;
        var walking = a.walk > 0 && Math.abs(d - need) > (a.reach.slack || 0.10);
        var face = Math.atan2(dx, dz) - (walking && d > need ? 0 : a.reach.turn), diff = InselAdventure.MathUtils.turn(S.face, face);
        if (d > 0.05) S.face += diff * Math.min(1, dt * 9);
        if (walking) {
          /* Step up to it (or back), but not longer than it can take. */
          var step = Math.min(Math.abs(d - need), 2.6 * dt) * (d > need ? 1 : -1);
          var at = game.movement.movePlayer(S.px + dx / d * step, S.pz + dz / d * step, dt), gone = Math.hypot(at.x - S.px, at.z - S.pz);
          a.stuck = gone < Math.abs(step) * 0.35 ? a.stuck + dt : 0;
          if (Math.abs(terrain.slopeAt(at.x, at.z)) < 1.6) { S.px = at.x; S.pz = at.z; } else a.stuck = 1;
          S.speedNow = 2.0;
          a.walk -= dt;
          if (a.stuck > 0.15) a.walk = 0;
          return;
        }
        a.walk = 0;
        a.turned += dt;
        if (Math.abs(diff) > 0.35 && a.turned < 0.5) return;
        a.distance = d - (a.target.r || 0);
        /* Point the tool or hand meets the target. */
        var near = (a.target.r || 0) * 0.95, side = a.type === "chop" ? a.reach.turn : 0;
        a.hitX = a.target.x - Math.sin(face + side + side * 0.9) * near; a.hitZ = a.target.z - Math.cos(face + side + side * 0.9) * near;
      }
      a.t += dt;
      if (!a.done && a.t >= move.impact) {
        a.done = true;
        if (a.type === "build") sfx.hammer();
        if (a.onImpact) a.onImpact();
      }
      if (playerAction !== a) return;
      if (a.type === "build" && a.t >= 0.6 && (crafting.activeBuild || parts.job)) { a.t -= 0.6; a.done = false; }
      else if (a.again && a.t >= move.free) { playerAction = null; game.prompt.nearestInteract(); if (S.nearAction && S.nearAction.kind === a.kind) interact(); }
      else if (a.t >= move.duration) playerAction = null;
    }
    function toggleBuild(force) {
      S.buildOpen = force != null ? force : !S.buildOpen;
      if (S.buildOpen) {
        closeOtherDialogs("build");
        stopPlacing();
        if (buildMenu.buildTab === "tools" && S.tools.equipped === "hammer") buildMenu.buildTab = "parts";
      }
      $("buildPanel").classList.toggle("open", S.buildOpen);
      dialogsChanged();
      if (S.buildOpen) buildMenu.refreshBuildPanel(true);
      refreshRail();
    }

    return {
      MOVES, get playerAction() { return playerAction; }, set playerAction(value) { playerAction = value; }, beginAction, actionBusy, holdState,
      holdPress, holdRelease, armHold, stepHoldAction, stepAction, toggleBuild
    };
  }

  InselAdventure.WorkMoves = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.WorkMoves;
})(typeof window !== "undefined" ? window : globalThis);
