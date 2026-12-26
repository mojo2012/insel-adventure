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
 *   vein      ore of that kind (catalogs.js) for the pickaxe, in the wall behind
 *   until     with all below it only there until that has happened (relics.js)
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

  /** Things that are there together: { group, obstacles [x, z, radius] }, drawn in one mesh for every surface. */
  class Stock {
    constructor(THREE, mats) { this.THREE = THREE; this.mats = mats; this.group = new THREE.Group(); this.obstacles = []; this.heaps = {}; }
    add(mesh) {
      var THREE = this.THREE, surface = mesh.material.userData.surface, like = this.mats[surface];
      if (!like) {
        var own = new THREE.Mesh(mesh.geometry, mesh.material);
        mesh.matrixWorld.decompose(own.position, own.quaternion, own.scale);
        this.group.add(own);
        return;
      }
      var c = mesh.material.color, base = like.color;
      (this.heaps[surface] = this.heaps[surface] || new Heap()).add(THREE, mesh, [c.r / base.r, c.g / base.g, c.b / base.b]);
    }
    finish() {
      Object.keys(this.heaps).forEach(function (surface) { this.group.add(this.heaps[surface].mesh(this.THREE, this.mats[surface])); }, this);
      return { group: this.group, obstacles: this.obstacles };
    }
  }

  /**
   * What the file of a place holds: { group, obstacles [x, z, radius],
   * finds { id: { x, y, z, rot } }, paintings { picture, at, rot, width, height },
   * veins { ore, x, y, z, nx, nz }, until { event: { group, obstacles, x, y, z } } }.
   * mats: materials of the places by the name of their surface.
   */
  function read(THREE, root, mats) {
    var all = new Stock(THREE, mats), finds = {}, paintings = [], veins = [], until = {};
    var at = new THREE.Vector3(), out = new THREE.Vector3();
    function visit(o, stock) {
      var given = o.userData;
      at.setFromMatrixPosition(o.matrixWorld);
      out.setFromMatrixColumn(o.matrixWorld, 2);
      var rot = Math.atan2(out.x, out.z);
      if (given.until) {
        stock = new Stock(THREE, mats);
        until[given.until] = { stock: stock, x: at.x, y: at.y, z: at.z };
      }
      if (given.radius) stock.obstacles.push([at.x, at.z, given.radius]);
      if (given.find) finds[given.find] = { x: at.x, y: at.y, z: at.z, rot: rot };
      if (given.picture) paintings.push({ picture: given.picture, at: at.toArray(), rot: rot, width: given.width, height: given.height });
      if (given.vein) veins.push({ ore: given.vein, x: at.x, y: at.y, z: at.z, nx: Math.sin(rot), nz: Math.cos(rot) });
      if (o.isMesh) stock.add(o);
      o.children.forEach(function (child) { visit(child, stock); });
    }
    root.updateMatrixWorld(true);
    visit(root, all);
    Object.keys(until).forEach(function (event) {
      var u = until[event];
      until[event] = Object.assign(u.stock.finish(), { x: u.x, y: u.y, z: u.z });
    });
    return Object.assign(all.finish(), { finds: finds, paintings: paintings, veins: veins, until: until });
  }

  InselAdventure.PlaceScenes = { read: read };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.PlaceScenes;
})(typeof window !== "undefined" ? window : globalThis);
