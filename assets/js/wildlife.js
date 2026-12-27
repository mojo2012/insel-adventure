/**
 * Insel Adventure - the living animals.
 *
 * Fills the surroundings of the player with animals that fit the land and the
 * sea there, lets WildlifeRules decide what they do and moves their bones:
 * legs step where the ground is, heads go down to graze, sharks bend and
 * mantas beat their wings.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp, smooth = MathUtils.smooth, source = InselAdventure.SeededRandom.source;
  var Rules = InselAdventure.WildlifeRules;
  var ANIMALS = InselAdventure.GameData.animals, CELL = ANIMALS.onLand.square, SEA_CELL = ANIMALS.inSea.square, SHOW = 125, DROP = 165;

  /* ---------- Bones ---------- */
  var PHASE = { walk: [0.25, 0.75, 0, 0.5], run: [0.52, 0.62, 0, 0.12] };   // front left, front right, hind left, hind right

  /** Two-bone leg in the plane of travel: foot target relative to the hip. */
  function solveLeg(bones, rest, b, y, z) {
    var u = rest[b + 1], l = rest[b + 2], lu = Math.hypot(u.y, u.z), ll = Math.hypot(l.y, l.z), d = clamp(Math.hypot(y, z), Math.abs(lu - ll) + 0.01, (lu + ll) * 0.998);
    /* Bend to the side the bind pose bends. */
    var side = u.y * l.z - u.z * l.y > 0 ? 1 : -1, aim = Math.atan2(z, -y);
    var au = Math.acos(clamp((lu * lu + d * d - ll * ll) / (2 * lu * d), -1, 1)), al = Math.acos(clamp((lu * lu + ll * ll - d * d) / (2 * lu * ll), -1, 1));
    var upper = aim + au * side, lower = upper - (Math.PI - al) * side;
    var upper0 = Math.atan2(u.z, -u.y), lower0 = Math.atan2(l.z, -l.y);
    bones[b].rotation.x = -(upper - upper0);
    bones[b + 1].rotation.x = -((lower - lower0) - (upper - upper0));
    return -(lower - lower0);
  }

  function animateLand(a, dt, t, ground) {
    var m = a.model, bones = m.bones, rest = m.rest, spec = m.spec, gait = spec.gait, brain = a.brain, size = a.size, i;
    var speed = brain.speed / size, running = smooth(brain.rules.walk * 1.6, brain.rules.run * 0.6, brain.speed), moving = smooth(0.03, brain.rules.walk * 0.5, brain.speed);
    /* Horses have a trot between walk and gallop: diagonal pairs together. */
    var trotMix = gait.trot ? smooth(0.08, 0.38, running) * (1 - smooth(0.62, 0.92, running)) : 0;
    var stride = gait.trot ? (running < 0.5 ? mix(gait.walk, gait.trot, running * 2) : mix(gait.trot, gait.run, (running - 0.5) * 2)) : mix(gait.walk, gait.run, running);
    a.phase = (a.phase + dt * speed / stride) % 1;
    a.run = running; a.trot = trotMix;
    /* Head: down to the grass, further down to drink, up when alert. */
    var state = brain.state, down = state === "graze" ? 1 : state === "drink" ? 1.14 : 0, sit = spec.sits && (state === "rest" || state === "graze" && a.sitter) && moving < 0.1 ? 1 : 0;
    a.down += (down * (1 - sit) - a.down) * Math.min(1, dt * 2.2); a.sit += (sit - a.sit) * Math.min(1, dt * 3); a.up += ((state === "alert" ? 1 : 0) - a.up) * Math.min(1, dt * 6);
    var nibble = state === "drink" ? Math.sin(t * 2.2 + a.seed) * 0.018 : a.down * Math.sin(t * 5 + a.seed) * 0.05, look = a.up * 0.25 * Math.sin(t * 0.7 + a.seed) + (state === "rest" ? 0.5 * Math.sin(t * 0.33 + a.seed) : 0);
    /* Body follows the slope under its feet. */
    var fz = rest[1].z + rest[6].z + rest[0].z, sin = Math.sin(brain.heading), cos = Math.cos(brain.heading), reach = 0.42 * size * (spec.scales ? 0.6 : 1);
    var front = ground(brain.x + sin * reach, brain.z + cos * reach), back = ground(brain.x - sin * reach, brain.z - cos * reach), pitch = Math.atan2(back - front, reach * 2);
    a.pitch += (clamp(pitch, -0.7, 0.7) - a.pitch) * Math.min(1, dt * 8);
    var y = (front + back) / 2; a.y = a.y == null || Math.abs(a.y - y) > 2 ? y : a.y + (y - a.y) * Math.min(1, dt * 12);
    var turn = MathUtils.turn(a.heading, brain.heading); a.heading += turn * Math.min(1, dt * 8);
    m.root.position.set(brain.x, a.y, brain.z); m.root.rotation.set(a.pitch, a.heading, 0, "YXZ");

    var swing = Math.sin(a.phase * Math.PI * 2), bob = moving * (gait.bob * (1 + running * 3)) * Math.sin(a.phase * Math.PI * 4 - running * 1.2);
    var lean = running * 0.10 * Math.sin(a.phase * Math.PI * 2 + 0.6), sag = a.down * 0.02;
    bones[0].position.y = rest[0].y + bob - sag - a.sit * rest[0].y * 0.42; bones[0].rotation.x = lean - a.sit * 0.95 + running * 0.055 * Math.sin(a.phase * Math.PI * 2 - 0.8); bones[1].rotation.x = -lean * 1.4 + a.sit * 0.12 + a.down * 0.05;
    bones[0].rotation.y = spec.scales ? 0.16 * swing * moving : 0; bones[1].rotation.y = spec.scales ? -0.30 * swing * moving : clamp(turn, -0.4, 0.4) * 0.3;
    bones[2].rotation.x = a.down * gait.graze[0] + a.up * gait.alert + running * (0.25 + 0.11 * Math.sin(a.phase * Math.PI * 2 + 0.5)) + nibble + a.sit * 0.35 + moving * 0.04 * Math.sin(a.phase * Math.PI * 4); bones[3].rotation.x = a.down * gait.graze[1] - running * 0.25 + a.sit * 0.45 - a.up * gait.alert * 0.6;
    bones[2].rotation.y = look * 0.5; bones[3].rotation.y = look;
    if (spec.scales) { bones[4].rotation.y = 0.28 * Math.sin(a.phase * Math.PI * 2 - 1.2) * moving + a.curl; bones[5].rotation.y = 0.45 * Math.sin(a.phase * Math.PI * 2 - 2.4) * moving + a.curl; }
    else { bones[4].rotation.x = -running * 0.9 + 0.1 * Math.sin(t * 2.1 + a.seed) + a.sit * 0.8; bones[4].rotation.y = 0.35 * Math.sin(t * (state === "graze" ? 5.5 : 1.7) + a.seed) * (Math.sin(t * 0.6 + a.seed) > 0.2 ? 1 : 0.15); bones[5].rotation.x = -a.sit * 0.5; }

    /* Feet: planted during the stance, lifted in the swing. */
    var duty = mix(mix(0.64, 0.34, running), 0.5, trotMix), pull = bones[0].rotation.x, c0 = Math.cos(pull), s0 = Math.sin(pull);
    for (i = 0; i < 4; i++) {
      var hind = i > 1, b = 6 + i * 3, offset = mix(PHASE.walk[i], PHASE.run[i], running);
      if (gait.trotPhase) offset = mix(offset, gait.trotPhase[i], trotMix);
      var ph = (a.phase + offset) % 1, step, lift = 0, half = Math.min(stride * duty / 2, (rest[b + 1].length() + rest[b + 2].length()) * 0.72);
      if (ph < duty) step = half - ph / duty * half * 2;
      else { var f = (ph - duty) / (1 - duty); step = -half * Math.cos(f * Math.PI); lift = Math.sin(f * Math.PI) * gait.lift * (1 + running * 0.8); }
      var bindY = rest[b + 1].y + rest[b + 2].y, bindZ = rest[b + 1].z + rest[b + 2].z;
      /* Where the hip went with the body, seen from the foot on the ground. */
      var hy = rest[b].y + (hind ? 0 : rest[1].y), hz = rest[b].z + (hind ? 0 : rest[1].z), py = bones[0].position.y - rest[0].y + hy * c0 - hz * s0 - hy, pz = hy * s0 + hz * c0 - hz;
      var ty = bindY + lift * moving - py, tz = bindZ + step * moving - pz;
      if (!hind && a.sit > 0.01) { ty = mix(ty, bindY * 0.72, a.sit); tz = mix(tz, rest[b + 2].z + 0.17, a.sit); }
      var frame = pull + (hind ? 0 : bones[1].rotation.x), c = Math.cos(-frame), s = Math.sin(-frame);
      var foot = solveLeg(bones, rest, b, ty * c - tz * s, ty * s + tz * c);
      bones[b + 2].rotation.x = -foot - frame + (ph >= duty ? moving * 0.7 * Math.sin((ph - duty) / (1 - duty) * Math.PI) : 0);
    }
    return fz;
  }

  /** Falls on its side and stays there. */
  function lieDown(a, dt, ground) {
    var brain = a.brain, m = a.model, low = Math.min(1, a.fallen = (a.fallen || 0) + dt / 0.7), f = low * low * (3 - 2 * low), wide = a.kind === "iguana" ? 0 : a.kind === "boar" ? 0.17 : 0.15;
    /* Iguanas are flat enough to stay as they are. */
    m.root.position.set(brain.x, ground(brain.x, brain.z) + wide * a.size * f - (a.kind === "iguana" ? 0.03 * f : 0), brain.z);
    m.root.rotation.set(a.pitch * (1 - f), a.heading, (a.kind === "iguana" ? 0.25 : 1.45) * f, "YXZ");
    if (low < 1) for (var i = 2; i < 6; i++) m.bones[i].rotation.x += (0.15 - m.bones[i].rotation.x) * f;
  }

  function animateSea(a, dt, t) {
    var m = a.model, bones = m.bones, brain = a.brain, beat = brain.speed / brain.rules.speed, i, w;
    a.phase += dt * beat;
    m.root.position.set(brain.x, brain.y, brain.z);
    m.root.rotation.set(-brain.pitch, brain.heading, -brain.bank * (a.kind === "manta" ? 0.9 : 0.5), "YXZ");
    if (a.kind === "shark") for (i = 0; i < 5; i++) bones[i].rotation.y = (i ? 0.055 + i * 0.045 : 0.05) * Math.sin(a.phase * 4.6 - i * 0.95) + (i ? -brain.bank * 0.22 : 0);
    else if (a.kind === "manta") {
      w = a.phase * 1.7; var glide = smooth(-0.3, 0.4, Math.sin(t * 0.21 + a.seed));
      bones[0].position.y = -0.06 * Math.sin(w) * glide;
      bones[1].rotation.z = 0.08 + 0.36 * Math.sin(w) * glide; bones[2].rotation.z = 0.10 + 0.45 * Math.sin(w - 0.9) * glide; bones[3].rotation.z = -bones[1].rotation.z; bones[4].rotation.z = -bones[2].rotation.z;
    } else {
      w = a.phase * 2.1; var s = Math.sin(w), c = Math.cos(w);
      bones[1].rotation.set(0.25 * c, 0.24 * c - 0.05, 0.50 * s); bones[2].rotation.set(0.25 * c, -0.24 * c + 0.05, -0.50 * s);
      bones[3].rotation.y = 0.25 * Math.sin(w * 0.5); bones[4].rotation.y = 0.25 * Math.sin(w * 0.5); bones[5].rotation.x = 0.10 * Math.sin(t * 0.8 + a.seed); bones[5].rotation.y = -brain.bank * 0.5;
      m.body.position.y = 0.03 * s;
    }
  }

  /** Macaws: a loose group on a wide round over the trees. */
  function flyBird(a, dt, t, ground) {
    var f = a.flight, b = a.model.bones, s = a.seed;
    f.angle += dt * f.speed / f.radius;
    var r = f.radius + 7 * Math.sin(f.angle * 2.3 + f.shape), x = f.x + Math.cos(f.angle) * r + a.offset[0], z = f.z + Math.sin(f.angle) * r * 0.75 + a.offset[2];
    var high = Math.max(ground(x, z), 0) + f.height + 2.5 * Math.sin(f.angle * 3 + s) + a.offset[1];
    a.y = a.y == null ? high : a.y + clamp((high - a.y) * 0.5, -3, 3) * dt;
    var dx = x - (a.x == null ? x - 0.01 : a.x), dz = z - (a.z == null ? z : a.z), heading = Math.atan2(dx, dz), turn = Math.atan2(Math.sin(heading - (a.heading || heading)), Math.cos(heading - (a.heading || heading)));
    a.x = x; a.z = z; a.heading = heading;
    a.bank = mix(a.bank || 0, clamp(-turn / Math.max(dt, 0.001) * 0.7, -0.7, 0.7), Math.min(1, dt * 3));
    a.model.root.position.set(x, a.y, z); a.model.root.rotation.set(-clamp((high - a.y) * 0.1, -0.3, 0.3), heading, a.bank, "YXZ");
    var glide = smooth(0.55, 0.85, Math.sin(t * 0.55 + s)), w = t * 21 + s * 3, up = mix(Math.sin(w) * 0.75 + 0.12, 0.16, glide), tip = mix(Math.sin(w - 0.8) * 0.55, 0.05, glide);
    b[1].rotation.z = up; b[2].rotation.z = tip; b[3].rotation.z = -up; b[4].rotation.z = -tip;
    b[0].position.y = -Math.sin(w) * 0.02 * (1 - glide);
  }

  /* ---------- The whole ---------- */
  /**
   * o: { ground(x, z), depth(x, z), spot(x, z) -> { height, slope, shore,
   * forest, water, river, moisture }, passable(x, z, animal),
   * homes: [{ kind, x, z, count }], drinkSpot(home) -> { x, z, face } at
   * the bank or null, quality, sound(kind, distance), onSee(kind),
   * missing(key) animals taken from a herd }.
   */
  function create(THREE, o) {
    var low = o.quality === "low", models = InselAdventure.AnimalModels.create(THREE, { low: low, models: o.models }), group = new THREE.Group(), herds = {}, checked = 0, most = low ? 14 : 26, seenHorse = false;
    group.name = "wildlife";
    var env = { player: { x: 0, z: 0, y: 0, speed: 0, swimming: false }, depth: o.depth, passable: function (x, z, animal) { return o.passable(x, z, animal); } };

    var COATS = ANIMALS.horses.coats, MACAWS = ANIMALS.macaws;
    function between(range, roll) { return range[0] + roll * (range[1] - range[0]); }
    function spawn(key, kind, home, seed, count) {
      var random = source(seed), herd = { key: key, kind: kind, home: home, list: /** @type {any[]} */ ([]) }, rules = Rules.LAND[kind] || Rules.SEA[kind], many = rules ? rules.herd : MACAWS.count, n = count || many[0] + Math.floor(random() * (many[1] - many[0] + 1));
      if (o.missing) n -= o.missing(key);
      /* Horses only settle where they can reach the water to drink. Their
         shared anchor drifts slowly over the meadow, so the herd grazes
         together instead of scattering over the whole roam. */
      var anchor = home;
      if (kind === "horse") {
        var drink = o.drinkSpot ? o.drinkSpot(home) : null;
        if (!drink) { herds[key] = herd; return; }
        anchor = herd.anchor = { x: home.x, z: home.z, drink: drink };
        herd.drift = 10 + random() * 15;
      }
      var flight = kind === "macaw" ? { x: home.x, z: home.z, angle: random() * 6.28, radius: between(MACAWS.radius, random()), height: between(MACAWS.above, random()), speed: 9, shape: random() * 6 } : null;
      for (var i = 0; i < n; i++) {
        var male = i === 0 && (kind !== "deer" || random() < 0.7);
        var size = kind === "horse" ? (i === 0 ? 1.05 : i === n - 1 && n > 3 ? 0.64 : 0.93 + random() * 0.10)
          : (kind === "deer" ? (male ? 1.08 : 0.92) : 1) * (0.92 + random() * 0.16) * (i > 2 && !flight ? 0.68 : 1);
        var coat = null;
        if (kind === "horse") {
          var roll = random();
          for (var w = 0; w < COATS.length; w++) { if (roll < COATS[w][1]) { coat = COATS[w][0]; break; } roll -= COATS[w][1]; }
          coat = coat || "bay";
        }
        var a = { kind: kind, herd: key, seed: random() * 20, size: size, coat: coat, phase: random(), down: 0, up: 0, sit: 0, pitch: 0, curl: (random() - 0.5) * 0.4, sitter: random() < 0.55, model: models.make(kind, { size: size, male: male, coat: coat }) };
        if (flight) { a.flight = i ? { x: flight.x, z: flight.z, angle: flight.angle, radius: flight.radius, height: flight.height, speed: flight.speed, shape: flight.shape } : flight; a.offset = [(random() - 0.5) * 5, (random() - 0.5) * 2.5, (random() - 0.5) * 5]; }
        else a.brain = Rules.LAND[kind] ? new Rules.LandAnimal(kind, anchor, random) : new Rules.SeaAnimal(kind, home, random);
        if (a.brain && Rules.LAND[kind]) {
          for (var q = 0; q < 12 && !env.passable(a.brain.x, a.brain.z, a.brain); q++) { a.brain.x = home.x + (random() - 0.5) * 8; a.brain.z = home.z + (random() - 0.5) * 8; }
          a.heading = a.brain.heading;
          if (!env.passable(a.brain.x, a.brain.z, a.brain)) continue;
        }
        a.model.root.visible = false;
        group.add(a.model.root); herd.list.push(a);
      }
      herds[key] = herd;
    }
    function drop(key) {
      herds[key].list.forEach(function (a) { group.remove(a.model.root); a.model.mesh.skeleton.dispose(); });
      delete herds[key];
    }
    /** Homes around the player: fixed ones and those the land offers. */
    function populate(x, z, all) {
      var /** @type {any[]} */ wanted = [], i, k;
      o.homes.forEach(function (h, n) { if (Math.hypot(h.x - x, h.z - z) < SHOW) wanted.push(["home" + n, h.kind, h, n * 911 + 5, h.count]); });
      var ci = Math.floor(x / CELL), ck = Math.floor(z / CELL);
      for (i = ci - 1; i <= ci + 1; i++) for (k = ck - 1; k <= ck + 1; k++) {
        var seed = Math.imul(i + 4000, 73856093) ^ Math.imul(k + 4000, 19349663), random = source(seed), px = (i + 0.15 + random() * 0.7) * CELL, pz = (k + 0.15 + random() * 0.7) * CELL, roll = random();
        var spot = o.spot(px, pz), kind = Rules.inhabitant(spot, roll);
        /* The cell point decides for the other animals; a horse meadow
           counts by where the meadow itself lies, so a herd still comes
           when the player stands on it but far from the cell point. */
        var nearCell = Math.hypot(px - x, pz - z) <= SHOW;
        if (kind && nearCell) wanted.push(["l" + i + "," + k, kind, { x: px, z: pz }, seed]);
        var macaw = spot.forest > MACAWS.forest && spot.height > MACAWS.height[0] && spot.height < MACAWS.height[1] && random() < MACAWS.chance;
        if (macaw && nearCell) wanted.push(["b" + i + "," + k, "macaw", { x: px, z: pz }, seed + 7]);
        /* Horses: only on open meadows near a river. Several tries per
           cell, because the meadow is rarely where the cell point falls;
           with too few, most meadows stayed empty and nobody found a herd. */
        if (spot.river != null && spot.river < ANIMALS.horses.near && random() < ANIMALS.horses.chance) {
          for (var q = 0; q < 8; q++) {
            var hx = q ? (i + 0.12 + random() * 0.76) * CELL : px, hz = q ? (k + 0.12 + random() * 0.76) * CELL : pz;
            if (Math.hypot(hx - x, hz - z) > SHOW) continue;
            if (Rules.horseMeadow(q ? o.spot(hx, hz) : spot)) { wanted.push(["h" + i + "," + k, "horse", { x: hx, z: hz }, seed + 13]); break; }
          }
        }
      }
      ci = Math.floor(x / SEA_CELL); ck = Math.floor(z / SEA_CELL);
      for (i = ci - 1; i <= ci + 1; i++) for (k = ck - 1; k <= ck + 1; k++) {
        seed = Math.imul(i + 4000, 83492791) ^ Math.imul(k + 4000, 15485863); random = source(seed); px = (i + 0.2 + random() * 0.6) * SEA_CELL; pz = (k + 0.2 + random() * 0.6) * SEA_CELL; roll = random();
        var deep = o.depth(px, pz);
        if (deep < ANIMALS.inSea.depth || o.spot(px, pz).shore > 0 || Math.hypot(px - x, pz - z) > SHOW) continue;
        kind = Rules.seaInhabitant(deep, roll);
        if (kind) wanted.push(["s" + i + "," + k, kind, { x: px, z: pz }, seed]);
      }
      var count = 0;
      Object.keys(herds).forEach(function (key) {
        var h = herds[key], near = h.list.some(function (a) { return Math.hypot((a.brain || a).x - x, (a.brain || a).z - z) < DROP; });
        if (Math.hypot(h.home.x - x, h.home.z - z) > DROP && !near) drop(key); else count += h.list.length;
      });
      /* A horse meadow fills first; the rest follows a tick later. */
      wanted.sort(function (a, b) { return +(b[1] === "horse") - +(a[1] === "horse"); });
      for (i = 0; i < wanted.length; i++) {
        /* A horse herd comes even when the meadow is already full of
           other animals - otherwise the cap kept exactly the herds
           away that the player came to the meadow for. */
        if (herds[wanted[i][0]] || count >= most && wanted[i][1] !== "horse") continue;
        spawn(wanted[i][0], wanted[i][1], wanted[i][2], wanted[i][3], wanted[i][4]); count += herds[wanted[i][0]].list.length;
        /* One herd at a time keeps the frame rate even. */
        if (!all) break;
      }
    }

    var api = {
      group: group, herds: herds,
      list: function () { return Object.keys(herds).reduce(function (l, k) { return l.concat(herds[k].list); }, []); },
      /** Sculpts all kinds while the game loads. */
      prepare: function () { ["deer", "boar", "monkey", "iguana", "horse", "shark", "manta", "turtle", "macaw"].forEach(function (k) { models.build(k); }); },
      /** One animal of every kind, in no herd: to prepare the graphics. */
      samples: function () { return ["deer", "boar", "monkey", "iguana", "horse", "shark", "manta", "turtle", "macaw"].map(function (k) { return models.make(k, { male: true }).root; }); },
      populate: populate,
      /** An animal dies; it stays where it is until it is removed. */
      fell: function (a) { a.dead = true; a.brain.speed = 0; if (o.sound) o.sound(a.kind + "Alarm", 0); },
      remove: function (a) {
        var list = herds[a.herd] && herds[a.herd].list, i = list ? list.indexOf(a) : -1;
        if (i < 0) return;
        list.splice(i, 1); group.remove(a.model.root); a.model.mesh.skeleton.dispose();
      },
      /** Everything on land within r of a point runs from there, with its herd. */
      scare: function (x, z, r) {
        Object.keys(herds).forEach(function (key) {
          var list = herds[key].list.filter(function (a) { return Rules.LAND[a.kind] && !a.dead; });
          if (list.some(function (a) { return Math.hypot(a.brain.x - x, a.brain.z - z) < r; })) list.forEach(function (a) { a.brain.startle({ x: x, z: z }); });
        });
      },
      reset: function () { Object.keys(herds).forEach(drop); checked = 0; seenHorse = false; },
      /** player: { x, y, z, speed, swimming } */
      update: function (dt, t, player) {
        dt = Math.min(dt, 0.1);
        Object.assign(env.player, player);
        checked -= dt;
        if (checked <= 0) { checked = 0.7; populate(player.x, player.z, false); }
        Object.keys(herds).forEach(function (key) {
          var herd = herds[key], /** @type {any} */ scared = null;
          if (herd.kind === "horse" && herd.list.length) {
            /* One goes to drink, the herd follows, each a moment later. */
            var thirsty = herd.list.some(function (a) { return a.brain.state === "drinkWalk" || a.brain.state === "drink"; });
            if (thirsty) herd.list.forEach(function (a, i) {
              if (a.brain.state === "graze" || a.brain.state === "rest" || a.brain.state === "walk")
                a.brain.thirst = Math.min(a.brain.thirst, 0.4 + i * 1.3);
            });
            /* The grazing anchor drifts over the meadow, never off it. */
            herd.drift -= dt;
            if (herd.drift <= 0) {
              var rnd = herd.list[0].brain.random;
              herd.drift = 20 + rnd() * 25;
              for (var q = 0; q < 6; q++) {
                var gx = herd.home.x + (rnd() - 0.5) * 44, gz = herd.home.z + (rnd() - 0.5) * 44;
                if (Rules.horseMeadow(o.spot(gx, gz)) && env.passable(gx, gz, herd.list[0].brain)) { herd.anchorGoal = { x: gx, z: gz }; break; }
              }
            }
            if (herd.anchorGoal) {
              herd.anchor.x += (herd.anchorGoal.x - herd.anchor.x) * Math.min(1, dt * 0.03);
              herd.anchor.z += (herd.anchorGoal.z - herd.anchor.z) * Math.min(1, dt * 0.03);
            }
          }
          herd.list.forEach(function (a) {
            var at = a.brain || a, d = Math.hypot(at.x - player.x, at.z - player.z);
            if (a.dead) { a.model.root.visible = d < SHOW; if (a.model.root.visible) lieDown(a, dt, o.ground); a.model.mesh.castShadow = d < 60; return; }
            if (a.flight) { flyBird(a, dt, t, o.ground); a.model.root.visible = true; }
            else {
              if (Rules.LAND[a.kind]) { a.brain.y = a.y; if (a.brain.step(dt, env)) scared = a; } else a.brain.step(dt, env);
              a.model.root.visible = d < SHOW + 15;
              if (!a.model.root.visible) return;
              /* Far away every other frame is enough. */
              a.wait = (a.wait || 0) + dt;
              if (d > 60 && (a.skip = !a.skip)) return;
              if (Rules.LAND[a.kind]) animateLand(a, a.wait, t, o.ground); else animateSea(a, a.wait, t);
              a.wait = 0;
            }
            a.model.mesh.castShadow = d < 60;
            a.model.look(d);
            if (a.kind === "horse") {
              if (!seenHorse && d < 65) { seenHorse = true; if (o.onSee) o.onSee("horse"); }
              /* Hoofbeats: loud in the gallop, soft at walk and trot. */
              var beat = Math.floor(a.phase * 2);
              if (o.sound && a.brain.speed > 1 && beat !== a.hoofBeat && (a.brain.state === "flee" ? d < 55 : d < 20)) o.sound("hoof", d);
              a.hoofBeat = beat;
            }
            if (o.sound && (a.call = (a.call == null ? a.seed : a.call) - dt) < 0) { a.call = 9 + (a.seed * 7.7 + t) % 22; o.sound(a.kind, d); }
          });
          /* One runs, all run. */
          if (scared) { herd.list.forEach(function (a) { if (a !== scared && !a.dead) a.brain.startle(player); }); if (o.sound) o.sound(herd.kind + "Alarm", Math.hypot(scared.brain.x - player.x, scared.brain.z - player.z)); }
        });
      }
    };
    return api;
  }

  InselAdventure.Wildlife = { create: create, poseLand: animateLand, poseSea: animateSea };
})(typeof window !== "undefined" ? window : globalThis);
