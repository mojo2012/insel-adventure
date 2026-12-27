/**
 * Insel Adventure - ladders leaning on trees and rocks, ropes tied into crowns.
 *
 * One piece of gear is kept independent of the tree model, because the forest
 * streams in and out: a ladder by its foot and the point it rests on, a rope
 * by the line it hangs on and the knot around the trunk. The book keeps one
 * entry per tree and kind; taking a piece down leaves a dated empty entry, so
 * that players who share a world agree on the latest state.
 *
 * On a rock face one ladder may stand on top of another. Each is an entry of
 * its own ("w" and its foot); LadderWay strings them together for climbing.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  /** Length of a ladder in metres, and how far its foot stands from the trunk. */
  var LADDER = 5.2, STAND = 1.25, KINDS = ["ladder", "rope"], LIMIT = 400;
  /* The knotted piece of a rope: height of its knot, and of the piece. */
  var KNOT_AT = 0.35, KNOT_EVERY = 0.75;

  var TreeGear = {
    LADDER: LADDER, KINDS: KINDS,
    /**
     * Where a ladder stands: trunk as in climbing.js, a the side it leans on.
     * Returns { a, x, y, z, tx, ty, tz } or null where the foot finds no hold.
     */
    ladderAt: function (trunk, a, ground) {
      var foot = trunk.axis(0), base = { x: foot.x, y: foot.y, z: foot.z }, c = Math.cos(a), s = Math.sin(a);
      var d = trunk.radius(0) + STAND, x = base.x + c * d, z = base.z + s * d, y = ground(x, z);
      if (Math.abs(y - ground(base.x, base.z)) > 1.3) return null;
      var high = Math.min(Math.sqrt(LADDER * LADDER - STAND * STAND) + y - 0.25, base.y + trunk.height * 0.94);
      var t = (high - base.y) / trunk.height, p = trunk.axis(t), r = trunk.radius(t) + 0.05;
      return high - y < 1.4 ? null : { a: a, x: x, y: y, z: z, tx: p.x + c * r, ty: high, tz: p.z + s * r };
    },
    /**
     * A rope from the crown (top: height of the knot) to just above the ground.
     * It hangs straight down, outside the widest part of the trunk it passes:
     * on side a, or under the lean of a crooked trunk if a would be far off.
     * Returns { a, x, y, z, tx, ty, tz }: the lower end and the knot's centre.
     */
    ropeAt: function (trunk, a, top, ground) {
      var foot = trunk.axis(0), base = { x: foot.x, y: foot.y, z: foot.z }, c = Math.cos(a), s = Math.sin(a);
      var end = Math.max(0, Math.min(1, (top - base.y) / trunk.height)), knot = trunk.axis(end), k = { x: knot.x, z: knot.z }, d = 0;
      function clear() {
        d = 0;
        for (var i = 0; i <= 12; i++) {
          var t = end * i / 12, p = trunk.axis(t);
          d = Math.max(d, (p.x - k.x) * c + (p.z - k.z) * s + trunk.radius(t) + 0.05);
        }
      }
      clear();
      if (d > trunk.radius(0) + 0.6) { a = Math.atan2(k.z - base.z, k.x - base.x); c = Math.cos(a); s = Math.sin(a); clear(); }
      var x = k.x + c * d, z = k.z + s * d;
      return { a: a, x: x, y: ground(x, z) + 0.15, z: z, tx: k.x, ty: top, tz: k.z };
    }
  };

  function finite(list) { return list.every(function (n) { return typeof n === "number" && isFinite(n); }); }
  function round(n) { return Math.round(n * 1000) / 1000; }

  function same(foot, top) { return Math.hypot(foot.x - top.tx, foot.y - top.ty, foot.z - top.tz) < 0.05; }

  /**
   * A ladder on a rock face. wall: where the climb starts (see climbing.js,
   * it is not changed); below: the ladder this one stands on, or null.
   * Returns { a, x, y, z, tx, ty, tz } or null where it finds no hold.
   */
  TreeGear.ladderOnRock = function (wall, ground, below) {
    var w = Object.assign(Object.create(Object.getPrototypeOf(wall)), wall), hands = w.drops ? 0.9 : 0;
    function here() { var p = w.at(); return { x: p.x, y: p.y + hands, z: p.z, nx: p.nx, nz: p.nz }; }
    var p = here(), start = below ? { x: below.tx, y: below.ty, z: below.tz } : { x: p.x, y: p.y - hands, z: p.z }, points = [p], n = { x: p.nx, z: p.nz };
    for (var i = 0; i < 80; i++) {
      var end = w.move(0.12, 0);
      p = here(); points.push(p);
      if (end === "top" || Math.hypot(p.x - start.x, p.y - start.y, p.z - start.z) > LADDER - 0.25) break;
    }
    /* A slope is followed the way it runs, a wall square to its face. */
    var run = Math.hypot(start.x - p.x, start.z - p.z);
    if (!w.drops && run > 0.5) n = { x: (start.x - p.x) / run, z: (start.z - p.z) / run };
    var foot = start, rise = p.y - start.y;
    if (!below) {
      var off = Math.max(0.1, STAND * Math.min(1, rise / LADDER) - run);
      foot = { x: start.x + n.x * off, y: 0, z: start.z + n.z * off };
      foot.y = ground(foot.x, foot.z);
      if (Math.abs(foot.y - start.y) > 1.6) return null;
    }
    var top = { x: p.x + n.x * 0.06, y: p.y, z: p.z + n.z * 0.06 }, bulge = 0;
    if (top.y - foot.y < (below ? 0.8 : 1.4)) return null;
    points.forEach(function (q) {
      var k = (q.y - foot.y) / (top.y - foot.y);
      if (k > 0.15) bulge = Math.max(bulge, ((q.x - mix(foot.x, top.x, k)) * n.x + (q.z - mix(foot.z, top.z, k)) * n.z + 0.05) / k);
    });
    bulge = Math.min(bulge, 1.2);
    return { a: Math.atan2(n.z, n.x), x: foot.x, y: foot.y, z: foot.z, tx: top.x + n.x * bulge, ty: top.y, tz: top.z + n.z * bulge };
  };
  function mix(a, b, t) { return a + (b - a) * t; }

  /**
   * Ladders standing on one another as a surface to climb (see climbing.js).
   * wall: the rock at the upper end, or null; its edge is the way off.
   */
  class LadderWay {
    constructor(entries, wall) {
      this.entries = entries; this.wall = wall; this.ladder = true; this.drops = true;
      this.parts = entries.map(function (e) { return e.at; });
      this.y = this.parts[0].y;
    }
    get last() { return this.parts[this.parts.length - 1]; }
    get leadsUp() { return !!this.wall && this.wall.atTop; }
    get top() { return this.last.ty - (this.leadsUp ? 0.4 : 1.1); }
    /** At the upper end, where the rock goes on. */
    get perched() { return !this.leadsUp && this.y >= this.top - 0.02; }
    floor() { return this.parts[0].y; }
    at() {
      var y = this.y + 0.1, p = this.parts.filter(function (q) { return q.y <= y; }).pop() || this.parts[0], k = Math.min(1, Math.max(0, (y - p.y) / (p.ty - p.y)));
      return { x: mix(p.x, p.tx, k), y: this.y, z: mix(p.z, p.tz, k), nx: Math.cos(p.a), nz: Math.sin(p.a),
        lean: Math.atan2((p.x - p.tx) * Math.cos(p.a) + (p.z - p.tz) * Math.sin(p.a), p.ty - p.y), safe: true, grip: 1, kind: "ladder", radius: 0 };
    }
    move(up) {
      this.y += up;
      if (this.y >= this.top) { this.y = this.top; return up > 0 && this.leadsUp ? "top" : null; }
      if (this.y > this.floor()) return null;
      this.y = this.floor();
      return up < 0 ? "bottom" : null;
    }
    exit(end) {
      if (end === "top") return this.wall.exit("top");
      var p = this.parts[0];
      return { x: p.x + Math.cos(p.a) * 0.55, y: p.y, z: p.z + Math.sin(p.a) * 0.55 };
    }
    /**
     * The ladders within reach of someone, or null: at the foot, or at the
     * upper edge if they lead there. entries: rock ladders of the book;
     * wallAt(at): the rock at the upper end of a ladder.
     */
    static find(entries, wallAt, x, y, z) {
      for (var i = 0; i < entries.length; i++) {
        var at = entries[i].at;
        if (entries.some(function (e) { return same(at, e.at); })) continue;
        var chain = [entries[i]], next = entries[i];
        while (next && chain.length < 40) {
          next = entries.filter(function (e) { return same(e.at, chain[chain.length - 1].at); })[0];
          if (next) chain.push(next);
        }
        var foot = Math.hypot(at.x - x, at.z - z) < 1.7 && Math.abs(at.y - y) < 1.4, last = chain[chain.length - 1].at;
        if (foot) return { surface: new LadderWay(chain, wallAt(last)), down: false, safe: true };
        if (Math.hypot(last.tx - x, last.tz - z) > 2.4 || Math.abs(last.ty - y) > 2.2) continue;
        var way = new LadderWay(chain, wallAt(last));
        if (!way.leadsUp) continue;
        way.y = way.top - 0.1;
        return { surface: way, down: true, safe: true };
      }
      return null;
    }
  }
  TreeGear.LadderWay = LadderWay;

  /** Everything put up on trees, by tree key ("r12", "s-4,7,3", "p10.2,-4"). */
  class GearBook {
    /** changed(id, piece or null) is told about every piece that comes or goes. */
    constructor(changed) { this.entries = new Map(); this.changed = changed || function () {}; }
    get(tree, kind) {
      var e = this.entries.get(kind + ":" + tree);
      return e && e.at ? e.at : null;
    }
    /** Both pieces on a tree, for climbing: { ladder, rope } or null. */
    on(tree) {
      var ladder = this.get(tree, "ladder"), rope = this.get(tree, "rope");
      return ladder || rope ? { ladder: ladder, rope: rope } : null;
    }
    set(tree, kind, at, hour) {
      var id = kind + ":" + tree, old = this.entries.get(id);
      /* Always later than what it replaces, even within the same moment. */
      this.write(id, { tree: tree, kind: kind, at: at, hour: round(old ? Math.max(hour, old.hour + 0.002) : hour) });
    }
    write(id, entry) {
      var old = this.entries.get(id);
      this.entries.set(id, entry);
      if (old && old.at || entry.at) this.changed(id, entry);
    }
    pieces() { return Array.from(this.entries.values()).filter(function (e) { return e.at; }); }
    serialize() {
      return Array.from(this.entries.values()).map(function (e) {
        var a = e.at;
        return [e.tree, KINDS.indexOf(e.kind), e.hour].concat(a ? [a.a, a.x, a.y, a.z, a.tx, a.ty, a.tz].map(round) : []);
      });
    }
    /** Take over entries that are newer than one's own. */
    merge(list) {
      var self = this;
      if (!Array.isArray(list)) return;
      list.slice(0, LIMIT).forEach(function (e) {
        if (!Array.isArray(e) || typeof e[0] !== "string" || e[0].length > 60 || !KINDS[e[1]] || !finite([e[2]])) return;
        if (e.length !== 3 && (e.length !== 10 || !finite(e.slice(3)))) return;
        var id = KINDS[e[1]] + ":" + e[0], old = self.entries.get(id);
        if (old && old.hour >= e[2]) return;
        self.write(id, { tree: e[0], kind: KINDS[e[1]], hour: e[2], at: e.length === 3 ? null
          : { a: e[3], x: e[4], y: e[5], z: e[6], tx: e[7], ty: e[8], tz: e[9] } });
      });
    }
    clear() {
      var self = this, old = this.entries;
      this.entries = new Map();
      old.forEach(function (e, id) { if (e.at) self.changed(id, { tree: e.tree, kind: e.kind, at: null }); });
    }
  }

  /**
   * Puts ladders and ropes together from their pieces (assets/models/parts), each kind
   * of piece as one instanced mesh; what is no longer needed: dispose(group).
   */
  function models(THREE, store) {
    var ladderParts = store.shapes("parts/ladder"), ropeParts = store.shapes("parts/rope");
    var material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), up = new THREE.Vector3(0, 1, 0);
    function drawn(group, shape, matrices) {
      var mesh = new THREE.InstancedMesh(shape, material, matrices.length);
      matrices.forEach(function (matrix, i) { mesh.setMatrixAt(i, matrix); });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
    /** A piece of one metre along y, stretched from a to b. */
    function stretched(a, b) {
      var way = new THREE.Vector3().subVectors(b, a), long = way.length();
      return new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(up, way.normalize()), new THREE.Vector3(1, long, 1));
    }
    function ladder(at) {
      var g = new THREE.Group(), foot = new THREE.Vector3(at.x, at.y - 0.12, at.z), top = new THREE.Vector3(at.tx, at.ty, at.tz);
      var way = new THREE.Vector3().subVectors(top, foot).normalize(), side = new THREE.Vector3(-Math.sin(at.a), 0, Math.cos(at.a));
      top.addScaledVector(way, 0.35);
      var long = foot.distanceTo(top), rungs = [], front = new THREE.Vector3().crossVectors(side, way);
      function on(d, s) { return foot.clone().addScaledVector(way, d).addScaledVector(side, s); }
      drawn(g, ladderParts.pole, [-1, 1].map(function (s) { return stretched(on(0, s * 0.29), on(long, s * 0.23)); }));
      for (var d = 0.42; d < long - 0.1; d += 0.34) {
        /* The lashings of the piece are 0.26 from its middle; the poles draw together towards the top. */
        rungs.push(new THREE.Matrix4().makeBasis(side, way, front).scale(new THREE.Vector3((0.29 - 0.06 * d / long) / 0.26, 1, 1)).setPosition(on(d, 0)));
      }
      drawn(g, ladderParts.rung, rungs);
      return g;
    }
    function rope(at, radius) {
      var g = new THREE.Group(), out = new THREE.Vector3(Math.cos(at.a), 0, Math.sin(at.a)), knot = new THREE.Vector3(at.tx, at.ty, at.tz);
      var hang = new THREE.Vector3(at.x, at.ty, at.z), r = Math.max(0.09, radius || Math.min(0.3, knot.distanceTo(hang)));
      drawn(g, ropeParts.wrap, [-1, 0, 1].map(function (k) {
        return new THREE.Matrix4().makeScale(r, 1, r).setPosition(knot.x, at.ty + k * 0.055, knot.z);
      }));
      /* From below in pieces with a knot to stand on, the rest is plain and bends to the trunk. */
      var knotted = [], y = at.y;
      for (; y + KNOT_AT < at.ty - 0.7; y += KNOT_EVERY) knotted.push(new THREE.Matrix4().makeTranslation(at.x, y, at.z));
      if (knotted.length) drawn(g, ropeParts.knotted, knotted);
      var from = knot.clone().addScaledVector(out, r), end = new THREE.Vector3(at.x, y, at.z);
      var line = new THREE.CatmullRomCurve3([from, from.clone().lerp(hang, 0.6).setY(at.ty - 0.03), hang.clone().setY(at.ty - 0.25), end]).getPoints(15);
      drawn(g, ropeParts.line, line.slice(1).map(function (p, i) { return stretched(line[i], p); }));
      return g;
    }
    /* The shapes are shared; only the list of places belongs to a group. */
    function dispose(group) { group.children.forEach(function (mesh) { mesh.dispose(); }); }
    return { ladder: ladder, rope: rope, dispose: dispose };
  }

  TreeGear.GearBook = GearBook;
  TreeGear.models = models;
  InselAdventure.TreeGear = TreeGear;
  if (typeof module !== "undefined" && module.exports) module.exports = TreeGear;
})(typeof window !== "undefined" ? window : globalThis);
