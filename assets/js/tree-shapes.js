/**
 * Insel Adventure - textures and geometry of trunks, limbs, crowns, fruit and bushes.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(THREE, game) {
    var {
      lerp, nature
    } = game;

    /* ================= Trees: textures and geometry =================
       Bark, leaves, pine needles and palm fronds are procedurally painted and applied to deformed geometry. All parts are unit geometries and instanced; canopies sit exactly on trunk ends. */
    var treeTex = {
      bark: nature.bark.map,
      palmBark: nature.palmBark.map
    };

    /* Average normals at identical positions so seams have no visible edge. */
    function smoothNormals(geo) {
      geo.computeVertexNormals();
      var pos = geo.attributes.position, nor = geo.attributes.normal;
      var map = {}, i, key;
      for (i = 0; i < pos.count; i++) {
        key = Math.round(pos.getX(i) * 1e4) + "," + Math.round(pos.getY(i) * 1e4) + "," + Math.round(pos.getZ(i) * 1e4);
        (map[key] = map[key] || []).push(i);
      }
      Object.keys(map).forEach(function (k) {
        var list = map[k];
        if (list.length < 2) return;
        var x = 0, y = 0, z = 0;
        list.forEach(function (j) { x += nor.getX(j); y += nor.getY(j); z += nor.getZ(j); });
        var l = Math.hypot(x, y, z) || 1;
        list.forEach(function (j) { nor.setXYZ(j, x / l, y / l, z / l); });
      });
      nor.needsUpdate = true;
      return geo;
    }
    /* Trunk shapes: radii at tip and base, root flare, sideways bend of the tip,
       ribs. Unit height, base at y = 0. */
    var TRUNK_SHAPES = {
      trunk: { top: 0.082, base: 0.190, flare: 0.42, bend: 0.06, ridge: 0.06, roots: 0.85 },
      pineTrunk: { top: 0.090, base: 0.185, flare: 0.36, bend: 0.06, ridge: 0.03, roots: 0.55 },
      palmTrunk: { top: 0.078, base: 0.112, flare: 0.75, bend: 0.85, ridge: 0.03, palm: true },
      birchTrunk: { top: 0.050, base: 0.235, flare: 0.34, bend: 0.06, ridge: 0.025, roots: 0.45 },
      birchBranch: { top: 0.007, base: 0.052, flare: 0.35, bend: 0.20, ridge: 0.03 },
      branch: { top: 0.022, base: 0.072, flare: 0.3, bend: 0.16, ridge: 0.10 }
    };
    /* Sideways offset of the trunk axis. Palms lean out low and then grow
       upright; other trunks curve toward the tip. */
    function trunkBend(shape, y) {
      return shape.bend * (shape.palm ? y * (1.75 - 0.75 * y) : y * y);
    }
    /* Trunk/branch between two heights (fractions of the whole). A felled tree's
       stump and trunk are pieces of exactly the shape that stood there.
       rings: their number, or their heights (0..1) from the bottom up. */
    function trunkPiece(shape, y0, y1, radial, rings) {
      var segs = rings.length ? rings.length - 1 : rings;
      var g = new THREE.CylinderGeometry(1, 1, 1, radial, segs, true);
      g.translate(0, 0.5, 0);
      var p = g.attributes.position, uv = g.attributes.uv;
      for (var i = 0; i < p.count; i++) {
        var x = p.getX(i), at = p.getY(i), y = lerp(y0, y1, rings.length ? rings[Math.round(at * segs)] : at), z = p.getZ(i), ang = Math.atan2(z, x);
        var f = trunkRadius(shape, y) + lerp(shape.base, shape.top, y) *
          (shape.ridge * Math.sin(ang * 5 + y * 3.1) + shape.ridge * 0.6 * Math.sin(ang * 9 - y * 5.3));
        /* Roots run out from the foot in uneven ridges. */
        if (shape.roots) {
          var low = Math.pow(Math.max(0, 1 - y / 0.16), 2.4);
          f += shape.base * shape.roots * low * (Math.pow(0.5 + 0.5 * Math.sin(ang * 4 + 1.3), 2) + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(ang * 3 - 0.8), 3) - 0.25);
        }
        p.setXYZ(i, x * f + trunkBend(shape, y), y, z * f);
        uv.setY(i, y);
      }
      return smoothNormals(g);
    }
    /** Limb of a broad tree: it forks on its way into the crown. */
    function treeLimb() {
      var shape = TRUNK_SHAPES.branch, parts = [{ geo: trunkPiece(shape, 0, 1, 7, 4) }];
      [[0.42, 0.72, 0.5, 0.44, 0.62], [0.58, -0.66, 2.7, 0.38, 0.54], [0.74, 0.60, 4.6, 0.26, 0.42]].forEach(function (fork) {
        var q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, fork[2], fork[1], "YXZ"));
        parts.push({ geo: trunkPiece(shape, 0, 1, 5, 2), matrix: new THREE.Matrix4().compose(
          new THREE.Vector3(trunkBend(shape, fork[0]), fork[0], 0), q, new THREE.Vector3(fork[4], fork[3], fork[4])) });
      });
      return InselAdventure.MeshTools.mergeParts(THREE, parts);
    }
    /** Limb of a birch: arched, with thin twigs leaving it towards the end. */
    function birchLimb(radial, segs, twigs) {
      var shape = TRUNK_SHAPES.birchBranch, parts = [{ geo: trunkPiece(shape, 0, 1, radial, segs) }];
      (twigs ? [[0.40, 0.75, 0.6], [0.55, -0.8, 2.6], [0.68, 0.7, 4.4], [0.80, -0.6, 5.6]] : []).forEach(function (twig) {
        var geo = trunkPiece({ top: 0.004, base: 0.015, flare: 0, bend: 0.10, ridge: 0 }, 0, 1, 3, 2), uv = geo.attributes.uv;
        for (var i = 0; i < uv.count; i++) uv.setY(i, 0.6 + 0.4 * uv.getY(i));
        var q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, twig[2], twig[1], "YXZ"));
        parts.push({ geo: geo, matrix: new THREE.Matrix4().compose(new THREE.Vector3(trunkBend(shape, twig[0]), twig[0], 0), q, new THREE.Vector3(1, 0.34, 1)) });
      });
      return InselAdventure.MeshTools.mergeParts(THREE, parts);
    }
    function trunkRadius(shape, y) {
      return lerp(shape.base, shape.top, y) *
        (1 + shape.flare * Math.pow(Math.max(0, 1 - y * (shape.palm ? 9 : 3)), 2.2));
    }
    /* Apple with stem; body tinted red per instance, stem brown via vertex colour. */
    function makeAppleGeo() {
      var R = 0.095, body = new THREE.SphereGeometry(R, 10, 8);
      var p = body.attributes.position, col = [];
      for (var i = 0; i < p.count; i++) {
        var x = p.getX(i), y = p.getY(i) / R, z = p.getZ(i), a = Math.atan2(z, x);
        /* Dimples at both ends, broad shoulders, five faint lobes below. */
        var out = Math.hypot(x, z) / R, wide = (1.06 + 0.10 * y) * (1 + 0.025 * Math.cos(a * 5) * (1 - y));
        var dip = Math.pow(1 - Math.min(1, out * 1.6), 2);
        p.setXYZ(i, x * wide, R * (y * 0.90 - Math.sign(y) * dip * 0.24), z * wide);
        var streak = 0.90 + 0.10 * Math.sin(a * 13 + y * 3), pale = Math.pow(dip, 0.6) * 0.8;
        col.push(streak, lerp(streak, 3.2, pale), lerp(streak, 1.2, pale));
      }
      smoothNormals(body);
      var stem = new THREE.CylinderGeometry(0.005, 0.008, 0.075, 5);
      stem.rotateZ(0.22);
      stem.translate(0.008, 0.095, 0);
      var g = InselAdventure.MeshTools.mergeParts(THREE, [{ geo: body, color: 0xffffff }, { geo: stem, color: 0x5a4028 }]);
      for (i = 0; i < col.length; i++) g.attributes.color.array[i] = col[i];
      return g.scale(0.72, 0.72, 0.72);
    }
    /* A few ripe berries hanging together, each one the size of a cherry. */
    function makeBerryGeo() {
      var parts = [], spots = [[0, 0, 0], [0.034, -0.012, 0.010], [-0.026, -0.020, 0.022], [0.004, -0.030, -0.032], [0.012, -0.050, 0.012], [-0.018, 0.012, -0.024]];
      spots.forEach(function (at, i) {
        var ball = new THREE.SphereGeometry(0.021 - (i % 3) * 0.002, 7, 5);
        parts.push({ geo: ball, matrix: new THREE.Matrix4().makeTranslation(at[0], at[1], at[2]), color: [0xd8283c, 0xb3162c, 0xe04a4c][i % 3] });
      });
      return InselAdventure.MeshTools.mergeParts(THREE, parts);
    }
    /* Fallen branch for the wood piles: crooked, with side twigs, along X. */
    function makeBranchwoodGeo() {
      var shape = { top: 0.018, base: 0.046, flare: 0.12, bend: 0.13, ridge: 0.10 };
      var parts = [{ geo: trunkPiece(shape, 0, 1, 7, 5), matrix: new THREE.Matrix4().makeScale(1, 1.25, 1) }];
      [[0.42, 0.9, 0.42], [0.63, -0.8, 0.34], [0.78, 0.7, 0.22]].forEach(function (twig, i) {
        var q = new THREE.Quaternion().setFromEuler(new THREE.Euler(i % 2 ? 0.5 : -0.3, 0, -twig[1]));
        parts.push({ geo: trunkPiece(shape, 0, 1, 5, 2), matrix: new THREE.Matrix4().compose(
          new THREE.Vector3(trunkBend(shape, twig[0]), twig[0] * 1.25, 0), q, new THREE.Vector3(0.45, twig[2], 0.45)) });
      });
      /* Broken end, light wood. */
      var end = new THREE.CircleGeometry(0.048, 7);
      end.rotateX(Math.PI / 2);
      parts.push({ geo: end, color: 0xffe2b4 });
      var g = InselAdventure.MeshTools.mergeParts(THREE, parts);
      g.translate(0, -0.6, 0);
      g.rotateZ(Math.PI / 2);
      g.rotateX(Math.PI / 2);   // side twigs spread out flat
      return g;
    }
    var treeGeo = {
      // Trunks are about 20% slimmer than the previous build, with a much
      // smaller root flare so the base no longer looks bulky. Every tree
      // kind (streamed, detailed, palm, apple, planted, giant, falling)
      // shares these geometries, so all of them slim down together while
      // heights, crown size and crown anchoring stay unchanged.
      trunk: trunkPiece(TRUNK_SHAPES.trunk, 0, 1, 18, [0, 0.03, 0.07, 0.13, 0.24, 0.45, 0.70, 1]),
      pineTrunk: trunkPiece(TRUNK_SHAPES.pineTrunk, 0, 1, 16, [0, 0.03, 0.07, 0.13, 0.24, 0.45, 0.70, 1]),
      palmTrunk: trunkPiece(TRUNK_SHAPES.palmTrunk, 0, 1, 10, 12),
      branch: treeLimb(),
      birchTrunk: trunkPiece(TRUNK_SHAPES.birchTrunk, 0, 1, 12, [0, 0.03, 0.07, 0.13, 0.28, 0.45, 0.64, 0.82, 1]),
      birchTrunkFar: trunkPiece(TRUNK_SHAPES.birchTrunk, 0, 1, 5, 2),
      birchBranch: birchLimb(6, 5, true),
      birchBranchFar: birchLimb(3, 2, false),
      canopyBirch: nature.geo.canopyBirch,
      canopyBirchMid: nature.geo.canopyBirchMid,
      canopyBirchFar: nature.geo.canopyBirchFar,
      canopyWillow: nature.geo.canopyWillow,
      canopyWillowMid: nature.geo.canopyWillowMid,
      canopyWillowFar: nature.geo.canopyWillowFar,
      canopy: nature.geo.canopy,
      canopyBig: nature.geo.canopyBig,
      pine: nature.geo.pine,
      // Far twins with the same bend, flare and outline, fewer triangles.
      trunkFar: trunkPiece(Object.assign({}, TRUNK_SHAPES.trunk, { flare: 0.10, roots: 0 }), 0, 1, 5, 1),
      palmTrunkFar: trunkPiece(TRUNK_SHAPES.palmTrunk, 0, 1, 6, 5),
      branchFar: trunkPiece(TRUNK_SHAPES.branch, 0, 1, 4, 1),
      canopyMid: nature.geo.canopyMid,
      pineMid: nature.geo.pineMid,
      shrub: nature.geo.shrub,
      canopyFar: nature.geo.canopyFar,
      pineFar: nature.geo.pineFar,
      frondFar: nature.geo.frondFar,
      frond: nature.geo.frond,
      palmHeart: nature.geo.palmHeart,
      apple: makeAppleGeo(),
      coconut: nature.geo.coconut,
      berry: makeBerryGeo(),
      log: makeBranchwoodGeo()
    };
    Object.assign(treeGeo, InselAdventure.FruitTrees.geometries(THREE));

    return {
      treeTex, smoothNormals, TRUNK_SHAPES, trunkBend, trunkPiece, trunkRadius, treeGeo
    };
  }

  InselAdventure.TreeShapes = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.TreeShapes;
})(typeof window !== "undefined" ? window : globalThis);
