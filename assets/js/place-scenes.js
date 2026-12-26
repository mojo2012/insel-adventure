/**
 * Insel Adventure - what stands in a place, from a scene file.
 *
 * One glTF file (.glb) in assets/scenes for every furnished place, in the frame of the
 * place: x to the side, y up from the door sill, z out of the hill. Properties of the
 * objects in it say what they are for (assets/scenes/README.md):
 *
 *   radius    a round obstacle of that many metres at the origin of the object
 *   find      the find with that id (relics.js) lies here
 *   picture   a painting on the wall behind, width x height metres
 *
 * All else is to look at. A material with the property surface is drawn with that
 * material of the places, tinted to the colour in the file, and everything of one
 * surface becomes a single mesh, no matter how many objects it is in the editor.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MeshTools = InselAdventure.MeshTools || require("./mesh-tools.js").MeshTools;

  /** Collects triangles of one surface from many meshes. */
  class Heap {
    constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.idx = []; }
    /** tint: rgb of these triangles as a share of the colour of the material. */
    add(THREE, mesh, tint) {
      var g = mesh.geometry, from = g.attributes, order = g.index, count = (order || from.position).count, taken = new Map();
      var v = new THREE.Vector3(), n = new THREE.Vector3(), normals = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
      var flip = mesh.matrixWorld.determinant() < 0;
      for (var i = 0; i < count; i++) {
        /* A mirrored object has its corners the other way round. */
        var k = flip && i % 3 ? i + (i % 3 === 1 ? 1 : -1) : i, j = order ? order.getX(k) : k;
        if (!taken.has(j)) {
          taken.set(j, this.pos.length / 3);
          v.fromBufferAttribute(from.position, j).applyMatrix4(mesh.matrixWorld);
          n.fromBufferAttribute(from.normal, j).applyMatrix3(normals).normalize();
          this.pos.push(v.x, v.y, v.z); this.nor.push(n.x, n.y, n.z); this.col.push(tint[0], tint[1], tint[2]);
          if (from.uv) this.uv.push(from.uv.getX(j), from.uv.getY(j));
          else if (Math.abs(n.y) > 0.7) this.uv.push(v.x / 2, v.z / 2);
          else this.uv.push((Math.abs(n.x) > Math.abs(n.z) ? v.z : v.x) / 2, v.y / 2);
        }
        this.idx.push(taken.get(j));
      }
    }
    mesh(THREE, material) {
      return new THREE.Mesh(MeshTools.bufferGeometry(THREE, { position: this.pos, normal: this.nor, uv: this.uv, color: this.col }, this.idx), material);
    }
  }

  /**
   * What the file of a place holds: { group, obstacles [x, z, radius],
   * finds { id: { x, y, z, rot } }, paintings { picture, at, rot, width, height } }.
   * mats: materials of the places by the name of their surface.
   */
  function read(THREE, root, mats) {
    var group = new THREE.Group(), obstacles = [], finds = {}, paintings = [], heaps = {};
    var at = new THREE.Vector3(), turn = new THREE.Vector3();
    root.updateMatrixWorld(true);
    root.traverse(function (o) {
      var given = o.userData;
      at.setFromMatrixPosition(o.matrixWorld);
      turn.setFromMatrixColumn(o.matrixWorld, 2);
      var rot = Math.atan2(turn.x, turn.z);
      if (given.radius) obstacles.push([at.x, at.z, given.radius]);
      if (given.find) finds[given.find] = { x: at.x, y: at.y, z: at.z, rot: rot };
      if (given.picture) paintings.push({ picture: given.picture, at: at.toArray(), rot: rot, width: given.width, height: given.height });
      if (!o.isMesh) return;
      var surface = o.material.userData.surface, like = mats[surface];
      if (!like) {
        var own = new THREE.Mesh(o.geometry, o.material);
        o.matrixWorld.decompose(own.position, own.quaternion, own.scale);
        group.add(own);
        return;
      }
      var c = o.material.color, base = like.color;
      (heaps[surface] = heaps[surface] || new Heap()).add(THREE, o, [c.r / base.r, c.g / base.g, c.b / base.b]);
    });
    Object.keys(heaps).forEach(function (surface) { group.add(heaps[surface].mesh(THREE, mats[surface])); });
    return { group: group, obstacles: obstacles, finds: finds, paintings: paintings };
  }

  InselAdventure.PlaceScenes = { read: read };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.PlaceScenes;
})(typeof window !== "undefined" ? window : globalThis);
