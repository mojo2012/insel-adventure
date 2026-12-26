/**
 * Insel Adventure - models from files.
 *
 * What was drawn in an editor instead of by code: glTF files (.glb) in assets/models,
 * packed into models.js there, because a page opened straight from disk may not
 * fetch files. Names in the file say what a part is for (assets/models/README.md):
 *
 *   collider   box that stands in the way; never drawn. Its property radius is the
 *              round collider in the open.
 *   foot       reaches down to the ground on a slope.
 *   others     whatever the game asks for by name, like lid or doorLeft.
 *
 * A material with the property surface gets that photographed texture of the game.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function bytesOf(text) {
    var raw = global.atob(text), bytes = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return bytes.buffer;
  }

  /** The box of the part named collider, in the frame of the model: { hx, hz, height, radius } or null. */
  function takeCollider(THREE, root) {
    var part = root.getObjectByName("collider");
    if (!part) return null;
    root.updateMatrixWorld(true);
    var box = new THREE.Box3().setFromObject(part), size = box.getSize(new THREE.Vector3()), radius = part.userData.radius;
    part.removeFromParent();
    return { hx: size.x / 2, hz: size.z / 2, height: box.max.y, radius: radius || Math.max(size.x, size.z) / 2 };
  }

  /** The same shape with its lowest points further down; one of its own for every place. */
  function reaching(geometry, down) {
    var made = geometry.clone(), at = made.attributes.position, low = Infinity, i;
    for (i = 0; i < at.count; i++) low = Math.min(low, at.getY(i));
    for (i = 0; i < at.count; i++) if (at.getY(i) < low + 0.001) at.setY(i, low - down);
    made.computeBoundingBox();
    made.computeBoundingSphere();
    return made;
  }

  class ModelStore {
    constructor(THREE) {
      this.THREE = THREE;
      this.models = {};
    }
    add(name, root) {
      root.traverse(function (o) {
        if (!o.isMesh) return;
        o.castShadow = o.receiveShadow = true;
        /* Texture coordinates from the editor stay; without any the game lays its own. */
        o.geometry.userData.ownUv = !!o.geometry.attributes.uv;
      });
      this.models[name] = { root: root, collider: takeCollider(this.THREE, root) };
    }
    /** One more of a model: { group, collider, part(name) }. down: metres the foot reaches deeper. */
    make(name, down) {
      var model = this.models[name], group = model.root.clone(true), foot = down > 0 && group.getObjectByName("foot");
      if (foot) foot.traverse(function (o) { if (o.isMesh) o.geometry = reaching(o.geometry, down); });
      return { group: group, collider: model.collider, part: function (part) { return group.getObjectByName(part); } };
    }
  }

  /** Resolves to the store with every model of assets/models. */
  function load(THREE) {
    var store = new ModelStore(THREE), data = InselAdventure.ModelData || {}, loader = new InselAdventure.GLTFLoader();
    return Promise.all(Object.keys(data).map(function (name) {
      return loader.parseAsync(bytesOf(data[name]), "").then(function (gltf) { store.add(name, gltf.scene); });
    })).then(function () {
      InselAdventure.ModelData = null;
      return store;
    });
  }

  InselAdventure.ModelStore = { load: load };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.ModelStore;
})(typeof window !== "undefined" ? window : globalThis);
