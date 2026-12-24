/**
 * Insel Adventure - ladders leaning on trees and ropes tied into their crowns.
 *
 * One piece of gear is kept independent of the tree model, because the forest
 * streams in and out: a ladder by its foot and the point it rests on, a rope
 * by the line it hangs on and the knot around the trunk. The book keeps one
 * entry per tree and kind; taking a piece down leaves a dated empty entry, so
 * that players who share a world agree on the latest state.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  /** Length of a ladder in metres, and how far its foot stands from the trunk. */
  var LADDER = 5.2, STAND = 1.25, KINDS = ["ladder", "rope"], LIMIT = 400;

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
      var end = Math.max(0, Math.min(1, (top - base.y) / trunk.height)), knot = trunk.axis(end), k = { x: knot.x, z: knot.z }, d;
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

  /** Models of the gear. */
  function models(THREE) {
    var wood = new THREE.MeshStandardMaterial({ color: 0x8b6239, roughness: 0.92 });
    var rung = new THREE.MeshStandardMaterial({ color: 0xa57a4a, roughness: 0.92 });
    var hemp = new THREE.MeshStandardMaterial({ color: 0xc0a468, roughness: 1 });
    var up = new THREE.Vector3(0, 1, 0);
    function pole(group, a, b, r0, r1, material) {
      var way = new THREE.Vector3().subVectors(b, a), mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, way.length(), 7), material);
      mesh.position.copy(a).addScaledVector(way, 0.5);
      mesh.quaternion.setFromUnitVectors(up, way.normalize());
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    function ring(group, at, radius, tube, axis) {
      var mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 5, 14), hemp);
      mesh.position.copy(at);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
      mesh.castShadow = true;
      group.add(mesh);
    }
    function ladder(at) {
      var g = new THREE.Group(), foot = new THREE.Vector3(at.x, at.y - 0.12, at.z), top = new THREE.Vector3(at.tx, at.ty, at.tz);
      var way = new THREE.Vector3().subVectors(top, foot).normalize(), side = new THREE.Vector3(-Math.sin(at.a), 0, Math.cos(at.a));
      top.addScaledVector(way, 0.35);
      var long = foot.distanceTo(top);
      function on(d, s) { return foot.clone().addScaledVector(way, d).addScaledVector(side, s); }
      [-1, 1].forEach(function (s) { pole(g, on(0, s * 0.29), on(long, s * 0.23), 0.042, 0.034, wood); });
      for (var d = 0.42; d < long - 0.1; d += 0.34) {
        var half = 0.29 - 0.06 * d / long;
        pole(g, on(d, -half - 0.06), on(d, half + 0.06), 0.022, 0.022, rung);
        /* Each rung is lashed on with cord. */
        [-1, 1].forEach(function (s) { ring(g, on(d, s * half), 0.043, 0.011, way); });
      }
      return g;
    }
    function rope(at, radius) {
      var g = new THREE.Group(), out = new THREE.Vector3(Math.cos(at.a), 0, Math.sin(at.a)), knot = new THREE.Vector3(at.tx, at.ty, at.tz);
      var hang = new THREE.Vector3(at.x, at.ty, at.z), r = Math.max(0.09, radius || Math.min(0.3, knot.distanceTo(hang))), k;
      for (k = 0; k < 3; k++) ring(g, knot.clone().setY(at.ty + (k - 1) * 0.055), r, 0.026, up);
      var from = knot.clone().addScaledVector(out, r), points = [from, from.clone().lerp(hang, 0.6).setY(at.ty - 0.03), hang.clone().setY(at.ty - 0.25)];
      for (var y = at.ty - 1.2; y > at.y + 0.6; y -= 1.4) points.push(new THREE.Vector3(at.x + Math.sin(y * 2.1) * 0.012, y, at.z + Math.cos(y * 1.7) * 0.012));
      points.push(new THREE.Vector3(at.x, at.y, at.z));
      var line = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 5, 0.021, 6), hemp);
      line.castShadow = true;
      g.add(line);
      /* Knots to stand on. */
      for (y = at.y + 0.35; y < at.ty - 0.7; y += 0.75) {
        var bead = new THREE.Mesh(new THREE.SphereGeometry(0.042, 7, 6), hemp);
        bead.position.set(at.x, y, at.z); bead.scale.y = 1.25;
        g.add(bead);
      }
      return g;
    }
    return { ladder: ladder, rope: rope };
  }

  TreeGear.GearBook = GearBook;
  TreeGear.models = models;
  InselAdventure.TreeGear = TreeGear;
  if (typeof module !== "undefined" && module.exports) module.exports = TreeGear;
})(typeof window !== "undefined" ? window : globalThis);
